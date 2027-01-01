/* 《神仙打架》战斗回放：Canvas 画战场，事件流来自 core.runBattle
 * 只做表现，不做任何数值判定（判定全在 core）。
 */
(function (root) {
  'use strict';

  var VW = 720;            // 虚拟宽度（高度按画布实际比例算）
  var cv = null, ctx = null;
  var scale = 1, vh = 1280;
  var IMG = {};
  var generation = 0; // 切回地图后不允许上一次图片回调重启旧战斗
  var raf = 0;
  var resizeBound = false;

  var S = {
    active: false, speed: 1, sim: null, stage: null, opts: null,
    events: [], idx: 0, wait: 0, endWait: 0, finished: false,
    units: {}, order: [], nums: [], clock: 0, last: 0
  };

  var UNIT_W = 192, UNIT_H = 168;
  var field = null;

  function loadImg(art, cb) {
    if (IMG[art]) { cb(IMG[art]); return; }
    var im = new Image();
    im.onload = function () { IMG[art] = im; cb(im); };
    im.onerror = function () {
      // 若局部资源损坏，仍用同名原画完成战斗。不要把失败图片传给 drawImage。
      im.onerror = function () { cb(null); };
      if (art === 'art/q/extra_stone.webp') im.src = 'art/enemy_minion.webp';
      else if (art === 'art/q/extra_celestial.webp') im.src = 'art/enemy_boss.webp';
      else if (art.indexOf('art/q/') === 0) im.src = 'art/' + art.slice('art/q/'.length);
      else cb(null);
    };
    im.src = art;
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

  // A mobile portrait formation: enemy back/front above, ally front/back below.
  // Keep slot identity stable throughout a battle (including after a death).
  function formation(height, defs) {
    var top = 100, bottom = height - 155;
    var band = Math.min(90, Math.max(48, (bottom - top) * 0.085));
    var middle = (top + bottom) / 2;
    var rowPitch = Math.max(1, (bottom - top - band) / 4);
    var rows = {
      'enemy:back': top + rowPitch * 0.5,
      'enemy:front': top + rowPitch * 1.5,
      'ally:front': middle + band / 2 + rowPitch * 0.5,
      'ally:back': middle + band / 2 + rowPitch * 1.5
    };
    var counts = {};
    defs.forEach(function (d) {
      var key = d.side + ':' + d.pos;
      counts[key] = (counts[key] || 0) + 1;
    });
    var cardH = Math.max(30, Math.min(UNIT_H, rowPitch - 90));
    var cardW = Math.min(UNIT_W, cardH * 1.38);
    return {
      middle: middle, band: band, rows: rows, top: top, bottom: bottom,
      cards: defs.map(function (d) {
        var key = d.side + ':' + d.pos;
        var x = d.side === 'enemy' ? VW / 2 + (d.slot - (counts[key] - 1) / 2) * 218 : VW / 2 + (d.slot - 1) * 218;
        var y = rows[key];
        // Enemy groups without a back row use the empty space instead of hugging the centre.
        if (d.side === 'enemy' && d.pos === 'front' && !counts['enemy:back']) y -= rowPitch * 0.30;
        return { x: x, y: y, w: Math.min(205, cardW * (d.boss ? 1.10 : 1)), h: Math.min(rowPitch - 50, cardH * (d.boss ? 1.07 : 1)) };
      })
    };
  }

  function layout() {
    field = formation(vh, S.order.map(function (u) { return u.def; }));
    S.order.forEach(function (u, i) {
      var f = field.cards[i];
      u.x = f.x; u.y = f.y; u.w = f.w; u.h = f.h;
    });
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
    var im = IMG['art/battle_bg.webp'];
    ctx.fillStyle = '#14100e';
    ctx.fillRect(0, 0, VW, vh);
    if (im && im.width) drawCover(ctx, im, 0, 0, VW, vh);
    // Warm enemy and cool ally overlays keep the two formations readable over the illustration.
    var g = ctx.createLinearGradient(0, 0, 0, vh);
    g.addColorStop(0, 'rgba(39,12,11,0.74)');
    g.addColorStop(0.45, 'rgba(43,15,10,0.27)');
    g.addColorStop(0.55, 'rgba(12,26,35,0.26)');
    g.addColorStop(1, 'rgba(8,19,26,0.80)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VW, vh);
    if (!field) return;
    var y = field.middle;
    var line = ctx.createLinearGradient(0, 0, VW, 0);
    line.addColorStop(0, 'rgba(236,198,110,0)');
    line.addColorStop(0.5, 'rgba(236,198,110,0.72)');
    line.addColorStop(1, 'rgba(236,198,110,0)');
    ctx.strokeStyle = line;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, y - field.band / 2); ctx.lineTo(VW - 20, y - field.band / 2);
    ctx.moveTo(20, y + field.band / 2); ctx.lineTo(VW - 20, y + field.band / 2);
    ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillStyle = '#ffd0b2'; ctx.fillText('敌方 ↑', 125, y);
    ctx.fillStyle = '#e7cb83'; ctx.fillText('VS', VW / 2, y);
    ctx.fillStyle = '#b6e4ec'; ctx.fillText('↓ 我方', VW - 125, y);
  }

  function drawUnit(u) {
    var d = u.def;
    var w = u.w, h = u.h;
    if (u.fade <= 0.02) return;

    var sh = u.shake > 0 ? Math.sin(S.clock * 0.07) * 7 * u.shake : 0;
    var lunge = Math.max(0, u.lunge) * (d.side === 'ally' ? -1 : 1) * 22;
    var x = u.x - w / 2 + sh;
    var y = u.y - h / 2 + lunge;

    ctx.save();
    ctx.globalAlpha = u.fade;

    // 影子
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(u.x + sh, u.y + lunge + h / 2 + 8, w * 0.42, 10, 0, 0, Math.PI * 2);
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
    ctx.strokeStyle = d.side === 'ally' ? '#77d2df' : '#d87a58';
    if (d.boss) ctx.strokeStyle = '#ff6b3d';
    rr(ctx, x, y, w, h, d.boss ? 20 : 16);
    ctx.stroke();

    // 外框红/青辨敌我；小印用“形 + 职业字 + 色”表定位，不让稀有度抢走角色信息。
    if (root.SXSkin.mode() === 'q' && d.chip) {
      var chipW = Math.min(58, w * 0.39), chipH = Math.min(29, h * 0.27);
      var chipX = x + 4, chipY = y + h - chipH - 3;
      ctx.fillStyle = d.chip.color;
      rr(ctx, chipX, chipY, chipW, chipH, 5);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold ' + Math.floor(chipH * 0.75) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(d.chip.symbol + ' ' + d.chip.text, chipX + chipW / 2, chipY + chipH / 2 + 1, chipW - 4);
    }

    if (u.marked && !u.dead) {
      var markSize = Math.min(30, h * 0.31), mx = x + w - markSize - 4, my = y + 4;
      ctx.fillStyle = '#793280';
      rr(ctx, mx, my, markSize, markSize, 6); ctx.fill();
      ctx.strokeStyle = '#ffdf99'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#fff1c8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold ' + Math.floor(markSize * 0.74) + 'px system-ui, sans-serif';
      ctx.fillText('印', mx + markSize / 2, my + markSize / 2 + 1, markSize - 4);
    }

    // 名字
    ctx.font = '700 ' + (d.boss ? 30 : 25) + 'px system-ui, "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.86)';
    ctx.strokeText(d.name, u.x + sh, y - 14, w + 14);
    ctx.fillStyle = d.side === 'ally' ? '#e2f6fa' : '#ffd0c0';
    ctx.fillText(d.name, u.x + sh, y - 14, w + 14);

    // 血条
    var bw = w - 14, bh = d.boss ? 16 : 13;
    var bx = u.x + sh - bw / 2, by = y + h + 7;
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
    if (pct > 0) { rr(ctx, bx, by, Math.max(2, bw * pct), bh, Math.min(6, bw * pct / 2)); ctx.fill(); }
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
      ctx.strokeText(hpText, u.x + sh, by + bh / 2 + 1);
      ctx.fillStyle = '#fdf3dd';
      ctx.fillText(hpText, u.x + sh, by + bh / 2 + 1);
    } else {
      ctx.font = '700 18px system-ui, "Noto Sans SC", sans-serif';
      ctx.fillStyle = 'rgba(246,234,214,0.92)';
      ctx.fillText(hpText, u.x + sh, by + bh + 12, w);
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
    // Draw far-to-near in the actual screen order; acting units can jump into the middle.
    var ordered = S.order.slice().sort(function (a, b) { return a.y - b.y; });
    for (i = 0; i < ordered.length; i++) drawUnit(ordered[i]);
    drawNums();
  }

  // ------------------------------------------------------------- 事件
  // 数字冒出的高度：落在头像上半部，避开头顶的名字
  function headY(u) { return u.y - (u.h || UNIT_H) * 0.28; }

  function addNum(x, y, text, kind) {
    var font, color;
    if (kind === 'crit') { font = '700 62px system-ui, sans-serif'; color = '#ffd24a'; }
    else if (kind === 'heal') { font = '700 46px system-ui, sans-serif'; color = '#6fe08a'; }
    else if (kind === 'tactic') { font = '800 26px system-ui, sans-serif'; color = '#ffebae'; }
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
          t.marked = !!ev.marked;
          if (ev.tactic || ev.guarded) addNum(t.x, headY(t) - 40, [ev.tactic, ev.guarded && '金身'].filter(Boolean).join('·'), 'tactic');
          addNum(t.x + (Math.random() * 84 - 42), headY(t) - Math.random() * 18, '-' + ev.dmg, ev.crit ? 'crit' : 'hit');
        }
        return 200;
      case 'heal':
        t = S.units[ev.target];
        if (t) {
          t.target = ev.hp;
          addNum(t.x, headY(t), (ev.tactic ? ev.tactic + ' +' : '+') + ev.amount, 'heal');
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
      if (t) { t.hp = ev.hp; t.target = ev.hp; t.marked = !!ev.marked; t.flash = 0; t.shake = 0; }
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
    var run = generation;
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
    var assets = ['art/battle_bg.webp'];
    var pending = 0;
    var onDone = function () {
      if (run !== generation) return;
      pending--;
      if (pending > 0) return;
      resize();
      S.last = (window.performance && performance.now) ? performance.now() : Date.now();
      S.active = true;
      raf = requestAnimationFrame(frame);
    };

    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      var file = d.art;
      // The two extra Q portraits distinguish actual stage enemy families, without changing combat data.
      if (d.side === 'enemy' && root.SXSkin.mode() === 'q') {
        if (d.name === '山精') file = 'extra_stone.webp';
        else if (d.name === '天兵') file = 'tianbing.webp';
        else if (d.name === '巡道天将' || d.name === '天门守将' || d.name === '栈道守将') file = 'extra_celestial.webp';
      }
      var asset = root.SXSkin.art(file);
      if (assets.indexOf(asset) < 0) assets.push(asset);
      var role = root.SXSkin.roleInfo(d.role);
      var chip = role ? { text: d.role, symbol: role.symbol, color: role.color } :
        (d.boss ? { text: '首领', symbol: '★', color: '#9a3d3c' } : null);
      var u = {
        def: { name: d.name, art: asset, side: d.side, pos: d.pos, slot: d.slot, boss: !!d.boss, rarity: d.rarity, chip: chip },
        hp: d.maxHp, max: d.maxHp, target: d.maxHp,
        fade: 1, flash: 0, shake: 0, lunge: 0, dead: false, x: 0, y: 0
      };
      S.units[d.uid] = u;
      S.order.push(u);
    }
    layout();
    // 预载图片（背景 + 双方头像）
    pending = assets.length;
    for (var a = 0; a < assets.length; a++) loadImg(assets[a], onDone);

    if (!resizeBound) {
      resizeBound = true;
      window.addEventListener('resize', resize);
    }
  }

  function stop() {
    generation++;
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
