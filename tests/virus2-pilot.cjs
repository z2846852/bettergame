'use strict';
// Black-box driver shared by regression and local balance checks. Only accepted game
// inputs are used: relative movement translated to a target, and choice indices.
// No ability presses, GM protection, injected damage, synthetic drops or clock skips.
const path=require('node:path');
for(const f of ['levels','weapons','horde','runs','core'])require(path.join(__dirname,'../app/src/main/assets/virus2',f+'.js'));
const {World}=globalThis.V2, round=n=>Math.round(n*100)/100;
const alive=(e,w)=>!e.dead&&e.hp>0&&e.x>=0&&e.x<=w.w&&e.y>=0&&e.y<=w.h;
function movement(w,t) {
 // A continuous, rounded circuit keeps looking for gems; duck into an adjacent
 // open lane when a bullet or pursuer is closing. Never reads the spawn schedule.
 const theta=t*.53, bx=240+162*Math.sin(theta), by=465+170*Math.cos(theta);
 const p=w.player, speed=88, len=Math.hypot(bx-p.x,by-p.y)||1;
 let best=-Infinity,out=null;
 for(let k=-4;k<=4;k++) {
  const a=Math.atan2(by-p.y,bx-p.x)+k*.39;
  const x=Math.max(26,Math.min(454,p.x+speed*Math.cos(a))),y=Math.max(35,Math.min(756,p.y+speed*Math.sin(a)));
  let q=1.8*((x-p.x)*(bx-p.x)+(y-p.y)*(by-p.y))/len;
  for(const e of w.enemies){if(!alive(e,w))continue;let d=Math.hypot(e.x-x,e.y-y)-(e.r||12);q-=Math.max(0,80-d)*2.8;}
  for(const b of w.bullets){if(b.team!=='enemy')continue;let d=Math.hypot(b.x+(b.vx||0)*.12-x,b.y+(b.vy||0)*.12-y);q-=Math.max(0,66-d)*3.1;}
  for(const g of w.pickups){if(g.dead)continue;const d=Math.hypot(g.x-x,g.y-y);q+=Math.max(0,110-d)*(g.kind==='heal'&&p.hp<p.maxHp?1.9:.025);}
  if(q>best){best=q;out={x,y,active:true};}
 }return out;
}
function pilot(seed=7,{mode='run',density=1,starter='ricochet',route='safe',idle=false,fast=false,until=660,cadence=30}={}){
 const w=new World(1,seed,{mode,density,starter,fast}), counts=[], picked=[],gates=[],rewards=[],hits={}, byWave={};
 let auto=0,firstSkill,firstHit,firstKill,firstDraft,boss=false,peak=0,endTime=0,tick=0,target={},firstEnemyDamage=0,spawns=0,combatAlive=w.enemies.length;
 const spawn=w.spawnEnemy;w.spawnEnemy=function(...args){spawns++;return spawn.apply(this,args);};spawns+=combatAlive;
 const sample=()=>{const n=w.enemies.filter(e=>alive(e,w)).length;peak=Math.max(peak,n);return n;};counts.push(sample());
 for(;tick<Math.ceil((until+10)*cadence)&&w.stageTime<until&&!['won','lost'].includes(w.phase);tick++){
  let choice;
  if(w.phase==='upgrade'){let prefs=[starter,'power','haste','arc','lance','armor'];let selected=-1;
   for(const p of prefs){selected=w.choices.findIndex(c=>c.itemId===p||c.id===p);if(selected>=0)break}
   choice=Math.max(0,selected);firstDraft??=w.stageTime;picked.push({id:w.choices[choice].id,item:w.choices[choice].itemId,category:w.choices[choice].category,rank:w.choices[choice].nextRank,time:round(w.stageTime),reason:w.draftReason,wave:w.wave});
  }else if(w.phase==='route'){choice=w.choices.findIndex(c=>c.id===route);if(choice<0)throw Error('route not offered: '+route);gates.push(w.wave);}
  if(!idle&&tick%Math.max(1,Math.round(cadence/8))===0)target=movement(w,w.stageTime);
  w.update(1/cadence,{...target,choice});endTime=w.stageTime;
  for(const e of w.events){
   if(e.type==='hit'&&e.value>0&&e.x>=0&&e.x<=w.w&&e.y>=0&&e.y<=w.h){firstHit??=e.time;hits[e.kind]=(hits[e.kind]||0)+1;if(e.time<=60)firstEnemyDamage+=e.value;}
   if(e.type==='kill'&&e.x>=0&&e.x<=w.w&&e.y>=0&&e.y<=w.h)firstKill??=e.time;
   if(e.type==='skill'){firstSkill??=e.time;auto++;}
   if(e.type==='route-reward')rewards.push(e.kind);
  }w.events.length=0;
  if(w.enemies.some(e=>e.boss||e.type==='queen'))boss=true;
  if(Math.floor(endTime+1e-7)>=counts.length){const n=sample();counts.push(n);(byWave[w.wave]??=[]).push(n);}
 }
 const summarize=a=>{const b=[...a].sort((x,y)=>x-y);return{peak:Math.max(0,...a),median:b[Math.floor(a.length/2)]||0,mean:round(a.reduce((x,y)=>x+y,0)/(a.length||1)),empty:a.filter(x=>x===0).length};};
 const arm=globalThis.V2.runs.armory?globalThis.V2.runs.armory(w):null;
 return {seed,starter,route,mode,end:w.phase,time:round(endTime),kills:w.kills,hp:w.player.hp,eligible:w.getRunSummary().bestEligible,spawns,boss,auto,firstSkill,firstHit,firstKill,firstDraft,t0:counts[0],t1:counts[1],t3:counts[3],first30:summarize(counts.slice(0,31)),first60:summarize(counts.slice(0,61)),peak,firstMinuteDps:round(firstEnemyDamage/Math.min(60,endTime||1)),later:summarize([...(byWave[4]||[]),...(byWave[5]||[])]),gates,rewards,picked,arm:arm?JSON.parse(JSON.stringify(arm)):null,hits};
}
module.exports={pilot};
if(require.main===module){for(const arg of process.argv.slice(2)){console.time(arg);const [seed,starter,route,until,idle,mode,density,pace]=arg.split(',');console.log(JSON.stringify(pilot(Number(seed),{fast:pace==='fast',starter,route,until:until?Number(until):undefined,idle:idle==='idle',mode,density:density?Number(density):undefined})));console.timeEnd(arg);}}
