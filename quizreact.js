/* Quiz reaction table (WO-TECH-3): which of Aphrodite's 21 reaction clips (QR01..QR21) each quiz answer plays, plus the
   clip, blend, socket and reduced-motion numbers. Source of truth: assets/hero/anim/quiz-reactions-spec.md v1.2 (sha256 57dab62d515a49e064b0b0b5f491e37a4ef70957201548d6e9555a46ed5d0862; sections 1.1, 2, 3, 5).
   Data only, no THREE and no DOM, so create.js (classic script), reactctl.js (module) and the node tests can all use it.
   Every frame count and blend length below is marked INVENTED in the spec (final numbers come from Hephaestus's budget and Rigging's bake).
   data.js text is not touched: answers are addressed as question id (D.Q[n].id) + answer index (position in data.js, before the display shuffle). */
(function(root,factory){var q=factory();if(typeof module==="object"&&module.exports)module.exports=q;else root.QuizReact=q;})(typeof self!=="undefined"?self:this,function(){
"use strict";
var FPS=30;                       /* spec section 1: 30 fps (INVENTED) */
var IDLE="IDLE_NEUTRAL";          /* the master idle that keeps running underneath every reaction */
/* Clip catalog (spec section 2): n archetype name, f frames, layer FB full body / UB upper body over the running idle legs,
   inF/outF blend-in/out frames (spec 1.1: in 6 f, QR03 4 f; out 9 f, QR13/QR15/QR18 12 f). */
var CLIPS={
  QR01:{n:"POUCH_GIVE",f:66,layer:"FB",inF:6,outF:9},
  QR02:{n:"POUCH_TAKE",f:60,layer:"FB",inF:6,outF:9},
  QR03:{n:"PUNCH",f:48,layer:"FB",inF:4,outF:9},
  QR04:{n:"SHOVE",f:46,layer:"FB",inF:6,outF:9},
  QR05:{n:"SMASH",f:56,layer:"FB",inF:6,outF:9},
  QR06:{n:"WEAPON_STRIKE",f:72,layer:"FB",inF:6,outF:9},
  QR07:{n:"STAND_FIRM",f:54,layer:"FB",inF:6,outF:9},
  QR08:{n:"REFUSE",f:50,layer:"UB",inF:6,outF:9},
  QR09:{n:"DECLARE",f:56,layer:"UB",inF:6,outF:9},
  QR10:{n:"DIRECT",f:56,layer:"UB",inF:6,outF:9},
  QR11:{n:"HAND_OVER",f:58,layer:"UB",inF:6,outF:9},
  QR12:{n:"TOSS",f:52,layer:"FB",inF:6,outF:9},
  QR13:{n:"KNEEL_DOWN",f:84,layer:"FB",inF:6,outF:12},
  QR14:{n:"HEAVE",f:64,layer:"FB",inF:6,outF:9},
  QR15:{n:"TURN_AWAY",f:60,layer:"FB",inF:6,outF:12},
  QR16:{n:"HOLD_STILL",f:60,layer:"UB",inF:6,outF:9},
  QR17:{n:"SCHEME",f:56,layer:"UB",inF:6,outF:9},
  QR18:{n:"SLIP_AWAY",f:64,layer:"FB",inF:6,outF:12},
  QR19:{n:"PONDER",f:58,layer:"UB",inF:6,outF:9},
  QR20:{n:"SWAGGER",f:52,layer:"UB",inF:6,outF:9},
  QR21:{n:"HEART_BOW",f:58,layer:"UB",inF:6,outF:9}
};
/* Prop / socket hooks (spec sections 2 and 3, names locked in ue5-socket-spec.md 6.2, D17 right-hip pouch, D28 SOCKET_item_r).
   Frames are the clip's own frame numbers. Hooks only: no meshes exist yet, so Engineering/Modeling attach props when they land. */
var SOCKETS={
 SOCKET_pouch_belt:{parent:"pelvis",side:"right",note:"character's right front hip, clear of SOCKET_stow_sword_hip_l by 0.35 m (D17)"},
 SOCKET_coin_r:{parent:"hand_r",note:"thumb-index pinch; Dragon: cupped palm"},
 SOCKET_item_r:{parent:"hand_r",note:"LOCKED and active (D28): palm side, 0.02 m off the palm centre; generic small item for QR11, QR12 and the QR02 kept letter (Q17.a3); never on the same frame as a SOCKET_coin_r prop"},
 SOCKET_grip_r:{parent:"hand_r"},SOCKET_grip_l:{parent:"hand_l"},
 SOCKET_stow_sword_hip_l:{parent:"pelvis"},SOCKET_stow_sword_hip_r:{parent:"pelvis"},SOCKET_stow_staff_back:{parent:"spine_03"},SOCKET_stow_bow_back:{parent:"spine_03"},
 SOCKET_claw_strike_r:{parent:"hand_r",note:"Dragon QR03 claw rake only"}
};
var PROPS={
 QR01:[{f:14,op:"reach",socket:"SOCKET_grip_r",target:"SOCKET_pouch_belt"},{f:18,op:"attach",socket:"SOCKET_coin_r",prop:"coin"},{f:20,op:"open",socket:"SOCKET_pouch_belt",prop:"pouch"},{f:34,op:"detach",socket:"SOCKET_coin_r",prop:"coin"},{f:44,op:"close",socket:"SOCKET_pouch_belt",prop:"pouch"}],
 QR02:[{f:22,op:"attach",socket:"SOCKET_coin_r",altSocket:"SOCKET_item_r",altKey:"Q17.a3",prop:"coin"},{f:26,op:"open",socket:"SOCKET_pouch_belt",prop:"pouch"},{f:32,op:"detach",socket:"SOCKET_coin_r",altSocket:"SOCKET_item_r",altKey:"Q17.a3",prop:"coin"},{f:36,op:"close",socket:"SOCKET_pouch_belt",prop:"pouch"}],
 QR03:[],
 QR06:[{f:10,op:"attach",socket:"SOCKET_grip_r",prop:"weapon",from:"SOCKET_stow_*"},{f:16,op:"attach",socket:"SOCKET_grip_l",prop:"weapon",twoHand:true},{f:52,op:"detach",socket:"SOCKET_grip_l",prop:"weapon",twoHand:true},{f:54,op:"detach",socket:"SOCKET_grip_r",prop:"weapon",to:"SOCKET_stow_*"}],
 QR07:[{f:16,op:"touch",socket:"SOCKET_stow_*",note:"hand touches the weapon at its rest socket, no attach; unarmed: fist"}],
 QR11:[{f:8,op:"attach",socket:"SOCKET_item_r",prop:"item",variant:"give"},{f:28,op:"detach",socket:"SOCKET_item_r",prop:"item",variant:"give"},{f:28,op:"attach",socket:"SOCKET_item_r",prop:"item",variant:"receive"},{f:42,op:"detach",socket:"SOCKET_item_r",prop:"item",variant:"receive"}],
 QR12:[{f:4,op:"attach",socket:"SOCKET_item_r",prop:"item"},{f:17,op:"detach",socket:"SOCKET_item_r",prop:"item"}]
};
/* Quiz answer -> clip number. MAP[questionId][answerIndex] = N means QR<N>. 40 questions x 4 answers = 160 (spec section 5). */
var MAP={
 1:[21,8,17,19],
 2:[9,1,2,15],
 3:[13,15,12,19],
 4:[12,8,10,18],
 5:[9,21,9,1],
 6:[6,13,2,20],
 7:[3,16,20,1],
 8:[15,7,18,11],
 9:[7,11,16,2],
 10:[13,6,15,2],
 11:[11,9,19,12],
 12:[14,14,21,14],
 13:[5,11,17,21],
 14:[13,15,19,2],
 15:[11,12,16,10],
 16:[10,13,21,11],
 17:[11,17,12,2],
 18:[4,16,17,2],
 19:[4,14,10,18],
 20:[21,8,1,2],
 21:[2,8,9,20],
 22:[20,11,10,2],
 23:[17,16,19,2],
 24:[9,7,10,16],
 25:[19,8,2,1],
 26:[6,16,9,18],
 27:[21,15,5,17],
 28:[10,7,2,17],
 29:[5,21,17,16],
 30:[10,4,16,9],
 31:[20,8,17,10],
 32:[6,21,17,2],
 33:[1,14,9,20],
 34:[6,21,1,18],
 35:[11,17,13,2],
 36:[20,11,19,10],
 37:[14,10,5,7],
 38:[8,21,19,2],
 39:[8,6,21,17],
 40:[11,7,10,12]
};
/* Spec 1.1 interruption table and the reduced-motion row (matches idle-loops.md section 10). */
var BLEND={rapidF:4,advanceOutF:9,
 curves:{blendIn:"easeOutCubic",blendOut:"smoothstep",rapid:"smoothstep"}};
var REDUCED={
 amp:0.3,                          /* 'reduce': upper body only at 30% amplitude (INVENTED in the spec) */
 strikes:["QR03","QR04","QR05","QR06"],
 strikeSub:"QR07",                 /* no strike travels: QR03-QR06 play STAND_FIRM (closed fist at the side / hand at the hilt). Engineering pick, not in the spec text. */
 levels:["off","reduce","still"]   /* 'still' = fully still pose, no reaction plays (idle-loops.md section 10, second level) */
};
/* Spec 2 / QR06: no melee weapon equipped -> QR03; the two cutting answers -> QR05. */
var CUTTING={"Q6.a0":1,"Q26.a0":1};
function id(n){return "QR"+(n<10?"0":"")+n;}
function keyOf(qid,ai){return "Q"+qid+".a"+ai;}
function clipFor(qid,ai){var r=MAP[qid];if(!r||r[ai]==null)return null;return id(r[ai]);}
function resolve(clip,ctx){ctx=ctx||{};var c=clip,why=null;
 if(c==="QR06"&&!ctx.armed){c=CUTTING[ctx.key]?"QR05":"QR03";why="unarmed";}
 if(ctx.reduced==="reduce"&&REDUCED.strikes.indexOf(c)>=0){c=REDUCED.strikeSub;why=why?why+"+reduced-motion":"reduced-motion";}
 return {clip:c,from:clip,why:why};}
/* UB = spine_01 and everything above (3-bone spine, D16/D29); the rest (root, pelvis, legs, feet, Dragon tail) stays on the running idle. */
var LOWER=/^(root|pelvis|thigh|calf|foot|ball|metatarsal|tail)(_|$)/i;
function isLowerBody(node){return LOWER.test(node);}
/* Baked UE5 QR animation clip files (WO-TECH-8, 21 clips authored on Hero_Armature 63-bone UE5 skeleton). */
var CLIP_FILES={
  QR01:"models/anim/Hero_QR01_PouchGive.glb",
  QR02:"models/anim/Hero_QR02_PouchTake.glb",
  QR03:"models/anim/Hero_QR03_Punch.glb",
  QR04:"models/anim/Hero_QR04_Shove.glb",
  QR05:"models/anim/Hero_QR05_Smash.glb",
  QR06:"models/anim/Hero_QR06_WeaponStrike.glb",
  QR07:"models/anim/Hero_QR07_StandFirm.glb",
  QR08:"models/anim/Hero_QR08_Refuse.glb",
  QR09:"models/anim/Hero_QR09_Declare.glb",
  QR10:"models/anim/Hero_QR10_Direct.glb",
  QR11:"models/anim/Hero_QR11_HandOver.glb",
  QR12:"models/anim/Hero_QR12_Toss.glb",
  QR13:"models/anim/Hero_QR13_KneelDown.glb",
  QR14:"models/anim/Hero_QR14_Heave.glb",
  QR15:"models/anim/Hero_QR15_TurnAway.glb",
  QR16:"models/anim/Hero_QR16_HoldStill.glb",
  QR17:"models/anim/Hero_QR17_Scheme.glb",
  QR18:"models/anim/Hero_QR18_SlipAway.glb",
  QR19:"models/anim/Hero_QR19_Ponder.glb",
  QR20:"models/anim/Hero_QR20_Swagger.glb",
  QR21:"models/anim/Hero_QR21_HeartBow.glb"
};
function fileOf(cid){return CLIP_FILES[cid]||null;}
/* Cleared 6 Race Idle Loops (WO-TECH-8 / M-717299, 4.0s 121kf @ 30fps, 63 rotation tracks, 0.00 seam error). */
var IDLE_FILES={
  human:"models/anim/Hero_Idle_Human.glb",
  elf:"models/anim/Hero_Idle_Elf.glb",
  dwarf:"models/anim/Hero_Idle_Dwarf.glb",
  orc:"models/anim/Hero_Idle_Orc.glb",
  tiefling:"models/anim/Hero_Idle_Tiefling.glb",
  dragon:"models/anim/Hero_Idle_Dragon.glb"
};
function idleFileOf(race){return IDLE_FILES[race]||null;}
return {FPS:FPS,IDLE:IDLE,CLIPS:CLIPS,CLIP_FILES:CLIP_FILES,IDLE_FILES:IDLE_FILES,SOCKETS:SOCKETS,PROPS:PROPS,MAP:MAP,BLEND:BLEND,REDUCED:REDUCED,CUTTING:CUTTING,
 ids:Object.keys(CLIPS),id:id,keyOf:keyOf,clipFor:clipFor,fileOf:fileOf,idleFileOf:idleFileOf,resolve:resolve,isLowerBody:isLowerBody};
});

