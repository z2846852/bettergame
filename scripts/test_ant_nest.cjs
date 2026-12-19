'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const game=require('../app/src/main/assets/puzzles/ants/engine.js');
const {frontier,newState,dispatch,settle,status,generate,verify}=game;
const ring=[0,0,0,0,0, 0,-1,-1,-1,0, 0,-1,1,-1,0, 0,-1,-1,-1,0, 0,0,0,0,0];
const fixture={w:5,h:5,board:ring,tiles:17,queues:[[{color:0,count:16}],[{color:1,count:1}],[]]};
const r=newState(fixture);
assert.equal(frontier(ring,5,5).order.includes(12),false,'Sealed interior is not accessible');
assert.ok(dispatch(r,1));assert.equal(settle(r).length,0);
assert.equal(r.slots[0].left,1,'A team which cannot reach its tile stays in the slot');
assert.ok(dispatch(r,0));while(settle(r).length){}
assert.equal(status(r),'won','When an outside team opens a path, the waiting team resumes');
const inFlight=newState(fixture);inFlight.board[10]=-1;
assert.ok(game.reachable(inFlight).order.includes(12),'Cleared corridor reaches the center');
assert.ok(!game.reachable(inFlight,{blocked:[10]}).order.includes(12),'A tile reserved but not lifted still blocks the trail');
inFlight.gate=[12];
assert.ok(!game.reachable(inFlight,{holdGate:true}).order.includes(12),'Final green block must return before ants pass the gate');
const line=newState(fixture);
assert.ok(dispatch(line,1));assert.ok(dispatch(line,0));
assert.deepEqual(settle(line,1,{slot:0}),[],'Another team cannot cut ahead while a line is active');
assert.deepEqual(settle(line,1,{slot:1,useRoute:()=>false}),[],'An arriving worker cannot silently start a separate lane');
assert.equal(settle(line,1,{slot:1})[0].slot,1);
const two=newState({...fixture,board:[0,1],w:2,h:1,tiles:2,queues:[[{color:0,count:1}],[{color:1,count:1}],[]]});
assert.ok(dispatch(two,0));assert.ok(dispatch(two,1));
assert.equal(settle(two,1,{slot:1})[0].slot,1,'A later pad can move independently of the first pad');
assert.equal(settle(two,1,{slot:0})[0].slot,0);
const full=newState({...fixture,queues:[[{color:0,count:16}],Array.from({length:5},()=>({color:1,count:1})),[]]});
for(let i=0;i<5;i++)assert.ok(dispatch(full,1));
assert.equal(status(full),'stuck');assert.equal(dispatch(full,0),false,'The sixth team cannot enter full slots');
const reserved=newState(fixture);
assert.ok(dispatch(reserved,0,new Set([0,1,2,3])));
assert.equal(reserved.slots[4].color,0);
assert.equal(dispatch(reserved,1,new Set([0,1,2,3])),false);
const spider=generate(1000),lock=newState(spider);
assert.equal(lock.lockLeft,30);
assert.equal(lock.board.filter(c=>c===2).length,30,'The gate requires thirty physical green blocks');
assert.ok(!game.reachable(lock).order.some(i=>lock.board[i]===2),'No green block is reachable at the start');
for(let i=0;i<3;i++)assert.ok(dispatch(lock,i));
assert.deepEqual(settle(lock,12),[],'Dispatching green ants does not advance the lock through blocked paths');
assert.equal(lock.lockLeft,30);
assert.equal(lock.slots.filter(Boolean).length,3);
let paid=0;
for(const col of spider.plan.slice(3)){
 assert.ok(dispatch(lock,col),'Other colors can go before the lock opens');
 let jobs;
 while((jobs=settle(lock,1)).length){
  for(const job of jobs){
   if(job.gateTile){assert.equal(job.color,2);assert.ok(job.route.length>=1);paid++;}
  }
  assert.equal(lock.lockLeft,30-paid,'Only real green tile pickups advance the lock');
 }
}
assert.equal(paid,30);assert.equal(status(lock),'won');
const signatures=new Set();
let deadlocks=0;
for(let i=1;i<=game.COUNT;i++){
 const l=generate(i);assert.ok(!l.fallback&&verify(l),'Canonical solution for level '+i);
 assert.equal(l.tiles,l.board.filter(x=>x>=0).length);
 assert.equal(l.tiles,l.queues.flat().reduce((n,b)=>n+b.count,0));
 const board=l.board.join(',')+'|'+l.w;
 assert.ok(!signatures.has(board),'No duplicate board');signatures.add(board);
 if(i%5===0){
  const s=newState(l);
  for(let t=0;t<l.plan.length&&status(s)==='ready';t++){
   const choices=[2,1,0].filter(c=>s.queues[c].length);
   if(!dispatch(s,choices[0]))break;
   while(settle(s,16).length){}
  }
  if(status(s)==='stuck')deadlocks++;
 }
}
assert.ok(deadlocks>0,'Wrong orders in generated levels can create real deadlocks');
const home=fs.readFileSync(path.resolve(__dirname,'../app/src/main/java/com/z2846852/better/MainActivity.java'),'utf8');
const activity=fs.readFileSync(path.resolve(__dirname,'../app/src/main/java/com/z2846852/better/WebGamesActivity.java'),'utf8');
assert.ok(home.includes('"puzzle_ants"')&&activity.includes('/assets/puzzles/ants/index.html'));
console.log(game.COUNT+' unique, solver-verified boards; '+deadlocks+' real deadlocks in 240 bad-order trials.');

{
 // Old saves have no recallUsed flag. A waiting team can exit, not an active
 // collector, and the transfer never changes tile inventory or lock counts.
 const s=newState(fixture);
 assert.deepEqual(game.scout(s),[{color:0,count:16,open:16},{color:1,count:1,open:0},null]);
 assert.ok(dispatch(s,1));const before=game.clone(s);
 assert.equal(game.canRecall(s,0),true);
 const recalled=game.recall(s,0);assert.deepEqual(recalled,{col:1,color:1,count:1});
 assert.equal(s.slots[0],null);assert.equal(s.left,before.left);
 assert.deepEqual(s.board,before.board);assert.equal(s.lockLeft,before.lockLeft);
 assert.equal(s.queues.flat().reduce((sum,team)=>sum+team.count,0),s.left);
 assert.equal(game.recall(s,0),null);
 assert.ok(dispatch(s,1));assert.equal(game.canRecall(s,0),false);
 assert.equal(game.recall(s,0),null,'one recall per level');
 assert.equal(game.clone(s).recallUsed,true);
 const active=newState(fixture);dispatch(active,0);
 assert.equal(game.recall(active,0),null,'active team cannot be recalled');
}
console.log('Ant nest: immediate reachability scout and one quota-preserving recall passed.');
