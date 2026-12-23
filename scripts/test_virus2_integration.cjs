'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const testDir = path.resolve(__dirname, '../tests');
const suites = fs.readdirSync(testDir).filter(f => /^virus2-.*\.test\.cjs$/.test(f)).map(f=>path.join(testDir,f));
assert.ok(suites.length >= 4, 'dedicated engine/weapons/enemy/audio tests must be present');
cp.execFileSync(process.execPath, ['--test', ...suites], {stdio:'inherit'});
cp.execFileSync(process.execPath, [path.join(__dirname, 'test_virus2_shell.mjs')], {stdio:'inherit'});
const root = path.resolve(__dirname, '../app/src/main/assets/virus2');
for (const file of ['levels.js','weapons.js','core.js','render.js','audio.js','app.js','index.html','style.css']) {
  assert.ok(fs.statSync(path.join(root,file)).size > 0, `${file} required`);
}
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const scripts=[...html.matchAll(/<script[^>]+src=["']([^"']+)["']/g)].map(m=>m[1]);
for(const f of scripts) assert.ok(!/^(?:https?:|\/\/|\/)/i.test(f)&&fs.existsSync(path.join(root,f)), `offline script: ${f}`);
for(const f of ['levels.js','weapons.js','core.js']) require(path.join(root,f));
const {World,levels}=globalThis.V2;
assert.equal(typeof World,'function');
const inspect = w => {
  assert.ok([w.player.x,w.player.y,w.player.hp,w.player.energy,w.score].every(Number.isFinite));
  for (const o of [...w.enemies,...w.bullets,...w.pickups]) assert.ok(Number.isFinite(o.x)&&Number.isFinite(o.y));
  assert.ok(w.player.x>=0&&w.player.x<=480&&w.player.y>=0&&w.player.y<=800);
  assert.ok(w.player.hp>=0&&w.player.hp<=w.player.maxHp);
};
function run(level,seed,smart,weapon){
 const w=new World(level,seed); w.player.weapon=weapon; let skillLast=false, steps=0,kills=0,upgrades=0,shots=0,end;
 for (;steps<60*180;steps++){
  let x=w.player.x,y=660;
  if(smart&&w.enemies.length){
   const live=w.enemies.filter(e=>!e.dead&&e.hp>0&&e.y<y-20).sort((a,b)=>Math.abs(a.y-y)-Math.abs(b.y-y));
   if(live.length) x=live[0].x;
  }
  if(smart){
   // Select a plausible safe lane, without modifying the game or using invulnerability cheats.
   for(const r of w.bullets){if(r.team==='enemy'&&r.y>y-125&&r.y<y+35&&Math.abs(r.x-x)<48){x+=x<240?82:-82;}}
   for(const e of w.enemies){if(e.y>y-65&&e.y<y+45&&Math.abs(e.x-x)<e.r+25){x+=x<240?100:-100;}}
  }
  x=Math.max(30,Math.min(450,x));
  const skill=smart&&w.player.energy>=w.player.maxEnergy&&!skillLast;skillLast=skill;
  w.update(1/60,{x,y,active:smart,skill,choice:w.phase==='upgrade'?0:null});
  for(const event of w.events){if(event.type==='kill')kills++;if(event.type==='upgrade-picked')upgrades++;if(event.type==='shot'||event.type==='fire')shots++;}
  w.events.length=0;
  if(steps%60===0) inspect(w);
  if(w.phase==='won'||w.phase==='lost'){end=w.phase;break;}
 }
 inspect(w); assert.ok(end, `stage ${level} must finish within 180s`); assert.ok(shots>0,'real shooting occurred');
 return {level,seed,smart,weapon,end,seconds:Math.round(steps/60),hp:w.player.hp,kills,upgrades,leaks:w.leaks,score:w.score};
}
const results=[];
for(const level of [1,2,3,5,10,15]){
 const spec=levels.get(level);assert.ok(spec.waves.length>0); for(const wave of spec.waves) assert.ok(wave.duration>0&&wave.spawns.length>0);
 for(const weapon of ['ricochet','orbit','implosion']) for(const seed of [1,99]) results.push(run(level,seed,true,weapon));
}
console.log(JSON.stringify(results,null,2));
for (const weapon of ['ricochet','orbit','implosion']) assert.ok(results.some(r=>r.level===1&&r.weapon===weapon&&r.end==='won'), 'first stage must be winnable with each secondary');
const idle = [10,15,18].map(level => run(level,99,false,'ricochet'));
console.log('Idle later stages:',JSON.stringify(idle));
assert.ok(idle.some(r=>r.end==='lost'), 'later stages must require active play');
assert.ok(results.some(r=>r.kills>0),'real enemies killed');
console.log('Virus 2 integrated offline assets and 36 deterministic combat sessions + idle checks OK');
