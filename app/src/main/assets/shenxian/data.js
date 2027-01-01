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

  // 成长参数（B2 升星 / B3 升级）
  var GROWTH = {
    starCost: [10, 20, 40, 80],   // 1→2 / 2→3 / 3→4 / 4→5 星所需碎片
    starStep: 0.12,               // 每星全属性 +12%（乘法）
    lvStep: 0.06,                 // 每级全属性 +6%
    lvBaseCap: 10,                // 1 星等级上限
    lvCapPerStar: 5,              // 每星 +5 级上限
    expBase: 40,                  // expToNext(lv) = 40 + 20×lv
    expPerLv: 20,
    expNormal: 60, expElite: 100, expBoss: 180
  };

  // 第一章：12 个节点（1-1..1-3 → 分支 1-4A/1-4B → 1-5..1-7 → 分支 1-8A/1-8B → 1-9 → Boss 1-10）
  // req：解锁前置（数组内任意一个通关即解锁，空数组 = 首关必开）；row：地图行号
  var STAGES = [
    {
      id: '1-1', name: '花果山脚', kind: 'normal', row: 0, req: [],
      note: '一群小妖在晒太阳',
      enemies: [
        { name: '小妖', art: 'enemy_minion.webp', hp: 1600, atk: 70, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1600, atk: 70, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1600, atk: 70, pos: 'front' }
      ],
      first: { coins: 300, gems: 20, frag: 2, exp: 60 },
      again: { coins: 120, frag: 1, exp: 60 }
    },
    {
      id: '1-2', name: '山腰桃林', kind: 'normal', row: 1, req: ['1-1'],
      note: '桃子被偷光了，只剩妖',
      enemies: [
        { name: '小妖', art: 'enemy_minion.webp', hp: 1500, atk: 85, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1500, atk: 85, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1500, atk: 85, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1500, atk: 85, pos: 'back' }
      ],
      first: { coins: 300, gems: 20, frag: 2, exp: 60 },
      again: { coins: 120, frag: 1, exp: 60 }
    },
    {
      id: '1-3', name: '水帘洞口', kind: 'normal', row: 2, req: ['1-2'],
      note: '洞门有水，妖有一群',
      enemies: [
        { name: '小妖', art: 'enemy_minion.webp', hp: 1600, atk: 110, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1600, atk: 110, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1600, atk: 110, pos: 'front' },
        { name: '妖将', art: 'enemy_boss.webp', hp: 2200, atk: 130, pos: 'back' }
      ],
      first: { coins: 300, gems: 20, frag: 2, exp: 60 },
      again: { coins: 120, frag: 1, exp: 60 }
    },
    {
      id: '1-4A', name: '水帘洞窟', kind: 'normal', row: 3, req: ['1-3'],
      note: '洞里全是碎片，也有妖',
      enemies: [
        { name: '小妖', art: 'enemy_minion.webp', hp: 1850, atk: 130, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1850, atk: 130, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1850, atk: 130, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1850, atk: 130, pos: 'back' }
      ],
      first: { coins: 250, gems: 25, frag: 4, exp: 60 },
      again: { coins: 100, frag: 2, exp: 60 }
    },
    {
      id: '1-4B', name: '混世坡', kind: 'normal', row: 3, req: ['1-3'],
      note: '坡上妖少，钱多',
      enemies: [
        { name: '山精', art: 'enemy_minion.webp', hp: 1700, atk: 150, pos: 'front' },
        { name: '山精', art: 'enemy_minion.webp', hp: 1700, atk: 150, pos: 'front' },
        { name: '山精', art: 'enemy_minion.webp', hp: 1700, atk: 150, pos: 'front' },
        { name: '混世妖将', art: 'enemy_boss.webp', hp: 2300, atk: 170, pos: 'back' }
      ],
      first: { coins: 500, gems: 15, frag: 1, exp: 60 },
      again: { coins: 250, exp: 60 }
    },
    {
      id: '1-5', name: '石桥哨口', kind: 'normal', row: 4, req: ['1-4A', '1-4B'],
      note: '桥上有哨，桥上有人',
      enemies: [
        { name: '妖兵', art: 'enemy_minion.webp', hp: 1750, atk: 160, pos: 'front' },
        { name: '妖兵', art: 'enemy_minion.webp', hp: 1750, atk: 160, pos: 'front' },
        { name: '妖兵', art: 'enemy_minion.webp', hp: 1750, atk: 160, pos: 'front' },
        { name: '哨口妖将', art: 'enemy_boss.webp', hp: 2900, atk: 180, pos: 'back' }
      ],
      first: { coins: 300, gems: 20, frag: 2, exp: 60 },
      again: { coins: 120, frag: 1, exp: 60 }
    },
    {
      id: '1-6', name: '天兵巡道', kind: 'elite', row: 5, req: ['1-5'],
      note: '精英：天兵列队巡山',
      enemies: [
        { name: '天兵', art: 'enemy_minion.webp', hp: 1900, atk: 190, pos: 'front' },
        { name: '天兵', art: 'enemy_minion.webp', hp: 1900, atk: 190, pos: 'front' },
        { name: '天兵', art: 'enemy_minion.webp', hp: 1900, atk: 190, pos: 'front' },
        { name: '巡道天将', art: 'enemy_boss.webp', hp: 3100, atk: 210, pos: 'back' }
      ],
      first: { coins: 600, gems: 40, frag: 5, exp: 100 },
      again: { coins: 200, frag: 2, exp: 100 }
    },
    {
      id: '1-7', name: '南天门坡', kind: 'normal', row: 6, req: ['1-6'],
      note: '翻过这道坡就是南天门',
      enemies: [
        { name: '天兵', art: 'enemy_minion.webp', hp: 1700, atk: 200, pos: 'front' },
        { name: '天兵', art: 'enemy_minion.webp', hp: 1700, atk: 200, pos: 'front' },
        { name: '天兵', art: 'enemy_minion.webp', hp: 1700, atk: 200, pos: 'front' },
        { name: '天兵', art: 'enemy_minion.webp', hp: 1700, atk: 200, pos: 'back' },
        { name: '天门守将', art: 'enemy_boss.webp', hp: 2200, atk: 230, pos: 'back' }
      ],
      first: { coins: 300, gems: 20, frag: 2, exp: 60 },
      again: { coins: 120, frag: 1, exp: 60 }
    },
    {
      id: '1-8A', name: '云梯栈道', kind: 'normal', row: 7, req: ['1-7'],
      note: '云梯难爬，妖也难缠',
      enemies: [
        { name: '天兵', art: 'enemy_minion.webp', hp: 1700, atk: 230, pos: 'front' },
        { name: '天兵', art: 'enemy_minion.webp', hp: 1700, atk: 230, pos: 'front' },
        { name: '天兵', art: 'enemy_minion.webp', hp: 1700, atk: 230, pos: 'front' },
        { name: '栈道守将', art: 'enemy_boss.webp', hp: 4100, atk: 280, pos: 'back' }
      ],
      first: { coins: 350, gems: 30, frag: 3, exp: 60 },
      again: { coins: 150, frag: 2, exp: 60 }
    },
    {
      id: '1-8B', name: '妖洞后山', kind: 'normal', row: 7, req: ['1-7'],
      note: '后山只有妖，没有天兵',
      enemies: [
        { name: '山精', art: 'enemy_minion.webp', hp: 1600, atk: 250, pos: 'front' },
        { name: '山精', art: 'enemy_minion.webp', hp: 1600, atk: 250, pos: 'front' },
        { name: '山精', art: 'enemy_minion.webp', hp: 1600, atk: 250, pos: 'front' },
        { name: '后山妖将', art: 'enemy_boss.webp', hp: 4200, atk: 300, pos: 'back' }
      ],
      first: { coins: 450, gems: 25, frag: 2, exp: 60 },
      again: { coins: 200, frag: 1, exp: 60 }
    },
    {
      id: '1-9', name: '混世魔宫前', kind: 'normal', row: 8, req: ['1-8A', '1-8B'],
      note: '魔宫门口，亲卫列阵',
      enemies: [
        { name: '妖将', art: 'enemy_minion.webp', hp: 2050, atk: 280, pos: 'front' },
        { name: '妖将', art: 'enemy_minion.webp', hp: 2050, atk: 280, pos: 'front' },
        { name: '妖将', art: 'enemy_minion.webp', hp: 2050, atk: 280, pos: 'front' },
        { name: '魔王亲卫', art: 'enemy_boss.webp', hp: 3150, atk: 320, pos: 'back' }
      ],
      first: { coins: 300, gems: 20, frag: 2, exp: 60 },
      again: { coins: 120, frag: 1, exp: 60 }
    },
    {
      id: '1-10', name: '混世魔王', kind: 'boss', row: 9, req: ['1-9'],
      note: '魔王每第三次行动横扫前排；前排倒完则扫后排。',
      enemies: [
        { name: '混世魔王', art: 'enemy_boss.webp', hp: 9000, atk: 880, pos: 'front', boss: true, skillName: '混世横扫', effects: [{ k: 'dmg', t: 'allFront', m: 0.70 }] },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1600, atk: 220, pos: 'front' },
        { name: '小妖', art: 'enemy_minion.webp', hp: 1600, atk: 220, pos: 'front' }
      ],
      first: { coins: 1000, gems: 100, frag: 0, exp: 180, card: true },
      again: { coins: 400, frag: 4, exp: 180 }
    }
  ];

  // 模拟充值商城（单机、不接任何真实支付；金额单位：元）
  var SHOP = {
    first: { id: 'first', name: '首充大礼包', price: 6, gems: 120, card: true, tag: '双倍', desc: '120 钻（首充双倍）+ 随机 1 张未拥有的仙品' },
    monthly: { id: 'monthly', name: '月卡', price: 30, gems: 300, daily: 100, days: 30, tag: '30 天', desc: '立刻 300 钻，之后 30 天每天可领 100 钻' },
    gems: [
      { id: 'g6', name: '60 钻', price: 6, gems: 60, desc: '1 次单抽' },
      { id: 'g30', name: '300 钻', price: 30, gems: 300, desc: '5 次单抽' },
      { id: 'g68', name: '680 钻', price: 68, gems: 680, desc: '1 次十连 + 单抽' },
      { id: 'g128', name: '1280 钻', price: 128, gems: 1280, desc: '2 次十连 + 200 钻' },
      { id: 'g328', name: '3280 钻', price: 328, gems: 3280, desc: '6 次十连' },
      { id: 'g648', name: '6480 钻', price: 648, gems: 6480, desc: '12 次十连' }
    ]
  };

  // 图鉴收集奖励里程碑（达到数量后可领一次）
  var CODEX_GOALS = [
    { key: '5', need: 5, gems: 100, label: '集齐 5 张' },
    { key: '10', need: 10, gems: 100, label: '集齐 10 张' },
    { key: '15', need: 15, gems: 100, label: '集齐 15 张' },
    { key: '20', need: 20, gems: 100, label: '集齐 20 张' },
    { key: 'all', need: 20, gems: 200, label: '封神榜上有名' }
  ];

  var CARD_MAP = {};
  for (var i = 0; i < CARDS.length; i++) CARD_MAP[CARDS[i].id] = CARDS[i];

  var BY_RARITY = { R: [], SR: [], SSR: [], UR: [] };
  for (var j = 0; j < CARDS.length; j++) BY_RARITY[CARDS[j].rarity].push(CARDS[j]);

  var STAGE_MAP = {};
  for (var k = 0; k < STAGES.length; k++) STAGE_MAP[STAGES[k].id] = STAGES[k];

  function byRarity(rarity) { return BY_RARITY[rarity] || []; }
  function card(id) { return CARD_MAP[id] || null; }
  function stage(id) { return STAGE_MAP[id] || null; }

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
    STAGE_MAP: STAGE_MAP,
    GROWTH: GROWTH,
    SHOP: SHOP,
    CODEX_GOALS: CODEX_GOALS,
    stage: stage,
    byRarity: byRarity,
    card: card
  };
});
