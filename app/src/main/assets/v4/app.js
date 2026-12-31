(function () {
  'use strict';
  var C = window.V4Core, D = window.V4Data, R = window.V4Render, P = window.V4Palette;
  function $(id) { return document.getElementById(id); }
  var homeCv = $('home-canvas'), gameCv = $('game-canvas');
  var homeCtx = homeCv.getContext('2d'), gameCtx = gameCv.getContext('2d');
  var screens = { home: $('screen-home'), camp: $('screen-camp'), game: $('screen-game') };
  var modalWrap = $('modal'), modalTitle = $('modal-title'), modalBody = $('modal-body'), modalActions = $('modal-actions');
  var hudEl = $('hud'), handEl = $('hand'), duelUiEl = $('duel-ui'), runHintEl = $('run-hint');
  var toastEl = $('toast'), bannerEl = $('banner');

  var storage = (function () {
    try {
      var ls = window.localStorage;
      ls.setItem('__v4_probe', '1');
      ls.removeItem('__v4_probe');
      return ls;
    } catch (e) {
      var mem = {};
      return { getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; }, setItem: function (k, v) { mem[k] = String(v); } };
    }
  })();

  var save, prefs, readonly;
  var state = 'home';
  var run = null, duel = null, duelEncId = null, duelPreHp = null;
  var duelUi = { selected: -1, floats: [], heroUid: null, selectedDef: null };
  var snapEncId = null, snapUntil = 0, bossRuleOpen = false;
  var campDeck = [];
  var view = { w: 360, h: 640 };
  var paused = false, rafId = 0, lastTs = 0, tSec = 0;
  var modalOpen = false, bannerUntil = 0, toastUntil = 0;
  var audioCtx = null;

  // ---------- helpers ----------
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function haptic(ms) {
    try {
      if (prefs && prefs.haptics && window.V4Haptics && typeof window.V4Haptics.pulse === 'function') window.V4Haptics.pulse(ms);
    } catch (e) {}
  }
  var TONES = {
    tap: [[0, 520, 0.05]], jump: [[0, 480, 0.08], [0.07, 660, 0.08]],
    land: [[0, 220, 0.06]], card: [[0, 620, 0.06], [0.06, 480, 0.08]],
    hit: [[0, 320, 0.05]], crit: [[0, 760, 0.07], [0.05, 980, 0.09]],
    hurt: [[0, 180, 0.09]], win: [[0, 520, 0.1], [0.1, 660, 0.1], [0.2, 840, 0.16]],
    lose: [[0, 340, 0.12], [0.12, 200, 0.2]], snap: [[0, 700, 0.06], [0.06, 420, 0.12]],
    coin: [[0, 880, 0.06], [0.06, 1180, 0.09]], duel: [[0, 440, 0.08], [0.08, 550, 0.08]]
  };
  function sfx(name) {
    if (!prefs || !prefs.sound || paused) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var seq = TONES[name];
      if (!seq) return;
      var now = audioCtx.currentTime;
      seq.forEach(function (n) {
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = n[1];
        gain.gain.setValueAtTime(0.0001, now + n[0]);
        gain.gain.exponentialRampToValueAtTime(0.12, now + n[0] + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n[0] + n[2]);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(now + n[0]); osc.stop(now + n[0] + n[2] + 0.02);
      });
    } catch (e) {}
  }
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    toastEl.classList.add('show');
    toastUntil = performance.now() + 1400;
  }
  function showBanner(text) {
    bannerEl.textContent = text;
    bannerEl.hidden = false;
    bannerEl.classList.add('show');
    bannerUntil = performance.now() + 1300;
    haptic(25);
  }
  function openModal(title, lines, actions) {
    modalOpen = true;
    modalTitle.textContent = title;
    clear(modalBody);
    (lines || []).forEach(function (line) {
      var p = el('p', 'modal-line' + (line.cls ? ' ' + line.cls : ''), line.text !== undefined ? line.text : line);
      modalBody.appendChild(p);
    });
    clear(modalActions);
    (actions || []).forEach(function (a) {
      var b = el('button', a.primary ? 'primary-btn' : 'secondary-btn', a.label);
      b.type = 'button';
      b.addEventListener('click', function () { if (a.onClick) a.onClick(); });
      modalActions.appendChild(b);
    });
    modalWrap.hidden = false;
  }
  function closeModal() { modalOpen = false; modalWrap.hidden = true; }

  // ---------- boot ----------
  function init() {
    var loaded = C.loadSave(storage);
    save = loaded.save;
    readonly = loaded.readonly;
    prefs = C.loadPrefs(storage);
    setState('home');
    updateHome();
    fitCanvas();
    bindEvents();
    startLoop();
    if (readonly) toast('存档来自更新版本，仅只读展示');
  }
  function fitCanvas() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    view.w = window.innerWidth || 360;
    view.h = window.innerHeight || 640;
    [homeCv, gameCv].forEach(function (cv) {
      cv.width = Math.round(view.w * dpr);
      cv.height = Math.round(view.h * dpr);
      var ctx = cv.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    });
  }
  function setState(s) {
    state = s;
    screens.home.hidden = s !== 'home';
    screens.camp.hidden = s !== 'camp';
    screens.game.hidden = !(s === 'run' || s === 'snap' || s === 'duel' || s === 'reward' || s === 'result' || s === 'lost');
    duelUiEl.hidden = s !== 'duel';
    if (s !== 'run' && s !== 'snap') runHintEl.hidden = true;
  }
  function hasProgress() {
    return Object.keys(save.progress.zone || {}).length > 0 || (save.stats.runs || 0) > 0;
  }
  function updateHome() {
    $('btn-start').textContent = hasProgress() ? '继续旅程' : '开始冒险';
  }

  // ---------- home / camp ----------
  function refillAndSave() {
    C.refillHp(save);
    save.checkpoint.zone = 'z1';
    save.checkpoint.node = 0;
    C.writeSave(storage, save);
  }
  function goHome() {
    refillAndSave();
    run = null; duel = null;
    closeModal();
    setState('home');
    updateHome();
  }
  function goCamp() {
    refillAndSave();
    duel = null; run = null;
    campDeck = save.deck.cards.filter(function (id) { return D.CARDS[id] && !D.CARDS[id].hero; });
    buildCamp();
    setState('camp');
  }
  function startRun() {
    closeModal();
    var full = C.refillHp(save);
    save.checkpoint.hp = full;
    if (!run) run = C.createRun(save);
    else { run.hp = full; run.cleared = {}; run.chests = {}; run.springs = {}; }
    save.stats.runs = (save.stats.runs || 0) + 1;
    C.writeSave(storage, save);
    duel = null;
    setState('run');
    runHintEl.hidden = false;
    syncHud();
  }
  function sectionTitle(text) {
    return el('h3', 'section-title', text);
  }
  function buildCamp() {
    clear($('camp-body'));
    $('camp-coin').textContent = '金币 ' + save.wallet.coin;
    var body = $('camp-body');
    body.appendChild(sectionTitle('小队'));
    D.HERO_ORDER.forEach(function (id) {
      var b = D.HEROES[id], r = save.roster[id], st = C.heroStats(id, r.lv);
      var row = el('div', 'list-row');
      var info = el('div', 'list-info');
      info.appendChild(el('strong', '', b.name + ' · ' + b.role + ' Lv.' + r.lv));
      info.appendChild(el('small', '', 'HP ' + st.hp + ' / ATK ' + st.atk + ' / DEF ' + st.def + ' · 经验 ' + r.exp + '/' + C.expToNext(r.lv)));
      row.appendChild(info);
      body.appendChild(row);
    });
    body.appendChild(sectionTitle('卡牌强化 · 每级 +8%'));
    Object.keys(save.cards).sort().forEach(function (id) {
      var def = D.CARDS[id];
      if (!def || def.hero) return;
      var lv = save.cards[id].lv || 1;
      var row = el('div', 'list-row');
      var info = el('div', 'list-info');
      info.appendChild(el('strong', '', def.name + ' Lv.' + lv));
      info.appendChild(el('small', '', def.desc));
      row.appendChild(info);
      var btn = el('button', 'mini-btn');
      btn.type = 'button';
      if (lv >= 3) { btn.textContent = '已满级'; btn.disabled = true; }
      else {
        var cost = C.cardUpgradeCost(lv);
        btn.textContent = '强化 ' + cost + '金';
        btn.disabled = save.wallet.coin < cost;
        btn.addEventListener('click', function () {
          if (C.upgradeCard(save, id)) { C.writeSave(storage, save); sfx('win'); buildCamp(); }
          else toast('金币不足');
        });
      }
      row.appendChild(btn);
      body.appendChild(row);
    });
    body.appendChild(sectionTitle('牌组编辑 · 选 9 张术式，同名最多 2 张'));
    var counts = {};
    campDeck.forEach(function (id) { counts[id] = (counts[id] || 0) + 1; });
    Object.keys(save.cards).sort().forEach(function (id) {
      var def = D.CARDS[id];
      if (!def || def.hero) return;
      var row = el('div', 'list-row');
      var info = el('div', 'list-info');
      info.appendChild(el('strong', '', def.name + ' ×' + (counts[id] || 0)));
      info.appendChild(el('small', '', def.desc));
      row.appendChild(info);
      var minus = el('button', 'mini-btn small', '−');
      minus.type = 'button';
      minus.disabled = !counts[id];
      minus.addEventListener('click', function () {
        var idx = campDeck.indexOf(id);
        if (idx >= 0) { campDeck.splice(idx, 1); buildCamp(); }
      });
      var plus = el('button', 'mini-btn small', '＋');
      plus.type = 'button';
      plus.disabled = (counts[id] || 0) >= 2 || campDeck.length >= 9;
      plus.addEventListener('click', function () {
        if (campDeck.length < 9 && (counts[id] || 0) < 2) { campDeck.push(id); buildCamp(); }
      });
      row.appendChild(minus); row.appendChild(plus);
      body.appendChild(row);
    });
    body.appendChild(el('p', 'deck-total', '已选 ' + campDeck.length + '/9 · 招牌卡：' + D.SIGNATURE_CARDS.map(function (id) { return D.CARDS[id].name; }).join(' / ')));
    var saveBtn = el('button', 'primary-btn', campDeck.length === 9 ? '保存牌组' : '还需选择 ' + (9 - campDeck.length) + ' 张');
    saveBtn.type = 'button';
    saveBtn.disabled = campDeck.length !== 9;
    saveBtn.addEventListener('click', function () {
      if (C.setDeck(save, campDeck)) { C.writeSave(storage, save); toast('牌组已保存'); sfx('win'); buildCamp(); }
      else toast('牌组不符合规则');
    });
    body.appendChild(saveBtn);
  }
  function openSettings() {
    function rows() {
      return [
        { label: '音效：' + (prefs.sound ? '开' : '关'), act: function () { prefs.sound = !prefs.sound; C.writePrefs(storage, prefs); openSettings(); } },
        { label: '震动：' + (prefs.haptics ? '开' : '关'), act: function () { prefs.haptics = !prefs.haptics; C.writePrefs(storage, prefs); openSettings(); } },
        { label: '轻柔动效：' + (prefs.motion ? '关' : '开'), act: function () { prefs.motion = !prefs.motion; C.writePrefs(storage, prefs); openSettings(); } }
      ];
    }
    openModal('设置', [{ text: '离线单人 · 无广告无内购' }],
      rows().map(function (r) { return { label: r.label, onClick: r.act }; })
        .concat([{ label: '关闭', primary: true, onClick: closeModal }]));
  }

  // ---------- run ----------
  function startJump(target, dur) {
    if (!run) return;
    run.fromLayer = run.layer;
    run.toLayer = Math.max(0, Math.min(2, target));
    run.jumping = true;
    run.jumpT = 0;
    run.jumpDur = dur || 0.3;
    if (target > run.layer) sfx('jump');
  }
  function pitFall() {
    run.jumping = false;
    var cur = run.hp.h_main || 1;
    var dmg = C.pitDamage(cur);
    run.hp.h_main = Math.max(1, cur - dmg);
    toast('落坑 -' + dmg + ' HP');
    sfx('hurt');
    haptic(12);
    run.col = run.lastSafe.col + 0.05;
    run.layer = run.lastSafe.layer;
    run.protect = 0.3;
  }
  function landPlayer() {
    run.jumping = false;
    var ci = Math.max(0, Math.min(run.map.cols.length - 1, Math.floor(run.col)));
    var info = run.map.cols[ci];
    var land = -1;
    for (var l = Math.min(run.toLayer, 2); l >= 0; l--) if (info.layers[l]) { land = l; break; }
    if (land < 0) { pitFall(); return; }
    run.layer = land;
    run.lastSafe = { col: ci, layer: land };
    run.bounceT = 0.2;
    sfx('land');
  }
  function updateRun(dt) {
    var r = run, map = r.map;
    if (!r || !map) return;
    if (r.protect > 0) r.protect -= dt;
    if (r.bounceT > 0) r.bounceT -= dt;
    if (r.charging) r.charge = Math.min(0.25, r.charge + dt);
    r.col += D.RUN.speed * dt;
    if (r.jumping) {
      r.jumpT += dt;
      if (r.jumpT >= r.jumpDur) landPlayer();
    } else {
      var ci = Math.max(0, Math.min(map.cols.length - 1, Math.floor(r.col)));
      var info = map.cols[ci];
      if (!info.layers[r.layer]) {
        var lower = -1;
        for (var l = r.layer - 1; l >= 0; l--) if (info.layers[l]) { lower = l; break; }
        if (lower >= 0) startJump(lower, 0.16);
        else { pitFall(); return; }
      } else {
        r.lastSafe = { col: ci, layer: r.layer };
        // 落地吸附：前方 1 格是坑时自动弹一下，保证可通关不卡死
        var ahead = Math.floor(r.col + 0.35);
        if (r.layer === 0 && ahead >= 0 && ahead < map.cols.length && !map.cols[ahead].layers[0]) {
          startJump(1, 0.45);
        }
      }
    }
    if (state !== 'run') return;
    var shownCol = Math.floor(r.col);
    if (r._hudCol !== shownCol) { r._hudCol = shownCol; syncHud(); }
    var keys = Object.keys(map.marks);
    for (var k = 0; k < keys.length; k++) {
      var key = keys[k], col = Number(key), mk = map.marks[key];
      if (mk.chest && !r.chests[key] && r.layer === 2 && !r.jumping && Math.abs(r.col - col) < 0.75) {
        r.chests[key] = true;
        save.wallet.coin += D.RUN.chestGold;
        toast('宝箱 +' + D.RUN.chestGold + ' 金币');
        sfx('coin'); haptic(12);
        syncHud();
      }
      if (mk.spring && !r.springs[key] && r.layer === 0 && Math.abs(r.col - col) < 0.55) {
        r.springs[key] = true;
        startJump(2, 0.34);
        toast('弹簧高跳！');
      }
    }
    for (var i = 0; i < D.RUN.events.length; i++) {
      var ev = D.RUN.events[i];
      if (r.col >= ev.col - 0.15 && !r.cleared[ev.id]) { triggerSnap(ev.id); return; }
    }
    if (r.col >= D.RUN.cols - 0.5) { r.col = D.RUN.cols - 0.5; }
  }
  function triggerSnap(encId) {
    if (state !== 'run') return;
    state = 'snap';
    snapEncId = encId;
    snapUntil = performance.now() + 350;
    run.charging = false; run.charge = 0; run.jumping = false;
    sfx('snap'); haptic(20);
    runHintEl.hidden = true;
    syncHud();
  }

  // ---------- duel ----------
  function startDuel(encId) {
    var enc = D.ENCOUNTERS[encId];
    if (!enc) return;
    duelEncId = encId;
    duelPreHp = {};
    D.HERO_ORDER.forEach(function (id) { duelPreHp[id] = run.hp[id]; });
    var fail = (run.fail[encId] || 0);
    duel = C.createDuel(save, encId, { seed: save.seed + ':' + encId + ':' + fail, hp: run.hp });
    duelUi = { selected: -1, floats: [], heroUid: null, selectedDef: null };
    closeModal();
    setState('duel');
    duelUiEl.hidden = false;
    handEl.classList.remove('snap-in');
    void handEl.offsetWidth;
    handEl.classList.add('snap-in');
    sfx('duel');
    syncDuel();
  }
  function maxHpMap() {
    var hp = {};
    D.HERO_ORDER.forEach(function (id) { hp[id] = C.heroStats(id, save.roster[id] ? save.roster[id].lv : 1).hp; });
    return hp;
  }
  function restartDuel(aid) {
    closeModal();
    var hp = aid ? maxHpMap() : Object.assign({}, duelPreHp);
    var shield = null;
    if (aid) {
      shield = {};
      D.HERO_ORDER.forEach(function (id) { shield[id] = 10; });
      run.aidUsed[duelEncId] = true;
    }
    run.hp = hp;
    var fail = (run.fail[duelEncId] || 0);
    var opts = { seed: save.seed + ':' + duelEncId + ':' + fail, hp: hp };
    if (shield) opts.shield = shield;
    duel = C.createDuel(save, duelEncId, opts);
    duelUi = { selected: -1, floats: [], heroUid: null, selectedDef: null };
    setState('duel');
    duelUiEl.hidden = false;
    sfx('duel');
    syncDuel();
  }
  function pushFloat(uid, text, color, crit) {
    duelUi.floats.push({ uid: uid, text: text, color: color, crit: !!crit, age: 0 });
  }
  function consumeDuelEvents() {
    if (!duel) return;
    var evs = duel.events.splice(0);
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'hit') {
        pushFloat(e.target, (e.crit ? '✦' : '') + e.dmg, e.crit ? P.honey : P.danger, e.crit);
        sfx(e.crit ? 'crit' : 'hit');
      } else if (e.type === 'enemyHit') {
        pushFloat(e.target, '-' + e.dmg, P.danger, false);
        sfx('hurt'); haptic(8);
      } else if (e.type === 'heroHit') {
        pushFloat(e.target, '-' + e.hpLost, P.danger, false);
      } else if (e.type === 'heal') {
        pushFloat(e.target, '+' + e.amount, P.heal, false);
      } else if (e.type === 'shield') {
        pushFloat(e.target, '盾+' + e.amount, P.shield, false);
      } else if (e.type === 'trapHit') {
        pushFloat(e.target, '-' + e.dmg, P.arcane, false);
        sfx('hit');
      } else if (e.type === 'phase') {
        showBanner(e.text || '布丁王 · 融化！');
      } else if (e.type === 'melt') {
        pushFloat(duel.heroes[0].uid, '融化！', P.danger, false);
      } else if (e.type === 'summon') {
        toast('布丁王召唤了小布丁！');
      } else if (e.type === 'card') {
        sfx('card');
      } else if (e.type === 'skip') {
        pushFloat(e.target, '眩晕', P.arcane, false);
      }
    }
  }
  function afterDuelAction() {
    consumeDuelEvents();
    if (duel && duel.phase === 'won') { onDuelWon(); return; }
    if (duel && duel.phase === 'lost') { onDuelLost(); return; }
    syncDuel();
  }
  function levelsLine(levels) {
    var ups = [];
    D.HERO_ORDER.forEach(function (id) {
      if (levels && levels[id] > 0) ups.push(D.HEROES[id].name + ' → Lv.' + save.roster[id].lv);
    });
    return ups.length ? '升级：' + ups.join('，') : '经验已入账';
  }
  function onDuelWon() {
    sfx('win'); haptic(30);
    var kind = duel.kind;
    D.HERO_ORDER.forEach(function (id) {
      var h = duel.heroes.filter(function (x) { return x.defId === id; })[0];
      run.hp[id] = h ? Math.max(1, h.hp) : run.hp[id];
    });
    save.checkpoint.hp = Object.assign({}, run.hp);
    save.stats.wins = (save.stats.wins || 0) + 1;
    save.stats.stomps = (save.stats.stomps || 0) + duel.stomps;
    run.fail[duelEncId] = 0;
    run.aidUsed[duelEncId] = false;
    duelUiEl.hidden = true;
    if (kind === 'boss') {
      var zs = C.zoneStars(duel);
      var res = C.finishZoneClear(save, 'z1', zs.stars, C.makeRng(save.seed + ':zone:' + (save.tick || 0)));
      C.refillHp(save);
      C.writeSave(storage, save);
      setState('result');
      showZoneSettlement(duel, zs, res);
    } else {
      var reward = C.applyEncounterReward(save, kind, C.makeRng(save.seed + ':rw:' + duelEncId + ':' + (save.tick || 0)));
      run.cleared[duelEncId] = true;
      C.writeSave(storage, save);
      setState('reward');
      showReward(reward);
    }
    syncHud();
  }
  function showReward(res) {
    var lines = [];
    lines.push({ text: '金币 +' + res.gold, cls: 'reward' });
    lines.push({ text: '经验 +' + res.expEach + ' / 人' });
    if (res.cardId) lines.push({ text: '获得新卡：' + D.CARDS[res.cardId].name, cls: 'good' });
    else if (res.bonusGold) lines.push({ text: '卡池已满，额外金币 +' + res.bonusGold });
    lines.push(levelsLine(res.levels));
    openModal('遭遇胜利！', lines, [{
      label: '继续', primary: true, onClick: function () {
        closeModal();
        duel = null;
        setState('run');
        run.protect = 0.3;
        runHintEl.hidden = false;
        syncHud();
      }
    }]);
  }
  function showZoneSettlement(d, zs, res) {
    var lines = [];
    lines.push({ text: '① 通关 ✓' });
    lines.push({ text: '② 无人倒下 ' + (zs.noDown ? '✓' : '✗'), cls: zs.noDown ? 'good' : '' });
    lines.push({ text: '③ 累计踩踏 ≥2（本场 ' + zs.stomps + '）' + (zs.stomp2 ? '✓' : '✗'), cls: zs.stomp2 ? 'good' : '' });
    lines.push({ text: '评价：' + '★'.repeat(zs.stars) + '☆'.repeat(3 - zs.stars), cls: 'stars' });
    if (res.first) lines.push({ text: '首通奖励：+40 金币，+3 星屑', cls: 'reward' });
    else lines.push({ text: '重打奖励：金币按 40% 结算（' + res.baseGold + '）' });
    lines.push({ text: '金币 +' + res.gold, cls: 'reward' });
    lines.push({ text: '经验 +' + (res.expEach + res.expBonus) + ' / 人' + (res.expBonus ? '（含首通 +80%）' : '') });
    if (res.cardId) lines.push({ text: '获得新卡：' + D.CARDS[res.cardId].name, cls: 'good' });
    else if (res.bonusGold) lines.push({ text: '卡池已满，额外金币 +' + res.bonusGold });
    lines.push(levelsLine(res.levels));
    openModal('弹力原野 · 区域结算', lines, [
      { label: '回营地', onClick: function () { closeModal(); duel = null; goCamp(); } },
      { label: '回首页', primary: true, onClick: function () { closeModal(); duel = null; goHome(); } }
    ]);
  }
  function onDuelLost() {
    sfx('lose'); haptic(20);
    duelUiEl.hidden = true;
    setState('lost');
    run.fail[duelEncId] = (run.fail[duelEncId] || 0) + 1;
    var fail = run.fail[duelEncId];
    var actions = [{ label: '再来一次', primary: true, onClick: function () { restartDuel(false); } }];
    if (fail >= 3 && !run.aidUsed[duelEncId]) {
      actions.unshift({ label: '助阵（回满+10 护盾）', onClick: function () { restartDuel(true); } });
    }
    openModal('再来一次', [
      { text: '别担心，不扣任何资源，敌人会重置。' },
      { text: '同一遭遇连败 ' + fail + ' 次' }
    ], actions);
  }
  function syncHud() {
    clear(hudEl);
    function chip(text) { hudEl.appendChild(el('span', 'hud-chip', text)); }
    if (state === 'run' || state === 'snap') {
      chip('金币 ' + save.wallet.coin);
      chip('进度 ' + Math.min(D.RUN.cols, Math.floor(run ? run.col : 0)) + '/' + D.RUN.cols);
      if (run) {
        chip('阿跳 HP ' + run.hp.h_main);
        chip('弹糖 ' + run.hp.h_sugar + ' · 胶胶 ' + run.hp.h_glue);
      }
    } else if (duel) {
      chip('金币 ' + save.wallet.coin);
      var enc = D.ENCOUNTERS[duel.encounterId];
      chip('区域1 · ' + enc.label);
      var hero = C.currentHero(duel);
      chip(hero ? hero.name + ' HP ' + hero.hp + '/' + hero.maxHp + (hero.shield ? ' 盾' + hero.shield : '') : '—');
      chip('AP ' + duel.ap + '/' + duel.maxAp);
      chip('回合 ' + duel.turn);
    }
  }
  function rebuildHand() {
    clear(handEl);
    if (!duel) return;
    var hero = C.currentHero(duel);
    duel.hand.forEach(function (card, i) {
      var def = D.CARDS[card.cid];
      if (!def) return;
      var btn = el('button', 'card');
      btn.type = 'button';
      if (duelUi.selected === i) btn.classList.add('sel');
      if (def.hero) btn.classList.add('sig');
      var lv = (save.cards[card.cid] && save.cards[card.cid].lv) || 1;
      var playable = duel.phase === 'player' && def.cost <= duel.ap && (!def.hero || (hero && def.hero === hero.defId));
      if (!playable) { btn.classList.add('disabled'); btn.disabled = true; }
      btn.appendChild(el('span', 'cost', String(def.cost)));
      btn.appendChild(el('span', 'cname', def.name + (!def.hero && lv > 1 ? ' +' + (lv - 1) : '')));
      btn.appendChild(el('span', 'cdesc', def.desc));
      btn.setAttribute('aria-label', def.name + '，费用 ' + def.cost + '，' + def.desc);
      btn.addEventListener('click', function () { onCardClick(i); });
      handEl.appendChild(btn);
    });
  }
  function syncDuel() {
    if (!duel) return;
    if (duelUi.selected >= duel.hand.length) duelUi.selected = -1;
    var hero = C.currentHero(duel);
    duelUi.heroUid = hero ? hero.uid : null;
    var selCard = duel.hand[duelUi.selected];
    duelUi.selectedDef = selCard ? D.CARDS[selCard.cid] : null;
    syncHud();
    rebuildHand();
    var canAct = duel.phase === 'player';
    $('btn-left').disabled = !canAct || duel.usedMove || duel.ap < 1;
    $('btn-right').disabled = !canAct || duel.usedMove || duel.ap < 1;
    var canStomp = canAct && !duel.usedStomp && duel.ap >= 1 && hero && hero.row === 1 &&
      duel.enemies.some(function (e) { return e.alive && e.row === 0 && Math.abs(e.col - hero.col) <= 1; });
    $('btn-stomp').disabled = !canStomp;
    $('btn-end').disabled = !canAct;
  }
  function onCardClick(i) {
    if (state !== 'duel' || !duel || duel.phase !== 'player') return;
    var hero = C.currentHero(duel);
    var card = duel.hand[i];
    if (!card) return;
    var def = D.CARDS[card.cid];
    if (def.cost > duel.ap) { toast('AP 不足'); return; }
    if (def.hero && (!hero || def.hero !== hero.defId)) { toast('仅' + D.HEROES[def.hero].name + '可施放'); return; }
    var needTarget = (def.kind === 'attack' && !def.all) || def.kind === 'trap';
    if (!needTarget) {
      if (C.playCard(duel, i, null)) { duelUi.selected = -1; afterDuelAction(); }
      else toast('无法施放');
      return;
    }
    duelUi.selected = duelUi.selected === i ? -1 : i;
    if (duelUi.selected >= 0) toast('选择目标：' + def.name);
    syncDuel();
    sfx('tap');
  }
  function doMove(delta) {
    if (state !== 'duel' || !duel) return;
    if (C.moveHero(duel, delta)) afterDuelAction();
    else toast(duel.usedMove ? '本回合已移动' : '无法移动');
  }
  function doStomp() {
    if (state !== 'duel' || !duel) return;
    var hero = C.currentHero(duel);
    if (!hero) return;
    if (hero.row !== 1) { toast('需要站在高台'); return; }
    var target = null;
    duel.enemies.forEach(function (e) {
      if (!target && e.alive && e.row === 0 && Math.abs(e.col - hero.col) <= 1) target = e;
    });
    if (!target) { toast('相邻没有地面敌人'); return; }
    if (C.stomp(duel, target.uid)) afterDuelAction();
    else toast('无法踩踏');
  }
  function doEnd() {
    if (state !== 'duel' || !duel) return;
    duelUi.selected = -1;
    C.endTurn(duel);
    afterDuelAction();
  }
  function handleDuelTap(ev) {
    if (!duel || duel.phase !== 'player' || duelUi.selected < 0) return;
    var rect = gameCv.getBoundingClientRect();
    var x = ev.clientX - rect.left, y = ev.clientY - rect.top;
    var L = R.duelLayout(view.w, view.h);
    var best = null, bestD = 1e9;
    duel.enemies.forEach(function (e) {
      if (!e.alive) return;
      var p = R.unitPoint(e, L);
      var dx = p.x - x, dy = p.y - y - 16;
      var d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = e; }
    });
    if (best && bestD <= 40 * 40) {
      if (C.playCard(duel, duelUi.selected, best.uid)) { duelUi.selected = -1; afterDuelAction(); }
      else toast('超出范围或费用不足');
    } else toast('点选一个敌人');
  }

  // ---------- events ----------
  function onPointerDown(ev) {
    ev.preventDefault();
    if (state === 'run' && run) {
      if (!run.jumping) { run.charging = true; run.charge = 0; }
      return;
    }
    if (state === 'duel') handleDuelTap(ev);
  }
  function onPointerUp(ev) {
    ev.preventDefault();
    if (state !== 'run' || !run) return;
    if (run.charging) {
      var power = run.charge >= 0.25 ? 2 : 1;
      run.charging = false; run.charge = 0;
      if (!run.jumping) {
        startJump(run.layer + power, power === 2 ? 0.46 : 0.34);
        haptic(power === 2 ? 15 : 8);
      }
    }
  }
  function bindEvents() {
    $('btn-exit').addEventListener('click', function () { location.href = 'virus2://home'; });
    $('btn-settings').addEventListener('click', openSettings);
    $('btn-camp').addEventListener('click', goCamp);
    $('btn-start').addEventListener('click', startRun);
    $('camp-back').addEventListener('click', goHome);
    $('btn-left').addEventListener('click', function () { doMove(-2); });
    $('btn-right').addEventListener('click', function () { doMove(2); });
    $('btn-stomp').addEventListener('click', doStomp);
    $('btn-end').addEventListener('click', doEnd);
    gameCv.addEventListener('pointerdown', onPointerDown);
    gameCv.addEventListener('pointerup', onPointerUp);
    gameCv.addEventListener('pointercancel', function () {
      if (run) { run.charging = false; run.charge = 0; }
    });
    window.addEventListener('resize', fitCanvas);
    window.addEventListener('orientationchange', fitCanvas);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) pause(); else resume();
    });
  }

  // ---------- loop ----------
  function update(dt) {
    if (modalOpen) return;
    if (state === 'snap' && !bossRuleOpen && performance.now() >= snapUntil) {
      var enc = D.ENCOUNTERS[snapEncId];
      if (enc && enc.kind === 'boss') {
        bossRuleOpen = true;
        openModal('守门 Boss · 布丁王', [
          { text: D.RUN.bossRule },
          { text: '阶段二「融化」：每回合结束时全体英雄受 5 点伤害，布丁王自愈 12。' }
        ], [{ label: '开战', primary: true, onClick: function () { closeModal(); bossRuleOpen = false; startDuel('boss'); } }]);
      } else {
        startDuel(snapEncId);
      }
    }
    if (state === 'run' && run) updateRun(dt);
    if (duelUi && duelUi.floats.length) {
      for (var i = duelUi.floats.length - 1; i >= 0; i--) {
        duelUi.floats[i].age += dt;
        if (duelUi.floats[i].age > 0.9) duelUi.floats.splice(i, 1);
      }
    }
    var now = performance.now();
    if (toastUntil && now > toastUntil) { toastUntil = 0; toastEl.hidden = true; toastEl.classList.remove('show'); }
    if (bannerUntil && now > bannerUntil) { bannerUntil = 0; bannerEl.hidden = true; bannerEl.classList.remove('show'); }
  }
  function render() {
    if (state === 'home') {
      R.drawHome(homeCtx, view.w, view.h, tSec);
    } else if (state === 'run' || state === 'snap') {
      if (run) R.drawRun(gameCtx, view.w, view.h, run, tSec, { snap: state === 'snap', snapCol: state === 'snap' ? (D.ENCOUNTERS[snapEncId] ? D.ENCOUNTERS[snapEncId].col : undefined) : undefined });
    } else if (duel) {
      R.drawDuel(gameCtx, view.w, view.h, duel, duelUi, tSec);
    }
  }
  function loop(ts) {
    if (paused) return;
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    tSec += dt;
    update(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }
  function startLoop() {
    if (paused) return;
    cancelAnimationFrame(rafId);
    lastTs = 0;
    rafId = requestAnimationFrame(loop);
  }
  function pause() {
    if (paused) return;
    paused = true;
    cancelAnimationFrame(rafId);
    if (audioCtx && audioCtx.state === 'running') { try { audioCtx.suspend(); } catch (e) {} }
  }
  function resume() {
    if (!paused) return;
    paused = false;
    lastTs = 0;
    if (audioCtx && audioCtx.state === 'suspended') { try { audioCtx.resume(); } catch (e) {} }
    startLoop();
  }

  // ---------- host API ----------
  function back() {
    if (bossRuleOpen) {
      closeModal();
      bossRuleOpen = false;
      if (run) {
        var ev = D.RUN.events.filter(function (e) { return e.id === 'boss'; })[0];
        run.col = (ev ? ev.col : 113) - 1.2;
        run.lastSafe = { col: Math.floor(run.col), layer: run.layer };
      }
      runHintEl.hidden = false;
      setState('run');
      syncHud();
      return true;
    }
    if (modalOpen) {
      if (state === 'reward' || state === 'result' || state === 'lost') return true;
      closeModal();
      return true;
    }
    if (state === 'duel' || state === 'snap') {
      openModal('离开对决？', [{ text: '返回首页会回满生命。' }], [
        { label: '继续战斗', primary: true, onClick: closeModal },
        { label: '返回首页', onClick: function () { closeModal(); goHome(); } }
      ]);
      return true;
    }
    if (state === 'run') {
      openModal('离开跑图？', [{ text: '返回营地会回满生命。' }], [
        { label: '继续冒险', primary: true, onClick: closeModal },
        { label: '回营地', onClick: function () { closeModal(); goCamp(); } }
      ]);
      return true;
    }
    if (state === 'camp') { goHome(); return true; }
    if (state === 'reward' || state === 'result' || state === 'lost') return true;
    return false;
  }
  window.V4App = { back: back, pause: pause, resume: resume };

  init();
})();
