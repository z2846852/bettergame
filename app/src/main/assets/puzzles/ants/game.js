(() => {
 'use strict';
 const api=window.AntNest,$=id=>document.getElementById(id),N='http://www.w3.org/2000/svg';
 const svg=$('board'),overlay=$('ant-overlay'), KEY='better-ant-nest-v1',W=360,H=288,hole=[180,264];
 const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
 const MAX_TRAIL=7,MAX_PER_PAD=4,SPACING_MS=560,FAST_MODE=20;
 const fastFinish=new Set();
 const pendingTiles=new Set(),slotInFlight=Array(api.SLOTS).fill(0);
 const nextDeparture=Array(api.SLOTS).fill(0);
 let nextPad=0;
 let level,state,history=[],timer=0,generation=0,flights=0,gateInFlight=0,gateShown=null,reserved=new Map(),speed=1,geom,tiles=[],actors,slotNodes=[],cols=[],liveText='';
 const S=(tag,values={})=>{const e=document.createElementNS(N,tag);for(const [k,v] of Object.entries(values))e.setAttribute(k,String(v));return e;};
 function save(){
  if(flights)return;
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
  actors=S('g',{id:'trail-actors','aria-hidden':'true'});overlay.replaceChildren(actors);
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
  const remaining=state.lockLeft+gateInFlight;
  if(!remaining){gateShown.g.remove();gateShown=null;return;}
  gateShown.t.textContent=String(remaining);
 }
 function actor(color){
  const c=api.COLORS[color],g=S('g'), cargo=S('rect',{x:-11,y:-5,width:8,height:8,rx:1.2,fill:c.hex,stroke:c.ink,'stroke-width':1});
  g.append(S('path',{d:'M-3 -2l-3 -5m4 4 1 -5m2 7 3 -5m-7 7-3 5m4-4 2 4m2-6 3 4M-6-1l-3-2m3 2-3 2',fill:'none',stroke:c.ink,'stroke-width':1.1,'stroke-linecap':'round'}));
  for(const [x,r] of [[-4,2.6],[0,2.7],[4.5,3.4]])g.append(S('circle',{cx:x,cy:0,r,fill:c.ink,stroke:c.hex,'stroke-width':.55}));
  g.append(S('circle',{cx:-5,cy:-.8,r:.65,fill:'#fff7ed'}),cargo);
  cargo.style.visibility='hidden';actors.append(g);
  return {g,cargo};
 }
 function bounds(){
  return [geom.x-3,geom.x+state.w*geom.cell+3,geom.y-3,geom.y+state.h*geom.cell+3];
 }
 function entry([x,y]){
  const [minX,maxX,minY,maxY]=bounds(),dist=[x-minX,maxX-x,y-minY,maxY-y];
  return dist.indexOf(Math.min(...dist));
 }
 function outside(point){
  const [x,y]=point,[minX,maxX,minY,maxY]=bounds(),side=entry(point);
  if(side===0)return [[minX,y],[minX,236],hole];
  if(side===1)return [[maxX,y],[maxX,236],hole];
  if(side===2){const k=x<W/2?minX:maxX;return [[x,minY],[k,minY],[k,236],hole];}
  return [[x,maxY],[x,236],hole];
 }
 function slotPoint(index){
  const rect=slotNodes[index].getBoundingClientRect(),matrix=svg.getScreenCTM();
  const at=svg.createSVGPoint();
  at.x=rect.left+rect.width/2;at.y=rect.top+rect.height/2;
  const p=at.matrixTransform(matrix.inverse());
  return [p.x,p.y];
 }
 function placeActor(g,x,y,angle){
  const m=svg.getScreenCTM(),frame=overlay.getBoundingClientRect();
  if(!m)return;
  const px=m.a*x+m.c*y+m.e-frame.left,py=m.b*x+m.d*y+m.f-frame.top;
  g.setAttribute('transform','translate('+px+' '+py+') rotate('+angle+') scale('+Math.hypot(m.a,m.b)+')');
 }
 function flight(job,stamp,departAt,spacing,lift,finish){
  const route=job.route.map(xy),rail=outside(route[route.length-1]);
  const way=route.concat(rail),approach=rail.slice(0,-1).reverse();
  const startAt=slotPoint(job.slot),mergeY=approach[0][1];
  // The nest is only a destination. Empty-handed ants come out of their
  // assigned staging square, join the edge trail, then enter reachable air.
  const nestBelow=hole[1]+20;
  const passX=Math.abs(startAt[0]-hole[0])<30?
   hole[0]+(job.slot<=2?-34:34):startAt[0];
  const forward=[startAt,[startAt[0],nestBelow],[passX,nestBelow],
   [passX,mergeY],...approach,...route.slice().reverse()];
  const points=forward.concat(way.slice(1));
  const work=actor(job.color), peel=tiles[job.i], segments=[];
  work.g.dataset.sourceSlot=job.slot;work.g.dataset.phase='queued';
  function stage(now){
   const behind=Math.max(0,Math.min(2.4,(departAt-now)/spacing))*9;
   placeActor(work.g,startAt[0],startAt[1]+behind,90);
  }
  stage(performance.now());
  let length=0,pick=0;
  for(let i=1;i<points.length;i++){
   const [a,b]=[points[i-1],points[i]];
   const n=Math.hypot(b[0]-a[0],b[1]-a[1]);
   if(n>0){segments.push({a,b,n,start:length});length+=n;}
   if(i===forward.length-1)pick=length;
  }
  const ms=Math.max(850,length*4.7)/speed;
  let lifted=false,finished=false;
  function complete(){
   if(finished)return;
   finished=true;fastFinish.delete(complete);work.g.remove();
   if(stamp!==generation)return;
   peel?.remove();
   if(!lifted){lifted=true;lift();}
   finish();
  }
  fastFinish.add(complete);
  function frame(now){
   if(finished)return;
   if(stamp!==generation){complete();return;}
   if(now<departAt){stage(now);requestAnimationFrame(frame);return;}
   if(work.g.dataset.phase==='queued')work.g.dataset.phase='outbound';
   const p=Math.min(1,(now-departAt)/ms), travel=p*length;
   if(!lifted&&travel>=pick){lifted=true;peel?.remove();work.cargo.style.visibility='visible';work.g.dataset.phase='return';lift();}
   const seg=segments.find(x=>x.start+x.n>=travel)??segments[segments.length-1];
   if(seg){
    const a=(travel-seg.start)/seg.n,dx=seg.b[0]-seg.a[0],dy=seg.b[1]-seg.a[1];
    // Outbound and returning ants follow two narrow tracks on the same path.
    const edge=Math.min(1,travel/10,(length-travel)/10,Math.abs(pick-travel)/8)*1.6;
    const px=seg.a[0]+a*dx-dy/seg.n*edge,py=seg.a[1]+a*dy+dx/seg.n*edge;
    placeActor(work.g,px,py,Math.atan2(dy,dx)*180/Math.PI-180);
   }
   if(p<1)requestAnimationFrame(frame);
   else complete();
  }
  requestAnimationFrame(frame);
 }
 function ui(){
  const phase=api.status(state),shown=flights?'working':phase;
  const exposed=new Set(api.reachable(state,{blocked:pendingTiles,holdGate:gateInFlight>0}).order.map(i=>state.board[i]));
  $('picture').textContent=level.name;$('level').textContent='第 '+level.index+' / '+api.COUNT+' 关';
  $('count').textContent='还剩 '+(state.left+flights)+' 块';
  const percent=Math.round(100*(state.total-state.left-flights)/state.total);
  $('pct').textContent=percent+'%';$('progress').style.width=percent+'%';
  $('capacity').textContent=(state.slots.filter(Boolean).length+reserved.size)+' / '+api.SLOTS;
  $('undo').disabled=!history.length;$('next').hidden=shown!=='won'||level.index>=api.COUNT;
  $('speed').textContent='速度 '+speed+'×';
  const words={working:'蚂蚁正在搬运',ready:state.lockLeft?(state.slots.some(x=>x?.color===2&&!exposed.has(2))?'绿蚂蚁够不着：先搬开外侧积木':'蜘蛛锁：把 30 块够得着的绿色积木搬回洞里'):state.slots.some(Boolean)?'有队伍在等路，试试另一列':'先选一队能搬外层积木的蚂蚁',stuck:'路堵死了：没有队伍能搬。撤销一步，或重来。',won:'全部搬进蚁穴，过关！'};
  if(words[shown]!==liveText){liveText=words[shown];$('status').textContent=liveText;$('status').className=shown;}
  slotNodes.forEach((el,i)=>{
   const x=state.slots[i],returning=reserved.get(i),wait=x&&!exposed.has(x.color);
   el.className=(x||returning)?'slot team'+(wait?' waiting':''):'slot';
   buttonColors(el,x?.color??returning?.color);
   if(x)token(el,x.color,x.left);else el.textContent=returning?'回巢':'–';
   el.setAttribute('aria-label',x?api.COLORS[x.color].name+'剩 '+x.left+' 块'+(wait?'，等待通路':''):returning?'搬运中的蚂蚁正在回巢':'空位');
  });
  cols.forEach(({button,preview},i)=>{
   const [x,after]=state.queues[i];
   button.className=x?'box':'box empty';buttonColors(button,x?.color);
   button.disabled=!x||state.slots.filter(Boolean).length+reserved.size===api.SLOTS||phase==='won'||(phase==='stuck'&&!flights);
   if(x)token(button,x.color,x.count);else button.textContent='空';
   button.setAttribute('aria-label',x?'第 '+(i+1)+' 列，'+api.COLORS[x.color].name+' '+x.count+' 只蚂蚁':'第 '+(i+1)+' 列已空');
   buttonColors(preview,after?.color);
   if(after)token(preview,after.color,after.count);else preview.textContent='–';
  });
 }
 function pump(){
  if(timer||flights>=MAX_TRAIL)return;
  const stamp=generation;
  timer=setTimeout(()=>{
   timer=0;if(stamp!==generation)return;
   if((motion.matches||speed>=FAST_MODE)&&!flights){
    // Fast-forward draws settled puzzle states instead of hundreds of
    // sprites, but uses the same reachability, slots and lock accounting.
    const instant=api.settle(state,speed>=FAST_MODE?Math.max(2,Math.floor(speed/10)):16);
    for(const job of instant)tiles[job.i]?.remove();
    repaintGate();save();ui();
    if(instant.length)pump();return;
   }
   let job;
   // Fill each pad's actual launch queue quickly, but release the workers
   // one at a time on that pad's own clock; blocked pads reserve no workers.
   for(let offset=0;offset<api.SLOTS;offset++){
    const slot=(nextPad+offset)%api.SLOTS;
    if(slotInFlight[slot]>=MAX_PER_PAD)continue;
    [job]=api.settle(state,1,{
     slot,blocked:pendingTiles,holdGate:gateInFlight>0
    });
    if(job){
     nextPad=(slot+1)%api.SLOTS;break;
    }
   }
   if(!job){ui();return;}
   flights++;slotInFlight[job.slot]++;if(job.gateTile)gateInFlight++;
   pendingTiles.add(job.i);
   if(!state.slots[job.slot])reserved.set(job.slot,job);
   repaintGate();ui();
   const spacing=SPACING_MS/speed,departAt=Math.max(performance.now(),nextDeparture[job.slot]);
   nextDeparture[job.slot]=departAt+spacing;
   flight(job,stamp,departAt,spacing,()=>{
    pendingTiles.delete(job.i);pump();
   },()=>{
    if(stamp!==generation)return;
    pendingTiles.delete(job.i);flights--;slotInFlight[job.slot]--;
    if(!slotInFlight[job.slot])reserved.delete(job.slot);
    if(job.gateTile){gateInFlight--;repaintGate();}
    ui();if(!flights)save();pump();
   });
   pump();
  },speed>=FAST_MODE?55:motion.matches?4:75/speed);
 }
 function stop(){
  clearTimeout(timer);timer=0;generation++;flights=gateInFlight=0;
  pendingTiles.clear();slotInFlight.fill(0);reserved.clear();fastFinish.clear();nextDeparture.fill(0);nextPad=0;
 }
 function tap(i){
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
  if(l.lock&&(s.gateVersion!==2||!Number.isInteger(s.lockLeft)||s.lockLeft<0||s.lockLeft>30||
     !Array.isArray(s.gate)||s.gate.length!==l.gate.length||!s.gate.every((i,k)=>i===l.gate[k])))return false;
  if(!l.lock&&s.lockLeft)return false;
  if(s.w!==l.w||s.h!==l.h||s.total!==l.tiles||s.board?.length!==l.board.length||s.slots?.length!==api.SLOTS||s.queues?.length!==api.COLS)return false;
  const remaining=Array(api.COLORS.length).fill(0);
  for(let i=0;i<s.board.length;i++){const c=s.board[i];if(c===-1)continue;if(c!==l.board[i])return false;remaining[c]++;}
  if(l.lock&&remaining[2]!==s.lockLeft)return false;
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
 function syncSpeedPicker(){
  $('speed-range').value=String(speed);
  $('speed-value').value=String(speed);
  for(const b of $('speed-presets').querySelectorAll('button'))b.setAttribute('aria-pressed',String(Number(b.dataset.speed)===speed));
 }
 function changeSpeed(value){
  const n=Number(value);
  if(!Number.isInteger(n)||n<1||n>100)return;
  speed=n;syncSpeedPicker();
  clearTimeout(timer);timer=0;
  if(speed>=FAST_MODE)for(const finish of [...fastFinish])finish();
  if(!flights)nextDeparture.fill(0);
  save();ui();pump();
 }
 $('speed').onclick=()=>{syncSpeedPicker();$('speed-options').showModal();};
 $('close-speed').onclick=()=>$('speed-options').close();
 $('speed-range').oninput=e=>changeSpeed(e.target.value);
 $('speed-value').onchange=e=>{changeSpeed(e.target.value);syncSpeedPicker();};
 for(const b of $('speed-presets').querySelectorAll('button'))b.onclick=()=>{changeSpeed(b.dataset.speed);$('speed-options').close();};
 $('undo').onclick=()=>{if(!history.length)return;stop();state=history.pop();redrawBoard();save();ui();pump();};
 $('reset').onclick=()=>start(level.index);
 $('next').onclick=()=>{if(!flights&&state.left===0&&level.index<api.COUNT)start(level.index+1);};
 loadButtons();
 let data;try{data=JSON.parse(localStorage.getItem(KEY));}catch(_){}
 if(data?.paceVersion===2&&Number.isInteger(data.speed)&&data.speed>=1&&data.speed<=100)speed=data.speed;
 start(data?.index||1,data?.state);
})();
