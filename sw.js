/* If I Could Die I Would: offline service worker. Cache-first for the whole shell. */
const VERSION="2";
const CACHE="iicdiw-v"+VERSION;
const SHELL=["./", "index.html", "app.css?v=2", "app.js?v=2", "engine.js?v=2", "avatar.js?v=2", "data.js?v=2", "scene3d.js?v=2", "manifest.webmanifest", "version.json", "slimesplash/splash.js?v=1", "slimesplash/splash.css?v=1", "slimesplash/logo3-neon-chosen-v1.jpg", "slimesplash/logo-sound-3-neon-glow.mp3", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "vendor/three/three.module.min.js","fonts/Cinzel-VariableFont_wght.ttf","fonts/AtkinsonHyperlegible-Bold.ttf","fonts/AtkinsonHyperlegible-Regular.ttf", "vendor/three/addons/utils/BufferGeometryUtils.js", "vendor/three/addons/shaders/BokehShader.js", "vendor/three/addons/shaders/CopyShader.js", "vendor/three/addons/shaders/GTAOShader.js", "vendor/three/addons/shaders/LuminosityHighPassShader.js", "vendor/three/addons/shaders/OutputShader.js", "vendor/three/addons/shaders/PoissonDenoiseShader.js", "vendor/three/addons/postprocessing/BokehPass.js", "vendor/three/addons/postprocessing/EffectComposer.js", "vendor/three/addons/postprocessing/GTAOPass.js", "vendor/three/addons/postprocessing/MaskPass.js", "vendor/three/addons/postprocessing/OutputPass.js", "vendor/three/addons/postprocessing/Pass.js", "vendor/three/addons/postprocessing/RenderPass.js", "vendor/three/addons/postprocessing/ShaderPass.js", "vendor/three/addons/postprocessing/UnrealBloomPass.js", "vendor/three/addons/math/SimplexNoise.js", "vendor/three/addons/loaders/GLTFLoader.js", "vendor/three/addons/environments/RoomEnvironment.js", "models/dragon.glb", "models/dwarf.glb", "models/elf.glb", "models/human.glb", "models/menu.glb", "models/orc.glb", "models/tiefling.glb", "tex/cloth_albedo.jpg", "tex/cloth_normal.jpg", "tex/hair_albedo.jpg", "tex/hair_normal.jpg", "tex/leather_albedo.jpg", "tex/leather_normal.jpg", "tex/leather_rough.jpg", "tex/metal_normal.jpg", "tex/metal_rough.jpg", "tex/scale_albedo.jpg", "tex/scale_normal.jpg", "tex/scale_rough.jpg", "tex/skin_albedo.jpg", "tex/skin_normal.jpg", "tex/skin_rough.jpg"];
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

