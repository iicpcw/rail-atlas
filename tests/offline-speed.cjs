const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),Core=require('../dist/core.js');
const src=fs.readFileSync(__dirname+'/../dist/via-router.js','utf8');
function router(reference){const c={Core,module:{exports:{}}};vm.createContext(c);vm.runInContext(reference?src.replace(/const estimates=new Map\(\);const estimate=id=>\{.*?return estimates.get\(id\)\};/,'const estimate=id=>0;'):src,c);return c.module.exports}
const fast=router(false),reference=router(true),size=45,ways=[];
const point=id=>[30+Math.floor(id/size)*.02,120+(id%size)*.02];
for(let i=0;i<size*size;i++)for(const next of [i%size<size-1?i+1:-1,i+size<size*size?i+size:-1])if(next>=0)ways.push({type:'way',nodes:[i,next],geometry:[point(i),point(next)].map(([lat,lon])=>({lat,lon}))});
const length=segments=>segments.reduce((n,s)=>n+s.slice(1).reduce((a,p,i)=>a+Core.km(s[i],p),0),0);
for(const ids of [[0,2024],[50,1800,500],[2024,0,2024]]){const stops=ids.map(point),a=fast.route(ways,stops),b=reference.route(ways,stops);assert(Math.abs(length(a)-length(b))<1e-7,'A* must preserve the Dijkstra optimal route cost through all stops')}
const prepared=Core.prepare(ways);assert.equal(Core.prepare(ways),prepared);
assert.equal(Core.nearby(ways,point(50)),Core.nearby(ways,point(50)),'wider snap retry reuses spatial candidate query');
for(let i=0;i<300;i++)Core.nearby(ways,point(i));assert(prepared.nearCache.size<=128);
Core.route(ways,point(0),point(50));assert.equal(Core.prepare(ways),prepared,'per-leg repair and joint route share one graph');
const line=[{type:'way',nodes:[1,2,3],geometry:[{lat:0,lon:179.999},{lat:0,lon:180},{lat:0,lon:-179.999}]}];
assert(Core.nearby(line,[0,-179.999]).some(([id])=>id===1),'spatial query wraps the date line');
console.log('PASS: directed search matches Dijkstra, reversals preserved, shared repair graph, bounded spatial cache, date-line query');

assert(Core.nearby(line,[0,-179.999]).some(([id])=>id===2),'180-degree node retained');
