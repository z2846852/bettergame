'use strict';
// Independent gameplay smoke from only public player inputs. No instakills, injected
// drops, fake wave ends, manipulated HP or artificial enemy lists.
const test=require('node:test'), assert=require('node:assert/strict'), path=require('node:path');
const root=path.join(__dirname,'../app/src/main/assets/virus2');
for(const f of ['levels','weapons','horde','runs','core']) require(path.join(root,f+'.js'));
function pilot(seed,{mode='run',density=1,style='target',route='safe',weapon='ricochet'}={}) {
  const w=new globalThis.V2.World(1,seed,{mode,density}); w.player.weapon=weapon;
  const cards={ricochet:['spread-up','relay-up','rate-up'],orbit:['pierce-up','ward-up'],implosion:['tide-up','fuse-up']};
  let peak=0, actualSpawns=0, target={}, offers=[], gates=[], steps=0,lateSight=0,lateTicks=0,lateEmpty=0;
  const spawn=w.spawnEnemy; w.spawnEnemy=function(...args){actualSpawns++;return spawn.apply(this,args);};
  for(;steps<120*225&&!['won','lost'].includes(w.phase);steps++){
    let choice=null;
    if(w.phase==='upgrade') {
      offers.push(w.choices.map(c=>c.id)); const pick=cards[weapon].find(id=>w.choices.some(c=>c.id===id));
      choice=Math.max(0,w.choices.findIndex(c=>c.id===pick));
    }else if(w.phase==='route') {gates.push(w.wave);choice=w.choices.findIndex(c=>c.id===route);}
    if(steps%12===0){
      const visible=w.enemies.filter(e=>!e.dead&&e.hp>0&&e.y>=0&&e.y<=800);
      peak=Math.max(peak,visible.length);
      if(w.wave===4||w.wave===5){lateSight+=visible.length;lateTicks++;if(!visible.length)lateEmpty++;}
      const prio=visible.filter(e=>e.y<650).sort((a,b)=>(b.breachCost||0)-(a.breachCost||0)||b.y-a.y)[0];
      let x=prio?.x||w.player.x;
      for(const b of w.bullets){if(b.team==='enemy'&&b.y>565&&b.y<685&&Math.abs(b.x-x)<32)x+=x<240?65:-65;}
      for(const e of w.enemies){if(e.y>605&&e.y<705&&Math.abs(e.x-x)<e.r+24)x+=x<240?75:-75;}
      target={x:Math.max(25,Math.min(455,x)),y:660,active:style==='target'};
    }
    w.update(1/120,{...target,skill:style==='target'&&w.player.energy>=w.player.maxEnergy,choice}); w.events.length=0;
  }
  return {end:w.phase,steps,kills:w.kills,hp:w.player.hp,leaks:w.leaks,score:w.score,actualSpawns,peak,offers,gates,lateSight,lateTicks,lateEmpty,
    settled:w.run.routes.map(r=>({id:r.id,paid:r.settled,bonus:r.bonus})),eligible:w.getRunSummary().bestEligible};
}
test('a seeded pilot earns five drafts, navigates two forks and can reproduce the complete expedition',()=>{
  const a=pilot(7);assert.equal(a.end,'won');assert.equal(a.offers.length,5);assert.deepEqual(a.gates,[2,4]);assert.ok(a.eligible);
  assert.ok(a.lateSight/a.lateTicks>=4,'later normal waves must sustain enemy presence, not merely spike peak count');
  assert.ok(a.lateEmpty/a.lateTicks<.35,'late waves should not spend much of the battle empty');
  assert.deepEqual(pilot(7),a);const risk=pilot(7,{route:'risk',weapon:'orbit'});assert.equal(risk.end,'won');
  assert.equal(risk.settled.length,2);assert.ok(risk.settled.every(x=>x.id==='risk'&&x.paid&&x.bonus>0));
});
test('GM density changes real spawns and visible crowds, not enemy HP or a UI counter',()=>{
  const xs=[.5,1,3].map(density=>pilot(7,{mode:'gm',density}));for(const r of xs)assert.equal(r.eligible,false);
  assert.ok(xs[1].actualSpawns>1.35*xs[0].actualSpawns);assert.ok(xs[2].actualSpawns>1.7*xs[1].actualSpawns);
  assert.ok(xs[1].peak>xs[0].peak);assert.ok(xs[2].peak>xs[1].peak);
});
test('stationary ship is not a universal winning strategy even after selecting upgrades',()=>{
  const r=[1,7,1337].map(seed=>pilot(seed,{style:'idle'}));
  assert.ok(r.every(x=>['won','lost'].includes(x.end)));assert.ok(r.some(x=>x.end==='lost'));
});
