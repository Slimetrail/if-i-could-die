// Build 3 character creator stage (b3-chars): MPFB characters on a natural rock ledge in a bright outdoor vista.
// Everything here is in-house code; textures are Poly Haven CC0 (tex3/*.ktx2, hdri/) plus in-house tex3/strands.png and engraved steel.
import { makeReactionController } from "./reactctl.js?v=3";
import { makeOutfitTexFactory, subshellSlot, applyClassOutfit, RACE_FIT_SCALE } from "./outfits.js?v=2";

export function makeCharStage(ctx) {
  const { THREE, renderer, gltf, ktxTex, makeComposer, clock, RGBELoader, pmrem } = ctx;
  const hex = (h) => new THREE.Color(h);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 3000);
  // ---------- quiz reaction clips QR01..QR21 (WO-TECH-3): mixer over the loaded GLB's clips, safe state-only no-op when it has none (every GLB today).
  // Table and numbers: quizreact.js (window.QuizReact) from assets/hero/anim/quiz-reactions-spec.md; playback rules: reactctl.js.
  const QRT = window.QuizReact, reactCtl = QRT ? makeReactionController(THREE, QRT) : null;
  let reactModel = null, reactUser = false, reactSeq = 0;
  const qrRawCache = {}, IDQ = new THREE.Quaternion();
  const animOf = (g) => ({ root: g.scene, clips: g.animations || [] });
  function snapshotRestPose(info, sc) {
    sc.updateMatrixWorld(true);
    const arm = sc.getObjectByName("Hero_Armature") || sc;
    const armInvQ = arm.getWorldQuaternion(new THREE.Quaternion()).invert();
    const armPos = arm.getWorldPosition(new THREE.Vector3());
    const armScl = arm.getWorldScale(new THREE.Vector3());
    const restWorldQ = {}, restParentWorldQ = {}, restLocalPos = {};
    for (const k in info.bones) {
      const b = info.bones[k];
      restWorldQ[k] = armInvQ.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion()));
      restParentWorldQ[k] = armInvQ.clone().multiply((b.parent || arm).getWorldQuaternion(new THREE.Quaternion()));
      restLocalPos[k] = b.position.clone();
    }
    let pelvisWorldY = 0.95;
    if (info.bones.pelvis) {
      const pv = info.bones.pelvis.getWorldPosition(new THREE.Vector3());
      pelvisWorldY = (pv.y - armPos.y) / Math.max(1e-4, armScl.y);
    }
    const armDir = {};
    ["l", "r"].forEach((sd) => {
      const u = info.bones["upperarm_" + sd], lo = info.bones["lowerarm_" + sd];
      if (u && lo) {
        const vu = u.getWorldPosition(new THREE.Vector3()), vl = lo.getWorldPosition(new THREE.Vector3());
        armDir[sd] = vl.sub(vu).applyQuaternion(armInvQ).normalize();
      }
    });
    info.retarg = { restWorldQ, restParentWorldQ, restLocalPos, pelvisWorldY, rootWorldQ: restWorldQ.root ? restWorldQ.root.clone() : new THREE.Quaternion(), armDir };
  }
  function buildIdleClip(info) {
    if (!QRT || !info || !info.bones) return null;
    const tracks = [];
    for (const k in info.bones) {
      const q = info.bones[k].quaternion;
      tracks.push(new THREE.QuaternionKeyframeTrack(k + ".quaternion", [0, 1], [q.x, q.y, q.z, q.w, q.x, q.y, q.z, q.w]));
      if (k === "root" || k === "pelvis") {
        const p = info.bones[k].position;
        tracks.push(new THREE.VectorKeyframeTrack(k + ".position", [0, 1], [p.x, p.y, p.z, p.x, p.y, p.z]));
      }
    }
    return tracks.length ? new THREE.AnimationClip(QRT.IDLE, 1, tracks) : null;
  }
  function loadRawAnim(cacheKey, url) {
    if (!url) return Promise.resolve(null);
    if (qrRawCache[cacheKey]) return qrRawCache[cacheKey];
    return (qrRawCache[cacheKey] = new Promise((res) => {
      gltf.load(url, (g) => {
        const clip = (g.animations && g.animations[0]) || null;
        if (!clip) { res(null); return; }
        g.scene.updateMatrixWorld(true);
        const arm = g.scene.getObjectByName("Hero_Armature") || g.scene;
        const armInvQ = arm.getWorldQuaternion(new THREE.Quaternion()).invert();
        const armPos = arm.getWorldPosition(new THREE.Vector3());
        const armScl = arm.getWorldScale(new THREE.Vector3());
        const srcRestWorldQ = {}, srcParentWorldQ = {}, srcNodes = {};
        g.scene.traverse((o) => { if (o.name && !srcNodes[o.name]) srcNodes[o.name] = o; });
        for (const k in srcNodes) {
          const o = srcNodes[k];
          srcRestWorldQ[k] = armInvQ.clone().multiply(o.getWorldQuaternion(new THREE.Quaternion()));
          srcParentWorldQ[k] = armInvQ.clone().multiply((o.parent || arm).getWorldQuaternion(new THREE.Quaternion()));
        }
        let srcPelvisWorldY = 0.962;
        if (srcNodes.pelvis) {
          const pv = srcNodes.pelvis.getWorldPosition(new THREE.Vector3());
          srcPelvisWorldY = (pv.y - armPos.y) / Math.max(1e-4, armScl.y);
        }
        const srcRootWorldQ = srcRestWorldQ.root ? srcRestWorldQ.root.clone() : new THREE.Quaternion();
        const srcArmDir = {};
        ["l", "r"].forEach((sd) => {
          const u = srcNodes["upperarm_" + sd], lo = srcNodes["lowerarm_" + sd];
          if (u && lo) {
            const vu = u.getWorldPosition(new THREE.Vector3()), vl = lo.getWorldPosition(new THREE.Vector3());
            srcArmDir[sd] = vl.sub(vu).applyQuaternion(armInvQ).normalize();
          }
        });
        res({ clip, srcRestWorldQ, srcParentWorldQ, srcPelvisWorldY, srcRootWorldQ, srcArmDir });
      }, undefined, (e) => { console.warn("Anim clip load failed:", cacheKey, e); res(null); });
    }));
  }
  function loadRawQR(id) { return loadRawAnim("qr:" + id, QRT && QRT.fileOf ? QRT.fileOf(id) : null); }
  function ensureRaceIdle(m) {
    if (!m || !QRT || !QRT.idleFileOf) return Promise.resolve(null);
    if (m.raceIdleLoaded && m.idleClip) return Promise.resolve(m.idleClip);
    if (m._idleProm) return m._idleProm;
    const url = QRT.idleFileOf(m.race);
    if (!url) return Promise.resolve(null);
    return (m._idleProm = loadRawAnim("idle:" + m.race, url).then((raw) => {
      const clip = retargetQRClip(QRT.IDLE, raw, m);
      if (clip) {
        m.idleClip = clip; m.raceIdleLoaded = true;
        if (cur === m && reactCtl && reactCtl.registerClip) reactCtl.registerClip(QRT.IDLE, clip);
      }
      return clip;
    }));
  }
  function retargetQRClip(id, raw, info) {
    if (!raw || !raw.clip || !info || !info.retarg || !info.bones) return null;
    const rt = info.retarg, tracks = [];
    const hScale = rt.pelvisWorldY / Math.max(0.1, raw.srcPelvisWorldY);
    const armAlign = { l: null, r: null };
    ["l", "r"].forEach((sd) => {
      if (raw.srcArmDir && raw.srcArmDir[sd] && rt.armDir && rt.armDir[sd]) {
        if (raw.srcArmDir[sd].angleTo(rt.armDir[sd]) > 0.08) {
          armAlign[sd] = new THREE.Quaternion().setFromUnitVectors(rt.armDir[sd], raw.srcArmDir[sd]);
        }
      }
    });
    const armSideOf = (bn) => {
      const m = bn.match(/^(?:upperarm|lowerarm|hand|thumb_\d+|index_\d+|middle_\d+|ring_\d+|pinky_\d+)_([lr])$/);
      return m ? m[1] : null;
    };
    const qS = new THREE.Quaternion(), qT = new THREE.Quaternion(), prevQ = new THREE.Quaternion();
    const dp = new THREE.Vector3();
    for (let ti = 0; ti < raw.clip.tracks.length; ti++) {
      const tr = raw.clip.tracks[ti], dot = tr.name.lastIndexOf(".");
      if (dot < 0) continue;
      const np = tr.name.slice(0, dot), prop = tr.name.slice(dot + 1);
      const sl = np.lastIndexOf("/"), bname = sl < 0 ? np : np.slice(sl + 1);
      if (!info.bones[bname] || prop === "scale") continue;
      if (prop === "quaternion") {
        const RSp = raw.srcParentWorldQ[bname] || IDQ, RSb = raw.srcRestWorldQ[bname] || IDQ;
        const side = armSideOf(bname), qAl = side ? armAlign[side] : null;
        const par = info.bones[bname] && info.bones[bname].parent ? info.bones[bname].parent.name : "";
        const parSide = armSideOf(par), qParAl = parSide ? armAlign[parSide] : null;
        const RTpBase = rt.restParentWorldQ[bname] || IDQ, RTbBase = rt.restWorldQ[bname] || IDQ;
        const RTp = qParAl ? qParAl.clone().multiply(RTpBase) : RTpBase;
        const RTb = qAl ? qAl.clone().multiply(RTbBase) : RTbBase;
        const A = RTp.clone().invert().multiply(RSp), B = RSb.clone().invert().multiply(RTb);
        const v = tr.values, n = v.length / 4, out = new Float32Array(v.length);
        for (let i = 0; i < n; i++) {
          qS.set(v[i * 4], v[i * 4 + 1], v[i * 4 + 2], v[i * 4 + 3]).normalize();
          qT.copy(A).multiply(qS).multiply(B).normalize();
          if (i > 0 && qT.dot(prevQ) < 0) qT.set(-qT.x, -qT.y, -qT.z, -qT.w);
          out[i * 4] = qT.x; out[i * 4 + 1] = qT.y; out[i * 4 + 2] = qT.z; out[i * 4 + 3] = qT.w;
          prevQ.copy(qT);
        }
        tracks.push(new THREE.QuaternionKeyframeTrack(bname + ".quaternion", tr.times.slice(), out));
      } else if (prop === "position" && (bname === "pelvis" || bname === "root")) {
        const tRest = rt.restLocalPos[bname]; if (!tRest) continue;
        const v = tr.values, n = v.length / 3, out = new Float32Array(v.length);
        const p0x = v[0], p0y = v[1], p0z = v[2];
        const srcSpaceQ = bname === "pelvis" ? raw.srcRootWorldQ : IDQ;
        const tgtSpaceInvQ = (bname === "pelvis" ? rt.rootWorldQ : IDQ).clone().invert();
        for (let i = 0; i < n; i++) {
          dp.set(v[i * 3] - p0x, v[i * 3 + 1] - p0y, v[i * 3 + 2] - p0z);
          dp.applyQuaternion(srcSpaceQ).multiplyScalar(hScale);
          if (bname === "root" && dp.y < 0) dp.y = 0;
          dp.applyQuaternion(tgtSpaceInvQ).add(tRest);
          out[i * 3] = dp.x; out[i * 3 + 1] = dp.y; out[i * 3 + 2] = dp.z;
        }
        tracks.push(new THREE.VectorKeyframeTrack(bname + ".position", tr.times.slice(), out));
      }
    }
    return tracks.length ? new THREE.AnimationClip(id, raw.clip.duration, tracks) : null;
  }
  function ensureQRClip(m, id) {
    if (!m || !id) return Promise.resolve(null);
    if (!m.qrClips) m.qrClips = {};
    if (m.qrClips[id]) return Promise.resolve(m.qrClips[id]);
    return loadRawQR(id).then((raw) => {
      const clip = retargetQRClip(id, raw, m);
      if (clip) {
        m.qrClips[id] = clip;
        if (cur === m && reactCtl && reactCtl.registerClip) reactCtl.registerClip(id, clip);
      }
      return clip;
    });
  }
  function bindReact(m) {
    if (!reactCtl || reactModel === m) return;
    reactModel = m;
    const clips = (m && m.anim && m.anim.clips ? m.anim.clips.slice() : []);
    if (m && m.idleClip && !clips.some((c) => c && c.name === QRT.IDLE)) clips.push(m.idleClip);
    if (m && m.qrClips) { for (const k in m.qrClips) if (m.qrClips[k] && !clips.some((c) => c && c.name === k)) clips.push(m.qrClips[k]); }
    reactCtl.bind(m && m.anim ? m.anim.root : null, clips);
    if (m && m.bones && Object.keys(m.bones).length) ensureRaceIdle(m);
  }
  if (reactCtl) try { if (typeof matchMedia === "function") { const mq = matchMedia("(prefers-reduced-motion: reduce)"); reactCtl.setReducedMotion(mq.matches ? "reduce" : "off");
    const on = () => { if (!reactUser) reactCtl.setReducedMotion(mq.matches ? "reduce" : "off"); }; if (mq.addEventListener) mq.addEventListener("change", on); } } catch (e) { /* no media query support: reactions stay on */ }
  const FOGDAY = hex("#d9c7a6"), FOGNIGHT = hex("#1b2436");
  scene.fog = new THREE.FogExp2(FOGDAY.clone(), 0.0042);
  // ---------- tiny value noise
  function h3(x, y, z) { let n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); }
  function vn(x, y, z) { const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
    const s = (t) => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf); let r = 0;
    for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) for (let dz = 0; dz < 2; dz++)
      r += h3(xi + dx, yi + dy, zi + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
    return r; }
  function fbm(x, y, z, o) { let a = 0.5, f = 1, r = 0; for (let i = 0; i < (o || 4); i++) { r += a * vn(x * f, y * f, z * f); f *= 2.03; a *= 0.5; } return r; }
  function pbr(set, rep, opts) { const m = new THREE.MeshStandardMaterial(Object.assign({ roughness: 1, metalness: 0 }, opts || {}));
    m.map = ktxTex(set + "_diffuse", true, rep); m.normalMap = ktxTex(set + "_nor_gl", false, rep); m.roughnessMap = m.aoMap = ktxTex(set + "_arm", false, rep); return m; }
  // ---------- sky: day HDRI (Poly Haven CC0) and an in-house moonlit night sky
  let envDay = null, skyDay = null, envNight = null, skyNight = null, timeMode = "day";
  new RGBELoader().load("hdri/kloofendal_48d_partly_cloudy_puresky_2k.hdr", (t) => { t.mapping = THREE.EquirectangularReflectionMapping; skyDay = t; envDay = pmrem.fromEquirectangular(t).texture; applyTime(); });
  (function () { const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d");
    const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, "#050a18"); gr.addColorStop(0.42, "#16233f"); gr.addColorStop(0.5, "#2c3a58"); gr.addColorStop(0.53, "#1a2234"); gr.addColorStop(1, "#07090f");
    g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
    const mx = 610, my = 150; const mg = g.createRadialGradient(mx, my, 4, mx, my, 120); mg.addColorStop(0, "rgba(220,230,255,0.55)"); mg.addColorStop(1, "rgba(120,140,200,0)");
    g.fillStyle = mg; g.fillRect(0, 0, 1024, 512); g.fillStyle = "#eef2ff"; g.beginPath(); g.arc(mx, my, 9, 0, 7); g.fill();
    for (let i = 0; i < 40; i++) { g.fillStyle = "rgba(70,85,120," + (0.12 + 0.1 * Math.random()) + ")"; g.beginPath(); g.ellipse(Math.random() * 1024, 150 + Math.random() * 90, 60 + Math.random() * 140, 6 + Math.random() * 10, 0, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; skyNight = t; envNight = pmrem.fromEquirectangular(t).texture; })();
  // ---------- rocky outcrop under a round carved-stone dais (top of dais = y 0, where the feet stand)
  const rockMat = pbr("rock_face", 2.2); rockMat.normalScale.set(1.4, 1.4);
  const rockTop = pbr("rocky_terrain_02", 1.4); rockTop.normalScale.set(1.2, 1.2);
  function ledgeGeo() {
    const g = new THREE.CylinderGeometry(2.3, 3.0, 3.2, 96, 24, false); g.translate(0, -1.6, 0); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const r = Math.hypot(x, z) || 1, a = Math.atan2(z, x);
      if (y > -0.001 && r < 2.31) { const k = Math.min(1, r / 2.3); y = -0.03 * fbm(x * 2, 0, z * 2) * k * k - 0.10 * Math.pow(k, 6); }
      else { const d = 0.42 * (fbm(Math.cos(a) * 2.2, y * 1.3, Math.sin(a) * 2.2, 5) - 0.5) + 0.12 * Math.sin(y * 3 + a * 5); const s = 1 + d / r; x *= s; z *= s; if (y > -0.25) y += 0.06 * (fbm(a * 3, 0, 2) - 0.5); }
      p.setXYZ(i, x, y, z); }
    g.computeVertexNormals(); return g; }
  const ledge = new THREE.Mesh(ledgeGeo(), [rockMat, rockTop, rockTop]); ledge.position.y = -0.34; ledge.receiveShadow = true; ledge.castShadow = true; scene.add(ledge);
  // carved dais: plinth step, drum with a moulded lip, engraved top (concentric bands, rune ring, compass star; in-house canvas)
  const daisStone = pbr("plastered_stone_wall", 0.9); daisStone.color.set("#d8ccb8"); daisStone.normalScale.set(1.2, 1.2);
  const daisTop = pbr("plastered_stone_wall", 1.6); daisTop.color.set("#e3d8c4");
  const engr = (() => { const S = 2048, cv = document.createElement("canvas"); cv.width = cv.height = S; const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, S, S);
    g.translate(S / 2, S / 2); g.strokeStyle = "#000"; g.lineCap = "round";
    [[0.97, 10], [0.9, 6], [0.62, 8], [0.56, 4], [0.24, 7]].forEach(([r, w]) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r * S / 2, 0, 7); g.stroke(); });
    for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; g.save(); g.rotate(a); g.lineWidth = 5; g.beginPath(); // rune-like strokes in the outer band (original glyphs)
      const r0 = 0.66 * S / 2, r1 = 0.86 * S / 2, k = (i * 7) % 5; g.moveTo(-14, r0); g.lineTo(-14, r1); if (k > 0) { g.moveTo(-14, r0 + 30 * k); g.lineTo(16, r0 + 30 * k + 25); } if (k > 2) { g.moveTo(16, r1); g.lineTo(-14, r1 - 40); } g.stroke(); g.restore(); }
    for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * Math.PI / 4); g.lineWidth = 6; g.beginPath(); const L = (i % 2 ? 0.42 : 0.55) * S / 2; g.moveTo(0, -L); g.lineTo(L * 0.16, -0.24 * S / 2); g.lineTo(0, 0); g.lineTo(-L * 0.16, -0.24 * S / 2); g.closePath(); g.stroke(); g.restore(); }
    const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; return t; })();
  const daisCarve = new THREE.MeshStandardMaterial({ color: hex("#3a3228"), transparent: true, roughness: 0.95, bumpMap: engr, bumpScale: 6, alphaMap: engr, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  daisCarve.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <alphamap_fragment>", "diffuseColor.a *= (1.0 - texture2D(alphaMap, vAlphaMapUv).g) * 0.55;"); };
  { const lathe = (pts, mat, seg) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg || 128), mat); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
    lathe([[0, -0.36], [2.05, -0.36], [2.1, -0.33], [2.1, -0.24], [2.04, -0.22], [1.78, -0.22], [1.76, -0.2], [1.7, -0.18], [1.66, -0.15], [1.66, -0.05], [1.70, -0.035], [1.70, -0.012], [1.66, 0], [0, 0]], daisStone);
    const top = new THREE.Mesh(new THREE.CircleGeometry(1.655, 128).rotateX(-Math.PI / 2), daisTop); top.position.y = 0.001; top.receiveShadow = true; scene.add(top);
    const car = new THREE.Mesh(new THREE.CircleGeometry(1.6, 128).rotateX(-Math.PI / 2), daisCarve); car.position.y = 0.003; car.receiveShadow = true; scene.add(car); }
  // soft contact shadow / AO pool under the feet (in addition to the real-time shadow map and GTAO)
  { const cv = document.createElement("canvas"); cv.width = cv.height = 256; const g = cv.getContext("2d"); const gr = g.createRadialGradient(128, 128, 8, 128, 128, 128);
    gr.addColorStop(0, "rgba(0,0,0,0.55)"); gr.addColorStop(0.45, "rgba(0,0,0,0.25)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    m.position.y = 0.004; m.renderOrder = 2; scene.add(m); }
  function boulder(seed, s) { const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i); const n = fbm(v.x * 1.6 + seed, v.y * 1.6, v.z * 1.6, 5); v.multiplyScalar(0.75 + 0.55 * n); v.y *= 0.7; p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); const m = new THREE.Mesh(g, rockMat); m.scale.setScalar(s); m.castShadow = m.receiveShadow = true; return m; }
  [[-2.4, -0.45, -0.9, 0.5, 1], [2.5, -0.5, -0.4, 0.6, 2], [1.9, -0.35, -1.9, 0.35, 3], [-1.5, -0.4, -2.2, 0.4, 4], [3.4, -1.3, -3.0, 1.2, 5], [-3.6, -1.5, -2.6, 1.4, 6]].forEach(([x, y, z, s, k]) => { const b = boulder(k * 3.1, s); b.position.set(x, y, z); b.rotation.y = k; scene.add(b); });
  // ---------- the vista: Cycles-rendered parallax layers (blender4/render_vista.py; CC0 Poly Haven models + textures, Nishita sky).
  // Each layer is a camera-facing plane placed at its true depth and sized to the render camera's frustum, so the live camera's small
  // moves give real parallax. The planes write no depth, so the bokeh pass treats them as far background (soft DOF) and the GPU budget
  // stays with the character. Layer depths are metres from the render camera.
  const VISTA = { cam: new THREE.Vector3(0, 1.15, 7.0), target: new THREE.Vector3(0, 0.95, 0), fovV: 50, aspect: 1.5, layers: [["sky", 900], ["far", 260], ["mid", 48], ["near", 14]] };
  const vistaPlanes = [];
  { const fwd = VISTA.target.clone().sub(VISTA.cam).normalize(), tl = new THREE.TextureLoader(), tanH = Math.tan(THREE.MathUtils.degToRad(VISTA.fovV / 2));
    VISTA.layers.forEach(([name, d], i) => { const h = 2 * d * tanH * 1.04, w = h * VISTA.aspect;
      const tx = tl.load("vista/vista_" + name + ".webp"); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const m = new THREE.MeshBasicMaterial({ map: tx, transparent: name !== "sky", depthWrite: false, fog: false, toneMapped: false });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.copy(VISTA.cam).addScaledVector(fwd, d); p.lookAt(VISTA.cam); p.renderOrder = -10 + i;
      p.userData.base = p.position.clone(); p.userData.k = [0, 0.004, 0.02, 0.05][i]; p.userData.d = d; scene.add(p); vistaPlanes.push(p); }); }
  // light shafts: soft additive beams slanting in from the low sun, drifting slowly
  const shafts = []; { const cv = document.createElement("canvas"); cv.width = 64; cv.height = 256; const g = cv.getContext("2d"); const gr = g.createLinearGradient(0, 0, 64, 0);
    gr.addColorStop(0, "rgba(255,210,150,0)"); gr.addColorStop(0.5, "rgba(255,210,150,0.55)"); gr.addColorStop(1, "rgba(255,210,150,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
    const vg = g.createLinearGradient(0, 0, 0, 256); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(0.3, "rgba(0,0,0,1)"); vg.addColorStop(1, "rgba(0,0,0,0)"); g.globalCompositeOperation = "destination-in"; g.fillStyle = vg; g.fillRect(0, 0, 64, 256);
    const t = new THREE.CanvasTexture(cv);
    for (let i = 0; i < 5; i++) { const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.10 + 0.05 * i % 3, toneMapped: false });
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2.2 + i * 0.8, 26), m); q.position.set(-9 + i * 3.4, 6, -16 - i * 2); q.rotation.z = -0.5; q.renderOrder = -5; q.userData.p = i * 1.7; scene.add(q); shafts.push(q); } }
  const grassMat = { userData: { t: { value: 0 } } };
  // ---------- brazier with fire (lit at night)
  const brazier = new THREE.Group(); const iron = new THREE.MeshStandardMaterial({ color: hex("#3a3633"), metalness: 0.9, roughness: 0.55 });
  iron.roughnessMap = ktxTex("metal_plate_arm", false, 1); iron.normalMap = ktxTex("metal_plate_nor_gl", false, 1);
  const bowl = new THREE.Mesh(new THREE.LatheGeometry([[0.02, 0], [0.18, 0.02], [0.26, 0.14], [0.28, 0.2], [0.25, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)), 32), iron); bowl.position.y = 0.62;
  const legG = new THREE.CylinderGeometry(0.018, 0.022, 0.66, 8); for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(legG, iron); const a = i * 2.094; l.position.set(Math.cos(a) * 0.14, 0.32, Math.sin(a) * 0.14); l.rotation.z = Math.cos(a) * 0.25; l.rotation.x = -Math.sin(a) * 0.25; brazier.add(l); }
  brazier.add(bowl); brazier.traverse((o) => { if (o.isMesh) o.castShadow = true; }); brazier.position.set(-1.25, 0, -0.9); scene.add(brazier);
  const fireN = 260, fireG = new THREE.BufferGeometry(), fireP = new Float32Array(fireN * 3), fireL = new Float32Array(fireN);
  for (let i = 0; i < fireN; i++) fireL[i] = Math.random();
  fireG.setAttribute("position", new THREE.BufferAttribute(fireP, 3)); fireG.setAttribute("aLife", new THREE.BufferAttribute(fireL, 1));
  const fireM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uOn: { value: 0 } },
    vertexShader: "attribute float aLife; varying float vL; void main(){ vL=aLife; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=(1.0-aLife)*110.0/-mv.z; gl_Position=projectionMatrix*mv; }",
    fragmentShader: "uniform float uOn; varying float vL; void main(){ float d=length(gl_PointCoord-0.5); float a=smoothstep(0.5,0.0,d)*(1.0-vL)*uOn; vec3 c=mix(vec3(1.0,0.85,0.4),vec3(0.9,0.25,0.05),vL); gl_FragColor=vec4(c*a*1.6,a); }" });
  const fire = new THREE.Points(fireG, fireM); fire.position.set(-1.25, 0.83, -0.9); fire.frustumCulled = false; scene.add(fire);
  const fireLight = new THREE.PointLight(hex("#ff9a4a"), 0, 6, 1.6); fireLight.position.set(-1.25, 1.05, -0.9); scene.add(fireLight);
  // ---------- motes (sunlit dust by day, fireflies low by night) and a few far birds
  const motesN = 220, mg = new THREE.BufferGeometry(), mp = new Float32Array(motesN * 3);
  for (let i = 0; i < motesN; i++) { mp[i * 3] = (Math.random() - 0.5) * 5; mp[i * 3 + 1] = Math.random() * 1.6; mp[i * 3 + 2] = (Math.random() - 0.5) * 4; }
  mg.setAttribute("position", new THREE.BufferAttribute(mp, 3));
  const motesM = new THREE.PointsMaterial({ size: 0.018, color: hex("#fff4d6"), transparent: true, opacity: 0.5, depthWrite: false }); const motes = new THREE.Points(mg, motesM); scene.add(motes);
  const birds = [];
  // ---------- lights: warm key (sun / moon), cool fill, rim, sky hemi
  const key = new THREE.DirectionalLight(hex("#ffe1bd"), 3.4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -2.4, right: 2.4, top: 3.0, bottom: -1.2, near: 0.5, far: 16 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4; key.shadow.blurSamples = 12;
  const fill = new THREE.DirectionalLight(hex("#a9c2ff"), 0.9); const rim = new THREE.DirectionalLight(hex("#fff0dc"), 2.6);
  const hemi = new THREE.HemisphereLight(hex("#cfe0ff"), hex("#4a4232"), 0.45);
  scene.add(key, key.target, fill, rim, hemi);
  // far-scene sun shadow (ruin + trees do not need it; the key shadow is framed tightly on the character and ledge)
  // WO-TECH-6c-light: day key 3.8->3.2, day rim 2.4->1.6, day environmentIntensity 0.9->0.7 (blown-out shoulder/hair highlights); night values unchanged
  function applyTime() {
    const day = timeMode === "day";
    scene.background = day ? skyDay : skyNight; scene.environment = day ? envDay : envNight;
    scene.backgroundIntensity = day ? 1.0 : 1.0; scene.environmentIntensity = day ? 0.7 : 0.55;
    scene.fog.color.copy(day ? FOGDAY : FOGNIGHT); scene.fog.density = day ? 0.0042 : 0.006;
    key.color.set(day ? "#ffc98e" : "#a8bfff"); key.intensity = day ? 3.2 : 1.15; key.position.set(day ? 3.6 : -2.6, day ? 3.6 : 4.8, day ? 2.6 : 1.2);
    fill.color.set(day ? "#a9c2ff" : "#5d6f9c"); fill.intensity = day ? 0.9 : 0.35; fill.position.set(-3.5, 1.8, 2.5);
    rim.color.set(day ? "#fff0dc" : "#9fb8ff"); rim.intensity = day ? 1.6 : 2.2; rim.position.set(-1.8, 2.6, -3.6);
    hemi.color.set(day ? "#cfe0ff" : "#33405e"); hemi.groundColor.set(day ? "#4a4232" : "#120f0c"); hemi.intensity = day ? 0.45 : 0.25;
    fireLight.intensity = day ? 0.0 : 9; fireM.uniforms.uOn.value = day ? 0.35 : 1.0;
    motesM.color.set(day ? "#fff4d6" : "#d6ff8a"); motesM.size = day ? 0.018 : 0.03; motesM.opacity = day ? 0.45 : 0.85;
    birds.forEach((b) => (b.visible = day));
    expo = day ? 1.0 : 1.15;
    if (bdTex) scene.background = bdTex;   // WO-TECH-10A: a race backdrop stays put when day/night flips or the HDRI finishes loading
  }
  let expo = 1.0;
  // ---------- WO-TECH-10A race backdrops (t2704u / t2705u, M-717315): one painted 2048x1366 backdrop per race behind the stage.
  // tiefling volcanic, human pasture, dragon swamp, dwarf cave, elf forest; orc (and any other race) keeps the default HDRI sky + vista parallax.
  // Drawn as scene.background (aspect-cover via the texture matrix), so scene.environment / lighting / reflections are untouched.
  const BACKDROPS = { tiefling: "backdrops/bg_tiefling_volcanic.webp", human: "backdrops/bg_human_pasture.webp", dragon: "backdrops/bg_dragon_swamp.webp", dwarf: "backdrops/bg_dwarf_cave.webp", elf: "backdrops/bg_elf_forest.webp" };
  const bdLoader = new THREE.TextureLoader(), bdCache = {};
  let bdWant = null, bdRace = null, bdTex = null, bdSeq = 0, bdState = "default";
  function bdCover() {
    if (!bdTex) return; const img = bdTex.image || {}, iw = img.width || 2048, ih = img.height || 1366;
    const ia = iw / ih, va = (W > 1 && H > 1) ? W / H : (camera.aspect || 1);
    if (va > ia) { const ry = ia / va; bdTex.repeat.set(1, ry); bdTex.offset.set(0, (1 - ry) * 0.5); }
    else { const rx = va / ia; bdTex.repeat.set(rx, 1); bdTex.offset.set((1 - rx) * 0.5, 0); }
    bdTex.updateMatrix();
  }
  function bdDefault() {   // restore exactly the default background (same expressions as applyTime)
    bdTex = null; vistaPlanes.forEach((p) => { p.visible = true; }); shafts.forEach((q) => { q.visible = true; });
    const day = timeMode === "day"; scene.background = day ? skyDay : skyNight; bdState = "default";
  }
  function bdShow(t) {
    bdTex = t; vistaPlanes.forEach((p) => { p.visible = false; }); shafts.forEach((q) => { q.visible = false; });   // shafts are warm sky beams of the default vista
    scene.background = t; bdCover(); bdState = "backdrop";
  }
  function setBackdrop(race) {
    const r = String(race || "").toLowerCase(); bdWant = r; const url = BACKDROPS[r], seq = ++bdSeq;
    if (!url) { bdRace = r; bdDefault(); return Promise.resolve(backdropState()); }
    if (bdCache[url]) { bdRace = r; bdShow(bdCache[url]); return Promise.resolve(backdropState()); }
    return new Promise((res) => { bdLoader.load(url, (t) => {
        t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; bdCache[url] = t;
        if (seq === bdSeq) { bdRace = r; bdShow(t); }
        res(backdropState());
      }, undefined, () => {   // missing/failed file: fall back to the default background, no throw
        if (seq === bdSeq) { bdRace = r; bdDefault(); bdState = "fallback-default"; }
        res(backdropState());
      }); });
  }
  function backdropState() { return { want: bdWant, race: bdRace, url: bdTex ? (BACKDROPS[bdRace] || null) : null, state: bdState, repeat: bdTex ? [+bdTex.repeat.x.toFixed(4), +bdTex.repeat.y.toFixed(4)] : null, offset: bdTex ? [+bdTex.offset.x.toFixed(4), +bdTex.offset.y.toFixed(4)] : null, vistaVisible: vistaPlanes.map((p) => p.visible) }; }
  const fx = makeComposer(scene, camera, { ao: false, bokeh: true, bloom: 0.22, bloomThreshold: 1.0, aoRadius: 0.16 });
  if (fx.bokeh) { fx.bokeh.enabled = true; }
  // ================================================================= character
  const root = new THREE.Group(); scene.add(root);
  const models = {}, loading = {}; let cur = null, want = null, look = null;
  let yaw = 0.35, yawVel = 0, dragging = false, zoom = 1, frameMode = "body", lastInteract = 0, inset = { l: 0, r: 0, t: 0, b: 0 };
  const camPos = new THREE.Vector3(0, 1.2, 4.2), camTgt = new THREE.Vector3(0, 1, 0);
  const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion();
  const CLOTH = { human: "#2f4466", dwarf: "#7a2a1e", tiefling: "#5e1a2a", elf: "#2f5634", orc: "#4d3a24", dragon: "#1f4a44" };
  const outfitTex = makeOutfitTexFactory(THREE);
  const strands = new THREE.TextureLoader().load("tex3/strands.png"); strands.colorSpace = THREE.SRGBColorSpace; strands.anisotropy = 8;
  const scaleTex = (n, srgb) => { const t = new THREE.TextureLoader().load("tex/scale_" + n + ".jpg"); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  const SCALE = { a: scaleTex("albedo", true), n: scaleTex("normal", false), r: scaleTex("rough", false) };
  function lumTint(m, strength) { // recolour a texture by its luminance (keeps texture detail, sets hue from material colour)
    m.userData.tint = { value: strength };
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => { if (prev) prev(s, r); s.uniforms.uTintK = m.userData.tint;
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uTintK;").replace("#include <map_fragment>", "#ifdef USE_MAP\n vec4 texelColor = texture2D( map, vMapUv ); float tl=dot(texelColor.rgb,vec3(0.299,0.587,0.114)); diffuseColor.rgb *= mix(texelColor.rgb, vec3(tl*1.9), uTintK); diffuseColor.a*=texelColor.a;\n#endif"); };
    m.customProgramCacheKey = () => "tint" + (m.alphaTest > 0 ? "a" : "") + m.type;
    return m; }
  // strand-card hair: alpha-tested core layer + alpha-hashed outer layers (soft flyaway edges), root-to-tip gradient,
  // anisotropic (along-strand) highlight, translucent sheen; sways with the head
  function hairMat(src, cutoff, shade) {
    const outer = cutoff > 0.5;
    const m = new THREE.MeshPhysicalMaterial({ map: src.map || null, side: THREE.DoubleSide, roughness: 0.38, metalness: 0, sheen: 0.8, sheenRoughness: 0.3, sheenColor: new THREE.Color(1, 0.92, 0.8),
      anisotropy: 0.85, anisotropyRotation: Math.PI / 2, specularIntensity: 0.9 });
    if (outer) { m.alphaHash = true; } else { m.alphaTest = cutoff; }
    m.userData.shade = shade; m.userData.sway = { value: new THREE.Vector2() }; m.userData.top = { value: 1.7 };
    lumTint(m, 1.0); const prev = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => { prev(s, r); s.uniforms.uSway = m.userData.sway; s.uniforms.uTop = m.userData.top;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform vec2 uSway; uniform float uTop; varying float vRoot;").replace("#include <begin_vertex>", "#include <begin_vertex>\n{ float k=clamp((uTop-position.y)/0.32,0.0,1.0); vRoot=k; k*=k; transformed.xz+=uSway*k*0.05; }");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vRoot;").replace("#include <color_fragment>", "#include <color_fragment>\n diffuseColor.rgb *= mix(0.55, 1.18, smoothstep(0.0, 0.9, vRoot));"); };
    m.customProgramCacheKey = () => "hair2" + (outer ? "h" : "t") + cutoff; return m; }
  function eyeMat(src) {
    const m = new THREE.MeshPhysicalMaterial({ map: src.map || null, alphaTest: 0.5, roughness: 0.2, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.14, ior: 1.376, specularIntensity: 1 });
    m.userData.iris = { value: new THREE.Color("#556070") };
    m.onBeforeCompile = (s) => { s.uniforms.uIris = m.userData.iris;
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uIris;").replace("#include <map_fragment>",
        "#include <map_fragment>\n{ float lum=dot(diffuseColor.rgb,vec3(0.33)); float sat=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)); float iris=smoothstep(0.62,0.42,lum)*smoothstep(0.03,0.12,sat+0.1*(1.0-lum)); float pupil=smoothstep(0.10,0.04,lum); diffuseColor.rgb=mix(diffuseColor.rgb, uIris*(0.35+1.5*lum), iris*(1.0-pupil)); diffuseColor.rgb=mix(diffuseColor.rgb, vec3(0.012), pupil); }"); };
    m.customProgramCacheKey = () => "eye"; return m; }
  function dragonEyeMat() {
    const m = new THREE.MeshPhysicalMaterial({ roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.14, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0.25 });   // anti-flicker: no sub-pixel mirror highlights for bloom to catch
    m.userData.iris = { value: new THREE.Color("#d8a020") };
    m.onBeforeCompile = (s) => { s.uniforms.uIris = m.userData.iris; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vU;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvU=uv;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uIris; varying vec2 vU;").replace("#include <map_fragment>",
        "{ vec2 q=vU-0.5; float r=length(q); float slit=smoothstep(0.035,0.02,abs(q.x)*(1.0+3.0*q.y*q.y))*step(r,0.42); float ring=0.72+0.5*r; diffuseColor.rgb=mix(uIris*ring, uIris*0.25, smoothstep(0.38,0.5,r)); diffuseColor.rgb=mix(diffuseColor.rgb, vec3(0.01), slit); }")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance*=diffuseColor.rgb;"); };
    m.customProgramCacheKey = () => "deye"; return m; }
  // in-house pore / micro-wrinkle detail normal map (procedural, tangent space), tiled finely over the skin UVs
  const PORES = (() => { const S = 512, cv = document.createElement("canvas"); cv.width = cv.height = S; const g = cv.getContext("2d"); const h = new Float32Array(S * S);
    for (let i = 0; i < 9000; i++) { const x = Math.random() * S | 0, y = Math.random() * S | 0, r = 1 + Math.random() * 1.6, d = 0.4 + Math.random() * 0.6;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const q = Math.hypot(dx, dy) / r; if (q < 1.6) h[((y + dy + S) % S) * S + ((x + dx + S) % S)] -= d * Math.exp(-q * q * 2); } }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) h[y * S + x] += 0.25 * Math.sin((x + 0.3 * y) * 0.21) * Math.sin(y * 0.05);
    const im = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const hx = h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S], hy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
      const n = new THREE.Vector3(-hx * 1.2, -hy * 1.2, 1).normalize(); const o = (y * S + x) * 4; im.data[o] = (n.x * 0.5 + 0.5) * 255; im.data[o + 1] = (n.y * 0.5 + 0.5) * 255; im.data[o + 2] = (n.z * 0.5 + 0.5) * 255; im.data[o + 3] = 255; }
    g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; return t; })();
  // subsurface approximation: wrapped, red-shifted diffuse for light bleeding through skin at the terminator
  const SSS_CHUNK = THREE.ShaderChunk.lights_physical_pars_fragment.replace("vec3 irradiance = dotNL * directLight.color;",
    "float wrapNL = saturate( ( dot( geometryNormal, directLight.direction ) + 0.45 ) / 1.45 ); vec3 irradiance = ( dotNL + uSSS * vec3( 0.95, 0.38, 0.22 ) * max( 0.0, wrapNL - dotNL ) ) * directLight.color;");
  function skinMat(race, src) {
    const dr = race === "dragon";
    const m = new THREE.MeshPhysicalMaterial({ roughness: dr ? 0.8 : 0.85, metalness: 0, envMapIntensity: 0.35, specularIntensity: 0.0, sheen: 0.0, sheenRoughness: 0.65, sheenColor: hex(dr ? "#9aa880" : "#ff8a6a"), clearcoat: dr ? 0.12 : 0.0, clearcoatRoughness: 0.55,   // WO-TECH-8b: zero dielectric specular kills the pinpoint GGX sparkles on fingers/face that bloom turned into fireballs
      map: dr ? SCALE.a : (src.map || null), normalMap: dr ? SCALE.n : PORES, roughnessMap: dr ? SCALE.r : null, emissive: new THREE.Color(0, 0, 0), emissiveIntensity: 1.6 });
    if (dr) { m.normalScale.set(0.7, 0.7); m.clearcoat = 0.1; } else { m.normalScale.set(0.2, 0.2); }
    m.userData.nrep = { value: dr ? 8.0 : 24.0 }; m.userData.sss = { value: dr ? 0.18 : 0.22 };
    m.userData.over = { value: null }; m.userData.rep = { value: dr ? 8.0 : 1.0 }; m.userData.tint = { value: dr ? 1.0 : 0.82 };
    m.onBeforeCompile = (s) => { s.uniforms.uOver = m.userData.over; s.uniforms.uRep = m.userData.rep; s.uniforms.uTintK = m.userData.tint; s.uniforms.uNRep = m.userData.nrep; s.uniforms.uSSS = m.userData.sss;
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uOver; uniform float uRep; uniform float uTintK; uniform float uNRep; uniform float uSSS;").replace("#include <lights_physical_pars_fragment>", SSS_CHUNK)
        .replace("#include <map_fragment>", "#ifdef USE_MAP\n vec4 texelColor = texture2D( map, vMapUv*uRep ); float tl=dot(texelColor.rgb,vec3(0.299,0.587,0.114)); diffuseColor.rgb *= mix(texelColor.rgb, vec3(tl*1.05), uTintK);\n vec4 ov=texture2D(uOver, vMapUv); diffuseColor.rgb=mix(diffuseColor.rgb, ov.rgb, ov.a);\n#endif")
        .replace("#include <normal_fragment_maps>", "#ifdef USE_NORMALMAP_TANGENTSPACE\n vec3 mapN = texture2D( normalMap, vNormalMapUv*uNRep ).xyz * 2.0 - 1.0; mapN.xy *= normalScale; normal = normalize( tbn * mapN );\n#endif")
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughness;\n#ifdef USE_ROUGHNESSMAP\n roughnessFactor *= texture2D( roughnessMap, vRoughnessMapUv*uRep ).g;\n#else\n roughnessFactor *= 1.0;   // WO-TECH-8b: constant matte roughness; the old pore-blue modulation drove pit texels glossy and sparkled into bloom under key 3.2\n#endif")
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.03,0.01,0.006);"); };
    m.customProgramCacheKey = () => "skin" + race; return m; }
  function offsetGeo(geo, d) {
    const cg = geo.clone(), p = cg.attributes.position, nn = cg.attributes.normal;
    if (!p || !nn) return cg;
    const arr = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      arr[i * 3] = p.getX(i) + nn.getX(i) * d * 0.5;
      arr[i * 3 + 1] = p.getY(i) + nn.getY(i) * d * 0.5;
      arr[i * 3 + 2] = p.getZ(i) + nn.getZ(i) * d * 0.5;
    }
    cg.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    return cg;
  }
  function hornMat(info, race) {
    const m = (info.mats.horn = info.mats.horn || new THREE.MeshPhysicalMaterial({ roughness: 0.55, clearcoat: 0.4, clearcoatRoughness: 0.35, color: hex(race === "dragon" ? "#cdb98a" : "#4a3a2e") }));
    if (!m.normalMap) { m.normalMap = ktxTex("rock_face_nor_gl", false, 1.5); m.roughnessMap = ktxTex("rock_face_arm", false, 1.5); }
    return m;
  }
  function hmBodyMat(src, key) {
    const m = new THREE.MeshPhysicalMaterial({
      map: src.map || null, normalMap: src.normalMap || null, roughnessMap: src.roughnessMap || null, metalnessMap: src.metalnessMap || null,
      aoMap: src.aoMap || null, roughness: src.roughness ?? 0.65, metalness: src.metalness ?? 0.25,
      envMapIntensity: 0.85, clearcoat: 0.04, clearcoatRoughness: 0.55, side: THREE.DoubleSide
    });
    if (src.normalScale) m.normalScale.copy(src.normalScale);
    m.userData.uCls = { value: new THREE.Color(1, 1, 1) };
    m.userData.uClsK = { value: 0 };
    m.onBeforeCompile = (s) => {
      s.uniforms.uCls = m.userData.uCls; s.uniforms.uClsK = m.userData.uClsK;
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 uCls; uniform float uClsK;")
        .replace("#include <map_fragment>", "#include <map_fragment>\n{ float hmL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); vec3 hmT = uCls * (hmL * 1.95 + 0.03); diffuseColor.rgb = mix(diffuseColor.rgb, hmT, uClsK); }");
    };
    m.customProgramCacheKey = () => "hmbody_" + key;
    return m;
  }
  function setupModel(key, race, g) {
    const sc = g.scene, info = { race, key, root: sc, scene: sc, skinned: true, bones: {}, mats: {}, subshells: {}, hair: {}, hairList: [], beards: {}, horns: {}, morphMeshes: [], skinMeshes: [], sockets: {}, rig: sc, rigScale: 1, mounts: {}, gear: null, gearKey: null, gearMode: "hand", qrClips: {}, outfitState: null };
    sc.traverse((o) => { if (o.isBone) info.bones[o.name] = o; });
    const list = []; sc.traverse((o) => { if (o.isMesh) list.push(o); });
    const tagName = (o) => { let p = o; while (p && p !== sc) { if (/^(Hair_|Beard_|Horn[ABC]|SK_Hero_|human_m_|Frill)/.test(p.name)) return p.name; p = p.parent; } return o.name; };
    let skin = null; const capeC = hex(CLOTH[race]);
    list.forEach((o) => {
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      const n = (o.material && o.material.name) || "", tn = tagName(o);
      if (o.morphTargetDictionary) info.morphMeshes.push(o);
      if (/Icosphere/.test(o.name)) { o.visible = false; return; }
      if (/^Hair_/.test(tn)) { const src = o.material;
        const layers = [o]; o.material = hairMat(src, 0.3, 0.72);
        [[0.010, 0.55, 0.88], [0.022, 0.8, 1.0]].forEach(([d, cut, sh]) => { const c = o.clone(); c.material = hairMat(src, cut, sh); c.geometry = offsetGeo(o.geometry, d);
          o.parent.add(c); if (o.isSkinnedMesh && o.skeleton) c.bind(o.skeleton, o.bindMatrix); layers.push(c); });
        (info.hair[tn] = info.hair[tn] || []).push(...layers); layers.forEach((l) => info.hairList.push(l.material)); return; }
      if (/^Beard_/.test(tn)) { o.material = hairMat({ map: strands }, 0.3, 0.8); o.material.side = THREE.DoubleSide; (info.beards[tn] = info.beards[tn] || []).push(o); info.hairList.push(o.material); return; }
      if (race === "tiefling" && /^(Tail|SK_Hero_Tail_)/.test(tn)) { o.material = info.mats.tail = info.mats.tail || (() => { const m = new THREE.MeshPhysicalMaterial({ roughness: 0.55, sheen: 0.4, sheenColor: hex("#ff9070"), clearcoat: 0.15 }); m.normalMap = ktxTex("brown_leather_nor_gl", false, 2); m.normalScale.set(0.35, 0.35); return m; })(); return; }
      const hm = tn.match(/^(?:Horn|SK_Hero_Horns_)([ABC])/);
      if (hm) { const st = hm[1]; o.material = hornMat(info, race); (info.horns[st] = info.horns[st] || []).push(o); return; }
      if (/^(Frill|SK_Hero_Hair_crest)/.test(tn)) { o.material = hornMat(info, race); return; }
      const subSlot = subshellSlot(tn);
      if (subSlot) (info.subshells[subSlot] = info.subshells[subSlot] || []).push(o);
      if (key === "human_m" && (n === "body" || tn === "SK_Hero_Body_human_m" || tn === "human_m_cape" || tn === "human_m_scabbard")) {
        if (tn === "human_m_cape") o.material = info.mats.hmCape = info.mats.hmCape || hmBodyMat(o.material, "cape");
        else if (tn === "human_m_scabbard") o.material = info.mats.hmScab = info.mats.hmScab || hmBodyMat(o.material, "scab");
        else o.material = info.mats.hmBody = info.mats.hmBody || hmBodyMat(o.material, "body");
        return;
      }
      if (/\.body$|^Human\.body/.test(n) || o.name === "Human" || /^Human$/.test(tn)) { if (!skin) skin = info.mats.skin = skinMat(race, o.material); o.material = skin; info.skinMeshes.push(o); return; }
      if (/high-poly|low-poly/.test(n)) { o.material = info.mats.eye = eyeMat(o.material); return; }
      if (/eyebrow|eyelash/.test(n)) { const m = o.material; m.alphaTest = 0.35; m.transparent = false; m.side = THREE.DoubleSide; m.depthWrite = true; (info.mats.brow = info.mats.brow || []).push(m); return; }
      if (/teeth|tongue/.test(n)) { o.material.roughness = 0.35; o.material.transparent = false; return; }
      const set = (m) => { o.material = m; };
      if (n === "Plate") set(info.mats.plate = info.mats.plate || (() => { const m = new THREE.MeshPhysicalMaterial({ metalness: 1, roughness: 1, clearcoat: 0.12, clearcoatRoughness: 0.42, envMapIntensity: 1.1 });
          m.map = ktxTex("engraved_steel_diffuse", true, 1); m.normalMap = ktxTex("engraved_steel_nor_gl", false, 1); m.roughnessMap = m.metalnessMap = ktxTex("engraved_steel_arm", false, 1); m.aoMap = m.roughnessMap;
          m.color.set(race === "dwarf" ? "#e6c690" : race === "elf" ? "#dfe6e8" : race === "orc" ? "#a8a29a" : race === "tiefling" ? "#c9b7b2" : "#d6dade"); return m; })());
      else if (n === "Leather") set(info.mats.leather = info.mats.leather || (() => { const m = pbr("brown_leather", 1); m.color.set("#8a6040"); m.userData.outfitProcedural = true; return m; })());
      else if (n === "Trim") set(info.mats.trim = info.mats.trim || (() => { const m = new THREE.MeshPhysicalMaterial({ roughness: 0.55, metalness: 0.2, envMapIntensity: 0.9 }); m.color.set("#b08d3c"); m.userData.outfitProcedural = true; return m; })());
      else if (n === "Strap") set(info.mats.strap = info.mats.strap || (() => { const m = pbr("brown_leather", 1); m.color.set("#5a3a24"); m.userData.outfitProcedural = true; return m; })());
      else if (n === "Linen") set(info.mats.linen = info.mats.linen || (() => { const m = pbr("rough_linen", 1); m.color.set("#a8916c"); m.userData.outfitProcedural = true; return m; })());
      else if (n === "Wool") set(info.mats.wool = info.mats.wool || (() => { const m = pbr("poly_wool_herringbone", 1); m.color.set("#8a7c68"); m.userData.outfitProcedural = true; return m; })());
      else if (n === "Skirt") set(info.mats.skirt = info.mats.skirt || (() => { const m = pbr("poly_wool_herringbone", 1); m.color.copy(capeC).lerp(hex("#3a3530"), 0.55); m.side = THREE.DoubleSide; m.userData.outfitProcedural = true; return m; })());
      else if (n === "Tabard") set(info.mats.tabard = info.mats.tabard || (() => { const m = new THREE.MeshPhysicalMaterial({ roughness: 0.85, sheen: 0.6, sheenRoughness: 0.65, side: THREE.DoubleSide });
          m.map = ktxTex("quatrefoil_jacquard_fabric_diffuse", true, 1); m.normalMap = ktxTex("quatrefoil_jacquard_fabric_nor_gl", false, 1); m.roughnessMap = ktxTex("quatrefoil_jacquard_fabric_arm", false, 1);
          m.color.copy(capeC).multiplyScalar(1.4); m.sheenColor.copy(capeC).multiplyScalar(1.8); m.userData.outfitProcedural = true; return m; })());
      else if (n === "Cape") set(info.mats.cape = info.mats.cape || (() => { const m = new THREE.MeshPhysicalMaterial({ roughness: 0.85, sheen: 0.6, sheenRoughness: 0.65, side: THREE.DoubleSide });
          m.map = ktxTex("quatrefoil_jacquard_fabric_diffuse", true, 1); m.normalMap = ktxTex("quatrefoil_jacquard_fabric_nor_gl", false, 1); m.roughnessMap = ktxTex("quatrefoil_jacquard_fabric_arm", false, 1);
          m.color.copy(capeC).multiplyScalar(1.4); m.sheenColor.copy(capeC).multiplyScalar(1.8); m.userData.outfitProcedural = true; return m; })());
      else if (n === "Brass") set(info.mats.brass = info.mats.brass || (() => { const m = new THREE.MeshStandardMaterial({ color: hex("#c9a25a"), metalness: 1, roughness: 0.32 }); m.roughnessMap = ktxTex("metal_plate_arm", false, 1); return m; })());
      else if (n === "Tusk") set(info.mats.tusk = info.mats.tusk || (() => { const m = new THREE.MeshPhysicalMaterial({ color: hex("#efe4c8"), roughness: 0.38, clearcoat: 0.5 }); m.normalMap = ktxTex("plastered_stone_wall_nor_gl", false, 3); m.normalScale.set(0.3, 0.3); return m; })());
      else if (n === "Claw") set(new THREE.MeshPhysicalMaterial({ color: hex("#1e1a16"), roughness: 0.3, clearcoat: 0.8 }));
      else if (n === "DragonHide" || n === "DragonBelly") { const belly = n === "DragonBelly"; const m = (info.mats[n] = info.mats[n] || new THREE.MeshPhysicalMaterial({ map: SCALE.a, normalMap: SCALE.n, roughnessMap: SCALE.r, roughness: 0.6, clearcoat: 0.3, clearcoatRoughness: 0.4, sheen: 0.3, sheenColor: hex("#9aa880") }));
        if (!m.userData.tint) { lumTint(m, 1.0); m.normalScale.set(1.3, 1.3); } o.material = m; if (belly) info.mats.belly = m; else info.mats.hide = m; }
      else if (n === "DragonEye") { o.material = info.mats.deye = info.mats.deye || dragonEyeMat(); }
      else if (n === "Horn") { o.material = hornMat(info, race); }
    });
    // hide everything optional; look decides
    Object.values(info.hair).forEach((a) => a.forEach((o) => (o.visible = false))); Object.values(info.beards).forEach((a) => a.forEach((o) => (o.visible = false))); Object.values(info.horns).forEach((a) => a.forEach((o) => (o.visible = false)));
    info.hairKeys = Object.keys(info.hair).sort((a, b) => list.findIndex((o) => o.name.startsWith(a)) - list.findIndex((o) => o.name.startsWith(b)));
    sc.updateMatrixWorld(true);
    const hb = bone(info, "head"); if (hb) { const v = new THREE.Vector3(); hb.getWorldPosition(v); info.headY = v.y; info.hairList.forEach((m) => (m.userData.top.value = v.y + 0.02)); }
    // overlay canvas for scars / tattoos (skin UV space) and a rune glow canvas
    info.over = document.createElement("canvas"); info.over.width = info.over.height = 1024; info.overTex = new THREE.CanvasTexture(info.over); info.overTex.flipY = false; info.overTex.colorSpace = THREE.SRGBColorSpace;
    info.glow = document.createElement("canvas"); info.glow.width = info.glow.height = 1024; info.glowTex = new THREE.CanvasTexture(info.glow); info.glowTex.flipY = false; info.glowTex.colorSpace = THREE.SRGBColorSpace;
    if (skin) { skin.userData.over.value = info.overTex; skin.emissiveMap = info.glowTex; skin.emissive.set("#000000"); skin.needsUpdate = true; }   // glow gate: dark unless the player picked glowing runes (a skin compiled before the map was set glowed white all over)
    info.blinkT = 2 + Math.random() * 3; info.blink = 0; info.look = { yaw: 0, pitch: 0, ty: 0, tp: 0, t: 1.5 }; info.eye = { y: 0, p: 0 };
    info.sway = new THREE.Vector2(); info.swayV = new THREE.Vector2(); info.prevHead = new THREE.Vector3(); info.headVel = new THREE.Vector3();
    info.rest = {}; for (const k in info.bones) info.rest[k] = info.bones[k].quaternion.clone();
    info.sockets = indexSockets(sc);
    const hEst = Math.max(1.2, (info.headY || 1.55) / 0.86);
    info.cfg = { height: hEst, neck: 0.835, idle: false };
    const hrB = bone(info, "hand_r"), hlB = bone(info, "hand_l");
    const hRv = new THREE.Vector3(0.35, hEst * 0.48, 0.05), hLv = new THREE.Vector3(-0.35, hEst * 0.48, 0.05);
    if (hrB) hrB.getWorldPosition(hRv); if (hlB) hlB.getWorldPosition(hLv);
    info.hand = { r: hRv, l: hLv }; info.backZ = -0.14 * hEst;
    snapshotRestPose(info, sc);
    info.idleClip = buildIdleClip(info);
    return info;
  }
  function bone(m, n) { const B = m.bones; return B[n] || B[n.replace(".", "")] || B[n.replace(".", "_")]; }
  // ---------- bone sockets (WO-TECH-2). Contract: specs/ue5-hero-rig-socket-spec.md (d1649409) + assets/hero/rig/ue5-socket-spec.md (80f5c5d8, rulings D17/D18/D20/D22/D28).
  // A socket is an Empty named SOCKET_<kind>_<place>[_<side>] parented to a bone. A prop is mounted as a child of its socket with an IDENTITY local transform
  // (position 0, quaternion identity, scale 1); the prop is authored in the socket frame (+X tip, +Z working face, origin grip centre), so no per-weapon offsets.
  // Sockets are protected: nothing here removes, renames or re-transforms a SOCKET_* node, only adds and removes prop children under it.
  const SOCKET_PREFIX = "SOCKET_";
  const SOCKETS_REQUIRED = ["SOCKET_grip_r", "SOCKET_grip_l", "SOCKET_carry_shield_l", "SOCKET_stow_bow_back", "SOCKET_stow_staff_back", "SOCKET_stow_shield_back", "SOCKET_stow_sword_hip_l", "SOCKET_stow_sword_hip_r", "SOCKET_stow_shield_hip_l", "SOCKET_pouch_belt", "SOCKET_coin_r", "SOCKET_item_r"];   // 12 on every race (bow stow is not exposed on Dragons, W56)
  const SOCKETS_OPTIONAL = ["SOCKET_wear_head", "SOCKET_wear_cape_l", "SOCKET_wear_cape_r", "SOCKET_wear_charm", "SOCKET_claw_strike_l", "SOCKET_claw_strike_r", "SOCKET_breath_origin"];   // race-specific, see ue5-socket-spec.md 6.2
  const SOCKETS_KNOWN = SOCKETS_REQUIRED.concat(SOCKETS_OPTIONAL);
  const isSocketNode = (o) => !!o && typeof o.name === "string" && o.name.startsWith(SOCKET_PREFIX);
  const isPropNode = (o) => !!o && !!o.userData && o.userData.icdProp === true;
  function hasSocketNodes(node, belowOnly) { let f = false; if (node) node.traverse((o) => { if (isSocketNode(o) && !(belowOnly && o === node)) f = true; }); return f; }
  function indexSockets(node) { const map = {}; if (node) node.traverse((o) => { if (isSocketNode(o) && !map[o.name]) map[o.name] = o; }); return map; }   // first node of a name wins
  function forEachBodyMesh(node, fn) { if (isSocketNode(node) || isPropNode(node)) return; if (node.isMesh) fn(node); for (let i = 0; i < node.children.length; i++) forEachBodyMesh(node.children[i], fn); }   // hero body only: never descends into a SOCKET_* subtree or a mounted prop
  function disposeProp(obj, all) { obj.traverse((o) => { if (!all && !(o.userData && o.userData.icdOwned)) return; if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((q) => q.dispose()); }); }   // owned resources only, unless the caller hands the prop over (opts.dispose): cached prop geometry/materials are shared and stay alive
  // ---------- drop-in hero GLBs (ready-made, sourced models: one fused, textured mesh; no skeleton needed).
  // A key listed here replaces the procedural MPFB build. Idle life (breathing, head look-at, cape drift) is done in the vertex shader
  // from per-vertex weights computed at load, so any upright, front-facing (+Z) GLB drops in. Sources/licences: CREDITS-ASSETS.md.
  // WO-TECH-8: all 12 UE5 rigged GLBs live in models/chars/<race>.glb. human_m is the 3-mesh Meshy warrior base (SK_Hero_Body_human_m + cape + scabbard) with UV mask recolouring; the other 11 races are modular MPFB+armor UE5 rigs handled by setupModel.
  const HERO = {};   // WO-TECH-9: all 12 UE5 rigged GLBs (including modular human_m) go through setupModel
  // region masks (offline, tools/hero_masks.py): R skin, G hair, B eyes in the hero's UV space, plus each region's mean albedo luminance
  let maskInfo = null; const maskJson = () => maskInfo || (maskInfo = fetch("models/hero/masks.json").then((r) => r.json()).catch(() => ({})));
  function heroMask(key, U) { maskJson().then((J) => { const d = J[key]; if (!d) return; U.uRefL.value.set(...d.refL.map((x) => Math.pow(Math.max(x, 0.02), 2.2))); if (d.refC) { U.uRefC0.value.set(...d.refC[0]); U.uRefC1.value.set(...d.refC[1]); U.uRefC2.value.set(...d.refC[2]); } /* v2 masks: per-region reference chroma */
    new THREE.TextureLoader().load("models/hero/" + key + "_mask.png", (t) => { t.flipY = false; t.colorSpace = THREE.NoColorSpace; U.uMask.value = t; U.uMaskOn.value = heroColorsOn ? 1 : 0; U._ready = true; }); }); }
  let heroColorsOn = false;
  function heroColors(m) { const L = look, U = m.heroU; if (!L || !U) return; const dr = m.race === "dragon";
    if (L.skinHex) U.uSkinC.value.set(dr && L.hcolHex ? L.hcolHex : L.skinHex); if (L.hcolHex) U.uHairC.value.set(L.hcolHex); if (L.eyesHex) U.uEyeC.value.set(L.eyesHex);
    heroColorsOn = !!(L.skinHex || L.hcolHex || L.eyesHex); U.uMaskOn.value = U._ready && heroColorsOn ? 1 : 0; }
  const heroShader = (U) => (sh) => { Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aHead; attribute float aBreath; attribute float aCape; uniform mat3 uHead; uniform vec3 uPivot; uniform float uBreath; uniform vec2 uCape; varying float vCls;")
          .replace("#include <uv_vertex>", "#include <uv_vertex>\nvCls = aCape;")
          .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nobjectNormal = normalize(mix(objectNormal, uHead * objectNormal, aHead));")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed = mix(transformed, uHead * (transformed - uPivot) + uPivot, aHead);\ntransformed.xz += transformed.xz * uBreath * aBreath;\ntransformed.xz += uCape * aCape * aCape;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uCls; uniform float uClsK; varying float vCls; uniform sampler2D uMask; uniform float uMaskOn; uniform vec3 uSkinC; uniform vec3 uHairC; uniform vec3 uEyeC; uniform vec3 uRefL; uniform vec3 uRefC0; uniform vec3 uRefC1; uniform vec3 uRefC2;\nconst vec3 YW = vec3(0.2126, 0.7152, 0.0722);\nvec3 rcKnee(vec3 c) { float y = dot(c, YW); return y > 0.30 ? c * ((0.30 + (y - 0.30) * 0.5) / y) : c; }\nvec3 rcRegion(vec3 a, float l, vec3 C, float ref, vec3 rc) { float r = l / max(ref, 1e-3); float t = smoothstep(0.0, 1.0, clamp((dot(C, YW) / max(ref, 1e-3) - 2.0) / 10.0, 0.0, 1.0)); r = pow(max(r, 0.0), mix(1.0, 0.6, t)); vec3 det = clamp((a / max(l, 1e-4)) / rc, 0.6, 1.6); return C * r * (1.0 + (det - 1.0) * 0.5); }")
          .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.a = opacity;\n#ifdef USE_MAP\nif (uMaskOn > 0.5) { vec3 mk = texture2D(uMask, vMapUv).rgb; vec3 a0 = diffuseColor.rgb; vec3 c0 = a0; float l = dot(a0, YW);\n  c0 = mix(c0, rcRegion(a0, l, rcKnee(uSkinC), uRefL.x, uRefC0), mk.r); c0 = mix(c0, rcRegion(a0, l, rcKnee(uHairC), uRefL.y, uRefC1), mk.g); c0 = mix(c0, rcRegion(a0, l, uEyeC, uRefL.z, uRefC2), mk.b); /* v2: eye recolour back on (iris-only mask), detail keep, light-on-dark ease */ diffuseColor.rgb = c0; }\n#endif\n{ vec3 cc = diffuseColor.rgb; float mx = max(cc.r, max(cc.g, cc.b)), mn = min(cc.r, min(cc.g, cc.b)); float sat = (mx - mn) / max(mx, 1e-3); float lum = dot(cc, vec3(0.299, 0.587, 0.114));\n  float k = uClsK * smoothstep(0.08, 0.45, vCls) * smoothstep(0.12, 0.35, sat + 0.15); diffuseColor.rgb = mix(cc, uCls * (lum * 2.4 + 0.02), k); }"); };
  function setupHero(key, race, g, cfg) {
    const root = new THREE.Group(); root.name = "ICD_Hero_" + key; const meshes = []; g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    // WO-TECH-6a C2.48: a rigged GLB with SkinnedMesh (assets-src/ue5-hero human_m / dragon_m) keeps and renders its own skinned meshes,
    // so the animation mixer bound to g.scene drives the visible hero and the SOCKET_* bones its props ride. Static 0-skin GLBs keep the baked path below unchanged.
    let skinned = false; meshes.forEach((o) => { if (o.isSkinnedMesh) skinned = true; });
    const box = new THREE.Box3(); const toF32 = (geo) => { for (const k of Object.keys(geo.attributes)) { const a = geo.attributes[k]; if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute) continue;
        const n = a.count, s = a.itemSize, f = new Float32Array(n * s), get = [a.getX, a.getY, a.getZ, a.getW];
        for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) f[i * s + j] = get[j].call(a, i);
        geo.setAttribute(k, new THREE.BufferAttribute(f, s)); } };   // meshopt-quantized (int16/int8 normalized) attributes would clamp when transformed
    meshes.forEach((o) => { if (skinned) { const gc = o.geometry.clone(); toF32(gc); gc.applyMatrix4(o.matrixWorld); gc.computeBoundingBox(); box.union(gc.boundingBox); gc.dispose(); return; }   // measure only
      o.geometry = o.geometry.clone(); toF32(o.geometry); o.geometry.applyMatrix4(o.matrixWorld); o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox); });
    const H0 = box.max.y - box.min.y, s = cfg.height / H0, cx = (box.max.x + box.min.x) / 2, cz = (box.max.z + box.min.z) / 2;
    const Hh = cfg.height, neckY = cfg.neck * Hh, zc = 0;
    const U = { uHead: { value: new THREE.Matrix3() }, uPivot: { value: new THREE.Vector3(0, neckY, 0.0) }, uBreath: { value: 0 }, uCape: { value: new THREE.Vector2() }, uCls: { value: new THREE.Color(1, 1, 1) }, uClsK: { value: 0 },
      uMask: { value: null }, uMaskOn: { value: 0 }, uSkinC: { value: new THREE.Color(1, 1, 1) }, uHairC: { value: new THREE.Color(1, 1, 1) }, uEyeC: { value: new THREE.Color(1, 1, 1) }, uRefL: { value: new THREE.Vector3(0.5, 0.5, 0.5) }, uRefC0: { value: new THREE.Vector3(1, 1, 1) }, uRefC1: { value: new THREE.Vector3(1, 1, 1) }, uRefC2: { value: new THREE.Vector3(1, 1, 1) } };
    heroMask(key, U);
    let hR = new THREE.Vector3(-1e9, 0, 0), hL = new THREE.Vector3(1e9, 0, 0), bz = 1e9;   // bz: rearmost z of the torso band, used only by the legacy stow placement
    if (skinned) {   // dress the real skinned meshes in place: same hero material + shader as the baked body, but no geometry bake (skinning needs bind-pose vertices)
      meshes.forEach((o) => { const geo = o.geometry = o.geometry.clone(); toF32(geo);
        const n = geo.attributes.position.count;   // shader idle weights stay 0: clip animation replaces the shader idle on a rigged hero
        geo.setAttribute("aHead", new THREE.BufferAttribute(new Float32Array(n), 1)); geo.setAttribute("aBreath", new THREE.BufferAttribute(new Float32Array(n), 1)); geo.setAttribute("aCape", new THREE.BufferAttribute(new Float32Array(n), 1));
        const dress = (src) => { if (!src) src = new THREE.MeshStandardMaterial(); const m = new THREE.MeshPhysicalMaterial({ map: src.map || null, normalMap: src.normalMap || null, roughnessMap: src.roughnessMap || null, metalnessMap: src.metalnessMap || null,
          roughness: src.roughness ?? 1, metalness: src.metalness ?? 1, emissiveMap: src.emissiveMap || null, emissive: src.emissive ? src.emissive.clone() : new THREE.Color(0), aoMap: src.aoMap || null,
          emissiveIntensity: 0, envMapIntensity: 1.1, clearcoat: 0.05, clearcoatRoughness: 0.5, side: THREE.DoubleSide, transparent: false, alphaTest: 0 });
          if (src.normalScale) m.normalScale.copy(src.normalScale); m.name = src.name || ""; m.onBeforeCompile = heroShader(U); m.customProgramCacheKey = () => "hero"; src.dispose(); return m; };
        o.material = Array.isArray(o.material) ? o.material.map(dress) : dress(o.material);
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; });   // skinned bounds move with the pose: never cull on the bind-pose box
    } else
    meshes.forEach((o) => { const geo = o.geometry; geo.translate(-cx, -box.min.y, -cz); geo.scale(s, s, s); geo.computeBoundingBox();
      const p = geo.attributes.position, n = p.count, aH = new Float32Array(n), aB = new Float32Array(n), aC = new Float32Array(n);
      const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        aH[i] = ss(neckY - 0.03, neckY + 0.07, y) * (1 - ss(0.13, 0.22, Math.abs(x)));
        aB[i] = ss(0.58 * Hh, 0.68 * Hh, y) * (1 - ss(0.76 * Hh, 0.82 * Hh, y));
        aC[i] = ss(0.0, -0.18, z) * ss(0.78 * Hh, 0.1 * Hh, y);
        if (y > 0.3 * Hh && y < 0.62 * Hh) { if (-x > -hR.x || hR.x === -1e9) { if (hR.x === -1e9 || x < hR.x) hR.set(x, y, z); } if (hL.x === 1e9 || x > hL.x) hL.set(x, y, z); } if (y > 0.35 * Hh && y < 0.62 * Hh && z < bz) bz = z; }   // cape: behind the body, more toward the hem
      geo.setAttribute("aHead", new THREE.BufferAttribute(aH, 1)); geo.setAttribute("aBreath", new THREE.BufferAttribute(aB, 1)); geo.setAttribute("aCape", new THREE.BufferAttribute(aC, 1));
      const src = o.material; const m = new THREE.MeshPhysicalMaterial({ map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap,
        roughness: src.roughness ?? 1, metalness: src.metalness ?? 1, emissiveMap: src.emissiveMap || null, emissive: src.emissive ? src.emissive.clone() : new THREE.Color(0), aoMap: src.aoMap || null,
        emissiveIntensity: 0, envMapIntensity: 1.1, clearcoat: 0.05, clearcoatRoughness: 0.5, side: THREE.DoubleSide, transparent: false, alphaTest: 0 });   // cloaks are single-sided shells: draw both faces, ignore texture alpha (elf cloak edges looked see-through)
      if (src.normalScale) m.normalScale.copy(src.normalScale);
      m.onBeforeCompile = heroShader(U);
      m.customProgramCacheKey = () => "hero";
      const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; root.add(mesh); });
    // WO-TECH-2: a rigged GLB carries bones and SOCKET_* empties (specs/ue5-hero-rig-socket-spec.md). The fused baked meshes above stay the visible body;
    // the authored node tree is kept (same fit transform as the baked geometry: s * (v - c)) so props can ride real bones. Meshes are dropped from it,
    // SOCKET_* empties are never removed or edited. A legacy 0-skin GLB has none, so rigWrap stays null and props use the explicit legacy placement.
    let rigWrap = null;
    if (skinned || hasSocketNodes(g.scene)) {
      if (!skinned) meshes.forEach((o) => { if (isSocketNode(o) || hasSocketNodes(o, true)) o.visible = false; else o.removeFromParent(); });   // skinned: keep every mesh, it IS the visible body
      rigWrap = new THREE.Group(); rigWrap.name = "ICD_RigRoot"; rigWrap.scale.setScalar(s); rigWrap.position.set(-cx * s, -box.min.y * s, -cz * s); rigWrap.add(g.scene); root.add(rigWrap); rigWrap.updateMatrixWorld(true);
    }
    const sockets = indexSockets(rigWrap);
    const bones = {}, rest = {};
    g.scene.traverse((o) => { if (o.isBone) { bones[o.name] = o; rest[o.name] = o.quaternion.clone(); } });
    const hInfo = { key, race, root, hero: true, heroU: U, cfg, mats: {}, hair: {}, beards: {}, horns: {}, skinMeshes: [], hairList: [], hairKeys: [], bones, rest, headY: neckY + 0.13, hand: { r: hR.clone(), l: hL.clone() }, gear: null, gearKey: null, sockets, rig: rigWrap, rigScale: rigWrap ? s : null, mounts: {}, gearMode: "hand", backZ: bz < 1e8 ? bz : -0.1 * Hh,
      look: { yaw: 0, pitch: 0, ty: 0, tp: 0, t: 1.5 }, eye: { y: 0, p: 0 }, blinkT: 3, blink: 0, skinned, scene: g.scene, qrClips: {} };
    if (skinned && Object.keys(bones).length) { snapshotRestPose(hInfo, g.scene); hInfo.idleClip = buildIdleClip(hInfo); }
    return hInfo;
  }
  const _hm = new THREE.Matrix4(), _he = new THREE.Euler();
  function heroUpdate(m, dt, t) {
    if (!m.cfg || m.cfg.idle === false || m.skinned) return;   // rigged skinned hero: idle comes from animation clips, not the shader deformation   // static drop-in: no shader deformation until a rigged version replaces it
    const lk = m.look; lk.t -= dt;
    if (lk.t <= 0) { lk.t = 2 + Math.random() * 3; const toCam = Math.random() < 0.6; lk.tp = (Math.random() - 0.5) * 0.1; if (toCam) { let a = -yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); lk.ty = Math.max(-0.45, Math.min(0.45, a)); } else lk.ty = (Math.random() - 0.5) * 0.6; }
    const ease = 1 - Math.pow(0.02, dt); lk.yaw += (lk.ty - lk.yaw) * ease * 0.5; lk.pitch += (lk.tp - lk.pitch) * ease * 0.5;
    _he.set(lk.pitch, lk.yaw, 0); _hm.makeRotationFromEuler(_he); m.heroU.uHead.value.setFromMatrix4(_hm);
    m.heroU.uBreath.value = 0.006 * Math.sin(t * 1.55);
    const br = 0.5 * Math.sin(t * 0.7) + 0.3 * Math.sin(t * 1.9 + 1.3); m.heroU.uCape.value.set(0.012 * br - yawVel * 0.02, -0.01 - 0.008 * Math.abs(br));
  }
  function load(race, sex) { const key = race + "_" + (sex || "m"); if (models[key]) return Promise.resolve(models[key]); if (loading[key]) return loading[key];
    const hc = HERO[key];
    if (hc) return (loading[key] = new Promise((res, rej) => gltf.load(hc.url, (g) => { models[key] = setupHero(key, race, g, hc); models[key].anim = animOf(g); res(models[key]); }, undefined, (e) => { window.__propErr = String(e); rej(e); })));
    return (loading[key] = new Promise((res, rej) => gltf.load("models/chars/" + key + ".glb", (g) => { models[key] = setupModel(key, race, g); models[key].anim = animOf(g); res(models[key]); }, undefined, (e) => { window.__propErr = String(e); rej(e); }))); }
  // ---------- face landmarks -> skin UV (for painting scars and tattoos onto the face)
  function landmarkUV(m) { if (m.lmk) return m.lmk; const sk = m.skinMeshes[0]; if (!sk) return null;
    const eL = bone(m, "eye.L"), eR = bone(m, "eye.R"); if (!eL || !eR) return null;
    m.root.updateMatrixWorld(true); const a = new THREE.Vector3(), b = new THREE.Vector3(); eL.getWorldPosition(a); eR.getWorldPosition(b);
    const inv = new THREE.Matrix4().copy(sk.matrixWorld).invert(); a.applyMatrix4(inv); b.applyMatrix4(inv);
    const mid = a.clone().add(b).multiplyScalar(0.5), e = a.distanceTo(b), xs = Math.sign(a.x - b.x) || 1;
    const P = sk.geometry.attributes.position, U = sk.geometry.attributes.uv; const idx = [];
    for (let i = 0; i < P.count; i++) { const y = P.getY(i), z = P.getZ(i); if (Math.abs(y - mid.y) < 2.6 * e && z > mid.z - 1.6 * e && Math.abs(P.getX(i) - mid.x) < 1.8 * e) idx.push(i); }
    m.lmk = { find(u, v) { // u: eye-distance units toward the character's left, v: up
      const px = mid.x + xs * u * e, py = mid.y + v * e; let best = -1, bs = 1e9;
      for (const i of idx) { const dx = P.getX(i) - px, dy = P.getY(i) - py, s = Math.hypot(dx, dy) - 0.35 * (P.getZ(i) - mid.z); if (s < bs) { bs = s; best = i; } }
      return best < 0 ? null : [U.getX(best) * 1024, U.getY(best) * 1024]; } };
    return m.lmk; }
  const SCARS = [null,
    [[[0.55, -0.25], [0.95, -0.95]]],                         // cheek slash
    [[[-0.7, 0.55], [-0.45, 0.15]], [[-0.62, 0.05], [-0.5, -0.25]]], // brow cut through the eye
    [[[0.35, -1.55], [0.95, -1.15]]],                          // jaw scar
    [[[-0.55, -0.15], [0.45, -0.55]]]];                        // across the nose
  const TATS = [null,
    { lines: [[[-0.9, 0.62], [-0.3, 0.72], [0.3, 0.72], [0.9, 0.62]], [[-0.15, 0.95], [0, 1.25], [0.15, 0.95]]], w: 5 },
    { lines: [[[0.55, -0.15], [0.75, -0.75]], [[0.75, -0.1], [0.95, -0.6]], [[-0.55, -0.15], [-0.75, -0.75]], [[-0.75, -0.1], [-0.95, -0.6]]], w: 6 },
    { lines: [[[0, -0.95], [0, -1.6]], [[-0.25, -1.2], [-0.2, -1.55]], [[0.25, -1.2], [0.2, -1.55]]], w: 6 },
    { lines: [[[0, 0.55], [0, 1.4]], [[-0.4, 1.0], [0.4, 1.0]], [[-0.6, 0.6], [-0.95, 0.2], [-0.8, -0.4]], [[0.6, 0.6], [0.95, 0.2], [0.8, -0.4]]], w: 5 }];
  const RUNECOL = { tiefling: "#ff7a2a", elf: "#7fe3ff", dragon: "#ffd24a", human: "#9fd0ff", dwarf: "#ffb347", orc: "#b6ff6a" };
  function paintFace(m, L) { const g = m.over.getContext("2d"), gl = m.glow.getContext("2d"); g.clearRect(0, 0, 1024, 1024); gl.fillStyle = "#000"; gl.fillRect(0, 0, 1024, 1024);
    const lm = landmarkUV(m); if (lm) {
      const stroke = (ctx2, pts, w, col) => { const uv = []; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k <= 8; k++) { const t = k / 8, u = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, v = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t; const q = lm.find(u, v); if (q) uv.push(q); }
        if (uv.length < 2) return; ctx2.strokeStyle = col; ctx2.lineWidth = w; ctx2.lineCap = "round"; ctx2.lineJoin = "round"; ctx2.beginPath(); ctx2.moveTo(uv[0][0], uv[0][1]); for (const q of uv) ctx2.lineTo(q[0], q[1]); ctx2.stroke(); };
      const sc = SCARS[L.scar | 0]; if (sc) sc.forEach((pts) => { stroke(g, pts, 9, "rgba(120,60,60,0.55)"); stroke(g, pts, 4, "rgba(235,190,180,0.85)"); });
      const tt = TATS[L.tattoo | 0]; if (tt) { const rune = !!L.runes; tt.lines.forEach((pts) => { stroke(g, pts, tt.w, rune ? "rgba(40,30,30,0.35)" : "rgba(22,30,48,0.82)"); if (rune) stroke(gl, pts, tt.w, RUNECOL[m.race] || "#9fd0ff"); }); } }
    m.overTex.needsUpdate = true; m.glowTex.needsUpdate = true;
    if (m.mats.skin) m.mats.skin.emissive.set(L.runes && TATS[L.tattoo | 0] ? "#ffffff" : "#000000"); }
  // ---------- apply a look to the current model
  const FACE_P = [{ cheek_high: 0.3 }, { jaw_wide: 1.4, brow_heavy: 1.2, nose_wide: 0.8, lips_full: -0.3, eye_big: -0.5 }, { face_narrow: 1.2, nose_long: 1.2, cheek_hollow: 1.0, eye_tilt: -0.6, chin_long: 0.6 }, { eye_big: 1.2, lips_full: 1.2, cheek_high: 0.9, face_narrow: 0.6, nose_long: -0.6 }, { age: 1.4, brow_heavy: 0.6, cheek_hollow: 0.8, nose_long: 0.7, jaw_wide: 0.4 }, { eye_tilt: 1.3, cheek_high: 1.2, face_narrow: 0.8, lips_full: 0.5 }, { jaw_wide: 0.8, chin_long: 1.3, nose_wide: 1.2, eye_big: -0.4 }, { nose_long: 1.4, brow_heavy: 1.0, cheek_hollow: 0.6, eye_tilt: -0.8, age: 0.6 }, { eye_big: 0.7, nose_wide: -0.6, lips_full: 0.8, jaw_wide: -0.6, chin_long: -0.4 }, { age: 0.9, jaw_wide: 1.2, brow_heavy: 1.4, nose_wide: 0.6, lips_full: -0.5 }];
  const FACE_AGE = [0, 0.2, 0.3, 0, 1, 0, 0.3, 0.6, 0, 0.8];
  const FACE_D = [{}, { snout_long: 1 }, { brow_heavy: 1 }, { jaw_wide: 1 }, { snout_drop: 1 }, { snout_long: 1, brow_heavy: 1 }, { jaw_wide: 1, snout_drop: 0.7 }, { snout_long: 0.6, jaw_wide: 0.6 }, { brow_heavy: 1, snout_drop: 1 }, { snout_long: 1, jaw_wide: 1, brow_heavy: 0.5 }];
  function applyLook() {
    if (!cur || !look) return; if (cur.hero) { heroColors(cur); applyClass(cur); return; } const L = look, m = cur, dr = m.race === "dragon";
    if (m.mats.skin) {
      if (dr) { m.mats.skin.color.set(L.hcolHex).multiplyScalar(0.95); }
      else if (m.race === "orc") {
        const oc = hex(L.skinHex), hsl = {}; oc.getHSL(hsl);
        oc.setHSL(hsl.h, Math.min(0.68, hsl.s + 0.10), Math.min(0.68, hsl.l + 0.15));
        m.mats.skin.color.copy(oc).multiplyScalar(1.18);
      } else { m.mats.skin.color.set(L.skinHex).multiplyScalar(0.82); }
    }
    if (m.mats.tail) m.mats.tail.color.set(L.skinHex).multiplyScalar(0.95);
    if (m.mats.hide) m.mats.hide.color.set(L.hcolHex).multiplyScalar(1.3); if (m.mats.belly) m.mats.belly.color.set(L.skinHex).multiplyScalar(1.25);
    if (m.mats.deye) m.mats.deye.userData.iris.value.set(L.eyesHex);
    m.hairList.forEach((h) => { h.color.set(L.hcolHex).multiplyScalar(0.62 * (h.userData.shade || 1) * 1.6); h.sheenColor.set(L.hcolHex).lerp(hex("#ffffff"), 0.5); });
    if (m.mats.brow) m.mats.brow.forEach((b) => b.color.set(L.hcolHex).multiplyScalar(1.1));
    if (m.mats.eye) m.mats.eye.userData.iris.value.set(L.eyesHex);
    const hk = m.hairKeys[(L.hair | 0) % Math.max(1, m.hairKeys.length)]; m.hairKeys.forEach((k) => m.hair[k].forEach((o) => (o.visible = k === hk)));
    const BE = ["", "Beard_short", "Beard_full", "Beard_long"][L.beard | 0] || ""; Object.keys(m.beards).forEach((k) => m.beards[k].forEach((o) => (o.visible = k.startsWith(BE) && BE !== "")));
    const HO = "ABC"[(L.horns | 0) % 3]; Object.keys(m.horns).forEach((k) => m.horns[k].forEach((o) => (o.visible = k === HO)));
    const P = (dr ? FACE_D : FACE_P)[(L.face | 0) % 10] || {}; const adj = L.adj || {};
    const W = Object.assign({}, P); if (!dr) { W.jaw_wide = (W.jaw_wide || 0) + (adj.jaw || 0); W.nose_long = (W.nose_long || 0) + (adj.nose || 0); W.brow_heavy = (W.brow_heavy || 0) + (adj.brow || 0); W.cheek_high = (W.cheek_high || 0) + (adj.cheek || 0); }
    else { W.snout_long = (W.snout_long || 0) + (adj.nose || 0); W.jaw_wide = (W.jaw_wide || 0) + (adj.jaw || 0); W.brow_heavy = (W.brow_heavy || 0) + (adj.brow || 0); }
    m.morphMeshes.forEach((o) => { const d = o.morphTargetDictionary; for (const k in d) o.morphTargetInfluences[d[k]] = Math.max(-0.6, Math.min(1.6, W[k] || 0)); });
    const bw = 1 + ((L.build == null ? 0.5 : L.build) - 0.5) * 0.18, hh = 1 + ((L.height == null ? 0.5 : L.height) - 0.5) * 0.1; m.root.scale.set(bw, hh, 1 + (bw - 1) * 0.7);
    paintFace(m, L);
    applyClass(m);
  }
  const CLS = { Barbarian: ["#8a2a1c", "axe"], Knight: ["#2c4f8f", "axe"], Crook: ["#38363a", "hatchet"], Scout: ["#4e6b2e", "hatchet"], Military: ["#6b5a2a", "bow"], Hunter: ["#2f5a3a", "bow"],
    Nature: ["#3f8d3a", "staff"], Illusion: ["#7a3ab0", "staff"], Necromancer: ["#2a8b70", "staff"] };   // class gear hook: cloth tint + held prop (CC0 Poly Haven meshes; bow is built in code)
  const PROP_URL = { axe: "models/props/wooden_axe_02.glb", hatchet: "models/props/hatchet.glb" }, propCache = {};
  function loadProp(kind) {
    if (propCache[kind]) return propCache[kind];
    if (kind === "staff") { const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x4a3420, roughness: 0.7 }), iron = new THREE.MeshStandardMaterial({ color: 0x6d6a66, metalness: 0.9, roughness: 0.35 });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 1, 10), wood); shaft.position.y = 0.5; g.add(shaft);
      for (const y of [0.93, 0.97]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 6, 16), iron); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); }
      g.traverse((q) => { if (q.isMesh) q.castShadow = true; }); return (propCache[kind] = Promise.resolve({ obj: g, len: 1 })); }   // in-house straight staff (the Poly Haven branch was curved and read as debris)
    if (kind === "bow") { const pts = []; for (let i = 0; i <= 24; i++) { const a = (i / 24 - 0.5) * 2.2; pts.push(new THREE.Vector3(0, Math.sin(a) * 0.62, -Math.cos(a) * 0.2 + 0.2)); }
      const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x5a3a1e, roughness: 0.55 });
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.014, 8), wood));
      const sg = new THREE.BufferGeometry().setFromPoints([pts[0], pts[24]]); g.add(new THREE.Line(sg, new THREE.LineBasicMaterial({ color: 0xd8d0b8 })));
      g.position.y = 0.62; const w = new THREE.Group(); w.add(g); return (propCache[kind] = Promise.resolve({ obj: w, len: 0 }));
    }
    return (propCache[kind] = new Promise((res, rej) => gltf.load(PROP_URL[kind], (gl) => { const o = gl.scene; o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3());
      if (sz.x >= sz.y && sz.x >= sz.z) o.rotation.z = Math.PI / 2; else if (sz.z >= sz.y && sz.z >= sz.x) o.rotation.x = Math.PI / 2;
      const w = new THREE.Group(); w.add(o); w.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(w); o.position.sub(new THREE.Vector3((b2.min.x + b2.max.x) / 2, b2.min.y, (b2.min.z + b2.max.z) / 2));
      w.traverse((q) => { if (q.isMesh) { q.castShadow = true; } }); res({ obj: w, len: b2.max.y - b2.min.y }); }, undefined, (e) => { window.__propErr = String(e); rej(e); })));
  }
  // class gear -> sockets: [hand socket, stowed socket]. Melee sits in the right hand and on the left hip (the right hip holds the belt pouch, D17), the bow rides the
  // left hand and the back sling, the staff rides the right hand and the back. (Dragons have no SOCKET_stow_bow_back, so a Dragon bow stow falls back to legacy.)
  const GEAR_SOCKETS = { axe: ["SOCKET_grip_r", "SOCKET_stow_sword_hip_l"], hatchet: ["SOCKET_grip_r", "SOCKET_stow_sword_hip_l"], bow: ["SOCKET_grip_l", "SOCKET_stow_bow_back"], staff: ["SOCKET_grip_r", "SOCKET_stow_staff_back"] };
  const GEAR_REAL_LEN = { axe: 0.75, hatchet: 0.5, staff: 1.48 };   // metres in socket mode: props keep real size, never scale per race [INVENTED placeholders until real props are authored]
  const GEAR_GRIP = { axe: 0.35, hatchet: 0.35, staff: 0.58, bow: 0 };   // grip point as a fraction of the prop's length from its base [INVENTED placeholders]
  const CLASS_GEAR_SLOT = "class-gear";
  let gearWanted = "hand";   // stage-wide: "hand" (drawn) or "stow" (on armour)
  const _gzAxis = new THREE.Vector3(0, 0, 1), _gyAxis = new THREE.Vector3(0, 1, 0);
  function unmountProp(slot, opts) {
    const m = (opts && opts.hero) || cur; const rec = m && m.mounts && m.mounts[slot]; if (!rec) return false;
    rec.obj.removeFromParent(); disposeProp(rec.obj, rec.dispose); delete m.mounts[slot]; if (m.gear === rec.obj) m.gear = null; return true;   // the SOCKET_* empty it hung from is untouched
  }
  // Mount (or re-mount) a prop. socketName exists on the hero -> child of that socket, identity transform (mode "socket").
  // Otherwise -> the explicit legacy placement (mode "legacy-fallback"): child of the hero root, positioned by opts.legacy(prop, hero, rec).
  // opts: { hero, slot, kind, stowed, dispose, legacy(prop, hero, rec), socketFrame(prop, hero, rec) }. socketFrame may only touch the prop's children (asset-frame adapter), never the mounted node itself.
  function mountProp(prop, socketName, opts) {
    opts = opts || {}; const m = opts.hero || cur; if (!m || !m.root || !prop) return null;
    const slot = opts.slot || prop.name || "prop", prev = m.mounts[slot]; if (prev && prev.obj !== prop) unmountProp(slot, { hero: m });
    const sock = (socketName && m.sockets && m.sockets[socketName]) || null;
    const rec = { slot, kind: opts.kind || null, obj: prop, requestedSocket: socketName || null, socketName: null, stowed: !!opts.stowed, dispose: !!opts.dispose, mode: null, reason: null, legacy: opts.legacy || null, socketFrame: opts.socketFrame || null };
    prop.userData.icdProp = true; prop.userData.icdSlot = slot; prop.removeFromParent();
    prop.position.set(0, 0, 0); prop.quaternion.identity(); prop.scale.set(1, 1, 1);
    if (sock) { sock.add(prop); rec.mode = "socket"; rec.socketName = sock.name; if (rec.socketFrame) rec.socketFrame(prop, m, rec); }
    else { m.root.add(prop); rec.mode = "legacy-fallback"; rec.reason = Object.keys(m.sockets || {}).length ? "socket-missing" : "no-sockets"; if (rec.legacy) rec.legacy(prop, m, rec); }
    Object.keys(m.mounts).forEach((k) => { if (k !== slot && m.mounts[k].obj === prop) { delete m.mounts[k]; if (k === CLASS_GEAR_SLOT && m.gear === prop) { m.gear = null; m.gearKey = null; } } });   // same prop moved to a new slot: drop its old slot key (no dispose); a vacated class-gear slot is refilled by the next applyClass
    m.mounts[slot] = rec; if (slot === CLASS_GEAR_SLOT) m.gear = prop; prop.updateMatrixWorld(true);
    return rec;
  }
  function buildClassGear(m, kind, p, tipColor) {
    const H = m.cfg.height, holder = new THREE.Group(), adapter = new THREE.Group(), clone = p.obj.clone(true); holder.name = "CLASSGEAR_" + kind; adapter.name = "frame"; adapter.add(clone); holder.add(adapter);
    const legacyLen = kind === "staff" ? H * 0.9 : kind === "axe" ? H * 0.42 : kind === "hatchet" ? H * 0.3 : 1;
    let orb = null;
    if (kind === "staff") { orb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 24, 16), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: new THREE.Color(tipColor).multiplyScalar(6), roughness: 0.2 })); orb.userData.icdOwned = true; adapter.add(orb); }
    const fit = (k) => { adapter.scale.setScalar(k); if (orb) { orb.position.set(0, (p.len || 1) + 0.02 / k, 0); orb.scale.setScalar(1 / k); } };   // orb keeps a constant world size whatever the prop scale
    const legacy = (prop, mm, rec) => {   // explicit legacy placement: byte-for-byte the old floating rule for the hand, a simple height-fraction rule for stow
      fit(p.len ? legacyLen / p.len : 1); adapter.position.set(0, 0, 0); adapter.quaternion.identity();
      if (!rec.stowed) { const hr = mm.hand.l; prop.position.set(hr.x + 0.05, kind === "staff" ? 0.0 : Math.max(0, hr.y - legacyLen * 0.35), hr.z + 0.06); prop.rotation.y = kind === "bow" ? Math.PI / 2 : 0; }
      else if (kind === "axe" || kind === "hatchet") { prop.position.set(0.09 * H, 0.5 * H - legacyLen * 0.65, 0.02 * H); prop.rotation.z = -0.2; }   // left hip [INVENTED placeholder, not checked on screen]
      else { prop.position.set(0, kind === "staff" ? 0.06 * H : 0.28 * H, mm.backZ - 0.05); prop.rotation.z = kind === "staff" ? -0.35 : 0; prop.rotation.y = kind === "bow" ? Math.PI / 2 : 0; }   // across the back [INVENTED placeholder, not checked on screen]
    };
    const socketFrame = () => {   // today's props are modelled tip +Y; the socket frame wants tip +X and the working face +Z, origin at the grip. This adapter goes away when props are authored to the contract.
      const len = GEAR_REAL_LEN[kind], k = p.len && len ? len / p.len : 1; fit(k);
      adapter.quaternion.setFromAxisAngle(_gzAxis, -Math.PI / 2); if (kind === "bow") adapter.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(_gyAxis, Math.PI));   // bow belly is modelled toward -Z
      const grip = kind === "bow" ? 0.62 : GEAR_GRIP[kind] * (p.len || 1); adapter.position.set(-grip * k, 0, 0); adapter.userData.plen = p.len || 1; adapter.userData.gk = k;
    };
    return { holder, legacy, socketFrame };
  }
  // WO-TECH-8b: each race's SOCKET_grip_* has its own rest orientation, so a fixed adapter made staves lean across the torso and axes swing behind the arm.
  // Keep the mounted node identity (socket contract) and re-aim only the adapter child in world space every frame:
  //   staff -> shaft straight up (world +Y), orb on top; bow -> bow length vertical; axe/hatchet -> head end down and slightly forward, blade facing outward.
  const _ga = new THREE.Vector3(), _gb = new THREE.Vector3(), _gc = new THREE.Vector3(), _gq = new THREE.Quaternion(), _gm = new THREE.Matrix4();
  function alignHandGear(m) {
    const rec = m && m.mounts && m.mounts[CLASS_GEAR_SLOT]; if (!rec || rec.stowed || rec.mode !== "socket" || !rec.obj.parent) return;
    const holder = rec.obj, ad = holder.getObjectByName("frame"); if (!ad) return;
    holder.parent.updateWorldMatrix(true, false);
    const kind = rec.kind, up = kind === "staff" || kind === "bow";
    _ga.set(0, up ? 1 : -0.92, up ? 0 : 0.39).normalize();
    holder.parent.getWorldQuaternion(_gq).invert(); _ga.applyQuaternion(_gq).normalize();
    _gc.set(kind === "bow" ? 0 : 1, 0, 0);
    if (kind !== "bow") { const hr = m.sockets && m.sockets.SOCKET_grip_r; _gc.set(hr && hr.getWorldPosition(_gb).x < 0 ? -1 : 1, 0, 0); }
    else _gc.set(0, 0, 1);
    _gc.applyQuaternion(_gq); _gc.addScaledVector(_ga, -_gc.dot(_ga));
    if (_gc.lengthSq() < 1e-6) { _gc.set(0, 0, 1).addScaledVector(_ga, -_ga.z); }
    _gc.normalize();
    _gb.crossVectors(_gc, _ga).normalize();
    _gm.makeBasis(_gc, _ga, _gb); ad.quaternion.setFromRotationMatrix(_gm);
    const grip = kind === "bow" ? 0.62 : (GEAR_GRIP[kind] || 0) * (ad.userData.plen || 1);
    ad.position.copy(_ga).multiplyScalar(-grip * ad.scale.x);
  }
  function mountClassGear(m, kind, b, mode) {
    const stowed = mode === "stow", sk = GEAR_SOCKETS[kind];
    const rec = mountProp(b.holder, stowed ? sk[1] : sk[0], { hero: m, slot: CLASS_GEAR_SLOT, kind, stowed, legacy: b.legacy, socketFrame: b.socketFrame }); m.gearMode = mode; return rec;
  }
  const hasAnySocket = (m) => !!m && Object.keys(m.sockets || {}).length > 0;
  function syncGearMode(m) {   // move the class prop between hand and stow when the stage-wide mode changed
    if (m && !hasAnySocket(m)) { m.gearMode = gearWanted; return; }   // socket gate: nothing to move on a no-socket hero
    const rec = m && m.mounts && m.mounts[CLASS_GEAR_SLOT], stowed = gearWanted === "stow"; if (!rec) { if (m) m.gearMode = gearWanted; return; } if (rec.stowed === stowed) return;
    const sk = GEAR_SOCKETS[rec.kind]; mountProp(rec.obj, stowed ? sk[1] : sk[0], { hero: m, slot: CLASS_GEAR_SLOT, kind: rec.kind, stowed, legacy: rec.legacy, socketFrame: rec.socketFrame }); m.gearMode = gearWanted;
  }
  function setGearMode(mode) { gearWanted = mode === "stow" ? "stow" : "hand"; if (cur) syncGearMode(cur); return gearWanted; }
  function clearGear(m) { m = m || cur; if (!m || !m.mounts) return 0; let n = 0; Object.keys(m.mounts).forEach((s) => { if (unmountProp(s, { hero: m })) n++; }); m.gearKey = null; m.gear = null; return n; }
  const isIdentityLocal = (o) => o.position.lengthSq() === 0 && o.scale.x === 1 && o.scale.y === 1 && o.scale.z === 1 && o.quaternion.x === 0 && o.quaternion.y === 0 && o.quaternion.z === 0 && o.quaternion.w === 1;
  function getSocketDebugState(m) {
    m = m || cur; if (!m) return null; const found = Object.keys(m.sockets || {}).sort();
    const gated = !hasAnySocket(m);
    return { key: m.key, hasRig: !!m.rig, skinned: !!m.skinned, classGear: { hidden: gated, mode: gated ? "socket-gated-hidden" : (m.mounts[CLASS_GEAR_SLOT] ? m.mounts[CLASS_GEAR_SLOT].mode : "none"), reason: gated ? "no-sockets-hidden" : null, wantedKind: m.gearKey || null }, rigScale: m.rigScale, rigScaleOk: m.rigScale === null ? null : Math.abs(m.rigScale - 1) <= 0.005, gearMode: gearWanted, sockets: found, missingRequired: SOCKETS_REQUIRED.filter((n) => !m.sockets[n]), unknownSockets: found.filter((n) => SOCKETS_KNOWN.indexOf(n) < 0),
      mounts: Object.keys(m.mounts).map((s) => { const r = m.mounts[s], par = r.obj.parent; return { slot: s, kind: r.kind, mode: r.mode, socketName: r.socketName, requestedSocket: r.requestedSocket, stowed: r.stowed, parent: par ? (par.name || "(unnamed)") : null, identity: r.mode === "socket" ? isIdentityLocal(r.obj) : null, reason: r.reason }; }) };
  }
  const outfitAccCache = {};
  // Reference human_m upright socket bases (glTF world: +Y up, +Z front, +X left) so Layer-3 accessories authored in human_m
  // socket frame align cleanly on every rig (including the 10 MPFB rigs whose spine_03 sockets are 180-deg Y-flipped) while keeping
  // the mounted holder node strictly identity under SOCKET_* (M-202612 / M-717254).
  const L3_REF_Q = {
    SOCKET_wear_charm: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0))),
    SOCKET_wear_cape_l: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0))),
    SOCKET_wear_cape_r: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0))),
    SOCKET_stow_bow_back: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0.5, 0.8660254, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-0.8660254, 0.5, 0))),
  };
  function syncLayer3Accessories(m, cls, list) {
    if (!m || !m.mounts) return;
    Object.keys(m.mounts).forEach((s) => { if (s.startsWith("outfit-")) unmountProp(s, { hero: m }); });
    if (!list || !list.length || !hasAnySocket(m)) return;
    const seq = (m._l3Seq = (m._l3Seq || 0) + 1);
    const hRatio = Math.min(1.15, Math.max(0.68, ((m.cfg && m.cfg.height) || 1.88) / 1.88));
    // Detect if this rig's spine sockets are 180-deg Y-flipped (MPFB rigs have SOCKET_wear_charm at z < 0 in root space)
    m.root.updateMatrixWorld(true);
    const rootInvM = new THREE.Matrix4().copy(m.root.matrixWorld).invert();
    const charmSock = m.sockets.SOCKET_wear_charm;
    let flipped180 = false;
    if (charmSock) {
      const cp = new THREE.Vector3().setFromMatrixPosition(charmSock.matrixWorld).applyMatrix4(rootInvM);
      flipped180 = cp.z < 0;
    }
    const setL3Status = (id, st) => {
      if (!m.outfitState || !m.outfitState.layer3) return;
      const row = m.outfitState.layer3.find((x) => x.id === id);
      if (row) row.status = st;
    };
    list.forEach((acc) => {
      if (!acc || !acc.available || !acc.glb || !acc.socket) return;
      if (acc.noDragon && m.race === "dragon") { setL3Status(acc.id, "skipped-w56-dragon"); return; }   // W56: Dragonborn have no bow/crossbow
      const sock = m.sockets[acc.socket];
      if (!sock) { setL3Status(acc.id, "socket-missing"); return; }
      const url = "models/outfits/" + acc.glb;
      const p = outfitAccCache[url] || (outfitAccCache[url] = new Promise((res) => gltf.load(url, (g) => res(g.scene), undefined, () => res(null))));
      p.then((src) => {
        if (!src || m._l3Seq !== seq) return;
        const holder = new THREE.Group(); holder.name = "OUTFIT_" + acc.id;
        const frame = new THREE.Group(); frame.name = "frame";
        const clone = src.clone(true);
        clone.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; q.frustumCulled = false; } });
        // Align inner frame adapter to upright human_m socket convention when rig sockets are 180-deg flipped
        m.root.updateMatrixWorld(true);
        const rInv = new THREE.Matrix4().copy(m.root.matrixWorld).invert();
        const sockInRoot = new THREE.Matrix4().multiplyMatrices(rInv, sock.matrixWorld);
        const fitPos = (acc.fit && acc.fit.pos) ? acc.fit.pos : [0, 0, 0];
        const fitRot = (acc.fit && acc.fit.rot) ? acc.fit.rot : [0, 0, 0];
        const fitScl = (acc.fit && acc.fit.scl) ? acc.fit.scl : [1, 1, 1];
        const refQ = L3_REF_Q[acc.socket];
        if (flipped180 && refQ) {
          const sp = new THREE.Vector3().setFromMatrixPosition(sockInRoot);
          // Mirror X and Z back to the character's true front/back/left/right, with gentle vertical seat
          const targetPos = new THREE.Vector3(-sp.x + fitPos[0] * hRatio, sp.y + fitPos[1] * hRatio, -sp.z + fitPos[2] * hRatio);
          const targetQ = refQ.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(
            THREE.MathUtils.degToRad(fitRot[0]), THREE.MathUtils.degToRad(fitRot[1]), THREE.MathUtils.degToRad(fitRot[2])
          )));
          const targetS = new THREE.Vector3(fitScl[0] * hRatio, fitScl[1] * hRatio, fitScl[2] * hRatio);
          const targetM = new THREE.Matrix4().compose(targetPos, targetQ, targetS);
          const localM = new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().copy(sockInRoot).invert(), targetM);
          localM.decompose(frame.position, frame.quaternion, frame.scale);
        } else {
          frame.position.set(fitPos[0] * hRatio, fitPos[1] * hRatio, fitPos[2] * hRatio);
          frame.rotation.set(THREE.MathUtils.degToRad(fitRot[0]), THREE.MathUtils.degToRad(fitRot[1]), THREE.MathUtils.degToRad(fitRot[2]));
          frame.scale.set(fitScl[0] * hRatio, fitScl[1] * hRatio, fitScl[2] * hRatio);
        }
        frame.add(clone); holder.add(frame);
        mountProp(holder, acc.socket, { hero: m, slot: "outfit-" + acc.id, kind: "outfit-acc", stowed: false });
        setL3Status(acc.id, "mounted");
      });
    });
  }
  function applyClass(m) {
    if (!m) return; const cls = look && look.cls, d = CLS[cls];
    const sex = (look && look.sex) || (m.key && m.key.endsWith("_f") ? "f" : "m");
    const l3 = applyClassOutfit(m, cls, sex, outfitTex);
    syncLayer3Accessories(m, cls, l3);
    if (m.hero && m.heroU) {
      m.heroU.uClsK.value = d ? 0.85 : 0;
      const glow = m.race === "tiefling" || (d && d[1] === "staff");   // glow gate: only tieflings and mage classes may show source emissive
      forEachBodyMesh(m.root, (o) => { if (o.material && o.material.emissiveMap !== undefined) o.material.emissiveIntensity = glow ? 1 : 0; });   // body only: socketed and legacy props (and their own emissive, e.g. the staff orb) are never touched
      if (d) m.heroU.uCls.value.set(d[0]).convertSRGBToLinear();
    }
    const kind = d ? d[1] : null, gearKey = kind === "staff" ? kind + ":" + d[0] : kind;   // staff key carries the class colour, so a Mage-to-Mage switch rebuilds the orb in the new colour; the same class again stays a no-op
    if (!hasAnySocket(m)) {   // WO-TECH-6a socket gate: a hero with no SOCKET_* nodes never shows the floating legacy class weapon
      if (m.mounts[CLASS_GEAR_SLOT]) unmountProp(CLASS_GEAR_SLOT, { hero: m });
      m.gearKey = kind ? gearKey : null; m.gear = null; m.gearMode = gearWanted; m.gearGated = !!kind; return; }
    m.gearGated = false;
    if (m.gearKey === gearKey) { syncGearMode(m); return; } m.gearKey = gearKey;
    unmountProp(CLASS_GEAR_SLOT, { hero: m }); if (!kind) return;
    // WO-TECH-10A (WO-QA-9 blocker #3, W56): Dragonborn never carry a bow. Defense-in-depth beside the Layer-3 quiver noDragon skip.
    if (m.race === "dragon" && kind === "bow") { m.gear = null; m.gearMode = gearWanted; return; }
    loadProp(kind).then((p) => { if (m.gearKey !== gearKey) return; mountClassGear(m, kind, buildClassGear(m, kind, p, d[0]), gearWanted); });
  }
  let fade = null;
  function setAlpha(m, a) { m.root.traverse((o) => { if (!o.material) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach((q) => {
    if (q.userData.a0 === undefined) q.userData.a0 = q.opacity; const tr = a < 0.999; if (q.transparent !== tr && !q.userData.tr0) { q.transparent = tr; q.needsUpdate = true; } q.opacity = q.userData.a0 * a; q.depthWrite = !tr || a > 0.5; }); }); }
  function show(race, sex) { want = race + "_" + sex; return load(race, sex).then((m) => { if (want !== m.key) return; if (cur === m) { applyLook(); return; } if (fade) { root.remove(fade.old.root); setAlpha(fade.nw, 1); } const old = cur; cur = m; bindReact(m); root.add(m.root);
    if (old) { fade = { old, nw: m, t: 0 }; setAlpha(m, 0); } applyLook(); }); }
  function boneRotWorld(b, axis, ang) { if (!b || !ang) return; b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(tmpQ); tmpV.copy(axis).applyQuaternion(tmpQ.invert()); tmpQ2.setFromAxisAngle(tmpV.normalize(), ang); b.quaternion.premultiply(tmpQ2); }
  const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
  let speakT = 0, speakAmp = 0, tAll = 0;
  function update(dt) {
    const t = clock.elapsedTime; tAll += dt; if (reactCtl) reactCtl.update(Math.min(dt, 0.1));
    if (!dragging) { yawVel *= Math.pow(0.05, dt); if (t - lastInteract > 2.5) { yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); const tgt = 0.30 * Math.sin(t * 0.25) + 0.12; yawVel += ((tgt - yaw) * 0.9 - yawVel) * Math.min(1, dt * 1.5); } }
    yaw += yawVel * dt; root.rotation.y = yaw;
    grassMat.userData.t.value = t;
    vistaPlanes.forEach((p) => { const k = p.userData.k * p.userData.d; p.position.set(p.userData.base.x + Math.sin(t * 0.06) * k, p.userData.base.y + Math.sin(t * 0.045 + 1.3) * k * 0.3, p.userData.base.z); });
    shafts.forEach((q) => { q.material.opacity = 0.07 + 0.05 * (0.5 + 0.5 * Math.sin(t * 0.21 + q.userData.p)) * (timeMode === "day" ? 1 : 0.2); });
    // fire particles
    for (let i = 0; i < fireN; i++) { fireL[i] += dt * (0.9 + (i % 7) * 0.08); if (fireL[i] > 1) fireL[i] -= 1; const l = fireL[i], a = i * 2.39;
      fireP[i * 3] = Math.cos(a) * 0.1 * (1 - l) + Math.sin(t * 3 + i) * 0.02 * l; fireP[i * 3 + 1] = l * 0.55; fireP[i * 3 + 2] = Math.sin(a) * 0.1 * (1 - l); }
    fireG.attributes.position.needsUpdate = true; fireG.attributes.aLife.needsUpdate = true;
    if (timeMode === "night") fireLight.intensity = 8 + Math.sin(t * 13) * 0.8 + Math.sin(t * 7.3) * 1.1;
    const ma = mg.attributes.position.array; for (let i = 0; i < motesN; i++) { ma[i * 3 + 1] -= dt * (0.05 + (i % 5) * 0.015); ma[i * 3] += Math.sin(t * 0.5 + i * 1.7) * 0.0015; if (ma[i * 3 + 1] < -0.4) ma[i * 3 + 1] = 2.6; }
    mg.attributes.position.needsUpdate = true; motesM.opacity = timeMode === "day" ? 0.45 : 0.6 + 0.35 * Math.sin(t * 2.3);
    const fc = new THREE.Vector3(-120 + ((t * 7) % 260), 40 + Math.sin(t * 0.3) * 5, -160);
    birds.forEach((b) => { b.position.copy(fc).add(b.userData.o); const f = Math.sin(t * 8 + b.userData.p) * 0.5; const ps = b.geometry.attributes.position; ps.setY(0, 0.3 + f); ps.setY(3, 0.3 + f); ps.needsUpdate = true; b.rotation.y = Math.PI / 2; });
    if (fade) { fade.t = Math.min(1, fade.t + dt / 0.35); const e = fade.t * fade.t * (3 - 2 * fade.t); setAlpha(fade.old, 1 - e); setAlpha(fade.nw, e); if (fade.t >= 1) { root.remove(fade.old.root); setAlpha(fade.old, 1); setAlpha(fade.nw, 1); fade = null; } }
    if (cur && cur.hero) heroUpdate(cur, dt, t);
    if (cur && cur.mounts && cur.mounts[CLASS_GEAR_SLOT]) {
      const gr = cur.mounts[CLASS_GEAR_SLOT], rs = reactCtl ? reactCtl.state() : null;
      const rc = rs && rs.current ? rs.current.clip : null, oc = rs && rs.outgoing ? rs.outgoing.clip : null;
      const emptyHand = (c) => !!c && c !== "QR06";
      gr.obj.visible = gr.stowed ? true : !(emptyHand(rc) || (!rc && emptyHand(oc)));
      alignHandGear(cur);
    }
    const reactPlaying = !!(reactCtl && reactCtl.isActive && reactCtl.isActive());
    if (cur && !reactPlaying && !cur.raceIdleLoaded && cur.bones && Object.keys(cur.bones).length) {
      const m = cur, bn = (n) => bone(m, n);
      for (const k in m.rest) m.bones[k].quaternion.copy(m.rest[k]);
      if (m.retarg && m.retarg.restLocalPos) {
        if (m.bones.pelvis && m.retarg.restLocalPos.pelvis) m.bones.pelvis.position.copy(m.retarg.restLocalPos.pelvis);
        if (m.bones.root && m.retarg.restLocalPos.root) m.bones.root.position.copy(m.retarg.restLocalPos.root);
      }
      m.root.updateMatrixWorld(true);
      const br = Math.sin(t * 1.55), ws = Math.sin(t * 0.42);
      boneRotWorld(bn("spine_02") || bn("spine03"), AX, br * 0.012); boneRotWorld(bn("spine_03") || bn("spine05"), AX, -br * 0.008);
      boneRotWorld(bn("spine_01") || bn("spine01"), AZ, ws * 0.018); boneRotWorld(bn("spine_03") || bn("spine04"), AZ, -ws * 0.012);
      boneRotWorld(bn("clavicle_l") || bn("clavicle.L"), AZ, br * 0.006); boneRotWorld(bn("clavicle_r") || bn("clavicle.R"), AZ, -br * 0.006);
      boneRotWorld(bn("upperarm_l") || bn("upperarm01.L"), AX, Math.sin(t * 0.9 + 0.4) * 0.015); boneRotWorld(bn("upperarm_r") || bn("upperarm01.R"), AX, Math.sin(t * 0.9 + 1.9) * 0.015);
      m.root.updateMatrixWorld(true);
      const lk = m.look; lk.t -= dt;
      if (lk.t <= 0) { lk.t = 1.8 + Math.random() * 2.8; const toCam = Math.random() < 0.55; lk.tp = (Math.random() - 0.5) * 0.14; if (toCam) { let a = -yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); lk.ty = Math.max(-0.6, Math.min(0.6, a)); } else lk.ty = (Math.random() - 0.5) * 0.7; }
      const ease = 1 - Math.pow(0.02, dt); lk.yaw += (lk.ty - lk.yaw) * ease * 0.6; lk.pitch += (lk.tp - lk.pitch) * ease * 0.6;
      boneRotWorld(bn("neck_01") || bn("neck02"), AY, lk.yaw * 0.4); boneRotWorld(bn("head"), AY, lk.yaw * 0.5); boneRotWorld(bn("head"), AX, lk.pitch);
      m.root.updateMatrixWorld(true);
      const ey = lk.ty - lk.yaw, ep = lk.tp - lk.pitch;
      m.eye.y += (Math.max(-0.35, Math.min(0.35, ey * 1.6)) - m.eye.y) * Math.min(1, dt * 14); m.eye.p += (Math.max(-0.2, Math.min(0.2, ep * 1.6)) - m.eye.p) * Math.min(1, dt * 14);
      ["L", "R"].forEach((s) => { boneRotWorld(bn("eye." + s), AY, m.eye.y); boneRotWorld(bn("eye." + s), AX, -m.eye.p); });
      m.blinkT -= dt; if (m.blinkT <= 0) { m.blink = 0.0001; m.blinkT = 2.2 + Math.random() * 4 + (Math.random() < 0.15 ? -1.8 : 0); }
      if (m.blink > 0) { m.blink += dt / 0.16; if (m.blink >= 1) m.blink = 0; }
      const bl = m.blink > 0 ? Math.sin(Math.PI * m.blink) : 0;
      ["L", "R"].forEach((s) => { boneRotWorld(bn("orbicularis03." + s), AX, bl * 0.55); boneRotWorld(bn("orbicularis04." + s), AX, -bl * 0.12); });
      if (speakT > 0) { speakT -= dt; speakAmp = Math.max(0, Math.sin(tAll * 17) * 0.5 + Math.sin(tAll * 11.3) * 0.5) * 0.16; } else speakAmp *= 0.8;
      if (speakAmp > 0.002) boneRotWorld(bn("jaw"), AX, speakAmp);
      m.root.updateMatrixWorld(true);
      if (m.sway && m.prevHead) {
        const hb = bn("head"); if (hb) { hb.getWorldPosition(tmpV); m.headVel.subVectors(tmpV, m.prevHead).divideScalar(Math.max(dt, 1e-3)); m.prevHead.copy(tmpV); }
        const breeze = 0.5 * Math.sin(t * 0.7) + 0.3 * Math.sin(t * 1.9 + 1.3) + 0.2 * Math.sin(t * 3.7);
        const fxs = -Math.max(-3, Math.min(3, m.headVel.x)) * 1.2 - yawVel * 0.8 + breeze * 0.25, fzs = -Math.max(-3, Math.min(3, m.headVel.z)) * 1.2 + breeze * 0.12;
        m.swayV.x += (fxs - 30 * m.sway.x - 5 * m.swayV.x) * dt; m.swayV.y += (fzs - 30 * m.sway.y - 5 * m.swayV.y) * dt;
        m.sway.x += m.swayV.x * dt * 8; m.sway.y += m.swayV.y * dt * 8; m.sway.clampScalar(-0.6, 0.6);
        m.hairList.forEach((h) => h.userData.sway.value.copy(m.sway));
      }
    }
    // camera framing (the character is centred in the free area between the UI drawers)
    let ty = 1.0, dist = 4.4, hy = 1.65;
    if (cur) { const hb = bone(cur, "head"); if (hb) { hb.getWorldPosition(tmpV); hy = tmpV.y + 0.1; } else if (cur.headY) hy = cur.headY + 0.1; }
    const freeH = Math.max(0.25, 1 - (inset.t + inset.b) / Math.max(1, H)), freeW = Math.max(0.25, 1 - (inset.l + inset.r) / Math.max(1, W)), asp = camera.aspect;
    const tf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    // fit the figure (height span, width span) inside the free rectangle between the panels
    const fit = (hSpan, wSpan) => Math.max((hSpan / 2) / (tf * freeH), (wSpan / 2) / (tf * asp * freeW));
    if (frameMode === "face") { ty = hy - 0.04; dist = fit(0.42, 0.42); }
    else { const hasStaff = !!(cur && cur.mounts && cur.mounts[CLASS_GEAR_SLOT] && cur.mounts[CLASS_GEAR_SLOT].kind === "staff" && !cur.mounts[CLASS_GEAR_SLOT].stowed); ty = hy * (hasStaff ? 0.53 : 0.5) + 0.02; dist = fit(hy * (hasStaff ? 1.24 : 1.14), Math.max(1.0, hy * 0.62)); }
    dist /= zoom;
    const e = 1 - Math.pow(0.03, dt);
    camTgt.y += (ty - camTgt.y) * e; camPos.z += (dist - camPos.z) * e; camPos.y += ((ty + (frameMode === "face" ? 0.03 : 0.2)) - camPos.y) * e;
    camera.position.set(0, camPos.y, camPos.z); camera.lookAt(0, camTgt.y - (frameMode === "face" ? 0 : 0.05), 0);
    const ox = (inset.l - inset.r) / 2, oy = (inset.t - inset.b) / 2;
    if (W > 1) camera.setViewOffset(W, H, -ox, -oy, W, H);
    if (fx.bokeh) { fx.bokeh.uniforms.focus.value = camPos.z; fx.bokeh.uniforms.aperture.value = frameMode === "face" ? 0.0045 : 0.0016; fx.bokeh.uniforms.maxblur.value = 0.012; }
  }
  let W = 1, H = 1;
  setBackdrop("human");   // WO-TECH-10A: Step 1 (Race) opens with Human preselected, so show the Human pasture immediately
  // ---------- thumbnails rendered from the live character (hair, beard, face, horns pickers)
  const thumbRT = new THREE.WebGLRenderTarget(192, 192, { samples: 4, type: THREE.UnsignedByteType }); const thumbCam = new THREE.PerspectiveCamera(24, 1, 0.05, 50);
  const thumbBuf = new Uint8Array(192 * 192 * 4), thumbCan = document.createElement("canvas"); thumbCan.width = thumbCan.height = 192;
  function thumb(patch) { if (!cur || !look) return null; const saved = Object.assign({}, look); Object.assign(look, patch); applyLook();
    const hb = bone(cur, "head"); const p = new THREE.Vector3(); if (hb) hb.getWorldPosition(p); else p.set(0, 1.6, 0);
    const ry = root.rotation.y; root.rotation.y = 0.45; root.updateMatrixWorld(true); if (hb) hb.getWorldPosition(p);
    const s = cur.race === "dragon" ? 1.5 : 1; thumbCam.position.set(p.x + 0.12 * s, p.y + 0.05, p.z + 0.62 * s); thumbCam.lookAt(p.x, p.y - 0.01, p.z);
    const bg = scene.background, fogD = scene.fog.density; scene.fog.density = 0; scene.background = hex("#1b1f27");
    renderer.setRenderTarget(thumbRT); renderer.clear(); renderer.render(scene, thumbCam); renderer.readRenderTargetPixels(thumbRT, 0, 0, 192, 192, thumbBuf); renderer.setRenderTarget(null);
    scene.background = bg; scene.fog.density = fogD; root.rotation.y = ry;
    const g = thumbCan.getContext("2d"), id = g.createImageData(192, 192);
    const ac = (x) => { x *= 1.1; const v = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); return Math.pow(Math.max(0, Math.min(1, v)), 1 / 2.2) * 255; };
    for (let y = 0; y < 192; y++) for (let x = 0; x < 192; x++) { const si = ((191 - y) * 192 + x) * 4, di = (y * 192 + x) * 4; id.data[di] = ac(thumbBuf[si] / 255); id.data[di + 1] = ac(thumbBuf[si + 1] / 255); id.data[di + 2] = ac(thumbBuf[si + 2] / 255); id.data[di + 3] = 255; }
    g.putImageData(id, 0, 0); Object.keys(look).forEach((k) => delete look[k]); Object.assign(look, saved); applyLook(); return thumbCan.toDataURL("image/jpeg", 0.85); }
  applyTime();
  return {
    scene, camera,
    resize(w, h) { W = w; H = h; bdCover(); camera.aspect = w / h; camera.updateProjectionMatrix(); fx.resize(w, h); if (fx.ao) fx.ao.setSize(w * renderer.getPixelRatio(), h * renderer.getPixelRatio()); },
    update, render() { const e0 = renderer.toneMappingExposure; renderer.toneMappingExposure = expo; fx.c.render(); renderer.toneMappingExposure = e0; },
    setLook(L) { look = Object.assign({}, L); if (L && L.race && L.race !== bdWant) setBackdrop(L.race); return show(L.race, L.sex || "m").then(applyLook); },   // WO-TECH-10A: create.js calls setLook on every race change, so the backdrop follows with zero create.js changes
    setBackdrop, backdropState,
    frame(m) { frameMode = m; }, setInset(i) { inset = Object.assign({ l: 0, r: 0, t: 0, b: 0 }, i); },
    setTime(m) { timeMode = m === "night" ? "night" : "day"; applyTime(); }, time() { return timeMode; },
    drag(dx) { yawVel = dx * 6; lastInteract = clock.elapsedTime; }, dragStart() { dragging = true; }, dragEnd() { dragging = false; lastInteract = clock.elapsedTime; },
    zoomBy(f) { zoom = Math.max(0.7, Math.min(2.2, zoom * f)); lastInteract = clock.elapsedTime; }, setYaw(y) { yaw = y; yawVel = 0; lastInteract = clock.elapsedTime + 1e6; }, freeYaw() { lastInteract = clock.elapsedTime; },
    ready() { return !!cur; }, preload(r, sx) { return load(r, sx); }, thumb,
    options() { return cur ? { hairs: cur.hairKeys.slice(), beards: Object.keys(cur.beards), horns: Object.keys(cur.horns).sort() } : null; },
    speak(sec) { speakT = sec; },
    // quiz reactions: react({key:'Q7.a0', clip:'QR03', selected}) -> {status:'started'|'crossfade'|'queued'|'same'|'suppressed'|'unknown'}; reactState() for tests/telemetry
    preloadIdle() { return cur ? ensureRaceIdle(cur) : Promise.resolve(null); },
    preloadReaction(id) { return cur ? ensureQRClip(cur, id) : Promise.resolve(null); },
    react(req) {
      if (!reactCtl) return { status: 'unavailable' };
      req = Object.assign({}, req); const d = CLS[look && look.cls], kind = d ? d[1] : null;
      if (req.armed == null) req.armed = !!kind && kind !== 'bow'; if (req.twoHand == null) req.twoHand = kind === 'staff';
      const target = cur, eff = QRT && req.clip ? QRT.resolve(req.clip, { armed: req.armed, key: req.key, reduced: reactCtl.reducedMotion() }) : null;
      if (target && eff && QRT && QRT.fileOf && QRT.fileOf(eff.clip)) {
        if (target.qrClips && target.qrClips[eff.clip]) {
          reactCtl.registerClip(eff.clip, target.qrClips[eff.clip]);
          return reactCtl.react(req);
        }
        const seq = ++reactSeq;
        ensureQRClip(target, eff.clip).then((c) => {
          if (cur === target && seq === reactSeq && c) { reactCtl.registerClip(eff.clip, c); reactCtl.react(req); }
        });
        return { status: 'loading', clip: eff.clip };
      }
      return reactCtl.react(req);
    },
    reactState() { return reactCtl ? reactCtl.state() : null; }, reactCancel(o) { reactSeq++; return reactCtl ? reactCtl.cancel(o) : false; },
    setReducedMotion(l) { reactUser = true; return reactCtl ? reactCtl.setReducedMotion(l) : 'off'; }, onReactProp(cb) { return reactCtl ? reactCtl.onProp(cb) : () => {}; },
    reactBind(rootObj, clips) { if (!reactCtl) return 'state-only'; reactModel = cur; return reactCtl.bind(rootObj, clips); },
    lights() { let n = 0; scene.traverse((o) => { if (o.isLight && o.visible && o.intensity > 0) n++; }); return n; },
    isHero() { return !!(cur && cur.hero); },
    // WO-TECH-2 bone-socket gear API (see the socket block above)
    mountProp, unmountProp, clearGear, setGearMode, getGearMode() { return gearWanted; }, stowClassGear() { return setGearMode("stow"); }, drawClassGear() { return setGearMode("hand"); },
    getSocketDebugState, getOutfitState() { return cur ? cur.outfitState || null : null; }, listSockets() { return { required: SOCKETS_REQUIRED.slice(), optional: SOCKETS_OPTIONAL.slice() }; },
    debug() { const b = new THREE.Box3().setFromObject(root); const gb = cur && cur.gear ? new THREE.Box3().setFromObject(cur.gear) : null; return { key: cur && cur.key, gearKey: cur && cur.gearKey, gear: gb ? [gb.min.toArray().map((v) => +v.toFixed(2)), gb.max.toArray().map((v) => +v.toFixed(2))] : null, hand: cur && cur.hand ? cur.hand.r.toArray().map((v) => +v.toFixed(2)) : null, socket: getSocketDebugState(), propErr: window.__propErr || null, cam: camera.position.toArray().map((v) => +v.toFixed(2)), frameMode, zoom, time: timeMode, box: [b.min.toArray().map((v) => +v.toFixed(2)), b.max.toArray().map((v) => +v.toFixed(2))] }; },
  };
}
