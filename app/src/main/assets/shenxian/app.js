/* 《神仙打架》界面与流程：首页 / 商城(假内购) / 图鉴 / 队伍 / 关卡地图 / 战斗 / 抽卡 / 结算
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
  var battleParty = [];   // 出战阵容快照，用于花果山悬赏
  var battleStage = null;   // 关卡 id
  var speedX = 1;
  var reveal = null;
  var toastTimer = 0;
  var payCtx = null;
  var payLock = false;

  var SCREENS = { home: 'scr-home', shop: 'scr-shop', codex: 'scr-codex', team: 'scr-team', map: 'scr-map', battle: 'scr-battle' };

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }

  var skin = window.SXSkin;
  function markRole(container, card) {
    container.dataset.role = card.role;
    container.dataset.character = card.id;
    return container;
  }

  function roleLabel(c) {
    var info = skin.roleInfo(c.role);
    return skin.mode() === 'q' && info ? info.symbol + ' ' + c.role : c.role;
  }

  function portrait(c, cls) {
    var i = document.createElement('img');
    var src = skin.art(c.art);
    var fallback = skin.art(c.art, 'classic');
    if (src !== fallback) i.addEventListener('error', function retry() {
      i.removeEventListener('error', retry);
      i.src = fallback;
    });
    i.src = src;
    i.alt = ''; // 卡面配有可读角色名，不重复朗读
    i.className = cls + ' hero-skin-art';
    markRole(i, c);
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

  function stars(n) {
    var s = '';
    for (var i = 0; i < n; i++) s += '★';
    return s;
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

  function todayStr() {
    var d = new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
  }

  // 真机震动（宿主注入 SXHaptics；浏览器里静默忽略）
  function pulse(ms) {
    try {
      if (window.SXHaptics && window.SXHaptics.pulse) window.SXHaptics.pulse(ms || 20);
    } catch (e) { /* ignore */ }
  }

  // ------------------------------------------------------------ 通用
  function go(name) {
    for (var k in SCREENS) {
      if (Object.prototype.hasOwnProperty.call(SCREENS, k)) $(SCREENS[k]).hidden = (k !== name);
    }
    cur = name;
    if (name === 'home') renderHome();
    else if (name === 'shop') renderShop();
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
    toastTimer = window.setTimeout(function () { t.hidden = true; }, 1600);
  }

  function flyText(text) {
    var f = el('div', 'fly-text', text);
    f.style.left = (34 + Math.random() * 30) + '%';
    $('app').appendChild(f);
    window.setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 1200);
  }

  // ------------------------------------------------------------ 首页
  function renderSkin() {
    var q = skin.mode() === 'q';
    var b = $('btn-skin');
    b.textContent = q ? '换肤 · Q版' : '换肤 · 原画';
    b.setAttribute('aria-label', q ? '切换到经典原画，当前 Q 版' : '切换到 Q 版，当前经典原画');
    b.setAttribute('title', q ? '换回经典原画' : '换成 Q 版群仙');
    var preview = $('skin-preview');
    clear(preview);
    if (q) ['zhu_bajie', 'sun_wukong', 'nvwa'].forEach(function (id) {
      preview.appendChild(portrait(D.card(id), 'skin-preview-art'));
    });
  }
  function renderHome() {
    $('res-gems').textContent = String(save.gems);
    $('res-coins').textContent = String(save.coins);
    $('res-frags').textContent = String(save.frag);
    $('mini-codex').textContent = '图鉴 ' + C.ownedCount(save) + '/20';
    var mapBtn = $('btn-map');
    if (C.ownedCount(save) > 0) mapBtn.classList.remove('is-off');
    else mapBtn.classList.add('is-off');
  }

  // ------------------------------------------------------------ 商城（假内购）
  function renderShop() {
    $('shop-gems').textContent = String(save.gems);
    $('shop-coins').textContent = String(save.coins);
    $('shop-frags').textContent = String(save.frag);
    $('shop-paid').textContent = '累计 ¥' + save.shop.totalPaid;

    var body = $('shop-body');
    clear(body);
    body.appendChild(packCard(D.SHOP.first, 'first'));
    body.appendChild(packCard(D.SHOP.monthly, 'monthly'));

    var grid = el('div', 'shop-grid');
    D.SHOP.gems.forEach(function (p) { grid.appendChild(packCard(p, 'gem')); });
    body.appendChild(el('h3', 'shop-sec', '钻石'));
    body.appendChild(grid);
  }

  function packCard(pack, kind) {
    var card = el('div', 'shop-item si-' + kind);
    var head = el('div', 'si-head');
    head.appendChild(el('span', 'si-name', pack.name));
    if (pack.tag) head.appendChild(el('span', 'si-tag', pack.tag));
    card.appendChild(head);
    card.appendChild(el('div', 'si-desc', pack.desc || (pack.gems + ' 钻')));

    var foot = el('div', 'si-foot');
    if (kind === 'first') {
      var bought = save.shop.firstBuy;
      foot.appendChild(el('span', 'si-state' + (bought ? ' done' : ''), bought ? '已领取' : '限购 1 次'));
      var b = btn('btn-gold si-buy' + (bought ? ' off' : ''), '¥' + pack.price);
      b.disabled = bought;
      b.addEventListener('click', function () { openPay('first'); });
      foot.appendChild(b);
    } else if (kind === 'monthly') {
      var st = C.monthlyState(save, todayStr());
      foot.appendChild(el('span', 'si-state' + (st.active ? ' on' : ''),
        st.active ? ('剩余 ' + st.left + ' 天') : '未开通'));
      var b2 = btn('btn-gold si-buy', st.active ? ('续费 ¥' + pack.price) : ('¥' + pack.price));
      b2.addEventListener('click', function () { openPay('monthly'); });
      foot.appendChild(b2);
      var claim = btn('btn-ghost si-claim' + (st.canClaim ? '' : ' off'), '领取今日 100 钻');
      claim.disabled = !st.canClaim;
      claim.addEventListener('click', function () {
        var got = C.shopClaimMonthly(save, todayStr());
        if (got > 0) { persist(); renderShop(); renderHome(); toast('月卡今日 100 钻已到账'); flyText('+' + got + ' 钻'); }
      });
      card.appendChild(foot);
      var foot2 = el('div', 'si-foot');
      foot2.appendChild(claim);
      card.appendChild(foot2);
      return card;
    } else {
      var b3 = btn('btn-gold si-buy', '¥' + pack.price);
      b3.addEventListener('click', function () { openPay(pack.id); });
      foot.appendChild(b3);
    }
    card.appendChild(foot);
    return card;
  }

  function openPay(packId) {
    var pack = C.findPack(packId);
    if (!pack) return;
    if (packId === 'first' && save.shop.firstBuy) { toast('首充大礼包已经领过了'); return; }
    if (payLock) return;
    payCtx = { id: packId, pack: pack };
    $('pay-title').textContent = '确认支付';
    $('pay-item').textContent = pack.name;
    $('pay-price').textContent = '¥' + pack.price;
    $('pay-result').hidden = true;
    $('pay-result').textContent = '';
    setPayActions('confirm');
    $('ov-pay').hidden = false;
  }

  function setPayActions(state) {
    var acts = $('pay-actions');
    clear(acts);
    if (state === 'confirm') {
      var cancel = btn('btn-ghost', '取消');
      cancel.addEventListener('click', closePay);
      var okBtn = btn('btn-gold', '确认支付');
      okBtn.addEventListener('click', doPay);
      acts.appendChild(cancel);
      acts.appendChild(okBtn);
    } else if (state === 'paying') {
      acts.appendChild(el('div', 'pay-state', '支付中…'));
    } else {
      acts.appendChild(el('div', 'pay-state pay-ok', '支付成功 ✓'));
    }
  }

  function closePay() {
    if (payLock) return;
    payCtx = null;
    $('ov-pay').hidden = true;
  }

  function doPay() {
    if (!payCtx || payLock) return;
    payLock = true;
    var id = payCtx.id;
    setPayActions('paying');           // 按钮被移除 → 天然防连点
    window.setTimeout(function () {
      var res = C.shopBuy(save, id, todayStr());
      persist();
      setPayActions('success');
      if (res) {
        var txt = '钻石 +' + res.gems;
        if (res.card) txt += res.card.card ? (' · 新卡 ' + res.card.card.name) : (' · 碎片 +' + res.card.frag);
        if (res.days) txt += ' · 月卡 ' + res.days + ' 天';
        $('pay-result').textContent = txt;
        $('pay-result').hidden = false;
        pulse(30);
      }
      window.setTimeout(function () {
        payLock = false;
        $('ov-pay').hidden = true;
        if (res) {
          if (res.gems) flyText('+' + res.gems + ' 钻');
          if (res.card && res.card.card) flyText('新卡 ' + res.card.card.name);
        }
        payCtx = null;
        renderShop();
        renderHome();
      }, 620);
    }, 700);
  }

  // ------------------------------------------------------------ 抽卡
  function doGacha(count) {
    var cost = count === 10 ? D.PRICE.ten : D.PRICE.single;
    if (save.gems < cost) { toast('钻石不够了，去推图或商城拿钻石'); return; }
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
    var front = markRole(el('div', 'g-face g-front'), c);
    front.appendChild(portrait(c, 'g-art'));
    front.appendChild(el('span', 'g-badge rc-' + c.rarity, c.rarity));
    front.appendChild(el('span', 'g-name', shortName(c.name)));
    front.appendChild(el('span', 'g-role', roleLabel(c) + '·' + D.POS_NAME[c.pos]));
    front.appendChild(el('span', 'g-tag ' + (res.isNew ? 'tag-new' : 'tag-dup'), res.isNew ? 'NEW' : '碎片+' + res.frag));
    inner.appendChild(back);
    inner.appendChild(front);
    tile.appendChild(inner);
    return tile;
  }

  function playSSR(tile) {
    if (tile.classList.contains('fx-ssr') || tile.classList.contains('fx-ur')) return;
    tile.classList.add('fx-ssr');
    for (var i = 0; i < 8; i++) tile.appendChild(el('i', 'spark'));
    pulse(15);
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
    pulse(40);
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

    var newCnt = 0, fragSum = 0;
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
    $('codex-count').textContent = owned + ' / 20' + (owned >= 20 ? ' · 全图鉴达成' : '');
    $('codex-bar').style.width = (owned / D.CARDS.length * 100) + '%';

    var goals = $('codex-goals');
    clear(goals);
    C.codexState(save).forEach(function (g) {
      var b = btn('goal ' + (g.claimed ? 'claimed' : (g.canClaim ? 'ready' : 'locked')));
      b.appendChild(el('span', 'goal-name', g.key === 'all' ? '榜上有名' : (g.need + ' 张')));
      b.appendChild(el('span', 'goal-gems', g.claimed ? '已领' : ('+' + g.gems + ' 钻')));
      b.disabled = !g.canClaim;
      b.addEventListener('click', function () {
        var got = C.claimCodex(save, g.key);
        if (got > 0) {
          persist();
          renderCodex();
          renderHome();
          toast('领取 ' + got + ' 钻');
          flyText('+' + got + ' 钻');
        }
      });
      goals.appendChild(b);
    });

    var grid = $('codex-grid');
    clear(grid);
    D.CARDS.forEach(function (c) {
      var rec = save.cards[c.id];
      var has = !!(rec && rec.n > 0);
      var preview = !has && skin.mode() === 'q';
      var slot = btn('codex-slot ' + (has ? 'has rb-' + c.rarity : (preview ? 'locked previewable' : 'locked')));
      if (has || preview) {
        markRole(slot, c);
        slot.setAttribute('aria-label', c.name + ' · ' + (has ? '已收录' : '未收录，可预览'));
        slot.appendChild(portrait(c, 'codex-img'));
        slot.appendChild(el('span', 'codex-name', c.name));
        slot.appendChild(el('span', 'codex-rar rc-' + c.rarity, c.rarity));
        if (skin.mode() === 'q') slot.appendChild(el('span', 'codex-role', roleLabel(c)));
        if (has) {
          slot.appendChild(el('span', 'codex-star', 'Lv' + (rec.lv || 1) + ' ' + stars(rec.star || 1)));
          if (rec.n > 1) slot.appendChild(el('span', 'codex-dup', '×' + rec.n));
        } else slot.appendChild(el('span', 'codex-unknown', '未收录'));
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
    var rec = save.cards[c.id];
    var st = C.cardStats(c, rec);

    var art = markRole(el('div', 'detail-art rb-' + c.rarity), c);
    art.appendChild(portrait(c, 'detail-img'));
    body.appendChild(art);

    var head = el('div', 'detail-head');
    head.appendChild(el('h3', 'detail-name rc-' + c.rarity, c.name));
    head.appendChild(el('span', 'detail-badge rb-' + c.rarity + ' rc-' + c.rarity, c.rarity + ' · ' + D.RARITY[c.rarity].label));
    body.appendChild(head);

    var meta = el('div', 'detail-meta');
    meta.appendChild(el('span', 'meta-chip', roleLabel(c) + ' · ' + D.ROLES[c.role]));
    meta.appendChild(el('span', 'meta-chip', D.POS_NAME[c.pos]));
    meta.appendChild(el('span', 'meta-chip', rec ? ('战力 ' + C.cardPower(save, c.id)) : '未收录 · 基础属性预览'));
    body.appendChild(meta);

    var stats = el('div', 'detail-stats');
    stats.appendChild(el('span', 'stat-chip', '生命 ' + st.hp));
    stats.appendChild(el('span', 'stat-chip', '攻击 ' + st.atk));
    body.appendChild(stats);

    body.appendChild(el('p', 'detail-skill-title', '【' + c.skillName + '】'));
    body.appendChild(el('p', 'detail-skill', c.skillDesc));
    var tactic = C.roleTactic ? C.roleTactic(c.role) : null;
    if (tactic) body.appendChild(el('p', 'detail-tactic', '职业战术 · ' + tactic.name + '：' + tactic.desc));
    body.appendChild(el('p', 'detail-line', '「' + c.line + '」'));

    if (rec) {
      // 等级 / 星级 / 升星
      var grow = el('div', 'grow-box');
      var line = el('div', 'grow-line');
      line.appendChild(el('span', 'grow-lv', 'Lv ' + st.lv + ' / ' + st.lvCap));
      line.appendChild(el('span', 'grow-star', stars(st.star) + ' ' + st.star + '/5'));
      grow.appendChild(line);
      grow.appendChild(el('div', 'grow-exp', st.expToNext > 0
        ? ('经验 ' + st.exp + ' / ' + st.expToNext)
        : '已到当前星级等级上限'));

      var cost = st.starCost;
      var maxStar = st.star >= 5;
      var can = !maxStar && save.frag >= cost;
      var label = maxStar ? '已满 5 星' : ('升星 ★' + (st.star + 1) + ' · 碎片 ' + cost);
      var sbtn = btn('btn-gold star-btn' + (can ? '' : ' off'), label);
      sbtn.disabled = !can;
      sbtn.addEventListener('click', function () {
        if (!C.starUp(save, c.id)) { toast('碎片不够'); return; }
        persist();
        pulse(30);
        toast(c.name + ' 升到 ' + (save.cards[c.id].star) + ' 星！');
        flyText('★' + save.cards[c.id].star);
        openDetail(c);
        renderCodex();
      });
      grow.appendChild(sbtn);
      if (!maxStar && !can) {
        grow.appendChild(el('div', 'grow-need', '碎片还差 ' + (cost - save.frag) + '（碎片池 ' + save.frag + '）'));
      } else {
        grow.appendChild(el('div', 'grow-need', '通用碎片池：' + save.frag));
      }
      // 金币是关卡常规掉落，允许练替补，不依赖抽到复本。
      var offer = window.SXProgression.training(save, c.id);
      var trainBtn = btn('btn-ghost sx-train', offer.capped ? '传功 · 本星级已满' : offer.caughtUp ? '传功 · 已追平最高等级' :
        ('传功至 Lv' + offer.next + ' · ' + offer.cost + ' 金币'));
      trainBtn.disabled = !offer.enabled;
      trainBtn.addEventListener('click', function () {
        var trained = window.SXProgression.train(save, c.id);
        if (!trained) return;
        persist();
        openDetail(c);
        renderCodex();
        toast(c.name + ' 已升至 Lv' + trained.lv);
      });
      grow.appendChild(trainBtn);
      grow.appendChild(el('div', 'sx-train-note', offer.capped ? '升星可提高等级上限' : offer.caughtUp ?
        '让神将出战提升最高等级，替补就能用金币追赶。' :
        ('仅补本级所缺 ' + offer.xp + ' 经验 · 持有 ' + save.coins + ' 金币' +
          (!offer.enabled ? '，可重刷关卡获得' : '') + '。仅可追到已有神将最高等级。')));
      body.appendChild(grow);
    } else {
      body.appendChild(el('p', 'detail-frag', '还没抽到这张，去十连试试'));
    }
    $('ov-detail').hidden = false;
  }

  // ------------------------------------------------------------ 队伍
  function renderTeam() {
    $('team-power').textContent = '战力 ' + C.teamPower(save);
    ['front', 'back'].forEach(function (pos) {
      var row = $(pos === 'front' ? 'row-front' : 'row-back');
      clear(row);
      for (var i = 0; i < 3; i++) {
        (function (i) {
          var id = save.team[pos][i];
          var c = id ? D.card(id) : null;
          var cell = btn('slot ' + (c ? 'filled rb-' + c.rarity : 'empty'));
          if (c) {
            var rec = save.cards[id];
            markRole(cell, c);
            cell.appendChild(portrait(c, 'slot-img'));
            cell.appendChild(el('span', 'slot-role', roleLabel(c)));
            cell.appendChild(el('span', 'slot-name rc-' + c.rarity, shortName(c.name)));
            cell.appendChild(el('span', 'slot-grow', 'Lv' + (rec.lv || 1) + ' ' + stars(rec.star || 1)));
            cell.appendChild(el('span', 'slot-power', '战力 ' + C.cardPower(save, id)));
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
    var ids = C.ownedIds(save).sort(function (a, b) { return C.cardPower(save, b) - C.cardPower(save, a); });
    if (!ids.length) list.appendChild(el('p', 'pick-empty', '还没有卡，先去十连抽'));
    ids.forEach(function (id) {
      var c = D.card(id);
      var rec = save.cards[id];
      var st = C.cardStats(c, rec);
      var where = C.findSlot(save.team, id);
      var row = markRole(btn('pick-row rb-' + c.rarity), c);
      row.appendChild(portrait(c, 'pick-img'));
      var info = el('div', 'pick-info');
      info.appendChild(el('span', 'pick-name rc-' + c.rarity, c.name + (rec.n > 1 ? ' ×' + rec.n : '')));
      info.appendChild(el('span', 'pick-sub', 'Lv' + st.lv + ' ' + stars(st.star) + ' · ' + c.rarity + ' · ' + c.role + ' · ' + D.POS_NAME[c.pos] + ' · 生命 ' + st.hp + ' · 攻击 ' + st.atk));
      row.appendChild(info);
      var right = el('span', 'pick-right');
      right.appendChild(el('span', 'pick-power', '战力 ' + C.cardPower(save, id)));
      if (where) right.appendChild(el('span', 'pick-where', (where.pos === pos && where.index === index) ? '当前' : '已上阵'));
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
  function mapNode(st) {
    var cleared = C.stageCleared(save, st.id);
    var open = C.stageUnlocked(save, st);
    var node = btn('map-node ' + (cleared ? 'cleared' : (open ? 'open' : 'locked')) + (st.kind === 'boss' ? ' is-boss' : ''));
    var num = st.id.split('-')[1];
    node.appendChild(el('span', 'mn-dot', cleared ? '✓' : num));
    node.appendChild(el('span', 'mn-name', st.id + ' ' + st.name));
    node.appendChild(el('span', 'mn-sub', cleared ? '已通关' : (open ? '可挑战' : '未解锁')));
    if (st.kind === 'boss') node.appendChild(el('span', 'mn-kind', 'BOSS'));
    else if (st.kind === 'elite') node.appendChild(el('span', 'mn-kind', '精英'));
    var writ = window.SXProgression.writs[st.id];
    if (writ) {
      var earned = window.SXProgression.hasWrit(save, st.id);
      var seal = el('span', 'sx-writ' + (earned ? ' sx-earned' : ''), (earned ? '✓ ' : '✦ ') + writ.name);
      seal.appendChild(el('small', '', earned ? '已领悬赏' : writ.rule + ' · +' + writ.frag + ' 碎片'));
      node.appendChild(seal);
    }
    node.addEventListener('click', function () {
      if (!open) { toast('先打通前面的关卡'); return; }
      if (C.teamSize(save.team) < 6) {
        toast('还差 ' + (6 - C.teamSize(save.team)) + ' 人，先去队伍补满');
        go('team');
        return;
      }
      startBattle(st.id);
    });
    return node;
  }

  function renderMap() {
    var wrap = $('map-scroll');
    clear(wrap);
    var rows = {};
    D.STAGES.forEach(function (st) {
      if (!rows[st.row]) rows[st.row] = [];
      rows[st.row].push(st);
    });
    Object.keys(rows).map(Number).sort(function (a, b) { return a - b; }).forEach(function (key) {
      var items = rows[key];
      var rowEl = el('div', 'map-row' + (items.length > 1 ? ' branch' : ''));
      if (items.length > 1) rowEl.appendChild(el('span', 'map-fork', '分支'));
      items.forEach(function (st) { rowEl.appendChild(mapNode(st)); });
      wrap.appendChild(rowEl);
    });
    $('map-progress').textContent = C.clearanceCount(save) + '/' + D.STAGES.length + ' · 悬赏 ' + window.SXProgression.countSeals(save) + '/3';
    $('map-hint').textContent = C.teamSize(save.team) >= 6
      ? ('当前战力 ' + C.teamPower(save) + ' · 点亮的关卡可以开打')
      : '队伍还没满 6 人，点关卡会带你去组队';
  }

  function nextStageId(id) {
    var idx = -1;
    for (var i = 0; i < D.STAGES.length; i++) if (D.STAGES[i].id === id) idx = i;
    for (var k = idx + 1; k < D.STAGES.length; k++) {
      if (C.stageUnlocked(save, D.STAGES[k])) return D.STAGES[k].id;
    }
    return null;
  }

  // ------------------------------------------------------------ 战斗
  function startBattle(stageId) {
    var units = C.allyUnits(save.team, save);
    if (units.length < 6) {
      toast('还差 ' + (6 - units.length) + ' 人，先去队伍补满');
      go('team');
      return;
    }
    var stage = D.stage(stageId);
    if (!stage) return;
    battleStage = stageId;
    battleParty = window.SXProgression.party(units);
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
    var stage = D.stage(battleStage);
    window.SXBattle.stop();
    if (sim.result === 'win') {
      var out = C.applyStageReward(save, stage.id);
      var seal = window.SXProgression.settle(save, stage.id, sim, battleParty);
      persist();
      var rows = [];
      rows.push((out.first ? '首通' : '重刷') + ' · 金币 +' + out.coins);
      if (out.gems) rows.push('钻石 +' + out.gems);
      if (out.frag) rows.push('碎片 +' + out.frag);
      if (out.exp) rows.push('经验 +' + out.exp);
      if (out.card) {
        rows.push(out.card.card
          ? ('新卡到手：' + out.card.card.name + '（' + out.card.card.rarity + '）')
          : ('图鉴已满 · 碎片 +' + out.card.frag));
      }
      if (out.levels && out.levels.length) {
        rows.push('升级：' + out.levels.map(function (l) { return shortName(D.card(l.id).name) + ' Lv+' + l.levels; }).join('、'));
      }
      if (seal && seal.status === 'new') rows.push('悬赏达成「' + seal.name + '」· ' + seal.metric + ' · 额外碎片 +' + seal.frag);
      else if (seal && seal.status === 'missed') rows.push('悬赏未达成 · ' + seal.metric + '。' + seal.tip);
      showResult(true, stage.id, rows, sim.rounds);
    } else {
      var left = Math.round(sim.left.enemy * 100);
      showResult(false, stage.id, ['对方还剩 ' + left + '% 血量', '战力 ' + C.teamPower(save) + ' 还差一点'], sim.rounds);
    }
  }

  function showResult(win, stageId, rows, rounds) {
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
      var nextId = nextStageId(stageId);
      if (nextId) {
        var bNext = btn('btn-gold res-btn', '下一关');
        bNext.addEventListener('click', function () {
          $('ov-result').hidden = true;
          startBattle(nextId);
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
        startBattle(stageId);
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
    $('btn-skin').addEventListener('click', function () {
      skin.set(skin.mode() === 'q' ? 'classic' : 'q');
      renderSkin();
      toast(skin.mode() === 'q' ? '已换上 Q 版群仙' : '已换回经典原画');
    });
    $('btn-ten').addEventListener('click', function () { doGacha(10); });
    $('btn-single').addEventListener('click', function () { doGacha(1); });
    $('btn-codex').addEventListener('click', function () { go('codex'); });
    $('btn-team').addEventListener('click', function () { go('team'); });
    $('btn-shop').addEventListener('click', function () { go('shop'); });
    $('btn-map').addEventListener('click', function () {
      if (!C.ownedCount(save)) { toast('先去十连抽点卡，再开打'); return; }
      go('map');
    });
    $('btn-exit').addEventListener('click', function () {
      // 宿主（Android WebView）拦 virus2://home 会 finish 回到大厅
      if (window.SXHaptics) window.location.href = 'virus2://home';
      else toast('真机上这里会回到游戏库');
    });

    $('shop-back').addEventListener('click', function () { go('home'); });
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
  window.SXProgression.sanitizeSeals(save);
  persist();
  bind();
  renderSkin();
  go('home');

  // Android 宿主钩子：SXActivity 的返回键 / 生命周期
  window.SXApp = {
    back: function () {
      if (!$('ov-detail').hidden) { $('ov-detail').hidden = true; return true; }
      if (!$('ov-pick').hidden) { closePick(); return true; }
      if (!$('ov-result').hidden) { $('ov-result').hidden = true; go('map'); return true; }
      if (!$('ov-pay').hidden) { if (!payLock) closePay(); return true; }
      if (!$('ov-gacha').hidden) { acceptGacha(); return true; }
      if (cur === 'home') return false;
      if (cur === 'battle') window.SXBattle.stop();
      go('home');
      return true;
    },
    pause: function () { if (cur === 'battle') window.SXBattle.setSpeed(0); },
    resume: function () { if (cur === 'battle') window.SXBattle.setSpeed(speedX); }
  };
})();
