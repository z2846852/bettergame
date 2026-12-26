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
  function bestCluster(w, radius, allowBehind) {
    const p = w.player;
    const list = (w.enemies || []).filter(e => onField(w, e) && (allowBehind || e.y < p.y - 28));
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
    loadouts: LOADOUTS,
    // Read-only handbook built from the same data as live drafts; callers receive copies.
    guide() { return RECIPES.map(r=>({name:r.name,parts:r.ids.map(id=>PARTS[id][0]),effect:r.effect})); },
    info(w) {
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
