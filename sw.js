/* If I Could Die I Would: offline service worker. Cache-first for the whole shell. */
const VERSION="1";
const CACHE="iicdiw-v"+VERSION;
const SHELL=["./","index.html","app.css?v=1","app.js?v=1","engine.js?v=1","avatar.js?v=1","data.js?v=1","manifest.webmanifest","version.json",
"slimesplash/splash.js?v=1","slimesplash/splash.css?v=1","slimesplash/logo3-neon-chosen-v1.jpg","slimesplash/logo-sound-3-neon-glow.mp3",
"icons/icon-192.png","icons/icon-512.png","icons/maskable-512.png"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)));});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("iicdiw-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("message",e=>{if(e.data==="skipWaiting")self.skipWaiting();});
self.addEventListener("fetch",e=>{
 const req=e.request;if(req.method!=="GET")return;
 const url=new URL(req.url);if(url.origin!==location.origin)return;
 e.respondWith(caches.match(req,{ignoreSearch:false}).then(hit=>hit||caches.match(req,{ignoreSearch:true})).then(hit=>{
  if(hit)return hit;
  return fetch(req).catch(()=>req.mode==="navigate"?caches.match("index.html"):Response.error());
 }));
});

