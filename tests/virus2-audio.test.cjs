'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Audio = require('../app/src/main/assets/virus2/audio.js');
class Param {
  constructor() { this.value = 0; this.calls = []; }
  setValueAtTime(v,t) { this.value=v; this.calls.push(['set',v,t]); }
  linearRampToValueAtTime(v,t) { this.calls.push(['linear',v,t]); }
  exponentialRampToValueAtTime(v,t) { assert(v > 0); this.calls.push(['exponential',v,t]); }
  setTargetAtTime(v,t,d) { this.value=v; this.calls.push(['target',v,t,d]); }
  cancelScheduledValues(t) { this.calls.push(['cancel',t]); }
}
class Node {
  constructor(ctx,kind) { this.ctx=ctx; this.kind=kind; this.links=[]; this.gain=new Param(); this.frequency=new Param(); this.pan=new Param(); this.Q=new Param(); this.stopped=false; this.disconnected=false; }
  connect(n) { this.links.push(n); return n; }
  disconnect() { this.disconnected=true; }
  start(t,off) { if(this.ctx.failStart) throw new Error('driver unavailable'); this.started=t; this.offset=off; }
  stop(t) { this.stopAt=t; if(t===undefined) {this.stopped=true;if(this.onended)this.onended();} }
}
class Context {
  constructor() { this.currentTime=0; this.sampleRate=8000; this.state='suspended'; this.nodes=[]; this.destination={}; this.resumes=0; }
  node(kind) { const n=new Node(this,kind); this.nodes.push(n); return n; }
  createGain() { return this.node('gain'); }
  createOscillator() { return this.node('osc'); }
  createBufferSource() { return this.node('noise'); }
  createStereoPanner() { return this.node('pan'); }
  createBiquadFilter() { return this.node('filter'); }
  createDynamicsCompressor() {const n=this.node('compressor');for(const k of ['threshold','knee','ratio','attack','release'])n[k]=new Param();return n;}
  createBuffer(ch,len,rate) { const a=new Float32Array(len);return {getChannelData:()=>a,length:len,sampleRate:rate}; }
  resume() { this.resumes++; if(this.failResume)return Promise.reject(new Error('denied'));this.state='running';return Promise.resolve(); }
  close() {this.state='closed';return Promise.resolve();}
  tick(dt) {this.currentTime+=dt;for(const n of this.nodes){if(!n.stopped&&typeof n.stopAt==='number'&&n.stopAt<=this.currentTime){n.stopped=true;if(n.onended)n.onended();}}}
}
function target(){const map=new Map();return {hidden:false,map,addEventListener:(t,f)=>map.set(t,f),removeEventListener:(t,f)=>{if(map.get(t)===f)map.delete(t);}};}
async function fixture(opts){const ctx=new Context(),haptics=[]; const a=new Audio(Object.assign({contextFactory:()=>ctx,navigator:{vibrate:p=>{haptics.push(p);return true;}},musicEnabled:false},opts));await a.unlock();return {a,ctx,haptics};}
const world=()=>({phase:'playing',time:0,wave:1,combo:0,enemies:[],player:{weapon:'ricochet'}});
const voices=c=>c.nodes.filter(n=>n.kind==='osc'||n.kind==='noise');

test('does not create context before user unlock',async()=>{let count=0;const a=new Audio({contextFactory:()=>{count++;return new Context();}});a.consume([{type:'shot'}],world());assert.equal(count,0);assert.equal(await a.unlock(),true);assert.equal(count,1);});
test('unlock resumes one context and is safe to repeat',async()=>{const {a,ctx}=await fixture();await a.unlock();assert.equal(ctx.resumes,1);assert.equal(a.getState().unlocked,true);});
test('constructor failure does not reject unlock or crash consume',async()=>{const a=new Audio({contextFactory:()=>{throw Error('unsupported');}});assert.equal(await a.unlock(),false);assert.doesNotThrow(()=>a.consume([{type:'shot'}],world()));});
test('rejected autoplay remains unlocked=false and retry succeeds',async()=>{const ctx=new Context();ctx.failResume=true;const a=new Audio({contextFactory:()=>ctx});assert.equal(await a.unlock(),false);assert.equal(a.getState().unlocked,false);ctx.failResume=false;assert.equal(await a.unlock(),true);});
test('shot/fire share throttle; hit uses separate subdued voice',async()=>{const {a,ctx}=await fixture();a.consume([{type:'shot',x:0},{type:'fire',x:480},{type:'hit',x:240}],world());assert.equal(voices(ctx).length,3);a.consume([{type:'shot'}],world());assert.equal(voices(ctx).length,3);ctx.tick(.07);a.consume([{type:'fire'}],world());assert.equal(voices(ctx).length,4);});
test('stereo pan is spatial but bounded',async()=>{const {a,ctx}=await fixture();a.consume([{type:'shot',x:-999}],world());assert.equal(ctx.nodes.find(n=>n.kind==='pan').pan.value,-.75);});
test('no stereo panner fallback still produces cues',async()=>{const ctx=new Context();ctx.createStereoPanner=undefined;const a=new Audio({contextFactory:()=>ctx,musicEnabled:false});await a.unlock();a.consume([{type:'shot'}],world());assert.equal(voices(ctx).length,1);});
test('haptic independent of sound mute',async()=>{const {a,ctx,haptics}=await fixture();a.setEnabled(false);a.consume([{type:'player-hit'}],world());assert.deepEqual(haptics.at(-1),[28,35,18]);assert.equal(voices(ctx).length,0);});
test('sound independent of haptic mute',async()=>{const {a,ctx,haptics}=await fixture();a.setHaptics(false);a.consume([{type:'player-hit'}],world());assert(voices(ctx).length>0);assert.equal(haptics.filter(x=>Array.isArray(x)).length,0);});
test('missing or throwing vibration is harmless',async()=>{const {a}=await fixture({navigator:{vibrate(){throw Error('no permission');}}});assert.doesNotThrow(()=>a.consume([{type:'skill',kind:'orbit'}],world()));const {a:b}=await fixture({navigator:{}});assert.doesNotThrow(()=>b.consume([{type:'player-hit'}],world()));});
test('ordinary bullets and kills do not buzz continuously',async()=>{const {a,haptics}=await fixture();a.consume([{type:'shot'},{type:'hit'},{type:'kill',kind:'mote'}],world());assert.equal(haptics.length,0);});
test('three skills have distinct oscillator/noise signatures and haptics',async()=>{const sig=[],buzz=[];for(const kind of ['ricochet','orbit','implosion']){const {a,ctx,haptics}=await fixture();a.consume([{type:'skill',kind}],world());sig.push(JSON.stringify(voices(ctx).map(n=>[n.kind,n.frequency.calls])));buzz.push(JSON.stringify(haptics.at(-1)));}assert.equal(new Set(sig).size,3);assert.equal(new Set(buzz).size,3);});
test('every event type handles without error or non-finite scheduling',async()=>{const {a,ctx}=await fixture();const types=['shot','fire','hit','kill','player-hit','graze','pickup','wave-start','wave-clear','upgrade','upgrade-picked','skill','victory','defeat','telegraph','bossPhase','chain','orbit','implosion','shield','heal','blast','attack','spawn'];for(const type of types){ctx.tick(2);a.consume([{type,kind:'queen',x:220,value:4}],world());}for(const n of voices(ctx)){assert(Number.isFinite(n.started));assert(Number.isFinite(n.stopAt));assert(n.stopAt>n.started);} });
test('batch storm stays inside voice cap and preserves urgent tail event',async()=>{const {a,ctx,haptics}=await fixture({maxVoices:8});const es=Array.from({length:600},()=>({type:'shot'}));es.push({type:'player-hit'});a.consume(es,world());assert(a.getState().activeVoices<=8);assert.deepEqual(haptics[0],[28,35,18]);});
test('caller event array remains unchanged',async()=>{const {a}=await fixture();const es=[{type:'shot'},{type:'skill'}],copy=JSON.stringify(es);a.consume(es,world());assert.equal(JSON.stringify(es),copy);});
test('invalid inputs ignored and unknown events have no output',async()=>{const {a,ctx}=await fixture();assert.doesNotThrow(()=>a.consume(null,null));a.consume([null,{},'bad',{type:'unknown'}],world());assert.equal(voices(ctx).length,0);});
test('stop releases every scheduled source including delayed notes',async()=>{const {a}=await fixture();a.consume([{type:'victory'}],world());assert(a.getState().activeVoices>0);a.stop();assert.equal(a.getState().activeVoices,0);assert.equal(a.getState().playing,false);});
test('scheduled voice cleanup disconnects its graph',async()=>{const {a,ctx}=await fixture();a.consume([{type:'shot'}],world());ctx.tick(1);assert.equal(a.getState().activeVoices,0);assert(voices(ctx)[0].disconnected);});
test('source start failure does not leave voices alive',async()=>{const {a,ctx}=await fixture();ctx.failStart=true;a.consume([{type:'hit'}],world());assert.equal(a.getState().activeVoices,0);});
test('music uses game-loop scheduler, stops on upgrade, never catches up huge backlog',async()=>{const {a,ctx}=await fixture({musicEnabled:true});a.consume([],world());assert(voices(ctx).length>0);const n=voices(ctx).length;ctx.tick(60);a.consume([],world());assert(voices(ctx).length-n<=7);a.consume([],{phase:'upgrade'});assert.equal(a.getState().activeVoices,0);});
test('music disable kills music only, leaves effect then can resume',async()=>{const {a,ctx}=await fixture({musicEnabled:true});a.consume([{type:'shot'}],world());a.setMusicEnabled(false);assert.equal(a.getState().activeVoices,1);ctx.tick(1);a.setMusicEnabled(true);a.consume([],world());assert(a.getState().activeVoices>0);});
test('win/lose terminal event plays stinger without continuing score',async()=>{const {a}=await fixture({musicEnabled:true});a.consume([{type:'victory'}],{phase:'won'});assert(a.getState().activeVoices>0);assert.equal(a.getState().playing,false);assert([...a._voices].every(v=>v.bus==='sfx'));});
test('volume clamps to safe range and zero produces no new voices',async()=>{const {a,ctx}=await fixture();a.setVolume(5);assert.equal(a.volume,1);a.setVolume(-1);assert.equal(a.volume,0);a.consume([{type:'shot'}],world());assert.equal(voices(ctx).length,0);a.setMusicVolume(100);assert.equal(a.musicVolume,.6);});
test('blur/hidden immediately stop and dispose removes listeners',async()=>{const d=target(),w=target();const {a,ctx}=await fixture({document:d,window:w});a.consume([{type:'skill'}],world());d.hidden=true;d.map.get('visibilitychange')();assert.equal(a.getState().activeVoices,0);d.hidden=false;a.consume([{type:'kill'}],world());w.map.get('blur')();assert.equal(a.getState().activeVoices,0);a.dispose();assert.equal(d.map.size,0);assert.equal(w.map.size,0);assert.equal(ctx.state,'closed');assert.equal(await a.unlock(),false);a.dispose();});
test('hidden game does not vibrate or play',async()=>{const d=target();const {a,ctx,haptics}=await fixture({document:d});d.hidden=true;a.consume([{type:'player-hit'}],world());assert.equal(voices(ctx).length,0);assert.equal(haptics.filter(Array.isArray).length,0);});
test('haptic only mode uses monotonic clock, not resettable world time',()=>{let now=10;const calls=[];const a=new Audio({contextFactory:()=>{throw Error();},clock:()=>now,navigator:{vibrate:x=>calls.push(x)}});a.consume([{type:'pickup'}],{phase:'playing',time:800});now=11;a.consume([{type:'pickup'}],{phase:'playing',time:0});assert.equal(calls.length,2);});
test('new run stop clears cue cooldown',async()=>{const {a,ctx}=await fixture();a.consume([{type:'wave-start'}],world());const n=voices(ctx).length;a.stop();a.consume([{type:'wave-start'}],world());assert(voices(ctx).length>n);});
test('native fixed-origin vibration bridge precedes navigator, bounded pulse and cancel',async()=>{const pulses=[];const {a,haptics}=await fixture({hapticBridge:{pulse:x=>pulses.push(x)}});a.consume([{type:'player-hit'}],world());assert.deepEqual(pulses,[28]);assert.equal(haptics.length,0);a.stop();assert.equal(pulses.at(-1),0);assert(pulses.every(n=>n>=0&&n<=70));});
test('native haptics work without navigator vibrate and respect toggle',async()=>{const pulses=[];const {a,ctx}=await fixture({hapticBridge:{pulse:x=>pulses.push(x)},navigator:{}});a.consume([{type:'skill',kind:'implosion'}],world());assert.equal(pulses[0],30);a.setHaptics(false);ctx.tick(1);a.consume([{type:'skill',kind:'orbit'}],world());assert.deepEqual(pulses,[30,0]);});
test('actual level and weapon names all produce purposeful audio cues',async()=>{const {a,ctx}=await fixture();const es=[['leak','mote'],['shield-break','player'],['shieldBreak','bulwark'],['bossEnter','queen'],['bossDown','queen'],['secondary','ricochet'],['secondary','implosion'],['burst','implosion'],['slice','orbit'],['wall-bounce','ricochet'],['bank-hit','ricochet'],['skill-empty','orbit'],['support','heal']];for(const [type,kind] of es){ctx.tick(1);const n=voices(ctx).length;a.consume([{type,kind}],world());assert(voices(ctx).length>n,type+' is silent');}});
test('bossDown and kill are one sound, weapon upgrade and chosen are one cue',async()=>{const {a,ctx,haptics}=await fixture();a.consume([{type:'bossDown',kind:'queen'},{type:'kill',kind:'queen'}],world());assert.equal(voices(ctx).length,2);assert.equal(haptics.length,1);ctx.tick(2);const n=voices(ctx).length;a.consume([{type:'upgrade',kind:'damage-up'},{type:'upgrade-picked',kind:'damage-up'}],world());assert.equal(voices(ctx).length-n,2);});
test('guard hit has a metallic response rather than damaging-thud signature',async()=>{const {a,ctx}=await fixture();a.consume([{type:'hit',kind:'guard'}],world());assert.equal(voices(ctx).length,1);assert.equal(voices(ctx)[0].frequency.calls[0][1],940);});
