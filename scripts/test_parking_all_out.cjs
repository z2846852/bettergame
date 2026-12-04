'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const dir = path.join(root, 'app/src/main/assets/puzzles/parking');
const { slide, won, clearPlan } = require(path.join(dir, 'js/all-out.js'));
const box = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(dir, 'js/puzzles-data.js'), 'utf8'), box);
const levels = box.window.PARKPLATZ_PUZZLES;
assert.equal(levels.length, 100);
const blocking = [{ orient:'H', row:1, col:0, len:2 }, { orient:'V', row:0, col:3, len:2 }];
const slideBlocked = slide(blocking, 0, 20);
assert.equal(slideBlocked.exited, false);
assert.equal(slideBlocked.cars[0].col, 1);
const oneOut = slide(blocking, 0, -1);
assert.equal(oneOut.exited, true);
assert.equal(won(oneOut.cars), false);
assert.equal(won(slide(oneOut.cars, 0, -1).cars), true);
assert.equal(blocking.length, 2, 'undo snapshot is not mutated');
for (const l of levels) {
  let cars = l.vehicles.slice();
  const plan = clearPlan(cars);
  assert.ok(plan, 'Open rules need a solution for level ' + l.id);
  for (const [i, delta] of plan) {
    const next = slide(cars, i, delta);
    assert.notEqual(next.cars, cars, 'Each solution step changes the board');
    assert.ok(next.cars.length === cars.length - Number(next.exited));
    cars = next.cars;
  }
  assert.equal(won(cars), true, 'Level ' + l.id + ' clears every car');
}
const html = fs.readFileSync(path.join(dir,'index.html'),'utf8');
const original = fs.readFileSync(path.join(dir,'js/game.js'),'utf8');
assert.ok(html.indexOf('id="btn-allout"') < html.indexOf('id="btn-play"'));
assert.ok(original.includes("if (v.target && v.col === goalCol) startWin()"),'Classic goal stays untouched');
assert.ok(original.includes("setScreen('allout'); allOut.open()"));
console.log('Parking: 100 clear-all solutions, lane collision, one-car loss vs. completion, classic goal preserved.');
