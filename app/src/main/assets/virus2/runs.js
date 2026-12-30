/* Virus 2 · a six-sector expedition. Run data belongs to a World, never to a save. */
(function (root) {
  'use strict';
  const V2 = root.V2 = root.V2 || {};
  const FORKS = [2, 4];
  const hpUnit=w=>w.player.hpUnit||1;
  // Each fork has a different site of each kind. Browsing cards never consumes combat RNG.
  const safeSites = [
    {name:'维护浮台', text:'立即修复 1 格船体；满血改领 1 层护盾（最多 3 层）', gift:'repair', pressure:.85},
    {name:'信标回收站', text:'立即获得本级需求 30% 的经验，推进下一次三选一', gift:'beacon', pressure:.85}
  ];
  const riskSites = [
    {name:'封锁船坞', text:'通关后船体上限与当前生命各补 1 格', gift:'hull', pressure:1.20},
    {name:'过载电站', text:'通关后获得 2 层护盾（最多 3 层）及本级需求 30% 的经验', gift:'charge', pressure:1.25},
    {name:'失陷哨塔', text:'通关后额外蓄满一次升级，即时结算', gift:'relay', pressure:1.20}
  ];
  const buildNames = {ricochet:'折射飞梭', orbit:'回旋刃环', implosion:'奇点脉冲'};
  const finite = (x,f=0) => Number.isFinite(x) ? x : f;
  // Integer mixer, not a security primitive. Keep sampling separate from mutable World.seed.
  function mix(n) { n = Math.imul(n ^ (n >>> 16), 0x7feb352d); n = Math.imul(n ^ (n >>> 15), 0x846ca68b); return (n ^ (n >>> 16)) >>> 0; }
  function create(seed, options={}) {
    return {seed:finite(seed,1) >>> 0, sandbox:options.sandbox===true, cleared:0, routes:[], level:1,xp:0,xpNext:85,pendingLevels:0,claimedLevels:0,autoRanks:0,drafts:0,revision:0,history:[],relicWaves:[],unlocks:cleanUnlocks(options.unlocks||options.unlockedAffixes)};
  }
  function at(seed, fork, sites, salt) {
    const first=mix(seed ^ salt) % sites.length;
    const nextOffset=1 + mix(seed ^ (salt>>>1)) % (sites.length-1);
    return sites[(first+(fork===4 ? nextOffset : 0)) % sites.length];
  }
  function site(seed, fork, route) {
    return route==='safe' ? at(seed,fork,safeSites,0x51023f0d) : at(seed,fork,riskSites,0xb47c8909);
  }
  function stake(fork) { return fork===2 ? 650 : 950; }
  function routeOptions(w) {
    const r=w && w.run;
    if (!r || !FORKS.includes(w.wave) || w.wave!==r.cleared || w.wave>=w.waveCount ||
        r.routes.some(x=>x.fork===w.wave) || w.phase==='lost' || w.phase==='won') return [];
    return ['safe','risk'].map(id=>{
      const x=site(r.seed,w.wave,id), safe=id==='safe';
      const desc=safe ? x.text+'。走浅滩，敌群较疏；满血满盾时改领本级需求 30% 的经验。' : '闯急流：有护卫与密集孢群。'+x.text+'，并得 '+stake(w.wave)+' 分。本波无新增漏网另奖 300 分。';
      return {id,title:x.name,desc,tag:safe?'稳妥 · 立即补给':'冒险 · 胜后兑现'};
    });
  }
  function safeGift(w, x) {
    const p=w.player;
    function spareBeacon() { const n=Math.round(w.run.xpNext*.30);gainXp(w,n); return '整备经验 +'+n; }
    if (x.gift==='beacon') {
      return spareBeacon();
    }
    if (p.hp<p.maxHp) { p.hp=Math.min(p.maxHp,p.hp+hpUnit(w)); return '船体修复 '+hpUnit(w)+' 生命'; }
    const before=p.shield; p.shield=Math.min(3,p.shield+1);
    return p.shield>before?'护盾 +1':spareBeacon();
  }
  function chooseRoute(w, id) {
    const offered=routeOptions(w).find(x=>x.id===id);
    if (!offered) return false;
    const r=w.run, x=site(r.seed,w.wave,id);
    const entry={fork:w.wave, wave:w.wave+1, id, title:x.name, pressure:x.pressure,
      leaksBefore:w.leaks, settled:false, reward:'', bonus:0};
    r.routes.push(entry);
    if (id==='safe') entry.reward=safeGift(w,x);
    return true;
  }
  function waveParams(w, targetWave) {
    const record=w && w.run && w.run.routes.find(x=>x.wave===targetWave);
    return record ? {encounter:record.id,pressure:record.pressure} : {encounter:'normal',pressure:1};
  }
  function onClear(w) {
    const r=w && w.run;
    if (!r || !Number.isInteger(w.wave) || w.wave<1 || w.wave>w.waveCount || w.wave<=r.cleared || w.phase==='lost') return '';
    r.cleared=w.wave;
    const record=r.routes.find(x=>x.wave===w.wave);
    if (!record || record.settled) return '';
    record.settled=true;
    if (record.id==='safe') return '';
    const x=site(r.seed,record.fork,record.id),p=w.player;
    if (x.gift==='hull') { p.maxHp+=hpUnit(w); p.hp=Math.min(p.maxHp,p.hp+hpUnit(w)); record.reward='船体上限与生命 +'+hpUnit(w); }
    if (x.gift==='charge') { const n=Math.round(r.xpNext*.30);gainXp(w,n); p.shield=Math.min(3,p.shield+2); record.reward='经验 +'+n+'，护盾 '+p.shield+' 层'; }
    // Count breaches before applying the recovered relay, so clearing a leak cannot earn a false flawless bonus.
    const noLeak=w.leaks===record.leaksBefore;
    if (x.gift==='relay') { gainXp(w,r.xpNext); record.reward='已回收哨塔，额外蓄满一次升级'; }
    record.bonus=stake(record.fork)+(noLeak?300:0);
    w.score+=record.bonus;
    return record.title+'到手：'+record.reward+' · +'+record.bonus+' 分';
  }
  function nextMilestone(w) {
    if (!w || w.phase==='lost' || w.phase==='won') return '';
    if (w.wave>=w.waveCount) return '击破母巢，结束本局';
    return FORKS.includes(w.wave) ? '段末：强化三选一，再选航线' : '段末：圣遗物三选一';
  }
  function summary(w) {
    const r=w.run, p=w.player, info=buildInfo(w);
    const route=r.routes.map(x=>x.title+(x.id==='risk'&&!x.settled?'（未兑现）':'')).join(' → ');
    const last=r.routes[r.routes.length-1];
    const weapon=buildNames[p.weapon] || '基础火力';
    let tease='下局试试'+(p.weapon==='orbit'?'引力种子：把聚拢的敌群一次引爆。':p.weapon==='implosion'?'折光飞梭：贴近侧壁，让回弹穿过敌阵。':'月轮刃环：让敌群擦过环边，近身切开缺口。');
    if (w.phase==='lost' && last && last.id==='risk' && !last.settled) tease='下局可以走补给航线，先整备再迎战；冒险奖励要活过这一波才兑现。';
    return {title:w.phase==='won'?'母巢已净化':w.phase==='lost'?'航行结束':'航行中',
      build:info.buildName || weapon, route:route || '尚未经过岔路', tease,
      ...unlockReport(w),level:w.runLevel,elapsed:finite(w.time),relics:armory(w).relics.length,evolutions:info.evolutions,score:Math.floor(finite(w.score)), kills:Math.floor(finite(w.kills)), waves:r.cleared,
      drafts:Array.isArray(info.history)?info.history.length:0,
      sandbox:r.sandbox, bestEligible:!r.sandbox && (w.phase==='won' || w.phase==='lost'), seed:r.seed};
  }
  // Survivor unlocks live only on this expedition. Browsing is deterministic and cannot reroll.
  const MAIN=V2.weapons?.survivorCatalog?.weapons.map(x=>x.id)||['ricochet','orbit','implosion','arc','lance','nova'];
  const SIDE=['needle','drone','mine'];
  const fallbackNames=['折光飞梭','月轮刃环','引力种子','跃迁电弧','极光刻线','潮汐震环'];
  const passives=[
    {id:'power',title:'聚能芯',desc:'每级让主、副武器伤害增加 18%。',color:'#ffa875'},
    {id:'haste',title:'节拍器',desc:'每级为定时发射和副武器增加 18% 攻速；环刃按转动命中。',color:'#7fd6ff'},
    {id:'area',title:'扩域透镜',desc:'每级让范围与轨道尺寸增加 16%。',color:'#a79aff'},
    {id:'duration',title:'余晖线圈',desc:'每级让有时限的弹体与力场寿命增加 22%。',color:'#ff9bc5'},
    {id:'magnet',title:'引星磁极',desc:'每级让掉落物的吸附距离增加 35%，移动时更易收齐。',color:'#72f0d7'},
    {id:'armor',title:'相位装甲',desc:'每级延长受击后的保护时间，适合贴身穿过怪群。',color:'#f1cd79'}
  ];
  const relics=[
    {id:'kiln',title:'赤日熔核',desc:'全武器伤害 ×1.32，发射冷却 ×1.12。少打几发，每发更重。'},
    {id:'lens',title:'凹月星盘',desc:'攻击范围 ×1.35，单击伤害 ×0.94。让敌群进入你的轨道。'},
    {id:'sand',title:'流沙时钟',desc:'攻击冷却 ×0.86，有时限的弹体和力场寿命 ×0.88。'},
    {id:'nest',title:'双生蜂巢',desc:'副武器伤害 ×1.65，吸附距离 ×0.90。围绕副武器成型。'},
    {id:'ember',title:'不灭灯芯',desc:'弹体和力场寿命 ×1.45，拾取距离 ×1.15。'},
    {id:'aegis',title:'静海护符',desc:'立即恢复 1 格生命并获得 1 层护盾；本局受击保护再延长一级。'}
  ];
  // Each charm trades two visible stats. The same table drives cards and combat.
  const pairs=[
    ['锐眼','crit',6,'power',3],['疾风','speed',9,'haste',4],['萤火','side',22,'area',5],
    ['红月','leech',.5,'power',5],['凝霜','cold',24,'duration',7],['雷鸣','shock',26,'crit',2],
    ['火种','burn',28,'power',4],['猎手','elite',26,'speed',4],['幸运星','critDmg',40,'crit',3],
    ['引力石','pull',28,'area',8],['青竹','duration',16,'haste',5],['晨露','xp',12,'magnet',8],
    ['金羽','crit',15,'speed',-8],['暴雨','haste',30,'power',-12],['赤焰','burn',90,'cold',-20],
    ['极夜','cold',80,'burn',-20],['破军','elite',70,'magnet',-25],['雷神','shock',90,'crit',-5],
    ['血契','leech',2,'side',-25],['巨鲸','pull',75,'area',22],['星河','xp',35,'power',-8],
    ['双子','side',85,'haste',-8],['赌徒','critDmg',300,'health',-60],['风行','speed',25,'duration',20],
    ['回春','leech',1,'overflow',1],['冰葬','cold',35,'shatter',1],['蜂王','side',30,'summon',1],
    ['雷暴','crit',9,'chain',1],['黑洞','pull',45,'gravity',1],['天火','burn',45,'area',15]
  ];
  const labels={crit:'暴击率',power:'威力',speed:'移速',haste:'攻速',side:'副武器',area:'范围',leech:'吸血',
    cold:'对减速目标',duration:'持续',shock:'电击',burn:'火伤',elite:'对首领和精英',critDmg:'暴击倍率',pull:'牵引',
    xp:'经验',magnet:'吸附',health:'生命上限',overflow:'满血吸血积攒护盾',shatter:'冰杀碎裂',summon:'每30杀召唤萤火',
    chain:'暴击弹射',gravity:'聚怪增伤'};
  pairs.forEach(([title,k,v,j,u],i)=>{
    const fmt=(key,n)=>labels[key]+(n===1&&['overflow','shatter','summon','chain','gravity'].includes(key)?'':(n>0?' +':' ')+n+'%');
    (i<12?passives:relics).push({id:'charm'+i,title,desc:fmt(k,v)+' · '+fmt(j,u),mods:{[k]:v,[j]:u}});
  });
  const newRanks=ids=>Object.fromEntries(ids.map(id=>[id,0]));
  const active=w=>!!(w && w.run && w.phase!=='won' && w.phase!=='lost');
  const catalog=kind=>{
    const c=V2.weapons && V2.weapons.survivorCatalog;
    if(c) return c[kind];
    // Standalone save/route inspection need not load the combat module.
    return kind==='weapons'?MAIN.map((id,i)=>({id,title:fallbackNames[i],desc:'',evolution:'满级异变',evolutionDesc:'',color:'#aaf'})):
      SIDE.map((id,i)=>({id,title:['追星针','伴飞萤','落星雷'][i],desc:'',color:'#9ed'}));
  };
  const costFor=level=>Math.round(85+11*(level-1)+.19*(level-1)**2);
  const battleTime=w=>finite(w.stageTime,finite(w.time));
  function readyLevel(w){return active(w)&&w.run.pendingLevels>0;}
  function syncXp(w){const r=w.run;w.runLevel=r.claimedLevels+1;w.xpNext=r.xpNext;w.xp=r.xp;}
  function armory(w){
    const r=w.run;
    if(!r.armory){
      const ids=catalog('weapons').map(x=>x.id);
      const starter=ids.includes(w.player.weapon)?w.player.weapon:'ricochet';
      r.armory={weapons:newRanks(ids),buffs:newRanks(passives.map(x=>x.id)),secondary:{id:'needle',rank:1},relics:[]};
      r.armory.weapons[starter]=1;
      r.starter=starter; syncXp(w);
    }
    return r.armory;
  }
  function gainXp(w,n){
    if(!active(w)||!Number.isFinite(n)||n<1)return 0;
    const r=w.run; armory(w);const old=r.level;
    const total=n*(w.tuning?.xp??1)*(stats(w).xpRate)+(r.fraction||0);
    r.fraction=total%1;
    r.xp+=Math.min(10000,Math.floor(total));
    while(r.xp>=r.xpNext){
      r.xp-=r.xpNext; r.level++;
      if(r.level>5 && (r.level<=10?r.level%2===0:r.level%3!==2)){
        r.claimedLevels++;r.autoRanks++;r.revision++;emit(w,'growth','power',3);
      }else r.pendingLevels++;
      r.xpNext=costFor(r.level);
    }
    syncXp(w);return r.level-old;
  }
  function spendLevel(w){
    if(!readyLevel(w))return false;
    const r=w.run;r.pendingLevels--;r.claimedLevels++;

    syncXp(w);return true;
  }
  // No inventory or money carries across runs. A discovery only adds a possible affix
  // to future drops; it never equips an item or changes the starting ship.
  const discoveries=[
    {id:'reach',title:'广域',desc:'击破一只精英后，未来装备可随机带有攻击范围。'},
    {id:'tempo',title:'迅捷',desc:'首次使一件主武器满级异变后，未来装备可随机带有攻速。'},
    {id:'helper',title:'共振',desc:'单局同时持有四种主武器后，未来装备可随机带有副武器威力。'},
    {id:'echo',title:'长明',desc:'完成一次普通远征后，未来装备可随机带有弹体与力场时长。'}
  ];
  const cleanUnlocks=x=>discoveries.map(d=>d.id).filter(id=>Array.isArray(x)&&x.includes(id));
  const slots=[{id:'core',title:'攻击模块'},{id:'shell',title:'护甲'},{id:'charm',title:'饰品'}];
  const equipNames={
    core:['双齿点火器','赤铆机芯','偏心飞轮','铜箔导轨'],
    shell:['星砂护片','钛条甲板','夹层外壳','赤铜挡板'],
    charm:['蓝萤吊坠','裂纹护符','旧式怀表','玳色磁针']
  };
  const affix={
    attack:{label:'攻击',percent:false},hp:{label:'生命上限',percent:false},
    crit:{label:'暴击率',percent:true},speed:{label:'移速',percent:true},drain:{label:'吸血',percent:true},
    reach:{label:'范围',percent:true},tempo:{label:'攻速',percent:true},
    helper:{label:'副武器威力',percent:true},echo:{label:'持续时间',percent:true}
  };
  function gearStat(id,value){const s=affix[id];return {id,label:s.label,value,
    text:s.label+' '+(value>=0?'+':'')+value+(s.percent?'%':'')+(id==='drain'?'（按实伤回复；每秒最多生命上限 1%）':'')+(id==='attack'?'（基础火力 '+(value>=0?'+':'')+(value*4)+'%）':'')};}
  function equipment(w){
    const r=w.run;if(!r.gear)r.gear={slots:{core:null,shell:null,charm:null},bag:[],capacity:6,
      sequence:0,nextDropAt:11+(r.seed%7),lastDrop:'',siphon:0,healBudget:0,lastHealAt:null,elites:0};
    return r.gear;
  }
  function gearTotals(w){const g=equipment(w),out={};for(const slot of slots){
    const item=g.slots[slot.id];if(item)for(const s of item.stats)out[s.id]=(out[s.id]||0)+s.value;
  }return out;}
  function makeGear(r,sequence,wave,big,unit){
    let n=mix(r.seed^Math.imul(sequence+1,0x27d4eb2d)^Math.imul(wave,0x85ebca77));
    const roll=max=>{n=mix(n+0x9e3779b9);return n%max;};
    const tier=big===2?3:big===1?2+roll(2):1+(roll(100)<Math.min(60,16+wave*5)?1:0);
    const slot=slots[roll(3)],name=equipNames[slot.id][roll(4)],primary=slot.id==='core'?'attack':slot.id==='shell'?'hp':['crit','speed','drain'][roll(3)];
    const pool=['attack','hp','crit','speed','drain',...r.unlocks].filter(id=>id!==primary);
    const ids=[primary,...shuffled(pool,n).slice(0,tier-1)];
    const attrs=ids.map(id=>{
      let value=id==='attack'?1+roll(2+Math.ceil(wave/2)):
        id==='hp'?Math.max(1,Math.round(unit*(.30+.10*(tier-1)+.08*roll(4+wave)))):
        id==='drain'?(1+roll(2+tier))*.5:
        id==='crit'?2+roll(2+tier*2):id==='speed'?3+roll(3+tier*2):4+roll(5+tier*3);
      return gearStat(id,value);
    });
    if(tier===3&&roll(2)){
      for(const [id,delta] of [['attack',6],['speed',-12]]){
        const idx=attrs.findIndex(x=>x.id===id);
        if(idx<0)attrs.push(gearStat(id,delta));else attrs[idx]=gearStat(id,attrs[idx].value+delta);
      }
    }
    return {id:'gear:'+r.seed+':'+sequence,title:name,slot:slot.id,slotTitle:slot.title,
      rarity:['普通','精良','稀有'][tier-1],color:['#c0daea','#78edc2','#c2a5ff'][tier-1],stats:attrs,summary:attrs.map(x=>x.text).join(' · ')};
  }
  function compareItems(before,after){
    const get=(x,key)=>x?x.stats.reduce((sum,p)=>sum+(p.id===key?p.value:0),0):0;
    return Object.keys(affix).map(id=>gearStat(id,get(after,id)-get(before,id))).filter(x=>x.value!==0)
      .map(x=>({...x,delta:x.value}));
  }
  function compareGear(w,id){
    const g=equipment(w),item=g.bag.find(x=>x.id===id);
    if(!item)return null;const equipped=g.slots[item.slot];
    return {equipped,changes:compareItems(equipped,item)};
  }
  function wear(w,item){
    const g=equipment(w),old=g.slots[item.slot],stat=(o,id)=>o?.stats.find(s=>s.id===id)?.value||0;
    g.slots[item.slot]=item;
    // Increasing maximum capacity does not heal. Otherwise exchanging the same armor
    // would be an unlimited heal. Decreasing capacity cannot raise current HP.
    const scale=armory(w).relics.includes('charm22')?.4:1;
    w.player.maxHp+=Math.round(scale*stat(item,'hp'))-Math.round(scale*stat(old,'hp'));
    w.player.hp=Math.min(w.player.hp,w.player.maxHp);w.run.revision++;
    return old;
  }
  function equipGear(w,id){
    if(!active(w))return false;const g=equipment(w),i=g.bag.findIndex(x=>x.id===id);if(i<0)return false;
    const item=g.bag[i],old=wear(w,item);
    if(old)g.bag[i]=old;else g.bag.splice(i,1);
    g.lastDrop='已装备：'+item.title;return true;
  }
  function discardGear(w,id){
    if(!active(w))return false;const g=equipment(w),i=g.bag.findIndex(x=>x.id===id);if(i<0)return false;
    const [old]=g.bag.splice(i,1);g.lastDrop='已丢弃背包中的'+old.title;return true;
  }
  function stash(w,item){
    const g=equipment(w);
    if(!g.slots[item.slot]){wear(w,item);g.lastDrop='空槽已装：'+item.title;return true;}
    if(g.bag.length<g.capacity){g.bag.push(item);g.lastDrop='已入背包：'+item.title;return true;}
    // Do not auto-discard sidegrades, special affixes or worn gear. Replace a spare
    // only if EVERY stat is at least as good and one is strictly better.
    const i=g.bag.findIndex(x=>x.slot===item.slot&&(()=>{const d=compareItems(x,item);return d.length&&d.every(a=>a.delta>0);})());
    if(i>=0){g.bag[i]=item;g.lastDrop='背包已满，新'+item.title+'替换了同槽严格劣品';return true;}
    g.lastDrop='背包已满，未收取：'+item.title;return false;
  }
  function rollDrop(w,enemy,boss=false){
    if(!active(w)||!enemy||enemy._gearTallied)return null;
    enemy._gearTallied=true;const g=equipment(w),t=battleTime(w),big=boss?2:enemy.elite?1:0;
    if(big===1)g.elites++;
    if(!big&&t<g.nextDropAt)return null;
    const item=makeGear(w.run,++g.sequence,w.wave||1,big,hpUnit(w));
    if(!big)g.nextDropAt=t+(32+mix(w.run.seed^g.sequence)%16)/(w.tuning?.drops||1);
    if(big===1 && Number.isFinite(enemy.x)&&w.spawnPickup){
      Object.assign(w.spawnPickup(enemy.x,enemy.y,'chest'),{item,r:17,life:16});
      return item;
    }
    const kept=stash(w,item);if(kept)emit(w,'gear',item.title,g.sequence);return kept?item:null;
  }
  function onGearHit(w,damage){
    if(!active(w)||!(damage>0)||!Number.isFinite(damage))return false;
    const g=equipment(w),p=w.player,life=stats(w).lifeSteal;
    const now=battleTime(w),perSecond=p.maxHp*.01;
    if(stats(w).overflow&&life&&p.hp>=p.maxHp&&p.shield<3){
      g.overflow=(g.overflow||0)+Math.min(1,damage*life);
      if(g.overflow>=60){g.overflow=0;p.shield++;}
    }
    if(!life||p.hp>=p.maxHp){g.siphon=0;g.healBudget=0;g.lastHealAt=now;return false;}
    // The panel states the actual tradeoff: leech the shown fraction of real HP
    // damage, subject to one second of capacity, replenished at 1% max HP/s.
    const dt=g.lastHealAt===null?1:Math.max(0,now-g.lastHealAt);g.lastHealAt=now;
    g.healBudget=Math.min(perSecond,g.healBudget+dt*perSecond);
    const credit=Math.min(damage*life,g.healBudget,p.maxHp-p.hp-g.siphon);
    if(credit<=0)return false;
    g.healBudget-=credit;g.siphon+=credit;
    const heal=Math.min(p.maxHp-p.hp,Math.floor(g.siphon+1e-7));
    if(!heal)return false;
    p.hp+=heal;g.siphon=Math.max(0,g.siphon-heal);emit(w,'heal','gear',heal);return true;
  }
  function gearHud(w){const g=equipment(w);return {slots:slots.map(x=>({...x,item:g.slots[x.id]})),bag:g.bag.slice(),
    capacity:g.capacity,lastDrop:g.lastDrop};}
  function unlockReport(w){
    const r=w.run,all=new Set(r.unlocks),newUnlocks=[];
    if(!r.sandbox&&(w.phase==='won'||w.phase==='lost')){
      const a=armory(w),conditions={reach:equipment(w).elites>0,tempo:Object.values(a.weapons).some(x=>x===5),
        helper:Object.values(a.weapons).filter(x=>x>0).length>=4,echo:w.phase==='won'};
      for(const u of discoveries)if(!all.has(u.id)&&conditions[u.id]){all.add(u.id);newUnlocks.push({...u});}
    }return {unlocks:[...all],newUnlocks};
  }

  // A max-rank weapon can acquire a second trait via the matching passive.
  const links=[
    ['arc','haste','雷暴','暴击弹射','chain'],['nova','area','冰葬','击碎减速目标','shatter'],
    ['implosion','magnet','黑洞','聚怪增伤','gravity'],['orbit','armor','月盾','吸血溢出转护盾','overflow'],
    ['ricochet','power','蜂王','每 30 杀召唤萤火','summon'],['lance','duration','破军','对精英与首领 +45%','hunter']
  ];
  function recipes(w){
    const a=armory(w);
    return links.map(([weapon,buff,title,effect,key])=>({weapon,buff,title,effect,key,
      label:catalog('weapons').find(x=>x.id===weapon)?.title+' 5 + '+passives.find(x=>x.id===buff).title,
      ready:a.weapons[weapon]===5&&a.buffs[buff]>0}));
  }
  function testRank(w,group,id,rank){
    if(!active(w)||!w.run.sandbox||w.phase!=='playing'||!Number.isInteger(rank))return false;
    const a=armory(w);
    if(group==='secondary'){
      if(rank<1||rank>3||!catalog(group).some(x=>x.id===id))return false;
      a.secondary={id,rank};
    }else{
      if(!['weapons','buffs'].includes(group)||!Object.hasOwn(a[group],id)||rank<0||rank>(group==='weapons'?5:3))return false;
      if(!rank&&id===w.player.weapon)return false;
      if(rank&&!a[group][id]&&Object.values(a[group]).filter(Boolean).length>=6)return false;
      a[group][id]=rank;
    }
    w.run.revision++;return true;
  }
  const statsCache=new WeakMap();
  function stats(w){
    const a=armory(w),rev=w.run.revision, cache=statsCache.get(a);
    if(cache && cache.revision===rev)return cache.value;
    const b=a.buffs,has=id=>a.relics.includes(id),z=gearTotals(w);
    const mods={};
    for(const row of [...passives,...relics]){
      const count=b[row.id]||Number(has(row.id));
      if(count&&row.mods)for(const [key,n] of Object.entries(row.mods))mods[key]=(mods[key]||0)+count*n;
    }
    for(const [weapon,buff,,,key] of links)if(a.weapons[weapon]===5&&b[buff]){
      mods[key]=1;
      if(key==='hunter')mods.elite=(mods.elite||0)+45;
      if(key==='overflow')mods.leech=(mods.leech||0)+1;
    }
    const pct=k=>1+(mods[k]||0)/100;
    const value=Object.freeze({
      ...mods,xpRate:pct('xp'),pullRate:pct('pull'),
      damage:pct("power")*(1+.03*w.run.autoRanks)*(1+(z.attack||0)*.04)*(1+.18*b.power)*(has('kiln')?1.32:1)*(has('lens')?.94:1),
      cooldown:(w.tuning?.cooldown||1)/pct("haste")/(1+.18*b.haste)/(1+(z.tempo||0)/100)*(has('kiln')?1.12:1)*(has('sand')?.86:1),
      area:pct("area")*(1+(z.reach||0)/100)*(1+.16*b.area)*(has('lens')?1.35:1),
      duration:pct("duration")*(1+(z.echo||0)/100)*(1+.22*b.duration)*(has('ember')?1.45:1)*(has('sand')?.88:1),
      magnet:pct("magnet")*(1+.35*b.magnet)*(has('nest')?.9:1)*(has('ember')?1.15:1),
      armor:b.armor+(has('aegis')?1:0),secondaryPower:pct("side")*(has('nest')?1.65:1)*(1+(z.helper||0)/100),
      critBonus:((mods.crit||0)+(z.crit||0))/100,moveSpeed:pct("speed")+(z.speed||0)/100,lifeSteal:((mods.leech||0)+(z.drain||0))/100
    });
    statsCache.set(a,{revision:rev,value});return value;
  }
  function shuffled(list,key){
    const result=list.slice();let n=key;
    for(let i=result.length-1;i>0;i--){n=mix(n+0x9e3779b9);const j=n%(i+1);[result[i],result[j]]=[result[j],result[i]];}
    return result;
  }
  // Cards encode the draft number and next rank: a repeated Android tap can never buy twice.
  function card(r, category, row, rank, max, swap=false){
    const next=swap?1:rank+1, evo=category==='weapon'&&next===5;
    let tag,desc=row.desc;
    if(category==='weapon'){
      tag=evo?'满级异变':rank?'强化主武器':'获得主武器';
      if(evo)desc=row.evolution+'：'+row.evolutionDesc;
      else if(rank)desc='提高伤害与自动发射效率。满级「'+row.evolution+'」：'+row.evolutionDesc;
    } else if(category==='buff')tag=rank?'强化增益':'获得增益';
    else {tag=swap?'更换副武器':'强化副武器';desc=(swap?'替换当前副武器，从 I 级开始。':'强化当前副武器，提高伤害。')+row.desc;}
    return {id:category+':'+row.id+':'+next+':'+r.drafts,itemId:row.id,category,
      title:evo?row.title+' → '+row.evolution:row.title,desc,tag,rank,nextRank:next,maxRank:max,
      evolution:row.evolution||'',evolutionDesc:row.evolutionDesc||'',evolved:evo,color:row.color||'#e8cf96',swap};
  }
  function choices(w){
    if(!active(w))return [];
    const r=w.run,a=armory(w),d=r.drafts,key=mix(r.seed^Math.imul(d+1,0x9e3779b1));
    const ws=shuffled(catalog('weapons'),key),bs=shuffled(passives,key^0x921),ss=shuffled(catalog('secondary'),key^0x6c2);
    const owned=ws.filter(x=>a.weapons[x.id]>0&&a.weapons[x.id]<5).sort((x,y)=>a.weapons[y.id]-a.weapons[x.id]);
    const unowned=Object.values(a.weapons).filter(Boolean).length>=6?[]:ws.filter(x=>a.weapons[x.id]===0);
    const bc=bs.filter(x=>a.buffs[x.id]<3&&(a.buffs[x.id]||Object.values(a.buffs).filter(Boolean).length<6)).map(x=>card(r,'buff',x,a.buffs[x.id],3));
    const wc=owned.concat(unowned).map(x=>card(r,'weapon',x,a.weapons[x.id],5));
    const current=ss.find(x=>x.id===a.secondary.id);
    const upgrade=a.secondary.rank<3?card(r,'secondary',current,a.secondary.rank,3):null;
    const swaps=ss.filter(x=>x.id!==a.secondary.id).map(x=>card(r,'secondary',x,0,3,true));
    const cards=[],put=x=>{if(x&&cards.length<3&&!cards.some(c=>c.id===x.id))cards.push(x);};
    // Randomize the featured owned weapon and final display order independently.
    put(wc[key%Math.max(1,owned.length)]||bc[0]);if(d%4===1)put(upgrade||swaps[0]);
    else if(d%4===3)put(swaps[0]);
    else put(unowned.length?wc.find(x=>x.rank===0):wc[1]);
    put(bc[0]);[...wc,...bc,upgrade,...swaps].forEach(put);
    // A completely filled armory no longer forces a player to throw away an upgraded secondary.
    if(!wc.length&&!bc.length) return [{id:'reserve:'+d,itemId:'reserve',category:'supply',title:'整备补给',tag:'保留当前配装',desc:'补充 1 层护盾；护盾已满则得 150 分。',rank:0,nextRank:0,maxRank:0},...cards].slice(0,3);
    return shuffled(cards,key^0x61a);
  }
  function emit(w,type,id,n){if(typeof w.emit==='function')w.emit(type,w.player.x,w.player.y,id,n);}
  function apply(w,id){
    if(!active(w))return false;
    const c=choices(w).find(x=>x.id===id);if(!c)return false;
    const r=w.run,a=armory(w);
    if(c.category==='weapon')a.weapons[c.itemId]=c.nextRank;
    else if(c.category==='buff')a.buffs[c.itemId]=c.nextRank;
    else if(c.category==='secondary')a.secondary={id:c.itemId,rank:c.nextRank};
    else if(w.player.shield<3)w.player.shield++;else w.score+=150;
    r.history.push(c.title);r.drafts++;r.revision++;

    if(c.evolved||c.category==='buff'&&!c.rank){
      const linked=recipes(w).find(x=>x.ready&&(c.itemId===x.weapon||c.itemId===x.buff));
      if(linked)emit(w,'link',linked.title,1);
    }
    if(c.evolved)emit(w,'evolution',c.itemId,5);
    return true;
  }
  function offerRelic(w){
    if(!active(w)||![1,3,5].includes(w.wave)||w.run.cleared!==w.wave||w.run.relicWaves.includes(w.wave))return [];
    const a=armory(w),r=w.run;
    return shuffled(relics.filter(x=>!a.relics.includes(x.id)),mix(r.seed^Math.imul(w.wave,0x9a91))).slice(0,3)
      .map(x=>({id:'relic:'+w.wave+':'+x.id,itemId:x.id,category:'relic',title:x.title,tag:'本局圣遗物',desc:x.desc,rank:0,nextRank:1,maxRank:1,color:'#ffcf79'}));
  }
  function takeRelic(w,id){
    const c=offerRelic(w).find(x=>x.id===id);if(!c)return false;
    const r=w.run,a=armory(w);a.relics.push(c.itemId);r.relicWaves.push(w.wave);r.revision++;
    if(c.itemId==='charm22'){
      const p=w.player;p.maxHp=Math.max(1,Math.round(p.maxHp*.4));p.hp=Math.min(p.hp,p.maxHp);
    }
    if(c.itemId==='aegis'){w.player.hp=Math.min(w.player.maxHp,w.player.hp+hpUnit(w));w.player.shield=Math.min(3,w.player.shield+1);}
    emit(w,'relic',c.itemId,w.wave);return true;
  }
  function hud(w){
    const a=armory(w),r=w.run;
    const weapons=catalog('weapons').map(x=>({...x,rank:a.weapons[x.id],maxRank:5,evolved:a.weapons[x.id]===5}));
    const buffs=passives.map(x=>({...x,rank:a.buffs[x.id],maxRank:3}));
    const target=weapons.filter(x=>x.rank>0&&x.rank<5).sort((a,b)=>b.rank-a.rank)[0];
    return {gear:gearHud(w),level:w.runLevel,xp:w.xp,xpNext:w.xpNext,pendingLevels:r.pendingLevels,autoRanks:r.autoRanks,elapsed:battleTime(w),weapons,buffs,
      secondary:{...catalog('secondary').find(x=>x.id===a.secondary.id),rank:a.secondary.rank,maxRank:3},
      relics:a.relics.map(id=>({...relics.find(x=>x.id===id)})),
      nextEvolution:target?target.title+' '+target.rank+'/5 → '+target.evolution:weapons.every(x=>x.evolved)?'六件主武器均已异变':'收集新的武器，探索不同满级形态'};
  }
  function buildInfo(w){
    const h=hud(w),m=h.weapons.filter(x=>x.rank>0),a=armory(w),starter=m.find(x=>x.id===w.run.starter)||m[0];
    return {id:starter.id,rank:starter.rank,active:'全自动',cost:0,buildName:m.map(x=>x.evolved?x.evolution:x.title).join(' + '),
      bonuses:h.buffs.filter(x=>x.rank).map(x=>x.title+' '+x.rank),recipes:m.map(x=>({name:x.evolution,ready:x.evolved,desc:x.evolutionDesc})),
      history:w.run.history.slice(),evolutions:m.filter(x=>x.evolved).map(x=>x.evolution),secondary:a.secondary.id};
  }

  V2.runs=Object.freeze({recipes,testRank,create,routeOptions,chooseRoute,waveParams,onClear,nextMilestone,summary,armory,gainXp,readyLevel,spendLevel,stats,choices,apply,offerRelic,takeRelic,hud,buildInfo,rollDrop,stash,onGearHit,equipGear,discardGear,compareGear,cleanUnlocks,
    unlockCatalog:Object.freeze(discoveries.map(x=>Object.freeze({...x,condition:x.desc.split('后')[0]})))});
  if (typeof module!=='undefined' && module.exports) module.exports=V2.runs;
})(typeof globalThis!=='undefined'?globalThis:window);
