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
   {name:'墨青',hex:'#5da99e',ink:'#244d4b',mark:'⬟'}
  ];
  function rng(seed){
   let s=Math.imul(seed+1,0x9e3779b1)>>>0;
   return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
  }
  function frontier(board,w,h){
   // Flood fill the connected air, not holes sealed behind an unbroken wall.
   const parent=new Int32Array(board.length);parent.fill(-2);
   const access=new Int32Array(board.length);access.fill(-2);
   const order=[], queue=[];
   const reveal=(i,from)=>{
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
    left:level.tiles,total:level.tiles};
  }
  function clone(s){
   return {...s,board:s.board.slice(),queues:s.queues.map(q=>q.slice()),slots:s.slots.map(x=>x?{...x}:null)};
  }
  function dispatch(s,col,reserved=new Set()){
   const slot=s.slots.findIndex((slot,i)=>!slot&&!reserved.has(i));
   if(!Number.isInteger(col)||!s.queues[col]?.length||slot<0||s.left===0)return false;
   const box=s.queues[col].shift();s.slots[slot]={...box,left:box.count};return true;
  }
  function settle(s,cap=4){
   const jobs=[],f=frontier(s.board,s.w,s.h);
   for(let j=0;j<cap;j++){
    let slot=-1,i=-1;
    for(let delta=0;delta<SLOTS;delta++){
     const k=(j+delta)%SLOTS, team=s.slots[k];
     if(!team)continue;
     i=f.order.find(at=>s.board[at]===team.color)??-1;
     if(i>=0){slot=k;break;}
    }
    if(slot<0)break;
    const team=s.slots[slot], color=team.color;
    s.board[i]=-1;s.left--;team.left--;
    if(team.left===0)s.slots[slot]=null;
    jobs.push({i,slot,color,route:f.route(i)});
   }
   return jobs;
  }
  function status(s){
   if(!s.left)return 'won';
   if(!s.slots.some(Boolean))return s.queues.some(q=>q.length)?'ready':'stuck';
   const possible=frontier(s.board,s.w,s.h).order.some(i=>s.slots.some(x=>x?.color===s.board[i]));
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
  function generate(index){
   const n=Math.max(1,Math.min(COUNT,Math.floor(Number(index)||1)));
   for(let salt=0;salt<12;salt++){
    const level=levelCandidate(n,salt);
    if(verify(level))return level;
   }
   // A single color per shell is independently clearable in canonical order.
   return {...levelCandidate(n,0,true),fallback:true};
  }
  return {COUNT,COLORS,SLOTS,COLS,frontier,newState,clone,dispatch,settle,status,generate,verify};
});
