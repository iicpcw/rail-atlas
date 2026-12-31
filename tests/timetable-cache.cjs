const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),zlib=require('node:zlib'),crypto=require('node:crypto');
const TT=require('../dist/timetable.js'),TC=require('../dist/timetable-cache.js');
const record={id:'G7402',codes:['G7402','G7403'],stops:[['A','08:00','08:01',0],['B','09:00','09:02',0],['C','10:00','10:01',0],['B','11:00','11:01',0],['D','12:00','12:00',0]]};
const data={schema:1,records:[record],index:{G7402:[0],G7403:[0]}};
const trip={from:'A',to:'D',time:{label:'2025-02-23',departure:'08:01'}};
assert.deepEqual(TC.select(data,'G7403',trip,TT.section).stops.map(s=>s.station_name),['A','B','C','B','D'],'keep reversal / repeated station');
assert.equal(TC.select(data,'G9999',trip,TT.section),null);
assert.equal(TC.select(data,'G7402',{...trip,from:'D',to:'A'},TT.section),null,'do not reverse train direction');
const variant={...record,id:'variant',stops:record.stops.map(s=>[...s])};variant.stops[0][2]='09:01';
const multi={...data,records:[record,variant],index:{G7402:[0,1]}};
assert.throws(()=>TC.select(multi,'G7402',{...trip,time:{label:'2025-02-23'}},TT.section),/多个不同/);
assert.equal(TC.select(multi,'G7402',trip,TT.section).record.id,'G7402');
const overnight={...record,dates:['20250222'],stops:record.stops.map(s=>[s[0],s[1],s[2],1,1])};
const otherDay={...variant,dates:['20250223'],stops:variant.stops.map(s=>[s[0],s[1],s[2],1,1])};
const nightBook={...multi,records:[overnight,otherDay]};
assert.equal(TC.select(nightBook,'G7402',{...trip,time:{label:'2025-02-23'}},TT.section).record,overnight,'service dates refer to origin day, not later boarding day');
const raw=Buffer.from(JSON.stringify(data)),hash=crypto.createHash('sha256').update(raw).digest('hex'),file=hash+'.json.gz';
let fetches=0;
const context={module:{exports:{}},Services:{json:async()=>({schema:1,snapshots:[{date:'2025.02.23',id:'fixture',file,sha256:hash,source:'fixture'}]})},fetch:async()=>{fetches++;return new Response(zlib.gzipSync(raw))},Response,Blob,DecompressionStream,TextDecoder,Uint8Array,crypto:crypto.webcrypto,AbortController,setTimeout,clearTimeout};
vm.runInNewContext(fs.readFileSync(__dirname+'/../dist/timetable-cache.js','utf8'),context);
(async()=>{
 const api=context.module.exports;
 assert.equal(await api.lookup({...trip,time:{label:'2019-02-23'}},'G7402',TT.section),null,'never future snapshot');
 assert.equal(await api.lookup({...trip,time:{...trip.time,label:'2025-02-25'}},'G7402',TT.section,{knownVersions:['2025.02.24']}),null,'do not mask a newer known timetable with an old snapshot');
 const hit=await api.lookup(trip,'G7402',TT.section,{knownVersions:['2025.01.01']});
 assert.equal(hit.version,'2025.02.23');assert.equal(hit.names.join(','),'A,B,C,B,D');assert.equal(fetches,1);
 await api.lookup(trip,'G7403',TT.section);assert.equal(fetches,1,'reuse downloaded book');
 const c={...context,module:{exports:{}},Services:{json:async()=>({schema:1,snapshots:[{date:'2025.02.23',id:'corrupt',file,sha256:'0'.repeat(64)}]})}};
 vm.runInNewContext(fs.readFileSync(__dirname+'/../dist/timetable-cache.js','utf8'),c);
 await assert.rejects(c.module.exports.lookup(trip,'G7402',TT.section),/校验失败/);
 // Remote history stays usable while the bulk catalog is down, and vice versa.
 const date='2025.02.23',base='data/timetable-history/',oldFile='a'.repeat(64)+'.json.gz';
 const item={date,id:date,base,file,sha256:hash,source:'RailLog',schedules:2,enumerated:2,complete:true};
 let edition=0,requests=0;
 const remote={...context,location:{},module:{exports:{}},Services:{json:async url=>{
  if(url.includes('timetable-history')){
   if(edition===2)throw Error('history unavailable');
   requests++;
   return {schema:1,queuedVersions:[date,'2025.03.01'],snapshots:[edition?item:{...item,file:oldFile,schedules:1,complete:false}]};
  }
  if(url.startsWith('https:')&&edition!==2)throw Error('bulk unavailable');
  return {schema:1,snapshots:[{date:'2024.01.01',id:'bulk'}]};
 }},fetch:async url=>{
  assert(url.includes('raw.githubusercontent.com/iicpcw/rail-atlas-data/main/'+base));
  if(url.endsWith(oldFile)){edition=1;return new Response(null,{status:404})}
  assert(url.endsWith(file));return new Response(zlib.gzipSync(raw));
 }};
 vm.runInNewContext(fs.readFileSync(__dirname+'/../dist/timetable-cache.js','utf8'),remote);
 const catalog=remote.module.exports,first=await catalog.index();
 assert.equal(first.progress.finished,0);assert.equal(first.progress.records,1);
 assert.equal(first.progress.queued.length,2);assert.equal(first.bulkCount,1);
 assert.equal(first.snapshots[0].origin,'');
 assert.equal((await catalog.lookup(trip,'G7402',TT.section)).version,date);
 const renewed=await catalog.index();
 assert.equal(renewed.progress.finished,1);assert.equal(renewed.progress.records,2);
 assert.equal(renewed.progress.inProgress.length,0);assert.equal(requests,2);
 edition=2;
 const bulkOnly=await catalog.index(undefined,true);
 assert.equal(bulkOnly.snapshots.length,1);assert(bulkOnly.snapshots[0].origin.startsWith('https:'));
 assert.equal(bulkOnly.progress.records,0);
 console.log('PASS: cached timetables preserve reversals, train aliases, ambiguity, snapshot dates, gzip integrity and reuse');
})().catch(e=>{console.error(e);process.exitCode=1});
