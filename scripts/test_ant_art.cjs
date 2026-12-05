'use strict';
const {readFileSync}=require('node:fs');
const {resolve,join}=require('node:path');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const dir=resolve(__dirname,'../app/src/main/assets/puzzles/ants/art');
const manifest=JSON.parse(readFileSync(join(dir,'manifest.json'),'utf8'));
assert.equal(manifest.license,'CC0-1.0');
assert.equal(manifest.files.length,5);
for(const x of manifest.files){
 const data=readFileSync(join(dir,x.name));
 assert.equal(data.length,x.bytes,x.name);
 assert.equal(createHash('sha256').update(data).digest('hex'),x.sha256,x.name);
}
console.log('All 5 offline art files match the pinned My Kit snapshot.');
