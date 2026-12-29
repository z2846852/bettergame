'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
for (const asset of ['levels','horde','runs','weapons','core']) require('../app/src/main/assets/virus2/'+asset+'.js');
const {World,runs}=globalThis.V2;
const make=(options={})=>new World(1,20261229,{mode:'run',...options});
const step=(w,n)=>{for(let i=0;i<n;i++)w.update(1/60)};
const pick=(w)=>w.update(1/60,{choice:0});

test('targets populated before first frame, with breathing room around ship',()=>{
  const w=make(), p=w.player, visible=w.enemies.filter(e=>e.x>=0&&e.x<=w.w&&e.y>0&&e.y<w.h);
  assert.ok(visible.length>=12,'immediate readable opening');
  assert.ok(visible.every(e=>Math.hypot(e.x-p.x,e.y-p.y)>e.r+p.hitRadius+12),'no unavoidable initial contact');
  const old=w.enemies.length;step(w,90);assert.ok(old>0&&w.kills>0,'auto attack lands without input');
});

test('an XP choice pauses active clock and resumes same encounter without clearing field',()=>{
  const w=make();step(w,4);
  runs.gainXp(w,w.xpNext+1);
  w.stageTime=w.time=w.waveTime=w.run.nextDraftAt;
  w.update(.1,{});assert.equal(w.phase,'upgrade');assert.equal(w.draftReason,'xp');
  const clock=w.stageTime,t=w.waveTime,ids=w.enemies.map(e=>e.id),cursor=w._spawnCursor;
  assert.ok(Math.abs(w.time-clock)<1e-9);
  step(w,180);assert.equal(w.stageTime,clock);assert.equal(w.time,clock);
  assert.equal(w.waveTime,t);assert.equal(w._spawnCursor,cursor);
  pick(w);assert.equal(w.phase,'playing');assert.equal(w.wave,1);
  assert.deepEqual(w.enemies.map(e=>e.id),ids);assert.equal(w.waveTime,t);
  assert.ok(w.runLevel>=2);w.update(1/60);assert.ok(w.waveTime>t);
});

test('XP gem locks on at pickup radius and still reaches a moving ship',()=>{
  const w=make(),p=w.player;const gem=w.spawnPickup(p.x+80,p.y,'xp',2);
  w._updatePickups(1/120);assert.equal(gem.locked,true);
  p.x-=125;
  const old=w.xp;
  for(let i=0;i<180&&!gem.dead;i++) w._updatePickups(1/120);
  assert.ok(gem.dead);assert.equal(w.xp,old+2);
});

test('running out of spawn queue alone does not finish a sector; timer finishes even with stragglers',()=>{
  const w=make();w.enemies.length=0;w._spawnCursor=w._spawns.length;
  w.update(1/60,{});assert.equal(w.phase,'playing');
  w.spawnEnemy('mote',100,250,{hp:1e6});w.waveTime=w._waveSpec.duration-1/240;
  w.update(.1,{});assert.equal(w.phase,'upgrade');assert.equal(w.draftReason,'relic');
  assert.equal(w.enemies.length,0); const time=w.stageTime;pick(w);
  assert.equal(w.phase,'playing');assert.equal(w.wave,2);assert.equal(w.stageTime,time);
  assert.equal(w.waveTime,0);assert.deepEqual(w.run.routes,[]);
});

test('survivor ending requires a real boss kill; elapsed clock alone cannot win the expedition',()=>{
  const w=make({mode:'gm',startWave:6,invulnerable:true});
  w._spawnCursor=w._spawns.length;w.enemies.length=0;w.waveTime=w._waveSpec.duration;
  w.update(1/60);assert.equal(w.phase,'playing');
  const boss=w.spawnEnemy('queen',240,250,{hp:10,shield:0,invulnerable:false});
  w.damageEnemy(boss,1e5);w.update(1/60); assert.equal(w.phase,'won');
  const clock=w.stageTime;step(w,60);assert.equal(w.stageTime,clock);
});

test('damage numbers are real health deltas; ignitions stack and tick; fracture changes subsequent damage',()=>{
  const w=make(),e=w.spawnEnemy('mote',220,450,{hp:5000,shield:0,survivor:true});
  assert.equal(e.hp,500000);
  const hit=(power,kind)=>w.damageEnemy(e,power,'test',{element:kind,noCrit:true});
  let hp=e.hp;
  assert.equal(hit(20,'physical'),2000);assert.equal(hp-e.hp,2000);
  hit(20,'fracture');assert.equal(hit(20,'physical'),2440);
  hit(20,'fire');hit(20,'fire');assert.equal(e.burnStacks,2);
  while(w.stageTime<.46)w.update(1/60);
  const burn=w.events.find(ev=>ev.type==='hit'&&ev.kind==='burn'&&ev.enemyId===e.id);
  assert.ok(burn && burn.value>0 && burn.dot && burn.element==='fire');assert.equal(burn.value,burn.amount);
  assert.ok(w.bestHitChain>=5);
});

test('crit chance produces varied actual damage, and shield points use the same unit as health',()=>{
  const w=make(),e=w.spawnEnemy('mote',210,330,{hp:2e5,shield:3});assert.equal(e.shield,300);
  const start=e.hp;
  for(let i=0;i<64;i++)w.damageEnemy(e,3,'fixture');
  const hits=w.events.filter(e=>e.type==='hit'&&!e.absorbed);
  assert.ok(hits.some(e=>e.critical));assert.ok(hits.some(e=>!e.critical));
  assert.ok(hits.filter(e=>e.critical).every(e=>e.amount>300));
  assert.equal(start-e.hp,hits.reduce((sum,ev)=>sum+ev.amount,0));
});

test('survivor hull, barrier, medicine and health loss all use actual RPG points',()=>{
  const w=make(),p=w.player;p.invuln=0;
  assert.equal(p.hp,480);assert.equal(p.maxHp,480);
  w.damagePlayer(1,{type:'drift'});assert.equal(p.shield,0);assert.equal(p.hp,480);
  p.invuln=0;w.damagePlayer(1,{type:'drift'});assert.equal(p.hp,407);
  p.invuln=0;w.damagePlayer(1,{elite:true});assert.equal(p.hp,295);assert.equal(w.damageTaken,185);
  w._collect(w.spawnPickup(p.x,p.y,'heal',1));assert.equal(p.hp,395);
  assert.ok(w.events.some(e=>e.type==='player-hit'&&e.amount===112&&!e.shielded));
});
test('frost slows a pursuing survivor and repeated shock increases actual impact',()=>{
  function travel(chilled) {
    const w=make();w.enemies.length=0;w._spawnCursor=w._spawns.length;
    const e=w.spawnEnemy('drift',170,245,{hp:1000,survivor:true,speed:93});
    w.damageEnemy(e,3,'fixture',{element:chilled?'frost':'physical',noCrit:true});
    step(w,12);
    return Math.hypot(e.x-170,e.y-245);
  }
  const a=travel(false),b=travel(true);assert.ok(a>0 && b<a*.8);
  const w=make(),e=w.spawnEnemy('mote',175,320,{hp:2e4});
  const first=w.damageEnemy(e,10,'arc',{element:'shock',noCrit:true});
  const follow=w.damageEnemy(e,10,'arc',{element:'shock',noCrit:true});
  assert.equal(first,1000);assert.equal(follow,1280);assert.ok(e.statuses.shock>w.stageTime);
});
