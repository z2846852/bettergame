// Check what a player actually sees, not just whether a skin ID has been saved.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const {chromium} = require(process.env.SX_PLAYWRIGHT || 'playwright');
const serve = require('./shenxian_test_server.cjs');
const assets = process.env.SX_ASSET_DIR || path.resolve(__dirname,'../app/src/main/assets/shenxian');
const D = require(path.join(assets,'data.js'));
const KEY = 'better.shenxian.v1';
const PREF = 'better.shenxian.skin.v1';
const front=['sun_wukong','nezha','zhu_bajie'], back=['erlang','jiangziya','nvwa'];
// Existing v0.6.82 data without a skin preference or post-v0.6.82 progression fields.
const legacy = {v:2,seed:1951,gems:1760,coins:12408,frag:44,pulls:14,sinceUR:2,battles:19,
  cards:Object.fromEntries(D.CARDS.map((c,i)=>[c.id,{n:1+(i%2),lv:12,star:2,exp:3+i}])),
  team:{front,back}, progress:{'1-1':{cleared:true,times:7}},
  shop:{firstBuy:true,totalPaid:6,monthly:{startDay:'',lastClaimDay:'',days:0}},codexClaims:{},legacyExtra:{note:'preserve'}};
async function shot(page,id) {
  if (!process.env.SX_CAPTURE_DIR) return;
  fs.mkdirSync(process.env.SX_CAPTURE_DIR,{recursive:true});
  await page.screenshot({path:path.join(process.env.SX_CAPTURE_DIR,id+'.png')});
}
async function visibleSkin(page,skin) {
  assert.equal(await page.locator('html').getAttribute('data-skin'),skin);
  assert.ok(await page.locator('#btn-skin').isVisible(),'skin toggle visible at home');
}
// Decode the bytes used by the real image, and fingerprint its *luminance structure*
// (not filename or palette). Manual tiny-size art review remains a separate check.
async function images(page,selector,skin,count) {
  const loc = page.locator(selector);
  await loc.first().waitFor({state:'visible'});
  assert.equal(await loc.count(),count,selector+' count');
  const arr = await loc.evaluateAll(async imgs=>Promise.all(imgs.map(async img=>{
    await img.decode();
    if (img.naturalWidth<64 || img.naturalHeight<64) throw Error('broken/missing art: '+img.src);
    const c=document.createElement('canvas');c.width=13;c.height=12;
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0,13,12);
    const rgba=ctx.getImageData(0,0,13,12).data;
    const y=(n)=>rgba[n*4]*.299+rgba[n*4+1]*.587+rgba[n*4+2]*.114;
    let fingerprint='';
    for(let row=0;row<12;row++)for(let x=0;x<12;x++){
      const i=row*13+x;fingerprint+=y(i)>y(i+1)?'1':'0';
    }
    return {src:new URL(img.currentSrc).pathname,id:img.dataset.character,role:img.dataset.role,fingerprint};
  })));
  for(const x of arr) {
    assert.ok(D.card(x.id),selector+' missing hero id: '+x.id);
    assert.equal(D.card(x.id).role,x.role,selector+' role mismatch');
    assert.ok(x.src.endsWith('/art/'+(skin==='q'?'q/':'')+D.card(x.id).art),x.src+' wrong skin for '+x.id);
  }
  return arr;
}
(async()=>{
  const {server,url}=await serve(assets);
  let browser;
  try {
    browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
    for(const [width,height] of [[360,640],[393,852]]) {
      const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:1.5,locale:'zh-CN'});
      const page=await context.newPage(), errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('response',r=>{if(r.status()>=400 && !r.url().endsWith('favicon.ico'))errors.push(r.status()+' '+r.url());});
      // Observe decoded images passed to the real battle canvas, including both enemy kinds.
      await page.addInitScript(()=>{window.__qaArtSeen=[];const p=CanvasRenderingContext2D.prototype,draw=p.drawImage;
        p.drawImage=function(img,...args) {
          const rv=draw.call(this,img,...args);
          if(this.canvas.id==='battle-canvas' && img instanceof HTMLImageElement && img.naturalWidth>0){
            const s=new URL(img.currentSrc).pathname;if(!window.__qaArtSeen.includes(s))window.__qaArtSeen.push(s);
          }
          return rv;
        };
      });
      await page.goto(url);
      // Cold start: even if no heroes are owned, new players can actually see the new skin.
      await visibleSkin(page,'q');
      await page.locator('#btn-codex').tap();
      assert.equal(await page.locator('#codex-grid .codex-slot').count(),D.CARDS.length);
      await images(page,'#codex-grid .hero-skin-art','q',D.CARDS.length);
      await page.locator('#codex-grid .codex-slot').first().tap();
      assert.equal(await page.locator('#detail-body .star-btn:enabled').count(),0,'unowned preview cannot upgrade');
      await page.locator('#detail-close').tap();
      await page.locator('#codex-back').tap();
      await page.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify(s)),[KEY,legacy]);
      await page.reload();
      const save=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),KEY);
      const before=await save();
      for(const k of Object.keys(legacy)) assert.deepEqual(before[k],legacy[k],'legacy field '+k);
      let qFingerprints;
      for(const mode of ['q','classic']) {
        if(mode==='classic') {
          await page.locator('#btn-skin').tap();
          assert.equal(await page.evaluate(k=>localStorage.getItem(k),PREF),'classic');
          await page.reload();
        }
        await visibleSkin(page,mode);
        await page.locator('#btn-codex').tap();
        const art=await images(page,'#codex-grid .hero-skin-art',mode,D.CARDS.length);
        const fps=Object.fromEntries(art.map(a=>[a.id,a.fingerprint]));
        if(mode==='q'){
          qFingerprints=fps;
          assert.equal(new Set(Object.values(fps)).size,D.CARDS.length,'duplicate grayscale compositions');
          const tags=await page.locator('#codex-grid .codex-slot').evaluateAll(slots=>slots.map(slot=>{
            const tag=slot.querySelector('.codex-role'),name=slot.querySelector('.codex-name'),box=slot.getBoundingClientRect();
            // Visibility alone doesn't catch labels cut off by overflow:hidden on a small card.
            const fits=el=>{if(!el)return false;const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&
              r.left>=box.left-1&&r.top>=box.top-1&&r.right<=box.right+1&&r.bottom<=box.bottom+1&&getComputedStyle(el).visibility!=='hidden';};
            return {role:slot.dataset.role,text:tag?.textContent.trim(),visible:fits(name)&&fits(tag),box:box.toJSON()};}));
          for(const t of tags)assert.ok(t.visible&&t.text?.includes(t.role),'missing visible role identity '+JSON.stringify(t));
          for(const [i,a] of tags.entries())for(const b of tags.slice(i+1)){
            const overlapX=Math.min(a.box.right,b.box.right)-Math.max(a.box.left,b.box.left);
            const overlapY=Math.min(a.box.bottom,b.box.bottom)-Math.max(a.box.top,b.box.top);
            assert.ok(overlapX<=1||overlapY<=1,'catalogue cards cover one another: '+overlapX+'×'+overlapY);
          }
          assert.equal(new Set(tags.map(t=>t.text)).size,Object.keys(D.ROLES).length,'roles not distinguishable without color');
        }else for(const id in fps)assert.notEqual(fps[id],qFingerprints[id],'skin only renamed: '+id);
        await shot(page,width+'-'+mode+'-codex');
        await page.locator('#codex-grid .codex-slot').first().tap();
        await images(page,'#detail-body .hero-skin-art',mode,1);
        await page.locator('#detail-close').tap();
        await page.locator('#codex-back').tap();
        await page.locator('#btn-team').tap();
        await images(page,'.team-row .hero-skin-art',mode,6);
        await shot(page,width+'-'+mode+'-formation');
        await page.locator('#row-front .slot').first().tap();
        await images(page,'#pick-list .hero-skin-art',mode,D.CARDS.length);
        await page.locator('#pick-close').tap();
        await page.locator('#team-back').tap();
      }
      assert.deepEqual(await save(),before,'cosmetic actions must not mutate progress');
      await page.locator('#btn-single').tap();
      await images(page,'#gacha-grid .hero-skin-art','classic',1);
      await page.locator('#btn-accept').tap();
      assert.equal((await save()).gems,before.gems-60);
      const after=await save();
      await page.locator('#btn-skin').tap();
      await page.reload();
      await visibleSkin(page,'q');
      assert.deepEqual(await save(),after,'switching back preserves the pull');
      await page.locator('#btn-map').tap();
      await page.locator('.map-node').filter({hasText:'1-1 '}).first().tap();
      await page.locator('#battle-canvas').waitFor({state:'visible'});
      await page.evaluate(()=>SXApp.pause());
      const files=[...front,...back].map(id=>D.card(id).art).concat('enemy_minion.webp');
      await page.waitForFunction(files=>files.every(name=>window.__qaArtSeen.some(p=>p.endsWith('/art/q/'+name))),files,{timeout:9000});
      await shot(page,width+'-q-battle');
      await page.locator('#btn-skip').tap();
      await page.locator('#ov-result').waitFor({state:'visible'});
      assert.equal((await save()).progress['1-1'].times,8,'replay settled once');
      // Don't reload for this switch: a stale battle image cache could otherwise pass.
      await page.getByRole('button',{name:'返回地图',exact:true}).tap();
      await page.locator('#map-back').tap();
      await page.locator('#btn-skin').tap();
      await visibleSkin(page,'classic');
      await page.evaluate(()=>{window.__qaArtSeen=[];});
      await page.locator('#btn-map').tap();
      await page.locator('.map-node').filter({hasText:'1-1 '}).first().tap();
      await page.locator('#battle-canvas').waitFor({state:'visible'});
      await page.evaluate(()=>SXApp.pause());
      await page.waitForFunction(files=>files.every(name=>window.__qaArtSeen.some(p=>p.endsWith('/art/'+name))),files,{timeout:9000});
      const seen=await page.evaluate(()=>window.__qaArtSeen);
      assert.equal(seen.some(p=>p.includes('/art/q/')),false,'previous skin leaked into the next battle');
      await page.locator('#btn-skip').tap();
      await page.locator('#ov-result').waitFor({state:'visible'});
      assert.equal((await save()).progress['1-1'].times,9,'classic repeat settled once');
      assert.deepEqual(errors,[],'no missing assets or browser errors');
      await context.close();
      console.log('PASS '+width+'x'+height+' Q/classic artwork, setup, gacha, legacy save, battle draw + settlement');
    }
  } finally {if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
