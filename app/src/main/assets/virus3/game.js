/*
 * 圈地 (CLAIM) — realtime turf war. Screen, input, animation and glue.
 * Rules: engine.js · Opponents: ai.js · Sound: audio.js
 */
(function () {
  'use strict';

  var EngineNS = window.ClaimEngine;
  var AINS = window.ClaimAI;
  var SoundNS = window.BoxedSound;
  var ClaimGame = EngineNS.ClaimGame;
  var AiBrain = AINS.AiBrain;
  var LEVELS = AINS.LEVELS;
  var ORDER = AINS.ORDER;
  var RIVALS = AINS.RIVALS;

  var COLS = 30;
  var ROWS = 36;
  var TIME = 60;
  var LIVES = 3;
  var PLAYER_SPEED = 11.0;
  var PLAYER_TURN = 15.0;
  var TAU = Math.PI * 2;

  var KEY_LEVEL = 'claim.v1.level';
  var KEY_SOUND = 'claim.v1.sound';
  var KEY_STATS = 'claim.v1.stats';

  function $(id) { return document.getElementById(id); }

  var el = {
    app: $('app'), back: $('back'), sound: $('sound'),
    clock: $('clock'), clockFill: $('clock-fill'), clockTag: $('clock-tag'),
    pct: [$('pct-0'), $('pct-1'), $('pct-2')],
    lives: [$('lives-0'), $('lives-1'), $('lives-2')],
    name1: $('name-1'), name2: $('name-2'),
    turf: [$('turf-1'), $('turf-2')],
    taunt: $('taunt'), board: $('board'), hint: $('hint'),
    restart: $('restart'), levelPill: $('level-pill'),
    intro: $('intro'), levels: $('levels'), start: $('start'), bestLine: $('best-line'),
    result: $('result'), resultSheet: $('result').querySelector('.sheet'),
    resultKicker: $('result-kicker'), resultTitle: $('result-title'),
    finalPct: $('final-pct'), rankList: $('rank-list'), resultNote: $('result-note'),
    again: $('again'), changeLevel: $('change-level'),
  };
  var canvas = el.board;
  var ctx = canvas.getContext('2d');

  /* ── persistence ────────────────────────────────────────── */

  function load(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function save(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (err) { /* ignore */ }
  }

  function blankStats() {
    return { played: 0, wins: 0, best: 0 };
  }

  function loadStats() {
    var raw = load(KEY_STATS, null);
    var out = {};
    for (var i = 0; i < ORDER.length; i++) {
      var id = ORDER[i];
      var src = raw && raw[id] ? raw[id] : {};
      out[id] = {
        played: Number(src.played) || 0,
        wins: Number(src.wins) || 0,
        best: Number(src.best) || 0,
      };
    }
    return out;
  }

  /* ── state ──────────────────────────────────────────────── */

  var state = {
    game: null,
    brains: [],
    level: LEVELS[load(KEY_LEVEL, 'medium')] ? load(KEY_LEVEL, 'medium') : 'medium',
    sound: load(KEY_SOUND, 1) !== 0,
    stats: loadStats(),
    phase: 'intro',
    paused: false,
    aim: null,
    keys: Object.create(null),
    parts: [],
    rings: [],
    texts: [],
    shake: 0,
    bestGain: 0,
    moved: false,
    tauntTimer: 0,
    lastHint: '',
    lastClock: '',
    lastUrgent: null,
    lastLives: ['', '', ''],
    lastPct: ['', '', ''],
    lastOut: [false, false, false],
  };

  var geo = { cs: 0, pad: 6, dpr: 1, w: 0, h: 0 };

  /* ── helpers ────────────────────────────────────────────── */

  function hexToRgb(hex) {
    var h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) return [255, 255, 255];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgba(rgb, a) {
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a + ')';
  }

  function roundRect(c, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  function say(text, ms) {
    el.taunt.textContent = text;
    el.taunt.classList.remove('show');
    void el.taunt.offsetWidth;
    el.taunt.classList.add('show');
    window.clearTimeout(state.tauntTimer);
    state.tauntTimer = window.setTimeout(function () {
      el.taunt.classList.remove('show');
    }, ms || 1700);
  }

  function buzz(ms) {
    try {
      if (window.V3Haptics && typeof window.V3Haptics.pulse === 'function') window.V3Haptics.pulse(ms);
      else if (navigator.vibrate) navigator.vibrate(ms);
    } catch (err) { /* ignore */ }
  }

  /* ── layout ─────────────────────────────────────────────── */

  function layout() {
    var wrap = canvas.parentNode;
    var w = wrap.clientWidth;
    var h = wrap.clientHeight;
    if (!w || !h) return;
    var pad = 6;
    var cs = Math.min((w - pad * 2) / COLS, (h - pad * 2) / ROWS);
    cs = Math.max(4, Math.min(cs, 18));
    geo.cs = cs;
    geo.pad = pad;
    var cw = COLS * cs + geo.pad * 2;
    var ch = ROWS * cs + geo.pad * 2;
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    geo.dpr = dpr;
    geo.w = cw;
    geo.h = ch;
    canvas.style.width = cw.toFixed(2) + 'px';
    canvas.style.height = ch.toFixed(2) + 'px';
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
  }

  /* ── game construction ──────────────────────────────────── */

  function buildGame(levelId) {
    var lv = LEVELS[levelId];
    var g = new ClaimGame({ cols: COLS, rows: ROWS, timeLimit: TIME });
    g.addPlayer(0, {
      name: '你', color: '#4fe3d2',
      home: { x: 13, y: 27, w: 4, h: 4 },
      angle: -Math.PI / 2,
      lives: LIVES, speed: PLAYER_SPEED, turnRate: PLAYER_TURN,
    });
    for (var i = 0; i < RIVALS.length; i++) {
      var r = RIVALS[i];
      g.addPlayer(r.id, {
        name: r.name, color: r.color, home: r.home, angle: r.angle,
        lives: LIVES, speed: lv.speed, turnRate: lv.turnRate,
      });
    }
    for (var k = 0; k < g.players.length; k++) g.players[k].rgb = hexToRgb(g.players[k].color);
    return g;
  }

  function resetFx() {
    state.parts.length = 0;
    state.rings.length = 0;
    state.texts.length = 0;
    state.shake = 0;
  }

  /* ── effects ────────────────────────────────────────────── */

  function spawnBurst(cx, cy, rgb, count, power) {
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * TAU;
      var sp = (0.5 + Math.random() * 1.2) * power;
      state.parts.push({
        x: cx + 0.5 + (Math.random() - 0.5) * 0.4,
        y: cy + 0.5 + (Math.random() - 0.5) * 0.4,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        age: 0,
        life: 0.35 + Math.random() * 0.55,
        size: 0.10 + Math.random() * 0.26,
        rgb: rgb,
      });
    }
  }

  function addRing(cx, cy, rgb, power) {
    state.rings.push({ x: cx + 0.5, y: cy + 0.5, age: 0, life: 0.55, rgb: rgb, power: power || 1 });
  }

  function addText(cx, cy, text, color) {
    state.texts.push({ x: cx + 0.5, y: cy + 0.5, age: 0, life: 1.05, text: text, color: color });
  }

  function stepFx(dt) {
    var i;
    for (i = state.parts.length - 1; i >= 0; i--) {
      var p = state.parts[i];
      p.age += dt;
      if (p.age >= p.life) { state.parts.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.97;
      p.vy *= 0.97;
    }
    for (i = state.rings.length - 1; i >= 0; i--) {
      state.rings[i].age += dt;
      if (state.rings[i].age >= state.rings[i].life) state.rings.splice(i, 1);
    }
    for (i = state.texts.length - 1; i >= 0; i--) {
      var t = state.texts[i];
      t.age += dt;
      if (t.age >= t.life) state.texts.splice(i, 1);
      else t.y -= dt * 1.6;
    }
  }

  /* ── events from the engine ─────────────────────────────── */

  function handleEvents(events) {
    var g = state.game;
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      var p = ev.player !== undefined ? g.players[ev.player] : null;
      if (ev.type === 'death') {
        spawnBurst(ev.x, ev.y, p.rgb, 26, 3.0);
        addRing(ev.x, ev.y, p.rgb, 1.4);
        state.shake = Math.max(state.shake, ev.player === 0 ? 9 : 5);
        if (ev.player === 0) {
          SoundNS.hurt();
          buzz(30);
          if (ev.cause === 'wall') say('撞墙了！');
          else if (ev.cause === 'cut' && ev.by >= 0) say('被 ' + g.players[ev.by].name + ' 截断了！');
          else say('出局了！');
        } else {
          SoundNS.cut();
          if (ev.cause === 'cut' && ev.by === 0) {
            say('你截断了 ' + p.name + ' 的光带！');
            addText(p.x, p.y, '截断！', '#4fe3d2');
            buzz(18);
          } else if (ev.cause === 'wall') {
            say(p.name + ' 撞墙了');
          } else {
            say(p.name + ' 出局了');
          }
          if (ev.eliminated) say(p.name + ' 三条命打光了', 2000);
        }
      } else if (ev.type === 'close') {
        if (ev.player === 0) {
          if (ev.gained > state.bestGain) state.bestGain = ev.gained;
          if (ev.gained >= 2) addText(ev.x, ev.y, '+' + ev.gained + ' 格', '#4fe3d2');
          SoundNS.close(ev.gained);
          if (ev.gained >= 25) {
            say('一大口！圈下 ' + ev.gained + ' 格');
            state.shake = Math.max(state.shake, 6);
          }
        }
      } else if (ev.type === 'respawn') {
        addRing(ev.x, ev.y, p.rgb, 0.9);
      }
    }
  }

  /* ── input ──────────────────────────────────────────────── */

  function readIntent() {
    if (state.aim && state.aim.angle !== null) return { moving: true, angle: state.aim.angle };
    var k = state.keys;
    var dx = 0;
    var dy = 0;
    if (k.ArrowLeft || k.KeyA) dx -= 1;
    if (k.ArrowRight || k.KeyD) dx += 1;
    if (k.ArrowUp || k.KeyW) dy -= 1;
    if (k.ArrowDown || k.KeyS) dy += 1;
    if (dx || dy) return { moving: true, angle: Math.atan2(dy, dx) };
    return { moving: false };
  }

  function clearInput() {
    state.aim = null;
    state.keys = Object.create(null);
  }

  el.app.addEventListener('pointerdown', function (ev) {
    SoundNS.unlock();
    if (state.phase !== 'playing' || state.paused) return;
    if (ev.target && ev.target.closest && ev.target.closest('button')) return;
    if (state.aim) return;
    state.aim = { id: ev.pointerId, ox: ev.clientX, oy: ev.clientY, angle: null };
    if (ev.cancelable) ev.preventDefault();
  }, { passive: false });

  window.addEventListener('pointermove', function (ev) {
    if (!state.aim || ev.pointerId !== state.aim.id) return;
    var dx = ev.clientX - state.aim.ox;
    var dy = ev.clientY - state.aim.oy;
    state.aim.angle = (dx * dx + dy * dy > 49) ? Math.atan2(dy, dx) : null;
  }, { passive: true });

  function endPointer(ev) {
    if (state.aim && ev.pointerId === state.aim.id) state.aim = null;
  }
  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);

  window.addEventListener('keydown', function (ev) {
    if (state.phase !== 'playing') return;
    if (/^(Arrow|Key[WASD])/.test(ev.code)) {
      state.keys[ev.code] = true;
      ev.preventDefault();
    }
  });
  window.addEventListener('keyup', function (ev) {
    if (state.keys[ev.code]) state.keys[ev.code] = false;
  });
  window.addEventListener('blur', function () {
    clearInput();
  });

  /* ── HUD ────────────────────────────────────────────────── */

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function pctText(fraction) {
    var n = Math.round(fraction * 100);
    if (n === 0 && fraction > 0) n = 1;
    return n;
  }

  function updateHud() {
    var g = state.game;
    if (!g) return;
    var i;

    var secs = Math.max(0, Math.ceil(g.timeLeft));
    var clockStr = Math.floor(secs / 60) + ':' + pad2(secs % 60);
    if (clockStr !== state.lastClock) {
      state.lastClock = clockStr;
      el.clock.textContent = clockStr;
    }
    var urgent = secs <= 10;
    if (urgent !== state.lastUrgent) {
      state.lastUrgent = urgent;
      el.clock.classList.toggle('urgent', urgent);
      el.clockTag.textContent = urgent ? '最后冲刺' : '60 秒定胜负';
    }
    el.clockFill.style.width = Math.max(0, Math.min(100, (g.timeLeft / TIME) * 100)).toFixed(2) + '%';

    var pct = g.percentages();
    for (i = 0; i < 3; i++) {
      var txt = pctText(pct[i]) + '%';
      if (txt !== state.lastPct[i]) {
        state.lastPct[i] = txt;
        el.pct[i].textContent = txt;
      }
      var p = g.players[i];
      var key = p.eliminated ? 'out' : String(p.lives);
      if (key !== state.lastLives[i]) {
        state.lastLives[i] = key;
        var html = '';
        if (p.eliminated) {
          html = '<em>出局</em>';
        } else {
          for (var k = 0; k < LIVES; k++) html += k < p.lives ? '<i class="on"></i>' : '<i></i>';
        }
        el.lives[i].innerHTML = html;
      }
      if (i > 0) {
        var out = p.eliminated;
        if (out !== state.lastOut[i]) {
          state.lastOut[i] = out;
          el.turf[i - 1].classList.toggle('out', out);
        }
      }
    }
  }

  function updateHint() {
    var text;
    if (state.phase === 'intro') {
      text = '选一个对手，按住拖动开始圈地';
    } else if (state.phase === 'over') {
      text = '本局结束';
    } else {
      var g = state.game;
      var p = g.players[0];
      if (!p.alive) {
        text = p.eliminated ? '你已出局' : '重生中…';
      } else if (g.timeLeft <= 10) {
        text = '最后 10 秒 —— 抢地盘！';
      } else if (p.trail.length > 0) {
        text = '绕回自己的颜色就闭合 · 圈住多少吃多少';
      } else if (!state.moved) {
        text = '按住屏幕拖动出发 · 别撞墙';
      } else {
        text = '按住拖动圈地 · 别撞墙 · 小心被截断';
      }
    }
    if (text !== state.lastHint) {
      state.lastHint = text;
      el.hint.textContent = text;
    }
  }

  function updatePill() {
    var lv = LEVELS[state.level];
    var st = state.stats[state.level];
    el.levelPill.textContent = '对手：' + lv.name + (st.wins > 0 ? ' · 胜 ' + st.wins : '');
  }

  function updateBestLine() {
    var st = state.stats[state.level];
    if (st.played > 0) {
      el.bestLine.innerHTML = '本档最佳 <b>' + st.best + '%</b> · 已玩 ' + st.played + ' 局 · 胜 ' + st.wins + ' 场';
    } else {
      el.bestLine.textContent = '这一档还没打过';
    }
  }

  /* ── overlays ───────────────────────────────────────────── */

  function showOverlay(node) {
    node.hidden = false;
    void node.offsetWidth;
    node.classList.add('show');
  }

  function hideOverlay(node) {
    if (node.hidden && !node.classList.contains('show')) return;
    node.classList.remove('show');
    window.setTimeout(function () {
      if (!node.classList.contains('show')) node.hidden = true;
    }, 240);
  }

  function buildLevels() {
    el.levels.innerHTML = '';
    for (var i = 0; i < ORDER.length; i++) {
      (function (id) {
        var lv = LEVELS[id];
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'level' + (state.level === id ? ' on' : '');
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', state.level === id ? 'true' : 'false');
        b.innerHTML = '<span class="lv-text"><b></b><small></small></span><span class="mark" aria-hidden="true">✓</span>';
        b.querySelector('b').textContent = lv.name;
        b.querySelector('small').textContent = lv.blurb;
        b.addEventListener('click', function () {
          state.level = id;
          save(KEY_LEVEL, state.level);
          SoundNS.unlock();
          SoundNS.ui();
          buildLevels();
          updateBestLine();
          updatePill();
          var g = buildGame(state.level);
          g.players.forEach(function (p) { p.rgb = hexToRgb(p.color); });
          state.game = g;
          updateHud();
        });
        el.levels.appendChild(b);
      })(ORDER[i]);
    }
  }

  /* ── flow ───────────────────────────────────────────────── */

  function openIntro() {
    state.phase = 'intro';
    state.paused = false;
    state.brains = [];
    clearInput();
    state.game = buildGame(state.level);
    state.moved = false;
    resetFx();
    state.lastClock = '';
    state.lastHint = '';
    state.lastUrgent = null;
    state.lastLives = ['', '', ''];
    state.lastPct = ['', '', ''];
    state.lastOut = [false, false, false];
    buildLevels();
    updateBestLine();
    updatePill();
    updateHud();
    updateHint();
    showOverlay(el.intro);
    hideOverlay(el.result);
    el.taunt.classList.remove('show');
  }

  function startGame(levelId) {
    if (levelId && LEVELS[levelId]) {
      state.level = levelId;
      save(KEY_LEVEL, state.level);
    }
    var g = buildGame(state.level);
    var lv = LEVELS[state.level];
    state.game = g;
    state.brains = [null, new AiBrain(g, 1, lv), new AiBrain(g, 2, lv)];
    state.bestGain = 0;
    state.moved = false;
    state.phase = 'playing';
    state.paused = false;
    state.lastClock = '';
    state.lastHint = '';
    state.lastUrgent = null;
    state.lastLives = ['', '', ''];
    state.lastPct = ['', '', ''];
    state.lastOut = [false, false, false];
    clearInput();
    resetFx();
    hideOverlay(el.intro);
    hideOverlay(el.result);
    el.taunt.classList.remove('show');
    SoundNS.unlock();
    SoundNS.start();
    updatePill();
    updateHud();
    updateHint();
  }

  function finishGame() {
    var g = state.game;
    state.phase = 'over';
    clearInput();
    updateHud();
    updateHint();

    var ranking = g.ranking();
    var mine = ranking[0];
    for (var i = 0; i < ranking.length; i++) if (ranking[i].id === 0) mine = ranking[i];

    var pct = pctText(mine.pct);
    var st = state.stats[state.level];
    st.played += 1;
    if (mine.rank === 0) st.wins += 1;
    var isBest = pct > st.best;
    if (isBest) st.best = pct;
    save(KEY_STATS, state.stats);

    if (mine.rank === 0) SoundNS.win();
    else SoundNS.lose();
    buzz(mine.rank === 0 ? 28 : 0);

    el.resultSheet.classList.remove('win', 'mid', 'lose');
    if (mine.rank === 0) {
      el.resultSheet.classList.add('win');
      el.resultTitle.textContent = '你赢了';
      buzz(24);
    } else if (mine.rank === 1) {
      el.resultSheet.classList.add('mid');
      el.resultTitle.textContent = '第二名';
    } else {
      el.resultSheet.classList.add('lose');
      el.resultTitle.textContent = '垫底了';
    }

    if (g.finishReason === 'majority') el.resultKicker.textContent = '抢先过半 · 直接封盘';
    else if (g.finishReason === 'last') el.resultKicker.textContent = '对手全部出局';
    else el.resultKicker.textContent = '60 秒到 · 地盘结算';

    el.finalPct.textContent = pct + '%';

    var rows = '';
    for (var r = 0; r < ranking.length; r++) {
      var row = ranking[r];
      var p = g.players[row.id];
      var nm = row.id === 0 ? '你' : p.name;
      rows += '<div class="rank-row' + (row.id === 0 ? ' me' : '') + '">' +
        '<span class="rk">' + (row.rank + 1) + '</span>' +
        '<i class="chip c' + row.id + '"></i>' +
        '<b>' + nm + '</b><em>' + pctText(row.pct) + '% · ' + Math.round(row.pct * g.total) + ' 格</em></div>';
    }
    el.rankList.innerHTML = rows;

    var notes = [];
    if (isBest && st.played > 0) notes.push('新纪录！');
    notes.push('本局最高单圈 +' + state.bestGain + ' 格');
    if (st.best > pct) notes.push('最佳 ' + st.best + '%');
    el.resultNote.textContent = notes.join(' · ');

    updatePill();
    window.setTimeout(function () {
      if (state.phase === 'over' && state.game === g) showOverlay(el.result);
    }, 480);
  }

  /* ── loop ───────────────────────────────────────────────── */

  function step(dt) {
    var g = state.game;
    var mine = readIntent();
    if (mine.moving) state.moved = true;
    var intents = [mine, state.brains[1].update(dt), state.brains[2].update(dt)];
    g.update(dt, intents);
    handleEvents(g.events);
    if (g.finished) {
      finishGame();
      return;
    }
    updateHud();
    updateHint();
  }

  /* ── rendering ──────────────────────────────────────────── */

  function render(now) {
    if (!geo.cs || !state.game) return;
    var g = state.game;
    var cs = geo.cs;
    var pad = geo.pad;
    var W = geo.w;
    var H = geo.h;
    var i;

    ctx.setTransform(geo.dpr, 0, 0, geo.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    if (state.shake > 0.08) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
      state.shake *= 0.86;
    } else {
      state.shake = 0;
    }

    // board slab (oversized so a screen shake never reveals the edges)
    roundRect(ctx, -24, -24, W + 48, H + 48, 18);
    ctx.fillStyle = '#0a1120';
    ctx.fill();

    // faint grid
    ctx.strokeStyle = 'rgba(150, 176, 235, 0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var c = 0; c <= COLS; c++) {
      var gx = pad + c * cs;
      ctx.moveTo(gx, pad);
      ctx.lineTo(gx, pad + ROWS * cs);
    }
    for (var r = 0; r <= ROWS; r++) {
      var gy = pad + r * cs;
      ctx.moveTo(pad, gy);
      ctx.lineTo(pad + COLS * cs, gy);
    }
    ctx.stroke();

    // cells: land (additive so the colours stay vivid on the dark board), then trails
    var land = [];
    var trail = [];
    for (i = 0; i < g.players.length; i++) {
      land.push(rgba(g.players[i].rgb, 0.40));
      trail.push(rgba(g.players[i].rgb, 0.96));
    }
    var total = g.total;
    var owners = g.owners;
    var trailOwner = g.trailOwner;
    var cx, cy, sx, sy;
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < total; i++) {
      if (trailOwner[i] !== 0) continue;
      var ow = owners[i];
      if (ow < 0) continue;
      cx = i % COLS;
      cy = (i - cx) / COLS;
      sx = pad + cx * cs;
      sy = pad + cy * cs;
      ctx.fillStyle = land[ow];
      ctx.fillRect(sx + 0.5, sy + 0.5, cs - 1, cs - 1);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (i = 0; i < total; i++) {
      var tr = trailOwner[i];
      if (tr === 0) continue;
      cx = i % COLS;
      cy = (i - cx) / COLS;
      sx = pad + cx * cs;
      sy = pad + cy * cs;
      ctx.fillStyle = trail[tr - 1];
      ctx.fillRect(sx + 0.35, sy + 0.35, cs - 0.7, cs - 0.7);
    }

    // respawn countdown rings for dead players with lives left
    for (i = 0; i < g.players.length; i++) {
      var dp = g.players[i];
      if (dp.alive || dp.eliminated || dp.respawn <= 0) continue;
      var kk2 = 1 - Math.max(0, Math.min(1, dp.respawn / 1.1));
      var sp = g.findSpawnSpot(dp);
      if (!sp) continue;
      var rx = pad + (sp.x + 0.5) * cs;
      var ry = pad + (sp.y + 0.5) * cs;
      ctx.beginPath();
      ctx.arc(rx, ry, Math.max(3, cs * 0.7 * kk2), 0, TAU);
      ctx.strokeStyle = rgba(dp.rgb, 0.5 + 0.4 * kk2);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // heads
    for (i = 0; i < g.players.length; i++) {
      var p = g.players[i];
      if (!p.alive) continue;
      var hx = pad + (p.x + 0.5) * cs;
      var hy = pad + (p.y + 0.5) * cs;
      var hr = Math.max(3.2, cs * 0.66);

      if (p.id === 0) {
        // player halo
        ctx.beginPath();
        ctx.arc(hx, hy, hr + Math.max(2.5, cs * 0.45), 0, TAU);
        ctx.strokeStyle = 'rgba(79, 227, 210, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      ctx.save();
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 16;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(hx, hy, hr, 0, TAU);
      ctx.fill();
      ctx.restore();

      // heading pip
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = Math.max(1.2, cs * 0.16);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx + Math.cos(p.angle) * cs * 0.20, hy + Math.sin(p.angle) * cs * 0.20);
      ctx.lineTo(hx + Math.cos(p.angle) * cs * 0.62, hy + Math.sin(p.angle) * cs * 0.62);
      ctx.stroke();

    }

    // rings
    for (i = 0; i < state.rings.length; i++) {
      var rg = state.rings[i];
      var kk = rg.age / rg.life;
      var rr = (0.4 + kk * 2.6) * rg.power;
      ctx.beginPath();
      ctx.arc(pad + rg.x * cs, pad + rg.y * cs, rr * cs, 0, TAU);
      ctx.strokeStyle = rgba(rg.rgb, (1 - kk) * 0.75);
      ctx.lineWidth = Math.max(1, 2.2 * (1 - kk));
      ctx.stroke();
    }

    // particles
    for (i = 0; i < state.parts.length; i++) {
      var pt = state.parts[i];
      var lk = 1 - pt.age / pt.life;
      ctx.fillStyle = rgba(pt.rgb, 0.9 * lk);
      ctx.beginPath();
      ctx.arc(pad + pt.x * cs, pad + pt.y * cs, Math.max(0.7, pt.size * cs * (0.4 + 0.6 * lk)), 0, TAU);
      ctx.fill();
    }

    // floating texts
    for (i = 0; i < state.texts.length; i++) {
      var tx = state.texts[i];
      var tk = 1 - tx.age / tx.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, tk * 1.6));
      ctx.font = '800 ' + Math.max(11, Math.round(cs * 1.5)) + 'px "SF Pro Display", system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillText(tx.text, pad + tx.x * cs + 1, pad + tx.y * cs + 1);
      ctx.fillStyle = tx.color;
      ctx.fillText(tx.text, pad + tx.x * cs, pad + tx.y * cs);
      ctx.restore();
    }
  }

  /* ── main loop ──────────────────────────────────────────── */

  var lastFrame = 0;

  function frame(now) {
    var dt = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 0.016;
    lastFrame = now;
    if (state.phase === 'playing' && !state.paused && state.game) step(dt);
    stepFx(dt);
    render(now);
    window.requestAnimationFrame(frame);
  }

  /* ── lifecycle + controls ───────────────────────────────── */

  function pauseGame() {
    state.paused = true;
    clearInput();
    SoundNS.suspend();
  }

  function resumeGame() {
    if (state.phase === 'playing') state.paused = false;
    SoundNS.resume();
  }

  window.V3App = {
    back: function () {
      if (state.phase === 'intro') return false;
      openIntro();
      return true;
    },
    pause: pauseGame,
    resume: resumeGame,
    state: function () {
      var g = state.game;
      return {
        phase: state.phase,
        level: state.level,
        paused: state.paused,
        timeLeft: g ? g.timeLeft : 0,
        pct: g ? g.percentages() : [0, 0, 0],
        player: g ? { x: g.players[0].x, y: g.players[0].y, alive: g.players[0].alive, trail: g.players[0].trail.length } : null,
      };
    },
  };

  el.back.addEventListener('click', function () {
    try { window.location.href = 'virus3://home'; } catch (err) { /* ignore */ }
  });

  el.sound.addEventListener('click', function () {
    state.sound = !state.sound;
    SoundNS.setEnabled(state.sound);
    save(KEY_SOUND, state.sound ? 1 : 0);
    if (state.sound) SoundNS.ui();
    el.sound.setAttribute('aria-pressed', state.sound ? 'true' : 'false');
  });

  el.start.addEventListener('click', function () {
    SoundNS.unlock();
    startGame(state.level);
  });

  el.restart.addEventListener('click', function () {
    SoundNS.unlock();
    SoundNS.ui();
    if (state.phase === 'playing' || state.phase === 'over') startGame(state.level);
  });

  el.levelPill.addEventListener('click', function () {
    SoundNS.unlock();
    SoundNS.ui();
    if (state.phase === 'playing' || state.phase === 'over') openIntro();
  });

  el.again.addEventListener('click', function () {
    SoundNS.unlock();
    hideOverlay(el.result);
    startGame(state.level);
  });

  el.changeLevel.addEventListener('click', function () {
    SoundNS.ui();
    hideOverlay(el.result);
    openIntro();
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) pauseGame();
    else resumeGame();
  });

  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', function () { window.setTimeout(layout, 60); });
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(function () { layout(); }).observe(canvas.parentNode);
  }

  /* ── boot ───────────────────────────────────────────────── */

  SoundNS.setEnabled(state.sound);
  el.sound.setAttribute('aria-pressed', state.sound ? 'true' : 'false');
  layout();
  openIntro();
  window.requestAnimationFrame(frame);
})();
