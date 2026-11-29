const LocalRouter=(()=>{
 let worker,next=0;const jobs=new Map(),networks=new WeakMap();let networkId=0;
 function reset(error){worker?.terminate();worker=null;for(const j of jobs.values()){j.cleanup();j.reject(error)}jobs.clear()}
 async function route(network,a,b,options={},signal){
  if(signal?.aborted)throw Error('已停止');
  if(typeof Worker==='undefined')return options.via?ViaRouter.route(network,options.via,options):Core.route(network,a,b,options);
  if(!worker){worker=new Worker(new URL('rail-worker.js?v=20261129-north-honshu',document.baseURI));worker.onerror=()=>reset(Error('本地寻路线程异常'));worker.onmessage=({data})=>{const j=jobs.get(data.id);if(!j)return;jobs.delete(data.id);j.cleanup();if(data.error)j.reject(Error(data.error));else{data.path.nodeIds=data.nodeIds;j.resolve(data.path)}}}
  let key=networks.get(network);if(!key){key=++networkId;networks.set(network,key)}
  // A fresh worker needs its graph again; network identity remains stable across legs.
  if(!worker.loaded)worker.loaded=new Set();const elements=worker.loaded.has(key)?undefined:network;worker.loaded.add(key);
  return new Promise((resolve,reject)=>{const id=++next,abort=()=>reset(Error('已停止')),timer=setTimeout(()=>reset(Error('本地路网计算超时')),30000),cleanup=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort)};jobs.set(id,{resolve,reject,cleanup});signal?.addEventListener('abort',abort,{once:true});worker.postMessage({id,key,elements,a,b,options})});
 }
 return{route};
})();
if(typeof module!=='undefined')module.exports=LocalRouter;
