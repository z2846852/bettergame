(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.V4Data = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var HERO_ORDER = ['h_main', 'h_sugar', 'h_glue'];
  var HEROES = {
    h_main: { id: 'h_main', name: '阿跳', role: '主将', hp: 120, atk: 14, def: 2, sig: 'k_main' },
    h_sugar: { id: 'h_sugar', name: '弹糖', role: '射手', hp: 90, atk: 11, def: 1, sig: 'k_sugar' },
    h_glue: { id: 'h_glue', name: '胶胶', role: '护阵', hp: 100, atk: 9, def: 3, sig: 'k_glue' }
  };
  var HERO_START = { h_main: 2, h_sugar: 1, h_glue: 3 };
  var SIGNATURE_CARDS = ['k_main', 'k_sugar', 'k_glue'];
  var STARTER_CARDS = ['k_01', 'k_02', 'k_03', 'k_04', 'k_05', 'k_06', 'k_07', 'k_08', 'k_09', 'k_10', 'k_11', 'k_12'];
  var DROP_CARDS = ['k_13', 'k_14', 'k_15', 'k_16', 'k_17', 'k_18'];
  var DEFAULT_SPELLS = ['k_01', 'k_01', 'k_02', 'k_04', 'k_05', 'k_07', 'k_09', 'k_11', 'k_12'];

  var CARDS = {
    k_main: { id: 'k_main', name: '蹦踏', cost: 1, kind: 'attack', hits: 1, mul: 1.0, range: 1, highStomp: true, hero: 'h_main', desc: '1.0× 单体，高台 1.25× 压制' },
    k_sugar: { id: 'k_sugar', name: '糖弹雨', cost: 1, kind: 'attack', hits: 2, mul: 0.8, range: 2, hero: 'h_sugar', desc: '2 段 ×0.8，范围 2' },
    k_glue: { id: 'k_glue', name: '胶墙', cost: 1, kind: 'shieldAll', amount: 6, hero: 'h_glue', desc: '全队 +6 护盾，上限 30' },
    k_01: { id: 'k_01', name: '弹跳拳', cost: 1, kind: 'attack', hits: 1, mul: 1.2, range: 1, desc: '单体 1.2×，范围 1' },
    k_02: { id: 'k_02', name: '冲刺踢', cost: 1, kind: 'attack', hits: 1, mul: 1.0, range: 2, desc: '单体 1.0×，范围 2' },
    k_03: { id: 'k_03', name: '护盾术', cost: 1, kind: 'shieldAll', amount: 4, desc: '全队 +4 护盾' },
    k_04: { id: 'k_04', name: '连击', cost: 1, kind: 'attack', hits: 2, mul: 0.7, range: 1, desc: '2 段 ×0.7，范围 1' },
    k_05: { id: 'k_05', name: '重击', cost: 2, kind: 'attack', hits: 1, mul: 1.6, range: 1, desc: '单体 1.6×，范围 1' },
    k_06: { id: 'k_06', name: '治疗术', cost: 1, kind: 'healSelf', amount: 12, desc: '回复自身 12 HP' },
    k_07: { id: 'k_07', name: '远程弹', cost: 1, kind: 'attack', hits: 1, mul: 0.9, range: 3, desc: '单体 0.9×，范围 3' },
    k_08: { id: 'k_08', name: '击退弹', cost: 1, kind: 'attack', hits: 1, mul: 0.8, range: 2, push: 1, desc: '单体 0.8×，击退 1 格' },
    k_09: { id: 'k_09', name: '高台狙击', cost: 1, kind: 'attack', hits: 1, mul: 1.2, range: 3, highBonus: 0.2, desc: '单体 1.2×，高台 +20%' },
    k_10: { id: 'k_10', name: '弹力陷阱', cost: 1, kind: 'trap', amount: 10, range: 1, desc: '目标挂 10 点延迟伤害' },
    k_11: { id: 'k_11', name: '顺手一抽', cost: 0, kind: 'draw', draw: 1, desc: '抽 1 张牌' },
    k_12: { id: 'k_12', name: '能量饮料', cost: 0, kind: 'ap', ap: 1, desc: '本回合 AP +1' },
    k_13: { id: 'k_13', name: '群体治疗', cost: 2, kind: 'healAll', amount: 10, desc: '全队回复 10 HP' },
    k_14: { id: 'k_14', name: '破甲击', cost: 1, kind: 'attack', hits: 1, mul: 0.8, range: 1, defDown: 2, defDownTurns: 2, desc: '单体 0.8×，DEF -2（2 回合）' },
    k_15: { id: 'k_15', name: '弹弹护体', cost: 1, kind: 'shieldSelf', amount: 8, desc: '自身 +8 护盾' },
    k_16: { id: 'k_16', name: '连环踢', cost: 2, kind: 'attack', hits: 2, mul: 0.9, range: 1, desc: '2 段 ×0.9，范围 1' },
    k_17: { id: 'k_17', name: '远程弹幕', cost: 2, kind: 'attack', hits: 1, mul: 0.6, range: 3, all: true, desc: '全体 0.6×，范围 3' },
    k_18: { id: 'k_18', name: '绝地反弹', cost: 1, kind: 'attack', hits: 1, mul: 1.0, range: 1, selfLoss: 3, lowHpMul: 1.5, desc: '1.0×，自损 3；残血 1.5×' }
  };

  var ENEMIES = {
    slime: { id: 'slime', name: '泡泡史莱姆', hp: 64, atk: 5, def: 0, range: 5 },
    crab: { id: 'crab', name: '弹簧蟹', hp: 78, atk: 4, def: 2, range: 5, bounce: true },
    mushroom: { id: 'mushroom', name: '跳跳菇', hp: 56, atk: 6, def: 0, range: 5, reflect: 3 },
    bat: { id: 'bat', name: '竖钩蝙蝠', hp: 48, atk: 7, def: 0, range: 99, immuneHigh: true, targetTail: true },
    turtle: { id: 'turtle', name: '精英·齿轮龟', hp: 170, atk: 8, def: 3, range: 5, shieldEvery: 2, shieldAmount: 8 },
    boss: { id: 'boss', name: '守门 Boss·布丁王', hp: 380, atk: 9, def: 2, range: 5, boss: true },
    mini: { id: 'mini', name: '小布丁', hp: 30, atk: 3, def: 0, range: 5 }
  };

  var ENCOUNTERS = {
    e1: { id: 'e1', label: '遭遇 1', col: 28, kind: 'encounter', enemies: [{ id: 'slime', col: 6, row: 0 }, { id: 'slime', col: 8, row: 0 }] },
    e2: { id: 'e2', label: '遭遇 2', col: 54, kind: 'encounter', enemies: [{ id: 'slime', col: 6, row: 0 }, { id: 'crab', col: 7, row: 0 }, { id: 'mushroom', col: 9, row: 1 }] },
    e3: { id: 'e3', label: '遭遇 3', col: 80, kind: 'encounter', enemies: [{ id: 'crab', col: 6, row: 0 }, { id: 'mushroom', col: 7, row: 0 }, { id: 'bat', col: 8, row: 1 }] },
    elite: { id: 'elite', label: '精英·齿轮龟', col: 100, kind: 'elite', enemies: [{ id: 'slime', col: 6, row: 0 }, { id: 'turtle', col: 8, row: 0 }] },
    boss: { id: 'boss', label: '守门 Boss·布丁王', col: 114, kind: 'boss', enemies: [{ id: 'boss', col: 9, row: 0 }] }
  };

  var RUN = {
    cols: 120, tile: 48, speed: 3.2,
    chests: [18, 44, 68], chestGold: 5,
    springs: [36, 92],
    events: [{ col: 28, id: 'e1' }, { col: 54, id: 'e2' }, { col: 80, id: 'e3' }, { col: 100, id: 'elite' }, { col: 114, id: 'boss' }],
    bossRule: '布丁王：每 2 回合召唤小布丁；60% 血量后融化（每回合全体 5 伤害并自愈 12）。'
  };

  var ZONES = { z1: { id: 'z1', name: '弹力原野', index: 1 } };

  return {
    HERO_ORDER: HERO_ORDER, HEROES: HEROES, HERO_START: HERO_START,
    SIGNATURE_CARDS: SIGNATURE_CARDS, STARTER_CARDS: STARTER_CARDS, DROP_CARDS: DROP_CARDS,
    DEFAULT_SPELLS: DEFAULT_SPELLS, CARDS: CARDS, ENEMIES: ENEMIES, ENCOUNTERS: ENCOUNTERS,
    RUN: RUN, ZONES: ZONES
  };
});
