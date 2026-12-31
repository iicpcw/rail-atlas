const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),Core=require('../dist/core.js');
const root=__dirname+'/../dist/',saved=new Map();
const c={module:{exports:{}},Core,URLSearchParams,Response,DecompressionStream,AbortController,setTimeout,clearTimeout,localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},Services:{read:async()=>null,write:async()=>{},json:async url=>{assert(!/^https?:/.test(url),'No external APIs');return JSON.parse(fs.readFileSync(root+url))}},fetch:async url=>new Response(fs.readFileSync(root+url)),RailProviders:{request:async()=>{throw Error('Remote routing forbidden')}}};
vm.createContext(c);for(const f of ['stations','station-cache','via-router','local-router','rail-network-cache','rail-quality','rail-service','train-routes'])vm.runInContext(fs.readFileSync(root+f+'.js','utf8'),c);
const T=c.module.exports,R=vm.runInContext('RailService',c),Q=vm.runInContext('RailQuality',c);
const trip=(from='潮汕',day='2026-12-06',train='D932')=>({mode:'rail',from,to:'杭州东',via:'',raw:{班次:train},time:{label:day}});
(async()=>{
 for(const from of ['潮汕','深圳北']){const t=trip(from),names=T.apply(t,from==='深圳北'?['深圳北','潮汕','杭州东']:['潮汕','杭州东']);assert(names.includes('宁波'));assert(!t.timetable,'business timetable not fabricated');const points=await R.locate(names,t),path=await R.route(points,null,null,t);assert.equal(t._routeSource,'本地铁路路网');for(const p of points)assert(Q.nearest(path,p).distance<1);console.log(from+'→杭州东 via coastal checkpoints: '+Q.length(path).toFixed(2)+' km');}
 for(const t of [trip('潮汕','2026-06-01'),trip('潮汕','2026-10-01','D930')])assert.deepEqual(T.apply(t,['潮汕','杭州东']),['潮汕','杭州东']);
 for(const day of ['2026-12-03','2026-12-06','2026-12-27'])assert(T.apply(trip('潮汕',day),['潮汕','杭州东']).includes('宁波'));
 assert.deepEqual(T.apply(trip('潮汕','2026-12-28'),['潮汕','杭州东']),['潮汕','杭州东']);
 const reversed={...trip(),from:'杭州东',to:'潮汕'};assert.deepEqual(T.apply(reversed,['杭州东','潮汕']),['杭州东','潮汕']);
 const business=trip();business.timetable={stops:[{station_name:'潮汕',mileage:0},{station_name:'杭州东',mileage:1200}],names:['潮汕','杭州东']};const before=JSON.stringify(business.timetable);T.apply(business,business.timetable.names);assert.equal(JSON.stringify(business.timetable),before);
 const rule={train:'G999',from:'A',to:'B',start:'2026-01-01',end:'2026-12-31',via:['X','Y']};T.save(rule);const generic={mode:'rail',raw:{班次:'G999'},from:'A',to:'B',time:{label:'2026-05-01'}};assert.equal(T.apply(generic,['A','B']).join(','),'A,X,Y,B');assert(T.fingerprint(generic));T.save({...rule,via:['Z']});assert.equal(T.apply(generic,['A','B']).join(','),'A,Z,B');assert.throws(()=>T.apply(generic,['A','C','B']),/缺少营业/);T.clearCustom();assert.equal(T.apply(generic,['A','B']).join(','),'A,B');assert.equal(T.fingerprint(generic),'');
 console.log('PASS: generic dated/directional persisted routing, preserved commercial stops, cache fingerprint, no arbitrary expiry, no pre-effective overrides');
})().catch(e=>{console.error(e);process.exitCode=1});
