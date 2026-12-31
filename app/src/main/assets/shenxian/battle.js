/* 《神仙打架》战斗回放：Canvas 画战场，事件流来自 core.runBattle
 * 只做表现，不做任何数值判定（判定全在 core）。
 */
(function (root) {
  'use strict';

  var VW = 720;            // 虚拟宽度（高度按画布实际比例算）
  var cv = null, ctx = null;
  var scale = 1, vh = 1280;
  var IMG = {};
  var raf = 0;
  var resizeBound = false;

  var S = {
    active: false, speed: 1, sim: null, stage: null, opts: null,
    events: [], idx: 0, wait: 0, endWait: 0, finished: false,
    units: {}, order: [], nums: [], clock: 0, last: 0
  };

  var UNIT = 150;          // 常规头像边长
  var BOSS_W = 240, BOSS_H = 200;

  function loadImg(art, cb) {
    if (IMG[art]) { cb(IMG[art]); return; }
    var im = new Image();
    im.onload = function () { IMG[art] = im; cb(im); };
    im.onerror = function () { IMG[art] = im; cb(im); };
    im.src = 'art/' + art;
  }

  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function drawCover(c, im, x, y, w, h) {
    if (!im || !im.width) return;
    var s = Math.max(w / im.width, h / im.height);
    var dw = im.width * s, dh = im.height * s;
    c.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  function layout() {
    var top = vh * 0.18, bottom = vh * 0.80;
    var gap = (bottom - top) / 3;
    for (var i = 0; i < S.order.length; i++) {
      var u = S.order[i], d = u.def;
      var x, y = top + (d.slot + 0.5) * gap;
      if (d.side === 'ally') {
        x = d.pos === 'front' ? 310 : 142;
        if (d.pos === 'back') y -= gap * 0.16;
      } else {
        x = d.pos === 'back' ? 655 : (d.boss ? 548 : 578);
      }
      u.x = x;
      u.y = y;
      u.w = d.boss ? BOSS_W : UNIT;
      u.h = d.boss ? BOSS_H : UNIT;
    }
  }

  function resize() {
    if (!cv) return;
    var rect = cv.getBoundingClientRect();
    var w = Math.max(1, Math.round(rect.width));
    var h = Math.max(1, Math.round(rect.height));
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    scale = cv.width / VW;
    vh = cv.height / scale;
    layout();
  }

  // ------------------------------------------------------------- 绘制
  function drawBg() {
    var im = IMG['battle_bg.webp'];
    ctx.fillStyle = '#14100e';
    ctx.fillRect(0, 0, VW, vh);
    if (im && im.width) drawCover(ctx, im, 0, 0, VW, vh);
    // 压暗上下两端，让血条/名字更清楚
    var g = ctx.createLinearGradient(0, 0, 0, vh);
    g.addColorStop(0, 'rgba(12,9,7,0.72)');
    g.addColorStop(0.28, 'rgba(12,9,7,0.16)');
    g.addColorStop(0.82, 'rgba(12,9,7,0.16)');
    g.addColorStop(1, 'rgba(12,9,7,0.78)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VW, vh);
  }

  function drawUnit(u) {
    var d = u.def;
    var w = d.boss ? BOSS_W : UNIT;
    var h = d.boss ? BOSS_H : UNIT;
    if (u.fade <= 0.02) return;

    var sh = u.shake > 0 ? Math.sin(S.clock * 0.07) * 7 * u.shake : 0;
    var lunge = (u.lunge > 0 ? u.lunge : 0) * (d.side === 'ally' ? 1 : -1) * 22;
    var x = u.x - w / 2 + lunge + sh;
    var y = u.y - h / 2;

    ctx.save();
    ctx.globalAlpha = u.fade;

    // 影子
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(u.x + lunge, u.y + h / 2 + 8, w * 0.42, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // 头像框
    rr(ctx, x, y, w, h, d.boss ? 20 : 16);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#1b1410';
    ctx.fillRect(x, y, w, h);
    drawCover(ctx, IMG[d.art], x, y, w, h);
    if (u.flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + (0.8 * u.flash).toFixed(3) + ')';
      ctx.fillRect(x, y, w, h);
    }
    // 顶部渐变压暗，名字更好读
    var tg = ctx.createLinearGradient(0, y, 0, y + h * 0.5);
    tg.addColorStop(0, 'rgba(0,0,0,0.55)');
    tg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = tg;
    ctx.fillRect(x, y, w, h * 0.5);
    ctx.restore();

    // 金属边
    ctx.lineWidth = d.boss ? 6 : 5;
    ctx.strokeStyle = d.side === 'ally' ? '#e8b650' : '#a8452f';
    if (d.boss) ctx.strokeStyle = '#ff6b3d';
    rr(ctx, x, y, w, h, d.boss ? 20 : 16);
    ctx.stroke();

    // 名字
    ctx.font = '700 ' + (d.boss ? 30 : 25) + 'px system-ui, "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.86)';
    ctx.strokeText(d.name, u.x + lunge, y - 16);
    ctx.fillStyle = d.side === 'ally' ? '#ffe6b4' : '#ffd0c0';
    ctx.fillText(d.name, u.x + lunge, y - 16);

    // 血条
    var bw = d.boss ? 210 : 132, bh = d.boss ? 18 : 15;
    var bx = u.x + lunge - bw / 2, by = y + h + 16;
    var pct = u.max > 0 ? Math.max(0, Math.min(1, u.hp / u.max)) : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    rr(ctx, bx - 3, by - 3, bw + 6, bh + 6, 9);
    ctx.fill();
    ctx.fillStyle = '#2a1a12';
    rr(ctx, bx, by, bw, bh, 7);
    ctx.fill();
    // 绿→红
    var r = Math.round(180 * (1 - pct) + 60);
    var gg = Math.round(200 * pct + 40);
    ctx.fillStyle = 'rgb(' + Math.min(230, r) + ',' + Math.min(210, gg) + ',60)';
    rr(ctx, bx, by, Math.max(2, bw * pct), bh, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    rr(ctx, bx, by, bw, bh, 7);
    ctx.stroke();

    // 数值：Boss 画在血条上，普通单位画在条下
    var hpText = Math.ceil(u.hp) + '/' + u.max;
    if (d.boss) {
      ctx.font = '700 17px system-ui, "Noto Sans SC", sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.strokeText(hpText, u.x + lunge, by + bh / 2 + 1);
      ctx.fillStyle = '#fdf3dd';
      ctx.fillText(hpText, u.x + lunge, by + bh / 2 + 1);
    } else {
      ctx.font = '700 20px system-ui, "Noto Sans SC", sans-serif';
      ctx.fillStyle = 'rgba(246,234,214,0.92)';
      ctx.fillText(hpText, u.x + lunge, by + bh + 18);
    }
    ctx.restore();
  }

  function drawNums() {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = 0; i < S.nums.length; i++) {
      var n = S.nums[i];
      var a = Math.max(0, Math.min(1, n.life / 260));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = n.font;
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.strokeText(n.text, n.x, n.y);
      ctx.fillStyle = n.color;
      ctx.fillText(n.text, n.x, n.y);
      ctx.restore();
    }
  }

  function draw() {
    if (!ctx) return;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, VW, vh);
    drawBg();
    var i;
    for (i = 0; i < S.order.length; i++) if (S.order[i].def.pos === 'back') drawUnit(S.order[i]);
    for (i = 0; i < S.order.length; i++) if (S.order[i].def.pos !== 'back') drawUnit(S.order[i]);
    drawNums();
  }

  // ------------------------------------------------------------- 事件
  // 数字冒出的高度：落在头像上半部，避开头顶的名字
  function headY(u) { return u.y - (u.h || UNIT) * 0.28; }

  function addNum(x, y, text, kind) {
    var font, color;
    if (kind === 'crit') { font = '700 62px system-ui, sans-serif'; color = '#ffd24a'; }
    else if (kind === 'heal') { font = '700 46px system-ui, sans-serif'; color = '#6fe08a'; }
    else if (kind === 'buff') { font = '700 34px system-ui, sans-serif'; color = '#ffcf7a'; }
    else { font = '700 46px system-ui, sans-serif'; color = '#fdf6e8'; }
    S.nums.push({ x: x, y: y, text: text, font: font, color: color, life: kind === 'buff' ? 620 : 780 });
  }

  function applyEvent(ev) {
    var u, t;
    switch (ev.t) {
      case 'round':
        if (S.opts.onRound) S.opts.onRound(ev.n);
        return 90;
      case 'skill':
        u = S.units[ev.uid];
        if (u) u.lunge = 1;
        if (S.opts.onSkill) S.opts.onSkill(ev.name);
        return 400;
      case 'act':
        u = S.units[ev.uid];
        if (u) u.lunge = 1;
        return 130;
      case 'hit':
        t = S.units[ev.target];
        if (t) {
          t.target = ev.hp;
          t.flash = 1;
          t.shake = 1;
          addNum(t.x + (Math.random() * 84 - 42), headY(t) - Math.random() * 18, '-' + ev.dmg, ev.crit ? 'crit' : 'hit');
        }
        return 200;
      case 'heal':
        t = S.units[ev.target];
        if (t) {
          t.target = ev.hp;
          addNum(t.x, headY(t), '+' + ev.amount, 'heal');
        }
        return 170;
      case 'buff':
        t = S.units[ev.target];
        if (t) {
          var label = ev.kind === 'shield' ? '减伤 ' + Math.round(ev.pct * 100) + '%' : '攻 +' + Math.round(ev.pct * 100) + '%';
          addNum(t.x, headY(t) - 26, label, 'buff');
        }
        return 130;
      case 'death':
        t = S.units[ev.uid] || S.units[ev.target];
        if (t) t.dead = true;
        return 130;
      case 'end':
        S.endWait = 520;
        return 0;
      default:
        return 40;
    }
  }

  function applySilent(ev) {
    var t;
    if (ev.t === 'hit') {
      t = S.units[ev.target];
      if (t) { t.hp = ev.hp; t.target = ev.hp; t.flash = 0; t.shake = 0; }
    } else if (ev.t === 'heal') {
      t = S.units[ev.target];
      if (t) { t.hp = ev.hp; t.target = ev.hp; }
    } else if (ev.t === 'death') {
      t = S.units[ev.uid] || S.units[ev.target];
      if (t) { t.dead = true; t.target = 0; t.hp = 0; }
    } else if (ev.t === 'round') {
      if (S.opts.onRound) S.opts.onRound(ev.n);
    } else if (ev.t === 'skill') {
      if (S.opts.onSkill) S.opts.onSkill(ev.name);
    } else if (ev.t === 'end') {
      S.endWait = 0;
    }
  }

  function update(dt) {
    S.clock += dt;
    var i, u;
    for (i in S.units) {
      u = S.units[i];
      u.hp += (u.target - u.hp) * Math.min(1, dt * 0.016);
      if (Math.abs(u.target - u.hp) < 0.6) u.hp = u.target;
      if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 0.006);
      if (u.shake > 0) u.shake = Math.max(0, u.shake - dt * 0.005);
      if (u.lunge > 0) u.lunge = Math.max(0, u.lunge - dt * 0.0065);
      if (u.dead && u.fade > 0) u.fade = Math.max(0, u.fade - dt * 0.004);
    }
    for (i = S.nums.length - 1; i >= 0; i--) {
      var n = S.nums[i];
      n.life -= dt;
      n.y -= dt * 0.06;
      if (n.life <= 0) S.nums.splice(i, 1);
    }

    if (S.idx < S.events.length) {
      S.wait -= dt;
      if (S.wait <= 0) {
        var ev = S.events[S.idx++];
        S.wait = applyEvent(ev);
      }
    } else if (!S.finished) {
      S.endWait -= dt;
      if (S.endWait <= 0) {
        S.finished = true;
        finish();
      }
    }
  }

  function finish() {
    S.active = false;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (S.opts && S.opts.onEnd) S.opts.onEnd(S.sim);
  }

  function frame(now) {
    if (!S.active) return;
    var dt = Math.min(120, now - S.last) * S.speed;
    S.last = now;
    update(dt);
    draw();
    if (S.active) raf = requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------- 对外接口
  function start(sim, stage, opts) {
    stop();
    S.sim = sim;
    S.stage = stage;
    S.opts = opts || {};
    S.events = sim.events.slice();
    S.idx = 0;
    S.wait = 260;
    S.endWait = 0;
    S.finished = false;
    S.nums = [];
    S.clock = 0;
    S.units = {};
    S.order = [];
    S.speed = 1;

    cv = document.getElementById('battle-canvas');
    ctx = cv.getContext('2d');

    var list = sim.start.allies.concat(sim.start.enemies);
    var pending = 0;
    var onDone = function () {
      pending--;
      if (pending > 0) return;
      resize();
      S.last = (window.performance && performance.now) ? performance.now() : Date.now();
      S.active = true;
      raf = requestAnimationFrame(frame);
    };

    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      var u = {
        def: { name: d.name, art: d.art, side: d.side, pos: d.pos, slot: d.slot, boss: !!d.boss, rarity: d.rarity },
        hp: d.maxHp, max: d.maxHp, target: d.maxHp,
        fade: 1, flash: 0, shake: 0, lunge: 0, dead: false, x: 0, y: 0
      };
      S.units[d.uid] = u;
      S.order.push(u);
    }
    layout();
    // 预载图片（背景 + 双方头像）
    var arts = ['battle_bg.webp'];
    for (var k = 0; k < list.length; k++) if (arts.indexOf(list[k].art) < 0) arts.push(list[k].art);
    pending = arts.length;
    for (var a = 0; a < arts.length; a++) loadImg(arts[a], onDone);

    if (!resizeBound) {
      resizeBound = true;
      window.addEventListener('resize', resize);
    }
  }

  function stop() {
    S.active = false;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  function setSpeed(x) { S.speed = x; }

  function skip() {
    if (!S.active) return;
    while (S.idx < S.events.length) applySilent(S.events[S.idx++]);
    for (var i in S.units) {
      var u = S.units[i];
      u.hp = u.target;
      u.fade = u.dead ? 0 : 1;
      u.flash = 0;
      u.shake = 0;
      u.lunge = 0;
    }
    S.nums = [];
    S.finished = true;
    finish();
  }

  root.SXBattle = {
    start: start,
    stop: stop,
    skip: skip,
    setSpeed: setSpeed,
    resize: resize
  };
})(window);
