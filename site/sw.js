// Keeps the app's own files on the phone so it opens fast and survives a weak connection. Never stores student data or answers.
const V='pl-__BUILD__';
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(__FILES__)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||/^\/(api|_blob)\//.test(u.pathname))return;
 if(u.pathname.startsWith('/vendor/')||u.pathname.startsWith('/fonts/'))e.respondWith(caches.open(V).then(async c=>await c.match(e.request)||fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r})));
 else e.respondWith(fetch(e.request).then(r=>{if(r.ok){const k=r.clone();caches.open(V).then(c=>c.put(e.request,k))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('/'):Response.error()))))});
