const Services=(()=>{
const memory=new Map(),pending=new Map();
const heavy=key=>key.startsWith('rail-network:')||key.startsWith('osm:');
function remember(key,value){memory.delete(key);memory.set(key,value);while(memory.size>128)memory.delete(memory.keys().next().value);const large=[...memory.keys()].filter(heavy);while(large.length>2)memory.delete(large.shift())}
function release(){memory.clear()}
const db=typeof indexedDB==='undefined'?Promise.resolve(null):new Promise(resolve=>{const timer=setTimeout(()=>resolve(null),1500);const r=indexedDB.open('rail-atlas-data',1);r.onupgradeneeded=()=>r.result.createObjectStore('cache');r.onsuccess=()=>{clearTimeout(timer);resolve(r.result)};r.onblocked=r.onerror=()=>{clearTimeout(timer);resolve(null)}});
async function read(key,age=Infinity){if(memory.has(key)){const v=memory.get(key);if(Date.now()-v.at<age){remember(key,v);return v.value}memory.delete(key)}try{const d=await db;if(!d)return;const v=await new Promise(resolve=>{const r=d.transaction('cache').objectStore('cache').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>resolve()});if(v&&Date.now()-v.at<age){if(!heavy(key))remember(key,v);return v.value}}catch{}}
async function write(key,value){const v={at:Date.now(),value};try{const d=await db;if(!d||!heavy(key))remember(key,v);if(d)d.transaction('cache','readwrite').objectStore('cache').put(v,key)}catch{remember(key,v)}return value}
const queues=new Map(),nextAt=new Map(),blocked=new Map();
function pause(ms,signal){if(signal?.aborted)return Promise.reject(Error('已停止'));return new Promise((resolve,reject)=>{const abort=()=>{clearTimeout(timer);reject(Error('已停止'))},timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve()},ms);signal?.addEventListener('abort',abort,{once:true})})}
function hostOf(url){try{return new URL(url).hostname}catch{return ''}}
function blockUntil(host){let stored=0;try{stored=Number(localStorage.getItem('rail-cooldown:'+host))||0}catch{}return Math.max(blocked.get(host)||0,stored)}
async function fetchJSON(url,{signal,timeout=12000,...options}={}){const host=hostOf(url),interval=host==='api.openrailwaymap.org'?1500:['brouter.de','bikerouter.de'].includes(host)?2500:host==='api.raillog.top'?500:0;
 const task=async()=>{if(signal?.aborted)throw Error('已停止');if(blockUntil(host)>Date.now()){const e=Error(host+' 暂停请求：此前服务拒绝访问或限流，请在 '+new Date(blockUntil(host)).toLocaleTimeString()+' 后重试');e.status=blocked.has(host)?403:429;e.service=host;e.blocked=true;throw e}if(interval)await pause(Math.max(0,(nextAt.get(host)||0)-Date.now()),signal);nextAt.set(host,Date.now()+interval);
 const c=new AbortController();let timer;const abort=()=>c.abort();signal?.addEventListener('abort',abort,{once:true});try{return await Promise.race([fetch(url,{...options,signal:c.signal}).then(async r=>{if(!r.ok){let detail='';try{detail=(await r.text()).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,350)}catch{}const e=Error((host?host+'：':'')+'HTTP '+r.status+(detail?' · '+detail:''));e.status=r.status;e.service=host;e.detail=detail;if(r.status===403||r.status===429){const value=r.headers?.get?.('Retry-After'),seconds=Number(value),retry=value?(Number.isFinite(seconds)?seconds*1000:Date.parse(value)-Date.now()):0,until=Date.now()+Math.max(r.status===403?3600000:60000,retry||0);blocked.set(host,until);try{localStorage.setItem('rail-cooldown:'+host,String(until))}catch{}e.blocked=true;e.message+='；已暂停该服务请求，避免继续触发限制'}throw e}return r.json()}),new Promise((_,reject)=>{timer=setTimeout(()=>{c.abort();reject(Error((host?host+'：':'')+'查询超时'))},timeout);c.signal.addEventListener('abort',()=>reject(Error(signal?.aborted?'已停止':'查询超时')),{once:true})})])}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}};
 if(!interval)return task();const job=(queues.get(host)||Promise.resolve()).catch(()=>{}).then(task);queues.set(host,job);return job;
}
// Coalesce identical GETs within one cancellation scope; retain per-host pacing.
const httpPending=new Map(),signalPending=new WeakMap();
async function json(url,options={}){
 if(options.method&&options.method!=='GET')return fetchJSON(url,options);
 let scope=httpPending;if(options.signal){scope=signalPending.get(options.signal);if(!scope){scope=new Map();signalPending.set(options.signal,scope)}}
 if(scope.has(url))return scope.get(url);
 const job=fetchJSON(url,options);scope.set(url,job);try{return await job}finally{if(scope.get(url)===job)scope.delete(url)}
}
const health=new Map();let sequence=0;
const endpoints=['https://maps.mail.ru/osm/tools/overpass/api/interpreter','https://overpass.private.coffee/api/interpreter','https://overpass-api.de/api/interpreter'];
async function overpass(q,signal,progress=()=>{}){const key='osm:'+q;const hit=await read(key,30*86400000);if(hit)return hit;if(pending.has(key))return pending.get(key);
const job=(async()=>{let errors=[];const available=endpoints.filter(e=>Date.now()>=(health.get(e)?.retryAt||0)).sort((a,b)=>(health.get(a)?.lastUsed||0)-(health.get(b)?.lastUsed||0));for(const endpoint of available){const state=health.get(endpoint)||{failures:0,lastUsed:0,latency:0};state.lastUsed=++sequence;health.set(endpoint,state);const start=Date.now();progress('查询 OSM · '+new URL(endpoint).hostname+'（最多 15 秒）');try{const data=await json(endpoint,{signal,timeout:15000,method:'POST',body:new URLSearchParams({data:'[out:json][timeout:12];'+q})});if(data.remark||!Array.isArray(data.elements))throw Error(data.remark||'无效响应');state.failures=0;state.retryAt=0;state.latency=Date.now()-start;return await write(key,data.elements)}catch(e){if(signal?.aborted)throw e;state.failures++;state.retryAt=Date.now()+Math.min(300000,30000*2**(state.failures-1));errors.push(new URL(endpoint).hostname+': '+e.message);progress('镜像暂不可用，自动切换：'+new URL(endpoint).hostname)}}throw Error('OSM 镜像暂不可用'+(errors.length?'（'+errors.join(' / ')+'）':'，节点正在冷却，请稍后重试')+'；行程已保留。')})();pending.set(key,job);try{return await job}finally{pending.delete(key)}}
let airports;
async function airport(code,signal){if(!airports)airports=await json('data/airports.json',{signal});const xy=airports[code.trim().toUpperCase()];if(!xy)throw Error('机场代码 '+code+' 不在坐标库，请核对三字码或补充坐标');return xy}
return{read,write,json,overpass,airport,release};})();
if(typeof module!=='undefined')module.exports=Services;
