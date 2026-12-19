/* Original offline ant puzzle. Each committed batch conserves its exact tile quota. */
(function(root, factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.AntNest=api;
})(globalThis,function(){
  'use strict';
  const COUNT=1200, SLOTS=5, COLS=3;
  const COLORS=[
   {name:'莓红',hex:'#f1758f',ink:'#622642',mark:'●'},
   {name:'湖蓝',hex:'#62bde9',ink:'#224d69',mark:'◆'},
   {name:'苔绿',hex:'#93c86b',ink:'#2c5028',mark:'▲'},
   {name:'蜜黄',hex:'#fac46e',ink:'#643e1c',mark:'✦'},
   {name:'藤紫',hex:'#b99ae8',ink:'#53377e',mark:'■'},
   {name:'橘棕',hex:'#e7905f',ink:'#63381f',mark:'✚'},
   {name:'奶白',hex:'#efe5ca',ink:'#574626',mark:'○'},
   {name:'墨青',hex:'#5da99e',ink:'#244d4b',mark:'⬟'},
   {name:'墨黑',hex:'#474258',ink:'#fff4e6',mark:'◉'},
   {name:'亮粉',hex:'#e54ac9',ink:'#5a1852',mark:'✿'},
   {name:'浅粉',hex:'#f4b7e8',ink:'#602c5a',mark:'❀'},
   {name:'雪白',hex:'#faf8ff',ink:'#524a62',mark:'□'},
   {name:'亮蓝',hex:'#338cec',ink:'#102745',mark:'▰'}
  ];
  function rng(seed){
   let s=Math.imul(seed+1,0x9e3779b1)>>>0;
   return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
  }
  function frontier(board,w,h,guard){
   // Flood fill the connected air, not holes sealed behind an unbroken wall.
   const parent=new Int32Array(board.length);parent.fill(-2);
   const access=new Int32Array(board.length);access.fill(-2);
   const order=[], queue=[];
   const reveal=(i,from)=>{
    if(guard?.has(i))return;
    if(board[i]<0){if(parent[i]===-2){parent[i]=from;queue.push(i);}}
    else if(access[i]===-2){access[i]=from;order.push(i);}
   };
   for(let x=0;x<w;x++){reveal(x,-1);reveal((h-1)*w+x,-1);}
   for(let y=1;y<h-1;y++){reveal(y*w,-1);reveal(y*w+w-1,-1);}
   for(let p=0;p<queue.length;p++){
    const i=queue[p], x=i%w, y=(i/w)|0;
    if(x>0)reveal(i-1,i);if(x+1<w)reveal(i+1,i);
    if(y>0)reveal(i-w,i);if(y+1<h)reveal(i+w,i);
   }
   return {order,route(i){
    const path=[i];for(let k=access[i];k>=0;k=parent[k])path.push(k);return path;
   }};
  }
  function newState(level){
   return {board:level.board.slice(),w:level.w,h:level.h,
    queues:level.queues.map(q=>q.slice()),slots:Array(SLOTS).fill(null),
    left:level.tiles,total:level.tiles,lockLeft:level.lock?30:0,gate:level.gate??[],gateVersion:level.lock?2:0};
  }
  function clone(s){
   return {...s,board:s.board.slice(),queues:s.queues.map(q=>q.slice()),slots:s.slots.map(x=>x?{...x}:null)};
  }
  function dispatch(s,col,reserved=new Set()){
   const slot=s.slots.findIndex((slot,i)=>!slot&&!reserved.has(i));
   if(!Number.isInteger(col)||!s.queues[col]?.length||slot<0||s.left===0)return false;
   const box=s.queues[col].shift();s.slots[slot]={...box,left:box.count};return true;
  }
  function scout(s,options={}){
   const edge=reachable(s,options).order, bins=Array(COLORS.length).fill(0);
   for(const i of edge)bins[s.board[i]]++;
   return s.queues.map(q=>q.length?{color:q[0].color,count:q[0].count,
    open:Math.min(q[0].count,bins[q[0].color])}:null);
  }
  function canRecall(s,slot,edge=reachable(s).order){
   return !s.recallUsed&&Number.isInteger(slot)&&!!s.slots[slot]&&s.left>0&&
     !edge.some(i=>s.board[i]===s.slots[slot].color);
  }
  // Single optional recovery per board: keep all remaining tile quota and send
  // the waiting team to the shortest column's tail; do not reset the puzzle.
  function recall(s,slot){
   if(!canRecall(s,slot))return null;
   let col=0;for(let i=1;i<COLS;i++)if(s.queues[i].length<s.queues[col].length)col=i;
   const {color,left}=s.slots[slot];
   s.queues[col].push({color,count:left});s.slots[slot]=null;s.recallUsed=true;
   return {col,color,count:left};
  }
  function reachable(s,options={}){
   const guard=s.lockLeft||options.holdGate?new Set(s.gate):new Set();
   for(const i of options.blocked??[])guard.add(i);
   return frontier(s.board,s.w,s.h,guard.size?guard:null);
  }
  function settle(s,cap=4,options={}){
   const jobs=[],f=reachable(s,options),canonical=options.blocked?.size?reachable(s,{holdGate:options.holdGate}):f;
   const available=canonical===f?null:new Set(f.order);
   for(let j=0;j<cap;j++){
    let slot=-1,i=-1;
    for(let delta=0;delta<SLOTS;delta++){
     const k=(j+delta)%SLOTS, team=s.slots[k];
     if(!team||(options.slot!=null&&options.slot!==k))continue;
     i=canonical.order.find(at=>s.board[at]===team.color)??-1;
     if(i<0)continue;
     // Refusing an entrance pauses the line; it must not reorder the
     // engine's chosen team or target and change how a puzzle unfolds.
     if((available&&!available.has(i))||(options.useRoute&&!options.useRoute(f.route(i))))break;
     slot=k;break;
    }
    if(slot<0)break;
    const team=s.slots[slot], color=team.color;
    s.board[i]=-1;s.left--;team.left--;
    const gateTile=s.lockLeft>0&&color===2;
    if(gateTile)s.lockLeft--;
    if(team.left===0)s.slots[slot]=null;
    jobs.push({i,slot,color,gateTile,route:f.route(i)});
   }
   return jobs;
  }
  function status(s){
   if(!s.left)return 'won';
   if(!s.slots.some(Boolean))return s.queues.some(q=>q.length)?'ready':'stuck';
   const possible=reachable(s).order.some(i=>s.slots.some(x=>x?.color===s.board[i]));
   if(possible)return 'working';
   return s.slots.every(Boolean)||!s.queues.some(q=>q.length)?'stuck':'ready';
  }
  const DESIGNS=['海岛信笺','月光小屋','小海龟','风筝','贝壳','小鲸'];
  function shape(mode,x,y){
   switch(mode){
    case 0:return Math.abs(x)<(.88-.15*Math.abs(y))&&Math.abs(y)<(.77-.08*Math.abs(x));
    case 1:return (y>-.14&&y<.85&&Math.abs(x)<.70)||(y<=-.14&&y>-.90&&Math.abs(x)<1.04+y*.94);
    case 2:return x*x/.48+y*y/.48<1||((x-.73)**2+(y+.02)**2<.12)||((Math.abs(x)-.48)**2+(Math.abs(y)-.63)**2<.09);
    case 3:return Math.abs(x)*.87+Math.abs(y)*.92<.87||((x-.20+(y-.45)*.7)**2<.014&&y>.42&&y<.98);
    case 4:return y<.50&&y>-.79&&x*x+(y+.11)**2<.86&&Math.abs(x)<.93-(y+.1)*.47;
    default:return ((x+.17)**2/.69+(y-.02)**2/.40<1)||(x>.51&&Math.abs(y+.15)<(x-.36)*.71&&x<.99);
   }
  }
  function levelCandidate(index, salt, safe=false){
   const r=rng(index+salt*COUNT), mode=(index-1)%DESIGNS.length;
   const side=index<=5?10+index:Math.min(27,14+Math.floor(Math.sqrt(index)*.36));
   const w=side+Math.floor(r()*4),h=side+Math.floor(r()*3)-1;
   const draft=Array(w*h).fill(-1), board=draft.slice();
   const skew=(r()-.5)*.28, flip=r()<.5?-1:1;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const yy=(2*y+1)/h-1, xx=((2*x+1)/w-1+yy*skew)*flip;
    if(shape(mode,xx,yy))draft[y*w+x]=0;
   }
   const palette=[0,1,2,3,4,5,6,7];
   for(let i=palette.length-1;i>0;i--){const j=(r()*(i+1))|0;[palette[i],palette[j]]=[palette[j],palette[i]];}
   const used=index<=3?5:index<24?7:8, queues=[[],[],[]], plan=[];
   let tiles=0, n=0, depth=0, outer=frontier(draft,w,h).order;
   while(outer.length){
    // Material is laid in complete outside-in shells. Assign neighbouring pieces
    // in a sweep so the board reads as pixel art, not salt-and-pepper noise.
    const order=outer.slice().sort((a,b)=>{
     const ax=a%w-w/2,ay=(a/w|0)-h/2,bx=b%w-w/2,by=(b/w|0)-h/2;
     return Math.atan2(ay,ax)-Math.atan2(by,bx);
    });
    const pivot=(r()*order.length)|0;
    const cells=order.slice(pivot).concat(order.slice(0,pivot));
    for(let k=0;k<cells.length;){
     const count=Math.min(cells.length-k,(index<=5?4:7)+(r()*(index<24?8:14)|0));
     const color=palette[(safe?depth:n)%used];const col=n===0?0:(r()*COLS)|0;
     const item={color,count};queues[col].push(item);plan.push(col);n++;
     for(let j=k;j<k+count;j++){const i=cells[j];board[i]=color;draft[i]=-1;tiles++;}
     k+=count;
    }
    depth++;outer=frontier(draft,w,h).order;
   }
   return {index,name:DESIGNS[mode],w,h,board,queues,tiles,plan};
  }
  function verify(level){
   const s=newState(level);
   for(const col of level.plan){
    if(!dispatch(s,col))return false;
    while(settle(s,12).length){}
   }
   return s.left===0&&s.slots.every(x=>x===null);
  }
  function spiderBoard(){
   const w=45,h=31,board=Array(w*h).fill(-1),queues=[[],[],[]],plan=[];
   const left=[22,22,20,19,14,9,8,7,6,5,4,4,4,3,3,2,2,2,1,1,1,1,1,1,1,2,2,3,4,5,6];
   const inner=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,9,11,13,15,17,19,20];
   function inside(x,y){
    if(y<0||y>=h)return false;
    const d=Math.min(x,w-1-x);
    if(y<2)return x>=21-y&&x<=24+y;
    if(y<4)return x>=left[y]&&x<=w-left[y]-1;
    if(y<24)return d>=left[y];
    return d>=left[y]&&d<Math.max(8,23-inner[y]);
   }
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(!inside(x,y))continue;
    const d=Math.min(x,w-1-x);
    let c=11;
    if(y<5)c=y===2?12:4;
    else if(y<8)c=(x+y)%7<4?9:10;
    if(y>=8&&y<=11&&x>=17&&x<=28)c=y===11?3:10;
    if(y>=19)c=y>=22?6:(x%4===1?6:11);
    if(y>=17&&d<11)c=(y+d)%7<3?10:9;
    if(y>=22&&d<7)c=10;
    if(y>=25&&d>=6)c=9;
    // D-pad, four face buttons, two dark teal analog sticks and a logo.
    if((Math.abs(x-12)<=1&&Math.abs(y-15)<=4)||(Math.abs(x-12)<=3&&Math.abs(y-15)<=1))c=12;
    for(const [bx,by,color] of [[34,12,4],[31,15,3],[37,15,5],[34,18,2]]){
     if(Math.abs(x-bx)+Math.abs(y-by)<=2)c=color;
    }
    for(const bx of [17,28]){
     const q=(x-bx)**2+(y-21)**2;
     if(q<8)c=q<3?7:2;
    }
    if(x>20&&x<25&&y>12&&y<17)c=12;
    if(!inside(x-1,y)||!inside(x+1,y)||!inside(x,y-1)||!inside(x,y+1))c=8;
    board[y*w+x]=c;
   }
   // Leaf-green has exactly 30 collectible tiles: part of the bottom rim,
   // then two analog-stick clusters initially shielded by neighbouring colors.
   // All other greenery is teal, so only these real tiles fund the spider lock.
   const candidates=[];
   for(let i=0;i<board.length;i++)if(board[i]===2){board[i]=7;candidates.push(i);}
   const greens=new Set();
   for(let y=18;y<=25;y++)for(let x of [2,3,41,42]){
    const i=y*w+x;if(board[i]>=0&&greens.size<12)greens.add(i);
   }
   const middle=candidates.slice().sort((a,b)=>{
    const rank=i=>Math.abs((i/w|0)-21)*50+Math.min(Math.abs(i%w-17),Math.abs(i%w-28));
    return rank(a)-rank(b);
   });
   for(const i of middle)if(greens.size<30)greens.add(i);
   if(greens.size<30)for(let y=19;y<=23;y++)for(let x of [16,17,18,27,28,29]){
    const i=y*w+x;if(board[i]>=0&&greens.size<30)greens.add(i);
   }
   if(greens.size!==30)throw new Error('Spider art must have 30 green blocks');
   for(const i of greens)board[i]=2;
   const gate=[];
   for(let y=17;y<=23;y++)for(let x=20;x<=24;x++)gate.push(y*w+x);
   const tiles=board.filter(c=>c>=0).length;
   const level={index:1000,name:'蜘蛛锁 · 霓虹手柄',w,h,board,tiles,queues,plan,lock:true,gate};
   const r=rng(9917);
   const sim=newState(level);
   for(let col=0;col<COLS;col++){
    const team={color:2,count:10};queues[col].push(team);plan.push(col);
    sim.queues[col].push(team);dispatch(sim,col);while(settle(sim,1).length){}
   }
   while(sim.left){
    const open=reachable(sim).order.filter(i=>sim.board[i]!==2);
    if(!open.length)throw new Error('Controller lock has no reachable route');
    const color=sim.board[open[0]],count=Math.min(18,open.filter(i=>sim.board[i]===color).length);
    const col=(r()*COLS)|0,item={color,count};
    queues[col].push(item);plan.push(col);
    sim.queues[col].push(item);
    if(!dispatch(sim,col))throw new Error('Controller plan filled the staging area');
    while(settle(sim,1).length){}
   }
   return level;
  }
  function generate(index){
   const n=Math.max(1,Math.min(COUNT,Math.floor(Number(index)||1)));
   if(n===1000)return spiderBoard();
   for(let salt=0;salt<12;salt++){
    const level=levelCandidate(n,salt);
    if(verify(level))return level;
   }
   // A single color per shell is independently clearable in canonical order.
   return {...levelCandidate(n,0,true),fallback:true};
  }
  return {COUNT,COLORS,SLOTS,COLS,frontier,newState,clone,dispatch,scout,canRecall,recall,reachable,settle,status,generate,verify};
});
