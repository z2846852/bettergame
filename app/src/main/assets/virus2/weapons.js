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
  // Do not spend a charge or award a kill for a spawn just outside the camera.
  function survivorTargetVisible(w,e){
    if(!alive(e))return false;
    const pad=Math.max(1,finite(e.r,15)*.55);
    return e.x>=pad&&e.x<=finite(w.w,480)-pad&&e.y>=pad&&e.y<=finite(w.h,800)-pad;
  }
  const onField = (w, e) => w.run ? survivorTargetVisible(w,e) : alive(e) && e.y >= finite(e.r, 15) * .55 && e.y <= finite(w.h, 800) + finite(e.r, 15) && e.x >= -finite(e.r, 15) && e.x <= finite(w.w, 480) + finite(e.r, 15);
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
    if (!(w.run ? SURVIVOR.weapons.some(x=>x.id===p.weapon) : VALID.has(p.weapon))) p.weapon = 'ricochet';
    if (!Array.isArray(w.weaponFx)) w.weaponFx = [];
    if (!w._v2Weapons) {
      w._v2Weapons = {
        fireTimer: 0, secondaryTimer: .3, angle: 0, held: false,
        orbitActive: 0, orbitHits: new Map(), seeds: [],
        ranks: { ricochet: 1, orbit: 1, implosion: 1 },
        spread: 0, chargeRank: 0, damageRank: 0, rateRank: 0,
        upgrades: 0, selectionKey: '', selection: null,
        lastWeapon: p.weapon, lastWave: w.wave, clock: 0, sequence: 0,
        // Draft RNG is independent of combat RNG. Reading a choice or stats never rerolls.
        draftSeed: (finite(w.seed, 1) >>> 0) || 1,
        mods: Object.create(null), history: [], volley: 0, fuses: [],
        wardTimer: 12, bladeTimer: .3, tideTimer: .25
      };
    }
    return w._v2Weapons;
  }
  function enemyKey(e, i) { return e.id == null ? e : e.id; }
  function damage(w, e, amount, kind, meta) {
    if (!alive(e) || !(amount > 0)) return;
    w.damageEnemy(e, amount, kind, meta);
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
    s.volley++;
    for (const a of offsets) {
      const angle = heading + a;
      w.spawnBullet({ x: p.x + Math.sin(angle) * 7, y: p.y - 19,
        vx: Math.sin(angle) * 810, vy: -Math.cos(angle) * 810,
        r: 3.8, damage: p.damage * (s.spread ? .72 : 1) * (s.mods['pierce-up'] ? .85 : 1),
        pierce: s.mods['pierce-up'] ? 2 : 0,
        // Charged rounds bolt only once, not once for every pierced enemy.
        relay: !!s.mods['relay-up'] && s.volley % (s.spread ? 3 : 4) === 0 && (s.spread || a === 0),
        fuse: !!s.mods['fuse-up'] && s.volley % 4 === 0 && a === 0,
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
  function bestCluster(w, radius, allowBehind, reach=Infinity) {
    const p = w.player;
    const list = (w.enemies || []).filter(e => onField(w, e) && dist2(p,e)<=reach*reach && (allowBehind || e.y < p.y - 28));
    if (!list.length) return null;
    let best = null, value = -Infinity;
    // Fixed number of candidate centers in a dense horde: O(N), not O(N squared).
    const samples = Math.min(24, list.length);
    for (let i = 0; i < samples; i++) {
      const e = list[Math.floor(i * list.length / samples)];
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
    if(w.run && V2.runs && V2.runs.armory){survivorStep(w,dt);return;}
    const s = setup(w), p = w.player;
    if (s.lastWave !== w.wave) {
      s.lastWave = w.wave; s.fireTimer = 0; s.secondaryTimer = .2;
      s.seeds.length = 0; s.fuses.length = 0; s.orbitActive = 0; s.orbitHits.clear();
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
    updateModules(w, s, dt);
  }
  function updateBullet(w, b) {
    if (!b || b.v2Weapon !== 'ricochet' || b.team !== 'player' || b.life <= 0) return;
    const r = finite(b.r, 5), width = finite(w.w, 480);
    const left = b.x <= r && b.vx < 0, right = b.x >= width - r && b.vx > 0;
    const upper=b.survivorBank && b.y<=r && b.vy<0, lower=b.survivorBank && b.y>=w.h-r && b.vy>0;
    if (!left && !right && !upper && !lower) return;
    if (!(b.wallBounces > 0)) { b.life = 0; return; }
    if(left||right){b.x=left?r:width-r;b.vx*=-1;}
    if(upper||lower){b.y=upper?r:w.h-r;b.vy*=-1;}
    splitPrism(w,b);
    b.wallBounces--;
    b.damage = Math.min(b.damage * 1.18, finite(b.bankBaseDamage, b.damage) * 1.65);
    if (!Array.isArray(w.weaponFx)) w.weaponFx = [];
    fx(w, 'bank', 'ricochet', b.x, b.y, b.bankBoosted ? 26 : 17, .18);
    emit(w, 'wall-bounce', b.x, b.y, 'ricochet', b.damage);
  }
  // Three two-part recipes. Each part works alone, and the second pick evolves the
  // pair immediately. Players do not need to roll a third invisible "evolution" card.
  const PARTS = Object.freeze({
    'spread-up': ['三线齐射','换成三路主炮；每路为原单发的 72%，适合横扫。','弹道'],
    'relay-up': ['接力触点','每四轮主炮，中央弹命中后向附近另一目标放电。','连锁'],
    'pierce-up': ['贯穿针列','主炮可多穿两名敌人；单发伤害降至 85%。','穿透'],
    'ward-up': ['回补护盾','立刻补一格盾；失去最后一格后，战斗 12 秒再生一格。','生存'],
    'fuse-up': ['延时火芯','每四轮主炮，中央弹首次命中后延迟爆炸，适合密集目标。','引爆'],
    'tide-up': ['潮汐标记','每 3.2 秒锁定一片敌群，短暂预告后爆破。无需跟随目标。','区域']
  });
  const RECIPES = Object.freeze([
    {name:'折光电网', ids:['spread-up','relay-up'], effect:'每三轮三路齐放电，每路最多串联两名其他目标。'},
    {name:'棱镜护航', ids:['pierce-up','ward-up'], effect:'有盾时每 2.6 秒释放两枚追踪刃，可从侧面截击。'},
    {name:'双生潮汐', ids:['fuse-up','tide-up'], effect:'潮汐爆破后 0.45 秒原地大范围回震，适合持续涌入的群怪。'}
  ]);
  const owned = (s,id) => id === 'spread-up' ? !!s.spread : !!s.mods[id];
  const activeRecipe = (s,r) => r.ids.every(id => owned(s,id));
  function pendingBurst(w,s,x,y,r,power,delay,kind) {
    if (s.fuses.length >= 12) return;
    s.fuses.push({x,y,r,power,delay,age:0,kind});
  }
  function closest(w,x,y,skip,range) {
    let best=null, d=range*range;
    for (const enemy of w.enemies || []) {
      if (!onField(w,enemy) || skip.includes(enemy)) continue;
      const ds=(enemy.x-x)**2+(enemy.y-y)**2;
      if(ds<=d){d=ds;best=enemy;}
    }
    return best;
  }
  function updateModules(w,s,dt) {
    const p=w.player;
    if(s.mods['ward-up']){
      if(p.shield>0) s.wardTimer=12;
      else if((s.wardTimer-=dt)<=0){
        p.shield=1; s.wardTimer=12;
        fx(w,'sweep','orbit',p.x,p.y,64,.38);
        emit(w,'pickup',p.x,p.y,'shield',1);
      }
      if(s.mods['pierce-up'] && p.shield>0 && (s.bladeTimer-=dt)<=0) {
        const a=closest(w,p.x,p.y,[],1300);
        s.bladeTimer=a?2.6:.2;
        if(a){
          const b=closest(w,p.x,p.y,[a],1300)||a;
          [a,b].forEach((e,i)=>{
            const base=Math.atan2(e.y-p.y,e.x-p.x)+(i?1:-1)*.20;
            w.spawnBullet({x:p.x+(i?1:-1)*13,y:p.y-8,vx:Math.cos(base)*590,vy:Math.sin(base)*590,
              homing:3.5,pierce:1,life:1.8,r:6,damage:p.damage*1.6,team:'player',kind:'escort-blade'});
          });
          emit(w,'secondary',p.x,p.y,'orbit',2);
        }
      }
    }
    if(s.mods['tide-up'] && (s.tideTimer-=dt)<=0) {
      const at=bestCluster(w,82,true);
      s.tideTimer=at?3.2:.25;
      if(at) pendingBurst(w,s,at.x,at.y,82,1.4,.48,'tide');
    }
    for(let i=s.fuses.length-1;i>=0;i--){
      const f=s.fuses[i]; f.age+=dt;
      fx(w,'seed','implosion',f.x,f.y,f.r,.08,{progress:clamp(f.age/f.delay,0,1)});
      if(f.age<f.delay) continue;
      s.fuses.splice(i,1);
      for(const e of (w.enemies||[]).slice()){
        if(onField(w,e)&&dist2(e,f)<=(f.r+finite(e.r,15))**2) damage(w,e,p.damage*f.power,f.kind);
      }
      fx(w,'implosion','implosion',f.x,f.y,f.r,.3);
      if(f.kind==='tide' && s.mods['fuse-up']) {
        pendingBurst(w,s,f.x,f.y,122,2.3,.45,'aftershock');
      }
    }
  }
  function onHit(w, b, e) {
    if(!b||!e) return;
    if(b.prismSplit)splitPrism(w,b);
    if (b.v2Weapon === 'ricochet') emit(w,'bank-hit',e.x,e.y,'ricochet',b.damage);
    if(e.invulnerable||(!b.relay&&!b.fuse)) return;
    const s=setup(w);
    if(b.fuse){
      b.fuse=false;
      pendingBurst(w,s,e.x,e.y,58,1.6,.3,'fuse');
    }
    if(b.relay){
      b.relay=false;
      let from=e; const seen=[e], points=[[e.x,e.y]];
      for(let i=0;i<(s.spread?2:1);i++){
        const next=closest(w,from.x,from.y,seen,s.spread?146:116);
        if(!next) break;
        seen.push(next); points.push([next.x,next.y]);
        damage(w,next,w.player.damage*.78,'relay');
        from=next;
      }
      if(points.length>1) fx(w,'relay','ricochet',e.x,e.y,8,.2,{points});
    }
  }

  // The survivor armory is run-local. The handbook, selection screen and engine
  // share stable IDs; the campaign's original three loadouts stay separate.
  const SURVIVOR = Object.freeze({
    weapons: [
      ['ricochet','折光飞梭','近距离锁定目标，飞梭可穿透并在场边反弹。','万花镜','飞梭首次命中或撞墙，向三面分裂。','#ffc56a'],
      ['orbit','月轮刃环','月刃绕身切割；沿敌群边缘走能连续命中。','双月食','近侧刃环之外再生一圈反转月刃。','#65f0cb'],
      ['implosion','引力种子','在射程内最密处种下奇点，牵引、坍缩并灼烧。','二重天井','坍缩后在同一位置再次牵引并引爆。','#b99aff'],
      ['arc','跃迁电弧','电弧沿相邻目标跳跃并感电；四阶起有延时余击。','分叉风暴','闪电从首目标分叉；新支路避开已命中的敌人。','#80d9ff'],
      ['lance','极光刻线','对齐射程内的敌人，两段光束先后贯穿，第二段施加破甲。','十字天光','主光束贯穿后，命中点横向再开一道双向切线。','#ff96cd'],
      ...[
        ['petal','樱花扇','五瓣扇射','花雨','额外反向开花',.69,5,.29,'fire'],
        ['bee','蜂后','放飞追踪蜂群','蜂群','蜂群数量翻倍',1.2,3,.7,'shock'],
        ['frost','冰晶弓','寒冰穿刺','极寒','加射冰晶并扩大穿透',.63,2,.11,'frost'],
        ['wheel','风车','旋转四向飞刃','飓风','八向风刃',.55,4,1.571,'fracture'],
        ['sun','小太阳','近身灼热星环','日冕','加发外环',1.6,10,.628,'fire'],
        ['bell','风铃','慢速追踪冰铃','霜铃','回响追踪',1,4,1.0,'frost'],
        ['meteor','流星锤','重型燃烧弹','陨石雨','爆裂双星',1.45,1,.18,'fire'],
        ['cross','十字弩','直线穿甲重弩','猎龙','双重贯穿',.52,1,.08,'fracture'],
        ['spark','电光蝶','交错摆动电弹','蝶舞','双倍电蝶',.38,2,.45,'shock'],
        ['pearl','珍珠炮','弹墙珍珠','龙宫','散射珍珠',.83,3,.43,'frost'],
        ['mist','雾灯','缓行穿透火雾','灯海','双排火雾',1.1,5,.38,'fire'],
        ['leaf','竹叶','高速穿甲飞叶','千叶','二重叶阵',.29,2,.15,'fracture']
      ].map(([id,title,desc,evo,detail,period,count,spread,element])=>[id,title,desc,evo,detail,
        {fire:'#ff955a',shock:'#ffd54b',frost:'#80eaff',fracture:'#aee884'}[element],{period,count,spread,element}]),
      ['nova','潮汐震环','向外发出冰潮，击退并减速靠近的普通敌人。','回流潮','第一道冲击环扩散到边界后，反向回扫一次。','#ff987c']
    ].map(([id,title,desc,evolution,evolutionDesc,color,pattern])=>Object.freeze({id,title,desc,evolution,evolutionDesc,color,pattern,maxRank:5})),
    secondary: [
      ['needle','追星针','自动追瞄最近目标，单发快、空窗短。','#e1efff'],
      ['drone','伴飞萤','左右交替发射会转向的萤火弹。','#91ffcb'],
      ['fan','彩羽','扇射三枚火羽。','#ff987c'],
      ['ice','雪团','冰冻贯穿弹。','#86eaff'],
      ['firefly','萤群','多方向追踪弹。','#94ed91'],
      ['drum','震鼓','近身冲击波。','#e6aa75'],
      ['needleRain','暴雨','快速穿甲连发。','#f8cbff'],
      ['mine','落星雷','在阵前敌群埋雷，短暂预警后爆破。','#ffd78f']
    ].map(([id,title,desc,color])=>Object.freeze({id,title,desc,color,maxRank:3}))
  });
  const SV_PERIOD={ricochet:.41,orbit:.18,implosion:1.70,arc:.93,lance:1.38,nova:1.70};
  const SV_REACH={ricochet:224,orbit:135,implosion:208,arc:204,lance:254,nova:156};
  // Range and visible simulation are separate: a visible spawn beyond this radius
  // remains a moving threat until the player closes the gap. Area widens a build
  // but never upgrades seeking into global targeting.
  function reachFor(id,rank,st){
    return (SV_REACH[id]||205)*(1+.018*(rank-1))*Math.min(1.18,1+(st.area-1)*.22);
  }
  function shot(w,x,y,a,speed,kind,amount,extra){
    return w.spawnBullet(Object.assign({x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,
      kind,team:'player',damage:amount,r:4,life:1.75},extra));
  }
  function splitPrism(w,b){
    if(!b.prismSplit)return;
    b.prismSplit=false;
    // No recursive fragments, even on a wall hit followed by an enemy hit.
    const a=Math.atan2(b.vy,b.vx);
    for(const shift of [-.92,0,.92])shot(w,b.x,b.y,a+shift,560,'shard',b.damage*.58,{life:.47,r:3.3,pierce:1,hitMeta:{element:'fracture'}});
    fx(w,'bank','ricochet',b.x,b.y,23,.16);
  }
  function armCombat(w) {
    return w._survivorWeapons || (w._survivorWeapons={clock:0,cd:Object.create(null),
      side:0,sideCount:0,autoLock:0,fields:[],blades:[],pending:[]});
  }
  function drawChain(w,s,first,length,range,amount,seen,origin,echo){
    const points=[[origin.x,origin.y]]; let e=first;
    for(let i=0;e&&i<length;i++){
      seen.push(e);points.push([e.x,e.y]);
      const hit=amount*Math.max(.65,1-i*.08);
      damage(w,e,hit*(echo?.77:1),'arc',{element:'shock',strike:1,series:echo?2:1});
      if(echo&&alive(e)&&s.pending.length<36)
        s.pending.push({type:'spark',left:.12+i*.018,target:e,power:hit*.29});
      if(i+1<length)e=closest(w,e.x,e.y,seen,range);
    }
    if(points.length>1)fx(w,'relay','arc',origin.x,origin.y,4,.19,{points});
  }
  function beam(w,origin,ux,uy,min,max,width,amount,stage=1){
    for(const e of w.enemies){
      if(!onField(w,e))continue;
      const dx=e.x-origin.x,dy=e.y-origin.y,proj=dx*ux+dy*uy;
      if(proj<min-e.r||proj>max+e.r||Math.abs(dx*uy-dy*ux)>width+e.r)continue;
      damage(w,e,amount,'lance',{element:stage>1?'fracture':undefined,strike:stage,series:2});
    }
    fx(w,'relay','lance',origin.x,origin.y,width,.25,
      {points:[[origin.x+ux*min,origin.y+uy*min],[origin.x+ux*max,origin.y+uy*max]]});
  }
  function makeField(s,type,at,r,amount,life,extra){
    if(s.fields.length>=48)return;
    s.fields.push(Object.assign({type,x:at.x,y:at.y,r,amount,life,age:0},extra||{}));
  }
  function mainAttack(w,s,id,rank,t,st,charged){
    const p=w.player, m=rank>=5, a=Math.atan2(t.y-p.y,t.x-p.x), boost=charged?1.4:1;
    const dmg=p.damage*st.damage*(1+.13*(rank-1))*boost, size=Math.min(1.55,st.area)*(charged?1.12:1);
    const pattern=SURVIVOR.weapons.find(x=>x.id===id)?.pattern;
    if(pattern){
      const {count,spread,element}=pattern;
      const base=id==='wheel'?s.clock*3:id==='spark'?a+.36*Math.sin(13*s.clock):a;
      const speed={mist:135,meteor:300,bee:390,bell:260,leaf:910,sun:265}[id]||610;
      for(let i=0;i<count*(m?2:1);i++){
        const offset=i<count?0:id==='petal'?Math.PI:spread/2;
        shot(w,p.x,p.y,base+offset+(i%count-(count-1)/2)*spread,speed,id,
          dmg*({meteor:5,cross:2.3,mist:1.1,leaf:.69}[id]||.96),
          {r:({meteor:18,mist:14,bell:9}[id]||5)*size,life:(id==='sun'?.52:1.2)*st.duration,
           homing:id==='bee'||id==='bell'?5:0,pierce:element==='fracture'||id==='frost'||id==='mist'?rank:0,
           v2Weapon:id==='pearl'?'ricochet':id,survivorBank:id==='pearl',wallBounces:id==='pearl'?3:0,hitMeta:{element}});
      }
      return;
    }
    if(id==='ricochet'){
      const angles=rank>=3?[-.15,0,.15]:[0];
      for(const shift of angles)shot(w,p.x,p.y,a+shift,720,'ricochet',dmg*1.18,
        {r:5*size,life:Math.min(1.45,.78*st.duration+rank*.05),pierce:rank>=2?2:1,v2Weapon:'ricochet',survivorBank:true,
          wallBounces:1+rank,bankBaseDamage:dmg*1.18,prismSplit:m});
    } else if(id==='orbit'){
      // The blades are anchored to the player, never to a remote enemy.
      const n=rank>=3?4:rank>=2?3:2;
      s.blades=[];
      function ring(radius,count,angle,reverse){
        for(let i=0;i<count;i++){
          const heading=angle+i*TAU/count;
          s.blades.push({x:p.x+Math.cos(heading)*radius,y:p.y+Math.sin(heading)*radius,heading,radius,reverse});
        }
      }
      ring((52+rank*4)*size,n,s.clock*5,false);
      if(m)ring(112*size,4,-s.clock*3.7,true);
      for(const e of w.enemies){
        if(!onField(w,e))continue;
        const r=finite(e.r,15)+(rank>=4?26:20)*size;
        if(s.blades.some(b=>dist2(b,e)<=r*r)){
          damage(w,e,dmg*1.34,'orbit');emit(w,'slice',e.x,e.y,'orbit',1);
        }
      }
    } else if(id==='implosion'){
      const radius=(63+rank*5)*size, at=bestCluster(w,radius*.88,true,reachFor(id,rank,st))||t;
      makeField(s,'gravity',at,radius,dmg*2.75,.46*st.duration,{echo:m});
    } else if(id==='arc'){
      const seen=[],reach=Math.min(132,(76+rank*5)*size);
      drawChain(w,s,t,rank>=3?4:rank>=2?3:2,reach,dmg*1.28,seen,p,rank>=4);
      if(m){
        const branch=closest(w,t.x,t.y,seen,reach*1.55);
        if(branch)drawChain(w,s,branch,4,reach*1.1,dmg*1.09,seen,t,true);
      }
    } else if(id==='lance'){
      const ux=Math.cos(a),uy=Math.sin(a),widen=(9+rank*.85)*size, span=reachFor(id,rank,st)+55;
      const start={x:p.x,y:p.y};
      beam(w,start,ux,uy,0,span,widen,dmg*.91);
      // Replay the *actual line* 130ms later, not bonus text or mark-and-forget
      // damage. Enemies can enter or leave it and only actual impacts are counted.
      if(s.pending.length<36)s.pending.push({type:'beam',left:.13,origin:start,ux,uy,min:0,max:span,width:widen,amount:dmg*1.02});
      if(m&&s.pending.length<36)s.pending.push({type:'beam',left:.22,origin:{x:t.x,y:t.y},
        ux:-uy,uy:ux,min:-span*.56,max:span*.56,width:widen*.86,amount:dmg*1.28});
    } else if(id==='nova'){
      makeField(s,'wave',p,(108+rank*11)*size,dmg*2,.46*st.duration,{seen:new Set(),returning:false,echo:m});
    }
    if(id!=='orbit')emit(w,'fire',p.x,p.y,id,rank);
  }
  function animateFields(w,s,dt){
    // Children are scheduled after this tick; a long frame cannot double-detonate them.
    const next=[];
    for(const f of s.fields){
      const old=f.age;f.age=Math.min(f.life,old+dt);
      if(f.type==='wave'){
        const prev=f.r*(f.returning?1-old/f.life:old/f.life);
        const now=f.r*(f.returning?1-f.age/f.life:f.age/f.life);
        fx(w,'pulse-wave','nova',f.x,f.y,Math.max(3,now),Math.min(.09,dt*1.1),{returning:f.returning});
        for(const e of w.enemies){
          if(!onField(w,e)||f.seen.has(e))continue;
          const dx=e.x-f.x,dy=e.y-f.y,d=Math.hypot(dx,dy);
          if(d>Math.max(prev,now)+e.r||d<Math.min(prev,now)-e.r)continue;
          f.seen.add(e);damage(w,e,f.amount,'nova',{element:'frost',strike:f.returning?2:1,series:f.echo||f.returning?2:1});
          if(!e.boss&&e.type!=='queen'&&d>1&&!f.returning){e.x=clamp(e.x+dx/d*14,0,w.w);e.y=clamp(e.y+dy/d*14,0,w.h);}
        }
        if(f.age===f.life&&f.echo)
          next.push({...f,age:0,returning:true,seen:new Set(),echo:false,amount:f.amount*.85});
      } else {
        const isMine=f.type==='mine', pull=isMine?0:113*(V2.runs.stats(w).pullRate||1);
        fx(w,'seed',isMine?'mine':'implosion',f.x,f.y,f.r,Math.min(.09,dt*1.1),{progress:f.age/f.life,boosted:!!f.echo});
        for(const e of w.enemies){
          if(!onField(w,e))continue;
          const dx=f.x-e.x,dy=f.y-e.y,d=Math.hypot(dx,dy);
          if(d>f.r+e.r)continue;
          if(pull&&d>3&&!e.boss&&e.type!=='queen'){
            const move=Math.min(d-3,Math.max(0,1-d/(f.r+e.r))*pull*dt);
            e.x+=dx/d*move;e.y+=dy/d*move;
          }
          if(f.age===f.life)damage(w,e,f.amount,isMine?'mine':'implosion',{element:'fire'});
        }
        if(f.age===f.life){
          fx(w,'implosion',isMine?'mine':'implosion',f.x,f.y,f.r,.29,{boosted:!!f.echo});
          emit(w,'burst',f.x,f.y,isMine?'mine':'implosion',f.r);
          if(f.echo)next.push({...f,age:0,life:.36,echo:false,r:f.r*1.18,amount:f.amount*.80});
        }
      }
      if(f.age<f.life)next.push(f);
    }
    s.fields=next;
  }
  function sideAttack(w,s,side,t,st){
    const p=w.player,rank=clamp(finite(side.rank,1),1,3),a=Math.atan2(t.y-p.y,t.x-p.x);
    const dmg=p.damage*st.damage*st.secondaryPower*(1+.20*(rank-1));
    if(side.id==='drum'){makeField(s,'wave',p,172*st.area,dmg,.34,{seen:new Set()});return 1.1;}
    const spec={fan:[3,.31,'fire',.57],ice:[1,0,'frost',.46],firefly:[4,1.25,'shock',.88],needleRain:[1,0,'fracture',.18]}[side.id];
    if(spec){
      const [n,gap,element,delay]=spec;
      for(let i=0;i<n;i++)shot(w,p.x,p.y,a+(i-(n-1)/2)*gap,545,side.id,dmg*(n===1?.85:.65),
        {pierce:side.id==='ice'?rank+1:0,homing:side.id==='firefly'?6:0,hitMeta:{element}});
      return delay;
    }
    if(side.id==='mine'){
      const at=bestCluster(w,65*st.area,true,206)||t;
      makeField(s,'mine',at,(59+rank*7)*st.area,2.2*dmg,.30*st.duration);
      return 1.46-.12*rank;
    }
    if(side.id==='drone'){
      const offset=(s.sideCount%2?1:-1)*21;
      for(let i=0;i<(rank>=3?2:1);i++)shot(w,p.x+offset,p.y+3,a+(i?-.25:.25),470,'drone',1.34*dmg,
        {r:5,homing:3+rank,life:Math.min(1.15,.72*st.duration),pierce:rank>=2?1:0});
      return .62;
    }
    shot(w,p.x,p.y,a,840,'needle',.63*dmg,{r:3.5,pierce:rank-1,life:.50});
    return .34-rank*.035;
  }
  function survivorStep(w,dt){
    // Give the already populated opening a few actual frames on screen before
    // instant beams and chains land. No fade-in, no offscreen spawn waiting.
    if(finite(w.stageTime,1)<.16)return;
    const s=armCombat(w),p=w.player,arm=V2.runs.armory(w);
    const st=V2.runs.stats(w);
    s.clock+=dt;s.autoLock=Math.max(0,s.autoLock-dt);
    p.energy=clamp(p.energy+dt*9,0,p.maxEnergy);
    // Keep transient effects bounded under 120Hz updates; the beam/ring duration
    // remains real-time. Orbit blade positions interpolate even between hit tests.
    for(let i=w.weaponFx.length-1;i>=0;i--){
      const f=w.weaponFx[i];f.life-=dt;
      if(f.life<=0||f.type==='seed'||f.type==='pulse-wave'||f.type==='orbit')w.weaponFx.splice(i,1);
    }
    const orbit=arm.weapons.orbit;
    if(orbit){
      const n=orbit>=3?4:orbit>=2?3:2;
      for(let i=0;i<n+(orbit>=5?4:0);i++){
        const outer=i>=n,a=outer?-s.clock*3.7+(i-n)*TAU/4:s.clock*5+i*TAU/n,r=(outer?112:52+orbit*4)*Math.min(1.55,st.area);
        fx(w,'orbit','orbit',p.x+Math.cos(a)*r,p.y+Math.sin(a)*r,outer?10:8,dt*1.05,{angle:a,boosted:outer});
      }
    }
    let t,checked=false;
    function nearest(){if(!checked||(t&&!onField(w,t))){t=closest(w,p.x,p.y,[],Infinity);checked=true;}return t;}
    for(const weapon of SURVIVOR.weapons){
      const id=weapon.id,rank=arm.weapons[id]||0;if(!rank)continue;
      s.cd[id]=finite(s.cd[id],0)-dt;if(s.cd[id]>0)continue;
      if(!nearest()||dist2(p,t)>reachFor(id,rank,st)**2){s.cd[id]=.075;continue;}
      mainAttack(w,s,id,rank,t,st,false);
      s.cd[id]+=(weapon.pattern?.period||SV_PERIOD[id])*(id==='lance'&&rank<=2?.88:1)*st.cooldown*(1-(rank-1)*.04);
    }
    s.side-=dt;
    if(s.side<=0){
      if(nearest() && dist2(p,t)<=205**2){s.sideCount++;s.side=sideAttack(w,s,arm.secondary||{id:'needle',rank:1},t,st)*st.cooldown;}
      else s.side=.075;
    }
    if(p.energy>=p.maxEnergy&&s.autoLock<=0&&nearest()&&dist2(p,t)<=244**2){
      const id=arm.weapons[p.weapon]?p.weapon:SURVIVOR.weapons.find(it=>arm.weapons[it.id])?.id;
      if(id){
        if(dist2(p,t)<=reachFor(id,arm.weapons[id],st)**2)mainAttack(w,s,id,arm.weapons[id],t,st,true);
        // Also release a readable outward pulse so the charged orbit has a
        // distinct ranged payoff; do not consume a full meter on an empty screen.
        makeField(s,'wave',p,Math.min(241,196*st.area),p.damage*1.55*st.damage,.38,{seen:new Set()});
        emit(w,'skill',p.x,p.y,id,1);p.energy=0;s.autoLock=2.5;
      }
    }
    for(let i=s.pending.length-1;i>=0;i--){
      const q=s.pending[i];q.left-=dt;if(q.left>0)continue;s.pending.splice(i,1);
      if(q.type==='beam')beam(w,q.origin,q.ux,q.uy,q.min,q.max,q.width,q.amount,2);
      else if(q.type==='spark'&&onField(w,q.target)&&w.enemies.includes(q.target)){
        const e=q.target;damage(w,e,q.power,'arc',{element:'shock',strike:2,series:2});
        fx(w,'relay','arc',e.x,e.y,3,.12,{points:[[e.x-10,e.y-4],[e.x,e.y],[e.x+7,e.y+6]]});
      }
    }
    animateFields(w,s,dt);
  }

  function draftRandom(seed) {
    return function(){
      let v=seed=(seed+0x6d2b79f5)>>>0;
      v=Math.imul(v^(v>>>15),v|1);
      v^=v+Math.imul(v^(v>>>7),v|61);
      return ((v^(v>>>14))>>>0)/4294967296;
    };
  }
  function shuffle(list,rand){
    const a=list.slice();
    for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
    return a;
  }
  function card(w,s,id) {
    const p=w.player, part=PARTS[id];
    if(part){
      const r=RECIPES.find(r=>r.ids.includes(id)), other=r.ids.find(x=>x!==id);
      return {id,title:part[0],desc:part[1],tag:part[2],synergy:
        owned(s,other)?('选后进化：'+r.name+'。'+r.effect):('与「'+PARTS[other][0]+'」组成 '+r.name+'。')};
    }
    const cur=LOADOUTS.find(x=>x.id===p.weapon), rank=s.ranks[p.weapon];
    if(id.startsWith('equip:')){
      const item=LOADOUTS.find(x=>x.id===id.slice(6));
      return {id,title:'换装 · '+item.title,desc:item.desc,tag:'换打法',synergy:'替换副武器，保留已选模块。'};
    }
    const data={
      'weapon-up':[cur.title+' · '+(rank+1)+'阶',p.weapon==='ricochet'?'飞梭发射更快，多一次弹墙。':p.weapon==='orbit'?'扩大刃环；2 阶、4 阶增加刀刃。':'奇点更大、蓄势更快，爆破更强。','副武器'],
      'damage-up':['高能弹芯','主炮、副武器与模块伤害提高 18%。','火力'],
      'rate-up':['疾速扳机','主炮射速提高 15%，更快触发按轮次计数的效果。','射速'],
      'charge-up':['能量回流','每秒额外恢复 1.5 能量，主动技能更快就绪。','主动技'],
      'repair':['紧急修复','恢复 2 格生命，补充 25 能量。','即时'],
      'shield-up':['防护充能','立即补充 1 格护盾（最多 3 格）。','即时']
    }[id];
    return {id,title:data[0],desc:data[1],tag:data[2],synergy:''};
  }
  function selection(w) {
    if(w.run && V2.runs && V2.runs.choices)return V2.runs.choices(w);
    const s=setup(w), p=w.player;
    const key=[w.level,w.wave,s.upgrades,p.weapon].join(':');
    if(s.selectionKey===key&&s.selection)return s.selection.map(x=>({...x}));
    const rand=draftRandom(s.draftSeed ^ Math.imul(s.upgrades+1,0x9e3779b1) ^ Math.imul(finite(w.wave,0),0x85ebca6b));
    const ids=[], add=id=>{if(id && !ids.includes(id) && ids.length<3)ids.push(id);};
    const recipes=shuffle(RECIPES,rand);
    const needRepair=p.hp<p.maxHp*.67, canRepair=p.hp<p.maxHp||p.energy<p.maxEnergy;
    if(needRepair||(s.ranks[p.weapon]>=4&&s.damageRank>=4&&s.chargeRank>=4&&canRepair))add('repair');
    if(!s.upgrades){
      // One offered module from each family: a direction, not three near-identical stats.
      for(const r of recipes)add(shuffle(r.ids,rand)[0]);
    }else{
      const incomplete=recipes.filter(r=>r.ids.filter(id=>owned(s,id)).length===1);
      if(incomplete.length)add(incomplete[0].ids.find(id=>!owned(s,id)));
      // Always offer an unexplored direction while one exists.
      const untouched=recipes.find(r=>r.ids.every(id=>!owned(s,id)));
      if(untouched)add(shuffle(untouched.ids,rand)[0]);
      const pool=Object.keys(PARTS).filter(id=>!owned(s,id));
      if(s.ranks[p.weapon]<4)pool.push('weapon-up');
      if(s.rateRank<3)pool.push('rate-up');
      if(s.damageRank<4)pool.push('damage-up');
      if(s.chargeRank<4)pool.push('charge-up');
      if(p.shield<3)pool.push('shield-up');
      if(needRepair)pool.push('repair');
      LOADOUTS.forEach(x=>{if(x.id!==p.weapon)pool.push('equip:'+x.id);});
      for(const id of shuffle(pool,rand))add(id);
      // If all progression is capped, two alternate loadouts remain, plus a genuine
      // option: collect score rather than offering a full-health repair.
      if(ids.length<3&&canRepair)add('repair');
      if(ids.length<3)add('salvage');
    }
    const order=ids[0]==='repair'?ids:shuffle(ids,rand);
    s.selection=order.map(id=>id==='salvage'?{id,title:'回收样本',desc:'本局得分 +250，不改变火力。',tag:'结算',synergy:''}:card(w,s,id));
    s.selectionKey=key;
    return s.selection.map(x=>({...x}));
  }
  function apply(w, id) {
    if (!w || !w.player || typeof id !== 'string') return false;
    if(w.run && V2.runs && V2.runs.apply)return V2.runs.apply(w,id);
    const s = setup(w), p = w.player;
    let changed = false;
    const previousTitle = id==='weapon-up' ? card(w,s,id).title : '';
    const before = RECIPES.filter(r=>activeRecipe(s,r));
    if (id.startsWith('equip:') && VALID.has(id.slice(6))) {
      if (p.weapon === id.slice(6)) return false;
      p.weapon = id.slice(6); s.orbitActive = 0; s.orbitHits.clear(); s.secondaryTimer = .15;
      changed = true;
    } else if (Object.prototype.hasOwnProperty.call(PARTS,id) && id!=='spread-up' && !owned(s,id)) {
      s.mods[id]=true;
      if(id==='ward-up')p.shield=Math.min(3,Math.max(0,finite(p.shield,0))+1);
      changed=true;
    } else if (id === 'weapon-up' && s.ranks[p.weapon] < 4) { s.ranks[p.weapon]++; changed = true; }
    else if (id === 'damage-up' && s.damageRank < 4) { p.damage *= 1.18; s.damageRank++; changed = true; }
    else if (id === 'rate-up' && s.rateRank < 3) { p.fireRate = Math.min(18, p.fireRate * 1.15); s.rateRank++; changed = true; }
    else if (id === 'spread-up' && !s.spread) { s.spread = 1; changed = true; }
    else if (id === 'charge-up' && s.chargeRank < 4) { s.chargeRank++; changed = true; }
    else if (id === 'salvage') { w.score=finite(w.score,0)+250; changed=true; }
    else if (id === 'shield-up' && p.shield<3) { p.shield = Math.min(3, Math.max(0, finite(p.shield, 0)) + 1); changed = true; }
    else if (id === 'repair' && (p.hp < p.maxHp || p.energy < p.maxEnergy)) { p.hp = Math.min(p.maxHp, p.hp + 2); p.energy = Math.min(p.maxEnergy, p.energy + 25); changed = true; }
    if (!changed) return false;
    const title=id==='salvage'?'回收样本':previousTitle||card(w,s,id).title;
    s.history.push(title);
    for(const r of RECIPES) if(activeRecipe(s,r)&&!before.includes(r)){
      emit(w,'evolution',p.x,p.y,r.name,r.effect);
    }
    s.upgrades++; s.selectionKey = ''; s.selection = null;
    emit(w, 'upgrade', p.x, p.y, id, s.upgrades);
    return true;
  }
  V2.weapons = { init:setup, update, choices: selection, apply, updateBullet, onHit,
    loadouts: LOADOUTS, survivorCatalog:SURVIVOR, survivorTargetVisible,
    // Read-only handbook built from the same data as live drafts; callers receive copies.
    guide() { return RECIPES.map(r=>({name:r.name,parts:r.ids.map(id=>PARTS[id][0]),effect:r.effect})); },
    info(w) {
      if(w.run && V2.runs && V2.runs.buildInfo)return V2.runs.buildInfo(w);
      const s=setup(w), id=w.player.weapon, completed=RECIPES.filter(r=>activeRecipe(s,r));
      const bonuses=Object.keys(PARTS).filter(k=>owned(s,k)).map(k=>PARTS[k][0]);
      if(s.damageRank)bonuses.push('高能弹芯 ×'+s.damageRank);
      if(s.rateRank)bonuses.push('疾速扳机 ×'+s.rateRank);
      if(s.chargeRank)bonuses.push('能量回流 ×'+s.chargeRank);
      return {id,rank:s.ranks[id],active:s.orbitActive>0,cost:w.player.maxEnergy,
        buildName:completed.length?completed.map(r=>r.name).join(' + '):bonuses[0]||LOADOUTS.find(l=>l.id===id).title,
        bonuses, history:s.history.slice(),
        recipes:RECIPES.filter(r=>r.ids.some(k=>owned(s,k))).map(r=>activeRecipe(s,r)?'已进化 · '+r.name+'：'+r.effect:
          '再选「'+PARTS[r.ids.find(k=>!owned(s,k))][0]+'」→ '+r.name+'：'+r.effect)};
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = V2.weapons;
})(typeof globalThis !== 'undefined' ? globalThis : window);
