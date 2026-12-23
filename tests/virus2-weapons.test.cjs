'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const weapons = require('../app/src/main/assets/virus2/weapons.js');
function world(weapon = 'ricochet') {
  const w = { w:480,h:800,level:1,wave:0,phase:'playing',events:[],bullets:[],enemies:[],weaponFx:[],
    player:{x:240,y:660,r:10,hp:5,maxHp:5,shield:0,energy:60,maxEnergy:100,weapon,damage:12,fireRate:9},
    emit(type,x,y,kind,value){this.events.push({type,x,y,kind,value});},
    spawnBullet(b){this.bullets.push(b);},
    damageEnemy(e,d,k){e.hp-=d;this.events.push({type:'damage',id:e.id,d,k});},
    random(){return .5;},spawnPickup(){} };
  return w;
}
function enemy(id,x,y,hp=1000,type='mote'){return {id,x,y,hp,maxHp:hp,r:16,type};}
function run(w,seconds,skill=false){for(let i=0;i<Math.round(seconds*60);i++)weapons.update(w,1/60,{skill});}

test('module exposes exactly the expected browser namespace as well as CommonJS',()=>{
  assert.equal(globalThis.V2.weapons,weapons);
  assert.equal(weapons.loadouts.length,3);
  assert.deepEqual(weapons.loadouts.map(x=>x.id),['ricochet','orbit','implosion']);
});
test('auto-fire is immediate and sustained at 9Hz',()=>{
  const w=world();run(w,1);
  const shots=w.bullets.filter(b=>b.kind==='needle');
  assert.ok(shots.length>=9&&shots.length<=10,shots.length);
  assert.ok(shots.every(b=>b.damage===12&&b.team==='player'&&b.vy<0));
});
test('primary aim assist is limited and never aims backward',()=>{
  const w=world();w.enemies=[enemy(1,290,300),enemy(2,245,740)];run(w,.02);
  const b=w.bullets[0];assert.ok(b.vx>0&&b.vx<810*Math.sin(.161));assert.ok(b.vy<0);
});
test('zero, negative and NaN time cannot shoot or charge',()=>{
  const w=world();[0,-3,NaN].forEach(dt=>weapons.update(w,dt,{skill:true}));
  assert.equal(w.bullets.length,0);assert.equal(w.player.energy,60);
});
test('paused state does not advance effects, damage, energy or shots',()=>{
  const w=world();w.phase='upgrade';w.weaponFx=[{type:'bank',life:.1}];run(w,1,true);
  assert.equal(w.player.energy,60);assert.equal(w.bullets.length,0);assert.equal(w.weaponFx[0].life,.1);
});
test('huge frame cannot create an unbounded catchup burst',()=>{
  const w=world();weapons.update(w,800,{});assert.ok(w.bullets.length<=3);assert.ok(w.player.energy<61);
});
test('ricochet emits two real diagonal bank projectiles',()=>{
  const w=world();run(w,.35);
  const b=w.bullets.filter(x=>x.kind==='bank');assert.equal(b.length,2);
  assert.ok(b[0].vx<0&&b[1].vx>0&&b.every(x=>x.vy<0&&x.wallBounces===2));
});
test('banking reflects, clamps, increments damage and emits wall evidence',()=>{
  const w=world();run(w,.35);const b=w.bullets.find(x=>x.kind==='bank');
  const initial=b.damage;b.x=-2;weapons.updateBullet(w,b,1/60);
  assert.equal(b.x,b.r);assert.ok(b.vx>0);assert.equal(b.wallBounces,1);assert.ok(b.damage>initial);
  assert.ok(w.events.some(e=>e.type==='wall-bounce'));assert.ok(w.weaponFx.some(e=>e.type==='bank'));
});
test('bank projectiles expire after finite bounces and cannot boost forever',()=>{
  const w=world();run(w,.35);const b=w.bullets.find(x=>x.kind==='bank');
  for(let i=0;i<20;i++){b.x=b.vx<0?-2:500;weapons.updateBullet(w,b,.016);}
  assert.equal(b.life,0);assert.ok(b.damage<=b.bankBaseDamage*1.65);assert.equal(b.wallBounces,0);
});
test('unrelated bullets are never wall-reflected by this module',()=>{
  const w=world();const b={x:-5,y:1,vx:-10,life:1,team:'enemy',kind:'bank'};
  weapons.updateBullet(w,b,.01);assert.equal(b.vx,-10);assert.equal(b.life,1);
});
test('skill does not consume charge with no enemies',()=>{
  const w=world();w.player.energy=100;run(w,.02,true);assert.equal(w.player.energy,100);
  assert.equal(w.events.filter(e=>e.type==='skill').length,0);
});
test('skill cannot trigger below charge and holding never auto-triggers when full',()=>{
  const w=world();w.enemies=[enemy(1,240,300)];w.player.energy=99;
  run(w,.5,true);assert.equal(w.events.filter(e=>e.type==='skill').length,0);
  run(w,.02,false);run(w,.02,true);assert.equal(w.events.filter(e=>e.type==='skill').length,1);
});
test('full ricochet skill has a single cost and eight boosted projectiles',()=>{
  const w=world();w.enemies=[enemy(1,240,300)];w.player.energy=100;run(w,.02,true);
  assert.equal(w.bullets.filter(b=>b.bankBoosted).length,8);assert.equal(w.player.energy,0);
  run(w,2,true);assert.equal(w.events.filter(e=>e.type==='skill').length,1);assert.ok(w.player.energy<20);
});
test('orbit hits nearby enemies but not distant targets',()=>{
  const w=world('orbit');w.enemies=[enemy(1,300,660),enemy(2,60,180)];run(w,2);
  assert.ok(w.enemies[0].hp<1000);assert.equal(w.enemies[1].hp,1000);
  assert.ok(w.weaponFx.some(f=>f.type==='orbit'));assert.ok(w.events.some(e=>e.type==='slice'));
});
test('orbit contact immunity is per enemy, bounded, and pruned',()=>{
  const w=world('orbit');w.enemies=[enemy(1,240,660)];w.enemies[0].r=200;run(w,1);
  const hits=w.events.filter(e=>e.type==='damage');assert.ok(hits.length<=3,hits.length);
  assert.equal(w._v2Weapons.orbitHits.size,1);w.enemies=[];run(w,.02);assert.equal(w._v2Weapons.orbitHits.size,0);
});
test('orbit skill expands ring then ends, cannot stack forever',()=>{
  const w=world('orbit');w.enemies=[enemy(1,240,510)];w.player.energy=100;run(w,.5,true);
  assert.ok(w.weaponFx.some(f=>f.type==='sweep'&&f.r>125));assert.ok(w._v2Weapons.orbitActive>0);
  run(w,2.5,true);assert.equal(w._v2Weapons.orbitActive,0);
});
test('implosion telegraphs before damage and targets an actual cluster',()=>{
  const w=world('implosion');w.enemies=[enemy(1,90,350),enemy(2,330,350),enemy(3,350,370)];
  run(w,.35);assert.equal(w.events.filter(e=>e.type==='damage').length,0);
  const seed=w.weaponFx.find(f=>f.type==='seed');assert.ok(seed);assert.ok(seed.x>300);
  run(w,.55);assert.equal(w.enemies[0].hp,1000);assert.ok(w.enemies[1].hp<1000&&w.enemies[2].hp<1000);
});
test('implosion pulls living enemies, never teleports a boss',()=>{
  const w=world('implosion');w.enemies=[enemy(1,300,350),enemy(2,350,350),enemy(3,330,350,1000,'queen')];
  run(w,.65);assert.ok(w.enemies[1].x<350);assert.equal(w.enemies[2].x,330);assert.equal(w.enemies[2].y,350);
});
test('implosion active is one delayed burst not repeated damage each frame',()=>{
  const w=world('implosion');w.enemies=[enemy(1,240,350)];w.player.energy=100;run(w,.02,true);
  assert.equal(w.events.filter(e=>e.type==='damage').length,0);run(w,.64,true);
  assert.equal(w.events.filter(e=>e.type==='damage'&&e.d>50).length,1);
});
test('passive weapons do not target dead enemies',()=>{
  const w=world('implosion');w.enemies=[enemy(1,240,350,0)];run(w,3);
  assert.equal(w.events.filter(e=>e.type==='damage').length,0);assert.equal(w._v2Weapons.seeds.length,0);
});
test('choice list is stable, independent copies, and has three distinct actions',()=>{
  const w=world();const a=weapons.choices(w),b=weapons.choices(w);assert.deepEqual(a,b);
  assert.equal(a.length,3);assert.equal(new Set(a.map(x=>x.id)).size,3);
  a[0].title='corrupted';assert.notEqual(weapons.choices(w)[0].title,'corrupted');
});
test('low HP explicitly offers repair; repair is bounded and grants energy',()=>{
  const w=world();w.player.hp=1;w.player.energy=90;assert.ok(weapons.choices(w).some(c=>c.id==='repair'));
  assert.equal(weapons.apply(w,'repair'),true);assert.equal(w.player.hp,3);assert.equal(w.player.energy,100);
  weapons.apply(w,'repair');weapons.apply(w,'repair');assert.equal(w.player.hp,5);
});
test('all three loadouts equip and retain their own upgrade rank',()=>{
  const w=world();weapons.apply(w,'weapon-up');assert.equal(weapons.info(w).rank,2);
  assert.equal(weapons.apply(w,'equip:orbit'),true);assert.equal(weapons.info(w).rank,1);
  weapons.apply(w,'weapon-up');weapons.apply(w,'weapon-up');assert.equal(weapons.info(w).rank,3);
  weapons.apply(w,'equip:ricochet');assert.equal(weapons.info(w).rank,2);
});
test('weapon ranks, rate, damage, spread, shield and energy gains are capped',()=>{
  const w=world();for(let i=0;i<50;i++){
    weapons.apply(w,'weapon-up');weapons.apply(w,'rate-up');weapons.apply(w,'damage-up');
    weapons.apply(w,'spread-up');weapons.apply(w,'shield-up');weapons.apply(w,'charge-up');
  }
  assert.equal(weapons.info(w).rank,4);assert.ok(w.player.fireRate<=18);
  assert.ok(w.player.damage<=12*1.18**4+.00001);assert.equal(w.player.shield,3);
  assert.equal(w._v2Weapons.spread,1);assert.equal(w._v2Weapons.chargeRank,4);
});
test('spread makes actual three-lane output and not just a label',()=>{
  const w=world();weapons.apply(w,'spread-up');run(w,.02);const shots=w.bullets.filter(b=>b.kind==='needle');
  assert.equal(shots.length,3);assert.ok(shots[0].vx<0&&shots[2].vx>0);
  assert.ok(shots.reduce((s,b)=>s+b.damage,0)>24);
});
test('invalid upgrades and equipping current weapon do not modify state',()=>{
  const w=world();assert.equal(weapons.apply(w,'equip:unknown'),false);assert.equal(weapons.apply(w,'xxxx'),false);
  assert.equal(weapons.apply(w,'equip:ricochet'),false);assert.equal(w._v2Weapons.upgrades,0);
});
test('switching away ends active orbit immediately without duplicating seeds',()=>{
  const w=world('orbit');w.enemies=[enemy(1,240,300)];w.player.energy=100;run(w,.1,true);
  assert.ok(w._v2Weapons.orbitActive>0);weapons.apply(w,'equip:implosion');run(w,.02,false);
  assert.equal(w._v2Weapons.orbitActive,0);assert.ok(w._v2Weapons.seeds.length<=1);
});
test('60 second stress scenario keeps transient effects and seeds bounded',()=>{
  for(const weapon of ['ricochet','orbit','implosion']){
    const w=world(weapon);w.enemies=Array.from({length:30},(_,i)=>enemy(i,30+i%6*75,100+Math.floor(i/6)*90,1e9));
    run(w,60);assert.ok(w.weaponFx.length<25,weapon+' '+w.weaponFx.length);
    assert.ok(w._v2Weapons.seeds.length<=3);assert.ok(w.player.energy<=100);
    for(const b of w.bullets)for(const k of ['x','y','vx','vy','damage','life'])assert.ok(Number.isFinite(b[k]),weapon+' '+k);
  }
});
test('offscreen spawns are not targeted, pulled, damaged or valid skill targets',()=>{
 for(const weapon of ['ricochet','orbit','implosion']){
  const w=world(weapon);w.player.y=60;w.player.energy=100;w.enemies=[enemy(1,240,0),enemy(2,280,-10)];
  run(w,.8,true);assert.equal(w.events.filter(e=>e.type==='damage').length,0,weapon);
  assert.equal(w.events.filter(e=>e.type==='skill').length,0,weapon);assert.equal(w.player.energy,100);
  assert.equal(w.enemies[1].x,280);assert.equal(w._v2Weapons.seeds.length,0);
 }
});
test('active singularity can rescue enemies behind the ship instead of silently failing',()=>{
 const w=world('implosion');w.player.y=300;w.player.energy=100;w.enemies=[enemy(1,240,600)];
 run(w,.02,true);assert.equal(w.player.energy,0);assert.equal(w._v2Weapons.seeds.length,1);
 run(w,.7);assert.ok(w.enemies[0].hp<1000);
});
test('wave transition clears pending hazards but keeps selected weapon and upgrades',()=>{
 const w=world('implosion');w.enemies=[enemy(1,240,300)];weapons.apply(w,'weapon-up');run(w,.35);
 assert.ok(w._v2Weapons.seeds.length);w.wave++;w.enemies=[];run(w,.02);
 assert.equal(w._v2Weapons.seeds.length,0);assert.equal(w.weaponFx.length,0);
 assert.equal(w.player.weapon,'implosion');assert.equal(weapons.info(w).rank,2);
});
test('maxed weapon options never advertise a capped charge upgrade',()=>{
 const w=world();for(let i=0;i<4;i++){weapons.apply(w,'weapon-up');weapons.apply(w,'damage-up');weapons.apply(w,'charge-up');}
 const choices=weapons.choices(w);assert.equal(choices[0].id,'repair');assert.equal(weapons.apply(w,choices[0].id),true);
});
