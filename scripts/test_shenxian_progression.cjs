'use strict';
const assert = require('node:assert/strict'), path = require('node:path');
const root = path.resolve(__dirname, '../app/src/main/assets/shenxian');
const D = require(path.join(root,'data')), C = require(path.join(root,'core')), P = require(path.join(root,'progression'));
const ids = ['sun_wukong','nezha','zhu_bajie','nvwa','erlang','jiangziya'];
function seed(lv=1) {
  const s=C.newSave(234);
  for(const id of [...ids,'xiabing']) s.cards[id]={n:1,lv,star:1,exp:0};
  s.team={front:ids.slice(0,3),back:ids.slice(3)};
  return s;
}
function win(s,id,seedNo=21){
  const allies=C.allyUnits(s.team,s);
  const result=C.runBattle({allies,enemies:C.enemyUnits(D.stage(id)),seed:seedNo});
  return P.settle(s,id,result,P.party(allies));
}
{
  const s = seed(), old=JSON.stringify(s.team), cap=C.lvCap(1);
  const fresh=JSON.stringify(s);
  assert.ok(s.coins>=60000);
  assert.equal(P.training(s,'xiabing').caughtUp,true);assert.equal(P.train(s,'xiabing'),null);
  assert.equal(JSON.stringify(s),fresh);
  s.cards.nezha.lv=3; // already earned in a fight
  s.cards.xiabing.exp = C.expToNext(1)-1;
  assert.deepEqual(P.training(s,'xiabing'),{capped:false,enabled:true,xp:1,cost:10,next:2});
  const coins=s.coins;
  assert.deepEqual(P.train(s,'xiabing'),{lv:2,cost:10,xp:1});
  assert.equal(s.coins,coins-10); assert.equal(s.cards.xiabing.exp,0); assert.equal(JSON.stringify(s.team),old);
  assert.equal(s.cards.nezha.lv,3);
  s.coins=0; const noCoins=JSON.stringify(s); assert.equal(P.train(s,'xiabing'),null); assert.equal(JSON.stringify(s),noCoins);
  s.cards.xiabing.lv=cap; s.coins=9999; assert.equal(P.train(s,'xiabing'),null); assert.equal(s.coins,9999);
  assert.equal(P.train(s,'baigu'),null);
}
{
  const s=seed(15), party=P.party(C.allyUnits(s.team,s));
  s.progress['1-6']={cleared:true,times:1}; s.expeditionSeals={'1-2':'true','nonexistent':true,'1-6':false};
  P.sanitizeSeals(s); assert.deepEqual(s.expeditionSeals,{});
  for(const [id,sim] of [['1-2',{result:'win',events:[{t:'death',uid:party[1].uid}]}],
    ['1-6',{result:'win',rounds:9}],['1-10',{result:'win'}]]) {
    const trialParty = id==='1-10'?party.map(u=>({...u,role:'护'})):party;
    assert.equal(P.settle(s,id,sim,trialParty).status,'missed'); assert.equal(s.frag,0);
  }
  assert.equal(P.settle(s,'1-2',{result:'lose',events:[]},party),null);
  assert.equal(P.settle(s,'1-2',{result:'win',events:[]},party.slice(0,5)),null);
  for(const id of Object.keys(P.writs)){
    const before=s.frag;
    const out=win(s,id);
    assert.equal(out?.status,'new',id+' real victory must be achievable');
    assert.equal(s.frag-before,P.writs[id].frag);
    const reloaded=C.sanitizeSave(JSON.parse(JSON.stringify(s)));
    P.sanitizeSeals(reloaded); assert.equal(win(reloaded,id).status,'claimed'); assert.equal(reloaded.frag,s.frag);
  }
  assert.equal(P.countSeals(s),3);
}
console.log('PASS slot-independent targeted training; exact coin cost, cap, missing ownership, no change to team; 3 deterministic actual-engine clears; no retroactive awards, duplicate claims, invalid-party claims or losses paying.');
