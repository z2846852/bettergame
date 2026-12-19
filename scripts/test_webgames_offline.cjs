#!/usr/bin/env node
/* Mobile Chromium smoke for the unchanged 48 titles served from the APK's asset layout.
 * Usage: node scripts/test_webgames_offline.cjs <assets-root> <Chrome binary> [report.json]
 * Uses Node 22+ WebSocket and a local-only browser profile. No third-party calls.
 */
"use strict";
const fs=require("node:fs"), os=require("node:os"), path=require("node:path"), http=require("node:http");
const {spawn}=require("node:child_process");
const assert=require("node:assert/strict");
const assets=path.resolve(process.argv[2]||"app/src/main/assets"), chrome=process.argv[3];
const report=process.argv[4];
const subset=process.argv[5]?.split(",")||null;
assert(chrome,"give absolute Chromium executable path");
const source=path.join(assets,"webgames","index.html"), hub=fs.readFileSync(source,"utf8");
const routes=[...new Set([...hub.matchAll(/href="([a-z0-9-]+)\/"/g)].map(m=>m[1]))];
assert.equal(routes.length,48);
const profile=fs.mkdtempSync(path.join(os.tmpdir(),"bg-offline-smoke-"));
const delays=ms=>new Promise(r=>setTimeout(r,ms));
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8"};
const server=http.createServer((req,res)=>{
  const raw=new URL(req.url,"http://127.0.0.1").pathname;
  let u;try{u=decodeURIComponent(raw);}catch(_){res.writeHead(400).end();return;}
  if(!u.startsWith("/assets/webgames/")){res.writeHead(403).end();return;}
  const f=path.resolve(assets,u.slice(8)+(u.endsWith("/")?"index.html":""));
  if(!f.startsWith(path.join(assets,"webgames")+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){
    res.writeHead(404).end();return;
  }
  res.writeHead(200,{"Content-Type":mime[path.extname(f)]||"text/plain","Cache-Control":"no-store"});
  fs.createReadStream(f).pipe(res);
});
let browser,ws,client,local,failed=0;
const map={
 "whack-a-mole":["button.hole.up","button.hole"],
 "tic-tac-toe":["#board .cell"], "connect-four":["#board .cell"],
 "2048":["#board","swipe-left"], "minesweeper":["#board .cell"],
 "memory-match":["#board .card"], "slide-puzzle":["#board .tile"],
 "sudoku":["#board .cell:not(.given)","button[data-n]"],
 "water-sort":["#tubes .tube"],
 "gem-match":["#board .cell","swipe-right"],
 "reversi":["#board .legal","#board .hint","#board .cell"],
 "battleship":["#btn-random","#btn-start-battle","#grid-enemy .bcell"],
 "sokoban":["#pad button[data-dir]","#board","swipe-right"],
 "lights-out":["#board .lo-cell"],
 "hanoi":["#board .peg","second"],
 "pipe-connect":["#board .tile:not(.fixed)"],
 "rush-hour":["#board .car","swipe-right"],
 "mahjong-link":["#board .tile"],
 "nonogram":["#board .cell"],
 "checkers":["#board .piece.p","#board .sq","#board"],
 "snakes-ladders":["#btn-roll"],
 "simon-says":["#board button"],
 "mancala":["#board .pit.live","button.pit.live"],
 "slingshot":["#game","swipe-left"],
 "hoop-shot":["#game","swipe-up"],
 "mini-golf":["#game","swipe-left"],
 "bowling":["#game","swipe-up"],
 "snake":["#game","swipe-up"],
 "helicopter":["#game","hold"],
 "fruit-slice":["#game","swipe-right"],
 "dino-run":["#btn-jump","#game"],
 "block-drop":["button[data-act]", "#game","swipe-left"]
};
async function init(){
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  local="http://127.0.0.1:"+server.address().port;
  browser=spawn(chrome,["--headless=new","--disable-gpu","--disable-background-networking","--disable-component-update",
    "--no-first-run","--no-default-browser-check","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1","--remote-debugging-address=127.0.0.1",
    "--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{windowsHide:true,stdio:"ignore"});
  let port;
  for(let i=0;i<100&&!port;i++){
    try{port=fs.readFileSync(path.join(profile,"DevToolsActivePort"),"utf8").split(/\r?\n/)[0];}catch(_){await delays(100);}
  }
  assert(port,"Chrome did not start");
  const targets=await fetch("http://127.0.0.1:"+port+"/json/list").then(r=>r.json());
  ws=new WebSocket(targets.find(t=>t.type==="page").webSocketDebuggerUrl);
  await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=no;});
  let id=0;
  const awaits=new Map(), listeners={};
  ws.onmessage=e=>{
    const m=JSON.parse(e.data), w=awaits.get(m.id);
    if(w){awaits.delete(m.id);clearTimeout(w.timer);m.error?w.reject(Error(m.error.message)):w.resolve(m.result);}
    const ls=listeners[m.method]||[];
    for(const l of ls)l(m.params);
  };
  client={
    call(method,params={}){
      return new Promise((resolve,reject)=>{
        const k=++id,timer=setTimeout(()=>{awaits.delete(k);reject(Error("Timeout "+method));},6000);
        awaits.set(k,{resolve,reject,timer});ws.send(JSON.stringify({id:k,method,params}));
      });
    },
    on(method,cb){(listeners[method]??=[]).push(cb);}
  };
  for(const method of ["Page.enable","Runtime.enable","Network.enable"])await client.call(method);
  await client.call("Emulation.setDeviceMetricsOverride",{width:393,height:782,deviceScaleFactor:1,mobile:true});
  await client.call("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:1});
  // Fetch interception prevents every request outside the local static asset host,
  // even if a new upstream script, tracking URL or external image slips into the snapshot.
  client.on("Fetch.requestPaused",({requestId,request})=>{
    const allowed=request.url.startsWith(local+"/assets/webgames/")||request.url.startsWith("data:");
    client.call(allowed?"Fetch.continueRequest":"Fetch.failRequest",allowed?{requestId}:{requestId,errorReason:"BlockedByClient"}).catch(()=>{});
  });
  await client.call("Fetch.enable",{patterns:[{urlPattern:"http*"}]});
  await client.call("Page.addScriptToEvaluateOnNewDocument",{source:"if(location.pathname.includes('/fruit-slice/')){window.qaFruit=[];const p=CanvasRenderingContext2D.prototype,f=p.translate;p.translate=function(x,y){if(this.canvas.id==='game'&&x>25&&x<455&&y>100&&y<565){qaFruit.push({x,y,t:performance.now()});if(qaFruit.length>24)qaFruit.shift();}return f.apply(this,arguments);};}window.qa={click:0,touch:0,audio:0};document.addEventListener('pointerdown',e=>{if(e.isTrusted&&e.pointerType==='touch')qa.touch++},true);document.addEventListener('click',e=>{if(e.isTrusted)qa.click++},true);if(window.AudioScheduledSourceNode){const f=AudioScheduledSourceNode.prototype.start;AudioScheduledSourceNode.prototype.start=function(...args){qa.audio++;return f.apply(this,args);};}"});
}
async function evalJS(expression){
  const out=await client.call("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});
  if(out.exceptionDetails)throw Error(out.exceptionDetails.exception?.description||out.exceptionDetails.text);
  return out.result?.value;
}
async function nav(url){
  const out=await client.call("Page.navigate",{url});
  if(out.errorText)throw Error(out.errorText);
  for(let i=0;i<50;i++){
    const ready=await evalJS("document.readyState==='complete' && location.href==="+JSON.stringify(url)).catch(()=>false);
    if(ready)return;
    await delays(35);
  }
  throw Error("Page did not become ready");
}
async function rect(css,nth=0){
  return evalJS("(()=>{const list=[...document.querySelectorAll("+JSON.stringify(css)+")].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&!e.disabled);const el=list["+nth+"];if(!el)return null;el.scrollIntoView({block:'nearest'});const r=el.getBoundingClientRect(),x=Math.min(innerWidth-5,Math.max(5,r.left+r.width*.5)),y=Math.min(innerHeight-5,Math.max(5,r.top+r.height*.5));const at=document.elementFromPoint(x,y);if(!at||!el.contains(at))return null;return {x,y};})()");
}
async function action(css,gesture,nth=0){
  const p=await rect(css,nth);if(!p)return false;
  for(const [type,points] of [["touchStart",[p]],...gesture?.startsWith("swipe")?
      [["touchMove",[{x:p.x+(gesture==="swipe-left"?-65:gesture==="swipe-right"?65:0),y:p.y+(gesture==="swipe-up"?-86:0)}]]]:[],["touchEnd",[]]]){
    if(gesture==="hold"&&type==="touchEnd")await delays(100);
    await client.call("Input.dispatchTouchEvent",{type,touchPoints:points});
  }
  return true;
}
async function trace(point,dx,dy){
  if(!point)return false;
  const from={x:point.x,y:point.y}, to={x:from.x+dx,y:from.y+dy};
  await client.call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[from]});
  for(let i=1;i<=3;i++)await client.call("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:from.x+(to.x-from.x)*i/3,y:from.y+(to.y-from.y)*i/3}]});
  await client.call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  return true;
}
async function meaningful(slug){
  if(slug==="block-drop"){
    const ok=await action('.touch-pad button[data-act="hard"]');
    const hits=await evalJS("Number(document.getElementById('hud-score').textContent)");
    return {ok:ok&&hits>0,test:"hard-drop button, score="+hits};
  }
  if(slug==="2048"){
    const p=await rect("#board");
    for(const [dx,dy] of [[-75,0],[75,0],[0,-75],[0,75]]){
      if(!await trace(p,dx,dy))break;
      const yes=await evalJS("!document.getElementById('undo-btn').disabled");
      if(yes)return {ok:true,test:"board swipe changed actual grid; undo became enabled"};
    }
    return {ok:false,test:"four board swipes; move was not proven"};
  }
  if(slug==="slide-puzzle"){
    const id=await evalJS("(()=>{const b=document.getElementById('board'),n=Number(document.getElementById('panel').dataset.size), r=b.getBoundingClientRect(), cell=r.width/n;const cells=[...b.querySelectorAll('[data-num]')].map(x=>{const q=x.getBoundingClientRect();return {c:Math.floor((q.left+q.width/2-r.left)/cell),r:Math.floor((q.top+q.height/2-r.top)/cell),id:x.dataset.num};});for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(!cells.some(c=>c.c===x&&c.r===y))return cells.find(c=>Math.abs(c.c-x)+Math.abs(c.r-y)===1)?.id;})()");
    if(id)await action('#board [data-num="'+id+'"]');
    const moves=await evalJS("Number(document.getElementById('hud-moves').textContent)");
    return {ok:moves>0,test:"tap the tile adjacent to the visible gap, moves="+moves};
  }
  if(slug==="mini-golf"){
    const p=await evalJS("(()=>{const r=document.getElementById('game').getBoundingClientRect(), b=window.__st().ball;return {x:r.left+b.x*r.width/480,y:r.top+b.y*r.height/640};})()");
    await trace(p,-40,-30);
    const n=await evalJS("Number(document.getElementById('hud-strokes').textContent)");
    return {ok:n>0,test:"drag from the visible ball, stroke count="+n};
  }
  if(slug==="fruit-slice"){
    for(let n=0;n<70;n++){
      const p=await evalJS("(()=>{const a=window.qaFruit?.at(-1);if(!a||performance.now()-a.t>80)return null;const r=document.getElementById('game').getBoundingClientRect();return {x:r.left+a.x*r.width/480-22,y:r.top+a.y*r.height/640};})()");
      if(p){await trace(p,56,0);if(await evalJS("Number(document.getElementById('hud-score').textContent)>0"))return {ok:true,test:"drag through a rendered fruit, actual score increased"};}
      else await delays(30);
    }
    return {ok:false,test:"swipes over rendered fruit; score did not increase"};
  }
  return null;
}
const state="(()=>{const b=(document.querySelector('canvas')||document.querySelector('#board,#tubes,#boards,#wrap'));const m=Array.from(document.querySelectorAll('[id]')).filter(e=>/^(?:score|moves|step|level|hud|stage|status|turn|result)/.test(e.id)).map(e=>e.textContent.trim()).join('|');let h=0;const t=b?(b.tagName==='CANVAS'?b.toDataURL():b.outerHTML):'';for(let i=0;i<t.length;i++)h=((h<<5)-h+t.charCodeAt(i))|0;return {board:b?.tagName||'',hash:h,progress:m,visibleStart:[...document.querySelectorAll('#btn-start')].some(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'),shownLang:document.documentElement.lang,metrics:{...qa},width:document.documentElement.scrollWidth,viewport:innerWidth};})()";
(async()=>{
  await init();
  let errors=[],bad=[],outbound=[];
  client.on("Runtime.exceptionThrown",p=>errors.push(p.exceptionDetails.exception?.description||p.exceptionDetails.text));
  client.on("Network.responseReceived",p=>{if(p.response.status>=400&&p.type!=="Other")bad.push(p.response.url+" "+p.response.status);});
  client.on("Network.requestWillBeSent",p=>{if(!p.request.url.startsWith(local+"/")&&!p.request.url.startsWith("data:"))outbound.push(p.request.url)});
  await nav(local+"/assets/webgames/index.html?lang=zh");
  assert.equal(await evalJS("document.querySelectorAll('#games-grid .card').length"),48);
  assert.equal(await evalJS("document.documentElement.lang"),"zh");
  if(!subset&&await evalJS("!!document.getElementById('better-shelf')")){
    assert.equal(await evalJS("document.querySelectorAll('#better-shelf .better-guide option').length"),48);
    const first=await evalJS("[...document.querySelectorAll('#better-shelf .better-picks a')].map(a=>a.getAttribute('href'))");
    assert.equal(new Set(first).size,3);
    assert(await action("#better-shelf .better-row > button"));
    const rotated=await evalJS("[...document.querySelectorAll('#better-shelf .better-picks a')].map(a=>a.getAttribute('href'))");
    assert(rotated.every((a,i)=>a!==first[i]),"rotate every gameplay category");
    await evalJS("(()=>{const e=document.querySelector('#better-shelf input');e.value='ant-jump';e.dispatchEvent(new Event('input'));})()");
    assert.deepEqual(await evalJS("[...document.querySelectorAll('#games-grid .card:not(.hidden):not([data-better-query=hide])')].map(a=>a.getAttribute('href'))"),["ant-jump/"]);
    assert(await action("#better-shelf .better-search button"));
    assert.equal(await evalJS("document.querySelectorAll('#games-grid .card:not(.hidden):not([data-better-query=hide])').length"),48);
    await evalJS("(()=>{const e=document.querySelector('#better-shelf select');e.value='ant-jump';e.dispatchEvent(new Event('change'));})()");
    assert.equal(await evalJS("document.querySelector('#better-shelf .better-guide a').getAttribute('href')"),"ant-jump/");
    console.log("Catalog: all 48 local guides, localized search, clear and varied quick picks passed.");
  }
  const results=[];
  for(const slug of routes.filter(x=>!subset||subset.includes(x))){
    errors=[];bad=[];outbound=[];
    try{
      // Exercise directory navigation, matching Android's index.html path translation.
      await nav(local+"/assets/webgames/"+slug+"/?lang=zh");
      const before=await evalJS(state);
      if(before.visibleStart)await action("#btn-start");
      await delays(115);
      if(slug==="whack-a-mole")for(let n=0;n<18;n++){if(await evalJS("!!document.querySelector('.hole.up')"))break;await delays(40);}
      const active=await evalJS(state);
      const pats=map[slug]||["#game","canvas","#wrap","#board"];
      const g=pats.find(x=>x.startsWith("swipe")||x==="hold"), choices=pats.filter(x=>x.startsWith("#")||x.startsWith("button"));
      const performed=[];
      const specific=await meaningful(slug);
      if(specific)performed.push(specific.test);
      if(!specific)for(const css of choices){
        if(await action(css,g)){performed.push(css);if(slug!=="battleship"&&slug!=="sudoku")break;}
      }
      if(pats.includes("second")&&await action(choices[0],null,1))performed.push(choices[0]+":second");
      await delays(slug==="simon-says"?550:170);
      const after=await evalJS(state);
      const stateChanged=after.hash!==active.hash||after.progress!==active.progress;
      const reason=[];
      if(before.visibleStart&&active.visibleStart)reason.push("start overlay stayed visible");
      if(!performed.length||after.metrics.touch<=active.metrics.touch)reason.push("no trusted touch reached play area");
      if(specific&&!specific.ok)reason.push(specific.test);
      if(errors.length)reason.push("uncaught page errors");
      if(bad.length)reason.push("failed assets");
      if(outbound.length)reason.push("external runtime requests");
      if(after.shownLang!=="zh")reason.push("Chinese locale not active");
      if(reason.length)failed++;
      results.push({slug,ok:!reason.length,reason,canvas:active.board==="CANVAS",started:before.visibleStart&&!active.visibleStart,touch:after.metrics.touch-active.metrics.touch,
        input:performed,observedChange:stateChanged,verifiedAction:specific,generatedAudio:after.metrics.audio>0,
        viewportOverflow:after.width>after.viewport+2?after.width-after.viewport:0,errors,bad,outbound});
      console.log(slug+" "+(!reason.length?"OK":"FAIL "+reason.join(", "))+" touch="+(after.metrics.touch-active.metrics.touch)+" changed="+stateChanged+" width="+after.width+" audio="+after.metrics.audio);
    }catch(error){failed++;results.push({slug,ok:false,error:String(error)});console.log(slug+" FAIL "+error.message);}
  }
  if(report)fs.writeFileSync(report,JSON.stringify(results,null,2)+"\n");
  console.log("Web games: "+(results.length-failed)+"/"+results.length+" touch-entry smoke passed; "+results.filter(x=>x.observedChange).length+" showed board/progress changes. Not a full playthrough.");
  process.exitCode=failed?1:0;
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  try{await client?.call("Browser.close");}catch(_){}
  ws?.close();browser?.kill();server.close();
  // mkdtemp returns our private, verified scratch path; no project files touched.
  try {if(path.dirname(fs.realpathSync(profile))===fs.realpathSync(os.tmpdir())&&path.basename(profile).startsWith("bg-offline-smoke-")) fs.rmSync(profile,{recursive:true,force:true,maxRetries:2});}catch(_){}
});
