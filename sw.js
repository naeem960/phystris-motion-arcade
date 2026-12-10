const name='phystris-shell-v1';
const shell=['./','./index.html','./style.css','./manifest.webmanifest','./icon.svg',
  ...['app','camera','engine','gestures','render','storage','audio','online'].map(id=>'./src/'+id+'.mjs')];
self.addEventListener('install',event=>event.waitUntil(caches.open(name).then(cache=>cache.addAll(shell))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith('phystris-shell-') && key!==name) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET') return;
  const local=url.origin===self.location.origin && shell.some(path=>new URL(path,self.registration.scope).href===url.href);
  const pose=url.href.startsWith('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/') ||
    url.href.startsWith('https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/');
  if(request.mode==='navigate' && url.origin===self.location.origin){
    event.respondWith(fetch(request).catch(()=>caches.match('./index.html')));return;
  }
  if(local || pose) event.respondWith((async()=>{
    const cache=await caches.open(name);
    const saved=await cache.match(request);
    if(saved) return saved;
    const response=await fetch(request);
    if(response.ok || response.type==='opaque') await cache.put(request,response.clone()).catch(()=>{});
    return response;
  })());
});
