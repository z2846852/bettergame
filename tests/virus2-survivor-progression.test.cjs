'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
for(const name of ['levels','weapons','horde','runs','core'])require('../app/src/main/assets/virus2/'+name+'.js');
const {World,runs,weapons}=globalThis.V2;
const make=(seed=1229,options={})=>new World(1,seed,{mode:'run',...options});
const ordinary=(w,select)=>{const list=runs.choices(w);const c=list.find(select);assert.ok(c,'requested build lane should be offered');assert.ok(runs.apply(w,c.id));return c;};
test('opening loadout and XP mirror are fresh, selected starter matters and XP overflows without losing picks',()=>{
 const w=make(17,{starter:'orbit'}),h=runs.hud(w);
 assert.equal(h.weapons.filter(x=>x.rank).length,1);assert.equal(h.weapons.find(x=>x.id==='orbit').rank,1);
 assert.equal(h.buffs.filter(x=>x.rank).length,0);assert.equal(h.secondary.id,'needle');assert.equal(h.xpNext,130);
 assert.equal(runs.gainXp(w,130+140+151+2),3);assert.equal(w.run.pendingLevels,3);assert.equal(w.runLevel,1);assert.equal(w.xp,2);assert.ok(runs.hud(w).nextDraftIn>=14);
 assert.equal(runs.gainXp(w,Infinity),0);assert.equal(runs.gainXp(w,-1),0);
 assert.equal(runs.spendLevel(w),false);for(let i=0;i<3;i++){w.stageTime=w.run.nextDraftAt;assert.equal(runs.spendLevel(w),true);assert.equal(runs.spendLevel(w),false);}assert.equal(w.runLevel,4);assert.equal(w.xp,2);
 assert.equal(runs.hud(make(17)).level,1);
});
test('working six-slot armory: choose four focused upgrades for one real evolution or grow wide; repeat taps and RNG never reroll',()=>{
 const w=make(227),other=make(227);
 for(let i=0;i<4;i++){
   const a=weapons.choices(w); w.random();w.random();assert.deepEqual(weapons.choices(w),a);assert.deepEqual(weapons.choices(other),a);
   assert.equal(new Set(a.map(x=>x.id)).size,3);
   const c=a.find(x=>x.itemId==='ricochet');assert.equal(c.nextRank,i+2);assert.ok(weapons.apply(w,c.id));
   assert.equal(weapons.apply(w,c.id),false);assert.ok(weapons.apply(other,c.id));
 }
 assert.ok(weapons.info(w).evolutions.includes('万花镜'));assert.ok(!weapons.choices(w).some(c=>c.itemId==='ricochet'));
 assert.ok(runs.hud(w).weapons[0].evolved);
 const wide=make(9);
 for(let i=0;i<40&&runs.hud(wide).weapons.some(x=>!x.rank);i++){
   const choices=runs.choices(wide),pick=choices.find(x=>x.category==='weapon'&&!x.rank)||choices.find(x=>x.category==='buff')||choices[0];
   assert.ok(runs.apply(wide,pick.id));
 }
 assert.equal(runs.hud(wide).weapons.filter(x=>x.rank).length,6);assert.equal(runs.hud(make(9)).weapons.filter(x=>x.rank).length,1);
});
test('buying all passive tiers really changes shared combat physics; auxiliary can rank and exchange, and stale offers are rejected',()=>{
 const w=make(821),s0=runs.stats(w);
 for(let i=0;i<80&&runs.hud(w).buffs.some(x=>x.rank<3);i++)ordinary(w,x=>x.category==='buff');
 assert.ok(runs.hud(w).buffs.every(x=>x.rank===3));const s=runs.stats(w);
 for(const k of ['damage','area','duration','magnet','armor'])assert.ok(s[k]>s0[k],k+' is operative');assert.ok(s.cooldown<s0.cooldown);
 const t=make(761);let upgraded=0,swapped=0;
 for(let i=0;i<12;i++){
   const list=runs.choices(t),c=list.find(x=>x.category==='secondary'&&!x.swap)||(!swapped&&list.find(x=>x.category==='secondary'&&x.swap))||list[0];
   assert.ok(runs.apply(t,c.id));if(c.category==='secondary'){
     const now=runs.hud(t).secondary;assert.equal(now.id,c.itemId);assert.equal(now.rank,c.nextRank);if(c.swap){swapped++;assert.equal(now.rank,1);}else upgraded++;
   }
 }
 assert.ok(upgraded>=2);assert.ok(swapped>=1);
});
test('relics are one-time sector rewards with actual effects, not rerolls or saved permanent buffs',()=>{
 const seen=new Set();
 for(let seed=1;seed<=24;seed++){
  const w=make(seed);assert.deepEqual(runs.offerRelic(w),[]);runs.onClear(w);
  const offered=runs.offerRelic(w);assert.equal(offered.length,3);assert.deepEqual(offered,runs.offerRelic(w));assert.equal(runs.takeRelic(w,'invalid'),false);
  const c=offered.find(x=>!seen.has(x.itemId))||offered[0];seen.add(c.itemId);const base=runs.stats(w);w.player.hp=1;
  assert.equal(runs.takeRelic(w,c.id),true);assert.equal(runs.takeRelic(w,c.id),false);assert.equal(runs.offerRelic(w).length,0);
  assert.notDeepEqual(runs.stats(w),base);if(c.itemId==='aegis')assert.equal(w.player.hp,1+(w.player.hpUnit||1));
  w.wave=2;runs.onClear(w);assert.deepEqual(runs.offerRelic(w),[]);w.wave=3;runs.onClear(w);
  assert.ok(runs.offerRelic(w).every(x=>x.itemId!==c.itemId));
 }
 assert.equal(seen.size,6);assert.deepEqual(runs.hud(make()).relics,[]);
});
test('actual engine auto-kills award earned XP and focused first evolution before second sector, without touching wave or enemy HP',()=>{
 const w=make(221);let first=0,evo=0;
 for(let f=0;f<120*100;f++){
   if(w.phase==='upgrade'){
    const i=w.choices.findIndex(x=>x.category==='weapon'&&x.itemId==='ricochet');
    if(!first)first=w.stageTime;w.update(1/120,{choice:Math.max(0,i)});
    if(runs.armory(w).weapons.ricochet===5){evo=w.stageTime;break;}
   } else if(w.phase==='playing'){const t=w.stageTime;w.update(1/120,{active:true,x:225+125*Math.sin(t*.55),y:484+86*Math.cos(t*.33)});}
   else break;
 }
 assert.ok(first>=14.9&&first<25,'first payoff: '+first+'s');assert.ok(evo>64&&evo<80,'first evolution: '+evo+'s');assert.equal(w.wave,1);assert.ok(w.kills>0);
});

test('gear drops come from actual kills, empty slots auto-equip, bag swaps preserve an old item, overflow never displaces worn gear',()=>{
 const w=make(769),inventory=()=>runs.hud(w).gear;
 w.stageTime=20;const e=w.spawnEnemy('drift',90,130,{hp:3,shield:0});w.damageEnemy(e,3e5);
 const first=inventory().slots.find(x=>x.item);assert.ok(first&&first.item.summary,'actual resolveKill produced an item');
 assert.equal(runs.rollDrop(w,e),null,'the same enemy never pays twice');
 for(let i=0;i<45;i++){w.stageTime+=49;runs.rollDrop(w,{elite:i%5===0});}
 const g=inventory();assert.ok(g.slots.every(x=>x.item));assert.equal(g.bag.length,g.capacity);
 const picked=g.bag.find(x=>runs.compareGear(w,x.id).changes.length);assert.ok(picked);
 const older=runs.compareGear(w,picked.id).equipped;
 assert.equal(runs.discardGear(w,older.id),false,'cannot discard equipped gear');assert.ok(runs.equipGear(w,picked.id));
 assert.equal(inventory().slots.find(x=>x.id===picked.slot).item.id,picked.id);
 assert.ok(inventory().bag.some(x=>x.id===older.id));assert.equal(runs.equipGear(w,picked.id),false);
 assert.ok(runs.discardGear(w,older.id));assert.equal(runs.discardGear(w,older.id),false);
 const fresh=inventory().slots.map(x=>x.item.id);
 for(let i=0;i<25;i++){w.stageTime+=49;runs.rollDrop(w,{elite:true});}
 assert.deepEqual(inventory().slots.map(x=>x.item.id),fresh);
});
test('same seed & unlock pool produce identical random items; ordinary accomplishments expand next run loot, GM and current-run stats do not change',()=>{
 function rollSet(seed,unlocks){const w=make(seed,{unlocks});const pool=[];const stats=runs.stats(w);
  for(let i=0;i<60;i++){w.stageTime+=50;const item=runs.rollDrop(w,{elite:true},true);if(item){pool.push(item);
     if(runs.hud(w).gear.bag.some(x=>x.id===item.id))runs.discardGear(w,item.id);}}
  return {pool,stats};
 }
 const fresh=make(48),a=rollSet(48,[]),b=rollSet(48,[]);assert.deepEqual(a.pool,b.pool);
 assert.ok(!a.pool.some(x=>x.stats.some(s=>['reach','helper','tempo','echo'].includes(s.id))));
 // Real elite defeat, plus selected actual build milestones. No unlock before ending.
 const mini=fresh.spawnEnemy('bulwark',100,200,{elite:true,hp:5,shield:0});fresh.damageEnemy(mini,1e6);
 for(let i=0;i<4;i++)ordinary(fresh,c=>c.itemId==='ricochet');
 for(let i=0;i<20&&runs.hud(fresh).weapons.filter(x=>x.rank).length<4;i++){
  const list=runs.choices(fresh);runs.apply(fresh,(list.find(x=>x.category==='weapon'&&!x.rank)||list[0]).id);
 }
 assert.deepEqual(runs.summary(fresh).newUnlocks,[]);fresh.phase='lost';
 assert.deepEqual(runs.summary(fresh).unlocks.sort(),['helper','reach','tempo']);
 fresh.phase='won';const won=runs.summary(fresh);assert.equal(won.newUnlocks.length,4);
 const advanced=rollSet(48,won.unlocks);assert.deepEqual(advanced.stats,a.stats,'newborn ships are identical');
 assert.ok(won.unlocks.every(id=>advanced.pool.some(x=>x.stats.some(s=>s.id===id))));
 const gm=make(48,{mode:'gm',unlocks:['tempo']});runs.rollDrop(gm,{elite:true});gm.phase='won';
 assert.deepEqual(runs.summary(gm).newUnlocks,[]);assert.deepEqual(runs.summary(gm).unlocks,['tempo']);
 assert.deepEqual(runs.cleanUnlocks(['bogus','tempo','tempo',42]),['tempo']);
});
test('lifesteal uses only consumed damage and cannot bank a heal at full hull or immediately chain several heals',()=>{
 let w,found=false;
 for(let seed=1;seed<=8&&!found;seed++){w=make(seed);for(let i=0;i<40&&!found;i++){
   w.stageTime+=48;const item=runs.rollDrop(w,{elite:true},true);if(!item)continue;
   if(item.stats.some(s=>s.id==='drain')){runs.equipGear(w,item.id);found=runs.stats(w).lifeSteal>0;}
 }}
 assert.ok(found);w.player.hp=w.player.maxHp;assert.equal(runs.onGearHit(w,1e9),false);
 w.player.maxHp=480;w.player.hp=1;assert.equal(runs.onGearHit(w,1e8),false);
 w.stageTime+=1;assert.equal(runs.onGearHit(w,1),false);assert.equal(runs.onGearHit(w,1e7),true);assert.equal(w.player.hp,5);
 assert.equal(runs.onGearHit(w,1e8),false);w.stageTime+=1;assert.ok(runs.onGearHit(w,1e8));assert.equal(w.player.hp,10);
 const last=w.events.filter(x=>x.type==='heal').at(-1);assert.equal(last.value,5);
});
