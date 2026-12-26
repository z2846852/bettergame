/* Virus 2 · a six-sector expedition. Run data belongs to a World, never to a save. */
(function (root) {
  'use strict';
  const V2 = root.V2 = root.V2 || {};
  const FORKS = [2, 4];
  // Each fork has a different site of each kind. Browsing cards never consumes combat RNG.
  const safeSites = [
    {name:'维护浮台', text:'立即修复 1 格船体；满血改领 1 层护盾（最多 3 层）', gift:'repair', pressure:.85},
    {name:'信标回收站', text:'立即抹去 2 次漏网；没有漏网则补满副武器能量', gift:'beacon', pressure:.85}
  ];
  const riskSites = [
    {name:'封锁船坞', text:'通关后船体上限和当前生命各 +1', gift:'hull', pressure:1.20},
    {name:'过载电站', text:'通关后补满副武器能量，并获得 2 层护盾（最多 3 层）', gift:'charge', pressure:1.25},
    {name:'失陷哨塔', text:'通关后本局漏网容额 +3，并清除 1 次既有漏网', gift:'relay', pressure:1.20}
  ];
  const buildNames = {ricochet:'折射飞梭', orbit:'回旋刃环', implosion:'奇点脉冲'};
  const finite = (x,f=0) => Number.isFinite(x) ? x : f;
  // Integer mixer, not a security primitive. Keep sampling separate from mutable World.seed.
  function mix(n) { n = Math.imul(n ^ (n >>> 16), 0x7feb352d); n = Math.imul(n ^ (n >>> 15), 0x846ca68b); return (n ^ (n >>> 16)) >>> 0; }
  function create(seed, options={}) {
    return {seed:finite(seed,1) >>> 0, sandbox:options.sandbox===true, cleared:0, routes:[]};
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
      const desc=safe ? x.text+'；补给已满则改为漏网容额 +1。走浅滩，击破浮灯补能。' : '闯急流：有护卫与密集孢群。'+x.text+'，并得 '+stake(w.wave)+' 分。本波无新增漏网再得 300 分。';
      return {id,title:x.name,desc,tag:safe?'稳妥 · 立即补给':'冒险 · 胜后兑现'};
    });
  }
  function safeGift(w, x) {
    const p=w.player;
    function spareBeacon() { w.maxLeaks+=1; return '补给已满，漏网容额 +1'; }
    if (x.gift==='beacon') {
      if (w.leaks>0) { const before=w.leaks; w.leaks=Math.max(0,w.leaks-2); return '清除 '+(before-w.leaks)+' 次漏网'; }
      if (p.energy>=p.maxEnergy) return spareBeacon();
      p.energy=p.maxEnergy; return '副武器能量已满';
    }
    if (p.hp<p.maxHp) { p.hp=Math.min(p.maxHp,p.hp+1); return '船体修复 1 格'; }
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
    if (x.gift==='hull') { p.maxHp++; p.hp=Math.min(p.maxHp,p.hp+1); record.reward='船体上限与生命 +1'; }
    if (x.gift==='charge') { p.energy=p.maxEnergy; p.shield=Math.min(3,p.shield+2); record.reward='副武器满能，护盾 '+p.shield+' 层'; }
    // Count breaches before applying the recovered relay, so clearing a leak cannot earn a false flawless bonus.
    const noLeak=w.leaks===record.leaksBefore;
    if (x.gift==='relay') { w.maxLeaks+=3; w.leaks=Math.max(0,w.leaks-1); record.reward='漏网容额 +3，已回收哨塔'; }
    record.bonus=stake(record.fork)+(noLeak?300:0);
    w.score+=record.bonus;
    return record.title+'到手：'+record.reward+' · +'+record.bonus+' 分';
  }
  function nextMilestone(w) {
    if (!w || w.phase==='lost' || w.phase==='won') return '';
    if (w.wave>=w.waveCount) return '击破母巢，结束本局';
    return FORKS.includes(w.wave) ? '清场：进化三选一，再选航线' : '清场：进化三选一';
  }
  function summary(w) {
    const r=w.run, p=w.player, info=V2.weapons && typeof V2.weapons.info==='function' ? V2.weapons.info(w) : {};
    const route=r.routes.map(x=>x.title+(x.id==='risk'&&!x.settled?'（未兑现）':'')).join(' → ');
    const last=r.routes[r.routes.length-1];
    const weapon=buildNames[p.weapon] || '基础火力';
    let tease='下局试试'+(p.weapon==='orbit'?'奇点脉冲：把聚拢的敌群一次引爆。':p.weapon==='implosion'?'折射飞梭：贴近侧壁，让回弹穿过敌阵。':'回旋刃环：让敌群擦过环边，近身切开缺口。');
    if (w.phase==='lost' && w.leaks>=w.maxLeaks) tease='下局先截最靠近底线的孢群，再去收拾支援怪。';
    else if (w.phase==='lost' && last && last.id==='risk' && !last.settled) tease='下局可以走补给航线，先整备再迎战；冒险奖励要活过这一波才兑现。';
    return {title:w.phase==='won'?'母巢已净化':w.phase==='lost'?'航行结束':'航行中',
      build:info.buildName || weapon, route:route || '尚未经过岔路', tease,
      score:Math.floor(finite(w.score)), kills:Math.floor(finite(w.kills)), waves:r.cleared,
      drafts:Array.isArray(info.history)?info.history.length:0,
      sandbox:r.sandbox, bestEligible:!r.sandbox && (w.phase==='won' || w.phase==='lost'), seed:r.seed};
  }
  V2.runs=Object.freeze({create,routeOptions,chooseRoute,waveParams,onClear,nextMilestone,summary});
  if (typeof module!=='undefined' && module.exports) module.exports=V2.runs;
})(typeof globalThis!=='undefined'?globalThis:window);
