const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),Core=require('../dist/core.js');
const root=__dirname+'/../dist/';
async function main(){
 const s={module:{exports:{}},AbortController,URL,URLSearchParams,setTimeout,clearTimeout};vm.createContext(s);vm.runInContext(fs.readFileSync(root+'services.js','utf8'),s);const S=s.module.exports;
 for(let i=0;i<300;i++)await S.write('small:'+i,{i});assert.equal(await S.read('small:0'),undefined);assert.equal((await S.read('small:299')).i,299);
 for(let i=0;i<20;i++)await S.write('rail-network:'+i,{elements:[{id:i}]});assert.equal(await S.read('rail-network:0'),undefined);assert.equal((await S.read('rail-network:19')).elements[0].id,19);S.release();assert.equal(await S.read('small:299'),undefined);
 // With persistent storage available, network objects must not be retained
 // by the generic memory cache, and releasing RAM must not delete offline data.
 const disk=new Map();let reads=0;const database={transaction:()=>({objectStore:()=>({put:(v,k)=>disk.set(k,v),get:k=>{reads++;const r={};queueMicrotask(()=>{r.result=disk.get(k);r.onsuccess()});return r}})})};
 const persistent={...s,module:{exports:{}},indexedDB:{open:()=>{const r={};queueMicrotask(()=>{r.result=database;r.onsuccess()});return r}}};vm.createContext(persistent);vm.runInContext(fs.readFileSync(root+'services.js','utf8'),persistent);const P=persistent.module.exports;
 await P.write('rail-network:region',{elements:[1,2,3]});await P.read('rail-network:region');await P.read('rail-network:region');assert.equal(reads,2);P.release();assert.equal((await P.read('rail-network:region')).elements.length,3);
 let solves=0;const a=[30,120],m=[30,120.05],b=[30,120.1],c={module:{exports:{}},Core,setTimeout,Services:{read:async()=>null,write:async()=>{}},StationMatch:{context:()=>({label:'国铁'})},RailNetworkCache:{lookup:async()=>[]},LocalRouter:{route:async()=>{solves++;await new Promise(r=>setTimeout(r,1));return [[a,m,b]]}}};vm.createContext(c);for(const f of ['rail-quality','rail-service'])vm.runInContext(fs.readFileSync(root+f+'.js','utf8'),c);const R=c.module.exports,start=performance.now();
 const result=await Promise.all(Array.from({length:1445},()=>R.route([a,b],null,null,{})));assert.equal(solves,1);assert(result.every(p=>p===result[0]));console.log('1445 equivalent requests: '+solves+' solve, '+Math.round(performance.now()-start)+' ms (synthetic computation only)');
 await R.route([a,b],null,null,{_forceRegenerate:true});assert.equal(solves,2);
 await R.route([a,b],null,null,{timetable:{stops:[{mileage:0},{mileage:10}]}});assert.equal(solves,3,'different mileage constraints cannot reuse');R.release();await R.route([a,b],null,null,{});assert.equal(solves,4);
 const d={Core,TripData:require('../dist/trips.js')};vm.createContext(d);vm.runInContext('let trips=[];'+fs.readFileSync(root+'cards.js','utf8'),d);
 d.path=[a,m,b];assert.equal(vm.runInContext('geometryFor(path)',d),vm.runInContext('geometryFor(path)',d));
 d.data={type:'FeatureCollection',features:Array.from({length:1445},(_,id)=>({type:'Feature',geometry:Core.geoJSONPath([a,m,b]),properties:{id,mode:id<1404?'rail':'air',clickable:id>=1404}}))};
 assert.equal(vm.runInContext('compactDisplay(data).features.length',d),42);assert.equal(d.data.features.length,1445,'source/export records preserved');d.data.features[0].properties.clickable=true;assert.equal(vm.runInContext('compactDisplay(data).features.length',d),43,'clickable individual journeys preserved');
 console.log('PASS: bounded fallback memory, batch release, concurrent geometry reuse, force/constraint isolation, duplicate display reduction without losing records');
}
main().catch(e=>{console.error(e);process.exitCode=1});
