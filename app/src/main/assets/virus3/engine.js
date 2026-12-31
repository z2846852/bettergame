/*
 * 圈地 (CLAIM) — realtime turf engine. No DOM, no timers, no I/O.
 *
 * Board: cols x rows grid. Each cell is empty (-1) or owned by a player id.
 * A player moving over cells it does not own leaves a glowing trail. Stepping
 * back onto its own territory closes the loop: the trail and every cell it
 * encloses become the player's. Stepping on your own trail also closes it
 * safely. Hitting the wall kills you; hitting another player's trail cuts
 * them instead. Dead players respawn on their own land until out of lives.
 *
 * Coordinate space: x,y are continuous cell coordinates (cell centers at .5).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ClaimEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  var N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function ClaimGame(opts) {
    opts = opts || {};
    this.cols = opts.cols || 30;
    this.rows = opts.rows || 36;
    this.timeLimit = opts.timeLimit === undefined ? 60 : opts.timeLimit;
    this.timeLeft = this.timeLimit;
    this.total = this.cols * this.rows;
    this.owners = new Int8Array(this.total).fill(-1);
    this.trailOwner = new Int8Array(this.total);
    this.players = [];
    this.events = [];
    this.finished = false;
    this.winner = -1;
    this.finishReason = '';
    this.tickCount = 0;
  }

  ClaimGame.prototype.index = function (x, y) {
    return y * this.cols + x;
  };

  ClaimGame.prototype.addPlayer = function (id, opts) {
    var home = opts.home;
    var p = {
      id: id,
      name: opts.name || ('P' + id),
      color: opts.color || '#ffffff',
      home: { x: home.x, y: home.y, w: home.w, h: home.h },
      x: home.x + home.w / 2 - 0.5,
      y: home.y + home.h / 2 - 0.5,
      angle: opts.angle === undefined ? -Math.PI / 2 : opts.angle,
      alive: true,
      eliminated: false,
      lives: opts.lives === undefined ? 3 : opts.lives,
      respawn: 0,
      speed: opts.speed || 10,
      turnRate: opts.turnRate || 14,
      trail: [],
      lastCell: -1,
      deaths: 0,
      cuts: 0,
      closed: 0,
      style: 'you',
    };
    for (var y = home.y; y < home.y + home.h; y++) {
      for (var x = home.x; x < home.x + home.w; x++) {
        if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) continue;
        this.owners[this.index(x, y)] = id;
      }
    }
    p.lastCell = this.index(Math.floor(p.x), Math.floor(p.y));
    this.players.push(p);
    return p;
  };

  ClaimGame.prototype.percentages = function () {
    var counts = [];
    for (var i = 0; i < this.players.length; i++) counts.push(0);
    for (var c = 0; c < this.total; c++) {
      var o = this.owners[c];
      if (o >= 0 && o < counts.length) counts[o]++;
    }
    var out = [];
    for (var k = 0; k < counts.length; k++) out.push(counts[k] / this.total);
    return out;
  };

  /** Players sorted by land share, best first. */
  ClaimGame.prototype.ranking = function () {
    var pct = this.percentages();
    var order = [];
    for (var i = 0; i < this.players.length; i++) order.push(i);
    order.sort(function (a, b) {
      if (pct[b] !== pct[a]) return pct[b] - pct[a];
      return a - b;
    });
    return order.map(function (id, rank) {
      return { id: id, rank: rank, pct: pct[id] };
    });
  };

  ClaimGame.prototype.clearTrail = function (p) {
    for (var i = 0; i < p.trail.length; i++) {
      var c = p.trail[i];
      if (this.trailOwner[c] === p.id + 1) this.trailOwner[c] = 0;
    }
    p.trail.length = 0;
  };

  ClaimGame.prototype.releaseLand = function (p) {
    this.clearTrail(p);
    for (var c = 0; c < this.total; c++) {
      if (this.owners[c] === p.id) this.owners[c] = -1;
    }
  };

  ClaimGame.prototype.kill = function (p, cause, by) {
    if (!p.alive) return;
    p.alive = false;
    p.deaths++;
    p.deathCause = cause;
    p.deathBy = by === undefined ? -1 : by;
    this.clearTrail(p);
    p.lives--;
    if (p.lives <= 0) { p.eliminated = true; this.releaseLand(p); }
    else p.respawn = 1.1;
    this.events.push({
      type: 'death',
      player: p.id,
      cause: cause,
      by: p.deathBy,
      x: p.x,
      y: p.y,
      lives: Math.max(0, p.lives),
      eliminated: p.eliminated,
    });
  };

  ClaimGame.prototype.respawn = function (p) {
    if (p.lives <= 0 || p.eliminated) return;
    var spot = this.findSpawnSpot(p);
    if (!spot) {
      p.eliminated = true;
      p.alive = false;
      this.releaseLand(p);
      this.events.push({ type: 'eliminated', player: p.id });
      return;
    }
    p.x = spot.x + 0.5;
    p.y = spot.y + 0.5;
    p.lastCell = this.index(spot.x, spot.y);
    p.angle = -Math.PI / 2;
    p.alive = true;
    p.respawn = 0;
    this.events.push({ type: 'respawn', player: p.id, x: p.x, y: p.y });
  };

  /** Pick the most interior own cell, preferring the player's home block. */
  ClaimGame.prototype.findSpawnSpot = function (p) {
    var best = null;
    var bestScore = -1;
    var cols = this.cols, rows = this.rows;
    var homeCx = p.home.x + p.home.w / 2 - 0.5;
    var homeCy = p.home.y + p.home.h / 2 - 0.5;
    for (var y = 1; y < rows - 1; y++) {
      for (var x = 1; x < cols - 1; x++) {
        var idx = y * cols + x;
        if (this.owners[idx] !== p.id) continue;
        var own = 0;
        var open = 0;
        for (var k = 0; k < 4; k++) {
          var nb = (y + N4[k][1]) * cols + (x + N4[k][0]);
          if (this.owners[nb] === p.id) own++;
          if (this.trailOwner[nb] === 0 && this.owners[nb] !== p.id) open++;
        }
        if (own < 2) continue;
        var score = own * 10 - open * 2 - (Math.abs(x - homeCx) + Math.abs(y - homeCy)) * 0.15;
        if (score > bestScore) {
          bestScore = score;
          best = { x: x, y: y };
        }
      }
    }
    if (best) return best;
    // fallback: any own cell away from the border
    for (var yy = 0; yy < rows; yy++) {
      for (var xx = 0; xx < cols; xx++) {
        if (this.owners[yy * cols + xx] === p.id) return { x: xx, y: yy };
      }
    }
    return null;
  };

  ClaimGame.prototype.pushReach = function (idx, reach, stack, col) {
    if (reach[idx]) return;
    if (this.owners[idx] === col) return;
    reach[idx] = 1;
    stack.push(idx);
  };

  /** The player stepped back onto their own land: close the loop and claim. */
  ClaimGame.prototype.closeLoop = function (p) {
    var i;
    var me = p.id;
    var cols = this.cols;
    var rows = this.rows;
    var total = this.total;
    var trail = p.trail;

    for (i = 0; i < trail.length; i++) {
      var c = trail[i];
      if (this.trailOwner[c] === me + 1) this.trailOwner[c] = 0;
      this.owners[c] = me;
    }
    trail.length = 0;

    // Flood from the board border through everything that is NOT my land.
    // Whatever remains unreachable is enclosed by me.
    var reach = new Uint8Array(total);
    var stack = [];
    var x, y;
    for (x = 0; x < cols; x++) {
      this.pushReach(x, reach, stack, me);
      this.pushReach((rows - 1) * cols + x, reach, stack, me);
    }
    for (y = 0; y < rows; y++) {
      this.pushReach(y * cols, reach, stack, me);
      this.pushReach(y * cols + cols - 1, reach, stack, me);
    }
    while (stack.length) {
      var cur = stack.pop();
      var cx = cur % cols;
      var cy = (cur - cx) / cols;
      for (i = 0; i < 4; i++) {
        var nx = cx + N4[i][0];
        var ny = cy + N4[i][1];
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        var nb = ny * cols + nx;
        if (reach[nb]) continue;
        if (this.owners[nb] === me) continue;
        reach[nb] = 1;
        stack.push(nb);
      }
    }

    var gained = 0;
    for (i = 0; i < total; i++) {
      if (this.owners[i] !== me && !reach[i]) {
        this.owners[i] = me;
        gained++;
      }
    }

    // Any opponent trail that got swallowed is broken.
    for (var q = 0; q < this.players.length; q++) {
      var other = this.players[q];
      if (other.id === me || other.trail.length === 0) continue;
      var broken = false;
      for (i = 0; i < other.trail.length; i++) {
        if (this.owners[other.trail[i]] === me) { broken = true; break; }
      }
      if (broken) this.clearTrail(other);
    }

    p.closed++;
    this.events.push({ type: 'close', player: me, gained: gained, x: p.x, y: p.y });
  };

  ClaimGame.prototype.touchCell = function (p) {
    var cols = this.cols;
    var cx = Math.floor(p.x);
    var cy = Math.floor(p.y);
    if (cx < 0 || cy < 0 || cx >= cols || cy >= this.rows) {
      p.x = Math.max(0, Math.min(cols - 0.001, p.x));
      p.y = Math.max(0, Math.min(this.rows - 0.001, p.y));
      this.kill(p, 'wall');
      return;
    }
    var idx = cy * cols + cx;
    if (idx === p.lastCell) return;
    p.lastCell = idx;

    if (this.owners[idx] === p.id) {
      if (p.trail.length > 0) this.closeLoop(p);
      return;
    }

    var t = this.trailOwner[idx];
    if (t === p.id + 1) {
      // Touching your own trail closes the loop right there: safe and instant.
      this.closeLoop(p);
      return;
    }
    if (t > 0 && t - 1 !== p.id) {
      var victim = this.players[t - 1];
      this.kill(victim, 'cut', p.id);
      if (victim.alive === false) p.cuts++;
    }
    // after a cut, the victim's trail (including this cell) has been cleared
    this.trailOwner[idx] = p.id + 1;
    p.trail.push(idx);
  };

  ClaimGame.prototype.advance = function (p, dist) {
    var remain = dist;
    var guard = 0;
    while (remain > 0 && p.alive && guard++ < 24) {
      var step = Math.min(remain, 0.42);
      p.x += Math.cos(p.angle) * step;
      p.y += Math.sin(p.angle) * step;
      remain -= step;
      this.touchCell(p);
    }
  };

  /**
   * Step the simulation. `intents[playerId] = { moving: bool, angle: number }`.
   * Returns the list of events raised during this step.
   */
  ClaimGame.prototype.update = function (dt, intents) {
    this.events.length = 0;
    if (this.finished) return this.events;
    if (dt > 0.1) dt = 0.1;
    this.tickCount++;

    this.timeLeft -= dt;

    for (var i = 0; i < this.players.length; i++) {
      var p = this.players[i];
      if (!p.alive) {
        if (p.respawn > 0) {
          p.respawn -= dt;
          if (p.respawn <= 0) this.respawn(p);
        }
        continue;
      }
      var intent = intents ? intents[p.id] : null;
      if (intent && intent.moving && intent.angle !== null && intent.angle !== undefined) {
        var diff = normalizeAngle(intent.angle - p.angle);
        var maxTurn = p.turnRate * dt;
        if (diff > maxTurn) diff = maxTurn;
        else if (diff < -maxTurn) diff = -maxTurn;
        p.angle = normalizeAngle(p.angle + diff);
        this.advance(p, p.speed * dt);
      }
    }

    if (this.finished) return this.events;

    // time up?
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.finish('time');
      return this.events;
    }

    // one survivor left?
    var aliveCount = 0;
    var lastAlive = -1;
    for (var j = 0; j < this.players.length; j++) {
      if (!this.players[j].eliminated) { aliveCount++; lastAlive = j; }
    }
    if (aliveCount <= 1) {
      this.finish('last');
      return this.events;
    }

    // majority?
    var pct = this.percentages();
    for (var k = 0; k < pct.length; k++) {
      if (pct[k] >= 0.5) {
        this.finish('majority', k);
        return this.events;
      }
    }

    return this.events;
  };

  ClaimGame.prototype.finish = function (reason, forcedWinner) {
    this.finished = true;
    this.finishReason = reason || 'time';
    if (forcedWinner !== undefined) {
      this.winner = forcedWinner;
      return;
    }
    var pct = this.percentages();
    var best = -1;
    var bestPct = -1;
    var tie = false;
    for (var i = 0; i < pct.length; i++) {
      if (this.players[i].eliminated) continue;
      if (pct[i] > bestPct + 1e-9) { bestPct = pct[i]; best = i; tie = false; }
      else if (Math.abs(pct[i] - bestPct) <= 1e-9) tie = true;
    }
    this.winner = tie ? -1 : best;
  };

  return {
    ClaimGame: ClaimGame,
    normalizeAngle: normalizeAngle,
    N8: N8,
    N4: N4,
  };
});
