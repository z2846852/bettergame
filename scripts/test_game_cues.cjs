#!/usr/bin/env node
/* Run after applying the audio stage: node scripts/test_game_cues.cjs */
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const crypto=require("node:crypto");
const repo=path.resolve(__dirname,"..");
const audio=fs.readFileSync(path.join(repo,"app/src/main/assets/puzzles/pulse/audio.js"),"utf8");
const nativeDir=path.join(repo,"app/src/main/assets/virus/cues");
const names=fs.readdirSync(nativeDir).filter(x=>x.endsWith(".wav"));
assert.equal(names.length,10);
const durations=new Map(), digests=new Set();
function readWave(buf,label){
  assert.equal(buf.toString("ascii",0,4),"RIFF");
  assert.equal(buf.readUInt32LE(4)+8,buf.length);
  assert.equal(buf.toString("ascii",8,12),"WAVE");
  assert.equal(buf.toString("ascii",12,16),"fmt ");
  assert.equal(buf.readUInt16LE(20),1);
  assert.equal(buf.readUInt16LE(22),1);
  assert.equal(buf.readUInt32LE(24),22050);
  assert.equal(buf.readUInt16LE(34),16);
  assert.equal(buf.toString("ascii",36,40),"data");
  assert.equal(buf.readUInt32LE(40),buf.length-44);
  assert.equal(buf.readInt16LE(44),0);
  assert.equal(buf.readInt16LE(buf.length-2),0);
  let peak=0;
  for(let i=44;i<buf.length;i+=2)peak=Math.max(peak,Math.abs(buf.readInt16LE(i)));
  assert(peak>11000&&peak<=20000,"sensible sample peak");
  const sha=crypto.createHash("sha256").update(buf).digest("hex");
  assert(!digests.has(sha),"not another file with the same audio");
  digests.add(sha);
  const dur=(buf.length-44)/44100;
  assert(dur>.05&&dur<.60,"short game cue only");
  durations.set(label,dur);
  return sha;
}
for(const name of names)readWave(fs.readFileSync(path.join(nativeDir,name)),name);
const java=fs.readFileSync(path.join(repo,"app/src/main/java/com/z2846852/better/VirusAudio.java"),"utf8");
const array=(key)=>new RegExp(key+"\\s*=\\{([^}]*)\\}").exec(java)[1].split(",").map(x=>x.trim().replaceAll('"',''));
assert.equal(array("BASE").length,25);
assert.deepEqual(array("EVENTS").slice().sort(),names.slice().sort());
assert.equal(array("LABELS").length,32);
assert.equal(array("GAP").length,32);
assert.equal(array("GAIN").length,32);
assert.deepEqual(array("EVENTS").slice(8),["dodge_warning.wav","boss_arrival.wav"]);
assert.match(java,/DODGE_WARNING\s*=\s*30/);
assert.match(java,/BOSS_ARRIVAL\s*=\s*31/);
assert(durations.get("dodge_warning.wav")<.30,"urgent cue does not linger");
assert(durations.get("boss_arrival.wav")>durations.get("dodge_warning.wav"),"arrival and immediate danger have different timing");
for(const [i,label] of ["READY","SUCCESS","MISSED","CHECKPOINT","COUNTER"].entries())
  assert.match(java,new RegExp("EVENT_"+label+"\\s*=\\s*"+(25+i)));
assert.match(java,/if\(!enabled\|\|volume<=0\|\|p==null/);
assert.match(java,/event\(int cue,int family\)/);
assert.match(java,/now<cueUntil/);

let clock=0, resumeCount=0;
const raw=new Map(), voices=[], handlers={};
let decoded=0;
const doc={hidden:false,addEventListener:(event,cb)=>handlers[event]=cb};
class Gain{constructor(){this.gain={value:1};} connect(){} disconnect(){}}
class Source {
  connect(x){this.gain=x;}
  disconnect(){}
  start(){voices.push(this);}
  stop(){this.stopped=true;this.onended();}
}
class AC {
  constructor(){this.state="suspended";}
  resume(){this.state="running";resumeCount++;return Promise.resolve();}
  createGain(){return new Gain();}
  createBufferSource(){return new Source();}
  decodeAudioData(buffer){
    const sha=readWave(Buffer.from(buffer),"decoded"+decoded);
    raw.set(sha,decoded++);
    return Promise.resolve({sha});
  }
}
const context={
  AudioContext:AC, document:doc, performance:{now:()=>clock},
  atob:s=>Buffer.from(s,"base64").toString("binary"),
  addEventListener:(event,cb)=>handlers[event]=cb
};
vm.createContext(context);
vm.runInContext(audio,context);
const fx=context.PulseAudio;
(async()=>{
  fx.configure(false);
  assert.equal(await fx.unlock(),false);
  assert.equal(fx.play("click"),false);
  assert.equal(decoded,0,"muted startup must not allocate audio");
  fx.configure(true);
  assert.equal(fx.play("__proto__"),false);
  assert.equal(fx.play("not-a-cue"),false);
  await fx.unlock();
  assert.equal(resumeCount,1);
  assert.equal(decoded,16);
  assert.equal(digests.size,names.length+16);
  assert.equal(fx.play("warn"),true);
  assert.equal(fx.play("click"),false,"key cue takes priority over menu chatter");
  clock+=121;
  assert.equal(fx.play("hit"),true);
  assert.equal(fx.play("hit"),false,"quick repeat throttled");
  clock+=130;
  assert.equal(fx.play("hit"),true);
  assert.notEqual(voices[1].buffer.sha,voices[2].buffer.sha,"two impact textures alternate");
  clock+=50;
  assert.equal(fx.play("guard"),true);
  assert.equal(fx.play("hit"),false,"no more than four simultaneous voices");
  clock+=120;
  assert.equal(fx.play("victory"),true);
  assert.equal(voices[1].stopped,true,"victory promotes over routine hit");
  assert(voices[4].gain.gain.value>voices[1].gain.gain.value);
  fx.configure(false);
  assert(voices.every(v=>v.stopped),"mute cuts any playing tails");
  assert.equal(fx.play("defeat"),false);
  fx.configure(true);
  assert.equal(fx.play("defeat"),true);
  doc.hidden=true;
  handlers.visibilitychange();
  assert.equal(voices.at(-1).stopped,true);
  assert.equal(fx.play("lifE"),false);
  assert.equal(fx.play("life"),false);
  console.log("10 native WAV and 16 Pulse WAV buffers: valid, unique and bounded; Pulse offline unlock, cue priority, hit textures, mute and visibility passed.");
})().catch(e=>{console.error(e);process.exitCode=1;});
