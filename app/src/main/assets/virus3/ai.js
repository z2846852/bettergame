/*
 * 圈地 (CLAIM) — realtime opponents.
 * Each brain runs a BFS distance field (toward a roaming goal cell, or back to
 * its own land while it has a trail) and picks the safest heading that descends
 * that field. It avoids walls, its own trail and cells it cannot reach; it will
 * deliberately aim at a human trail when its aggression rolls high enough.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.ClaimAI = factory(root.ClaimEngine);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (EngineNS) {
  'use strict';

  var LEVELS = {
    easy: { id: 'easy', name: '轻松', blurb: '慢吞吞，不太会绕', speed: 7.0, turnRate: 9.5, aggression: 0.0, goalMin: 4, goalMax: 6, minTrail: 4, lives: 3 },
    medium: { id: 'medium', name: '普通', blurb: '会圈地，偶尔抢你的线', speed: 9.0, turnRate: 12, aggression: 0.16, goalMin: 5, goalMax: 9, minTrail: 7, lives: 3 },
    hard: { id: 'hard', name: '凶狠', blurb: '提速，专截你的光带', speed: 10.2, turnRate: 15, aggression: 0.42, goalMin: 7, goalMax: 12, minTrail: 11, lives: 3 },
  };
  var ORDER = ['easy', 'medium', 'hard'];
  var RIVALS = [
    { id: 1, name: '赤尾', color: '#ff5e8a', home: { x: 3, y: 4, w: 4, h: 4 }, angle: Math.PI / 2 },
    { id: 2, name: '金牙', color: '#ffd477', home: { x: 23, y: 4, w: 4, h: 4 }, angle: Math.PI / 2 },
  ];

  function bfs(game, sources, blocked) {
    var total = game.total;
    var cols = game.cols;
    var rows = game.rows;
    var dist = new Uint8Array(total).fill(255);
    var queue = [];
    var i;
    for (i = 0; i < sources.length; i++) {
      var s = sources[i];
      if (s < 0 || s >= total) continue;
      if (dist[s] === 0) continue;
      if (blocked && blocked[s]) continue;
      dist[s] = 0;
      queue.push(s);
    }
    var N8 = EngineNS.N8;
    for (var head = 0; head < queue.length; head++) {
      var cur = queue[head];
      var d = dist[cur];
      var cx = cur % cols;
      var cy = (cur - cx) / cols;
      for (i = 0; i < 8; i++) {
        var nx = cx + N8[i][0];
        var ny = cy + N8[i][1];
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        var nb = ny * cols + nx;
        if (dist[nb] !== 255) continue;
        if (blocked && blocked[nb]) continue;
        dist[nb] = d + 1;
        queue.push(nb);
      }
    }
    return dist;
  }

  function AiBrain(game, id, level) {
    this.game = game;
    this.id = id;
    this.level = typeof level === 'string' ? LEVELS[level] : level;
    this.timer = 0;
    this.goal = -1;
    this.goalTimer = 0;
    this.desired = game.players[id].angle;
    this.mode = 'expand';
    this.hunting = false;
  }

  AiBrain.prototype.pickGoal = function (p) {
    var g = this.game;
    var rng = Math.random;
    var cols = g.cols;
    var rows = g.rows;
    var lv = this.level;

    // Cut a rival trail?
    if (rng() < lv.aggression) {
      var best = -1;
      var bestLen = 3;
      for (var q = 0; q < g.players.length; q++) {
        var other = g.players[q];
        if (other.id === this.id || !other.alive || other.trail.length <= bestLen) continue;
        bestLen = other.trail.length;
        best = other.trail[Math.floor(other.trail.length * 0.6)];
      }
      if (best >= 0) {
        this.goal = best;
        this.goalTimer = 3.5;
        this.hunting = true;
        return;
      }
    }

    for (var tries = 0; tries < 12; tries++) {
      var a = rng() * Math.PI * 2;
      var d = lv.goalMin + rng() * (lv.goalMax - lv.goalMin);
      var gx = Math.round(p.x + Math.cos(a) * d);
      var gy = Math.round(p.y + Math.sin(a) * d);
      if (gx < 3) gx = 3;
      if (gy < 3) gy = 3;
      if (gx > cols - 4) gx = cols - 4;
      if (gy > rows - 4) gy = rows - 4;
      var gi = gy * cols + gx;
      if (g.owners[gi] === this.id) continue;
      this.goal = gi;
      this.goalTimer = 3.2;
      this.hunting = false;
      return;
    }
    this.goal = Math.floor(rows / 2) * cols + Math.floor(cols / 2);
    this.goalTimer = 3.0;
  };

  AiBrain.prototype.steer = function (p, field) {
    var g = this.game;
    var cols = g.cols;
    var rows = g.rows;
    var headCell = p.lastCell;
    var bestA = p.angle;
    var bestScore = Infinity;
    var i, s;
    for (var k = 0; k < 24; k++) {
      var offset = (k / 24) * Math.PI * 2;
      if (offset > Math.PI) offset -= Math.PI * 2;
      var a = p.angle + offset;
      var ca = Math.cos(a);
      var sa = Math.sin(a);
      var score = 0;
      for (s = 0; s < 3; s++) {
        var r = 0.55 + s * 0.65;
        var sx = p.x + ca * r;
        var sy = p.y + sa * r;
        var cx = Math.floor(sx);
        var cy = Math.floor(sy);
        if (cx < 1 || cy < 1 || cx >= cols - 1 || cy >= rows - 1) {
          score += 900 + (2.5 - r) * 150;
          continue;
        }
        var idx = cy * cols + cx;
        if (idx === headCell) continue;
        var to = g.trailOwner[idx];
        if (to > 0 && to !== this.id + 1 && !this.hunting) score += 90;
        var fv = field[idx];
        if (fv === 255) score += 420;
        else score += fv * (1.0 - s * 0.14);
      }
      score += Math.abs(offset) * 1.1;
      score += Math.random() * 0.6;
      if (score < bestScore) {
        bestScore = score;
        bestA = a;
      }
    }
    this.desired = EngineNS.normalizeAngle(bestA);
  };

  AiBrain.prototype.planHome = function (p) {
    var g = this.game;
    var total = g.total;
    var i;
    var sources = [];
    for (i = 0; i < total; i++) {
      if (g.owners[i] === this.id) sources.push(i);
    }
    if (!sources.length) {
      this.mode = 'expand';
      this.goal = -1;
      this.steer(p, new Uint8Array(total).fill(255));
      return;
    }
    var field = bfs(g, sources, null);
    this.mode = 'home';
    this.steer(p, field);
  };

  AiBrain.prototype.planExpand = function (p) {
    var g = this.game;
    var cols = g.cols;
    if (this.goal < 0 || this.goalTimer <= 0) {
      this.pickGoal(p);
    } else {
      var gx = this.goal % cols;
      var gy = (this.goal - gx) / cols;
      var cheb = Math.max(Math.abs(p.x - (gx + 0.5)), Math.abs(p.y - (gy + 0.5)));
      if (cheb < 1.6) {
        this.pickGoal(p);
      }
    }
    var field = bfs(g, [this.goal], null);
    this.mode = 'expand';
    this.steer(p, field);
  };

  AiBrain.prototype.update = function (dt) {
    var g = this.game;
    var p = g.players[this.id];
    if (!p || !p.alive) {
      this.timer = 0;
      this.mode = 'expand';
      this.goal = -1;
      this.hunting = false;
      return { moving: false };
    }
    this.timer -= dt;
    if (this.mode === 'expand') this.goalTimer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.12;
      if (p.trail.length >= this.level.minTrail) this.planHome(p);
      else this.planExpand(p);
    }
    return { moving: true, angle: this.desired };
  };

  return {
    LEVELS: LEVELS,
    ORDER: ORDER,
    RIVALS: RIVALS,
    AiBrain: AiBrain,
    _bfs: bfs,
  };
});
