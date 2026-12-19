/* Pulse, field edition. All combat decisions are owned by engine.js. */
(function(){
'use strict';
const E=Pulse, X=Encounters, cards=E.CARDS, spirits=X.GUARDS, KEY='better.pulse.v1';
const app=document.querySelector('#app'), notice=document.querySelector('#notice');
const $=s=>app.querySelector(s);
let team, readable=true, warned=false, sound=true;
try {
  const raw=localStorage.getItem(KEY);
  if(raw) {
    team=E.restore(raw);
    if(!team){
      localStorage.setItem(KEY+'.corrupt',raw);
      team=E.restore(localStorage.getItem(KEY+'.last'));
      warned=true;
    }
  }
  sound=localStorage.getItem(KEY+'.audio')!=='0';
}catch(_){readable=false;}
if(!team)team=E.create();
window.PulseAudio?.configure(sound);
// An explicitly picked reserve can be deployed with one tap on the destination.
const DEPLOY_RESERVE=-2;
let selected=team.team[0], stage=Math.min(team.cleared+1,E.MAX_STAGE), tab=0, slot=-1;
let combat=null, toastTimer, ctx, drag=null, blockClick=0;
const paths={
  map:'M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2z M9 3v15M15 6v15',
  team:'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M5 21a7 7 0 0 1 14 0 M5 6a3 3 0 0 0 0 6M2 18q0-4 4-4M19 6a3 3 0 0 1 0 6M22 18q0-4-4-4',
  draw:'M12 1Q13 11 22 12Q13 13 12 23Q11 13 2 12Q11 11 12 1M19 3v4m-2-2h4',
  book:'M12 6Q7 2 2 5v15q5-3 10 1 5-4 10-1V5q-5-3-10 1v15',
  back:'M15 4l-8 8 8 8',
  next:'M9 4l8 8-8 8',
  cross:'M5 5l14 14M19 5L5 19',
  blade:'M4 20l5-5m-4-2 6 6M8 13 17 3h5v5L11 16M4 4l4 1 3 3m4 8 5 4m-1-7-6 6',
  target:'M12 1v5M1 12h5m6 6v5m6-11h5M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16M12 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4',
  crown:'M4 17 2 6l6 5 4-8 4 8 6-5-2 11zM5 21h14',
  check:'M4 13l5 5L20 6', pause:'M8 4v16M16 4v16', play:'M6 4l13 8L6 20Z', skip:'M4 5l11 7-11 7ZM19 5v14',
  music:'M3 9h5l5-5v16l-5-5H3ZM17 8q4 4 0 8M20 5q6 7 0 14',
  mute:'M3 9h5l5-5v16l-5-5H3ZM17 10l5 5m0-5-5 5',
  lock:'M5 11h14v10H5ZM8 11V7a4 4 0 0 1 8 0v4',
  swap:'M3 8h18l-5-5M21 16H3l5 5', down:'M4 9l8 8 8-8',
  bolt:'M14 2 4 14h7l-1 8 10-13h-7Z', up:'M4 12l8-8 8 8M12 4v17',
  star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
  shield:'M12 2l8 3v6q0 6-8 11-8-5-8-11V5Z',heart:'M12 21C-7 8 6-2 12 7c6-9 19 1 0 14Z',
  info:'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 11v6M12 7v.1'
};
const icon=(k,size=18)=>'<svg class="ico" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
const btn=(action,text,cl='',disabled=false,title='')=>'<button data-a="'+action+'" class="'+cl+'"'+(disabled?' disabled':'')+(title?' aria-label="'+title+'"':'')+'>'+text+'</button>';
const row=(...ss)=>'<div class="row">'+ss.join('')+'</div>';
const pair=(...ss)=>'<div class="pair">'+ss.join('')+'</div>';
const pad=n=>String(n).padStart(2,'0');
const gems=n=>'<i class="gem"></i>'+n;
const coins=n=>'<i class="coin"></i>'+n;
const stars=n=>'<span class="stars">'+'★'.repeat(n)+'</span>';
const medal=n=>Array.isArray(team.medals)&&team.medals.includes(n);
const fmt=n=>n>99999?(n/10000).toFixed(1)+'万':n;
const spirit=(id,cl='')=>'<i class="spirit s'+id+' '+cl+'" role="img" aria-label="'+spirits[id].name+'" style="--sx:'+(id%4*100/3)+'%;--sy:'+(Math.floor(id/4)*50)+'%"></i>';
const scene=n=>'<i class="scene" style="--pos:'+((n%2)*100)+'% '+(Math.floor(n/2)*50)+'%"></i>';
const item=(val,key)=>'<div><strong>'+val+'</strong><small>'+key+'</small></div>';
const graph=(name,n)=>'<div class="gauge"><span style="width:'+n+'%"></span></div><small>'+name+'</small>';
function save(){
  if(!readable)return;
  try{
    const old=localStorage.getItem(KEY);
    if(old&&E.restore(old))localStorage.setItem(KEY+'.last',old);
    localStorage.setItem(KEY,JSON.stringify(team));
  }catch(_){readable=false;toast('存储不可用，仅本次进度有效');}
}
function ding(kind='click'){
  if(!sound || document.hidden)return;
  if(window.PulseAudio){window.PulseAudio.play(kind);return;}
  try {
    const A=window.AudioContext||window.webkitAudioContext;
    if(!A)return;
    ctx=ctx||new A();
    if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    const seq=({click:[500],lift:[392,523,784],enter:[330,494,659],down:[294,247,147],
      fuse:[523,659,784,1047],deal:[440,659,880],guard:[400,800],hit:[138],life:[660,990]})[kind];
    const hit=kind==='hit';
    (seq||[432]).forEach((hz,i)=>{
      const t=ctx.currentTime+i*.079, osc=ctx.createOscillator(), gain=ctx.createGain();
      osc.type=hit?'triangle':'sine';
      osc.frequency.setValueAtTime(hz,t);osc.frequency.exponentialRampToValueAtTime(hit?43:hz*1.04,t+.07);
      gain.gain.setValueAtTime(.0001,t);
      gain.gain.exponentialRampToValueAtTime(hit?.055:.029,t+.009);
      gain.gain.exponentialRampToValueAtTime(.0001,t+(hit||kind==='click'?.09:.23));
      osc.connect(gain);gain.connect(ctx.destination);osc.start(t);osc.stop(t+.25);
    });
  }catch(_){}
}
function toast(msg){
  clearTimeout(toastTimer);notice.textContent=msg;
  toastTimer=setTimeout(()=>notice.textContent='',1750);
}
function modal(html,cl=''){
  $('.overlay')?.remove();
  app.insertAdjacentHTML('beforeend','<div class="overlay '+cl+'"><section role="dialog" aria-modal="true" class="sheet">'+html+'</section></div>');
}
function head(text){
  return pair('<h2>'+text+'</h2>',btn('dismiss',icon('cross'),'iconbutton',false,'关闭'));
}
function tile(id,action='card',pin='',sel=false,compact=false){
  const c=team.cards[id], data=cards[id], owned=c.level>0;
  const ready=c.copies>=c.stars&&c.stars<E.MAX_STARS;
  return '<button data-a="'+action+':'+id+'" data-id="'+id+'" class="card '+(owned?'':'locked ')+(sel?'chosen ':'')+(compact?'tiny':'')+'" style="--c:'+spirits[id].color+'">'+
    '<div class="portrait">'+spirit(id)+(pin?'<span class="pin">'+pin+'</span>':'')+
    (owned?stars(c.stars):icon('lock'))+'</div>'+
    '<div class="cardmeta"><em class="'+(data.name.length>4?'long':'')+'">'+data.name+'</em>'+
    '<small>'+(owned?'Lv.'+c.level+' ':'')+data.role+'</small></div>'+(ready?'<i class="flag"></i>':'')+'</button>';
}
function deck(){
  return '<div class="deck">'+team.team.map((id,i)=>tile(id,'slot',i<2?'前':'后',slot===i,true)).join('')+'</div>';
}
function infoCard(id,enemy){
  const c=team.cards[id],d=cards[id],s=enemy||E.player(team,id);
  return '<div class="profile" style="--c:'+spirits[id].color+'"><div class="bigpic">'+spirit(id)+(enemy?'':c.level?stars(c.stars):'')+'</div><div>'+
    '<h2>'+d.name+' <small>'+d.role+'</small></h2>'+
    '<div class="stats">'+(enemy?(enemy.leader?'首领':'敌方'):c.level?'Lv.'+c.level:'未获得')+'　'+icon('heart',13)+s.max+'　'+icon('blade',13)+s.atk+'</div>'+
    '<p><b>'+d.skill+'</b> · '+d.effect+'</p></div></div>';
}
function world(){
  const f=E.stageInfo(stage),ch=Math.floor((stage-1)/6),first=stage>team.cleared,loot=E.rewards(stage,first);
  // World map nodes are encounter selectors, not an unbounded wall of buttons.
  const rail=Array.from({length:6},(_,j)=>{
    const k=ch*6+j+1,locked=k>team.cleared+1;
    return btn('stage:'+k, (locked?icon('lock',15):k===stage?pad(k):medal(k)?icon('star',17):icon('check',16)),
       'node '+(stage===k?'current ':'')+(medal(k)?'won ':'')+(j===5?'boss':''),locked,'第'+k+'关');
  }).join('');
  const forecast=f.tactic?'<section class="recon">'+
    '<div><small>战前侦察 · '+f.tactic.alt+'</small><b>'+f.tactic.name+'</b></div>'+
    '<p>'+f.tactic.tip+'</p></section>':'';
  const rivals=f.enemies.map(u=>btn('enemy:'+u.id,spirit(u.id)+(u.leader?icon('crown',16):''),
    'enemy'+(u.leader?' boss':''),false,cards[u.id].name+' '+cards[u.id].role)).join('');
  return '<section class="world" style="--tone:'+spirits[f.enemies[0].id].color+'">'+scene(ch)+
    '<div class="skyhead">'+btn('map',icon('map',16)+' '+f.chapter+' '+icon('down',13),'mapbutton')+
    (team.draws===0?btn('nav:2',icon('draw',16)+' 首抽免费','freebutton'):'')+'</div>'+
    '<div class="worldbottom"><div class="titleblock"><small>'+(f.boss?'首领挑战':'第 '+pad(stage)+' 关')+'　/　'+pad(30)+'</small>'+
      '<h1>'+f.map.name+'</h1></div><div class="rivals">'+rivals+'</div></div>'+
    '<div class="rail">'+rail+'</div></section>'+
    '<section class="mission">'+pair('<div><p>'+f.map.rule+'</p><small class="'+(medal(stage)?'earned':'')+'">'+icon('star',14)+(medal(stage)?' 已获星章 · ':' 星章 · ')+f.map.challenge+'胜利</small></div>',btn('rule',icon('info',20),'iconbutton',false,'查看战场规则'))+'</section>'+forecast+
    '<section class="party">'+pair('<h3>出战阵容</h3>',btn('nav:1','调整队伍 '+icon('next',14),'link'))+deck()+'</section>'+
    '<section class="commandbar">'+pair('<h3>本关守护灵</h3>',btn('rule','战斗中点按释放 '+icon('next',14),'link'))+
    '<div class="guardset">'+f.options.map(id=>btn('guard:'+id,spirit(id)+'<b>'+spirits[id].skill+'</b>','preview')).join('')+'</div></section>'+
    '<div class="deploy">'+btn('start','<span>'+icon('blade',20)+' '+(first?'出战':'再战')+'第 '+stage+' 关</span><b>'+(first?'首通':'重打')+'　'+coins(loot.gold)+' '+gems(loot.cores)+'</b>','primary launch')+'</div>';
}
function map(){
  const byChapter=Array.from({length:5},(_,j)=>'<section class="chapter">'+scene(j)+
    '<h3>'+pad(j+1)+'　'+E.stageInfo(6*j+1).chapter+'</h3><div class="nodes">'+
    Array.from({length:6},(_,i)=>{
      const n=j*6+i+1;
      return btn('stage:'+n,(medal(n)?'★ ':n%6?'':'♛ ')+n,'node '+(n===stage?'current':'')+(medal(n)?' won':''),n>team.cleared+1);
    }).join('')+'</div></section>').join('');
  modal(head('远征地图 · '+team.cleared+'/30')+'<p>星章 '+(team.medals||[]).length+' / 30　重打可补齐挑战</p>'+byChapter,'mapview');
}
function detailGuard(id){
  const g=spirits[id];
  return '<div class="guardinfo">'+spirit(id)+'<div><h3 style="color:'+g.color+'">'+g.name+' · '+g.skill+'</h3><p>'+g.desc+'</p></div></div>';
}
function help(){
  const f=E.stageInfo(stage);
  modal(head(f.map.name)+'<p>'+f.map.rule+'</p>'+(f.tactic?'<p><b>'+f.tactic.name+'：</b>'+f.tactic.tip+'</p>':'')+f.options.map(detailGuard).join('')+
    '<p>自动战斗。追焰、焚甲、连电可先点敌人锁定目标。其他守护技按描述自动选人，不受地形影响。每六次队员行动后充能，至多施放三次。第九回合起双方伤害递增，十六回合内击败全体敌人获胜。</p>'+
    row(btn('dismiss','知道了','primary')));
}
function roster(){
  const c=team.cards[selected],cost=E.levelCost(c),refund=E.refund(team,selected);
  const canFuse=team.cards.some(u=>u.stars<E.MAX_STARS&&u.copies>=u.stars);
  const canTrain=team.team.some(id=>team.cards[id].level<E.MAX_LEVEL&&E.levelCost(team.cards[id])<=team.cores);
  const reserve=cards.filter(x=>team.cards[x.id].level&&!team.team.includes(x.id));
  const placing=slot===DEPLOY_RESERVE;
  const title=placing?'上阵 '+cards[selected].name:slot<0?'布阵 · 前二后三':'替换 '+cards[team.team[slot]].name;
  const hint=placing?'点上方一名队员，换入这名替补':slot>=0?'再点一名队员换位，或选下方替补上阵':'拖动换位，点卡牌可升级、合成';
  return '<div class="formation'+(placing?' placing':'')+'">'+pair('<h3>'+title+'</h3>',
     btn(slot===-1?'nav:0':'cancel',slot===-1?'返回远征':'取消换位','link'))+
    deck()+'<p class="tip">'+hint+'</p></div>'+
    row(btn('train','全队升级','primary',!canTrain),btn('fuseAll','一键合成','secondary',!canFuse))+
    '<section class="train">'+infoCard(selected)+
    row(btn('up',c.level>=E.MAX_LEVEL?'满级':icon('up',15)+'升级 '+gems(cost),'',team.cores<cost||c.level>=E.MAX_LEVEL),
      btn('fuse',c.stars>=E.MAX_STARS?'满星':'合成 '+c.copies+'/'+c.stars,'secondary',c.copies<c.stars||c.stars>=E.MAX_STARS))+
    (refund?row(btn('refund','重置替补至 1 级 · 返还 '+refund+' 核','link')):'')+'</section>'+
    pair('<h3>替补 · '+reserve.length+' 人</h3>',btn('nav:2','招募伙伴 '+icon('next',13),'link'))+
    (reserve.length?'<div class="benchhint">拖头像到上方，或点替补再点出战队员</div><div class="grid bench">'+
      reserve.map(c=>tile(c.id,'card',c.id===selected?'已选':'',c.id===selected)).join('')+'</div>':
      '<p class="hint">还没有替补，招募五次必定获得新伙伴。</p>');
}
function summon(){
  const missing=team.cards.filter(c=>!c.level).length;
  const draw=n=>btn('draw:'+n,(n===5?'五连招募':'单次招募')+' '+(E.drawCost(team,n)?coins(E.drawCost(team,n)):'免费'),n===5?'primary':'secondary',team.gold<E.drawCost(team,n));
  const featured=[1,2,11,10,6][team.draws%5];
  return '<section class="portal">'+scene(5)+'<div class="halo"></div>'+spirit(featured,'summoned')+
    '<div class="titleblock"><small>契约召唤</small><h1>群星之门</h1></div></section>'+
    '<section class="summoning">'+pair('<h3>'+(missing?'再抽 '+(5-team.draws%5)+' 次必得新伙伴':'伙伴已集齐')+'</h3>',btn('odds','招募规则 '+icon('info',16),'link'))+
    (missing?graph('',20*(team.draws%5)):'')+row(draw(1),draw(5))+'</section>'+
    pair('<h3>图鉴进度　'+(12-missing)+' / 12</h3>',btn('nav:1','编队合成 '+icon('next',14),'link'))+
    '<div class="deck">'+cards.filter(c=>!team.cards[c.id].level).slice(0,5).map(c=>tile(c.id,'look','',false,true)).join('')+'</div>';
}
function gallery(){
  return pair('<h2>伙伴图鉴</h2>','<b class="gold">'+team.cards.filter(c=>c.level).length+' / 12</b>')+
    '<p class="tip">每名队员都有独立的守护灵立绘，点击查看技能。</p><div class="grid">'+
    cards.map(c=>tile(c.id,'look',team.team.includes(c.id)?'在阵':'',false)).join('')+'</div>';
}
function showCard(id){
  modal(head('伙伴档案')+infoCard(id)+'<div class="separator">守护灵战术</div>'+detailGuard(id)+
    row(btn('dismiss','返回'),team.cards[id].level?btn('pick:'+id,'前往培养','primary'):btn('nav:2','前往招募','primary')));
}
function render(reset=false){
  if(combat)return;
  const tabs=['远征','编队','招募','图鉴'], icons=['map','team','draw','book'];
  app.className='v'+tab;
  app.innerHTML='<header>'+btn('nav:0',icon('map',20)+' '+tabs[tab],'titlelink')+
    '<div class="wallet">'+coins(fmt(team.gold))+' '+gems(fmt(team.cores))+'</div>'+
    btn('audio',icon(sound?'music':'mute'),'iconbutton',false,sound?'关闭音效':'开启音效')+'</header>'+
    '<main>'+(!readable?'<p class="tip">存储不可用，进度仅在本页有效。</p>':'')+
    [world,roster,summon,gallery][tab]()+'</main>'+
    '<footer>'+tabs.map((name,i)=>btn('nav:'+i,icon(icons[i],21)+name,(tab===i?'sel ':'')+(i===2&&!team.draws?'free':''))).join('')+'</footer>';
  if(reset)window.scrollTo(0,0);
}
function go(next){
  clearTimeout(toastTimer);notice.innerText='';tab=next;slot=-1;
  if(tab===1&&!team.cards[selected].level)selected=team.team[0];
  render(true);
}
function deal(ds){
  selected=ds[0].id;
  modal('<div class="dealhead">'+icon('draw',20)+' 契约达成 '+icon('draw',20)+'</div>'+
   '<div class="dealgrid '+(ds.length===1?'solo':'')+'">'+ds.map((d,i)=>
     '<div class="flip" style="--d:'+i*130+'ms">'+tile(d.id,'pick',d.fresh?'新伙伴':d.converted?'+25核':'同卡')+'</div>').join('')+
   '</div><p class="tip">'+(ds.length===1?(ds[0].fresh?'加入队伍后即可出战':ds[0].converted?'已达满星，自动转化为能量核':'同卡可用于合成升星'):'点任意卡牌，前往培养或换入队伍')+'</p>'+
   row(btn('dismiss','继续招募'),btn('nav:1','编队合成','primary')),'deal');
  ding('deal');
}
function feedback(msg,ids){
  toast(msg);ding('lift');
  app.querySelectorAll('[data-id]').forEach(el=>{
    if(ids.includes(Number(el.dataset.id)))el.classList.add('levelup');
  });
}
window.PulseField.mount({app,btn,icon,spirit,scene,coins,gems,row,pair,ding,toast,infoCard,
  onClose(session,r){
    combat=null;save();render(true);
    const result=session.result, open=stage<E.MAX_STAGE, m=E.stageInfo(stage).map;
    const biggest=result.events.filter(ev=>ev.actor<5).map(ev=>({ev,n:ev.hits.reduce((sum,h)=>sum+(h.type==='hit'?h.value:0),0)})).sort((a,b)=>b.n-a.n)[0];
    const name=biggest&&(biggest.ev.spirit!==undefined?spirits[biggest.ev.spirit].name:cards[result.start[biggest.ev.actor].id].name);
    const danger=E.stageInfo(stage).tactic, summary=result.tactics;
    const clue=summary&&summary.warned?'预警 '+summary.warned+' 次 · 打断 '+summary.interrupted+' 次 · 护盾挡住 '+summary.blocked+' 次':'';
    const hint=danger?.retry||(team.team.some(id=>team.cards[id].level<E.MAX_LEVEL&&E.levelCost(team.cards[id])<=team.cores)?
      '还有可用能量核，试试全队升级。':'试试前排叠盾、后排治疗，或先用守护灵打击敌方后排。');
    modal('<div class="result '+(r.win?'win':'loss')+'">'+scene(Math.floor((stage-1)/6))+
      '<h1>'+(r.win?(r.first?'首次通关':'远征胜利'):result.timeout?'回合耗尽':'挑战失利')+'</h1>'+
      '<p>'+m.name+' · '+result.turns+' 回合</p></div>'+
      (r.win?'<div class="loot">'+coins('+'+r.gold)+gems('+'+r.cores)+'</div>':'<p>没有消耗材料。'+hint+'</p>')+
      '<p class="objective">'+(r.mastery?'★ 星章达成':'☆ 星章目标')+' · '+m.challenge+'胜利</p>'+
      (clue?'<p class="tip">'+clue+'</p>':'')+
      (biggest?'<p class="tip">最强一击　'+name+' · '+biggest.n+' 伤害</p>':'')+
      row(btn('nav:1','编队培养'),r.win&&open?btn('next','下一关','primary'):!r.win?btn('retry','再战一次','primary'):btn('map','远征地图','primary'))+
      row(btn('dismiss','回到关卡','link'),!r.win&&team.cleared?btn('farm','重打第 '+team.cleared+' 关','link'):''));
    ding(r.win?'victory':'defeat');
  }});
function start(){
  clearTimeout(toastTimer);notice.textContent='';slot=-1;
  combat=window.PulseField.start(team,stage);
}
function selectSlot(id){
  if(tab!==1){go(1);selected=id;slot=team.team.indexOf(id);render(true);return;}
  if(slot===DEPLOY_RESERVE){
    if(E.equip(team,selected,team.team.indexOf(id))){
      save();slot=-1;render();feedback(cards[selected].name+' 已换下 '+cards[id].name,[selected]);
    }
    return;
  }
  if(slot>=0&&E.equip(team,id,slot)){save();slot=-1;toast('站位已交换');}
  else slot=slot===team.team.indexOf(id)?-1:team.team.indexOf(id);
  selected=id;render();
}
function point(ev){
  const t=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('[data-a^="slot:"]');return t;
}
function endDrag(ev,commit){
  if(!drag)return;
  const d=drag;drag=null;
  d.el.classList.remove('lifting');d.to?.classList.remove('drop');
  if(!d.ghost)return;
  blockClick=performance.now()+180;
  d.ghost.remove();
  if(!commit)return;
  const dest=point(ev);
  if(!dest)return;
  const target=team.team.indexOf(Number(dest.dataset.id));
  if(E.equip(team,d.id,target)){
    selected=d.id;slot=-1;save();render();feedback('已调整至'+(target<2?'前排':'后排'),[d.id]);
  }
}
app.addEventListener('pointerdown',ev=>{
  if(tab!==1 || combat || $('.overlay') || !ev.isPrimary || ev.button!==0)return;
  const el=ev.target.closest('button.card');if(!el)return;
  drag={el,id:Number(el.dataset.id),x:ev.clientX,y:ev.clientY};
  el.setPointerCapture(ev.pointerId);
});
app.addEventListener('pointermove',ev=>{
  if(!drag||!ev.isPrimary)return;
  if(!drag.ghost&&Math.hypot(ev.clientX-drag.x,ev.clientY-drag.y)<9)return;
  if(!drag.ghost){
    drag.el.classList.add('lifting');
    const ghost=drag.el.cloneNode(true);ghost.className='card ghost';ghost.removeAttribute('data-a');
    document.body.appendChild(ghost);drag.ghost=ghost;
  }
  drag.ghost.style.transform='translate('+(ev.clientX-38)+'px,'+(ev.clientY-65)+'px) rotate(-6deg)';
  drag.to?.classList.remove('drop');drag.to=point(ev);drag.to?.classList.add('drop');
});
app.addEventListener('pointerup',ev=>endDrag(ev,true));
app.addEventListener('pointercancel',ev=>endDrag(ev,false));
app.addEventListener('click',ev=>{
  if(performance.now()<blockClick)return;
  const b=ev.target.closest('[data-a]');
  if(!b||b.disabled||combat)return;
  const [a,arg]=b.dataset.a.split(':'),id=Number(arg);
  if(sound)window.PulseAudio?.unlock();
  if(a!=='audio'&&a!=='stage')ding('click');
  let msg,changed=[selected];
  switch(a){
    case 'audio':
      sound=!sound;try{localStorage.setItem(KEY+'.audio',sound?'1':'0');}catch(_){}
      window.PulseAudio?.configure(sound);
      if(sound)window.PulseAudio?.unlock();
      render();ding('click');return;
    case 'nav':
      if($('.result')&&stage===team.cleared)stage=Math.min(team.cleared+1,E.MAX_STAGE);
      go(id);return;
    case 'stage':stage=id;render(true);ding('preview');return;
    case 'next':stage++;go(0);return;
    case 'map':map();return;
    case 'farm':stage=team.cleared;start();return;
    case 'retry':case 'start':start();return;
    case 'dismiss':
      if($('.result')&&stage===team.cleared){stage=Math.min(team.cleared+1,E.MAX_STAGE);render(true);}
      else $('.overlay')?.remove();
      return;
    case 'rule':help();return;
    case 'guard':modal(head('守护灵技能')+detailGuard(id)+'<p>本关免费出战，可在战斗中手动释放。</p>'+row(btn('dismiss','知道了','primary')));return;
    case 'enemy':modal(head('敌方阵容')+infoCard(id,E.stageInfo(stage).enemies.find(u=>u.id===id))+row(btn('dismiss','知道了','primary')));return;
    case 'look':showCard(id);return;
    case 'card':
      if(slot>=0&&E.equip(team,id,slot)){save();toast('已换入'+cards[id].name);}
      selected=id;slot=team.team.includes(id)?-1:DEPLOY_RESERVE;render(true);return;
    case 'slot':selectSlot(id);return;
    case 'cancel':slot=-1;render();return;
    case 'odds':
      modal(head('招募规则')+'<p>每张 100 金币，首张免费并固定赠送首位队员的同卡。累计每第 5 抽必出一名未收集伙伴，其余随机等概率。集齐后全池等概率，满星同卡会转为 25 核。</p>'+
        '<p>同卡可以合成升星。每次合成消耗与当前星数一样多的同卡。</p>'+row(btn('dismiss','知道了','primary')));return;
    case 'draw':{
      const ds=E.draw(team,id);if(!ds)return;
      save();render(true);deal(ds);return;
    }
    case 'pick':
      selected=id;go(1);
      if(!team.team.includes(id)){slot=DEPLOY_RESERVE;render(true);}
      return;
    case 'up':if(E.upgrade(team,selected))msg='升至 Lv.'+team.cards[selected].level;break;
    case 'fuse':if(E.fuse(team,selected))msg='合成成功 · '+team.cards[selected].stars+' 星';break;
    case 'refund':msg='返还 '+E.recycle(team,selected)+' 核';break;
    case 'train':{
      const old=team.cards.map(c=>c.level);
      msg='战队共提升 '+E.train(team)+' 级';
      changed=old.map((v,i)=>v!==team.cards[i].level?i:-1);break;
    }
    case 'fuseAll':{
      const old=team.cards.map(c=>c.stars);
      msg='共合成 '+E.fuseAll(team)+' 次';
      changed=old.map((v,i)=>v!==team.cards[i].stars?i:-1);break;
    }
    default:return;
  }
  save();render();if(msg)feedback(msg,changed);
});
render(true);if(warned)toast('主存档异常，已保留原始记录');
})();

