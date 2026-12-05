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
const full=newState({...fixture,queues:[[{color:0,count:16}],Array.from({length:5},()=>({color:1,count:1})),[]]});
for(let i=0;i<5;i++)assert.ok(dispatch(full,1));
assert.equal(status(full),'stuck');assert.equal(dispatch(full,0),false,'The sixth team cannot enter full slots');
const reserved=newState(fixture);
assert.ok(dispatch(reserved,0,new Set([0,1,2,3])));
assert.equal(reserved.slots[4].color,0);
assert.equal(dispatch(reserved,1,new Set([0,1,2,3])),false);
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
