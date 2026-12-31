const scope=self.registration.scope;
const prefix='rail-atlas-shell-';
const shell=prefix+'3';
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==shell)await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||!req.url.startsWith(scope)||! /^(?:index\.html|app\.[a-f0-9]+\.bundle\.js|style\.css(?:\?v=27q1b)?|manifest\.webmanifest|icon-\d+\.png)?$/.test(req.url.slice(scope.length)))return;
 event.respondWith((async()=>{
  const cache=await caches.open(shell);
  try{
   const response=await fetch(req);
   if(response.ok)await cache.put(req,response.clone()).catch(()=>{});
   return response;
  }catch(error){return (await cache.match(req))||Promise.reject(error)}
 })());
});
