// Serve only assets shipped with Shenxian. Keep the nested Android asset path so an
// accidental root-relative URL does not work here when it would fail in WebView.
'use strict';
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const mime = {html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',webp:'image/webp',svg:'image/svg+xml'};
module.exports = async function(assets) {
  const prefix = '/android_asset/shenxian/';
  const server = http.createServer((req,res)=>{
    const url = new URL(req.url,'http://127.0.0.1');
    const file = url.pathname.slice(prefix.length) || 'index.html';
    if (!url.pathname.startsWith(prefix) || !/^(index\.html|[\w-]+\.(css|js)|art\/(q\/)?[\w-]+\.(webp|svg))$/.test(file) ||
        !fs.existsSync(path.join(assets,file))) {res.writeHead(404).end();return;}
    res.setHeader('Content-Type',mime[file.split('.').pop()]);
    fs.createReadStream(path.join(assets,file)).pipe(res);
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  return {server, url:'http://127.0.0.1:'+server.address().port+prefix};
};
