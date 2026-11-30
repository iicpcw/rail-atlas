const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),Core=require('../dist/core.js');
const a=[30,120],b=[30,120.1],mid=[30,120.05];
function context(request){const c={Core,module:{exports:{}},StationMatch:{context:()=>({label:'国铁'})},Services:{read:async()=>null,write:async()=>{}},RailProviders:{request}};vm.createContext(c);for(const f of ['rail-quality','rail-service'])vm.runInContext(fs.readFileSync(__dirname+'/../dist/'+f+'.js','utf8'),c);return c}
const feature=p=>({data:{features:[{geometry:{type:'LineString',coordinates:p.map(q=>[q[1],q[0]])},properties:{messages:[['WayTags'],['railway=rail']]}}]}});
(async()=>{
 let calls=0;const c=context(async()=>{calls++;throw Error('铁路寻路服务暂不可用：timeout')});
 await assert.rejects(c.module.exports.route([a,b],null,null,{}),/自动修复未成功/);assert.equal(calls,1,'unavailable provider pair must not be retried with eight offsets');
 const timeouts=[],queries=[];const d=context(async(p,m,s,o)=>{timeouts.push(o.timeout);queries.push(JSON.stringify(p));return feature(timeouts.length===1?[a,[31,120],[31,120.1],b]:[b,mid,a])});
 const path=await d.module.exports.route([a,b],null,null,{timetable:{stops:[{mileage:0},{mileage:10}]}});
 assert.deepEqual(timeouts,[20000,12000]);assert.equal(new Set(queries).size,queries.length);assert.equal(path.length,3);
 console.log('PASS: repair deadlines, no duplicate directions, unavailable providers skip remote offset retries');
})().catch(e=>{console.error(e);process.exitCode=1});
