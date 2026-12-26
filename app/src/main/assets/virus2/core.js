/* 消灭病毒2 — deterministic, renderer-independent simulation.
 * Original implementation. No runtime code from the first game is imported.
 * Coordinates: 480 × 800. Call update(dt, input) with dt in seconds.
 */
(function (root) {
  'use strict';
  const V2 = root.V2 = root.V2 || {};
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const num = (n, fallback) => Number.isFinite(n) ? n : fallback;
  const live = e => e && !e.dead && !e.remove && e.hp > 0;

  // Squared distance to a swept projectile, avoiding fast-shot tunnelling.
  function segmentDistance2(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const length2 = dx * dx + dy * dy;
    const t = length2 ? clamp(((px - ax) * dx + (py - ay) * dy) / length2, 0, 1) : 0;
    const x = ax + t * dx - px, y = ay + t * dy - py;
    return x * x + y * y;
  }

  class World {
    constructor(level = 1, seed = 1, options = {}) {
      this.w = 480; this.h = 800;
      this.level = Math.max(1, Math.floor(num(level, 1)));
      this.seed = (num(seed, 1) >>> 0) || 1;
      this.initialSeed = this.seed;
      // Legacy trials deliberately opt out: no run settings or power can leak
      // across this boundary. Only an explicitly marked sandbox accepts tuning.
      options = options || {};
      this.runMode = ['run', 'gm'].includes(options.mode) ? options.mode : 'classic';
      const gm = this.runMode === 'gm';
      this.runConfig = Object.freeze({
        density: gm ? clamp(num(options.density, 1), 0.5, 3) : 1,
        pressure: gm ? clamp(num(options.pressure, 1), 0.8, 1.3) : 1,
        startWave: gm ? clamp(Math.floor(num(options.startWave, 1)), 1, 6) : 1,
        invulnerable: gm && options.invulnerable === true
      });
      this.run = null;
      this._threatKills = 0; this._lastMedicalWave = 0;
      this.phase = 'playing';
      this.time = 0; this.stageTime = 0; this.waveTime = 0;
      this.score = 0; this.combo = 0; this.bestCombo = 0;
      this.kills = 0; this.grazes = 0; this.damageTaken = 0;
      this.leaks = 0; this.maxLeaks = this.level === 1 ? 8 : this.level === 2 ? 7 : 6;
      this.wave = 1; this.waveCount = 0; this.waveProgress = 0;
      this.enemies = []; this.bullets = []; this.pickups = [];
      this.events = []; this.choices = []; this.weaponFx = [];
      this.player = {
        x: 240, y: 674, r: 16, hitRadius: 8,
        hp: 3, maxHp: 3, shield: 1,
        energy: 60, maxEnergy: 100, weapon: 'ricochet',
        damage: 12, fireRate: 9, speed: 720,
        invuln: 0.9, age: 0, vx: 0, vy: 0,
        magnet: 80, critChance: 0, damageMultiplier: 1
      };
      this._nextId = 1; this._spawnCursor = 0;
      this._comboTime = 0; this._fallbackFire = 0;
      if (this.runMode !== 'classic') {
        if (!V2.runs || !V2.horde) throw new Error('未加载远征模块');
        this.run = V2.runs.create(this.initialSeed, {sandbox: gm});
        this.maxLeaks = 8;
        this._stage = null;
        this.stageName = '裂隙远征';
        this.waveCount = 6;
      } else {
        this._stage = V2.levels && typeof V2.levels.get === 'function'
          ? V2.levels.get(this.level) : null;
        if (!this._stage || !Array.isArray(this._stage.waves) || !this._stage.waves.length) {
          // A functional, small development fixture if content is not loaded.
          this._stage = { name: '初航', waves: [{ duration: 8, spawns: [
            { at: 0.5, type: 'mote', x: 0.25 },
            { at: 1.2, type: 'mote', x: 0.5 },
            { at: 1.9, type: 'mote', x: 0.75 }
          ] }] };
        }
        this.stageName = this._stage.name || `第 ${this.level} 关`;
        this.waveCount = this._stage.waves.length;
      }
      if (V2.weapons && typeof V2.weapons.init === 'function') V2.weapons.init(this);
      this._beginWave(this.runConfig.startWave - 1);
    }

    getRunSummary() {
      return this.run ? V2.runs.summary(this) : null;
    }

    random() {
      // Seeded xorshift32: repeatable balancing and regression tests.
      let x = this.seed;
      x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
      this.seed = x >>> 0;
      return this.seed / 4294967296;
    }

    emit(type, x, y, kind, value) {
      const event = { type, x: num(x, this.w / 2), y: num(y, this.h / 2),
        kind: kind || '', value: value === undefined ? 0 : value, time: this.time };
      this.events.push(event);
      // Unattended/headless worlds cannot accumulate an unbounded render queue.
      if (this.events.length > 256) this.events.splice(0, this.events.length - 256);
      return event;
    }

    spawnBullet(options = {}) {
      const team = options.team === 'enemy' ? 'enemy' : 'player';
      const b = Object.assign({
        id: this._nextId++, x: this.player.x, y: this.player.y - 18,
        vx: 0, vy: team === 'enemy' ? 180 : -780,
        r: team === 'enemy' ? 5 : 3, damage: team === 'enemy' ? 1 : this.player.damage,
        team, kind: team === 'enemy' ? 'spore' : 'pulse', life: 3,
        age: 0, pierce: 0, dead: false, grazed: false
      }, options);
      b.team = team;
      b.x = num(b.x, 240); b.y = num(b.y, 400);
      b.vx = num(b.vx, 0); b.vy = num(b.vy, team === 'enemy' ? 180 : -780);
      b.r = Math.max(0.5, num(b.r, 3)); b.life = Math.max(0.01, num(b.life, 3));
      b.damage = Math.max(0, num(b.damage, 1));
      b._hitIds = new Set(); b._oldX = b.x; b._oldY = b.y;
      this.bullets.push(b);
      return b;
    }

    spawnEnemy(type, x, y, overrides = {}) {
      const spec = V2.levels && typeof V2.levels.spec === 'function'
        ? V2.levels.spec(type, this.level) || {} : {};
      const e = Object.assign({
        type: type || 'mote', r: 22,
        hp: 35, maxHp: 35, speed: 55, vx: 0, vy: 0,
        phase: 'approach', shield: 0, age: 0,
        score: 100, damage: 1, dead: false, remove: false
      }, spec, overrides);
      e.id = this._nextId++;
      e.type = type || 'mote';
      e.r = Math.max(4, num(e.r, 22));
      e.hp = Math.max(1, num(e.hp, 35)); e.maxHp = e.hp;
      e.x = clamp(num(x, 240), e.r, this.w - e.r);
      e.y = num(y, -e.r - 8);
      e.startX = e.x; e.startY = e.y; e.bornAt = this.stageTime;
      e.age = 0; e.dead = false; e.remove = false;
      e.shield = Math.max(0, num(e.shield, 0));
      this.enemies.push(e);
      return e;
    }

    spawnPickup(x, y, kind = 'energy', value = 8) {
      const item = { id: this._nextId++, x: num(x, 240), y: num(y, 400),
        r: 9, kind, value: Math.max(0, num(value, 8)), life: 10, age: 0,
        vx: (this.random() - 0.5) * 30, vy: -25, dead: false };
      this.pickups.push(item);
      return item;
    }

    damageEnemy(e, amount, kind = 'pulse') {
      if (!live(e) || this.phase !== 'playing' || e.y < e.r * 0.55) return 0;
      amount = Math.max(0, num(amount, 0));
      if (!amount) return 0;
      if (e.invulnerable) {
        if (!e._guardFlash || this.time >= e._guardFlash) {
          this.emit('hit', e.x, e.y, 'guard', 0); e._guardFlash = this.time + 0.08;
        }
        return 0;
      }
      let absorbed = 0;
      if (num(e.shield, 0) > 0) {
        absorbed = Math.min(e.shield, amount); e.shield -= absorbed; amount -= absorbed;
        this.emit('hit', e.x, e.y, 'shield', absorbed);
        if (e.shield <= 0) this.emit('shield-break', e.x, e.y, e.type, 0);
      }
      const dealt = Math.min(e.hp, amount);
      if (dealt > 0) {
        e.hp -= dealt; e.flash = 0.09;
        this.emit('hit', e.x, e.y, kind, dealt);
      }
      if (e.hp <= 0) {
        e.hp = 0; e.dead = true;
        this.kills++; this.combo++; this.bestCombo = Math.max(this.bestCombo, this.combo);
        this._comboTime = 2.4;
        const points = Math.round(num(e.score, 100) * (1 + Math.min(1, this.combo * 0.025)));
        this.score += points;
        this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + 6);
        this.emit('kill', e.x, e.y, e.type, points);
        if (V2.levels && typeof V2.levels.onDeath === 'function') V2.levels.onDeath(this, e);
        // Small field rewards give movement a purpose; no mandatory currency grind.
        if (this.kills % 5 === 0 && e.type !== 'queen') this.spawnPickup(e.x, e.y, 'energy', 8);
        if (this.run) {
          // Density controls ambient targets, not the supply of medical kits.
          // Intercept real threats; the kit still has to be collected in flight.
          if (e.breachCost > 0) {
            this._threatKills++;
            if (this.player.hp < this.player.maxHp && this._lastMedicalWave !== this.wave &&
                (e.type === 'medic' || this._threatKills % 4 === 0)) {
              this._lastMedicalWave = this.wave;
              this.spawnPickup(e.x, e.y, 'heal', 1);
            }
          }
        } else if (this.kills % 17 === 0 && this.player.hp < this.player.maxHp) this.spawnPickup(e.x, e.y, 'heal', 1);
      }
      return dealt + absorbed;
    }

    damagePlayer(amount = 1) {
      if (this.phase !== 'playing' || this.player.invuln > 0 || this.runConfig.invulnerable) return false;
      amount = Math.max(0, num(amount, 1));
      if (!amount) return false;
      const p = this.player;
      if (p.shield > 0) {
        p.shield = Math.max(0, p.shield - 1);
        this.emit('shield-break', p.x, p.y, 'player', p.shield);
      } else {
        p.hp = Math.max(0, p.hp - amount); this.damageTaken += amount;
      }
      p.invuln = 1.15;
      this.combo = 0; this._comboTime = 0;
      this.emit('player-hit', p.x, p.y, p.hp <= 0 ? 'fatal' : 'impact', p.hp);
      // A local clearance ring avoids receiving the same pattern immediately again.
      for (const b of this.bullets) {
        if (b.team === 'enemy' && Math.hypot(b.x - p.x, b.y - p.y) < 82) b.dead = true;
      }
      if (p.hp <= 0) {
        this.phase = 'lost'; this.emit('defeat', p.x, p.y, 'impact', this.score);
      }
      return true;
    }

    update(dt, input = {}) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      // A resume after backgrounding must not fast-forward hazards into the ship.
      dt = Math.min(dt, 0.1);
      if (!this.run || this.phase === 'playing') this.time += dt;
      if (this.phase === 'route') {
        const route = Number.isInteger(input.choice) && this.choices[input.choice];
        if (route && V2.runs.chooseRoute(this, route.id)) {
          this.emit('route-picked', this.player.x, this.player.y, route.title, this.wave);
          this.choices = [];
          this._beginWave(this.wave);
        }
        return;
      }
      if (this.phase === 'upgrade') {
        if (Number.isInteger(input.choice) && input.choice >= 0 && input.choice < this.choices.length) {
          const picked = this.choices[input.choice];
          if (V2.weapons && typeof V2.weapons.apply === 'function') V2.weapons.apply(this, picked.id);
          else this._applyFallbackChoice(picked.id);
          this.emit('upgrade-picked', this.player.x, this.player.y, picked.id, this.wave);
          const routes = this.run ? V2.runs.routeOptions(this) : [];
          this.choices = routes;
          if (routes.length) {
            this.phase = 'route';
            this.emit('route', this.w / 2, 320, '', this.wave);
          } else {
            this._beginWave(this.wave);
          }
        }
        return;
      }
      if (this.phase !== 'playing') return;
      let remaining = dt;
      // Fixed upper step makes swept collisions and movement stable at 30–120Hz.
      while (remaining > 0.000001 && this.phase === 'playing') {
        const step = Math.min(remaining, 1 / 120);
        this._step(step, input);
        remaining -= step;
      }
    }

    _step(dt, input) {
      this.stageTime += dt; this.waveTime += dt;
      const p = this.player;
      p.age += dt; p.invuln = Math.max(0, num(p.invuln, 0) - dt);
      this._comboTime -= dt;
      if (this._comboTime <= 0) this.combo = 0;
      this._movePlayer(dt, input);
      while (this._spawnCursor < this._spawns.length && this._spawns[this._spawnCursor].at <= this.waveTime) {
        const s = this._spawns[this._spawnCursor++];
        const x = s.x >= 0 && s.x <= 1 ? s.x * this.w : s.x;
        const extra = Object.assign({}, s, s.props || {}, s.options || {});
        delete extra.at; delete extra.x; delete extra.y; delete extra.type;
        this.spawnEnemy(s.type, x, s.y, extra);
      }
      if (V2.weapons && typeof V2.weapons.update === 'function') V2.weapons.update(this, dt, input);
      else this._fallbackWeapon(dt);
      for (const e of this.enemies) {
        if (!live(e)) continue;
        e.age += dt; e.flash = Math.max(0, num(e.flash, 0) - dt);
        if (V2.levels && typeof V2.levels.updateEnemy === 'function') V2.levels.updateEnemy(this, e, dt);
        else e.y += num(e.speed, 55) * dt;
        if (!e.dead && e.y > this.h + e.r + 36) { e.remove = true; this._recordLeak(e); }
        if (e.type !== 'queen' && (e.x < -150 || e.x > this.w + 150)) { e.remove = true; this._recordLeak(e); }
        if (!e.dead && !e.remove && Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.hitRadius) {
          if (this.damagePlayer(num(e.damage, 1)) && e.type !== 'queen') this.damageEnemy(e, p.damage * 3, 'ram');
        }
      }
      if (this.phase !== 'playing') return;
      this._updateBullets(dt);
      if (this.phase !== 'playing') return;
      this._updatePickups(dt);
      this.enemies = this.enemies.filter(live);
      this.bullets = this.bullets.filter(b => !b.dead);
      this.pickups = this.pickups.filter(b => !b.dead);
      const waveDuration = Math.max(1, num(this._waveSpec.duration, 1));
      this.waveProgress = clamp(this.waveTime / waveDuration, 0, 1);
      if (this._spawnCursor >= this._spawns.length && !this.enemies.length) this._finishWave();
    }

    _recordLeak(e) {
      if (e._leakRecorded || e.dead || this.phase !== 'playing') return;
      e._leakRecorded = true;
      // Only breach enemies damage a run's defense. Crossing without clearing
      // every cheap swarmling is a viable strategy, not an instant failure.
      if (this.run && e.breachCost === 0) return;
      this.leaks++; this.combo = 0;
      if (V2.levels && typeof V2.levels.onEscape === 'function') V2.levels.onEscape(this, e);
      this.emit('leak', clamp(e.x, 16, this.w - 16), this.h - 30, e.type, this.leaks);
      if (this.leaks >= this.maxLeaks && !this.runConfig.invulnerable) {
        this.phase = 'lost';
        this.emit('defeat', this.w / 2, this.h - 80, 'breach', this.score);
      }
    }

    _movePlayer(dt, input) {
      const p = this.player;
      if (!input.active || !Number.isFinite(input.x) || !Number.isFinite(input.y)) {
        p.vx = p.vy = 0; return;
      }
      const tx = clamp(input.x, 22, this.w - 22), ty = clamp(input.y, 112, this.h - 52);
      const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
      const step = Math.min(d, num(p.speed, 720) * dt);
      if (d > 0.0001) {
        p.vx = dx / d * step / dt; p.vy = dy / d * step / dt;
        p.x += dx / d * step; p.y += dy / d * step;
      } else p.vx = p.vy = 0;
    }

    _updateBullets(dt) {
      const p = this.player;
      for (const b of this.bullets) {
        if (b.dead) continue;
        b.age += dt; b.life -= dt;
        if (b.life <= 0) { b.dead = true; continue; }
        b._oldX = b.x; b._oldY = b.y;
        if (V2.weapons && typeof V2.weapons.updateBullet === 'function') V2.weapons.updateBullet(this, b, dt);
        if (typeof b.update === 'function') b.update(this, dt);
        if (b.dead) continue;
        if (b.homing && b.team === 'player') this._homeBullet(b, dt);
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.x < -100 || b.x > this.w + 100 || b.y < -120 || b.y > this.h + 100) { b.dead = true; continue; }
        if (b.team === 'player') {
          for (const e of this.enemies) {
            if (!live(e) || e.y < e.r * 0.55 || b._hitIds.has(e.id)) continue;
            const radius = e.r + b.r;
            if (segmentDistance2(e.x, e.y, b._oldX, b._oldY, b.x, b.y) > radius * radius) continue;
            b._hitIds.add(e.id);
            this.damageEnemy(e, b.damage, b.kind);
            if (b.slow) { e.slow = clamp(b.slow, 0.1, 1); e.slowUntil = this.stageTime + num(b.slowDuration, 1); }
            if (V2.weapons && typeof V2.weapons.onHit === 'function') V2.weapons.onHit(this, b, e);
            if (typeof b.onHit === 'function') b.onHit(this, e);
            if (num(b.pierce, 0) > 0) b.pierce--; else { b.dead = true; break; }
          }
        } else {
          const distance2 = segmentDistance2(p.x, p.y, b._oldX, b._oldY, b.x, b.y);
          const hit = p.hitRadius + b.r;
          if (distance2 <= hit * hit) {
            if (this.damagePlayer(b.damage)) b.dead = true;
          } else if (!b.grazed && distance2 < (hit + 20) * (hit + 20) && p.invuln <= 0) {
            b.grazed = true; this.grazes++;
            p.energy = Math.min(p.maxEnergy, p.energy + 4);
            this.score += 15; this.emit('graze', p.x, p.y, b.kind, 4);
          }
        }
      }
    }

    _homeBullet(b, dt) {
      let target = null, best = Infinity;
      for (const e of this.enemies) {
        if (!live(e) || e.y < e.r * 0.55 || b._hitIds.has(e.id)) continue;
        const d = (e.x - b.x) ** 2 + (e.y - b.y) ** 2;
        if (d < best) { best = d; target = e; }
      }
      if (!target) return;
      const speed = Math.hypot(b.vx, b.vy);
      let current = Math.atan2(b.vy, b.vx), desired = Math.atan2(target.y - b.y, target.x - b.x);
      let delta = Math.atan2(Math.sin(desired - current), Math.cos(desired - current));
      current += clamp(delta, -num(b.homing, 4) * dt, num(b.homing, 4) * dt);
      b.vx = Math.cos(current) * speed; b.vy = Math.sin(current) * speed;
    }

    _updatePickups(dt) {
      const p = this.player;
      for (const item of this.pickups) {
        if (item.dead) continue;
        item.age += dt; item.life -= dt;
        const dx = p.x - item.x, dy = p.y - item.y, distance = Math.hypot(dx, dy);
        if (distance < Math.max(35, p.magnet)) {
          const pull = Math.min(distance, (160 + 600 * (1 - distance / Math.max(35, p.magnet))) * dt);
          if (distance > 0.01) { item.x += dx / distance * pull; item.y += dy / distance * pull; }
        } else {
          item.vx *= Math.exp(-dt * 2); item.vy = Math.min(54, item.vy + 70 * dt);
          item.x += item.vx * dt; item.y += item.vy * dt;
        }
        if (Math.hypot(item.x - p.x, item.y - p.y) <= item.r + p.r + 5) this._collect(item);
        if (item.life <= 0 || item.y > this.h + 30) item.dead = true;
      }
    }

    _collect(item) {
      if (item.dead) return;
      item.dead = true;
      const p = this.player;
      if (item.kind === 'heal' || item.kind === 'health') p.hp = Math.min(p.maxHp, p.hp + item.value);
      else if (item.kind === 'shield') p.shield = Math.min(3, p.shield + item.value);
      else if (item.kind === 'score') this.score += item.value;
      else p.energy = Math.min(p.maxEnergy, p.energy + item.value);
      this.emit('pickup', item.x, item.y, item.kind, item.value);
    }

    _beginWave(index) {
      this.wave = index + 1; this.waveTime = 0; this.waveProgress = 0;
      this.phase = 'playing'; this._spawnCursor = 0;
      if (this.run) {
        // Keep the encounter's seed independent of the combat RNG. Timing a
        // pickup differently must not silently replace a player's chosen route.
        const route = V2.runs.waveParams(this, this.wave);
        this._waveSpec = V2.horde.wave({
          seed: this.initialSeed, wave: this.wave, total: this.waveCount,
          density: this.runConfig.density,
          pressure: this.runConfig.pressure * route.pressure,
          encounter: route.encounter
        });
      } else this._waveSpec = this._stage.waves[index];
      this._spawns = (this._waveSpec.spawns || []).map(s => Object.assign({}, s, { at: Math.max(0, num(s.at, 0)) })).sort((a, b) => a.at - b.at);
      this.player.invuln = Math.max(this.player.invuln, 0.75);
      this.emit('wave-start', this.w / 2, 200, this._waveSpec.name || '', this.wave);
    }

    _finishWave() {
      for (const item of this.pickups) if (!this.run || (item.kind !== 'heal' && item.kind !== 'health')) this._collect(item);
      this.pickups.length = 0; this.bullets.length = 0;
      this.emit('wave-clear', this.w / 2, 220, '', this.wave);
      if (this.run) {
        const payoff = V2.runs.onClear(this);
        if (payoff) this.emit('route-reward', this.player.x, this.player.y, payoff, this.wave);
      }
      if (this.wave >= this.waveCount) {
        this.phase = 'won';
        this.score += Math.round(250 * this.player.hp + this.bestCombo * 10);
        this.emit('victory', this.w / 2, 300, this.stageName, this.score);
        return;
      }
      const choices = V2.weapons && typeof V2.weapons.choices === 'function'
        ? V2.weapons.choices(this) : null;
      this.choices = Array.isArray(choices) && choices.length ? choices.slice(0, 3) : [
        { id: 'power', title: '火力跃升', desc: '主炮伤害 +25%' },
        { id: 'tempo', title: '疾速节拍', desc: '主炮射速 +20%' },
        { id: 'mend', title: '安全修整', desc: '恢复 1 格生命并获得护盾' }
      ];
      this.phase = 'upgrade';
      this.emit('upgrade', this.w / 2, 320, '', this.wave);
    }

    _fallbackWeapon(dt) {
      this._fallbackFire -= dt;
      if (this._fallbackFire <= 0) {
        this._fallbackFire += 1 / Math.max(1, this.player.fireRate);
        this.spawnBullet({ x: this.player.x, y: this.player.y - 20 });
        this.emit('shot', this.player.x, this.player.y - 20, 'pulse', 0);
      }
      this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + dt * 6);
    }

    _applyFallbackChoice(id) {
      if (id === 'power') this.player.damage *= 1.25;
      else if (id === 'tempo') this.player.fireRate *= 1.2;
      else { this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1); this.player.shield = Math.max(1, this.player.shield); }
    }
  }
  V2.World = World;
  V2.engineVersion = '1.1.0';
  if (typeof module !== 'undefined' && module.exports) module.exports = V2;
})(typeof window !== 'undefined' ? window : globalThis);
