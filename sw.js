const version='a871e9cea89d37',prefix='liushi-hall-pages-',bucket=prefix+version;
const scope=self.registration.scope,core=["assets/hall-99416e3bd3c4.css", "assets/engine-596ea74bc00c.js", "assets/scene-f84670ed20dc.bin", "assets/landscape-day-032bf349b56b.bin", "assets/entry-court-day-d888c10d1b1d.bin", "assets/woodland-autumn-ac2e24009e8d.webp", "assets/sky-autumn-cloudy-1d5d132d84d7.webp", "assets/hall-map-d78a48770122.webp", "pictures/4d71d20b8f5602f6.webp", "manifest.webmanifest", "gallery.html", "index.html"],same=url=>new URL(url,scope).href;
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const c=await caches.open(bucket);
  // Warm from the HTTP cache built during the first visit. Store the shell last.
  for(const url of core){
    const key=same(url);
    const response=await fetch(new Request(url==='index.html'?same('assets/offline-shell-c3ff10c4bae8.html'):key,{cache:'force-cache'}));
    if(!response.ok)throw Error('资源未缓存 '+url);
    await c.put(key,response);
  }
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  const names=await caches.keys();await Promise.all(names.filter(n=>n.startsWith(prefix)&&n!==bucket).map(n=>caches.delete(n)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const req=e.request,u=new URL(req.url);
  if(req.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(scope))return;
  const path=u.pathname.slice(new URL(scope).pathname.length);
  if(req.mode==='navigate'){
    const key=same(path==='gallery.html'?'gallery.html':'index.html');
    e.respondWith((async()=>{
      const c=await caches.open(bucket);
      const attempt=fetch(req).then(async r=>{if(!r.ok)throw Error('offline');await c.put(key,r.clone());return r});
      e.waitUntil(attempt.catch(()=>{}));
      const known=await c.match(key);
      if(!known)return attempt;
      return Promise.race([attempt.catch(()=>known),new Promise(resolve=>setTimeout(()=>resolve(known),1400))]);
    })());return;
  }
  if(!path.startsWith('assets/')&&!path.startsWith('pictures/')&&!['manifest.webmanifest','gallery.html'].includes(path))return;
  e.respondWith((async()=>{
    const c=await caches.open(bucket),known=await c.match(req);if(known)return known;
    const r=await fetch(req);
    if(r.ok)await c.put(req,r.clone());return r;
  })());
});
self.addEventListener('message',e=>{
  if(e.data?.type!=='warm')return;
  e.waitUntil((async()=>{
    const c=await caches.open(bucket);
    for(const raw of e.data.urls.slice(0,90)){
      const u=new URL(raw,scope);if(u.origin!==location.origin||!u.href.startsWith(same('assets/'))||await c.match(u.href))continue;
      try{const r=await fetch(u.href,{cache:'force-cache'});if(r.ok)await c.put(u.href,r)}catch{}
    }
  })());
});
