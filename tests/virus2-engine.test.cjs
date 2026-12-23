/* Run: node --test tests/virus2-engine.test.cjs [from repo root]. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../app/src/main/assets/virus2/core.js'), 'utf8');
const waiting = { name: 'Fixture', waves: [{ duration: 999, spawns: [{ at: 999, type: 'mote', x: .5 }] }] };
function world(options = {}) {
  const V2 = {
    levels: {
      get: () => options.stage || waiting,
      spec: () => ({ hp: 100, r: 20, speed: 0 }),
      updateEnemy: (w, e, dt) => { e.y += (e.speed || 0) * dt; },
      onDeath: options.onDeath || (() => {})
    },
    weapons: options.fallback ? undefined : { update() {}, ...(options.weapons || {}) }
  };
  const context = vm.createContext({ V2, console, module: { exports: {} } });
  vm.runInContext(source, context);
  return new context.V2.World(options.level || 1, options.seed || 12345);
}
function step(w, seconds, input = {}) {
  for (let t = 0; t < seconds - 1e-7; t += 1/60) w.update(1/60, input);
}

test('public contract and deterministic seed', () => {
  const a = world(), b = world();
  assert.equal(a.w, 480); assert.equal(a.h, 800); assert.equal(a.phase, 'playing');
  assert.equal(a.wave, 1); assert.equal(a.player.weapon, 'ricochet');
  assert.equal(a.player.damage, 12); assert.equal(a.player.fireRate, 9);
  assert.deepEqual(Array.from({length:32}, () => a.random()), Array.from({length:32}, () => b.random()));
});
test('different seed produces different sequence', () => {
  const a = world({seed:1}), b = world({seed:2}); assert.notEqual(a.random(), b.random());
});
test('touch target is speed-limited and clamped', () => {
  const w = world(); const before = [w.player.x, w.player.y];
  w.update(.1, {active:true, x:9999, y:-9999});
  assert.ok(Math.hypot(w.player.x-before[0], w.player.y-before[1]) <= 72.001);
  step(w, 3, {active:true,x:9999,y:-9999});
  assert.equal(w.player.x,458); assert.equal(w.player.y,112);
});
test('inactive or malformed input never teleports or contaminates coordinates', () => {
  const w = world(); step(w, 1, {active:false,x:NaN,y:Infinity});
  assert.equal(w.player.x,240); assert.equal(w.player.y,674);
  w.update(.1, {active:true,x:NaN,y:1}); assert.equal(w.player.x,240);
});
test('long resumed frame is capped and terminal phase freezes gameplay', () => {
  const w = world(); w.update(20,{}); assert.ok(w.stageTime <= .100001);
  w.phase='lost'; const old=w.stageTime; w.update(.1,{}); assert.equal(w.stageTime,old);
});
test('negative/NaN/zero dt is ignored', () => {
  const w=world(); for (const dt of [-1,NaN,0]) w.update(dt,{}); assert.equal(w.time,0);
});
test('swept projectile catches enemy between frames', () => {
  const w=world(), e=w.spawnEnemy('mote',240,350,{hp:20});
  w.spawnBullet({x:240,y:700,vy:-60000,damage:30}); w.update(1/120,{});
  assert.equal(e.dead,true); assert.equal(w.kills,1);
});
test('piercing projectile hits one enemy only once even while overlapping', () => {
  const w=world(), e=w.spawnEnemy('mote',240,350,{hp:100});
  w.spawnBullet({x:240,y:350,vy:0,damage:10,pierce:5,life:2}); step(w,.3);
  assert.equal(e.hp,90);
});
test('piercing shot reaches multiple separate enemies exactly once', () => {
  const w=world(), a=w.spawnEnemy('mote',240,500,{hp:100}), b=w.spawnEnemy('mote',240,350,{hp:100});
  w.spawnBullet({x:240,y:650,vy:-700,damage:10,pierce:1,life:2}); step(w,.6);
  assert.equal(a.hp,90); assert.equal(b.hp,90); assert.equal(w.bullets.length,0);
});
test('enemy shield absorbs before health and break is emitted once', () => {
  const w=world(), e=w.spawnEnemy('bulwark',240,300,{hp:100,shield:20});
  assert.equal(w.damageEnemy(e,12),12); assert.equal(e.hp,100); assert.equal(e.shield,8);
  w.damageEnemy(e,12); assert.equal(e.hp,96); assert.equal(e.shield,0);
  assert.equal(w.events.filter(x=>x.type==='shield-break').length,1);
});
test('invulnerable enemy takes no damage', () => {
  const w=world(), e=w.spawnEnemy('mote',100,200,{invulnerable:true});
  assert.equal(w.damageEnemy(e,999),0); assert.equal(e.hp,100);
});
test('death, score and onDeath happen exactly once', () => {
  let count=0; const w=world({onDeath:(w,e)=>{assert.equal(e.dead,true);count++;}}), e=w.spawnEnemy('mote',100,200);
  w.damageEnemy(e,100); const score=w.score; w.damageEnemy(e,100);
  assert.equal(count,1); assert.equal(w.kills,1); assert.equal(w.score,score);
});
test('death hooks can cause chain kills without double scoring', () => {
  const w=world({onDeath:(w,e)=>{ if(e.type==='volatile') for(const target of w.enemies) if(target.id!==e.id)w.damageEnemy(target,200,'chain'); }});
  const a=w.spawnEnemy('volatile',100,200), b=w.spawnEnemy('mote',120,200);
  w.damageEnemy(a,200); assert.equal(w.kills,2); assert.equal(b.dead,true);
});
test('player shield protects one impact and invulnerability suppresses repeats', () => {
  const w=world(); w.player.invuln=0;
  assert.equal(w.damagePlayer(),true); assert.equal(w.player.shield,0); assert.equal(w.player.hp,3);
  assert.equal(w.damagePlayer(),false); assert.equal(w.player.hp,3);
  step(w,1.2); assert.equal(w.damagePlayer(),true); assert.equal(w.player.hp,2);
});
test('fatal impact stops play and only one defeat event is produced', () => {
  const w=world(); Object.assign(w.player,{hp:1,shield:0,invuln:0});
  w.damagePlayer(); w.damagePlayer(); step(w,1);
  assert.equal(w.phase,'lost'); assert.equal(w.events.filter(e=>e.type==='defeat').length,1);
});
test('enemy projectile grazes once and gives energy but not damage', () => {
  const w=world(); Object.assign(w.player,{invuln:0,energy:0});
  w.spawnBullet({x:265,y:674,vy:0,r:4,team:'enemy',life:2}); step(w,.3);
  assert.equal(w.grazes,1); assert.equal(w.player.energy,4); assert.equal(w.player.hp,3);
});
test('direct bullet hit is not also a graze', () => {
  const w=world(); Object.assign(w.player,{invuln:0,shield:0});
  w.spawnBullet({x:240,y:674,vy:0,r:4,team:'enemy'}); w.update(1/60,{});
  assert.equal(w.player.hp,2); assert.equal(w.grazes,0);
});
test('pickups cap health, energy and shield', () => {
  const w=world(); w.spawnPickup(240,674,'heal',100); w.spawnPickup(240,674,'energy',999); w.spawnPickup(240,674,'shield',999);
  w.update(1/60,{}); assert.equal(w.player.hp,3); assert.equal(w.player.energy,100); assert.equal(w.player.shield,3);
  assert.equal(w.pickups.length,0);
});
test('escaped enemy costs defence capacity without hurting player HP', () => {
  const w=world(); w.spawnEnemy('mote',120,900); w.update(1/60,{});
  assert.equal(w.enemies.length,0); assert.equal(w.player.hp,3); assert.equal(w.leaks,1);
});
test('normalized spawn x and schedule are respected', () => {
  const w=world({stage:{name:'Spawns',waves:[{duration:4,spawns:[{at:.2,type:'mote',x:.25},{at:3,type:'mote',x:.75}]}]}});
  step(w,.1); assert.equal(w.enemies.length,0); step(w,.2);
  assert.equal(w.enemies.length,1); assert.equal(w.enemies[0].x,120);
});
test('cleared wave offers upgrade without waiting unused duration', () => {
  const stage={name:'Quick',waves:[{duration:90,spawns:[{at:0,type:'mote',x:.5,y:200}]},{duration:90,spawns:[{at:99,type:'mote',x:.5}]}]};
  const w=world({stage}); w.update(.01,{}); w.damageEnemy(w.enemies[0],100); w.update(.01,{});
  assert.equal(w.phase,'upgrade'); assert.equal(w.wave,1); assert.equal(w.choices.length,3); assert.ok(w.stageTime<1);
  w.update(.1,{choice:9}); assert.equal(w.phase,'upgrade');
  w.update(.1,{choice:0}); assert.equal(w.phase,'playing'); assert.equal(w.wave,2); assert.equal(w.player.damage,15);
});
test('clearing all waves emits victory once', () => {
  const w=world({stage:{name:'End',waves:[{duration:20,spawns:[]}]}});
  w.update(.01,{}); assert.equal(w.phase,'won'); step(w,2);
  assert.equal(w.events.filter(e=>e.type==='victory').length,1);
});
test('weapons bullet hook runs before movement and supports wall bank', () => {
  const w=world({weapons:{update(){},updateBullet:(w,b)=>{if(b.x>=w.w-b.r){b.x=w.w-b.r;b.vx=-Math.abs(b.vx);}}}});
  const b=w.spawnBullet({x:479,y:300,vx:300,vy:0,life:3}); w.update(1/120,{});
  assert.ok(b.x<477); assert.ok(b.vx<0); assert.equal(b.dead,false);
});
test('event queue stays bounded in unattended simulation', () => {
  const w=world(); for(let i=0;i<5000;i++)w.emit('test',0,0,'',i); assert.equal(w.events.length,256);
});
test('complete two-wave fixture can be won with primary fire and choices', () => {
  const w=world({fallback:true,stage:{name:'Run',waves:[
    {duration:6,spawns:[{at:.1,type:'mote',x:.5,y:250}]},
    {duration:6,spawns:[{at:.1,type:'mote',x:.5,y:250}]}
  ]}});
  for(let i=0;i<1200&&w.phase!=='won';i++) w.update(1/60,{active:true,x:240,y:674,choice:w.phase==='upgrade'?0:null});
  assert.equal(w.phase,'won'); assert.equal(w.kills,2); assert.ok(w.stageTime<6);
});
test('60Hz and 30Hz schedules lead to same kill count and state', () => {
  const stage={name:'Run',waves:[{duration:10,spawns:[{at:.1,type:'mote',x:.5,y:250}]}]};
  const a=world({fallback:true,stage}),b=world({fallback:true,stage});
  for(let i=0;i<300;i++)a.update(1/60,{});for(let i=0;i<150;i++)b.update(1/30,{});
  assert.equal(a.phase,b.phase);assert.equal(a.kills,b.kills);assert.equal(a.score,b.score);
});

test('escape capacity defeats passive play, recorded only once', () => {
 const w=world(); const e=w.spawnEnemy('mote',120,900); w.update(1/60,{});
 w._recordLeak(e); assert.equal(w.leaks,1);
 for(let i=1;i<8;i++)w.spawnEnemy('mote',120,900); w.update(1/60,{});
 assert.equal(w.phase,'lost'); assert.equal(w.leaks,8); assert.equal(w.events.filter(e=>e.type==='defeat')[0].kind,'breach');
});
test('scripted noncombat removal inside field is not a leak', () => {
 const w=world(),e=w.spawnEnemy('mote',120,200);e.remove=true;w.update(1/60,{});assert.equal(w.leaks,0);
});

test('enemies must enter visible playfield before receiving damage', () => {
 const w=world(),e=w.spawnEnemy('mote',240,-20);
 assert.equal(w.damageEnemy(e,999),0); assert.equal(e.hp,100);
 const b=w.spawnBullet({x:240,y:50,vy:-1000,damage:999});w.update(.1,{});
 assert.equal(e.hp,100); assert.equal(b.dead,false);e.y=20;assert.ok(w.damageEnemy(e,999)>0);
});
