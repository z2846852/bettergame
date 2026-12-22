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
assert.equal(names.length,11);
const durations=new Map(), digests=new Set();
function readWave(buf,label,{floor=11000,ceiling=20000,channels=1,rate=22050,minSeconds=.05,maxSeconds=.60}={}){
  assert.equal(buf.toString("ascii",0,4),"RIFF");
  assert.equal(buf.readUInt32LE(4)+8,buf.length);
  assert.equal(buf.toString("ascii",8,12),"WAVE");
  assert.equal(buf.toString("ascii",12,16),"fmt ");
  assert.equal(buf.readUInt16LE(20),1);
  assert.equal(buf.readUInt16LE(22),channels);
  assert.equal(buf.readUInt32LE(24),rate);
  assert.equal(buf.readUInt16LE(34),16);
  assert.equal(buf.toString("ascii",36,40),"data");
  assert.equal(buf.readUInt32LE(40),buf.length-44);
  assert.equal((buf.length-44)%(2*channels),0);
  for(let i=0;i<channels;i++){
    assert.equal(buf.readInt16LE(44+i*2),0);
    assert.equal(buf.readInt16LE(buf.length-2-i*2),0);
  }
  let peak=0;
  for(let i=44;i<buf.length;i+=2)peak=Math.max(peak,Math.abs(buf.readInt16LE(i)));
  assert(peak>floor&&peak<=ceiling,"sensible sample peak");
  const sha=crypto.createHash("sha256").update(buf).digest("hex");
  assert(!digests.has(sha),"not another file with the same audio");
  digests.add(sha);
  const dur=(buf.length-44)/(2*channels*rate);
  assert(dur>minSeconds&&dur<maxSeconds,"short game cue only");
  durations.set(label,dur);
  return sha;
}
for(const name of names)readWave(fs.readFileSync(path.join(nativeDir,name)),name);
const java=fs.readFileSync(path.join(repo,"app/src/main/java/com/z2846852/better/VirusAudio.java"),"utf8");
const array=(key)=>new RegExp(key+"\\s*=\\{([^}]*)\\}").exec(java)[1].split(",").map(x=>x.trim().replaceAll('"',''));
assert.equal(array("BASE").length,25);
assert.deepEqual(array("EVENTS").slice().sort(),names.slice().sort());
const launchCue=33;
const coreGuardCue=35;
const nativeLabelCount=coreGuardCue+1;
assert.match(java,/CORE_BLAST\s*=\s*34/);
assert.match(java,/CORE_GUARD\s*=\s*35/);
assert.equal(array("LABELS").length,nativeLabelCount);
assert.equal(array("GAP").length,nativeLabelCount);
assert.equal(array("GAIN").length,nativeLabelCount);
assert.match(java,/LAUNCH\s*=\s*33/);
assert.equal(array("LABELS")[launchCue],"\u51fa\u51fb");
assert(Number(array("GAP")[launchCue])>=500,"launch cue is throttled");
assert(parseFloat(array("GAIN")[launchCue])>0&&parseFloat(array("GAIN")[launchCue])<1,"launch cue is audible without clipping");
const campaignCues=["launch.wav",
  ...Array.from({length:8},(_,i)=>"boss_"+String(i+1).padStart(2,"0")+"_arrive.wav"),
  "chain_reward.wav"];
assert.deepEqual(array("CAMPAIGN"),campaignCues);
const campaignDir=path.join(nativeDir,"../campaign/audio");
assert.deepEqual(fs.readdirSync(campaignDir).filter(x=>x.endsWith(".wav")).sort(),campaignCues.slice().sort());
for(const name of campaignCues)
  readWave(fs.readFileSync(path.join(campaignDir,name)),name,{
    channels:2,rate:44100,minSeconds:.25,maxSeconds:.80,floor:13000,ceiling:23000
  });
assert.deepEqual(array("EVENTS").slice(8),["dodge_warning.wav","boss_arrival.wav","shield_break.wav"]);
assert.match(java,/DODGE_WARNING\s*=\s*30/);
assert.match(java,/BOSS_ARRIVAL\s*=\s*31/);
assert.match(java,/SHIELD_BREAK\s*=\s*32/);
assert(durations.get("dodge_warning.wav")<.30,"urgent cue does not linger");
assert(durations.get("boss_arrival.wav")>durations.get("dodge_warning.wav"),"arrival and immediate danger have different timing");
for(const [i,label] of ["READY","SUCCESS","MISSED","CHECKPOINT","COUNTER"].entries())
  assert.match(java,new RegExp("EVENT_"+label+"\\s*=\\s*"+(25+i)));
assert.match(java,/if\(!enabled\|\|volume<=0\|\|p==null/);
assert.match(java,/event\(int cue,int family\)/);
assert.match(java,/now<cueUntil/);


const readNativeZip=()=>{
  const bytes=fs.readFileSync(path.join(nativeDir,"..","audio.zip"));
  const wavs=new Map();
  let off=0;
  for(;off+30<=bytes.length&&bytes.readUInt32LE(off)===0x04034b50;){
    const flags=bytes.readUInt16LE(off+6);
    const method=bytes.readUInt16LE(off+8);
    const stored=bytes.readUInt32LE(off+18);
    const decoded=bytes.readUInt32LE(off+22);
    const nameBytes=bytes.readUInt16LE(off+26);
    const extraBytes=bytes.readUInt16LE(off+28);
    const name=bytes.toString("ascii",off+30,off+30+nameBytes);
    const data=off+30+nameBytes+extraBytes;
    assert.equal(flags&9,0,"native bank is not encrypted or streamed");
    assert.equal(method,8,"native bank uses reproducible deflate");
    assert(data+stored<=bytes.length);
    assert(!wavs.has(name));
    const wav=require("node:zlib").inflateRawSync(bytes.subarray(data,data+stored));
    assert.equal(wav.length,decoded);
    readWave(wav,name,{floor:8000,ceiling:22000});
    wavs.set(name,wav);
    off=data+stored;
  }
  assert.equal(bytes.readUInt32LE(off),0x02014b50,"valid central directory");
  return wavs;
};
const combatWavs=readNativeZip();
const grooveNames=["kick","rim","shake","tom","click","core_blast","core_guard"];
const grooveDir=path.join(nativeDir,"..","groove");
assert.deepEqual(fs.readdirSync(grooveDir).sort(),grooveNames.map(x=>x+".wav").sort());
for(const name of grooveNames)readWave(fs.readFileSync(path.join(grooveDir,name+".wav")),name,{
  channels:1,rate:32000,minSeconds:.08,maxSeconds:.65,floor:19000,ceiling:22000
});
assert.deepEqual([...combatWavs.keys()].sort(),array("BASE").slice().sort());
const samplePeak=(name)=>{
  const b=combatWavs.get(name+".wav");
  let max=0;
  for(let i=44;i<b.length;i+=2)max=Math.max(max,Math.abs(b.readInt16LE(i)));
  return max;
};
for(const important of ["warning","shield","boss","skill","reward","win"]){
  assert(samplePeak(important)>samplePeak("shot")*1.6,important+" retains relative headroom vs routine");
}
assert(durations.get("shot.wav")<.07,"routine shot doesn't contribute a tail");
assert(durations.get("win.wav")>.5,"win uses more than a short click");
assert(durations.get("shield_break.wav")<.3,"damage feedback shouldn't linger");
assert.notEqual(
  fs.readFileSync(path.join(nativeDir,"shield_break.wav")).toString("hex"),
  combatWavs.get("shield.wav").toString("hex"),
  "breaking shield never plays the same sample as activating it"
);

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
  assert.equal(digests.size,names.length+campaignCues.length+combatWavs.size+grooveNames.length+16);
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
  console.log("25 native combat WAV, 11 native event WAV, 10 campaign WAV 7 reactive mix WAV and 16 Pulse WAV buffers: valid, unique and bounded; Pulse offline unlock, cue priority, hit textures, mute and visibility passed.");
})().catch(e=>{console.error(e);process.exitCode=1;});
