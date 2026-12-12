// SlimeTrail 3D layer: one WebGL renderer shared by the menu scene, the character creator and the kingdom crests.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const DPR = Math.min(window.devicePixelRatio || 1, 3);
const canvas = document.createElement("canvas");
canvas.className = "gl3d";
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
renderer.setPixelRatio(DPR);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.info.autoReset = false;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const texLoader = new THREE.TextureLoader();
const gltf = new GLTFLoader();
const ktx2 = new KTX2Loader().setTranscoderPath("vendor/three/addons/libs/basis/").detectSupport(renderer);
gltf.setKTX2Loader(ktx2); gltf.setMeshoptDecoder(MeshoptDecoder);
const TEXMEM = { bytes: 0 };
// shared KTX2 tiling textures (build-app/tex3), loaded once and reused by every stage
const KTXC = {};
function ktxTex(n, srgb, rep) {
  const ck = n + "|" + (rep || 1); if (KTXC[ck]) return KTXC[ck];
  const t = KTXC[ck] = new THREE.CompressedTexture();
  ktx2.load("tex3/" + n + ".ktx2", (k) => { t.copy(k); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep, rep);
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; TEXMEM.bytes += k.mipmaps.reduce((a, m) => a + m.data.byteLength, 0); });
  return t;
}
function pbrSet(m, set, metal) { m.map = ktxTex(set + "_diffuse", true); m.normalMap = ktxTex(set + "_nor_gl", false); m.roughnessMap = ktxTex(set + "_arm", false); m.roughness = 1;
  if (metal) { m.metalnessMap = m.roughnessMap; m.metalness = 1; } m.needsUpdate = true; return m; }

const texCache = {};
function tex(name, srgb, rep) {
  const k = name + (rep || 1);
  if (texCache[k]) return texCache[k];
  const t = texLoader.load("tex/" + name + ".jpg", (tt) => { TEXMEM.bytes += tt.image.width * tt.image.height * 4 * 1.33; });
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep || 1, rep || 1);
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return (texCache[k] = t);
}
const hex = (h) => new THREE.Color(h);
const clock = new THREE.Clock();
const LAST = { tri: 0, calls: 0 };

/* ------------------------------------------------------------------ stage plumbing */
let host = null, mode = null, running = false, w = 1, h = 1;
const stages = {};
function size() {
  if (!host) return;
  const r = host.getBoundingClientRect();
  w = Math.max(1, Math.round(r.width)); h = Math.max(1, Math.round(r.height));
  renderer.setSize(w, h, false);
  canvas.style.width = w + "px"; canvas.style.height = h + "px";
  const st = stages[mode]; if (st) st.resize(w, h);
}
new ResizeObserver(() => size()).observe(document.documentElement);
function loop() {
  if (!running) return;
  requestAnimationFrame(loop);
  if (document.visibilityState !== "visible") return;
  const dt = Math.min(clock.getDelta(), 0.05);
  const st = stages[mode]; if (!st) return;
  st.update(dt);
  renderer.info.reset();
  st.render();
  LAST.tri = renderer.info.render.triangles; LAST.calls = renderer.info.render.calls;
  perf(dt);
}
// Frame timing is measured and reported only. Quality is never lowered automatically (Jeremy's standing rule).
const FT = { frames: 0, sum: 0, worst: 0, slow: 0, byMode: {} };
let degraded = 0;
function perf(dt) {
  FT.frames++; FT.sum += dt; if (dt > FT.worst) FT.worst = dt; if (dt > 1 / 55) FT.slow++;
  const m = (FT.byMode[mode] = FT.byMode[mode] || { frames: 0, sum: 0 }); m.frames++; m.sum += dt;
}
function makeComposer(scene, camera, opts) {
  const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  c.addPass(new RenderPass(scene, camera));
  let ao = null, bloom = null, bokeh = null;
  if (opts.ao) { ao = new GTAOPass(scene, camera, 1, 1); ao.output = GTAOPass.OUTPUT.Default; ao.blendIntensity = 0.85;
    ao.updateGtaoMaterial({ radius: opts.aoRadius || 0.25, distanceExponent: 1.5, thickness: 1.2, scale: 1 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 }); c.addPass(ao); }
  if (opts.bokeh) { bokeh = new BokehPass(scene, camera, { focus: 1.0, aperture: 0.0012, maxblur: 0.006 }); bokeh.enabled = false; c.addPass(bokeh); }
  bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), opts.bloom || 0.35, 0.6, opts.bloomThreshold || 0.85); c.addPass(bloom);
  c.addPass(new OutputPass());
  return { c, ao, bloom, bokeh, resize(W, H) { c.setPixelRatio(renderer.getPixelRatio()); c.setSize(W, H); } };
}

/* ------------------------------------------------------------------ CHARACTER */
const CH = (() => {
  const scene = new THREE.Scene();
  scene.environment = envTex; scene.environmentIntensity = 0.35;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  // backdrop: soft vertical gradient dome + floor
  const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: hex("#1a2030") }, mid: { value: hex("#3a3f4c") }, bot: { value: hex("#0d0f13") }, glow: { value: hex("#6a5a48") } },
    vertexShader: "varying vec3 vp; void main(){ vp=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ",
    fragmentShader: "uniform vec3 top,mid,bot,glow; varying vec3 vp; void main(){ float y=normalize(vp).y; vec3 c=mix(mid,top,smoothstep(0.0,0.6,y)); c=mix(bot,c,smoothstep(-0.25,0.05,y)); float g=pow(max(0.0,1.0-length(normalize(vp).xz-vec2(0.0,-0.6))*0.9),3.0)*smoothstep(-0.1,0.3,y); c+=glow*g*0.35; gl_FragColor=vec4(c,1.0);} " }));
  scene.add(dome);
  const floorMat = new THREE.MeshStandardMaterial({ color: hex("#2a2c30"), roughness: 0.9, metalness: 0,
    map: tex("leather_albedo", true, 6), normalMap: tex("leather_normal", false, 6) });
  floorMat.normalScale.set(0.4, 0.4);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(2.2, 96), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ringMat = new THREE.MeshStandardMaterial({ color: hex("#6b6150"), metalness: 0.9, roughness: 0.35 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.025, 12, 160), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.01; scene.add(ring);
  // dust motes
  const N = 1400, pg = new THREE.BufferGeometry(), pp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pp[i * 3] = (Math.random() - 0.5) * 6; pp[i * 3 + 1] = Math.random() * 3.2; pp[i * 3 + 2] = (Math.random() - 0.5) * 6 - 1; }
  pg.setAttribute("position", new THREE.BufferAttribute(pp, 3));
  const motes = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.012, color: hex("#d8c9a8"), transparent: true, opacity: 0.35, depthWrite: false }));
  scene.add(motes);
  // lights: key, fill, rim, back rim, hemi
  const key = new THREE.DirectionalLight(hex("#ffe2c4"), 3.0); key.position.set(2.2, 3.6, 2.6); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.camera.left = -1.5; key.shadow.camera.right = 1.5; key.shadow.camera.top = 2.4; key.shadow.camera.bottom = -0.5;
  key.shadow.camera.near = 0.5; key.shadow.camera.far = 10; key.shadow.radius = 6; key.shadow.blurSamples = 16; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  const fill = new THREE.DirectionalLight(hex("#9fb6d8"), 0.9); fill.position.set(-3, 1.6, 2);
  const rim = new THREE.DirectionalLight(hex("#fff1dd"), 2.6); rim.position.set(-1.5, 2.4, -3.2);
  const rim2 = new THREE.SpotLight(hex("#b8c8ff"), 18, 9, 0.5, 0.6); rim2.position.set(2.4, 2.8, -2.6);
  const hemi = new THREE.HemisphereLight(hex("#c4cbe0"), hex("#2a2420"), 0.35);
  scene.add(key, key.target, fill, rim, rim2, rim2.target, hemi);
  const fx = makeComposer(scene, camera, { ao: true, bokeh: true, bloom: 0.28, bloomThreshold: 0.9, aoRadius: 0.18 });
  const root = new THREE.Group(); scene.add(root);
  const models = {}; let cur = null, want = null, look = null, loading = {};
  let yaw = 0.35, yawVel = 0, dragging = false, zoom = 1, frameMode = "body", lastInteract = 0;
  const camPos = new THREE.Vector3(0, 1.2, 4.2), camTgt = new THREE.Vector3(0, 1, 0);
  const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion();
  const SKIN_RACES = { dragon: "scale" };
  const CLOTH = { human: ["#3c4a5e", "#2e2b28"], dwarf: ["#5b3a2a", "#3a3a3e"], tiefling: ["#4a1f2a", "#25222a"], elf: ["#3d5a3a", "#3b3428"], orc: ["#4f4636", "#2f2a24"], dragon: ["#2d3c36", "#2a2622"] };
  const HORN = { tiefling: "#3F352C", dragon: "#6D5F42", orc: "#E9E1CC" };
  function eyeTexture(color) {
    const c = document.createElement("canvas"); c.width = 256; c.height = 128; const g = c.getContext("2d");
    const grd = g.createLinearGradient(0, 0, 0, 128); grd.addColorStop(0, "#111"); grd.addColorStop(0.08, "#111"); grd.addColorStop(0.09, color);
    grd.addColorStop(0.22, color); grd.addColorStop(0.27, "#2a2a2a"); grd.addColorStop(0.3, "#e9e4da"); grd.addColorStop(1, "#d8cfc4");
    g.fillStyle = grd; g.fillRect(0, 0, 256, 128);
    g.globalAlpha = 0.35; g.strokeStyle = "#000";
    for (let i = 0; i < 256; i += 3) { g.beginPath(); g.moveTo(i, 12); g.lineTo(i + (Math.random() - 0.5) * 6, 30); g.stroke(); }
    g.globalAlpha = 0.25; g.strokeStyle = "#a33"; for (let i = 0; i < 18; i++) { const x = Math.random() * 256; g.beginPath(); g.moveTo(x, 128); g.lineTo(x + (Math.random() - 0.5) * 30, 50 + Math.random() * 30); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; return t;
  }
  // Build 3 characters: MakeHuman/MPFB bodies (CC0), default rig with eye, lid and finger bones, relaxed rest pose baked in Blender.
  function eyeMat(src) {
    const m = new THREE.MeshPhysicalMaterial({ map: src.map || null, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, ior: 1.376, specularIntensity: 1 });
    m.userData.iris = { value: new THREE.Color("#556070") };
    m.onBeforeCompile = (s) => { s.uniforms.uIris = m.userData.iris;
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uIris;")
        .replace("#include <map_fragment>", "#include <map_fragment>\n{ float r=length(vMapUv-vec2(0.5)); float iris=1.0-smoothstep(0.16,0.19,r); float lum=dot(diffuseColor.rgb,vec3(0.33)); diffuseColor.rgb=mix(diffuseColor.rgb, uIris*(0.45+1.1*lum), iris*0.85); float limbal=smoothstep(0.14,0.18,r)*(1.0-smoothstep(0.18,0.21,r)); diffuseColor.rgb*=1.0-0.55*limbal; }"); };
    return m;
  }
  function hairMat(src, cutoff, shade) {
    const m = new THREE.MeshPhysicalMaterial({ map: src.map || null, alphaTest: cutoff, side: THREE.DoubleSide, roughness: 0.42, metalness: 0, sheen: 1, sheenRoughness: 0.3, sheenColor: new THREE.Color(1, 1, 1), anisotropy: 0.6 });
    m.color.setScalar(shade); m.userData.sway = { value: new THREE.Vector2() }; m.userData.top = { value: 1.7 };
    m.onBeforeCompile = (s) => { s.uniforms.uSway = m.userData.sway; s.uniforms.uTop = m.userData.top;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform vec2 uSway; uniform float uTop;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n{ float k=clamp((uTop-position.y)/0.32,0.0,1.0); k*=k; transformed.xz+=uSway*k*0.05; }"); };
    return m;
  }
  function setupModel(key, race, g) {
    const sc = g.scene; const info = { race, key, root: sc, bones: {}, meshList: [], mats: {}, hair: [] };
    sc.traverse((o) => { if (o.isBone) info.bones[o.name] = o; });
    const skin = new THREE.MeshPhysicalMaterial({ roughness: 0.55, metalness: 0, sheen: 0.55, sheenRoughness: 0.5, sheenColor: hex(race === "dragon" ? "#8a9a70" : "#ff8a6a"), clearcoat: 0.08, clearcoatRoughness: 0.5,
      normalMap: tex(race === "dragon" ? "scale_normal" : "skin_normal", false, race === "dragon" ? 22 : 30) });
    skin.normalScale.set(race === "dragon" ? 0.9 : 0.22, race === "dragon" ? 0.9 : 0.22);
    // subsurface-like warmth: light wrapping and a red shift at the terminator
    skin.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directDiffuse += reflectedLight.directDiffuse * vec3(0.18,0.05,0.02) + diffuseColor.rgb * vec3(0.06,0.02,0.01);"); };
    info.mats.skin = skin;
    const list = []; sc.traverse((o) => { if (o.isMesh) list.push(o); });
    list.forEach((o) => {
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; info.meshList.push(o);
      const n = (o.material && o.material.name) || "";
      if (/\.body$/.test(n)) { if (!skin.map && o.material.map) { skin.map = o.material.map; } o.material = skin; }
      else if (/high-poly|low-poly/.test(n)) { o.material = info.mats.eye = eyeMat(o.material); }
      else if (/eyebrow|eyelash/.test(n)) { const m = o.material; m.alphaTest = 0.35; m.transparent = false; m.side = THREE.DoubleSide; info.mats.brow = info.mats.brow || []; info.mats.brow.push(m); }
      else if (/teeth|tongue/.test(n)) { o.material.roughness = 0.35; }
      else if (/^(Human\.)?(short|long|bob|braid|ponytail|afro)/.test(n.replace("Human.", "")) || /short0|long0|bob0|braid0|ponytail0|afro0/.test(n)) {
        // three card layers from the one hair mesh: dense fill, styling layer, thin breakup strands
        const src = o.material; o.material = hairMat(src, 0.12, 0.62); info.hair.push(o.material);
        [[1.012, 0.45, 0.85], [1.026, 0.78, 1.0]].forEach(([s, cut, sh]) => { const c = o.clone(); c.material = hairMat(src, cut, sh); c.scale.multiplyScalar(1);
          c.geometry = o.geometry.clone(); const p = c.geometry.attributes.position, nn = c.geometry.attributes.normal;
          for (let i = 0; i < p.count; i++) { p.setXYZ(i, p.getX(i) + nn.getX(i) * (s - 1) * 0.5, p.getY(i) + nn.getY(i) * (s - 1) * 0.5, p.getZ(i) + nn.getZ(i) * (s - 1) * 0.5); }
          o.parent.add(c); c.bind(o.skeleton, o.bindMatrix); info.hair.push(c.material); info.meshList.push(c); });
      }
      else if (n === "Plate") { pbrSet(o.material, "metal_plate_02", true); Object.assign(o.material, { envMapIntensity: 1.3 }); o.material.color.set(race === "dwarf" ? "#c9a46a" : "#c8ccd2"); }
      else if (n === "Leather" || n === "TailSkin" || n === "Trim") { pbrSet(o.material, "brown_leather"); if (n === "Leather") o.material.color.set("#7a5236"); }
      else if (n === "Linen") { pbrSet(o.material, "rough_linen"); o.material.color.set("#d8c7a8"); }
      else if (n === "Wool") { pbrSet(o.material, "poly_wool_herringbone"); o.material.color.set(({ elf: "#4c6a48", orc: "#5d4b36", tiefling: "#5a2433", dragon: "#3f4f46", dwarf: "#6a4630" })[race] || "#46505e"); o.material.roughness = 0.95; }
      else if (n === "Cape") { const m = new THREE.MeshPhysicalMaterial({ map: ktxTex("quatrefoil_jacquard_fabric_diffuse", true), normalMap: ktxTex("quatrefoil_jacquard_fabric_nor_gl", false), roughnessMap: ktxTex("quatrefoil_jacquard_fabric_arm", false), roughness: 1, sheen: 1, sheenRoughness: 0.6, side: THREE.DoubleSide });
        m.color.set(({ elf: "#3c5e3a", orc: "#4a3a28", tiefling: "#6a1e2c", dragon: "#2c4a44", dwarf: "#7a2a1e" })[race] || "#2c3f66"); m.sheenColor.copy(m.color).multiplyScalar(1.8); o.material = m; info.mats.cape = m; }
      else if (n === "Tusk") { pbrSet(o.material, "plastered_stone_wall"); o.material.color.set("#efe6d2"); }
      else if (n === "Horn") { pbrSet(o.material, "rock_face"); o.material.roughness = 0.8; o.material.color.set(race === "dragon" ? "#8a7a55" : "#3a302a"); }
    });
    // head top for hair sway weighting
    const hb = info.bones.head; if (hb) { sc.updateMatrixWorld(true); const v = new THREE.Vector3(); hb.getWorldPosition(v); info.hair.forEach((m) => (m.userData.top.value = v.y + 0.02)); }
    info.blinkT = 2 + Math.random() * 3; info.blink = 0; info.look = { yaw: 0, pitch: 0, ty: 0, tp: 0, t: 1.5 }; info.eye = { y: 0, p: 0 };
    info.sway = new THREE.Vector2(); info.swayV = new THREE.Vector2(); info.prevHead = new THREE.Vector3(); info.headVel = new THREE.Vector3();
    // rest pose snapshot for the procedural idle
    info.rest = {}; for (const k in info.bones) info.rest[k] = info.bones[k].quaternion.clone();
    return info;
  }
  function load(race, sex) {
    const key = race + "_" + (sex || "m");
    if (models[key]) return Promise.resolve(models[key]);
    if (loading[key]) return loading[key];
    return (loading[key] = new Promise((res, rej) => gltf.load("models/chars/" + key + ".glb", (g) => { models[key] = setupModel(key, race, g); res(models[key]); }, undefined, rej)));
  }
  function applyLook() {
    if (!cur || !look) return; const L = look, m = cur;
    const base = hex(L.skinHex); const c = new THREE.Color(1, 1, 1).lerp(base.clone().multiplyScalar(1.45), 0.7);
    m.mats.skin.color.copy(c);
    m.hair.forEach((h) => { h.color.set(L.hcolHex).multiplyScalar(1.15); h.sheenColor.set(L.hcolHex).lerp(hex("#ffffff"), 0.55); });
    if (m.mats.brow) m.mats.brow.forEach((b) => b.color.set(L.hcolHex).multiplyScalar(1.1));
    if (m.mats.eye) m.mats.eye.userData.iris.value.set(L.eyesHex);
  }
  function show(race, sex) {
    want = race + "_" + sex;
    return load(race, sex).then((m) => { if (want !== m.key) return; if (cur) root.remove(cur.root); cur = m; root.add(m.root); applyLook(); });
  }
  function boneRotWorld(b, axis, ang) {
    if (!b || !ang) return; b.parent.updateWorldMatrix(true, false);
    b.parent.getWorldQuaternion(tmpQ); tmpV.copy(axis).applyQuaternion(tmpQ.invert());
    tmpQ2.setFromAxisAngle(tmpV.normalize(), ang); b.quaternion.premultiply(tmpQ2);
  }
  const BLINK_SIGN = 1;
  const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
  let breeze = 0;
  function update(dt) {
    const t = clock.elapsedTime;
    if (!dragging) { yawVel *= Math.pow(0.05, dt); if (t - lastInteract > 2.5) { yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); const tgt = 0.32 * Math.sin(t * 0.28); yawVel += ((tgt - yaw) * 0.9 - yawVel) * Math.min(1, dt * 1.5); } }
    yaw += yawVel * dt; root.rotation.y = yaw;
    motes.rotation.y += dt * 0.01; const ma = motes.geometry.attributes.position.array;
    for (let i = 1; i < ma.length; i += 3) { ma[i] += dt * 0.03; if (ma[i] > 3.2) ma[i] = 0; } motes.geometry.attributes.position.needsUpdate = true;
    if (cur) {
      const m = cur, B = m.bones, bn = (n) => B[n] || B[n.replace(".", "")] || B[n.replace(".", "_")];
      for (const k in m.rest) B[k].quaternion.copy(m.rest[k]);
      m.root.updateMatrixWorld(true);
      // natural idle: breathing in the chest, a slow weight shift through the hips, small arm drift
      const br = Math.sin(t * 1.55), ws = Math.sin(t * 0.42);
      boneRotWorld(bn("spine03"), AX, br * 0.012); boneRotWorld(bn("spine05"), AX, -br * 0.008);
      boneRotWorld(bn("spine01"), AZ, ws * 0.018); boneRotWorld(bn("spine04"), AZ, -ws * 0.012);
      boneRotWorld(bn("clavicle.L"), AZ, br * 0.006); boneRotWorld(bn("clavicle.R"), AZ, -br * 0.006);
      boneRotWorld(bn("upperarm01.L"), AX, Math.sin(t * 0.9 + 0.4) * 0.015); boneRotWorld(bn("upperarm01.R"), AX, Math.sin(t * 0.9 + 1.9) * 0.015);
      m.root.updateMatrixWorld(true);
      const lk = m.look; lk.t -= dt;
      if (lk.t <= 0) { lk.t = 1.8 + Math.random() * 2.8; const toCam = Math.random() < 0.5; lk.tp = (Math.random() - 0.5) * 0.16;
        if (toCam) { let a = -yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); lk.ty = Math.max(-0.6, Math.min(0.6, a)); } else lk.ty = (Math.random() - 0.5) * 0.7; }
      const ease = 1 - Math.pow(0.02, dt);
      lk.yaw += (lk.ty - lk.yaw) * ease * 0.6; lk.pitch += (lk.tp - lk.pitch) * ease * 0.6;
      boneRotWorld(bn("neck02"), AY, lk.yaw * 0.4); boneRotWorld(bn("head"), AY, lk.yaw * 0.5); boneRotWorld(bn("head"), AX, lk.pitch);
      m.root.updateMatrixWorld(true);
      let ey = lk.ty - lk.yaw, ep = lk.tp - lk.pitch;
      m.eye.y += (Math.max(-0.35, Math.min(0.35, ey * 1.6)) - m.eye.y) * Math.min(1, dt * 14);
      m.eye.p += (Math.max(-0.2, Math.min(0.2, ep * 1.6)) - m.eye.p) * Math.min(1, dt * 14);
      ["L", "R"].forEach((s) => { boneRotWorld(bn("eye." + s), AY, m.eye.y); boneRotWorld(bn("eye." + s), AX, -m.eye.p); });
      m.blinkT -= dt; if (m.blinkT <= 0) { m.blink = 0.0001; m.blinkT = 2.2 + Math.random() * 4 + (Math.random() < 0.15 ? -1.8 : 0); }
      if (m.blink > 0) { m.blink += dt / 0.16; if (m.blink >= 1) m.blink = 0; }
      const bl = m.blink > 0 ? Math.sin(Math.PI * m.blink) : 0;
      ["L", "R"].forEach((s) => { boneRotWorld(bn("orbicularis03." + s), AX, bl * BLINK_SIGN * 0.55); boneRotWorld(bn("orbicularis04." + s), AX, -bl * BLINK_SIGN * 0.12); });
      m.root.updateMatrixWorld(true);
      const hb = bn("head"); if (hb) { hb.getWorldPosition(tmpV); m.headVel.subVectors(tmpV, m.prevHead).divideScalar(Math.max(dt, 1e-3)); m.prevHead.copy(tmpV); }
      breeze = 0.5 * Math.sin(t * 0.7) + 0.3 * Math.sin(t * 1.9 + 1.3) + 0.2 * Math.sin(t * 3.7);
      const fxs = -Math.max(-3, Math.min(3, m.headVel.x)) * 1.2 - yawVel * 0.8 + breeze * 0.15, fzs = -Math.max(-3, Math.min(3, m.headVel.z)) * 1.2 + breeze * 0.08;
      m.swayV.x += (fxs - 30 * m.sway.x - 5 * m.swayV.x) * dt; m.swayV.y += (fzs - 30 * m.sway.y - 5 * m.swayV.y) * dt;
      m.sway.x += m.swayV.x * dt * 8; m.sway.y += m.swayV.y * dt * 8; m.sway.clampScalar(-0.6, 0.6);
      m.hair.forEach((h) => h.userData.sway.value.copy(m.sway));
    }
    // camera framing
    let ty = 1.0, dist = 4.4;
    if (cur) {
      const hb = cur.bones.head; let hy = 1.65;
      if (hb) { hb.getWorldPosition(tmpV); hy = tmpV.y + 0.1; }
      if (frameMode === "face") { ty = hy; dist = 1.0; } else { ty = hy * 0.53; dist = Math.max(2.7, hy * 2.45); }
    }
    dist /= zoom;
    const e = 1 - Math.pow(0.03, dt);
    camTgt.y += (ty - camTgt.y) * e; const dz = (dist - camPos.z);
    camPos.z += dz * e; camPos.y += ((ty + (frameMode === "face" ? 0.02 : 0.15)) - camPos.y) * e;
    camera.position.copy(camPos); camera.lookAt(0, camTgt.y, 0);
    if (fx.bokeh) { fx.bokeh.enabled = frameMode === "face"; fx.bokeh.uniforms.focus.value = camPos.z - 0.08; }
  }
  return {
    scene, camera,
    resize(W, H) { camera.aspect = W / H; camera.updateProjectionMatrix(); fx.resize(W, H); if (fx.ao) fx.ao.setSize(W * renderer.getPixelRatio(), H * renderer.getPixelRatio()); },
    update, render() { fx.c.render(); },
    setLook(L) { look = L; return show(L.race, L.sex || "m").then(applyLook); },
    frame(m) { frameMode = m; },
    drag(dx) { yawVel = dx * 6; lastInteract = clock.elapsedTime; },
    dragStart() { dragging = true; }, dragEnd() { dragging = false; lastInteract = clock.elapsedTime; },
    zoomBy(f) { zoom = Math.max(0.7, Math.min(2.2, zoom * f)); lastInteract = clock.elapsedTime; },
    ready() { return !!cur; }, preload(r, sx) { return load(r, sx); },
    debug() { const b = new THREE.Box3().setFromObject(root); const hb = cur && cur.bones.head; const hp = new THREE.Vector3(); if (hb) hb.getWorldPosition(hp); return { key: cur && cur.key, bones: cur ? Object.keys(cur.bones).length : 0, cam: camera.position.toArray().map(v=>+v.toFixed(2)), frameMode, zoom, box: [b.min.toArray().map(v=>+v.toFixed(2)), b.max.toArray().map(v=>+v.toFixed(2))], head: hp.toArray().map(v=>+v.toFixed(2)) }; },
  };
})();
stages.char = CH;

/* ------------------------------------------------------------------ MENU (build 3 / b3-menu: original golden-hour coast, castle on a sea stack, terraced town, aqueduct) */
const MENU = (() => {
  // Scene built in Blender from CC0 Poly Haven assets (tools/blender/build_menu5.py). Blender (x, y, z) = three (x, z, -y).
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 1, 14000);
  const T3C = {};
  const T3 = (n, srgb, rep) => { const ck = n + "|" + (rep || 1); if (T3C[ck]) return T3C[ck];
    const t = T3C[ck] = new THREE.CompressedTexture();
    ktx2.load("tex3/" + n + ".ktx2", (k) => { (window.__t3 = window.__t3 || []).push(n + ":" + k.image.width + "x" + k.image.height + ":" + k.mipmaps.length);
      t.copy(k); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep, rep);
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; t.userData.bytes = k.mipmaps.reduce((a, m) => a + m.data.byteLength, 0); TEXMEM.bytes += t.userData.bytes; },
      undefined, (e) => console.error("ktx2 load failed " + n, e));
    return t; };
  const SET = (n) => ({ map: T3(n + "_diffuse", true), normalMap: T3(n + "_nor_gl", false), roughnessMap: T3(n + "_arm", false) });

  // ---- camera and sun. Sun: low over the sea just left of centre, elevation matches the HDRI's own sun.
  const CAM = new THREE.Vector3(0, 70, 0);
  const SUN_EL = 6.2 * Math.PI / 180, SUN_AZ = -Math.PI / 2 - 3.5 * Math.PI / 180;
  const sunDir = new THREE.Vector3(Math.cos(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL), Math.sin(SUN_AZ) * Math.cos(SUN_EL));
  const PHI0 = (0.59985 - 0.5) * Math.PI * 2; const rotY = PHI0 - SUN_AZ;
  scene.backgroundRotation.set(0, rotY, 0); scene.environmentRotation.set(0, rotY, 0);
  scene.backgroundIntensity = 0.55; scene.environmentIntensity = 0.5;
  new RGBELoader().load("hdri/qwantani_sunset_puresky_4k.hdr", (hdr) => {
    // clamp the HDRI's sun hot-spot: it would otherwise flood every rough material with glare (the build-3 wash-out). The visible disc is our own sprite.
    const d = hdr.image.data, fh = THREE.DataUtils.fromHalfFloat, th = THREE.DataUtils.toHalfFloat, CL = 3.0, CLH = th(CL);
    if (hdr.type === THREE.HalfFloatType) { for (let i = 0; i < d.length; i += 4) { const m = Math.max(fh(d[i]), fh(d[i + 1]), fh(d[i + 2])); if (m > CL) { const k = CL / m; d[i] = th(fh(d[i]) * k); d[i + 1] = th(fh(d[i + 1]) * k); d[i + 2] = th(fh(d[i + 2]) * k); } } }
    else { for (let i = 0; i < d.length; i += 4) { const m = Math.max(d[i], d[i + 1], d[i + 2]); if (m > CL) { const k = CL / m; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; } } }
    hdr.needsUpdate = true;
    hdr.mapping = THREE.EquirectangularReflectionMapping; scene.background = hdr;
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(hdr).texture; pm.dispose();
  });
  const SD = sunDir.toArray().map((v) => v.toFixed(5)).join(",");
  // ---- atmospheric haze: height-falloff exponential fog with sun-tinted in-scattering (only the menu scene uses fog)
  THREE.ShaderChunk.fog_pars_vertex = "#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogDir;\n#endif";
  THREE.ShaderChunk.fog_vertex = "#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogDir = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif";
  THREE.ShaderChunk.fog_pars_fragment = "#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogDir;\n #ifdef FOG_EXP2\n uniform float fogDensity;\n #else\n uniform float fogNear; uniform float fogFar;\n #endif\n#endif";
  THREE.ShaderChunk.fog_fragment = "#ifdef USE_FOG\n float fd = length(vFogDir); vec3 fdir = vFogDir / max(fd, 1e-3);\n #ifdef FOG_EXP2\n" +
    " float hs = 110.0; float fx = fdir.y * fd / hs; float hi = abs(fx) < 1e-3 ? 1.0 - 0.5 * fx : (1.0 - exp(-fx)) / fx;\n" +
    " float fogFactor = min(0.94, 1.0 - exp(-fogDensity * fd * exp(-max(cameraPosition.y, 0.0) / hs) * hi));\n" +
    " float sdv = max(dot(fdir, vec3(" + SD + ")), 0.0);\n" +
    " vec3 hz = fogColor + vec3(1.0, 0.62, 0.30) * (pow(sdv, 8.0) * 0.30 + pow(sdv, 60.0) * 0.35);\n" +
    " gl_FragColor.rgb = mix(gl_FragColor.rgb, hz, fogFactor);\n #else\n float fogFactor = smoothstep(fogNear, fogFar, vFogDepth); gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);\n #endif\n#endif";
  scene.fog = new THREE.FogExp2(hex("#86716a"), 0.0011);

  // ---- lights: cool sky fill, warm low key from the left (casts the long shadows), faint warm bounce
  const fill = new THREE.HemisphereLight(hex("#8fa3c8"), hex("#4a3b2c"), 0.65);
  const KEY_AZ = -Math.PI / 2 - 0.62, KEY_EL = 0.25;
  const keyDir = new THREE.Vector3(Math.cos(KEY_AZ) * Math.cos(KEY_EL), Math.sin(KEY_EL), Math.sin(KEY_AZ) * Math.cos(KEY_EL));
  const key = new THREE.DirectionalLight(hex("#ffb878"), 4.6);
  const KT = new THREE.Vector3(25, 60, -280);
  key.position.copy(keyDir).multiplyScalar(1400).add(KT); key.target.position.copy(KT);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -200, right: 200, top: 170, bottom: -150, near: 600, far: 2300 });
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.4; key.shadow.radius = 2.5;
  const bounce = new THREE.DirectionalLight(hex("#ff9d60"), 0.45); bounce.position.set(-keyDir.x, 0.25, -keyDir.z).multiplyScalar(500);
  scene.add(fill, key, key.target, bounce);
  const world = new THREE.Group(); scene.add(world);

  // ---- shared shader helpers
  const NOISE = "float h21(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5);} float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}\n";
  const addWorld = (s) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying vec3 vWN;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWP = (modelMatrix * vec4(position,1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying vec3 vWN;\n" + NOISE); };

  // terrain: dry golden grass / layered cliff rock / dry earth, top projection for flats and biplanar for rock, weights painted per vertex
  const TG = SET("aerial_grass_rock"), TR = SET("cliff_side"), TE = SET("dry_ground_rocks");
  const terrainMat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, map: TG.map, normalMap: TG.normalMap, roughnessMap: TG.roughnessMap });
  terrainMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tRd: { value: TR.map }, tRn: { value: TR.normalMap }, tRa: { value: TR.roughnessMap }, tEd: { value: TE.map }, tEn: { value: TE.normalMap }, tEa: { value: TE.roughnessMap } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 color; varying vec4 vSplat;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSplat = color;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D tRd,tRn,tRa,tEd,tEn,tEa; varying vec4 vSplat;\n" +
      "vec3 SW(){ vec3 w=max(vSplat.rgb,0.0); float n=vn(vWP.xz*0.08)*0.5+vn(vWP.xz*0.31)*0.5; w.g+=smoothstep(0.55,0.85,w.g+n*0.3)*0.5*w.g; w.b*=0.7+0.6*n; return w/max(w.r+w.g+w.b,1e-3); }\n" +
      "vec3 RW(){ vec3 n=abs(normalize(vWN)); n=pow(n,vec3(4.0)); return n/(n.x+n.y+n.z); }\n" +
      "vec4 rockS(sampler2D t, float s){ vec3 b=RW(); return texture2D(t, vWP.zy*s)*b.x + texture2D(t, vWP.xz*s)*b.y + texture2D(t, vWP.xy*s)*b.z; }\n")
      .replace("#include <map_fragment>", "vec3 w3=SW(); vec2 uT=vWP.xz*0.25; float mac=vn(vWP.xz*0.006)*0.6+vn(vWP.xz*0.03)*0.4;\n" +
        "vec4 cg=mix(texture2D(map,uT),texture2D(map,uT*0.19),0.4); cg.rgb*=vec3(1.18,1.0,0.62); cg.rgb=mix(cg.rgb, vec3(dot(cg.rgb,vec3(0.33)))*vec3(1.25,1.02,0.66), 0.45);\n" +
        "vec4 cr=rockS(tRd,0.11)*0.65+rockS(tRd,0.027)*0.35; vec4 ce=texture2D(tEd,uT*0.9);\n" +
        "vec4 texelColor=cg*w3.r+cr*w3.g+ce*w3.b; texelColor.rgb*=mix(0.74,1.16,mac); diffuseColor*=texelColor;")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=roughness*(texture2D(roughnessMap,uT).g*w3.r+rockS(tRa,0.11).g*w3.g+texture2D(tEa,uT*0.9).g*w3.b);")
      .replace("#include <normal_fragment_maps>", "{ vec3 Nw=normalize(vWN); vec3 tg=texture2D(normalMap,uT).xyz*2.-1., te=texture2D(tEn,uT*0.9).xyz*2.-1.; vec3 b=RW();\n" +
        " vec3 rx=texture2D(tRn,vWP.zy*0.11).xyz*2.-1., ry=texture2D(tRn,vWP.xz*0.11).xyz*2.-1., rz=texture2D(tRn,vWP.xy*0.11).xyz*2.-1.;\n" +
        " vec3 top=vec3(tg.x,0.,-tg.y)*w3.r+vec3(te.x,0.,-te.y)*w3.b; vec3 rk=vec3(0.,ry.y,rx.x)*b.x+vec3(ry.x,0.,-ry.y)*b.y+vec3(rz.x,rz.y,0.)*b.z;\n" +
        " vec3 nW=normalize(Nw+top*0.9+rk*w3.g*1.3); normal=normalize((viewMatrix*vec4(nW,0.)).xyz); }");
    addWorld(s);   // last, so vWP / vWN / vn() are declared before the splat helpers
  };
  // layered sea-stack cliffs: cliff_side strata (UVs keep the beds level), second scale against tiling, vertex-painted wet line and grime
  const cliffMat = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 1, metalness: 0, color: hex("#e9dccb") }, SET("cliff_side")));
  cliffMat.normalScale.set(1.4, 1.4);
  cliffMat.onBeforeCompile = (s) => { addWorld(s);
    s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "vec4 c1=texture2D(map,vMapUv), c2=texture2D(map,vMapUv*0.23+0.37); float mac=vn(vWP.xy*0.02+vWP.z*0.013)*0.5+vn(vWP.xz*0.05)*0.5;\n" +
      "vec4 sampledDiffuseColor=mix(c1,c2,0.35); sampledDiffuseColor.rgb*=mix(0.78,1.15,mac); sampledDiffuseColor.rgb=mix(sampledDiffuseColor.rgb, sampledDiffuseColor.rgb*vec3(0.92,0.95,1.0), 0.5);\n" +
      "float lich=smoothstep(0.6,0.9,normalize(vWN).y)*vn(vWP.xz*0.4); sampledDiffuseColor.rgb=mix(sampledDiffuseColor.rgb, vec3(0.42,0.40,0.24), lich*0.5); diffuseColor*=sampledDiffuseColor;"); };
  // castle / town stone: limestone blocks, vertex-painted grime at the foot of every wall, procedural rain-streak decals
  const streaks = (s) => { addWorld(s); s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n" +
      "{ float st=vn(vec2((vWP.x+vWP.z)*1.3, vWP.y*0.07)); float st2=vn(vec2((vWP.x-vWP.z)*0.35, vWP.y*0.02)); diffuseColor.rgb*=mix(1.0,0.70,smoothstep(0.62,0.92,st)*0.8)*mix(0.86,1.06,st2);\n" +
      "  float moss=smoothstep(0.75,0.95,normalize(vWN).y)*smoothstep(0.4,0.8,vn(vWP.xz*0.5)); diffuseColor.rgb=mix(diffuseColor.rgb, vec3(0.36,0.36,0.22), moss*0.45); }"); };
  const stoneMat = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 1, metalness: 0, color: hex("#f2e6d2") }, SET("medieval_blocks_05")));
  stoneMat.onBeforeCompile = streaks;
  const trimMat = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 1, metalness: 0, color: hex("#d8cab4") }, SET("medieval_blocks_05")));
  trimMat.onBeforeCompile = streaks;
  const plasterMat = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 1, metalness: 0, color: hex("#ffd9b0").multiplyScalar(2.7) }, SET("plastered_stone_wall")));
  plasterMat.onBeforeCompile = streaks;
  const clayMat = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 1, metalness: 0, color: hex("#ffffff").multiplyScalar(1.15) }, SET("clay_roof_tiles_02")));
  const slateMat = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 1, metalness: 0, color: hex("#c8c4c4") }, SET("grey_roof_tiles")));
  const winMat = new THREE.MeshStandardMaterial({ color: hex("#15100c"), roughness: 0.22, metalness: 0, envMapIntensity: 1.2 });
  const litMat = new THREE.MeshStandardMaterial({ color: hex("#1a1208"), emissive: hex("#ffad5c"), emissiveIntensity: 3.2, roughness: 0.4 });
  const goldMat = new THREE.MeshStandardMaterial({ color: hex("#d9ab4f"), roughness: 0.32, metalness: 1 });
  const MAP = { Terrain: terrainMat, Cliff: cliffMat, Stone: stoneMat, StoneTrim: trimMat, Plaster: plasterMat, RoofClay: clayMat, RoofSlate: slateMat, Window: winMat, WindowLit: litMat, Metal: goldMat };
  const SCANS = [];
  gltf.load("models/menu5.glb", (g) => {
    g.scene.traverse((o) => { if (!o.isMesh) return;
      const n = (o.material && o.material.name) || "";
      const m = MAP[n];
      if (m) { o.material = m; if (n !== "Terrain" && n !== "Cliff") { m.side = THREE.DoubleSide; m.shadowSide = THREE.DoubleSide; } } else { SCANS.push(o); o.material.envMapIntensity = 0.8; if (o.material.map) o.material.map.anisotropy = 4; }
      const big = /Terrain|GroundNear/.test(o.name);
      o.castShadow = !big && n !== "Window" && n !== "WindowLit"; o.receiveShadow = true;
      if (/grass|branches|shrub/.test(n)) { o.material.alphaTest = 0.5; o.material.side = THREE.DoubleSide; o.castShadow = false; }
    });
    world.add(g.scene); window.__menuLoaded = true;
  }, undefined, (e) => console.error("menu5.glb", e));

  // ---- sea: wave-sum normals, analytic golden sky reflection, Fresnel, a tight sun glitter path (no wash-out), foam rings at the stacks
  const wT = { value: 0 };
  const waterMat = new THREE.ShaderMaterial({ fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 } }]),
    vertexShader: "varying vec3 vWP;\n#include <fog_pars_vertex>\nvoid main(){ vec4 wp=modelMatrix*vec4(position,1.0); vWP=wp.xyz; vec4 mvPosition=viewMatrix*wp; gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}",
    fragmentShader: "uniform float uT; varying vec3 vWP;\n#include <common>\n#include <fog_pars_fragment>\n" + NOISE +
      "const vec3 SUN=vec3(" + SD + ");\n" +
      "vec3 skyR(vec3 r){ float e=max(r.y,0.0); vec3 hor=vec3(1.05,0.62,0.36), zen=vec3(0.30,0.36,0.52); vec3 c=mix(hor,zen,pow(e,0.45)); float s=max(dot(r,SUN),0.0); c+=vec3(1.0,0.55,0.22)*(pow(s,6.0)*0.9+pow(s,60.0)*1.6); return c; }\n" +
      "float ring(vec2 p, vec2 c, float r){ float d=length(p-c); float a=atan(p.y-c.y,p.x-c.x); float rr=r*(1.0+0.12*sin(a*5.0+1.3)+0.07*sin(a*11.0)); return smoothstep(rr*1.28,rr*1.02,d)*smoothstep(rr*0.9,rr*1.0,d); }\n" +
      "void main(){ vec2 p=vWP.xz; float dist=length(vWP-cameraPosition); float fade=1.0/(1.0+dist*0.0035);\n" +
      " vec2 g=vec2(0.0); for(int i=0;i<9;i++){ float fi=float(i); float a=fi*2.39+0.4; vec2 d=vec2(cos(a),sin(a)); float f=0.045*pow(1.62,fi); float A=0.55/pow(1.72,fi); g+=d*cos(dot(d,p)*f+uT*sqrt(9.8*f)*0.8)*f*A; }\n" +
      " vec2 q=p*0.6+uT*0.25; float e=0.5; g+=vec2(vn(q+vec2(e,0.))-vn(q-vec2(e,0.)), vn(q+vec2(0.,e))-vn(q-vec2(0.,e)))*0.12*fade;\n" +
      " vec3 N=normalize(vec3(-g.x*mix(0.35,1.0,fade),1.0,-g.y*mix(0.35,1.0,fade))); vec3 V=normalize(cameraPosition-vWP); vec3 R=reflect(-V,N); R.y=abs(R.y);\n" +
      " float F=0.02+0.98*pow(1.0-max(dot(N,V),0.0),5.0);\n" +
      " vec3 deep=vec3(0.020,0.055,0.075), sss=vec3(0.05,0.16,0.17)*max(0.0,dot(-V,SUN)*0.5+0.3)*0.4;\n" +
      " vec3 col=mix(deep+sss, skyR(R), F);\n" +
      " float s=max(dot(R,SUN),0.0); col+=vec3(1.0,0.78,0.5)*(pow(s,1400.0)*55.0+pow(s,180.0)*2.2);\n" +
      " float foam=max(max(ring(p,vec2(60.,-345.),64.),ring(p,vec2(-82.,-300.),24.)),max(ring(p,vec2(-30.,-205.),9.),ring(p,vec2(-128.,-420.),13.)));\n" +
      " foam*=smoothstep(0.35,0.75,vn(p*0.35+uT*0.4)*0.6+vn(p*1.3-uT*0.3)*0.4); col=mix(col, vec3(0.85,0.78,0.70), foam*0.55);\n" +
      " gl_FragColor=vec4(col,1.0);\n#include <fog_fragment>\n}" });
  waterMat.uniforms.uT = wT;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(26000, 26000, 1, 1), waterMat); sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0, -5000); scene.add(sea);

  // ---- sky: golden cirrus streaks high up and a band of cumulus on the horizon, lit from the sun side, clear around the disc
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, uniforms: { uT: { value: 0 } },
    vertexShader: "varying vec3 vD; void main(){ vD=(modelMatrix*vec4(position,1.0)).xyz-cameraPosition; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ",
    fragmentShader: "uniform float uT; varying vec3 vD;\n" + NOISE + "const vec3 SUN=vec3(" + SD + ");\n" +
      "float fbm(vec2 p){ float a=0.5,s=0.0; for(int i=0;i<6;i++){ s+=a*vn(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }\n" +
      "void main(){ vec3 d=normalize(vD); float e=d.y; if(e<-0.02) discard; float sd=max(dot(d,SUN),0.0);\n" +
      " vec2 p=d.xz/(max(e,0.0)+0.07); vec2 q=vec2(p.x*0.42+p.y*0.91, p.y*0.42-p.x*0.91);\n" +
      " float w=fbm(q*vec2(0.55,0.12)+vec2(uT*0.003,0.0)); float ci=fbm(vec2(q.x*0.9+w*2.2, q.y*5.5)+vec2(uT*0.006,0.0));\n" +
      " ci=smoothstep(0.50,0.86,ci)*smoothstep(0.03,0.16,e)*smoothstep(0.85,0.30,e);\n" +
      " float az=atan(d.z,d.x); vec2 cp=vec2(az*7.0, e*34.0);\n" +
      " float band=smoothstep(-0.005,0.02,e)*smoothstep(0.17,0.05,e);\n" +
      " float cu=fbm(cp*vec2(1.0,1.5)+vec2(uT*0.0025,0.0)); cu=smoothstep(0.56,0.74,cu*band+band*0.22-(e*1.6));\n" +
      " float topl=fbm(cp*vec2(1.0,1.5)+vec2(0.0,-0.35)+vec2(uT*0.0025,0.0));\n" +
      " float clear=smoothstep(0.9965,0.9995,sd);\n" +
      " vec3 cirC=mix(vec3(0.78,0.50,0.40),vec3(1.55,1.05,0.62),pow(sd,3.0)); cirC*=0.9+0.3*e;\n" +
      " vec3 cuL=vec3(1.25,0.82,0.50)*(1.0+2.0*pow(sd,10.0)), cuS=vec3(0.36,0.30,0.36); vec3 cuC=mix(cuS,cuL,clamp(0.25+(topl-0.45)*2.2+pow(sd,2.0)*0.5,0.0,1.0));\n" +
      " float a1=ci*0.7*(1.0-clear), a2=cu*0.92*(1.0-clear*0.8);\n" +
      " vec3 C=cuC*a2+cirC*a1*(1.0-a2); float A=a2+a1*(1.0-a2); if(A<0.003) discard; gl_FragColor=vec4(C/A,A); }" });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(9000, 64, 32), skyMat); skyDome.renderOrder = -20; scene.add(skyDome);
  // sun disc + corona (additive, behind the clouds)
  const glowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, "rgba(255,252,240,1)"); gr.addColorStop(0.09, "rgba(255,246,220,1)"); gr.addColorStop(0.12, "rgba(255,214,150,0.55)"); gr.addColorStop(0.3, "rgba(255,170,90,0.06)"); gr.addColorStop(1, "rgba(255,140,70,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true, color: new THREE.Color(2.2, 1.8, 1.35) }));
  sunDisc.scale.setScalar(820); sunDisc.renderOrder = -30; scene.add(sunDisc);
  const SUND = 8000;

  // ---- low sea mist hugging the stacks
  const mistTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(255,240,225,0.6)"); gr.addColorStop(1, "rgba(255,240,225,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const mists = [];
  for (let i = 0; i < 14; i++) { const m = new THREE.MeshBasicMaterial({ map: mistTex, transparent: true, depthWrite: false, opacity: 0.09, color: hex("#f0c8a8") });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); p.rotation.x = -Math.PI / 2; const sz = 90 + Math.random() * 160; p.scale.set(sz * 2.2, sz, 1);
    p.position.set(-220 + Math.random() * 420, 2 + Math.random() * 10, -200 - Math.random() * 500); p.userData.v = 0.8 + Math.random() * 1.6; scene.add(p); mists.push(p); }
  // ---- birds: gulls drifting past the castle
  const birdGeo = new THREE.BufferGeometry(); birdGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0, -1, 0.1, -0.4, 0, 0, 0.6, 0, 0, 0, 1, 0.1, -0.4, 0, 0, 0.6]), 3));
  const birdMat = new THREE.MeshBasicMaterial({ color: hex("#1d1510"), side: THREE.DoubleSide, fog: true });
  const birds = []; for (let i = 0; i < 11; i++) { const b = new THREE.Mesh(birdGeo.clone(), birdMat); b.scale.setScalar(1.3); b.userData.o = new THREE.Vector3(-(i % 2 ? 1 : -1) * Math.ceil(i / 2) * 4, Math.ceil(i / 2) * 0.5 + Math.random(), Math.ceil(i / 2) * 4); b.userData.p = Math.random() * 6; scene.add(b); birds.push(b); }
  // ---- chimney smoke, flags, impostor trees (from the Blender meta file)
  const smokeTex = texLoader.load("tex3/smoke-atlas.png");
  const smokes = [];
  function smokeFrom(p) { for (let i = 0; i < 12; i++) { const m = new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0, color: hex("#d9c8b8") });
      m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "vec4 sm = texture2D(map, vMapUv * 0.25); diffuseColor.a *= sm.r; diffuseColor.rgb *= mix(0.75, 1.1, sm.b);"); };
      const s = new THREE.Sprite(m); s.userData = { base: new THREE.Vector3(p[0], p[1], p[2]), t: i / 12 }; scene.add(s); smokes.push(s); } }
  const banners = [];
  fetch("models/menu5-meta.json").then((r) => r.json()).then((meta) => {
    (meta.flags || []).forEach((f, i) => {
      const geo = new THREE.PlaneGeometry(4.2, 2.8, 24, 14); geo.translate(2.1, -1.4, 0);
      const m = bannerMaterial(hex(i % 3 === 0 ? "#1f3d7a" : "#8f1f17"), 3.0);
      const b = new THREE.Mesh(geo, m); b.position.set(f[0], f[1] + 4.6, f[2]); b.rotation.y = 0.6 + (i * 0.37) % 0.5; world.add(b); banners.push(b);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 5.2, 6), goldMat); pole.position.set(f[0], f[1] + 2.4, f[2]); world.add(pole);
    });
    const trees = meta.trees || [];
    const tt = texLoader.load("tex3/fir_atlas.png"); tt.colorSpace = THREE.SRGBColorSpace; tt.anisotropy = 4;
    const tm = new THREE.MeshStandardMaterial({ map: tt, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95, metalness: 0, color: hex("#d8d0b0") });
    tm.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aVar;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vec2((uv.x + aVar) * 0.25, uv.y);"); };
    const q = new THREE.PlaneGeometry(1, 1); q.translate(0, 0.5, 0);
    const tree = mergeGeometries([0, Math.PI / 3, 2 * Math.PI / 3].map((a) => q.clone().rotateY(a)));
    const im = new THREE.InstancedMesh(tree, tm, trees.length); im.castShadow = true; im.receiveShadow = true;
    const v = new Float32Array(trees.length); const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
    trees.forEach((t, i) => { const h = 13 * t[3], wdt = h * 0.5; S.set(wdt, h, wdt); Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i * 2.39) % 6.28); P.set(t[0], t[1] - 0.5, t[2]);
      M4.compose(P, Q, S); im.setMatrixAt(i, M4); v[i] = i % 4; C.setRGB(0.86 + ((i * 7) % 10) * 0.014, 0.9 + ((i * 13) % 10) * 0.01, 0.82 + ((i * 3) % 10) * 0.012); im.setColorAt(i, C); });
    tree.setAttribute("aVar", new THREE.InstancedBufferAttribute(v, 1)); world.add(im);
    (meta.smoke || []).forEach((p) => smokeFrom(p));
  });

  const fx = makeComposer(scene, camera, { ao: false, bloom: 0.3, bloomThreshold: 3.0 });
  fx.bloom.radius = 0.55;
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ",
    fragmentShader: "uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c=texture2D(tDiffuse,vUv); float l=dot(c.rgb,vec3(0.2126,0.7152,0.0722)); vec3 sh=vec3(0.93,0.98,1.06), hi=vec3(1.07,1.0,0.9); c.rgb*=mix(sh,hi,smoothstep(0.15,0.8,l)); c.rgb=mix(vec3(l),c.rgb,1.08); c.rgb*=mix(vec3(1.0),vec3(0.80,0.90,1.10),smoothstep(0.55,1.0,vUv.y)); float v=smoothstep(1.15,0.35,length(vUv-0.5)*1.25); c.rgb*=mix(0.72,1.0,v); gl_FragColor=c; }" });
  fx.c.insertPass(grade, fx.c.passes.length - 1);
  function stats() {
    let tris = 0, meshes = 0; scene.traverse((o) => { if (!o.isMesh || !o.visible) return; meshes++; const g = o.geometry; const n = g.index ? g.index.count : g.attributes.position.count; tris += (n / 3) * (o.isInstancedMesh ? o.count : 1); });
    const seen = new Set(); let tb = 0, ktx = 0;
    Object.values(T3C).forEach((t) => { if (t.userData.bytes) { ktx += t.userData.bytes; } });
    scene.traverse((o) => { if (!o.material || SCANS.indexOf(o) < 0) return; const m = o.material; ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap"].forEach((k) => { const t = m[k]; if (!t || seen.has(t.uuid)) return; seen.add(t.uuid);
      if (t.mipmaps && t.mipmaps.length && t.mipmaps[0].data) tb += t.mipmaps.reduce((a, mm) => a + mm.data.byteLength, 0); else if (t.image && t.image.width) tb += t.image.width * t.image.height * 4 * 1.33; }); });
    let lights = 0; scene.traverse((o) => { if (o.isLight) lights++; });
    return { sceneTriangles: Math.round(tris), meshes, lights, shadowMaps: 1, ktxTileMB: +(ktx / 1048576).toFixed(1), scanTexMB: +(tb / 1048576).toFixed(1), frameTriangles: LAST.tri, frameCalls: LAST.calls, loaded: !!window.__menuLoaded };
  }
  window.__MENU = { scene, camera, sea, skyDome, sunDisc, mists, fx, key, stats, setExposure(v) { EXPO = v; } };
  let t0 = 0, EXPO = 0.78; const lookV = new THREE.Vector3();
  let pitch = -3 * Math.PI / 180;
  return {
    resize(W, H) { const a = W / H; const k = Math.max(0, Math.min(1, (a - 0.5) / 1.3)); camera.aspect = a; camera.fov = 68 - 16 * k; pitch = (-3 + 7 * k) * Math.PI / 180; /* sky headroom above the spires for the centred title */ camera.updateProjectionMatrix(); fx.resize(W, H); },
    update(dt) { t0 += dt;
      const yaw = Math.sin(t0 * 0.04) * 0.006, bob = Math.sin(t0 * 0.055) * 0.6;
      camera.position.set(CAM.x + Math.sin(t0 * 0.03) * 1.2, CAM.y + bob, CAM.z);
      lookV.set(Math.sin(yaw), Math.tan(pitch + Math.sin(t0 * 0.045) * 0.002), -Math.cos(yaw)).add(camera.position); camera.lookAt(lookV);
      const dbg = window.__MENU && window.__MENU.dbg; if (dbg) { camera.position.fromArray(dbg.p); camera.lookAt(new THREE.Vector3().fromArray(dbg.l)); }
      sunDisc.position.copy(camera.position).addScaledVector(sunDir, SUND); skyDome.position.copy(camera.position); wT.value = t0; skyMat.uniforms.uT.value = t0;
      mists.forEach((m) => { m.position.x += m.userData.v * dt; if (m.position.x > 260) m.position.x = -260; });
      banners.forEach((b) => (b.material.userData.t.value = t0));
      const fc = new THREE.Vector3(-120 + ((t0 * 7) % 360), 118 + Math.sin(t0 * 0.3) * 5, -300 + Math.sin(t0 * 0.12) * 30);
      birds.forEach((b) => { b.position.copy(fc).add(b.userData.o); const f = Math.sin(t0 * 7 + b.userData.p) * 0.6; const ps = b.geometry.attributes.position; ps.setY(1, f); ps.setY(4, f); ps.needsUpdate = true; b.rotation.y = -Math.PI / 2; });
      smokes.forEach((s) => { s.userData.t = (s.userData.t + dt * 0.05) % 1; const k = s.userData.t; s.position.copy(s.userData.base).add(new THREE.Vector3(k * 10, k * 20, -k * 3)); s.scale.setScalar(1.5 + k * 6); s.material.opacity = Math.sin(Math.PI * k) * 0.26; s.material.rotation = k * 2; });
    },
    render() { const e = renderer.toneMappingExposure; renderer.toneMappingExposure = EXPO; fx.c.render(); renderer.toneMappingExposure = e; },
  };
})();
stages.menu = MENU;

function bannerMaterial(color, amp) {
  const m = new THREE.MeshPhysicalMaterial({ color, side: THREE.DoubleSide, roughness: 0.85, sheen: 0.9, sheenColor: color.clone().multiplyScalar(1.5), sheenRoughness: 0.7,
    map: tex("cloth_albedo", true, 3), normalMap: tex("cloth_normal", false, 3) });
  const t = { value: 0 }; m.userData.t = t; const A = { value: amp || 1 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = t; s.uniforms.uA = A;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT; uniform float uA;\nvec3 wave(vec3 p, vec2 uv){ float a=uv.x; float w=sin(a*7.0-uT*3.2+uv.y*1.5)*0.6+sin(a*13.0-uT*5.1+uv.y*3.0)*0.25; p.z+=w*a*0.18*uA*(1.0+0.3*sin(uT*0.7)); p.y-=a*a*0.05*uA*(1.0-0.5*abs(sin(uT*0.9))); return p; }")
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n{ vec3 p0=wave(position,uv); vec3 px=wave(position+vec3(0.01,0.0,0.0),uv+vec2(0.01,0.0)); vec3 py=wave(position+vec3(0.0,0.01,0.0),uv+vec2(0.0,0.01)); objectNormal=normalize(cross(px-p0,py-p0)); }")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed=wave(position,uv);");
  };
  return m;
}

/* ------------------------------------------------------------------ KINGDOM: waving banner and turning enamel crest */
const KG = (() => {
  const scene = new THREE.Scene(); scene.environment = envTex; scene.environmentIntensity = 0.9;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  scene.background = null;
  const back = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    uniforms: { c: { value: hex("#2b323d") } },
    vertexShader: "varying vec3 vp; void main(){ vp=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ",
    fragmentShader: "uniform vec3 c; varying vec3 vp; void main(){ float y=vp.y; vec3 col=mix(c*0.35,c*1.1,smoothstep(-0.4,0.6,y)); gl_FragColor=vec4(col,1.0);} " }));
  scene.add(back);
  const key = new THREE.DirectionalLight(hex("#fff0dc"), 3.2); key.position.set(2, 3, 4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); key.shadow.radius = 5;
  const rim = new THREE.DirectionalLight(hex("#cfd8ff"), 2.2); rim.position.set(-3, 2, -3);
  const fill = new THREE.DirectionalLight(hex("#ffd2a0"), 0.6); fill.position.set(-2, 0.5, 3);
  scene.add(key, rim, fill);
  // banner on a pole
  const geo = new THREE.PlaneGeometry(1.5, 2.3, 60, 80); geo.translate(0.75, -1.15, 0);
  const banner = new THREE.Mesh(geo, bannerMaterial(hex("#ECC94F"))); banner.castShadow = true; banner.receiveShadow = true;
  const poleMat = new THREE.MeshStandardMaterial({ color: hex("#c9a45a"), metalness: 1, roughness: 0.3, roughnessMap: tex("metal_rough", false, 1) });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.4, 24), poleMat); pole.position.set(-0.04, -0.6, 0);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.7, 16), poleMat); bar.rotation.z = Math.PI / 2; bar.position.set(0.75, 1.03, 0.02);
  const fin = new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 16), poleMat); fin.position.set(-0.04, 1.15, 0);
  const bgroup = new THREE.Group(); bgroup.add(banner, pole, bar, fin); bgroup.position.set(-1.05, 0.75, -0.8); scene.add(bgroup);
  // crest
  const crestGroup = new THREE.Group(); crestGroup.position.set(0.5, -0.35, 0.5); crestGroup.scale.setScalar(0.95); scene.add(crestGroup);
  const SH = {
    human: "M10 8H90V58Q90 98 50 114Q10 98 10 58Z", dwarf: "M8 32L18 22H82L92 32V88L82 98H18L8 88Z", tiefling: "M50 6L92 30V108H8V30Z",
    elf: "M50 4Q94 40 90 70Q84 100 50 116Q16 100 10 70Q6 40 50 4Z", dragon: "ELLIPSE", orc: "CIRCLE" };
  function shapeFrom(race, inset) {
    const s = new THREE.Shape();
    if (race === "dragon") { s.absellipse(50, 60, 46 - inset, 38 - inset, 0, Math.PI * 2, false, 0); return s; }
    if (race === "orc") { s.absarc(50, 62, 44 - inset, 0, Math.PI * 2, false); return s; }
    const tok = SH[race].match(/[MLHVQZ]|-?[\d.]+/g); let i = 0, x = 0, y = 0; const c = 50, cy = 60, k = (100 - inset * 2) / 100;
    const P = (px, py) => [(px - c) * k + c, (py - cy) * k + cy];
    while (i < tok.length) { const t = tok[i++];
      if (t === "M") { x = +tok[i++]; y = +tok[i++]; s.moveTo(...P(x, y)); }
      else if (t === "L") { x = +tok[i++]; y = +tok[i++]; s.lineTo(...P(x, y)); }
      else if (t === "H") { x = +tok[i++]; s.lineTo(...P(x, y)); }
      else if (t === "V") { y = +tok[i++]; s.lineTo(...P(x, y)); }
      else if (t === "Q") { const qx = +tok[i++], qy = +tok[i++]; x = +tok[i++]; y = +tok[i++]; s.quadraticCurveTo(...P(qx, qy), ...P(x, y)); }
      else if (t === "Z") s.closePath(); }
    return s;
  }
  function charge(race) {
    const s = new THREE.Shape(), shapes = [s];
    if (race === "human") { s.absarc(50, 44, 19, 0, Math.PI * 2, false); const hole = new THREE.Path(); hole.absarc(50, 44, 7, 0, Math.PI * 2, true); s.holes.push(hole);
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, t = new THREE.Shape(); const cx = 50 + Math.sin(a) * 23, cy = 44 - Math.cos(a) * 23;
        const ca = Math.cos(a), sa = Math.sin(a); const pts = [[-5, -6], [5, -6], [5, 6], [-5, 6]].map(([u, v]) => [cx + u * ca - v * sa, cy + u * sa + v * ca]);
        t.moveTo(...pts[0]); pts.slice(1).forEach((p) => t.lineTo(...p)); t.closePath(); shapes.push(t); } }
    else if (race === "dwarf") { s.moveTo(50, 64); s.lineTo(60, 70); s.lineTo(60, 82); s.lineTo(50, 88); s.lineTo(40, 82); s.lineTo(40, 70); s.closePath(); }
    else if (race === "tiefling") { s.moveTo(26, 34); s.lineTo(74, 34); s.lineTo(66, 50); s.lineTo(34, 50); s.closePath(); }
    else if (race === "elf") { s.moveTo(50, 64); s.quadraticCurveTo(18, 58, 24, 34); s.quadraticCurveTo(44, 36, 50, 64); const r = new THREE.Shape(); r.moveTo(50, 64); r.quadraticCurveTo(82, 58, 76, 34); r.quadraticCurveTo(56, 36, 50, 64); shapes.push(r);
      const st = new THREE.Shape(); st.moveTo(46, 58); st.lineTo(54, 58); st.lineTo(54, 102); st.lineTo(46, 102); st.closePath(); shapes.push(st); }
    else if (race === "dragon") { s.moveTo(14, 92); s.quadraticCurveTo(30, 80, 46, 84); s.lineTo(42, 66); s.quadraticCurveTo(36, 46, 44, 34); s.lineTo(70, 30); s.lineTo(88, 40); s.lineTo(74, 48); s.lineTo(60, 52); s.quadraticCurveTo(62, 70, 70, 86); s.quadraticCurveTo(40, 96, 14, 92); }
    else { s.moveTo(38, 100); s.lineTo(38, 70); s.quadraticCurveTo(34, 46, 46, 30); s.lineTo(50, 22); s.lineTo(56, 30); s.quadraticCurveTo(66, 40, 62, 52); s.lineTo(70, 62); s.lineTo(66, 70); s.lineTo(62, 100); s.closePath(); }
    return shapes;
  }
  const LIGHT = { human: "#CDD5DE", dwarf: "#F2F2EE", tiefling: "#F0E27A", elf: "#E9F2C4", dragon: "#DCDDDA", orc: "#F6E8D6" };
  const TRIM = { human: "#E3D9C4", dwarf: "#E3D9C4", tiefling: "#DABDBD", elf: "#E3D9C4", dragon: "#81D5A1", orc: "#EFBA7B" };
  const BAN = { human: "#ECC94F", dwarf: "#24478E", tiefling: "#A1301C", elf: "#5AA742", dragon: "#1F5648", orc: "#4A2610" };
  let crest = null;
  function build(race) {
    if (crest) { crestGroup.remove(crest); crest.traverse((o) => o.geometry && o.geometry.dispose()); }
    crest = new THREE.Group();
    const s = 0.012;
    const ext = (shape, depth, bevel) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 6, curveSegments: 48 }); g.translate(-50, -60, 0); g.scale(s, -s, s); g.computeVertexNormals(); return g; };
    const rimMat = new THREE.MeshStandardMaterial({ color: hex(TRIM[race]), metalness: 1, roughness: 0.28, roughnessMap: tex("metal_rough", false, 1), normalMap: tex("metal_normal", false, 1) });
    const enamel = new THREE.MeshPhysicalMaterial({ color: hex(BAN[race]).multiplyScalar(0.55), roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08, metalness: 0.1 });
    const chMat = new THREE.MeshStandardMaterial({ color: hex(LIGHT[race]), metalness: 1, roughness: 0.22, roughnessMap: tex("metal_rough", false, 1) });
    const backM = new THREE.Mesh(ext(shapeFrom(race, 0), 6, 2.2), rimMat);
    const field = new THREE.Mesh(ext(shapeFrom(race, 6), 2, 1.2), enamel); field.position.z = 0.075;
    const ch = new THREE.Mesh(ext(charge(race), 3, 1.0), chMat); ch.position.z = 0.11;
    [backM, field, ch].forEach((m) => { m.castShadow = true; m.receiveShadow = true; crest.add(m); });
    crestGroup.add(crest);
    const c = hex(BAN[race]); banner.material.color.copy(c); banner.material.sheenColor.copy(c).multiplyScalar(1.5);
    back.material.uniforms.c.value.copy(c).lerp(hex("#2b323d"), 0.6);
  }
  const fx = makeComposer(scene, camera, { ao: true, bloom: 0.4, bloomThreshold: 0.8, aoRadius: 0.3 });
  let t0 = 0;
  return {
    resize(W, H) { camera.aspect = W / H; camera.updateProjectionMatrix(); fx.resize(W, H); if (fx.ao) fx.ao.setSize(W * renderer.getPixelRatio(), H * renderer.getPixelRatio()); },
    update(dt) { t0 += dt; banner.material.userData.t.value = t0; if (crest) { crest.rotation.y = Math.sin(t0 * 0.6) * 0.6; crest.rotation.x = Math.sin(t0 * 0.4) * 0.06; }
      const asp = camera.aspect; camera.position.set(0, 0.25, asp < 1 ? 7.6 : 6.2); camera.lookAt(-0.1, 0.1, 0); },
    render() { fx.c.render(); }, set(race) { build(race); },
  };
})();
stages.kingdom = KG;

/* ------------------------------------------------------------------ public API */
function attach(el, m) {
  host = el; mode = m; el.appendChild(canvas); size();
  if (!running) { running = true; clock.getDelta(); requestAnimationFrame(loop); }
}
function detach() { if (canvas.parentNode) canvas.parentNode.removeChild(canvas); host = null; running = false; }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && running) clock.getDelta(); });
// touch: drag to turn the character, pinch to zoom
let px = null, pinch = null;
canvas.addEventListener("pointerdown", (e) => { if (mode !== "char") return; px = e.clientX; CH.dragStart(); canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", (e) => { if (mode !== "char" || px === null || pinch) return; const dx = (e.clientX - px) / Math.max(1, w); px = e.clientX; CH.drag(dx * 60); });
canvas.addEventListener("pointerup", () => { px = null; CH.dragEnd(); });
canvas.addEventListener("pointercancel", () => { px = null; CH.dragEnd(); });
canvas.addEventListener("touchstart", (e) => { if (e.touches.length === 2) pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); }, { passive: true });
canvas.addEventListener("touchmove", (e) => { if (pinch && e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); CH.zoomBy(d / pinch); pinch = d; } }, { passive: true });
canvas.addEventListener("touchend", () => { pinch = null; });
window.S3D = {
  attach, detach, char: CH, kingdom: KG,
  info() { return { triangles: LAST.tri, calls: LAST.calls, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, textureMB: Math.round(TEXMEM.bytes / 1048576), dpr: renderer.getPixelRatio(), avgFps: FT.frames ? Math.round(FT.frames / FT.sum * 10) / 10 : 0, worstMs: Math.round(FT.worst * 1000), slowFrames: FT.slow, byMode: Object.fromEntries(Object.entries(FT.byMode).map(([k, v]) => [k, Math.round(v.frames / v.sum * 10) / 10])) }; },
  resetPerf() { FT.frames = 0; FT.sum = 0; FT.worst = 0; FT.slow = 0; FT.byMode = {}; },
  snapshot() { const st = stages[mode]; if (!st) return null; st.render(); return canvas.toDataURL("image/jpeg", 0.9); },
};
window.dispatchEvent(new Event("s3d:ready"));
