'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ClaimGame, normalizeAngle } = require('../app/src/main/assets/virus3/engine.js');

const HOMES = [
  { x: 13, y: 27, w: 4, h: 4 },
  { x: 3, y: 4, w: 4, h: 4 },
  { x: 23, y: 4, w: 4, h: 4 },
];

function fresh(opts = {}) {
  const g = new ClaimGame({ cols: opts.cols || 30, rows: opts.rows || 36, timeLimit: opts.timeLimit || 60 });
  g.addPlayer(0, { name: '你', home: HOMES[0], speed: 11, turnRate: 15, angle: -Math.PI / 2, lives: opts.lives || 3 });
  g.addPlayer(1, { name: '赤尾', home: HOMES[1], speed: 9, turnRate: 12, angle: Math.PI / 2 });
  g.addPlayer(2, { name: '金牙', home: HOMES[2], speed: 9, turnRate: 12, angle: Math.PI / 2 });
  return g;
}

/** Drive a player cell by cell (each argument is [x, y]). */
function walk(g, p, cells) {
  for (const [x, y] of cells) {
    p.x = x + 0.5;
    p.y = y + 0.5;
    g.touchCell(p);
  }
}

test('initial turf: three home blocks, rest empty, shares add to 100%', () => {
  const g = fresh();
  assert.equal(g.total, 1080);
  const pct = g.percentages();
  assert.ok(Math.abs(pct[0] + pct[1] + pct[2] - 48 / 1080) < 1e-12);
  assert.equal(g.owners[g.index(14, 28)], 0);
  assert.equal(g.owners[g.index(4, 5)], 1);
  assert.equal(g.owners[g.index(24, 5)], 2);
  assert.equal(g.owners[g.index(14, 14)], -1);
  assert.equal(g.ranking().length, 3);
});

test('leaving home leaves a trail, returning home claims the enclosed cells', () => {
  const g = fresh();
  const p = g.players[0];
  // go up from home top (y=27) to row 20, right to x=18, down to row 27, back left into home (x=16)
  const path = [[14, 26], [14, 25], [14, 24], [14, 23], [14, 22], [14, 21], [14, 20],
    [15, 20], [16, 20], [17, 20], [18, 20],
    [18, 21], [18, 22], [18, 23], [18, 24], [18, 25], [18, 26], [18, 27],
    [17, 27], [16, 27]];
  // first 7 steps build trail; after row 20 hasn't closed yet
  walk(g, p, path.slice(0, 7));
  assert.equal(p.trail.length, 7);
  assert.equal(g.owners[g.index(14, 20)], -1, 'trail cells are not owned until closed');

  walk(g, p, path.slice(7));
  assert.equal(p.trail.length, 0, 'loop closed');
  assert.equal(p.alive, true);
  assert.equal(g.owners[g.index(14, 24)], 0);
  assert.equal(g.owners[g.index(16, 24)], 0, 'interior cell claimed');
  assert.ok(g.percentages()[0] > 0.01);
  assert.equal(g.events.filter((e) => e.type === 'close').length, 1);
});

test('touching your own trail closes the loop safely instead of killing you', () => {
  const g = fresh();
  const p = g.players[0];
  walk(g, p, [[14, 26], [14, 25], [14, 24], [15, 24], [16, 24], [16, 25], [16, 26]]);
  assert.equal(p.trail.length, 7);
  // step back onto an earlier trail cell
  walk(g, p, [[16, 25], [16, 24]]);
  assert.equal(p.alive, true);
  assert.equal(p.trail.length, 0);
  assert.equal(g.owners[g.index(15, 25)], 0, 'pocket between the trail branches is claimed');
});

test('running into the wall kills, costs one life, and respawns on own land', () => {
  const g = fresh();
  const p = g.players[0];
  p.x = 0.2;
  p.y = 20.5;
  p.angle = Math.PI;
  g.update(0.05, { 0: { moving: true, angle: Math.PI } });
  assert.equal(p.alive, false);
  assert.equal(p.lives, 2);
  assert.equal(g.events.some((e) => e.type === 'death' && e.cause === 'wall' && e.player === 0), true);
  assert.ok(p.respawn > 0);
  // still dead after half a second
  for (let i = 0; i < 12; i++) g.update(0.05, null);
  assert.equal(p.alive, false);
  // after the full respawn delay the player is back inside its own turf
  for (let i = 0; i < 14; i++) g.update(0.05, null);
  assert.equal(p.alive, true);
  assert.equal(g.owners[g.index(Math.floor(p.x), Math.floor(p.y))], 0);
  assert.equal(p.trail.length, 0);
});

test('running into an opponent trail cuts them: the trail owner dies, the runner survives', () => {
  const g = fresh();
  const a = g.players[0];
  const b = g.players[1];
  walk(g, a, [[14, 26], [14, 25], [14, 24], [15, 24]]);
  assert.equal(a.trail.length, 4);
  // b is teleported next to a's trail for the test and steps on it
  b.x = 15.5;
  b.y = 23.5;
  b.lastCell = g.index(15, 23);
  walk(g, b, [[15, 24]]);
  assert.equal(a.alive, false);
  assert.equal(a.trail.length, 0, 'dead player loses the trail');
  assert.equal(b.alive, true);
  assert.equal(b.cuts, 1);
  assert.equal(g.events.some((e) => e.type === 'death' && e.cause === 'cut' && e.by === 1), true);
});

test('enemy land inside the loop is swallowed, and enemy trails inside are broken', () => {
  const g = fresh();
  const a = g.players[0];
  const b = g.players[1];
  // enemy cells in the middle of a's future loop
  g.owners[g.index(15, 22)] = 1;
  g.owners[g.index(16, 22)] = 1;
  // b leaves a short trail near those cells
  b.x = 15.5;
  b.y = 21.5;
  b.lastCell = g.index(15, 21);
  walk(g, b, [[15, 22], [15, 23]]); // on its own former territory: [15,22] owned -> safe; [15,23] trail
  // ensure b actually has a trail inside the pocket
  g.owners[g.index(15, 24)] = 1;
  b.lastCell = g.index(15, 24);
  walk(g, b, [[15, 25]]); // trail inside pocket
  assert.ok(b.trail.length >= 1);

  const loop = [[14, 26], [14, 25], [14, 24], [14, 23], [14, 22], [14, 21],
    [15, 21], [16, 21], [17, 21], [18, 21],
    [18, 22], [18, 23], [18, 24], [18, 25], [18, 26], [18, 27],
    [17, 27], [16, 27]];
  walk(g, a, loop);
  assert.equal(a.alive, true);
  assert.equal(g.owners[g.index(15, 22)], 0, 'enemy land swallowed');
  assert.equal(g.owners[g.index(16, 22)], 0);
  assert.equal(g.owners[g.index(15, 23)], 0, 'enemy trail cells swallowed');
  assert.equal(b.trail.length, 0, 'swallowed trail is broken');
});

test('losing the last life eliminates a player; time-up picks the biggest landowner', () => {
  // 给足时间，先让倒计时走一小段（玩家 0 已出局，不会重生）
  const g = fresh({ timeLimit: 60, lives: 1 });
  const p = g.players[0];
  g.kill(p, 'wall');
  assert.equal(p.lives, 0);
  assert.equal(p.eliminated, true);
  for (let i = 0; i < 50; i++) g.update(0.05, null);
  assert.equal(g.finished, false);
  assert.equal(p.alive, false);

  // 让玩家 2 取得明显领先，再用完最后一点时间
  for (let i = 0; i < 200; i++) g.owners[i] = 2;
  g.timeLeft = 0.01;
  g.update(0.02, null);
  assert.equal(g.finished, true);
  assert.equal(g.finishReason, 'time');
  assert.equal(g.winner, 2);
  assert.equal(g.ranking()[0].id, 2);
});

test('a player over half of the board wins instantly', () => {
  const g = fresh();
  for (let i = 0; i < 600; i++) g.owners[i] = 1;
  g.update(0.016, null);
  assert.equal(g.finished, true);
  assert.equal(g.finishReason, 'majority');
  assert.equal(g.winner, 1);
});

test('turning is rate limited so a flick cannot reverse direction instantly', () => {
  const g = fresh();
  const p = g.players[0];
  const before = p.angle;
  g.update(0.02, { 0: { moving: true, angle: before + Math.PI } });
  const turned = Math.abs(normalizeAngle(p.angle - before));
  assert.ok(turned > 0 && turned <= 15 * 0.02 + 1e-9, 'turn per tick stays within turnRate * dt');
});
