'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const h=require('../app/src/main/assets/virus2/horde');
const levels=require('../app/src/main/assets/virus2/levels');
const plan=(wave,opts={})=>h.survivorWave({seed:17,wave,...opts});
const unit=(row,id=1)=>Object.assign({},levels.spec(row.type,1),row,{id,dead:false,remove:false});
function arena(es=[]){
  return {stageTime:0,level:1,player:{x:240,y:574},enemies:es,events:[],bullets:[],pickups:[],
    emit(...args){this.events.push(args);},spawnBullet(s){this.bullets.push(s);},spawnPickup(...args){this.pickups.push(args);}};
}
function step(w,seconds){
  for(let i=0;i<Math.ceil(seconds*60);i++){
    w.stageTime+=1/60;
    for(const e of w.enemies)levels.updateEnemy(w,e,1/60);
  }
}
test('director starts with a target-rich safe arena, not a wait for targets to enter',()=>{
  const first=plan(1),near=first.spawns.filter(s=>s.at===0);
  // A busy opening is a player-facing floor, not a fixed balance snapshot.
  assert.ok(near.length>=20,'opening must have enough enemies for immediate action');
  assert.ok(near.every(s=>s.y>20 && s.y<775 && Math.hypot(240-s.x,574-s.y)>95));
  assert.ok(near.filter(s=>Math.hypot(240-s.x,574-s.y)<220).length>=8);
  assert.ok(near.some(s=>s.y>460&&s.x<100)&&near.some(s=>s.y>460&&s.x>380));
  assert.ok(near.some(s=>s.type==='volatile'&&Math.abs(s.x-240)<20&&s.y<574));
  assert.ok(first.spawns.filter(s=>s.at<3).length>near.length);
});
test('complete seeded routes; crowd scaling does not multiply elites or shots',()=>{
  const types=new Set();
  for(let wave=1;wave<=6;wave++){
    const a=plan(wave),b=plan(wave,{density:3}),c=plan(wave,{density:.5});
    assert.deepEqual(plan(wave),a);assert.ok(a.duration>0);
    for(const [i,s] of a.spawns.entries()){
      types.add(s.type);assert.ok(levels.types[s.type]);assert.ok(s.survivor);
      assert.ok(s.at>=0&&s.at<a.duration&&s.at>=(a.spawns[i-1]?.at||0));
      assert.ok(s.x>0&&s.x<480&&s.y>0&&s.y<800);
    }
    const specials=p=>p.spawns.filter(s=>s.type!=='drift').map(s=>[s.at,s.type,s.hp,s.elite,s.boss]);
    assert.deepEqual(specials(c),specials(b));assert.ok(b.spawns.length>a.spawns.length*2.5);
    assert.ok(c.spawns.length<a.spawns.length*.65);
    assert.ok(!a.spawns.some(s=>s.breachCost!==0));
    assert.equal(a.spawns.filter(s=>s.elite).length,[2,4].includes(wave)?1:0);
    assert.equal(a.spawns.filter(s=>s.boss).length,wave===6?1:0);
  }
  assert.ok(types.size>=6,'runs must have varied enemy behavior');
  assert.notDeepEqual(plan(3,{encounter:'safe'}),plan(3,{encounter:'risk'}));
  assert.ok(plan(4).spawns.find(s=>s.elite).at>0);
  const final=plan(6);assert.ok(final.spawns.find(s=>s.boss).at>final.duration/2);
});
test('foes converge from the sides, respect actual weapon slow and retire outward without false XP',()=>{
  const source={type:'drift',x:50,y:572,survivor:true,ttl:10,hp:8,speed:40,phaseOffset:0};
  const slow=unit({...source,slow:.5,slowUntil:3},2),normal=unit(source),w=arena([normal,slow]);
  step(w,1);assert.ok(normal.x>85);assert.ok(slow.x>65&&slow.x<normal.x-12);
  step(w,16);assert.equal(normal.remove,true);assert.equal(slow.remove,true);
  assert.equal(w.pickups.length,0);assert.equal(w.events.length,0);
});
test('edge arrivals refuse a blind spawn on the ship and carrier does not ignore a locked tell',()=>{
  const drift=unit({type:'drift',x:17,y:420,hp:8,speed:32,ttl:20,survivor:true});
  const w=arena([drift]);w.player={x:28,y:420};step(w,.017);
  assert.ok(Math.hypot(drift.x-w.player.x,drift.y-w.player.y)>300);
  const elite=unit(plan(4).spawns.find(s=>s.elite));const bossArena=arena([elite]);
  step(bossArena,3.4);const target=elite.aimX;assert.ok(elite.telegraph);
  bossArena.player.x=70;step(bossArena,1.0);assert.equal(elite.aimX,target);
  assert.ok(bossArena.bullets.length>=5);levels.onDeath(bossArena,elite);levels.onDeath(bossArena,elite);
  assert.equal(bossArena.events.filter(e=>e[0]==='eliteDown').length,1);
  assert.equal(bossArena.pickups.filter(p=>p[2]==='heal').length,1);
});
test('legacy campaign and old encounter records stay untagged',()=>{
  assert.equal(levels.count,18);
  const a=h.wave({wave:3}),b=levels.get(3).waves[0];
  for(const row of [...a.spawns,...b.spawns])assert.equal(row.survivor,undefined);
});

test('one field kit is an earned recovery, never a crowd-slider farm or a heal on escape',()=>{
  for(const density of [.5,1,3]) {
    const rows=plan(1,{density}).spawns.filter(s=>s.medicalCourier);
    assert.equal(rows.length,1);const e=unit(rows[0]);const w=arena([e]);w.player.hp=1;w.player.maxHp=3;
    levels.onEscape(w,e);assert.equal(w.pickups.length,0);
    levels.onDeath(w,e);levels.onDeath(w,e);assert.equal(w.pickups.filter(d=>d[2]==='heal').length,1);
  }
});
test('moving-player opening stays populated through the first 45s, not just a screenshot-ready first frame',()=>{
  // Actual public game controls, actual collisions/kills/XP and no GM changes.
  for(const f of ['weapons','runs','core'])require('../app/src/main/assets/virus2/'+f);
  const w=new globalThis.V2.World(1,32,{mode:'run',starter:'ricochet'});
  const sample=[];let firstPick=null;
  for(let frame=0;frame<46*60&&w.phase!=='lost';frame++) {
    const t=w.stageTime, input={x:240+177*Math.sin(t*.48),y:449+224*Math.cos(t*.48),active:true};
    if(w.phase!=='playing'){input.choice=0;if(firstPick===null)firstPick=t;}
    w.update(1/60,input);w.events.length=0;
    if(frame%60===0)sample.push(w.enemies.filter(e=>!e.dead&&!e.remove&&e.y>0&&e.y<800).length);
  }
  const sorted=sample.slice().sort((a,b)=>a-b);
  assert.ok(sample.length>=35,'opening should tolerate ordinary movement');
  assert.ok(sorted[Math.floor(sorted.length/2)]>=9,'sustained crowd, not periodic single targets');
  assert.ok(sample.filter(v=>v<3).length<=sample.length*.30);
  assert.ok(w.kills>35&&firstPick>=5&&firstPick<=30);
});
