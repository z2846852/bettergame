(() => {
 'use strict';
 const api=window.AntNest,$=id=>document.getElementById(id),N='http://www.w3.org/2000/svg';
 const svg=$('board'), KEY='better-ant-nest-v1',W=360,H=288,hole=[180,264];
 const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
 let level,state,history=[],timer=0,generation=0,flights=0,gateRuns=new Map(),gateShown=null,gateFlight=false,gateTimer=0,reserved=new Map(),speed=1,geom,tiles=[],actors,slotNodes=[],cols=[],liveText='';
 const S=(tag,values={})=>{const e=document.createElementNS(N,tag);for(const [k,v] of Object.entries(values))e.setAttribute(k,String(v));return e;};
 function save(){
  try{const packet=JSON.stringify({index:level.index,speed,state,paceVersion:2});localStorage.setItem(KEY,packet);localStorage.setItem(KEY+'-level-'+level.index,packet);}catch(_){}
 }
 function buttonColors(el,i){
  const c=api.COLORS[i];
  if(c){el.style.setProperty('--tile',c.hex);el.style.setProperty('--team-ink',c.ink);}
  else {el.style.removeProperty('--tile');el.style.removeProperty('--team-ink');}
 }
 function token(el,i,n){
  if(!api.COLORS[i]){el.textContent='';return;}
  const mark=document.createElement('span');mark.className='mark';mark.textContent=api.COLORS[i].mark;
  el.replaceChildren(mark,document.createTextNode(n));
 }
 function loadButtons(){
  for(let i=0;i<api.SLOTS;i++){
   const el=document.createElement('div');slotNodes.push(el);$('slots').append(el);
  }
  for(let k=0;k<api.COLS;k++){
   const wrap=document.createElement('div');wrap.className='column';
   const button=document.createElement('button');button.type='button';button.onclick=()=>tap(k);
   const preview=document.createElement('span');preview.className='preview';preview.setAttribute('aria-hidden','true');
   wrap.append(button,preview);$('queues').append(wrap);cols.push({button,preview});
  }
 }
 function xy(i){return [geom.x+(i%state.w+.5)*geom.cell,geom.y+((i/state.w|0)+.5)*geom.cell];}
 function redrawBoard(){
  svg.setAttribute('viewBox','0 0 '+W+' '+H);
  svg.replaceChildren();
  const cell=Math.min(310/state.w,216/state.h);
  geom={cell,x:(W-state.w*cell)/2,y:12+(216-state.h*cell)/2};
  const paper=S('rect',{x:18,y:9,width:324,height:222,rx:13,fill:'#fffcf0',stroke:'#ddccb4','stroke-dasharray':'3 5'});
  const nest=S('ellipse',{cx:hole[0],cy:hole[1],rx:21,ry:12,fill:'#68483d',stroke:'#b48a68','stroke-width':3});
  const rim=S('path',{d:'M157 264q23-20 46 0',fill:'none',stroke:'#dfb994','stroke-width':3,'stroke-linecap':'round'});
  const shadow=S('ellipse',{cx:180,cy:273,rx:24,ry:6,fill:'#805c4642'});
  svg.append(paper,shadow,nest,rim);
  const art=S('g');svg.append(art);tiles=new Array(state.board.length);
  for(let i=0;i<state.board.length;i++){
   const c=api.COLORS[state.board[i]];if(!c)continue;
   const [x,y]=xy(i), size=geom.cell-.44;
   const g=S('g'),t=S('rect',{x:x-size/2,y:y-size/2,width:size,height:size,rx:Math.min(2.4,size*.16),fill:c.hex,stroke:c.ink,'stroke-opacity':.22,'stroke-width':.6});
   const glint=S('path',{d:'M'+(x-size*.34)+' '+(y-size*.33)+'h'+size*.59,stroke:'#fff','stroke-opacity':.34,'stroke-width':.7,'stroke-linecap':'round'});
   g.append(t,glint);tiles[i]=g;art.append(g);
  }
  gateShown=null;
  if(level.lock&&state.lockLeft)drawGate();
  actors=S('g',{'aria-hidden':'true'});svg.append(actors);
 }
 function gatePoint(){
  return xy(20*state.w+22);
 }
 function drawGate(){
  const [x,y]=gatePoint(),g=S('g',{id:'spider-lock',transform:'translate('+x+' '+y+')','aria-label':'蜘蛛锁'});
  const web=S('g',{stroke:'#fff6f2','stroke-width':1.6,fill:'none'});
  for(let k=0;k<8;k++){const a=k*Math.PI/4;web.append(S('path',{d:'M0 0L'+Math.cos(a)*32+' '+Math.sin(a)*32}));}
  web.append(S('polygon',{points:'0,-25 18,-18 25,0 18,18 0,25 -18,18 -25,0 -18,-18'}),
    S('polygon',{points:'0,-16 11,-11 16,0 11,11 0,16 -11,11 -16,0 -11,-11'}));
  g.append(S('circle',{r:31,fill:'#645570','fill-opacity':.82}),web);
  const legs='M-8 -5l-8 -7-5 2m12 14-9-2-5 4m13 3-8 5-1 4m26-25 8-7 5 2m-12 14 9-2 5 4m-13 3 8 5 1 4';
  g.append(S('path',{d:legs,fill:'none',stroke:'#ff6d82','stroke-width':3.6,'stroke-linecap':'round','stroke-linejoin':'round'}),
   S('ellipse',{rx:12,ry:14,cy:3,fill:'#e94065',stroke:'#842840','stroke-width':1.2}),
   S('circle',{r:8,cy:9,fill:'#fa688a'}));
  for(const dx of [-3.6,3.6])g.append(S('circle',{cx:dx,cy:9,r:2.5,fill:'#fff7ec'}),S('circle',{cx:dx+.2,cy:9,r:1.2,fill:'#422338'}));
  g.append(S('circle',{cy:-11,r:12,fill:'#74bb54',stroke:'#416b38','stroke-width':1.7}));
  const t=S('text',{y:-7,'text-anchor':'middle',fill:'#fff','font-size':11,'font-weight':'900'});t.textContent=String(state.lockLeft);
  g.append(t);svg.append(g);gateShown={g,t};
 }
 function repaintGate(){
  if(!gateShown)return;
  if(!state.lockLeft){gateShown.g.remove();gateShown=null;return;}
  const delivered=[...gateRuns.values()].reduce((n,x)=>n+x.delivered,0);
  gateShown.t.textContent=String(state.lockLeft-delivered);
 }
 function launchGreen(col){
  const previous=api.clone(state);
  if(!state.lockLeft||gateRuns.has(col)||((state.lockMask??0)&(1<<col)))return;
  history.push(previous);
  if(motion.matches){api.unlockBatch(state,col);repaintGate();save();ui();return;}
  const run={color:2,slot:col,delivered:0};
  gateRuns.set(col,run);ui();pumpGate();
 }
 function pumpGate(){
  if(gateFlight||gateTimer||!gateRuns.size)return;
  const [col,run]=gateRuns.entries().next().value;
  const stamp=generation;
  gateFlight=true;
  const [tx,ty]=gatePoint(),a=actor(2);
  const start=performance.now(),duration=820/speed;
  function animate(now){
   if(stamp!==generation){a.g.remove();return;}
   const t=Math.max(0,Math.min(1,(now-start)/duration));
   const x=hole[0]+(tx-hole[0])*t+Math.sin(t*Math.PI)*12;
   const y=hole[1]+(ty-hole[1])*t;
   a.g.setAttribute('transform','translate('+x+' '+y+') rotate(90)');
   if(t<1){requestAnimationFrame(animate);return;}
   a.g.remove();gateFlight=false;run.delivered++;
   if(run.delivered===10){gateRuns.delete(col);api.unlockBatch(state,col);save();}
   repaintGate();ui();
   if(gateRuns.size)gateTimer=setTimeout(()=>{gateTimer=0;pumpGate();},80/speed);
  }
  requestAnimationFrame(animate);
 }
 function actor(color){
  const c=api.COLORS[color],g=S('g'), cargo=S('rect',{x:-11,y:-5,width:8,height:8,rx:1.2,fill:c.hex,stroke:c.ink,'stroke-width':1});
  g.append(S('path',{d:'M-3 -2l-3 -5m4 4 1 -5m2 7 3 -5m-7 7-3 5m4-4 2 4m2-6 3 4M-6-1l-3-2m3 2-3 2',fill:'none',stroke:c.ink,'stroke-width':1.1,'stroke-linecap':'round'}));
  for(const [x,r] of [[-4,2.6],[0,2.7],[4.5,3.4]])g.append(S('circle',{cx:x,cy:0,r,fill:c.ink,stroke:c.hex,'stroke-width':.55}));
  g.append(S('circle',{cx:-5,cy:-.8,r:.65,fill:'#fff7ed'}),cargo);
  cargo.style.visibility='hidden';actors.append(g);
  return {g,cargo};
 }
 function outside(point){
  const [x,y]=point, minX=geom.x-3,maxX=geom.x+state.w*geom.cell+3;
  const minY=geom.y-3,maxY=geom.y+state.h*geom.cell+3;
  const dist=[x-minX,maxX-x,y-minY,maxY-y];
  const side=dist.indexOf(Math.min(...dist));
  if(side===0)return [[minX,y],[minX,236],hole];
  if(side===1)return [[maxX,y],[maxX,236],hole];
  if(side===2){const k=x<W/2?minX:maxX;return [[x,minY],[k,minY],[k,236],hole];}
  return [[x,maxY],[x,236],hole];
 }
 function flight(job,stamp,finish){
  const route=job.route.map(xy), way=route.concat(outside(route[route.length-1])), forward=way.slice().reverse();
  const points=forward.concat(way.slice(1));
  const work=actor(job.color), peel=tiles[job.i], segments=[];
  let length=0,pick=0;
  for(let i=1;i<points.length;i++){
   const [a,b]=[points[i-1],points[i]];
   const n=Math.hypot(b[0]-a[0],b[1]-a[1]);
   if(n>0){segments.push({a,b,n,start:length});length+=n;}
   if(i===forward.length-1)pick=length;
  }
  const ms=(520+Math.min(700,length*.65))/speed, start=performance.now();
  let lifted=false;
  function frame(now){
   if(stamp!==generation){work.g.remove();return;}
   const p=Math.min(1,(now-start)/ms), travel=Math.max(0,p)*length;
   if(!lifted&&travel>=pick){lifted=true;peel?.remove();work.cargo.style.visibility='visible';}
   const seg=segments.find(x=>x.start+x.n>=travel)??segments[segments.length-1];
   if(seg){
    const a=(travel-seg.start)/seg.n,dx=seg.b[0]-seg.a[0],dy=seg.b[1]-seg.a[1];
    work.g.setAttribute('transform','translate('+(seg.a[0]+a*dx)+' '+(seg.a[1]+a*dy)+') rotate('+(Math.atan2(dy,dx)*180/Math.PI-180)+')');
   }
   if(p<1)requestAnimationFrame(frame);
   else {work.g.remove();peel?.remove();finish();}
  }
  requestAnimationFrame(frame);
 }
 function ui(){
  const phase=api.status(state),shown=flights?'working':phase;
  const exposed=new Set(api.frontier(state.board,state.w,state.h).order.map(i=>state.board[i]));
  $('picture').textContent=level.name;$('level').textContent='第 '+level.index+' / '+api.COUNT+' 关';
  $('count').textContent='还剩 '+(state.left+flights)+' 块';
  const percent=Math.round(100*(state.total-state.left-flights)/state.total);
  $('pct').textContent=percent+'%';$('progress').style.width=percent+'%';
  $('capacity').textContent=(state.slots.filter(Boolean).length+reserved.size+gateRuns.size)+' / '+api.SLOTS;
  $('undo').disabled=!history.length;$('next').hidden=shown!=='won'||level.index>=api.COUNT;
  $('speed').textContent='速度 '+speed+'×';
  const words={locked:'蜘蛛锁：派三队各 10 只绿蚂蚁解锁',working:'蚂蚁正在搬运',ready:state.slots.some(Boolean)?'有队伍在等路，试试另一列':'先选一队能搬外层积木的蚂蚁',stuck:'路堵死了：没有队伍能搬。撤销一步，或重来。',won:'全部搬进蚁穴，过关！'};
  if(words[shown]!==liveText){liveText=words[shown];$('status').textContent=liveText;$('status').className=shown;}
  slotNodes.forEach((el,i)=>{
   const green=gateRuns.get(i),x=green?{color:2,left:10-green.delivered}:state.slots[i],returning=reserved.get(i),wait=x&&!green&&!exposed.has(x.color);
   el.className=(x||returning)?'slot team'+(wait?' waiting':''):'slot';
   buttonColors(el,x?.color??returning?.color);
   if(x)token(el,x.color,x.left);else el.textContent=returning?'回巢':'–';
   el.setAttribute('aria-label',x?api.COLORS[x.color].name+'剩 '+x.left+' 块'+(wait?'，等待通路':''):returning?'搬运中的蚂蚁正在回巢':'空位');
  });
  cols.forEach(({button,preview},i)=>{
   const green=state.lockLeft>0,spent=((state.lockMask??0)&(1<<i))||gateRuns.has(i);
   const [normal,peek]=state.queues[i], x=green?(spent?null:{color:2,count:10}):normal,after=green?normal:peek;
   button.className=x?'box':'box empty';buttonColors(button,x?.color);
   button.disabled=!x||state.slots.filter(Boolean).length+reserved.size===api.SLOTS||phase==='won'||(phase==='stuck'&&!flights);
   if(x)token(button,x.color,x.count);else button.textContent=green?'已派出':'空';
   button.setAttribute('aria-label',x?'第 '+(i+1)+' 列，'+api.COLORS[x.color].name+' '+x.count+' 只蚂蚁':'第 '+(i+1)+' 列已空');
   buttonColors(preview,after?.color);
   if(after)token(preview,after.color,after.count);else preview.textContent='–';
  });
 }
 function pump(){
  if(timer||flights)return;
  const stamp=generation;
  timer=setTimeout(()=>{
   timer=0;if(stamp!==generation)return;
   const jobs=api.settle(state, motion.matches?16:1);
   if(!jobs.length){ui();return;}
   if(motion.matches){for(const j of jobs)tiles[j.i]?.remove();save();ui();pump();return;}
   flights=jobs.length;
   for(const j of jobs)if(!state.slots[j.slot]){
    const old=reserved.get(j.slot);
    reserved.set(j.slot,{color:j.color,pending:(old?.pending??0)+1});
   }
   ui();
   for(const j of jobs)flight(j,stamp,()=>{
    if(stamp!==generation)return;
    flights--;
    const team=reserved.get(j.slot);if(team&&--team.pending===0)reserved.delete(j.slot);
    ui();if(!flights){save();pump();}
   });
  },motion.matches?4:75/speed);
 }
 function stop(){clearTimeout(timer);clearTimeout(gateTimer);timer=gateTimer=0;generation++;flights=0;gateFlight=false;reserved.clear();gateRuns.clear();}
 function tap(i){
  if(state.lockLeft){launchGreen(i);return;}
  const previous=api.clone(state);
  if(!api.dispatch(state,i,reserved))return;
  history.push(previous);save();ui();pump();
 }
 function start(index,restored){
  stop();level=api.generate(index);history=[];
  state=restored&&valid(restored,level)?restored:api.newState(level);
  redrawBoard();save();ui();pump();
 }
 function valid(s,l){
  if(l.lock&&(![0,10,20,30].includes(s.lockLeft)||!Number.isInteger(s.lockMask)||s.lockMask<0||s.lockMask>7||30-10*[0,1,2].filter(k=>s.lockMask&(1<<k)).length!==s.lockLeft))return false;
  if(!l.lock&&s.lockLeft)return false;
  if(s.w!==l.w||s.h!==l.h||s.total!==l.tiles||s.board?.length!==l.board.length||s.slots?.length!==api.SLOTS||s.queues?.length!==api.COLS)return false;
  const remaining=Array(api.COLORS.length).fill(0);
  for(let i=0;i<s.board.length;i++){const c=s.board[i];if(c===-1)continue;if(c!==l.board[i])return false;remaining[c]++;}
  if(remaining.reduce((a,b)=>a+b,0)!==s.left||!s.queues.every(Array.isArray))return false;
  const quotas=Array(api.COLORS.length).fill(0);
  for(const x of [...s.queues.flat(),...s.slots.filter(Boolean)]){
   const amount=x?.left??x?.count;
   if(!api.COLORS[x?.color]||!Number.isInteger(amount)||amount<1)return false;
   quotas[x.color]+=amount;
  }
  return quotas.every((x,i)=>x===remaining[i]);
 }
 function selectedState(index){
  try{return JSON.parse(localStorage.getItem(KEY+'-level-'+index))?.state;}catch(_){return null;}
 }
 function jump(index){
  if(!Number.isInteger(index)||index<1||index>api.COUNT)return;
  $('options').close();
  if(index!==level.index){const restored=selectedState(index);save();start(index,restored);}
 }
 $('settings').onclick=()=>{$('jump-number').value=level.index;$('options').showModal();};
 $('close-options').onclick=()=>$('options').close();
 $('jump-form').onsubmit=e=>{e.preventDefault();jump(Number($('jump-number').value));};
 $('spider-jump').onclick=()=>jump(1000);
 $('speed').onclick=()=>{speed=speed%3+1;save();ui();};
 $('undo').onclick=()=>{if(!history.length)return;stop();state=history.pop();redrawBoard();save();ui();pump();};
 $('reset').onclick=()=>start(level.index);
 $('next').onclick=()=>{if(!flights&&state.left===0&&level.index<api.COUNT)start(level.index+1);};
 loadButtons();
 let data;try{data=JSON.parse(localStorage.getItem(KEY));}catch(_){}
 if(data?.paceVersion===2&&[1,2,3].includes(data.speed))speed=data.speed;
 start(data?.index||1,data?.state);
})();
