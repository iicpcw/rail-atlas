const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),Core=require('../dist/core.js');
const root=__dirname+'/../dist/';
async function run(){
 let routingCalls=0;
 const c={module:{exports:{}},Core,URLSearchParams,Response,DecompressionStream,AbortController,setTimeout,clearTimeout,
 Services:{read:async()=>null,write:async()=>{},json:async url=>{
 if(/^https?:/.test(url))return [{name:'松江',railway:'station',osm_id:265970626,latitude:35.4640129,longitude:133.06387}];
 return JSON.parse(fs.readFileSync(root+url));}},fetch:async url=>new Response(fs.readFileSync(root+url)),RailProviders:{request:async()=>{routingCalls++;throw Error('External routing forbidden')}}};
 vm.createContext(c);for(const f of ['stations','station-history','station-cache','via-router','local-router','rail-network-cache','rail-quality','rail-service'])vm.runInContext(fs.readFileSync(root+f+'.js','utf8'),c);
 const names=['嘉兴','嘉善','松江','上海南'],trip={from:names[0],to:names.at(-1),raw:{承运:'中国铁路'},timetable:{stops:names.map((station_name,i)=>({station_name,mileage:[0,18,54,80][i]}))}},R=c.module.exports;
 const points=await R.locate(names,trip);assert.deepEqual(Array.from(trip._routeStopIndices),[0,1,3]);
 assert.equal(points.length,3);const path=await R.route(points,null,null,trip),length=vm.runInContext('RailQuality',c).length(path);
 assert(length>75&&length<90);assert.equal(routingCalls,0);assert.equal(trip._routeSource,'本地铁路路网');
 // Geographic validation filters candidates, not station names. Keep a plausible
 // local namesake when both local and unrelated candidates are returned.
 const original=c.Services.json;c.Services.json=async url=>/^https?:/.test(url)?[...(await original(url)),{name:'松江',railway:'station',latitude:31.005,longitude:121.229}]:original(url);
 const second={...trip};await R.locate(names,second);assert.deepEqual(Array.from(second._routeStopIndices),[0,1,2,3]);assert(second._matchedStations[2].xy[1]<122);
 // No geographic decision based on absent or zero mileage.
 const unknown={...trip,timetable:{stops:names.map(station_name=>({station_name}))}};await R.locate(names,unknown);assert.equal(unknown._routeStopIndices.length,4);
 // A renamed, subsequently abandoned intermediate station is not a mandatory
 // waypoint on today's railway. This does not depend on a hardcoded alias.
 for(const state of ['disused','abandoned','razed','demolished']){
  c.Services.json=async url=>/^https?:/.test(url)?[{name:'松江北',old_name:'松江',[state+':railway']:'station',latitude:31.005,longitude:121.229}]:original(url);
  const retired={...trip};await R.locate(names,retired);assert.deepEqual(Array.from(retired._routeStopIndices),[0,1,3]);
 }
 // Explicit user coordinates and endpoints must never be silently discarded.
 const manual={...trip,overrides:{松江:[31.005,121.229]}};await R.locate(names,manual);assert.equal(manual._routeStopIndices.length,4);
 const endpoint={...trip,from:'松江',to:'上海南',timetable:{stops:[{mileage:0},{mileage:26}]}};assert.equal((await R.locate(['松江','上海南'],endpoint)).length,2);
 // Screenshot regression: an old endpoint must use the documented current
 // railway destination, never Japan's Matsue or the removed old tracks.
 for(const name of ['松江','松江北']){
  const t={mode:'rail',from:'杭州东',to:name,raw:{班次:'K112'},time:{label:'2020-08-18'},timetable:{stops:[{station_name:'杭州东',mileage:0},{station_name:'嘉兴',mileage:86},{station_name:'嘉善',mileage:104},{station_name:name,mileage:140}]}};
  const pts=await R.locate(['杭州东','嘉兴','嘉善',name],t),line=await R.route(pts,null,null,t);
  assert.equal(t.to,name);assert.equal(t._matchedStations.at(-1).name,'上海松江');
  assert(t._matchedStations.at(-1).replacement.source);assert.equal(t._routeSource,'本地铁路路网');assert.equal(routingCalls,0);
  assert(vm.runInContext('RailQuality',c).length(line)>120);assert(vm.runInContext('RailQuality',c).length(line)<160);
  console.log('K112 '+name+': '+vm.runInContext('RailQuality',c).length(line).toFixed(2)+' km; no external routing');
 }
 c.Services.json=async url=>/^https?:/.test(url)?[{name:'旧终点',railway:'station',latitude:35.464,longitude:133.064}]:original(url);
 await assert.rejects(()=>R.locate(['杭州东','旧终点'],{from:'杭州东',to:'旧终点',raw:{班次:'K112'},timetable:{stops:[{mileage:0},{mileage:140}]}}),/起终站坐标/);
 console.log('PASS: unrelated historical namesakes rejected; current cached rail succeeds without external routing; plausible candidates and missing mileage preserved');
}
run().catch(e=>{console.error(e);process.exitCode=1});
