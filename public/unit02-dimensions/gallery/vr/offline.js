// This worker is registered only on request and covers this VR directory.
const folder = new URL(self.registration.scope)
const prefix = 'lyhp02-vr-'
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(e.request.method!=='GET'||u.origin!==folder.origin||!u.pathname.startsWith(folder.pathname))return
 const path=u.pathname.slice(folder.pathname.length)
 if(e.request.mode==='navigate'&&(path===''||path==='index.html')){
  e.respondWith((async()=>{
   // Avoid the network round-trip only for a pinned edition and matching link.
   // All unversioned or unfamiliar URLs still check for the latest viewer.
   const edition = 'ef0ff8a9fd'
   const requested = u.searchParams.get('v')
   if (requested === edition || requested === '1222go') {
     try {
       const stored = await caches.match(new URL('index.html',folder).href,{cacheName:prefix+edition})
       if (stored) return stored
     } catch {}
   }
   try{const r=await fetch(e.request);if(r.ok)return r;throw Error()}catch{
    const names=await caches.keys()
    for(const n of names.reverse())if(n.startsWith(prefix)){
      const c=await caches.open(n),file=await c.match(new URL('index.html',folder).href)
      if(file)return file
    }
    return Response.error()
   }
  })());return
 }
 if(!/^(?:[a-z0-9-]+-s|floor-[a-z0-9]+)\.webp$/.test(path))return
 const ver=u.searchParams.get('v')
 if(!ver||!/^[0-9a-f]{10}$/.test(ver))return
 e.respondWith((async()=> (await caches.match(e.request,{cacheName:prefix+ver}).catch(()=>null))||fetch(e.request))())
})
