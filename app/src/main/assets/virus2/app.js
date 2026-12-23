/* 消灭病毒2: independent offline shell. No legacy gameplay or save data is read. */
(function (root) {
  'use strict';
  const SAVE_KEY = 'bettergame.virus2.v1';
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
  const helpers = { cleanSave, readSave, saveState, fitRect, moveTarget, format, SAVE_KEY, STEP };
  if (typeof module !== 'undefined' && module.exports) module.exports = helpers;
  root.V2ShellHelpers = helpers;
  if (!root.document) return;

  const $ = id => document.getElementById(id);
  let world = null, renderer = null, sound = null, save, count=18;
  let screen='home', modal=null, paused=false, last=0, accumulator=0, raf=0, resultHandled=false;
  let pointer=null, target=null, skillPending=false, choicePending=null, toastUntil=0, hintUntil=0, uiClock=0;
  let lastHealth='', lastPhase='', focusBeforeModal=null;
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
    closeModal(); releaseInput(); audioStop(); paused=false;screen='home';world=null;
    $('home').hidden=false;$('game').hidden=true;
    $('best').textContent=format(save.best);
    $('launch-title').textContent='第 '+save.selected+' 关';
    $('launch-name').textContent=root.V2.levels.get(save.selected).name;
    renderLoadouts();$('start').focus({preventScroll:true});
  }
  function renderLoadouts() {
    const descriptions={ricochet:'飞梭追击，连锁折射',orbit:'刃环护身，靠近斩杀',implosion:'聚拢目标，蓄力引爆'};
    $('loadouts').replaceChildren();
    for(const [id,name] of Object.entries(WEAPONS)){const b=action(name,()=>{save.loadout=id;persist();renderLoadouts();},'loadout-chip'+(save.loadout===id?' selected':''));b.setAttribute('aria-pressed',String(save.loadout===id));$('loadouts').append(b);}
    $('loadout-hint').textContent=descriptions[save.loadout];
  }
  function start(level=save.selected) {
    unlockAudio(); closeModal(); releaseInput();save.selected=Math.floor(clamp(level,1,save.unlocked));persist();
    audioStop();world=new root.V2.World(save.selected,Math.floor(Date.now()%2147483647));world.player.weapon=save.loadout;
    screen='game';paused=false;resultHandled=false;lastPhase='';accumulator=0;last=0;uiClock=0;lastHealth='';
    $('home').hidden=true;$('game').hidden=false;
    hintUntil=save.tutorialSeen?0:performance.now()+4000;save.tutorialSeen=true;persist();$('first-hint').style.opacity=hintUntil?'1':'0';
    resize(); updateHUD(); announce('第 '+world.level+' 关 · '+root.V2.levels.get(world.level).name,1900);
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
    if(world.phase==='upgrade') return;
    pausePanel(reason);
  }
  function pausePanel(reason) {
    const p=panel('pause','休息一下',reason==='background'?'已暂停，回来后继续。':'战场已暂停，不会丢失这一局。');
    const buttons=element('div',null,'panel-actions');
    buttons.append(action('继续战斗',()=>{closeModal();paused=false;last=0;accumulator=0;unlockAudio();},'primary'),action('重新挑战',()=>start()),action('声音与反馈',()=>settingsPanel('pause')),action('返回选关',showHome,'quiet'));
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
    const p=panel('levels','选择战场','逐关解锁，不需要购买升级。'),grid=element('div',null,'level-grid');
    for(let n=1;n<=count;n++){
      const b=action(n<=save.unlocked?String(n):'·',()=>{save.selected=n;persist();showHome();},'level-cell'+(n===save.selected?' selected':'')+(n>save.unlocked?' locked':''));
      b.disabled=n>save.unlocked;b.setAttribute('aria-label','第'+n+'关'+(b.disabled?'，未解锁':'，'+root.V2.levels.get(n).name));grid.append(b);
    }
    p.append(grid,action('返回',closeModal,'quiet'));
  }
  function upgradePanel() {
    const p=panel('upgrade','选择一种进化','这一波结束了。下一波，换个打法。');
    world.choices.forEach((c,i)=>{const b=action('',()=>{choicePending=i;paused=false;closeModal();unlockAudio();},'choice');b.append(element('strong',c.title),element('span',c.desc));p.append(b);});
    if(!world.choices.length){p.append(element('p','正在准备进化选项…','panel-subtitle'));}
    const first=p.querySelector('button');if(first)first.focus();
  }
  function resultPanel() {
    resultHandled=true;releaseInput();
    const won=world.phase==='won';save.best=Math.max(save.best,Math.floor(world.score||0));
    if(won)save.unlocked=Math.min(count,Math.max(save.unlocked,world.level+1));persist();
    const p=panel('result',won?'清除完成':'再来一局',won?(world.level>=count?'全部战场已清除。试试不同的副武器组合。':'下一片战场已解锁。'):(world.maxLeaks!=null&&world.leaks>=world.maxLeaks?'漏网过多，防线被突破。优先清除靠近底部的敌人。':'保持移动，优先解决护盾与治疗敌人。'));
    const score=element('div',format(world.score),'result-score');score.append(element('small','本局得分'));p.append(score);
    const meta=element('div',null,'result-meta');meta.append(element('span','最高连击 '+(world.bestCombo||0)),element('span','第 '+world.level+' 关'));p.append(meta);
    const buttons=element('div',null,'panel-actions');
    if(won&&world.level<count)buttons.append(action('下一关 ↗',()=>start(world.level+1),'primary'));
    else buttons.append(action('再战一次',()=>start(),'primary'));
    buttons.append(action('返回选关',showHome,'secondary'));p.append(buttons);buttons.firstElementChild.focus();
  }
  function updateHUD() {
    if(!world)return;
    const player=world.player;
    $('stage-label').textContent=String(world.level).padStart(2,'0');$('stage-name').textContent=root.V2.levels.get(world.level).name;
    $('wave-label').textContent='波次 '+world.wave+'/'+world.waveCount;
    $('score').textContent=format(world.score)+' 分';$('combo').textContent=world.combo>=2?world.combo+' 连击':'';
    $('enemy-count').textContent=world.maxLeaks!=null?'漏网 '+(world.leaks||0)+'/'+world.maxLeaks:(world.enemies.length?'剩余 '+world.enemies.length:'');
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
    for(const e of events){if(e.type==='wave-start')announce('第 '+world.wave+' 波',1300);if(e.type==='player-hit')announce('稳住，还有 '+world.player.hp+' 格生命',1100);}
    uiClock+=elapsed;if(uiClock>=.07){updateHUD();uiClock=0;}
    $('first-hint').style.opacity=now<hintUntil?'1':'0';if(now>toastUntil)$('toast').classList.remove('show');
    if(world.phase!==lastPhase){lastPhase=world.phase;if(world.phase==='upgrade')upgradePanel();else if((world.phase==='won'||world.phase==='lost')&&!resultHandled)resultPanel();}
  }
  function back() {
    if(modal==='settings'){if(screen==='game')pausePanel();else closeModal();return true;}
    if(modal==='levels'){closeModal();return true;}
    if(modal==='pause'){closeModal();paused=false;last=0;unlockAudio();return true;}
    if(modal==='result'){showHome();return true;}
    if(modal==='upgrade'){return true;}
    if(screen==='game'){pause();return true;}
    return false;
  }
  function fail(error) { console.error(error);audioStop();$('boot-error').hidden=false;$('error-text').textContent='请返回游戏库后再打开。\n'+String(error&&error.message||error).slice(0,160); }
  try {
    if(!root.V2||!root.V2.World||!root.V2.Renderer||!root.V2.levels)throw Error('缺少游戏模块');
    count=root.V2.levels.count||root.V2.levels.campaignLength||18;
    save=readSave(root.localStorage,count);renderer=new root.V2.Renderer(canvas);if(root.V2.Audio)sound=new root.V2.Audio();applySettings();
    $('start').addEventListener('click',()=>start());$('exit').addEventListener('click',()=>{root.location.href='virus2://home';});$('home-settings').addEventListener('click',()=>settingsPanel());$('choose-level').addEventListener('click',levelPanel);$('pause').addEventListener('click',()=>pause());$('skill').addEventListener('click',requestSkill);
    canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',pointerUp);canvas.addEventListener('lostpointercapture',pointerUp);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)pause('background');last=0;});root.addEventListener('blur',()=>pause('background'));root.addEventListener('resize',resize);
    document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(back())e.preventDefault();return;}if(e.key===' '){e.preventDefault();requestSkill();return;}if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','w','a','s','d'].includes(e.key)){e.preventDefault();held.add(e.key);}});document.addEventListener('keyup',e=>held.delete(e.key));
    document.addEventListener('keydown',e=>{if(e.key!=='Tab'||!modal)return;const buttons=[...$('panel').querySelectorAll('button:not(:disabled)')];if(!buttons.length)return;const i=buttons.indexOf(document.activeElement);if(e.shiftKey&&i<=0){e.preventDefault();buttons[buttons.length-1].focus();}else if(!e.shiftKey&&i===buttons.length-1){e.preventDefault();buttons[0].focus();}});
    root.V2App={back,pause:()=>pause('background'),resume:()=>{last=0;resize();},state:()=>({screen,modal,paused,level:world&&world.level,phase:world&&world.phase}),getWorld:()=>world};
    root.addEventListener('pagehide',()=>{pause('background');persist();audioStop();});$('reload').addEventListener('click',()=>root.location.reload());showHome();raf=root.requestAnimationFrame(frame);
  }catch(error){fail(error);}
})(typeof window!=='undefined'?window:globalThis);
