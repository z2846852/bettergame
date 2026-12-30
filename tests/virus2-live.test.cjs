'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const dir='../app/src/main/assets/virus2/';
for(const id of ['levels','weapons','runs','horde','core'])require(dir+id);
const {dragStep}=require(dir+'app');
const {World,runs,horde}=globalThis.V2;
const world=()=>new World(1,7,{mode:'run',fast:true});
test('edge reversal discards overscroll and rapid reversal cancels only that axis',()=>{
  const p={x:240,y:440},edge=dragStep(p,p,350,0,.8);
  assert.equal(edge.x,458);
  assert.equal(dragStep(edge,edge,-8,0,.8).x,448);
  assert.deepEqual(dragStep({x:380,y:240},p,-8,-8,.8),{x:230,y:230});
});
test('tuning preserves health ratio and live wave, ignores invalid values and cannot restore score eligibility',()=>{
  const w=world(),e=w.enemies[0];e.hp=e.maxHp/2;
  const old=e.hp,n=w._spawns.length;
  assert.equal(w.tune({health:NaN,power:1,invalid:true}),false);
  assert.ok(!w.run.sandbox);
  assert.equal(w.tune({health:2,density:2,power:30,invulnerable:true}),true);
  assert.equal(e.hp,old*2);assert.equal(e.hp/e.maxHp,.5);assert.equal(w.tuning.power,5);
  assert.ok(w._spawns.length>n&&w._spawns.every(s=>s.at>w.waveTime));
  assert.equal(w.enemies[0],e);
  w.tune({health:1,density:1,power:1,invulnerable:false});w.phase='won';
  assert.equal(w.getRunSummary().bestEligible,false);assert.deepEqual(w.getRunSummary().newUnlocks,[]);
  assert.equal(new World(1,7).tune({power:5}),false);
  assert.equal(world().tuning.power,1);
});
test('testing a combination requires sandbox, respects six slots, reverses when passive removed',()=>{
  const w=world();
  assert.equal(runs.testRank(w,'weapons','ricochet',5),false);
  w.tune({power:2});assert.ok(runs.testRank(w,'weapons','ricochet',5));
  assert.ok(runs.testRank(w,'buffs','power',1));assert.equal(runs.stats(w).summon,1);
  assert.ok(runs.testRank(w,'buffs','power',0));assert.ok(!runs.stats(w).summon);
  for(const id of ['leaf','arc','orbit','bee','mist'])assert.ok(runs.testRank(w,'weapons',id,1));
  assert.equal(runs.testRank(w,'weapons','petal',2),false);
  assert.equal(runs.testRank(w,'weapons','ricochet',0),false);
  assert.ok(runs.testRank(w,'secondary','drum',3));
});
test('quick boss appears at 270s, double elite in sector four, no event outside bounds',()=>{
  for(let wave=1;wave<=6;wave++){
    const plan=horde.survivorWave({wave,fast:true,seed:7});
    assert.equal(plan.duration,50);assert.ok(plan.spawns.every(x=>x.at>=0&&x.at<50));
    if(wave===4)assert.equal(plan.spawns.filter(x=>x.elite).length,2);
    if(wave===6)assert.equal(plan.spawns.find(x=>x.boss).at,20);
  }
});
test('three earned upgrades resolve in a batch without a clock gate or advancing combat',()=>{
  const w=world();runs.gainXp(w,289);w.update(1/120);const t=w.stageTime;
  for(let i=0;i<3;i++){assert.equal(w.phase,'upgrade');w.update(1/120,{choice:0});assert.equal(w.stageTime,t);}
  assert.equal(w.phase,'playing');assert.equal(w.runLevel,4);assert.equal(w.metrics.choices,3);
});
test('elite equipment requires a real pickup, and its chest pays exactly once',()=>{
  const w=world(),p=w.player;
  runs.rollDrop(w,{x:p.x+110,y:p.y,elite:true});
  const c=w.pickups.find(x=>x.kind==='chest');
  assert.ok(c);assert.ok(!runs.hud(w).gear.slots.some(x=>x.item));
  p.x=c.x;w._updatePickups(1/120);w._updatePickups(1/120);
  assert.equal(runs.hud(w).gear.slots.filter(x=>x.item).length,1);assert.equal(runs.hud(w).gear.bag.length,0);
});
