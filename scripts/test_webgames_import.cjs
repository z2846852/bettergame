#!/usr/bin/env node
/* Deterministic CI check; no browser or internet. Scripts use Node 18+. */
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {execFileSync}=require("node:child_process");
const upstream=path.resolve(process.argv[2]||"upstream-webgames");
const local=path.resolve(process.argv[3]||"app/src/main/assets/webgames");
const pinned="6a3105fcd37a4ec8637847d8a71388d8afc0dab1";
const head=execFileSync("git",["-C",upstream,"rev-parse","HEAD"],{encoding:"utf8"}).trim();
assert.equal(head,pinned,"must import from the CI-pinned snapshot");
const text=(p)=>fs.readFileSync(p,"utf8").replaceAll("\r\n","\n");
const use=fs.readdirSync(upstream,{withFileTypes:true}).filter(e=>e.isDirectory()&&fs.existsSync(path.join(upstream,e.name,"index.html"))).map(e=>e.name).sort();
assert.equal(use.length,48);
const added=fs.readdirSync(local,{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name).sort();
assert.deepEqual(added,use,"keep all original slugs; add no synthetic titles");
assert(fs.readFileSync(path.join(upstream,"LICENSE")).equals(fs.readFileSync(path.join(local,"LICENSE"))),"MIT notice unchanged");
assert(!fs.existsSync(path.join(local,"analytics.js")));
const csp=/<head>\n<meta http-equiv="Content-Security-Policy" content="[^"]+">/;
const rule=/^  var GC_SITE = '[^']+';/m;
const l18n=text(path.join(local,"i18n.js"));
assert.match(l18n,/^  var GC_SITE = '';/m);
assert.equal(l18n,text(path.join(upstream,"i18n.js")).replace(rule,"  var GC_SITE = '';"),"disable telemetry without altering locale or score logic");
const baseHub=text(path.join(upstream,"index.html"));
const home=text(path.join(local,"index.html"));
assert.match(home,/connect-src 'none';/);
const hubPlus=home.replace(csp,"<head>").replace('<link rel="stylesheet" href="better-hub.css">\n',"").replace('<script src="better-hub.js"></script>\n',"");
assert.equal(hubPlus,baseHub,"home adds only its local shelf assets and CSP");
assert.deepEqual([...new Set([...home.matchAll(/href="([a-z0-9-]+)\/"/g)].map(m=>m[1]))].sort(),use);
for(const slug of use){
  const old=text(path.join(upstream,slug,"index.html")), f=path.join(local,slug,"index.html");
  const game=text(f);
  assert.match(game,/connect-src 'none';/);
  const references=[...game.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gi)].map(m=>m[1]);
  assert.deepEqual(references,["../i18n.js"],slug+" external runtime scripts");
  for(const rel of references)assert(fs.existsSync(path.resolve(path.dirname(f),rel)));
  let wanted=old;
  if(slug==="ant-jump"){
    wanted=wanted.replace("  function onMove(e) {\n","  function onMove(e) {\n    // Do not cancel the touch which generates a button click (start, retry or share).\n    if (e.target.closest('button, a')) return;\n")
      .replace("  wrap.addEventListener('touchend', function () { inputs.touchX = null; });\n","  wrap.addEventListener('touchend', function () { inputs.touchX = null; });\n  wrap.addEventListener('touchcancel', function () { inputs.touchX = null; });\n");
  }
  if(slug==="block-drop")
    wanted=wanted.replace("    score += dropped * 2;\n","    score += dropped * 2;\n    updateHud();\n");
  assert.match(game,/\bAudioContext\b/,slug+" preserve the original offline effects");
  assert.match(game,/id="mute-btn"/,slug+" preserve the original mute control");
  assert.equal(game.replace(csp,"<head>"),wanted,slug+" unexpected changes to original game");
}
const tools=text(path.join(local,"better-hub.js"));
for(const slug of use)assert(tools.includes(JSON.stringify(slug)+":"),slug+" missing touchscreen guide");
for(const f of ["better-hub.js","better-hub.css"])assert(fs.statSync(path.join(local,f)).size>0);
assert(!/\b(?:fetch|XMLHttpRequest|sendBeacon)\s*\(/.test(tools));
console.log("Exact MIT pin, all 48 canonical games, local-only imports, Ant Jump touch fix, Block Drop score feedback and 48 touch guides verified.");
