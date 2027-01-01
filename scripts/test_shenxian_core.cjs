#!/usr/bin/env node
/* 《神仙打架》核心逻辑与静态约束测试（纯 Node，无第三方依赖）
 * 用法：node scripts/test_shenxian_core.cjs
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SX = path.join(ROOT, 'app', 'src', 'main', 'assets', 'shenxian');

const D = require(path.join(SX, 'data.js'));
const C = require(path.join(SX, 'core.js'));

let fails = 0;
let passes = 0;

function ok(cond, label, extra) {
  const tail = extra === undefined || extra === null || extra === '' ? '' : '  → ' + extra;
  if (cond) { passes++; console.log('  ok   ' + label + tail); }
  else { fails++; console.log('  FAIL ' + label + tail); }
}
function section(t) { console.log('\n== ' + t + ' =='); }
function pct(n) { return (n * 100).toFixed(1) + '%'; }
function pct1(n) { return (n * 100).toFixed(2) + '%'; }

// ------------------------------------------------------------------ 1. 内容
section('1. 卡池与关卡数据');
{
  ok(D.CARDS.length === 20, '卡池 20 张', 'got ' + D.CARDS.length);
  const cnt = { R: 0, SR: 0, SSR: 0, UR: 0 };
  D.CARDS.forEach((c) => { cnt[c.rarity] = (cnt[c.rarity] || 0) + 1; });
  ok(cnt.R === 8 && cnt.SR === 6 && cnt.SSR === 4 && cnt.UR === 2, '稀有度 8/6/4/2',
    `R${cnt.R} SR${cnt.SR} SSR${cnt.SSR} UR${cnt.UR}`);

  const ids = new Set();
  let badField = [], badArt = [], dupId = [], badSkill = [];
  D.CARDS.forEach((c) => {
    if (ids.has(c.id)) dupId.push(c.id);
    ids.add(c.id);
    if (!(c.hp > 0) || !(c.atk > 0) || !c.skillName || !c.art || !c.name || !c.rarity || !c.role || !c.pos) badField.push(c.id || '?');
    if (!fs.existsSync(path.join(SX, 'art', c.art))) badArt.push(c.art);
    if (!Array.isArray(c.effects) || !c.effects.length) badSkill.push(c.id);
  });
  ok(dupId.length === 0, 'id 无重复', dupId.join(','));
  ok(badField.length === 0, '每张卡有 hp/atk/skillName/art/role/pos', badField.join(','));
  ok(badArt.length === 0, 'art 文件都存在', badArt.join(','));
  ok(badSkill.length === 0, '技能定义合法', badSkill.join(','));

  ok(D.STAGES.length === 12, '第一章 12 个节点', 'got ' + D.STAGES.length);
  const wantIds = ['1-1', '1-2', '1-3', '1-4A', '1-4B', '1-5', '1-6', '1-7', '1-8A', '1-8B', '1-9', '1-10'];
  ok(D.STAGES.map((s) => s.id).join(',') === wantIds.join(','), '节点顺序正确', D.STAGES.map((s) => s.id).join(','));

  let badStage = [], enemyCountBad = [];
  D.STAGES.forEach((s) => {
    if (!s.name || !s.first || !s.again || !s.enemies.length) badStage.push(s.id);
    if (s.enemies.length < 2 || s.enemies.length > 5) enemyCountBad.push(s.id + ':' + s.enemies.length);
    s.enemies.forEach((e) => {
      if (!fs.existsSync(path.join(SX, 'art', e.art))) badStage.push(s.id + ':' + e.art);
      if (!(e.hp > 0) || !(e.atk > 0)) badStage.push(s.id + ':stats');
    });
    s.req.forEach((r) => { if (!D.stage(r)) badStage.push(s.id + ':req-' + r); });
  });
  ok(badStage.length === 0, '关卡字段/贴图/前置节点合法', badStage.join(','));
  ok(enemyCountBad.length === 0, '每关 2~5 个敌人', enemyCountBad.join(','));
  ok(!!D.SHOP.first && !!D.SHOP.monthly && D.SHOP.gems.length === 6, '商城 6 档钻石 + 首充 + 月卡');
}

// ------------------------------------------------------------------ 2. 抽卡
section('2. 抽卡与保底');
{
  const s = C.newSave(20250808);
  let noSSR = 0;
  for (let i = 0; i < 500; i++) {
    const res = C.gacha(s, 10);
    if (!res.some((r) => r.rarity === 'SSR' || r.rarity === 'UR')) noSSR++;
  }
  ok(noSSR === 0, '十连必出 SSR↑（500 次）', '缺保底次数=' + noSSR);

  const s2 = C.newSave(7777);
  let ur = 0, ssr = 0, sr = 0, rr = 0;
  for (let i = 0; i < 5000; i++) {
    const res = C.gacha(s2, 1)[0];
    if (res.rarity === 'UR') ur++;
    else if (res.rarity === 'SSR') ssr++;
    else if (res.rarity === 'SR') sr++;
    else rr++;
  }
  ok(ur / 5000 > 0.01 && ur / 5000 < 0.06, '单抽 UR 出率 1%~6%', pct1(ur / 5000));
  ok(ssr / 5000 > 0.06 && ssr / 5000 < 0.20, '单抽 SSR 出率 6%~20%', pct1(ssr / 5000));
  ok(sr / 5000 > 0.20 && sr / 5000 < 0.45, '单抽 SR 出率 20%~45%', pct1(sr / 5000));
  ok(rr / 5000 > 0.30 && rr / 5000 < 0.65, '单抽 R 出率 30%~65%', pct1(rr / 5000));

  const s4 = C.newSave(24680);
  let gap = 0, overGap = 0;
  for (let i = 0; i < 300; i++) {
    const res = C.gacha(s4, 1)[0];
    if (res.rarity === 'UR') gap = 0; else gap++;
    if (gap >= 50) overGap++;
  }
  ok(overGap === 0, '任意连续 50 抽内必出 UR（300 抽）', '超限段数=' + overGap);

  const a = C.newSave(12345), b = C.newSave(12345);
  ok(C.gacha(a, 10).map((r) => r.card.id).join(',') === C.gacha(b, 10).map((r) => r.card.id).join(','),
    '同 seed 十连结果一致');

  // 重复卡 → 通用碎片池
  const s5 = C.newSave(4242);
  D.CARDS.forEach((c) => { s5.cards[c.id] = { n: 1, lv: 1, star: 1, exp: 0 }; });
  const expect = { R: 5, SR: 10, SSR: 20, UR: 40 };
  let wrong = 0, seenRarity = {};
  for (let i = 0; i < 100; i++) {
    C.gacha(s5, 10).forEach((r) => {
      seenRarity[r.rarity] = (seenRarity[r.rarity] || 0) + 1;
      if (r.isNew || r.frag !== expect[r.rarity]) wrong++;
    });
  }
  ok(wrong === 0, '重复卡转碎片 R5/SR10/SSR20/UR40', '异常 ' + wrong);
  ok(Object.keys(seenRarity).length === 4, '四种稀有度都覆盖到', JSON.stringify(seenRarity));

  const s6 = C.newSave(5150);
  D.CARDS.forEach((c) => { s6.cards[c.id] = { n: 1, lv: 1, star: 1, exp: 0 }; });
  const before = C.fragTotal(s6);
  const res6 = C.gacha(s6, 10);
  const sum6 = res6.reduce((a2, r) => a2 + r.frag, 0);
  ok(C.fragTotal(s6) - before === sum6 && sum6 > 0, '碎片进通用池', 'Δ=' + (C.fragTotal(s6) - before));
}

// ------------------------------------------------------------------ 3. 成长
section('3. 升星与升级');
{
  ok(JSON.stringify(D.GROWTH.starCost) === JSON.stringify([10, 20, 40, 80]), '升星消耗 10/20/40/80');
  const s = C.newSave(1);
  s.cards.houzi = { n: 1, lv: 1, star: 1, exp: 0 };
  s.frag = 0;
  ok(C.starUp(s, 'houzi') === false, '碎片不足不能升星');
  s.frag = 200;
  let stars = 1;
  while (C.starUp(s, 'houzi')) stars++;
  ok(stars === 5 && s.cards.houzi.star === 5, '可升到 5 星封顶', 'star=' + s.cards.houzi.star);
  ok(s.frag === 200 - 150, '共消耗 150 碎片', 'frag=' + s.frag);
  ok(C.starUp(s, 'houzi') === false, '5 星后不能再升');

  // 属性公式：基础 × (1+0.06×(lv-1)) × (1+0.12×(star-1))
  const base = D.card('houzi');
  let st = C.cardStats(base, { n: 1, lv: 1, star: 1, exp: 0 });
  ok(st.hp === base.hp && st.atk === base.atk, '1 级 1 星为原始属性', st.hp + '/' + st.atk);
  st = C.cardStats(base, { n: 1, lv: 6, star: 1, exp: 0 });
  ok(st.hp === Math.round(base.hp * 1.30), '6 级 = 基础 ×1.30', st.hp);
  st = C.cardStats(base, { n: 1, lv: 6, star: 3, exp: 0 });
  ok(st.hp === Math.round(base.hp * 1.30 * 1.24), '6 级 3 星 = 基础 ×1.30×1.24', st.hp);

  ok(C.lvCap(1) === 15 && C.lvCap(3) === 25 && C.lvCap(5) === 35, '等级上限 10+5×星');
  ok(C.expToNext(1) === 60 && C.expToNext(10) === 240, 'expToNext(lv)=40+20×lv');

  const s2 = C.newSave(2);
  s2.cards.houzi = { n: 1, lv: 1, star: 1, exp: 0 };
  const up = C.addExp(s2, 'houzi', 60 + 80 + 100);
  ok(s2.cards.houzi.lv === 4 && up.levels === 3, '经验满自动连升（1→4）', 'lv=' + s2.cards.houzi.lv);
  C.addExp(s2, 'houzi', 999999);
  ok(s2.cards.houzi.lv === 15, '等级到 1 星上限 15 级停住', 'lv=' + s2.cards.houzi.lv);
  ok(s2.cards.houzi.exp === 0, '上限后经验不残留');

  const s3 = C.newSave(3);
  s3.cards.houzi = { n: 1, lv: 1, star: 1, exp: 0 };
  s3.cards.xiejiang = { n: 1, lv: 1, star: 1, exp: 0 };
  s3.cards.nezha = { n: 1, lv: 1, star: 1, exp: 0 };
  s3.team = { front: ['xiejiang', null, null], back: ['houzi', null, null] };
  C.grantExpTeam(s3, 60);
  ok(s3.cards.houzi.lv === 2 && s3.cards.xiejiang.lv === 2, '上阵卡各得全额经验');
  ok(s3.cards.nezha.lv === 1, '未上阵不给经验');

  const p0 = C.cardPower({ cards: { houzi: { n: 1, lv: 1, star: 1 } } }, 'houzi');
  const p1 = C.cardPower({ cards: { houzi: { n: 1, lv: 5, star: 2 } } }, 'houzi');
  ok(p1 > p0 * 1.3, '战力随成长提高', p0 + ' → ' + p1);
}

// ------------------------------------------------------------------ 4. 存档 / 迁移
section('4. 存档与 v1 迁移');
{
  const s = C.newSave(31337);
  ok(s.v === 2 && s.gems === 6000 && s.coins === 60000 && s.frag === 0 && C.ownedCount(s) === 0,
    '初始存档 6000 钻 / 60000 金 / 0 卡 / 0 碎片');
  ok(!!s.shop && s.shop.firstBuy === false && s.shop.totalPaid === 0, '存档带 shop 字段');
  ok(C.sanitizeSave(null).gems === 6000, '坏档回退默认值（null）');

  // 阶段 A / B 之前的 v1 存档
  const v1 = {
    v: 1, seed: 20250101, gems: 5280, coins: 60300, sinceUR: 12, pulls: 20, stageCleared: 2, battles: 5,
    cards: { houzi: { n: 2, frag: 5 }, sun_wukong: { n: 1, frag: 0 }, xiejiang: { n: 1, frag: 12 } },
    team: { front: ['xiejiang', null, null], back: ['houzi', null, null] }
  };
  const m = C.sanitizeSave(v1);
  ok(m.v === 2 && m.gems === 5280 && m.coins === 60300, 'v1 钻石/金币保留', m.gems + '/' + m.coins);
  ok(C.ownedCount(m) === 3 && m.cards.houzi.n === 2, 'v1 拥有卡保留', Object.keys(m.cards).join(','));
  ok(m.frag === 17, 'v1 每卡碎片汇总成通用池', 'frag=' + m.frag);
  ok(m.cards.houzi.lv === 1 && m.cards.houzi.star === 1 && m.cards.houzi.exp === 0, '新字段补默认值 lv/star/exp');
  ok(!!m.progress['1-1'] && !!m.progress['1-2'] && !m.progress['1-3'], 'v1 stageCleared=2 → 1-1/1-2 已通关');
  ok(m.progress['1-4A'] === undefined, '新关卡初始未通关');
  ok(m.team.front[0] === 'xiejiang' && m.team.back[0] === 'houzi', 'v1 队伍保留');
  ok(!!m.shop && m.shop.firstBuy === false, 'v1 缺 shop → 补默认');
  ok(m.sinceUR === 12 && m.pulls === 20, '保底计数与抽数保留');
  ok(C.stageUnlocked(m, D.stage('1-3')) === true && C.stageUnlocked(m, D.stage('1-4A')) === false, '迁移后解锁链正确');

  const dirty = C.sanitizeSave(Object.assign({}, v1, { myNote: 'hello', gems: 'oops', shop: { totalPaid: 'x' } }));
  ok(dirty.myNote === 'hello', '未知字段保留');
  ok(dirty.gems === 6000, '脏 gems 回退默认 6000', String(dirty.gems));
  ok(dirty.shop.totalPaid === 0, '脏 totalPaid 回退 0');

  const s2 = C.newSave(8181);
  for (let i = 0; i < 3; i++) C.gacha(s2, 10);
  const team = C.autoTeam(s2);
  s2.team = team;
  ok(C.teamSize(team) === 6, '一键最强组满 6 人');
  ok(team.front.filter(Boolean).every((id) => D.card(id).pos === 'front'), '前排优先放 pos=front', team.front.join(','));
  ok(C.teamPower(s2) > 0, '战力可计算', 'power=' + C.teamPower(s2));
  const t = { front: [null, null, null], back: [null, null, null] };
  C.assignSlot(t, 'nezha', 'front', 0);
  C.assignSlot(t, 'houzi', 'back', 2);
  C.assignSlot(t, 'houzi', 'front', 1);
  ok(t.front[1] === 'houzi' && t.back[2] === null, '换位：旧格清空');
  C.assignSlot(t, 'nezha', 'front', 1);
  ok(t.front[1] === 'nezha' && t.front[0] === 'houzi', '换位：自动互换', JSON.stringify(t.front));
  C.clearSlot(t, 'front', 0);
  ok(t.front[0] === null, '卸下');
}

// ------------------------------------------------------------------ 5. 关卡进度与奖励
section('5. 关卡解锁与首通/重刷奖励');
{
  const s = C.newSave(9001);
  ok(C.stageUnlocked(s, D.stage('1-1')) === true, '1-1 常开');
  ok(C.stageUnlocked(s, D.stage('1-2')) === false, '1-2 初始未解锁');

  ['1-1', '1-2', '1-3'].forEach((id) => C.applyStageReward(s, id));
  ok(C.stageCleared(s, '1-3'), '1-1→1-3 通关');
  ok(C.stageUnlocked(s, D.stage('1-4A')) && C.stageUnlocked(s, D.stage('1-4B')), '1-3 后 1-4A/1-4B 同时解锁');
  ok(!C.stageUnlocked(s, D.stage('1-5')), '1-5 尚未解锁');

  C.applyStageReward(s, '1-4A');
  ok(C.stageUnlocked(s, D.stage('1-5')), '通 1-4A 后解锁 1-5');
  ok(!C.stageCleared(s, '1-4B') && C.stageUnlocked(s, D.stage('1-4B')), '1-4B 仍可打（解锁但未通关）');

  ['1-5', '1-6', '1-7'].forEach((id) => C.applyStageReward(s, id));
  ok(C.stageUnlocked(s, D.stage('1-8A')) && C.stageUnlocked(s, D.stage('1-8B')), '1-7 后 1-8A/1-8B 解锁');
  ok(!C.stageUnlocked(s, D.stage('1-9')), '1-9 未解锁');
  C.applyStageReward(s, '1-8B');
  ok(C.stageUnlocked(s, D.stage('1-9')), '通 1-8B 后 1-9 解锁');
  C.applyStageReward(s, '1-9');
  ok(C.stageUnlocked(s, D.stage('1-10')) && !C.stageCleared(s, '1-10'), '1-9 后 Boss 解锁但未通关');

  const s2 = C.newSave(9002);
  s2.team = { front: ['houzi', null, null], back: [null, null, null] };
  s2.cards.houzi = { n: 1, lv: 1, star: 1, exp: 0 };
  const first = C.applyStageReward(s2, '1-1');
  ok(first.first === true && first.coins === 300 && first.gems === 20 && first.frag === 2 && first.exp === 60,
    '1-1 首通 300 金 / 20 钻 / 2 碎片 / 60 经验', JSON.stringify([first.coins, first.gems, first.frag, first.exp]));
  const again = C.applyStageReward(s2, '1-1');
  ok(again.first === false && again.coins === 120 && again.frag === 1 && again.gems === 0 && again.exp === 60,
    '1-1 重刷 120 金 / 1 碎片 / 60 经验', JSON.stringify([again.coins, again.gems, again.frag, again.exp]));
  ok(s2.cards.houzi.lv > 1, '结算经验让上阵卡升级', 'lv=' + s2.cards.houzi.lv);

  const s3 = C.newSave(9003);
  s3.team = { front: ['houzi', null, null], back: [null, null, null] };
  s3.cards.houzi = { n: 1, lv: 1, star: 1, exp: 0 };
  const f4a = C.applyStageReward(s3, '1-4A');
  ok(f4a.coins === 250 && f4a.gems === 25 && f4a.frag === 4, '1-4A 首通 250/25/4');
  const a4a = C.applyStageReward(s3, '1-4A');
  ok(a4a.coins === 100 && a4a.frag === 2, '1-4A 重刷 100 金 + 2 碎片');
  const f4b = C.applyStageReward(s3, '1-4B');
  ok(f4b.coins === 500 && f4b.gems === 15 && f4b.frag === 1, '1-4B 首通 500/15/1');
  const a4b = C.applyStageReward(s3, '1-4B');
  ok(a4b.coins === 250 && a4b.frag === 0, '1-4B 重刷 250 金');
  const f16 = C.applyStageReward(s3, '1-6');
  ok(f16.coins === 600 && f16.gems === 40 && f16.frag === 5 && f16.exp === 100, '1-6 精英首通 600/40/5/100 经验');
  const a16 = C.applyStageReward(s3, '1-6');
  ok(a16.coins === 200 && a16.frag === 2 && a16.exp === 100, '1-6 重刷 200/2/100 经验');

  const s4 = C.newSave(9004);
  s4.team = { front: ['houzi', null, null], back: [null, null, null] };
  s4.cards.houzi = { n: 1, lv: 1, star: 1, exp: 0 };
  const ownedBefore = C.ownedCount(s4);
  const boss1 = C.applyStageReward(s4, '1-10');
  ok(boss1.coins === 1000 && boss1.gems === 100 && boss1.exp === 180, '1-10 首通 1000/100/180 经验');
  ok(!!boss1.card && !!boss1.card.card && C.ownedCount(s4) === ownedBefore + 1, 'Boss 首通必掉 1 张新卡',
    boss1.card && boss1.card.card ? boss1.card.card.name : 'none');
  const boss2 = C.applyStageReward(s4, '1-10');
  ok(!boss2.card && boss2.coins === 400 && boss2.frag === 4 && boss2.exp === 180, '1-10 重刷 400 金 + 4 碎片，不再给卡');

  const s5 = C.newSave(9005);
  s5.team = { front: ['houzi', null, null], back: [null, null, null] };
  D.CARDS.forEach((c) => { s5.cards[c.id] = { n: 1, lv: 1, star: 1, exp: 0 }; });
  const fragBefore = s5.frag;
  const b5 = C.applyStageReward(s5, '1-10');
  ok(!!b5.card && b5.card.dup && s5.frag - fragBefore === 50, '全图鉴后 Boss 首通转 50 碎片', 'Δfrag=' + (s5.frag - fragBefore));
}

// ------------------------------------------------------------------ 6. 假内购
section('6. 商城（假内购）');
{
  const today = '2026-03-01';
  const s = C.newSave(7001);
  const gems0 = s.gems;
  const r1 = C.shopBuy(s, 'first', today);
  ok(!!r1 && r1.gems === 120 && s.gems === gems0 + 120, '首充 ¥6 到账 120 钻', 'gems=' + s.gems);
  ok(!!r1.card && !!r1.card.card && r1.card.card.rarity === 'SSR', '首充送 1 张 SSR',
    r1.card && r1.card.card ? r1.card.card.name : 'none');
  ok(s.shop.firstBuy === true && s.shop.totalPaid === 6, '首充只能买一次', 'totalPaid=' + s.shop.totalPaid);
  ok(C.shopBuy(s, 'first', today) === null, '首充不可重复购买');

  const s2 = C.newSave(7002);
  D.byRarity('SSR').forEach((c) => { s2.cards[c.id] = { n: 1, lv: 1, star: 1, exp: 0 }; });
  const r2 = C.shopBuy(s2, 'first', today);
  ok(!!r2.card && !!r2.card.card && r2.card.card.rarity !== 'SSR', 'SSR 齐了 → 给其他未拥有卡',
    r2.card && r2.card.card ? r2.card.card.rarity : 'none');

  const s3 = C.newSave(7003);
  D.CARDS.forEach((c) => { s3.cards[c.id] = { n: 1, lv: 1, star: 1, exp: 0 }; });
  const r3 = C.shopBuy(s3, 'first', today);
  ok(!!r3.card && r3.card.card === null && r3.card.frag === 40 && s3.frag === 40, '全图鉴 → 首充转 40 碎片');

  const s4 = C.newSave(7004);
  const table = [[6, 60], [30, 300], [68, 680], [128, 1280], [328, 3280], [648, 6480]];
  let tierOk = true, paid = 0;
  D.SHOP.gems.forEach((p, i) => {
    if (p.price !== table[i][0] || p.gems !== table[i][1]) tierOk = false;
    const g = s4.gems;
    const r = C.shopBuy(s4, p.id, today);
    if (!r || s4.gems !== g + p.gems) tierOk = false;
    paid += p.price;
  });
  ok(tierOk, '钻石 6 档价格与到账正确', D.SHOP.gems.map((p) => '¥' + p.price + '=' + p.gems).join(' '));
  ok(s4.shop.totalPaid === paid, '累计模拟充值记录', '¥' + s4.shop.totalPaid);

  const s5 = C.newSave(7005);
  const st0 = C.monthlyState(s5, today);
  ok(st0.active === false && st0.canClaim === false, '未买月卡不可领');
  const m1 = C.shopBuy(s5, 'monthly', today);
  ok(!!m1 && m1.gems === 300 && s5.shop.monthly.startDay === today && s5.shop.monthly.days === 30, '月卡立即 +300 钻、记 30 天');
  let st = C.monthlyState(s5, today);
  ok(st.active && st.left === 30 && st.canClaim, '购买当天可领', JSON.stringify(st));
  const gemsBefore = s5.gems;
  ok(C.shopClaimMonthly(s5, today) === 100 && s5.gems === gemsBefore + 100, '领今日 100 钻');
  ok(C.shopClaimMonthly(s5, today) === 0, '同一天不能重复领');
  st = C.monthlyState(s5, today);
  ok(st.claimedToday === true && st.canClaim === false, '今日已领标记');
  ok(C.shopClaimMonthly(s5, '2026-03-02') === 100, '次日可再领');
  ok(C.shopClaimMonthly(s5, '2026-03-02') === 0, '次日不能重复领');
  const st31 = C.monthlyState(s5, '2026-03-31');
  ok(st31.active === false && st31.canClaim === false, '30 天到期后不可再领', JSON.stringify(st31));
  ok(C.shopClaimMonthly(s5, '2026-03-31') === 0, '到期后领取返回 0');

  const s6 = C.newSave(7006);
  C.shopBuy(s6, 'monthly', today);
  ok(C.monthlyState(s6, '2026-03-06').left === 25, '剩余天数按日期递减（不补领）', 'left=' + C.monthlyState(s6, '2026-03-06').left);

  const s7 = C.newSave(7007);
  C.shopBuy(s7, 'monthly', today);
  C.shopBuy(s7, 'monthly', today);
  ok(s7.shop.monthly.days === 60 && s7.shop.totalPaid === 60, '月卡可续费（天数累加）', 'days=' + s7.shop.monthly.days);
}

// ------------------------------------------------------------------ 7. 图鉴奖励
section('7. 图鉴收集奖励');
{
  const s = C.newSave(8001);
  let st = C.codexState(s);
  ok(st.length === 5 && st.every((g) => !g.canClaim && !g.claimed), '0 张时 5 个里程碑都不可领');
  ok(C.claimCodex(s, '5') === 0, '未达标不能领');

  D.CARDS.slice(0, 5).forEach((c) => { s.cards[c.id] = { n: 1, lv: 1, star: 1, exp: 0 }; });
  st = C.codexState(s);
  ok(st[0].canClaim && !st[1].canClaim, '5 张时只有第一个里程碑可领');
  const g0 = s.gems;
  ok(C.claimCodex(s, '5') === 100 && s.gems === g0 + 100, '领取 100 钻');
  ok(C.claimCodex(s, '5') === 0, '不能重复领取（幂等）');
  ok(C.codexState(s)[0].claimed === true, '领取记录写进存档');

  D.CARDS.forEach((c) => { s.cards[c.id] = { n: 1, lv: 1, star: 1, exp: 0 }; });
  st = C.codexState(s);
  ok(st.filter((g) => g.canClaim).length === 4, '20 张时剩 10/15/20/全图鉴 可领', JSON.stringify(st.map((g) => g.canClaim)));
  let got = 0;
  ['10', '15', '20', 'all'].forEach((k) => { got += C.claimCodex(s, k); });
  ok(got === 100 + 100 + 100 + 200, '10/15/20 各 100 钻 + 全图鉴 200 钻', '共 ' + got);
  ok(C.claimCodex(s, 'all') === 0, '全图鉴奖励幂等');
  ok(C.codexState(s).every((g) => g.claimed), '全部里程碑已领');
}

// ------------------------------------------------------------------ 8. 战斗
section('8. 关卡战斗模拟（主线 12 节点）');
{
  const MAIN = ['1-1', '1-2', '1-3', '1-4A', '1-5', '1-6', '1-7', '1-8A', '1-9', '1-10'];
  const SEEDS = [3170, 20250101, 8888, 777, 12345, 4242, 909090, 555, 31337, 6060];

  function starUpTeam(save) {
    let changed = true, guard = 0;
    while (changed && guard++ < 60) {
      changed = false;
      const ids = ['front', 'back'].flatMap((p) => save.team[p]).filter(Boolean);
      ids.sort((a, b) => C.cardPower(save, b) - C.cardPower(save, a));
      for (const id of ids) {
        const cost = C.starCost(save.cards[id].star || 1);
        if (cost > 0 && save.frag >= cost) { if (C.starUp(save, id)) { changed = true; break; } }
      }
    }
  }

  // 沿主线推进：每关打 N 场，然后用该关奖励推进（含升级/升星）再打下一关
  function campaign(teams, N) {
    const out = {};
    MAIN.forEach((id) => { out[id] = { win: 0, n: 0, rd: 0, bad: 0 }; });
    let lv = 0, power = 0, maxHitBoss = 0;
    SEEDS.forEach((seed, si) => {
      const save = C.newSave(seed);
      for (let i = 0; i < teams; i++) C.gacha(save, 10);
      save.team = C.autoTeam(save);
      MAIN.forEach((id, sIdx) => {
        const st = D.stage(id);
        for (let i = 0; i < N; i++) {
          const r = C.runBattle({
            allies: C.allyUnits(save.team, save), enemies: C.enemyUnits(st),
            seed: (seed * 7919 + sIdx * 104729 + i * 7) >>> 0
          });
          if (r.result === 'win') out[id].win++;
          out[id].n++;
          out[id].rd += r.rounds;
          if (r.rounds > 30 || r.rounds < 1) out[id].bad++;
          for (const ev of r.events) {
            if (ev.t === 'hit') {
              if (!isFinite(ev.dmg) || ev.dmg < 1 || !isFinite(ev.hp) || ev.hp < 0 || ev.hp > ev.maxHp) out[id].bad++;
              if (id === '1-10' && ev.target[0] !== 'e' && ev.dmg > maxHitBoss) maxHitBoss = ev.dmg;
            }
            if (ev.t === 'heal' && (!isFinite(ev.hp) || ev.hp > ev.maxHp)) out[id].bad++;
          }
        }
        C.applyStageReward(save, id);
        starUpTeam(save);
      });
      if (si === 0) {
        lv = save.cards[save.team.front[0]].lv;
        power = C.teamPower(save);
      }
    });
    out._lv = lv; out._power = power; out._maxHitBoss = maxHitBoss;
    return out;
  }

  const r1 = campaign(1, 40);
  const rows = MAIN.map((id) => `${id} ${pct(r1[id].win / r1[id].n)}/${(r1[id].rd / r1[id].n).toFixed(1)}r`);
  ok(MAIN.every((id) => r1[id].bad === 0), '全部关卡事件数值合法（无 NaN / 负血 / 超回合）');

  let normalOk = true, roundOk = true;
  MAIN.slice(0, 9).forEach((id) => {
    if (r1[id].win / r1[id].n < 0.9) normalOk = false;
    const avg = r1[id].rd / r1[id].n;
    if (avg < 3 || avg > 7) roundOk = false;
  });
  ok(normalOk, '1-1 ~ 1-9 胜率 ≥90%（10 组队伍 × 40 场）', rows.slice(0, 9).join('  '));
  ok(roundOk, '1-1 ~ 1-9 平均回合 3~7', MAIN.slice(0, 9).map((id) => (r1[id].rd / r1[id].n).toFixed(1)).join(' '));

  const boss = r1['1-10'];
  ok(boss.win / boss.n >= 0.55 && boss.win / boss.n <= 0.80, '1-10 Boss 首通胜率 55%~80%', pct(boss.win / boss.n));
  ok(boss.rd / boss.n >= 6 && boss.rd / boss.n <= 10, '1-10 平均回合 6~10', (boss.rd / boss.n).toFixed(1));
  ok(r1._maxHitBoss < 1650, 'Boss 单次最大承伤 < 1650（不秒杀前排 SR）', 'maxHit=' + r1._maxHitBoss);

  // 两条支线（1-4B / 1-8B）也要达到同样的通关标准
  function branchRate(branchId, idx, N) {
    let w = 0, n = 0, rd = 0;
    SEEDS.forEach((seed) => {
      const save = C.newSave(seed);
      C.gacha(save, 10);
      save.team = C.autoTeam(save);
      for (let s = 0; s < idx; s++) { C.applyStageReward(save, MAIN[s]); starUpTeam(save); }
      const st = D.stage(branchId);
      for (let i = 0; i < N; i++) {
        const r = C.runBattle({ allies: C.allyUnits(save.team, save), enemies: C.enemyUnits(st), seed: (seed * 7919 + i * 7) >>> 0 });
        if (r.result === 'win') w++;
        rd += r.rounds; n++;
      }
    });
    return { win: w / n, rd: rd / n };
  }
  const b4b = branchRate('1-4B', 3, 40);
  const b8b = branchRate('1-8B', 7, 40);
  ok(b4b.win >= 0.9, '1-4B 支线胜率 ≥90%', pct(b4b.win) + ' / ' + b4b.rd.toFixed(1) + ' 回合');
  ok(b8b.win >= 0.9, '1-8B 支线胜率 ≥90%', pct(b8b.win) + ' / ' + b8b.rd.toFixed(1) + ' 回合');

  const r2 = campaign(2, 30);
  ok(r2['1-10'].win / r2['1-10'].n >= 0.9, '1-10 20 张 + 升星队伍胜率 ≥90%', pct(r2['1-10'].win / r2['1-10'].n));
  ok(r2._power > r1._power, '推进后战力提升', r1._power + ' → ' + r2._power);
  ok(r1._lv > 1, '推进后等级提升（首通结算给经验）', 'lv=' + r1._lv);

  // 怒气：第 3 次行动必放技能 → 1-1 每场都能看到技能
  const sv = C.newSave(20250101);
  C.gacha(sv, 10);
  sv.team = C.autoTeam(sv);
  let skillIn3 = 0;
  for (let i = 0; i < 20; i++) {
    const r = C.runBattle({ allies: C.allyUnits(sv.team, sv), enemies: C.enemyUnits(D.stage('1-1')), seed: 100 + i });
    if (r.events.some((e) => e.t === 'skill')) skillIn3++;
  }
  ok(skillIn3 === 20, '1-1 每场都能看到技能演出', skillIn3 + '/20');

  // 20 张卡技能全部能触发（对木桩）
  const dummy = { id: 'T', name: '木桩', enemies: [{ name: '木桩', art: 'enemy_boss.webp', hp: 999999, atk: 1, pos: 'front' }] };
  const cast = new Set();
  for (let c = 0; c < D.CARDS.length; c++) {
    const card = D.CARDS[c];
    const mates = ['laogui', 'xiejiang', 'xiabing', 'houzi', 'tianbing'].filter((x) => x !== card.id).slice(0, 5);
    const front = [card.pos === 'front' ? card.id : mates[0], mates[1], mates[2]];
    const back = [card.pos === 'front' ? mates[3] : card.id, mates[4], mates[0]];
    const r = C.runBattle({
      allies: C.allyUnits({ front, back }, null), enemies: C.enemyUnits(dummy), seed: 600 + c, maxRounds: 12
    });
    r.events.forEach((ev) => { if (ev.t === 'skill') cast.add(ev.name); });
  }
  ok(cast.size === 20, '20 张卡技能全部能触发', '触发 ' + cast.size + ' / 20');

  // 等级/星级进入战斗属性
  const sA = C.newSave(1), sB = C.newSave(1);
  sA.cards.houzi = { n: 1, lv: 1, star: 1, exp: 0 };
  sB.cards.houzi = { n: 1, lv: 10, star: 3, exp: 0 };
  sA.team = { front: [null, null, null], back: ['houzi', null, null] };
  sB.team = { front: [null, null, null], back: ['houzi', null, null] };
  const ua = C.allyUnits(sA.team, sA)[0], ub = C.allyUnits(sB.team, sB)[0];
  ok(ub.hp > ua.hp && ub.atk > ua.atk, '战斗使用成长后的最终属性', `${ua.hp}/${ua.atk} → ${ub.hp}/${ub.atk}`);

  const t0 = Date.now();
  for (let i = 0; i < 200; i++) {
    C.runBattle({ allies: C.allyUnits(sv.team, sv), enemies: C.enemyUnits(D.stage('1-5')), seed: i });
  }
  ok(Date.now() - t0 < 4000, '200 场模拟耗时合理', (Date.now() - t0) + 'ms');
}

// 玩家实际会做的决策：换站位、换队友。用同 seed 对照验证生命和命中对象，而不只查标签。
section('8b. 站位与职业诀（实战事件对照）');
{
  const team = (f, b = []) => C.allyUnits({front:f, back:b}, null);
  const enemies = (positions, n = 150) => C.enemyUnits({enemies:positions.map((pos,i) => ({
    name:'陪练'+i, hp:100000, atk:n, pos, art:'enemy_minion.webp'
  }))});
  const fight = (allies, foes, maxRounds=1) => C.runBattle({allies, enemies:foes, maxRounds, seed:57});
  const hit = (s, uid) => s.events.filter(e => e.t==='hit' && e.uid===uid);
  const e = enemies(['front','back']);
  const backshot = fight(team([],['erlang']),e);
  const frontshot = fight(team([],['erlang']),enemies(['front']));
  ok(hit(backshot,'b0')[0].target==='e1' && hit(frontshot,'b0')[0].target==='e0',
    '射手普攻：有后排绕前，无后排不空打');
  const mfg = team(['tieshan','nezha','tianbing']);
  const tagged = fight(mfg,e);
  const untagged = fight(mfg.map(u => u.cardId==='tieshan' ? {...u, role:null} : u),e);
  const etched = hit(tagged,'f0')[0], broken = hit(tagged,'f1')[0], clean = hit(tagged,'f2')[0];
  ok(etched.marked && !broken.marked && broken.dmg >= hit(untagged,'f1')[0].dmg*1.29 &&
     broken.hp===etched.hp-broken.dmg && clean.dmg===hit(untagged,'f2')[0].dmg,
    '术留下的印只增幅下一次斗系普攻，伤害实际扣血，第二名斗系不重复受益');
  const foes = enemies(['front','front'],85), tanks = team(['xiejiang']);
  const guard = fight(tanks,foes,2);
  const control = fight(tanks.map(u=>({...u,role:null})),foes,2);
  const guarded = hit(guard,'e0'), controlFirst = hit(control,'e0');
  ok(guarded.length===2 && guarded.every((x,i)=>x.guarded && x.dmg<controlFirst[i].dmg) &&
     hit(guard,'e1').every((x,i)=>!x.guarded && x.dmg===hit(control,'e1')[i].dmg) &&
     !hit(fight(team([],['xiejiang']),foes),'e0')[0].guarded,
    '护将放前排每回合真减一次伤；同回合第二击、护将移去后排都不触发');
  const support = (slot) => {
    const r=[null,null,null]; r[slot]='benboerba';
    return fight(team(['tianbing'],r),enemies(['front']),2);
  };
  const beside=support(0), away=support(1), heal=beside.events.filter(x=>x.t==='heal');
  ok(heal.length===1 && heal[0].target==='f0' && heal[0].amount===29 &&
     beside.left.ally>away.left.ally && !away.events.some(x=>x.t==='heal'),
    '辅将普攻后只照应同列伤员；换列就没有这笔治疗，满血不刷治疗数字');
  const bossUnits=C.enemyUnits(D.stage('1-10'));
  const defend=team(['laogui','xiejiang'],['nvwa']);
  // 高血量仅用于保证双方能经历第三次行动，技能、目标选择、回放均走正式引擎。
  const siege=fight(defend.map(u=>({...u,hp:99999,maxHp:99999})),bossUnits,3);
  const cast=siege.events.findIndex(x=>x.t==='skill'&&x.uid==='e0'&&x.name==='混世横扫');
  const end=siege.events.findIndex((x,i)=>i>cast&&x.t==='actEnd'&&x.uid==='e0');
  ok(cast>0 && siege.events.slice(0,cast).filter(x=>x.t==='act'&&x.uid==='e0').length===2 &&
     siege.events.slice(cast,end).filter(x=>x.t==='hit').map(x=>x.target).join(',')==='f0,f1',
    '魔王第三次行动横扫实际存活的前排，不提前、不穿后排');
  ok(D.CARDS.every(c=>C.roleTactic(c.role)?.desc) &&
     JSON.stringify(tagged)===JSON.stringify(fight(mfg,e)) &&
     !mfg.some(u=>u.marked||u.guardRound) && !e.some(u=>u.marked),
    '职业说明覆盖整卡池；同种子同阵容可重播，法印和金身不会污染下一场');
}

// ------------------------------------------------------------------ 9. 静态扫描
section('9. 静态扫描（离线 / CSP / 无内联 / Android 接入）');
{
  const must = ['index.html', 'style.css', 'data.js', 'core.js', 'app.js', 'battle.js'];
  const missing = must.filter((f) => !fs.existsSync(path.join(SX, f)));
  ok(missing.length === 0, '交付文件齐全', missing.join(','));

  const html = fs.readFileSync(path.join(SX, 'index.html'), 'utf8');
  const jsFiles = ['data.js', 'core.js', 'app.js', 'battle.js'];
  const css = fs.readFileSync(path.join(SX, 'style.css'), 'utf8');

  const cspMatch = html.match(/<meta[^>]+http-equiv=["']Content-Security-Policy["'][^>]*content=(["'])([\s\S]*?)\1/i);
  ok(!!cspMatch, 'index.html 有 CSP meta');
  const expected = ["default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "media-src 'self' blob:", "connect-src 'none'", "base-uri 'none'", "form-action 'none'"];
  if (cspMatch) {
    const lacking = expected.filter((d) => cspMatch[2].indexOf(d) < 0);
    ok(lacking.length === 0, 'CSP 指令与 v4 一致', lacking.join(' | '));
  }

  ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'index.html 无内联 <script>');
  ok(!/<style[\s>]/i.test(html), 'index.html 无 <style> 块');
  ok(!/\sstyle\s*=\s*["']/i.test(html), 'index.html 无内联 style 属性');
  ok(!/\son[a-z]+\s*=\s*["']/i.test(html), 'index.html 无内联事件属性');

  const scanFiles = [['index.html', html], ['style.css', css]].concat(jsFiles.map((f) => [f, fs.readFileSync(path.join(SX, f), 'utf8')]));
  const all = scanFiles.map((f) => f[1]).join('\n');

  let httpHits = [];
  scanFiles.forEach(([name, text]) => {
    text.split('\n').forEach((line, i) => { if (/https?:\/\//i.test(line)) httpHits.push(name + ':' + (i + 1)); });
  });
  ok(httpHits.length === 0, '无 http(s):// 外链（全部本地资源）', httpHits.join(' '));
  ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource/.test(all), '无 fetch / XHR / WebSocket');

  let badApi = [];
  scanFiles.forEach(([name, text]) => {
    if (/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(text)) badApi.push(name + ':html-injection');
    if (/\beval\s*\(|new\s+Function\s*\(|setTimeout\s*\(\s*["']/.test(text)) badApi.push(name + ':eval');
  });
  ok(badApi.length === 0, '无 innerHTML / eval / new Function', badApi.join(' '));

  let refs = [], m;
  const reSrc = /(?:src|href)\s*=\s*["']([^"']+)["']/g;
  while ((m = reSrc.exec(html))) refs.push(m[1]);
  const reCss = /url\(\s*["']?([^"')]+)["']?\s*\)/g;
  while ((m = reCss.exec(css))) refs.push(m[1]);
  const reJs = /["']((?:art\/)?[A-Za-z0-9_]+\.(?:webp|png|jpg|js|css))["']/g;
  jsFiles.forEach((f) => {
    const text = fs.readFileSync(path.join(SX, f), 'utf8');
    while ((m = reJs.exec(text))) refs.push(m[1]);
  });
  let badRefs = [];
  refs.forEach((r) => {
    if (/^(data:|blob:|#)/.test(r)) return;
    const qOnly = ['extra_stone.webp', 'extra_celestial.webp'].includes(r) && fs.existsSync(path.join(SX, 'art', 'q', r));
    if (!qOnly && !fs.existsSync(path.join(SX, r)) && !fs.existsSync(path.join(SX, 'art', r))) badRefs.push(r);
  });
  ok(badRefs.length === 0, '引用的本地文件都存在', Array.from(new Set(badRefs)).join(','));
  const qFiles = D.CARDS.map(c => c.art).concat(['enemy_minion.webp','enemy_boss.webp','extra_stone.webp','extra_celestial.webp']);
  const qPaths = qFiles.map(f => path.join(SX, 'art', 'q', f));
  const hashes = qPaths.filter(f => fs.existsSync(f)).map(f => require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex'));
  ok(hashes.length === qFiles.length && new Set(hashes).size === qFiles.length, 'Q版24张独立素材齐全');

  const dataText = fs.readFileSync(path.join(SX, 'data.js'), 'utf8');
  ok(D.CARDS.filter((c) => dataText.indexOf(c.art) < 0).length === 0, 'data.js 卡面贴图齐全');
  ok(!/hearthstone|炉石/i.test(all), '无炉石标识/字样');

  // Android 接入点（B8）
  const sxA = path.join(ROOT, 'app/src/main/java/com/z2846852/better/SXActivity.java');
  const manifest = fs.readFileSync(path.join(ROOT, 'app/src/main/AndroidManifest.xml'), 'utf8');
  const mainJava = fs.readFileSync(path.join(ROOT, 'app/src/main/java/com/z2846852/better/MainActivity.java'), 'utf8');
  ok(fs.existsSync(sxA), 'SXActivity.java 存在');
  if (fs.existsSync(sxA)) {
    const ja = fs.readFileSync(sxA, 'utf8');
    ok(/assets\/shenxian\/index\.html/.test(ja) && /\/assets\/shenxian\//.test(ja), 'SXActivity 入口与白名单指向 assets/shenxian/');
    ok(/SXHaptics/.test(ja) && /SXApp/.test(ja), 'SXActivity 桥接 SXHaptics / SXApp');
  }
  ok(/\.SXActivity/.test(manifest), 'Manifest 注册 SXActivity');
  ok(/shenxian/.test(mainJava) && /SXActivity\.class/.test(mainJava), 'MainActivity 大厅入口指向 shenxian');
  ok(fs.existsSync(path.join(ROOT, 'app/src/main/res/drawable/shenxian_icon.xml')), 'shenxian_icon.xml 存在');
}

// ------------------------------------------------------------------ 汇总
console.log('\n================================');
console.log(`通过 ${passes} 项，失败 ${fails} 项`);
if (fails > 0) {
  console.log('结论：FAILED');
  process.exit(1);
}
console.log('结论：ALL PASS');
