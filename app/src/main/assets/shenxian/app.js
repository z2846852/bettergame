/* 《神仙打架》界面与流程：首页 / 图鉴 / 队伍 / 关卡地图 / 抽卡 overlay / 结算
 * 约束：无框架、无外链、全部 createElement + textContent 拼装 DOM。
 */
(function () {
  'use strict';

  var D = window.SXData;
  var C = window.SXCore;
  var KEY = 'better.shenxian.v1';

  var save = null;
  var cur = 'home';
  var pickCtx = null;
  var battleStage = 0;
  var speedX = 1;
  var reveal = null;
  var toastTimer = 0;

  var SCREENS = { home: 'scr-home', codex: 'scr-codex', team: 'scr-team', map: 'scr-map', battle: 'scr-battle' };

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }

  function mkImg(src, cls) {
    var i = document.createElement('img');
    i.src = src;
    i.alt = '';
    i.className = cls || '';
    return i;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  // 卡面窄，长名字做短名（"齐天大圣·孙悟空" -> "齐天大圣"）
  function shortName(n) {
    if (n.length <= 5) return n;
    var i = n.indexOf('·');
    if (i > 0) return n.slice(0, i);
    return n.slice(0, 5);
  }

  function btn(cls, text) {
    var b = el('button', cls, text);
    b.type = 'button';
    return b;
  }

  // ------------------------------------------------------------ 存档
  function freshSeed() {
    return (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
  }

  function load() {
    try {
      var raw = window.localStorage.getItem(KEY);
      if (!raw) return C.newSave(freshSeed());
      return C.sanitizeSave(JSON.parse(raw));
    } catch (e) {
      return C.newSave(freshSeed());
    }
  }

  function persist() {
    try { window.localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* 隐私模式忽略 */ }
  }

  // ------------------------------------------------------------ 通用
  function go(name) {
    for (var k in SCREENS) {
      if (Object.prototype.hasOwnProperty.call(SCREENS, k)) $(SCREENS[k]).hidden = (k !== name);
    }
    cur = name;
    if (name === 'home') renderHome();
    else if (name === 'codex') renderCodex();
    else if (name === 'team') renderTeam();
    else if (name === 'map') renderMap();
  }

  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    t.classList.remove('go');
    void t.offsetWidth;
    t.classList.add('go');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { t.hidden = true; }, 1900);
  }

  // ------------------------------------------------------------ 首页
  function renderHome() {
    $('res-gems').textContent = String(save.gems);
    $('res-coins').textContent = String(save.coins);
    $('res-frags').textContent = String(C.fragTotal(save));
    $('mini-codex').textContent = '图鉴 ' + C.ownedCount(save) + '/20';
    var mapBtn = $('btn-map');
    if (C.ownedCount(save) > 0) mapBtn.classList.remove('is-off');
    else mapBtn.classList.add('is-off');
  }

  // ------------------------------------------------------------ 抽卡
  function doGacha(count) {
    var cost = count === 10 ? D.PRICE.ten : D.PRICE.single;
    if (save.gems < cost) { toast('钻石不够了，去推图拿钻石'); return; }
    save.gems -= cost;
    var results = C.gacha(save, count);
    persist();
    renderHome();
    openGacha(results);
  }

  function makeTile(res) {
    var c = res.card;
    var tile = el('div', 'g-tile rb-' + c.rarity);
    var inner = el('div', 'g-inner');
    var back = el('div', 'g-face g-back');
    back.appendChild(el('span', 'g-back-mark', '仙'));
    var front = el('div', 'g-face g-front');
    front.appendChild(mkImg('art/' + c.art, 'g-art'));
    front.appendChild(el('span', 'g-badge rc-' + c.rarity, c.rarity));
    front.appendChild(el('span', 'g-name', shortName(c.name)));
    front.appendChild(el('span', 'g-role', c.role + '·' + D.POS_NAME[c.pos]));
    front.appendChild(el('span', 'g-tag ' + (res.isNew ? 'tag-new' : 'tag-dup'), res.isNew ? 'NEW' : '碎片+' + res.frag));
    inner.appendChild(back);
    inner.appendChild(front);
    tile.appendChild(inner);
    return tile;
  }

  // SSR 金色光圈 + 粒子（粒子靠 CSS nth-child 定位，不用内联样式）
  function playSSR(tile) {
    if (tile.classList.contains('fx-ssr') || tile.classList.contains('fx-ur')) return;
    tile.classList.add('fx-ssr');
    for (var i = 0; i < 8; i++) tile.appendChild(el('i', 'spark'));
  }

  function playUR(tile) {
    tile.classList.add('fx-ur');
    var flash = $('fx-flash');
    flash.classList.remove('go');
    void flash.offsetWidth;
    flash.classList.add('go');
    var banner = $('fx-banner');
    banner.hidden = false;
    banner.classList.remove('go');
    void banner.offsetWidth;
    banner.classList.add('go');
    window.setTimeout(function () { banner.hidden = true; }, 900);
  }

  function openGacha(results) {
    var grid = $('gacha-grid');
    clear(grid);
    grid.className = 'gacha-grid' + (results.length === 1 ? ' single' : '');
    $('gacha-head').textContent = results.length === 10 ? '十连抽' : '单抽';
    $('gacha-foot').hidden = true;
    $('btn-skip-gacha').hidden = false;
    $('fx-banner').hidden = true;
    $('fx-flash').classList.remove('go');

    var tiles = [];
    for (var i = 0; i < results.length; i++) {
      var t = makeTile(results[i]);
      grid.appendChild(t);
      tiles.push(t);
    }
    $('ov-gacha').hidden = false;

    reveal = { tiles: tiles, results: results, idx: 0, done: false, timer: 0 };
    reveal.timer = window.setTimeout(stepReveal, 240);
  }

  function stepReveal() {
    var rv = reveal;
    if (!rv || rv.done) return;
    if (rv.idx >= rv.tiles.length) { finishReveal(); return; }
    var i = rv.idx;
    var tile = rv.tiles[i];
    var res = rv.results[i];
    rv.idx++;
    tile.classList.add('flipped');

    // 普通 130ms 连翻；SSR / UR 多停 ~350ms，做出“出金”的顿挫
    var wait = 130;
    if (res.rarity === 'SSR') { playSSR(tile); wait = 480; }
    else if (res.rarity === 'UR') { playUR(tile); wait = 560; }

    if (rv.idx >= rv.tiles.length) {
      rv.timer = window.setTimeout(finishReveal, wait + 260);
    } else {
      rv.timer = window.setTimeout(stepReveal, wait);
    }
  }

  function skipGacha() {
    var rv = reveal;
    if (!rv || rv.done) return;
    window.clearTimeout(rv.timer);
    for (var i = 0; i < rv.tiles.length; i++) {
      var tile = rv.tiles[i];
      var res = rv.results[i];
      if (tile.classList.contains('flipped')) continue;
      tile.classList.add('flipped');
      if (res.rarity === 'UR') tile.classList.add('fx-ur');
      else if (res.rarity === 'SSR') playSSR(tile);
    }
    rv.idx = rv.tiles.length;
    finishReveal();
  }

  function finishReveal() {
    var rv = reveal;
    if (!rv || rv.done) return;
    rv.done = true;
    window.clearTimeout(rv.timer);
    for (var i = 0; i < rv.tiles.length; i++) rv.tiles[i].classList.add('flipped');

    var newCnt = 0;
    var fragSum = 0;
    for (var k = 0; k < rv.results.length; k++) {
      if (rv.results[k].isNew) newCnt++;
      fragSum += rv.results[k].frag;
    }
    $('gacha-sum').textContent = '本次获得：新卡 ' + newCnt + ' 张 · 碎片 +' + fragSum;
    $('gacha-foot').hidden = false;
    $('btn-skip-gacha').hidden = true;
  }

  function acceptGacha() {
    if (reveal && !reveal.done) finishReveal();
    $('ov-gacha').hidden = true;
    renderHome();
    if (C.teamSize(save.team) === 0) {
      if (C.ownedCount(save) >= 6) toast('去「队伍」点一键最强，6 人上阵就能开打');
      else toast('卡还不够 6 张，再抽一次十连');
    }
  }

  // ------------------------------------------------------------ 图鉴
  function renderCodex() {
    var owned = C.ownedCount(save);
    $('codex-count').textContent = owned + ' / 20';
    $('codex-bar').style.width = (owned / D.CARDS.length * 100) + '%';

    var grid = $('codex-grid');
    clear(grid);
    D.CARDS.forEach(function (c) {
      var rec = save.cards[c.id];
      var has = !!(rec && rec.n > 0);
      var slot = btn('codex-slot ' + (has ? 'has rb-' + c.rarity : 'locked'));
      if (has) {
        slot.appendChild(mkImg('art/' + c.art, 'codex-img'));
        slot.appendChild(el('span', 'codex-name', c.name));
        slot.appendChild(el('span', 'codex-rar rc-' + c.rarity, c.rarity));
        if (rec.n > 1) slot.appendChild(el('span', 'codex-dup', '×' + rec.n));
        slot.addEventListener('click', function () { openDetail(c); });
      } else {
        slot.appendChild(el('span', 'codex-q', '？'));
        slot.appendChild(el('span', 'codex-name dim', '未获得'));
        slot.addEventListener('click', function () { toast('这张还没抽到，继续抽'); });
      }
      grid.appendChild(slot);
    });
  }

  function openDetail(c) {
    var body = $('detail-body');
    clear(body);

    var art = el('div', 'detail-art rb-' + c.rarity);
    art.appendChild(mkImg('art/' + c.art, 'detail-img'));
    body.appendChild(art);

    var head = el('div', 'detail-head');
    head.appendChild(el('h3', 'detail-name rc-' + c.rarity, c.name));
    head.appendChild(el('span', 'detail-badge rb-' + c.rarity + ' rc-' + c.rarity, c.rarity + ' · ' + D.RARITY[c.rarity].label));
    body.appendChild(head);

    var meta = el('div', 'detail-meta');
    meta.appendChild(el('span', 'meta-chip', c.role + ' · ' + D.ROLES[c.role]));
    meta.appendChild(el('span', 'meta-chip', D.POS_NAME[c.pos]));
    meta.appendChild(el('span', 'meta-chip', '战力 ' + C.cardPower(c)));
    body.appendChild(meta);

    var stats = el('div', 'detail-stats');
    stats.appendChild(el('span', 'stat-chip', '生命 ' + c.hp));
    stats.appendChild(el('span', 'stat-chip', '攻击 ' + c.atk));
    body.appendChild(stats);

    body.appendChild(el('p', 'detail-skill-title', '【' + c.skillName + '】'));
    body.appendChild(el('p', 'detail-skill', c.skillDesc));
    body.appendChild(el('p', 'detail-line', '「' + c.line + '」'));

    var rec = save.cards[c.id];
    if (rec && rec.frag > 0) {
      body.appendChild(el('p', 'detail-frag', '重复碎片：' + rec.frag + '（阶段 A 只累计，不升星）'));
    }
    $('ov-detail').hidden = false;
  }

  // ------------------------------------------------------------ 队伍
  function renderTeam() {
    $('team-power').textContent = '战力 ' + C.teamPower(save.team);
    ['front', 'back'].forEach(function (pos) {
      var row = $(pos === 'front' ? 'row-front' : 'row-back');
      clear(row);
      for (var i = 0; i < 3; i++) {
        (function (i) {
          var id = save.team[pos][i];
          var c = id ? D.card(id) : null;
          var cell = btn('slot ' + (c ? 'filled rb-' + c.rarity : 'empty'));
          if (c) {
            cell.appendChild(mkImg('art/' + c.art, 'slot-img'));
            cell.appendChild(el('span', 'slot-name rc-' + c.rarity, shortName(c.name)));
            cell.appendChild(el('span', 'slot-power', '战力 ' + C.cardPower(c)));
            cell.appendChild(el('span', 'slot-role', c.role));
          } else {
            cell.appendChild(el('span', 'slot-plus', '＋'));
            cell.appendChild(el('span', 'slot-hint', '空位'));
          }
          cell.addEventListener('click', function () { openPick(pos, i); });
          row.appendChild(cell);
        })(i);
      }
    });
    var n = C.teamSize(save.team);
    $('team-tip').textContent = n >= 6 ? '阵容已满，回地图开打'
      : (C.ownedCount(save) === 0 ? '还没有卡，先去十连抽' : ('还差 ' + (6 - n) + ' 人，点空位上阵'));
  }

  function openPick(pos, index) {
    pickCtx = { pos: pos, index: index };
    var curId = save.team[pos][index];
    $('pick-title').textContent = curId ? ('调整 ' + D.card(curId).name) : ('选择上阵 · ' + D.POS_NAME[pos]);
    $('btn-pick-off').hidden = !curId;

    var list = $('pick-list');
    clear(list);
    var ids = C.ownedIds(save).sort(function (a, b) {
      return C.cardPower(D.card(b)) - C.cardPower(D.card(a));
    });
    if (!ids.length) {
      list.appendChild(el('p', 'pick-empty', '还没有卡，先去十连抽'));
    }
    ids.forEach(function (id) {
      var c = D.card(id);
      var rec = save.cards[id];
      var where = C.findSlot(save.team, id);
      var row = btn('pick-row rb-' + c.rarity);
      row.appendChild(mkImg('art/' + c.art, 'pick-img'));
      var info = el('div', 'pick-info');
      info.appendChild(el('span', 'pick-name rc-' + c.rarity, c.name + (rec.n > 1 ? ' ×' + rec.n : '')));
      info.appendChild(el('span', 'pick-sub', c.rarity + ' · ' + c.role + ' · ' + D.POS_NAME[c.pos] + ' · 生命 ' + c.hp + ' · 攻击 ' + c.atk));
      row.appendChild(info);
      var right = el('span', 'pick-right');
      right.appendChild(el('span', 'pick-power', '战力 ' + C.cardPower(c)));
      if (where) {
        right.appendChild(el('span', 'pick-where', (where.pos === pos && where.index === index) ? '当前' : '已上阵'));
      }
      row.appendChild(right);
      row.addEventListener('click', function () {
        if (!pickCtx) return;
        C.assignSlot(save.team, id, pickCtx.pos, pickCtx.index);
        persist();
        closePick();
        renderTeam();
      });
      list.appendChild(row);
    });
    $('ov-pick').hidden = false;
  }

  function closePick() {
    pickCtx = null;
    $('ov-pick').hidden = true;
  }

  // ------------------------------------------------------------ 关卡地图
  function renderMap() {
    var wrap = $('map-nodes');
    clear(wrap);
    D.STAGES.forEach(function (st, i) {
      var cleared = i < save.stageCleared;
      var open = i <= save.stageCleared;
      var node = btn('map-node mn-' + i + (cleared ? ' cleared' : (open ? ' open' : ' locked')));
      node.appendChild(el('span', 'mn-dot', cleared ? '✓' : String(i + 1)));
      var txt = el('span', 'mn-text');
      txt.appendChild(el('span', 'mn-name', st.id + ' ' + st.name));
      txt.appendChild(el('span', 'mn-sub', cleared ? '已通关 · 可重刷' : (open ? st.note : '未解锁')));
      node.appendChild(txt);
      node.addEventListener('click', function () {
        if (!open) { toast('先打通上一关'); return; }
        if (C.teamSize(save.team) < 6) {
          toast('还差 ' + (6 - C.teamSize(save.team)) + ' 人，先去队伍补满');
          go('team');
          return;
        }
        startBattle(i);
      });
      wrap.appendChild(node);
    });
    var hint = $('map-hint');
    hint.textContent = C.teamSize(save.team) >= 6
      ? ('当前战力 ' + C.teamPower(save.team) + ' · 点亮的关卡可以开打')
      : '队伍还没满 6 人，点关卡会带你去组队';
  }

  // ------------------------------------------------------------ 战斗
  function startBattle(idx) {
    var units = C.allyUnits(save.team);
    if (units.length < 6) {
      toast('还差 ' + (6 - units.length) + ' 人，先去队伍补满');
      go('team');
      return;
    }
    var stage = D.STAGES[idx];
    battleStage = idx;
    speedX = 1;
    $('btn-speed').textContent = '1x';
    $('battle-stage').textContent = stage.id + ' ' + stage.name;
    $('battle-round').textContent = '第 1 回合';

    var seed = (C.hashSeed(save.seed) + save.battles * 7919) >>> 0;
    save.battles = (save.battles + 1) >>> 0;
    persist();

    var sim = C.runBattle({ allies: units, enemies: C.enemyUnits(stage), seed: seed });
    go('battle');
    window.SXBattle.start(sim, stage, {
      onRound: function (n) { $('battle-round').textContent = '第 ' + n + ' 回合'; },
      onSkill: function (name) { popSkill(name); },
      onEnd: function (s) { endBattle(s); }
    });
  }

  function popSkill(name) {
    var p = $('skill-pop');
    p.textContent = name;
    p.hidden = false;
    p.classList.remove('go');
    void p.offsetWidth;
    p.classList.add('go');
  }

  function endBattle(sim) {
    var stage = D.STAGES[battleStage];
    window.SXBattle.stop();
    if (sim.result === 'win') {
      var rw = stage.reward;
      save.coins += rw.coins;
      save.gems += rw.gems;
      var rows = ['金币 +' + rw.coins, '钻石 +' + rw.gems];
      if (rw.frag > 0) {
        var names = C.grantFrag(save, rw.frag);
        rows.push('碎片 +' + rw.frag + (names.length ? '（' + names.join('、') + '）' : ''));
      }
      if (rw.card) {
        var got = C.grantCard(save, (C.hashSeed(save.seed) + save.battles * 131) >>> 0);
        rows.push(got.dup ? ('图鉴已满 · 神品碎片 +' + got.frag) : ('新卡到手：' + got.card.name + '（' + got.card.rarity + '）'));
      }
      if (battleStage + 1 > save.stageCleared) save.stageCleared = battleStage + 1;
      persist();
      showResult(true, battleStage, rows, sim.rounds);
    } else {
      var left = Math.round(sim.left.enemy * 100);
      var rows2 = ['对方还剩 ' + left + '% 血量', '战力 ' + C.teamPower(save.team) + ' 还差一点'];
      showResult(false, battleStage, rows2, sim.rounds);
    }
  }

  function showResult(win, idx, rows, rounds) {
    var title = $('res-title');
    title.textContent = win ? '胜利' : '惜败';
    title.className = 'result-title ' + (win ? 'win' : 'lose');

    var body = $('res-body');
    clear(body);
    rows.forEach(function (t) { body.appendChild(el('div', 'res-row', t)); });
    if (rounds) body.appendChild(el('div', 'res-rounds', '战斗回合：' + rounds));

    var acts = $('res-actions');
    clear(acts);
    if (win) {
      if (idx + 1 < D.STAGES.length) {
        var bNext = btn('btn-gold res-btn', '下一关');
        bNext.addEventListener('click', function () {
          $('ov-result').hidden = true;
          startBattle(idx + 1);
        });
        acts.appendChild(bNext);
      }
      var bMap = btn('btn-ghost res-btn', '返回地图');
      bMap.addEventListener('click', function () {
        $('ov-result').hidden = true;
        go('map');
      });
      acts.appendChild(bMap);
    } else {
      var bAgain = btn('btn-gold res-btn', '再来一次');
      bAgain.addEventListener('click', function () {
        $('ov-result').hidden = true;
        startBattle(idx);
      });
      acts.appendChild(bAgain);
      var bTeam = btn('btn-ghost res-btn', '返回队伍');
      bTeam.addEventListener('click', function () {
        $('ov-result').hidden = true;
        go('team');
      });
      acts.appendChild(bTeam);
    }
    $('ov-result').hidden = false;
  }

  // ------------------------------------------------------------ 事件绑定
  function bind() {
    $('btn-ten').addEventListener('click', function () { doGacha(10); });
    $('btn-single').addEventListener('click', function () { doGacha(1); });
    $('btn-codex').addEventListener('click', function () { go('codex'); });
    $('btn-team').addEventListener('click', function () { go('team'); });
    $('btn-map').addEventListener('click', function () {
      if (!C.ownedCount(save)) { toast('先去十连抽点卡，再开打'); return; }
      go('map');
    });

    $('codex-back').addEventListener('click', function () { go('home'); });
    $('team-back').addEventListener('click', function () { go('home'); });
    $('map-back').addEventListener('click', function () { go('home'); });
    $('detail-close').addEventListener('click', function () { $('ov-detail').hidden = true; });
    $('pick-close').addEventListener('click', closePick);
    $('btn-pick-off').addEventListener('click', function () {
      if (!pickCtx) return;
      C.clearSlot(save.team, pickCtx.pos, pickCtx.index);
      persist();
      closePick();
      renderTeam();
    });
    $('btn-auto').addEventListener('click', function () {
      if (!C.ownedCount(save)) { toast('还没有卡，先去十连抽'); return; }
      save.team = C.autoTeam(save);
      persist();
      renderTeam();
      toast('已按战力上阵最强 6 人');
    });

    $('btn-skip-gacha').addEventListener('click', skipGacha);
    $('btn-accept').addEventListener('click', acceptGacha);

    $('btn-speed').addEventListener('click', function () {
      speedX = speedX === 1 ? 2 : 1;
      $('btn-speed').textContent = speedX + 'x';
      window.SXBattle.setSpeed(speedX);
    });
    $('btn-skip').addEventListener('click', function () { window.SXBattle.skip(); });
  }

  // ------------------------------------------------------------ 启动
  save = load();
  persist();
  bind();
  go('home');

  // 阶段 C 接 Android 的钩子（当前先实现成可用的返回/暂停）
  window.SXApp = {
    back: function () {
      if (!$('ov-detail').hidden) { $('ov-detail').hidden = true; return true; }
      if (!$('ov-pick').hidden) { closePick(); return true; }
      if (!$('ov-result').hidden) { $('ov-result').hidden = true; go('map'); return true; }
      if (cur === 'home') return false;
      if (cur === 'battle') window.SXBattle.stop();
      go('home');
      return true;
    },
    pause: function () { if (cur === 'battle') window.SXBattle.setSpeed(0); },
    resume: function () { if (cur === 'battle') window.SXBattle.setSpeed(speedX); }
  };
})();
