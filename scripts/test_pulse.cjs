'use strict';
const assert = require('node:assert/strict');
const E = require('../app/src/main/assets/puzzles/pulse/engine.js');
const names = ['哥玛兽','亚古兽','巴达兽','比丘兽','甲虫兽','巴鲁兽','迪路兽','加布兽','天使兽','战斗暴龙兽','钢铁加鲁鲁兽','恶魔兽'];
assert.deepEqual(E.CARDS.map(c => c.name), names);
const saved = s => assert.deepEqual(E.restore(JSON.stringify(s)), s);
function rejected(s, fn) {
  const before = JSON.stringify(s);
  assert.ok(!fn());
  assert.equal(JSON.stringify(s), before);
}
{
  const s = E.create(), {gold, cores} = s;
  assert.equal(new Set(s.team).size, 5);
  assert.equal(E.draw(s, 1, () => 0.99999)[0].id, 0);
  assert.equal(s.gold, gold);
  assert.ok(E.fuse(s, 0));
  assert.equal(s.cards[0].stars, 2);
  rejected(s, () => E.fuse(s, 0));
  assert.equal(E.train(s), 5);
  assert.equal(s.cores, cores - 50);
  rejected(s, () => E.recycle(s, 0));
  assert.deepEqual(E.create().cards[0], {level:1, stars:1, copies:0});
  const reserve = E.draw(s, 5, () => 0).find(d => d.fresh).id;
  assert.equal(s.gold, 0);
  assert.ok(E.equip(s, reserve, 0));
  assert.equal(E.refund(s, 0), 10);
  assert.equal(E.recycle(s, 0), 10);
  assert.equal(s.cards[0].level, 1);
  assert.equal(s.cards[0].stars, 2);
  rejected(s, () => E.recycle(s, 0));
  assert.equal(E.train(s), 1);
  assert.equal(s.cards[reserve].level, 2);
  const before = s.team.slice();
  assert.ok(E.equip(s, before[1], 0));
  assert.deepEqual(s.team.slice(0, 2), [before[1], before[0]]);
  for (const n of [-1,0,2,5,1]) rejected(s, () => E.draw(s, n));
  rejected(s, () => E.equip(s, -1, 0));
  rejected(s, () => E.equip(s, 0, 5));
  rejected(s, () => E.upgrade(s, 0));
  for (const n of [0,2,1.5,31]) {
    rejected(s, () => E.battle(s, n));
    rejected(s, () => E.claim(s, n));
  }
  for (const raw of ['', 'null', '{}', '{', '[]']) assert.equal(E.restore(raw), null);
  saved(s);
  s.team[1] = s.team[0];
  assert.equal(E.restore(JSON.stringify(s)), null);
}
for (const r of [0, 0.99999]) {
  const s = E.create();
  s.gold = 10000;
  const locked = () => s.cards.filter(c => !c.level).length;
  while (locked()) {
    const before = locked();
    assert.ok(E.draw(s, 5, () => r).some(d => d.fresh));
    assert.ok(locked() < before);
  }
  E.fuseAll(s);
  if (r === 0) {
    assert.equal(s.cards[0].stars, 5);
    assert.equal(s.cards[0].copies, 0);
    const core = s.cores;
    assert.ok(E.draw(s, 1, () => 0)[0].converted);
    assert.equal(s.cores, core + 25);
  }
  saved(s);
}
{
  const s = E.create();
  const gold = s.gold;
  const f = E.battle(s,1);
  assert.ok(f.win && f.events.length);
  assert.deepEqual(E.battle(s,1),f);
  assert.equal(s.gold,gold);
  assert.ok(E.claim(s,1).first);
  assert.equal(E.claim(s,1).first,false);
  assert.equal(s.gold,gold+E.rewards(1,true).gold+E.rewards(1,false).gold);
  s.cleared=29;
  const before=JSON.stringify(s);
  assert.equal(E.claim(s,30).win,false);
  assert.equal(JSON.stringify(s),before);
}
{
  const s = E.create(), effects=[new Set(),new Set()];
  s.cleared = E.MAX_STAGE;
  let absorbed=false;
  for (let i=1;i<=E.MAX_STAGE;i++) {
    for (const id of s.team) Object.assign(s.cards[id],{level:i+1,stars:Math.ceil(i/9)});
    const r=E.battle(s,i), u=r.start.map(x=>({...x}));
    assert.ok(r.turns<=E.MAX_TURNS);
    for (const event of r.events) {
      const a=u[event.actor];
      assert.ok(a.hp>0);a.weak=false;
      for (const h of event.hits) {
        const t=u[h.slot];assert.ok(t.hp>0);effects[Number(event.actor>=5)].add(h.type);
        switch(h.type) {
          case 'hit': t.hp-=h.value;t.shield-=h.absorbed;
            if (h.value) assert.equal(t.shield,0);
            if (h.absorbed) absorbed=true;
            break;
          case 'heal': t.hp+=h.value;break;
          case 'shield': t.shield+=h.value;break;
          case 'weak': t.weak=true;break;
          case 'clean': t.weak=false;break;
          case 'break': t.shield=0;break;
          default: assert.fail(h.type);
        }
        assert.ok(t.hp>=0&&t.hp<=t.max&&t.shield>=0&&t.shield<=t.max/2);
      }
      assert.deepEqual(event.units,u);
    }
    assert.equal(r.win,u.slice(5).every(x=>x.hp===0));
  }
  assert.ok(absorbed);
  for (const side of effects) for (const t of ['hit','heal','shield','weak']) assert.ok(side.has(t),t);
}
for (let seed=1;seed<=16;seed++) {
  let x=seed;
  const rng=()=> (x = Math.imul(x,1664525)+1013904223 >>> 0)/0x100000000;
  const s=E.create();
  E.draw(s,1,rng);
  for (let i=0;i<100&&s.cleared<E.MAX_STAGE;i++) {
    while(s.gold>=500) assert.ok(E.draw(s,5,rng));
    E.fuseAll(s);E.train(s);
    if(!E.claim(s,s.cleared+1).win) assert.ok(E.claim(s,s.cleared).win);
    saved(s);
  }
  assert.equal(s.cleared,E.MAX_STAGE,'campaign seed '+seed);
}
console.log('Pulse: draw, fusion, training, formation, saves, battle effects and 16 campaigns passed.');


// Commands are a deterministic event stream, not extra actions when claiming loot.
const X=require('../app/src/main/assets/puzzles/pulse/encounters.js');
assert.equal(new Set(X.MAP.map(x=>x.rule)).size,E.MAX_STAGE);
assert.equal(new Set(X.MAP.map(x=>x.name)).size,E.MAX_STAGE);
const played=new Set();
const fixture=n=>{
  const s=E.create();s.cleared=n-1;
  for(const id of s.team)s.cards[id].level=n+1;
  return s;
};
const casts=id=>[0,7,14,21].map(at=>({id,at,target:6}));
for(let n=1;n<=E.MAX_STAGE;n++){
  const {options,map}=E.stageInfo(n);
  assert.equal(map.n,n);
  assert.equal(new Set(options).size,3);
  for(const id of options){
    played.add(id);
    const s=fixture(n), orders=casts(id), raw=JSON.stringify(s);
    const r=E.battle(s,n,orders);
    assert.equal(JSON.stringify(s),raw);
    assert.equal(r.used,3,'three casts at stage '+n+' / '+id);
    assert.deepEqual(r.events.filter(e=>e.spirit!==undefined).map(e=>e.spirit),[id,id,id]);
    assert.deepEqual(r.events.slice(0,7),E.battle(s,n,orders.slice(0,1)).events.slice(0,7));
    assert.equal(E.battle(s,n,[orders[0],{at:6,id}]).used,1);
    if(['bolt','pierce','arc'].includes(X.GUARDS[id].kind))assert.equal(r.events[0].hits[0].slot,6);
    const claimed=E.claim(s,n,orders);
    assert.equal(claimed.win,r.win);
    assert.equal(claimed.mastery,r.mastery);
    if(!claimed.win)assert.equal(JSON.stringify(s),raw);
    if(r.mastery){
      assert.deepEqual(s.medals,[n]);
      E.claim(s,n,orders);
      assert.deepEqual(s.medals,[n]);
    }
    saved(s);
  }
  const invalid=X.GUARDS.find(g=>!options.includes(g.id)).id;
  assert.equal(E.battle(fixture(n),n,casts(invalid)).used,0);
}
assert.equal(played.size,12);
{
  // Same squad, same levels, opposite outcome with a well-timed shield break.
  const s=fixture(6);
  assert.equal(E.battle(s,6).win,false);
  const timed=[{id:9,at:2,target:5},{id:9,at:9,target:6},{id:9,at:24,target:6}];
  assert.equal(E.battle(s,6,timed).win,true);
  assert.equal(E.battle(s,6,casts(2)).win,false);
  assert.equal(E.claim(s,6,timed).first,true);
  assert.equal(E.claim(s,6,timed).first,false);
  saved(s);
  s.medals=[1,1,-1,7,3,null];
  assert.deepEqual(E.restore(JSON.stringify(s)).medals,[1,3]);
}
console.log('Pulse: 90 stage/guardian pairs, cooldown, targeting, replay, medal recovery and boss reversal passed.');

function firstResolve(result) { return result.events.find(ev=>ev.hazard?.phase==='resolve'); }
function guardAfterTell(s, stage, id, target=E.stageInfo(stage).tactic.slot) {
  const current=E.battle(s,stage), index=current.events.findIndex(e=>e.hazard?.phase==='warn');
  assert.ok(index>=0,'tell must occur');
  const command={at:index+1,id,target}, next=E.battle(s,stage,[command]);
  assert.deepEqual(next.events.slice(0,index+1),current.events.slice(0,index+1));
  assert.equal(next.used,1);
  return {current,next,warning:current.events[index]};
}
{
  const s=fixture(6), {current,next,warning}=guardAfterTell(s,6,9);
  assert.deepEqual(warning.hazard.slots,[1]);
  assert.equal(firstResolve(current).hazard.outcome,'landed');
  assert.equal(firstResolve(next).hazard.outcome,'interrupted');
  assert.deepEqual(firstResolve(next).hits,[]);
  assert.equal(firstResolve(guardAfterTell(s,6,9,6).next).hazard.outcome,'landed');
}
{
  const s=fixture(8), {current,next,warning}=guardAfterTell(s,8,3);
  assert.ok(warning.hazard.slots.every(slot=>slot>=2&&slot<5));
  assert.equal(firstResolve(current).hazard.outcome,'landed');
  assert.equal(firstResolve(next).hazard.outcome,'interrupted');
}
{
  const s=fixture(12), {current,next}=guardAfterTell(s,12,5);
  const raw=firstResolve(current), covered=firstResolve(next);
  assert.equal(covered.hazard.outcome,'blocked');
  assert.ok(covered.hits.find(h=>h.type==='hit').value < raw.hits.find(h=>h.type==='hit').value);
  assert.ok((covered.hits.find(h=>h.type==='heal')?.value||0) < raw.hits.find(h=>h.type==='heal').value);
  // Arg roles are not just decoration: swapping the right front card changes
  // the actual target HP and damage situation at the same marked board slot.
  assert.ok(E.equip(s,3,1));
  const turn=firstResolve(E.battle(s,12));
  assert.equal(turn.units[1].id,3);
  assert.notEqual(turn.units[1].hp,raw.units[1].hp);
}
for(const n of [6,8,12,18,24,30]){
  const s=fixture(n);
  // A few levels of range make sure conditional late-phase tells are covered.
  let count=0;
  for(let step=0;step<8;step++){
    for(const id of s.team)s.cards[id].level=Math.min(E.MAX_LEVEL,n+1+step);
    const r=E.battle(s,n);
    let pending=null;
    for(const e of r.events){
      if(e.hazard?.phase==='warn'){assert.ok(!pending);pending=e;count++;}
      if(e.hazard?.phase==='resolve'){
        assert.ok(pending&&e.turn===pending.turn+1);
        assert.deepEqual(e.hazard.slots,pending.hazard.slots);
        assert.ok(['interrupted','blocked','landed','evaded'].includes(e.hazard.outcome));
        pending=null;
      }
    }
  }
  assert.ok(count>0,'tells at stage '+n);
}
console.log('Pulse: six encounter tells, locked positions, deterministic replay, targeted interruption, formation and shield outcomes passed.');

// The normal Pulse CI entry also audits the integrated cue assets.
require('./test_game_cues.cjs');
