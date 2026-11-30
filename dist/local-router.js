const LocalRouter=(()=>{
 const slots=[],queue=[],networks=new WeakMap();let next=0,networkId=0;
 const limit=typeof navigator!=='undefined'&&(navigator.hardwareConcurrency<=4||navigator.deviceMemory<=4)?1:2;
 function finish(slot,error,data){const job=slot.job;if(!job)return;slot.job=null;job.cleanup();if(error)job.reject(error);else{data.path.nodeIds=data.nodeIds;job.resolve(data.path)}pump()}
 function pump(){while(queue.length){let slot=slots.find(s=>!s.job&&s.loaded.has(queue[0].key))||slots.find(s=>!s.job);if(!slot){if(slots.length>=limit)return;slot={worker:null,job:null,loaded:new Set()};slots.push(slot)}const job=queue.shift();if(job.signal?.aborted){job.cleanup();job.reject(Error('已停止'));continue}slot.job=job;job.slot=slot;
  if(!slot.worker){slot.worker=new Worker(new URL('rail-worker.js?v=20261130-speed',document.baseURI));slot.worker.onmessage=({data})=>{if(slot.job?.id===data.id)finish(slot,data.error?Error(data.error):null,data)};slot.worker.onerror=()=>{slot.worker?.terminate();slot.worker=null;slot.loaded.clear();finish(slot,Error('本地寻路线程异常'))}}
  job.timer=setTimeout(()=>{slot.worker?.terminate();slot.worker=null;slot.loaded.clear();finish(slot,Error('本地路网计算超时'))},30000);
  const elements=slot.loaded.has(job.key)?undefined:job.network;slot.loaded.clear();slot.loaded.add(job.key);try{slot.worker.postMessage({id:job.id,key:job.key,elements,a:job.a,b:job.b,options:job.options})}catch(e){slot.worker?.terminate();slot.worker=null;slot.loaded.clear();finish(slot,e)}
 }}
 async function route(network,a,b,options={},signal){if(signal?.aborted)throw Error('已停止');if(typeof Worker==='undefined')return options.via?ViaRouter.route(network,options.via,options):Core.route(network,a,b,options);let key=networks.get(network);if(!key){key=++networkId;networks.set(network,key)}
  return new Promise((resolve,reject)=>{const job={id:++next,key,network,a,b,options,signal,resolve,reject,timer:null,slot:null};const abort=()=>{if(job.slot?.job===job){const s=job.slot;s.worker?.terminate();s.worker=null;s.loaded.clear();finish(s,Error('已停止'))}else{const i=queue.indexOf(job);if(i>=0){queue.splice(i,1);job.cleanup();reject(Error('已停止'))}}};job.cleanup=()=>{clearTimeout(job.timer);signal?.removeEventListener('abort',abort)};signal?.addEventListener('abort',abort,{once:true});queue.push(job);pump()});
 }
 function release(){if(queue.length||slots.some(s=>s.job))return;for(const s of slots){s.worker?.terminate();s.worker=null;s.loaded.clear()}}
 return{route,release};
})();
if(typeof module!=='undefined')module.exports=LocalRouter;
