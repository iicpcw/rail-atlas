const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('node:path');
const dist=path.join(__dirname,'../dist'),read=name=>fs.readFileSync(path.join(dist,name));
const ctx={location:{},Services:{json:async name=>JSON.parse(read(name))},fetch:async name=>new Response(read(name)),Response,Blob,DecompressionStream,TextDecoder,Uint8Array,crypto:require('crypto').webcrypto,AbortController,setTimeout,clearTimeout};
vm.createContext(ctx);
for(const f of ['timetable-cache','timetable'])vm.runInContext(read(f+'.js').toString(),ctx);
const lookup=vm.runInContext('Timetable.lookup',ctx);
const trip=(date,from,to,train='G1')=>({from,to,time:{day:Date.parse(date),label:date},raw:{班次:train}});
(async()=>{
 const old=await lookup(trip('2026-12-27','北京南','上海虹桥'));
 assert.equal(old.version,'2026.12.27');
 for(const day of ['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-03','2027-02-10']){
  const hit=await lookup(trip(day,'北京西','长沙南'));
  assert.deepEqual([...hit.names],['北京西','石家庄','郑州东','武汉','岳阳东','长沙南']);
 }
 const tc=vm.runInContext('TimetableCache',ctx),section=vm.runInContext('Timetable.section',ctx);
 assert.equal(await tc.lookup(trip('2026-12-28','北京南','上海虹桥'),'G1',section),null);
 assert.equal(await tc.lookup(trip('2026-12-27','北京西','长沙南'),'G1',section),null);
 const meta=JSON.parse(read('data/q1-2027.json')).snapshots.at(-1);
 const book=JSON.parse(require('zlib').gunzipSync(read('data/timetables/'+meta.file)));
 const train=book.records.find(r=>r.codes.length>1&&r.dates.includes('20270103'));
 const hit=await lookup(trip('2027-01-03',train.stops[0][0],train.stops.at(-1)[0],train.codes[1]));
 assert(hit.train.includes(train.codes[0]));
 console.log('PASS December 28 train renumbering, date guard, secondary aliases and real Q1 schedules');
})().catch(e=>{console.error(e);process.exitCode=1});
