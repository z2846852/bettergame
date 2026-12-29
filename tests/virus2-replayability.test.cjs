'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {pilot}=require('./virus2-pilot.cjs');
function complete(r){
 assert.equal(r.end,'won',JSON.stringify({starter:r.starter,seed:r.seed,t:r.time,hp:r.hp,kills:r.kills}));
 assert.ok(r.time>=471 && r.time<=720,'real active clock, six 80-second sectors then queen');
 assert.deepEqual(r.gates,[2,4]);assert.ok(r.eligible&&r.boss);
 assert.ok(r.auto>=6,'at least one genuine charged discharge per sector without any button');
 assert.ok(r.picked.filter(x=>x.reason==='xp').length>=8);assert.ok(r.picked.some(x=>x.rank===5&&x.category==='weapon'),'a real main weapon evolves through choices');
 assert.deepEqual(r.picked.filter(x=>x.category==='relic').map(x=>x.wave),[1,3,5]);
 assert.ok(r.firstDraft>=5&&r.firstDraft<=25,'room to fight before an achievable first decision');
 assert.ok(r.t0>=18&&r.t3>=10,'actual on-screen horde, not just immediate off-screen spawns');
 assert.ok(r.firstKill<=6&&r.firstHit<=6&&r.firstKill>0);
 assert.ok(r.first30.median>=8&&r.first60.median>=8&&r.first60.peak>=18);
 assert.ok(r.later.mean>=4&&r.later.empty<40,'late sectors must keep supplying targets beyond a single spike');
 }
test('unassisted, deterministic survivor run reaches and kills the queen; evolution and safe/risk routes earned in-game',()=>{
 const a=pilot(7),b=pilot(19,{starter:'arc',route:'risk'});complete(a);complete(b);
 assert.equal(b.rewards.length,2);assert.notDeepEqual(a.picked.map(x=>x.id),b.picked.map(x=>x.id));
 const early=pilot(7,{until:30}),replayed=pilot(7,{until:30});assert.deepEqual(replayed,early);
});
test('GM density changes actual spawn/visible counts in the same fixed time interval; no regular best',()=>{
 const xs=[.5,1,3].map(density=>pilot(7,{mode:'gm',density,until:18}));
 for(const r of xs)assert.equal(r.eligible,false);
 assert.ok(xs[1].spawns>1.3*xs[0].spawns);assert.ok(xs[2].spawns>1.6*xs[1].spawns);
 assert.ok(xs[2].peak>xs[1].peak&&xs[1].peak>xs[0].peak);
});
test('remaining stationary is not equivalent to taking a route and dodging',()=>{
 const r=[7,31].map(seed=>pilot(seed,{idle:true,until:470}));assert.ok(r.every(x=>x.end==='lost'&&x.hp===0));
});
