const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const root=__dirname+'/../dist/';
let retained=0,peak=0,workers=0;
class Worker {
 constructor(){workers++;this.c={importScripts(){},Core:{route:()=>[[0,0],[0,1]]},ViaRouter:{},postMessage:data=>queueMicrotask(()=>this.onmessage({data}))};vm.createContext(this.c);vm.runInContext(fs.readFileSync(root+'rail-worker.js','utf8'),this.c);this.size=0}
 postMessage(data){this.c.onmessage({data});retained-=this.size;this.size=vm.runInContext('networks.size',this.c);retained+=this.size;peak=Math.max(peak,retained)}
 terminate(){retained-=this.size;this.size=0;workers--}
}
const c={module:{exports:{}},Worker,URL,document:{baseURI:'https://example.test/'},navigator:{hardwareConcurrency:8,deviceMemory:8},setTimeout,clearTimeout};vm.createContext(c);vm.runInContext(fs.readFileSync(root+'local-router.js','utf8'),c);
(async()=>{
 const L=c.module.exports;
 for(let i=0;i<150;i++)await Promise.all([L.route([{id:i}],null,null),L.route([{id:i+1000}],null,null)]);
 assert(peak<=2,'300 distinct network jobs retain at most one network per worker');L.release();assert.equal(retained,0);assert.equal(workers,0);
 await L.route([],null,null);L.release();assert.equal(workers,0,'pool restarts after release');
 const regions=Array.from({length:12},(_,i)=>({file:'r'+i+'.json',bounds:[0,i*3,1,i*3+1]}));let downloads=0;
 const n={module:{exports:{}},Services:{json:async url=>{if(url.endsWith('index.json'))return{regions};downloads++;return{elements:[{type:'way',nodes:[downloads,downloads+1],tags:{railway:'rail'}}]}}},Map,Set};vm.createContext(n);
 vm.runInContext(fs.readFileSync(root+'rail-network-cache.js','utf8').replace('return{lookup,release}','return{lookup,release,stats:()=>[regions.size,combined.size]}'),n);
 const R=n.module.exports;for(let i=0;i<36;i++){assert(await R.lookup([[.5,(i%12)*3+.5]]));const [r,b]=R.stats();assert(r<=4&&b<=2)}R.release();assert.equal(R.stats().join(','),'0,0');
 console.log('PASS: 300 worker jobs bounded, pool released/restarted, 36 regional lookups bounded');
})().catch(e=>{console.error(e);process.exitCode=1});

