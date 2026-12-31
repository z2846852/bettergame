'use strict';
// v4 core rules + save compatibility tests (pure Node, no extra deps)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../app/src/main/assets/v4');
const D = require(path.join(root, 'data.js'));
const C = require(path.join(root, 'core.js'));

let count = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); count++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); count++; };
const near = (a, b, msg) => { assert.ok(Math.abs(a - b) < 1e-9, msg + ` (${a} vs ${b})`); count++; };

function memoryStorage(initial) {
  const map = Object.assign({}, initial || {});
  const keysTouched = [];
  return {
    map, keysTouched,
    getItem(k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null; },
    setItem(k, v) { keysTouched.push(k); map[k] = String(v); },
    removeItem(k) { delete map[k]; }
  };
}

// ============ A. formulas ============
ok(D.ENCOUNTERS.e1.enemies.length === 2 && D.ENCOUNTERS.boss.enemies[0].id === 'boss', 'encounter data');
ok(D.HERO_ORDER.length === 3 && D.CARDS.k_18 && !D.CARDS.k_19, 'hero and card data present');
ok(C.comboMultiplier(1) === 1, 'combo 1st x1');
eq(C.comboMultiplier(2), 1.15, 'combo 2nd = 1.15');
eq(C.comboMultiplier(3), 1.25, 'combo 3rd = 1.25');
eq(C.comboMultiplier(4), 1.25, 'combo caps at 1.25');
eq(C.comboMultiplier(99), 1.25, 'combo cap holds');
ok(C.stompMultiplier(true) === 1.25 && C.stompMultiplier(false) === 1, 'stomp multiplier');
const minDmg = C.computeDamage({ atk: 1, mul: 0.8, def: 999, crit: false, comboHits: 1, stomp: false }).dmg;
eq(minDmg, 1, 'damage floor is 1');
eq(C.computeDamage({ atk: 20, mul: 1, def: 0, crit: false, comboHits: 1, stomp: true }).dmg, 25, 'stomp +25%');
eq(C.computeDamage({ atk: 20, mul: 1, def: 0, crit: false, comboHits: 1, stomp: false }).dmg, 20, 'no stomp no bonus');
eq(C.computeDamage({ atk: 14, mul: 1, def: 0, crit: false, comboHits: 2 }).dmg, Math.round(14 * 1.15), 'combo applies in dmg');
eq(C.computeDamage({ atk: 14, mul: 1, def: 0, crit: true, comboHits: 1 }).dmg, Math.round(14 * 1.5), 'crit x1.5');
near(C.critChance(0), 0.05, 'base crit 5%');
ok(C.critChance(0.2) > 0.249999 && C.critChance(0.2) < 0.250001, 'crit adds bonus');
eq(C.critChance(0.35), 0.40, 'crit cap 0.40');
eq(C.critChance(1), 0.40, 'crit cap hard');
eq(C.critMultiplier(), 1.5, 'crit multiplier 1.5');
{
  const u = { hp: 50, shield: 10, alive: true };
  let r = C.applyDamage(u, 4);
  ok(u.shield === 6 && u.hp === 50 && r.hpLost === 0, 'shield absorbs partial');
  r = C.applyDamage(u, 20);
  ok(u.shield === 0 && u.hp === 50 && r.dead === false, 'overkill on shield does not pierce hp');
  r = C.applyDamage(u, 7);
  ok(u.hp === 43 && r.hpLost === 7, 'no shield means hp loss');
  C.applyDamage(u, 999);
  ok(u.hp === 0 && u.alive === false && r.dead === false && u.alive === false, 'lethal sets dead state');
}
{
  // 同帧双亡：敌方全灭优先判胜
  const s = C.defaultSave(0);
  const d = C.createDuel(s, 'e1', { seed: 'tie' });
  d.enemies.forEach(e => { e.hp = 0; e.alive = false; });
  d.heroes[0].hp = 0; d.heroes[0].alive = false; d.heroes[0].down = true;
  eq(C.checkEnd(d), 'won', 'enemy wipe wins on same frame');
}
ok(C.heroStats('h_main', 1).hp === 120 && C.heroStats('h_main', 1).atk === 14, 'hero base stats');
eq(C.heroStats('h_main', 20).hp, Math.round(120 * (1 + 0.09 * 19)), 'hero hp growth');
eq(C.expToNext(1), 72, 'exp curve 60+12*lv');
eq(C.cardUpgradeCost(1), 15, 'upgrade cost lv1->2');
eq(C.cardUpgradeCost(2), 22, 'upgrade cost lv2->3');
near(C.cardPower(1), 1, 'card power lv1');
near(C.cardPower(3), 1.16, 'card power lv3');

// ============ B. turns / draws / shuffle ============
{
  const s = C.defaultSave(0);
  const d = C.createDuel(s, 'e1', { seed: 'turn-test' });
  eq(d.hand.length, 3, 'opening hand 3');
  eq(d.ap, 2, 'turn 1 AP = 2');
  ok(C.moveHero(d, 2) === true, 'move costs 1 AP');
  eq(d.ap, 1, 'AP after move = 1');
  ok(C.moveHero(d, 1) === false, 'second move rejected');
  eq(d.ap, 1, 'rejected move does not spend AP');
  C.endTurn(d);
  eq(d.ap, 2, 'AP resets to 2, never accumulates');
  eq(d.hand.length, 4, 'turn 2 draws 1');
  C.endTurn(d);
  eq(d.hand.length, 5, 'turn 3 hand = 5');
  C.endTurn(d); C.endTurn(d); C.endTurn(d);
  eq(d.hand.length, 5, 'hand capped at 5');
  eq(d.ap, 2, 'AP stays 2 after many turns');
  eq(C.drawCards(d, 10).length, 0, 'cannot draw above hand cap');
  ok(d.ap >= 0, 'AP never negative');
}
{
  // 牌库抽空 -> 按 seed 洗回弃牌堆
  const s = C.defaultSave(0);
  const d = C.createDuel(s, 'e1', { seed: 'shuffle-test' });
  d.deck = []; d.discard = [{ uid: 'c1', cid: 'k_01' }, { uid: 'c2', cid: 'k_02' }];
  d.hand = [];
  const drawn = C.drawCards(d, 1);
  eq(drawn.length, 1, 'reshuffles discard when deck empty');
  ok(d.discard.length === 0 && d.deck.length === 1, 'discard moved back to deck');
}
{
  const arr = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const a = C.shuffle(arr, C.makeRng('same-seed'));
  const b = C.shuffle(arr, C.makeRng('same-seed'));
  eq(a, b, 'same seed same shuffle');
  const s = C.defaultSave(0);
  const d1 = C.createDuel(s, 'e1', { seed: 'fixed' });
  const d2 = C.createDuel(s, 'e1', { seed: 'fixed' });
  eq(d1.deck.map(c => c.cid), d2.deck.map(c => c.cid), 'same seed same deck order');
  eq(d1.hand.map(c => c.cid), d2.hand.map(c => c.cid), 'same seed same opening hand');
}

// ============ C. save compatibility ============
eq(C.KEY, 'better.v4.v1', 'save key');
eq(C.PREFS_KEY, 'better.v4.prefs.v1', 'prefs key');
{
  const st = memoryStorage({ 'better.v4.v1': '{"v":1}' });
  const loaded = C.loadSave(st);
  ok(loaded.readonly === false, 'empty save loads writable');
  const s = loaded.save;
  eq(s.v, 1, 'v kept');
  eq(s.wallet.coin, 0, 'default coin 0');
  eq(s.wallet.starShard, 0, 'default shard 0');
  eq(s.roster.h_main.lv, 1, 'default hero lv 1');
  eq(s.roster.h_main.exp, 0, 'default hero exp 0');
  ok(s.cards.k_01 && s.cards.k_01.lv === 1, 'starter cards present');
  eq(Object.keys(s.cards).length, 12, 'starter owns 12 cards');
  eq(s.deck.cards.length, 12, 'default deck 12 cards');
  eq(s.progress.zone && typeof s.progress.zone, 'object', 'progress zone default');
  eq(s.checkpoint.hp.h_main, 120, 'checkpoint hp default');
  eq(s.stats.wins, 0, 'stats default');
}
{
  const raw = { v: 1, futureX: 1, extra: { deep: 'keep' }, wallet: { coin: 5, mystery: 2 } };
  const st = memoryStorage({ 'better.v4.v1': JSON.stringify(raw) });
  const loaded = C.loadSave(st);
  eq(loaded.save.futureX, 1, 'unknown top field preserved');
  eq(loaded.save.wallet.mystery, 2, 'unknown nested field preserved');
  eq(loaded.save.wallet.coin, 5, 'known field kept');
  eq(loaded.save.extra.deep, 'keep', 'unknown object preserved');
  ok(C.writeSave(st, loaded.save), 'writable save saves');
  const parsed = JSON.parse(st.getItem(C.KEY));
  eq(parsed.futureX, 1, 'unknown field survives write');
  eq(parsed.wallet.mystery, 2, 'nested unknown field survives write');
}
{
  const raw = { v: 99, wallet: { coin: 1234 } };
  const st = memoryStorage({ 'better.v4.v1': JSON.stringify(raw) });
  const loaded = C.loadSave(st);
  ok(loaded.readonly === true, 'v:99 loads read-only');
  ok(String(loaded.warning).length > 0, 'v:99 shows warning');
  eq(C.writeSave(st, loaded.save), false, 'v:99 refuses write');
  eq(st.getItem(C.KEY), JSON.stringify(raw), 'v:99 storage untouched');
  eq(loaded.save.wallet.coin, 1234, 'v:99 data still readable');
}
{
  const st = memoryStorage({ 'better.v4.v1': '{"v":1}' });
  const loaded = C.loadSave(st);
  loaded.save.wallet.coin = 10;
  const original = st.setItem;
  st.setItem = () => { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; };
  eq(C.writeSave(st, loaded.save), false, 'quota error does not throw');
  eq(C.isWritePending(), true, 'quota marks pending retry');
  eq(loaded.save.wallet.coin, 10, 'memory state kept on quota error');
  st.setItem = original;
  ok(C.writeSave(st, loaded.save) === true, 'retry succeeds later');
  eq(C.isWritePending(), false, 'pending cleared after success');
  eq(JSON.parse(st.getItem(C.KEY)).wallet.coin, 10, 'retry persists memory state');
}
{
  const st = memoryStorage({ 'better.pulse.v1': 'pulse', 'virus2.progress': 'v2', 'other': 'x' });
  const loaded = C.loadSave(st);
  C.writeSave(st, loaded.save);
  const prefs = C.loadPrefs(st);
  prefs.sound = false;
  C.writePrefs(st, prefs);
  eq(st.getItem('better.pulse.v1'), 'pulse', 'pulse key untouched');
  eq(st.getItem('virus2.progress'), 'v2', 'virus2 key untouched');
  eq(st.getItem('other'), 'x', 'other key untouched');
  const touched = new Set(st.keysTouched);
  eq([...touched].sort(), [C.KEY, C.PREFS_KEY].sort(), 'only v4 keys touched');
  ok(C.loadPrefs(st).sound === false, 'prefs roundtrip');
}
{
  const s = C.defaultSave(0);
  const r1 = C.applyZoneClear(s, 'z1', 2);
  ok(r1.first === true && s.wallet.coin === 40 && s.wallet.starShard === 3, 'first clear rewards 40 coin + 3 shard');
  const r2 = C.applyZoneClear(s, 'z1', 1);
  ok(r2.first === false && s.wallet.coin === 40 && s.wallet.starShard === 3, 'first clear reward idempotent');
  eq(s.progress.zone.z1.clears, 2, 'clears increments twice');
  eq(s.progress.zone.z1.stars, 2, 'stars keep max');
  eq(s.progress.zone.z1.cleared, true, 'zone marked cleared');
}
{
  // 首通必掉卡；卡池空则 +15 金币；重打 40% 金币不再给卡
  const s = C.defaultSave(0);
  const r1 = C.finishZoneClear(s, 'z1', 3, C.makeRng('zone-1'));
  ok(r1.first === true && !!r1.cardId && s.wallet.coin === 40 + 60, 'boss first clear gives coin + card');
  ok(s.wallet.starShard === 3, 'boss first clear gives star shards');
  ok(r1.expBonus > 0, 'first clear grants +80% exp bonus');
  const afterFirst = s.wallet.coin;
  const r2 = C.finishZoneClear(s, 'z1', 2, C.makeRng('zone-2'));
  ok(r2.first === false && r2.cardId === null, 'replay gives no card');
  eq(s.wallet.coin - afterFirst, Math.round(60 * 0.4), 'replay gives 40% gold');
  eq(s.progress.zone.z1.stars, 3, 'replay keeps max stars');
}
{
  // 卡牌强化 1->3、+8% 效果、金币不足失败
  const s = C.defaultSave(0);
  s.wallet.coin = 100;
  ok(C.upgradeCard(s, 'k_01') === true && s.cards.k_01.lv === 2, 'upgrade to lv2');
  eq(s.wallet.coin, 85, 'lv1->2 costs 15');
  ok(C.upgradeCard(s, 'k_01') === true && s.cards.k_01.lv === 3, 'upgrade to lv3');
  eq(s.wallet.coin, 63, 'lv2->3 costs 22');
  eq(C.upgradeCard(s, 'k_01'), false, 'lv3 is max');
  eq(C.upgradeCard(s, 'k_main'), false, 'signature not upgradable');
  s.wallet.coin = 0;
  eq(C.upgradeCard(s, 'k_02'), false, 'upgrade needs coin');
}
{
  // 牌组编辑 9 张、同名最多 2 张、未拥有拒绝
  const s = C.defaultSave(0);
  const spells = ['k_01', 'k_01', 'k_02', 'k_03', 'k_04', 'k_05', 'k_06', 'k_07', 'k_08'];
  ok(C.setDeck(s, spells) === true, 'valid 9-card deck accepted');
  eq(s.deck.cards.length, 12, 'deck = 3 signatures + 9 spells');
  eq(C.setDeck(s, ['k_01', 'k_01', 'k_01', 'k_02', 'k_03', 'k_04', 'k_05', 'k_06', 'k_07']), false, 'max 2 copies per spell');
  eq(C.setDeck(s, ['k_01', 'k_02', 'k_03', 'k_04', 'k_05', 'k_06', 'k_07', 'k_08']), false, 'needs exactly 9 spells');
  eq(C.setDeck(s, ['k_13', 'k_02', 'k_03', 'k_04', 'k_05', 'k_06', 'k_07', 'k_08', 'k_10']), false, 'cannot use unowned card');
}
{
  // 升级经验、等级上限
  const s = C.defaultSave(0);
  eq(C.addExp(s, 'h_main', 72), 1, '72 exp -> lv2');
  eq(s.roster.h_main.lv, 2, 'level increments');
  eq(s.roster.h_main.exp, 0, 'exp remainder kept');
  s.roster.h_main.lv = 20; s.roster.h_main.exp = 0;
  eq(C.addExp(s, 'h_main', 99999), 0, 'level cap 20');
  eq(s.roster.h_main.exp, 0, 'overflow exp discarded at cap');
}

// ============ D. battle simulation ============
{
  const save = C.defaultSave(0);
  const run = () => {
    const d = C.createDuel(save, 'e1', { seed: 'v4-auto-1' });
    let guard = 0;
    while (d.phase === 'player' && guard++ < 200) C.aiTurn(d);
    return d;
  };
  const d1 = run();
  eq(d1.phase, 'won', 'auto AI clears encounter 1');
  ok(d1.turn < 60, 'encounter 1 finishes in reasonable turns');
  const snap1 = C.snapshot(d1);
  const d2 = run();
  eq(C.snapshot(d2), snap1, 'encounter 1 result deterministic for fixed seed');
  ok(d1.heroes.some(h => h.hp < h.maxHp), 'enemies actually dealt damage');
  ok(d1.enemies.every(e => !e.alive), 'all encounter 1 enemies defeated');
}
{
  // 踩踏 1.25 + 压制 + 落回地面；非高台不可踩踏
  const save = C.defaultSave(0);
  const d = C.createDuel(save, 'e1', { seed: 'v4-stomp' });
  d.rng = () => 0.99; // disable crit
  const hero = d.heroes[0];
  const target = d.enemies[0];
  target.col = 6; target.row = 0;
  hero.col = 5; hero.row = 0;
  eq(C.stomp(d, target.uid), false, 'stomp requires high ground');
  hero.row = 1;
  const before = target.hp;
  eq(C.stomp(d, target.uid), true, 'stomp from high ground succeeds');
  eq(target.hp, before - 18, 'stomp dmg = round(14 * 1.25)');
  eq(target.stunNext, true, 'stomp stuns target next turn');
  ok(hero.row === 0 && hero.col === 6, 'hero lands on target column ground');
  eq(d.stomps, 1, 'stomp counted');
  ok(d.ap === 1 && d.usedStomp === true, 'stomp costs 1 AP once');
  eq(C.stomp(d, target.uid), false, 'stomp limited to once per turn');
}
{
  // 卡牌：护盾上限 30、AP 饮料、抽牌、延迟陷阱、高台加成
  const save = C.defaultSave(0);
  const d = C.createDuel(save, 'e1', { seed: 'v4-cards' });
  d.hand = [{ uid: 'x1', cid: 'k_03' }];
  eq(C.playCard(d, 0, null), true, 'shield card plays without target');
  eq(d.heroes[0].shield, 4, 'k_03 gives 4 shield');
  d.ap = 2;
  d.hand = [{ uid: 'x2', cid: 'k_12' }];
  eq(C.playCard(d, 0, null), true, 'energy drink cost 0');
  eq(d.ap, 3, 'k_12 adds +1 AP');
  d.hand = [{ uid: 'x3', cid: 'k_main' }];
  eq(C.playCard(d, 0, d.enemies[0].uid), false, 'signature locked to its hero');
  d.hand = [{ uid: 'x4', cid: 'k_07' }];
  d.heroes[0].col = 3; d.enemies[0].col = 8; d.enemies[0].hp = 64; d.enemies[0].baseDef = 0;
  eq(C.playCard(d, 0, d.enemies[0].uid), false, 'out of range rejected');
  d.enemies[0].col = 6;
  eq(C.playCard(d, 0, d.enemies[0].uid), true, 'in-range card hits');
  ok(d.enemies[0].hp < 64, 'target took damage');
  // 破甲 debuff
  d.ap = 2; d.hand = [{ uid: 'x5', cid: 'k_14' }];
  d.heroes[0].col = 5; d.enemies[1].col = 6; d.enemies[1].baseDef = 2; d.enemies[1].defMod = 0; d.enemies[1].defModTurns = 0;
  eq(C.playCard(d, 0, d.enemies[1].uid), true, 'armor break hits');
  eq(d.enemies[1].defMod, -2, 'def down applied');
  ok(d.enemies[1].defModTurns >= 1, 'def down has duration');
  // 陷阱延迟伤害
  d.ap = 2; d.hand = [{ uid: 'x6', cid: 'k_10' }];
  d.heroes[0].col = 5; d.enemies[0].col = 5.5; d.enemies[0].col = 6;
  const hpBeforeTrap = d.enemies[0].hp;
  eq(C.playCard(d, 0, d.enemies[0].uid), true, 'trap placed');
  ok(d.enemies[0].pendingDmg === 10, 'trap pending 10');
  eq(d.enemies[0].hp, hpBeforeTrap, 'trap does not hit immediately');
  if (d.phase === 'player') C.endTurn(d);
  ok(d.enemies[0].hp <= hpBeforeTrap - 10 || !d.enemies[0].alive, 'trap resolves next turn');
}

// ============ E. boss ============
{
  const save = C.defaultSave(0);
  const d = C.createDuel(save, 'boss', { seed: 'v4-boss' });
  const boss = d.enemies.filter(e => e.defId === 'boss')[0];
  ok(!!boss && boss.maxHp === 380, 'boss hp 380');
  C.damageEnemy(d, boss, 380 - 229);
  ok(d.bossPhase === 1 && boss.hp === 229, 'boss stays phase 1 above 60%');
  C.damageEnemy(d, boss, 2);
  ok(boss.hp === 227 && d.bossPhase === 2, 'boss enters phase 2 at <= 60% hp');
  ok(d.banner && d.banner.indexOf('融化') >= 0, 'phase banner mentions melt');
  ok(d.events.some(e => e.type === 'phase'), 'phase event emitted');
}
{
  const save = C.defaultSave(0);
  const d = C.createDuel(save, 'boss', { seed: 'v4-boss-summon' });
  C.endTurn(d);
  eq(d.enemies.length, 1, 'no summon on turn 1');
  C.endTurn(d);
  ok(d.enemies.length === 2 && d.enemies.some(e => e.defId === 'mini'), 'boss summons minion every 2 turns');
  for (let i = 0; i < 10; i++) C.endTurn(d);
  const minions = d.enemies.filter(e => e.defId === 'mini' && e.alive).length;
  ok(minions <= 3, 'boss keeps at most 3 minions');
}
{
  // 齿轮龟每 2 回合 +8 护盾；蝙蝠打队尾且免疫高台
  const save = C.defaultSave(0);
  const d = C.createDuel(save, 'elite', { seed: 'v4-elite' });
  const turtle = d.enemies.filter(e => e.defId === 'turtle')[0];
  C.endTurn(d);
  eq(turtle.shield, 0, 'turtle no shield on turn 1');
  C.endTurn(d);
  ok(turtle.shield >= 8 || !turtle.alive, 'turtle gains 8 shield every 2 turns');
  ok(D.ENEMIES.bat.targetTail && D.ENEMIES.bat.immuneHigh, 'bat data flags');
}

// ============ F. static scan ============
{
  const files = fs.readdirSync(root).filter(f => fs.statSync(path.join(root, f)).isFile());
  for (const need of ['index.html', 'style.css', 'palette.js', 'data.js', 'core.js', 'render.js', 'app.js']) {
    ok(files.includes(need), `file exists: ${need}`);
  }
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  ok(/<meta\s+http-equiv=["']Content-Security-Policy["']/i.test(html), 'CSP meta present');
  for (const part of ["default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "connect-src 'none'", "base-uri 'none'", "form-action 'none'"]) {
    ok(html.includes(part), `CSP directive: ${part}`);
  }
  const scriptTags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  ok(scriptTags.length >= 4, 'scripts referenced');
  for (const m of scriptTags) {
    ok(/src=["'][^"']+["']/.test(m[1]), 'script tag has src');
    ok(m[2].trim() === '', 'no inline script body');
  }
  ok(!/<style\b/i.test(html), 'no inline style tag');
  const refs = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/gi)].map(m => m[1]);
  for (const r of refs) {
    ok(!/^(?:https?:|\/\/|data:)/i.test(r), `local reference only: ${r}`);
    ok(fs.existsSync(path.join(root, r)), `referenced file exists: ${r}`);
  }
  for (const f of files) {
    const txt = fs.readFileSync(path.join(root, f), 'utf8');
    ok(!/https?:\/\//i.test(txt), `${f} has no external url`);
    ok(!/innerHTML/.test(txt), `${f} has no innerHTML`);
    ok(!/\beval\s*\(/.test(txt), `${f} has no eval`);
    ok(!/new\s+Function/.test(txt), `${f} has no new Function`);
    ok(!/\bfetch\s*\(/.test(txt), `${f} has no fetch`);
    ok(!/XMLHttpRequest|WebSocket/.test(txt), `${f} has no network api`);
    if (f.endsWith('.js')) {
      ok(!/document\.write\s*\(/.test(txt), `${f} has no document.write`);
    }
  }
}

console.log(`v4 core rules and save compatibility: ${count} assertions passed`);
