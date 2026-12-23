import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require=createRequire(import.meta.url), root=path.resolve(import.meta.dirname,'..');
const H=require(path.join(root,'app/src/main/assets/virus2/app.js'));
let checks=0;function check(name,fn){fn();checks++;console.log('PASS '+name);}
check('default data isolated from old game',()=>{assert.equal(H.SAVE_KEY,'bettergame.virus2.v1');assert.equal(H.cleanSave(null).unlocked,1);});
check('corrupt and out-of-range saves sanitized',()=>{assert.deepEqual([H.cleanSave({unlocked:999,selected:999},18).unlocked,H.cleanSave({unlocked:999,selected:999},18).selected],[18,18]);assert.equal(H.cleanSave({unlocked:1,selected:8}).selected,1);assert.equal(H.cleanSave({best:-1}).best,0);assert.equal(H.cleanSave({loadout:'bad'}).loadout,'ricochet');assert.equal(H.cleanSave({unlocked:'garbage',selected:'garbage'}).selected,1);});
check('stored selections and accessibility settings survive',()=>{const s=H.cleanSave({loadout:'orbit',sound:false,music:false,haptics:false,reducedMotion:true,unlocked:7,selected:5,tutorialSeen:true});assert.equal(s.loadout,'orbit');assert.equal(s.selected,5);assert.equal(s.sound,false);assert.equal(s.music,false);assert.equal(s.reducedMotion,true);assert.equal(s.tutorialSeen,true);});
check('storage failures stay playable',()=>{const bad={getItem(){throw Error('blocked')},setItem(){throw Error('full')}};assert.equal(H.readSave(bad).unlocked,1);assert.equal(H.saveState(bad,{}),false);});
check('landscape and portrait fit never overflow',()=>{for(const [w,h]of[[360,600],[720,340],[300,900]]){const r=H.fitRect(w,h);assert.ok(r.width<=w+.001&&r.height<=h+.001);assert.ok(Math.abs(r.width/r.height-.6)<.0001)}});
check('relative touch preserves ship rather than snapping to finger',()=>{assert.deepEqual(H.moveTarget({x:240,y:680},0,0,.75),{x:240,y:680});assert.deepEqual(H.moveTarget({x:240,y:680},75,-75,.75),{x:340,y:580});assert.equal(H.moveTarget({x:240,y:680},9999,9999,1).x,462);});
check('score unit formatting',()=>{assert.equal(H.format(950),'950');assert.equal(H.format(1500),'1.5k');assert.equal(H.format(2000000),'2M');assert.equal(H.format(1e12),'1T');});
check('offline shell only loads own modules',()=>{const html=fs.readFileSync(path.join(root,'app/src/main/assets/virus2/index.html'),'utf8');assert.ok(html.includes("connect-src 'none'"));assert.deepEqual([...html.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]),['levels.js','weapons.js','core.js','render.js','audio.js','app.js']);assert.ok(!html.includes('http://'));});
check('dedicated Android host is independent and constrained',()=>{const java=fs.readFileSync(path.join(root,'app/src/main/java/com/z2846852/better/Virus2Activity.java'),'utf8');assert.ok(java.includes('/assets/virus2/'));assert.ok(java.includes('settings.setAllowFileAccess(false)'));assert.ok(java.includes('Math.min(70, milliseconds)'));assert.ok(java.includes('V2App.pause()'));assert.ok(!java.includes('VirusGame'));assert.ok(!java.includes('VirusActivity.class'));});
check('new manifest entry and launch card',()=>{const m=fs.readFileSync(path.join(root,'app/src/main/AndroidManifest.xml'),'utf8'),a=fs.readFileSync(path.join(root,'app/src/main/java/com/z2846852/better/MainActivity.java'),'utf8');assert.ok(m.includes('.Virus2Activity'));assert.ok(a.includes('mode.equals("virus2")?Virus2Activity.class'));assert.ok(a.includes('mode.equals("virus")?VirusActivity.class'));});
console.log(`${checks} shell checks passed`);
