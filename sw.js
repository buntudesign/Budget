const prefix='clair-'+self.registration.scope+'-',cacheName=prefix+'v14'
const files=['./','./index.html','./style.css','./icons.js','./engine.js','./app.js','./vault.js','./budget.enc','./manifest.webmanifest','./icon-192.png','./icon-512.png']
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files.map(path=>{
 const url=new URL(path,self.registration.scope)
 url.searchParams.set('mapVersion','14')
 return new Request(url,{cache:'reload'})
}))).then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||!event.request.url.startsWith(self.registration.scope))return
 if(event.request.url.startsWith(self.registration.scope+'lecture/')){
  event.respondWith(caches.open(cacheName).then(async cache=>{
   const hit=await cache.match(event.request)
   if(hit)return hit
   const response=await fetch(event.request)
   if(response.ok&&response.status===200)try{await cache.put(event.request,response.clone())}catch{}
   return response
  }))
  return
 }
 event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(event.request,{ignoreSearch:true}))||fetch(event.request)))
})
