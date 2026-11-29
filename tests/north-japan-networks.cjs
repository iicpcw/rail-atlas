const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),Core=require('../dist/core.js');
const root=__dirname+'/../dist/';
async function run(names,kind,min,max,operator){let api=0;const c={module:{exports:{}},console,Core,Response,DecompressionStream,AbortController,setTimeout,clearTimeout,Services:{read:async()=>null,write:async()=>{},json:async url=>{if(/^https?:/.test(url)){api++;throw Error('External API forbidden')}return JSON.parse(fs.readFileSync(root+url))}},fetch:async url=>{assert(!/^https?:/.test(url));return new Response(fs.readFileSync(root+url))},RailProviders:{request:async()=>{api++;throw Error('External routing forbidden')}},TripCalendar:{kind:()=>kind}};vm.createContext(c);for(const f of ['stations','station-cache','via-router','local-router','rail-network-cache','rail-quality','rail-service'])vm.runInContext((process.env.DEBUG_RAIL?fs.readFileSync(root+f+'.js','utf8').replaceAll('catch(e){if(signal?.aborted)throw e}', 'catch(e){console.log(e.message);if(signal?.aborted)throw e}'):fs.readFileSync(root+f+'.js','utf8')),c);const trip={from:names[0],to:names.at(-1),raw:kind==='china'?{'班次':'G1'}:{'交通方式':'日本铁路'}},R=c.module.exports,start=performance.now(),points=await R.locate(names,trip),path=await R.route(points,null,null,trip),km=path.slice(1).reduce((sum,p,i)=>sum+Core.km(path[i],p),0);if(!trip._routeSource)console.log('Diagnostic',JSON.stringify(trip._matchedStations),'api',api,'km',km);assert.equal(trip._routeSource,'本地铁路路网');assert.equal(api,0);assert(km>min&&km<max,names.join('→')+' unexpected '+km);assert(!path.breaks?.length);if(operator)assert(trip._matchedStations.every(s=>operator.test(s.operator)),JSON.stringify(trip._matchedStations));console.log(names.join('→')+': '+km.toFixed(2)+' km, '+Math.round(performance.now()-start)+' ms, '+trip._matchedStations.map(s=>s.operator).join(' / '));}
(async()=>{
 await run(['北京南','天津'],'china',110,140);
 await run(['北京西','石家庄','太原南'],'china',480,580);
 await run(['北京北','张家口','呼和浩特东'],'china',430,530);
 await run(['新桥','上野'],'japan',5,9,/東日本/);
 await run(['恵比寿','新宿'],'japan',4,7,/東日本/);
 await run(['京成上野','成田空港'],'japan',55,85,/京成/);
 await run(['東京','仙台'],'japan',300,390);
 await run(['東京','名古屋','新大阪'],'japan',480,600);
 await run(['新大阪','広島'],'japan',300,380);
 await run(['銀座','浅草'],'japan',6,12,/東京地下鉄/);
 await run(['羽田空港第3ターミナル','モノレール浜松町'],'japan',12,22);
 console.log('PASS: North China and Honshu, cached station identities, real rail paths, zero external APIs');
})().catch(e=>{console.error(e);process.exitCode=1});
