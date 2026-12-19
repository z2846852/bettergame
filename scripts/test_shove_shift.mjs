import assert from 'node:assert/strict';
import { SHIFT_JOBS, loadJob, deadSquares, gradeShift } from '../app/src/main/assets/puzzles/shove/src/game/shift.js';
import { createGameState, isWon, move, findTargets } from '../app/src/main/assets/puzzles/shove/src/game/state.js';
import { aStarSolve } from '../app/src/main/assets/puzzles/shove/src/game/solver.js';
import { MoveHistory } from '../app/src/main/assets/puzzles/shove/src/game/history.js';
for(const [i,job] of SHIFT_JOBS.entries()){
 const level=loadJob(i),{grid,player,boxes}=level;
 assert.ok(job.layout.every(row=>row.length===grid[0].length));
 assert.equal(boxes.length,findTargets(grid).length);
 const risk=deadSquares(grid);
 assert.ok(risk.has(1+grid[0].length),'non-target corner is truly dead');
 assert.ok(findTargets(grid).every(b=>!risk.has(b.y*grid[0].length+b.x)));
 const solution=aStarSolve(grid,player,boxes);
 assert.ok(solution?.length>0,'nontrivial authored board is solvable');
 const m=new MoveHistory(createGameState(level));
 let pushes=0;
 for(const d of solution){
  const before=m.state;
  assert.ok(m.move(d));
  if(m.state.boxes!==before.boxes) pushes++;
  assert.equal(m.state.pushes,pushes);
 }
 assert.ok(isWon(m.state));
 assert.ok(pushes<=job.goal,'achievable push contract');
 assert.equal(gradeShift(pushes,job.goal,false),'达标');
 assert.equal(gradeShift(pushes,job.goal,true),'通关');
 assert.equal(gradeShift(job.goal+1,job.goal,false),'通关');
 const total=m.state.moves;
 assert.ok(m.undo());assert.ok(!isWon(m.state));
 assert.ok(m.redo());assert.equal(m.state.moves,total);assert.equal(m.state.pushes,pushes);
}
console.log('Shove: 3 independent routable warehouse contracts, achievable push targets, dead squares and undo/redo passed.');
