const CACHE='gym-companion-v5-0';
const ASSETS=['./','./index.html','./styles.css?v=5.0','./workouts.js?v=5.0','./core.js?v=5.0','./recovery.js?v=5.0','./body-model.js?v=5.0','./recovery-view.js?v=5.0','./training-window.js?v=5.0','./phone-reminders.js?v=5.0','./app.js?v=5.0','./manifest.json?v=5.0','./icons/gym-192.png','./icons/gym-512.png','./assets/training.avif','./assets/barlow-800.woff2'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(asset=>new Request(asset,{cache:asset==='./'||asset==='./index.html'?'reload':'force-cache'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith('gym-companion-')||k.startsWith('workout-companion-'))&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('push', event => {
  let message;
  try { message = event.data?.json(); } catch { return; }
  if (typeof message?.title !== 'string' || typeof message.body !== 'string') return;
  event.waitUntil(self.registration.showNotification(message.title, {
    body: message.body, tag: message.tag,
    icon: new URL('icons/gym-192.png', self.registration.scope).href
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL('./#today', self.registration.scope).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const app = windows.find(client => client.url.startsWith(self.registration.scope));
    if (app) { await app.navigate(url); await app.focus(); }
    else await self.clients.openWindow(url);
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin)return;
  const known=ASSETS.some(asset=>new URL(asset,self.registration.scope).href===url.href);
  if(!known&&request.mode!=='navigate')return;
  // Only the HTML needs an online update check. Versioned assets are immutable per release.
  event.respondWith((async()=>{
    if(known&&request.mode!=='navigate'){
      const asset=await caches.match(request);
      if(asset)return asset;
    }
    try {
      const response=await fetch(request,{cache:'no-cache'});
      if(response.ok||request.mode!=='navigate'||response.status<500)return response;
    } catch {}
    return (await caches.match(request))||(request.mode==='navigate'&&await caches.match('./index.html'))||Response.error();
  })());
});
