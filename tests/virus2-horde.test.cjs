'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const levels=require('../app/src/main/assets/virus2/levels.js');
const horde=require('../app/src/main/assets/virus2/horde.js');
const fixtures=Array.from({length:32},(_,i)=>i*3929303);
const make=(seed,n,route='normal',d=1,p=1)=>horde.wave({seed,wave:n,total:6,encounter:route,density:d,pressure:p});

test('six sectors are legal, repeatable, independent, and normal sectors vary mechanically across seeds',()=>{
 const scenes=new Set();
 for(const seed of fixtures)for(let n=1;n<=6;n++) {
   const a=make(seed,n);assert.deepEqual(a,make(seed,n));if(n===2)scenes.add(a.key);
   assert.ok(a.spawns[0].at<.8&&a.tip);
   assert.equal(a.spawns.filter(s=>s.type==='queen').length,n===6?1:0);
   for(const [i,s] of a.spawns.entries()){
     assert.ok(levels.types[s.type]);assert.ok(s.at>=0&&s.at<a.duration);
     assert.ok(s.at>=(a.spawns[i-1]?.at||0));assert.ok(s.x>=20&&s.x<=460);
     assert.equal(s.breachCost,s.type==='drift'||s.type==='lantern'?0:1);
   }
 }
 assert.equal(scenes.size,3);
 const a=make(5,5);a.spawns[0].type='nonsense';assert.notEqual(make(5,5).spawns[0].type,'nonsense');
});

test('sandbox density adds actual bodies, not health, bosses, bullets, duplicated hazards, or arbitrary cap',()=>{
 for(const seed of [1,13,32,12345])for(let n=1;n<=6;n++){
   const rows=[.5,1,3].map(d=>make(seed,n,'normal',d));
   const threats=r=>r.spawns.filter(x=>x.type!=='drift');
   assert.deepEqual(threats(rows[0]),threats(rows[2]));
   assert.ok(rows[2].spawns.length>rows[1].spawns.length*2);
   assert.ok(rows[1].spawns.length>rows[0].spawns.length);
   assert.ok(rows[2].spawns.every(s=>s.type!=='drift'||s.y===undefined),'no enemy materializes on the ship');
 }
});

test('pressure changes arrival intervals, safe and risk actually alter enemy roles not just UI or HP',()=>{
 for(const wave of [3,5]){
   const safe=make(719,wave,'safe'), risk=make(719,wave,'risk');
   for(const k of ['prism','bulwark','dart']){assert.ok(risk.spawns.some(s=>s.type===k));assert.ok(!safe.spawns.some(s=>s.type===k));}
   assert.ok(safe.spawns.some(s=>s.type==='lantern'));assert.ok(risk.spawns.length>safe.spawns.length);
   const fast=make(719,wave,'risk',1,1.3),slow=make(719,wave,'risk',1,.8);
   assert.equal(fast.spawns.length,slow.spawns.length);assert.ok(fast.duration<slow.duration);
 }
});
test('first reward arrives quickly; later sectors give more than one patrol and have breathing spaces',()=>{
 const first=make(2,1);assert.ok(first.spawns.at(-1).at>5&&first.spawns.at(-1).at<7);
 for(const n of [3,4,5,6]){
   const wave=make(2,n);assert.ok(wave.spawns.at(-1).at>=18,'second passage should extend time with real combat');
   const edges=wave.spawns.filter(s=>s.type==='skate');assert.ok(edges.some(e=>e.x<80)&&edges.some(e=>e.x>400));
   const wait=wave.spawns.slice(1).map((s,i)=>s.at-wave.spawns[i].at);
   assert.ok(Math.max(...wait)>1);assert.ok(Math.max(...wait)<5);
 }
});

function world(){return {level:1,enemies:[],bullets:[],events:[],pickups:[],player:{x:230,y:670},
  emit(...args){this.events.push(args)}, spawnBullet(b){this.bullets.push(b)},
  spawnPickup(...args){this.pickups.push(args)}};}
function enemy(w,type,x,y,props={}){const e={...levels.spec(type,w.level),id:w.enemies.length+100,x,y,...props};w.enemies.push(e);return e;}
function tick(w,e,t){for(let i=0;i<Math.round(t*120);i++)levels.updateEnemy(w,e,1/120);}
test('patrol locks its target before a single avoidable shot; never tracks a laterally moving player',()=>{
 const w=world(),e=enemy(w,'skate',50,195);tick(w,e,.01);
 assert.equal(e.phase,'telegraph');assert.equal(e.telegraph.total,1);const {aimX,aimY,y}=e;
 w.player.x=420;tick(w,e,.85);assert.equal(e.y,y);assert.equal(w.bullets.length,0);
 tick(w,e,.18);assert.equal(w.bullets.length,1);
 const b=w.bullets[0];const xAtY=b.x+(aimY-b.y)*b.vx/b.vy;
 assert.ok(Math.abs(xAtY-aimX)<1e-7);assert.ok(Math.abs(w.player.x-xAtY)>150);
 tick(w,e,5);assert.equal(w.bullets.length,1);
});
test('gold lantern is an optional moving target; its clear is local, rewards once and never clears allied shots',()=>{
 const w=world(),e=enemy(w,'lantern',105,172,{travel:1});tick(w,e,.5);assert.ok(e.x>106);
 const shot=(team,dx)=>({team,x:e.x+dx,y:e.y,dead:false});
 w.bullets.push(shot('enemy',100),shot('enemy',175),shot('player',10));
 levels.onDeath(w,e);levels.onDeath(w,e);
 assert.deepEqual(w.bullets.map(b=>b.dead),[true,false,false]);assert.equal(w.pickups.length,1);
 assert.deepEqual(w.pickups[0].slice(2),['energy',24]);
 const untouched=enemy(w,'lantern',440,169,{travel:1});tick(w,untouched,2);assert.ok(untouched.remove);
});
test('swarm flow does not undo local displacement; offsets stay bounded at the edge',()=>{
 const w=world(),a=enemy(w,'drift',200,-10,{phaseOffset:1,flow:1.8}),b=enemy(w,'drift',200,-10,{phaseOffset:1,flow:1.8});
 tick(w,a,.4);tick(w,b,.4);b.x-=25;tick(w,a,.4);tick(w,b,.4);
 assert.ok(Math.abs(a.x-b.x-25)<1e-6);
 tick(w,a,15);assert.ok(a.remove);assert.ok(a.x>=a.r&&a.x<=480-a.r);
});

test('later cross currents fill dead air without spawning on the player or increasing hard-target budgets',()=>{
 for(const seed of fixtures){
   const first=make(seed,1);assert.ok(!first.spawns.some(s=>s.crossCurrent));
   for(const n of [2,3,4,5,6]){
     const a=make(seed,n), cross=a.spawns.filter(s=>s.crossCurrent), regular=a.spawns.filter(s=>!s.crossCurrent);
     assert.ok(cross.length>=4*(a.statistics.beats||1));
     assert.ok(cross.some(s=>s.x<115)&&cross.some(s=>s.x>365));
     for(const s of cross){assert.equal(s.type,'drift');assert.equal(s.breachCost,0);assert.equal(s.hp,undefined);assert.equal(s.y,undefined);assert.ok(s.x<115||s.x>365);}
     assert.deepEqual(regular.filter(s=>s.type!=='drift'),make(seed,n,'normal',3).spawns.filter(s=>s.type!=='drift'));
   }
 }
});
