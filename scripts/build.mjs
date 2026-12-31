import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const files=['services.js','station-country.js','stations.js','station-history.js','station-cache.js','core.js','rail-quality.js','rail-network-cache.js','via-router.js','local-router.js','rail-providers.js','rail-service.js','trips.js','calendar.js','cards.js','timetable-cache.js','timetable.js','train-routes.js','map-presentation.js','share.js','app.js','ui-controls.js','manual-entry.js','dashboard.js','local-trips.js'];
const code=files.map(name=>'// '+name+'\n'+fs.readFileSync(path.join(root,'dist',name),'utf8')).join('\n;\n');
const hash=createHash('sha256').update(code).digest('hex').slice(0,12),name='app.'+hash+'.bundle.js';
fs.writeFileSync(path.join(root,'dist',name),code);
let html=fs.readFileSync(path.join(root,'dist/index.html'),'utf8');
html=html.replace(/<script src="(?:services|stations|core|trips|cards|timetable|app)\.js"><\/script>/g,'').replace(/<script src="app\.[a-f0-9]+\.bundle\.js"><\/script>/g,'');
html=html.replace('</body>','<script src="'+name+'"></script></body>');
fs.writeFileSync(path.join(root,'dist/index.html'),html);
console.log('Built '+name);
import {deflateSync,crc32} from 'node:zlib';
function word(n){const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
function chunk(name,bytes){
 const body=Buffer.concat([Buffer.from(name),bytes]);
 return Buffer.concat([word(bytes.length),body,word(crc32(body))]);
}
for(const size of [192,512]){
 const pixels=Buffer.alloc(size*(size*3+1));
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x/size,v=y/size;
  const arrow=(Math.abs(u+v-1)<.055&&u>.22&&u<.76)||
   (u>.36&&u<.79&&v>.21&&v<.64&&(u>.71||v<.29));
  pixels.writeUIntBE(arrow?0xffffff:0x35594f,y*(size*3+1)+1+x*3,3);
 }
 const header=Buffer.concat([word(size),word(size),Buffer.from([8,2,0,0,0])]);
 fs.writeFileSync(path.join(root,'dist','icon-'+size+'.png'),Buffer.concat([
  Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))
 ]));
}
