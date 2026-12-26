/* 消灭病毒2: independent offline shell. No legacy gameplay or save data is read. */
(function (root) {
  'use strict';
  const SAVE_KEY = 'bettergame.virus2.v1';
  const RUN_KEY = 'bettergame.virus2.expedition.v1';
  function record(storage) {
    let x; try { x=JSON.parse(storage.getItem(RUN_KEY))||{}; } catch (_) { x={}; }
    return {best:Math.floor(clamp(x.best,0,1e12)),runs:Math.floor(clamp(x.runs,0,1e9))};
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
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));
  function cleanSave(value, count = 18) {
    const x = value && typeof value === 'object' ? value : {};
    const unlocked=Math.floor(clamp(x.unlocked || 1,1,count));
    return { version: 1, unlocked,
      selected: Math.floor(clamp(x.selected || 1, 1, unlocked)),
      best: Math.floor(clamp(x.best, 0, 1e12)),
      sound: x.sound !== false, music: x.music !== false, haptics: x.haptics !== false, reducedMotion: !!x.reducedMotion, tutorialSeen: !!x.tutorialSeen, loadout: ['ricochet','orbit','implosion'].includes(x.loadout)?x.loadout:'ricochet' };
  }
  function readSave(storage, count) { try { return cleanSave(JSON.parse(storage.getItem(SAVE_KEY)), count); } catch (_) { return cleanSave(null, count); } }
  function saveState(storage, state) { try { storage.setItem(SAVE_KEY, JSON.stringify(state)); return true; } catch (_) { return false; } }
  function fitRect(width, height) { const scale = Math.max(.01, Math.min(width / 480, height / 800)); return { width: 480 * scale, height: 800 * scale, scale }; }
  function moveTarget(start, dx, dy, scale) { return { x: clamp(start.x + dx / scale, 18, 462), y: clamp(start.y + dy / scale, 90, 774) }; }
  function format(n) { n = Math.max(0, Number(n) || 0); if (n < 1000) return String(Math.floor(n)); const u=['k','M','B','T']; let i=-1; do { n/=1000;i++; } while(n>=1000&&i<u.length-1); return (n>=100?n.toFixed(0):n.toFixed(1)).replace(/\.0$/,'')+u[i]; }
  const helpers = { cleanSave, readSave, saveState, fitRect, moveTarget, format, SAVE_KEY, STEP, RUN_KEY, seedValue, record };
  if (typeof module !== 'undefined' && module.exports) module.exports = helpers;
  root.V2ShellHelpers = helpers;
  if (!root.document) return;

  const $ = id => document.getElementById(id);
  let world = null, renderer = null, sound = null, save, count=18;
  let screen='home', modal=null, paused=false, last=0, accumulator=0, raf=0, resultHandled=false;
  let pointer=null, target=null, skillPending=false, choicePending=null, toastUntil=0, hintUntil=0, uiClock=0;
  let lastHealth='', lastPhase='', focusBeforeModal=null;
  let expedition=null, lastGm=null, currentConfig=null;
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
  function showHome() {
    closeModal(); releaseInput(); audioStop(); paused=false;screen='home';world=null;currentConfig=null;
    $('home').hidden=false;$('game').hidden=true;
    $('best').textContent=expedition.runs?format(expedition.best):'—';
    renderLoadouts();$('run-launch').focus({preventScroll:true});
  }
  function renderLoadouts() {
    const descriptions={ricochet:'飞梭追击，连锁折射',orbit:'刃环护身，靠近斩杀',implosion:'聚拢目标，蓄力引爆'};
    $('loadouts').replaceChildren();
    for(const [id,name] of Object.entries(WEAPONS)){const b=action(name,()=>{save.loadout=id;persist();renderLoadouts();},'loadout-chip'+(save.loadout===id?' selected':''));b.setAttribute('aria-pressed',String(save.loadout===id));$('loadouts').append(b);}
    $('loadout-hint').textContent=descriptions[save.loadout];
  }
  function start(options={mode:'run'}) {
    unlockAudio();closeModal();releaseInput();audioStop();
    const mode=options.mode||'run', seed=options.seed||freshSeed();
    currentConfig={...options,mode,seed};
    if(mode==='classic'){
      save.selected=Math.floor(clamp(options.level||save.selected,1,save.unlocked));
      persist();world=new root.V2.World(save.selected,seed);
    }else{
      world=new root.V2.World(1,seed,mode==='gm'?{...options,mode}:{mode});
    }
    world.player.weapon=save.loadout;$('build-label').textContent='副武器';
    screen='game';paused=false;resultHandled=false;lastPhase='';accumulator=0;last=0;uiClock=0;lastHealth='';
    $('home').hidden=true;$('game').hidden=false;
    hintUntil=save.tutorialSeen?0:performance.now()+4000;
    if(mode!=='gm' && !save.tutorialSeen){save.tutorialSeen=true;persist();}
    $('first-hint').style.opacity=hintUntil?'1':'0';
    updateHUD();resize();
    announce(mode==='classic'?'第 '+world.level+' 关 · '+root.V2.levels.get(world.level).name:
      mode==='gm'?'GM 沙盒 · 不计纪录':'远征开始 · 拖动飞行，自动射击',1800);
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
    modal=kind;releaseInput();focusBeforeModal=document.activeElement;$('panel').replaceChildren();
    const heading=element('h2',title);heading.id='panel-title';$('panel').append(heading);
    if(subtitle)$('panel').append(element('p',subtitle,'panel-subtitle'));
    $('overlay').hidden=false;
    return $('panel');
  }
  function pause(reason) {
    if(screen!=='game'||!world||['won','lost'].includes(world.phase))return;
    paused=true;releaseInput();audioStop();
    if(world.phase==='upgrade'||world.phase==='route')return;
    pausePanel(reason);
  }
  function buildData(){
    return root.V2.weapons&&root.V2.weapons.info?root.V2.weapons.info(world):{};
  }
  function appendBuild(p,showNext=true){
    if(!world||!currentConfig||currentConfig.mode==='classic')return;
    const v=buildData(), box=element('div',null,'build-note');
    box.append(element('small','当前构筑'),element('b',v.buildName||WEAPONS[world.player.weapon]));
    if(Array.isArray(v.bonuses)&&v.bonuses.length)box.append(element('p',v.bonuses.join(' · ')));
    if(showNext&&Array.isArray(v.recipes)&&v.recipes.length)box.append(element('p','下一步：'+v.recipes[0],'recipe-hint'));
    p.append(box);
  }
  function pausePanel(reason) {
    const gm=currentConfig.mode==='gm';
    const p=panel('pause',gm?'GM 沙盒已暂停':'战场已暂停',gm?configTag()+' · 种子 '+world.initialSeed:reason==='background'?'切回游戏后，点继续战斗。':'松手休息，敌潮会等你。');
    appendBuild(p);if(currentConfig.mode!=='classic')p.append(element('p','防线：普通孢子可放过，威胁敌人漏过才扣次数。','recap'));
    const buttons=element('div',null,'panel-actions');
    buttons.append(action('继续战斗',()=>{closeModal();paused=false;last=0;accumulator=0;unlockAudio();},'primary'),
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
    p.append(grid,action('返回',closeModal,'quiet'));grid.querySelector('button').focus();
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
    row.append(lb,protect);p.append(row,element('p','生命和漏网不触发失败，仍统计漏网。','gm-small'));
    const seedRow=element('div',null,'gm-seed'),seed=element('input'),seedLabel=element('label','对照种子（可选）');seed.id='gm-seed';seed.type='text';seed.inputMode='numeric';seed.maxLength=10;seed.autocomplete='off';seed.placeholder='留空则随机';seed.value=draft.seed;seedLabel.htmlFor=seed.id;seedRow.append(seedLabel,seed);p.append(seedRow);
    const guide=element('details',null,'gm-guide');guide.append(element('summary','玩法与组合速查'));
    guide.append(element('p','拖动躲弹，自动开火；命中和擦弹给副武器充能。普通小孢子可放过，威胁敌人漏过才扣防线。两次分岔分别在第 2、4 波后。'));
    const list=(root.V2.weapons.guide?root.V2.weapons.guide():[]);
    for(const g of list)guide.append(element('p',g.parts.join(' + ')+' → '+g.name+'：'+g.effect));
    p.append(guide);
    const err=element('p','','gm-error');err.setAttribute('role','status');p.append(err);
    const launch=action('开始沙盒测试',()=>{const n=seedValue(seed.value);if(Number.isNaN(n)){err.textContent='种子请填 1 到 2147483647 的整数，或留空随机。';seed.focus();return;}
      lastGm={...draft,seed:seed.value.trim()};start({mode:'gm',density:draft.density,pressure:draft.pressure,startWave:draft.startWave,invulnerable:draft.invulnerable,seed:n||freshSeed()});},'primary');
    launch.id='gm-launch';const reset=action('恢复默认',()=>{for(const k in inputs)inputs[k](GM_DEFAULTS[k]);draft.invulnerable=protect.checked=false;seed.value='';err.textContent='已恢复标准密度和节奏。';},'quiet');reset.id='gm-reset';
    const foot=element('div',null,'gm-actions');foot.append(reset,action('返回',closeModal,'quiet'),launch);p.append(foot);p.scrollTop=0;tag.tabIndex=-1;tag.focus({preventScroll:true});
  }
  function upgradePanel() {
    const isRoute=world.phase==='route',classic=currentConfig.mode==='classic';
    const p=panel(isRoute?'route':'upgrade',isRoute?'下一波，走哪条路？':classic?'选择一种进化':'给这局选一张强化',isRoute?'路线只影响接下来的一波。看清条件，再决定是否冒险。':'已清除第 '+world.wave+' 波。强化立即生效，本局结束后重置。');
    const info=buildData();
    if(!classic)p.prepend(element('div',(isRoute?'路线分岔':'局内构筑')+' / '+world.wave+' OF '+world.waveCount,'kicker'));
    if(!classic&&!isRoute)p.append(element('div','现有：'+(info.buildName||WEAPONS[world.player.weapon]),'choice-context'));
    world.choices.forEach((c,i)=>{const b=action('',()=>{if(world.phase!==(isRoute?'route':'upgrade')||choicePending!==null)return;choicePending=i;paused=false;closeModal();unlockAudio();},isRoute?'choice route-choice':'choice');
      const head=element('div',null,'choice-title');head.append(element('strong',c.title));if(c.tag)head.append(element('small',c.tag));b.append(head,element('span',c.desc));if(c.synergy)b.append(element('em',c.synergy));p.append(b);});
    if(!world.choices.length){p.append(element('p','正在准备选项…','panel-subtitle'));}
    const first=p.querySelector('button');if(first)first.focus({preventScroll:true});
  }
  function resultPanel() {
    resultHandled=true;releaseInput();const won=world.phase==='won', classic=currentConfig.mode==='classic', gm=currentConfig.mode==='gm';
    if(classic){
      save.best=Math.max(save.best,Math.floor(world.score||0));if(won)save.unlocked=Math.min(count,Math.max(save.unlocked,world.level+1));persist();
    }else if(!gm){
      expedition.runs++;expedition.best=Math.max(expedition.best,Math.floor(world.score||0));
      try{root.localStorage.setItem(RUN_KEY,JSON.stringify(expedition));}catch(_){}
    }
    const r=!classic&&world.getRunSummary?world.getRunSummary():{},cause=world.maxLeaks!=null&&world.leaks>=world.maxLeaks?'威胁目标穿过了防线。':'飞船生命耗尽。';
    const p=panel('result',gm?'沙盒测试结束':classic?(won?'关卡清除':'挑战结束'):(won?'裂隙已封闭':'远征结束'),gm?'本局不计纪录。'+configTag():won?(classic&&world.level<count?'下一关已解锁。':'你守住了最后一道防线。'):cause);
    const score=element('div',format(world.score),'result-score');score.append(element('small',gm?'测试得分':'本局得分'));p.append(score);
    const meta=element('div',null,'result-meta');meta.append(element('span','最高连击 '+(world.bestCombo||0)),element('span',classic?'第 '+world.level+' 关':'抵达 '+world.wave+'/'+world.waveCount+' 波'));if(Number.isFinite(r.kills))meta.append(element('span','击破 '+r.kills));p.append(meta);
    if(!classic){appendBuild(p,false);if(r.route)p.append(element('p','路线：'+(Array.isArray(r.route)?r.route.join(' → '):r.route),'recap'));
      if(r.tease)p.append(element('p',r.tease,'recipe-hint'));if(gm)p.append(element('p','本局种子 '+currentConfig.seed,'gm-small'));}
    const buttons=element('div',null,'panel-actions');
    if(gm)buttons.append(action('同种子再试',()=>restart(true),'primary'),action('调整 GM 参数',()=>{showHome();gmPanel();}));
    else if(classic&&won&&world.level<count)buttons.append(action('下一关 ↗',()=>start({mode:'classic',level:world.level+1}),'primary'));
    else buttons.append(action(classic?'再战一次':'新种子，再来一局',()=>restart(),'primary'));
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
    const healthKey=[player.hp,player.maxHp,player.shield].join(':');
    if(healthKey!==lastHealth){lastHealth=healthKey;$('health').replaceChildren();for(let i=0;i<Math.min(6,player.maxHp);i++)$('health').append(element('i',null,i<player.hp?'live':''));if(player.shield>0)$('health').append(element('i',null,'shield'));$('health').setAttribute('aria-label','生命 '+player.hp+'/'+player.maxHp+'，护盾 '+player.shield);}
    const energy=clamp(player.energy/(player.maxEnergy||100)*100,0,100),ready=energy>=99.9;
    $('weapon-label').textContent=WEAPONS[player.weapon]||'基础火力';$('energy-label').textContent=Math.floor(energy)+'%';$('skill-fill').style.width=energy+'%';$('skill').classList.toggle('ready',ready);$('skill-label').textContent=ready?'释放':'充能';$('skill-hint').textContent=ready?'点按释放，清出空间':'命中与擦弹充能';$('skill').setAttribute('aria-label',(WEAPONS[player.weapon]||'副武器')+'，'+(ready?'可以释放':'充能'+Math.floor(energy)+'%'));
  }
  function requestSkill() { if(!world||paused||modal||world.phase!=='playing')return;unlockAudio();if(world.player.energy>=world.player.maxEnergy)skillPending=true;else announce('还在充能，继续命中与擦弹',1100); }
  function pointerDown(e){if(screen!=='game'||paused||modal||!world||world.phase!=='playing'||pointer!==null)return;e.preventDefault();unlockAudio();pointer={id:e.pointerId,x:e.clientX,y:e.clientY,start:{x:world.player.x,y:world.player.y}};target={...pointer.start};try{canvas.setPointerCapture(e.pointerId);}catch(_){}hintUntil=0;}
  function pointerMove(e){if(!pointer||pointer.id!==e.pointerId)return;e.preventDefault();const r=canvas.getBoundingClientRect();target=moveTarget(pointer.start,e.clientX-pointer.x,e.clientY-pointer.y,r.width/480);}
  function pointerUp(e){if(pointer&&pointer.id===e.pointerId){pointer=null;target=null;}}
  function frame(now) {
    raf=root.requestAnimationFrame(frame);const elapsed=last?Math.min((now-last)/1000,.1):0;last=now;
    if(!world||screen!=='game')return;
    if(!paused){
      accumulator+=elapsed;let steps=0;
      while(accumulator>=STEP&&steps++<12){
        if(held.size&&!pointer){const dx=(held.has('ArrowRight')||held.has('d')?1:0)-(held.has('ArrowLeft')||held.has('a')?1:0),dy=(held.has('ArrowDown')||held.has('s')?1:0)-(held.has('ArrowUp')||held.has('w')?1:0);target={x:clamp(world.player.x+dx*340*STEP,18,462),y:clamp(world.player.y+dy*340*STEP,90,774)};}
        world.update(STEP,{x:target?target.x:world.player.x,y:target?target.y:world.player.y,active:!!target,skill:skillPending,choice:choicePending});skillPending=false;choicePending=null;accumulator-=STEP;
      }
    }else accumulator=0;
    const events=Array.isArray(world.events)?world.events.slice():[];
    renderer.frame(world,paused?0:elapsed,events,{reducedMotion:save.reducedMotion});
    if(sound&&!paused)sound.consume(events,world);
    if(Array.isArray(world.events))world.events.splice(0,events.length);
    for(const e of events){if(e.type==='evolution'&&currentConfig.mode!=='classic'){
      $('build-label').textContent='已进化 · '+buildData().buildName;
      announce('进化完成 · '+e.kind,1650);
    }if(e.type==='wave-start' && currentConfig.mode==='classic')announce('第 '+world.wave+' 波',1100);if(e.type==='route-reward')announce(e.kind||'路线奖励到账',1800);if(e.type==='player-hit')announce('稳住，还有 '+world.player.hp+' 格生命',1100);}
    uiClock+=elapsed;if(uiClock>=.07){updateHUD();uiClock=0;}
    $('first-hint').style.opacity=now<hintUntil?'1':'0';if(now>toastUntil)$('toast').classList.remove('show');
    if(world.phase!==lastPhase){lastPhase=world.phase;if(world.phase==='upgrade'||world.phase==='route')upgradePanel();else if((world.phase==='won'||world.phase==='lost')&&!resultHandled)resultPanel();}
  }
  function back() {
    if(modal==='settings'){if(screen==='game')pausePanel();else closeModal();return true;}
    if(modal==='levels'||modal==='gm'){closeModal();return true;}
    if(modal==='pause'){closeModal();paused=false;last=0;unlockAudio();return true;}
    if(modal==='result'){showHome();return true;}
    if(modal==='upgrade'||modal==='route'){return true;}
    if(screen==='game'){pause();return true;}
    return false;
  }
  function fail(error) { console.error(error);audioStop();$('boot-error').hidden=false;$('error-text').textContent='请返回游戏库后再打开。\n'+String(error&&error.message||error).slice(0,160); }
  try {
    if(!root.V2||!root.V2.World||!root.V2.Renderer||!root.V2.levels)throw Error('缺少游戏模块');
    count=root.V2.levels.count||root.V2.levels.campaignLength||18;
    save=readSave(root.localStorage,count);expedition=record(root.localStorage);renderer=new root.V2.Renderer(canvas);if(root.V2.Audio)sound=new root.V2.Audio();applySettings();
    $('run-launch').addEventListener('click',()=>start());$('gm-open').addEventListener('click',gmPanel);$('exit').addEventListener('click',()=>{root.location.href='virus2://home';});$('home-settings').addEventListener('click',()=>settingsPanel());$('choose-level').addEventListener('click',levelPanel);$('pause').addEventListener('click',()=>pause());$('skill').addEventListener('click',requestSkill);
    canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',pointerUp);canvas.addEventListener('lostpointercapture',pointerUp);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)pause('background');last=0;});root.addEventListener('blur',()=>pause('background'));root.addEventListener('resize',resize);
    document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(back())e.preventDefault();return;}if(screen!=='game'||modal||paused)return;if(e.key===' '){e.preventDefault();requestSkill();return;}if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','w','a','s','d'].includes(e.key)){e.preventDefault();held.add(e.key);}});document.addEventListener('keyup',e=>held.delete(e.key));
    document.addEventListener('keydown',e=>{if(e.key!=='Tab'||!modal)return;const buttons=[...$('panel').querySelectorAll('button:not(:disabled), input:not(:disabled)')];if(!buttons.length)return;const i=buttons.indexOf(document.activeElement);if(e.shiftKey&&i<=0){e.preventDefault();buttons[buttons.length-1].focus();}else if(!e.shiftKey&&i===buttons.length-1){e.preventDefault();buttons[0].focus();}});
    root.V2App={back,pause:()=>pause('background'),resume:()=>{last=0;resize();},state:()=>({screen,modal,paused,level:world&&world.level,phase:world&&world.phase,mode:currentConfig&&currentConfig.mode}),getWorld:()=>world};
    root.addEventListener('pagehide',()=>{pause('background');audioStop();});$('reload').addEventListener('click',()=>root.location.reload());showHome();raf=root.requestAnimationFrame(frame);
  }catch(error){fail(error);}
})(typeof window!=='undefined'?window:globalThis);
