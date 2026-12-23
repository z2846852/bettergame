/* Virus 2 — original weapon/upgrade system. No dependency on the legacy game. */
(function (root) {
  'use strict';
  const V2 = root.V2 = root.V2 || {};
  const TAU = Math.PI * 2;
  const LOADOUTS = Object.freeze([
    Object.freeze({ id: 'ricochet', title: '折射飞梭', desc: '双梭弹墙增伤，站位改变弹道。满能量发射折射齐射。', color: '#ffc56a' }),
    Object.freeze({ id: 'orbit', title: '回旋刃环', desc: '靠近目标切割，风险越近回报越大。满能量展开大范围刃环。', color: '#65f0cb' }),
    Object.freeze({ id: 'implosion', title: '奇点脉冲', desc: '在敌群种下奇点，短暂牵引后爆破。满能量释放强化奇点。', color: '#b99aff' })
  ]);
  const VALID = new Set(LOADOUTS.map(w => w.id));
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const finite = (n, fallback) => Number.isFinite(n) ? n : fallback;
  const alive = e => e && e.hp > 0 && !e.dead && !e.remove && !e.removed;
  const onField = (w, e) => alive(e) && e.y >= finite(e.r, 15) * .55 && e.y <= finite(w.h, 800) + finite(e.r, 15) && e.x >= -finite(e.r, 15) && e.x <= finite(w.w, 480) + finite(e.r, 15);
  const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  function emit(w, type, x, y, kind, value) {
    if (typeof w.emit === 'function') w.emit(type, x, y, kind, value);
  }
  function fx(w, type, kind, x, y, r, life, extra) {
    const f = Object.assign({ type, kind, x, y, r, life, maxLife: life }, extra || {});
    w.weaponFx.push(f);
    return f;
  }
  function setup(w) {
    const p = w.player;
    p.damage = Math.max(1, finite(p.damage, 12));
    p.fireRate = clamp(finite(p.fireRate, 9), 1, 18);
    p.maxEnergy = Math.max(1, finite(p.maxEnergy, 100));
    p.energy = clamp(finite(p.energy, 60), 0, p.maxEnergy);
    if (!VALID.has(p.weapon)) p.weapon = 'ricochet';
    if (!Array.isArray(w.weaponFx)) w.weaponFx = [];
    if (!w._v2Weapons) {
      w._v2Weapons = {
        fireTimer: 0, secondaryTimer: .3, angle: 0, held: false,
        orbitActive: 0, orbitHits: new Map(), seeds: [],
        ranks: { ricochet: 1, orbit: 1, implosion: 1 },
        spread: 0, chargeRank: 0, damageRank: 0, rateRank: 0,
        upgrades: 0, selectionKey: '', selection: null,
        lastWeapon: p.weapon, lastWave: w.wave, clock: 0, sequence: 0
      };
    }
    return w._v2Weapons;
  }
  function enemyKey(e, i) { return e.id == null ? e : e.id; }
  function damage(w, e, amount, kind) {
    if (!alive(e) || !(amount > 0)) return;
    w.damageEnemy(e, amount, kind);
  }
  function target(w) {
    const p = w.player;
    let best = null, cost = Infinity;
    for (const e of w.enemies || []) {
      if (!onField(w, e) || e.y >= p.y - 14) continue;
      const dx = Math.abs(e.x - p.x);
      if (dx > 75) continue;
      const c = dx * 3 + (p.y - e.y) * .16;
      if (c < cost) { cost = c; best = e; }
    }
    return best;
  }
  function primary(w, s) {
    const p = w.player, t = target(w);
    const heading = t ? clamp(Math.atan2(t.x - p.x, p.y - t.y), -.16, .16) : 0;
    const offsets = s.spread ? [-.12, 0, .12] : [0];
    for (const a of offsets) {
      const angle = heading + a;
      w.spawnBullet({ x: p.x + Math.sin(angle) * 7, y: p.y - 19,
        vx: Math.sin(angle) * 810, vy: -Math.cos(angle) * 810,
        r: 3.8, damage: p.damage * (s.spread ? .72 : 1),
        team: 'player', kind: 'needle', life: 1.25 });
    }
    emit(w, 'fire', p.x, p.y - 18, 'needle', s.spread ? 3 : 1);
  }
  function bankShot(w, angle, boosted) {
    const p = w.player, s = w._v2Weapons, rank = s.ranks.ricochet;
    const base = p.damage * (boosted ? 1.65 : .94);
    w.spawnBullet({ x: p.x, y: p.y - 20,
      vx: Math.sin(angle) * (boosted ? 610 : 540), vy: -Math.cos(angle) * (boosted ? 610 : 540),
      r: boosted ? 6 : 4.8, damage: base, team: 'player', kind: 'bank', life: boosted ? 3 : 2.6,
      pierce: boosted ? 3 : 1, v2Weapon: 'ricochet',
      wallBounces: boosted ? 4 : 1 + rank,
      bankBaseDamage: base, bankBoosted: Boolean(boosted) });
  }
  function bankVolley(w, boosted) {
    const s = w._v2Weapons;
    const angles = boosted ? [-1.23, -1.02, -.76, -.38, .38, .76, 1.02, 1.23] : [-1.02, 1.02];
    for (const angle of angles) bankShot(w, angle, boosted);
    emit(w, boosted ? 'skill' : 'secondary', w.player.x, w.player.y - 20, 'ricochet', angles.length);
    if (boosted) fx(w, 'bank', 'ricochet', w.player.x, w.player.y - 16, 45, .32);
    s.sequence++;
  }
  function bestCluster(w, radius, allowBehind) {
    const p = w.player;
    const list = (w.enemies || []).filter(e => onField(w, e) && (allowBehind || e.y < p.y - 28));
    if (!list.length) return null;
    let best = null, value = -Infinity;
    for (const e of list) {
      let score = 0;
      for (const q of list) {
        const d = Math.sqrt(dist2(e, q));
        if (d < radius + q.r) score += 1 + (1 - d / (radius + q.r)) * .5;
      }
      // A closer cluster is slightly favored, so positioning is still meaningful.
      score -= Math.sqrt(dist2(e, p)) * .0007;
      if (score > value) { value = score; best = e; }
    }
    return best ? { x: best.x, y: best.y } : null;
  }
  function plantSeed(w, boosted) {
    const s = w._v2Weapons, p = w.player, rank = s.ranks.implosion;
    const radius = boosted ? 170 + rank * 8 : 83 + rank * 7;
    const at = bestCluster(w, radius, boosted);
    if (!at || s.seeds.length >= 3) return false;
    s.seeds.push({ x: at.x, y: at.y, r: radius, age: 0,
      delay: boosted ? .64 : .48, damage: p.damage * (boosted ? 5.2 : 2.25 + .2 * rank),
      boosted: Boolean(boosted) });
    emit(w, boosted ? 'skill' : 'secondary', at.x, at.y, 'implosion', radius);
    return true;
  }
  function updateSeeds(w, s, dt) {
    for (let i = s.seeds.length - 1; i >= 0; i--) {
      const seed = s.seeds[i];
      seed.age += dt;
      fx(w, 'seed', 'implosion', seed.x, seed.y, seed.r, .08,
        { progress: clamp(seed.age / seed.delay, 0, 1), boosted: seed.boosted });
      for (const e of w.enemies || []) {
        if (!onField(w, e)) continue;
        const dx = seed.x - e.x, dy = seed.y - e.y, d = Math.hypot(dx, dy);
        if (d > 5 && d < seed.r && e.type !== 'queen' && !e.boss) {
          // Bounded positional displacement, never a velocity amplifier or teleport.
          const move = Math.min(d - 5, (seed.boosted ? 90 : 48) * dt * (1 - d / seed.r));
          e.x += dx / d * move;
          e.y += dy / d * move;
        }
      }
      if (seed.age < seed.delay) continue;
      let hits = 0;
      for (const e of (w.enemies || []).slice()) {
        if (!onField(w, e)) continue;
        const d = Math.sqrt(dist2(seed, e));
        if (d <= seed.r + finite(e.r, 15)) {
          damage(w, e, seed.damage * (.7 + .3 * (1 - clamp(d / seed.r, 0, 1))), 'implosion');
          hits++;
        }
      }
      fx(w, 'implosion', 'implosion', seed.x, seed.y, seed.r, .34, { boosted: seed.boosted, hits });
      emit(w, 'burst', seed.x, seed.y, 'implosion', hits);
      s.seeds.splice(i, 1);
    }
  }
  function updateOrbit(w, s, dt) {
    const p = w.player, rank = s.ranks.orbit;
    const boosted = s.orbitActive > 0;
    const n = boosted ? 5 : rank >= 4 ? 4 : rank >= 2 ? 3 : 2;
    const radius = boosted ? 125 + 40 * Math.sin(Math.PI * clamp(1 - s.orbitActive / 2.2, 0, 1)) : 58 + rank * 8;
    s.angle = (s.angle + dt * (boosted ? 8.5 : 4.5)) % TAU;
    s.orbitActive = Math.max(0, s.orbitActive - dt);
    const blades = [];
    for (let i = 0; i < n; i++) {
      const angle = s.angle + i * TAU / n;
      const b = { x: p.x + Math.cos(angle) * radius, y: p.y + Math.sin(angle) * radius };
      blades.push(b);
      fx(w, 'orbit', 'orbit', b.x, b.y, boosted ? 11 : 8, .08, { angle, boosted });
    }
    if (boosted) fx(w, 'sweep', 'orbit', p.x, p.y, radius, .08, { boosted: true });
    const liveKeys = new Set();
    (w.enemies || []).slice().forEach((e, i) => {
      if (!onField(w, e)) return;
      const key = enemyKey(e, i); liveKeys.add(key);
      const last = s.orbitHits.get(key);
      if (last !== undefined && s.clock - last < (boosted ? .3 : .38)) return;
      const contact = blades.some(b => dist2(b, e) <= (finite(e.r, 15) + (boosted ? 16 : 12)) ** 2);
      if (!contact) return;
      s.orbitHits.set(key, s.clock);
      damage(w, e, p.damage * (boosted ? 1.65 : 1.12 + .13 * rank), 'orbit');
      emit(w, 'slice', e.x, e.y, 'orbit', boosted ? 2 : 1);
    });
    for (const key of s.orbitHits.keys()) if (!liveKeys.has(key)) s.orbitHits.delete(key);
  }
  function cast(w, s) {
    const p = w.player;
    if (p.energy + .0001 < p.maxEnergy) {
      emit(w, 'skill-empty', p.x, p.y, p.weapon, p.energy / p.maxEnergy);
      return false;
    }
    if (!(w.enemies || []).some(e => onField(w, e))) return false;
    if (p.weapon === 'ricochet') bankVolley(w, true);
    else if (p.weapon === 'orbit') {
      if (s.orbitActive > 0) return false;
      s.orbitActive = 2.2;
      emit(w, 'skill', p.x, p.y, 'orbit', 165);
    } else if (!plantSeed(w, true)) return false;
    p.energy = 0;
    return true;
  }
  function update(w, delta, input) {
    if (!w || !w.player || (w.phase && w.phase !== 'playing')) return;
    const dt = clamp(finite(delta, 0), 0, .1);
    if (dt <= 0) return;
    const s = setup(w), p = w.player;
    if (s.lastWave !== w.wave) {
      s.lastWave = w.wave; s.fireTimer = 0; s.secondaryTimer = .2;
      s.seeds.length = 0; s.orbitActive = 0; s.orbitHits.clear();
      s.held = false; w.weaponFx.length = 0;
    }
    s.clock += dt;
    w.weaponFx = w.weaponFx.filter(f => { f.life -= dt; return f.life > 0; });
    // Near-frame objects are regenerated rather than accumulating into a visual wall.
    w.weaponFx = w.weaponFx.filter(f => f.type !== 'seed' && f.type !== 'orbit' && f.type !== 'sweep');
    if (p.weapon !== s.lastWeapon) {
      s.lastWeapon = p.weapon; s.secondaryTimer = .2;
      s.orbitActive = 0; s.orbitHits.clear();
      // Already launched rounds/seeds complete normally; switching cannot duplicate them.
    }
    p.energy = clamp(p.energy + dt * (6 + 1.5 * s.chargeRank), 0, p.maxEnergy);
    const pressed = Boolean(input && input.skill);
    if (pressed && !s.held) cast(w, s);
    s.held = pressed;
    s.fireTimer -= dt;
    let emitted = 0;
    const interval = 1 / clamp(p.fireRate, 1, 18);
    while (s.fireTimer <= 0 && emitted < 3) { primary(w, s); s.fireTimer += interval; emitted++; }
    if (s.fireTimer < 0) s.fireTimer = interval;
    s.secondaryTimer -= dt;
    if (p.weapon === 'ricochet' && s.secondaryTimer <= 0) {
      bankVolley(w, false);
      s.secondaryTimer += Math.max(.55, 1.15 - .13 * s.ranks.ricochet);
    } else if (p.weapon === 'implosion' && s.secondaryTimer <= 0) {
      const did = plantSeed(w, false);
      s.secondaryTimer = did ? Math.max(1.05, 1.9 - .15 * s.ranks.implosion) : .25;
    }
    if (p.weapon === 'orbit') updateOrbit(w, s, dt);
    updateSeeds(w, s, dt);
  }
  function updateBullet(w, b) {
    if (!b || b.v2Weapon !== 'ricochet' || b.team !== 'player' || b.life <= 0) return;
    const r = finite(b.r, 5), width = finite(w.w, 480);
    const left = b.x <= r && b.vx < 0, right = b.x >= width - r && b.vx > 0;
    if (!left && !right) return;
    if (!(b.wallBounces > 0)) { b.life = 0; return; }
    b.x = left ? r : width - r;
    b.vx *= -1;
    b.wallBounces--;
    b.damage = Math.min(b.damage * 1.18, finite(b.bankBaseDamage, b.damage) * 1.65);
    if (!Array.isArray(w.weaponFx)) w.weaponFx = [];
    fx(w, 'bank', 'ricochet', b.x, b.y, b.bankBoosted ? 26 : 17, .18);
    emit(w, 'wall-bounce', b.x, b.y, 'ricochet', b.damage);
  }
  function onHit(w, b, e) {
    if (b && b.v2Weapon === 'ricochet' && e) emit(w, 'bank-hit', e.x, e.y, 'ricochet', b.damage);
  }
  function selection(w) {
    const s = setup(w), p = w.player, rank = s.ranks[p.weapon];
    const key = [finite(w.level, 1), finite(w.wave, 0), s.upgrades, p.weapon].join(':');
    if (s.selectionKey === key && s.selection) return s.selection.map(c => Object.assign({}, c));
    const current = LOADOUTS.find(x => x.id === p.weapon);
    const first = rank < 4
      ? { id: 'weapon-up', title: current.title + ' · ' + (rank + 1) + '阶', desc: p.weapon === 'ricochet' ? '飞梭发射更快，多一次弹墙。' : p.weapon === 'orbit' ? '扩大刃环；2阶、4阶增加刀刃。' : '奇点更大、蓄势更快，爆破伤害提高。' }
      : { id: s.damageRank < 4 ? 'damage-up' : s.chargeRank < 4 ? 'charge-up' : 'repair', title: s.damageRank < 4 ? '高能弹芯' : s.chargeRank < 4 ? '能量回流' : '战术整备', desc: s.damageRank < 4 ? '主炮和副武器伤害提高 18%。' : s.chargeRank < 4 ? '每秒额外恢复 1.5 能量。' : '恢复 2 格生命，并补充 25 能量。' };
    let second;
    if (p.hp < p.maxHp * .67) second = { id: 'repair', title: '紧急修复', desc: '恢复 2 格生命，并补充 25 能量。' };
    else if (!s.spread && s.upgrades % 3 === 1) second = { id: 'spread-up', title: '三线齐射', desc: '主炮变为三路，总火力提高，单发伤害为 72%。' };
    else if (s.rateRank < 3 && s.upgrades % 2 === 0) second = { id: 'rate-up', title: '疾速扳机', desc: '主炮射速提高 15%。' };
    else if (s.damageRank < 4) second = { id: 'damage-up', title: '高能弹芯', desc: '主炮和副武器伤害提高 18%。' };
    else second = { id: 'shield-up', title: '防护充能', desc: '补充 1 格护盾，最多 3 格。' };
    const others = LOADOUTS.filter(x => x.id !== p.weapon);
    const alternative = others[s.upgrades % others.length];
    let third = { id: 'equip:' + alternative.id, title: '换装 · ' + alternative.title, desc: alternative.desc };
    const result = [first, second, third];
    if (first.id === second.id) result[1] = { id: 'shield-up', title: '防护充能', desc: '补充 1 格护盾，最多 3 格。' };
    s.selectionKey = key; s.selection = result;
    return result.map(c => Object.assign({}, c));
  }
  function apply(w, id) {
    if (!w || !w.player || typeof id !== 'string') return false;
    const s = setup(w), p = w.player;
    let changed = false;
    if (id.startsWith('equip:') && VALID.has(id.slice(6))) {
      if (p.weapon === id.slice(6)) return false;
      p.weapon = id.slice(6); s.orbitActive = 0; s.orbitHits.clear(); s.secondaryTimer = .15;
      changed = true;
    } else if (id === 'weapon-up' && s.ranks[p.weapon] < 4) { s.ranks[p.weapon]++; changed = true; }
    else if (id === 'damage-up' && s.damageRank < 4) { p.damage *= 1.18; s.damageRank++; changed = true; }
    else if (id === 'rate-up' && s.rateRank < 3) { p.fireRate = Math.min(18, p.fireRate * 1.15); s.rateRank++; changed = true; }
    else if (id === 'spread-up' && !s.spread) { s.spread = 1; changed = true; }
    else if (id === 'charge-up' && s.chargeRank < 4) { s.chargeRank++; changed = true; }
    else if (id === 'shield-up') { p.shield = Math.min(3, Math.max(0, finite(p.shield, 0)) + 1); changed = true; }
    else if (id === 'repair') { p.hp = Math.min(p.maxHp, p.hp + 2); p.energy = Math.min(p.maxEnergy, p.energy + 25); changed = true; }
    if (!changed) return false;
    s.upgrades++; s.selectionKey = ''; s.selection = null;
    emit(w, 'upgrade', p.x, p.y, id, s.upgrades);
    return true;
  }
  V2.weapons = { update, choices: selection, apply, updateBullet, onHit,
    loadouts: LOADOUTS,
    info(w) { const s = setup(w); return { id: w.player.weapon, rank: s.ranks[w.player.weapon], active: s.orbitActive > 0, cost: w.player.maxEnergy }; }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = V2.weapons;
})(typeof globalThis !== 'undefined' ? globalThis : window);
