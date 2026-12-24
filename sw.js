const version='9e6e87ebc21fb6',prefix='liushi-hall-pages-',bucket=prefix+version;
const scope=self.registration.scope,core=["assets/engine-8b3e3c6e7998.js", "index.html"],same=path=>new URL(path,scope).href;
const isMirrored=path=>/^assets\/[^?]+\.(?:js|css|bin|webp|png)$/.test(path);
const mirrorRoot=scope==='https://evelynnn0378.github.io/liushi-hall/'
  ? 'https://gcore.jsdelivr.net/gh/Evelynnn0378/liushi-hall-web-assets@37fee8d8176ee0e88bb4186e6a3b5e287fff35df/' : null;
let mirrorRetryAt=0;
async function fetchAsset(request, path) {
  if (!mirrorRoot||!isMirrored(path)||Date.now()<mirrorRetryAt||request.headers.has('range')) return fetch(request);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),3000);
  try {
    const response=await fetch(new URL(path,mirrorRoot),{
      signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'
    });
    if (response.ok) {
      // Send a same-origin response to keep relative CSS URLs, WebGL images and cache keys intact.
      const type=response.headers.get('content-type')||'application/octet-stream';
      return new Response(response.body,{headers:{'Content-Type':type}});
    }
    response.body?.cancel().catch(()=>{});
    if (response.status>=500) mirrorRetryAt=Date.now()+15000;
  } catch {
    mirrorRetryAt=Date.now()+15000;
  } finally {
    clearTimeout(timer);
  }
  return fetch(request);
}

self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));

async function save(cache,key,response){
  if(response.ok)try{await cache.put(key,response)}catch{}
}
async function parallel(list,job,count=3){
  let i=0;
  await Promise.all(Array.from({length:Math.min(list.length,count)},async()=>{
    while(i<list.length)await job(list[i++]);
  }));
}
let preparing=null;
async function ensureOffline(){
  const cache=await caches.open(bucket);
  if(await cache.match(same('offline-ready')))return;
  const necessary=core.filter(url=>!['manifest.webmanifest','gallery.html'].includes(url));
  await parallel(necessary,async url=>{
    const key=same(url);
    if(await cache.match(key))return;
    const request=url==='index.html'?same('assets/offline-shell-47e28e6145de.html'):key;
    const response=await fetchAsset(new Request(request,{cache:'force-cache'}),url);
    if(!response.ok)throw Error('资源载入失败');
    await cache.put(key,response);
  });
  await cache.put(same('offline-ready'),new Response(version));
  const old=(await caches.keys()).filter(n=>n.startsWith(prefix)&&n!==bucket);
  await Promise.all(old.slice(0,-1).map(n=>caches.delete(n)));
}
self.addEventListener('message',event=>{
  if(event.data?.type!=='warm')return;
  event.waitUntil((async()=>{
    if(!preparing)preparing=ensureOffline().finally(()=>{preparing=null});
    try{await preparing}catch{return}
    const cache=await caches.open(bucket);
    const list=[...new Set(event.data.urls)].slice(0,80);
    await parallel(list,async raw=>{
      const u=new URL(raw,scope);
      if(!u.href.startsWith(same('assets/'))&&!u.href.startsWith(same('pictures/')))return;
      if(await cache.match(u.href))return;
      try{await save(cache,u.href,await fetchAsset(new Request(u.href,{cache:'force-cache'}),u.pathname.slice(new URL(scope).pathname.length)))}catch{}
    });
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request,u=new URL(request.url);
  if(request.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(scope))return;
  const path=u.pathname.slice(new URL(scope).pathname.length);
  if(request.mode==='navigate'&&path.startsWith('fps'))return;
  if(request.mode==='navigate'){
    const key=same(path==='gallery.html'?'gallery.html':'index.html');
    event.respondWith((async()=>{
      const cache=await caches.open(bucket),known=await cache.match(key)||await caches.match(key);
      const network=fetch(request).then(r=>{
        if(!r.ok)throw Error('离线');
        if(path==='gallery.html'||!known)event.waitUntil(save(cache,key,r.clone()));
        return r;
      });
      event.waitUntil(network.then(()=>{},()=>{}));
      if(!known)return network;
      return Promise.race([network.catch(()=>known),new Promise(resolve=>setTimeout(()=>resolve(known),1300))]);
    })());return;
  }
  if(!path.startsWith('assets/')&&!path.startsWith('pictures/')&&!['manifest.webmanifest','gallery.html'].includes(path))return;
  event.respondWith((async()=>{
    const cache=await caches.open(bucket),known=await cache.match(request)||await caches.match(request);
    if(known)return known;
    const response=await fetchAsset(request,path);
    if(response.ok)event.waitUntil(save(cache,request,response.clone()));
    return response;
  })());
});
