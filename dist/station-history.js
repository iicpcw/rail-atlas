const StationHistory=(()=>{
const norm=s=>String(s||'').trim().replace(/(站|駅)$/,'');
const inactive=r=>['disused','abandoned','razed','demolished','removed'].some(k=>r[k]==='yes'||/^(station|halt|tram_stop)$/.test(r[k+':railway']||'')||r.railway===k);
const names=r=>[...new Set(Object.entries(r).filter(([k])=>/^(?:(?:old_|alt_|official_|short_|former_)?name)(?::|$)|^uic_name$/.test(k)).flatMap(([,v])=>String(v).split(';')).map(norm).filter(Boolean))];
let data,pending,byName,byIdentity,retryAt=0;
function install(d){if(d?.schema!==1||!Array.isArray(d.records))throw Error('车站沿革数据格式无效');data=d;byName=new Map();byIdentity=new Map();for(const r of d.records){if(!Number.isFinite(r.latitude)||!Number.isFinite(r.longitude))continue;for(const n of names(r)){if(!byName.has(n))byName.set(n,[]);byName.get(n).push(r)}if(r.wikidata){const id=r.country+':'+r.wikidata;if(!byIdentity.has(id))byIdentity.set(id,[]);byIdentity.get(id).push(r)}}return d}
async function load(signal){if(data)return data;if(Date.now()<retryAt)throw Error('车站沿革数据暂不可用');if(!pending)pending=(async()=>{try{const d=await Services.json('data/station-history/index.json',{signal,timeout:8000});install(d);await Services.write?.('station-history:v1',d);return d}catch(e){if(signal?.aborted)throw e;const cached=await Services.read?.('station-history:v1');if(cached)return install(cached);retryAt=Date.now()+60000;throw e}})().catch(e=>{pending=null;throw e});return pending}
function candidate(r,input,replacement){return{name:r.name,xy:[r.latitude,r.longitude],operator:[r.operator,r['operator:en'],r.network].filter(Boolean).join(' / '),tags:r,osmId:r.osm_id,stationId:r.osm_id,historicalEndpoint:inactive(r),replacement}}
function matchesDate(r,n,day){if(norm(r.name)===n)return true;const dated=Object.entries(r).filter(([k,v])=>/^old_name:\d{4}/.test(k)&&String(v).split(';').map(norm).includes(n));if(!dated.length||!day)return true;return dated.some(([k])=>{const years=k.match(/\d{4}/g);return day.slice(0,4)>=years[0]&&day.slice(0,4)<=(years[1]||years[0])})}
async function lookup(name,country,day,signal,endpoint=false){await load(signal);const n=norm(name),rows=(byName.get(n)||[]).filter(r=>(!country||r.country===country)&&matchesDate(r,n,day));let results=[];
 for(const r of rows){if(typeof StationMatch!=='undefined')StationMatch.learn(r);if(!inactive(r)){results.push(candidate(r,n));continue}if(!endpoint){results.push(candidate(r,n));continue}
  const successors=(r.wikidata?byIdentity.get(r.country+':'+r.wikidata)||[]:[]).filter(x=>!inactive(x)&&x.osm_id!==r.osm_id&&Core.km([r.latitude,r.longitude],[x.latitude,x.longitude])<=30);
  const unique=[...new Map(successors.map(x=>[norm(x.name)+':'+x.latitude.toFixed(3)+':'+x.longitude.toFixed(3),x])).values()];
  if(unique.length===1)results.push(candidate(unique[0],n,{input:n,target:unique[0].name,source:'OSM wikidata:'+r.wikidata,kind:'relocation'}));else results.push(candidate(r,n));
 }
 if(endpoint){const rules=(data.replacements||[]).filter(r=>r.country===country&&r.names.map(norm).includes(n));for(const rule of rules){const current=(byName.get(norm(rule.target))||[]).filter(r=>r.country===country&&!inactive(r)&&norm(r.name)===norm(rule.target));if(current.length){results=current.map(r=>candidate(r,n,{input:n,target:rule.target,source:rule.source,kind:'replacement'}));break}}}
 // Never fuse old-name collisions into a single identity; joint routing keeps candidates.
 return [...new Map(results.map(r=>[r.osmId,r])).values()];
}
async function prime(names,country,day,signal){for(const name of names)await lookup(name,country,day,signal)}
// Only documented inactive endpoints may use a nearby real, connected track.
// No new edges or arbitrary replacement stations are created.
function repairs(network,points,stations){const indexes=[0,points.length-1].filter(i=>stations?.[i]?.historicalEndpoint);if(!indexes.length)return[];const {xy,graph,component}=Core.prepare(network);let variants=[points];for(const i of indexes){const candidates=new Map();for(const[id,p]of xy){if(!(graph.get(id)?.size))continue;const d=Core.km(points[i],p);if(d>3)continue;const c=component.get(id),prior=candidates.get(c);if(!prior||d<prior.d)candidates.set(c,{p,d})}const best=[...candidates.values()].sort((a,b)=>a.d-b.d).slice(0,3);variants=variants.flatMap(v=>best.map(({p})=>v.map((q,j)=>j===i?p:q))).slice(0,9)}return variants}
return{lookup,prime,repairs,inactive,install,revision:()=>data?.revision||'unavailable'};
})();
if(typeof module!=='undefined')module.exports=StationHistory;
