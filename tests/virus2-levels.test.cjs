'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const levels=require('../app/src/main/assets/virus2/levels.js');
function world(level=1) {
 const w={w:480,h:800,level,enemies:[],bullets:[],events:[],pickups:[],player:{x:240,y:680,hp:3},nextId:1};
 w.emit=(type,x,y,kind,value)=>w.events.push({type,x,y,kind,value});
 w.spawnBullet=b=>w.bullets.push(b);
 w.spawnPickup=(x,y,kind,value)=>w.pickups.push({x,y,kind,value});
 w.spawnEnemy=(type,x=240,y=100)=>{const e={...levels.spec(type,level),id:w.nextId++,x,y,vx:0,vy:0};w.enemies.push(e);return e;};
 w.damageEnemy=(e,damage,kind)=>{if(e.dead)return;e.hp-=damage;if(e.hp<=0){e.dead=true;levels.onDeath(w,e);}};
 return w;
}
function step(w,e,seconds,dt=1/120) {for(let i=0;i<Math.ceil(seconds/dt);i++)levels.updateEnemy(w,e,dt);}
function sim(w,seconds,dt=1/120) {for(let i=0;i<Math.ceil(seconds/dt);i++)for(const e of [...w.enemies])levels.updateEnemy(w,e,dt);}

test('18 named handmade stages; fresh get() data and stable stat metadata',()=>{
 assert.equal(levels.campaignLength,18);assert.equal(levels.count,18);
 const names=new Set();
 for(let n=1;n<=18;n++){const l=levels.get(n);names.add(l.name);assert.equal(l.waves.length,n===1?2:3);assert.ok(l.tip.length>5);}
 assert.equal(names.size,18);
 const a=levels.get(1);a.waves[0].spawns[0].type='changed';assert.equal(levels.get(1).waves[0].spawns[0].type,'mote');
 assert.equal(levels.get(0).level,1);assert.equal(levels.get(NaN).level,1);assert.equal(levels.get(9999).level,999);
});
test('all spawn coordinates, timings, types and budgets are valid',()=>{
 for(let n=1;n<=54;n++){
  const l=levels.get(n),b=levels.budget(n);let total=0;
  for(const w of l.waves){let last=-1;for(const s of w.spawns){assert.ok(s.at>=last);assert.ok(s.at<w.duration);assert.ok(s.x>=40&&s.x<=440);assert.ok(levels.types[s.type]);last=s.at;total++;}}
  assert.equal(b.enemies,total);assert.ok(b.hp>0&&b.hp<12000);assert.ok(b.scheduledSeconds>=20&&b.scheduledSeconds<=70);
 }
});
test('formations enter as groups of 4–5, with support and chain targets close enough to matter',()=>{
 for(const level of [1,4,9,17]){
  const wave=levels.get(level).waves[0];const first=wave.spawns.filter(s=>s.at<0.6);
  assert.equal(first.length,level<4?4:5);
  const xs=first.map(s=>s.x);assert.ok(Math.max(...xs)-Math.min(...xs)<=200);
  assert.ok(wave.spawns.length>=12);
 }
 const w=world(),e=w.spawnEnemy('mote',80,-26);step(w,e,1);assert.ok(e.y>150,'enemy must reach visible combat space quickly');
});
test('teaching ordering: support does not arrive before explained stages; bosses every sixth stage',()=>{
 assert.deepEqual(new Set(levels.budget(1).types),new Set(['mote','volatile']));
 assert.ok(!levels.budget(2).types.includes('dart'));
 assert.ok(levels.budget(3).types.includes('dart'));
 assert.ok(levels.budget(4).types.includes('bulwark'));
 assert.ok(levels.budget(5).types.includes('medic'));
 for(let n=1;n<=18;n++)assert.equal(levels.budget(n).types.includes('queen'),n%6===0);
});
test('late stages are bounded, not exponential HP or speed walls',()=>{
 assert.ok(levels.spec('mote',18).hp<50);
 assert.ok(levels.spec('mote',999).hp<85);
 assert.ok(levels.spec('queen',6).hp>=850&&levels.spec('queen',6).hp<=1100);
 assert.ok(levels.spec('dart',999).speed<82);
});
test('basic enemies descend and stay on field, invalid dt is inert',()=>{
 const w=world(),e=w.spawnEnemy('mote',80,30),old={x:e.x,y:e.y};
 levels.updateEnemy(w,e,NaN);assert.equal(e.y,old.y);
 levels.updateEnemy(w,e,-1);assert.equal(e.y,old.y);
 step(w,e,2);assert.ok(e.y>100);assert.ok(e.x>30&&e.x<450);
 step(w,e,20);assert.equal(e.remove,true);
});
test('dart warns for full 0.95 seconds and locks target instead of tracking',()=>{
 const w=world(),e=w.spawnEnemy('dart',100,146);levels.updateEnemy(w,e,1/60);
 assert.equal(e.phase,'telegraph');assert.equal(e.telegraph.kind,'aim');
 const target=e.aimX,startY=e.y;w.player.x=430;step(w,e,.7);
 assert.equal(e.aimX,target);assert.equal(e.y,startY);assert.equal(e.phase,'telegraph');
 step(w,e,.3);assert.equal(e.phase,'attack');assert.ok(e.y>startY);
 step(w,e,1.2);assert.equal(e.phase,'recover');
});
test('prism fires zero bullets during warning and only three finite aimed bullets after',()=>{
 const w=world(7),e=w.spawnEnemy('prism',240,80);step(w,e,1.75);
 assert.equal(w.bullets.length,0);assert.equal(e.phase,'telegraph');
 const aim=e.aimX;w.player.x=400;step(w,e,.6);assert.equal(w.bullets.length,0);assert.equal(e.aimX,aim);
 step(w,e,.3);assert.equal(w.bullets.length,3);
 for(const b of w.bullets){assert.equal(b.team,'enemy');assert.equal(b.damage,1);assert.ok(b.vy>0);assert.ok(Math.hypot(b.vx,b.vy)<210);}
});
test('prism does not fire backwards at a player above it',()=>{
 const w=world(5),e=w.spawnEnemy('prism',240,400);w.player.y=200;step(w,e,6);assert.equal(w.bullets.length,0);
});
test('bulwark protects at most two ordinary neighbours, never another support shield or boss',()=>{
 const w=world(9),e=w.spawnEnemy('bulwark',240,200);
 for(const [type,x] of [['mote',210],['mote',260],['mote',300],['queen',230],['bulwark',255]])w.spawnEnemy(type,x,210);
 step(w,e,.1);assert.equal(w.enemies.filter(a=>a.guardBy===e.id).length,2);
 assert.ok(!w.enemies.find(a=>a.type==='queen').shield);
 step(w,e,3.3);assert.ok(w.enemies.filter(a=>a.guardBy===e.id&&a.shield>0).length<=2);
});
test('destroying/escaping shield source releases only its own shields',()=>{
 const w=world(9),e=w.spawnEnemy('bulwark',240,200),a=w.spawnEnemy('mote',210,205),other=w.spawnEnemy('mote',100,200);
 other.guardBy=999;other.shield=22;step(w,e,.1);assert.ok(a.shield>0);
 e.dead=true;levels.onDeath(w,e);assert.equal(a.shield,0);assert.equal(other.shield,22);
 assert.equal(w.pickups[0].kind,'energy');
 const w2=world(),s=w2.spawnEnemy('bulwark',200,100),p=w2.spawnEnemy('mote',200,110);step(w2,s,.1);s.y=900;levels.updateEnemy(w2,s,.01);assert.equal(p.shield,0);
});
test('medic announces its pulse and heals bounded amount without exceeding max HP',()=>{
 const w=world(5),e=w.spawnEnemy('medic',240,200),a=w.spawnEnemy('mote',245,300);a.hp=a.maxHp-10;
 // Keep treatment target in range while advancing only medic.
 step(w,e,2.1);assert.equal(a.hp,a.maxHp-10);assert.equal(e.phase,'support');assert.ok(w.events.some(x=>x.type==='support'));
 step(w,e,.8);assert.ok(a.hp>a.maxHp-10&&a.hp<=a.maxHp);assert.ok(w.events.some(x=>x.type==='heal'));
});
test('medics cannot heal bosses or each other',()=>{
 const w=world(5),e=w.spawnEnemy('medic',240,200),a=w.spawnEnemy('medic',245,250),b=w.spawnEnemy('queen',245,250);a.hp=5;b.hp=5;
 step(w,e,3);assert.equal(a.hp,5);assert.equal(b.hp,5);
});
test('volatile chain damages enemies only and death effect is idempotent',()=>{
 const w=world(),e=w.spawnEnemy('volatile',240,200),a=w.spawnEnemy('volatile',260,200),b=w.spawnEnemy('mote',280,200),far=w.spawnEnemy('mote',450,700);
 w.damageEnemy(e,100,'test');assert.ok(e.dead&&a.dead&&b.dead);assert.equal(far.hp,far.maxHp);assert.equal(w.player.hp,3);
 const count=w.events.length;levels.onDeath(w,e);assert.equal(w.events.length,count);
});
test('queen entrance is safe; first shot is preceded by stable target warning',()=>{
 const w=world(6),e=w.spawnEnemy('queen',240,-56);step(w,e,1.5);assert.equal(w.bullets.length,0);
 step(w,e,1.3);assert.equal(w.bullets.length,0);assert.ok(e.y<=145);
 step(w,e,2);assert.ok(w.bullets.length>=5);assert.ok(w.events.some(x=>x.type==='telegraph'));
});
test('queen lane attack leaves large open gaps; second phase does not remove warnings',()=>{
 const w=world(12),e=w.spawnEnemy('queen',240,145);step(w,e,10);
 const gates=w.bullets.filter(x=>x.kind==='gate');assert.equal(gates.length,6);
 const xs=[...new Set(gates.map(x=>x.x))].sort((a,b)=>a-b);assert.equal(xs.length,2);assert.ok(xs[1]-xs[0]>=200);
 e.hp=e.maxHp*.5;step(w,e,.1);assert.ok(w.events.some(x=>x.type==='bossPhase'&&x.value===2));
 const before=w.events.filter(x=>x.type==='telegraph').length;step(w,e,8);assert.ok(w.events.filter(x=>x.type==='telegraph').length>before);
});
test('boss death drops one health pickup and does not repeat',()=>{
 const w=world(6),e=w.spawnEnemy('queen');e.dead=true;levels.onDeath(w,e);levels.onDeath(w,e);
 assert.equal(w.pickups.length,1);assert.equal(w.pickups[0].kind,'heal');
});
test('all enemies withstand 120 mixed simulations with no invalid positions or projectiles',()=>{
 let rand=211;const next=()=>{rand=(Math.imul(rand,1664525)+1013904223)>>>0;return rand/4294967296;};
 const types=Object.keys(levels.types);
 for(let n=0;n<120;n++){
  const w=world(1+n%18);
  for(let k=0;k<7;k++)w.spawnEnemy(types[k],50+next()*380,-40+next()*200);
  w.player.x=30+next()*420;sim(w,18,1/60);
  for(const e of w.enemies){assert.ok(Number.isFinite(e.x)&&Number.isFinite(e.y)&&Number.isFinite(e.hp));assert.ok(e.hp<=e.maxHp);}
  for(const b of w.bullets){for(const key of ['x','y','vx','vy','r','damage','life'])assert.ok(Number.isFinite(b[key]),key);assert.ok(b.r>0&&b.r<=7);}
 }
});
