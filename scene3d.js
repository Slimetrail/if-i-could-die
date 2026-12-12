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

/* ------------------------------------------------------------------ MENU (golden-hour landscape, castle and city) */
const MENU = (() => {
  // Golden-hour castle and walled town. Real CC0 assets (Poly Haven), HDRI sky, PBR, height mist, layered clouds, life.
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 1, 9000);
  const T3C = {}; const T3 = (n, srgb, rep) => { const ck = n + "|" + (rep || 1); if (T3C[ck]) return T3C[ck]; const t = T3C[ck] = new THREE.CompressedTexture(); ktx2.load("tex3/" + n + ".ktx2", (k) => { (window.__t3 = window.__t3 || []).push(n + ':' + k.mipmaps.length + ':' + k.format); t.copy(k); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep, rep); t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; TEXMEM.bytes += k.mipmaps.reduce((a, m) => a + m.data.byteLength, 0); });
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep, rep);
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t; };
  const pbr = (n, rep, extra) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map: T3(n + "_diffuse", true, rep), normalMap: T3(n + "_nor_gl", false, rep),
    roughnessMap: T3(n + "_arm", false, rep), aoMap: T3(n + "_arm", false, rep), metalness: 0, roughness: 1 }, extra || {})); return m; };
  // camera framing: castle upper middle, town below right
  const CAM = new THREE.Vector3(10, 62, 30), LOOK = new THREE.Vector3(70, 96, -470);
  // sun: HDRI sun sits at u=0.5999, elevation ~6 deg. Put it left of the castle in view.
  const SUN_EL = 6.2 * Math.PI / 180;
  const viewDir = LOOK.clone().sub(CAM).setY(0).normalize();
  const sunAz = Math.atan2(viewDir.z, viewDir.x) - 0.105;
  const sunDir = new THREE.Vector3(Math.cos(sunAz) * Math.cos(SUN_EL), Math.sin(SUN_EL), Math.sin(sunAz) * Math.cos(SUN_EL));
  const PHI0 = (0.59985 - 0.5) * Math.PI * 2;
  const rotY = PHI0 - sunAz;
  scene.backgroundRotation.set(0, rotY, 0); scene.environmentRotation.set(0, rotY, 0);
  scene.backgroundIntensity = 0.62; scene.environmentIntensity = 0.55;
  new RGBELoader().load("hdri/qwantani_sunset_puresky_4k.hdr", (hdr) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping; scene.background = hdr;
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(hdr).texture; pm.dispose();
  });
  // lights: cool fill first, then the warm low sun as key (casts the long shadows), then a warm bounce
  const fill = new THREE.HemisphereLight(hex("#7d93b8"), hex("#3a3226"), 0.55);
  const sun = new THREE.DirectionalLight(hex("#ffb26b"), 4.2);
  sun.position.copy(sunDir).multiplyScalar(900).add(new THREE.Vector3(60, 80, -380)); sun.target.position.set(60, 80, -380);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -260, right: 260, top: 200, bottom: -200, near: 100, far: 2000 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6; sun.shadow.radius = 3;
  const bounce = new THREE.DirectionalLight(hex("#ff9a5c"), 0.35); bounce.position.set(-sunDir.x, 0.3, -sunDir.z).multiplyScalar(500);
  scene.add(fill, sun, sun.target, bounce);
  // atmospheric perspective: warm exponential fog, tuned toward the sun colour
  scene.fog = new THREE.FogExp2(hex("#8f6f5e"), 0.00028);
  const world = new THREE.Group(); scene.add(world);
  // terrain: three PBR layers blended by painted weights (R grass, G rock, B forest floor) + macro variation
  const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: false, roughness: 1, metalness: 0 });
  const TL = { g: ["aerial_grass_rock"], r: ["rocky_terrain_02"], f: ["forrest_ground_01"] };
  const tg = { gd: T3("aerial_grass_rock_diffuse", true), gn: T3("aerial_grass_rock_nor_gl"), ga: T3("aerial_grass_rock_arm"),
    rd: T3("rocky_terrain_02_diffuse", true), rn: T3("rocky_terrain_02_nor_gl"), ra: T3("rocky_terrain_02_arm"),
    fd: T3("forrest_ground_01_diffuse", true), fn: T3("forrest_ground_01_nor_gl"), fa: T3("forrest_ground_01_arm") };
  terrainMat.map = tg.gd; terrainMat.normalMap = tg.gn; terrainMat.roughnessMap = tg.ga;
  terrainMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tRd: { value: tg.rd }, tRn: { value: tg.rn }, tRa: { value: tg.ra }, tFd: { value: tg.fd }, tFn: { value: tg.fn }, tFa: { value: tg.fa } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 color;\nvarying vec4 vW; varying vec3 vWP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = color; vWP = (modelMatrix * vec4(position,1.0)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D tRd,tRn,tRa,tFd,tFn,tFa; varying vec4 vW; varying vec3 vWP;\nfloat h21(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5);} float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}\nvec3 W(){ vec3 w=max(vW.rgb,0.0); return w/max(w.r+w.g+w.b,1e-3);} ")
      .replace("#include <map_fragment>", "vec3 w3=W(); vec2 uvA=vMapUv, uvB=vMapUv*0.23; float mac=vn(vWP.xz*0.012)*0.6+vn(vWP.xz*0.05)*0.4;\nvec4 cg=mix(texture2D(map,uvA),texture2D(map,uvB),0.35), cr=texture2D(tRd,uvA*0.7), cf=texture2D(tFd,uvA);\nvec4 texelColor=cg*w3.r+cr*w3.g+cf*w3.b; texelColor.rgb*=mix(0.78,1.18,mac); diffuseColor*=texelColor;")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=roughness; roughnessFactor*=(texture2D(roughnessMap,vRoughnessMapUv).g*w3.r+texture2D(tRa,vRoughnessMapUv*0.7).g*w3.g+texture2D(tFa,vRoughnessMapUv).g*w3.b);")
      .replace("#include <normal_fragment_maps>", "vec3 mapN=(texture2D(normalMap,vNormalMapUv).xyz*w3.r+texture2D(tRn,vNormalMapUv*0.7).xyz*w3.g+texture2D(tFn,vNormalMapUv).xyz*w3.b)*2.0-1.0; mapN.xy*=normalScale; normal=normalize(tbn*mapN);");
  };
  // parallax occlusion mapping on the fort stone (height map from the asset)
  const fortDisp = T3("fort_wall_disp", false);
  function addPOM(m) {
    m.onBeforeCompile = (s) => {
      s.uniforms.tDisp = { value: fortDisp }; s.uniforms.pomScale = { value: 0.035 };
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vVPos;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvVPos = (modelViewMatrix*vec4(position,1.0)).xyz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D tDisp; uniform float pomScale; varying vec3 vVPos;\nvec2 pomUV(vec2 uv, vec3 vdirT){ float n=mix(24.0,8.0,abs(vdirT.z)); float ls=1.0/n; float cd=0.0; vec2 P=vdirT.xy/max(vdirT.z,0.15)*pomScale; vec2 du=P/n; vec2 cuv=uv; float h=1.0-texture2D(tDisp,cuv).r; for(int i=0;i<24;i++){ if(float(i)>=n||cd>=h) break; cuv-=du; h=1.0-texture2D(tDisp,cuv).r; cd+=ls; } vec2 puv=cuv+du; float a=h-cd, b=(1.0-texture2D(tDisp,puv).r)-cd+ls; float wt=a/(a-b); return mix(cuv,puv,wt); }")
        .replace("void main() {", "void main() {\n#ifdef USE_MAP\n vec3 _q0=dFdx(-vVPos), _q1=dFdy(-vVPos); vec2 _st0=dFdx(vMapUv), _st1=dFdy(vMapUv); vec3 _N=normalize(vNormal); vec3 _q1p=cross(_q1,_N), _q0p=cross(_N,_q0); vec3 _T=_q1p*_st0.x+_q0p*_st1.x; vec3 _B=_q1p*_st0.y+_q0p*_st1.y; float _d=max(dot(_T,_T),dot(_B,_B)); float _sc=_d==0.0?0.0:inversesqrt(_d); mat3 _tbn=mat3(_T*_sc,_B*_sc,_N); vec3 _vd=normalize(-vVPos)*_tbn; vec2 pUV=pomUV(vMapUv,_vd);\n#endif");
      // apply the parallax uv to colour, normal and roughness lookups
      s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "vec4 sampledDiffuseColor = texture2D( map, pUV ); diffuseColor *= sampledDiffuseColor;")
        .replace("#include <normal_fragment_maps>", "vec3 mapN = texture2D( normalMap, pUV ).xyz * 2.0 - 1.0; mapN.xy *= normalScale; normal = normalize( tbn * mapN );")
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughness; roughnessFactor *= texture2D( roughnessMap, pUV ).g;");
    };
  }
  const banners = [];
  gltf.load("models/menu3.glb", (g) => {
    g.scene.traverse((o) => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true;
      const n = o.material.name || ""; const on = o.name || "";
      if (on === "Terrain") { o.material = terrainMat; o.castShadow = false; }
      else if (n === "RoofSlate" || /^CastleRoofs/.test(on)) o.material = pbr("grey_roof_tiles", 1);
      else if (n === "RoofClay" || /^TownRoofs/.test(on)) o.material = pbr("clay_roof_tiles_02", 1);
      else if (n === "Street" || /^Streets/.test(on)) { o.material = pbr("cobblestone_floor_01", 1); o.castShadow = false; }
      else if (n === "Plaster" || /^TownWalls/.test(on)) o.material = pbr("plastered_stone_wall", 1);
      else if (/wall_1$/.test(n)) { o.material.aoMapIntensity = 1; addPOM(o.material); o.material.needsUpdate = true; }
      else if (o.material.map) { o.material.envMapIntensity = 1; }
      if (o.geometry.attributes.uv && !o.geometry.attributes.uv1) o.geometry.setAttribute("uv1", o.geometry.attributes.uv);
    });
    world.add(g.scene);
  });
  // banners on the castle tower roofs (cloth with fabric normal map, waving)
  const TOWERS = [[-31, 351], [31, 351], [-31, 289], [31, 289], [4, 326]];
  fetch("models/menu3-meta.json").then((r) => r.json()).then((meta) => {
    (meta.flags || []).forEach((f, i) => {
      const geo = new THREE.PlaneGeometry(5, 3.4, 30, 18); geo.translate(2.5, -1.7, 0);
      const m = bannerMaterial(hex(i % 2 ? "#8f1f17" : "#1f3d7a"), 3.2); m.normalMap = T3("rough_linen_nor_gl", false, 2); m.map = T3("rough_linen_diffuse", true, 2);
      const b = new THREE.Mesh(geo, m); b.castShadow = true; b.position.set(f[0], f[1], f[2]); b.rotation.y = -0.9 + (i * 0.37) % 0.6; world.add(b); banners.push(b);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 7, 8), new THREE.MeshStandardMaterial({ color: hex("#3b2e22"), roughness: 0.7 }));
      pole.position.set(f[0], f[1] - 2.5, f[2]); world.add(pole);
    });
    // forest: 3-view impostor cards, 4 variations, instanced (one draw for all trees)
    const trees = meta.trees || [];
    const tt = texLoader.load("tex3/fir_atlas.png"); tt.colorSpace = THREE.SRGBColorSpace; tt.anisotropy = 4;
    const tm = new THREE.MeshStandardMaterial({ map: tt, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 });
    tm.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aVar;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vec2((uv.x + aVar) * 0.25, uv.y);"); };
    const q = new THREE.PlaneGeometry(1, 1); q.translate(0, 0.5, 0);
    const parts = [0, Math.PI / 3, 2 * Math.PI / 3].map((a) => q.clone().rotateY(a));
    const tree = mergeGeometries(parts);
    const im = new THREE.InstancedMesh(tree, tm, trees.length); im.castShadow = true; im.receiveShadow = true;
    const v = new Float32Array(trees.length); const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
    trees.forEach((t, i) => { const h = 15 * t[3], wdt = h * 0.5; S.set(wdt, h, wdt); Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i * 2.39) % 6.28); P.set(t[0], t[1] - 0.5, t[2]);
      M4.compose(P, Q, S); im.setMatrixAt(i, M4); v[i] = i % 4; C.setRGB(0.86 + ((i * 7) % 10) * 0.014, 0.9 + ((i * 13) % 10) * 0.01, 0.82 + ((i * 3) % 10) * 0.012); im.setColorAt(i, C); });
    tree.setAttribute("aVar", new THREE.InstancedBufferAttribute(v, 1)); world.add(im);
    // chimney smoke from the town
    (meta.smoke || []).forEach((p) => smokeFrom(p));
  });
  const waterMat = new THREE.MeshStandardMaterial({ color: hex("#0d2433"), roughness: 0.13, metalness: 0.0, envMapIntensity: 0.85 });
  const wT = { value: 0 };
  waterMat.onBeforeCompile = (s) => {
    s.uniforms.uT = wT;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP2;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWP2=(modelMatrix*vec4(position,1.0)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uT; varying vec3 vWP2;\nfloat wh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);} float wn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+1.),f.x),f.y);}")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n{ vec2 p=vWP2.xz-floor(cameraPosition.xz/512.0)*512.0; float dist=length(vWP2-cameraPosition); float fade=1.0/(1.0+dist*0.0025); vec2 g=vec2(0.0);\n" +
        " for(int i=0;i<7;i++){ float fi=float(i); float a=fi*1.7+0.3; vec2 d=vec2(cos(a),sin(a)); float f=0.035*pow(1.75,fi); float A=0.9/pow(1.9,fi); g+=d*cos(dot(d,p)*f+uT*(0.6+fi*0.35))*f*A*8.0; }\n" +
        " float e=0.6; vec2 q=p*0.35+uT*0.15; g+=vec2(wn(q+vec2(e,0.))-wn(q-vec2(e,0.)), wn(q+vec2(0.,e))-wn(q-vec2(0.,e)))*0.35;\n" +
        " vec3 nw=normalize(vec3(-g.x*fade*0.22,1.0,-g.y*fade*0.22)); if(any(isnan(nw))||any(isinf(nw))) nw=vec3(0.0,1.0,0.0); normal=normalize((viewMatrix*vec4(nw,0.0)).xyz); }");
  };
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000, 1, 1), waterMat); sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0, -3000); sea.receiveShadow = true; scene.add(sea);
  // layered clouds: procedural fbm cards at three depths. Density is sampled again toward the sun so edges facing it
  // light up (silver lining) and the far side stays cool grey-violet. The noise drifts, so the clouds move and change shape.
  const clouds = [];
  const cloudVS = "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ";
  const cloudFS = "uniform float uT, uSeed, uOp; uniform vec2 uSun; uniform vec3 uLit, uShade; varying vec2 vUv;\n" +
    "float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}\n" +
    "float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}\n" +
    "float D(vec2 uv){ vec2 p=uv*vec2(3.0,7.0)+vec2(uSeed*13.1,uSeed*7.3)+vec2(uT*0.010,0.); p.y+=sin(p.x*0.9+uSeed)*0.6; float e=1.-smoothstep(0.2,1.0,length((uv-.5)*vec2(2.,2.4))); float st=fbm(vec2(p.x*0.35,p.y*1.6)+fbm(p*0.5+uT*0.003)*1.2); return clamp((st-0.50+e*0.30)*2.6,0.,1.)*e*0.85; }\n" +
    "void main(){ float d=D(vUv); if(d<0.01) discard; float dl=D(vUv+uSun*0.035); float lit=clamp(0.55+(d-dl)*3.0,0.,1.); float rim=smoothstep(0.35,0.0,d)*0.6;\n" +
    " vec3 c=mix(uShade,uLit,clamp(lit+rim,0.,1.)); gl_FragColor=vec4(c, d*uOp); }";
  for (let L = 0; L < 3; L++) for (let i = 0; i < 14; i++) {
    const d = 900 + L * 700 + Math.random() * 500, a = sunAz + (Math.random() - 0.5) * 1.6;
    const toward = Math.max(0, Math.cos(a - sunAz));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false,
      uniforms: { uT: { value: 0 }, uSeed: { value: Math.random() * 10 }, uOp: { value: 0.75 + Math.random() * 0.25 },
        uSun: { value: new THREE.Vector2(Math.sign(Math.sin(sunAz - a)) * 0.9, -0.45).normalize() },
        uLit: { value: new THREE.Color(1.0, 0.70 + 0.1 * (1 - toward), 0.45 + 0.25 * (1 - toward)).multiplyScalar(0.75 + 0.7 * toward) },
        uShade: { value: new THREE.Color(0.26, 0.24, 0.34).multiplyScalar(0.9 + 0.3 * toward) } },
      vertexShader: cloudVS, fragmentShader: cloudFS });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); const w = 500 + Math.random() * 600 + L * 300;
    s.scale.set(w * 1.4, w * 0.3, 1); s.position.set(CAM.x + Math.cos(a) * d, 110 + L * 90 + Math.random() * 120, CAM.z + Math.sin(a) * d); s.lookAt(CAM.x, s.position.y * 0.6, CAM.z);
    s.userData.v = 2 + Math.random() * 3 + L; s.userData.a = a; s.userData.d = d; s.renderOrder = -10 + L; scene.add(s); clouds.push(s);
  }
  // sun disc glow (additive), placed on the HDRI's sun so the low sun reads clearly through the haze
  const glowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, "rgba(255,250,235,1)"); gr.addColorStop(0.06, "rgba(255,236,190,1)"); gr.addColorStop(0.12, "rgba(255,190,120,0.55)"); gr.addColorStop(0.4, "rgba(255,140,70,0.16)"); gr.addColorStop(1, "rgba(255,120,60,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true, color: new THREE.Color(1.6, 1.3, 1.0) }));
  sunGlow.scale.setScalar(300); sunGlow.renderOrder = -20; scene.add(sunGlow);
  // valley mist: soft horizontal cards between castle, town and the hills
  const mistTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, "rgba(255,240,225,0.55)"); gr.addColorStop(1, "rgba(255,240,225,0)"); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const mists = [];
  for (let i = 0; i < 22; i++) { const m = new THREE.MeshBasicMaterial({ map: mistTex, transparent: true, depthWrite: false, opacity: 0.1, color: hex("#f2c9a5") });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); p.rotation.x = -Math.PI / 2; const sz = 160 + Math.random() * 220; p.scale.set(sz * 1.8, sz, 1);
    p.position.set(-400 + Math.random() * 600, 6 + Math.random() * 30, -250 - Math.random() * 900); p.userData.v = 1 + Math.random() * 2; scene.add(p); mists.push(p); }
  // birds: a small flock drifting in loose V formation, wings flapping
  const birdGeo = new THREE.BufferGeometry(); birdGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0, -1, 0.1, -0.4, 0, 0, 0.6, 0, 0, 0, 1, 0.1, -0.4, 0, 0, 0.6]), 3));
  const birdMat = new THREE.MeshBasicMaterial({ color: hex("#20160f"), side: THREE.DoubleSide, fog: true });
  const birds = []; for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(birdGeo.clone(), birdMat); b.scale.setScalar(1.6); b.userData.o = new THREE.Vector3(-(i % 2 ? 1 : -1) * Math.ceil(i / 2) * 5, Math.ceil(i / 2) * 0.6, Math.ceil(i / 2) * 5); b.userData.p = Math.random() * 6; scene.add(b); birds.push(b); }
  // smoke
  const smokeTex = texLoader.load("tex3/smoke-atlas.png");
  const smokes = [];
  function smokeFrom(p) { for (let i = 0; i < 14; i++) { const m = new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0, color: hex("#d9c8b8") });
      m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "vec4 sm = texture2D(map, vMapUv * 0.25); diffuseColor.a *= sm.r; diffuseColor.rgb *= mix(0.75, 1.1, sm.b);"); };
      const s = new THREE.Sprite(m); s.userData = { base: new THREE.Vector3(p[0], p[1], p[2]), t: i / 14 }; scene.add(s); smokes.push(s); } }
  const fx = makeComposer(scene, camera, { ao: false, bloom: 0.32, bloomThreshold: 5.0 });
  window.__MENU = { scene, camera, sea, clouds, sunGlow, mists, fx };
  // colour grade: warm highlights, cool shadows, mild vignette
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ",
    fragmentShader: "uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c=texture2D(tDiffuse,vUv); float l=dot(c.rgb,vec3(0.2126,0.7152,0.0722)); vec3 sh=vec3(0.93,0.98,1.06), hi=vec3(1.07,1.0,0.9); c.rgb*=mix(sh,hi,smoothstep(0.15,0.8,l)); c.rgb=mix(vec3(l),c.rgb,1.08); c.rgb*=mix(vec3(1.0),vec3(0.80,0.90,1.10),smoothstep(0.55,1.0,vUv.y)); float v=smoothstep(1.15,0.35,length(vUv-0.5)*1.25); c.rgb*=mix(0.72,1.0,v); gl_FragColor=c; }" });
  fx.c.insertPass(grade, fx.c.passes.length - 1);
  let t0 = 0;
  return {
    resize(W, H) { camera.aspect = W / H; camera.fov = W / H < 0.7 ? 52 : 40; camera.updateProjectionMatrix(); fx.resize(W, H); },
    update(dt) { t0 += dt;
      const a = Math.sin(t0 * 0.035) * 0.08; camera.position.set(CAM.x + Math.sin(a) * 35, CAM.y + Math.sin(t0 * 0.05) * 2.5, CAM.z + Math.cos(a) * 8 - 8);
      camera.lookAt(LOOK.x, LOOK.y + Math.sin(t0 * 0.04) * 1.5, LOOK.z);
      sunGlow.position.copy(camera.position).addScaledVector(sunDir, 4000); wT.value = t0;
      clouds.forEach((c) => { c.material.uniforms.uT.value = t0; c.userData.a += c.userData.v * dt * 0.00012; c.position.x = CAM.x + Math.cos(c.userData.a) * c.userData.d; c.position.z = CAM.z + Math.sin(c.userData.a) * c.userData.d; c.lookAt(CAM.x, c.position.y * 0.6, CAM.z); });
      mists.forEach((m) => { m.position.x += m.userData.v * dt; if (m.position.x > 420) m.position.x = -320; });
      banners.forEach((b) => (b.material.userData.t.value = t0));
      const fc = new THREE.Vector3(-60 + ((t0 * 9) % 420), 150 + Math.sin(t0 * 0.3) * 6, -380 + Math.sin(t0 * 0.12) * 40);
      birds.forEach((b) => { b.position.copy(fc).add(b.userData.o); const f = Math.sin(t0 * 9 + b.userData.p) * 0.6; const ps = b.geometry.attributes.position; ps.setY(1, f); ps.setY(4, f); ps.needsUpdate = true; b.rotation.y = -Math.PI / 2; });
      smokes.forEach((s) => { s.userData.t = (s.userData.t + dt * 0.05) % 1; const k = s.userData.t; s.position.copy(s.userData.base).add(new THREE.Vector3(k * 14, k * 26, -k * 4)); s.scale.setScalar(3 + k * 14); s.material.opacity = Math.sin(Math.PI * k) * 0.45; s.material.rotation = k * 2; });
    },
    render() { const e = renderer.toneMappingExposure; renderer.toneMappingExposure = 0.72; fx.c.render(); renderer.toneMappingExposure = e; },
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
