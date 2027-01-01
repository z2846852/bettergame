// 可选成长路线，不参与战斗随机数，不替旧档推断从未记录的战绩。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./data.js'), require('./core.js'));
  else root.SXProgression = factory(root.SXData, root.SXCore);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (D, C) {
  'use strict';

  // 恰好补齐本级，而不是购买固定大礼包；剩余经验越少，实际扣费越少。
  function training(save, id) {
    var card = D.card(id), rec = save.cards[id];
    if (!card || !rec || rec.n < 1) return null;
    var st = C.cardStats(card, rec);
    if (st.lv >= st.lvCap) return { capped: true, enabled: false, cost: 0 };
    // 传功是替补追赶而非购买战力上限。初始 6 万金币也不能让全 Lv1 阵容跳级。
    var mentor = C.ownedIds(save).reduce(function (best, hero) {
      return Math.max(best, C.cardStats(D.card(hero), save.cards[hero]).lv);
    }, 1);
    if (st.lv >= mentor) return { caughtUp: true, enabled: false, cost: 0, mentor: mentor };
    var needed = Math.max(1, C.expToNext(st.lv) - st.exp);
    return { capped: false, enabled: save.coins >= needed * 10, xp: needed, cost: needed * 10, next: st.lv + 1 };
  }

  function train(save, id) {
    var q = training(save, id);
    if (!q || !q.enabled) return null;
    var out = C.addExp(save, id, q.xp);
    if (!out) return null;
    save.coins -= q.cost;
    return { lv: out.to, cost: q.cost, xp: q.xp };
  }

  var writs = {
    '1-2': { name: '桃林护送', rule: '六将均未倒下并获胜', tip: '让高生命的神将上前排，或带上治疗。', frag: 5 },
    '1-6': { name: '破阵先锋', rule: '8 回合内获胜', tip: '试试群攻对付前排天兵，或用远射先拿下巡道天将。', frag: 12 },
    '1-10': { name: '百家会师', rule: '携至少 4 种职业获胜', tip: '在护、斗、术、射、辅中选至少四种，一队可有同职业神将。', frag: 25 }
  };

  function hasWrit(save, id) {
    return !!(writs[id] && save.expeditionSeals && save.expeditionSeals[id] === true);
  }

  // 只接受已知的布尔值，防止损坏的附加字段覆盖旧存档或冒充领奖状态。
  function sanitizeSeals(save) {
    var clean = {};
    Object.keys(writs).forEach(function (id) { if (hasWrit(save, id)) clean[id] = true; });
    save.expeditionSeals = clean;
  }

  function countSeals(save) {
    return Object.keys(writs).filter(function (id) { return hasWrit(save, id); }).length;
  }

  // 以出战那一刻的队伍为准，而不是结算时重新找背包/图鉴/推荐队伍。
  function party(units) {
    return units.map(function (u) { return { uid: u.uid, role: D.card(u.cardId).role }; });
  }

  function settle(save, id, sim, lineup) {
    var w = writs[id];
    if (!w || !sim || sim.result !== 'win' || !Array.isArray(lineup) || lineup.length !== 6) return null;
    if (hasWrit(save, id)) return { status: 'claimed', name: w.name };
    var ok = false, metric;
    if (id === '1-2') {
      if (!Array.isArray(sim.events)) return null;
      var fell = {};
      sim.events.forEach(function (ev) { if (ev.t === 'death') fell[ev.uid] = true; });
      var kept = lineup.filter(function (u) { return !fell[u.uid]; }).length;
      metric = '未倒下 ' + kept + '/6 人';
      ok = kept === 6;
    } else if (id === '1-6') {
      if (!(sim.rounds > 0 && Number.isInteger(sim.rounds))) return null;
      metric = '用时 ' + sim.rounds + ' 回合（目标 ≤8）';
      ok = sim.rounds <= 8;
    } else {
      var roles = {};
      lineup.forEach(function (u) { if (Object.prototype.hasOwnProperty.call(D.ROLES, u.role)) roles[u.role] = true; });
      var n = Object.keys(roles).length;
      metric = '上阵 ' + n + ' 种职业（目标 ≥4）';
      ok = n >= 4;
    }
    if (!ok) return { status: 'missed', name: w.name, metric: metric, tip: w.tip };
    sanitizeSeals(save);
    save.expeditionSeals[id] = true;
    save.frag += w.frag;
    return { status: 'new', name: w.name, metric: metric, frag: w.frag };
  }

  return { training: training, train: train, writs: writs, hasWrit: hasWrit, sanitizeSeals: sanitizeSeals,
    countSeals: countSeals, party: party, settle: settle };
});
