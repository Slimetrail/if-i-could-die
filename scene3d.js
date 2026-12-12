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
const TEXMEM = { bytes: 0 };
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
  function setupModel(race, g) {
    const sc = g.scene; const info = { race, root: sc, mixer: new THREE.AnimationMixer(sc), actions: {}, bones: {}, meshes: {}, mats: {} };
    g.animations.forEach((a) => { info.actions[a.name] = info.mixer.clipAction(a); });
    sc.traverse((o) => {
      if (o.isBone) info.bones[o.name] = o;
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
        const nm = o.name.replace(/_\d+$/, "") ; const base = (o.parent && /^(Hair|Crest)_\d$/.test(o.parent.name)) ? o.parent.name : o.name;
        (info.meshes[base] = info.meshes[base] || []).push(o);
        if (o.geometry.attributes.color) o.geometry.userData.mask = o.geometry.attributes.color.array.slice();
      }
    });
    // materials
    const isScale = race === "dragon";
    const skin = new THREE.MeshPhysicalMaterial({
      map: tex(isScale ? "scale_albedo" : "skin_albedo", true, isScale ? 3 : 2), normalMap: tex(isScale ? "scale_normal" : "skin_normal", false, isScale ? 3 : 2),
      roughnessMap: tex(isScale ? "scale_rough" : "skin_rough", false, isScale ? 3 : 2), roughness: 1, metalness: 0,
      sheen: isScale ? 0.2 : 0.6, sheenRoughness: 0.55, sheenColor: hex(isScale ? "#556655" : "#ff9a7a"), vertexColors: true,
      clearcoat: isScale ? 0.25 : 0.06, clearcoatRoughness: 0.45 });
    skin.normalScale.set(isScale ? 1.0 : 0.45, isScale ? 1.0 : 0.45);
    const headSkin = skin.clone(); headSkin.map = tex(isScale ? "scale_albedo" : "skin_albedo", true, isScale ? 6 : 5); headSkin.normalMap = tex(isScale ? "scale_normal" : "skin_normal", false, isScale ? 6 : 5); headSkin.roughnessMap = tex(isScale ? "scale_rough" : "skin_rough", false, isScale ? 6 : 5);
    const cl = CLOTH[race];
    const cloth = new THREE.MeshPhysicalMaterial({ color: hex(cl[0]), map: tex("cloth_albedo", true, 5), normalMap: tex("cloth_normal", false, 5), roughness: 0.92, sheen: 0.8, sheenColor: hex(cl[0]).multiplyScalar(1.6), sheenRoughness: 0.8 });
    const trousers = cloth.clone(); trousers.color = hex(cl[1]); trousers.sheenColor = hex(cl[1]).multiplyScalar(1.5);
    const leather = new THREE.MeshStandardMaterial({ color: hex("#5a3d28"), map: tex("leather_albedo", true, 4), normalMap: tex("leather_normal", false, 4), roughnessMap: tex("leather_rough", false, 4), roughness: 1 });
    const metal = new THREE.MeshStandardMaterial({ color: hex(race === "dwarf" ? "#b08d57" : "#b9bec4"), metalness: 1, roughness: 1, roughnessMap: tex("metal_rough", false, 2), normalMap: tex("metal_normal", false, 2) });
    const hair = new THREE.MeshPhysicalMaterial({ color: hex("#3a2a1a"), map: tex("hair_albedo", true, 3), normalMap: tex("hair_normal", false, 3), roughness: 0.5, sheen: 1, sheenRoughness: 0.35, sheenColor: hex("#ffffff") });
    const crest = new THREE.MeshPhysicalMaterial({ color: hex("#333"), map: tex("scale_albedo", true, 2), normalMap: tex("scale_normal", false, 2), roughness: 0.55, clearcoat: 0.3 });
    const horn = new THREE.MeshStandardMaterial({ color: hex(HORN[race] || "#ddd"), roughness: 0.45, normalMap: tex("leather_normal", false, 2) });
    const eye = new THREE.MeshPhysicalMaterial({ map: eyeTexture("#557"), roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
    info.mats = { skin, headSkin, cloth, trousers, leather, metal, hair, crest, horn, eye };
    sc.traverse((o) => { if (!o.isMesh) return; const n = o.material.name;
      const m = { Skin: ((o.name.startsWith("Head") || (o.parent && o.parent.name === "Head")) ? headSkin : skin), Cloth: cloth, Trousers: trousers, Leather: leather, Boot: leather, Metal: metal, Hair: hair, Crest: crest, Horn: horn, Eye: eye }[n];
      if (m) o.material = m; });
    info.meshList = []; sc.traverse((o) => { if (o.isMesh) info.meshList.push(o); });
    // springs
    info.chains = ["hair_back", "hair_L", "hair_R", "tail"].map((c) => ({ c, bones: Object.keys(info.bones).filter((n) => n.startsWith("DEF-" + c) && /\d{3}$/.test(n)).sort().map((n) => info.bones[n]),
      ax: 0, az: 0, vx: 0, vz: 0 })).filter((c) => c.bones.length);
    info.prevHead = new THREE.Vector3(); info.headVel = new THREE.Vector3();
    info.blinkT = 2 + Math.random() * 3; info.blink = 0; info.look = { yaw: 0, pitch: 0, ty: 0, tp: 0, t: 1.5 }; info.eye = { y: 0, p: 0 };
    info.nextVariant = 6 + Math.random() * 4; info.variant = 0;
    if (info.actions.Idle) { info.actions.Idle.play(); }
    return info;
  }
  function load(race) {
    if (models[race]) return Promise.resolve(models[race]);
    if (loading[race]) return loading[race];
    return (loading[race] = new Promise((res, rej) => gltf.load("models/" + race + ".glb", (g) => { models[race] = setupModel(race, g); res(models[race]); }, undefined, rej)));
  }
  const FACE = [[0, 0, 0, 0], [0.6, 0, 0.2, 0], [0, 0.7, 0, 0.3], [0.9, 0.2, 0, 0], [0, 0, 0.8, 0.5], [0.3, 0.5, 0.5, 0], [0, 0.3, 0, 1], [1, 0.6, 0.3, 0], [0.2, 0, 1, 0.2], [0.5, 1, 0, 0.6]];
  const CREST = [0, 1, 2, 3, 4, 1, 1, 2, 0, -1];
  function applyLook() {
    if (!cur || !look) return; const L = look, m = cur, A = L.palette;
    m.root.scale.setScalar(L.sex === "f" ? 0.955 : 1);
    m.meshList.forEach((o) => { const d = o.morphTargetDictionary; if (!d) return;
      const f = FACE[L.face % 10];
      const set = (k, v) => { if (d[k] !== undefined) o.morphTargetInfluences[d[k]] = v; };
      set("Female", L.sex === "f" ? 1 : 0); set("JawWide", f[0]); set("FaceLong", f[1]); set("CheekHigh", f[2]); set("ChinPoint", f[3]); });
    for (const k in m.meshes) {
      const mm = /^Hair_(\d)$/.exec(k), cc = /^Crest_(\d)$/.exec(k);
      if (mm) m.meshes[k].forEach((o) => (o.visible = +mm[1] === L.hair % 10));
      if (cc) m.meshes[k].forEach((o) => (o.visible = +cc[1] === CREST[L.hair % 10]));
    }
    const skinC = hex(m.race === "dragon" ? L.hcolHex : L.skinHex);
    m.mats.skin.color.copy(skinC); m.mats.headSkin.color.copy(skinC);
    m.mats.hair.color.set(L.hcolHex); m.mats.hair.sheenColor.set(L.hcolHex).lerp(hex("#ffffff"), 0.5);
    m.mats.crest.color.set(L.hcolHex).multiplyScalar(0.7);
    if (m.mats.eye.userData.hex !== L.eyesHex) { if (m.mats.eye.map) m.mats.eye.map.dispose(); m.mats.eye.map = eyeTexture(L.eyesHex); m.mats.eye.userData.hex = L.eyesHex; } m.mats.eye.needsUpdate = true;
    const belly = hex(m.race === "dragon" ? L.skinHex : L.skinHex);
    const ratio = [belly.r / Math.max(skinC.r, 0.02), belly.g / Math.max(skinC.g, 0.02), belly.b / Math.max(skinC.b, 0.02)];
    m.meshList.forEach((o) => { const g = o.geometry, mk = g.userData.mask, ca = g.attributes.color; if (!mk || !ca) return;
      const n = ca.count, s = ca.itemSize, arr = ca.array, norm = ca.normalized, mx = norm ? (arr instanceof Uint16Array ? 65535 : 255) : 1;
      for (let i = 0; i < n; i++) { const b = mk[i * s] / mx, be = mk[i * s + 1] / mx, cv = mk[i * s + 2] / mx;
        let r = 1 + 0.22 * b, gg = 1 - 0.06 * b, bb = 1 - 0.05 * b;
        if (m.race === "dragon") { r = r * (1 - be) + ratio[0] * be; gg = gg * (1 - be) + ratio[1] * be; bb = bb * (1 - be) + ratio[2] * be; }
        const k = 1 - 0.45 * cv;
        arr[i * s] = Math.min(mx, r * k * mx * 0.98); arr[i * s + 1] = Math.min(mx, gg * k * mx * 0.98); arr[i * s + 2] = Math.min(mx, bb * k * mx * 0.98); }
      ca.needsUpdate = true; });
  }
  function show(race) {
    want = race;
    return load(race).then((m) => { if (want !== race) return; if (cur) root.remove(cur.root); cur = m; root.add(m.root); applyLook(); });
  }
  function boneRotWorld(b, axis, ang) {
    if (!b || !ang) return; b.parent.updateWorldMatrix(true, false);
    b.parent.getWorldQuaternion(tmpQ); tmpV.copy(axis).applyQuaternion(tmpQ.invert());
    tmpQ2.setFromAxisAngle(tmpV.normalize(), ang); b.quaternion.premultiply(tmpQ2);
  }
  const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
  let breeze = 0;
  function update(dt) {
    const t = clock.elapsedTime;
    if (!dragging) { yawVel *= Math.pow(0.05, dt); if (t - lastInteract > 2.5) { yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); const tgt = 0.32 * Math.sin(t * 0.28); yawVel += ((tgt - yaw) * 0.9 - yawVel) * Math.min(1, dt * 1.5); } }
    yaw += yawVel * dt; root.rotation.y = yaw;
    motes.rotation.y += dt * 0.01; const ma = motes.geometry.attributes.position.array;
    for (let i = 1; i < ma.length; i += 3) { ma[i] += dt * 0.03; if (ma[i] > 3.2) ma[i] = 0; } motes.geometry.attributes.position.needsUpdate = true;
    if (cur) {
      const m = cur, B = m.bones;
      m.nextVariant -= dt;
      if (m.nextVariant <= 0 && m.actions.Gesture && m.actions.RaceIdle) {
        const a = (m.variant++ % 2) ? m.actions.RaceIdle : m.actions.Gesture; a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false;
        a.play(); a.crossFadeFrom(m.actions.Idle, 0.6, true);
        const dur = a.getClip().duration; setTimeout(() => { m.actions.Idle.reset().play(); m.actions.Idle.crossFadeFrom(a, 0.7, true); }, (dur - 0.7) * 1000);
        m.nextVariant = 7 + Math.random() * 5;
      }
      m.mixer.update(dt);
      m.root.updateMatrixWorld(true);
      // look-around
      const lk = m.look; lk.t -= dt;
      if (lk.t <= 0) { lk.t = 1.8 + Math.random() * 2.8; const toCam = Math.random() < 0.45;
        lk.ty = toCam ? -yaw % (Math.PI * 2) : (Math.random() - 0.5) * 0.7; lk.tp = (Math.random() - 0.5) * 0.18;
        if (toCam) { let a = -yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); lk.ty = Math.max(-0.6, Math.min(0.6, a)); } }
      const ease = 1 - Math.pow(0.02, dt);
      lk.yaw += (lk.ty - lk.yaw) * ease * 0.6; lk.pitch += (lk.tp - lk.pitch) * ease * 0.6;
      boneRotWorld(B["DEF-spine004"], AY, lk.yaw * 0.35); boneRotWorld(B["DEF-spine006"], AY, lk.yaw * 0.45);
      boneRotWorld(B["DEF-spine006"], AX, lk.pitch);
      m.root.updateMatrixWorld(true);
      // eyes: lead the head a little, glance at the camera
      let ey = lk.ty - lk.yaw, ep = lk.tp - lk.pitch;
      m.eye.y += (Math.max(-0.35, Math.min(0.35, ey * 1.6)) - m.eye.y) * Math.min(1, dt * 14);
      m.eye.p += (Math.max(-0.2, Math.min(0.2, ep * 1.6)) - m.eye.p) * Math.min(1, dt * 14);
      ["L", "R"].forEach((s) => { boneRotWorld(B["DEF-eye" + s], AY, m.eye.y); boneRotWorld(B["DEF-eye" + s], AX, -m.eye.p); });
      // blink
      m.blinkT -= dt; if (m.blinkT <= 0) { m.blink = 0.0001; m.blinkT = 2.2 + Math.random() * 4 + (Math.random() < 0.15 ? -1.8 : 0); }
      if (m.blink > 0) { m.blink += dt / 0.16; if (m.blink >= 1) m.blink = 0; }
      const bl = m.blink > 0 ? Math.sin(Math.PI * m.blink) : 0;
      ["L", "R"].forEach((s) => boneRotWorld(B["DEF-lid" + s], AX, bl * 0.95));
      // springs (hair, tails)
      m.root.updateMatrixWorld(true);
      const hb = B["DEF-spine006"]; if (hb) { hb.getWorldPosition(tmpV); m.headVel.subVectors(tmpV, m.prevHead).divideScalar(Math.max(dt, 1e-3)); m.prevHead.copy(tmpV); }
      breeze = 0.5 * Math.sin(t * 0.7) + 0.3 * Math.sin(t * 1.9 + 1.3) + 0.2 * Math.sin(t * 3.7);
      m.chains.forEach((c) => {
        const tail = c.c === "tail", k = tail ? 22 : 30, damp = tail ? 4 : 5;
        const vx = Math.max(-3, Math.min(3, m.headVel.x)), vz = Math.max(-3, Math.min(3, m.headVel.z));
        const fz = -yawVel * (tail ? 0.6 : 0.9) - vx * 1.2 + breeze * (tail ? 0.05 : 0.12);
        const fx = vz * 1.2 + Math.abs(yawVel) * 0.05 + breeze * 0.06;
        c.vz += (fz - k * c.az * 0.04 - damp * c.vz) * dt * 8; c.az += c.vz * dt;
        c.vx += (fx - k * c.ax * 0.04 - damp * c.vx) * dt * 8; c.ax += c.vx * dt;
        c.az = Math.max(-0.5, Math.min(0.5, c.az)); c.ax = Math.max(-0.4, Math.min(0.4, c.ax));
        c.bones.forEach((b, i) => { const wgt = (i + 1) / c.bones.length; boneRotWorld(b, AZ, c.az * wgt * 0.8); boneRotWorld(b, AX, c.ax * wgt * 0.8); });
      });
    }
    // camera framing
    let ty = 1.0, dist = 4.4;
    if (cur) {
      const hb = cur.bones["DEF-spine006"]; let hy = 1.65;
      if (hb) { hb.getWorldPosition(tmpV); hy = tmpV.y + 0.13; }
      if (frameMode === "face") { ty = hy; dist = 1.05; } else { ty = hy * 0.55; dist = Math.max(2.6, hy * 2.5); }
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
    setLook(L) { look = L; return show(L.race).then(applyLook); },
    frame(m) { frameMode = m; },
    drag(dx) { yawVel = dx * 6; lastInteract = clock.elapsedTime; },
    dragStart() { dragging = true; }, dragEnd() { dragging = false; lastInteract = clock.elapsedTime; },
    zoomBy(f) { zoom = Math.max(0.7, Math.min(2.2, zoom * f)); lastInteract = clock.elapsedTime; },
    ready() { return !!cur; }, preload(r) { return load(r); },
    debug() { const b = new THREE.Box3().setFromObject(root); const hb = cur && cur.bones['DEF-spine006']; const hp = new THREE.Vector3(); if (hb) hb.getWorldPosition(hp); return { bones: cur ? Object.keys(cur.bones).filter(n=>/spine|eye|lid|hair_back|tail/.test(n)).join(',') : '', chains: cur ? cur.chains.map(c=>c.c+':'+c.bones.length).join(',') : '', cam: camera.position.toArray().map(v=>+v.toFixed(2)), tgt: +camTgt.y.toFixed(2), frameMode, zoom, box: [b.min.toArray().map(v=>+v.toFixed(2)), b.max.toArray().map(v=>+v.toFixed(2))], head: hp.toArray().map(v=>+v.toFixed(2)) }; },
  };
})();
stages.char = CH;

/* ------------------------------------------------------------------ MENU (golden-hour landscape, castle and city) */
const MENU = (() => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 4000);
  scene.fog = new THREE.FogExp2(hex("#d9a877"), 0.0021);
  const sunDir = new THREE.Vector3(-0.35, 0.09, -1).normalize();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 64, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: sunDir } },
    vertexShader: "varying vec3 vd; void main(){ vd=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position=p.xyww; }",
    fragmentShader: "uniform vec3 sun; varying vec3 vd; void main(){ float y=vd.y; vec3 zen=vec3(0.16,0.25,0.45); vec3 hor=vec3(1.0,0.62,0.34); vec3 low=vec3(0.95,0.48,0.25); vec3 c=mix(hor,zen,smoothstep(0.0,0.55,y)); c=mix(low,c,smoothstep(-0.05,0.08,y)); float s=max(dot(vd,sun),0.0); c+=vec3(1.0,0.75,0.45)*pow(s,8.0)*0.55+vec3(1.0,0.85,0.6)*pow(s,64.0)*1.4; c+=vec3(4.0,3.3,2.4)*smoothstep(0.9985,0.9992,s); gl_FragColor=vec4(c,1.0);} " }));
  scene.add(sky);
  const sun = new THREE.DirectionalLight(hex("#ffc58a"), 3.4); sun.position.copy(sunDir).multiplyScalar(-1).multiplyScalar(-400); sun.position.set(-140, 60, -400);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -160, right: 160, top: 160, bottom: -160, near: 50, far: 900 });
  sun.shadow.bias = -0.0005; sun.target.position.set(0, 0, -150);
  const hemi = new THREE.HemisphereLight(hex("#8fa6d0"), hex("#5a4632"), 0.75);
  scene.add(sun, sun.target, hemi);
  scene.environment = envTex; scene.environmentIntensity = 0.25;
  const world = new THREE.Group(); scene.add(world);
  let banners = [];
  gltf.load("models/menu.glb", (g) => {
    g.scene.traverse((o) => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true;
      const n = o.material.name;
      if (n === "Terrain") o.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, normalMap: tex("leather_normal", false, 60), normalScale: new THREE.Vector2(0.6, 0.6) });
      else if (n === "Stone") o.material = new THREE.MeshStandardMaterial({ color: hex("#b8ab98"), roughness: 0.85, normalMap: tex("leather_normal", false, 8), map: tex("cloth_albedo", true, 3) });
      else if (n === "Roof") o.material = new THREE.MeshStandardMaterial({ color: hex("#7a3a2a"), roughness: 0.75, normalMap: tex("scale_normal", false, 6) });
      else if (n === "RoofSlate") o.material = new THREE.MeshStandardMaterial({ color: hex("#3c4552"), roughness: 0.6, normalMap: tex("scale_normal", false, 6) });
      else if (n === "Wall") o.material = new THREE.MeshStandardMaterial({ color: hex("#d8c8a8"), roughness: 0.9, map: tex("cloth_albedo", true, 2) });
      else if (n === "Tree") o.material = new THREE.MeshStandardMaterial({ color: hex("#3c5a2c"), roughness: 0.9, normalMap: tex("hair_normal", false, 2) });
      else if (n === "Water") o.material = new THREE.MeshPhysicalMaterial({ color: hex("#2b4a5c"), roughness: 0.08, metalness: 0.2, clearcoat: 1 });
      else if (n === "Banner") { o.material = bannerMaterial(hex("#a1301c"), 4); banners.push(o); }
      else if (n === "Window") o.material = new THREE.MeshStandardMaterial({ color: hex("#ffcc88"), emissive: hex("#ffb060"), emissiveIntensity: 2.2 });
    });
    world.add(g.scene);
  });
  // clouds: layered soft billboards lit from the sun side
  const cc = document.createElement("canvas"); cc.width = cc.height = 256; const cg = cc.getContext("2d");
  for (let i = 0; i < 70; i++) { const x = 128 + (Math.random() - 0.5) * 140, y = 140 + (Math.random() - 0.5) * 60, r = 25 + Math.random() * 45;
    const gr = cg.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, "rgba(255,255,255,0.22)"); gr.addColorStop(1, "rgba(255,255,255,0)"); cg.fillStyle = gr; cg.fillRect(0, 0, 256, 256); }
  const cloudTex = new THREE.CanvasTexture(cc); cloudTex.colorSpace = THREE.SRGBColorSpace;
  const clouds = [];
  for (let i = 0; i < 90; i++) {
    const m = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: 0.55 + Math.random() * 0.35,
      color: new THREE.Color().setHSL(0.07 + Math.random() * 0.03, 0.75, 0.62 + Math.random() * 0.2) });
    const s = new THREE.Sprite(m); const d = 600 + Math.random() * 1300, a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
    s.position.set(Math.cos(a) * d, 120 + Math.random() * 260 + d * 0.06, Math.sin(a) * d); const sc = 260 + Math.random() * 420; s.scale.set(sc * 1.8, sc * 0.7, 1);
    s.userData.v = 2 + Math.random() * 5; scene.add(s); clouds.push(s);
  }
  const fx = makeComposer(scene, camera, { ao: false, bloom: 0.55, bloomThreshold: 0.82 });
  let t0 = 0;
  return {
    resize(W, H) { camera.aspect = W / H; camera.fov = W / H < 0.7 ? 55 : 42; camera.updateProjectionMatrix(); fx.resize(W, H); },
    update(dt) { t0 += dt; const a = Math.sin(t0 * 0.05) * 0.12;
      camera.position.set(Math.sin(a) * 60 + 10, 26 + Math.sin(t0 * 0.08) * 2, 120 + Math.cos(t0 * 0.04) * 6);
      camera.lookAt(-10, 40, -200);
      clouds.forEach((c) => { c.position.x += c.userData.v * dt; if (c.position.x > 1400) c.position.x = -1400; });
      banners.forEach((b) => (b.material.userData.t.value = t0)); },
    render() { fx.c.render(); },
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
