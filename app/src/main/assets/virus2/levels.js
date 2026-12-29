/* Virus 2 — original encounter director. No dependency on the original game. */
(function (root) {
  'use strict';
  const V2 = root.V2 || (root.V2 = {});
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const finite = (v, fallback) => Number.isFinite(v) ? v : fallback;
  const TYPES = Object.freeze({
    mote: Object.freeze({ name: '游孢', role: '直进目标', r: 18, hp: 24, speed: 64, color: '#42e3bd', score: 80 }),
    dart: Object.freeze({ name: '针刺', role: '预告后冲刺', r: 17, hp: 32, speed: 67, color: '#ffac67', score: 120 }),
    bulwark: Object.freeze({ name: '盾囊', role: '为两名邻居加盾', r: 25, hp: 66, speed: 43, color: '#75baff', score: 180 }),
    medic: Object.freeze({ name: '愈核', role: '为受伤邻居回血', r: 22, hp: 48, speed: 45, color: '#8be895', score: 180 }),
    volatile: Object.freeze({ name: '爆胞', role: '击破引爆附近敌人', r: 21, hp: 30, speed: 57, color: '#ffce67', score: 140 }),
    prism: Object.freeze({ name: '棱晶', role: '瞄准后发射三连弹', r: 23, hp: 52, speed: 48, color: '#c8a0ff', score: 160 }),
    queen: Object.freeze({ name: '母巢', role: '扇射与闸道交替', r: 48, hp: 740, speed: 58, color: '#ff758e', score: 1800 }),
    drift: Object.freeze({ name:'轻潮孢', role:'随潮列队；漏过不侵蚀', r:10, hp:8, speed:126, color:'#7de7e6', score:30 }),
    skate: Object.freeze({ name:'巡哨', role:'边路突进；锁定后点射，漏过侵蚀', r:14, hp:46, speed:150, color:'#ff9f67', score:125 }),
    lantern: Object.freeze({ name:'浮灯', role:'击破清除周围敌弹并释放能量；可放过', r:19, hp:48, speed:64, color:'#ffe7a2', score:235 })
  });

  // All x values are logical pixels in a 480 × 800 playfield.
  // Each encounter has a distinct composition rather than merely multiplying HP.
  const roster = [
    ['初次净化', '拖动闪避，靠近掉落自动拾取。', [
      ['mote', 'mote', 'volatile', 'mote', 'mote', 'volatile'],
      ['mote', 'mote', 'volatile', 'mote', 'mote', 'mote', 'volatile', 'mote']]],
    ['引爆连锁', '金色爆胞击破后会炸伤附近敌人。', [
      ['mote','volatile','mote','mote','volatile','mote','mote','volatile'],
      ['volatile','mote','mote','volatile','mote','mote','volatile','mote','mote'],
      ['mote','volatile','mote','volatile','mote','mote','volatile','mote','mote','mote']]],
    ['针刺来袭', '橙色瞄准线锁定后，横移即可避开。', [
      ['mote','mote','dart','volatile','mote','dart','mote'],
      ['dart','mote','volatile','mote','dart','mote','mote','dart'],
      ['mote','dart','volatile','mote','dart','mote','volatile','dart','mote']]],
    ['拆除护卫', '蓝色盾囊保护邻居，优先拆掉它。', [
      ['mote','bulwark','mote','volatile','mote','dart','mote','mote'],
      ['mote','bulwark','mote','dart','volatile','mote','mote','dart','mote'],
      ['mote','bulwark','mote','volatile','dart','mote','bulwark','mote','mote','dart']]],
    ['切断补给', '绿色愈核会治疗受伤的普通敌人。', [
      ['mote','medic','mote','volatile','dart','mote','mote','prism'],
      ['mote','bulwark','medic','mote','volatile','mote','prism','mote','dart'],
      ['prism','mote','volatile','medic','mote','dart','mote','bulwark','mote','volatile']]],
    ['第一母巢', '首领攻击前会预告；射线锁定后再移动。', [
      ['mote','volatile','dart','mote','prism','mote','volatile','dart'],
      ['mote','bulwark','mote','medic','volatile','prism','mote','dart'],
      ['queen','mote','mote','volatile','mote']]],
    ['镜面走廊', '棱晶的三连弹之间留有空隙。', [
      ['prism','mote','volatile','prism','mote','dart','mote','prism','volatile'],
      ['mote','prism','bulwark','mote','volatile','prism','dart','mote','mote','prism'],
      ['prism','mote','medic','volatile','dart','prism','mote','volatile','prism','mote','dart']]],
    ['双翼包夹', '冲刺与直进交错，留在中下方更好躲。', [
      ['dart','mote','dart','volatile','mote','dart','mote','prism','mote'],
      ['mote','dart','volatile','dart','bulwark','mote','dart','mote','prism','mote'],
      ['dart','medic','mote','dart','volatile','prism','mote','dart','mote','volatile','dart']]],
    ['护盾链', '同屏护盾有限，拆掉源头就能全部解除。', [
      ['mote','bulwark','mote','volatile','prism','mote','bulwark','mote','dart'],
      ['mote','bulwark','mote','medic','volatile','dart','mote','bulwark','mote','prism'],
      ['prism','mote','bulwark','volatile','mote','dart','medic','mote','bulwark','mote','volatile']]],
    ['净化花园', '爆胞挤在支援单位旁，利用连锁清场。', [
      ['mote','volatile','medic','mote','volatile','dart','prism','volatile','mote','mote'],
      ['volatile','bulwark','mote','volatile','medic','mote','dart','volatile','prism','mote'],
      ['mote','volatile','prism','medic','volatile','mote','bulwark','volatile','dart','mote','prism']]],
    ['紫潮', '先躲瞄准弹，再把副武器留给密集阵。', [
      ['prism','mote','dart','prism','volatile','mote','prism','medic','mote','dart'],
      ['mote','prism','bulwark','dart','volatile','prism','mote','medic','prism','mote','dart'],
      ['prism','dart','mote','volatile','bulwark','prism','mote','dart','medic','prism','volatile','mote']]],
    ['裂隙母巢', '扇射与两条闸道交替，闸道之间永远有路。', [
      ['dart','mote','prism','volatile','bulwark','mote','medic','mote','prism','dart'],
      ['prism','mote','volatile','dart','medic','mote','bulwark','prism','volatile','mote','dart'],
      ['queen','mote','volatile','mote','dart','volatile']]],
    ['交叉清扫', '躲开一侧针刺，再扫另一侧支援。', [
      ['dart','mote','prism','volatile','dart','mote','bulwark','mote','dart','prism','volatile'],
      ['mote','prism','dart','medic','volatile','dart','mote','bulwark','mote','prism','dart'],
      ['dart','prism','volatile','mote','bulwark','dart','medic','mote','prism','volatile','dart','mote']]],
    ['断环', '盾囊不能互相保护，抓住这个突破口。', [
      ['mote','bulwark','mote','prism','volatile','medic','mote','bulwark','dart','mote','prism'],
      ['mote','bulwark','volatile','mote','dart','medic','prism','mote','bulwark','mote','volatile','dart'],
      ['prism','mote','bulwark','dart','volatile','medic','mote','bulwark','prism','volatile','mote','dart']]],
    ['炽热净化', '不要放过爆胞，连锁可以节省大量火力。', [
      ['volatile','mote','dart','volatile','prism','mote','volatile','medic','mote','dart','volatile'],
      ['mote','volatile','bulwark','mote','volatile','prism','dart','volatile','medic','mote','volatile','prism'],
      ['volatile','prism','dart','mote','volatile','bulwark','medic','volatile','mote','dart','prism','volatile','mote']]],
    ['深层回廊', '先稳住走位，等待敌阵聚集后释放副武器。', [
      ['prism','dart','mote','volatile','medic','prism','mote','dart','bulwark','mote','volatile'],
      ['dart','mote','prism','bulwark','volatile','mote','dart','medic','prism','mote','volatile','dart'],
      ['prism','mote','dart','volatile','bulwark','prism','medic','mote','dart','volatile','prism','mote','dart']]],
    ['破壁前夜', '支援、冲刺、弹幕轮流出现，不会同时围死。', [
      ['mote','bulwark','medic','mote','volatile','dart','prism','mote','dart','volatile','prism'],
      ['prism','mote','dart','volatile','bulwark','mote','medic','dart','prism','volatile','mote','dart'],
      ['dart','prism','mote','volatile','medic','mote','bulwark','dart','prism','volatile','mote','dart','prism']]],
    ['终末母巢', '每种首领攻击都有停顿，冲过最后一层。', [
      ['prism','mote','dart','bulwark','volatile','medic','mote','dart','prism','volatile','mote','dart'],
      ['dart','prism','mote','volatile','medic','bulwark','mote','prism','dart','volatile','mote','prism','dart'],
      ['queen','volatile','mote','dart','mote','volatile','prism']]]
  ];
  const laneOrders = [[82,240,398,162,318,114,366], [398,162,318,82,240,366,114], [240,82,398,318,162,366,114]];
  function levelNumber(n) { return clamp(Math.floor(finite(n, 1)), 1, 999); }
  function spec(type, level) {
    const base = TYPES[type] || TYPES.mote;
    const n = levelNumber(level);
    const scale = 1 + Math.min(17, n - 1) * (type === 'queen' ? 0.05 : 0.055) + Math.min(1.4, Math.floor((n - 1) / 18) * 0.12);
    return { type: TYPES[type] ? type : 'mote', name: base.name, role: base.role,
      r: base.r, hp: Math.round(base.hp * scale), maxHp: Math.round(base.hp * scale),
      speed: base.speed * (1 + Math.min(0.18, (n - 1) * 0.009)),
      damage: 1, score: base.score, color: base.color, shield: 0, boss: type === 'queen' };
  }
  function get(level) {
    const n = levelNumber(level), entry = roster[(n - 1) % roster.length];
    const loop = Math.floor((n - 1) / roster.length);
    const waves = entry[2].map((types, wi) => {
      const bossWave = types[0] === 'queen';
      const spawns = [];
      if (bossWave) {
        spawns.push({at:0.35,type:'queen',x:240});
        // Escorts arrive in small pairs, never a simultaneous mass of shooters.
        types.slice(1).forEach((type,i)=>{
          const at=3.5+i*3.0, center=[125,355,240][i%3];
          spawns.push({at,type,x:center-25,entryY:170});
          spawns.push({at:at+0.08,type:'mote',x:center+27,entryY:170});
        });
      } else {
        const period=n===1 ? 3.05 : Math.max(2.35,2.95-(n-1)*0.025);
        // Each pair of authored roles is a formation, with ordinary escorts.
        // Neighbours put shield, heal and chain-blast mechanics on screen together.
        for(let start=0,group=0;start<types.length;start+=2,group++){
          const count=n<4?4:5;
          const center=[240,175,305,240,195,285,240][(group+wi)%7];
          const roles=[types[start],types[start+1]||'mote'];
          const row=Array(count).fill('mote');
          row[Math.floor(count/2)]=roles[0];
          row[Math.floor(count/2)+(group%2?1:-1)]=roles[1];
          row.forEach((type,j)=>{
            const x=clamp(center+(j-(count-1)/2)*49,40,440);
            spawns.push({at:+(0.35+group*period+Math.abs(j-(count-1)/2)*0.055).toFixed(3),
              type,x,entryY:155+Math.abs(j-(count-1)/2)*15});
          });
        }
      }
      spawns.sort((a,b)=>a.at-b.at);
      return { label: bossWave ? '母巢' : '第 ' + (wi + 1) + ' 波',
        duration: bossWave ? Math.max(25,spawns[spawns.length-1].at+5) : Math.max(10,spawns[spawns.length-1].at+4.5), spawns };
    });
    return { level: n, name: entry[0] + (loop ? ' · 回响 ' + (loop + 1) : ''),
      tip: entry[1], theme: ['cyan','amber','violet'][Math.floor((n - 1) / 6) % 3],
      waves, campaignLength: roster.length };
  }
  function budget(level) {
    const stage = get(level), spawns = stage.waves.flatMap(w => w.spawns);
    return { level: stage.level, enemies: spawns.length,
      hp: spawns.reduce((sum, s) => sum + spec(s.type, level).hp, 0),
      scheduledSeconds: +stage.waves.reduce((sum, w) => sum + w.duration, 0).toFixed(2),
      types: [...new Set(spawns.map(s => s.type))] };
  }
  function emit(w, type, e, kind, value) { if (w.emit) w.emit(type, e.x, e.y, kind, value); }
  function start(w, e) {
    if (e._v2LevelState) return e._v2LevelState;
    const s = spec(e.type, w.level || 1);
    for (const key of ['r','hp','maxHp','speed','damage','color']) if (!Number.isFinite(e[key]) && key !== 'color') e[key] = s[key];
    e.color = e.color || s.color; e.phase = 'approach';
    const parity = ((Number(e.id) || 0) % 2) ? -1 : 1;
    return (e._v2LevelState = { age: 0, baseX: e.x, timer: 0, cooldown: e.type === 'medic' ? 2.0 : 1.7,
      attacks: 0, parity, advanced: false, shieldTimer: 0, charge: 0, mode: 'approach' });
  }
  function live(e) { return !!e && !e.dead && !e.remove && finite(e.hp, 0) > 0; }
  function allies(w, e, radius) {
    return (w.enemies || []).filter(a => a !== e && live(a) && Math.hypot(a.x-e.x,a.y-e.y) <= radius);
  }
  function shoot(w, e, angle, speed, kind) {
    if (!w.spawnBullet) return;
    w.spawnBullet({ x: e.x + Math.sin(angle) * (e.r + 5), y: e.y + Math.cos(angle) * (e.r + 5),
      vx: Math.sin(angle) * speed, vy: Math.cos(angle) * speed,
      r: kind === 'queen' ? 5.5 : 5, damage: 1, team: 'enemy', kind: kind || 'prism', life: 6.5 });
  }
  function canAim(w,e) { return w.player && w.player.y > e.y + 75 && e.y > 24 && e.y < 560; }
  function beginAim(w,e,s,duration,kind) {
    const p=w.player || {x:240,y:690};
    e.aimX=clamp(p.x,24,456); e.aimY=Math.max(e.y+100,p.y);
    e.telegraph={kind:'aim',x:e.x,y:e.y,toX:e.aimX,toY:e.aimY,total:duration,remaining:duration,width:kind==='dart'?30:14};
    s.charge=duration; e.phase='telegraph'; emit(w,'telegraph',e,'aim',duration);
  }
  function clearTelegraph(e) { delete e.telegraph; delete e.telegraphs; }
  function syncTelegraph(e,s) {
    if(e.telegraph) e.telegraph.remaining=Math.max(0,s.charge);
    if(e.telegraphs) for(const t of e.telegraphs) t.remaining=Math.max(0,s.charge);
  }
  function updateMote(w,e,s,dt) {
    const entryY=finite(e.entryY,165);
    e.y += (e.y<entryY?Math.max(220,e.speed*3):e.speed) * dt;
    e.x=clamp(s.baseX + Math.sin(s.age*1.7)*11, e.r+8,480-e.r-8);
  }
  // Integrate lateral flow as a delta; gravity/knockback from a build must not
  // snap back to a prerecorded x coordinate on the very next simulation tick.
  function updateDrift(w,e,s,dt) {
    const flow=finite(e.flow,1), phase=finite(e.phaseOffset,0);
    const tide=t=>Math.sin(t*1.55+phase)*13 + Math.sin(t*.48)*flow*27;
    e.x=clamp(e.x+tide(s.age)-tide(s.age-dt),e.r+4,480-e.r-4);
    const entry=finite(e.entryY,145);
    e.y+=dt*(e.y<entry?240:e.speed);
  }
  function updateSkate(w,e,s,dt) {
    if(s.mode==='mark'){
      s.charge-=dt; syncTelegraph(e,s);
      if(s.charge<=0){
        // One locked shot never chases the ship after the warning. The patrol
        // itself continues straight down its own flank.
        const angle=Math.atan2(e.aimX-e.x,e.aimY-e.y);
        shoot(w,e,angle,275,'patrol');clearTelegraph(e);s.mode='leave';e.phase='attack';
        emit(w,'attack',e,'patrol',1);
      }
      return;
    }
    e.y+=dt*(s.mode==='approach'?195:e.speed);
    if(s.mode==='approach' && e.y>190){
      if(canAim(w,e)){s.mode='mark';beginAim(w,e,s,1,'patrol');}
      else{s.mode='leave';e.phase='attack';}
    }
  }
  function updateLantern(w,e,s,dt) {
    if(s.mode==='approach'){
      e.y+=dt*180;
      if(e.y>=145){s.mode='cross';e.phase='courier';s.timer=0;s.side=finite(e.travel,e.x<240?1:-1);}
      return;
    }
    s.timer+=dt;e.x+=dt*s.side*e.speed;
    e.y+=dt*(22+Math.cos(s.timer*2)*18);
    // Optional opportunity: escaping to an edge isn't a counted breach.
    if(e.x < -e.r || e.x > 480+e.r)e.remove=true;
  }
  function updateDart(w,e,s,dt) {
    if (s.mode==='approach') {
      e.y+=(e.y<145?220:e.speed)*dt;
      if(e.y>145 && canAim(w,e)) { s.mode='charge'; beginAim(w,e,s,0.95,'dart'); }
    } else if(s.mode==='charge') {
      s.charge-=dt; syncTelegraph(e,s);
      if(s.charge<=0) {
        const dx=e.aimX-e.x,dy=e.aimY-e.y,l=Math.hypot(dx,dy)||1;
        e.vx=dx/l*300; e.vy=dy/l*300; s.mode='dash'; s.timer=1.0;
        e.phase='attack'; clearTelegraph(e); emit(w,'attack',e,'dart',1);
      }
    } else if(s.mode==='dash') {
      e.x+=e.vx*dt; e.y+=e.vy*dt; s.timer-=dt;
      if(s.timer<=0 || e.y>620) { s.mode='leave'; e.phase='recover'; e.vx=0; e.vy=e.speed; }
    } else e.y+=e.speed*dt;
  }
  function updateBulwark(w,e,s,dt) {
    updateMote(w,e,s,dt); s.shieldTimer-=dt;
    for(const a of (w.enemies || [])) {
      if(a.guardBy===e.id && (Math.hypot(a.x-e.x,a.y-e.y)>155 || !live(e))) { a.shield=0; delete a.guardBy; }
    }
    if(e.y<20 || e.y>620 || s.shieldTimer>0) return;
    s.shieldTimer=3.2;
    const occupied=(w.enemies || []).filter(a=>live(a) && a.guardBy===e.id && a.shield>0).length;
    const targets=allies(w,e,135).filter(a=>a.type!=='bulwark' && a.type!=='queen' && a.guardBy==null)
      .sort((a,b)=>Math.hypot(a.x-e.x,a.y-e.y)-Math.hypot(b.x-e.x,b.y-e.y)).slice(0,Math.max(0,2-occupied));
    for(const a of targets) { a.shield=Math.max(finite(a.shield,0),(a.hpScale||1)*Math.round(20+Math.min(10,(w.level||1)*0.6))); a.guardBy=e.id; }
    if(targets.length) { e.phase='support'; emit(w,'shield',e,'bulwark',targets.length); }
  }
  function updateMedic(w,e,s,dt) {
    updateMote(w,e,s,dt); s.cooldown-=dt;
    if(s.charge>0) {
      s.charge-=dt; e.supportPulse=Math.max(0,s.charge/0.7);
      if(s.charge<=0) {
        const targets=allies(w,e,135).filter(a=>a.type!=='medic' && a.type!=='queen' && a.hp<a.maxHp)
          .sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp).slice(0,3);
        for(const a of targets) a.hp=Math.min(a.maxHp,a.hp+Math.min(a.maxHp*0.18,(a.hpScale||1)*(18+Math.min(12,w.level||1))));
        if(targets.length) emit(w,'heal',e,'medic',targets.length);
        e.phase='approach';
      }
    } else if(s.cooldown<=0 && e.y>30 && e.y<620) {
      s.cooldown=3.5; s.charge=0.7; e.supportPulse=1; e.phase='support'; emit(w,'support',e,'heal',0.7);
    }
  }
  function updatePrism(w,e,s,dt) {
    if(s.charge>0) {
      s.charge-=dt; syncTelegraph(e,s);
      if(s.charge<=0) {
        if(canAim(w,e)) {
          const angle=Math.atan2(e.aimX-e.x,e.aimY-e.y);
          for(const offset of [-0.28,0,0.28]) shoot(w,e,angle+offset,170+Math.min(28,w.level||1),'prism');
          emit(w,'attack',e,'prism',3);
        }
        clearTelegraph(e); e.phase='recover'; s.cooldown=3.0;
      }
    } else {
      updateMote(w,e,s,dt); s.cooldown-=dt;
      if(s.cooldown<=0 && canAim(w,e)) beginAim(w,e,s,0.8,'prism');
    }
  }
  function beginQueen(w,e,s) {
    s.mode='charge'; s.charge=s.advanced?0.9:1.05; e.phase='telegraph';
    s.pattern=s.attacks%3;
    if(s.pattern===0) beginAim(w,e,s,s.charge,'queen');
    else if(s.pattern===1) {
      const xs=s.attacks%2 ? [110,350] : [175,415];
      e.telegraphs=xs.map(x=>({kind:'lane',x,y:205,toX:x,toY:800,width:36,total:s.charge,remaining:s.charge}));
      for(const x of xs) if(w.emit) w.emit('telegraph',x,205,'lane',s.charge);
    } else {
      e.telegraph={kind:'ring',x:e.x,y:e.y,radius:90,total:s.charge,remaining:s.charge};
      emit(w,'telegraph',e,'ring',s.charge);
    }
  }
  function queenAttack(w,e,s) {
    if(s.pattern===0) {
      const angle=Math.atan2(e.aimX-e.x,e.aimY-e.y), count=s.advanced?7:5;
      for(let i=0;i<count;i++) shoot(w,e,angle+(i-(count-1)/2)*0.22,s.advanced?190:168,'queen');
    } else if(s.pattern===1) {
      for(const t of e.telegraphs || []) {
        // Three separated beads per lane, not a full-width wall or instant beam.
        for(let i=0;i<3;i++) w.spawnBullet({x:t.x,y:200-i*32,vx:0,vy:s.advanced?255:220,r:7,damage:1,team:'enemy',kind:'gate',life:5});
      }
    } else {
      const count=s.advanced?12:10, rotate=s.attacks*0.17;
      for(let i=0;i<count;i++) shoot(w,e,i*TAU/count+rotate,s.advanced?150:132,'queen');
    }
    emit(w,'attack',e,'queen',s.pattern); s.attacks++; clearTelegraph(e); e.phase='attack';
    s.mode='rest'; s.cooldown=s.advanced?1.55:2.1;
  }
  function updateQueen(w,e,s,dt) {
    if(s.mode==='approach') {
      e.y=Math.min(145,e.y+e.speed*1.8*dt);
      if(e.y>=145) {s.mode='rest';s.cooldown=0.9;e.phase='recover';emit(w,'bossEnter',e,'queen',1);}
      return;
    }
    if(!s.advanced && e.hp<e.maxHp*0.55) {s.advanced=true;emit(w,'bossPhase',e,'queen',2);}
    if(s.mode==='charge') {
      s.charge-=dt;syncTelegraph(e,s); if(s.charge<=0) queenAttack(w,e,s);
    } else {
      e.x=clamp(240+Math.sin(s.age*0.65)*90,70,410);
      s.cooldown-=dt; if(s.cooldown<=0) beginQueen(w,e,s);
    }
  }

  function escortRetreat(w,e,s,dt) {
    // Never silently evaporate a pack in view. After its pass, it peels away
    // to the nearest exterior edge; retiring enemies grant no kill/XP.
    if(!s.outward){
      const gaps=[e.x,480-e.x,e.y,800-e.y];
      const side=gaps.indexOf(Math.min(...gaps));
      s.outward=[[-1,0],[1,0],[0,-1],[0,1]][side];
      clearTelegraph(e);e.phase='retreat';if(e.type==='bulwark')unlinkShields(w,e);
    }
    e.x+=s.outward[0]*156*dt;e.y+=s.outward[1]*156*dt;
    if(e.x< -e.r || e.x>480+e.r || e.y< -e.r || e.y>800+e.r)e.remove=true;
  }
  function survivorChase(w,e,s,dt){
    const p=w.player || {x:240,y:574},dx=p.x-e.x,dy=p.y-e.y;
    const length=Math.hypot(dx,dy)||1,ux=dx/length,uy=dy/length;
    // A small tangential component keeps lines from collapsing immediately
    // into one pixel. No all-pairs flocking; per-tick work is constant.
    const sway=Math.sin(s.age*1.25+finite(e.phaseOffset,e.id))*.24;
    const slow=(e.slowUntil||0)>w.stageTime?finite(e.slow,1):1;
    const step=Math.min(length,dt*e.speed*slow);
    e.x+=(ux-uy*sway)*step;e.y+=(uy+ux*sway)*step;
  }
  function survivorElite(w,e,s,dt){
    if(s.mode==='approach'){
      e.y=Math.min(202,e.y+108*dt);
      if(e.y>=202){s.mode='patrol';s.cooldown=1.1;emit(w,'eliteEnter',e,e.type,1);}
      return;
    }
    if(s.mode==='mark'){
      s.charge-=dt;syncTelegraph(e,s);
      if(s.charge<=0){
        const angle=Math.atan2(e.aimX-e.x,e.aimY-e.y),wide=e.type==='prism',count=wide?5:3;
        for(let i=0;i<count;i++)shoot(w,e, angle+(i-(count-1)/2)*(wide?.21:.27),wide?170:144,'prism');
        emit(w,'attack',e,'elite',count);clearTelegraph(e);s.mode='patrol';e.phase='recover';
        s.cooldown=wide?2.8:3.7;
      }
      return;
    }
    e.x+=Math.cos(s.age*.70)*dt*(e.type==='prism'?77:47);
    e.x=clamp(e.x,55,425);
    s.cooldown-=dt;s.shieldTimer-=dt;
    if(e.type==='bulwark' && s.shieldTimer<=0){
      s.shieldTimer=4.0;
      const linked=[];
      for(const a of w.enemies||[]){
        if(!live(a)||a===e||a.type==='queen'||a.elite)continue;
        const near=(a.x-e.x)**2+(a.y-e.y)**2<=130**2;
        if(a.guardBy===e.id){if(!near){a.shield=0;delete a.guardBy;}else if(a.shield>0)linked.push(a);}
      }
      if(linked.length<2){
        const targets=allies(w,e,125).filter(a=>a.guardBy==null&&a.type!=='queen'&&!a.elite).slice(0,2-linked.length);
        for(const a of targets){a.guardBy=e.id;a.shield=12*(a.hpScale||1);}
        if(targets.length)emit(w,'shield',e,'bulwark',targets.length);
      }
    }
    if(s.cooldown<=0){
      const p=w.player||{x:240,y:574};s.mode='mark';beginAim(w,e,s,1.0,'elite');
      e.aimY=p.y;e.telegraph.toY=p.y; // preserve the locked aim even above the elite.
    }
  }

  function survivorSniper(w,e,s,dt){
    if(s.mode==='approach'){
      e.y+=112*dt;
      if(e.y>=105){s.mode='wait';s.cooldown=.24;}
      return;
    }
    if(s.mode==='mark'){
      s.charge-=dt;syncTelegraph(e,s);
      if(s.charge<=0) {
        const a=Math.atan2(e.aimX-e.x,e.aimY-e.y);shoot(w,e,a,286,'patrol');
        clearTelegraph(e);emit(w,'attack',e,'patrol',1);
        s.mode='wait';s.cooldown=3.0;e.phase='recover';
      }
      return;
    }
    s.cooldown-=dt;
    if(s.cooldown<=0&&w.player){s.mode='mark';beginAim(w,e,s,1.0,'patrol');
      e.aimY=w.player.y;e.telegraph.toY=e.aimY;}
  }

  function updateSurvivor(w,e,s,dt) {
    // Side/rear entrants must not materialise directly on a player hugging
    // that exact border. Move the entire nearby cluster to the opposite edge.
    if(!s.checkedEntry){
      s.checkedEntry=true;const p=w.player;
      if(p&&!e.opening&&!e.boss&&!e.elite&&(p.x-e.x)**2+(p.y-e.y)**2<110**2){
        if(e.x<82||e.x>398)e.x=480-e.x;else e.y=e.y<400?762:28;
        s.baseX=e.x;
      }
    }
    if(e.elite){survivorElite(w,e,s,dt);return true;}
    if(!e.boss&&s.age>finite(e.ttl,26)){escortRetreat(w,e,s,dt);return true;}
    if(e.survivorSniper){survivorSniper(w,e,s,dt);return true;}
    if(e.type==='drift'||e.type==='mote'||e.type==='volatile'){survivorChase(w,e,s,dt);return true;}
    return false; // Reuse authored support, marksman, courier and queen behaviour.
  }

  function updateEnemy(w,e,dt) {
    if(!e || e.dead || e.remove || finite(e.hp,1)<=0) return;
    dt=clamp(finite(dt,0),0,0.1); if(!dt) return;
    const s=start(w,e); s.age+=dt;
    if(e.survivor && updateSurvivor(w,e,s,dt))return;
    switch(e.type) {
      case 'skate':updateSkate(w,e,s,dt);break;
      case 'drift':updateDrift(w,e,s,dt);break;
      case 'lantern':updateLantern(w,e,s,dt);break;
      case 'dart':updateDart(w,e,s,dt);break;
      case 'bulwark':updateBulwark(w,e,s,dt);break;
      case 'medic':updateMedic(w,e,s,dt);break;
      case 'prism':updatePrism(w,e,s,dt);break;
      case 'queen':updateQueen(w,e,s,dt);break;
      default:updateMote(w,e,s,dt);
    }
    e.x=clamp(finite(e.x,240),-60,540);e.y=finite(e.y,-30);
    if(e.y>840+e.r) { e.remove=true; if(e.type==='bulwark') unlinkShields(w,e); }
  }
  function unlinkShields(w,e) {
    for(const a of w.enemies || []) if(a.guardBy===e.id) {a.shield=0;delete a.guardBy;}
  }
  function onEscape(w,e) { if(e && e.type==='bulwark') unlinkShields(w,e); }
  function onDeath(w,e) {
    if(!e || e._v2DeathEffectDone) return; e._v2DeathEffectDone=true; clearTelegraph(e);
    if(e.type==='bulwark') {unlinkShields(w,e);emit(w,'shieldBreak',e,'bulwark',1);}
    if(e.survivor && e.elite) {
      emit(w,'eliteDown',e,e.type,1); if(w.spawnPickup)w.spawnPickup(e.x,e.y,'heal',1);
    }
    if(e.type==='lantern') {
      // The visible pulse is local, not bullet immunity for the whole screen.
      for(const b of w.bullets||[]) if(b.team==='enemy'&&(b.x-e.x)**2+(b.y-e.y)**2<=155*155)b.dead=true;
      emit(w,'blast',e,'lantern',155);
      if(w.spawnPickup)w.spawnPickup(e.x,e.y,'energy',24);
      if(e.medicalCourier && w.spawnPickup && w.player && w.player.hp<w.player.maxHp)w.spawnPickup(e.x,e.y,'heal',1);
    }
    if(e.type==='volatile') {
      const radius=e.survivor?78:112;
      emit(w,'blast',e,'volatile',radius);
      const damage=(e.survivor?21:42)*(1+Math.min(17,(w.level||1)-1)*0.055);
      for(const a of allies(w,e,radius).slice()) if(live(a)) w.damageEnemy(a,damage,'chain');
    }
    if((e.type==='medic'||e.type==='bulwark') && w.spawnPickup) w.spawnPickup(e.x,e.y,'energy',8);
    if(e.type==='queen') {emit(w,'bossDown',e,'queen',1); if(w.spawnPickup)w.spawnPickup(e.x,e.y,'heal',1);}
  }
  V2.levels=Object.freeze({get,spec,updateEnemy,onDeath,onEscape,budget,types:TYPES,count:roster.length,campaignLength:roster.length});
  if(typeof module!=='undefined' && module.exports) module.exports=V2.levels;
})(typeof globalThis!=='undefined'?globalThis:window);
