/* Battle playback, one persistent board. A command changes the simulation;
   it never applies damage to a second, mutable copy of the battle. */
(function(){
'use strict';
const E=Pulse,X=Encounters, C=E.CARDS;
let UI,app,s,raf,savedSpeed=1;
const $=q=>app.querySelector(q);
const reduced=window.matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp=n=>Math.min(1,Math.max(0,n));
const slot=i=>$('#u'+i);
const outcomeLabel=outcome=>({interrupted:'已打断',blocked:'护盾挡住了大部分伤害',evaded:'原目标已退场',landed:'命中'}[outcome]||'威胁已结算');
const focusSkills=id=>['bolt','pierce','arc'].includes(X.GUARDS[id].kind);
function mount(ui){
  UI=ui;app=UI.app;
  app.addEventListener('click',ev=>{
    if(!s)return;
    ev.stopImmediatePropagation();
    const b=ev.target.closest('[data-a]');if(!b||b.disabled)return;
    const [action,n]=b.dataset.a.split(':'), id=Number(n);
    switch(action){
      case 'pause':pause(!s.paused);break;
      case 'speed':
        savedSpeed=s.speed=s.speed===4?1:s.speed*2;b.textContent=s.speed+'×';break;
      case 'skip':finish();break;
      case 'aim':{
        if(!s.units[id]?.hp||id<5)return;
        s.target=id;setTarget();UI.ding();
        const u=s.units[id];
        say((s.focus?'已锁定 ':'')+C[u.id].name+' · '+u.hp+'/'+u.max+' 生命');break;
      }
      case 'cast':cast(id);break;
      case 'inspect':{
        const u=s.units[id];
        const wasPlaying=!s.paused;pause(true);
        $('.readout').innerHTML=UI.infoCard(u.id,null)+UI.btn('closeinspect:'+Number(wasPlaying),'返回战斗','primary');
        $('.readout').hidden=false;break;
      }
      case 'closeinspect':$('.readout').hidden=true;if(id)pause(false);break;
    }
  });
  document.addEventListener('visibilitychange',()=>{if(s&&document.hidden)pause(true);});
}
function pause(b){
  if(!s)return;
  s.paused=b; s.last=0;
  const button=$('[data-a="pause"]');
  button.innerHTML=UI.icon(b?'play':'pause',16)+(b?'继续':'暂停');
  $('.arena').classList.toggle('still',b);
  cancelAnimationFrame(raf);
  if(!b)raf=requestAnimationFrame(frame);
}
function say(str){if(s)$('.fieldnote').textContent=str;}
function showTactic(h, a){
  if(h)s.forecast=h.phase==='warn'?h:h.phase==='resolve'?null:s.forecast;
  if(s.forecast && !a[s.forecast.source]?.hp)s.forecast=null;
  const q=$('.tacticcall'), hold=s.forecast;
  app.querySelectorAll('.fighter').forEach(el=>{
    const n=Number(el.id.slice(1));
    el.classList.toggle('casterwarn',!!hold&&n===hold.source);
    el.classList.toggle('forecast',!!hold&&hold.slots.includes(n)&&!!a[n]?.hp);
  });
  if(hold){
    const names=hold.slots.filter(i=>a[i]?.hp).map(i=>C[a[i].id].name);
    q.className='tacticcall warned';
    q.innerHTML='<b>下回合 · '+hold.name+'</b><small>'+
      (names.length?'瞄准 '+names.slice(0,2).join('、')+(names.length>2?' 等 '+names.length+' 人':''):'原目标均已退场')+
      ' · '+ (hold.mode==='break'?'破甲可打断':hold.mode==='control'?'虚弱可打断':'护盾可承伤')+'</small>';
  }else if(h?.phase==='resolve'){
    const text=outcomeLabel(h.outcome);
    q.className='tacticcall '+(h.outcome==='landed'?'warned':'settled');
    q.innerHTML='<b>'+h.name+' · '+text+'</b>';
  }else if(q.classList.contains('warned')&&q.querySelector('small')){
    q.className='tacticcall settled';q.textContent='威胁已解除';
  }
}
function setTarget(){
  app.querySelectorAll('.fighter.foe').forEach(e=>e.classList.toggle('target',s.focus&&e.id==='u'+s.target));
}
function actor(u){
  const enemy=u.slot>=5,n=u.slot%5,front=n<2;
  const rear=enemy?s.units.length-7:3;
  const cx=front?[34,66][n]:50+(n-2-(rear-1)/2)*32;
  const cy=enemy?(front?33:11):(front?67:89);
  return '<button class="fighter '+(enemy?'foe':'ally')+(u.leader?' chief':'')+'" id="u'+u.slot+'" data-a="'+(enemy?'aim':'inspect')+':'+u.slot+'" aria-label="'+C[u.id].name+'" style="left:'+cx+'%;top:'+cy+'%;--color:'+X.GUARDS[u.id].color+'">'+
    '<i class="shadow"></i><i class="aura"></i><div class="body">'+UI.spirit(u.id)+'</div>'+
    '<i class="reticle">'+UI.icon('target',24)+'</i><b class="condition"></b>'+
    '<div class="health"><div class="trail"></div><div class="fill"></div><div class="armor"></div></div>'+
    '<span class="fightername">'+(u.leader?'♛ ':'')+C[u.id].name+'</span></button>';
}
function drawHealth(a){
  for(const u of a){
    const el=slot(u.slot),p=u.hp/u.max*100+'%';
    el.classList.toggle('dead',!u.hp);
    el.disabled=!u.hp;
    el.querySelector('.fill').style.width=p;
    el.querySelector('.trail').style.width=p;
    el.querySelector('.armor').style.width=u.shield/u.max*100+'%';
    el.querySelector('.condition').textContent=!u.hp?'':(u.weak?'弱':'')+(u.shield?'盾':'');
  }
  for(const n of [0,1]){
    const side=a.filter(u=>Number(u.slot>=5)===n);
    const sum=side.reduce((t,u)=>t+u.hp,0),max=side.reduce((t,u)=>t+u.max,0);
    const team=$('.team'+n);
    team.querySelector('i').style.width=(100*sum/max)+'%';
    team.querySelector('b').textContent=sum;
  }
  s.units=a;
  if(!a[s.target]?.hp){s.target=a.find(u=>u.slot>4&&u.hp)?.slot;setTarget();}
}
function updateDeck(){
  const waiting=Math.min(6,Math.max(0,s.result.ready-s.index)), left=3-s.result.used;
  $('.reserve').textContent=left===0?'已用完':waiting?'再行动 '+waiting+' 次':'可施放 ×'+left;
  $('.reserve').classList.toggle('ready',!waiting&&!!left);
  app.querySelectorAll('.skill').forEach(el=>{
    el.disabled=!left||!!waiting||s.index>=s.result.events.length;
    el.style.setProperty('--cd',(!left?100:100*waiting/6)+'%');
  });
}
function cast(id){
  if(s.index>=s.result.events.length||s.result.used>=3||s.index<s.result.ready)return;
  // The in-flight hit lands as announced. The next event is the guardian.
  const orders=s.orders.concat({at:s.index,id,target:s.target});
  const next=E.battle(s.team,s.stage,orders);
  if(next.used!==orders.length){say('目标已退场');return;}
  s.orders=orders;s.result=next;
  updateDeck();UI.ding('enter');
  if(s.paused)pause(false);
  say(X.GUARDS[id].name+' 已响应 · '+X.GUARDS[id].skill);
}
function start(team,stage){
  const result=E.battle(team,stage);if(!result)return null;
  const f=E.stageInfo(stage);
  const {btn,icon,spirit,pair,scene}=UI;
  s={team,stage,result,orders:[],index:0,units:result.start,paused:false,elapsed:0,
    speed:savedSpeed,focus:f.options.some(focusSkills),target:5,last:0,duration:680,active:null,forecast:null};
  s.hint=s.focus?'点敌人锁定目标，点守护灵施放':'点敌人看血量，点守护灵施放';
  const skill=id=>{
    const g=X.GUARDS[id];
    return btn('cast:'+id,spirit(id)+'<div><b>'+g.skill+'</b><small>'+({
      life:'全队治疗',bolt:'集火虚弱',guard:id===5?'前排护盾':'全队护盾',arc:'连击三人',wave:'横扫前排',
      hex:'虚弱后排',snipe:'突袭后排',finish:'残血斩杀',pierce:'集火破盾',storm:'全体打击'
    })[g.kind]+'</small></div><i class="cool"></i>','skill',false,g.name+' '+g.desc);
  };
  const life=n=>'<div class="bar team'+n+'">'+(n?'敌':'我')+'方<span><i></i></span><b></b></div>';
  app.className='fighting';
  app.innerHTML='<section class="arena">'+scene(Math.floor((stage-1)/6))+
    '<div class="fieldhead">'+pair('<h3>'+stage+' · '+f.map.name+'</h3>',
      '<strong class="round">第 1 回合</strong>')+pair(life(0),life(1))+'</div>'+
    '<div class="field">'+result.start.map(actor).join('')+
    '<div class="castbanner"><b>'+f.map.name+'</b><small>'+f.map.rule+'</small></div>'+
    '<div class="fx"></div><div class="readout" hidden></div></div>'+
    '<section class="controls">'+(f.tactic?'<div class="tacticcall" aria-live="polite"><b>'+f.tactic.name+'</b><small>'+f.tactic.alt+' · 留意下回合预警</small></div>':'')+
    pair('<b class="reserve"></b>','<p class="fieldnote">'+s.hint+'</p>')+
    '<div class="docks">'+f.options.map(skill).join('')+'</div>'+
    '<div class="tools">'+btn('pause',icon('pause',16)+'暂停')+btn('speed',s.speed+'×')+
    btn('skip',icon('skip',16)+'跳过')+'</div></section></section>';
  window.scrollTo(0,0);drawHealth(s.units);updateDeck();setTarget();UI.ding('enter');
  raf=requestAnimationFrame(frame);return s;
}
function xy(el){return [el.offsetLeft,el.offsetTop];}
function hitLabel(h){
  return h.type==='hit'?(h.value?'−'+h.value:'格挡 '+h.absorbed):h.type==='heal'?(h.value?'+'+h.value:'满血'):h.type==='shield'?(h.value?'盾+'+h.value:'满盾'):
    h.type==='weak'?'虚弱':h.type==='break'?'破盾':'净化';
}
function prepare(){
  if(s.index>=s.result.events.length)return finish();
  const ev=s.result.events[s.index++];
  const actor=slot(ev.actor),guard=ev.spirit!==undefined;
  const spirit=X.GUARDS[guard?ev.spirit:s.units[ev.actor].id],special=ev.skill!=='普攻';
  const good=ev.actor<5,color=spirit.color;
  const field=$('.field'),fx=$('.fx');
  actor.classList.add('striking');
  const src=guard?[field.offsetWidth/2,field.offsetHeight*.83]:xy(actor);
  const bySlot=new Map();
  ev.hits.forEach(h=>{const group=bySlot.get(h.slot)||[];group.push(h);bySlot.set(h.slot,group);});
  const targets=[];
  let svg='';
  for(const [k,hits] of bySlot){
    const target=slot(k), dst=xy(target), hit=hits.find(h=>h.type==='hit'||h.type==='heal')||hits[0];
    const effect=hit.type==='heal'?'#67ffc4':hit.type==='shield'?'#73eaff':color;
    targets.push({target,dst,hit,name:C[s.units[k].id].name});
    const label=hits.map(hitLabel).join(' ');
    const kind=hit.type==='hit'&&special?spirit.kind:hit.type;
    svg+='<i class="bolt '+kind+'" style="--color:'+effect+'"></i>'+
      '<span class="impact '+hit.type+' fx-'+kind+'" style="--color:'+effect+';left:'+dst[0]+'px;top:'+dst[1]+'px"><i></i><b'+(label.length>6?' class="lengthy"':'')+'>'+label+'</b></span>';
  }
  fx.innerHTML=svg+(guard?'<div class="spiritcast" style="--color:'+color+'">'+UI.spirit(ev.spirit)+'</div>':'');
  const bolts=fx.querySelectorAll('.bolt'), impacts=fx.querySelectorAll('.impact');
  targets.forEach((t,i)=>{t.bolt=bolts[i];t.impact=impacts[i];});
  $('.round').textContent='第 '+ev.turn+' 回合';
  const call=$('.castbanner');
  call.innerHTML='<b>'+(guard?spirit.name:C[s.units[ev.actor].id].name)+' · '+ev.skill+'</b><small>'+
    (ev.terrain?X.MAP[s.stage-1].name+'　':'')+(targets.length?targets.slice(0,2).map(t=>t.name).join(' · ')+(targets.length>2?' 等 '+targets.length+' 人':''):ev.hazard?.phase==='resolve'?'威胁结算':'蓄势')+'</small>';
  call.className='castbanner '+(good?'good':'bad')+(guard?' special':'');
  s.active={ev,actor,src,targets,guard,good,special,impacted:false};
  s.duration=ev.hazard?.phase==='resolve'?850:guard?940:special?650:490;
  updateDeck();
}
function tween(p){
  const a=s.active;if(!a)return;
  const {actor,targets,ev,src,guard,special}=a;
  const charge=clamp(p/.16);
  const dx=targets.length?targets[0].dst[0]-src[0]:0;
  const dy=targets.length?targets[0].dst[1]-src[1]:0;
  if(!reduced){
    const v=p<.16?-charge*.08:p<.47?-.08+.34*Math.pow((p-.16)/.31,2):.26*Math.pow(1-clamp((p-.47)/.4),2);
    actor.querySelector('.body').style.transform='translate('+v*dx+'px,'+v*dy+'px) scale('+(1+.14*Math.sin(p*Math.PI))+')';
    if(guard){
      const burst=$('.spiritcast');
      burst.style.opacity=(p<.2?p*5:1-clamp((p-.46)/.3));
      burst.style.transform='translate(-50%,-50%) scale('+(p<.2?.4+p*3:1+p*.3)+')';
    }
  }
  for(const t of targets) {
    const [x,y]=t.dst, tx=x-src[0], ty=y-src[1];
    const trail=clamp((p-.16)/.37);
    if(!reduced&&trail>0&&trail<1){
      const arc=22*Math.sin(trail*Math.PI);
      t.bolt.style.opacity=.98;
      t.bolt.style.transform='translate('+(src[0]+tx*trail)+'px,'+(src[1]+ty*trail-arc)+'px) rotate('+Math.atan2(ty-69*Math.cos(trail*Math.PI),tx)+'rad) scale('+(special?1:.62)+')';
    }else t.bolt.style.opacity=0;
    const post=clamp((p-.51)/.49);
    if(post>0){
      if(!reduced && t.target!==actor){
        const kick=Math.sin(post*6.28)*Math.pow(1-post,2)*Math.min(.18,28/(Math.hypot(tx,ty)||1));
        t.target.querySelector('.body').style.transform=t.hit.type==='hit'?
          'translate('+kick*tx+'px,'+kick*ty+'px)':'translateY('+(-7*Math.sin(post*Math.PI))+'px)';
      }
      t.impact.style.opacity=1-clamp((post-.72)/.28);
      t.impact.querySelector('i').style.transform='scale('+(post*1.15+.3)+')';
      t.impact.querySelector('i').style.opacity=1-post;
      t.impact.querySelector('b').style.transform='translate(-50%,'+((t.dst[1]<51?-6:-16)-Math.min(23,t.dst[1]*.37)*post)+'px) scale('+(reduced?1:1+.25*Math.sin(Math.min(post*2,1)*Math.PI))+')';
    }
  }
  if(!a.impacted&&p>=.51){
    a.impacted=true;drawHealth(ev.units);
    if(ev.hazard?.phase==='resolve')$('.castbanner small').textContent=outcomeLabel(ev.hazard.outcome);
    if($('.tacticcall'))showTactic(ev.hazard,ev.units);
    if(ev.hazard?.phase==='warn') UI.ding('warn');
    else if(ev.hazard?.phase==='resolve') UI.ding(ev.hazard.outcome==='landed'?'contact':'guard');
    else if(s.speed<4||guard)UI.ding(targets.some(t=>t.hit.type==='hit')?'hit':targets.some(t=>t.hit.type==='heal')?'life':'guard');
    if(guard)say(s.hint);
  }
}
function clearStrike(){
  const a=s.active;if(!a)return;
  a.actor.classList.remove('striking');
  [a.actor,...a.targets.map(t=>t.target)].forEach(t=>t.querySelector('.body').style.removeProperty('transform'));
  $('.fx').replaceChildren();s.active=null;
}
function frame(now){
  if(!s||s.paused)return;
  s.elapsed+=s.last?Math.min(100,now-s.last)*s.speed:0;
  s.last=now;
  tween(clamp(s.elapsed/s.duration));
  if(s.elapsed>=s.duration){
    s.elapsed=0;clearStrike();prepare();
  }
  if(s&&!s.paused)raf=requestAnimationFrame(frame);
}
function finish(){
  if(!s)return;
  cancelAnimationFrame(raf);
  const done=s;s=null;
  const r=E.claim(done.team,done.stage,done.orders);
  UI.onClose(done,r);
}
window.PulseField={mount,start};
})();

