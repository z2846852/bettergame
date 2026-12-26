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
  V2.horde=Object.freeze({wave});
  if(typeof module!=='undefined'&&module.exports)module.exports=V2.horde;
})(typeof globalThis!=='undefined'?globalThis:window);
