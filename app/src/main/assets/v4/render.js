(function () {
  'use strict';
  var P = window.V4Palette;
  var INK = P.ink;
  var HIGH_COLS = [4, 5, 8, 9];

  function rr(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }
  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
  function strokeInk(ctx, w) {
    ctx.lineWidth = w || 2.5;
    ctx.strokeStyle = INK;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  function fillStroke(ctx, fill, w) {
    ctx.fillStyle = fill; ctx.fill();
    strokeInk(ctx, w);
  }
  function outlineText(ctx, text, x, y, color, size, align) {
    ctx.font = '800 ' + size + 'px system-ui, sans-serif';
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }
  function drawSky(ctx, W, H) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, P.skyTop);
    g.addColorStop(0.7, P.skyBottom);
    g.addColorStop(1, P.cream);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  function drawCloud(ctx, x, y, s) {
    ctx.fillStyle = P.cloud;
    circle(ctx, x, y, 14 * s); ctx.fill();
    circle(ctx, x + 14 * s, y - 4 * s, 12 * s); ctx.fill();
    circle(ctx, x + 28 * s, y, 11 * s); ctx.fill();
    rr(ctx, x - 12 * s, y - 2 * s, 52 * s, 14 * s, 7 * s);
    ctx.fillStyle = P.cloud; ctx.fill();
    ctx.fillStyle = P.cloudShade;
    rr(ctx, x - 8 * s, y + 8 * s, 44 * s, 4 * s, 2 * s); ctx.fill();
  }
  function drawHills(ctx, W, H, scroll, baseY) {
    ctx.fillStyle = P.farHill;
    for (var i = -2; i < 9; i++) {
      var x = i * 96 - (scroll * 0.25 % 96);
      circle(ctx, x, baseY, 78); ctx.fill();
    }
    ctx.fillRect(0, baseY, W, H - baseY);
    ctx.fillStyle = P.midHill;
    for (var j = -2; j < 9; j++) {
      var x2 = j * 112 - (scroll * 0.5 % 112);
      circle(ctx, x2 + 40, baseY + 46, 74); ctx.fill();
    }
    ctx.fillRect(0, baseY + 46, W, H - baseY);
  }
  function drawPlatform(ctx, x, y, w, h) {
    rr(ctx, x, y, w, h, 6);
    ctx.fillStyle = P.greenDeep; ctx.fill();
    rr(ctx, x, y, w, Math.max(6, h * 0.55), 5);
    ctx.fillStyle = P.green; ctx.fill();
    ctx.fillStyle = P.greenLight;
    rr(ctx, x + 2, y + 1, w - 4, 3, 1.5); ctx.fill();
    rr(ctx, x, y, w, h, 6);
    strokeInk(ctx, 2.5);
  }
  function drawHero(ctx, x, y, s, heroId, opts) {
    opts = opts || {};
    var col = heroId === 'h_sugar' ? P.pink : heroId === 'h_glue' ? P.green : P.honey;
    ctx.save();
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    // shadow
    ctx.globalAlpha = (opts.alpha !== undefined ? opts.alpha : 1) * 0.18;
    ctx.fillStyle = P.shadow;
    ctx.beginPath(); ctx.ellipse(x, y + 1, 12 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = opts.alpha !== undefined ? opts.alpha : 1;
    // legs
    ctx.strokeStyle = INK; ctx.lineWidth = 3 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 4 * s, y - 10 * s); ctx.lineTo(x - 5 * s, y - 2 * s);
    ctx.moveTo(x + 4 * s, y - 10 * s); ctx.lineTo(x + 5 * s, y - 2 * s); ctx.stroke();
    // boots
    ctx.fillStyle = P.inkSoft;
    rr(ctx, x - 9 * s, y - 4 * s, 7 * s, 4 * s, 2 * s); ctx.fill();
    rr(ctx, x + 2 * s, y - 4 * s, 7 * s, 4 * s, 2 * s); ctx.fill();
    // body
    rr(ctx, x - 9 * s, y - 21 * s, 18 * s, 13 * s, 5 * s);
    fillStroke(ctx, P.panel, 2.5 * s);
    // scarf
    rr(ctx, x - 9.5 * s, y - 23 * s, 19 * s, 5 * s, 2.5 * s);
    fillStroke(ctx, col, 2 * s);
    // head
    circle(ctx, x, y - 31 * s, 10 * s);
    fillStroke(ctx, P.panel, 2.5 * s);
    // hair cap
    ctx.beginPath();
    ctx.arc(x, y - 31 * s, 10 * s, Math.PI * 1.05, Math.PI * 1.95);
    ctx.closePath();
    ctx.fillStyle = col; ctx.fill();
    strokeInk(ctx, 2 * s);
    // eyes
    ctx.fillStyle = INK;
    circle(ctx, x - 3.6 * s, y - 30 * s, 2.1 * s); ctx.fill();
    circle(ctx, x + 3.6 * s, y - 30 * s, 2.1 * s); ctx.fill();
    ctx.fillStyle = P.cloud;
    circle(ctx, x - 4.2 * s, y - 30.8 * s, 0.8 * s); ctx.fill();
    circle(ctx, x + 3 * s, y - 30.8 * s, 0.8 * s); ctx.fill();
    // mouth
    ctx.strokeStyle = INK; ctx.lineWidth = 1.4 * s;
    ctx.beginPath(); ctx.arc(x, y - 26.5 * s, 2.2 * s, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.restore();
  }
  function drawEnemy(ctx, x, y, s, defId, opts) {
    opts = opts || {};
    ctx.save();
    if (opts.flash) { ctx.globalAlpha = 0.98; }
    if (defId === 'slime') {
      ctx.beginPath();
      ctx.ellipse(x, y - 12 * s, 14 * s, 13 * s, 0, Math.PI, Math.PI * 2);
      ctx.lineTo(x + 14 * s, y - 3 * s);
      ctx.quadraticCurveTo(x + 14 * s, y, x + 8 * s, y);
      ctx.lineTo(x - 8 * s, y);
      ctx.quadraticCurveTo(x - 14 * s, y, x - 14 * s, y - 3 * s);
      ctx.closePath();
      fillStroke(ctx, P.foe, 2.5 * s);
      ctx.beginPath(); ctx.ellipse(x - 4 * s, y - 19 * s, 4 * s, 2.4 * s, -0.5, 0, Math.PI * 2);
      ctx.fillStyle = P.foeLight; ctx.fill();
      ctx.fillStyle = P.cloud;
      circle(ctx, x - 5 * s, y - 12 * s, 4 * s); ctx.fill();
      circle(ctx, x + 5 * s, y - 12 * s, 4 * s); ctx.fill();
      ctx.fillStyle = INK;
      circle(ctx, x - 5 * s, y - 12 * s, 2 * s); ctx.fill();
      circle(ctx, x + 5 * s, y - 12 * s, 2 * s); ctx.fill();
    } else if (defId === 'crab') {
      ctx.strokeStyle = INK; ctx.lineWidth = 2 * s; ctx.lineCap = 'round';
      for (var i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(x - 9 * s + i * 9 * s, y - 6 * s); ctx.lineTo(x - 11 * s + i * 11 * s, y); ctx.stroke();
      }
      circle(ctx, x, y - 14 * s, 11 * s); fillStroke(ctx, P.pink, 2.5 * s);
      circle(ctx, x - 14 * s, y - 18 * s, 4.5 * s); fillStroke(ctx, P.pinkLight, 2 * s);
      circle(ctx, x + 14 * s, y - 18 * s, 4.5 * s); fillStroke(ctx, P.pinkLight, 2 * s);
      ctx.fillStyle = P.cloud;
      circle(ctx, x - 4 * s, y - 17 * s, 3.4 * s); ctx.fill();
      circle(ctx, x + 4 * s, y - 17 * s, 3.4 * s); ctx.fill();
      ctx.fillStyle = INK;
      circle(ctx, x - 4 * s, y - 17 * s, 1.7 * s); ctx.fill();
      circle(ctx, x + 4 * s, y - 17 * s, 1.7 * s); ctx.fill();
    } else if (defId === 'mushroom') {
      rr(ctx, x - 5 * s, y - 14 * s, 10 * s, 14 * s, 4 * s); fillStroke(ctx, P.panel, 2.5 * s);
      ctx.beginPath(); ctx.ellipse(x, y - 14 * s, 13 * s, 10 * s, 0, Math.PI, Math.PI * 2);
      ctx.closePath(); fillStroke(ctx, P.pink, 2.5 * s);
      ctx.fillStyle = P.panel;
      circle(ctx, x - 6 * s, y - 18 * s, 2.4 * s); ctx.fill();
      circle(ctx, x + 5 * s, y - 20 * s, 2 * s); ctx.fill();
      ctx.fillStyle = INK;
      circle(ctx, x - 2.4 * s, y - 8 * s, 1.6 * s); ctx.fill();
      circle(ctx, x + 2.4 * s, y - 8 * s, 1.6 * s); ctx.fill();
    } else if (defId === 'bat') {
      ctx.beginPath();
      ctx.moveTo(x - 8 * s, y - 16 * s);
      ctx.quadraticCurveTo(x - 22 * s, y - 24 * s, x - 18 * s, y - 8 * s);
      ctx.quadraticCurveTo(x - 12 * s, y - 12 * s, x - 8 * s, y - 12 * s);
      ctx.closePath(); fillStroke(ctx, P.arcane, 2 * s);
      ctx.beginPath();
      ctx.moveTo(x + 8 * s, y - 16 * s);
      ctx.quadraticCurveTo(x + 22 * s, y - 24 * s, x + 18 * s, y - 8 * s);
      ctx.quadraticCurveTo(x + 12 * s, y - 12 * s, x + 8 * s, y - 12 * s);
      ctx.closePath(); fillStroke(ctx, P.arcane, 2 * s);
      circle(ctx, x, y - 15 * s, 9 * s); fillStroke(ctx, P.foe, 2.5 * s);
      ctx.beginPath(); ctx.moveTo(x - 7 * s, y - 21 * s); ctx.lineTo(x - 4 * s, y - 27 * s); ctx.lineTo(x - 1 * s, y - 22 * s); ctx.closePath();
      fillStroke(ctx, P.foe, 2 * s);
      ctx.beginPath(); ctx.moveTo(x + 7 * s, y - 21 * s); ctx.lineTo(x + 4 * s, y - 27 * s); ctx.lineTo(x + 1 * s, y - 22 * s); ctx.closePath();
      fillStroke(ctx, P.foe, 2 * s);
      ctx.fillStyle = P.cloud;
      circle(ctx, x - 3.4 * s, y - 15 * s, 3 * s); ctx.fill();
      circle(ctx, x + 3.4 * s, y - 15 * s, 3 * s); ctx.fill();
      ctx.fillStyle = INK;
      circle(ctx, x - 3.4 * s, y - 15 * s, 1.5 * s); ctx.fill();
      circle(ctx, x + 3.4 * s, y - 15 * s, 1.5 * s); ctx.fill();
    } else if (defId === 'turtle') {
      ctx.strokeStyle = INK; ctx.lineWidth = 2.5 * s;
      for (var a = 0; a < 8; a++) {
        var ang = (Math.PI * 2 * a) / 8;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(ang) * 13 * s, y - 15 * s + Math.sin(ang) * 13 * s);
        ctx.lineTo(x + Math.cos(ang) * 18 * s, y - 15 * s + Math.sin(ang) * 18 * s);
        ctx.stroke();
      }
      circle(ctx, x, y - 15 * s, 14 * s); fillStroke(ctx, P.green, 3 * s);
      circle(ctx, x, y - 15 * s, 8 * s);
      ctx.fillStyle = P.greenLight; ctx.fill(); strokeInk(ctx, 2 * s);
      circle(ctx, x + 14 * s, y - 18 * s, 6 * s); fillStroke(ctx, P.greenLight, 2.5 * s);
      ctx.fillStyle = P.cloud;
      circle(ctx, x + 15 * s, y - 19 * s, 2.6 * s); ctx.fill();
      ctx.fillStyle = INK;
      circle(ctx, x + 16 * s, y - 19 * s, 1.4 * s); ctx.fill();
    } else if (defId === 'boss') {
      var ph2 = !!opts.phase2;
      // body
      rr(ctx, x - 26 * s, y - 42 * s, 52 * s, 42 * s, 20 * s);
      fillStroke(ctx, P.honeyLight, 3 * s);
      // caramel top
      ctx.beginPath();
      ctx.moveTo(x - 26 * s, y - 34 * s);
      ctx.quadraticCurveTo(x - 20 * s, y - 20 * s, x - 10 * s, y - 28 * s);
      ctx.quadraticCurveTo(x, y - 18 * s, x + 10 * s, y - 28 * s);
      ctx.quadraticCurveTo(x + 20 * s, y - 20 * s, x + 26 * s, y - 34 * s);
      ctx.quadraticCurveTo(x + 20 * s, y - 42 * s, x, y - 42 * s);
      ctx.quadraticCurveTo(x - 20 * s, y - 42 * s, x - 26 * s, y - 34 * s);
      ctx.closePath();
      fillStroke(ctx, ph2 ? P.danger : P.honeyDeep, 3 * s);
      // crown
      ctx.beginPath();
      ctx.moveTo(x - 10 * s, y - 44 * s);
      ctx.lineTo(x - 12 * s, y - 54 * s);
      ctx.lineTo(x - 5 * s, y - 48 * s);
      ctx.lineTo(x, y - 56 * s);
      ctx.lineTo(x + 5 * s, y - 48 * s);
      ctx.lineTo(x + 12 * s, y - 54 * s);
      ctx.lineTo(x + 10 * s, y - 44 * s);
      ctx.closePath();
      fillStroke(ctx, P.honey, 2.5 * s);
      // brows + eyes
      ctx.strokeStyle = INK; ctx.lineWidth = 3 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 15 * s, y - 34 * s); ctx.lineTo(x - 6 * s, y - 31 * s);
      ctx.moveTo(x + 15 * s, y - 34 * s); ctx.lineTo(x + 6 * s, y - 31 * s); ctx.stroke();
      ctx.fillStyle = P.cloud;
      circle(ctx, x - 10 * s, y - 25 * s, 5 * s); ctx.fill();
      circle(ctx, x + 10 * s, y - 25 * s, 5 * s); ctx.fill();
      ctx.fillStyle = INK;
      circle(ctx, x - 9 * s, y - 25 * s, 2.4 * s); ctx.fill();
      circle(ctx, x + 9 * s, y - 25 * s, 2.4 * s); ctx.fill();
      ctx.fillStyle = P.cloud;
      circle(ctx, x - 10 * s, y - 26 * s, 0.9 * s); ctx.fill();
      circle(ctx, x + 8 * s, y - 26 * s, 0.9 * s); ctx.fill();
      // mouth
      ctx.beginPath(); ctx.ellipse(x, y - 12 * s, 8 * s, 5 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = ph2 ? P.dangerDeep : P.ink; ctx.fill();
      ctx.fillStyle = P.cloud;
      rr(ctx, x - 5 * s, y - 16 * s, 4 * s, 3 * s, 1 * s); ctx.fill();
      rr(ctx, x + 1 * s, y - 16 * s, 4 * s, 3 * s, 1 * s); ctx.fill();
    } else if (defId === 'mini') {
      ctx.beginPath();
      ctx.ellipse(x, y - 8 * s, 9 * s, 8 * s, 0, Math.PI, Math.PI * 2);
      ctx.lineTo(x + 9 * s, y - 2 * s); ctx.quadraticCurveTo(x + 9 * s, y, x + 5 * s, y);
      ctx.lineTo(x - 5 * s, y); ctx.quadraticCurveTo(x - 9 * s, y, x - 9 * s, y - 2 * s);
      ctx.closePath(); fillStroke(ctx, P.honeyLight, 2 * s);
      ctx.fillStyle = INK;
      circle(ctx, x - 3 * s, y - 8 * s, 1.4 * s); ctx.fill();
      circle(ctx, x + 3 * s, y - 8 * s, 1.4 * s); ctx.fill();
    } else {
      circle(ctx, x, y - 12 * s, 12 * s); fillStroke(ctx, P.foe, 2.5 * s);
    }
    ctx.restore();
    if (opts.hpRatio !== undefined) {
      var bw = defId === 'boss' ? 46 * s : 26 * s;
      var bx = x - bw / 2;
      var by = y - (defId === 'boss' ? 62 * s : 36 * s);
      rr(ctx, bx, by, bw, 5, 2.5);
      ctx.fillStyle = P.panelLine; ctx.fill();
      if (opts.hpRatio > 0) {
        rr(ctx, bx, by, Math.max(3, bw * opts.hpRatio), 5, 2.5);
        ctx.fillStyle = P.danger; ctx.fill();
      }
      rr(ctx, bx, by, bw, 5, 2.5); strokeInk(ctx, 1.5);
      if (opts.shield > 0) {
        ctx.beginPath();
        ctx.moveTo(bx - 7, by + 2.5);
        ctx.lineTo(bx - 3, by - 2);
        ctx.lineTo(bx + 1, by + 2.5);
        ctx.lineTo(bx - 3, by + 7);
        ctx.closePath();
        fillStroke(ctx, P.shield, 1.5);
      }
    }
    if (opts.stun) outlineText(ctx, 'z', x + 12 * s, y - 34 * s, P.arcane, 14);
  }
  function drawChest(ctx, x, y, s) {
    rr(ctx, x - 12 * s, y - 14 * s, 24 * s, 16 * s, 4 * s);
    fillStroke(ctx, P.honey, 2.5 * s);
    ctx.beginPath(); ctx.moveTo(x - 12 * s, y - 12 * s);
    ctx.quadraticCurveTo(x, y - 22 * s, x + 12 * s, y - 12 * s);
    ctx.closePath(); fillStroke(ctx, P.honeyLight, 2.5 * s);
    ctx.fillStyle = INK;
    circle(ctx, x, y - 7 * s, 2.4 * s); ctx.fill();
  }
  function drawSpring(ctx, x, y) {
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 9, y);
    ctx.lineTo(x + 9, y - 5);
    ctx.lineTo(x - 9, y - 10);
    ctx.lineTo(x + 9, y - 15);
    ctx.stroke();
    rr(ctx, x - 12, y - 22, 24, 8, 4);
    fillStroke(ctx, P.pinkLight, 2.5);
  }
  function drawEventTile(ctx, x, y, encId, cleared, t) {
    var isElite = encId === 'elite';
    var col = isElite ? P.danger : P.honey;
    var yy = y - 34;
    if (!cleared) {
      var pulse = 4 + Math.sin((t || 0) * 4) * 2;
      circle(ctx, x, yy, 17 + pulse);
      ctx.strokeStyle = col; ctx.globalAlpha = 0.45; ctx.lineWidth = 3; ctx.stroke();
      ctx.globalAlpha = 1;
    }
    rr(ctx, x - 13, yy - 13, 26, 26, 7);
    fillStroke(ctx, cleared ? P.greenLight : col, 2.5);
    if (cleared) {
      ctx.strokeStyle = P.greenDeep; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 6, yy); ctx.lineTo(x - 1, yy + 5); ctx.lineTo(x + 7, yy - 5); ctx.stroke();
    } else {
      outlineText(ctx, isElite ? '精' : '!', x, yy + 1, P.inkDeep, 15);
    }
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, yy + 13); ctx.lineTo(x, y); ctx.stroke();
  }
  function drawBossDoor(ctx, x, y, cleared) {
    rr(ctx, x - 22, y - 68, 44, 68, 20);
    fillStroke(ctx, cleared ? P.green : P.arcane, 3);
    rr(ctx, x - 14, y - 54, 28, 54, 14);
    fillStroke(ctx, P.honeyLight, 2);
    ctx.fillStyle = INK;
    circle(ctx, x, y - 30, 3); ctx.fill();
    outlineText(ctx, 'BOSS', x, y - 80, P.danger, 14);
  }
  function drawHome(ctx, W, H, t) {
    drawSky(ctx, W, H);
    ctx.fillStyle = P.honeyLight;
    circle(ctx, W * 0.82, H * 0.13, 26); ctx.fill();
    circle(ctx, W * 0.82, H * 0.13, 34);
    ctx.globalAlpha = 0.35; ctx.fillStyle = P.honey; ctx.fill(); ctx.globalAlpha = 1;
    for (var i = 0; i < 3; i++) {
      var cx = ((t * 10 + i * 150) % (W + 160)) - 80;
      drawCloud(ctx, cx, H * 0.1 + i * 34, 0.9 + (i % 2) * 0.2);
    }
    drawHills(ctx, W, H, t * 8, H * 0.64);
    var gy = H * 0.78;
    ctx.fillStyle = P.green;
    ctx.fillRect(0, gy, W, H - gy);
    ctx.fillStyle = P.greenLight;
    ctx.fillRect(0, gy, W, 7);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
    ctx.fillStyle = P.greenDeep;
    ctx.globalAlpha = 0.25;
    for (var g = 0; g < 6; g++) {
      ctx.beginPath(); ctx.ellipse(30 + g * 70, gy + 44, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawPlatform(ctx, W * 0.06, gy - 96, 108, 16);
    drawPlatform(ctx, W * 0.62, gy - 154, 92, 15);
    drawChest(ctx, W * 0.62 + 46, gy - 154 - 2, 0.9);
    var hop = Math.abs(Math.sin(t * 2.8));
    var bounce = hop * 42;
    ctx.globalAlpha = 0.18; ctx.fillStyle = P.shadow;
    ctx.beginPath(); ctx.ellipse(W * 0.42, gy + 2, 18 - hop * 5, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    drawHero(ctx, W * 0.42, gy - bounce, 1.35, 'h_main');
    var bx = W * 0.42 + 34;
    var by = gy - Math.abs(Math.sin(t * 2.8 + 0.6)) * 22;
    ctx.beginPath(); ctx.ellipse(bx, by - 8, 9, 8, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(bx + 9, by - 1); ctx.quadraticCurveTo(bx + 9, by, bx + 4, by); ctx.lineTo(bx - 4, by);
    ctx.quadraticCurveTo(bx - 9, by, bx - 9, by - 1); ctx.closePath();
    fillStroke(ctx, P.greenLight, 2.5);
    ctx.fillStyle = INK;
    circle(ctx, bx - 3, by - 8, 1.5); ctx.fill();
    circle(ctx, bx + 3, by - 8, 1.5); ctx.fill();
    // floating card silhouettes
    for (var k = 0; k < 3; k++) {
      var fy = gy - 190 - k * 26 + Math.sin(t * 2 + k) * 6;
      var fx = W * 0.16 + k * 28;
      ctx.save(); ctx.translate(fx, fy); ctx.rotate(-0.12 + k * 0.12);
      rr(ctx, -15, -21, 30, 42, 5); fillStroke(ctx, P.panel, 2);
      rr(ctx, -10, -15, 20, 14, 3); ctx.fillStyle = k === 1 ? P.honey : k === 2 ? P.pink : P.skyMid; ctx.fill();
      ctx.restore();
    }
  }
  function drawRun(ctx, W, H, run, t, opts) {
    opts = opts || {};
    var tile = 48;
    var camX = run.col * tile - W * 0.32;
    drawSky(ctx, W, H);
    for (var i = 0; i < 3; i++) {
      var cx = ((i * 150 - camX * 0.15) % (W + 160) + (W + 160)) % (W + 160) - 80;
      drawCloud(ctx, cx, H * 0.08 + i * 32, 0.9);
    }
    drawHills(ctx, W, H, camX * 0.35, H * 0.62);
    var baseY = Math.round(H * 0.70);
    var ys = [baseY, baseY - 118, baseY - 236];
    if (ys[2] < 110) ys[2] = 110;
    var map = run.map;
    var c0 = Math.floor(camX / tile) - 1;
    var c1 = c0 + Math.ceil(W / tile) + 2;
    for (var c = c0; c <= c1; c++) {
      if (c < 0 || c >= map.cols.length) continue;
      var info = map.cols[c];
      var px = c * tile - camX;
      for (var l = 0; l < 3; l++) {
        if (!info.layers[l]) continue;
        drawPlatform(ctx, px, ys[l], tile, l === 0 ? 26 : 18);
      }
      var mk = map.marks[c];
      if (mk && mk.chest) {
        if (run.chests[c]) { ctx.globalAlpha = 0.3; drawChest(ctx, px + tile / 2, ys[2] - 2, 0.8); ctx.globalAlpha = 1; }
        else drawChest(ctx, px + tile / 2, ys[2] - 2, 1);
      }
      if (mk && mk.spring) drawSpring(ctx, px + tile / 2, ys[0]);
      if (info.event) {
        var cleared = !!run.cleared[info.event];
        if (info.event === 'boss') drawBossDoor(ctx, px + tile / 2, ys[0], cleared);
        else drawEventTile(ctx, px + tile / 2, ys[0], info.event, cleared, t);
      }
    }
    // player
    var ppx = run.col * tile - camX;
    var feetY;
    if (run.jumping && run.jumpDur > 0) {
      var p = Math.min(1, run.jumpT / run.jumpDur);
      var yFrom = ys[run.fromLayer], yTo = ys[run.toLayer];
      feetY = yFrom + (yTo - yFrom) * p - Math.sin(p * Math.PI) * 16;
    } else {
      var bounceUp = run.bounceT > 0 ? Math.sin((run.bounceT / 0.2) * Math.PI) * 5 : 0;
      feetY = ys[run.layer] - bounceUp;
    }
    ctx.globalAlpha = 0.18; ctx.fillStyle = P.shadow;
    ctx.beginPath(); ctx.ellipse(ppx, ys[run.layer] + 2, 14, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    drawHero(ctx, ppx - 22, feetY, 0.8, 'h_sugar');
    drawHero(ctx, ppx - 36, feetY, 0.8, 'h_glue');
    drawHero(ctx, ppx, feetY, 1.15, 'h_main');
    if (run.charging) {
      var cxp = ppx, cyp = feetY - 58;
      ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(58,46,69,0.22)';
      ctx.beginPath(); ctx.arc(cxp, cyp, 14, -Math.PI / 2, Math.PI * 1.5); ctx.stroke();
      var ratio = Math.min(1, run.charge / 0.25);
      ctx.strokeStyle = P.honey;
      ctx.beginPath(); ctx.arc(cxp, cyp, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio); ctx.stroke();
    }
    if (opts.snap) {
      ctx.fillStyle = 'rgba(255,246,226,0.45)';
      ctx.fillRect(0, 0, W, H);
      if (opts.snapCol !== undefined) {
        var sx = opts.snapCol * tile - camX + tile / 2;
        ctx.strokeStyle = P.honey; ctx.lineWidth = 5; ctx.globalAlpha = 0.85;
        circle(ctx, sx, ys[0] - 30, 30); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }
  function duelLayout(W, H) {
    var x = 6;
    var cw = (W - 12) / 12;
    var groundY = Math.round(H * 0.5);
    return { x: x, cw: cw, groundY: groundY, highY: groundY - 118 };
  }
  function unitPoint(unit, L) {
    return {
      x: L.x + (unit.col + 0.5) * L.cw,
      y: unit.row === 1 ? L.highY : L.groundY
    };
  }
  function drawDuel(ctx, W, H, duel, ui, t) {
    ui = ui || {};
    var L = duelLayout(W, H);
    drawSky(ctx, W, H);
    for (var i = 0; i < 2; i++) {
      var cx = ((t * 4 + i * 180) % (W + 160)) - 80;
      drawCloud(ctx, cx, H * 0.1 + i * 30, 0.8);
    }
    drawHills(ctx, W, H, 0, H * 0.72);
    for (var c = 0; c < 12; c++) {
      drawPlatform(ctx, L.x + c * L.cw, L.groundY, L.cw + 0.5, 20);
      if (HIGH_COLS.indexOf(c) >= 0) drawPlatform(ctx, L.x + c * L.cw, L.highY, L.cw + 0.5, 16);
    }
    // active hero ring
    var active = null;
    for (var hi = 0; hi < duel.heroes.length; hi++) {
      if (duel.heroes[hi].uid === ui.heroUid && duel.heroes[hi].alive) active = duel.heroes[hi];
    }
    if (active) {
      var ap = unitPoint(active, L);
      ctx.strokeStyle = P.honey; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(ap.x, ap.y + 1, 15, 6, 0, 0, Math.PI * 2); ctx.stroke();
    }
    // selected card target rings
    if (ui.selected !== undefined && ui.selected >= 0 && duel.hand[ui.selected]) {
      var hero = null;
      duel.heroes.forEach(function (h) { if (h.uid === ui.heroUid) hero = h; });
      if (hero && ui.selectedDef) {
        var pulse = 3 + Math.sin(t * 6) * 2;
        duel.enemies.forEach(function (e) {
          if (!e.alive) return;
          if (ui.selectedDef.all || !ui.selectedDef.range || Math.abs(e.col - hero.col) <= ui.selectedDef.range) {
            var ep = unitPoint(e, L);
            ctx.strokeStyle = P.honey; ctx.lineWidth = 3; ctx.globalAlpha = 0.85;
            circle(ctx, ep.x, ep.y - 18, 20 + pulse); ctx.stroke();
            ctx.globalAlpha = 1;
          }
        });
      }
    }
    // boss big bar
    var boss = null;
    duel.enemies.forEach(function (e) { if (e.boss && e.alive) boss = e; });
    if (boss) {
      var bw = Math.min(260, W - 60), bx = (W - bw) / 2, by = 92;
      outlineText(ctx, '布丁王' + (duel.bossPhase === 2 ? ' · 融化' : ''), bx, by - 12, P.inkDeep, 14, 'left');
      rr(ctx, bx, by, bw, 14, 7); ctx.fillStyle = P.panelLine; ctx.fill();
      rr(ctx, bx, by, Math.max(6, bw * (boss.hp / boss.maxHp)), 14, 7);
      ctx.fillStyle = duel.bossPhase === 2 ? P.dangerDeep : P.danger; ctx.fill();
      rr(ctx, bx, by, bw, 14, 7); strokeInk(ctx, 2);
    }
    // enemies
    duel.enemies.forEach(function (e) {
      if (!e.alive) return;
      var pt = unitPoint(e, L);
      var sc = e.boss ? 1.55 : (e.defId === 'turtle' ? 1.15 : 1);
      drawEnemy(ctx, pt.x, pt.y, sc, e.defId, {
        hpRatio: e.hp / e.maxHp, shield: e.shield, stun: e.stunNext, phase2: duel.bossPhase === 2
      });
    });
    // heroes
    duel.heroes.forEach(function (h) {
      var pt = unitPoint(h, L);
      if (!h.alive) {
        drawHero(ctx, pt.x, pt.y, 1.0, h.defId, { alpha: 0.28 });
        outlineText(ctx, '倒下', pt.x, pt.y - 46, P.danger, 12);
        return;
      }
      drawHero(ctx, pt.x, pt.y, 1.0, h.defId);
      var bw2 = 26, bx2 = pt.x - 13, by2 = pt.y - 50;
      rr(ctx, bx2, by2, bw2, 5, 2.5); ctx.fillStyle = P.panelLine; ctx.fill();
      rr(ctx, bx2, by2, Math.max(3, bw2 * (h.hp / h.maxHp)), 5, 2.5);
      ctx.fillStyle = P.heal; ctx.fill();
      rr(ctx, bx2, by2, bw2, 5, 2.5); strokeInk(ctx, 1.5);
      if (h.shield > 0) {
        ctx.beginPath();
        ctx.moveTo(bx2 - 7, by2 + 2.5);
        ctx.lineTo(bx2 - 3, by2 - 2);
        ctx.lineTo(bx2 + 1, by2 + 2.5);
        ctx.lineTo(bx2 - 3, by2 + 7);
        ctx.closePath(); fillStroke(ctx, P.shield, 1.5);
      }
    });
    // floats
    (ui.floats || []).forEach(function (f) {
      var unit = null;
      duel.heroes.forEach(function (h) { if (h.uid === f.uid) unit = h; });
      duel.enemies.forEach(function (e) { if (e.uid === f.uid) unit = e; });
      if (!unit) return;
      var pt2 = unitPoint(unit, L);
      var age = f.age || 0;
      var alpha = Math.max(0, 1 - age / 0.9);
      ctx.globalAlpha = alpha;
      outlineText(ctx, f.text, pt2.x, pt2.y - 48 - age * 26, f.color, f.crit ? 20 : 14);
      ctx.globalAlpha = 1;
    });
  }

  window.V4Render = {
    drawHome: drawHome,
    drawRun: drawRun,
    drawDuel: drawDuel,
    duelLayout: duelLayout,
    unitPoint: unitPoint,
    rr: rr
  };
})();
