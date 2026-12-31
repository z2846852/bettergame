'use strict';
/*
 * 圈地 (CLAIM) — offline integration gate.
 * Runs the engine unit tests, verifies the bundled shell (CSP, local scripts,
 * Android host, manifest, launcher card) and simulates three AI opponents
 * against each other on every difficulty without a browser.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

const root = path.resolve(__dirname, '..');
const assets = path.join(root, 'app/src/main/assets/virus3');

// 1) Rule-level unit tests (node:test).
cp.execFileSync(process.execPath, ['--test', path.join(root, 'tests/claim-engine.test.cjs')], { stdio: 'inherit' });

// 2) Bundled files exist and are non-empty.
for (const file of ['engine.js', 'ai.js', 'audio.js', 'game.js', 'index.html', 'style.css']) {
  assert.ok(fs.statSync(path.join(assets, file)).size > 0, `${file} required`);
}

// 3) The page is strictly offline: no inline scripts, no remote URLs, own modules only.
const html = fs.readFileSync(path.join(assets, 'index.html'), 'utf8');
assert.ok(html.includes("connect-src 'none'"), 'CSP must block network connections');
assert.ok(html.includes("script-src 'self'"), 'CSP must only allow bundled scripts');
assert.ok(!/https?:\/\//i.test(html), 'index.html must not reference remote URLs');
assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline scripts allowed under CSP');
const scripts = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/g)].map((m) => m[1]);
assert.deepEqual(scripts, ['engine.js', 'ai.js', 'audio.js', 'game.js']);
for (const file of scripts) assert.ok(fs.existsSync(path.join(assets, file)), `offline script: ${file}`);
const css = fs.readFileSync(path.join(assets, 'style.css'), 'utf8');
assert.ok(!/url\(\s*["']?https?:/i.test(css) && !/@import/i.test(css), 'style.css must stay offline');

// 4) The Game module only talks to our own namespaces and the Android bridge.
const game = fs.readFileSync(path.join(assets, 'game.js'), 'utf8');
assert.ok(game.includes('window.ClaimEngine') && game.includes('window.ClaimAI') && game.includes('window.BoxedSound'));
assert.ok(game.includes('V3Haptics'), 'haptics bridge name must match Virus3Activity');
assert.ok(game.includes('virus3://home'), 'back button returns through the host protocol');
assert.ok(game.includes('window.V3App'), 'host hooks live on V3App');

// 5) Android host is an independent, constrained WebView shell.
const java = fs.readFileSync(path.join(root, 'app/src/main/java/com/z2846852/better/Virus3Activity.java'), 'utf8');
assert.ok(java.includes('/assets/virus3/'));
assert.ok(java.includes('settings.setAllowFileAccess(false)'));
assert.ok(java.includes('settings.setAllowContentAccess(false)'));
assert.ok(java.includes('Math.min(70, milliseconds)'));
assert.ok(java.includes('V3App.pause()'));
assert.ok(java.includes('"V3Haptics"'));
assert.ok(!java.includes('V2App') && !java.includes('Virus2Activity'), 'v3 host must not share state with v2');
assert.ok(!java.includes('VirusActivity.class'), 'v3 host must not launch the old game');

// 6) Manifest entry, launcher card and intent dispatch are wired in MainActivity.
const manifest = fs.readFileSync(path.join(root, 'app/src/main/AndroidManifest.xml'), 'utf8');
assert.ok(manifest.includes('.Virus3Activity'));
assert.ok(manifest.includes('.Virus2Activity'), 'v2 entry must stay intact');
const main = fs.readFileSync(path.join(root, 'app/src/main/java/com/z2846852/better/MainActivity.java'), 'utf8');
assert.ok(main.includes('mode.equals("virus3")?Virus3Activity.class'));
assert.ok(main.includes('mode.equals("virus2")?Virus2Activity.class'), 'v2 dispatch must stay intact');
assert.ok(main.includes('mode.equals("virus")?VirusActivity.class'), 'classic dispatch must stay intact');
assert.ok(/card\(root,"[^"]+","[^"]+","virus3",R\.drawable\.claim_icon,/.test(main), 'launcher card for virus3');
assert.ok(fs.existsSync(path.join(root, 'app/src/main/res/drawable/claim_icon.xml')));

// 7) Headless AI-vs-AI matches: three bots, one per seat, on every difficulty.
const EngineNS = require(path.join(assets, 'engine.js'));
const AINS = require(path.join(assets, 'ai.js'));
const { ClaimGame } = EngineNS;
const { AiBrain, LEVELS, RIVALS, ORDER } = AINS;
assert.equal(ORDER.length, 3);
const COLS = 30, ROWS = 36, TIME = 60, DT = 1 / 60;

function match(levelId, seed) {
  const lv = LEVELS[levelId];
  const g = new ClaimGame({ cols: COLS, rows: ROWS, timeLimit: TIME });
  const homes = [
    { x: 13, y: 27, w: 4, h: 4 },
    RIVALS[0].home,
    RIVALS[1].home,
  ];
  g.addPlayer(0, { name: 'A', color: '#4fe3d2', home: homes[0], angle: -Math.PI / 2, speed: lv.speed, turnRate: lv.turnRate });
  g.addPlayer(1, { name: RIVALS[0].name, color: RIVALS[0].color, home: homes[1], angle: RIVALS[0].angle, speed: lv.speed, turnRate: lv.turnRate });
  g.addPlayer(2, { name: RIVALS[1].name, color: RIVALS[1].color, home: homes[2], angle: RIVALS[1].angle, speed: lv.speed, turnRate: lv.turnRate });
  const brains = [new AiBrain(g, 0, lv), new AiBrain(g, 1, lv), new AiBrain(g, 2, lv)];
  const tally = { closes: 0, deaths: 0, cuts: 0 };
  let steps = 0;
  while (!g.finished && steps < 60 * 90) {
    const intents = [brains[0].update(DT), brains[1].update(DT), brains[2].update(DT)];
    g.update(DT, intents);
    for (const ev of g.events) {
      if (ev.type === 'close') tally.closes++;
      if (ev.type === 'death') {
        tally.deaths++;
        if (ev.cause === 'cut') tally.cuts++;
      }
    }
    steps++;
    if (steps % 120 === 0) {
      for (const p of g.players) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), 'position stays finite');
      const pct = g.percentages();
      for (const v of pct) assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, 'percentage stays finite');
      const sum = pct.reduce((a, b) => a + b, 0);
      assert.ok(sum <= 1 + 1e-9, 'land can never exceed the board');
    }
  }
  assert.ok(g.finished, `match must end (${levelId}/${seed})`);
  assert.ok(g.finishReason === 'time' || g.finishReason === 'majority' || g.finishReason === 'last');
  const ranking = g.ranking();
  assert.equal(ranking.length, 3);
  assert.ok(ranking.reduce((a, r) => a + r.pct, 0) > 0, 'bots own some land');
  for (const r of ranking) assert.ok(Number.isFinite(r.pct) && r.pct >= 0 && r.pct <= 1);
  for (let i = 1; i < ranking.length; i++) assert.ok(ranking[i - 1].pct >= ranking[i].pct, 'ranking is sorted');
  if (g.winner >= 0) {
    // 引擎规则：胜者在未出局者中产生（'last' 可能让地盘更少的人封盘），
    // 因此只断言「胜者是未出局者中地盘最大的」，不强制等于全场第一。
    const contenders = ranking.filter((r) => !g.players[r.id].eliminated);
    assert.ok(!g.players[g.winner].eliminated, 'winner must not be eliminated');
    assert.equal(contenders[0].id, g.winner);
  }
  assert.ok(tally.closes > 0, `bots should claim land (${levelId}/${seed})`);
  return { level: levelId, finished: g.finishReason, winner: g.winner, closes: tally.closes, deaths: tally.deaths, cuts: tally.cuts, pct: g.percentages().map((v) => Math.round(v * 100)) };
}

const results = [];
for (const level of ORDER) {
  for (const seed of [1, 2]) results.push(match(level, seed));
}
assert.ok(results.some((r) => r.level === 'hard' && r.deaths > 0), 'hard bots must fight');
console.log(JSON.stringify(results, null, 2));
console.log('Claim (virus3) assets, offline shell, Android host wiring and AI headless matches OK');
