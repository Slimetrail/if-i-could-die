/* Quiz reaction controller (WO-TECH-3). Plays Aphrodite's QR01..QR21 reaction clips over the running IDLE_NEUTRAL with a three.js
   AnimationMixer; falls back to a state-only timeline (same state, events and prop hooks, no pose) when the loaded GLB has no
   QR/idle clips, which is every GLB shipped today (0 animations). Rules come from quiz-reactions-spec.md 1.1:
   blend-in 6 f (QR03 4 f, ease-out cubic), blend-out 9 f (QR13/15/18 12 f, smoothstep), rapid tap = 4 f crossfade from the current pose
   (at most one clip queued, later taps replace it), same answer tapped again = no restart, reduced motion = upper body only at 30%
   amplitude with the strikes swapped for STAND_FIRM, 'still' = no reaction. The idle never restarts: it is split into an upper-body and a
   lower-body action that always run, and their weights are 1 minus the reaction weight covering them, so the pose is always a true blend.
   The controller does not import three: the caller passes THREE and the QuizReact table (quizreact.js). */
const sm = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const eo3 = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return 1 - Math.pow(1 - t, 3); };
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const nodeOf = (track) => { const n = track.name, i = n.lastIndexOf("."); const p = i < 0 ? n : n.slice(0, i); const s = p.lastIndexOf("/"); return s < 0 ? p : p.slice(s + 1); };

export function makeReactionController(THREE, QR, opts) {
  const o = Object.assign({ maxEvents: 64 }, opts || {});
  const S = (f) => f / QR.FPS;
  let mixer = null, mroot = null, mode = "state-only", reduced = "off", time = 0, seq = 0;
  let found = [], missing = QR.ids.slice(), hasIdle = false;
  let clipByName = {}, idleUB = null, idleLB = null, acts = {};
  let cur = null, prev = null, queued = null, lastKey = null, lastReq = null;
  const events = [], propCbs = [];
  const stats = { requests: 0, missingClip: 0, started: 0, crossfades: 0, queued: 0, same: 0, suppressed: 0, unknown: 0, completed: 0, cancelled: 0, props: 0 };

  const log = (type, d) => { const e = Object.assign({ type, time: +time.toFixed(4) }, d || {}); events.push(e); if (events.length > o.maxEvents) events.shift(); return e; };

  // ---------- binding to a model's clips
  function filterClip(clip, keepLower, suffix) {
    const tr = clip.tracks.filter((t) => QR.isLowerBody(nodeOf(t)) === keepLower);
    if (!tr.length) return null;
    return new THREE.AnimationClip(clip.name + suffix, clip.duration, tr);
  }
  function disposeMixer() { if (mixer) { try { mixer.stopAllAction(); if (mroot) mixer.uncacheRoot(mroot); } catch (e) { /* nothing to free */ } } mixer = null; mroot = null; acts = {}; idleUB = idleLB = null; }
  function bind(root, clips) {
    disposeMixer(); cur = prev = queued = null; lastKey = null;
    clipByName = {}; (clips || []).forEach((c) => { if (c && c.name) clipByName[c.name] = c; });
    found = QR.ids.concat([QR.IDLE]).filter((n) => clipByName[n]); missing = QR.ids.concat([QR.IDLE]).filter((n) => !clipByName[n]);
    hasIdle = !!clipByName[QR.IDLE];
    if (root && found.length) {
      mode = "mixer"; mroot = root; mixer = new THREE.AnimationMixer(root);
      if (hasIdle) {   // two synced idle actions (upper / lower) so a reaction can take over either half cleanly; never restarted
        const ic = clipByName[QR.IDLE], u = filterClip(ic, false, "_UB"), l = filterClip(ic, true, "_LB");
        if (u) { idleUB = mixer.clipAction(u); idleUB.setLoop(THREE.LoopRepeat, Infinity); idleUB.play(); }
        if (l) { idleLB = mixer.clipAction(l); idleLB.setLoop(THREE.LoopRepeat, Infinity); idleLB.play(); }
      }
    } else mode = "state-only";
    log("bind", { mode, found: found.length, hasIdle });
    return mode;
  }
  function registerClip(name, clip) {
    if (!name || !clip) return false;
    clipByName[name] = clip;
    delete acts[name + ":ub"]; delete acts[name + ":fb"];
    found = QR.ids.concat([QR.IDLE]).filter((n) => HOP(clipByName, n));
    missing = QR.ids.concat([QR.IDLE]).filter((n) => !HOP(clipByName, n));
    if (name === QR.IDLE && mixer) {
      const prevUW = idleUB ? idleUB.getEffectiveWeight() : 1, prevLW = idleLB ? idleLB.getEffectiveWeight() : 1;
      if (idleUB) { const c = idleUB.getClip(); idleUB.stop(); mixer.uncacheAction(c, mroot); mixer.uncacheClip(c); idleUB = null; }
      if (idleLB) { const c = idleLB.getClip(); idleLB.stop(); mixer.uncacheAction(c, mroot); mixer.uncacheClip(c); idleLB = null; }
      hasIdle = true;
      const u = filterClip(clip, false, "_UB"), l = filterClip(clip, true, "_LB");
      if (u) { idleUB = mixer.clipAction(u); idleUB.setLoop(THREE.LoopRepeat, Infinity); idleUB.setEffectiveWeight(prevUW); idleUB.play(); }
      if (l) { idleLB = mixer.clipAction(l); idleLB.setLoop(THREE.LoopRepeat, Infinity); idleLB.setEffectiveWeight(prevLW); idleLB.play(); }
    }
    return true;
  }
  function actionFor(id, ub) {
    if (!mixer || !clipByName[id]) return null; const k = id + (ub ? ":ub" : ":fb"); if (k in acts) return acts[k];
    const c = ub ? filterClip(clipByName[id], false, "_UB") : clipByName[id];
    const a = c ? mixer.clipAction(c) : null; if (a) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    return (acts[k] = a);
  }

  // ---------- entries
  function mk(clip, req, rapid) {
    const r = QR.resolve(clip, { armed: req.armed, key: req.key, reduced });
    const meta = QR.CLIPS[r.clip]; if (!meta) return null;
    const ub = reduced !== "off" || meta.layer === "UB";
    const act = actionFor(r.clip, ub), dur = act ? act.getClip().duration : S(meta.f);
    return { id: ++seq, clip: r.clip, requested: clip, why: r.why, key: req.key || null, variant: req.variant || null, twoHand: !!req.twoHand, layer: ub ? "UB" : "FB", act,
      dur, inS: rapid ? S(QR.BLEND.rapidF) : S(meta.inF), outS: S(meta.outF), curve: rapid ? sm : eo3, amp: reduced === "reduce" ? QR.REDUCED.amp : 1, t: 0, w: 0, fired: 0, engaged: {}, fade: null, props: propsFor(r.clip, req) };
  }
  function propsFor(clip, req) {
    return (QR.PROPS[clip] || []).filter((p) => (!p.variant || p.variant === (req.variant || "give")) && (!p.twoHand || req.twoHand))
      .map((p) => Object.assign({}, p, p.altKey && p.altKey === req.key ? { socket: p.altSocket } : {})).sort((a, b) => a.f - b.f);
  }
  function startAct(e) { if (!e.act) return; e.act.reset(); e.act.setEffectiveTimeScale(1); e.act.setEffectiveWeight(0); e.act.play(); }
  function stopAct(e) { if (e && e.act) e.act.stop(); }
  const brief = (e) => e && { clip: e.clip, requested: e.requested, key: e.key, layer: e.layer, t: +e.t.toFixed(4), dur: +e.dur.toFixed(4), weight: +e.w.toFixed(4), amp: e.amp, effective: +(e.w * e.amp).toFixed(4), phase: phase(e), substituted: e.why };
  function phase(e) { if (!e) return "idle"; if (e.fade) return e.fade.kind; if (e.t < e.inS) return "blend-in"; if (e.t > e.dur - e.outS) return "blend-out"; return "hold"; }
  function weightOf(e) {
    let w;
    if (e.fade) w = e.fade.w0 * (1 - sm(e.fade.t / e.fade.dur));
    else w = Math.min(e.t >= e.inS ? 1 : e.curve(e.t / e.inS), e.t >= e.dur - e.outS ? 1 - sm((e.t - (e.dur - e.outS)) / e.outS) : 1);
    return clamp01(w);
  }
  function firePending(e, interrupted) {
    if (interrupted) {   // spec 1.1: props reset on the first frame of an interrupt (coin/item hide, pouch closes, weapon back to its rest socket)
      Object.keys(e.engaged).forEach((k) => { const p = e.engaged[k]; delete e.engaged[k]; emit(e, { op: "interrupt-reset", socket: p.socket, prop: p.prop, reset: p.op === "open" ? "close" : p.prop === "weapon" ? "rest" : "hide", f: Math.round(e.t * QR.FPS) }); });
      e.fired = e.props.length; return;
    }
    while (e.fired < e.props.length && S(e.props[e.fired].f) <= e.t + 1e-9) {
      const p = e.props[e.fired++];
      if (p.op === "attach" || p.op === "open") e.engaged[p.socket + ":" + p.op] = p; else if (p.op === "detach" || p.op === "close") { delete e.engaged[p.socket + ":" + (p.op === "close" ? "open" : "attach")]; }
      emit(e, p);
    }
  }
  function emit(e, p) { stats.props++; const d = { clip: e.clip, key: e.key, f: p.f, op: p.op, socket: p.socket, prop: p.prop || null, target: p.target || null, reset: p.reset || null };
    log("prop", d); propCbs.slice().forEach((cb) => { try { cb(d); } catch (x) { /* a bad listener must not stop playback */ } }); }

  // ---------- requests
  const HOP = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  // WO-TECH-6a C2.27: in mixer mode a reaction whose resolved clip is not in this GLB has no action, so it must not take weight from the idle.
  function missingOnModel(clip, req) {
    if (mode !== "mixer") return null; const r = QR.resolve(clip, { armed: req.armed, key: req.key, reduced });
    return HOP(clipByName, r.clip) ? null : r.clip;
  }
  function begin(req, clip, rapid, lead) {
    const e = mk(clip, req, rapid); if (!e) return null; e.t = lead || 0;
    startAct(e); cur = e; stats.started++; if (rapid) stats.crossfades++;
    log(rapid ? "crossfade" : "start", { clip: e.clip, requested: e.requested, key: e.key, layer: e.layer, substituted: e.why, blendInF: Math.round(e.inS * QR.FPS), amp: e.amp });
    firePending(e, false);
    return e;
  }
  function toOutgoing(e, kind, durS) { e.fade = { t: 0, dur: durS, w0: e.w, kind }; return e; }
  function react(req) {
    req = req || {}; stats.requests++; lastReq = { key: req.key || null, clip: req.clip || null, selected: !!req.selected, armed: req.armed == null ? null : !!req.armed, time: +time.toFixed(4) };
    const out = (status, extra) => Object.assign({ status, key: req.key || null, requested: req.clip || null }, extra || {});
    if (!req.clip || !Object.prototype.hasOwnProperty.call(QR.CLIPS, req.clip)) { stats.unknown++; log("unknown-clip", { clip: req.clip || null, key: req.key || null }); return out("unknown"); }
    if (reduced === "still") { stats.suppressed++; log("suppressed-still", { clip: req.clip, key: req.key || null }); return out("suppressed"); }
    if (req.selected === true || (req.key != null && req.key === lastKey)) { stats.same++; log("same-answer", { clip: req.clip, key: req.key || null }); return out("same", { playing: cur ? cur.clip : null }); }
    const miss = missingOnModel(req.clip, req);
    if (miss) { stats.missingClip++; log("missing-clip", { clip: miss, requested: req.clip, key: req.key || null }); return out("missing-clip", { clip: miss, playing: cur ? cur.clip : null }); }   // no-op: idle weights, current reaction and queue untouched
    lastKey = req.key != null ? req.key : lastKey;   // a missing-clip no-op returns above, so it never consumes the answer key
    if (prev) { queued = { req, clip: req.clip }; stats.queued++; log("queued", { clip: req.clip, key: req.key || null }); return out("queued"); }
    if (cur) return out("crossfade", doCrossfade(req, req.clip));
    const e = begin(req, req.clip, false); return out(e ? "started" : "unknown", e ? { clip: e.clip, substituted: e.why } : {});
  }
  function doCrossfade(req, clip, lead) {
    const old = cur; firePending(old, true); toOutgoing(old, "crossfade-out", S(QR.BLEND.rapidF)); prev = old; cur = null;
    const e = begin(req, clip, true, lead); return { clip: e && e.clip, from: old.clip, substituted: e && e.why };
  }
  function cancel(optsC) {
    const c = optsC || {}; let did = false;
    if (queued) { queued = null; }
    [cur, prev].forEach((e) => { if (!e) return; did = true; if (c.immediate) { firePending(e, true); stopAct(e); } });   // C2.14: immediate cancel also resets engaged reaction props (interrupt-reset hooks)
    if (c.immediate) { cur = prev = null; if (idleUB) idleUB.setEffectiveWeight(1); if (idleLB) idleLB.setEffectiveWeight(1); }   // idle back to full weight at once, no update() needed
    else { if (prev) { stopAct(prev); prev = null; } if (cur) { firePending(cur, true); prev = toOutgoing(cur, "cancel-out", S(QR.BLEND.advanceOutF)); cur = null; } }
    if (did) { stats.cancelled++; log("cancel", { immediate: !!c.immediate }); }
    return did;
  }
  function setReducedMotion(level) {
    const l = level === true ? "reduce" : !level ? "off" : level; if (QR.REDUCED.levels.indexOf(l) < 0) return reduced;
    reduced = l; log("reduced-motion", { level: l }); if (l === "still") cancel(); return reduced;
  }

  // ---------- per-frame
  function update(dt) {
    if (!(dt > 0)) return; time += dt;
    [cur, prev].forEach((e) => { if (e) e.t += dt; });
    if (prev && prev.fade) { prev.fade.t += dt; if (prev.fade.t >= prev.fade.dur) { stopAct(prev); prev = null; } }
    if (!prev && queued && cur) { const q = queued; queued = null; if (missingOnModel(q.clip, q.req)) log("missing-clip", { clip: q.clip, dropped: "queued" }); else doCrossfade(q.req, q.clip, dt); }
    if (cur) {
      firePending(cur, false);
      if (cur.t >= cur.dur) { stats.completed++; log("done", { clip: cur.clip, key: cur.key }); stopAct(cur); cur = null; if (queued) { const q = queued; queued = null; if (missingOnModel(q.clip, q.req)) log("missing-clip", { clip: q.clip, dropped: "queued" }); else begin(q.req, q.clip, false, dt); } }
    }
    let U = 0, F = 0;
    [prev, cur].forEach((e) => { if (!e) return; e.w = weightOf(e); const eff = e.w * e.amp; U += eff; if (e.layer === "FB") F += eff; if (e.act) e.act.setEffectiveWeight(eff); });
    if (idleUB) idleUB.setEffectiveWeight(clamp01(1 - U)); if (idleLB) idleLB.setEffectiveWeight(clamp01(1 - F));
    if (mixer) mixer.update(dt);
  }
  function state() {
    return { mode, hasIdle, found: found.slice(), missing: missing.slice(), reduced, time: +time.toFixed(4), current: brief(cur), outgoing: brief(prev), queued: queued ? { clip: queued.clip, key: queued.req.key || null } : null,
      lastKey, lastRequest: lastReq && Object.assign({}, lastReq), stats: Object.assign({}, stats), events: events.slice(),
      idleWeights: { upper: idleUB ? +idleUB.getEffectiveWeight().toFixed(4) : null, lower: idleLB ? +idleLB.getEffectiveWeight().toFixed(4) : null } };
  }
  return { bind, registerClip, isActive: () => !!(cur || prev), react, cancel, update, state, setReducedMotion, reducedMotion: () => reduced, onProp: (cb) => { propCbs.push(cb); return () => { const i = propCbs.indexOf(cb); if (i >= 0) propCbs.splice(i, 1); }; },
    _mixer: () => mixer };
}
