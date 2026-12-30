/* Opt-in real Chromium smoke tour, served from local repository assets only.
 * V2_PLAYWRIGHT: playwright module; CHROME_PATH: desktop Chrome/Chromium; V2_CAPTURE_DIR: optional PNG directory. */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const pw=require(process.env.V2_PLAYWRIGHT||'playwright');
const assets=path.resolve(__dirname,'../app/src/main/assets/virus2');
(async()=>{
 const shots=process.env.V2_CAPTURE_DIR;if(shots)fs.mkdirSync(shots,{recursive:true});
 const server=http.createServer((req,res)=>{const b=req.url.split('?')[0].replace(/^\/+/, '')||'index.html';
   if(!/^(index\.html|[\w-]+\.(css|js)|art\/(?:home\.webp|arena\.webp|sprites\.png))$/.test(b)||!fs.existsSync(path.join(assets,b))){res.writeHead(404).end();return;}
   res.setHeader('Content-Type',({html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',webp:'image/webp',png:'image/png'})[b.split('.').pop()]);
   if(process.env.V2_TEST_CORRUPT_ART===b){res.end('corrupt test fixture, still HTTP 200');return;}
   fs.createReadStream(path.join(assets,b)).pipe(res);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await pw.chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
  const device=await browser.newContext({viewport:{width:393,height:852},deviceScaleFactor:1.5,hasTouch:true,isMobile:true,locale:'zh-CN',reducedMotion:'reduce'});
  const p=await device.newPage(),errors=[],artRequests=new Map();p.on('response',r=>{if(/\/art\//.test(r.url()))artRequests.set(new URL(r.url()).pathname,r.status());});p.on('pageerror',e=>errors.push(e.message));
  // Instrument the real canvas without changing game state. A successful HTTP response is not a successful decode/draw.
  await p.addInitScript(()=>{
    window.__illustrationDraws={};const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
      const result=draw.call(this,image,...args);
      if(this.canvas.id==='canvas' && image instanceof HTMLImageElement && image.naturalWidth>0){
        const key=new URL(image.src).pathname.split('/').pop();
        window.__illustrationDraws[key]=(window.__illustrationDraws[key]||0)+1;
      }
      return result;
    };
  });
  // Poll from the test process, keeping script-src 'self' even in older Chromium.
  async function waitUntil(check,arg,{timeout=30000}={}){
    const end=Date.now()+timeout;
    do{if(await p.evaluate(check,arg))return;await p.waitForTimeout(80);}while(Date.now()<end);
    throw Error('Timed out waiting for '+String(check)+' '+JSON.stringify(errors));
  }
  const snap=async name=>{if(shots)await p.screenshot({path:path.join(shots,name+'.png')});};
  await p.goto('http://127.0.0.1:'+server.address().port+'/index.html');
  assert.equal(await p.locator('#loadouts button').count(),18);
  assert.equal(await p.locator('#boot-error').isHidden(),true);await waitUntil(()=>document.querySelector('.cover-illustration').naturalWidth>0,null,{timeout:12000});await snap('01-home');
  const arcLabel=await p.evaluate(()=>V2.weapons.survivorCatalog.weapons.find(item=>item.id==='arc')?.title);
  // Choose by the accessible weapon name, independent of layout and visual styling.
  assert.ok(arcLabel,'arc starter has a readable label');
  await p.getByRole('button',{name:arcLabel,exact:true}).tap();await p.locator('#run-launch').tap();
  await waitUntil(()=>window.V2App?.getWorld()?.enemies?.length>=8,{},{timeout:15000});
  assert.equal(await p.locator('#skill').isVisible(),false);
  try{await waitUntil(()=>window.__illustrationDraws['arena.webp']>0&&window.__illustrationDraws['sprites.png']>0,null,{timeout:12000});}
  catch(error){throw new Error('Battle illustration never decoded and drew on canvas: '+JSON.stringify(await p.evaluate(()=>window.__illustrationDraws)),{cause:error});}
  console.log('Decoded and drawn on battle canvas',JSON.stringify(await p.evaluate(()=>window.__illustrationDraws)));
  if(process.env.V2_ART_ONLY==='1'){
    await p.locator('#lab-toggle').tap();await p.locator('#hold').tap();
    const t=await p.evaluate(()=>V2App.getWorld().stageTime);
    assert.equal(await p.evaluate(()=>V2App.getWorld().run.sandbox),false);
    await p.locator('#hard').tap();
    assert.deepEqual(await p.evaluate(()=>{const w=V2App.getWorld();return [w.stageTime,w.runConfig.density,w.run.sandbox];}),[t,1.6,true]);
    await p.locator('#normal').tap();await p.locator('#lab-stats').check();await p.locator('#hide-lab').tap();
    await p.locator('#more').tap();
    assert.deepEqual(await p.evaluate(()=>{const w=V2App.getWorld();return [w.runConfig.density,w.run.sandbox];}),[1.2,true]);
    assert.deepEqual(errors,[]);return;
  }
  const active=p.locator('#canvas'),rect=await active.boundingBox();assert.ok(rect.height>550,'playable portrait area is too small');
  const initial=await p.evaluate(()=>({x:V2App.getWorld().player.x,phase:V2App.getWorld().phase,t:V2App.getWorld().stageTime}));await snap('02-battle');const raw=await p.context().newCDPSession(p);const point={x:rect.x+rect.width*.5,y:rect.y+rect.height*.67};
  await raw.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await raw.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:point.x+32,y:point.y-16}]});
  await p.waitForTimeout(180);await raw.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const at=await p.evaluate(()=>({x:V2App.getWorld().player.x,starter:V2App.getWorld().player.weapon,count:V2App.getWorld().enemies.length,t:V2App.getWorld().stageTime}));
  assert.ok(at.x>initial.x+1,'drag was not registered: '+JSON.stringify({at,initial,state:await p.evaluate(()=>V2App.state()),errors}));assert.equal(at.starter,'arc');
  await waitUntil(()=>V2App.getWorld().stageTime>3.2);await snap('02-battle');await p.locator('#inventory-open').tap();
  assert.equal(await p.locator('#panel h2').innerText(),'本局构筑');
  assert.equal(await p.locator('.rack i').count(),12);assert.ok((await p.locator('#panel').innerText()).includes('圣遗物'));
  const t1=await p.evaluate(()=>V2App.getWorld().stageTime);await p.waitForTimeout(240);
  assert.equal(await p.evaluate(()=>V2App.getWorld().stageTime),t1);await snap('03-build');
  await p.locator('#panel button').getByText('返回战斗',{exact:true}).tap();await waitUntil(()=>V2App.getWorld().phase==='upgrade',{},{timeout:55000});
  await p.locator('#panel .choice').first().waitFor();const choices=await p.locator('#panel .choice').allTextContents();assert.ok(choices.length>=2);
  const level=await p.evaluate(()=>V2App.getWorld().runLevel);
  await snap('04-upgrade');await p.locator('#panel .choice').first().tap();
  await waitUntil(()=>!V2App.state().modal);await p.locator('#pause').tap();
  assert.ok((await p.locator('#panel').innerText()).includes('继续战斗'));await p.locator('#panel button').getByText('结束本局，返回入口',{exact:true}).tap();
  await p.locator('#unlock-label').tap();assert.equal(await p.locator('.unlock-row:not(.weapon-entry)').count(),4);assert.equal(await p.locator('.weapon-entry').count(),18);await snap('05-collection');await p.locator('#panel button').last().tap();
  await p.locator('#gm-open').tap();assert.equal(await p.locator('#gm-density').isVisible(),true);await p.locator('#gm-protect').check();await p.locator('#gm-seed').fill('1951');await p.locator('#gm-launch').tap();
  // Deterministic accelerated GM replay. Use only the actual World.update movement/card input to obtain loot; no state grafting.
  const loot=await p.evaluate(()=>{
    const w=V2App.getWorld();for(let i=0;i<120*320;i++){
      const h=i%120===0?V2.runs.hud(w):null;
      if(h?.gear.bag.length>=1&&w.phase==='playing')break;
      const choice=['upgrade','route'].includes(w.phase)?0:null;
      w.update(1/120,{x:240+Math.sin(i/255)*111,y:530+Math.cos(i/584)*55,active:true,choice,skill:false});
      if(i%120===0)w.events.length=0;
    }
    const h=V2.runs.hud(w);return {phase:w.phase,t:w.stageTime,kills:w.kills,old:h.gear.slots.map(x=>x.item?.id),bag:h.gear.bag.map(x=>x.id)};
  });
  assert.ok(loot.bag.length,JSON.stringify(loot));await p.locator('#inventory-open').tap();
  await p.locator('#panel .equip-button').first().waitFor();await snap('06-equipment-comparison');
  await p.locator('#panel .equip-button').first().tap();assert.ok(await p.evaluate(id=>V2.runs.hud(V2App.getWorld()).gear.slots.some(s=>s.item?.id===id),loot.bag[0]));
  await p.locator('#panel button').getByText('返回战斗',{exact:true}).tap();await p.waitForTimeout(520);await snap('07-late-battle');
  console.log('GM accelerated real engine inventory and swap:',JSON.stringify(loot));
  // A second normal run, no GM settings or invulnerability. Replay legal motion and choices
  // through the actual World.update to the second sector; then let real rAF render combat.
  await p.locator('#pause').tap();await p.locator('#panel button').getByText('结束本局，返回入口',{exact:true}).tap();
  await p.locator('#run-launch').tap();const normal=await p.evaluate(()=>{
    const w=V2App.getWorld();let next={x:240,y:480};
    for(let i=0;i<120*140;i++){
      if(!['playing','upgrade','route'].includes(w.phase))break;
      const t=w.stageTime,find=i%32===0;
      if(find){let high=-Infinity;const ax=240+163*Math.sin(t*.49),ay=461+161*Math.cos(t*.49);
        for(let j=0;j<12;j++){const a=j*Math.PI/6,x=Math.max(28,Math.min(452,w.player.x+80*Math.cos(a))),y=Math.max(40,Math.min(755,w.player.y+80*Math.sin(a)));
          let score=-Math.hypot(x-ax,y-ay);for(const e of w.enemies){if(!e.dead)score-=3*Math.max(0,79-Math.hypot(x-e.x,y-e.y)+(e.r||10));}
          for(const b of w.bullets){if(b.team==='enemy')score-=2.5*Math.max(0,62-Math.hypot(x-b.x-b.vx*.1,y-b.y-b.vy*.1));}
          if(score>high){high=score;next={x,y};}
        }}
      w.update(1/120,{...next,active:true,choice:w.phase==='playing'?null:0,skill:false});
      if(i%45===0)w.events.length=0;
      if(w.phase==='playing'&&w.stageTime>88&&w.events.some(e=>e.type==='hit'&&e.critical)&&w.enemies.length>=25)break;
    }
    return {mode:w.runMode,phase:w.phase,t:w.stageTime,live:w.enemies.filter(e=>!e.dead).length,health:w.player.hp,seed:w.initialSeed};
  });
  if(normal.phase==='playing'){await p.waitForTimeout(190);await snap('08-normal-midrun');}
  console.log('Normal combat replay:',JSON.stringify(normal));
  // Continue the actual normal engine to the result, using only legal gameplay inputs.
  const end=await p.evaluate(()=>{
    const w=V2App.getWorld();let next={x:240,y:480};
    for(let i=0;i<120*620&&['playing','upgrade','route'].includes(w.phase);i++){
      const t=w.stageTime;if(i%36===0){let high=-Infinity;const ax=240+160*Math.sin(t*.48),ay=456+168*Math.cos(t*.48);
        for(let j=0;j<12;j++){const a=j*Math.PI/6,x=Math.max(29,Math.min(451,w.player.x+84*Math.cos(a))),y=Math.max(40,Math.min(755,w.player.y+84*Math.sin(a)));
          let score=-Math.hypot(x-ax,y-ay);for(const e of w.enemies){if(!e.dead)score-=3*Math.max(0,78-Math.hypot(x-e.x,y-e.y)+(e.r||10));}
          for(const b of w.bullets){if(b.team==='enemy')score-=2.5*Math.max(0,62-Math.hypot(x-b.x-b.vx*.1,y-b.y-b.vy*.1));}
          if(score>high){high=score;next={x,y};}
        }}
      w.update(1/120,{...next,active:true,choice:w.phase==='playing'?null:0,skill:false});if(i%120===0)w.events.length=0;
    }
    return {phase:w.phase,t:w.stageTime,kills:w.kills,score:w.score};
  });
  assert.ok(['won','lost'].includes(end.phase),JSON.stringify(end));await waitUntil(()=>V2App.state().modal==='result');await snap('09-result');console.log('Automated engine/result UI smoke (not human playability):',JSON.stringify(end));
  assert.deepEqual(errors,[]);for(const art of ['home.webp','arena.webp','sprites.png'])assert.equal(artRequests.get('/art/'+art),200,'local art request '+art);console.log(JSON.stringify({phone:'393x852; mobile Chromium/CDP touch',rect,selected:at,firstLevel:level,choices,errors,screenshots:shots||null},null,2));
 } finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
