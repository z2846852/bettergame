/* Offline, seeded six-wave encounter deck. The campaign in levels.js is unchanged.
   Density grows the shoals. It must never duplicate shooters, bosses or warnings. */
(function (root) {
  'use strict';
  const V2 = root.V2 || (root.V2 = {});
  const cap = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const val = (x, fallback) => Number.isFinite(x) ? x : fallback;
  const deck = Object.freeze({
    fuse:   {name:'引线花园', tip:'找带闪电的爆胞，击破一只就能清出一片空位。', form:'fan', roles:['volatile','mote','volatile','volatile']},
    ribbon: {name:'剪影双潮', tip:'两翼的细梭交错入场；先走空侧，等箭头瞄准线锁定再横移。', form:'braid', roles:['volatile','dart','volatile','mote']},
    guard:  {name:'碎盾航道', tip:'蓝盾护住两名邻居。绕开前排打六角盾囊，保护会一并消失。', form:'wedge', roles:['bulwark','volatile','bulwark','mote']},
    prism:  {name:'折光裂隙', tip:'留意紫色棱晶的瞄准线；站在边缘诱导三连弹，再从中间切回。', form:'braid', roles:['prism','volatile','dart','prism']},
    garden: {name:'浮灯驳船', tip:'金色浮灯会横穿上方。击破能扫除附近敌弹并掉落能量；错过不增加侵蚀。', form:'wedge', roles:['lantern','volatile','medic','volatile']},
    harbor: {name:'回流浅滩', tip:'轻潮孢漏过不增加侵蚀，追着金色浮灯补能量，准备下一波。', form:'fan', roles:['volatile','lantern','volatile','mote']},
    alarm:  {name:'红线急流', tip:'盾囊护送棱晶入场。先拆掉护卫，再侧移避开已经锁定的弹道。', form:'wedge', roles:['bulwark','prism','volatile','dart']},
    crown:  {name:'潮眼母巢', tip:'母巢预警锁定后再移动。支援小群从侧翼来，别为追小怪放弃安全空隙。', form:'fan', roles:['volatile','mote','volatile','lantern']}
  });

  // Local deterministic streams: changing GM density does not reroll lanes, role
  // positions or route. Never sample the world's combat/proc RNG to build a wave.
  function stream(seed, n) {
    let state=(Math.imul((val(seed,1)>>>0)^0xa341316c,0x85ebca6b) ^ Math.imul(n,0x9e3779b1))>>>0;
    return () => { state=(state+0x6d2b79f5)>>>0; let z=state;
      z=Math.imul(z^(z>>>15),z|1);z^=z+Math.imul(z^(z>>>7),z|61);return ((z^(z>>>14))>>>0)/4294967296; };
  }
  const decks=[['fuse'],['ribbon','guard','garden'],['garden','prism','guard'],
    ['prism','garden','ribbon'],['guard','prism','ribbon']];
  // A seeded rotation makes the first two ordinary post-tutorial sectors distinct.
  function select(o, n, boss) {
    if(boss) return 'crown';
    if(n===1) return 'fuse';
    if(o.encounter==='safe') return 'harbor';
    if(o.encounter==='risk') return 'alarm';
    const names=decks[(n-1)%decks.length], rng=stream(o.seed,17);
    return names[Math.floor(rng()*names.length)];
  }

  function wave(o={}) {
    const total=cap(Math.trunc(val(o.total,6)),2,18), n=cap(Math.trunc(val(o.wave,1)),1,total);
    const density=cap(val(o.density,1),.5,3), pressure=cap(val(o.pressure,1),.8,1.3);
    const boss=n===total, key=select(o,n,boss), cfg=deck[key], rng=stream(o.seed,n);
    const mirror=rng()<.5?-1:1, spawns=[];
    // A soft-risk route increases ballistic pressure, a sheltered route buys time.
    // The GM slider changes cadence but never shortens any attack's tell.
    const risk=key==='alarm', safe=key==='harbor';
    const beats=boss?9:n===1?3:n===2?6:Math.min(12,6+n);
    const period=(boss?3.35:n===1?2.85:risk?2.40:safe?2.72:2.60)/pressure;
    const baseShoal=boss?7:n===1?10:11+(n-1)+(risk?3:safe?-2:0);
    const anchors=cfg.form==='braid'?[107,358,130,345,225]:
      cfg.form==='wedge'?[192,315,135,272,166]:[230,135,338,190,307];
    const spawn=(at,type,x,props={})=>spawns.push(Object.assign({
      at:Math.round(at*1000)/1000,type,x:Math.round(cap(x,20,460)),breachCost:type==='drift'||type==='lantern'?0:1
    },props));
    // Boss arrives at the turn, after the player has used a completed build
    // against a real escort; pressure continues during the boss fight.
    if(boss) spawn(9.0/pressure,'queen',240,{hp:980});
    let ambient=0;
    for(let i=0;i<beats;i++){
      const tc=.15+i*period+(n>1&&i>=Math.ceil(beats/2)?1.2:0);
      let center=anchors[i%anchors.length]+(rng()-.5)*28;
      if(mirror<0)center=480-center;
      const finale=!boss&&n>1&&i>=Math.ceil(beats*.6);
      // In the second passage the shoal opens into flanks, then comes
      // back together. Reposition, or save a burst for the converging pack.
      if(finale)center=480-center;
      const side=center>240?-1:1;
      const sway=(rng()-.5)*6;
      const lead=cfg.roles[(i+(finale?1:0))%cfg.roles.length];
      spawn(tc,lead,center,{entryY:125, ...(lead==='lantern'?{travel:side}:{})});
      // Courier/elite tells retain their own spacing independent of spawn density.
      if((risk||n===5)&&!boss&&i===2)spawn(tc+.36,'medic',center+side*54,{entryY:165});
      const packCount=Math.max(3,Math.round(baseShoal*density*(i===0&&boss?.68:1)));
      const cols=cfg.form==='braid'?5:6;
      for(let j=0;j<packCount;j++){
        const col=j%cols, row=Math.floor(j/cols), centered=col-(cols-1)/2;
        const spacing=cfg.form==='braid'?18:22;
        let x=center+centered*spacing;
        let stagger=Math.abs(centered)*.036;
        if(cfg.form==='wedge'){x+=side*(row%3)*7;stagger=Math.abs(centered)*.075;}
        if(cfg.form==='braid'){x+=side*(row%3)*8;stagger=col*.055;}
        spawn(tc+.08+row*.20+stagger,'drift',x,{flow:cfg.form==='braid'?side*1.9:side*.62,
          phaseOffset:col*.23+sway,entryY:150+(row%3)*11,breachCost:0});
      }
      ambient+=packCount;
      // Cross-currents start while the leading shoal is still being cleared.
      // Their sparse silhouettes stay well outside the lead volatile's blast:
      // a skilful pilot can now sweep two working flanks instead of just
      // camping the instant-clear target and watching an empty screen.
      if(n>=2){
        const feed=Math.max(2,Math.round((n===2?4:risk?6:boss?8:6+(n-3))*density));
        const streaks=n===2?1:2;
        for(let j=0;j<feed*streaks;j++){
          const streak=j<feed?0:1, slot=j%feed;
          // Alternate the open side on every beat; the second streak follows
          // its own lane. Both stay out of the middle, leaving a retreat path.
          const left=(center>=240)===(streak===0);
          const satelliteX=(left?70:410)+(slot%5-2)*16;
          const stagger=(slot%5)*.037+Math.floor(slot/5)*.10;
          const delay=(streak===0?.30:.66)*period;
          spawn(tc+delay+stagger,'drift',satelliteX,{
            flow:left?.35:-.35,phaseOffset:slot*.43+sway,
            speed:105,entryY:130+(slot%5)*17,breachCost:0,crossCurrent:true});
        }
        ambient+=feed*streaks;
      }
    }
    // Interceptors are deliberately NOT in the shoal: a fleet parked in the
    // centre has to choose a wing. A patrol stops once, marks the player's
    // current lane and fires one dodgeable shot; missing one costs one breach.
    // Density never multiplies these high-priority targets or player projectiles.
    const patrols=n<3?0:safe?2:risk?5:boss?4:3;
    for(let j=0;j<patrols;j++){
      const left=(j+(mirror>0?1:0))%2===0;
      const x=left?48+5*(j%3):432-5*(j%3);
      spawn((boss?3.0:1.5)+j*(beats-1)*period/patrols,'skate',x);
    }
    spawns.sort((a,b)=>a.at-b.at);
    return {key,name:cfg.name,label:cfg.name,tip:cfg.tip+(patrols?' · 留意两侧：双箭巡哨会点射，漏过算侵蚀。':''),spawns,
      duration: +(spawns[spawns.length-1].at+(boss?12:n===1?5.7:7.4)).toFixed(2),
      statistics:{ambient,priority:spawns.length-ambient,boss,beats,density,pressure}};
  }

  // Survivor expedition director. The arena, not leaked enemies, defines this
  // mode: packs converge from screen edges, elites telegraph, sectors advance
  // on battle time. The legacy short wave generator stays available to replays.
  const SECTOR_SECONDS=80;
  const ROUND_ROLES=[
    ['volatile','volatile','mote','lantern'],
    ['dart','volatile','bulwark','volatile','lantern'],
    ['prism','volatile','skate','medic','volatile','lantern'],
    ['skate','medic','volatile','prism','volatile','lantern'],
    ['bulwark','prism','volatile','dart','medic','lantern'],
    ['volatile','skate','lantern','prism','volatile']
  ];
  const SURVIVOR_TIPS=[
    '朝金色爆核移动，自动射击会把整簇小怪一起引爆；绕回来收经验。',
    '侧翼出现冲锋者；橙色瞄准线锁定后再横移。',
    '两侧潮群会合时穿过前方缺口；紫色晶体会射出扇形弹。',
    '击破绿色补给者，再打精英；预警出现后别折返。',
    '密集队列之间始终留有退路，移动到两队交界处引爆。',
    '终局母巢有扇形、双闸与环射三种预警，留下空间再追击。'
  ];
  function survivorWave(o={}){
    const total=cap(Math.trunc(val(o.total,6)),2,18),n=cap(Math.trunc(val(o.wave,1)),1,total);
    const density=cap(val(o.density,1),.5,3),pressure=cap(val(o.pressure,1),.8,1.3);
    const boss=n===total, key=select(o,n,boss),cfg=deck[key],rng=stream(o.seed,190+n);
    const risk=o.encounter==='risk',safe=o.encounter==='safe',depth=Math.min(n-1,5);
    const roles=ROUND_ROLES[Math.min(5,depth)],spawns=[],mirror=rng()<.5;
    const duration=o.fast?50:SECTOR_SECONDS, stamp=t=>Math.round(t*1000)/1000;
    const put=(t,type,x,y,params={})=>{
      const s=Object.assign({at:stamp(t),type,x:Math.round(cap(x,12,468)),y:Math.round(cap(y,14,785)),
        survivor:true,breachCost:0},params);
      spawns.push(s);return s;
    };
    // Spawn visible clusters with a safe ship-sized escape corridor. Some of the
    // initial pack is directly in front of the starter weapon; both flanks are
    // real targets, not inert decorations. No offscreen travel/loading screen.
    if(n===1){
      const clusters=[[240,398],[79,489],[398,476],[77,305],[394,303]];
      for(let k=0;k<clusters.length;k++){
        const [cx,cy]=clusters[k],count=Math.max(2,Math.round((k<3?6:4)*density));
        for(let j=0;j<count;j++){
          const col=(j%3)-1,row=Math.floor(j/3);
          put(0,'drift',cx+col*24+(row%2?9:0),cy+(row%5)*18+(j%3===1?-9:0),
            {hp:7,speed:21+k*2,flow:cx<240?1:-1,phaseOffset:k+j*.34,ttl:21,opening:true});
        }
      }
      for(const [x,y] of [[240,451],[81,443]])put(0,'volatile',x,y,{hp:10,speed:19,ttl:22,opening:true});
    }
    // Four entry geometries: falling shoal, lateral ribbon, split jaws and a
    // comb with a navigable gap. A minority of weak flankers reach the rear,
    // so the player gets a reason to steer rather than camp a forward lane.
    const cadence=(2.42-depth*.10)/pressure;
    let beats=0;
    for(let beat=0,t=n===1?.76:0;t<duration-1.8;beat++,t=(n===1?.76:0)+beat*cadence){
      if(boss && t>=67 && t<72)continue; // short intake of breath ahead of the final queen
      beats++;
      // Three short phrase cycles per sector; two-breath cooldowns remain
      // populated, while each crest widens packs instead of inflating their HP.
      const phrase=Math.floor(t/14)%3;
      const base=8+depth*2+(phrase===1?3:phrase===2?-1:1)+(risk?2:safe?-1:0);
      const count=Math.max(2,Math.round(base*density));
      const geom=(beat+Math.floor(t/14)+(mirror?2:0))%4;
      const side=(beat+(mirror?1:0))%2===0?-1:1;
      const wind=rng(),wobble=rng(),exitLane=90+wind*300;
      const edgeY=200+wobble*418;let leadX,leadY;
      for(let j=0;j<count;j++){
        const body=j%6,row=Math.floor(j/6),d=body-2.5;
        let x,y;
        if(geom===0){
          x=cap(65+wind*350+d*20+(row%2)*9,18,462);y=20+row*12+Math.abs(d)*7;
        }else if(geom===1){
          x=side<0?16+row*12:464-row*12;y=edgeY+d*18+(row%2)*9;
        }else if(geom===2){
          const right=(j%2===0)===(side>0);
          x=right?459-Math.floor(j/6)*10:21+Math.floor(j/6)*10;
          y=cap(edgeY+Math.floor(j%6/2)*23+(right?48:-36),100,747);
        }else{
          x=22+((j+.5)*436/count+wind*170)%436;
          if(Math.abs(x-exitLane)<50)x+=x<exitLane?-53:53;
          y=(depth>1 && beat%3===1)?775-row*10:20+row*10;
        }
        if(j===0){leadX=geom===3?(wind<.5?65:415):x;leadY=y;}
        put(t+row*.075+(body%3)*.035,'drift',x,y,{
          hp:11+depth*3+(phrase===1?3:0),speed:39+depth*7+(j%3)*5,
          phaseOffset:wobble*6.28+j*.48,flow:side,ttl:22+Math.min(depth,3)*1.2,
          pack:geom,crossCurrent:geom===1||geom===2
        });
      }

      // Secondary stream enters between the primary beats from the opposite
      // perimeter, in two staggered ranks. Clearing one cluster can never
      // delete the next cluster through the same volatile. All are real units.
      const current=Math.max(3,Math.round((7+depth*1.7+(risk?2:0))*density));
      for(let j=0;j<current;j++){
        const slot=j%5,row=Math.floor(j/5),left=side>0;
        const tx=left?17+row*8:463-row*8,mid=cap(708-edgeY*.48+wind*70,127,710);
        put(t+cadence*(.29+(.5*(j+.5)/current)),'drift',tx,mid+(slot-2)*19+(row%3)*6,{
          hp:12+depth*3,speed:43+depth*5+(j%4)*4,phaseOffset:wind*6.28+slot*.65,
          flow:left?1:-1,ttl:21+depth*.6,pack:'wake',crossCurrent:true});
      }
      // A marksman stays at range, but its aim is locked and clearly warned:
      // moving a short distance matters, unlike an unavoidable HP drain. The
      // bank opposite alternates, so orbiting the mob is a genuine strategy.
      if(t>5 && beat%7===4) {
        const px=(beat%2===0)?88+wind*36:392-wind*36;
        put(t+.5,'skate',px,48,{survivorSniper:true,hp:65+depth*15,speed:52,ttl:16});
      }

      // Priority units run on their own clock. GM density scales fodder, never
      // the number of simultaneous aimed patterns or the length of a tell.
      if(beat%(n===1?3:2)===0){
        const idx=Math.floor(beat/(n===1?3:2));
        const type=(risk && idx%5===3)?'prism':(safe && idx%5===3)?'lantern':
          (n>1 && idx%3===1)?cfg.roles[Math.floor(idx/3)%cfg.roles.length]:roles[idx%roles.length];
        if(type==='volatile'||type==='mote'){
          // Anchor the volatile to the main rank, not the staggered flank.
          put(t,type,leadX,leadY,{hp:type==='volatile'?12+depth*2:18+depth*3,speed:29+depth*3,ttl:23});
        }else{
          const x=type==='lantern'?(side<0?45:435):90+wind*300;
          put(t+.15,type,x,24,{hp:Math.round((type==='bulwark'?52:type==='lantern'?28:34)*(1+depth*.12)),
            travel:side<0?1:-1,ttl:26});
        }
      }
    }
    // A single recoverable field kit in the opening sector rewards steering
    // to the moving courier. Density cannot duplicate this medical drop.
    if(n===1)put(18,'lantern',mirror?440:40,390,{medicalCourier:true,name:'应急信标',travel:mirror?-1:1,hp:20,speed:43,ttl:12});
    // These are genuine, distinct encounters. Elites keep the silhouette/AI
    // of their family, have readable telegraphs and a reward on actual defeat.
    if(!o.fast&&!boss&&(n===2||n===4)){
      const type=n===2?'bulwark':'prism';
      put(50,type,240,32,{elite:true,eliteName:n===2?'壁垒领主':'棱镜先知',r:n===2?32:30,
        hp:n===2?1150:2250,speed:n===2?36:44,score:n===2?800:1150});
    }
    if(o.fast||n===1||n===3||n===5){
      const at=o.fast?31:44;
      if(!boss)put(at,n%2?'prism':'bulwark',240,35,{elite:true,eliteName:'花园守卫',r:29,
        hp:260+n*135,ttl:25,score:580});
      if(n===4&&o.fast)put(33,'prism',110,45,{elite:true,eliteName:'镜花',hp:590,r:27,ttl:22});
    }
    // Short formations leave a central gap. Volatiles reward drawing the wave together.
    for(let at=10;at<duration-5;at+=18){
      for(let j=0;j<9;j++)if(j!==4)put(at,j%3?'mote':'volatile',40+j*50,26,
        {hp:9+depth*3,speed:54+depth*6,ttl:20});
      if(n>=2)put(at+2,'dart',mirror?70:410,26,{hp:48+depth*9,ttl:18});
    }
    if(boss) put(o.fast?20:72,'queen',240,44,{hp:o.fast?7700:13800,r:48,boss:true,score:2600});
    spawns.sort((a,b)=>a.at-b.at);
    const ambient=spawns.filter(s=>s.type==='drift').length;
    return {key,name:cfg.name,label:cfg.name,tip:SURVIVOR_TIPS[depth],spawns,duration,stageSeconds:duration,
      statistics:{ambient,priority:spawns.length-ambient,boss,beats,density,pressure}};
  }

  V2.horde=Object.freeze({wave,survivorWave,sectorSeconds:SECTOR_SECONDS});
  if(typeof module!=='undefined'&&module.exports)module.exports=V2.horde;
})(typeof globalThis!=='undefined'?globalThis:window);
