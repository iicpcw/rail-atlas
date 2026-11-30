const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),Core=require('../dist/core.js');
const load=file=>{let calls=0;const c={module:{exports:{}},Core:{...Core,km:(...a)=>{calls++;return Core.km(...a)}}};vm.createContext(c);vm.runInContext(fs.readFileSync(file,'utf8'),c);return{route:c.module.exports.route,calls:()=>calls}};
const geometry=Array.from({length:30000},(_,i)=>({lat:30+i*.0001,lon:120}));
const net=[{type:'way',nodes:geometry.map((_,i)=>i),geometry},{type:'way',nodes:[40000,40001],geometry:[{lat:30.01,lon:120.001},{lat:30.0101,lon:120.001}]}];
const points=[[30,120],[30.01,120]];
const router=load(__dirname+'/../dist/via-router.js');
const start=performance.now(),first=router.route(net,points),cold=performance.now()-start,calls=router.calls();
const again=performance.now(),second=router.route(net,points),warm=performance.now()-again;
assert.deepEqual(second,first);assert(router.calls()-calls<2000,'warm lookup must not recompute 29999 graph edge distances');
assert(first[0].every(p=>p[1]===120),'disconnected nearby track must not be used');
console.log(`PASS: prepared topology reused; disconnected station candidates skipped; cold ${cold.toFixed(1)} ms, warm ${warm.toFixed(1)} ms`);
if(process.env.ROUTER_BASELINE){const old=load(process.env.ROUTER_BASELINE);const t=performance.now(),baseline=old.route(net,points),elapsed=performance.now()-t;assert.equal(JSON.stringify(baseline),JSON.stringify(first));console.log(`Baseline ${elapsed.toFixed(1)} ms; identical geometry`)}
