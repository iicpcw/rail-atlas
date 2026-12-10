const StationCache=(()=>{
 // Current-network replacements are distinct from station identity aliases.
 // Preserve the itinerary name; use only documented replacements for routing.
 const replacements=[{names:['松江','松江北'],target:'上海松江',closed:'2024-12-10',source:'https://paper.xinmin.cn/html/xmwb/2024-12-14/4/198965.html'}];
 async function endpoint(name,signal){const n=String(name).trim().replace(/站$/,''),rule=replacements.find(r=>r.names.includes(n));if(!rule)return[];return(await lookup(rule.target,signal)).map(c=>({...c,replacement:{input:n,target:rule.target,source:rule.source}}))}

 async function cached(key,signal,loader){const hit=await Services.read?.('station-shard:v1:'+key,365*86400000);if(hit?.schema===1&&hit.stations)return hit;const value=await loader();if(value.schema!==1||!value.stations)throw Error('车站坐标缓存格式无效');await Services.write?.('station-shard:v1:'+key,value);return value}
 const pending=new Map(),remote='https://raw.githubusercontent.com/iicpcw/rail-atlas-data/main/';
 async function lookup(name,signal){const n=String(name).trim().replace(/站$/,'');if(!n)return[];const part=n.codePointAt(0)%16,key='data/stations/'+part+'.json';
  if(!pending.has(key))pending.set(key,cached(key,signal,async()=>{let value;try{value=await Services.json(key,{signal,timeout:5000})}catch(e){if(signal?.aborted)throw e;value=await Services.json(remote+key,{signal,timeout:8000})}if(value.schema!==1||!value.stations)throw Error('车站坐标缓存格式无效');return value}).catch(e=>{pending.delete(key);throw e}));
  const data=await pending.get(key);return(data.stations[n]||[]).filter(r=>Number.isFinite(r[0])&&Number.isFinite(r[1])&&Math.abs(r[0])<85&&Math.abs(r[1])<180).map(r=>({name:n,xy:r.slice(0,2),operator:'中国国家铁路',tags:{name:n,railway:'station',train:'yes'},stationId:r[2]}));
 }
 async function lookupJapan(name,signal){const n=String(name).trim().replace(/駅$/,'');if(!n)return[];const key='data/stations-japan/'+(n.codePointAt(0)%16)+'.json';if(!pending.has(key))pending.set(key,cached(key,signal,()=>Services.json(key,{signal,timeout:8000})).catch(e=>{pending.delete(key);throw e}));const data=await pending.get(key);return(data.stations?.[n]||[]).filter(r=>Number.isFinite(r.latitude)&&Number.isFinite(r.longitude)).map(r=>({name:r.name,xy:[r.latitude,r.longitude],operator:[r.operator,r['operator:en'],r.network].filter(Boolean).join(' / '),tags:r,osmId:r.osm_id}))}
 return{lookup,lookupJapan,endpoint};
})();
if(typeof module!=='undefined')module.exports=StationCache;
