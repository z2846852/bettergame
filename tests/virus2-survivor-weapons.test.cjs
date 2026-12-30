'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const weapons=require('../app/src/main/assets/virus2/weapons.js');
const catalog=weapons.survivorCatalog;
const multipliers={damage:1,cooldown:1,area:1,duration:1,secondaryPower:1};
globalThis.V2.runs={armory:w=>w.arm,stats:w=>({...multipliers,...w.stats})};
function world(id,rank=1){
 const w={w:480,h:800,wave:1,stageTime:1,phase:'playing',run:{},stats:{},arm:{weapons:{[id]:rank},secondary:{id:'needle',rank:1}},
  player:{x:240,y:400,weapon:id,hp:3,maxHp:3,energy:0,maxEnergy:100,damage:12},enemies:[],bullets:[],events:[],hits:[],
  spawnBullet(b){this.bullets.push(b);return b;},emit(type,x,y,kind,value){this.events.push({type,kind,value});},
  damageEnemy(e,amount,kind,meta){e.hp-=amount;this.hits.push({id:e.id,amount,kind,meta,at:this.stageTime});}};
 weapons.init(w);return w;
}
function enemy(w,x,y,hp=10000){const e={x,y,id:w.enemies.length+1,type:'orb',r:8,hp};w.enemies.push(e);return e;}
function frame(w,secs=.017,input={}){for(let i=0;i<Math.ceil(secs*120);i++){w.stageTime+=1/120;weapons.update(w,1/120,input);}}
const hits=(w,kind)=>w.hits.filter(h=>h.kind===kind);
test('eighteen real survivor starters; three original campaign loadouts remain independent',()=>{
 assert.equal(catalog.weapons.length,18);assert.equal(catalog.secondary.length,8);assert.equal(weapons.loadouts.length,3);
 assert.equal(new Set(catalog.weapons.map(x=>x.evolution)).size,18);
 for(const x of catalog.weapons)assert.equal(world(x.id).player.weapon,x.id);
});
test('prism targets below the ship, rebounds on the lower wall and splits just once at maximum rank',()=>{
 const w=world('ricochet',5);enemy(w,241,589);frame(w);const b=w.bullets.find(x=>x.kind==='ricochet');
 assert.ok(b.vy>0);b.x=240;b.y=799;weapons.updateBullet(w,b);assert.ok(b.vy<0);
 assert.equal(w.bullets.filter(x=>x.kind==='shard').length,3);weapons.onHit(w,b,w.enemies[0]);
 assert.equal(w.bullets.filter(x=>x.kind==='shard').length,3);
 const low=world('ricochet',4);enemy(low,240,590);frame(low);weapons.onHit(low,low.bullets[0],low.enemies[0]);
 assert.ok(!low.bullets.some(x=>x.kind==='shard'));
});
test('outer reverse orbit blades are live collision zones at rank 5, not just a color change',()=>{
 for(const r of [4,5]){
  const w=world('orbit',r);enemy(w,355,400);frame(w,.1);
  assert.equal(hits(w,'orbit').length>0,r===5);
  assert.equal(w.weaponFx.filter(f=>f.type==='orbit'&&f.boosted).length,r===5?4:0);
 }
});
test('singularity displaces a crowd before impact; max-rank second collapse hits again',()=>{
 for(const r of [4,5]){
  const w=world('implosion',r);const left=enemy(w,180,250);enemy(w,195,250);enemy(w,200,249);const x=left.x;
  frame(w,.2);assert.notEqual(left.x,x);assert.equal(hits(w,'implosion').length,0);
  frame(w,.7);assert.equal(hits(w,'implosion').filter(e=>e.id===left.id).length,r===5?2:1);
 }
});
test('arc forks into separate targets, never repeatedly damages one enemy in the same discharge',()=>{
 const w=world('arc',5);for(const x of [237,226,213,200,187,174,161,148])enemy(w,x,300);
 frame(w);const records=hits(w,'arc');assert.equal(records.length,8);assert.equal(new Set(records.map(h=>h.id)).size,8);
});
test('lance pierces an entire row and only the evolved crossbeam hits an off-axis foe',()=>{
 for(const r of [4,5]){
  const w=world('lance',r);enemy(w,240,360);enemy(w,240,290);const outside=enemy(w,310,360);
  frame(w,.26);assert.equal(hits(w,'lance').some(h=>h.id===outside.id),r===5);
 }
});
test('nova propagates through space; evolved return wave can sweep surviving enemies twice',()=>{
 for(const r of [4,5]){
  const w=world('nova',r);const near=enemy(w,270,400),far=enemy(w,348,400);
  frame(w,.10);assert.equal(hits(w,'nova').filter(h=>h.id===near.id).length,1);
  assert.equal(hits(w,'nova').filter(h=>h.id===far.id).length,0);
  frame(w,.85);assert.equal(hits(w,'nova').filter(h=>h.id===far.id).length,r===5?2:1);
 }
});
test('meter holds with no targets; all six release automatically without manual input',()=>{
 for(const {id} of catalog.weapons){
  const w=world(id);w.player.energy=100;frame(w,.2);assert.equal(w.player.energy,100);
  enemy(w,230,350);frame(w,.18);assert.equal(w.events.filter(x=>x.type==='skill').length,1);
  assert.ok(w.player.energy<5);frame(w,.2,{skill:true});assert.equal(w.events.filter(x=>x.type==='skill').length,1);
 }
});
test('needle, drone and mine have independent mechanics; growth multipliers affect real attacks',()=>{
 for(const {id} of catalog.secondary){
  const w=world('lance');w.arm.secondary={id,rank:3};w.stats={secondaryPower:1.8};
  enemy(w,240,260);frame(w,.4);
  if(id==='mine')assert.ok(hits(w,'mine').length>0);
  else if(id==='drone')assert.ok(w.bullets.filter(b=>b.kind==='drone'&&b.homing>0).length>=2);
  else if(id==='drum')assert.ok(hits(w,'nova').length);else if(id!=='needle')assert.ok(w.bullets.some(b=>b.kind===id&&b.damage>0));else assert.ok(w.bullets.some(b=>b.kind==='needle'&&b.damage>12&&b.pierce===2));
 }
 const low=world('ricochet'),high=world('ricochet');
 high.stats={damage:1.5,cooldown:.6,area:1.3,duration:1.2};
 for(const w of [low,high]){enemy(w,240,200);frame(w,1.65);}
 const a=low.bullets.filter(b=>b.kind==='ricochet'),b=high.bullets.filter(b=>b.kind==='ricochet');
 assert.ok(b.length>a.length);assert.ok(b[0].damage>a[0].damage&&b[0].r>a[0].r&&b[0].life>a[0].life);
});

test('no weapon locks an entering spawn or drains the meter before its center is visibly inside every edge',()=>{
 for(const {id} of catalog.weapons){
  const w=world(id,5);w.player.energy=100;
  for(const [x,y] of [[240,-1],[-2,388],[485,375],[230,802]])enemy(w,x,y);
  frame(w,.65);assert.equal(w.hits.length,0);assert.equal(w.bullets.length,0);
  assert.equal(w.events.filter(x=>x.type==='skill').length,0);assert.equal(w.player.energy,100);
  const real=enemy(w,240,310);assert.ok(weapons.survivorTargetVisible(w,real));
  frame(w,.17);assert.equal(w.events.filter(x=>x.type==='skill').length,1);
 }
});
test('six evolved weapons through a high-density fixed-step minute bound transient state and do not depend on button events',()=>{
 const w=world('ricochet',5);
 for(const {id} of catalog.weapons)w.arm.weapons[id]=5;
 w.arm.secondary={id:'mine',rank:3};w.stats={cooldown:.62,duration:1.55,area:1.4};
 for(let i=0;i<210;i++)enemy(w,18+(i*47)%440,18+(i*81)%760,5000000);
 let peakFields=0,peakFx=0;
 for(let tick=0;tick<7200;tick++){
  weapons.update(w,1/120,{});peakFields=Math.max(peakFields,w._survivorWeapons.fields.length);
  peakFx=Math.max(peakFx,w.weaponFx.length);w.bullets.length=0;w.hits.length=0;
 }
 assert.ok(peakFields>1&&peakFields<20,'peak fields '+peakFields);
 assert.ok(peakFx>6&&peakFx<60,'peak FX '+peakFx);assert.ok(w.events.filter(e=>e.type==='skill').length>=4);
});

test('opening instant weapons leave a readable occupied frame before their first automatic hit',()=>{
 for(const id of ['arc','lance']){const w=world(id);w.stageTime=0;enemy(w,240,300);frame(w,.12);assert.equal(w.hits.length,0);frame(w,.07);assert.ok(w.hits.length>0);}
});

test('outside-range enemies stay visible and can approach; no map-wide auto attack at a distance',()=>{
 for(const {id} of catalog.weapons){
  const w=world(id,5);w.stats.area=2;w.player.energy=100;const e=enemy(w,20,35);
  frame(w,.65);assert.equal(w.hits.length+w.bullets.length,0);assert.equal(w.player.energy,100);
  e.x=261;e.y=375;frame(w,.12);assert.equal(w.events.filter(e=>e.type==='skill').length,1);
 }
});
test('magic double-hit is two real timed passes: moving aside evades the second; walking in can take it instead',()=>{
 const w=world('lance');const aligned=enemy(w,240,355),evades=enemy(w,240,310),enters=enemy(w,340,313);
 frame(w,.035);assert.equal(hits(w,'lance').length,2);
 evades.x=350;enters.x=240;frame(w,.14);
 const h=hits(w,'lance').filter(x=>x.id===aligned.id);
 assert.deepEqual(h.map(x=>x.meta.strike),[1,2]);assert.ok(h[1].at-h[0].at>=.115);
 assert.equal(h[1].meta.element,'fracture');assert.equal(hits(w,'lance').filter(x=>x.id===evades.id).length,1);
 assert.equal(hits(w,'lance').find(x=>x.id===enters.id).meta.strike,2);
});
test('elemental effects come from reported real impacts, never just visual events',()=>{
 for(const [id,tag] of [['nova','frost'],['implosion','fire'],['arc','shock']]){
  const w=world(id,4);enemy(w,240,355);frame(w,.66);
  assert.ok(hits(w,id).some(x=>x.meta.element===tag));
  if(id==='arc')assert.deepEqual(hits(w,id).map(x=>x.meta.strike),[1,2]);
 }
});

test('real core records independently timed lance damage, HP delta and actual fracture on the same enemy',()=>{
 const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
 const ctx=vm.createContext({});
 for(const file of ['levels','weapons','horde','runs','core']){
  const p=path.join(__dirname,'../app/src/main/assets/virus2',file+'.js');
  vm.runInContext(fs.readFileSync(p,'utf8'),ctx,{filename:p});
 }
 const {World,weapons:real}=ctx.V2, w=new World(1,712,{mode:'run',starter:'lance'});
 w.enemies.length=0;w.events.length=0;w.player.energy=0;
 const e=w.spawnEnemy('mote',w.player.x,w.player.y-60,{hp:400,shield:0});
 const before=e.hp;
 for(let i=0;i<38;i++){w.stageTime=w.time=(i+1)/120;real.update(w,1/120,{});}
 const impacts=w.events.filter(v=>v.type==='hit'&&v.kind==='lance'&&v.enemyId===e.id);
 assert.equal(impacts.length,2);assert.equal(impacts[0].strike,1);assert.equal(impacts[1].strike,2);
 assert.ok(impacts[1].time-impacts[0].time>=.115);assert.ok(impacts[1].hp<impacts[0].hp);
 assert.ok(impacts.every(x=>x.amount>=500&&x.series===2));
 assert.equal(before-e.hp,impacts.reduce((sum,x)=>sum+x.amount,0));
 assert.ok(e.statuses.fracture>w.stageTime);assert.equal(impacts[1].element,'fracture');
});
