const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),Core=require('../dist/core.js');
const c={Core,module:{exports:{}}};vm.createContext(c);vm.runInContext(fs.readFileSync(__dirname+'/../dist/via-router.js','utf8'),c);const V=c.module.exports;
const way=(id,nodes,coords)=>({type:'way',id,nodes,geometry:coords.map(([lat,lon])=>({lat,lon})),tags:{railway:'rail'}});
const a=[30,120],b=[30,120.02],d=[30,120.04],e=[30.02,120.02];
const network=[way(1,[1,2,3],[a,b,d]),way(2,[2,4],[b,e])];
const segments=V.route(network,[a,d,e]);assert.deepEqual(JSON.parse(JSON.stringify(segments)),[[a,b,d],[d,b,e]],'preserve genuine reversal on actual nodes');
const crossing=[way(1,[1,2],[a,d]),way(2,[3,4],[[29.98,120.02],e])];assert.throws(()=>V.route(crossing,[a,e]),/不连通/,'geometric crossing is not a junction');
const parallel=[way(10,[10,11],[[30.001,120],[30.001,120.02]]),way(20,[20,21],[[30,120],[30,120.02]])];parallel[0].tags.operator='Chosen Railway';parallel[1].tags.operator='Other Railway';
const preferred=V.route(parallel,[a,b],{operators:['Chosen Railway','Chosen Railway']});assert.equal(preferred[0][0][0],30.001,'known station operator beats a nearer unrelated railway');
let posted=0,instances=0;
class Worker{constructor(){instances++}postMessage(m){posted++;setTimeout(()=>this.onmessage({data:{id:m.id,path:[a,b],nodeIds:[1,2]}}),0)}terminate(){}}
Object.assign(c,{Worker,URL,document:{baseURI:'https://example.test/app/'},setTimeout,clearTimeout,AbortController});vm.runInContext(fs.readFileSync(__dirname+'/../dist/local-router.js','utf8'),c);
(async()=>{const L=c.module.exports;await L.route(network,a,b);await L.route(network,a,b);assert.equal(posted,2);assert.equal(instances,1);const control=new AbortController();control.abort();await assert.rejects(()=>L.route(network,a,b,{},control.signal),/停止/);console.log('PASS: joint stop routing, real reversal, disconnected crossing, worker reuse and cancellation')})().catch(e=>{console.error(e);process.exitCode=1});
