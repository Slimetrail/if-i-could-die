// WO-TECH-9: 9-Class Male & Female Outfits (Layer 1 subshells + Layer 2 multi-channel PBR weave/trim recipes + Layer 3 SOCKET_* accessory hook)
// Source spec: specs/character-creation/class-outfits-manifest.json (WO-OUTFIT-1, SHA-256 a6ab0eb3af02a3e96517193133ce41053cb77485383434f4ddc29e7c43fcf088)

export const OUTFIT_MANIFEST_VERSION = "v1-wo-tech-9-outfit2";
export const RACE_FIT_SCALE = { human: 1.0, elf: 0.99, dwarf: 0.86, orc: 1.08, tiefling: 1.0, dragon: 1.09 };

// Cached procedural 256x256 multi-channel PBR detail texture sets (albedo pattern, bump, roughness)
// Ensures every class & gender look has distinct surface weave/grain/trim detail (M-913795), never a flat single-color tint.
export function makeOutfitTexFactory(THREE) {
  const cache = {};
  function hash(x, y, s) {
    let n = Math.imul(x * 374761393 + y * 668265263 + s * 1442695041, 1274126177);
    n = (n ^ (n >>> 16)) >>> 0;
    return n / 4294967295;
  }
  function build(kind) {
    if (cache[kind]) return cache[kind];
    const S = 256;
    const cA = document.createElement("canvas"); cA.width = cA.height = S;
    const cB = document.createElement("canvas"); cB.width = cB.height = S;
    const cR = document.createElement("canvas"); cR.width = cR.height = S;
    const gA = cA.getContext("2d"), gB = cB.getContext("2d"), gR = cR.getContext("2d");
    const iA = gA.createImageData(S, S), iB = gB.createImageData(S, S), iR = gR.createImageData(S, S);
    const dA = iA.data, dB = iB.data, dR = iR.data;

    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        let alb = 0.86, bmp = 0.5, rgh = 0.85;
        const n1 = hash(x >> 1, y >> 1, 1), n2 = hash(x, y, 7);
        if (kind === "hide_fur") {
          // Boiled hide grain + fur tuft streaks + rawhide cross-stitch seam
          const streak = Math.sin(x * 0.42 + Math.sin(y * 0.08) * 3.0) * 0.5 + 0.5;
          const pore = hash(x >> 2, y >> 2, 11);
          const seam = (y % 64 < 3) ? (((x >> 2) % 2 === 0) ? 1 : 0) : 0;
          alb = 0.72 + streak * 0.20 + (pore - 0.5) * 0.14 + seam * 0.16;
          bmp = 0.35 + streak * 0.45 + (n2 - 0.5) * 0.18 + seam * 0.25;
          rgh = 0.80 + (1 - streak) * 0.18 - seam * 0.1;
        } else if (kind === "plate_heraldry") {
          // Brushed steel micro-grain + engraved heraldic border bands & rivets
          const brush = Math.sin(y * 0.9 + n1 * 2.5) * 0.06 + (n2 - 0.5) * 0.05;
          const band = (y % 64 < 5 || y % 64 > 59) ? 1 : 0;
          const chevron = Math.abs(((x + y) % 32) - 16) < 2 && band ? 1 : 0;
          const rivet = (y % 64 === 8 && (x % 32 === 16)) ? 1 : 0;
          alb = 0.86 + brush + band * 0.10 - chevron * 0.12 + rivet * 0.14;
          bmp = 0.50 + brush * 1.4 + band * 0.25 - chevron * 0.3 + rivet * 0.4;
          rgh = 0.76 - band * 0.12 + (n1 - 0.5) * 0.10;
        } else if (kind === "supple_leather") {
          // Fine oiled leather pebble grain + diagonal stitched panels
          const peb = hash(x >> 1, y >> 1, 23) * 0.6 + hash((x + 1) >> 2, (y + 1) >> 2, 31) * 0.4;
          const stitch = ((x + y) % 64 < 2 && ((x - y) & 7) < 4) ? 1 : 0;
          alb = 0.76 + peb * 0.18 + stitch * 0.12;
          bmp = 0.35 + peb * 0.45 + stitch * 0.25;
          rgh = 0.74 + (1 - peb) * 0.22;
        } else if (kind === "waxed_twill") {
          // Diagonal twill weave + weathered crease lines
          const tw = (((x + y) >> 1) & 3) < 2 ? 1 : 0;
          const warp = Math.sin(x * 1.57) * 0.04 + Math.sin(y * 1.57) * 0.04;
          const wear = Math.sin(x * 0.05 + y * 0.03) * 0.07;
          alb = 0.78 + tw * 0.11 + warp + wear + (n1 - 0.5) * 0.08;
          bmp = 0.40 + tw * 0.32 + warp * 2.0 + (n2 - 0.5) * 0.1;
          rgh = 0.84 + (1 - tw) * 0.12 + wear * 0.3;
        } else if (kind === "uniform_braid") {
          // Structured military wool weave + piped braid stripe
          const wv = ((x & 2) ^ (y & 2)) ? 1 : 0;
          const stripe = (x % 64 < 4 || x % 64 === 7) ? 1 : 0;
          alb = 0.78 + wv * 0.09 + stripe * 0.16 + (n1 - 0.5) * 0.05;
          bmp = 0.42 + wv * 0.24 + stripe * 0.34;
          rgh = 0.86 - stripe * 0.24 + (n1 - 0.5) * 0.06;
        } else if (kind === "leaf_botanical") {
          // Organic woven linen + botanical vine/leaf relief motif
          const wv = ((x & 3) < 2 ? 0.05 : -0.05) + ((y & 3) < 2 ? 0.05 : -0.05);
          const u = ((x % 32) - 16) / 16, v = ((y % 32) - 16) / 16;
          const leaf = (Math.abs(u) + Math.abs(v) < 0.72 && Math.abs(u - v * 0.5) < 0.28) ? 1 : 0;
          const vein = (Math.abs(u - v * 0.5) < 0.06 && leaf) ? 1 : 0;
          alb = 0.78 + wv + leaf * 0.12 + vein * 0.10 + (n1 - 0.5) * 0.08;
          bmp = 0.42 + wv * 2.2 + leaf * 0.28 + vein * 0.22;
          rgh = 0.84 - leaf * 0.14 + (n2 - 0.5) * 0.08;
        } else if (kind === "silk_runic") {
          // Luminous fine silk brocade + diamond arcane glyph filigree
          const sheenW = Math.sin(x * 0.35) * Math.cos(y * 0.35) * 0.06;
          const dx = Math.abs((x % 32) - 16), dy = Math.abs((y % 32) - 16);
          const diamond = (Math.abs(dx + dy - 12) < 1.6 || (dx < 2 && dy < 8)) ? 1 : 0;
          alb = 0.82 + sheenW + diamond * 0.18 + (n2 - 0.5) * 0.03;
          bmp = 0.46 + sheenW * 1.5 + diamond * 0.38;
          rgh = 0.78 - diamond * 0.30 + sheenW * 0.5;
        } else {
          // grave_weave: coarse tattered burial-wool + bone-bead & chain trim
          const slub = ((x & 3) === 0 || (y & 3) === 0) ? -0.07 : 0.05;
          const fray = hash(x >> 2, y >> 1, 47);
          const chain = (y % 48 < 4 && ((x + y) % 8 < 4)) ? 1 : 0;
          alb = 0.74 + slub + (fray - 0.5) * 0.16 + chain * 0.20;
          bmp = 0.38 + slub * 2.2 + fray * 0.26 + chain * 0.34;
          rgh = 0.88 - chain * 0.28 + (n1 - 0.5) * 0.10;
        }
        const o = (y * S + x) * 4;
        const vA = Math.max(0, Math.min(255, Math.round(alb * 255)));
        const vB = Math.max(0, Math.min(255, Math.round(bmp * 255)));
        const vR = Math.max(0, Math.min(255, Math.round(rgh * 255)));
        dA[o] = dA[o + 1] = dA[o + 2] = vA; dA[o + 3] = 255;
        dB[o] = dB[o + 1] = dB[o + 2] = vB; dB[o + 3] = 255;
        dR[o] = dR[o + 1] = dR[o + 2] = vR; dR[o + 3] = 255;
      }
    }
    gA.putImageData(iA, 0, 0); gB.putImageData(iB, 0, 0); gR.putImageData(iR, 0, 0);
    const mk = (cv, srgb) => {
      const t = new THREE.CanvasTexture(cv);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(4, 4);
      t.anisotropy = 4;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.needsUpdate = true;
      return t;
    };
    return (cache[kind] = { map: mk(cA, true), bump: mk(cB, false), rough: mk(cR, false) });
  }
  return { get: build };
}

// 9 Classes x 2 Genders = 18 distinct looks from class-outfits-manifest.json
export const CLASS_OUTFITS = {
  Barbarian: {
    male: {
      l1: { Pauldrons: true, Tabard: false, Cape: true, Bracers: true, HipTassets: true, Trousers: true },
      l1hm: { human_m_cape: true, human_m_scabbard: false },
      l2: {
        plate:   { c: "#3b3835", r: 0.55, m: 0.92, tex: "plate_heraldry" },
        brass:   { c: "#6b5a42", r: 0.52, m: 0.85, tex: "plate_heraldry" },
        leather: { c: "#6b3a22", r: 0.68, m: 0.0,  tex: "hide_fur" },
        strap:   { c: "#4a2818", r: 0.72, m: 0.0,  tex: "hide_fur" },
        trim:    { c: "#cbbfa3", r: 0.60, m: 0.0,  tex: "hide_fur" },
        linen:   { c: "#785a42", r: 0.84, m: 0.0,  tex: "waxed_twill", sc: "#9a7a5c", sr: 0.85, si: 0.25 },
        wool:    { c: "#4a3b2a", r: 0.85, m: 0.0,  tex: "hide_fur",    sc: "#6b5a45", sr: 0.90, si: 0.30 },
        skirt:   { c: "#5a321e", r: 0.74, m: 0.0,  tex: "hide_fur",    sc: "#8a5a3a", sr: 0.85, si: 0.30 },
        tabard:  { c: "#6b3a22", r: 0.72, m: 0.0,  tex: "hide_fur",    sc: "#8a5a3a", sr: 0.85, si: 0.30 },
        cape:    { c: "#5a4632", r: 0.90, m: 0.0,  tex: "hide_fur",    sc: "#8a7358", sr: 0.85, si: 0.60 },
        hmBody:  { c: "#8a482c", r: 0.72, m: 0.35, k: 0.68 },
        hmCape:  { c: "#5a4632", r: 0.90, m: 0.0,  tex: "hide_fur",    sc: "#8a7358", sr: 0.85, si: 0.55 },
        hmScab:  { c: "#4a2818", r: 0.65, m: 0.15 }
      },
      l3: [
        { id: "fur_mantle", name: "Fur mantle with hide straps", glb: "outfit_barbarian_fur_mantle.glb", socket: "SOCKET_wear_cape_l", available: true, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } },
        { id: "trophy_baldric", name: "Bone-and-fang trophy baldric", glb: "outfit_barbarian_trophy_baldric.glb", socket: "SOCKET_wear_charm", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } }
      ]
    },
    female: {
      l1: { Pauldrons: true, Tabard: true, Cape: false, Bracers: true, HipTassets: false, Trousers: true },
      l1hm: { human_m_cape: false, human_m_scabbard: false },
      l2: {
        plate:   { c: "#8a6a3a", r: 0.45, m: 0.88, tex: "plate_heraldry" },
        brass:   { c: "#a88248", r: 0.42, m: 0.90, tex: "plate_heraldry" },
        leather: { c: "#7a4526", r: 0.60, m: 0.0,  tex: "hide_fur" },
        strap:   { c: "#5c321a", r: 0.64, m: 0.0,  tex: "hide_fur" },
        trim:    { c: "#d6c7a6", r: 0.62, m: 0.0,  tex: "hide_fur" },
        linen:   { c: "#a47e48", r: 0.80, m: 0.0,  tex: "waxed_twill", sc: "#c4a268", sr: 0.85, si: 0.30 },
        wool:    { c: "#8a6432", r: 0.80, m: 0.0,  tex: "hide_fur",    sc: "#a88248", sr: 0.85, si: 0.35 },
        skirt:   { c: "#7a4e30", r: 0.86, m: 0.0,  tex: "hide_fur",    sc: "#a8704a", sr: 0.85, si: 0.50 },
        tabard:  { c: "#8a6432", r: 0.80, m: 0.0,  tex: "hide_fur",    sc: "#b88e52", sr: 0.82, si: 0.45 },
        cape:    { c: "#7a4e30", r: 0.88, m: 0.0,  tex: "hide_fur",    sc: "#a8704a", sr: 0.85, si: 0.55 }
      },
      l3: [
        { id: "fur_mantle", name: "Fur mantle with hide straps", glb: "outfit_barbarian_fur_mantle.glb", socket: "SOCKET_wear_cape_l", available: true, fit: { pos: [0, 0, -0.01], rot: [0, 0, 0], scl: [0.95, 0.97, 0.92] } },
        { id: "trophy_baldric", name: "Bone-and-fang trophy baldric", glb: "outfit_barbarian_trophy_baldric.glb", socket: "SOCKET_wear_charm", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [0.94, 0.96, 0.92] } }
      ]
    }
  },
  Knight: {
    male: {
      l1: { Pauldrons: true, Tabard: true, Cape: true, Bracers: true, HipTassets: true, Trousers: true },
      l1hm: { human_m_cape: true, human_m_scabbard: true },
      l2: {
        plate:   { c: "#9a9ea3", r: 0.34, m: 0.95, tex: "plate_heraldry" },
        brass:   { c: "#b08d3c", r: 0.35, m: 0.95, tex: "plate_heraldry" },
        leather: { c: "#3c322a", r: 0.58, m: 0.0,  tex: "supple_leather" },
        strap:   { c: "#2e241c", r: 0.60, m: 0.0,  tex: "supple_leather" },
        trim:    { c: "#b08d3c", r: 0.35, m: 0.92, tex: "plate_heraldry" },
        linen:   { c: "#6f7378", r: 0.45, m: 0.85, tex: "plate_heraldry" },
        wool:    { c: "#3a4252", r: 0.78, m: 0.0,  tex: "uniform_braid", sc: "#5a6880", sr: 0.80, si: 0.28 },
        skirt:   { c: "#2c4f8f", r: 0.76, m: 0.0,  tex: "uniform_braid", sc: "#5a80c4", sr: 0.78, si: 0.38 },
        tabard:  { c: "#2c4f8f", r: 0.78, m: 0.0,  tex: "uniform_braid", sc: "#5a80c4", sr: 0.78, si: 0.42 },
        cape:    { c: "#233f73", r: 0.80, m: 0.0,  tex: "uniform_braid", sc: "#4b72b8", sr: 0.78, si: 0.45 },
        hmBody:  { c: "#88a0c8", r: 0.36, m: 0.82, k: 0.62 },
        hmCape:  { c: "#233f73", r: 0.78, m: 0.0,  tex: "uniform_braid", sc: "#5a80c4", sr: 0.75, si: 0.50 },
        hmScab:  { c: "#b08d3c", r: 0.38, m: 0.75 }
      },
      l3: [
        { id: "heraldic_surcoat", name: "Heraldic surcoat clasp", glb: "outfit_knight_heraldic_surcoat.glb", socket: "SOCKET_wear_charm", available: true, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } },
        { id: "heater_shield", name: "Heater shield", glb: "outfit_knight_heater_shield.glb", socket: "SOCKET_carry_shield_l", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } },
        { id: "sword_hip", name: "Knight scabbard", glb: "outfit_knight_sword_scabbard.glb", socket: "SOCKET_stow_sword_hip_l", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } }
      ]
    },
    female: {
      l1: { Pauldrons: true, Tabard: true, Cape: false, Bracers: true, HipTassets: true, Trousers: true },
      l1hm: { human_m_cape: false, human_m_scabbard: true },
      l2: {
        plate:   { c: "#a8aab0", r: 0.32, m: 0.95, tex: "plate_heraldry" },
        brass:   { c: "#c5c8cc", r: 0.30, m: 0.95, tex: "plate_heraldry" },
        leather: { c: "#484852", r: 0.54, m: 0.0,  tex: "supple_leather" },
        strap:   { c: "#363842", r: 0.56, m: 0.0,  tex: "supple_leather" },
        trim:    { c: "#c5c8cc", r: 0.30, m: 0.95, tex: "plate_heraldry" },
        linen:   { c: "#b9bcc2", r: 0.70, m: 0.0,  tex: "waxed_twill",   sc: "#dfe2e8", sr: 0.72, si: 0.35 },
        wool:    { c: "#485468", r: 0.74, m: 0.0,  tex: "uniform_braid", sc: "#7a88a0", sr: 0.75, si: 0.30 },
        skirt:   { c: "#b9bcc2", r: 0.70, m: 0.0,  tex: "uniform_braid", sc: "#e2e6ee", sr: 0.70, si: 0.40 },
        tabard:  { c: "#2f55a0", r: 0.72, m: 0.0,  tex: "uniform_braid", sc: "#6892e0", sr: 0.72, si: 0.48 },
        cape:    { c: "#2f55a0", r: 0.74, m: 0.0,  tex: "uniform_braid", sc: "#6892e0", sr: 0.72, si: 0.45 }
      },
      l3: [
        { id: "heraldic_surcoat", name: "Heraldic surcoat clasp", glb: "outfit_knight_heraldic_surcoat.glb", socket: "SOCKET_wear_charm", available: true, fit: { pos: [0, -0.015, 0.008], rot: [0, 0, 0], scl: [0.94, 0.96, 0.94] } },
        { id: "heater_shield", name: "Heater shield", glb: "outfit_knight_heater_shield.glb", socket: "SOCKET_carry_shield_l", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [0.92, 0.94, 0.92] } },
        { id: "sword_hip", name: "Knight scabbard", glb: "outfit_knight_sword_scabbard.glb", socket: "SOCKET_stow_sword_hip_l", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [0.94, 0.94, 0.94] } }
      ]
    }
  },
  Crook: {
    male: {
      l1: { Pauldrons: false, Tabard: false, Cape: false, Bracers: true, HipTassets: false, Trousers: true },
      l1hm: { human_m_cape: false, human_m_scabbard: false },
      l2: {
        plate:   { c: "#545250", r: 0.50, m: 0.85, tex: "supple_leather" },
        brass:   { c: "#6a6866", r: 0.50, m: 0.90, tex: "plate_heraldry" },
        leather: { c: "#2f2a28", r: 0.62, m: 0.0,  tex: "supple_leather" },
        strap:   { c: "#221d1b", r: 0.64, m: 0.0,  tex: "supple_leather" },
        trim:    { c: "#5a2a26", r: 0.70, m: 0.0,  tex: "supple_leather" },
        linen:   { c: "#3d3b3e", r: 0.85, m: 0.0,  tex: "waxed_twill",    sc: "#5c5860", sr: 0.85, si: 0.22 },
        wool:    { c: "#38363a", r: 0.85, m: 0.0,  tex: "waxed_twill",    sc: "#545058", sr: 0.85, si: 0.22 },
        skirt:   { c: "#322c2c", r: 0.72, m: 0.0,  tex: "supple_leather" },
        tabard:  { c: "#2f2a28", r: 0.64, m: 0.0,  tex: "supple_leather" },
        cape:    { c: "#2a2628", r: 0.78, m: 0.0,  tex: "supple_leather", sc: "#4c4246", sr: 0.80, si: 0.25 },
        hmBody:  { c: "#3a3234", r: 0.64, m: 0.20, k: 0.72 },
        hmCape:  { c: "#2a2628", r: 0.78, m: 0.0,  tex: "supple_leather" },
        hmScab:  { c: "#221d1b", r: 0.60, m: 0.25 }
      },
      l3: [
        { id: "shoulder_cowl", name: "Crook shoulder cowl", glb: "outfit_crook_shoulder_cowl.glb", socket: "SOCKET_wear_cape_r", available: true, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } },
        { id: "bandolier", name: "Knife bandolier", glb: "outfit_crook_bandolier.glb", socket: "SOCKET_wear_charm", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } },
        { id: "belt_pouches", name: "Thief belt pouches", glb: "outfit_crook_belt_pouches.glb", socket: "SOCKET_pouch_belt", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } }
      ]
    },
    female: {
      l1: { Pauldrons: false, Tabard: false, Cape: true, Bracers: true, HipTassets: false, Trousers: true },
      l1hm: { human_m_cape: true, human_m_scabbard: false },
      l2: {
        plate:   { c: "#55565a", r: 0.42, m: 0.90, tex: "plate_heraldry" },
        brass:   { c: "#55565a", r: 0.42, m: 0.92, tex: "plate_heraldry" },
        leather: { c: "#26232a", r: 0.52, m: 0.0,  tex: "supple_leather" },
        strap:   { c: "#1d1a22", r: 0.54, m: 0.0,  tex: "supple_leather" },
        trim:    { c: "#4d3a5c", r: 0.65, m: 0.0,  tex: "silk_runic" },
        linen:   { c: "#3a3038", r: 0.60, m: 0.0,  tex: "silk_runic",     sc: "#685068", sr: 0.65, si: 0.35 },
        wool:    { c: "#34323a", r: 0.80, m: 0.0,  tex: "waxed_twill",    sc: "#544c62", sr: 0.80, si: 0.25 },
        skirt:   { c: "#2a2532", r: 0.60, m: 0.0,  tex: "supple_leather", sc: "#544268", sr: 0.72, si: 0.30 },
        tabard:  { c: "#26232a", r: 0.54, m: 0.0,  tex: "supple_leather" },
        cape:    { c: "#342840", r: 0.66, m: 0.0,  tex: "silk_runic",     sc: "#6c5284", sr: 0.68, si: 0.42 }
      },
      l3: [
        { id: "shoulder_cowl", name: "Crook shoulder cowl", glb: "outfit_crook_shoulder_cowl.glb", socket: "SOCKET_wear_cape_r", available: true, fit: { pos: [0, 0, -0.01], rot: [0, 0, 0], scl: [0.95, 0.97, 0.92] } },
        { id: "bandolier", name: "Knife bandolier", glb: "outfit_crook_bandolier.glb", socket: "SOCKET_wear_charm", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [0.94, 0.96, 0.92] } },
        { id: "belt_pouches", name: "Thief belt pouches", glb: "outfit_crook_belt_pouches.glb", socket: "SOCKET_pouch_belt", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [0.94, 0.94, 0.94] } }
      ]
    }
  },
  Scout: {
    male: {
      l1: { Pauldrons: false, Tabard: false, Cape: true, Bracers: true, HipTassets: false, Trousers: true },
      l1hm: { human_m_cape: true, human_m_scabbard: false },
      l2: {
        plate:   { c: "#5a4a34", r: 0.58, m: 0.35, tex: "waxed_twill" },
        brass:   { c: "#8a7048", r: 0.48, m: 0.85, tex: "plate_heraldry" },
        leather: { c: "#5a3f28", r: 0.65, m: 0.0,  tex: "supple_leather" },
        strap:   { c: "#48321e", r: 0.66, m: 0.0,  tex: "supple_leather" },
        trim:    { c: "#9a7b50", r: 0.65, m: 0.0,  tex: "waxed_twill" },
        linen:   { c: "#4e6b2e", r: 0.80, m: 0.0,  tex: "waxed_twill", sc: "#729448", sr: 0.82, si: 0.28 },
        wool:    { c: "#6a5a3a", r: 0.85, m: 0.0,  tex: "waxed_twill", sc: "#8a7852", sr: 0.85, si: 0.25 },
        skirt:   { c: "#4e6b2e", r: 0.80, m: 0.0,  tex: "waxed_twill" },
        tabard:  { c: "#4e6b2e", r: 0.80, m: 0.0,  tex: "waxed_twill", sc: "#729448", sr: 0.82, si: 0.30 },
        cape:    { c: "#3f5a28", r: 0.85, m: 0.0,  tex: "waxed_twill", sc: "#648844", sr: 0.84, si: 0.38 },
        hmBody:  { c: "#567434", r: 0.76, m: 0.18, k: 0.70 },
        hmCape:  { c: "#3f5a28", r: 0.85, m: 0.0,  tex: "waxed_twill", sc: "#648844", sr: 0.82, si: 0.42 },
        hmScab:  { c: "#5a3f28", r: 0.65, m: 0.15 }
      },
      l3: [
        { id: "scout_hood", name: "Scout weather hood", glb: "outfit_scout_hood.glb", socket: "SOCKET_wear_head", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } },
        { id: "half_cloak", name: "Moss wool half-cloak", glb: "outfit_scout_half_cloak.glb", socket: "SOCKET_wear_cape_l", available: true, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } },
        { id: "map_case", name: "Leather map case", glb: "outfit_scout_map_case.glb", socket: "SOCKET_stow_sword_hip_r", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } }
      ]
    },
    female: {
      l1: { Pauldrons: false, Tabard: true, Cape: true, Bracers: true, HipTassets: false, Trousers: true },
      l1hm: { human_m_cape: true, human_m_scabbard: false },
      l2: {
        plate:   { c: "#7a5a38", r: 0.56, m: 0.25, tex: "waxed_twill" },
        brass:   { c: "#b49864", r: 0.44, m: 0.85, tex: "plate_heraldry" },
        leather: { c: "#7a5a38", r: 0.62, m: 0.0,  tex: "supple_leather" },
        strap:   { c: "#64482a", r: 0.64, m: 0.0,  tex: "supple_leather" },
        trim:    { c: "#cfc4a0", r: 0.75, m: 0.0,  tex: "waxed_twill" },
        linen:   { c: "#cfc4a0", r: 0.78, m: 0.0,  tex: "waxed_twill", sc: "#ebe2c4", sr: 0.80, si: 0.28 },
        wool:    { c: "#5e5a36", r: 0.84, m: 0.0,  tex: "waxed_twill", sc: "#827c4e", sr: 0.84, si: 0.25 },
        skirt:   { c: "#6a8448", r: 0.78, m: 0.0,  tex: "waxed_twill", sc: "#92ae6c", sr: 0.80, si: 0.32 },
        tabard:  { c: "#6a8448", r: 0.78, m: 0.0,  tex: "waxed_twill", sc: "#92ae6c", sr: 0.80, si: 0.38 },
        cape:    { c: "#4c6a30", r: 0.84, m: 0.0,  tex: "waxed_twill", sc: "#72984c", sr: 0.82, si: 0.40 }
      },
      l3: [
        { id: "scout_hood", name: "Scout weather hood", glb: "outfit_scout_hood.glb", socket: "SOCKET_wear_head", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [0.95, 0.96, 0.95] } },
        { id: "half_cloak", name: "Fern wool half-cloak", glb: "outfit_scout_half_cloak.glb", socket: "SOCKET_wear_cape_l", available: true, fit: { pos: [0, 0, -0.01], rot: [0, 0, 0], scl: [0.95, 0.97, 0.92] } },
        { id: "map_case", name: "Leather map case", glb: "outfit_scout_map_case.glb", socket: "SOCKET_stow_sword_hip_r", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [0.94, 0.94, 0.94] } }
      ]
    }
  },
  Military: {
    male: {
      l1: { Pauldrons: true, Tabard: true, Cape: false, Bracers: true, HipTassets: true, Trousers: true },
      l1hm: { human_m_cape: false, human_m_scabbard: true },
      l2: {
        plate:   { c: "#a88a3e", r: 0.36, m: 0.92, tex: "uniform_braid" },
        brass:   { c: "#b8973f", r: 0.35, m: 0.95, tex: "plate_heraldry" },
        leather: { c: "#2e2722", r: 0.55, m: 0.0,  tex: "supple_leather" },
        strap:   { c: "#241e1a", r: 0.56, m: 0.0,  tex: "supple_leather" },
        trim:    { c: "#b8973f", r: 0.35, m: 0.92, tex: "uniform_braid" },
        linen:   { c: "#887646", r: 0.78, m: 0.0,  tex: "uniform_braid", sc: "#b29c64", sr: 0.80, si: 0.28 },
        wool:    { c: "#554a28", r: 0.82, m: 0.0,  tex: "uniform_braid", sc: "#7a6b3e", sr: 0.82, si: 0.28 },
        skirt:   { c: "#6b5a2a", r: 0.80, m: 0.0,  tex: "uniform_braid", sc: "#968042", sr: 0.80, si: 0.35 },
        tabard:  { c: "#6b5a2a", r: 0.80, m: 0.0,  tex: "uniform_braid", sc: "#968042", sr: 0.80, si: 0.40 },
        cape:    { c: "#554a28", r: 0.82, m: 0.0,  tex: "uniform_braid", sc: "#7a6b3e", sr: 0.82, si: 0.35 },
        hmBody:  { c: "#867238", r: 0.52, m: 0.48, k: 0.68 },
        hmCape:  { c: "#554a28", r: 0.82, m: 0.0,  tex: "uniform_braid" },
        hmScab:  { c: "#b8973f", r: 0.38, m: 0.80 }
      },
      l3: [
        { id: "gorget_rank", name: "Brass rank gorget", glb: "outfit_military_gorget.glb", socket: "SOCKET_wear_charm", available: true, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } },
        { id: "ammo_pouch", name: "Cartridge belt pouch", glb: "outfit_military_ammo_pouch.glb", socket: "SOCKET_pouch_belt", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } }
      ]
    },
    female: {
      l1: { Pauldrons: true, Tabard: false, Cape: false, Bracers: true, HipTassets: true, Trousers: true },
      l1hm: { human_m_cape: false, human_m_scabbard: true },
      l2: {
        plate:   { c: "#ad8f42", r: 0.34, m: 0.94, tex: "uniform_braid" },
        brass:   { c: "#c2a04a", r: 0.36, m: 0.95, tex: "plate_heraldry" },
        leather: { c: "#342824", r: 0.54, m: 0.0,  tex: "supple_leather" },
        strap:   { c: "#8e2a2a", r: 0.42, m: 0.0,  tex: "silk_runic",    sc: "#c84c4c", sr: 0.55, si: 0.50 },
        trim:    { c: "#c2a04a", r: 0.38, m: 0.92, tex: "uniform_braid" },
        linen:   { c: "#7e2e26", r: 0.78, m: 0.0,  tex: "uniform_braid", sc: "#b24c42", sr: 0.78, si: 0.38 },
        wool:    { c: "#6e5c2c", r: 0.76, m: 0.0,  tex: "uniform_braid", sc: "#9a8244", sr: 0.78, si: 0.32 },
        skirt:   { c: "#7e2e26", r: 0.76, m: 0.0,  tex: "uniform_braid", sc: "#b84a40", sr: 0.75, si: 0.42 },
        tabard:  { c: "#8e2a2a", r: 0.48, m: 0.0,  tex: "silk_runic",    sc: "#cc4e4e", sr: 0.60, si: 0.50 },
        cape:    { c: "#7e2e26", r: 0.76, m: 0.0,  tex: "uniform_braid", sc: "#b24c42", sr: 0.78, si: 0.40 }
      },
      l3: [
        { id: "gorget_rank", name: "Brass rank gorget", glb: "outfit_military_gorget.glb", socket: "SOCKET_wear_charm", available: true, fit: { pos: [0, -0.015, 0.008], rot: [0, 0, 0], scl: [0.94, 0.96, 0.94] } },
        { id: "ammo_pouch", name: "Cartridge belt pouch", glb: "outfit_military_ammo_pouch.glb", socket: "SOCKET_pouch_belt", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [0.94, 0.94, 0.94] } }
      ]
    }
  },
  Hunter: {
    male: {
      l1: { Pauldrons: false, Tabard: false, Cape: false, Bracers: true, HipTassets: false, Trousers: true },
      l1hm: { human_m_cape: false, human_m_scabbard: false },
      l2: {
        plate:   { c: "#3e2e20", r: 0.62, m: 0.15, tex: "hide_fur" },
        brass:   { c: "#a89878", r: 0.55, m: 0.35, tex: "hide_fur" },
        leather: { c: "#3e2e20", r: 0.58, m: 0.0,  tex: "supple_leather" },
        strap:   { c: "#2e2016", r: 0.60, m: 0.0,  tex: "supple_leather" },
        trim:    { c: "#d8ccb0", r: 0.55, m: 0.0,  tex: "hide_fur" },
        linen:   { c: "#5a4632", r: 0.85, m: 0.0,  tex: "waxed_twill", sc: "#7c644a", sr: 0.85, si: 0.28 },
        wool:    { c: "#443828", r: 0.85, m: 0.0,  tex: "waxed_twill", sc: "#665640", sr: 0.85, si: 0.25 },
        skirt:   { c: "#2f5a3a", r: 0.75, m: 0.0,  tex: "waxed_twill", sc: "#4c825a", sr: 0.80, si: 0.32 },
        tabard:  { c: "#2f5a3a", r: 0.75, m: 0.0,  tex: "waxed_twill", sc: "#4c825a", sr: 0.80, si: 0.35 },
        cape:    { c: "#2f5a3a", r: 0.78, m: 0.0,  tex: "waxed_twill", sc: "#4c825a", sr: 0.80, si: 0.35 },
        hmBody:  { c: "#366844", r: 0.74, m: 0.15, k: 0.72 },
        hmCape:  { c: "#2f5a3a", r: 0.80, m: 0.0,  tex: "waxed_twill" },
        hmScab:  { c: "#3e2e20", r: 0.60, m: 0.10 }
      },
      l3: [
        { id: "hunter_hood", name: "Forest hunter hood", glb: "outfit_hunter_hood.glb", socket: "SOCKET_wear_head", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } },
        { id: "quiver", name: "Back quiver", glb: "outfit_hunter_quiver.glb", socket: "SOCKET_stow_bow_back", available: true, noDragon: true, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } },
        { id: "game_belt", name: "Game belt", glb: "outfit_hunter_game_belt.glb", socket: "SOCKET_pouch_belt", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } }
      ]
    },
    female: {
      l1: { Pauldrons: false, Tabard: true, Cape: true, Bracers: true, HipTassets: false, Trousers: true },
      l1hm: { human_m_cape: true, human_m_scabbard: false },
      l2: {
        plate:   { c: "#356444", r: 0.60, m: 0.10, tex: "supple_leather" },
        brass:   { c: "#cfc6a8", r: 0.55, m: 0.25, tex: "hide_fur" },
        leather: { c: "#356444", r: 0.62, m: 0.0,  tex: "supple_leather" },
        strap:   { c: "#4a3826", r: 0.62, m: 0.0,  tex: "supple_leather" },
        trim:    { c: "#cfc6a8", r: 0.55, m: 0.0,  tex: "hide_fur" },
        linen:   { c: "#6a5a48", r: 0.88, m: 0.0,  tex: "hide_fur",    sc: "#927e68", sr: 0.88, si: 0.45 },
        wool:    { c: "#4a4630", r: 0.84, m: 0.0,  tex: "waxed_twill", sc: "#6e684a", sr: 0.84, si: 0.28 },
        skirt:   { c: "#356444", r: 0.64, m: 0.0,  tex: "supple_leather" },
        tabard:  { c: "#356444", r: 0.64, m: 0.0,  tex: "waxed_twill", sc: "#58946c", sr: 0.78, si: 0.36 },
        cape:    { c: "#284a32", r: 0.84, m: 0.0,  tex: "hide_fur",    sc: "#487454", sr: 0.84, si: 0.45 }
      },
      l3: [
        { id: "hunter_hood", name: "Fur-edged hunter hood", glb: "outfit_hunter_hood.glb", socket: "SOCKET_wear_head", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [0.95, 0.96, 0.95] } },
        { id: "quiver", name: "Back quiver", glb: "outfit_hunter_quiver.glb", socket: "SOCKET_stow_bow_back", available: true, noDragon: true, fit: { pos: [0, 0, -0.008], rot: [0, 0, 0], scl: [0.94, 0.95, 0.94] } },
        { id: "game_belt", name: "Game belt", glb: "outfit_hunter_game_belt.glb", socket: "SOCKET_pouch_belt", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [0.94, 0.94, 0.94] } }
      ]
    }
  },
  Nature: {
    male: {
      l1: { Pauldrons: false, Tabard: true, Cape: true, Bracers: false, HipTassets: false, Trousers: true },
      l1hm: { human_m_cape: true, human_m_scabbard: false },
      l2: {
        plate:   { c: "#4e3a24", r: 0.70, m: 0.0,  tex: "leaf_botanical" },
        brass:   { c: "#7a5a34", r: 0.60, m: 0.15, tex: "leaf_botanical" },
        leather: { c: "#4e3a24", r: 0.70, m: 0.0,  tex: "leaf_botanical" },
        strap:   { c: "#3e2c1a", r: 0.72, m: 0.0,  tex: "leaf_botanical" },
        trim:    { c: "#7a5a34", r: 0.60, m: 0.0,  tex: "leaf_botanical", em: "#244a1c", emI: 0.06 },
        linen:   { c: "#5a6a3a", r: 0.82, m: 0.0,  tex: "leaf_botanical", sc: "#829858", sr: 0.82, si: 0.32 },
        wool:    { c: "#5a6a3a", r: 0.82, m: 0.0,  tex: "leaf_botanical", sc: "#829858", sr: 0.82, si: 0.30 },
        skirt:   { c: "#2e6a2a", r: 0.58, m: 0.0,  tex: "leaf_botanical", sc: "#4ea048", sr: 0.72, si: 0.38 },
        tabard:  { c: "#3f8d3a", r: 0.80, m: 0.0,  tex: "leaf_botanical", sc: "#68c260", sr: 0.78, si: 0.44 },
        cape:    { c: "#2e6a2a", r: 0.65, m: 0.0,  tex: "leaf_botanical", sc: "#54a44e", sr: 0.76, si: 0.42 },
        hmBody:  { c: "#44943e", r: 0.74, m: 0.08, k: 0.72 },
        hmCape:  { c: "#2e6a2a", r: 0.74, m: 0.0,  tex: "leaf_botanical", sc: "#58b050", sr: 0.76, si: 0.45 },
        hmScab:  { c: "#4e3a24", r: 0.70, m: 0.0 }
      },
      l3: [
        { id: "vine_mantle", name: "Living vine mantle", glb: "outfit_nature_vine_mantle.glb", socket: "SOCKET_wear_cape_l", available: true, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } },
        { id: "herb_pouches", name: "Herbalist belt pouches", glb: "outfit_nature_herb_pouches.glb", socket: "SOCKET_pouch_belt", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } }
      ]
    },
    female: {
      l1: { Pauldrons: false, Tabard: true, Cape: false, Bracers: false, HipTassets: true, Trousers: true },
      l1hm: { human_m_cape: false, human_m_scabbard: false },
      l2: {
        plate:   { c: "#3a7a30", r: 0.52, m: 0.0,  tex: "leaf_botanical" },
        brass:   { c: "#b8a868", r: 0.68, m: 0.15, tex: "leaf_botanical" },
        leather: { c: "#3a7a30", r: 0.54, m: 0.0,  tex: "leaf_botanical" },
        strap:   { c: "#5a6838", r: 0.66, m: 0.0,  tex: "leaf_botanical" },
        trim:    { c: "#b8a868", r: 0.70, m: 0.0,  tex: "leaf_botanical", em: "#386828", emI: 0.06 },
        linen:   { c: "#a8c49a", r: 0.80, m: 0.0,  tex: "leaf_botanical", sc: "#d0e8c4", sr: 0.78, si: 0.35 },
        wool:    { c: "#7a9e6a", r: 0.78, m: 0.0,  tex: "leaf_botanical", sc: "#a4c894", sr: 0.78, si: 0.32 },
        skirt:   { c: "#2f6a2c", r: 0.58, m: 0.0,  tex: "leaf_botanical", sc: "#54a450", sr: 0.72, si: 0.42 },
        tabard:  { c: "#4f9a42", r: 0.76, m: 0.0,  tex: "leaf_botanical", sc: "#80ce72", sr: 0.75, si: 0.46 },
        cape:    { c: "#3a7a30", r: 0.64, m: 0.0,  tex: "leaf_botanical", sc: "#62b456", sr: 0.75, si: 0.42 }
      },
      l3: [
        { id: "vine_mantle", name: "Blossom vine mantle", glb: "outfit_nature_vine_mantle.glb", socket: "SOCKET_wear_cape_l", available: true, fit: { pos: [0, 0, -0.01], rot: [0, 0, 0], scl: [0.95, 0.97, 0.92] } },
        { id: "druid_circlet", name: "Druid circlet", glb: "outfit_nature_circlet.glb", socket: "SOCKET_wear_head", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [0.95, 0.95, 0.95] } },
        { id: "herb_pouches", name: "Herbalist belt pouches", glb: "outfit_nature_herb_pouches.glb", socket: "SOCKET_pouch_belt", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [0.94, 0.94, 0.94] } }
      ]
    }
  },
  Illusion: {
    male: {
      l1: { Pauldrons: false, Tabard: true, Cape: true, Bracers: false, HipTassets: false, Trousers: true },
      l1hm: { human_m_cape: true, human_m_scabbard: false },
      l2: {
        plate:   { c: "#c0c2c8", r: 0.34, m: 0.95, tex: "silk_runic" },
        brass:   { c: "#c8c8d4", r: 0.35, m: 0.95, tex: "silk_runic" },
        leather: { c: "#4e2a74", r: 0.56, m: 0.0,  tex: "silk_runic" },
        strap:   { c: "#3a2058", r: 0.58, m: 0.0,  tex: "silk_runic" },
        trim:    { c: "#c8c8d4", r: 0.35, m: 0.92, tex: "silk_runic", em: "#6a48a8", emI: 0.12 },
        linen:   { c: "#b8b4c4", r: 0.42, m: 0.0,  tex: "silk_runic", sc: "#e2ddf0", sr: 0.45, si: 0.55 },
        wool:    { c: "#582c86", r: 0.72, m: 0.0,  tex: "silk_runic", sc: "#8a58be", sr: 0.65, si: 0.42 },
        skirt:   { c: "#7a3ab0", r: 0.68, m: 0.0,  tex: "silk_runic", sc: "#b074e6", sr: 0.58, si: 0.48 },
        tabard:  { c: "#7a3ab0", r: 0.72, m: 0.0,  tex: "silk_runic", sc: "#b074e6", sr: 0.58, si: 0.52 },
        cape:    { c: "#9a78c8", r: 0.44, m: 0.0,  tex: "silk_runic", sc: "#d0b4f4", sr: 0.46, si: 0.65 },
        hmBody:  { c: "#7e42b8", r: 0.56, m: 0.32, k: 0.74 },
        hmCape:  { c: "#9a78c8", r: 0.46, m: 0.0,  tex: "silk_runic", sc: "#d0b4f4", sr: 0.48, si: 0.62 },
        hmScab:  { c: "#c0c2c8", r: 0.36, m: 0.85 }
      },
      l3: [
        { id: "runic_shawl", name: "Runic silk shawl", glb: "outfit_illusion_runic_shawl.glb", socket: "SOCKET_wear_cape_l", available: true, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } },
        { id: "mirror_focus", name: "Silver mirror focus", glb: "outfit_illusion_mirror_focus.glb", socket: "SOCKET_grip_l", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } }
      ]
    },
    female: {
      l1: { Pauldrons: false, Tabard: true, Cape: true, Bracers: false, HipTassets: true, Trousers: true },
      l1hm: { human_m_cape: true, human_m_scabbard: false },
      l2: {
        plate:   { c: "#c4c6cc", r: 0.32, m: 0.95, tex: "silk_runic" },
        brass:   { c: "#ccced6", r: 0.32, m: 0.95, tex: "silk_runic" },
        leather: { c: "#5e3088", r: 0.50, m: 0.0,  tex: "silk_runic" },
        strap:   { c: "#4a246e", r: 0.52, m: 0.0,  tex: "silk_runic" },
        trim:    { c: "#ccced6", r: 0.32, m: 0.94, tex: "silk_runic", em: "#7e54c4", emI: 0.12 },
        linen:   { c: "#c8b8e0", r: 0.45, m: 0.0,  tex: "silk_runic", sc: "#f0e4ff", sr: 0.45, si: 0.62 },
        wool:    { c: "#6e38a0", r: 0.58, m: 0.0,  tex: "silk_runic", sc: "#a870dc", sr: 0.52, si: 0.50 },
        skirt:   { c: "#c8b8e0", r: 0.45, m: 0.0,  tex: "silk_runic", sc: "#f0e4ff", sr: 0.46, si: 0.60 },
        tabard:  { c: "#8344b8", r: 0.55, m: 0.0,  tex: "silk_runic", sc: "#be80f2", sr: 0.48, si: 0.60 },
        cape:    { c: "#a888d0", r: 0.42, m: 0.0,  tex: "silk_runic", sc: "#e0c8ff", sr: 0.44, si: 0.68 }
      },
      l3: [
        { id: "runic_shawl", name: "Runic lilac shawl", glb: "outfit_illusion_runic_shawl.glb", socket: "SOCKET_wear_cape_l", available: true, fit: { pos: [0, 0, -0.01], rot: [0, 0, 0], scl: [0.95, 0.97, 0.92] } },
        { id: "illusion_veil", name: "Sheer illusion veil", glb: "outfit_illusion_veil.glb", socket: "SOCKET_wear_head", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [0.95, 0.95, 0.95] } }
      ]
    }
  },
  Necromancer: {
    male: {
      l1: { Pauldrons: true, Tabard: true, Cape: true, Bracers: false, HipTassets: false, Trousers: true },
      l1hm: { human_m_cape: true, human_m_scabbard: false },
      l2: {
        plate:   { c: "#cfc4a6", r: 0.55, m: 0.0,  tex: "grave_weave" },
        brass:   { c: "#6a9a86", r: 0.50, m: 0.60, tex: "grave_weave", em: "#1e5844", emI: 0.10 },
        leather: { c: "#221e1c", r: 0.60, m: 0.0,  tex: "supple_leather" },
        strap:   { c: "#1a1716", r: 0.62, m: 0.0,  tex: "supple_leather" },
        trim:    { c: "#6a9a86", r: 0.50, m: 0.60, tex: "grave_weave", em: "#22644e", emI: 0.10 },
        linen:   { c: "#2a443e", r: 0.84, m: 0.0,  tex: "grave_weave", sc: "#48746a", sr: 0.84, si: 0.30 },
        wool:    { c: "#1f3a34", r: 0.85, m: 0.0,  tex: "grave_weave", sc: "#38685c", sr: 0.84, si: 0.32 },
        skirt:   { c: "#1f3a34", r: 0.85, m: 0.0,  tex: "grave_weave", sc: "#38685c", sr: 0.84, si: 0.35 },
        tabard:  { c: "#1f3a34", r: 0.85, m: 0.0,  tex: "grave_weave", sc: "#3e786a", sr: 0.82, si: 0.40 },
        cape:    { c: "#2a8b70", r: 0.82, m: 0.0,  tex: "grave_weave", sc: "#4ec2a0", sr: 0.78, si: 0.48 },
        hmBody:  { c: "#225248", r: 0.74, m: 0.25, k: 0.74 },
        hmCape:  { c: "#2a8b70", r: 0.82, m: 0.0,  tex: "grave_weave", sc: "#54c8a6", sr: 0.78, si: 0.48 },
        hmScab:  { c: "#cfc4a6", r: 0.55, m: 0.0 }
      },
      l3: [
        { id: "tattered_grave_cloak", name: "Tattered grave cloak", glb: "outfit_necromancer_grave_cloak.glb", socket: "SOCKET_wear_cape_l", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } },
        { id: "skull_focus", name: "Bone skull focus", glb: "outfit_necromancer_skull_focus.glb", socket: "SOCKET_wear_charm", available: true, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } },
        { id: "bone_reliquary", name: "Bone belt reliquary", glb: "outfit_necromancer_bone_reliquary.glb", socket: "SOCKET_pouch_belt", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1] } }
      ]
    },
    female: {
      l1: { Pauldrons: false, Tabard: true, Cape: true, Bracers: true, HipTassets: true, Trousers: true },
      l1hm: { human_m_cape: true, human_m_scabbard: false },
      l2: {
        plate:   { c: "#d4c8aa", r: 0.52, m: 0.0,  tex: "grave_weave" },
        brass:   { c: "#6fa08c", r: 0.48, m: 0.60, tex: "grave_weave", em: "#24664e", emI: 0.10 },
        leather: { c: "#262220", r: 0.58, m: 0.0,  tex: "supple_leather" },
        strap:   { c: "#1d1a18", r: 0.60, m: 0.0,  tex: "supple_leather" },
        trim:    { c: "#6fa08c", r: 0.48, m: 0.60, tex: "grave_weave", em: "#266e54", emI: 0.10 },
        linen:   { c: "#346a5c", r: 0.80, m: 0.0,  tex: "grave_weave", sc: "#589c8a", sr: 0.80, si: 0.36 },
        wool:    { c: "#24584c", r: 0.80, m: 0.0,  tex: "grave_weave", sc: "#428878", sr: 0.80, si: 0.38 },
        skirt:   { c: "#24584c", r: 0.80, m: 0.0,  tex: "grave_weave", sc: "#469280", sr: 0.78, si: 0.42 },
        tabard:  { c: "#24584c", r: 0.80, m: 0.0,  tex: "grave_weave", sc: "#4a9c88", sr: 0.78, si: 0.46 },
        cape:    { c: "#1a2e2a", r: 0.84, m: 0.0,  tex: "grave_weave", sc: "#365c54", sr: 0.82, si: 0.38 }
      },
      l3: [
        { id: "tattered_grave_cloak", name: "Tattered grave cloak", glb: "outfit_necromancer_grave_cloak.glb", socket: "SOCKET_wear_cape_l", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [0.94, 0.96, 0.92] } },
        { id: "skull_focus", name: "Bone skull focus", glb: "outfit_necromancer_skull_focus.glb", socket: "SOCKET_wear_charm", available: true, fit: { pos: [0, -0.015, 0.008], rot: [0, 0, 0], scl: [0.94, 0.96, 0.94] } },
        { id: "bone_reliquary", name: "Bone belt reliquary", glb: "outfit_necromancer_bone_reliquary.glb", socket: "SOCKET_pouch_belt", available: false, fit: { pos: [0, 0, 0], rot: [0, 0, 0], scl: [0.94, 0.94, 0.94] } }
      ]
    }
  }
};

// Map Layer-1 subshell mesh node names to slot keys. Accepts both the "SK_Hero_<Slot>_<race>" naming used by the
// current UE5 GLBs and the un-prefixed "<Slot>_<race>" naming (WO-QA-9 blocker #2), so neither convention can leave a slot stuck visible.
export function subshellSlot(name) {
  if (!name) return null;
  if (/^(?:SK_Hero_)?Pauldrons_/.test(name)) return "Pauldrons";
  if (/^(?:SK_Hero_)?Tabard_/.test(name)) return "Tabard";
  if (/^(?:SK_Hero_)?Cape_/.test(name)) return "Cape";
  if (/^(?:SK_Hero_)?Bracers_/.test(name)) return "Bracers";
  if (/^(?:SK_Hero_)?HipTassets_/.test(name)) return "HipTassets";
  if (/^(?:SK_Hero_)?Trousers_/.test(name)) return "Trousers";
  if (name === "human_m_cape" || name === "human_m_scabbard") return name;
  return null;
}

function applySlotMat(mat, spec, texFactory) {
  if (!mat || !spec) return;
  mat.color.set(spec.c);
  mat.roughness = spec.r;
  mat.metalness = spec.m;
  if (spec.sc && mat.sheenColor) {
    mat.sheen = spec.si != null ? spec.si : 0.4;
    mat.sheenRoughness = spec.sr != null ? spec.sr : 0.78;
    mat.sheenColor.set(spec.sc);
  } else if ("sheen" in mat) {
    mat.sheen = 0;
  }
  if (spec.em && mat.emissive) {
    mat.emissive.set(spec.em);
    mat.emissiveIntensity = spec.emI != null ? spec.emI : 0.08;
  } else if (mat.emissive) {
    mat.emissive.set(0x000000);
    mat.emissiveIntensity = 0;
  }
  if (spec.tex && texFactory) {
    const t = texFactory.get(spec.tex);
    if (mat.userData && mat.userData.outfitProcedural) {
      mat.map = t.map;
      mat.bumpMap = t.bump;
      mat.bumpScale = 0.018;
      mat.roughnessMap = t.rough;
      mat.needsUpdate = true;
    } else if (mat.bumpMap !== t.bump) {
      mat.bumpMap = t.bump;
      mat.bumpScale = 0.014;
      mat.needsUpdate = true;
    }
  }
}

export function applyClassOutfit(m, cls, sex, texFactory) {
  if (!m) return [];
  const cObj = CLASS_OUTFITS[cls] || null;
  const gKey = sex === "f" ? "female" : "male";
  const recipe = cObj ? (cObj[gKey] || cObj.male) : null;

  // Layer 1: SK_Hero_* subshell visibility (plus human_m_cape / human_m_scabbard)
  if (m.subshells) {
    if (!recipe) {
      // No class selected yet (e.g., Step 1 Race): show default starter silhouette
      for (const slot in m.subshells) {
        m.subshells[slot].forEach((o) => { o.visible = true; });
      }
    } else {
      const isHm = m.key === "human_m";
      const map = isHm ? recipe.l1hm : recipe.l1;
      for (const slot in m.subshells) {
        const show = (slot in map) ? !!map[slot] : true;
        m.subshells[slot].forEach((o) => { o.visible = show; });
      }
    }
  }

  // Layer 2: Multi-channel PBR materials
  if (recipe && recipe.l2 && m.mats) {
    const slots = ["plate", "brass", "leather", "strap", "trim", "linen", "wool", "skirt", "tabard", "cape"];
    for (const s of slots) {
      if (m.mats[s] && recipe.l2[s]) applySlotMat(m.mats[s], recipe.l2[s], texFactory);
    }
    // human_m Meshy armored body + cape + scabbard styling
    if (m.mats.hmBody && recipe.l2.hmBody) {
      const hb = recipe.l2.hmBody;
      if (m.mats.hmBody.userData && m.mats.hmBody.userData.uCls) {
        m.mats.hmBody.userData.uCls.value.set(hb.c);
        m.mats.hmBody.userData.uClsK.value = hb.k != null ? hb.k : 0.65;
      } else {
        m.mats.hmBody.color.set(hb.c);
      }
      m.mats.hmBody.roughness = hb.r;
      m.mats.hmBody.metalness = hb.m;
    }
    if (m.mats.hmCape && recipe.l2.hmCape) {
      const hc = recipe.l2.hmCape;
      if (m.mats.hmCape.userData && m.mats.hmCape.userData.uCls) {
        m.mats.hmCape.userData.uCls.value.set(hc.c);
        m.mats.hmCape.userData.uClsK.value = 0.88;
      } else {
        m.mats.hmCape.color.set(hc.c);
      }
      m.mats.hmCape.roughness = hc.r;
      m.mats.hmCape.metalness = hc.m;
      if (hc.sc && m.mats.hmCape.sheenColor) {
        m.mats.hmCape.sheen = hc.si != null ? hc.si : 0.45;
        m.mats.hmCape.sheenRoughness = hc.sr != null ? hc.sr : 0.78;
        m.mats.hmCape.sheenColor.set(hc.sc);
      }
      if (hc.tex && texFactory) {
        const t = texFactory.get(hc.tex);
        if (m.mats.hmCape.bumpMap !== t.bump) { m.mats.hmCape.bumpMap = t.bump; m.mats.hmCape.bumpScale = 0.016; m.mats.hmCape.needsUpdate = true; }
      }
    }
    if (m.mats.hmScab && recipe.l2.hmScab) {
      const hs = recipe.l2.hmScab;
      if (m.mats.hmScab.userData && m.mats.hmScab.userData.uCls) {
        m.mats.hmScab.userData.uCls.value.set(hs.c);
        m.mats.hmScab.userData.uClsK.value = 0.72;
      } else {
        m.mats.hmScab.color.set(hs.c);
      }
      m.mats.hmScab.roughness = hs.r;
      m.mats.hmScab.metalness = hs.m;
    }
  } else if (!recipe && m.mats) {
    // Reset human_m tint when no class is selected
    if (m.mats.hmBody && m.mats.hmBody.userData && m.mats.hmBody.userData.uClsK) m.mats.hmBody.userData.uClsK.value = 0;
    if (m.mats.hmCape && m.mats.hmCape.userData && m.mats.hmCape.userData.uClsK) m.mats.hmCape.userData.uClsK.value = 0;
    if (m.mats.hmScab && m.mats.hmScab.userData && m.mats.hmScab.userData.uClsK) m.mats.hmScab.userData.uClsK.value = 0;
  }

  m.outfitState = {
    cls: cls || null,
    sex: gKey,
    layer1: recipe ? (m.key === "human_m" ? recipe.l1hm : recipe.l1) : null,
    layer2Applied: !!(recipe && recipe.l2),
    layer3: recipe ? recipe.l3.map((a) => ({ id: a.id, socket: a.socket, glb: a.glb, available: !!a.available, status: a.available ? "loading" : "pending-wo-outfit-2" })) : []
  };

  return recipe ? recipe.l3 : [];
}
