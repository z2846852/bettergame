/* 脉冲幻兽 • pure, deterministic battle simulation. No DOM, timers or storage. */
(function (root) {
  'use strict';
  const X=typeof module!=='undefined'?require('./encounters.js'):root.Encounters;
  const MAX_STARS = 5, MAX_LEVEL = 40, MAX_STAGE = 30, MAX_TURNS = 16;
  const CARDS = [
    // Name, role, skill, effect, base HP, base attack, accent
    ['哥玛兽', '护甲', '鱼群大进军', '打击前排，给血量最低的前排叠甲。', 275, 24, '#abacf8'],
    ['亚古兽', '强攻', '小型火焰', '撕裂前排单体，造成 210% 伤害。', 214, 35, '#ffb15e'],
    ['巴达兽', '治疗', '神圣气息', '每次行动治疗血量比例最低的同伴，满血时普攻。', 168, 32, '#ffd58e'],
    ['比丘兽', '虚弱', '魔法火焰', '打击攻击最高的敌人，其下次行动威力减半。', 174, 30, '#f6a3cf'],
    ['甲虫兽', '连击', '小型雷电', '电流在三名敌人间跳跃，每次造成 82% 伤害。', 155, 34, '#ff767b'],
    ['巴鲁兽', '护甲', '藤蔓屏障', '为全队叠甲，同时打击前排。', 243, 25, '#a2df9f'],
    ['迪路兽', '突袭', '猫猫拳', '飞越前排，以 180% 伤害突袭后排残血目标。', 167, 34, '#c8e0ff'],
    ['加布兽', '横扫', '爆炎火焰弹', '横扫敌方前排，造成 132% 伤害。', 226, 33, '#aebaff'],
    ['天使兽', '治疗', '天堂加护', '治疗全体并清除虚弱，偶数回合普攻。', 160, 29, '#fff0ba'],
    ['战斗暴龙兽', '破甲', '龙兽克星', '摧毁目标护甲，再造成 170% 伤害。', 226, 33, '#fbc572'],
    ['钢铁加鲁鲁兽', '追击', '绝对冷冻气', '追击全场血量最低的敌人，低于半血时伤害翻倍。', 177, 35, '#adc7fe'],
    ['恶魔兽', '虚弱', '死亡之爪', '对所有敌人造成 52% 伤害，并使攻击最高者虚弱。', 206, 29, '#bc96e8']
  ].map(([name, role, skill, effect, hp, atk, color], id) => ({id,name,role,skill,effect,hp,atk,color}));
  const chapters = ['初始海湾','光缆丛林','镜像雪原','静电荒漠','日蚀中枢'];
  // Slots 0–1 are front, 2–4 rear. Every sixth node has a stronger leader.
  const formations = [
    [7,1,4], [0,1,3,4], [1,7,2,6], [0,7,4,3,6], [9,1,2,4,3], [7,0,3,4,2],
    [1,7,6,4,10], [0,9,8,7,3], [7,5,2,6,1], [0,5,10,3,4], [9,7,8,1,4], [10,0,2,3,6],
    [9,7,2,3,1], [0,5,8,4,10], [1,7,3,6,11], [7,0,9,4,2], [9,1,6,8,10], [5,0,8,4,3],
    [9,7,3,2,10], [7,1,8,6,11], [0,5,10,1,2], [9,7,8,4,3], [0,1,6,10,2], [9,5,7,4,3],
    [7,9,8,3,11], [1,5,10,6,3], [9,0,8,4,6], [5,7,2,3,10], [1,9,8,11,4], [11,0,8,10,6]
  ];
  const integer = (v,min,max) => Number.isSafeInteger(v) && v >= min && v <= max;
  const validId = id => integer(id,0,CARDS.length-1);
  const owned = (s,id) => validId(id) && s.cards[id].level > 0;
  const add = (s,key,n) => { s[key] = Math.min(99999999,s[key]+n); };
  function create() {
    return {version:1, gold:500, cores:50, cleared:0, draws:0, team:[0,1,2,3,4],
      cards:CARDS.map(c => ({level:c.id<5 ? 1 : 0, stars:1, copies:0}))};
  }
  function restore(raw) {
    try {
      const s = JSON.parse(raw);
      if (s.version!==1 || ![s.gold,s.cores,s.draws].every(v=>integer(v,0,99999999))
          || !integer(s.cleared,0,MAX_STAGE) || !Array.isArray(s.cards) || s.cards.length!==CARDS.length
          || !s.cards.every(c=>integer(c.level,0,MAX_LEVEL) && integer(c.stars,1,MAX_STARS)
            && integer(c.copies,0,99999999) && (c.level || (c.stars===1 && !c.copies)))
          || !Array.isArray(s.team) || s.team.length!==5 || new Set(s.team).size!==5
          || !s.team.every(id=>owned(s,id))) return null;
      if(s.medals!==undefined) s.medals=Array.isArray(s.medals)?[...new Set(s.medals.filter(n=>integer(n,1,s.cleared)))]:[];
      return s;
    } catch (_) { return null; }
  }
  const drawCost = (s,n) => (n - (s.draws===0 ? 1 : 0))*100;
  function draw(s,n=1,rng=Math.random) {
    if ((n!==1 && n!==5) || s.gold<drawCost(s,n)) return null;
    s.gold -= drawCost(s,n);
    const out = [];
    for (let i=0; i<n; ++i) {
      const missing = CARDS.filter(c=>!owned(s,c.id));
      const pool = (s.draws+1)%5===0 && missing.length ? missing : CARDS;
      const id = s.draws===0 ? 0 : pool[Math.floor(rng()*pool.length)].id;
      const card = s.cards[id], fresh = !card.level, converted = card.stars===MAX_STARS;
      if (fresh) card.level=1;
      else if (converted) add(s,'cores',25);
      else add(card,'copies',1);
      add(s,'draws',1);
      out.push({id,fresh,converted});
    }
    return out;
  }
  function fuse(s,id) {
    if (!owned(s,id)) return false;
    const c = s.cards[id];
    if (c.stars>=MAX_STARS || c.copies<c.stars) return false;
    c.copies-=c.stars++;
    if (c.stars===MAX_STARS) { add(s,'cores',c.copies*25); c.copies=0; }
    return true;
  }
  const levelCost = c => 8+c.level*2;
  function upgrade(s,id) {
    if (!owned(s,id)) return false;
    const c = s.cards[id];
    if (c.level>=MAX_LEVEL || s.cores<levelCost(c)) return false;
    s.cores-=levelCost(c); c.level++;
    return true;
  }
  // Ascend every eligible card, including reserves. No additional currency is spent.
  function fuseAll(s) {
    let count=0;
    for (let id=0;id<s.cards.length;id++) while (fuse(s,id)) count++;
    return count;
  }
  // The cheapest next level is always the lowest. Break ties in formation order.
  function train(s) {
    let count=0;
    while (true) {
      const next=s.team.reduce((a,b)=>s.cards[b].level<s.cards[a].level ? b : a);
      if (!upgrade(s,next)) return count;
      count++;
    }
  }
  // Let newly drawn heroes replace a veteran without losing invested cores.
  function refund(s,id) {
    if (!owned(s,id) || s.team.includes(id)) return 0;
    let total=0;
    for (let level=1;level<s.cards[id].level;level++) total+=levelCost({level});
    return total;
  }
  function recycle(s,id) {
    const total=refund(s,id);
    if (!total || s.cores+total>99999999) return 0;
    s.cores+=total; s.cards[id].level=1;
    return total;
  }
  function equip(s,id,slot) {
    if (!owned(s,id) || !integer(slot,0,4) || s.team[slot]===id) return false;
    const prev = s.team.indexOf(id);
    if (prev!==-1) s.team[prev]=s.team[slot];
    s.team[slot]=id;
    return true;
  }
  const stats = (id,k) => ({max:Math.round(CARDS[id].hp*k), atk:Math.round(CARDS[id].atk*k)});
  function player(s,id) {
    const c=s.cards[id];
    return stats(id,(1+.08*(Math.max(c.level,1)-1))*(1+.15*(c.stars-1)));
  }
  function stageInfo(stage) {
    if (!integer(stage,1,MAX_STAGE)) return null;
    const boss = stage%6===0;
    // Opening chapters teach formation and fusion. Later leaders already scale
    // quickly enough that a second multiplier would force excessive farming.
    const k = (.76 + stage*.085 + stage*stage*.0015) * (boss && stage<=18 ? 1.18 : 1);
    const enemies = formations[stage-1].map((id,i)=>{
      const leader = boss && i===0;
      const scaled = stats(id,k);
      if (leader) { scaled.max=Math.round(scaled.max*1.55); scaled.atk=Math.round(scaled.atk*1.18); }
      return {id,leader,...scaled};
    });
    return {stage,boss,enemies,map:X.MAP[stage-1],options:X.options(stage),tactic:X.tactic(stage),chapter:chapters[Math.floor((stage-1)/6)]};
  }
  function rewards(stage,first) {
    const bonus = stage%6===0 ? 2 : 1;
    return first ? {gold:(125+stage*4)*bonus,cores:(70+stage*10)*bonus}
                 : {gold:40+stage*3,cores:30+stage*5};
  }

  // Each action snapshots the 10 slots, keeping replay separate from game state.
  // Commands can only be inserted at action boundaries. Rebuild the suffix
  // deterministically so speed, skip, backgrounding and settlement agree.
  function battle(s,stage,commands=[]) {
    const info=stageInfo(stage);
    if (!info || stage>s.cleared+1) return null;
    const unit=(obj,slot)=>({...obj, slot, hp:obj.max, shield:0, weak:false});
    const allies=s.team.map((id,i)=>unit({id,...player(s,id)},i));
    const foes=info.enemies.map((c,i)=>unit(c,5+i));
    const units=allies.concat(foes), events=[];
    const alive = x=>x.hp>0;
    const front = x=>x.slot%5<2;
    const lowest = arr=>arr.reduce((a,b)=>a.hp/a.max<=b.hp/b.max?a:b);
    const snapshot = ()=>units.map(x=>({...x}));
    X.initial(stage,allies,foes);
    const start=snapshot();
    let used=0, ready=0, pending=null;
    const tactics={warned:0, interrupted:0, blocked:0, landed:0, evaded:0};
    function invoke(){
      const order=commands[used];
      if(!order || used>=3 || order.at!==events.length || events.length<ready ||
         !info.options.includes(order.id))return;
      const g=X.GUARDS[order.id], own=allies.filter(alive), all=foes.filter(alive);
      if(!all.length || !own.length)return;
      const tank=all.filter(front), back=all.filter(x=>!front(x)), line=tank.length?tank:all;
      const selected=all.find(u=>u.slot===order.target)||lowest(all);
      const attacker=own.reduce((a,b)=>a.atk>b.atk?a:b);
      const hits=[];
      const strike=(t,k)=>{
        const damage=Math.round(attacker.atk*k), absorbed=Math.min(t.shield,damage);
        const value=Math.min(t.hp,damage-absorbed); t.shield-=absorbed;t.hp-=value;
        hits.push({slot:t.slot,type:'hit',value,absorbed});
      };
      const weak=t=>{if(alive(t)){t.weak=true;hits.push({slot:t.slot,type:'weak'});}};
      switch(g.kind) {
        case 'guard':{
          const active=own.filter(front);
          (g.id===5&&active.length?active:own).forEach(t=>{
            const value=Math.min(Math.floor(t.max/2)-t.shield,Math.round(t.max*g.k));
            t.shield+=value;hits.push({slot:t.slot,type:'shield',value});
          });
          break;
        }
        case 'life':own.forEach(t=>{
          const value=Math.min(t.max-t.hp,Math.round(t.max*g.k));t.hp+=value;
          hits.push({slot:t.slot,type:'heal',value});
          if(g.id===8&&t.weak){t.weak=false;hits.push({slot:t.slot,type:'clean'});}
        });break;
        case 'bolt':strike(selected,g.k);weak(selected);break;
        case 'pierce':
          if(pending?.source===selected.slot && pending.mode==='break')pending.broken=true;
          if(selected.shield){selected.shield=0;hits.push({slot:selected.slot,type:'break'});}
          strike(selected,g.k);break;
        case 'snipe': strike(lowest(back.length?back:all),g.k);break;
        case 'wave':line.forEach(t=>strike(t,g.k));break;
        case 'arc':[selected,...all.filter(u=>u!==selected)].slice(0,3).forEach(t=>strike(t,g.k));break;
        case 'hex':(back.length?back:all).forEach(t=>{strike(t,g.k);weak(t);});break;
        case 'finish':{const t=lowest(all);strike(t,t.hp*2<t.max?g.k*2:g.k);break;}
        case 'storm':all.forEach(t=>strike(t,g.k));weak(all.reduce((a,b)=>a.atk>b.atk?a:b));break;
      }
      events.push({turn:turns,actor:attacker.slot,spirit:g.id,skill:g.skill,hits,units:snapshot()});
      used++;ready=events.length+6;
    }
    let turns=0;
    function act(a,friends,targets) {
      const own=friends.filter(alive), all=targets.filter(alive);
      const tanks=all.filter(front), line=tanks.length?tanks:all, rear=all.filter(t=>!front(t));
      const focus=line.find(x=>x.slot%5===a.slot%2) || line[0];
      const threat=all.reduce((x,y)=>x.atk>=y.atk?x:y);
      const wasWeak=a.weak, power=a.atk * (wasWeak ? .5 : 1), hits=[];
      a.weak=false;
      const hit=(t,k)=>{
        if(stage===28&&t.shield>0) {t.shield=0;hits.push({slot:t.slot,type:'break'});}
        const damage=Math.round(power*k*X.factor(stage,a,t,turns,own)*(1+Math.max(0,turns-8)*.25));
        const absorbed=Math.min(t.shield,damage), lost=Math.min(t.hp,damage-absorbed);
        t.shield-=absorbed; t.hp-=lost;
        hits.push({slot:t.slot,type:'hit',value:lost,absorbed});
      };
      const heal=(t,k)=>{
        const scale=stage===9?1.5:stage===15?.5:stage===21?2:1;
        const amount=Math.min(t.max-t.hp,Math.round(power*k*scale));
        t.hp+=amount;
        if (amount) hits.push({slot:t.slot,type:'heal',value:amount});
      };
      const shield=(t,k)=>{
        const amount=Math.min(Math.floor(t.max/2)-t.shield,Math.round(power*k*(stage===15?1.5:1)));
        t.shield+=amount;
        if (amount) hits.push({slot:t.slot,type:'shield',value:amount});
      };
      const weaken=t=>{
        if (alive(t)) { t.weak=true; hits.push({slot:t.slot,type:'weak'}); }
      };
      const t=info.tactic;
      if(t && a.slot===t.slot && pending && turns>pending.turn){
        const promised=pending;pending=null;
        const victims=promised.slots.map(slot=>units[slot]).filter(alive);
        const interrupted=(t.mode==='break'&&promised.broken)||(t.mode==='control'&&wasWeak);
        let outcome=interrupted?'interrupted':victims.length?'landed':'evaded';
        if(outcome==='landed'){
          victims.forEach(v=>hit(v,t.k));
          const lost=hits.reduce((n,h)=>n+(h.value||0),0);
          const absorbed=hits.reduce((n,h)=>n+(h.absorbed||0),0);
          if(absorbed>0&&absorbed>=lost)outcome='blocked';
          // Drain only from actual HP lost, never from a shield.
          const recover=t.drain ? Math.min(a.max-a.hp,Math.floor(lost*.55)) : 0;
          if(recover){a.hp+=recover;hits.push({slot:a.slot,type:'heal',value:recover});}
        }
        tactics[outcome]++;
        events.push({turn:turns,actor:a.slot,skill:t.name,hits,units:snapshot(),
          hazard:{...promised,phase:'resolve',outcome}});
        return;
      }
      const hurt=own.some(x=>x.hp<x.max);
      let skill = turns%2===1;
      if (a.id===2) skill=hurt;
      if (a.id===8) skill=skill && (hurt || own.some(t=>t.weak));
      if (!skill) hit(focus,1);
      else switch (a.id) {
        case 0: {
          const row=own.filter(front);
          hit(focus,.82); shield(lowest(row.length ? row : own),1.45); break;
        }
        case 1: hit(focus,2.1); break;
        case 2: heal(lowest(own),1.55); break;
        case 3: hit(threat,1.2); weaken(threat); break;
        case 4: all.slice(0,3).forEach(t=>hit(t,.82)); break;
        case 5: hit(focus,.65); own.forEach(t=>shield(t,.55)); break;
        case 6: hit(lowest(rear.length?rear:all),1.8); break;
        case 7: line.forEach(t=>hit(t,1.32)); break;
        case 8: own.forEach(t=>{
          if (t.weak) { t.weak=false; hits.push({slot:t.slot,type:'clean'}); }
          heal(t,.98);
        }); break;
        case 9:
          if(pending?.source===focus.slot && pending.mode==='break')pending.broken=true;
          if (focus.shield) { focus.shield=0; hits.push({slot:focus.slot,type:'break'}); }
          hit(focus,1.7); break;
        case 10: { const t=lowest(all); hit(t,t.hp<t.max/2?2.8:1.4); break; }
        case 11: all.forEach(t=>hit(t,.52)); weaken(threat); break;
      }
      const enemy=a.slot>=5, leader=a.leader, dealt=hits.filter(h=>h.type==='hit');
      const effectStart=hits.length;
      if(stage===3 && enemy && a.id===2)heal(lowest(own),.55);
      if(stage===6 && leader)shield(lowest(own),.65);
      if(stage===7 && !enemy && dealt.length)hit(a,.18);
      if(stage===10 && enemy && turns===1)weaken(threat);
      if(stage===12 && leader && alive(focus)){hit(focus,.25);heal(a,.4);}
      if(stage===14 && !enemy && (a.id===2||a.id===8))shield(lowest(own),.82);
      if(stage===18 && !enemy)dealt.forEach(h=>{const t=units[h.slot];if(t.leader&&alive(t))shield(t,.24);});
      if(stage===24 && leader && a.hp*2<a.max)all.filter(alive).forEach(t=>hit(t,.24));
      if(stage===27 && enemy && dealt.some(h=>units[h.slot].weak))heal(a,.55);
      if(stage===29 && !enemy && dealt.some(h=>!alive(units[h.slot])))own.filter(alive).forEach(t=>heal(t,.48));
      if(stage===30 && leader && a.hp*2<a.max)heal(a,.6);
      let hazard;
      if(t && a.slot===t.slot && turns%2===1 && (!t.begin||turns>=t.begin) && (!t.low || a.hp*2<a.max)){
        // Announce AFTER the normal action so a defeated target is never forecast.
        const survivors=targets.filter(alive), foreground=survivors.filter(front);
        const background=survivors.filter(u=>!front(u));
        const chosen=t.aim==='all'?survivors:t.aim==='rear'?(background.length?background:survivors):
          t.aim==='rearOne'?(survivors.length?[lowest(background.length?background:survivors)]:[]):
          t.aim==='front'?(foreground.length?foreground:survivors):
          [foreground.find(u=>u.slot%5===1)||foreground[0]||survivors[0]].filter(Boolean);
        if(chosen.length){
          if(t.mode==='break')shield(a,.45);
          pending={turn:turns,source:a.slot,slots:chosen.map(u=>u.slot),name:t.name,tip:t.tip,mode:t.mode};
          hazard={...pending,phase:'warn'};
          tactics.warned++;
        }
      }
      events.push({turn:turns,actor:a.slot,terrain:hits.length>effectStart,skill:skill?CARDS[a.id].skill:'普攻',hits,units:snapshot(),...(hazard?{hazard}:{})});
    }
    while (turns<MAX_TURNS && allies.some(alive) && foes.some(alive)) {
      ++turns;
      for(let i=0;i<5;i++) {
        for(const a of [allies[i],foes[i]]) {
          if(!a||!alive(a)||!allies.some(alive)||!foes.some(alive))continue;
          invoke();
          if(!alive(a)||!foes.some(alive))continue;
          if(a.slot<5)act(a,allies,foes);else act(a,foes,allies);
        }
      }
    }
    const win=!foes.some(alive), mastery=win&&X.mark(stage,turns,units);
    return {stage,start,events,turns,win,mastery,used,ready,tactics,timeout:allies.some(alive)&&foes.some(alive)};
  }
  function claim(s,stage,commands=[]) {
    const result=battle(s,stage,commands);
    if (!result) return null;
    const first=result.win && stage>s.cleared;
    const loot=result.win?rewards(stage,first):{gold:0,cores:0};
    if (first) s.cleared=stage;
    add(s,'gold',loot.gold); add(s,'cores',loot.cores);
    // Optional medal is cosmetic: no change to existing farming/economy.
    if(result.mastery){
      if(!Array.isArray(s.medals))s.medals=[];
      if(!s.medals.includes(stage))s.medals.push(stage);
    }
    return {win:result.win,mastery:result.mastery,first,...loot};
  }
  const api={CARDS,MAX_STAGE,MAX_LEVEL,MAX_STARS,MAX_TURNS,create,restore,drawCost,draw,
    fuse,fuseAll,levelCost,upgrade,train,refund,recycle,equip,stageInfo,rewards,player,battle,claim};
  if (typeof module!=='undefined') module.exports=api;
  else root.Pulse=api;
})(this);
