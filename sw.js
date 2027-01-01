/* Anodos service worker: the app opens without a connection, and is always the newest one when there is a connection */
const V='14-f24618e6',APP='anodos-app-'+V,ART='anodos-art-1',LATE=3000;
const CORE=['app.html','index.html','privacy.html','manifest.webmanifest','claude.js','icon.png','icon-192.png','lang/es.json?14','lang/ms.json?14','lang/zh-Hans.json?14','lang/zh-Hant.json?14'];
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const c=await caches.open(APP);
  await c.add(new Request('app.html',{cache:'reload'}));           // without this one there is no app, so it must work
  await Promise.allSettled(CORE.slice(1).map(u=>c.add(new Request(u,{cache:'reload'}))));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith('anodos-')&&k!==APP&&k!==ART)await caches.delete(k);
  await self.clients.claim();
})()));
const keep=async(name,req,res)=>{if(res.ok&&res.status===200&&res.type==='basic'){const c=await caches.open(name);await c.put(req,res.clone())}return res};
/* pictures never change under the same name: once is enough */
const fromCache=async(name,req)=>(await (await caches.open(name)).match(req))||keep(name,req,await fetch(req));
/* the app itself: the network first, the copy when the network is slow or gone */
const fresh=async req=>{
  const c=await caches.open(APP),url=new URL(req.url),key=url.origin+url.pathname.replace(/\/$/,'/index.html');
  const net=fetch(req.url,{cache:'no-cache',credentials:'same-origin'}).then(r=>keep(APP,key,r)),old=await c.match(key);
  if(!old)return net;
  net.catch(()=>{});
  return Promise.race([net.then(r=>r.ok?r:old,()=>old),new Promise(ok=>setTimeout(()=>ok(old),LATE))]);
};
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin||r.headers.has('range')||!r.url.startsWith(self.registration.scope))return;
  const p=u.pathname.slice(new URL(self.registration.scope).pathname.length);
  if(p.startsWith('art/'))return e.respondWith(fromCache(ART,r));
  if(p.startsWith('lang/'))return e.respondWith(fromCache(APP,r));
  if(r.mode==='navigate'&&/^(|app\.html|index\.html|privacy\.html)$/.test(p)||/^(manifest\.webmanifest|claude\.js|icon(-\w+)?\.png)$/.test(p))e.respondWith(fresh(r));
});
