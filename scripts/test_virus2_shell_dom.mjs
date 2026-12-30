// Actual DOM interaction suite; install locked test dependencies with npm --prefix tests ci.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../tests/package.json', import.meta.url));
const {JSDOM}=require(process.env.V2_JSDOM_PATH||'jsdom');
const root=path.resolve(import.meta.dirname,'..'),dir=path.join(root,'app/src/main/assets/virus2');
const html=fs.readFileSync(path.join(dir,'index.html'),'utf8'),script=fs.readFileSync(path.join(dir,'app.js'),'utf8');
let checks=0;function check(name,fn){fn();checks++;console.log('PASS '+name)}
const dom=new JSDOM(html,{url:'https://appassets.androidplatform.net/assets/virus2/index.html',runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window,d=w.document;let raf=null,now=0,consumes=0,stops=0;
w.requestAnimationFrame=fn=>{raf=fn;return 1};
w.HTMLElement.prototype.getBoundingClientRect=()=>({width:360,height:600,left:0,top:0,right:360,bottom:600});
class World{constructor(level,seed,options={}){this.runMode=options.mode||'classic';this.initialSeed=seed;this.opts=options;Object.assign(this,{level,phase:'playing',wave:1,waveCount:3,time:0,score:0,combo:0,bestCombo:0,enemies:[],events:[],choices:[],leaks:0,maxLeaks:8});this.player={x:240,y:680,hp:3,maxHp:3,shield:1,energy:0,maxEnergy:100,weapon:options.starter||'ricochet'};}update(dt,input){this.time+=dt;this.lastInput=input;if(input.active){this.player.x=input.x;this.player.y=input.y;}if(input.skill){this.fired=true;this.player.energy=0;}if(input.choice!==null){this.chosen=input.choice;this.phase='playing';}}}
class Audio{unlock(){return Promise.resolve()}setEnabled(){}setMusicEnabled(){}setHaptics(){}consume(){consumes++}stop(){stops++}}
w.eval(fs.readFileSync(path.join(dir,'weapons.js'),'utf8'));
w.V2={World,weapons:w.V2.weapons,Renderer:class{frame(){}resize(){}},Audio,levels:{count:18,get:n=>({name:'关卡'+n})}};
w.eval(script);
const $=id=>d.getElementById(id), click=id=>$(id).click(),tick=()=>{now+=16.667;raf(now)};
function pointer(type,id,x,y){const e=new w.Event(type,{bubbles:true,cancelable:true});Object.assign(e,{pointerId:id,clientX:x,clientY:y});$('canvas').dispatchEvent(e);}
check('home loads eighteen starter choices; run preference never overwrites a classic loadout',()=>{assert.equal(w.V2App.state().screen,'home');assert.equal($('loadouts').children.length,18);$('loadouts').children[1].click();assert.equal(JSON.parse(w.localStorage.getItem('bettergame.virus2.v1')).starter,'orbit');});
check('one-tap start uses selected loadout and no finger teleport',()=>{click('run-launch');assert.equal(w.V2App.getWorld().runMode,'run');assert.equal(w.V2App.getWorld().player.weapon,'orbit');tick();pointer('pointerdown',1,30,30);tick();assert.equal(w.V2App.getWorld().player.x,240);});
check('relative drag and pointer cancellation',()=>{pointer('pointermove',1,105,-45);tick();assert.equal(w.V2App.getWorld().player.x,340);assert.equal(w.V2App.getWorld().player.y,580);pointer('pointercancel',1,105,-45);tick();assert.equal(w.V2App.getWorld().lastInput.active,false);});
check('survivor exposes no manual ability action, even when charged',()=>{w.V2App.getWorld().player.energy=100;click('skill');tick();assert.equal($('skill').hidden,true);assert.equal($('skill').disabled,true);assert.equal(w.V2App.getWorld().fired,undefined);});
check('pause freezes updates and does not restart audio',()=>{click('pause');const t=w.V2App.getWorld().time,c=consumes;tick();tick();assert.equal(w.V2App.getWorld().time,t);assert.equal(consumes,c);assert.equal(w.V2App.state().modal,'pause');});
check('hardware back resumes pause rather than exits',()=>{assert.equal(w.V2App.back(),true);tick();assert.equal(w.V2App.state().paused,false);});
check('upgrade choice zero applies and returns to play',()=>{const world=w.V2App.getWorld();world.phase='upgrade';world.choices=[{id:'a',title:'进化A',desc:'描述A'},{id:'b',title:'进化B',desc:'描述B'}];tick();assert.equal(w.V2App.state().modal,'upgrade');$('panel').querySelector('button').click();tick();assert.equal(world.chosen,0);assert.equal(world.phase,'playing');});
check('background pause requires deliberate resume',()=>{w.V2App.pause();w.V2App.resume();tick();assert.equal(w.V2App.state().paused,true);w.V2App.back();});
const oldKey='bettergame.virus2.v1',recordKey='bettergame.virus2.expedition.v1',saved=k=>JSON.parse(w.localStorage.getItem(k));
check('terminal stinger plays and formal result updates only expedition record',()=>{const beforeSave=saved(oldKey),world=w.V2App.getWorld();world.phase='won';world.score=1234;world.bestCombo=9;world.events.push({type:'victory'});const before=stops;tick();assert.equal(stops,before);assert.equal(w.V2App.state().modal,'result');assert.deepEqual(saved(oldKey),beforeSave);assert.deepEqual(saved(recordKey),{best:1234,runs:1});});
check('fresh expedition starts; retry never unlocks classic',()=>{$('panel').querySelector('button').click();assert.equal(w.V2App.getWorld().runMode,'run');assert.equal(saved(oldKey).unlocked,1);});
check('survivor terminal explains hull, not classic shieldline quota',()=>{const world=w.V2App.getWorld();world.leaks=world.maxLeaks;world.phase='lost';tick();assert.ok($('panel').textContent.includes('生命耗尽'));});
check('classic launches independently and still unlocks the next stage',()=>{w.V2App.back();click('choose-level');assert.equal($('panel').querySelectorAll('.level-cell').length,18);assert.equal($('panel').querySelectorAll('.level-cell:not(:disabled)').length,1);$('panel').querySelector('.level-cell').click();const world=w.V2App.getWorld();assert.equal(world.runMode,'classic');assert.equal($('skill').hidden,false);world.player.energy=100;tick();tick();click('skill');tick();assert.equal(world.fired,true);world.phase='won';world.score=10;tick();assert.equal(saved(oldKey).unlocked,2);assert.equal(saved(oldKey).best,10);assert.equal(saved(recordKey).best,1234);$('panel').querySelector('button').click();assert.equal(w.V2App.getWorld().level,2);});
check('GM launches from secondary tile, engine receives controls and score writes are isolated',()=>{let world=w.V2App.getWorld();world.phase='lost';tick();w.V2App.back();const before=[saved(oldKey),saved(recordKey)];click('gm-open');$('gm-density').value='2.5';$('gm-density').dispatchEvent(new w.Event('input'));$('gm-seed').value='51';$('gm-protect').click();click('gm-launch');world=w.V2App.getWorld();assert.equal(world.runMode,'gm');assert.equal(world.initialSeed,51);assert.equal(world.opts.density,2.5);assert.equal(world.opts.invulnerable,true);world.phase='won';world.score=99999;tick();assert.deepEqual([saved(oldKey),saved(recordKey)],before);$('panel').querySelector('button').click();assert.equal(w.V2App.getWorld().initialSeed,51);assert.equal(w.V2App.getWorld().runMode,'gm');});
console.log(`${checks} DOM interaction checks passed`);dom.window.close();
