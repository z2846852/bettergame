'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../app/src/main/assets/virus2/weapons.js');
const runs=require('../app/src/main/assets/virus2/runs.js');
function world(seed=1, sandbox=false) {
  return {run:runs.create(seed,{sandbox}),wave:1,waveCount:6,phase:'playing',score:0,kills:0,leaks:1,maxLeaks:8,
    player:{hp:2,maxHp:3,shield:0,energy:20,maxEnergy:100,weapon:'ricochet'}};
}
const gainedXP=w=>w.run.xp>0||w.run.pendingLevels>0;
function firstFork(w) { runs.onClear(w); w.wave=2; runs.onClear(w); }
function forkNames(seed) {
  const w=world(seed); firstFork(w);
  const a=runs.routeOptions(w); runs.chooseRoute(w,'safe'); w.wave=3; runs.onClear(w); w.wave=4; runs.onClear(w);
  return [a,runs.routeOptions(w)].map(c=>c.map(x=>x.title));
}
test('a seed fixes both forks independently of live combat RNG or menu timing; no repeated site within a route',()=>{
  const signatures=new Set();
  for(let seed=1;seed<=400;seed++) {
    const names=forkNames(seed);
    assert.deepEqual(forkNames(seed),names);
    assert.notEqual(names[0][0],names[1][0]);assert.notEqual(names[0][1],names[1][1]);
    signatures.add(JSON.stringify(names));
  }
  assert.equal(signatures.size,12,'all 2×3×1×2 ordered pairs available with no grinding');
  const w=world(99); firstFork(w); const before=runs.routeOptions(w); w.seed=123456;
  before[0].desc='mutated'; assert.notEqual(runs.routeOptions(w)[0].desc,'mutated');
});
test('no route before clear, duplicate claim, invalid option or non-fork; only next encounter is changed',()=>{
  const w=world(); w.wave=2;
  assert.equal(runs.chooseRoute(w,'risk'),false); runs.onClear(w);
  assert.equal(runs.chooseRoute(w,{id:'safe'}),false); assert.ok(runs.chooseRoute(w,'safe'));
  assert.equal(runs.chooseRoute(w,'risk'),false); assert.deepEqual(runs.routeOptions(w),[]);
  for(const wave of [1,2,4,5,6]) assert.deepEqual(runs.waveParams(w,wave),{encounter:'normal',pressure:1});
  assert.deepEqual(runs.waveParams(w,3),{encounter:'safe',pressure:.85});
  w.wave=3;runs.onClear(w);assert.deepEqual(runs.routeOptions(w),[]);
});
test('safe sites apply only once at selection, with explicit repair, shield and XP alternatives',()=>{
  const seen=new Set();
  for(let seed=1;seed<=50;seed++) {
    const w=world(seed);firstFork(w);const card=runs.routeOptions(w)[0];seen.add(card.title);
    const x=world(seed);firstFork(x);x.player.hp=3; x.player.shield=1;x.leaks=0;x.player.energy=0;
    runs.chooseRoute(w,'safe');runs.chooseRoute(x,'safe');
    if(card.title==='维护浮台') {assert.equal(w.player.hp,3);assert.equal(x.player.shield,2);}
    else {assert.ok(gainedXP(w));assert.ok(gainedXP(x));assert.equal(w.leaks,1);}
    const paid=JSON.stringify(x.player); assert.equal(runs.chooseRoute(x,'safe'),false);assert.equal(JSON.stringify(x.player),paid);
  }
  assert.equal(seen.size,2);
});
test('safe supply never does nothing at full health, shields and energy: overflow pays durable in-run XP',()=>{
  const seen=new Set();
  for(let seed=1;seed<=50;seed++){
    const w=world(seed);firstFork(w);w.player.hp=w.player.maxHp;w.player.shield=3;w.player.energy=w.player.maxEnergy;w.leaks=0;
    const card=runs.routeOptions(w)[0]; assert.match(card.desc,/经验/);seen.add(card.title);
    assert.equal(runs.chooseRoute(w,'safe'),true);
    assert.equal(w.maxLeaks,8); assert.equal(w.player.shield,3); assert.ok(gainedXP(w)); assert.match(w.run.routes[0].reward,/经验/);
  }
  assert.equal(seen.size,2);
});
test('risk sites actually pay distinct run-only rewards once; zero reward if lost; flawless is judged before relay clears a leak',()=>{
  const seen=new Set();
  for(let seed=1;seed<=50;seed++) {
    for(const extraLeak of [0,1]) {
      const w=world(seed);firstFork(w);const card=runs.routeOptions(w)[1];seen.add(card.title);
      assert.ok(runs.chooseRoute(w,'risk'));assert.equal(w.score,0);assert.equal(w.player.hp,2);
      w.wave=3;assert.ok(runs.waveParams(w,3).pressure>=1.2);w.leaks+=extraLeak;
      w.phase='lost';assert.equal(runs.onClear(w),'');assert.equal(w.score,0);assert.match(runs.summary(w).route,/未兑现/);
      w.phase='playing';assert.ok(runs.onClear(w));assert.equal(w.score,650+(extraLeak===0?300:0));assert.equal(w.run.routes[0].settled,true);
      if (card.title==='封锁船坞') assert.deepEqual([w.player.maxHp,w.player.hp],[4,3]);
      else if (card.title==='过载电站') {assert.equal(w.player.shield,2);assert.ok(gainedXP(w));}
      else {assert.ok(w.run.pendingLevels>0);assert.equal(w.leaks,1+extraLeak);}
      const once=JSON.stringify(w);assert.equal(runs.onClear(w),'');assert.equal(JSON.stringify(w),once);
    }
  }
  assert.equal(seen.size,3);
});
test('wave 4 uses larger stake; no combat stat, award or route leaks into a new run or GM best',()=>{
  const w=world(33,true); firstFork(w);runs.chooseRoute(w,'risk');w.wave=3;runs.onClear(w);
  w.wave=4;runs.onClear(w);runs.chooseRoute(w,'risk');w.wave=5;runs.onClear(w);w.wave=6;runs.onClear(w);w.phase='won';
  const report=runs.summary(w);
  assert.equal(report.waves,6);assert.equal(w.score,950+1250);assert.equal(report.bestEligible,false);
  assert.ok(report.tease.length>10);assert.ok(report.route.includes(' → '));assert.equal(report.seed,33);
  const fresh=world(33);assert.equal(fresh.player.maxHp,3);assert.equal(fresh.maxLeaks,8);assert.deepEqual(fresh.run.routes,[]);
  assert.equal(runs.summary(fresh).bestEligible,false);fresh.phase='lost';assert.equal(runs.summary(fresh).bestEligible,true);
});
test('milestones tell a new player what clearing this sector does; final boss is not a phantom upgrade',()=>{
  const w=world(); assert.match(runs.nextMilestone(w),/三选一/);w.wave=2;assert.match(runs.nextMilestone(w),/航线/);
  w.wave=6;assert.match(runs.nextMilestone(w),/母巢/);w.phase='lost';assert.equal(runs.nextMilestone(w),'');
});
