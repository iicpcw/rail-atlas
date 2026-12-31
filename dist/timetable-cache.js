// Verified public timetable snapshots. Never use future data for a past trip.
const TimetableCache=(()=>{
const remote=typeof location!=='undefined'?'https://raw.githubusercontent.com/iicpcw/rail-atlas-data/main/':'';
const switchDay='2026.12.28';
let bundled;
async function localIndex(signal){
 if(!bundled){
  const m=await Services.json('data/q1-2027.json',{signal,timeout:4000});
  if(m.schema!==1||!m.snapshots?.length)throw Error('缺少调图数据');
  bundled=m.snapshots;
 }
 return bundled;
}
let catalog,catalogTime=0;
const books=new Map(),pending=new Map();
async function catalogPart(name,signal){
 const path='data/'+name+'/index.json';
 for(const origin of new Set([remote,''])){
  try{
   const value=await Services.json(origin+path,{signal,timeout:6500});
   if(value.schema!==1||!Array.isArray(value.snapshots))continue;
   if(!value.snapshots.length&&origin)continue;
   return {...value,snapshots:value.snapshots.map(s=>({...s,origin}))};
  }catch(e){if(signal?.aborted)throw e}
 }
 return {snapshots:[]};
}
async function index(signal,refresh=false){
 // Refresh in long-running tabs while new checkpoints are being published.
 if(!refresh&&catalog&&Date.now()-catalogTime<900000)return catalog;
 const [bulk,history]=await Promise.all([catalogPart('timetables',signal),catalogPart('timetable-history',signal)]);
 if(!bulk.snapshots.length){
  try{bulk.snapshots=await localIndex(signal)}catch(e){if(signal?.aborted)throw e}
 }
 if(!bulk.snapshots.length&&!history.snapshots.length)throw Error('时刻表缓存索引暂时不可用');
 const historical=history.snapshots;
 const progress={
  queued:history.queuedVersions||[],through:history.through||'',generatedAt:history.generatedAt||'',
  finished:historical.filter(s=>s.complete).length,
  records:historical.reduce((n,s)=>n+(s.schedules||0),0),
  inProgress:historical.filter(s=>!s.complete),
  error:history.lastError||''
 };
 catalogTime=Date.now();
 catalog={...bulk,bulkCount:bulk.snapshots.length,historyRecords:progress.records,progress,snapshots:[...bulk.snapshots,...historical]};
 return catalog;
}
async function book(item,signal){
 if(books.has(item.file))return books.get(item.file);
 if(pending.has(item.file))return pending.get(item.file);
 const job=(async()=>{
  const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,20000);
  if(signal?.aborted){clearTimeout(timer);throw Error('已停止')}
  signal?.addEventListener('abort',abort,{once:true});
  try{
   if(!/^[a-f0-9]{64}\.json\.gz$/.test(item.file))throw Error('时刻表文件名无效');
   const base=item.base==='data/timetable-history/'?item.base:'data/timetables/';let r;
   try{
    r=await fetch((item.origin===remote?remote:'')+base+item.file,{signal:controller.signal});
    if(!r.ok)throw Object.assign(Error('HTTP '+r.status),{status:r.status});
   }catch(e){
    if(!remote||item.origin===remote||controller.signal.aborted)throw e;
    r=await fetch(remote+base+item.file,{signal:controller.signal});
   }if(!r.ok)throw Error('本站时刻表 HTTP '+r.status);
   const bytes=await r.arrayBuffer(),stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
   const data=await new Response(stream).arrayBuffer();
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join('');
   if(digest!==item.sha256)throw Error('时刻表缓存校验失败');
   const value=JSON.parse(new TextDecoder().decode(data));if(value.schema!==1||!value.index||!Array.isArray(value.records))throw Error('时刻表数据无效');
   books.set(item.file,value);if(books.size>3)books.delete(books.keys().next().value);return value;
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
 })();pending.set(item.file,job);try{return await job}finally{pending.delete(item.file)}
}
function select(data,train,trip,section){
 const keys=train.split('/'),ids=[...new Set([train,...keys].flatMap(k=>data.index[k]||[]))];
 const matches=[];
 for(const id of ids){
  const record=data.records[id];if(!record)continue;
  const stops=record.stops.map((s,i)=>({station_name:s[0],arrive_time:s[1],start_time:s[2],arrive_day_diff:s[3],start_day_diff:s[4]??s[3],station_no:i+1,anomaly:s[5]||false,mileage:s[6]}));
  try{const selected=section(stops,trip.from,trip.to,trip.time.departure),boardingDay=selected[0].start_day_diff||0,originDay=new Date(Date.parse(trip.time.label+'T00:00:00Z')-boardingDay*86400000).toISOString().slice(0,10).replaceAll('-','');const exactDate=record.dates?.includes(originDay)||false;
   if(record.dates?.length&&!exactDate&&trip.time.label>='2026-12-27')continue;
   matches.push({record,stops:selected,exactDate,originDay})}catch{}
 }
 let found=matches.some(m=>m.exactDate)?matches.filter(m=>m.exactDate):matches;
 if(found.length>1&&trip.time.departure){const timed=found.filter(m=>m.stops[0].start_time===trip.time.departure);if(timed.length)found=timed}
 const unique=new Map(found.map(m=>[JSON.stringify(m.stops),m]));
 if(unique.size>1)throw Error('缓存包含多个不同停站方案，请核对出发时间或途经站');
 return unique.values().next().value||null;
}
async function lookup(trip,train,section,{signal,knownVersions=[]}={}){
 const day=trip.time.label.replaceAll('-','.');
 let snapshots;
 if(day>='2026.12.27'&&day<='2027.03.31'&&remote){
  try{snapshots=await localIndex(signal)}catch(e){if(signal?.aborted)throw e}
 }
 snapshots??=(await index(signal)).snapshots;
 const available=snapshots.filter(s=>s.date<=day&&(!s.codes||[train,...train.split('/')].some(c=>s.codes.includes(c)))).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
 if(!available.length)return null;
 const newest=knownVersions.filter(v=>v<=day).sort().at(-1);
 const date=available[0].date;
 // A newer version can only be bridged by an explicit calendar entry for the train's origin day.
 const newer=newest&&newest>date;
 if(newer&&date<switchDay)return null;
 for(const item of available){
  const overnight=day>=switchDay&&day<='2026.12.30'&&item.date==='2026.12.27';
  if(item.date!==date&&!overnight)continue;
  if(day>=switchDay&&item.date<switchDay&&!overnight)continue;
  let data;
  try{data=await book(item,signal)}catch(e){
   // A checkpoint can be replaced while an old index is open. Retry only the same edition.
   if(signal?.aborted||e.status!==404||item.complete!==false||item.base!=='data/timetable-history/')throw e;
   const latest=await index(signal,true);
   const replacement=latest.snapshots.find(s=>s.base===item.base&&s.date===item.date&&s.file!==item.file);
   if(!replacement)throw e;
   data=await book(replacement,signal);
  }
  const hit=select(data,train,trip,section);
  if(!hit||(newer&&!hit.exactDate))continue;
  if((item.date>=switchDay)!==(hit.originDay>='20261228'))continue;
  if(overnight&&!hit.exactDate)continue;
  return {version:item.date,train:hit.record.codes.join('/'),stops:hit.stops,names:hit.stops.map(s=>s.station_name),source:item.source+' · '+item.date+(hit.exactDate?' · 已匹配始发日期':' · 快照参考')};
 }
 return null;
}
function release(){books.clear()}
return{index,lookup,select,release};})();
if(typeof module!=='undefined')module.exports=TimetableCache;
