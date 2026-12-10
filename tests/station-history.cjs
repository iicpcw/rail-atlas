const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),Core=require('../dist/core.js');
const root=__dirname+'/../dist/';let calls=0;
const c={module:{exports:{}},Core,URLSearchParams,Response,DecompressionStream,AbortController,setTimeout,clearTimeout,Services:{read:async()=>null,write:async()=>{},json:async u=>{assert(!/^https?:/.test(u),'No external station services');return JSON.parse(fs.readFileSync(root+u))}},fetch:async u=>new Response(fs.readFileSync(root+u)),RailProviders:{request:async()=>{calls++;throw Error('No remote routing')}}};vm.createContext(c);for(const f of ['stations','station-history','station-cache','via-router','local-router','rail-network-cache','rail-quality','rail-service'])vm.runInContext(fs.readFileSync(root+f+'.js','utf8'),c);const H=vm.runInContext('StationHistory',c),R=vm.runInContext('RailService',c),Q=vm.runInContext('RailQuality',c);
(async()=>{
 for(const [from,to,country,carrier] of [['弋江','合肥南','CN','中国铁路'],['合肥南','弋江','CN','中国铁路'],['羽田空港国際線ビル','浜松町','JP','東京モノレール'],['浜松町','羽田空港国際線ビル','JP','東京モノレール']]){
  await H.prime([from,to],country,'2019-06-01');const t={from,to,raw:{承运:carrier},time:{label:'2019-06-01'}};
  // Country follows the imported journey; equivalent to TripCalendar in production.
  c.TripCalendar={kind:()=>country==='JP'?'japan':'china'};
  const points=await R.locate([from,to],t),path=await R.route(points,null,null,t);assert(path.length>2);assert.equal(calls,0);console.log(from+' -> '+to+': '+Q.length(path).toFixed(2)+' km');
 }
 const rec=(name,id,lat,lon,extra={})=>({name,osm_id:id,country:'CN',latitude:lat,longitude:lon,railway:'station',...extra});
 H.install({schema:1,revision:'test',records:[rec('旧站','old',30,120,{railway:undefined,'disused:railway':'station',wikidata:'Q1'}),rec('迁址站','new',30.02,120,{wikidata:'Q1'}),rec('异地同名','foreign',40,125,{old_name:'旧站',wikidata:'Q2'}),rec('更名站','renamed',30,120,{old_name:'旧名',wikidata:'Q3'}),rec('复用名称','reused',31,121,{'old_name:2010-2015':'年代旧名'}),rec('旧名','japan',35,139,{country:'JP'})],replacements:[]});
 const moved=await H.lookup('旧站','CN','2020-01-01',null,true);assert(moved.some(x=>x.name==='迁址站'&&x.replacement.kind==='relocation'));assert(moved.every(x=>x.tags.country==='CN'));assert.equal((await H.lookup('旧名','CN','2020-01-01',null,true))[0].name,'更名站');assert.equal((await H.lookup('年代旧名','CN','2020-01-01',null,true)).length,0);assert.equal((await H.lookup('年代旧名','CN','2014-01-01',null,true)).length,1);
 // An abandoned endpoint is moved onto a REAL nearby connected railway, not a
 // fabricated edge to its original location. Healthy endpoints stay fixed.
 const net=[{type:'way',tags:{railway:'rail'},nodes:[1,2,3],geometry:[{lat:30,lon:120},{lat:30,lon:120.05},{lat:30,lon:120.1}]}],points=[[30.018,120],[30,120.1]],matched=[{historicalEndpoint:true},{}];const choices=H.repairs(net,points,matched);assert(choices.length&&choices.length<=9);assert.deepEqual(Array.from(choices[0][1]),points[1]);assert(Core.km(points[0],choices[0][0])<3);assert.equal(H.repairs(net,points,[{},{}]).length,0);assert.equal(H.repairs(net,[[31,120],points[1]],matched).length,0);

 const N=vm.runInContext('RailNetworkCache',c),oldLookup=N.lookup;N.lookup=async()=>net;
 const repaired={from:'旧站',to:'现站',raw:{承运:'中国铁路'},_railMainline:true,_matchedStations:matched};
 const line=await R.route(points,null,null,repaired);assert.equal(repaired._routeSource,'本地铁路路网 · 旧站邻近轨道修复');assert(line.every(p=>p[0]===30));assert.equal(calls,0);N.lookup=oldLookup;
 console.log('PASS: both endpoints, China/Japan renames, stable-identity relocation, dated aliases, bounded real-track recovery, zero remote calls');
})().catch(e=>{console.error(e);process.exitCode=1});
