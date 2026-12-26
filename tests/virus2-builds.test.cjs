'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const path = '../app/src/main/assets/virus2/';
require(path+'levels.js');
const weapons = require(path+'weapons.js');
const { World } = require(path+'core.js');

const families = [
  ['spread-up','relay-up','折光电网'],
  ['pierce-up','ward-up','棱镜护航'],
  ['fuse-up','tide-up','双生潮汐']
];
const partIds = families.flatMap(f=>f.slice(0,2));
const ids = w=>weapons.choices(w).map(c=>c.id);
const apply = (w, ...mods)=>mods.forEach(m=>assert.equal(weapons.apply(w,m),true,m));
const event = (w,t)=>w.events.filter(e=>e.type===t);

test('256 fresh runs: independently seeded, three distinct playstyles, second-piece drafts and no fight RNG consumption',()=>{
  const hands=new Set(), seen=new Set();
  for(let seed=1;seed<=256;seed++){
    const first=new World(1,seed), twin=new World(1,seed);
    const old=first.seed;
    for(let i=0;i<19;i++) twin.random(); // picking up random loot cannot alter a draft stream
    const cards=weapons.choices(first);
    const keys=cards.map(c=>c.id);
    assert.equal(first.seed,old);
    assert.deepEqual(keys,ids(twin));
    assert.equal(new Set(keys).size,3);
    assert.equal(new Set(keys.map(id=>families.findIndex(f=>f.includes(id)))).size,3);
    cards.forEach(c=>{assert.ok(c.desc&&c.synergy&&c.tag);seen.add(c.id);});
    hands.add(keys.join('/'));
    for(const f of families){
      const w=new World(1,seed);
      const pick=ids(w).find(id=>f.slice(0,2).includes(id));
      apply(w,pick);
      const remaining=f.slice(0,2).find(id=>id!==pick);
      const partner=weapons.choices(w).find(c=>c.id===remaining);
      assert.match(partner.synergy,/选后进化/);
      apply(w,remaining);
      assert.equal(weapons.info(w).buildName,f[2]);
      assert.deepEqual(event(w,'evolution').map(e=>e.kind),[f[2]]);
      assert.equal(weapons.apply(w,remaining),false); // no duplicated modules in inventory
      assert.ok(!ids(w).includes(remaining));
      const reset=new World(1,seed);
      assert.deepEqual(weapons.info(reset).history,[]);
      assert.deepEqual(weapons.info(reset).bonuses,[]);
    }
  }
  assert.ok(hands.size>=35,'different seeds actually deal different opening hands: '+hands.size);
  assert.equal(seen.size,6);
});

test('48 runs x 32 draft round trips: no duplicate, capped, or no-op offers',()=>{
  for(let seed=1;seed<=48;seed++){
    const w=new World(1,seed);
    for(let i=0;i<32;i++){
      const offers=ids(w); assert.equal(new Set(offers).size,3);
      assert.ok(offers.every(id=>!partIds.includes(id)||!weapons.info(w).history.includes(
        weapons.choices(w).find(c=>c.id===id).title)));
      const old=weapons.info(w).history.length;
      apply(w,offers[(seed+i)%3]);
      assert.equal(weapons.info(w).history.length,old+1);
      const hi=weapons.info(w);hi.history.length=0;hi.bonuses.push('invented');
      assert.equal(weapons.info(w).history.length,old+1);
      assert.ok(!weapons.info(w).bonuses.includes('invented'));
    }
  }
});

function target(w,x,y,hp=200){return w.spawnEnemy('mote',x,y,{hp,r:12});}
function ticks(w,t,dt=1/60){for(let i=0;i<Math.ceil(t/dt);i++)weapons.update(w,dt,{});}
test('mob clearing is tangible: charged fan produces 3 live chain rounds, each arcs to 2 other targets only once',()=>{
  const w=new World(1,2);
  apply(w,'relay-up','spread-up');
  const a=target(w,110,340), b=target(w,160,340), c=target(w,205,340), far=target(w,435,340);
  ticks(w,.25);
  const charged=w.bullets.filter(b=>b.relay);
  assert.equal(charged.length,3); assert.ok(charged[0].vx<0&&charged[2].vx>0);
  weapons.onHit(w,charged[0],a);
  const health=[a.hp,b.hp,c.hp,far.hp];
  assert.equal(health[0],200);assert.ok(health[1]<200&&health[2]<200);assert.equal(health[3],200);
  assert.ok(w.weaponFx.some(f=>f.type==='relay'&&f.points.length===3));
  weapons.onHit(w,charged[0],a);
  assert.deepEqual([a.hp,b.hp,c.hp,far.hp],health);
});
test('escort trades center-line DPS for real piercing and off-axis coverage; shield loss disables it until timed regeneration',()=>{
  const w=new World(1,18);
  apply(w,'pierce-up','ward-up');
  target(w,60,510);target(w,430,530);
  ticks(w,.35);
  const primary=w.bullets.find(b=>b.kind==='needle');
  assert.equal(primary.pierce,2);
  assert.equal(primary.damage,w.player.damage*.85);
  const blades=w.bullets.filter(b=>b.kind==='escort-blade');
  assert.equal(blades.length,2);
  assert.ok(blades.every(b=>b.homing>0));assert.ok(Math.sign(blades[0].vx)!==Math.sign(blades[1].vx));
  w.player.shield=0;w.bullets.length=0;
  ticks(w,11.95);assert.equal(w.player.shield,0);assert.ok(!w.bullets.some(b=>b.kind==='escort-blade'));
  ticks(w,.1);assert.equal(w.player.shield,1);
  ticks(w,2.8);assert.ok(w.bullets.some(b=>b.kind==='escort-blade'));
  ticks(w,13);assert.equal(w.player.shield,1); // no farming extra layers when safe
});
test('tide evolution rewards predicting the second crowd, not only a flat damage buff',()=>{
  function run(evolved){
    const w=new World(1,12);
    apply(w,'tide-up');if(evolved)apply(w,'fuse-up');
    const first=target(w,140,300);ticks(w,.8);
    assert.ok(first.hp<200,'first pulse hit');
    const late=target(w,248,300); // outside first radius; arrives only after first pulse
    ticks(w,.5);
    return late.hp;
  }
  assert.equal(run(false),200);assert.ok(run(true)<200);
});
test('full-health, fully charged ship is never offered a no-op repair/shield; injured ship has a real lifeline',()=>{
  const w=new World(1,3);w.player.shield=3;w.player.energy=w.player.maxEnergy;
  assert.equal(weapons.apply(w,'constructor'),false);assert.equal(weapons.apply(w,'__proto__'),false);
  assert.equal(weapons.apply(w,'repair'),false);assert.equal(weapons.apply(w,'shield-up'),false);
  w.player.hp=1;
  assert.ok(ids(w).includes('repair'));apply(w,'repair');assert.equal(w.player.hp,3);
});
test('playable path: actual world clears wave, presents a stable hand, player chooses, sees upgrade and continues shooting',()=>{
  const w=new World(1,2);
  let wave=w.wave, first=0,elapsed=0;
  while(w.phase==='playing'&&elapsed<100){
    const e=w.enemies.filter(e=>!e.dead&&e.y<w.player.y-20).sort((a,b)=>b.y-a.y)[0];
    w.update(1/60,{active:true,x:e?e.x:240,y:640,skill:!!e&&w.player.energy>=w.player.maxEnergy});
    elapsed+=1/60;
  }
  assert.equal(w.phase,'upgrade');assert.ok(w.kills>0&&elapsed>0);
  first=w.choices.findIndex(c=>partIds.includes(c.id));assert.ok(first>=0);
  const picked=w.choices[first].title, count=w.kills, before=weapons.info(w).history.length;
  w.update(1/60,{choice:first});
  assert.equal(w.phase,'playing');assert.equal(w.wave,wave+1);
  assert.equal(weapons.info(w).history.length,before+1);
  assert.equal(weapons.info(w).history.at(-1),picked);
  assert.ok(event(w,'upgrade-picked').length>0);
  for(let i=0;i<600&&w.kills===count;i++){
    const e=w.enemies.find(e=>!e.dead&&e.y<w.player.y-20);
    w.update(1/60,{active:true,x:e?e.x:240,y:640});
  }
  assert.ok(w.kills>count,'player keeps fighting after draft');
});
