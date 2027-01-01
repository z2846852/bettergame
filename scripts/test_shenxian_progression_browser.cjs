// Use the Android game's bundled, offline HTML entry. Only initial save fixtures are injected.
// All spending, runs, battle results and duplicate-reward checks use real UI actions.
'use strict';
const assert=require('node:assert/strict'),p=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.SX_PLAYWRIGHT||'playwright');
const dir=process.env.SX_ASSET_DIR||p.resolve(__dirname,'../app/src/main/assets/shenxian'), C=require(p.join(dir,'core')),D=require(p.join(dir,'data'));
const strong=['sun_wukong','nezha','zhu_bajie','nvwa','erlang','jiangziya'];
const weak=['xiaozuanfeng','xiabing','shaseng','houzi','benboerba','laogui'];
const key='better.shenxian.v1';
function fixture(ids,lv) {
  const s=C.newSave(7);
  for(const id of ids) s.cards[id]={n:1,lv,star:1,exp:0};
  s.cards.tianbing={n:1,lv:1,star:1,exp:40}; // bench recruit, 20 XP from next level
  s.team={front:ids.slice(0,3),back:ids.slice(3)};
  for(const st of D.STAGES) s.progress[st.id]={cleared:true,times:1}; // old save, no suspension of prior rewards
  return s;
}
(async()=>{
  const b=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
  try {
    const pg=await b.newPage({viewport:{width:360,height:640},hasTouch:true,isMobile:true});
    const errors=[];pg.on('pageerror',e=>errors.push(e.message));
    await pg.goto(pathToFileURL(p.join(dir,'index.html')).href);
    async function reset(s){await pg.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[key,s]);await pg.reload();}
    const save=()=>pg.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    async function battle(id){
      if(await pg.locator('#scr-home').isVisible())await pg.locator('#btn-map').tap();
      const node=pg.locator('.map-node').filter({has:pg.locator('.mn-name').filter({hasText:new RegExp('^'+id+'\\s')})});
      await node.tap(); await pg.locator('#btn-skip').tap(); await pg.locator('#ov-result').waitFor({state:'visible'});
      return pg.locator('#res-body').innerText();
    }
    await reset(fixture(strong,1));
    await pg.locator('#btn-codex').tap();
    await pg.locator('.codex-slot').filter({has:pg.locator('.codex-name',{hasText:'天兵'})}).tap();
    assert.equal(await pg.locator('.sx-train').isDisabled(),true);
    assert.match(await pg.locator('.sx-train').innerText(),/追平/);
    assert.equal((await save()).coins,60000);
    const fixtureStrong=fixture(strong,15);await reset(fixtureStrong);
    await pg.locator('#btn-codex').tap();
    await pg.locator('.codex-slot').filter({has:pg.locator('.codex-name',{hasText:'天兵'})}).tap();
    const train=pg.locator('.sx-train');assert.ok((await train.textContent()).includes('200 金币'));
    await train.tap();let s=await save(); assert.equal(s.cards.tianbing.lv,2);assert.equal(s.cards.tianbing.exp,0);
    assert.equal(s.coins,fixtureStrong.coins-200);assert.deepEqual(s.team,fixtureStrong.team);
    await pg.reload();assert.equal((await save()).cards.tianbing.lv,2);
    await pg.locator('#btn-map').tap();
    assert.match(await pg.locator('#map-progress').innerText(),/悬赏 0\/3/);assert.equal(await pg.locator('.sx-writ').count(),3);
    for(const id of ['1-2','1-6','1-10']){
      const before=await save();const text=await battle(id);
      assert.match(text,/悬赏达成/);s=await save();assert.equal(s.expeditionSeals[id],true);
      assert.equal(s.frag-before.frag,D.stage(id).again.frag+({'1-2':5,'1-6':12,'1-10':25})[id]);
      await pg.getByRole('button',{name:'返回地图',exact:true}).tap();
    }
    assert.match(await pg.locator('#map-progress').innerText(),/悬赏 3\/3/);assert.equal(await pg.locator('.sx-writ.sx-earned').count(),3);
    await pg.reload();const before=await save();assert.doesNotMatch(await battle('1-2'),/悬赏达成/);
    assert.equal((await save()).frag-before.frag,D.stage('1-2').again.frag);
    await reset(fixture(weak,1));const lossBefore=(await save()).frag;
    await battle('1-10');assert.equal(await pg.locator('#res-title').innerText(),'惜败');
    assert.equal((await save()).frag,lossBefore);assert.deepEqual((await save()).expeditionSeals,{});
    assert.deepEqual(errors,[]);
    console.log('PASS 360×640: bench training/payment/reload, old-save map 0/3 → three actual earned badges, replay only pays normal reward, losing boss pays nothing.');
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
