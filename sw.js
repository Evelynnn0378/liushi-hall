const version='17eff15ca279f9',prefix='liushi-hall-pages-',bucket=prefix+version;
const scope=self.registration.scope,core=["assets/hall-99416e3bd3c4.css", "assets/engine-32e68beff4a6.js", "assets/scene-f84670ed20dc.bin", "assets/landscape-day-032bf349b56b.bin", "assets/entry-court-day-d888c10d1b1d.bin", "assets/woodland-autumn-ac2e24009e8d.webp", "assets/sky-autumn-cloudy-1d5d132d84d7.webp", "assets/hall-map-d78a48770122.webp", "pictures/4d71d20b8f5602f6.webp", "manifest.webmanifest", "gallery.html", "index.html"],same=path=>new URL(path,scope).href;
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
    const request=url==='index.html'?same('assets/offline-shell-de9b3973b383.html'):key;
    const response=await fetch(new Request(request,{cache:'force-cache'}));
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
      try{await save(cache,u.href,await fetch(u.href,{cache:'force-cache'}))}catch{}
    });
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request,u=new URL(request.url);
  if(request.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(scope))return;
  const path=u.pathname.slice(new URL(scope).pathname.length);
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
    const response=await fetch(request);
    if(response.ok)event.waitUntil(save(cache,request,response.clone()));
    return response;
  })());
});
