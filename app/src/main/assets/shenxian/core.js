/* 《神仙打架》核心逻辑（无 DOM）：随机 / 存档 / 抽卡保底 / 队伍 / 战斗结算
 * UMD：浏览器挂 window.SXCore，Node 可 require('./core.js')
 * 战斗为一套纯函数模拟：runBattle 产出事件流，界面只做回放（可跳过、可 2x）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./data.js'));
  else root.SXCore = factory(root.SXData);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (D) {
  'use strict';

  // ---------------------------------------------------------------- 随机
  // 可复现 PRNG（mulberry32）：同 seed + 同序号 → 同结果
  function hashSeed(v) {
    if (typeof v === 'number' && isFinite(v)) return v >>> 0;
    var s = String(v), h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function mixSeed(seed, index) {
    var a = hashSeed(seed);
    var b = (Math.imul((index >>> 0) + 1, 2654435761) ^ 0x9e3779b9) >>> 0;
    return (a ^ b) >>> 0;
  }

  function createRng(seed) {
    var a = hashSeed(seed);
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
      t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) >>> 0;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------------------------------------------------------------- 存档
  function newSave(seed) {
    var s = hashSeed(seed === undefined || seed === null ? 1 : seed);
    if (!s) s = 1;
    return {
      v: 1,
      seed: s,
      gems: 6000,
      coins: 60000,
      cards: {},          // id -> { n: 拥有次数, frag: 碎片数 }
      sinceUR: 0,         // 距上次 UR 的抽数（保底计数）
      pulls: 0,           // 累计抽数（同时用于派生随机序号）
      stageCleared: 0,    // 已通关的关卡数（0 = 一关未过）
      battles: 0,
      team: { front: [null, null, null], back: [null, null, null] }
    };
  }

  function toInt(v, min, max, def) {
    var n = typeof v === 'number' ? v : parseInt(v, 10);
    if (!isFinite(n)) return def;
    n = Math.floor(n);
    if (n < min) return min;
    if (max !== undefined && n > max) return max;
    return n;
  }

  // 读档容错：任何脏数据都尽量修好，修不好就回落默认值，永不抛错
  function sanitizeSave(raw) {
    var s = newSave(1);
    if (!raw || typeof raw !== 'object') return s;
    s.seed = toInt(raw.seed, 1, 0xffffffff, 1) || 1;
    s.gems = toInt(raw.gems, 0, 99999999, 6000);
    s.coins = toInt(raw.coins, 0, 999999999, 60000);
    s.sinceUR = toInt(raw.sinceUR, 0, D.PITY.urCount - 1, 0);
    s.pulls = toInt(raw.pulls, 0, 99999999, 0);
    s.stageCleared = toInt(raw.stageCleared, 0, D.STAGES.length, 0);
    s.battles = toInt(raw.battles, 0, 99999999, 0);

    var src = raw.cards && typeof raw.cards === 'object' ? raw.cards : {};
    var ids = Object.keys(src);
    for (var i = 0; i < ids.length; i++) {
      if (!D.card(ids[i])) continue;
      var rec = src[ids[i]] || {};
      var n = toInt(rec.n, 0, 999999, 0);
      if (n <= 0) continue;
      s.cards[ids[i]] = { n: n, frag: toInt(rec.frag, 0, 999999, 0) };
    }

    // 队伍：去重、去掉没拥有的、越界归零
    var taken = {};
    var rows = ['front', 'back'];
    for (var r = 0; r < rows.length; r++) {
      var row = raw.team && raw.team[rows[r]] ? raw.team[rows[r]] : [];
      for (var k = 0; k < 3; k++) {
        var id = row[k];
        if (!id || !s.cards[id] || taken[id]) continue;
        taken[id] = 1;
        s.team[rows[r]][k] = id;
      }
    }
    return s;
  }

  function ownedIds(save) {
    var out = [];
    for (var id in save.cards) {
      if (Object.prototype.hasOwnProperty.call(save.cards, id) && save.cards[id].n > 0 && D.card(id)) out.push(id);
    }
    return out;
  }

  function ownedCount(save) { return ownedIds(save).length; }

  function fragTotal(save) {
    var t = 0;
    for (var id in save.cards) {
      if (Object.prototype.hasOwnProperty.call(save.cards, id)) t += save.cards[id].frag || 0;
    }
    return t;
  }

  // ---------------------------------------------------------------- 抽卡
  var T_UR = D.RATE.UR;
  var T_SSR = D.RATE.UR + D.RATE.SSR;
  var T_SR = T_SSR + D.RATE.SR;

  function drawRarity(rng, force) {
    if (force === 'UR') return 'UR';
    if (force === 'SSR+') return rng() < 0.12 ? 'UR' : 'SSR';
    var r = rng();
    if (r < T_UR) return 'UR';
    if (r < T_SSR) return 'SSR';
    if (r < T_SR) return 'SR';
    return 'R';
  }

  // 单抽：mutate save（cards / sinceUR / pulls），返回本次结果
  function pullOne(save, force) {
    var rng = createRng(mixSeed(save.seed, save.pulls));
    save.pulls = (save.pulls + 1) >>> 0;
    if (save.sinceUR >= D.PITY.urCount - 1) force = 'UR';   // 50 抽保底 UR

    var rarity = drawRarity(rng, force);
    var pool = D.byRarity(rarity);
    var idx = Math.floor(rng() * pool.length);
    if (idx >= pool.length) idx = pool.length - 1;
    var card = pool[idx];

    var rec = save.cards[card.id];
    var isNew = !rec || rec.n <= 0;
    var frag = 0;
    if (isNew) {
      save.cards[card.id] = { n: 1, frag: rec ? (rec.frag || 0) : 0 };
    } else {
      frag = D.RARITY[rarity].frag;
      rec.n += 1;
      rec.frag = (rec.frag || 0) + frag;
    }
    save.sinceUR = rarity === 'UR' ? 0 : Math.min(save.sinceUR + 1, D.PITY.urCount - 1);

    return { card: card, rarity: rarity, isNew: isNew, frag: frag };
  }

  // count = 1 或 10；十连保底至少 1 张 SSR↑（前 9 抽没出则第 10 抽强制）
  function gacha(save, count) {
    var out = [];
    var ssrPlus = false;
    for (var i = 0; i < count; i++) {
      var force = null;
      if (save.sinceUR >= D.PITY.urCount - 1) force = 'UR';
      else if (count >= D.PITY.tenEnsureSSR && i === count - 1 && !ssrPlus) force = 'SSR+';
      var res = pullOne(save, force);
      if (res.rarity === 'SSR' || res.rarity === 'UR') ssrPlus = true;
      out.push(res);
    }
    return out;
  }

  // ---------------------------------------------------------------- 队伍
  function cardPower(c) {
    return Math.round((c.hp || 0) / 5 + (c.atk || 0) * 2);
  }

  function teamPower(team) {
    var total = 0, rows = ['front', 'back'];
    for (var r = 0; r < rows.length; r++) {
      for (var i = 0; i < 3; i++) {
        var c = D.card(team[rows[r]][i]);
        if (c) total += cardPower(c);
      }
    }
    return total;
  }

  function teamSize(team) {
    var n = 0, rows = ['front', 'back'];
    for (var r = 0; r < rows.length; r++) {
      for (var i = 0; i < 3; i++) if (team[rows[r]][i]) n++;
    }
    return n;
  }

  function findSlot(team, id) {
    var rows = ['front', 'back'];
    for (var r = 0; r < rows.length; r++) {
      for (var i = 0; i < 3; i++) if (team[rows[r]][i] === id) return { pos: rows[r], index: i };
    }
    return null;
  }

  // 上阵/换位：若该卡已在别的格子 → 自动换位；目标格子有人 → 被换下
  function assignSlot(team, id, pos, index) {
    var prev = findSlot(team, id);
    var occupied = team[pos][index] || null;
    team[pos][index] = id;
    if (prev) team[prev.pos][prev.index] = occupied;
    return team;
  }

  function clearSlot(team, pos, index) {
    team[pos][index] = null;
    return team;
  }

  // 一键最强：按战力取前 6，按卡牌 pos 尽量落位，空位补齐
  function autoTeam(save) {
    var ids = ownedIds(save).sort(function (a, b) {
      return cardPower(D.card(b)) - cardPower(D.card(a));
    });
    var picked = ids.slice(0, 6);
    var front = [], back = [];
    for (var i = 0; i < picked.length; i++) {
      var c = D.card(picked[i]);
      if (c.pos === 'front' && front.length < 3) front.push(c.id);
      else if (back.length < 3) back.push(c.id);
      else if (front.length < 3) front.push(c.id);
    }
    while (front.length < 3) front.push(null);
    while (back.length < 3) back.push(null);
    return { front: front, back: back };
  }

  // ---------------------------------------------------------------- 战斗
  var RAGE_GAIN = 40;   // 每次行动获得的怒气
  var RAGE_FULL = 100;  // 满 100 放技能（+40 × 3 次行动 = 第 3 次行动放技能）

  function allyUnits(team) {
    var out = [];
    var rows = ['front', 'back'];
    for (var r = 0; r < rows.length; r++) {
      var pos = rows[r];
      for (var i = 0; i < 3; i++) {
        var c = D.card(team[pos][i]);
        if (!c) continue;
        out.push({
          uid: (pos === 'front' ? 'f' : 'b') + i,
          cardId: c.id, name: c.name, side: 'ally', pos: pos, slot: i,
          hp: c.hp, maxHp: c.hp, atk: c.atk, baseAtk: c.atk, rage: 0, alive: true,
          mods: [], art: c.art, rarity: c.rarity, skill: c.effects, skillName: c.skillName, boss: false
        });
      }
    }
    return out;
  }

  function enemyUnits(stage) {
    var out = [], counters = { front: 0, back: 0 };
    for (var i = 0; i < stage.enemies.length; i++) {
      var e = stage.enemies[i];
      var pos = e.pos === 'back' ? 'back' : 'front';
      out.push({
        uid: 'e' + i, cardId: null, name: e.name, side: 'enemy', pos: pos, slot: counters[pos]++,
        hp: e.hp, maxHp: e.hp, atk: e.atk, baseAtk: e.atk, rage: 0, alive: true,
        mods: [], art: e.art, rarity: 'R', skill: null, skillName: '', boss: !!e.boss
      });
    }
    return out;
  }

  function cloneUnit(u) {
    return {
      uid: u.uid, cardId: u.cardId, name: u.name, side: u.side, pos: u.pos, slot: u.slot,
      hp: u.hp, maxHp: u.maxHp, atk: u.atk, baseAtk: u.baseAtk, rage: 0, alive: true,
      mods: [], art: u.art, rarity: u.rarity, skill: u.skill, skillName: u.skillName, boss: !!u.boss
    };
  }

  function snapUnit(u) {
    return {
      uid: u.uid, name: u.name, side: u.side, pos: u.pos, slot: u.slot,
      hp: u.hp, maxHp: u.maxHp, atk: u.atk, art: u.art, rarity: u.rarity, boss: !!u.boss
    };
  }

  function atkOf(u) {
    var bonus = 0;
    for (var i = 0; i < u.mods.length; i++) if (u.mods[i].k === 'atk') bonus += u.mods[i].pct;
    return u.baseAtk * (1 + bonus);
  }

  function shieldOf(u) {
    var keep = 1;
    for (var i = 0; i < u.mods.length; i++) {
      if (u.mods[i].k === 'shield') keep *= (1 - u.mods[i].pct);
    }
    if (keep < 0.1) keep = 0.1;
    return 1 - keep;   // 总减伤比例
  }

  function firstAlive(list, pos) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].alive && list[i].pos === pos) return list[i];
    }
    return null;
  }

  // 最靠前的活人：先前排后后排
  function pickFront(list) {
    return firstAlive(list, 'front') || firstAlive(list, 'back');
  }

  function aliveList(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) if (list[i].alive) out.push(list[i]);
    return out;
  }

  function topAtkOf(list) {
    var best = null, bv = -1;
    for (var i = 0; i < list.length; i++) {
      if (!list[i].alive) continue;
      var v = atkOf(list[i]);
      if (v > bv) { bv = v; best = list[i]; }
    }
    return best;
  }

  function lowestAlly(list) {
    var best = null, bv = 2;
    for (var i = 0; i < list.length; i++) {
      var u = list[i];
      if (!u.alive) continue;
      var ratio = u.maxHp > 0 ? u.hp / u.maxHp : 0;
      if (ratio < bv) { bv = ratio; best = u; }
    }
    return best;
  }

  function hpSum(list) {
    var hp = 0, max = 0;
    for (var i = 0; i < list.length; i++) {
      hp += list[i].hp;
      max += list[i].maxHp;
    }
    return max > 0 ? hp / max : 0;
  }

  function runBattle(opts) {
    var allies = (opts.allies || []).map(cloneUnit);
    var enemies = (opts.enemies || []).map(cloneUnit);
    var start = { allies: allies.map(snapUnit), enemies: enemies.map(snapUnit) };
    var rng = createRng(opts.seed === undefined ? 1 : opts.seed);
    var maxRounds = opts.maxRounds || 30;
    var events = [];
    var rounds = 0;
    var result = null;

    function emit(ev) { events.push(ev); }

    function outcome() {
      var a = false, e = false, i;
      for (i = 0; i < allies.length; i++) if (allies[i].alive) { a = true; break; }
      for (i = 0; i < enemies.length; i++) if (enemies[i].alive) { e = true; break; }
      if (a && e) return null;
      return e ? 'lose' : 'win';
    }

    function heal(src, target, amount, isDrain) {
      if (!target || !target.alive || target.hp >= target.maxHp) return;
      var amt = Math.round(amount);
      if (!isFinite(amt) || amt < 1) amt = 1;
      var before = target.hp;
      target.hp = Math.min(target.maxHp, target.hp + amt);
      if (target.hp > before) {
        emit({ t: 'heal', uid: src.uid, target: target.uid, amount: target.hp - before, hp: target.hp, maxHp: target.maxHp, drain: !!isDrain });
      }
    }

    // 一次伤害结算：返回实际伤害
    function strike(attacker, target, mult, drain) {
      if (!target || !target.alive) return 0;
      var roll = 0.92 + rng() * 0.16;
      var crit = rng() < 0.15;
      var raw = atkOf(attacker) * mult * roll;
      if (crit) raw *= 1.5;
      var dmg = Math.round(raw * (1 - shieldOf(target)));
      if (!isFinite(dmg) || dmg < 1) dmg = 1;
      target.hp = Math.max(0, target.hp - dmg);
      var dead = target.hp <= 0;
      emit({ t: 'hit', uid: attacker.uid, target: target.uid, dmg: dmg, crit: crit, hp: target.hp, maxHp: target.maxHp, kill: dead });
      if (dead) { target.alive = false; emit({ t: 'death', uid: target.uid }); }
      if (drain > 0 && attacker.alive) heal(attacker, attacker, dmg * drain, true);
      return dmg;
    }

    function pickTargets(ef, foes) {
      var alive = aliveList(foes);
      if (!alive.length) return [];
      var i, k;
      if (ef.t === 'all') return alive;
      if (ef.t === 'allFront') {
        var f = [];
        for (i = 0; i < alive.length; i++) if (alive[i].pos === 'front') f.push(alive[i]);
        return f.length ? f : alive.slice();
      }
      if (ef.t === 'backAll') {
        var b = [];
        for (i = 0; i < alive.length; i++) if (alive[i].pos === 'back') b.push(alive[i]);
        return b.length ? b : alive.slice();
      }
      if (ef.t === 'rand') {
        var pool = alive.slice();
        for (i = pool.length - 1; i > 0; i--) {
          var j = Math.floor(rng() * (i + 1));
          var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
        }
        var n = ef.n || 3;
        return pool.slice(0, Math.min(n, pool.length));
      }
      var one = (ef.t === 'topAtk') ? topAtkOf(foes) : pickFront(foes);
      return one ? [one] : [];
    }

    function addMod(src, target, mod, pct) {
      if (!target || !target.alive) return;
      target.mods.push({ k: mod.k, pct: mod.pct, turns: mod.turns });
      emit({ t: 'buff', uid: src.uid, target: target.uid, kind: mod.k, pct: pct, turns: mod.turns });
    }

    function applySkill(u, mates, foes) {
      var i, j;
      for (i = 0; i < u.skill.length; i++) {
        var ef = u.skill[i];
        if (ef.k === 'dmg') {
          var hits = ef.hits || 1;
          if (ef.t === 'front' || ef.t === 'topAtk') {
            var total = 0;
            for (j = 0; j < hits; j++) {
              var one = ef.t === 'front' ? pickFront(foes) : topAtkOf(foes);
              if (!one) break;
              total += strike(u, one, ef.m, 0);
            }
            if (ef.drain && total > 0) heal(u, u, total * ef.drain, true);
          } else {
            var list = pickTargets(ef, foes);
            var sum = 0;
            for (j = 0; j < list.length; j++) sum += strike(u, list[j], ef.m, 0);
            if (ef.drain && sum > 0) heal(u, u, sum * ef.drain, true);
          }
        } else if (ef.k === 'heal') {
          if (ef.t === 'self') {
            heal(u, u, u.maxHp * ef.pct, false);
          } else if (ef.t === 'allAllies') {
            var all = aliveList(mates);
            for (j = 0; j < all.length; j++) heal(u, all[j], all[j].maxHp * ef.pct, false);
          } else {
            var low = lowestAlly(mates);
            if (low) heal(u, low, low.maxHp * ef.pct, false);
          }
        } else if (ef.k === 'shield') {
          var group = ef.t === 'self' ? [u] : aliveList(mates);
          for (j = 0; j < group.length; j++) addMod(u, group[j], { k: 'shield', pct: ef.pct, turns: ef.turns || 2 }, ef.pct);
        } else if (ef.k === 'atkUp') {
          var tg = ef.t === 'topAtkAlly' ? topAtkOf(mates) : u;
          addMod(u, tg, { k: 'atk', pct: ef.pct, turns: ef.turns || 2 }, ef.pct);
        }
      }
    }

    function act(u) {
      var foes = u.side === 'ally' ? enemies : allies;
      var mates = u.side === 'ally' ? allies : enemies;
      var hasSkill = !!(u.skill && u.skill.length);
      // 怒气：每次行动先 +40（3 次行动 = 120 ≥ 100），满 100 时这一击改为放技能并清零
      // → 每个单位第 3 次行动必放技能（跨回合累计，死亡即失效）
      u.rage = Math.min(200, u.rage + RAGE_GAIN);
      var use = hasSkill && u.rage >= RAGE_FULL;
      if (use) { u.rage = 0; emit({ t: 'skill', uid: u.uid, name: u.skillName }); }
      emit({ t: 'act', uid: u.uid, skill: use });
      if (use) applySkill(u, mates, foes);
      else {
        var tgt = pickFront(foes);
        if (tgt) strike(u, tgt, 1.0, 0);
      }
      emit({ t: 'actEnd', uid: u.uid });
    }

    function tickMods(list) {
      for (var i = 0; i < list.length; i++) {
        var u = list[i];
        if (!u.alive || !u.mods.length) continue;
        var keep = [];
        for (var k = 0; k < u.mods.length; k++) {
          u.mods[k].turns -= 1;
          if (u.mods[k].turns > 0) keep.push(u.mods[k]);
        }
        u.mods = keep;
      }
    }

    while (!result && rounds < maxRounds) {
      rounds++;
      emit({ t: 'round', n: rounds });
      var order = [];
      var i;
      for (i = 0; i < allies.length; i++) if (allies[i].pos === 'front') order.push(allies[i]);
      for (i = 0; i < allies.length; i++) if (allies[i].pos === 'back') order.push(allies[i]);
      for (i = 0; i < enemies.length; i++) if (enemies[i].pos === 'front') order.push(enemies[i]);
      for (i = 0; i < enemies.length; i++) if (enemies[i].pos === 'back') order.push(enemies[i]);
      for (i = 0; i < order.length; i++) {
        if (!order[i].alive) continue;
        act(order[i]);
        result = outcome();
        if (result) break;
      }
      if (result) break;
      tickMods(allies);
      tickMods(enemies);
    }

    if (!result) {
      // 30 回合未分胜负 → 比剩余血量百分比
      result = hpSum(allies) > hpSum(enemies) ? 'win' : 'lose';
    }
    emit({ t: 'end', result: result, rounds: rounds });

    return {
      result: result,
      rounds: rounds,
      events: events,
      start: start,
      left: { ally: hpSum(allies), enemy: hpSum(enemies) }
    };
  }

  // ---------------------------------------------------------------- 关卡奖励
  function grantFrag(save, n) {
    var ids = ownedIds(save);
    if (!ids.length || n <= 0) return [];
    var rng = createRng(mixSeed(save.seed, save.battles * 31 + save.pulls));
    var got = [];
    for (var i = 0; i < n; i++) {
      var c = D.card(ids[Math.floor(rng() * ids.length)]);
      if (!c) continue;
      save.cards[c.id].frag = (save.cards[c.id].frag || 0) + 1;
      got.push(c.name);
    }
    return got;
  }

  // 必掉随机一张未拥有卡；全收齐了就转成 UR 碎片
  function grantCard(save, seed) {
    var pool = [];
    for (var i = 0; i < D.CARDS.length; i++) {
      if (!save.cards[D.CARDS[i].id]) pool.push(D.CARDS[i]);
    }
    if (!pool.length) {
      var ur = D.byRarity('UR');
      var pick = ur[Math.floor(createRng(seed)() * ur.length) % ur.length];
      save.cards[pick.id].frag = (save.cards[pick.id].frag || 0) + 40;
      return { card: pick, frag: 40, dup: true };
    }
    var rng = createRng(seed);
    var c2 = pool[Math.floor(rng() * pool.length)];
    save.cards[c2.id] = { n: 1, frag: 0 };
    return { card: c2, frag: 0, dup: false };
  }

  return {
    // 随机
    createRng: createRng,
    hashSeed: hashSeed,
    // 存档
    newSave: newSave,
    sanitizeSave: sanitizeSave,
    ownedIds: ownedIds,
    ownedCount: ownedCount,
    fragTotal: fragTotal,
    // 抽卡
    gacha: gacha,
    pullOne: pullOne,
    // 队伍
    cardPower: cardPower,
    teamPower: teamPower,
    teamSize: teamSize,
    findSlot: findSlot,
    assignSlot: assignSlot,
    clearSlot: clearSlot,
    autoTeam: autoTeam,
    // 战斗
    allyUnits: allyUnits,
    enemyUnits: enemyUnits,
    runBattle: runBattle,
    // 奖励
    grantFrag: grantFrag,
    grantCard: grantCard
  };
});
