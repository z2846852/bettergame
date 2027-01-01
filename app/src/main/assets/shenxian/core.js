/* 《神仙打架》核心逻辑（无 DOM）：随机 / 存档 / 抽卡保底 / 队伍 / 成长(等级·升星) / 关卡进度 / 商城 / 战斗结算
 * UMD：浏览器挂 window.SXCore，Node 可 require('./core.js')
 * 战斗为一套纯函数模拟：runBattle 产出事件流，界面只做回放（可跳过、可 2x）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./data.js'));
  else root.SXCore = factory(root.SXData);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (D) {
  'use strict';

  var G = D.GROWTH;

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

  // ---------------------------------------------------------------- 存档 v2
  function newSave(seed) {
    var s = hashSeed(seed === undefined || seed === null ? 1 : seed);
    if (!s) s = 1;
    return {
      v: 2,
      seed: s,
      gems: 6000,
      coins: 60000,
      cards: {},          // id -> { n, lv, star, exp }
      frag: 0,            // 通用碎片池（升星消耗）
      sinceUR: 0,         // 距上次 UR 的抽数（保底计数）
      pulls: 0,           // 累计抽数（同时用于派生随机序号）
      battles: 0,
      team: { front: [null, null, null], back: [null, null, null] },
      progress: {},       // stageId -> { cleared: true, times: n }
      shop: { firstBuy: false, monthly: { startDay: '', lastClaimDay: '', days: 0 }, totalPaid: 0 },
      codexClaims: {}     // 图鉴里程碑领取记录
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

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  // 读档容错 + v1→v2 迁移：脏数据尽量修好，修不好回落默认值，永不抛错
  function sanitizeSave(raw) {
    if (!raw || typeof raw !== 'object') return newSave(1);
    var s = newSave(toInt(raw.seed, 1, 0xffffffff, 1) || 1);

    // 未知字段原样保留
    for (var k in raw) if (has(raw, k) && !has(s, k)) s[k] = raw[k];

    s.v = 2;
    s.gems = toInt(raw.gems, 0, 99999999, 6000);
    s.coins = toInt(raw.coins, 0, 999999999, 60000);
    s.sinceUR = toInt(raw.sinceUR, 0, D.PITY.urCount - 1, 0);
    s.pulls = toInt(raw.pulls, 0, 99999999, 0);
    s.battles = toInt(raw.battles, 0, 99999999, 0);

    // 卡牌：v1 只有 {n, frag}，碎片汇总进通用池；v2 起带 lv/star/exp
    var src = raw.cards && typeof raw.cards === 'object' ? raw.cards : {};
    var fragSum = 0;
    var ids = Object.keys(src);
    for (var i = 0; i < ids.length; i++) {
      if (!D.card(ids[i])) continue;
      var rec = src[ids[i]] || {};
      var n = toInt(rec.n, 0, 999999, 0);
      if (n <= 0) continue;
      s.cards[ids[i]] = {
        n: n,
        lv: toInt(rec.lv, 1, 35, 1),
        star: toInt(rec.star, 1, 5, 1),
        exp: toInt(rec.exp, 0, 99999, 0)
      };
      fragSum += toInt(rec.frag, 0, 99999, 0);
    }
    s.frag = toInt(raw.frag, 0, 9999999, 0) + fragSum;

    // 队伍：去重、去掉没拥有的、越界归零
    var taken = {};
    var rows = ['front', 'back'];
    for (var r = 0; r < rows.length; r++) {
      var row = raw.team && raw.team[rows[r]] ? raw.team[rows[r]] : [];
      for (var q = 0; q < 3; q++) {
        var id = row[q];
        if (!id || !s.cards[id] || taken[id]) continue;
        taken[id] = 1;
        s.team[rows[r]][q] = id;
      }
    }

    // 关卡进度：v2 用 progress 表；v1 只有 stageCleared 数字（1-1..1-3）
    if (raw.progress && typeof raw.progress === 'object') {
      for (var p = 0; p < D.STAGES.length; p++) {
        var sid = D.STAGES[p].id;
        var pr = raw.progress[sid];
        if (pr && pr.cleared) s.progress[sid] = { cleared: true, times: toInt(pr.times, 1, 99999, 1) };
      }
    } else if (raw.stageCleared) {
      var clearedCount = toInt(raw.stageCleared, 0, 3, 0);
      for (var c = 0; c < clearedCount && c < 3; c++) s.progress[D.STAGES[c].id] = { cleared: true, times: 1 };
    }

    // 商城
    var sh = raw.shop && typeof raw.shop === 'object' ? raw.shop : {};
    var mn = sh.monthly && typeof sh.monthly === 'object' ? sh.monthly : {};
    s.shop.firstBuy = !!sh.firstBuy;
    s.shop.totalPaid = toInt(sh.totalPaid, 0, 99999999, 0);
    s.shop.monthly = {
      startDay: /^\d{4}-\d{2}-\d{2}$/.test(String(mn.startDay || '')) ? mn.startDay : '',
      lastClaimDay: /^\d{4}-\d{2}-\d{2}$/.test(String(mn.lastClaimDay || '')) ? mn.lastClaimDay : '',
      days: toInt(mn.days, 0, 3650, 0)
    };

    // 图鉴里程碑领取记录
    if (raw.codexClaims && typeof raw.codexClaims === 'object') {
      for (var g = 0; g < D.CODEX_GOALS.length; g++) {
        var key = D.CODEX_GOALS[g].key;
        if (raw.codexClaims[key]) s.codexClaims[key] = true;
      }
    }
    return s;
  }

  function ownedIds(save) {
    var out = [];
    for (var id in save.cards) {
      if (has(save.cards, id) && save.cards[id].n > 0 && D.card(id)) out.push(id);
    }
    return out;
  }

  function ownedCount(save) { return ownedIds(save).length; }
  function fragTotal(save) { return save.frag || 0; }

  // ---------------------------------------------------------------- 成长（升星 / 升级）
  // 等级上限 = 10 + 5×星（1 星 15 级，5 星 35 级）
  function lvCap(star) { return G.lvBaseCap + G.lvCapPerStar * Math.max(1, Math.min(5, star || 1)); }
  function expToNext(lv) { return G.expBase + G.expPerLv * lv; }
  function starCost(star) { return star >= 5 ? 0 : G.starCost[star - 1]; }

  // 最终属性 = 基础 × (1+0.06×(lv-1)) × (1+0.12×(star-1))
  function cardStats(card, rec) {
    var lv = rec && rec.lv ? rec.lv : 1;
    var star = rec && rec.star ? rec.star : 1;
    var lvMul = 1 + G.lvStep * (lv - 1);
    var starMul = 1 + G.starStep * (star - 1);
    var cap = lvCap(star);
    return {
      lv: lv, star: star, lvMul: lvMul, starMul: starMul, lvCap: cap,
      hp: Math.round(card.hp * lvMul * starMul),
      atk: Math.round(card.atk * lvMul * starMul),
      exp: rec && rec.exp ? rec.exp : 0,
      expToNext: lv >= cap ? 0 : expToNext(lv),
      starCost: starCost(star)
    };
  }

  // 加经验：满则连升，到上限溢出丢弃；返回升级记录或 null
  function addExp(save, id, amount) {
    var rec = save.cards[id];
    if (!rec || rec.n <= 0 || !(amount > 0)) return null;
    var from = rec.lv || 1;
    var cap = lvCap(rec.star || 1);
    var left = amount;
    var guard = 0;
    while (left > 0 && rec.lv < cap && guard < 100) {
      guard++;
      var need = expToNext(rec.lv) - (rec.exp || 0);
      if (left >= need) { left -= need; rec.lv++; rec.exp = 0; }
      else { rec.exp = (rec.exp || 0) + left; left = 0; }
    }
    if (rec.lv >= cap) rec.exp = 0;
    return rec.lv > from ? { id: id, from: from, to: rec.lv, levels: rec.lv - from } : null;
  }

  // 上阵的 6 张卡各得全额经验（未上阵不得）
  function grantExpTeam(save, amount) {
    var out = [];
    var rows = ['front', 'back'];
    for (var r = 0; r < rows.length; r++) {
      for (var i = 0; i < 3; i++) {
        var id = save.team[rows[r]][i];
        if (!id || !save.cards[id]) continue;
        var up = addExp(save, id, amount);
        if (up) out.push(up);
      }
    }
    return out;
  }

  function starUp(save, id) {
    var rec = save.cards[id];
    if (!rec || rec.n <= 0) return false;
    var star = rec.star || 1;
    if (star >= 5) return false;
    var cost = starCost(star);
    if (save.frag < cost) return false;
    save.frag -= cost;
    rec.star = star + 1;
    if ((rec.lv || 1) > lvCap(rec.star)) rec.lv = lvCap(rec.star);
    return true;
  }

  function cardPower(save, id) {
    var c = D.card(id);
    if (!c) return 0;
    var st = cardStats(c, save && save.cards ? save.cards[id] : null);
    return Math.round(st.hp / 5 + st.atk * 2);
  }

  function teamPower(save) {
    var total = 0, rows = ['front', 'back'];
    for (var r = 0; r < rows.length; r++) {
      for (var i = 0; i < 3; i++) {
        var id = save.team[rows[r]][i];
        if (id) total += cardPower(save, id);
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

  function ownedCard(save, c) { save.cards[c.id] = { n: 1, lv: 1, star: 1, exp: 0 }; }

  // 单抽：mutate save（cards / frag / sinceUR / pulls），返回本次结果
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
    if (isNew) ownedCard(save, card);
    else {
      frag = D.RARITY[rarity].frag;
      rec.n += 1;
      save.frag = (save.frag || 0) + frag;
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

  // 一键最强：按战力取前 6，按卡牌 pos 尽量落位
  function autoTeam(save) {
    var ids = ownedIds(save).sort(function (a, b) { return cardPower(save, b) - cardPower(save, a); });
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

  // ---------------------------------------------------------------- 关卡 / 进度 / 奖励
  function stageCleared(save, id) {
    var p = save.progress[id];
    return !!(p && p.cleared);
  }

  // 解锁：req 里任意一个通关即可（req 为空 = 首关常开）
  function stageUnlocked(save, st) {
    if (!st.req || !st.req.length) return true;
    for (var i = 0; i < st.req.length; i++) if (stageCleared(save, st.req[i])) return true;
    return false;
  }

  function clearanceCount(save) {
    var n = 0;
    for (var i = 0; i < D.STAGES.length; i++) if (stageCleared(save, D.STAGES[i].id)) n++;
    return n;
  }

  // 必掉随机一张未拥有卡；全收齐了转 50 碎片
  function grantCard(save) {
    var pool = [];
    for (var i = 0; i < D.CARDS.length; i++) {
      if (!save.cards[D.CARDS[i].id]) pool.push(D.CARDS[i]);
    }
    if (!pool.length) { save.frag = (save.frag || 0) + 50; return { card: null, frag: 50, dup: true }; }
    var rng = createRng(mixSeed(save.seed, save.battles * 977 + save.pulls + 31));
    var c = pool[Math.floor(rng() * pool.length)];
    ownedCard(save, c);
    return { card: c, frag: 0, dup: false };
  }

  // 结算奖励：首通 / 重刷分开；经验给上阵的 6 张卡
  function applyStageReward(save, stageId) {
    var st = D.stage(stageId);
    if (!st) return null;
    var wasCleared = stageCleared(save, stageId);
    var r = wasCleared ? st.again : st.first;
    var out = {
      first: !wasCleared,
      coins: r.coins || 0, gems: r.gems || 0, frag: r.frag || 0, exp: r.exp || 0,
      levels: [], card: null
    };
    save.coins += out.coins;
    save.gems += out.gems;
    save.frag = (save.frag || 0) + out.frag;
    if (out.exp) out.levels = grantExpTeam(save, out.exp);
    if (r.card) out.card = grantCard(save);
    save.progress[stageId] = { cleared: true, times: ((save.progress[stageId] && save.progress[stageId].times) || 0) + 1 };
    return out;
  }

  // ---------------------------------------------------------------- 商城（假内购）
  function dayNumber(day) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ''));
    if (!m) return NaN;
    return Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  }

  function monthlyState(save, today) {
    var m = save.shop.monthly;
    if (!m.startDay || !m.days) return { active: false, left: 0, canClaim: false, claimedToday: false };
    var elapsed = dayNumber(today) - dayNumber(m.startDay);
    if (!isFinite(elapsed)) elapsed = 0;
    var left = m.days - elapsed;
    return {
      active: left > 0,
      left: Math.max(0, left),
      canClaim: left > 0 && m.lastClaimDay !== today,
      claimedToday: m.lastClaimDay === today
    };
  }

  function findPack(id) {
    if (id === 'first') return D.SHOP.first;
    if (id === 'monthly') return D.SHOP.monthly;
    for (var i = 0; i < D.SHOP.gems.length; i++) if (D.SHOP.gems[i].id === id) return D.SHOP.gems[i];
    return null;
  }

  function firstPackCard(save) {
    var pool = [], i;
    for (i = 0; i < D.CARDS.length; i++) {
      if (D.CARDS[i].rarity === 'SSR' && !save.cards[D.CARDS[i].id]) pool.push(D.CARDS[i]);
    }
    if (!pool.length) {
      for (i = 0; i < D.CARDS.length; i++) if (!save.cards[D.CARDS[i].id]) pool.push(D.CARDS[i]);
    }
    if (!pool.length) { save.frag = (save.frag || 0) + 40; return { card: null, frag: 40 }; }
    var rng = createRng(mixSeed(save.seed, save.shop.totalPaid * 31 + 7));
    var c = pool[Math.floor(rng() * pool.length)];
    ownedCard(save, c);
    return { card: c, frag: 0 };
  }

  // 假内购：立即到账 + 首充卡 / 月卡天数；返回摘要（null = 不可购买）
  function shopBuy(save, packId, today) {
    var pack = findPack(packId);
    if (!pack) return null;
    if (packId === 'first' && save.shop.firstBuy) return null;

    var out = { pack: pack, gems: pack.gems || 0, card: null, days: 0, price: pack.price };
    save.gems += out.gems;
    save.shop.totalPaid += pack.price;

    if (packId === 'first') {
      save.shop.firstBuy = true;
      out.card = firstPackCard(save);
    } else if (packId === 'monthly') {
      var m = save.shop.monthly;
      var st = monthlyState(save, today);
      if (st.active) m.days += pack.days;
      else { m.startDay = today; m.lastClaimDay = ''; m.days = pack.days; }
      out.days = pack.days;
    }
    return out;
  }

  function shopClaimMonthly(save, today) {
    var st = monthlyState(save, today);
    if (!st.canClaim) return 0;
    save.shop.monthly.lastClaimDay = today;
    save.gems += D.SHOP.monthly.daily;
    return D.SHOP.monthly.daily;
  }

  // ---------------------------------------------------------------- 图鉴里程碑
  function codexState(save) {
    var owned = ownedCount(save);
    var out = [];
    for (var i = 0; i < D.CODEX_GOALS.length; i++) {
      var g = D.CODEX_GOALS[i];
      out.push({
        key: g.key, need: g.need, gems: g.gems, label: g.label,
        owned: owned, claimed: !!save.codexClaims[g.key],
        canClaim: owned >= g.need && !save.codexClaims[g.key]
      });
    }
    return out;
  }

  function claimCodex(save, key) {
    var goal = null;
    for (var i = 0; i < D.CODEX_GOALS.length; i++) if (D.CODEX_GOALS[i].key === key) goal = D.CODEX_GOALS[i];
    if (!goal) return 0;
    if (save.codexClaims[key]) return 0;
    if (ownedCount(save) < goal.need) return 0;
    save.codexClaims[key] = true;
    save.gems += goal.gems;
    return goal.gems;
  }

  // ---------------------------------------------------------------- 战斗
  var RAGE_GAIN = 40;   // 每次行动获得的怒气
  var RAGE_FULL = 100;  // 满 100 放技能（+40 × 3 次行动 = 第 3 次行动放技能）

  // 职业诀紧贴普通攻防；个人怒技仍由每位神将自己的 effects 决定。
  var TACTICS = {
    '护': { name: '金身', desc: '站前排时，每回合第一次受击减伤 15%。' },
    '斗': { name: '破印', desc: '普攻命中法印，消耗法印并多打 30% 伤害。' },
    '术': { name: '落印', desc: '普攻给目标留一枚法印，可由斗系队友击破。' },
    '射': { name: '越阵', desc: '普攻优先命中敌方后排；没有后排时打前排。' },
    '辅': { name: '照应', desc: '普攻后为同列另一名友方回复自己攻击的 30%。' }
  };
  function roleTactic(role) { return has(TACTICS, role) ? TACTICS[role] : null; }

  function allyUnits(team, save) {
    var out = [];
    var rows = ['front', 'back'];
    for (var r = 0; r < rows.length; r++) {
      var pos = rows[r];
      for (var i = 0; i < 3; i++) {
        var id = team[pos][i];
        var c = D.card(id);
        if (!c) continue;
        var st = cardStats(c, save && save.cards ? save.cards[id] : null);
        out.push({
          uid: (pos === 'front' ? 'f' : 'b') + i,
          cardId: c.id, role: c.role, name: c.name, side: 'ally', pos: pos, slot: i,
          hp: st.hp, maxHp: st.hp, atk: st.atk, baseAtk: st.atk, rage: 0, alive: true,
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
        mods: [], art: e.art, rarity: 'R', skill: e.effects || null, skillName: e.skillName || '', boss: !!e.boss
      });
    }
    return out;
  }

  function cloneUnit(u) {
    return {
      uid: u.uid, cardId: u.cardId, role: u.role || null, name: u.name, side: u.side, pos: u.pos, slot: u.slot,
      hp: u.hp, maxHp: u.maxHp, atk: u.atk, baseAtk: u.baseAtk, rage: 0, alive: true,
      mods: [], art: u.art, rarity: u.rarity, skill: u.skill, skillName: u.skillName, boss: !!u.boss
    };
  }

  function snapUnit(u) {
    return {
      uid: u.uid, cardId: u.cardId, role: u.role || null, name: u.name, side: u.side, pos: u.pos, slot: u.slot,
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

    function heal(src, target, amount, isDrain, tactic) {
      if (!target || !target.alive || target.hp >= target.maxHp) return;
      var amt = Math.round(amount);
      if (!isFinite(amt) || amt < 1) amt = 1;
      var before = target.hp;
      target.hp = Math.min(target.maxHp, target.hp + amt);
      if (target.hp > before) {
        emit({ t: 'heal', uid: src.uid, target: target.uid, amount: target.hp - before, hp: target.hp, maxHp: target.maxHp, drain: !!isDrain, tactic: tactic || null });
      }
    }

    // 一次伤害结算：返回实际伤害
    function strike(attacker, target, mult, drain, basic) {
      if (!target || !target.alive) return 0;
      var roll = 0.92 + rng() * 0.16;
      var crit = rng() < 0.15;
      var raw = atkOf(attacker) * mult * roll;
      if (crit) raw *= 1.5;
      var tactic = null, guarded = false;
      if (basic && attacker.role === '斗' && target.marked) {
        target.marked = false; raw *= 1.30; tactic = '破印';
      } else if (basic && attacker.role === '术' && !target.marked) {
        target.marked = true; tactic = '落印';
      } else if (basic && attacker.role === '射' && target.pos === 'back') {
        tactic = '越阵';
      }
      if (target.role === '护' && target.pos === 'front' && target.guardRound !== rounds) {
        target.guardRound = rounds; raw *= 0.85; guarded = true;
      }
      var dmg = Math.round(raw * (1 - shieldOf(target)));
      if (!isFinite(dmg) || dmg < 1) dmg = 1;
      target.hp = Math.max(0, target.hp - dmg);
      var dead = target.hp <= 0;
      emit({ t: 'hit', uid: attacker.uid, target: target.uid, dmg: dmg, crit: crit, hp: target.hp, maxHp: target.maxHp, kill: dead, tactic: tactic, guarded: guarded, marked: !!target.marked && !dead });
      if (dead) { target.alive = false; emit({ t: 'death', uid: target.uid }); }
      if (drain > 0 && attacker.alive) heal(attacker, attacker, dmg * drain, true);
      return dmg;
    }

    function pickTargets(ef, foes) {
      var alive = aliveList(foes);
      if (!alive.length) return [];
      var i;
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
        var tgt = (u.role === '射' && firstAlive(foes, 'back')) || pickFront(foes);
        if (tgt) strike(u, tgt, 1.0, 0, true);
        if (u.role === '辅' && tgt) {
          var mate = mates.find(function (m) { return m.alive && m.slot === u.slot && m.uid !== u.uid; });
          heal(u, mate, atkOf(u) * 0.30, false, '照应');
        }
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
    // 成长
    lvCap: lvCap,
    expToNext: expToNext,
    starCost: starCost,
    cardStats: cardStats,
    addExp: addExp,
    grantExpTeam: grantExpTeam,
    starUp: starUp,
    cardPower: cardPower,
    teamPower: teamPower,
    teamSize: teamSize,
    // 抽卡
    gacha: gacha,
    pullOne: pullOne,
    // 队伍
    findSlot: findSlot,
    assignSlot: assignSlot,
    clearSlot: clearSlot,
    autoTeam: autoTeam,
    // 关卡 / 进度 / 奖励
    stageCleared: stageCleared,
    stageUnlocked: stageUnlocked,
    clearanceCount: clearanceCount,
    applyStageReward: applyStageReward,
    grantCard: grantCard,
    // 商城
    monthlyState: monthlyState,
    shopBuy: shopBuy,
    shopClaimMonthly: shopClaimMonthly,
    findPack: findPack,
    // 图鉴
    codexState: codexState,
    claimCodex: claimCodex,
    // 战斗
    roleTactic: roleTactic,
    allyUnits: allyUnits,
    enemyUnits: enemyUnits,
    runBattle: runBattle
  };
});
