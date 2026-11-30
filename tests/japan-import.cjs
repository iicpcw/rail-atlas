const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),Core=require('../dist/core.js');
const TripData=require('../dist/trips.js');
const root=__dirname+'/../dist/';
async function run(names,kind,min,max,operator){let api=0;const c={module:{exports:{}},console,Core,Response,DecompressionStream,AbortController,setTimeout,clearTimeout,Services:{read:async()=>null,write:async()=>{},json:async url=>{if(/^https?:/.test(url)){api++;throw Error('External API forbidden')}return JSON.parse(fs.readFileSync(root+url))}},fetch:async url=>{assert(!/^https?:/.test(url));return new Response(fs.readFileSync(root+url))},RailProviders:{request:async()=>{api++;throw Error('External routing forbidden')}},TripCalendar:{kind:()=>kind}};vm.createContext(c);Object.assign(c,{TripData});for(const f of ['station-country','calendar','stations','station-cache','via-router','local-router','rail-network-cache','rail-quality','rail-service'])vm.runInContext((process.env.DEBUG_RAIL?fs.readFileSync(root+f+'.js','utf8').replaceAll('catch(e){if(signal?.aborted)throw e}', 'catch(e){console.log(e.message);if(signal?.aborted)throw e}'):fs.readFileSync(root+f+'.js','utf8')),c);const trip={from:names[0],to:names.at(-1),raw:{'日期':'2024-08-14'},mode:'rail',sheet:'2024',time:TripData.date({'日期':'2024-08-14'},'2024')},R=c.module.exports;assert.equal(vm.runInContext('TripCalendar.kind',c)(trip),'japan');assert.equal(vm.runInContext('TripCalendar.validate',c)(trip).length,0);const start=performance.now(),points=await R.locate(names,trip),path=await R.route(points,null,null,trip),km=path.slice(1).reduce((sum,p,i)=>sum+Core.km(path[i],p),0);if(!trip._routeSource)console.log('Diagnostic',JSON.stringify(trip._matchedStations),'api',api,'km',km);assert.equal(trip._routeSource,'本地铁路路网');assert.equal(api,0);assert(km>min&&km<max,names.join('→')+' unexpected '+km);assert(!path.breaks?.length);if(operator)assert(trip._matchedStations.every(s=>operator.test(s.operator)),JSON.stringify(trip._matchedStations));console.log(names.join('→')+': '+km.toFixed(2)+' km, '+Math.round(performance.now()-start)+' ms, '+trip._matchedStations.map(s=>s.operator).join(' / '));}
(async()=>{
 const c={module:{exports:{}},TripData};vm.createContext(c);for(const name of ['station-country','stations','calendar'])vm.runInContext(fs.readFileSync(root+name+'.js','utf8'),c);
 const calendar=c.module.exports,cn={mode:'rail',from:'金山',to:'上海南',raw:{日期:'2024-08-14'},sheet:'2024',time:TripData.date({日期:'2024-08-14'},'2024')};
 assert.equal(calendar.kind(cn),'china');assert(calendar.validate(cn).some(e=>e.includes('车次')));
 assert(calendar.validate({...cn,from:'米原',to:'大垣',time:{day:null}}).some(e=>e.includes('日期')));

 await run(['金山','中部国際空港'],'japan',30,55);
 await run(['中部国際空港','金山'],'japan',30,55);
 await run(['近江塩津','米原'],'japan',25,45);
 await run(['米原','大垣'],'japan',32,40);
 await run(['出町柳','八瀬比叡山口'],'japan',4,8,/叡山/);
 await run(['八瀬比叡山口','出町柳'],'japan',4,8,/叡山/);
 await run(['四条河原町','大宮'],'japan',1,4);
 await run(['米原','近江八幡'],'japan',25,35);
 console.log('PASS: screenshot journeys automatically classified and routed using cached Japanese railway data');
})().catch(e=>{console.error(e);process.exitCode=1});
