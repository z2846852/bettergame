/* 《神仙打架》静态数据：卡池 / 关卡 / 敌人 / 抽卡常量
 * UMD：浏览器挂 window.SXData，Node 可 require('./data.js')
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SXData = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // 稀有度：文案 / 重复转碎片 / 主色
  var RARITY = {
    R:   { key: 'R',   label: '凡品', frag: 5,  color: '#b9b6ae' },
    SR:  { key: 'SR',  label: '灵品', frag: 10, color: '#5fa8e0' },
    SSR: { key: 'SSR', label: '仙品', frag: 20, color: '#b975e8' },
    UR:  { key: 'UR',  label: '神品', frag: 40, color: '#ffd27a' }
  };
  var RARITY_ORDER = ['UR', 'SSR', 'SR', 'R'];

  // 职业
  var ROLES = { '护': '护盾', '斗': '近战', '术': '法术', '射': '远程', '辅': '辅助' };
  var POS_NAME = { front: '前排', back: '后排' };

  // 单抽基准出率
  var RATE = { UR: 0.03, SSR: 0.12, SR: 0.35, R: 0.50 };
  var PRICE = { single: 60, ten: 540 };
  var PITY = { tenEnsureSSR: 10, urCount: 50 };  // 十连第 10 抽保底 SSR+；累计 50 抽保底 UR

  // 技能 effects 语法：
  //  {k:'dmg', t:'front'|'allFront'|'backAll'|'all'|'rand'|'topAtk', m:倍率, hits:次数, n:随机目标数, drain:吸血比例}
  //  {k:'heal', t:'lowest'|'self'|'allAllies', pct:比例}
  //  {k:'shield', t:'self'|'allAllies', pct:减伤比例, turns:回合}
  //  {k:'atkUp', t:'topAtkAlly', pct:加成比例, turns:回合}
  var CARDS = [
    // ---------- UR 神品（2） ----------
    {
      id: 'sun_wukong', name: '齐天大圣·孙悟空', rarity: 'UR', role: '斗', pos: 'front',
      hp: 2900, atk: 350, skillName: '如意金箍棒', skillDesc: '对敌方全体造成 1.2 倍伤害',
      effects: [{ k: 'dmg', t: 'all', m: 1.2 }],
      art: 'sun_wukong.webp', line: '俺老孙一棒，打不打得过另说，气派要有。'
    },
    {
      id: 'nvwa', name: '女娲', rarity: 'UR', role: '辅', pos: 'back',
      hp: 2300, atk: 300, skillName: '女娲补天', skillDesc: '全队回复 25% 生命，全体我方 20% 减伤（2 回合）',
      effects: [{ k: 'heal', t: 'allAllies', pct: 0.25 }, { k: 'shield', t: 'allAllies', pct: 0.20, turns: 2 }],
      art: 'nvwa.webp', line: '天是我补的，你是我捏的，别乱死。'
    },
    // ---------- SSR 仙品（4） ----------
    {
      id: 'nezha', name: '哪吒', rarity: 'SSR', role: '斗', pos: 'front',
      hp: 2300, atk: 270, skillName: '三头六臂', skillDesc: '对前排单体连击 3 次，每次 0.7 倍',
      effects: [{ k: 'dmg', t: 'front', m: 0.7, hits: 3 }],
      art: 'nezha.webp', line: '三个头，可我还是只想说一句：风火轮走起。'
    },
    {
      id: 'erlang', name: '二郎神', rarity: 'SSR', role: '射', pos: 'back',
      hp: 1750, atk: 300, skillName: '天眼', skillDesc: '对敌方攻击最高者造成 2.0 倍伤害',
      effects: [{ k: 'dmg', t: 'topAtk', m: 2.0 }],
      art: 'erlang.webp', line: '我的第三只眼，专门看骗人的血条。'
    },
    {
      id: 'jiangziya', name: '姜子牙', rarity: 'SSR', role: '辅', pos: 'back',
      hp: 1650, atk: 240, skillName: '打神鞭', skillDesc: '全体敌人 0.8 倍伤害，并治疗最残血友方 20%',
      effects: [{ k: 'dmg', t: 'all', m: 0.8 }, { k: 'heal', t: 'lowest', pct: 0.20 }],
      art: 'jiangziya.webp', line: '愿者上钩，上钩的都挨我一记打神鞭。'
    },
    {
      id: 'baigu', name: '白骨夫人', rarity: 'SSR', role: '术', pos: 'back',
      hp: 1700, atk: 290, skillName: '白骨爪', skillDesc: '对前排单体 1.6 倍伤害，并回复造成伤害 30% 的生命',
      effects: [{ k: 'dmg', t: 'front', m: 1.6, drain: 0.30 }],
      art: 'baigu.webp', line: '别怕，我只是借你的血补补妆。'
    },
    // ---------- SR 灵品（6） ----------
    {
      id: 'zhu_bajie', name: '猪八戒', rarity: 'SR', role: '护', pos: 'front',
      hp: 1800, atk: 160, skillName: '九齿钉耙', skillDesc: '对敌方前排全体造成 1.0 倍伤害',
      effects: [{ k: 'dmg', t: 'allFront', m: 1.0 }],
      art: 'zhu_bajie.webp', line: '打不过就吃一顿，吃完就能打了。'
    },
    {
      id: 'shaseng', name: '沙僧', rarity: 'SR', role: '斗', pos: 'front',
      hp: 1650, atk: 195, skillName: '降妖宝杖', skillDesc: '对前排单体造成 1.6 倍伤害',
      effects: [{ k: 'dmg', t: 'front', m: 1.6 }],
      art: 'shaseng.webp', line: '大师兄打，二师兄吃，我扫地。'
    },
    {
      id: 'niumowang', name: '牛魔王', rarity: 'SR', role: '护', pos: 'front',
      hp: 2100, atk: 170, skillName: '蛮牛冲撞', skillDesc: '对前排全体造成 0.9 倍伤害',
      effects: [{ k: 'dmg', t: 'allFront', m: 0.9 }],
      art: 'niumowang.webp', line: '谁动我老婆的扇子，我跟谁急。'
    },
    {
      id: 'tieshan', name: '铁扇公主', rarity: 'SR', role: '术', pos: 'back',
      hp: 1250, atk: 215, skillName: '芭蕉扇', skillDesc: '对敌方后排全体造成 1.0 倍伤害',
      effects: [{ k: 'dmg', t: 'backAll', m: 1.0 }],
      art: 'tieshan.webp', line: '一扇熄火，二扇下雨，三扇你得跑。'
    },
    {
      id: 'longwang', name: '龙王三太子', rarity: 'SR', role: '射', pos: 'back',
      hp: 1300, atk: 205, skillName: '水龙吟', skillDesc: '对前排单体造成 1.5 倍伤害',
      effects: [{ k: 'dmg', t: 'front', m: 1.5 }],
      art: 'longwang.webp', line: '我爹管下雨，我管帅。'
    },
    {
      id: 'leizhenzi', name: '雷震子', rarity: 'SR', role: '射', pos: 'back',
      hp: 1200, atk: 225, skillName: '五雷轰顶', skillDesc: '随机 3 个敌人各 0.7 倍伤害',
      effects: [{ k: 'dmg', t: 'rand', m: 0.7, n: 3 }],
      art: 'leizhenzi.webp', line: '站远点，我翅膀旁边容易打雷。'
    },
    // ---------- R 凡品（8） ----------
    {
      id: 'xiaozuanfeng', name: '小钻风', rarity: 'R', role: '斗', pos: 'front',
      hp: 950, atk: 105, skillName: '巡山号令', skillDesc: '对前排单体造成 1.1 倍伤害',
      effects: [{ k: 'dmg', t: 'front', m: 1.1 }],
      art: 'xiaozuanfeng.webp', line: '巡山巡到腿软，也没见过这么能打的。'
    },
    {
      id: 'benboerba', name: '奔波儿灞', rarity: 'R', role: '辅', pos: 'back',
      hp: 760, atk: 95, skillName: '打气', skillDesc: '为最残血友方回复 20% 生命',
      effects: [{ k: 'heal', t: 'lowest', pct: 0.20 }],
      art: 'benboerba.webp', line: '喊我一声我给你打气，喊两声我加钱。'
    },
    {
      id: 'xiabing', name: '虾兵', rarity: 'R', role: '护', pos: 'front',
      hp: 1100, atk: 85, skillName: '横钳', skillDesc: '对前排单体造成 1.0 倍伤害',
      effects: [{ k: 'dmg', t: 'front', m: 1.0 }],
      art: 'xiabing.webp', line: '虾命也是命，钳子也是钳子。'
    },
    {
      id: 'xiejiang', name: '蟹将', rarity: 'R', role: '护', pos: 'front',
      hp: 1200, atk: 100, skillName: '蟹壳', skillDesc: '自身获得 30% 减伤（2 回合）',
      effects: [{ k: 'shield', t: 'self', pct: 0.30, turns: 2 }],
      art: 'xiejiang.webp', line: '横着走不是耍横，是祖传站姿。'
    },
    {
      id: 'tudigong', name: '土地公', rarity: 'R', role: '辅', pos: 'back',
      hp: 780, atk: 95, skillName: '土地祝福', skillDesc: '攻击最高的友方攻击 +15%（2 回合）',
      effects: [{ k: 'atkUp', t: 'topAtkAlly', pct: 0.15, turns: 2 }],
      art: 'tudigong.webp', line: '方圆三里，都是我的地契。'
    },
    {
      id: 'tianbing', name: '天兵', rarity: 'R', role: '斗', pos: 'front',
      hp: 1000, atk: 110, skillName: '长枪', skillDesc: '对前排单体造成 1.1 倍伤害',
      effects: [{ k: 'dmg', t: 'front', m: 1.1 }],
      art: 'tianbing.webp', line: '十万天兵我排第七万三，枪还是借的。'
    },
    {
      id: 'houzi', name: '花果山小猴', rarity: 'R', role: '射', pos: 'back',
      hp: 720, atk: 115, skillName: '桃子弹', skillDesc: '对前排单体造成 1.2 倍伤害',
      effects: [{ k: 'dmg', t: 'front', m: 1.2 }],
      art: 'houzi.webp', line: '大王说了，偷桃要偷最红的那一颗。'
    },
    {
      id: 'laogui', name: '老龟', rarity: 'R', role: '护', pos: 'front',
      hp: 1250, atk: 80, skillName: '龟甲', skillDesc: '回复自身 15% 生命并减伤 20%（2 回合）',
      effects: [{ k: 'heal', t: 'self', pct: 0.15 }, { k: 'shield', t: 'self', pct: 0.20, turns: 2 }],
      art: 'laogui.webp', line: '我慢，可我耐打；你急，你先累。'
    }
  ];

  // 关卡（阶段 A 三关）
  var STAGES = [
    {
      // 数值口径：初始 10 张队伍 ≈ 4.3 回合、100% 胜、100% 场次能出技能（见 scripts/test_shenxian_core.cjs）
      id: '1-1', name: '花果山脚', note: '一群小妖在晒太阳',
      enemies: [
        { name: '小妖', art: 'enemy_minion.webp', hp: 1600, atk: 70, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1600, atk: 70, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1600, atk: 70, pos: 'front' }
      ],
      reward: { coins: 300, gems: 20, frag: 2, card: false }
    },
    {
      // 初始 10 张队伍 ≈ 5.3 回合、100% 胜
      id: '1-2', name: '水帘洞口', note: '洞里的小妖越挤越多',
      enemies: [
        { name: '小妖', art: 'enemy_minion.webp', hp: 1500, atk: 85, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1500, atk: 85, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1500, atk: 85, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1500, atk: 85, pos: 'back' }
      ],
      reward: { coins: 450, gems: 30, frag: 3, card: false }
    },
    {
      id: '1-3', name: '混世魔王', note: '魔王亲自下场',
      // 注：Boss 数值按模拟结果定（原方案 6000/150 通关率恒 100%）：
      // 7000 HP / 950 ATK → 初始 10 张队伍 73.5% 胜、20 张 100% 胜、约 8 回合；
      // 我方单次最大承伤 ~1539（暴击），前排 SR/SSR 能吃 2 下以上，不秒杀。
      // 想要更短回合需把 ATK 抬到 1050+，则会出现 4% 的一击必杀，故取 950。
      enemies: [
        { name: '混世魔王', art: 'enemy_boss.webp', hp: 7000, atk: 950, pos: 'front', boss: true },
        { name: '小妖', art: 'enemy_minion.webp', hp: 800, atk: 85, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 800, atk: 85, pos: 'front' }
      ],
      reward: { coins: 1000, gems: 100, frag: 0, card: true }
    }
  ];

  var CARD_MAP = {};
  for (var i = 0; i < CARDS.length; i++) CARD_MAP[CARDS[i].id] = CARDS[i];

  var BY_RARITY = { R: [], SR: [], SSR: [], UR: [] };
  for (var j = 0; j < CARDS.length; j++) BY_RARITY[CARDS[j].rarity].push(CARDS[j]);

  function byRarity(rarity) { return BY_RARITY[rarity] || []; }
  function card(id) { return CARD_MAP[id] || null; }

  return {
    RARITY: RARITY,
    RARITY_ORDER: RARITY_ORDER,
    ROLES: ROLES,
    POS_NAME: POS_NAME,
    RATE: RATE,
    PRICE: PRICE,
    PITY: PITY,
    CARDS: CARDS,
    CARD_MAP: CARD_MAP,
    BY_RARITY: BY_RARITY,
    STAGES: STAGES,
    byRarity: byRarity,
    card: card
  };
});
