(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./data.js'));
  else root.V4Core = factory(root.V4Data);
})(typeof self !== 'undefined' ? self : this, function (D) {
  'use strict';
  var VERSION = 1;
  var KEY = 'better.v4.v1';
  var PREFS_KEY = 'better.v4.prefs.v1';
  var MAX_LEVEL = 20;
  var MAX_HAND = 5;
  var MAX_SHIELD = 30;
  var AP_PER_TURN = 2;
  var COLS = 12;
  var HIGH_COLS = [4, 5, 8, 9];
  var MAP_COLS = 120;
  var TILE = 48;

  // ---------- deterministic rng ----------
  function hashStr(str) {
    var h = 1779033703 ^ str.length;
    for (var i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return (h ^= h >>> 16) >>> 0;
    };
  }
  function makeRng(seed) {
    var a = hashStr(String(seed))();
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    var out = arr.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
    }
    return out;
  }

  // ---------- formulas ----------
  function comboMultiplier(hitCount) {
    var n = hitCount || 1;
    if (n >= 3) return 1.25;
    if (n === 2) return 1.15;
    return 1;
  }
  function stompMultiplier(isStomp) { return isStomp ? 1.25 : 1; }
  function critChance(bonus) {
    var v = Math.round((0.05 + (bonus || 0)) * 1e6) / 1e6;
    return Math.min(0.40, v);
  }
  function critMultiplier() { return 1.5; }
  function computeDamage(o) {
    o = o || {};
    var atk = o.atk || 0;
    var def = o.def || 0;
    var mul = o.mul === undefined ? 1 : o.mul;
    var flat = o.flat || 0;
    var cMul = comboMultiplier(o.comboHits || 1);
    var sMul = stompMultiplier(!!o.stomp);
    var kMul = o.crit ? critMultiplier() : 1;
    var base = atk * mul + flat;
    var raw = Math.round(base * kMul * cMul * sMul) - Math.round(def * 0.5);
    var dmg = Math.max(1, raw);
    return { dmg: dmg, base: base, crit: !!o.crit, comboMul: cMul, stompMul: sMul };
  }
  function applyDamage(unit, amount) {
    if (!unit || !unit.alive) return { absorbed: 0, hpLost: 0, dead: false };
    var dmg = Math.max(0, Math.round(amount || 0));
    if (unit.shield > 0) {
      if (dmg <= unit.shield) {
        unit.shield -= dmg;
        return { absorbed: dmg, hpLost: 0, dead: false };
      }
      var absorbed = unit.shield;
      unit.shield = 0;
      return { absorbed: absorbed, hpLost: 0, dead: false };
    }
    unit.hp = Math.max(0, unit.hp - dmg);
    var dead = unit.hp <= 0;
    if (dead) {
      unit.alive = false;
      if (unit.isHero) unit.down = true;
    }
    return { absorbed: 0, hpLost: dmg, dead: dead };
  }
  function heroStats(id, lv) {
    var b = D.HEROES[id];
    if (!b) return { hp: 1, atk: 1, def: 0, lv: 1 };
    lv = Math.max(1, Math.min(MAX_LEVEL, lv || 1));
    return {
      hp: Math.round(b.hp * (1 + 0.09 * (lv - 1))),
      atk: Math.round(b.atk * (1 + 0.08 * (lv - 1))),
      def: b.def + Math.floor((lv - 1) / 8),
      lv: lv
    };
  }
  function expToNext(lv) { return 60 + 12 * lv; }
  function cardUpgradeCost(lv) { return Math.floor(15 * Math.pow(1.5, (lv || 1) - 1)); }
  function cardPower(lv) { return 1 + 0.08 * ((lv || 1) - 1); }

  // ---------- save ----------
  function cloneObj(o) { return JSON.parse(JSON.stringify(o)); }
  function fillObj(raw, def) {
    var out = Object.assign({}, raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {});
    Object.keys(def).forEach(function (k) {
      if (out[k] === undefined || out[k] === null) out[k] = cloneObj(def[k]);
      else if (typeof def[k] === 'object' && !Array.isArray(def[k]) && typeof out[k] === 'object' && !Array.isArray(out[k])) {
        out[k] = fillObj(out[k], def[k]);
      }
    });
    return out;
  }
  function defaultCards() {
    var c = {};
    D.STARTER_CARDS.forEach(function (id) { c[id] = { lv: 1 }; });
    return c;
  }
  function defaultRoster() {
    var r = {};
    D.HERO_ORDER.forEach(function (id) { r[id] = { lv: 1, star: 1, exp: 0, owned: true }; });
    return r;
  }
  function defaultHp() {
    var hp = {};
    D.HERO_ORDER.forEach(function (id) { hp[id] = D.HEROES[id].hp; });
    return hp;
  }
  function defaultSave(now) {
    return {
      v: 1, seed: 'v4-7f3a91', createdAt: now || 0, savedAt: now || 0, tick: 0,
      wallet: { coin: 0, dust: 0, starShard: 0 },
      roster: defaultRoster(),
      deck: { leader: 'h_main', mates: ['h_sugar', 'h_glue'], cards: D.SIGNATURE_CARDS.concat(D.DEFAULT_SPELLS) },
      cards: defaultCards(),
      progress: { zone: {}, chapter: 1 },
      checkpoint: { zone: 'z1', node: 0, hp: defaultHp() },
      codex: { unlocked: [] },
      stats: { runs: 0, wins: 0, stomps: 0, bestTurn: 0, failStreak: 0 },
      flags: { tutorial: 0, firstClearDone: false }
    };
  }
  function mergeSave(raw) {
    var base = defaultSave(0);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
    var out = Object.assign({}, raw);
    out.v = typeof raw.v === 'number' ? raw.v : 1;
    out.seed = typeof raw.seed === 'string' && raw.seed ? raw.seed : base.seed;
    out.createdAt = typeof raw.createdAt === 'number' ? raw.createdAt : 0;
    out.savedAt = typeof raw.savedAt === 'number' ? raw.savedAt : 0;
    out.tick = typeof raw.tick === 'number' ? raw.tick : 0;
    out.wallet = fillObj(raw.wallet, base.wallet);

    var roster = Object.assign({}, raw.roster && typeof raw.roster === 'object' ? raw.roster : {});
    D.HERO_ORDER.forEach(function (id) {
      roster[id] = fillObj(roster[id], base.roster[id]);
      roster[id].lv = Math.max(1, Math.min(MAX_LEVEL, roster[id].lv || 1));
      if (typeof roster[id].exp !== 'number' || roster[id].exp < 0) roster[id].exp = 0;
    });
    out.roster = roster;

    var deckRaw = raw.deck && typeof raw.deck === 'object' ? raw.deck : {};
    var leader = D.HEROES[deckRaw.leader] ? deckRaw.leader : base.deck.leader;
    var mates = Array.isArray(deckRaw.mates) ? deckRaw.mates.filter(function (id) { return D.HEROES[id] && id !== leader; }).slice(0, 2) : base.deck.mates.slice();
    base.deck.mates.forEach(function (id) { if (mates.length < 2 && id !== leader && mates.indexOf(id) < 0) mates.push(id); });
    var deckCards = Array.isArray(deckRaw.cards) ? deckRaw.cards.filter(function (id) { return typeof id === 'string' && D.CARDS[id]; }) : [];
    if (!deckCards.length) deckCards = base.deck.cards.slice();
    out.deck = Object.assign({}, deckRaw, { leader: leader, mates: mates, cards: deckCards });

    var cards = Object.assign({}, raw.cards && typeof raw.cards === 'object' && !Array.isArray(raw.cards) ? raw.cards : {});
    D.STARTER_CARDS.forEach(function (id) { if (!cards[id]) cards[id] = { lv: 1 }; });
    Object.keys(cards).forEach(function (id) {
      if (!D.CARDS[id] || D.CARDS[id].hero) return;
      if (!cards[id] || typeof cards[id] !== 'object') cards[id] = { lv: 1 };
      if (typeof cards[id].lv !== 'number' || cards[id].lv < 1) cards[id].lv = 1;
      if (cards[id].lv > 3) cards[id].lv = 3;
    });
    out.cards = cards;

    out.progress = fillObj(raw.progress, base.progress);
    if (!out.progress.zone || typeof out.progress.zone !== 'object' || Array.isArray(out.progress.zone)) out.progress.zone = {};
    out.checkpoint = fillObj(raw.checkpoint, base.checkpoint);
    var chp = out.checkpoint.hp && typeof out.checkpoint.hp === 'object' ? out.checkpoint.hp : {};
    D.HERO_ORDER.forEach(function (id) { if (typeof chp[id] !== 'number' || chp[id] < 1) chp[id] = D.HEROES[id].hp; });
    out.checkpoint.hp = chp;
    out.codex = fillObj(raw.codex, base.codex);
    out.stats = fillObj(raw.stats, base.stats);
    out.flags = fillObj(raw.flags, base.flags);
    return out;
  }
  function loadSave(storage) {
    var raw = null;
    try {
      var s = storage && storage.getItem(KEY);
      if (s) raw = JSON.parse(s);
    } catch (e) { raw = null; }
    var readonly = !!(raw && typeof raw === 'object' && typeof raw.v === 'number' && raw.v > VERSION);
    var save = mergeSave(raw);
    return { save: save, readonly: readonly, warning: readonly ? '存档来自更新版本' : null };
  }
  var pendingWrite = false;
  function writeSave(storage, save) {
    if (!save || typeof save !== 'object') return false;
    if (typeof save.v === 'number' && save.v > VERSION) return false;
    if (!storage || typeof storage.setItem !== 'function') return false;
    var payload = Object.assign({}, save, { v: VERSION, savedAt: Date.now(), tick: (save.tick || 0) + 1 });
    try {
      storage.setItem(KEY, JSON.stringify(payload));
      save.v = VERSION; save.savedAt = payload.savedAt; save.tick = payload.tick;
      pendingWrite = false;
      return true;
    } catch (e) {
      pendingWrite = true;
      return false;
    }
  }
  function defaultPrefs() { return { sound: true, haptics: true, motion: true, textScale: 1 }; }
  function loadPrefs(storage) {
    var raw = null;
    try {
      var s = storage && storage.getItem(PREFS_KEY);
      if (s) raw = JSON.parse(s);
    } catch (e) { raw = null; }
    return fillObj(raw, defaultPrefs());
  }
  function writePrefs(storage, prefs) {
    if (!storage || typeof storage.setItem !== 'function') return false;
    var out = fillObj(prefs, defaultPrefs());
    try { storage.setItem(PREFS_KEY, JSON.stringify(out)); return true; }
    catch (e) { return false; }
  }

  // ---------- economy / progression ----------
  function addExp(save, heroId, amount) {
    var h = save.roster[heroId];
    if (!h || !amount) return 0;
    var gained = 0;
    h.exp = (h.exp || 0) + amount;
    while (h.lv < MAX_LEVEL) {
      var need = expToNext(h.lv);
      if (h.exp < need) break;
      h.exp -= need; h.lv++; gained++;
    }
    if (h.lv >= MAX_LEVEL) h.exp = 0;
    return gained;
  }
  function hasCard(save, id) { return !!(save.cards && save.cards[id]); }
  function dropPool(save) { return D.DROP_CARDS.filter(function (id) { return !hasCard(save, id); }); }
  function grantCard(save, id) {
    if (!save.cards) save.cards = {};
    if (save.cards[id]) return false;
    save.cards[id] = { lv: 1 };
    return true;
  }
  function pickDrop(save, rng) {
    var pool = dropPool(save);
    if (!pool.length) return null;
    var idx = Math.floor(rng() * pool.length);
    if (idx >= pool.length) idx = pool.length - 1;
    var id = pool[idx];
    grantCard(save, id);
    return id;
  }
  function upgradeCard(save, id) {
    var c = save.cards && save.cards[id];
    if (!c || !D.CARDS[id] || D.CARDS[id].hero) return false;
    var lv = c.lv || 1;
    if (lv >= 3) return false;
    var cost = cardUpgradeCost(lv);
    if (save.wallet.coin < cost) return false;
    save.wallet.coin -= cost;
    c.lv = lv + 1;
    return true;
  }
  function setDeck(save, spellIds) {
    if (!Array.isArray(spellIds) || spellIds.length !== 9) return false;
    var counts = {};
    for (var i = 0; i < spellIds.length; i++) {
      var id = spellIds[i];
      if (!D.CARDS[id] || D.CARDS[id].hero) return false;
      if (!save.cards[id]) return false;
      counts[id] = (counts[id] || 0) + 1;
      if (counts[id] > 2) return false;
    }
    save.deck.cards = D.SIGNATURE_CARDS.concat(spellIds.slice());
    return true;
  }
  function applyEncounterReward(save, kind, rng) {
    var r = rng || makeRng(save.seed + ':reward:' + (save.tick || 0));
    var gold, expEach, guaranteed = false, chance = 0;
    if (kind === 'elite') { gold = 25; expEach = Math.round(60 * 1.3); guaranteed = true; }
    else if (kind === 'boss') { gold = 60; expEach = Math.round(60 * 1.6); guaranteed = true; }
    else { gold = 8 + Math.floor(r() * 8); expEach = 60; chance = 0.15; }
    var cardId = null, bonusGold = 0;
    if (guaranteed || r() < chance) {
      cardId = pickDrop(save, r);
      if (!cardId) bonusGold = 10;
    }
    save.wallet.coin += gold + bonusGold;
    var levels = {};
    D.HERO_ORDER.forEach(function (id) { levels[id] = addExp(save, id, expEach); });
    return { kind: kind, gold: gold + bonusGold, baseGold: gold, bonusGold: bonusGold, expEach: expEach, cardId: cardId, levels: levels };
  }
  function applyZoneClear(save, zoneId, stars) {
    if (!save.progress.zone) save.progress.zone = {};
    var rec = save.progress.zone[zoneId];
    if (!rec) rec = save.progress.zone[zoneId] = { stars: 0, clears: 0, cleared: false };
    var first = !rec.cleared;
    rec.clears = (rec.clears || 0) + 1;
    rec.stars = Math.max(rec.stars || 0, stars || 0);
    rec.cleared = true;
    if (first) { save.wallet.coin += 40; save.wallet.starShard += 3; }
    return { first: first, coin: first ? 40 : 0, starShard: first ? 3 : 0, stars: rec.stars, clears: rec.clears };
  }
  function finishZoneClear(save, zoneId, stars, rng) {
    var r = rng || makeRng(save.seed + ':zone');
    var rec = save.progress.zone && save.progress.zone[zoneId];
    var first = !(rec && rec.cleared);
    var clear = applyZoneClear(save, zoneId, stars);
    var gold, expEach, expBonus = 0, cardId = null, bonusGold = 0;
    if (first) {
      gold = 60; expEach = Math.round(60 * 1.6); expBonus = Math.round(expEach * 0.8);
      cardId = pickDrop(save, r);
      if (!cardId) bonusGold = 15;
    } else {
      gold = Math.round(60 * 0.4); expEach = Math.round(60 * 1.6);
    }
    save.wallet.coin += gold + bonusGold;
    var levels = {};
    D.HERO_ORDER.forEach(function (id) { levels[id] = addExp(save, id, expEach + expBonus); });
    return {
      first: first, gold: gold + bonusGold, baseGold: gold, bonusGold: bonusGold,
      expEach: expEach, expBonus: expBonus, cardId: cardId,
      starShard: clear.starShard, clearCoin: clear.coin, stars: clear.stars, clears: clear.clears, levels: levels
    };
  }
  function refillHp(save) {
    var hp = {};
    D.HERO_ORDER.forEach(function (id) {
      hp[id] = heroStats(id, save.roster[id] ? save.roster[id].lv : 1).hp;
    });
    save.checkpoint.hp = hp;
    return hp;
  }

  // ---------- run map ----------
  function buildMap(seed) {
    var rng = makeRng('map:' + seed);
    var chests = D.RUN.chests;
    var springs = D.RUN.springs;
    var eventCols = {};
    D.RUN.events.forEach(function (ev) { eventCols[ev.col] = ev.id; });
    var special = {};
    chests.forEach(function (c) { special[c] = 2; });
    springs.forEach(function (c) { special[c] = 0; });
    var cols = [];
    var prevGround = true;
    for (var c = 0; c < MAP_COLS; c++) {
      var grounded = c < 5 ? true : rng() > 0.07;
      var l1 = c < 6 ? false : rng() < 0.42;
      var l2 = c < 9 ? false : rng() < 0.2;
      if (special[c] === 2) l2 = true;
      if (special[c] === 0 || eventCols[c] !== undefined || !prevGround) grounded = true;
      if (c >= 116) grounded = true;
      prevGround = grounded;
      cols.push({ c: c, layers: [grounded, l1, l2], event: eventCols[c] || null });
    }
    D.RUN.events.forEach(function (ev) {
      for (var d = -1; d <= 1; d++) {
        var col = cols[ev.col + d];
        if (col) col.layers[0] = true;
      }
    });
    var marks = {};
    chests.forEach(function (c) { marks[c] = { chest: true, layer: 2 }; });
    springs.forEach(function (c) { marks[c] = { spring: true, layer: 0 }; });
    return { cols: cols, marks: marks };
  }
  function createRun(save) {
    var map = buildMap(save.seed);
    var hp = {};
    D.HERO_ORDER.forEach(function (id) {
      var st = heroStats(id, save.roster[id] ? save.roster[id].lv : 1);
      var cur = save.checkpoint && save.checkpoint.hp ? save.checkpoint.hp[id] : st.hp;
      hp[id] = Math.max(1, Math.min(st.hp, typeof cur === 'number' ? cur : st.hp));
    });
    return {
      map: map, col: 0.6, layer: 0, hp: hp,
      cleared: {}, chests: {}, springs: {}, fail: {}, aidUsed: {},
      lastSafe: { col: 0, layer: 0 },
      jumping: false, jumpT: 0, jumpDur: 0, fromLayer: 0, toLayer: 0,
      charging: false, charge: 0, protect: 0
    };
  }
  function pitDamage(curHp) { return Math.max(1, Math.round(curHp * 0.03)); }

  // ---------- duel ----------
  function alive(u) { return !!(u && u.alive && u.hp > 0); }
  function effDef(u) { return Math.max(0, (u.baseDef || 0) + (u.defModTurns > 0 ? (u.defMod || 0) : 0)); }
  function makeEnemy(defId, col, row, idx, isMinion) {
    var b = D.ENEMIES[defId];
    return {
      uid: 'e' + idx, defId: defId, name: b.name, hp: b.hp, maxHp: b.hp,
      atk: b.atk, def: b.def, baseDef: b.def, defMod: 0, defModTurns: 0,
      shield: 0, col: col, row: row || 0, alive: true, stunNext: false,
      pendingDmg: 0, reflect: b.reflect || 0, bounce: !!b.bounce,
      immuneHigh: !!b.immuneHigh, targetTail: !!b.targetTail,
      range: b.range || 5, minion: !!isMinion,
      shieldEvery: b.shieldEvery || 0, shieldAmount: b.shieldAmount || 0, boss: !!b.boss
    };
  }
  function createDuel(save, encounterId, opts) {
    opts = opts || {};
    var enc = D.ENCOUNTERS[encounterId];
    if (!enc) throw new Error('unknown encounter: ' + encounterId);
    var seed = String(opts.seed || (save.seed || 'v4') + ':' + encounterId + ':' + (opts.salt || 0));
    var rng = makeRng(seed);
    var order = [save.deck.leader].concat(save.deck.mates);
    var heroes = order.map(function (hid, i) {
      var st = heroStats(hid, save.roster[hid] ? save.roster[hid].lv : 1);
      var hp = st.hp;
      if (opts.hp && typeof opts.hp[hid] === 'number') hp = Math.max(1, Math.min(st.hp, Math.round(opts.hp[hid])));
      var sh = opts.shield && typeof opts.shield[hid] === 'number' ? opts.shield[hid] : 0;
      return {
        uid: 'h' + i, defId: hid, name: D.HEROES[hid].name, isHero: true,
        hp: hp, maxHp: st.hp, atk: st.atk, def: st.def, baseDef: st.def,
        defMod: 0, defModTurns: 0, shield: Math.min(MAX_SHIELD, sh),
        col: D.HERO_START[hid] !== undefined ? D.HERO_START[hid] : i + 1,
        row: 0, alive: true, down: false, stunNext: false
      };
    });
    var enemies = enc.enemies.map(function (e, i) { return makeEnemy(e.id, e.col, e.row || 0, i, false); });
    var cards = [];
    (save.deck.cards && save.deck.cards.length ? save.deck.cards : D.SIGNATURE_CARDS.concat(D.DEFAULT_SPELLS)).forEach(function (cid, i) {
      if (D.CARDS[cid]) cards.push({ uid: 'c' + i, cid: cid });
    });
    var cardLevels = {};
    Object.keys(save.cards || {}).forEach(function (id) { cardLevels[id] = (save.cards[id] && save.cards[id].lv) || 1; });
    var duel = {
      encounterId: encounterId, kind: enc.kind, seed: seed, rng: rng,
      turn: 1, actorIndex: 0, ap: AP_PER_TURN, maxAp: AP_PER_TURN, phase: 'player',
      heroes: heroes, enemies: enemies,
      deck: shuffle(cards, rng), hand: [], discard: [],
      cardLevels: cardLevels,
      combo: {}, usedMove: false, usedStomp: false,
      stomps: 0, noDowned: true, bossPhase: 1, banner: null,
      events: [], uidSeq: 100
    };
    drawCards(duel, 3);
    return duel;
  }
  function drawOne(duel) {
    if (duel.hand.length >= MAX_HAND) return null;
    if (!duel.deck.length) {
      if (!duel.discard.length) return null;
      duel.deck = shuffle(duel.discard, duel.rng);
      duel.discard = [];
    }
    var c = duel.deck.shift();
    if (!c) return null;
    duel.hand.push(c);
    return c;
  }
  function drawCards(duel, n) {
    var drawn = [];
    for (var i = 0; i < n; i++) {
      var c = drawOne(duel);
      if (!c) break;
      drawn.push(c);
    }
    return drawn;
  }
  function currentHero(duel) {
    for (var i = 0; i < duel.heroes.length; i++) {
      var h = duel.heroes[(duel.actorIndex + i) % duel.heroes.length];
      if (alive(h)) return h;
    }
    return null;
  }
  function checkEnd(duel) {
    if (duel.phase !== 'player') return duel.phase;
    var enemyLeft = duel.enemies.some(function (e) { return alive(e); });
    var leader = duel.heroes[0];
    if (!enemyLeft) { duel.phase = 'won'; return 'won'; }
    if (!leader || !alive(leader)) { duel.phase = 'lost'; return 'lost'; }
    return 'player';
  }
  function damageEnemy(duel, enemy, amount) {
    var res = applyDamage(enemy, amount);
    if (res.dead) duel.events.push({ type: 'down', target: enemy.uid });
    if (enemy.boss && duel.bossPhase === 1 && enemy.alive && enemy.hp <= enemy.maxHp * 0.6) {
      duel.bossPhase = 2;
      duel.banner = '布丁王 · 融化！';
      duel.events.push({ type: 'phase', text: duel.banner });
    }
    return res;
  }
  function hurtHero(duel, hero, amount) {
    var res = applyDamage(hero, amount);
    if (!alive(hero)) { hero.down = true; if (duel) duel.noDowned = false; }
    return res;
  }
  function hitEnemy(duel, hero, enemy, def, power, extra) {
    extra = extra || {};
    var crit = duel.rng() < critChance(hero.critBonus || 0);
    var count = (duel.combo[enemy.uid] || 0) + 1;
    duel.combo[enemy.uid] = count;
    var mul = (def.mul === undefined ? 1 : def.mul) * power;
    if (def.highBonus && hero.row === 1 && !enemy.immuneHigh) mul *= (1 + def.highBonus);
    if (def.highStomp && hero.row === 1 && !enemy.immuneHigh) mul *= 1.25;
    if (def.lowHpMul && hero.hp < hero.maxHp * 0.3) mul *= def.lowHpMul;
    if (extra.mul) mul *= extra.mul;
    var r = computeDamage({
      atk: hero.atk, def: effDef(enemy), mul: mul, flat: def.flat || 0,
      crit: crit, comboHits: count, stomp: !!extra.stomp
    });
    var res = damageEnemy(duel, enemy, r.dmg);
    duel.events.push({ type: 'hit', source: hero.uid, target: enemy.uid, dmg: r.dmg, crit: crit, combo: count, stomp: !!extra.stomp, absorbed: res.absorbed, dead: res.dead });
    if (def.highStomp && hero.row === 1 && !enemy.immuneHigh && enemy.alive) enemy.stunNext = true;
    if (enemy.alive && def.push) enemy.col = Math.min(COLS - 1, enemy.col + def.push);
    if (enemy.alive && def.defDown) {
      enemy.defMod = (enemy.defMod || 0) - def.defDown;
      enemy.defModTurns = Math.max(enemy.defModTurns || 0, def.defDownTurns || 2);
    }
    if (enemy.alive && enemy.bounce) {
      var nc = enemy.col < COLS - 1 ? enemy.col + 1 : enemy.col - 1;
      enemy.col = nc;
      duel.events.push({ type: 'bounce', target: enemy.uid, col: nc });
    }
    return r;
  }
  function playCard(duel, handIndex, targetUid) {
    if (duel.phase !== 'player') return false;
    var hero = currentHero(duel);
    if (!hero) return false;
    var card = duel.hand[handIndex];
    if (!card) return false;
    var def = D.CARDS[card.cid];
    if (!def) return false;
    if (def.hero && def.hero !== hero.defId) return false;
    if (def.cost > duel.ap) return false;
    var needTarget = (def.kind === 'attack' && !def.all) || def.kind === 'trap';
    var target = null;
    if (needTarget) {
      target = duel.enemies.filter(function (e) { return alive(e) && e.uid === targetUid; })[0];
      if (!target) return false;
      if (def.range && Math.abs(target.col - hero.col) > def.range) return false;
    }
    duel.ap -= def.cost;
    duel.hand.splice(handIndex, 1);
    duel.discard.push(card);
    var power = cardPower(duel.cardLevels[card.cid] || 1);
    duel.events.push({ type: 'card', cid: card.cid, source: hero.uid, target: target ? target.uid : null });
    if (def.kind === 'attack') {
      var targets;
      if (def.all) targets = duel.enemies.filter(function (e) { return alive(e) && (!def.range || Math.abs(e.col - hero.col) <= def.range); });
      else targets = [target];
      for (var ti = 0; ti < targets.length; ti++) {
        var t = targets[ti];
        if (!t || !alive(t)) continue;
        for (var h = 0; h < (def.hits || 1); h++) {
          if (!alive(t)) break;
          hitEnemy(duel, hero, t, def, power, {});
          if (checkEnd(duel) !== 'player') break;
        }
        if (duel.phase !== 'player') break;
      }
      if (def.selfLoss) {
        hurtHero(duel, hero, def.selfLoss);
        duel.events.push({ type: 'heroHit', target: hero.uid, hpLost: def.selfLoss, absorbed: 0, dead: !alive(hero) });
        checkEnd(duel);
      }
    } else if (def.kind === 'shieldAll') {
      var amt = Math.round(def.amount * power);
      duel.heroes.forEach(function (h) { if (alive(h)) h.shield = Math.min(MAX_SHIELD, h.shield + amt); });
    } else if (def.kind === 'shieldSelf') {
      hero.shield = Math.min(MAX_SHIELD, hero.shield + Math.round(def.amount * power));
    } else if (def.kind === 'healSelf') {
      hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(def.amount * power));
    } else if (def.kind === 'healAll') {
      var ha = Math.round(def.amount * power);
      duel.heroes.forEach(function (h) { if (alive(h)) h.hp = Math.min(h.maxHp, h.hp + ha); });
    } else if (def.kind === 'draw') {
      drawCards(duel, def.draw || 1);
    } else if (def.kind === 'ap') {
      duel.ap += (def.ap || 1);
    } else if (def.kind === 'trap') {
      target.pendingDmg = (target.pendingDmg || 0) + Math.round(def.amount * power);
      duel.events.push({ type: 'trap', target: target.uid });
    }
    return true;
  }
  function moveHero(duel, delta) {
    if (duel.phase !== 'player') return false;
    if (duel.usedMove) return false;
    if (duel.ap < 1) return false;
    var hero = currentHero(duel);
    if (!hero) return false;
    var step = Math.max(-2, Math.min(2, Math.round(delta || 0)));
    if (!step) return false;
    var nc = Math.max(0, Math.min(COLS - 1, hero.col + step));
    if (nc === hero.col) return false;
    if (duel.enemies.some(function (e) { return alive(e) && e.col === nc && e.row === hero.row; })) return false;
    hero.col = nc;
    if (hero.row === 0 && HIGH_COLS.indexOf(nc) >= 0) hero.row = 1;
    else if (hero.row === 1 && HIGH_COLS.indexOf(nc) < 0) hero.row = 0;
    duel.ap -= 1;
    duel.usedMove = true;
    duel.events.push({ type: 'move', source: hero.uid, col: nc, row: hero.row });
    return true;
  }
  function stomp(duel, targetUid) {
    if (duel.phase !== 'player') return false;
    if (duel.usedStomp) return false;
    if (duel.ap < 1) return false;
    var hero = currentHero(duel);
    if (!hero || hero.row !== 1) return false;
    var t = duel.enemies.filter(function (e) { return alive(e) && e.uid === targetUid; })[0];
    if (!t || t.row !== 0) return false;
    if (Math.abs(t.col - hero.col) > 1) return false;
    duel.ap -= 1;
    duel.usedStomp = true;
    duel.stomps += 1;
    var crit = duel.rng() < critChance(hero.critBonus || 0);
    var count = (duel.combo[t.uid] || 0) + 1;
    duel.combo[t.uid] = count;
    var r = computeDamage({ atk: hero.atk, def: effDef(t), mul: 1, crit: crit, comboHits: count, stomp: !t.immuneHigh });
    var res = damageEnemy(duel, t, r.dmg);
    duel.events.push({ type: 'hit', source: hero.uid, target: t.uid, dmg: r.dmg, crit: crit, stomp: true, absorbed: res.absorbed, dead: res.dead });
    if (t.alive) t.stunNext = true;
    hero.col = t.col;
    hero.row = 0;
    duel.events.push({ type: 'move', source: hero.uid, col: hero.col, row: hero.row });
    if (t.reflect) {
      hurtHero(duel, hero, t.reflect);
      duel.events.push({ type: 'heroHit', target: hero.uid, hpLost: t.reflect, absorbed: 0, dead: !alive(hero) });
    }
    checkEnd(duel);
    return true;
  }
  function pickEnemyTarget(duel, e) {
    var hs = duel.heroes.filter(alive);
    if (!hs.length) return null;
    var pick = null;
    if (e.targetTail) {
      pick = hs.reduce(function (a, b) { return b.col > a.col ? b : a; }, hs[0]);
    } else {
      var best = Infinity;
      hs.forEach(function (h) {
        var d = Math.abs(h.col - e.col);
        if (d < best) { best = d; pick = h; }
      });
    }
    if (pick && Math.abs(pick.col - e.col) > e.range) return null;
    return pick;
  }
  function summonMinion(duel) {
    var minions = duel.enemies.filter(function (e) { return e.minion && alive(e); });
    if (minions.length >= 3) return;
    var used = {};
    duel.enemies.forEach(function (e) { if (alive(e)) used[e.col + ':' + e.row] = true; });
    var spots = [7, 10, 5, 6, 8, 4];
    var spot = null;
    for (var i = 0; i < spots.length; i++) {
      if (!used[spots[i] + ':0']) { spot = spots[i]; break; }
    }
    if (spot === null) return;
    var m = makeEnemy('mini', spot, 0, duel.uidSeq++, true);
    duel.enemies.push(m);
    duel.events.push({ type: 'summon', target: m.uid, col: spot });
  }
  function enemyPhase(duel) {
    var list = duel.enemies.filter(alive).slice().sort(function (a, b) {
      return a.col - b.col || (a.uid < b.uid ? -1 : 1);
    });
    for (var i = 0; i < list.length; i++) {
      if (duel.phase !== 'player') break;
      var e = list[i];
      if (!alive(e)) continue;
      if (e.stunNext) {
        e.stunNext = false;
        duel.events.push({ type: 'skip', target: e.uid });
        continue;
      }
      if (e.boss && duel.bossPhase === 1 && duel.turn % 2 === 0) summonMinion(duel);
      if (e.shieldEvery && duel.turn % e.shieldEvery === 0) {
        e.shield += e.shieldAmount;
        duel.events.push({ type: 'shield', target: e.uid, amount: e.shieldAmount });
      }
      var target = pickEnemyTarget(duel, e);
      if (target) {
        var dmg = Math.max(1, e.atk - Math.round(effDef(target) * 0.5));
        hurtHero(duel, target, dmg);
        duel.events.push({ type: 'enemyHit', source: e.uid, target: target.uid, dmg: dmg, dead: !alive(target) });
        checkEnd(duel);
      }
    }
    if (duel.phase !== 'player') return;
    if (duel.bossPhase === 2) {
      var boss = duel.enemies.filter(function (e) { return e.boss && alive(e); })[0];
      duel.events.push({ type: 'melt' });
      duel.heroes.forEach(function (h) { if (alive(h)) hurtHero(duel, h, 5); });
      checkEnd(duel);
      if (duel.phase !== 'player') return;
      if (boss) {
        boss.hp = Math.min(boss.maxHp, boss.hp + 12);
        duel.events.push({ type: 'heal', target: boss.uid, amount: 12 });
      }
    }
  }
  function nextTurn(duel) {
    duel.turn++;
    duel.enemies.forEach(function (e) {
      if (e.defModTurns > 0) {
        e.defModTurns--;
        if (e.defModTurns === 0) e.defMod = 0;
      }
    });
    var trapped = duel.enemies.filter(function (e) { return alive(e) && e.pendingDmg > 0; });
    for (var i = 0; i < trapped.length; i++) {
      var t = trapped[i];
      var amt = t.pendingDmg;
      t.pendingDmg = 0;
      var res = damageEnemy(duel, t, amt);
      duel.events.push({ type: 'trapHit', target: t.uid, dmg: amt, dead: res.dead });
      if (checkEnd(duel) !== 'player') return;
    }
    duel.actorIndex = (duel.actorIndex + 1) % duel.heroes.length;
    if (!currentHero(duel)) { checkEnd(duel); return; }
    duel.ap = AP_PER_TURN;
    duel.usedMove = false;
    duel.usedStomp = false;
    duel.combo = {};
    drawCards(duel, 1);
    checkEnd(duel);
  }
  function endTurn(duel) {
    if (duel.phase !== 'player') return;
    enemyPhase(duel);
    if (duel.phase !== 'player') return;
    nextTurn(duel);
  }
  function zoneStars(duel) {
    var noDown = !!duel.noDowned;
    var stomp2 = duel.stomps >= 2;
    return { stars: 1 + (noDown ? 1 : 0) + (stomp2 ? 1 : 0), cleared: true, noDown: noDown, stomp2: stomp2, stomps: duel.stomps };
  }
  function aiTarget(duel, hero, def) {
    var cands = duel.enemies.filter(function (e) {
      return alive(e) && (!def.range || Math.abs(e.col - hero.col) <= def.range);
    });
    if (!cands.length) return null;
    cands.sort(function (a, b) { return a.hp - b.hp || Math.abs(a.col - hero.col) - Math.abs(b.col - hero.col); });
    return cands[0];
  }
  function aiTurn(duel) {
    if (duel.phase !== 'player') return;
    var guard = 0;
    while (duel.phase === 'player' && guard++ < 24) {
      var hero = currentHero(duel);
      if (!hero) break;
      var played = false;
      for (var i = 0; i < duel.hand.length; i++) {
        var card = duel.hand[i];
        var def = D.CARDS[card.cid];
        if (!def || def.cost > duel.ap) continue;
        if (def.hero && def.hero !== hero.defId) continue;
        var needTarget = (def.kind === 'attack' && !def.all) || def.kind === 'trap';
        var target = needTarget ? aiTarget(duel, hero, def) : null;
        if (needTarget && !target) continue;
        if (def.all && !duel.enemies.some(function (e) {
          return alive(e) && (!def.range || Math.abs(e.col - hero.col) <= def.range);
        })) continue;
        if (playCard(duel, i, target ? target.uid : null)) { played = true; break; }
      }
      if (played) continue;
      if (duel.phase !== 'player') break;
      if (!duel.usedStomp && duel.ap >= 1 && hero.row === 1) {
        var st = duel.enemies.filter(function (e) {
          return alive(e) && e.row === 0 && Math.abs(e.col - hero.col) <= 1;
        })[0];
        if (st && stomp(duel, st.uid)) continue;
      }
      if (!duel.usedMove && duel.ap >= 1) {
        var near = null, best = Infinity;
        duel.enemies.forEach(function (e) {
          if (!alive(e)) return;
          var d = Math.abs(e.col - hero.col);
          if (d < best) { best = d; near = e; }
        });
        if (near) {
          var diff = near.col - hero.col;
          if (diff !== 0) {
            var delta = Math.abs(diff) > 2 ? (diff > 0 ? 2 : -2) : diff;
            if (moveHero(duel, delta)) continue;
          }
        }
      }
      break;
    }
    if (duel.phase === 'player') endTurn(duel);
  }
  function snapshot(duel) {
    return {
      phase: duel.phase, turn: duel.turn, actorIndex: duel.actorIndex, ap: duel.ap,
      heroes: duel.heroes.map(function (h) { return { id: h.defId, hp: h.hp, shield: h.shield, col: h.col, row: h.row, alive: h.alive }; }),
      enemies: duel.enemies.map(function (e) { return { id: e.defId, hp: e.hp, shield: e.shield, col: e.col, row: e.row, alive: e.alive }; }),
      hand: duel.hand.map(function (c) { return c.cid; }),
      deck: duel.deck.map(function (c) { return c.cid; }),
      discard: duel.discard.map(function (c) { return c.cid; }),
      stomps: duel.stomps, bossPhase: duel.bossPhase
    };
  }

  return {
    VERSION: VERSION, KEY: KEY, PREFS_KEY: PREFS_KEY, MAX_LEVEL: MAX_LEVEL,
    MAX_HAND: MAX_HAND, MAX_SHIELD: MAX_SHIELD, AP_PER_TURN: AP_PER_TURN,
    COLS: COLS, HIGH_COLS: HIGH_COLS, MAP_COLS: MAP_COLS, TILE: TILE,
    makeRng: makeRng, hashStr: hashStr, shuffle: shuffle,
    comboMultiplier: comboMultiplier, stompMultiplier: stompMultiplier,
    critChance: critChance, critMultiplier: critMultiplier, computeDamage: computeDamage,
    applyDamage: applyDamage, heroStats: heroStats, expToNext: expToNext,
    cardUpgradeCost: cardUpgradeCost, cardPower: cardPower,
    defaultSave: defaultSave, mergeSave: mergeSave, loadSave: loadSave, writeSave: writeSave,
    isWritePending: function () { return pendingWrite; },
    defaultPrefs: defaultPrefs, loadPrefs: loadPrefs, writePrefs: writePrefs,
    addExp: addExp, hasCard: hasCard, dropPool: dropPool, grantCard: grantCard,
    upgradeCard: upgradeCard, setDeck: setDeck, refillHp: refillHp,
    applyEncounterReward: applyEncounterReward, applyZoneClear: applyZoneClear, finishZoneClear: finishZoneClear,
    buildMap: buildMap, createRun: createRun, pitDamage: pitDamage,
    createDuel: createDuel, drawCards: drawCards, currentHero: currentHero,
    checkEnd: checkEnd, effDef: effDef, damageEnemy: damageEnemy,
    playCard: playCard, moveHero: moveHero, stomp: stomp, endTurn: endTurn,
    zoneStars: zoneStars, aiTurn: aiTurn, snapshot: snapshot, alive: alive
  };
});
