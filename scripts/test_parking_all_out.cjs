'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const dir = path.join(root, 'app/src/main/assets/puzzles/parking');
const { face, tryExit, blockers, rescueContract, won, mount } = require(path.join(dir, 'js/all-out.js'));
const box = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(dir, 'js/puzzles-data.js'), 'utf8'), box);
const levels = JSON.parse(JSON.stringify(box.window.PARKPLATZ_PUZZLES));
assert.equal(levels.length, 100);
const puzzle = [{orient:'H', row:1, col:0, len:2, dir:1}, {orient:'V', row:0, col:3, len:2, dir:-1}];
assert.equal(tryExit(puzzle,0).cars,puzzle,'Cannot move backwards or through the blocker');
assert.equal(tryExit(puzzle,0).gap,1,'Can animate up to the blocker without changing positions');
const oneLeft = tryExit(puzzle,1).cars;
assert.equal(oneLeft.length,1);
assert.equal(won(oneLeft),false);
assert.equal(won(tryExit(oneLeft,0).cars),true);
assert.equal(puzzle.length,2,'Undo snapshot is not mutated');
for (const [index,level] of levels.entries()) {
 let cars=face(level.vehicles,index);
 assert.ok(cars,'No cycle in the fixed-direction layout for level '+level.id);
 assert.deepEqual(cars.map(({dir,...car})=>car),level.vehicles,'Old positions and vehicle IDs stay unchanged');
 assert.deepEqual(face(level.vehicles,index),cars,'Directions must be deterministic');
 assert.ok(cars.some((c,i)=>!tryExit(cars,i).exited),'Must require clearing at least one blocker');
 while(cars.length){
  const next=cars.findIndex((c,i)=>tryExit(cars,i).exited);
  assert.notEqual(next,-1,'Any currently legal exit can be taken without deadlock');
  cars=tryExit(cars,next).cars;
 }
 assert.ok(won(cars));
}
// Exercise the mounted buttons, animation callback and undo without Android.
const nodes=new Map(), labels=new WeakMap();
const node=()=>({clientWidth:360,children:[],style:{setProperty(){}},focus(){},
 classList:{items:new Set(),add(k){this.items.add(k);},remove(k){this.items.delete(k);},toggle(k,v){v?this.add(k):this.remove(k);}},
 setAttribute(k,v){if(k==='aria-label')labels.set(this,v);},replaceChildren(...v){this.children=v;},querySelector(){return this.children[0];},
 animate(frames){this.frames=frames;const target=this;return this.animation={cancel(){target.animation=null;}};}
});
const element=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);};
global.document={getElementById:element,createElement:node,documentElement:{lang:'zh'},activeElement:null};
global.localStorage={value:'0',getItem(){return this.value;},setItem(k,v){this.value=v;}};
global.matchMedia=()=>({matches:false});
mount(levels,{back(){}}).open();
const board=element('allout-board'), planned=face(levels[0].vehicles,0);
const blocked=planned.findIndex((c,i)=>!tryExit(planned,i).exited);
const clear=planned.findIndex((c,i)=>tryExit(planned,i).exited);
const b=board.children[blocked], c=board.children[clear];
assert.match(labels.get(b),/向[上下左右]开/);
assert.match(b.innerHTML,/<svg/);
b.onclick();
assert.ok(b.classList.items.has('bump'),'Blocked tap has an explicit collision animation');
assert.match(element('allout-feedback').textContent,/前面有车/);
c.onclick();
assert.equal(c.animation,undefined,'A second tap cannot race the current animation');
b.animation.onfinish();
assert.equal(board.children.length,planned.length);
c.onclick();
assert.ok(c.classList.items.has('driving'),'Open tap immediately animates departure');
c.animation.onfinish();
assert.equal(board.children.length,planned.length-1);
element('allout-undo').onclick();
assert.equal(board.children.length,planned.length);
global.matchMedia=()=>({matches:true});
board.children[clear].onclick();
assert.equal(board.children.length,planned.length-1,'Reduced motion performs the same action without animation');
const html = fs.readFileSync(path.join(dir,'index.html'),'utf8');
const original = fs.readFileSync(path.join(dir,'js/game.js'),'utf8');
assert.ok(html.indexOf('id="btn-allout"') < html.indexOf('id="btn-play"'));
assert.ok(!html.includes('id="allout-prev-move"'),'No reverse control');
assert.ok(original.includes("if (v.target && v.col === goalCol) startWin()"),'Classic goal stays untouched');
assert.ok(original.includes("setScreen('allout'); allOut.open()"));
console.log('Parking: 100 directional solutions; mounted collision, drive-out, undo and reduced motion; classic preserved.');

let rescueReady=0;
for(const [index,level] of levels.entries()){
 const lot=face(level.vehicles,index).map((c,i)=>({...c,id:'r'+i,number:i+1}));
 const goal=rescueContract(lot,index);
 if(!goal)continue;
 rescueReady++;
 assert.deepEqual(rescueContract(lot,index),goal);
 const map=new Set();
 function visit(i){if(map.has(i))return;map.add(i);blockers(lot,i).forEach(visit);}
 visit(goal.index);assert.equal(map.size,goal.par);
 let queue=lot.slice(), count=0;
 while(queue.some(v=>v.id===goal.id)){
  const i=queue.findIndex(v=>map.has(lot.indexOf(v))&&tryExit(queue,queue.indexOf(v)).exited);
  assert.ok(i>=0);
  queue=tryExit(queue,i).cars;count++;
 }
 assert.equal(count,goal.par,'exact minimum in level '+(index+1));
}
assert.ok(rescueReady>=80,'Optional rescue available on most lots');
const reset=element('allout-reset');reset.onclick();element('allout-rescue').onclick();
assert.match(element('allout-contract').textContent,/优先放行/);
assert.ok(board.children.some(car=>car.className.includes('rescue-car')));
console.log('Parking: '+rescueReady+' independently solvable rescue targets with exact placement dependencies.');
import('./test_shove_shift.mjs').catch(error=>{console.error(error);process.exitCode=1;});
