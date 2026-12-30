/* 消灭病毒2: independent offline shell. No legacy gameplay or save data is read. */
(function (root) {
  'use strict';
  const SAVE_KEY = 'bettergame.virus2.v1';
  const RUN_KEY = 'bettergame.virus2.expedition.v1';
  function record(storage) {
    let x; try { x=JSON.parse(storage.getItem(RUN_KEY))||{}; } catch (_) { x={}; }
    const out={best:Math.floor(clamp(x.best,0,1e12)),runs:Math.floor(clamp(x.runs,0,1e9))};const ids=root.V2?.runs?.cleanUnlocks?.(x.unlocks)||[];if(ids.length)out.unlocks=ids;return out;
  }
  const GM_DEFAULTS=Object.freeze({density:1,pressure:1,startWave:1,invulnerable:false,seed:''});
  function seedValue(input){
    const x=String(input??'').trim();
    if(!x)return null;
    return /^[0-9]{1,10}$/.test(x)&&Number(x)>=1&&Number(x)<=2147483647?Number(x):NaN;
  }
  function freshSeed(){
    if(root.crypto&&typeof root.crypto.getRandomValues==='function'){
      const n=new Uint32Array(1);root.crypto.getRandomValues(n);return n[0]%2147483646+1;
    }
    return Math.floor(Math.random()*2147483646)+1;
  }
  const STEP = 1 / 120;
  const WEAPONS = { ricochet: '折射飞梭', orbit: '回旋刃环', implosion: '奇点脉冲' };
  const STARTERS=['ricochet','orbit','implosion','arc','lance','nova'];
  const glyphs={ricochet:'↗',orbit:'◒',implosion:'✺',arc:'ϟ',lance:'╱',nova:'◎',petal:'✿',bee:'✥',frost:'❄',wheel:'✣',sun:'☀',bell:'♧',meteor:'☄',cross:'✚',spark:'✤',pearl:'●',mist:'♨',leaf:'❧'};
  function clock(t){const n=Math.floor(Math.max(0,Number(t)||0));return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));
  function cleanSave(value, count = 18) {
    const x = value && typeof value === 'object' ? value : {};
    const unlocked=Math.floor(clamp(x.unlocked || 1,1,count));
    return { version: 1, unlocked,
      selected: Math.floor(clamp(x.selected || 1, 1, unlocked)),
      best: Math.floor(clamp(x.best, 0, 1e12)),
      sound: x.sound !== false, music: x.music !== false, haptics: x.haptics !== false, reducedMotion: !!x.reducedMotion, tutorialSeen: !!x.tutorialSeen, starter: (STARTERS.includes(x.starter)||root.V2?.weapons?.survivorCatalog?.weapons.some(i=>i.id===x.starter))?x.starter:(STARTERS.includes(x.loadout)?x.loadout:'ricochet'), loadout: ['ricochet','orbit','implosion'].includes(x.loadout)?x.loadout:'ricochet' };
  }
  function readSave(storage, count) { try { return cleanSave(JSON.parse(storage.getItem(SAVE_KEY)), count); } catch (_) { return cleanSave(null, count); } }
  function saveState(storage, state) { try { storage.setItem(SAVE_KEY, JSON.stringify(state)); return true; } catch (_) { return false; } }
  function fitRect(width, height) { const scale = Math.max(.01, Math.min(width / 480, height / 800)); return { width: 480 * scale, height: 800 * scale, scale }; }
  function moveTarget(start, dx, dy, scale) { return { x: clamp(start.x + dx / scale, 18, 462), y: clamp(start.y + dy / scale, 90, 774) }; }
  function format(n) { n = Math.max(0, Number(n) || 0); if (n < 1000) return String(Math.floor(n)); const u=['k','M','B','T']; let i=-1; do { n/=1000;i++; } while(n>=1000&&i<u.length-1); return (n>=100?n.toFixed(0):n.toFixed(1)).replace(/\.0$/,'')+u[i]; }
  const helpers = { cleanSave, readSave, saveState, fitRect, moveTarget, dragStep, format, SAVE_KEY, STEP, RUN_KEY, seedValue, record };
  if (typeof module !== 'undefined' && module.exports) module.exports = helpers;
  root.V2ShellHelpers = helpers;
  if (!root.document) return;

  const $ = id => document.getElementById(id);
  let world = null, renderer = null, sound = null, save, count=18;
  let screen='home', modal=null, paused=false, last=0, accumulator=0, raf=0, resultHandled=false;
  let pointer=null, target=null, skillPending=false, choicePending=null, toastUntil=0, hintUntil=0, uiClock=0;
  let idlePaint='',lastHealth='', lastPhase='', lastGearKey='', lastChoices=null, focusBeforeModal=null;
  let expedition=null, lastGm=null, currentConfig=null, lastChainAt=0, latestChain=0, lastDrop='';
  const held = new Set();
  const canvas=$('canvas'), playfield=$('playfield');
  function persist() { saveState(root.localStorage, save); }
  function applySettings() {
    document.body.classList.toggle('reduced-motion', save.reducedMotion);
    if(sound){ sound.setEnabled(save.sound); if(sound.setMusicEnabled)sound.setMusicEnabled(save.music); sound.setHaptics(save.haptics); }
  }
  function releaseInput() { pointer=null;target=null;skillPending=false;choicePending=null;held.clear(); }
  function audioStop() { if(sound && sound.stop) sound.stop(); }
  function unlockAudio() { if(sound && sound.unlock) { try { const p=sound.unlock(); if(p&&p.catch)p.catch(()=>{}); } catch(_){} } }
  function resize() {
    const r=playfield.getBoundingClientRect(), fitted=fitRect(r.width,r.height);
    canvas.style.width=fitted.width+'px';canvas.style.height=fitted.height+'px';
    if(renderer&&renderer.resize)renderer.resize();
  }
  // The overlay itself is observational. Only tune() transfers a run to the sandbox.
  const preferences='bettergame.v2.controls.2';
  let prefs={fast:true,pilot:'star',sensitivity:1,opacity:.75,boxes:false,stats:false};
  try{
    const v=JSON.parse(root.localStorage.getItem(preferences));
    if(v)for(const k of Object.keys(prefs))if(typeof v[k]===typeof prefs[k])prefs[k]=v[k];
  }catch(_){}
  function keep(){try{root.localStorage.setItem(preferences,JSON.stringify(prefs));}catch(_){}}
  const params=[
    ['sensitivity','拖动灵敏度',.5,2,.05,1],['opacity','我方特效',.2,1,.05,.75],
    ['density','敌潮密度',.5,3,.1,1],['pressure','刷新速度',.8,1.3,.05,1],
    ['health','敌人血量',.25,5,.25,1],['speed','敌人行动',.4,2,.1,1],
    ['damage','受到伤害',.1,3,.1,1],['power','武器伤害',.25,5,.25,1],
    ['cooldown','攻击间隔',.4,2,.1,1],['crit','暴击加成',0,50,5,0],
    ['xp','经验效率',.25,5,.25,1],['magnet','吸附范围',.5,3,.1,1],
    ['drops','装备频率',.25,4,.25,1],['rate','模拟倍速',.25,2,.25,1]
  ];
  let samples=[],changes=[],fps=60,rate=1,labHold=false;
  function numbers(){
    const m=world.metrics,t=world.stageTime;
    const old=samples.find(x=>x.t>=t-3)||{t:0,damage:0,kills:0};
    const dt=Math.max(.1,t-old.t);
    return {fps:Math.round(fps),dps:Math.round((m.damage-old.damage)/dt),kps:+((world.kills-old.kills)/dt).toFixed(1),
      crit:m.hits?Math.round(100*m.crits/m.hits):0,enemies:world.enemies.length,bullets:world.bullets.length};
  }
  function syncLab(){
    if(!world?.metrics||!world.run)return;
    const m=world.metrics,t=world.stageTime,box=$('readout');
    if(!samples.length||t-samples.at(-1).t>=.24){
      samples.push({t,damage:m.damage,kills:world.kills,...numbers()});if(samples.length>60)samples.shift();
    }
    box.hidden=!prefs.stats&&$('lab').hidden;
    $('quick').hidden=!prefs.stats||!$('lab').hidden;
    if(box.hidden)return;
    const n=numbers();
    $('numbers').textContent=n.fps+' FPS  ·  秒伤 '+format(n.dps)+'  ·  每秒 '+n.kps+' 杀\n敌 '+n.enemies+'  弹 '+n.bullets+'  暴击 '+n.crit+'%  受伤 '+world.damageTaken;
    if(!$('lab').hidden&&$('breakdown').open){
      const names=[...catalog(),...root.V2.weapons.survivorCatalog.secondary];
      const sources=Object.entries(m.sources).sort((a,b)=>b[1]-a[1]).slice(0,7);
      $('sources').replaceChildren(...sources.map(([kind,value])=>{
        const row=element('div'),bar=element('meter');
        bar.max=m.damage;bar.value=value;
        row.append(element('span',names.find(x=>x.id===kind)?.title||({burn:'燃烧',ram:'碰撞',echo:'连锁',shard:'碎片',volatile:'爆胞'})[kind]||kind),bar,element('b',Math.round(100*value/m.damage)+'%'));
        return row;
      }));
      $('totals').textContent='升级与选路 '+m.choices+' 次 · 爆发 '+m.bursts+' 次 · 峰值 '+m.peak+' 敌';
    }
    $('lab-state').textContent=(world.run.sandbox?'测试局 · 不计成绩':'仅观察 · 改战斗参数后转测试局')+'  #'+world.initialSeed;
    const ctx=$('plot').getContext('2d');ctx.clearRect(0,0,320,36);
    for(const [key,color] of [['dps','#ffda73'],['enemies','#79ecbf']]){
      const peak=Math.max(1,...samples.map(x=>x[key]));ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();
      samples.forEach((x,i)=>ctx.lineTo(320-(samples.length-i)*5.3,34-x[key]*31/peak));ctx.stroke();
    }
  }
  function snapshot(){
    const h=runHud();
    return JSON.stringify({game:'病毒2',seed:world.initialSeed,fast:world.fast,pilot:world.pilot,starter:world.run.starter,
      phase:world.phase,wave:world.wave,time:+world.stageTime.toFixed(2),sandbox:world.run.sandbox,
      controls:prefs,config:world.runConfig,tuning:world.tuning,rate,changes,health:world.player.hp,max:world.player.maxHp,
      kills:world.kills,damageTaken:world.damageTaken,metrics:world.metrics,live:numbers(),level:h.level,
      build:world.run.armory,gear:h.gear.slots.map(s=>s.item?.summary),route:world.run.routes,feedback:$('comment').value});
  }
  async function copyRun(button){
    const data=snapshot();
    try{await navigator.clipboard.writeText(data);button.textContent='已复制本局数据';}
    catch(_){
      const area=element('textarea');area.value=data;area.readOnly=true;area.className='copy-run';
      button.parentElement.querySelector('.copy-run')?.remove();button.after(area);area.focus();area.select();
      if(document.execCommand?.('copy')){area.remove();button.textContent='已复制本局数据';}
      else button.textContent='长按下方文字复制';
    }
  }
  function setTuning(patch){
    if(!world?.run||world.phase!=='playing')return;
    const before=rate;idlePaint='';
    if('rate' in patch)rate=patch.rate;
    if(world.tune(patch)||rate!==before||patch.assist){
      world.run.sandbox=true;world.runMode='gm';
      currentConfig={...currentConfig,mode:'gm',...world.runConfig,tuning:{...world.tuning},rate};
      changes.push([+world.stageTime.toFixed(2),patch]);if(changes.length>100)changes.shift();
      updateHUD();syncLab();
    }
  }
  function toggleLab(show){
    $('lab').hidden=!show;$('lab-toggle').setAttribute('aria-pressed',String(show));
    labHold=false;$('hold').textContent='冻结';
    if(show){
      $('lab').scrollTop=0;releaseInput();refreshGear(true);
      const fields=$('knobs');fields.replaceChildren();
      for(const [key,label,min,max,step,base] of params){
        const row=element('label'),input=element('input'),out=element('b');
        input.type='range';input.min=min;input.max=max;input.step=step;input.id='lab-'+key;
        input.value=key==='rate'?rate:prefs[key]??world.runConfig[key]??world.tuning[key]??base;
        const display=()=>out.textContent=key==='crit'?'+'+input.value+'%':Number(input.value)+'×';
        input.oninput=()=>{display();if(key in prefs){prefs[key]=+input.value;keep();idlePaint='';}else setTuning({[key]:+input.value});};
        display();row.append(element('span',label),input,out);fields.append(row);
      }
      for(const k of ['stats','boxes','invulnerable']){
        const check=$('lab-'+k);check.checked=prefs[k]??world.runConfig[k];
        check.onchange=()=>{if(k in prefs){prefs[k]=check.checked;keep();idlePaint='';syncLab();}else setTuning({[k]:check.checked});};
      }
      $('copy').textContent='复制反馈';$('lab').querySelector('.copy-run')?.remove();
    }
    syncLab();
  }
  function refreshGear(reload){
    const group=$('gearType').value,select=$('gearItem'),a=world.run.armory;
    const rows=group==='secondary'?root.V2.weapons.survivorCatalog.secondary:runHud()[group];
    if(reload){
      select.replaceChildren(...rows.map(item=>new Option(item.title,item.id)));
      if(group==='weapons')select.value=world.player.weapon;
      if(group==='secondary')select.value=a.secondary.id;
    }
    const id=select.value,rank=group==='secondary'?(a.secondary.id===id?a.secondary.rank:0):a[group][id];
    $('gearHint').textContent='当前 '+rank+' 级 · '+rows.find(x=>x.id===id).desc;
    return {group,id,rank};
  }
  function initLab(){
    $('breakdown').ontoggle=()=>syncLab();
    $('gearType').onchange=()=>refreshGear(true);$('gearItem').onchange=()=>refreshGear(false);
    for(const key of ['plus','minus','max'])$(key).onclick=()=>{
      const {group,id,rank}=refreshGear(false),cap=group==='weapons'?5:3;
      const next=key==='max'?cap:rank+(key==='plus'?1:-1);
      if(next===rank||next<0||next>cap||(!next&&(id===world.player.weapon||group==='secondary')))return;
      if(group!=='secondary'&&!rank&&Object.values(world.run.armory[group]).filter(Boolean).length>=6){
        $('gearHint').textContent='六槽已满，先将其他项降到 0 级。';return;
      }
      setTuning({assist:'rank',group,id,rank:next});
      root.V2.runs.testRank(world,group,id,next);refreshGear(false);updateHUD();
    };
    $('less').onclick=()=>setTuning({density:+(world.runConfig.density-.2).toFixed(1)});
    $('more').onclick=()=>setTuning({density:+(world.runConfig.density+.2).toFixed(1)});
    $('unpin').onclick=()=>{prefs.stats=false;keep();syncLab();};
    const pilots={star:'星仔 · 均衡',fox:'灵狐 · 快速低血',rabbit:'月兔 · 慢速强吸附'};
    const refresh=()=>{
      $('pace').textContent=prefs.fast?'快局 5 分钟 ⇄':'远征 8 分钟 ⇄';
      $('pilot').textContent=pilots[prefs.pilot]+' ⇄';keep();
    };
    $('pace').onclick=()=>{prefs.fast=!prefs.fast;refresh();};
    $('pilot').onclick=()=>{prefs.pilot=({star:'fox',fox:'rabbit',rabbit:'star'})[prefs.pilot]||'star';refresh();};refresh();
    $('lab-toggle').onclick=()=>toggleLab($('lab').hidden);
    $('hide-lab').onclick=()=>toggleLab(false);
    $('hold').onclick=()=>{releaseInput();labHold=!labHold;$('hold').textContent=labHold?'继续':'冻结';};
    $('copy').onclick=()=>copyRun($('copy'));
    for(const [id,patch] of Object.entries({
      easy:{density:.8,pressure:.85,speed:.8,damage:.5,health:.75},
      hard:{density:1.6,pressure:1.25,speed:1.3,damage:1.5,health:1.75},
      normal:{...Object.fromEntries(params.slice(2).map(([k,,,,,v])=>[k,v])),invulnerable:false}
    }))$(id).onclick=()=>{const hold=labHold;setTuning(patch);toggleLab(true);if(hold)$('hold').click();};
    $('heal').onclick=()=>{setTuning({assist:'heal'});world.player.hp=world.player.maxHp;};
    $('grant').onclick=()=>{setTuning({assist:'level'});root.V2.runs.gainXp(world,Math.ceil(world.run.xpNext/(world.tuning.xp*root.V2.runs.stats(world).xpRate)));toggleLab(false);};
  }

  function showHome() {
    closeModal(); releaseInput(); audioStop(); paused=false;screen='home';world=null;currentConfig=null;
    $('home').hidden=false;$('game').hidden=true;
    $('best').textContent=expedition.runs?format(expedition.best):'—';
    $('unlock-label').textContent='武器与词条图鉴 '+(expedition.unlocks||[]).length+'/'+(root.V2.runs?.unlockCatalog||[]).length;
    renderLoadouts();$('run-launch').focus({preventScroll:true});
  }
  function catalog(){return root.V2.weapons?.survivorCatalog?.weapons || Object.entries(WEAPONS).map(([id,title])=>({id,title,desc:'自动攻击'}));}
  function runHud(){return root.V2.runs?.hud?.(world)||{weapons:[],buffs:[],relics:[],level:world.runLevel||1,xp:world.xp||0,xpNext:world.xpNext||1};}
  function renderLoadouts() {
    const list=catalog(), active=list.find(x=>x.id===save.starter)||list[0];
    $('loadouts').replaceChildren();
    for(const item of list){
      const b=action('',()=>{save.starter=item.id;persist();renderLoadouts();},'loadout-chip'+(active.id===item.id?' selected':''));
      b.setAttribute('aria-pressed',String(active.id===item.id));b.setAttribute('aria-label',item.title);b.append(element('i',glyphs[item.id]||'◇','starter-emblem emblem-'+item.id),element('span',item.title));$('loadouts').append(b);
    }
    $('loadouts').scrollTop=Math.floor(list.indexOf(active)/6)*$('loadouts').clientHeight;
    $('loadout-hint').textContent=(active.desc||'自动攻击')+(active.evolution?' 满级进化：'+active.evolution+'。':'');
  }
  function start(options={mode:'run'}) {
    unlockAudio();closeModal();releaseInput();audioStop();
    const mode=options.mode||'run', seed=options.seed||freshSeed();
    options={fast:prefs.fast,pilot:prefs.pilot,...options};
    currentConfig={...options,mode,seed};
    samples=[];changes=[];rate=options.rate||1;labHold=false;
    $('lab-toggle').hidden=mode==='classic';$('lab-toggle').setAttribute('aria-pressed','false');
    $('lab').hidden=$('readout').hidden=true;$('comment').value='';
    if(mode==='classic'){
      save.selected=Math.floor(clamp(options.level||save.selected,1,save.unlocked));
      persist();world=new root.V2.World(save.selected,seed);
    }else{
      world=new root.V2.World(1,seed,{...options,mode,starter:save.starter,unlocks:expedition.unlocks||[]});
      if(options.tuning&&mode==="gm")world.tune(options.tuning);
    }
    if(mode==='classic')world.player.weapon=save.loadout;
    const classic=mode==='classic';$('classic-footer').hidden=!classic;$('skill').hidden=!classic;$('skill').disabled=!classic;$('auto-dock').hidden=classic;$('clock-wrap').hidden=classic;$('xp-track').hidden=classic;$('level-label').hidden=classic;$('kill-counter').hidden=classic;$('game').classList.toggle('survivor',!classic);idlePaint='';lastGearKey='';lastChoices=null;lastChainAt=-100;latestChain=0;lastDrop='';
    $('build-label').textContent='副武器';
    screen='game';paused=false;resultHandled=false;lastPhase='';accumulator=0;last=0;uiClock=0;lastHealth='';
    $('home').hidden=true;$('game').hidden=false;
    hintUntil=save.tutorialSeen?0:performance.now()+4000;
    if(mode!=='gm' && !save.tutorialSeen){save.tutorialSeen=true;persist();}
    $('first-hint').style.opacity=hintUntil?'1':'0';
    updateHUD();resize();
    announce(mode==='classic'?'第 '+world.level+' 关 · '+root.V2.levels.get(world.level).name:
      mode==='gm'?'GM 沙盒 · 不计纪录':'拖动穿过敌群，接近经验晶体',1800);
  }
  function restart(same=false){
    if(!currentConfig)return start();
    if(currentConfig.mode==='gm')return start({...currentConfig,seed:same?currentConfig.seed:freshSeed()});
    if(currentConfig.mode==='classic')return start({mode:'classic',level:world.level});
    return start({mode:'run'});
  }
  function configTag(){
    if(currentConfig.mode!=='gm')return '';
    const c=currentConfig;return '密度 '+c.density+'× · 压力 '+c.pressure+'×'+(c.invulnerable?' · 保护开启':'');
  }
  function announce(text, duration=1500) { $('toast').textContent=text;$('toast').classList.add('show');toastUntil=performance.now()+duration; }
  function closeModal() { $('overlay').hidden=true;$('panel').replaceChildren();modal=null;if(focusBeforeModal&&focusBeforeModal.isConnected)focusBeforeModal.focus({preventScroll:true});focusBeforeModal=null; }
  function element(tag, text, cls) { const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e; }
  function action(text, handler, cls='secondary') { const b=element('button',text,cls);b.addEventListener('click',handler);return b; }
  function panel(kind,title,subtitle) {
    modal=kind;releaseInput();focusBeforeModal=document.activeElement;$('panel').replaceChildren();$('panel').scrollTop=0;$('panel').setAttribute('data-kind',kind);
    const heading=element('h2',title);heading.id='panel-title';$('panel').append(heading);
    if(subtitle)$('panel').append(element('p',subtitle,'panel-subtitle'));
    $('overlay').hidden=false;
    return $('panel');
  }
  function pause(reason) {
    if(screen!=='game'||!world||['won','lost'].includes(world.phase))return;
    if(!$("lab").hidden)toggleLab(false);
    paused=true;releaseInput();audioStop();
    if(world.phase==='upgrade'||world.phase==='route'){if(reason!=='background')pausePanel(reason);return;}
    pausePanel(reason);
  }
  function buildData(){
    return root.V2.weapons&&root.V2.weapons.info?root.V2.weapons.info(world):{};
  }
  function appendBuild(p,showNext=true){
    if(!world||!currentConfig||currentConfig.mode==='classic')return;
    const data=runHud(),equipped=a=>(a||[]).filter(x=>x.rank>0),mains=equipped(data.weapons),buffs=equipped(data.buffs), relics=data.relics||[];
    const box=element('section',null,'armory');
    function group(label,items,empty){
      const row=element('div',null,'armory-row');row.append(element('span',label,'armory-label'));
      const content=element('div',null,'armory-values');if(!items.length)content.append(element('span',empty,'equip-empty'));
      items.forEach(i=>content.append(element('span',(i.evolved?'✧ ':'')+(i.evolved&&i.evolution?i.evolution:i.title)+(i.rank?' '+i.rank+'/'+i.maxRank:''),'equip-item'+(i.evolved?' evolved':''))));row.append(content);box.append(row);
    }
    group('主武器 '+mains.length+'/6',mains,'尚未装备');group('增益 '+buffs.length+'/6',buffs,'升级时可以选择增益');group('副武器',data.secondary?[data.secondary]:[],'尚未获得');group('圣遗物',relics,'尚未获得');
    if(data.autoRanks)box.append(element('p','自动成长 · 火力 +'+3*data.autoRanks+'%','recipe-hint'));
    for(const link of root.V2.runs?.recipes?.(world)||[])if(mains.some(x=>x.id===link.weapon))
      box.append(element('p',(link.ready?'✦ 已联动 ':'◇ ')+link.title+' · '+link.label+' · '+link.effect,'recipe-hint'));
    if(showNext&&data.nextEvolution)box.append(element('p',data.nextEvolution,'recipe-hint'));
    p.append(box);
  }
  function continueBattle(){closeModal();last=0;accumulator=0;paused=false;if(world?.phase==='upgrade'||world?.phase==='route')upgradePanel();else unlockAudio();}
  function appendGear(p,editable=false){
    const g=runHud().gear;if(!g||!Array.isArray(g.slots))return;
    const group=element('section',null,'gear-kit'),head=element('div',null,'gear-head');head.append(element('b','本局装备'),element('small','击破敌人掉落 · 每局重置'));group.append(head);
    const slots=element('div',null,'gear-slots');for(const slot of g.slots){
      const it=slot.item,cell=element('div',null,'gear-slot'+(it?' filled':''));
      const cap=element('small',null,'slot-caption');cap.append(element('i',slot.id==='shell'?'◇':'','slot-icon icon-'+slot.id),element('span',slot.title));cell.append(cap,element('b',it?it.title:'空位'));if(it){cell.setAttribute('data-rarity',it.rarity||'普通');cell.append(element('span',it.summary||''));}
      slots.append(cell);
    }
    group.append(slots);
    const bag=g.bag||[],summary=element('div',null,'gear-head bag-head');summary.append(element('b','物品栏 '+bag.length+'/'+g.capacity),element('small',editable?'点穿戴即可换装':'暂停后可换装'));group.append(summary);
    if(!bag.length)group.append(element('p','没有备用装备。首次获得时会自动穿上。','gear-tip'));
    for(const it of bag){
      const row=element('div',null,'bag-row'),body=element('div',null,'bag-body'),title=element('div',null,'bag-title');
      title.setAttribute('data-rarity',it.rarity||'普通');title.append(element('b',it.title),element('small',it.rarity+' · '+it.slotTitle));body.append(title,element('span',it.summary||''));
      if(editable){
        const compare=root.V2.runs.compareGear?.(world,it.id);if(compare){
          const diff=(compare.changes||[]).filter(x=>x.delta!==0).map(x=>x.text).join(' / ');
          body.append(element('small',(compare.equipped?'替换 '+compare.equipped.title:'空位')+(diff?'：'+diff:' · 属性相同'),'gear-diff'));
        }
        const b=action('穿戴',()=>{
          if(!world||!paused||modal!=='inventory')return;
          if(root.V2.runs.equipGear(world,it.id)){const y=p.scrollTop;inventoryPanel(true);$('panel').scrollTop=y;announce('已穿戴 · '+it.title,1300);}
        },'equip-button');b.setAttribute('aria-label','穿戴 '+it.title);
        let armed=false;const discard=action('×',()=>{
          if(!armed){armed=true;discard.textContent='确定丢弃';return;}
          if(!world||!paused||modal!=='inventory')return;
          if(root.V2.runs.discardGear(world,it.id)){const y=p.scrollTop;inventoryPanel(true);$('panel').scrollTop=y;}
        },'discard-gear');discard.setAttribute('aria-label','丢弃 '+it.title);row.append(body,b,discard);
      }else row.append(body);group.append(row);
    }
    if([...bag,...g.slots.map(s=>s.item).filter(Boolean)].some(i=>i.stats?.some(v=>v.id==='drain')))group.append(element('p','吸血按实际造成的伤害计算，每秒最多恢复生命上限的 1%。','gear-tip'));
    p.append(group);
  }
  function inventoryPanel(refresh=false){
    if(!world||currentConfig?.mode==='classic'||world.phase!=='playing'||(modal&&!(refresh&&modal==='inventory')))return;
    if(!$("lab").hidden)toggleLab(false);
    paused=true;releaseInput();audioStop();
    const p=panel('inventory','本局构筑','时间已暂停。主武器满级会改变攻击方式；本局结束后，装备重置。');
    appendGear(p,true);appendBuild(p);const b=action('返回战斗',continueBattle,'primary full-width');p.append(b);b.focus({preventScroll:true});
  }
  function pausePanel(reason) {
    const gm=currentConfig.mode==='gm';
    const p=panel('pause',gm?'GM 沙盒已暂停':'战场已暂停',gm?configTag()+' · 种子 '+world.initialSeed:reason==='background'?'切回游戏后，点继续战斗。':'松手休息，敌潮会等你。');
    appendBuild(p);if(currentConfig.mode!=='classic'&&world.phase==='playing')p.append(action('查看物品栏与装备',()=>{closeModal();inventoryPanel();},'secondary full-width'));
    const buttons=element('div',null,'panel-actions');
    buttons.append(action('继续战斗',continueBattle,'primary'),
      action(gm?'同种子重试':'重开这一局',()=>restart(true)),action('声音与反馈',()=>settingsPanel('pause')),action('结束本局，返回入口',showHome,'quiet'));
    p.append(buttons);buttons.firstElementChild.focus();
  }
  function settingsPanel(origin='home') {
    const p=panel('settings','声音与反馈','设置会自动记住。');
    [['sound','游戏声音'],['music','背景音乐'],['haptics','打击震动'],['reducedMotion','减少晃动']].forEach(([key,name])=>{
      const row=element('div',null,'setting-row'), label=element('span',name), b=action(save[key]?'开':'关',()=>{save[key]=!save[key];persist();applySettings();b.textContent=save[key]?'开':'关';b.classList.toggle('on',save[key]);b.setAttribute('aria-pressed',String(save[key]));if(key==='sound')unlockAudio();},'switch'+(save[key]?' on':''));
      b.setAttribute('aria-label',name);b.setAttribute('aria-pressed',String(save[key]));row.append(label,b);p.append(row);
    });
    p.append(action('完成',()=>origin==='pause'?pausePanel():closeModal(),'primary'));p.lastElementChild.style.marginTop='20px';p.lastElementChild.style.width='100%';
  }
  function levelPanel() {
    const p=panel('levels','经典关卡','保留原有通关进度。选择已解锁的关卡即可出击。'),grid=element('div',null,'level-grid');
    for(let n=1;n<=count;n++){
      const b=action(n<=save.unlocked?String(n):'·',()=>start({mode:'classic',level:n}),'level-cell'+(n===save.selected?' selected':'')+(n>save.unlocked?' locked':''));
      b.disabled=n>save.unlocked;b.setAttribute('aria-label','第'+n+'关'+(b.disabled?'，未解锁':'，'+root.V2.levels.get(n).name));grid.append(b);
    }
    const starter=element('div',null,'classic-gear');starter.append(element('small','经典副武器'));for(const [id,name] of Object.entries(WEAPONS)){const b=action(name,()=>{save.loadout=id;persist();levelPanel();},'classic-chip'+(save.loadout===id?' selected':''));b.setAttribute('aria-pressed',String(save.loadout===id));starter.append(b);}
    p.append(grid,starter,action('返回',closeModal,'quiet'));grid.querySelector('button').focus();
  }
  function collectionPanel(){
    const all=root.V2.runs?.unlockCatalog||[],known=new Set(expedition.unlocks||[]);
    const p=panel('collection','武器与词条图鉴','每局仍从等级 1 开始。达成条件后，新词条有机会出现在以后掉落的装备上，不会直接增加基础属性。');
    for(const u of all){const row=element('div',null,'unlock-row');row.append(element('b',(known.has(u.id)?'◆ ':'◇ ')+u.title),element('span',u.desc),element('small',known.has(u.id)?'已加入随机池':u.condition));p.append(row);}
    for(const it of catalog()){
      const row=element('div',null,'unlock-row weapon-entry');
      row.append(element('b',it.title+' → '+it.evolution),element('span',it.desc),element('small',it.evolutionDesc));p.append(row);
    }
    const b=action('返回入口',closeModal,'secondary full-width');p.append(b);b.focus({preventScroll:true});
  }
  function gmPanel() {
    const p=panel('gm','GM 试验场','同一种子能复现相同配置的敌潮。这里的得分和胜负都不写入正式纪录。');
    const draft={...GM_DEFAULTS,...lastGm}, inputs={};
    const tag=element('div','SANDBOX / 仅本局','kicker');p.prepend(tag);
    function slider(key,id,title,tip,min,max,step){
      const wrap=element('div',null,'gm-field'), label=element('label',title),out=element('output'),input=element('input');
      input.type='range';input.id=id;input.min=min;input.max=max;input.step=step;label.htmlFor=id;out.setAttribute('for',id);
      const head=element('div',null,'gm-head');head.append(label,out);
      function sync(){const n=Number(input.value);draft[key]=n;
        out.value=key==='startWave'?('第 '+n+' 波'):String(n)+'×';
        input.setAttribute('aria-valuetext',out.value);
      }
      inputs[key]=value=>{input.value=value;sync();};inputs[key](draft[key]);
      input.addEventListener('input',sync);wrap.append(head,input,element('small',tip));p.append(wrap);
    }
    slider('density','gm-density','敌人密度','同一波出现多少敌人；不增加单体生命。',0.5,3,.25);
    slider('pressure','gm-pressure','出怪节奏','越快，前后两群敌人的到场间隔越短。',.8,1.3,.05);
    slider('startWave','gm-wave','起始波次','直接跳到目标波；第 6 波可试首领。',1,6,1);
    const row=element('div',null,'gm-switch'),protect=element('input');protect.id='gm-protect';protect.type='checkbox';protect.checked=draft.invulnerable;
    protect.addEventListener('change',()=>{draft.invulnerable=protect.checked;});
    const lb=element('label','测试保护');lb.htmlFor=protect.id;
    row.append(lb,protect);p.append(row,element('p','忽略碰撞伤害，方便专心对比构筑；正常远征仍可被击毁。','gm-small'));
    const seedRow=element('div',null,'gm-seed'),seed=element('input'),seedLabel=element('label','对照种子（可选）');seed.id='gm-seed';seed.type='text';seed.inputMode='numeric';seed.maxLength=10;seed.autocomplete='off';seed.placeholder='留空则随机';seed.value=draft.seed;seedLabel.htmlFor=seed.id;seedRow.append(seedLabel,seed);p.append(seedRow);
    const guide=element('details',null,'gm-guide');guide.append(element('summary','玩法与组合速查'));
    guide.append(element('p','拖动走位，主武器、副武器和爆发自动释放。收集经验升级，主武器满级进化。第 2、4 区后可选路线。'));
    const list=catalog();
    for(const g of list)guide.append(element('p',g.title+(g.evolution?' → '+g.evolution:'')+'：'+(g.evolutionDesc||g.desc)));
    p.append(guide);
    const err=element('p','','gm-error');err.setAttribute('role','status');p.append(err);
    const launch=action('开始沙盒测试',()=>{const n=seedValue(seed.value);if(Number.isNaN(n)){err.textContent='种子请填 1 到 2147483647 的整数，或留空随机。';seed.focus();return;}
      lastGm={...draft,seed:seed.value.trim()};start({mode:'gm',density:draft.density,pressure:draft.pressure,startWave:draft.startWave,invulnerable:draft.invulnerable,seed:n||freshSeed()});},'primary');
    launch.id='gm-launch';const reset=action('恢复默认',()=>{for(const k in inputs)inputs[k](GM_DEFAULTS[k]);draft.invulnerable=protect.checked=false;seed.value='';err.textContent='已恢复标准密度和节奏。';},'quiet');reset.id='gm-reset';
    const foot=element('div',null,'gm-actions');foot.append(reset,action('返回',closeModal,'quiet'),launch);p.append(foot);p.scrollTop=0;tag.tabIndex=-1;tag.focus({preventScroll:true});
  }
  function upgradePanel() {
    if(!$('lab').hidden)toggleLab(false);
    const isRoute=world.phase==='route',classic=currentConfig.mode==='classic';
    const data=!classic?runHud():null,reason=world.draftReason||'sector',chest=!isRoute&&!classic&&reason==='relic';
    const title=isRoute?'选择下一段航线':classic?'选择一种进化':chest?'打开圣遗物匣':reason==='xp'?(data.pendingLevels>1?'连续升级 · 还可选 '+data.pendingLevels+' 次':'升级 · 选择强化'):'区域已清除';
    const subtitle=isRoute?'看清下一段的风险与奖励。':classic?'强化将在这一关立即生效。':chest?'选一件带走，效果持续整局。':'点一项立即生效。选择时战场暂停。';
    const p=panel(isRoute?'route':'upgrade',title,subtitle);lastChoices=world.choices;
    if(!classic)p.prepend(element('div',clock(world.stageTime??world.time)+'  /  '+(isRoute?'路线分岔':chest?'圣遗物补给':'Lv.'+(data.level||1)+'  ·  第 '+world.wave+' 区'),'kicker'));
    world.choices.forEach((c,i)=>{
      const evolves=!!c.evolution&&!!c.maxRank&&c.nextRank===c.maxRank;
      const b=action('',()=>{if(world.phase!==(isRoute?'route':'upgrade')||choicePending!==null)return;closeModal();choicePending=i;paused=false;unlockAudio();},isRoute?'choice route-choice':'choice'+(evolves?' evo-choice':''));
      const head=element('div',null,'choice-title');if(!classic&&!isRoute)head.append(element('i',c.category==='weapon'?'✦':c.category==='buff'?'✿':c.category==='relic'?'◆':c.category==='secondary'?'➵':'✚','choice-ornament '+('ornament-'+String(c.category||'misc'))+(c.itemId?' emblem-'+c.itemId:'')));head.append(element('strong',c.title));
      if(evolves)head.append(element('small','满级进化'));else if(c.tag)head.append(element('small',c.tag));b.append(head,element('span',c.desc));
      const rank=Number.isFinite(c.nextRank)&&Number.isFinite(c.maxRank)?(c.rank?c.rank+' → '+c.nextRank:'新装备 '+c.nextRank)+' / '+c.maxRank:'';
      if(rank||c.synergy)b.append(element('em',[rank,c.synergy].filter(Boolean).join(' · ')));p.append(b);
    });
    if(!world.choices.length){p.append(element('p','正在准备选项…','panel-subtitle'));}
    p.scrollTop=0;const first=p.querySelector('button');if(first)first.focus({preventScroll:true});
  }
  function resultPanel() {
    if(!$('lab').hidden)toggleLab(false);
    resultHandled=true;releaseInput();const won=world.phase==='won', classic=currentConfig.mode==='classic', gm=currentConfig.mode==='gm';
    const r=!classic&&world.getRunSummary?world.getRunSummary():{};
    if(classic){
      save.best=Math.max(save.best,Math.floor(world.score||0));if(won)save.unlocked=Math.min(count,Math.max(save.unlocked,world.level+1));persist();
    }else if(!gm){
      const ids=root.V2.runs?.cleanUnlocks?.([...(expedition.unlocks||[]),...(r.unlocks||[])])||[];if(ids.length)expedition.unlocks=ids;
      expedition.runs++;expedition.best=Math.max(expedition.best,Math.floor(world.score||0));
      try{root.localStorage.setItem(RUN_KEY,JSON.stringify(expedition));}catch(_){}
    }
    const cause=classic&&world.maxLeaks!=null&&world.leaks>=world.maxLeaks?'威胁目标穿过了防线。':'飞船生命耗尽。';
    const p=panel('result',gm?'沙盒测试结束':classic?(won?'关卡清除':'挑战结束'):(won?'裂隙已封闭':'远征结束'),gm?'本局不计纪录。'+configTag():won?(classic&&world.level<count?'下一关已解锁。':'终点首领已被击破。'):cause);
    const score=element('div',format(world.score),'result-score');score.append(element('small',gm?'测试得分':'本局得分'));p.append(score);
    const meta=element('div',null,'result-meta');meta.append(element('span','最高连击 '+(classic?(world.bestCombo||0):(world.bestHitChain||0))),element('span',classic?'第 '+world.level+' 关':'抵达 '+world.wave+'/'+world.waveCount+' 波'));if(!classic)meta.append(element('span','生存 '+clock(world.stageTime??world.time)),element('span','等级 '+(runHud().level||1)));if(Number.isFinite(r.kills))meta.append(element('span','击破 '+r.kills));p.append(meta);
    if(!gm&&!classic&&Array.isArray(r.newUnlocks)&&r.newUnlocks.length){const card=element('section',null,'unlock-reward');card.append(element('small','下局起 · 加入随机装备词条池'));for(const u of r.newUnlocks)card.append(element('b',u.title),element('p',u.desc));p.append(card);}
    if(!classic){appendBuild(p,false);appendGear(p);if(r.route)p.append(element('p','路线：'+(Array.isArray(r.route)?r.route.join(' → '):r.route),'recap'));
      if(r.tease)p.append(element('p',r.tease,'recipe-hint'));if(gm)p.append(element('p','本局种子 '+currentConfig.seed,'gm-small'));}
    const buttons=element('div',null,'panel-actions');
    if(gm)buttons.append(action('同种子再试',()=>restart(true),'primary'),action('调整 GM 参数',()=>{showHome();gmPanel();}));
    else if(classic&&won&&world.level<count)buttons.append(action('下一关 ↗',()=>start({mode:'classic',level:world.level+1}),'primary'));
    else buttons.append(action(classic?'再战一次':'新种子，再来一局',()=>restart(),'primary'));
    if(world.metrics&&world.run){const copy=action('复制本局反馈',()=>copyRun(copy));buttons.append(copy);}
    buttons.append(action('返回入口',showHome,'quiet'));p.append(buttons);buttons.firstElementChild.focus({preventScroll:true});
  }
  function updateHUD() {
    if(!world)return;
    const player=world.player;
    const classic=currentConfig.mode==='classic',gm=currentConfig.mode==='gm';
    $('wave-guide').hidden=classic;const guide=world._waveSpec?.tip||'';if(!classic){$('wave-guide-text').textContent=guide;$('wave-guide-text').title=guide;}
    $('stage-label').textContent=String(classic?world.level:world.wave).padStart(2,'0');
    $('stage-name').textContent=classic?root.V2.levels.get(world.level).name:(world._waveSpec?.name||world.stageName||'裂隙远征');
    $('run-badge').hidden=classic;$('run-badge').textContent=gm?'GM · '+currentConfig.density+'×':'正式远征';$('run-badge').classList.toggle('gm',gm);
    $('wave-label').textContent='波次 '+world.wave+'/'+world.waveCount+(!classic&&root.V2.runs?.nextMilestone?' · '+root.V2.runs.nextMilestone(world):'');
    $('score').textContent=format(world.score)+' 分';$('combo').textContent=world.combo>=2?world.combo+' 连击':'';
    $('enemy-count').textContent=world.maxLeaks!=null?(classic?'漏网 ':'威胁漏网 ')+(world.leaks||0)+'/'+world.maxLeaks:(world.enemies.length?'剩余 '+world.enemies.length:'');
    const healthKey=[Math.ceil(player.hp),Math.ceil(player.maxHp),player.shield].join(':');
    if(healthKey!==lastHealth){
      lastHealth=healthKey;const meter=$('health');meter.replaceChildren();
      if(classic){const cells=Math.min(6,player.maxHp);for(let i=0;i<cells;i++)meter.append(element('i',null,i<Math.ceil(cells*player.hp/player.maxHp)?'live':''));}
      else{const hp=element('span',Math.ceil(player.hp)+' / '+Math.ceil(player.maxHp),'hp-num'),bar=element('span',null,'hp-track'),ink=element('i');ink.style.width=clamp(player.hp/player.maxHp*100,0,100)+'%';bar.append(ink);meter.append(hp,bar);}
      if(player.shield>0)meter.append(element('i',null,'shield'));
      meter.setAttribute('aria-label','生命 '+Math.ceil(player.hp)+'/'+Math.ceil(player.maxHp)+'，护盾 '+player.shield);
    }
    if(!classic){
      const h=runHud(),live=a=>(a||[]).filter(i=>i.rank>0),mains=live(h.weapons),buffs=live(h.buffs),xp=h.xp||0,goal=Math.max(1,h.xpNext||1);
      $('run-clock').textContent=clock(world.stageTime??world.time);const power=clamp(player.energy/(player.maxEnergy||100)*100,0,100);$('auto-energy').textContent=power>=99.9?' · 爆发待机':' · 蓄能 '+Math.floor(power)+'%';
      $('level-label').textContent='Lv.'+(h.level||1);$('level-label').title='经验 '+xp+'/'+goal;
      $('xp-fill').style.width=(h.pendingLevels>0?100:clamp(xp/goal*100,0,100))+'%';
      syncLab();
      $('combo').textContent=latestChain>=2&&(world.stageTime??0)-lastChainAt<1.5?'连击 ×'+latestChain:'';
      const drop=h.gear?.lastDrop;if(drop&&drop!==lastDrop){lastDrop=drop;announce(drop,2100);}
      const kills=world.kills??world.run?.kills??world.stats?.kills??0;$('kill-counter').textContent='击破 '+kills;
      $('enemy-count').textContent='';$('wave-label').textContent='区域 '+world.wave+'/'+world.waveCount;
      $('auto-caption').textContent=(h.secondary?.title||'到点自动释放')+(h.relics?.length?' · 圣遗物 '+h.relics.length:'')+(h.gear?.bag?.length?' · 背包 '+h.gear.bag.length:'');
      const key=[...(h.weapons||[]),...(h.buffs||[])].map(i=>i.id+':'+i.rank+':'+(i.evolved?1:0)).join('|')+';'+(h.relics||[]).length;
      if(key!==lastGearKey){lastGearKey=key;const strip=$('inventory-summary');strip.replaceChildren();
        function six(label,items,tag){const group=element('span',null,'rack');group.append(element('small',label));for(let i=0;i<6;i++){const it=items[i];const badge=element('i',it&&it.rank>0?(it.evolved?'✧':String(it.rank)):'·',it&&it.rank>0?'on '+tag:'');badge.title=it?(it.title+' '+it.rank+'/'+it.maxRank):'空槽';group.append(badge);}strip.append(group);}
        six('武',mains,'gun');six('益',buffs,'buff');$('inventory-open').setAttribute('aria-label','查看本局构筑：'+mains.length+'件主武器，'+buffs.length+'项增益，'+(h.relics||[]).length+'件圣遗物');
      }
      return;
    }
    const energy=clamp(player.energy/(player.maxEnergy||100)*100,0,100),ready=energy>=99.9;
    $('weapon-label').textContent=WEAPONS[player.weapon]||'基础火力';$('energy-label').textContent=Math.floor(energy)+'%';$('skill-fill').style.width=energy+'%';$('skill').classList.toggle('ready',ready);$('skill-label').textContent=ready?'释放':'充能';$('skill-hint').textContent=ready?'点按释放，清出空间':'命中与擦弹充能';$('skill').setAttribute('aria-label',(WEAPONS[player.weapon]||'副武器')+'，'+(ready?'可以释放':'充能'+Math.floor(energy)+'%'));
  }
  function requestSkill() { if(!world||currentConfig?.mode!=='classic'||paused||modal||world.phase!=='playing')return;unlockAudio();if(world.player.energy>=world.player.maxEnergy)skillPending=true;else announce('还在充能，继续命中与擦弹',1100); }
  function dragStep(previous,player,dx,dy,scale,gain=1){
    const axis=(target,actual,delta,min,max)=>clamp(((target-actual)*delta<0?actual:target)+delta*gain/scale,min,max);
    return {x:axis(previous.x,player.x,dx,22,458),y:axis(previous.y,player.y,dy,112,748)};
  }
  function pointerDown(e){if(screen!=='game'||paused||modal||!world||world.phase!=='playing'||pointer!==null)return;e.preventDefault();unlockAudio();pointer={id:e.pointerId,x:e.clientX,y:e.clientY,start:{x:world.player.x,y:world.player.y}};target={...pointer.start};try{playfield.setPointerCapture(e.pointerId);}catch(_){}hintUntil=0;}
  function pointerMove(e){if(!pointer||pointer.id!==e.pointerId)return;e.preventDefault();const r=canvas.getBoundingClientRect();target=dragStep(target,world.player,e.clientX-pointer.x,e.clientY-pointer.y,r.width/480||1,prefs.sensitivity);pointer.x=e.clientX;pointer.y=e.clientY;}
  function pointerUp(e){if(pointer&&pointer.id===e.pointerId){pointer=null;target=null;}}
  function frame(now) {
    raf=root.requestAnimationFrame(frame);const previous=last,elapsed=last?Math.min((now-last)/1000,.1):0;last=now;
    if(!world||screen!=='game')return;
    if(elapsed>0&&!paused&&!labHold)fps=.9*fps+.1/Math.max(.001,(now-previous)/1000);
    if(!paused&&!labHold&&(world.phase==='playing'||choicePending!==null)){
      accumulator+=elapsed*rate;let steps=0;
      while(accumulator>=STEP&&steps++<24){
        if(held.size&&!pointer){const dx=(held.has('ArrowRight')||held.has('d')?1:0)-(held.has('ArrowLeft')||held.has('a')?1:0),dy=(held.has('ArrowDown')||held.has('s')?1:0)-(held.has('ArrowUp')||held.has('w')?1:0);target={x:clamp(world.player.x+dx*340*STEP,18,462),y:clamp(world.player.y+dy*340*STEP,90,774)};}
        world.update(STEP,{x:target?target.x:world.player.x,y:target?target.y:world.player.y,active:!!target,skill:skillPending,choice:choicePending});skillPending=false;choicePending=null;accumulator-=STEP;
      }
    }else accumulator=0;
    const events=Array.isArray(world.events)?world.events.slice():[];
    // A suspended full-screen dialog should not burn 60 canvas redraws a second.
    const frozen=paused||labHold||world.phase!=='playing',key=frozen?[world.phase,modal,canvas.width,canvas.height,save.reducedMotion].join(':'):'';
    const redraw=!frozen||key!==idlePaint||events.length;idlePaint=key;
    if(redraw)renderer.frame(world,frozen?0:elapsed*rate,events,{reducedMotion:save.reducedMotion,boxes:prefs.boxes,opacity:prefs.opacity});
    if(sound&&!paused&&redraw)sound.consume(events,world);
    if(Array.isArray(world.events))world.events.splice(0,events.length);
    for(const e of events){if(e.type==='growth')announce('自动成长 · 火力 +3%',950);if(e.type==='hit'&&e.chain>=2){latestChain=e.chain;lastChainAt=world.stageTime||0;}if(e.type==='evolution'&&currentConfig.mode!=='classic'){
      $('build-label').textContent='已进化 · '+buildData().buildName;
      announce('进化完成 · '+(catalog().find(x=>x.id===e.kind)?.evolution||e.kind),1650);
    }if(e.type==='wave-start' && currentConfig.mode==='classic')announce('第 '+world.wave+' 波',1100);if(e.type==='route-reward')announce(e.kind||'路线奖励到账',1800);if(e.type==='player-hit'&&(currentConfig.mode==='classic'||world.player.hp/world.player.maxHp<.25))announce(currentConfig.mode==='classic'?'还有 '+world.player.hp+' 格生命':'机体受损 · 剩余生命 '+Math.ceil(world.player.hp),1100);}
    const link=events.find(e=>e.type==='link');if(link)announce('组合进化 · '+link.kind,1800);
    uiClock+=elapsed;if(uiClock>=.11){if(redraw)updateHUD();else if(labHold)syncLab();uiClock=0;}
    $('first-hint').style.opacity=now<hintUntil?'1':'0';if(now>toastUntil)$('toast').classList.remove('show');
    if(world.phase!==lastPhase||((world.phase==='upgrade'||world.phase==='route')&&lastChoices!==world.choices)){lastPhase=world.phase;if(world.phase==='upgrade'||world.phase==='route')upgradePanel();else if((world.phase==='won'||world.phase==='lost')&&!resultHandled)resultPanel();}
  }
  function back() {
    if(screen==='game'&&!$('lab').hidden){toggleLab(false);return true;}
    if(modal==='settings'){if(screen==='game')pausePanel();else closeModal();return true;}
    if(modal==='levels'||modal==='gm'||modal==='collection'){closeModal();return true;}
    if(modal==='pause'||modal==='inventory'){continueBattle();return true;}
    if(modal==='result'){showHome();return true;}
    if(modal==='upgrade'||modal==='route'){pausePanel();paused=true;return true;}
    if(screen==='game'){pause();return true;}
    return false;
  }
  function fail(error) { console.error(error);audioStop();$('boot-error').hidden=false;$('error-text').textContent='请返回游戏库后再打开。\n'+String(error&&error.message||error).slice(0,160); }
  try {
    if(!root.V2||!root.V2.World||!root.V2.Renderer||!root.V2.levels)throw Error('缺少游戏模块');
    count=root.V2.levels.count||root.V2.levels.campaignLength||18;
    save=readSave(root.localStorage,count);expedition=record(root.localStorage);renderer=new root.V2.Renderer(canvas);if(root.V2.Audio)sound=new root.V2.Audio();applySettings();
    initLab();
    $('run-launch').addEventListener('click',()=>start());$('gm-open').addEventListener('click',gmPanel);$('exit').addEventListener('click',()=>{root.location.href='virus2://home';});$('home-settings').addEventListener('click',()=>settingsPanel());$('choose-level').addEventListener('click',levelPanel);$('pause').addEventListener('click',()=>pause());$('skill').addEventListener('click',requestSkill);
    $('inventory-open').addEventListener('click',()=>inventoryPanel());$('unlock-label').addEventListener('click',collectionPanel);
    playfield.addEventListener('pointerdown',pointerDown);playfield.addEventListener('pointermove',pointerMove);playfield.addEventListener('pointerup',pointerUp);playfield.addEventListener('pointercancel',pointerUp);playfield.addEventListener('lostpointercapture',pointerUp);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)pause('background');last=0;});root.addEventListener('blur',()=>pause('background'));root.addEventListener('resize',resize);
    document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(back())e.preventDefault();return;}if(e.target.closest?.('#lab'))return;if(screen!=='game'||modal||paused)return;if(e.key===' '){e.preventDefault();requestSkill();return;}if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','w','a','s','d'].includes(e.key)){e.preventDefault();held.add(e.key);}});document.addEventListener('keyup',e=>held.delete(e.key));
    document.addEventListener('keydown',e=>{if(e.key!=='Tab'||!modal)return;const buttons=[...$('panel').querySelectorAll('button:not(:disabled), input:not(:disabled)')];if(!buttons.length)return;const i=buttons.indexOf(document.activeElement);if(e.shiftKey&&i<=0){e.preventDefault();buttons[buttons.length-1].focus();}else if(!e.shiftKey&&i===buttons.length-1){e.preventDefault();buttons[0].focus();}});
    root.V2App={back,pause:()=>pause('background'),resume:()=>{last=0;resize();},state:()=>({screen,modal,paused,level:world&&world.level,phase:world&&world.phase,mode:currentConfig&&currentConfig.mode}),getWorld:()=>world};
    root.addEventListener('pagehide',()=>{pause('background');audioStop();});$('reload').addEventListener('click',()=>root.location.reload());showHome();raf=root.requestAnimationFrame(frame);
  }catch(error){fail(error);}
})(typeof window!=='undefined'?window:globalThis);
