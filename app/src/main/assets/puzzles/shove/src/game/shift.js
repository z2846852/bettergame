import { TILE } from './grid.js';
import { DIRECTIONS, isWalkable } from './state.js';

// Original hand-built shift boards: unlike the open random rooms these use
// interior walls, competing routes and turnaround bays. Existing shared
// random seeds and difficulties remain unchanged.
export const SHIFT_JOBS = [
 {name:'双车道',goal:7,tip:'两箱共用中间通道，别先堵住自己的站位。',layout:[
  '########','# ..   #','#   #  #','# $$   #','# #   @#','#      #','########']},
 {name:'转角补给',goal:5,tip:'中间墙挡住直推，先给两箱留出转向的空间。',layout:[
  '#########','# . # . #','#   #   #','# $   $ #','#   #   #','#   @   #','#########']},
 {name:'最后一班',goal:8,tip:'两道隔墙之间要绕行；送入侧仓前先检查转身路线。',layout:[
  '#########','#  .    #','# #   . #','#  $$   #','# #   # #','# .  $ @#','#       #','#########']},
];
export function loadJob(i){
 const job=SHIFT_JOBS[i];if(!job)return null;
 let player;const boxes=[];
 const grid=job.layout.map((row,y)=>[...row].map((c,x)=>{
  if(c==='@')player={x,y};
  if(c==='$')boxes.push({x,y});
  return c==='#'?TILE.WALL:c==='.'?TILE.TARGET:TILE.FLOOR;
 }));
 return {grid,player,boxes};
}
export function deadSquares(grid) {
 const cols=grid[0].length, seen=new Set(), queue=[];
 function add(x,y){
  const k=y*cols+x;if(seen.has(k))return;
  seen.add(k);queue.push({x,y});
 }
 for(let y=0;y<grid.length;y++)for(let x=0;x<cols;x++)if(grid[y][x]===TILE.TARGET)add(x,y);
 // Reverse a legal push: box predecessor AND player bracing tile must be floor.
 // Ignore other boxes/player placement, so we only warn about provably dead cells.
 for(let i=0;i<queue.length;i++){
  const {x,y}=queue[i];
  for(const {dx,dy} of Object.values(DIRECTIONS)){
   const px=x-dx,py=y-dy;
   if(isWalkable(grid,px,py)&&isWalkable(grid,px-dx,py-dy))add(px,py);
  }
 }
 const dead=new Set();
 for(let y=0;y<grid.length;y++)for(let x=0;x<cols;x++)
  if(isWalkable(grid,x,y)&&!seen.has(y*cols+x))dead.add(y*cols+x);
 return dead;
}
export function gradeShift(pushes, goal, aided) {
 return !aided&&pushes<=goal?'达标':'通关';
}
