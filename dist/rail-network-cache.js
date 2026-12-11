const RailNetworkCache=(()=>{
 let index;const regions=new Map(),combined=new Map(),inflight=new Map();
 async function load(r,signal){
  const key='rail-network:'+r.file,hit=await Services.read?.(key,365*86400000);if(hit?.elements)return hit;
  let data;if(r.file.endsWith('.gz')){const control=new AbortController(),abort=()=>control.abort(),timer=setTimeout(abort,20000);signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();try{const response=await fetch('data/rail-networks/'+r.file,{signal:control.signal});if(!response.ok)throw Error('铁路数据下载 HTTP '+response.status);data=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json()}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}}else data=await Services.json('data/rail-networks/'+r.file,{signal,timeout:10000});
  if(!Array.isArray(data.elements))throw Error('铁路路网格式无效');await Services.write?.(key,data);return data;
 }
 async function lookup(points,signal,mainline=true,profile=''){
  try{
   if(!index){try{index=await Services.json('data/rail-networks/index.json',{signal,timeout:4000});await Services.write?.('rail-network-index:v1',index)}catch(e){if(signal?.aborted)throw e;index=await Services.read?.('rail-network-index:v1');if(!index)throw e}}
   const inside=(p,r)=>{const[s,w,n,e]=r.bounds;return p[0]>=s&&p[0]<=n&&p[1]>=w&&p[1]<=e};
   const valid=(index.regions||[]).filter(r=>/^[-a-z0-9]+\.json(?:\.gz)?$/.test(r.file)&&r.bounds?.length===4);
   if(!points.every(p=>valid.some(r=>inside(p,r))))return null;
   const south=Math.min(...points.map(p=>p[0]))-.25,north=Math.max(...points.map(p=>p[0]))+.25,west=Math.min(...points.map(p=>p[1]))-.25,east=Math.max(...points.map(p=>p[1]))+.25;
   const selected=valid.filter(r=>{const[s,w,n,e]=r.bounds;return n>=south&&s<=north&&e>=west&&w<=east}),key=profile+':'+mainline+':'+selected.map(r=>r.file).join('|');
   if(combined.has(key)){const hit=combined.get(key);combined.delete(key);combined.set(key,hit);return hit;}
   const all=[];for(const r of selected){if(!regions.has(r.file)){let job=inflight.get(r.file);if(!job||job.signal!==signal){job={signal,promise:load(r,signal)};inflight.set(r.file,job)}try{regions.set(r.file,await job.promise)}finally{if(inflight.get(r.file)===job)inflight.delete(r.file)}}for(const element of regions.get(r.file).elements)all.push(element);const recent=regions.get(r.file);regions.delete(r.file);regions.set(r.file,recent);while(regions.size>4)regions.delete(regions.keys().next().value)}
   // Shared OSM node IDs connect adjoining extracts; never join by coordinate proximity.
   const seen=new Set(),elements=all.filter(w=>{if(profile.startsWith('line:')&&!String(w.tags?.name||'').split(';').some(n=>n.trim().normalize('NFKC')===profile.slice(5)))return false;if(profile==='shinkansen'&&!(w.tags?.highspeed==='yes'||(w.tags?.gauge==='1435'&&/旅客鉄道|JR|Japan Railway/i.test(w.tags?.operator||''))||/新幹線|Shinkansen/i.test(w.tags?.name||'')))return false;if(mainline&&w.tags?.railway&&w.tags.railway!=='rail')return false;const k=w.nodes.join(',');if(seen.has(k))return false;seen.add(k);return true});combined.set(key,elements);while(combined.size>2)combined.delete(combined.keys().next().value);return elements;
  }catch(e){if(signal?.aborted)throw e}
  return null;
 }
 function release(){regions.clear();combined.clear()}
 return{lookup,release};
})();
if(typeof module!=='undefined')module.exports=RailNetworkCache;
