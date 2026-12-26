const prefix='clair-'+self.registration.scope+'-',cacheName=prefix+'v10'
const files=['./','./index.html','./style.css','./icons.js','./engine.js','./app.js','./vault.js','./budget.enc','./manifest.webmanifest','./icon-192.png','./icon-512.png']
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files.map(path=>{
 const url=new URL(path,self.registration.scope)
 url.searchParams.set('mapVersion','10')
 return new Request(url,{cache:'reload'})
}))).then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||!event.request.url.startsWith(self.registration.scope))return
 event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(event.request,{ignoreSearch:true}))||fetch(event.request)))
})
