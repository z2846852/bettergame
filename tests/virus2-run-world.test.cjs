'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const dir = '../app/src/main/assets/virus2/';
for (const file of ['levels','weapons','horde','runs','core']) require(dir+file+'.js');
const World = globalThis.V2.World;
const world = (mode='run', options={}, seed=123) => new World(1,seed,{mode,...options});
const pick = (w,id=0) => w.update(1/120,{choice:typeof id==='number'?id:w.choices.findIndex(c=>c.id===id)});
const clear = w => w._finishWave(); // Fast-forward ONLY in transition-contract tests.

test('normal run ignores GM parameters; campaign construct remains opted out',()=>{
 const a=world('run',{startWave:6,invulnerable:true,density:3,pressure:1.3});
 const b=world(); assert.deepEqual(a._spawns,b._spawns); assert.equal(a.wave,1);assert.equal(a.waveCount,6);
 assert.equal(a.runConfig.invulnerable,false); const classic=new World(1,123);
 assert.equal(classic.getRunSummary(),null);assert.equal(classic.waveCount,V2.levels.get(1).waves.length);
});
test('sandbox clamps inputs and can count leaks beyond boundary without a fake win',()=>{
 const w=world('gm',{startWave:99,density:11,pressure:0,invulnerable:true});
 assert.deepEqual(w.runConfig,{startWave:6,density:3,pressure:.8,invulnerable:true});
 assert.equal(w.wave,6); assert.ok(w._spawns.some(e=>e.type==='queen'));
 w.player.invuln=0;
 for(let i=0;i<10;i++){assert.equal(w.damagePlayer(10),false);w._recordLeak({x:200,breachCost:1})}
 assert.equal(w.phase,'playing'); assert.equal(w.leaks,10); assert.equal(w.getRunSummary().bestEligible,false);
});
test('swarmlings never consume defense budget; genuine breaches do and count only once',()=>{
 const w=world();for(let i=0;i<40;i++) w._recordLeak({x:10,breachCost:0});
 assert.equal(w.leaks,0);
 const threat={x:60,breachCost:1}; w._recordLeak(threat);w._recordLeak(threat);
 assert.equal(w.leaks,1);for(let i=1;i<w.maxLeaks;i++)w._recordLeak({x:60,breachCost:1});
 assert.equal(w.phase,'lost');
});
test('five draft selections and two real crossroads; choice pauses never age actual run',()=>{
 const w=world(), rival=world();
 for(let n=1;n<=5;n++){
  assert.equal(w.wave,n);clear(w);assert.equal(w.phase,'upgrade');assert.equal(w.choices.length,3);
  const age=w.time;for(let j=0;j<10;j++)w.update(.1,{});assert.equal(w.time,age);assert.equal(w.phase,'upgrade');
  pick(w,-1);assert.equal(w.phase,'upgrade');pick(w,0);
  if(n===2||n===4){assert.equal(w.phase,'route');assert.equal(w.choices.length,2);
    pick(w,77);assert.equal(w.phase,'route');pick(w,n===2?'risk':'safe');}
  assert.equal(w.phase,'playing');assert.equal(w.wave,n+1);
 }
 clear(w);assert.equal(w.phase,'won');assert.equal(w.getRunSummary().bestEligible,true);
 const next=world();assert.equal(next.wave,1);assert.equal(next.kills,0);assert.equal(next.getRunSummary().drafts,0);
 assert.equal(next.player.damage,rival.player.damage);assert.deepEqual(next._spawns,rival._spawns);
});
test('combat random draws cannot alter seeded wave schedule; picking route can',()=>{
 const a=world(),b=world(),c=world();for(let i=0;i<50;i++)b.random();
 for(const w of [a,b,c]){clear(w);pick(w,0);clear(w);pick(w,0);pick(w,w===c?'safe':'risk');}
 assert.deepEqual(a._spawns,b._spawns);assert.notDeepEqual(a._spawns,c._spawns);
});
test('3x crowd cannot farm heals; real medical drop requires flying to it',()=>{
 const w=world('gm',{density:3});
 w.player.hp=1;
 function pop(type,breachCost){const e=w.spawnEnemy(type,60,120,{hp:2,breachCost});w.damageEnemy(e,20)}
 for(let n=0;n<60;n++) pop('drift',0);
 assert.equal(w.pickups.filter(p=>p.kind==='heal').length,0);
 pop('medic',1);pop('medic',1);assert.equal(w.pickups.filter(p=>p.kind==='heal').length,1);
 clear(w);assert.equal(w.player.hp,1);assert.equal(w.pickups.length,0);
});
test('unassisted seeded flight plays all six encounters end to end with genuinely different choices',()=>{
 const w=world('run',{},7);let drafts=0,forks=0,first=0,peak=0,boss=false;
 for(let tick=0;tick<240*60&&!['won','lost'].includes(w.phase);tick++){
   let choice=null;
   if(w.phase==='upgrade'){
     if(!drafts)first=w.stageTime;drafts++;
     choice=w.choices.findIndex(c=>c.id==='relay-up'||c.id==='spread-up');
     if(choice<0)choice=0;
   }else if(w.phase==='route'){
     const route=forks++?'risk':'safe'; choice=w.choices.findIndex(c=>c.id===route);
   }
   const y=655, x=240+175*Math.sin(tick/60*.9);
   w.update(1/60,{x,y,active:true,skill:w.player.energy>=w.player.maxEnergy,choice});
   if(tick%6===0)peak=Math.max(peak,w.enemies.filter(e=>!e.dead&&e.y>0&&e.y<800).length);
   if(w.enemies.some(e=>e.boss))boss=true;
   w.events.length=0;
 }
 assert.equal(w.phase,'won');assert.equal(drafts,5);assert.equal(forks,2);
 assert.ok(first>1&&first<25);assert.ok(peak>=10,'more than the four-target legacy opening');
 assert.ok(boss);assert.ok(w.stageTime>85,'room for finished builds to work in the last waves');
 assert.equal(w.getRunSummary().drafts,5);assert.equal(w.run.routes[0].id,'safe');assert.equal(w.run.routes[1].id,'risk');
});
