importScripts('core.js?v=20261201-v12','via-router.js?v=20261201-v12');
const networks=new Map();
onmessage=({data})=>{try{if(data.elements){networks.clear();networks.set(data.key,data.elements)}const elements=networks.get(data.key);if(!elements)throw Error('路网尚未载入');const path=data.options.via?ViaRouter.route(elements,data.options.via,data.options):Core.route(elements,data.a,data.b,data.options);postMessage({id:data.id,path,nodeIds:path.nodeIds})}catch(e){postMessage({id:data.id,error:e.message})}};
