const RailService=(()=>{
let stationBlockedUntil=0;
const normalize=s=>String(s||'').trim().replace(/(站|駅)$/,'');
function inactive(tags={}){return ['disused','abandoned','razed','demolished','removed'].some(k=>tags[k]==='yes'||/^(station|halt|tram_stop)$/.test(tags[k+':railway']||'')||tags.railway===k)}
function candidates(data,name){
 if(!Array.isArray(data))throw Error('车站索引响应无效');
 const target=normalize(StationMatch.aliases[name]||name),original=normalize(name);
 return data.filter(r=>/^(station|halt|tram_stop)$/.test(r.railway||r['disused:railway']||r['abandoned:railway']||r['razed:railway']||r['demolished:railway']||'')&&StationMatch.names(r).some(n=>n===target||n===original)).map(r=>{
  StationMatch.learn(r);
  return{name:r.name,operator:[r.operator,r['operator:en'],r.network].filter(Boolean).join(' / '),xy:[Number(r.latitude),Number(r.longitude)],tags:r,osmId:r.osm_id};
 }).filter(r=>r.xy.every(Number.isFinite)&&Math.abs(r.xy[0])<=85&&Math.abs(r.xy[1])<=180);
}
async function station(name,signal,useLocal=false){
 if(useLocal==='japan'&&typeof StationCache!=='undefined'){try{const cached=await StationCache.lookupJapan(StationMatch.aliases[name]||name,signal);if(cached.length){cached.forEach(c=>StationMatch.learn(c.tags));return cached}}catch(e){if(signal?.aborted)throw e}}
 if(useLocal===true&&typeof StationCache!=='undefined'){try{const cached=await StationCache.lookup(name,signal);if(cached.length)return cached}catch(e){if(signal?.aborted)throw e}}
 const query=StationMatch.aliases[name]||name,key='orm-station:v3:'+query,hit=await Services.read(key,30*86400000);
 if(hit){hit.forEach(c=>StationMatch.learn(c.tags));return hit}
 if(Date.now()<stationBlockedUntil)throw Error('铁路车站索引暂时限流，请稍后再试');
 try{
  const data=await Services.json('https://api.openrailwaymap.org/v2/facility?'+new URLSearchParams({name:query,limit:'50'}),{signal,timeout:8000}),result=candidates(data,name);
  if(!result.length){const e=Error('铁路索引未找到当前名称或历史名称：'+name);e.stationMissing=true;throw e}
  await Services.write(key,result);return result;
 }catch(e){if(e.status===429)stationBlockedUntil=Date.now()+60000;else if(!signal?.aborted&&/HTTP|超时|fetch/i.test(e.message))stationBlockedUntil=Date.now()+15000;throw e}
}
async function locate(names,trip,signal,progress){
 const groups=[],indices=[],china=StationMatch.context(trip).label==='国铁';
 for(let i=0;i<names.length;i++){
  const name=names[i];if(signal?.aborted)throw Error('已停止');progress?.('铁路站点索引：'+name);
  try{const replacement=(i===0||i===names.length-1)&&!trip.overrides?.[name]&&typeof StationCache!=='undefined'?await StationCache.endpoint?.(name,signal,trip,china?'CN':((typeof TripCalendar!=='undefined'&&TripCalendar.kind(trip)==='japan')||/JR|京成/.test(StationMatch.context(trip).label)?'JP':null)).catch(e=>{if(signal?.aborted)throw e;return[]}):null;let found=replacement?.length?replacement:trip.overrides?.[name]?[{name,xy:trip.overrides[name],tags:{},operator:''}]:await station(name,signal,StationMatch.context(trip).label==='国铁'?true:(typeof TripCalendar!=='undefined'&&TripCalendar.kind(trip)==='japan')||/JR|京成/.test(StationMatch.context(trip).label)?'japan':false);
   if(trip.timetable&&i>0&&i<names.length-1&&!trip.overrides?.[name]&&!trip._requiredRouteStops?.has(name)){found=found.filter(c=>!inactive(c.tags));if(!found.length){progress?.('历史途经站已停用：'+name+'，按现有铁路连接前后有效站点');continue}}
   groups.push(found);indices.push(i)}
  catch(e){if(e.stationMissing&&trip.timetable&&i>0&&i<names.length-1&&!trip._requiredRouteStops?.has(name))continue;throw e}
 }
 if(groups.length<2)throw Error('有效铁路站点不足');
 // Historical names may now resolve to unrelated namesakes, including abroad.
 // Bound intermediate candidates by trusted endpoint coordinates and mileage.
 // Missing historical intermediate stops may be bypassed on actual current rail.
 if((trip._routingStops||trip.timetable?.stops)&&groups.length>2){
  const stops=trip._routingStops||trip.timetable.stops,anchors=[0,groups.length-1].filter(i=>groups[i].some(c=>c.stationId));
  for(let i=groups.length-2;i>0;i--){
   if(trip.overrides?.[names[indices[i]]]||trip._requiredRouteStops?.has(names[indices[i]]))continue;
   const candidates=groups[i].filter(c=>anchors.every(a=>{
    const expected=Math.abs(Number(stops[indices[i]]?.mileage)-Number(stops[indices[a]]?.mileage));
    if(!Number.isFinite(expected)||expected<=0)return true;
    return groups[a].filter(p=>p.stationId).some(p=>Core.km(p.xy,c.xy)<=expected*3+100);
   }));
   if(candidates.length)groups[i]=candidates;
   else{progress?.('历史途经站坐标与行程区域不符：'+names[indices[i]]+'，按现有铁路连接前后有效站点');groups.splice(i,1);indices.splice(i,1);anchors.forEach((a,j)=>{if(a>i)anchors[j]--})}
  }
 }
 // Reject impossible endpoint matches before local/remote routing. Historical
 // endpoint names must never silently become an unrelated overseas namesake.
 if(china){for(const i of [0,groups.length-1]){
  if(trip.overrides?.[names[indices[i]]])continue;
  groups[i]=groups[i].filter(c=>c.xy[0]>=18&&c.xy[0]<=54&&c.xy[1]>=73&&c.xy[1]<=135);
  const stops=trip._routingStops||trip.timetable?.stops,other=i===0?groups.length-1:0;
  const km=Math.abs(Number(stops?.[indices[i]]?.mileage)-Number(stops?.[indices[other]]?.mileage));
  const anchors=groups[other].filter(c=>c.stationId);
  if(km>0&&anchors.length)groups[i]=groups[i].filter(c=>anchors.some(a=>Core.km(c.xy,a.xy)<=km*3+100));
  if(!groups[i].length)throw Error('起终站坐标与国铁行程不符：'+names[indices[i]]+'；未采用异地同名站');
 }}
 const chosen=StationMatch.joint(groups,trip);
 trip._routeStopIndices=indices;
 trip._railMainline=StationMatch.context(trip).label==='国铁'||chosen.every(c=>c.tags?.subway!=='yes'&&c.tags?.light_rail!=='yes'&&c.tags?.monorail!=='yes'&&c.tags?.tram!=='yes'&&!/^(subway|light_rail|monorail|tram)$/.test(c.tags?.station||'')&&!/地下鉄|地铁|モノレール|ゆりかもめ|Metro|Subway|Monorail/i.test(c.operator));
 trip._localOperators=((typeof TripCalendar!=='undefined'&&TripCalendar.kind(trip)==='japan')||/JR|京成/.test(StationMatch.context(trip).label))?chosen.map(c=>c.tags?.operator||c.operator):undefined;
 if(StationMatch.profile?.(trip)==='shinkansen')trip._localOperators=undefined;
 trip._matchedStations=chosen.map((c,i)=>({input:names[indices[i]],name:c.name,osmId:c.osmId,xy:c.xy,operator:c.tags?.operator||c.operator,replacement:c.replacement,historicalEndpoint:c.historicalEndpoint||inactive(c.tags)}));
 return chosen.map(c=>c.xy);
}
function validate(data,points,mainline=false){
 const feature=data?.features?.find(f=>f.geometry?.type==='LineString'),coords=feature?.geometry?.coordinates;
 if(!coords||coords.length<3)throw Error('铁路寻路没有返回有效轨道几何');
 const path=coords.map(c=>[c[1],c[0]]);
 if(path.some(p=>!p.every(Number.isFinite)||Math.abs(p[0])>85||Math.abs(p[1])>180))throw Error('铁路路径坐标无效');
 const rows=feature.properties?.messages,index=rows?.[0]?.indexOf('WayTags');
 if(index==null||index<0||rows.length<2)throw Error('铁路寻路缺少轨道标签，未采用此结果');
 for(const row of rows.slice(1))if(!/(?:^|\s)railway=(rail|light_rail|narrow_gauge|tram|subway)(?:\s|$)/.test(String(row[index]||'')))throw Error('路径包含非铁路段，已拒绝作为铁路轨迹');
 if(mainline&&rows.slice(1).some(r=>!/(?:^|\s)railway=rail(?:\s|$)/.test(r[index])))throw Error('干线铁路结果混入其他轨道');
 if(Core.km(points[0],path[0])>1||Core.km(points.at(-1),path.at(-1))>1)throw Error('铁路吸附点偏离车站超过 1 km');
 for(const p of points)if(!path.some(q=>Core.km(p,q)<1))throw Error('铁路路径未经过指定途经站');
 return path;
}
function merge(full,leg,station){
 if(!full.length)return leg.slice();
 const joined=(left,right,split=false)=>{const result=left.concat(right),breaks=[...(full.breaks||[]).filter(i=>i<left.length)];if(split)breaks.push(left.length);if(breaks.length)result.breaks=breaks;return result};
 const key=p=>p[0]+','+p[1];if(key(full.at(-1))===key(leg[0]))return joined(full,leg.slice(1));
 // Fractional segment endpoints may differ by coordinate rounding, not by platform.
 if(typeof RailQuality!=='undefined'&&Core.km(full.at(-1),leg[0])<.02){
  const hit=RailQuality.nearest(leg,full.at(-1),0,Math.min(4,leg.length-1));
  if(hit&&hit.distance<.002)return joined(full,leg.slice(hit.index));
 }
 const near=new Map();for(let i=0;i<leg.length;i++)if(Core.km(leg[i],station)<1)near.set(key(leg[i]),i);
 for(let i=full.length-1;i>=0;i--)if(Core.km(full[i],station)<1&&near.has(key(full[i])))return joined(full.slice(0,i+1),leg.slice(near.get(key(full[i]))+1));
 // Distinct tracks inside one station stay distinct: export two line parts, no fake connector.
 if(Core.km(full.at(-1),leg[0])<.05&&Core.km(leg[0],station)<.35)return joined(full,leg,true);
 // BRouter rounds OSM coordinates; accept sub-two-metre geometry agreement only.
 if(typeof RailQuality!=='undefined')for(let i=full.length-1;i>=0;i--){
  if(Core.km(full[i],station)>1)continue;const hit=RailQuality.nearest(leg,full[i]);
  if(hit?.distance<.002)return joined(full.slice(0,i+1),leg.slice(hit.index));
 }
 throw Error('途经站两侧轨道未连接，未用直线拼接；请核对站台或途经线路');
}
async function calculateRoute(points,signal,progress,trip={}){
 if(points.length<2)throw Error('至少需要两个铁路站点');
 delete trip._routeSource;
 const mainline=trip._railMainline??(StationMatch.context(trip).label==='国铁');let full=[],retiredLocalTried=false;
 // A failed provider pair must not be retried for every shifted endpoint.
 const requests=new Map();let unavailable=null;
 async function requestRail(query,repair=true){
  if(signal?.aborted)throw Error('已停止');if(unavailable)throw unavailable;
  const id=JSON.stringify(query);if(requests.has(id))return requests.get(id);
  const job=RailProviders.request(query,mainline,signal,{timeout:repair?12000:20000});requests.set(id,job);
  try{return await job}catch(e){if(e.blocked||e.status===403||e.status===429||/服务暂不可用/.test(e.message))unavailable=e;throw e}
 }
 // Solve platform choices jointly, including genuine reversals, before remote leg requests.
 if(typeof LocalRouter!=='undefined'&&typeof RailNetworkCache!=='undefined'){
  try{const network=await RailNetworkCache.lookup(points,signal,mainline,StationMatch.profile?.(trip)||'');if(network){
   retiredLocalTried=trip._matchedStations?.some(s=>s.historicalEndpoint)||false;progress?.('本地铁路路网：联合匹配全程停站');
   for(const snapSlack of [.75,1.25]){try{
   if(snapSlack>.75)progress?.('本地修正：扩大站区股道候选并校验全程');
   const segments=await LocalRouter.route(network,null,null,{via:points,operators:trip._localOperators,snapSlack},signal),stops=(trip._routingStops||trip.timetable?.stops),indices=trip._routeStopIndices||points.map((_,n)=>n);let joined=[];
   for(let i=0;i<segments.length;i++){const expected=stops?Number(stops[indices[i+1]]?.mileage)-Number(stops[indices[i]]?.mileage):0;RailQuality.assess(segments[i],[points[i],points[i+1]],{expectedKm:expected>0?expected:0});joined=merge(joined,segments[i],points[i])}
   if(joined.length>2&&points.every(p=>(RailQuality.nearest(joined,p)?.distance??Infinity)<1)){trip._routeSource=snapSlack>.75?'本地铁路路网 · 离线股道修正':'本地铁路路网';return joined;}
   }catch(e){if(signal?.aborted)throw e}}
   if(typeof StationHistory!=='undefined')for(const adjusted of StationHistory.repairs(network,points,trip._matchedStations)){
    if(signal?.aborted)throw Error('已停止');progress?.('本地修复：在旧站附近匹配仍连通的铁路');
    try{const segments=await LocalRouter.route(network,null,null,{via:adjusted,operators:trip._localOperators,snapSlack:.75},signal);let joined=[];
     for(let i=0;i<segments.length;i++)joined=merge(joined,segments[i],adjusted[i]);
     const stops=trip.timetable?.stops,km=stops?Number(stops.at(-1)?.mileage)-Number(stops[0]?.mileage):0;
     RailQuality.assess(joined,adjusted,{expectedKm:km>0?km:0});for(const i of [0,points.length-1])if(trip._matchedStations?.[i]?.historicalEndpoint&&(RailQuality.nearest(joined,points[i])?.distance??Infinity)>3)throw Error('旧站邻近线路超出修复范围');
     trip._routeSource='本地铁路路网 · 旧站邻近轨道修复';return joined;
    }catch(e){if(signal?.aborted)throw e}
   }
  }}catch(e){if(signal?.aborted)throw e}
 }
 if(StationMatch.profile?.(trip))throw Error('指定线路未能连通车站；修复时已保留线路约束，未混用其他铁路');
 if(retiredLocalTried)throw Error('已尝试旧站现址及邻近连通轨道，尚未找到可用铁路路径；未向外部服务重复请求停用站');
 for(let i=1;i<points.length;i++){
  if(signal?.aborted)throw Error('已停止');if(Core.km(points[i-1],points[i])<.001)continue;
  progress?.('铁路分段寻路 '+i+'/'+(points.length-1));
  const start=full.length?full.at(-1):points[i-1],pair=[start,points[i]],key='rail-leg:v6:'+mainline+':'+JSON.stringify([pair,StationMatch.profile?.(trip)||'',trip._localOperators||null,(trip._routingStops||trip.timetable?.stops||[]).map(s=>[s.station_name,s.mileage]),trip._routeStopIndices||null]);
  let leg=trip._forceRegenerate?null:await Services.read(key,30*86400000);
  const stops=(trip._routingStops||trip.timetable?.stops),indices=trip._routeStopIndices||points.map((_,n)=>n),expected=stops?Number(stops[indices[i]]?.mileage)-Number(stops[indices[i-1]]?.mileage):0;
  const check=(path)=>{RailQuality.assess(path,pair,{expectedKm:expected>0?expected:0});merge(full,path,points[i-1]);return path};
  try{if(leg)check(leg)}catch{leg=null}
  // Validated local geometry is faster than repeating unsuccessful remote snaps.
  if(!leg&&typeof RailNetworkCache!=='undefined'){
   try{const network=await RailNetworkCache.lookup(pair,signal,mainline,StationMatch.profile?.(trip)||'');if(network){const approach=full.length?([...full].reverse().find(p=>Core.km(p,pair[0])>.8)||full[0]):pair[0];for(const snapSlack of [.75,1.25]){try{leg=check(typeof LocalRouter!=='undefined'?await LocalRouter.route(network,approach,pair[1],{snapSlack,exactStart:full.length>0,operators:trip._localOperators?.slice(i-1,i+1)},signal):Core.route(network,approach,pair[1],{snapSlack,exactStart:full.length>0,operators:trip._localOperators?.slice(i-1,i+1)}));break}catch(e){if(signal?.aborted)throw e}}if(leg)await Services.write(key,leg)}}catch(e){if(signal?.aborted)throw e}
  }
  if(!leg){
   const errors=[];
   // Retry bounded alternatives for every problematic interval, not train-specific exceptions.
   for(let attempt=0;attempt<2&&!leg;attempt++){
    if(signal?.aborted)throw Error('已停止');
    const reverse=attempt===1,query=reverse?[pair[1],pair[0]]:pair;
    if(attempt)progress?.('自动修复铁路区间 '+i+'：重新匹配股道 '+attempt+'/1');
    try{
     const {data}=await requestRail(query,attempt>0);
     let candidate=validate(data,query,mainline);
     if(mainline){const rows=data.features.find(f=>f.geometry?.type==='LineString').properties.messages,n=rows[0].indexOf('WayTags');if(rows.slice(1).some(r=>!/(?:^|\s)railway=rail(?:\s|$)/.test(r[n])))throw Error('干线铁路结果混入其他轨道，未采用')}
     if(reverse)candidate.reverse();
     candidate=RailQuality.trimArrivalLoop(candidate,pair[1]).path;
     // A departure platform can cause the same detour as an arrival platform.
     candidate=RailQuality.trimArrivalLoop(candidate.slice().reverse(),pair[0]).path.slice().reverse();
     leg=check(candidate);
    }catch(e){if(signal?.aborted)throw e;errors.push(e.message);if(e.status===400||e.status===403||e.status===429||/服务暂不可用/.test(e.message))break}
   }
   // Query a wider railway corridor so an intermediate station does not force a bad track snap.
   if(!leg&&points.length>2&&!signal?.aborted){
    const corridor=[points[Math.max(0,i-2)],points[Math.min(points.length-1,i+1)]];
    try{
     progress?.('自动修复铁路区间 '+i+'：跨相邻站校验线路');
     const {data}=await requestRail(corridor),path=validate(data,corridor,mainline);
     const a=RailQuality.nearest(path,pair[0]),b=RailQuality.nearest(path,pair[1]);
     if(a&&b&&a.distance<.35&&b.distance<.35&&a.index<=b.index){
      const candidate=[a.point,...path.slice(a.index,b.index),b.point];leg=check(candidate);
     }
    }catch(e){if(signal?.aborted)throw e;errors.push(e.message)}
   }
   if(!leg&&typeof Services.overpass==='function'&&Core.km(...pair)<120){
    try{
     progress?.('自动修复铁路区间 '+i+'：读取现有轨道并在本机寻路');
     const margin=.12,box=[Math.min(...pair.map(p=>p[0]))-margin,Math.min(...pair.map(p=>p[1]))-margin,Math.max(...pair.map(p=>p[0]))+margin,Math.max(...pair.map(p=>p[1]))+margin];
     const approach=full.length?([...full].reverse().find(p=>Core.km(p,pair[0])>.8)||full[0]):pair[0];
     const solve=async network=>check(typeof LocalRouter!=='undefined'?await LocalRouter.route(network,approach,pair[1],{snapSlack:.75,exactStart:full.length>0,operators:trip._localOperators?.slice(i-1,i+1)},signal):Core.route(network,approach,pair[1],{snapSlack:.75,exactStart:full.length>0,operators:trip._localOperators?.slice(i-1,i+1)}));
     for(const padding of [.12,.3]){
      if(leg)break;if(signal?.aborted)throw Error('已停止');
      const region=[box[0]-(padding-margin),box[1]-(padding-margin),box[2]+padding-margin,box[3]+padding-margin];
      try{progress?.('自动修复铁路区间 '+i+'：'+(padding>.12?'扩大路网范围并重新连接':'匹配站区可连通股道'));
       const network=await Services.overpass('way["railway"="rail"]["service"!~"^(yard|siding|spur)$"]('+region.join(',')+');out geom;',signal,progress);leg=await solve(network);
      }catch(e){if(signal?.aborted)throw e;errors.push(e.message);if(/镜像暂不可用/.test(e.message))break}
     }

    }catch(e){if(signal?.aborted)throw e;errors.push(e.message)}
   }
   if(!leg&&!unavailable&&!signal?.aborted){
    for(const endpoint of [0,1]){
     for(const offset of [[.001,0],[-.001,0],[0,.0012],[0,-.0012]]){
      if(leg)break;if(signal?.aborted)throw Error('已停止');
      try{
       progress?.('自动修复铁路区间 '+i+'：搜索车站邻近股道');
       const query=pair.map(p=>p.slice());query[endpoint]=query[endpoint].map((n,k)=>n+offset[k]);
       const {data}=await requestRail(query);
       let candidate=validate(data,pair,mainline);
       candidate=RailQuality.trimArrivalLoop(candidate,pair[1]).path;
       candidate=RailQuality.trimArrivalLoop(candidate.slice().reverse(),pair[0]).path.slice().reverse();
       leg=check(candidate);
      }catch(e){if(signal?.aborted)throw e;errors.push(e.message);if(e.status===403||e.status===429||/服务暂不可用/.test(e.message))break}
     }
     if(leg||unavailable)break;
    }
   }
   if(!leg)throw Error('自动修复未成功（已尝试 '+errors.length+' 次）：'+errors.at(-1));
   await Services.write(key,leg);
  }
  full=merge(full,leg,points[i-1]);
 }
 if(full.length<3)throw Error('铁路路径为空');
 for(const p of points)if((RailQuality.nearest(full,p)?.distance??Infinity)>1)throw Error('拼接路径未经过指定停站');
 return full;
}
const routeResults=new Map(),routePending=new Map();
async function route(points,signal,progress,trip={}){
 if(signal?.aborted)throw Error('已停止');
 const indices=trip._routeStopIndices||points.map((_,i)=>i),stops=(trip._routingStops||trip.timetable?.stops);
 const expected=indices.slice(1).map((n,i)=>{const km=Number(stops?.[n]?.mileage)-Number(stops?.[indices[i]]?.mileage);return km>0?km:0});
 const key=JSON.stringify([StationMatch.profile?.(trip)||'',points,trip._railMainline??(StationMatch.context(trip).label==='国铁'),trip._localOperators||null,expected,trip._routeRule?trip.timetable?.stops?.map(s=>s.mileage):null,trip._matchedStations?.map(s=>!!s.historicalEndpoint)||null]);
 const hit=!trip._forceRegenerate&&routeResults.get(key);
 if(hit){routeResults.delete(key);routeResults.set(key,hit);trip._routeSource=hit.source;return hit.path}
 const pending=routePending.get(key);
 if(!trip._forceRegenerate&&pending&&pending.signal===signal){const result=await pending.promise;trip._routeSource=result.source;return result.path}
 const job={signal,promise:null};job.promise=(async()=>{const path=await calculateRoute(points,signal,progress,trip);if(trip._routeRule&&trip.timetable?.stops?.length){const stops=trip.timetable.stops,km=Number(stops.at(-1).mileage)-Number(stops[0].mileage);RailQuality.assess(path,[points[0],points.at(-1)],{expectedKm:km>0?km:0})}const result={path,source:trip._routeSource};routeResults.set(key,result);while(routeResults.size>128)routeResults.delete(routeResults.keys().next().value);return result})();
 routePending.set(key,job);try{return(await job.promise).path}finally{if(routePending.get(key)===job)routePending.delete(key)}
}
function release(){routeResults.clear()}
return{station,locate,route,validate,candidates,merge,release};})();
if(typeof module!=='undefined')module.exports=RailService;

