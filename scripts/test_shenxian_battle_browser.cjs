/* Exercise the actual Shenxian map -> battle -> result UI at phone sizes.
 * Instrument canvas image draws (not implementation constants) to verify formation.
 * CHROME_PATH: installed desktop Chromium. SX_CAPTURE_DIR: optional screenshots.
 */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.SX_PLAYWRIGHT || 'playwright');
const assets = process.env.SX_ASSET_DIR || path.resolve(__dirname, '../app/src/main/assets/shenxian');
const D = require(path.join(assets, 'data.js')), C = require(path.join(assets, 'core.js'));
const front = ['sun_wukong','nezha','zhu_bajie'], back = ['nvwa','erlang','jiangziya'];
const names = ids => ids.map(id => D.card(id).art);
const key = 'better.shenxian.v1';
const serve = require('./shenxian_test_server.cjs');
function fixture(boss) {
  const save = C.newSave(1951);
  for (const id of [...front,...back]) save.cards[id] = {n:1,lv:15,star:2,exp:0};
  save.team = {front:front.slice(),back:back.slice()};
  if (boss) for (const st of D.STAGES.slice(0,-1)) save.progress[st.id] = {cleared:true,times:1};
  return save;
}
(async()=>{
  const {server,url} = await serve(assets);
  let browser;
  try {
    browser = await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
    for (const [width,height] of [[360,640],[393,852]]) {
      const context = await browser.newContext({viewport:{width,height},deviceScaleFactor:1.5,isMobile:true,hasTouch:true,locale:'zh-CN'});
      const page = await context.newPage(), errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(()=>{
        window.__sxFrame=[];
        const proto=CanvasRenderingContext2D.prototype, clear=proto.clearRect, draw=proto.drawImage;
        proto.clearRect=function(...args){if(this.canvas.id==='battle-canvas') window.__sxFrame=[];return clear.apply(this,args);};
        proto.drawImage=function(image,x,y,w,h,...rest){
          const result=draw.call(this,image,x,y,w,h,...rest);
          if(this.canvas.id==='battle-canvas'&&image instanceof HTMLImageElement&&image.naturalWidth&&Number.isFinite(h)) {
            const src=new URL(image.currentSrc).pathname;
            window.__sxFrame.push({art:src.split('/').pop(),src,x:x+w/2,y:y+h/2});
          }
          return result;
        };
      });
      await page.goto(url);
      async function seed(boss) {
        await page.evaluate(([key,save])=>localStorage.setItem(key,JSON.stringify(save)),[key,fixture(boss)]);
        await page.reload();
      }
      async function start(id,enemyCount) {
        await page.locator('#btn-map').tap();
        await page.locator('.map-node').filter({has:page.locator('.mn-name').filter({hasText:new RegExp('^'+id+'\\s')})}).tap();
        await page.locator('#battle-canvas').waitFor({state:'visible'});
        // Same as the native host pausing the replay; capture an actual rendered opening frame.
        await page.evaluate(()=>SXApp.pause());
        const want=6+enemyCount+1;
        await page.waitForFunction(n=>window.__sxFrame.length>=n,want,{timeout:10000});
      }
      async function formation(enemyCount,hasBack,boss=false) {
        const frame=await page.evaluate(()=>({draws:window.__sxFrame,canvas:document.querySelector('#battle-canvas').getBoundingClientRect().toJSON(),buttons:document.querySelector('.battle-ctl').getBoundingClientRect().toJSON()}));
        const {draws,canvas,buttons}=frame;
        assert.ok(draws.some(d=>d.art==='battle_bg.webp'),'background not decoded');
        const allies=draws.filter(d=>names([...front,...back]).includes(d.art));
        const enemies=draws.filter(d=>d.art==='enemy_minion.webp'||d.art==='enemy_boss.webp');
        assert.equal(allies.length,6);
        assert.equal(enemies.length,enemyCount);
        const get=ids=>ids.map(id=>allies.find(a=>a.art===D.card(id).art));
        const f=get(front),b=get(back);
        const mean=rows=>rows.reduce((a,x)=>a+x.y,0)/rows.length;
        const mid=canvas.height/canvas.width*720/2;
        assert.ok(enemies.every(a=>a.y<mid),'enemy must be above screen centre');
        assert.ok(allies.every(a=>a.y>mid),'ally must be below screen centre');
        assert.ok(Math.max(...enemies.map(a=>a.y))<Math.min(...f.map(a=>a.y)),'front lines face one another');
        assert.ok(mean(f)<mean(b),'our front row must be above our back row');
        for(const group of [f,b]){
          assert.ok(group[0].x<group[1].x&&group[1].x<group[2].x,'3 columns preserve slot order');
          assert.ok(Math.max(...group.map(a=>a.y))-Math.min(...group.map(a=>a.y))<1,'row alignment');
        }
        assert.ok(b.every(d=>d.y*canvas.width/720+canvas.y<buttons.y-32),'back row clear of battle controls');
        if(hasBack) assert.ok(Math.max(...enemies.map(a=>a.y))-Math.min(...enemies.map(a=>a.y))>100,'enemy back/front must be separate');
        if(boss) assert.ok(enemies.some(a=>a.art==='enemy_boss.webp'),'boss illustration not drawn');
        if(process.env.SX_CAPTURE_DIR) {
          fs.mkdirSync(process.env.SX_CAPTURE_DIR,{recursive:true});
          await page.screenshot({path:path.join(process.env.SX_CAPTURE_DIR,width+'-'+(boss?'boss':hasBack?'two-rows':'normal')+'.png')});
        }
      }
      await seed(false);
      await start('1-1',3);
      await formation(3,false);
      const baseline=await page.evaluate(()=>window.__sxFrame);
      await page.locator('#btn-speed').tap();
      assert.equal(await page.locator('#btn-speed').textContent(),'2x');
      // An actual acting ally must advance upward, not sideways as in the old battle.
      await page.waitForFunction(({baseline,arts})=>window.__sxFrame.some(a=>{
        const old=baseline.find(d=>d.art===a.art);
        return arts.includes(a.art)&&old&&a.y<old.y-4&&Math.abs(a.x-old.x)<5;
      }),{baseline,arts:names([...front,...back])},{timeout:7000});
      await page.locator('#btn-skip').tap();
      await page.locator('#ov-result').waitFor({state:'visible'});
      assert.equal(await page.locator('#res-title').textContent(),'胜利');
      assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).progress['1-1'].times,key),1);
      await page.getByRole('button',{name:'下一关',exact:true}).tap();
      await page.evaluate(()=>SXApp.pause());
      await page.waitForFunction(()=>window.__sxFrame.length>=11);
      await formation(4,true);
      await seed(true);
      await start('1-10',3);
      await formation(3,false,true);
      // Old saves route to the same encounters. Check the actual *enemy half* of
      // each painted frame, not a filename returned by the skin selector.
      for(const [skin,sid,cast] of [
        ['q','1-4B',['extra_stone','extra_stone','extra_stone','enemy_boss']],
        ['q','1-6',['tianbing','tianbing','tianbing','extra_celestial']],
        ['classic','1-6',['enemy_minion','enemy_minion','enemy_minion','enemy_boss']]
      ]) {
        await seed(true);
        if(await page.locator('html').getAttribute('data-skin')!==skin) await page.locator('#btn-skin').tap();
        await start(sid,cast.length);
        const actual=await page.evaluate(()=>{
          const cv=document.querySelector('#battle-canvas').getBoundingClientRect();
          return window.__sxFrame.filter(d=>d.art!=='battle_bg.webp' && d.y<cv.height/cv.width*720/2).map(d=>d.src);
        });
        const expected=cast.map(id=>'/android_asset/shenxian/art/'+(skin==='q'?'q/':'')+id+'.webp');
        assert.deepEqual(actual.sort(),expected.sort(),sid+' wrong enemy cast on '+skin);
        if(process.env.SX_CAPTURE_DIR) await page.screenshot({path:path.join(process.env.SX_CAPTURE_DIR,width+'-'+skin+'-enemy-'+sid+'.png')});
      }
      assert.deepEqual(errors,[]);
      console.log('PASS '+width+'x'+height+': real opening formations, speed, skip, reward, next stage, boss and skin-specific enemy portraits');
      await context.close();
    }
  } finally {if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
