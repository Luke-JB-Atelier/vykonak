/* Generated release shell. Cached assets belong to one coherent application build. */
const BUILD = __BUILD__;
const CACHE_PREFIX = 'vykonak-kalkulator-';
const CACHE_NAME = `${CACHE_PREFIX}v${BUILD}`;
const ASSETS = __ASSETS__;
const scopeURL = new URL('./', self.location.href);
self.addEventListener('install', event => {
 event.waitUntil((async()=>{
  try{const cache=await caches.open(CACHE_NAME);await cache.addAll(ASSETS.map(path=>new Request(path,{cache:'reload'})));}
  catch(error){await caches.delete(CACHE_NAME);throw error;}
 })());
});
self.addEventListener('message',event=>{
 if(event.data?.type==='ACTIVATE_UPDATE')event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const names=(await caches.keys()).filter(name=>name.startsWith(CACHE_PREFIX));
  const previous=names.filter(name=>Number(name.slice(CACHE_PREFIX.length+1))<BUILD).sort((a,b)=>Number(b.slice(CACHE_PREFIX.length+1))-Number(a.slice(CACHE_PREFIX.length+1)))[0];
  await Promise.all(names.filter(name=>name!==CACHE_NAME&&name!==previous).map(name=>caches.delete(name)));
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==scopeURL.origin||!url.pathname.startsWith(scopeURL.pathname))return;
 if(request.mode==='navigate'){
  event.respondWith((async()=>{
   const cache=await caches.open(CACHE_NAME);
   return await cache.match(new URL('index.html',scopeURL).href)||fetch(request);
  })());return;
 }
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE_NAME),current=await cache.match(request);
  if(current)return current;
  const previous=await caches.match(request);if(previous)return previous;
  return fetch(request);
 })());
});
