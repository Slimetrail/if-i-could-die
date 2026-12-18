(function(){
"use strict";
var D=window.DATA,E=window.Engine,Art=window.Art;
var RACES=["human","dwarf","tiefling","elf","dragon","orc"];
var RNAME={human:"Humans",dwarf:"Dwarfs",tiefling:"Tieflings",elf:"Elves",dragon:"Dragons",orc:"Orcs"};
var RSING={human:"Human",dwarf:"Dwarf",tiefling:"Tiefling",elf:"Elf",dragon:"Dragon",orc:"Orc"};
var $=function(s){return document.querySelector(s);};
var app=$("#app"),modal=$("#modal");
var SK="iicdiw.save",DK="iicdiw.deck";
var GEN_VERSION=3;
/* WO-TECH-6c-ui / WO-TECH-10B: visible version. Starts at 5.7, then follows version.json "version". */
var APPVER="5.7";
var STEPS=["Race","Class","Questions","Appearance","Name","Kingdom","Begin"];   /* WO-TECH-10B (t2722u/t2724u): dedicated editable Name step */
var st={screen:"menu",seed:0,genVersion:GEN_VERSION,count:0,kingdoms:[],kingdomNames:{},manaProvider:null,manaRightsKingdom:null,manaTradeState:{},realm:null,race:null,cls:null,deck:[],ans:[],qi:0,perm:[],look:null,name:"",nameRace:null,nameCustom:false,sex:"m",fromContinue:false};
var KNT=null,kntPromise=null,loadingWorld=false;
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
function lsGet(k){try{return JSON.parse(localStorage.getItem(k));}catch(e){return null;}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
function rnd(n){return Math.floor(Math.random()*n);}
function shuffle(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=rnd(i+1),t=a[i];a[i]=a[j];a[j]=t;}return a;}
/* ---- pure 32-bit integer stream hash (specs/world-generation.md §3) ---- */
function mix32(h){h=(h^h>>>16)>>>0;h=Math.imul(h,0x85ebca6b)>>>0;h=(h^h>>>13)>>>0;h=Math.imul(h,0xc2b2ae35)>>>0;return (h^h>>>16)>>>0;}
function H(W,label){
 var h=mix32((W>>>0)^0x9e3779b9);
 for(var i=0;i<label.length;i++)h=mix32((h^(label.charCodeAt(i)&0xff)^Math.imul(i+1,0x27d4eb2d))>>>0);
 for(var a=2;a<arguments.length;a++)h=mix32((h^(arguments[a]>>>0)^Math.imul(a,0x165667b1))>>>0);
 return h>>>0;}
function makeWorldSeed(){
 var r=(Math.random()*4294967296)>>>0,ent=0;
 try{if(typeof crypto!=="undefined"&&crypto.getRandomValues){var buf=new Uint32Array(2);crypto.getRandomValues(buf);ent=(buf[0]^buf[1])>>>0;}}catch(e){}
 if(!ent)ent=(((Date.now()&0xffffffff)^((Math.random()*4294967296)>>>0))>>>0);
 return mix32((r^ent)>>>0);}
/* ---- kingdom name tables & §5a2 procedural kingdom naming ---- */
function loadKnt(){
 if(KNT)return Promise.resolve(KNT);
 if(kntPromise)return kntPromise;
 if(typeof fetch==="function"){
  kntPromise=fetch("kingdom-name-tables.json").then(function(r){return r.ok?r.json():null;}).then(function(j){if(j)KNT=j;return KNT;}).catch(function(){return null;});
  return kntPromise;}
 return Promise.resolve(null);}
function setKingdomNameTables(tbl){KNT=tbl||null;}
var VALID_KNAME=/^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF '\-]+$/;
var VALID_KNAME_NUM=/^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF0-9 '\-]+$/;
function toTitleCase(s){
 var cleaned=String(s||"").trim().replace(/\s+/g," ");
 if(!cleaned)return "";
 return cleaned.split(" ").map(function(w,idx){
  var low=w.toLowerCase();
  if(idx>0&&(low==="of"||low==="the"))return low;
  return w.replace(/(^|[-'])([A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF])/g,function(_,pre,ch){return pre+ch.toUpperCase();});
 }).join(" ");}
function validKName(s,allowDigits){
 if(!s||s.length<3||s.length>28)return false;
 if(s!==s.trim()||/\s{2,}/.test(s))return false;
 return (allowDigits?VALID_KNAME_NUM:VALID_KNAME).test(s);}
function nameKey(s){return String(s||"").trim().replace(/\s+/g," ").toLowerCase();}
function knameCandidate(W,r,race,a,tables){
 var tbl=tables&&tables[race];
 if(!tbl||!Array.isArray(tbl.patterns)||!tbl.patterns.length)return "";
 var pat=tbl.patterns[H(W,"kingdomName",r,a)%tbl.patterns.length],k=0;
 var raw=pat.replace(/\{([A-Za-z0-9_]+)\}/g,function(_,slot){
  k++;var list=tbl[slot];
  if(!Array.isArray(list)||!list.length)return "";
  return list[H(W,"kingdomName",r,a,k)%list.length];});
 return toTitleCase(raw);}
function knameFallback(attempt0,race,used){
 var base=toTitleCase(String(attempt0||"").replace(/[^A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF '\-]/g,""));
 if(!base)base=RSING[race]||"Realm";
 for(var n=1;;n++){
  var suf=" "+n,b=base;
  if(b.length+suf.length>28){
   var words=b.split(" ");
   while(words.length>1&&(words.join(" ").length+suf.length)>28)words.pop();
   b=words.join(" ");
   if(b.length+suf.length>28)b=b.slice(0,Math.max(1,28-suf.length)).trim();
   if(!b)b=base.charAt(0);}
  var cand=b+suf,key=nameKey(cand);
  if(validKName(cand,true)&&!used[key])return cand;}}
function rollKingdomNames(W,kingdoms,tables){
 var out={},used={};
 for(var r=0;r<kingdoms.length;r++){
  var race=kingdoms[r],chosen=null,attempt0="";
  for(var a=0;a<32;a++){
   var cand=knameCandidate(W,r,race,a,tables);
   if(a===0)attempt0=cand;
   var key=nameKey(cand);
   if(validKName(cand,false)&&!used[key]){chosen=cand;used[key]=1;break;}}
  if(!chosen){chosen=knameFallback(attempt0,race,used);used[nameKey(chosen)]=1;}
  out[race]=chosen;}
 return out;}
/* WO-TECH-10D (life-loop.md §5): race cards never use the old homeland label. Rolled world: the race's proper kingdom name, or "No kingdom" when that race rules none. */
function raceKingdomLabel(r){
 if(!Array.isArray(st.kingdoms)||!st.kingdoms.length)return "Kingdoms rolled on load";
 if(st.kingdoms.indexOf(r)<0)return "No kingdom";
 if(st.kingdomNames&&typeof st.kingdomNames[r]==="string"&&st.kingdomNames[r])return st.kingdomNames[r];
 return "Kingdom of the "+(RNAME[r]||r);}
/* WO-TECH-10D (life-loop.md §5 step 5): on Choose Kingdom, a race that rules a kingdom has its own kingdom pre-selected;
   a kingdomless race starts with nothing selected. st.realmAuto marks an auto-default so a later race change re-defaults cleanly;
   a kingdom the player tapped is kept while it is still one of the rolled kingdoms. */
function defaultRealm(){
 if(!Array.isArray(st.kingdoms)||!st.kingdoms.length)return;
 var valid=!!st.realm&&st.kingdoms.indexOf(st.realm)>=0;
 if(valid&&!st.realmAuto)return;
 if(st.race&&st.kingdoms.indexOf(st.race)>=0){st.realm=st.race;st.realmAuto=true;}
 else{st.realm=null;st.realmAuto=false;}}
function kingdomName(r){
 if(!r)return "";
 if(st.kingdomNames&&typeof st.kingdomNames[r]==="string"&&st.kingdomNames[r])return st.kingdomNames[r];
 return "Kingdom of the "+(RNAME[r]||r);}
/* ---- creation question deck (creation-questions-stats.md section 7) ---- */
function drawEight(){
 var all=[];for(var i=0;i<40;i++)all.push(i);
 var d=lsGet(DK);if(!d||!d.order||d.order.length!==40||typeof d.pos!=="number"){d={order:shuffle(all),pos:0};}
 var take,left=d.order.length-d.pos;
 if(left>=8){take=d.order.slice(d.pos,d.pos+8);d.pos+=8;if(d.pos>=d.order.length){d={order:shuffle(all),pos:0};}}
 else{var lo=d.order.slice(d.pos),fresh=shuffle(all.filter(function(x){return lo.indexOf(x)<0;})),k=lo.length;
  take=lo.concat(fresh.slice(0,8-k));d={order:shuffle(fresh.slice(8-k).concat(lo)),pos:0};}
 lsSet(DK,d);return take;}
/* ---- helpers ---- */
function hasSave(){var s=lsGet(SK);return !!(s&&s.v===1&&s.name);}
function kingdomOf(r){return st.kingdoms.indexOf(r)>=0;}
function look(){return st.look;}
function defaultLook(race){return {face:0,hair:0,skin:rnd(10),eyes:rnd(10),hcol:rnd(10),beard:race==="dwarf"?3:0,horns:0,scar:0,tattoo:0,runes:0,build:0.5,height:0.5,voice:0,adj:{jaw:0,nose:0,brow:0,cheek:0}};}
function nameFor(race){var P={human:[["Ed","Al","Hob","Wil","Mar","Tam","Ger","Bren"],["ric","wyn","na","mund","bert","la","ta","dis"]],dwarf:[["Dur","Bor","Thra","Gim","Kaz","Bro","Dor","Nal"],["in","gar","din","rik","li","mund","ha","grim"]],
 tiefling:[["Ver","Mal","Sor","Ilu","Cas","Zeph","Nyx","Ame"],["thia","rael","ix","ael","iel","oth","essa","ine"]],elf:[["Ael","Sil","Ith","Lor","Nae","Fae","Ere","Thal"],["anor","ithil","wen","orel","ariel","dil","eth","iel"]],
 dragon:[["Sess","Vyr","Ghar","Ssi","Karr","Zhe","Orr","Thys"],["ith","ax","ssa","oth","ur","eka","ix","arn"]],orc:[["Gro","Ur","Mog","Zug","Krag","Rok","Bol","Gur"],["mash","tuk","gar","dak","ush","nak","zog","rok"]]}[race];
 return P[0][rnd(8)]+P[1][rnd(8)];}
function ensureDefaultName(){
 if(!st.race)return;
 if(!st.name||(!st.nameCustom&&st.nameRace!==st.race)){st.name=nameFor(st.race);st.nameRace=st.race;st.nameCustom=false;}}
function lookNames(){var A=D.A[st.race];return {face:A.faces,hair:A.hair};}
function toast(t){var el=document.createElement("div");el.className="toast";el.textContent=t;document.body.appendChild(el);setTimeout(function(){el.remove();},2400);}
function stats(){return E.finalStats(D.Q,st.deck.map(function(q,i){return {q:q,a:st.ans[i]};}),st.race,st.cls);}
function stepHdr(n,title,back){
 var N=6,num=n<4?n+1:(n===4?0:n),lit=n<4?n+1:(n===4?4:n),p="";   /* WO-TECH-10D: Name is an unnumbered stage (life-loop.md v4.3 §5); numbered steps are 1 Race, 2 Class, 3 Questions, 4 Appearance, 5 Kingdom, 6 Begin */
 for(var i=0;i<N;i++)p+='<i class="'+(i<lit?"on":"")+'"></i>';
 return '<div class="hdr">'+(back?'<button class="btn back" data-act="back" aria-label="Back">&#8592;</button>':'')+'<div class="ttl"><small>'+(num?'Step '+num+' of '+N+' · ':'')+STEPS[n]+'</small><b>'+esc(title)+'</b></div></div><div class="prog">'+p+'</div>';}
function bar(html){return '<div class="bar">'+html+'</div>';}
/* ---- screens ---- */
var R={};
R.menu=function(){
 var sv=hasSave();
 var skyline='<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice"><defs><linearGradient id="mg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4B525C"/><stop offset="1" stop-color="#272B31"/></linearGradient></defs><path d="M0 300V190L40 150L70 175L120 110L160 160L210 90L260 150L300 120L350 170L400 140V300Z" fill="url(#mg)"/><path d="M0 300V230L50 200L100 225L160 185L220 225L280 195L340 230L400 205V300Z" fill="#1C2129"/><circle cx="300" cy="70" r="26" fill="#E3D9C4" opacity=".16"/><path d="M180 300V215L190 205V190L196 186V205L206 215V300Z M214 300V230L222 222V212L226 210V222L234 230V300Z" fill="#0D0F12"/></svg>';
 return '<div class="scr menu"><div class="hero" id="menu3d">'+(window.S3D?"":skyline)+'</div>'
 +'<div class="mcol"><div class="logo"><h1>If I Could Die<span>I Would</span></h1></div>'
 +'<div class="mlist">'+(sv?'<button class="mcard sel" data-act="cont"><b>Continue</b><small>Pick up your saved life</small></button>':'')
 +'<button class="mcard'+(sv?'':' sel')+'" data-act="new"><b>New Game</b><small>Begin a new life</small></button>'
 +'<div class="mdiv" role="separator"></div>'
 +'<button class="mcard" data-act="settings"><b>Settings</b><small>Sound, text and controls</small></button>'
 +'<button class="mcard" data-act="credits"><b>Credits</b><small>Who made this game</small></button>'
 +'<button class="mcard mini" id="updbtn" data-act="update"><b>Update</b><small>Get the newest build</small></button>'
 +'<div class="foot"><span id="updst" role="status"></span>SlimeTrail Productions · Build 3 · v<span class="appver">'+esc(APPVER)+'</span> · <span style="white-space:nowrap">works offline</span></div></div></div></div>';};
R.credits=function(){return '<div class="scr">'+'<div class="hdr"><button class="btn back" data-act="menu" aria-label="Back">&#8592;</button><div class="ttl"><small>Menu</small><b>Credits</b></div></div><div class="body"><div class="detail"><h4>Credits</h4><p>Designed and created by SlimeTrail Productions.</p><p>3D scans, textures and skies: Poly Haven (CC0). Human base meshes, skins, eyes and hair: MakeHuman / MPFB system assets (CC0). Rendering: three.js (MIT). Fonts: Atkinson Hyperlegible and Cinzel (SIL OFL).</p></div></div></div>';};
R.settings=function(){return '<div class="scr">'+'<div class="hdr"><button class="btn back" data-act="menu" aria-label="Back">&#8592;</button><div class="ttl"><small>Menu</small><b>Settings</b></div></div><div class="body"><div class="detail"><h4>Settings</h4><p>Settings are a stub in this build. Sound, text size and controls arrive in a later build.</p><div class="note">PLACEHOLDER: no settings yet.</div></div><div class="credit">Designed and created by SlimeTrail Productions</div></div></div>';};
function kcard(r,sel){var b=Art.BANNER[r],K=D.K[r],kn=kingdomName(r),sh=(b.t==="#FFFFFF"?";text-shadow:0 1px 0 #1A1A1A,0 0 3px #1A1A1A":"");
 return '<div class="card kcard'+(sel?" sel":"")+'"><div class="ban" style="background:'+b.c+';color:'+b.t+sh+'"><button class="bopen" data-act="hist" data-v="'+r+'" aria-label="Read the history of '+esc(kn)+'">'+Art.shield(r)+'<div><h3>'+esc(kn)+'</h3><small>Region type: '+esc(K.region.replace(/ \(.*\)$/,""))+'</small><span class="hist"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2h5l1 1 1-1h5v11H9l-1 1-1-1H2z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 3v10" stroke="currentColor" stroke-width="1.4"/></svg>History</span></div></button></div><button class="txt" data-act="realm" data-v="'+r+'" style="all:unset;display:block;box-sizing:border-box;width:100%;padding:10px 12px 12px;background:var(--ui2);font-size:15px;line-height:20px;cursor:pointer;min-height:48px">'+esc(K.blurb)+'<span style="display:block;margin-top:8px;font-weight:700;color:var(--bone)">'+(sel?"Chosen":"Choose this kingdom")+'</span></button></div>';}
R._oldrealm=function(){
 var ks=st.kingdoms;
 return '<div class="scr">'+stepHdr(1,"Where do you start?",true)+'<div class="body"><p class="lede">'+st.count+' kingdoms hold this world. Any kingdom may be your starting realm. Their rulers are for you to find out in play.</p><div class="cnt" style="gap:12px">'
 +ks.map(function(r){return kcard(r,st.realm===r);}).join("")+'</div></div>'
 +bar('<button class="btn pri'+(st.realm?"":" dis")+'" data-act="next" '+(st.realm?"":"disabled")+'>Choose realm</button>')+'</div>';};
R.race=function(){
 var sel=st.race,d="";
 if(sel){var K=D.K[sel];d='<div class="detail"><h4>'+RNAME[sel]+'</h4><p>'+esc(K.blurb)+'</p><p style="color:var(--bone2);font-size:14px">Whether they rule a kingdom is rolled during loading. Without one, they live mixed inside the ruling kingdoms.</p>'+'</div>';}
 return '<div class="scr">'+stepHdr(0,"Choose your race",true)+'<div class="body"><div class="grid2">'
 +RACES.map(function(r){return '<button class="card rcard'+(sel===r?" sel":"")+'" data-act="race" data-v="'+r+'"><div class="top">'+Art.shield(r)+'</div><div class="nm">'+RNAME[r]+'</div><div class="kg">'+esc(raceKingdomLabel(r))+'</div></button>';}).join("")
 +'</div>'+d+'</div>'+bar('<button class="btn pri'+(sel?"":" dis")+'" data-act="next" '+(sel?"":"disabled")+'>Continue</button>')+'</div>';};
R.cls=function(){
 var groups=["Warrior","Rogue","Archer","Mage"],h="";
 groups.forEach(function(g){var cs=E.CLASSES.filter(function(c){return c[0]===g;});
  if(g==="Mage"&&st.race==="dwarf"){h+='<div class="grp"><h4>Mage</h4><div class="detail" style="margin:0"><p style="margin:0">Dwarfs have no magic, so no Mage class is open to them.</p></div></div>';return;}
  if(g==="Rogue"&&st.race==="dragon"){h+='<div class="grp"><h4>Rogue</h4><div class="detail" style="margin:0"><p style="margin:0">Dragons cannot use small items, so no Rogue class is open to them.</p></div></div>';return;}
  if(g==="Archer"&&st.race==="dragon"){h+='<div class="grp"><h4>Archer</h4><div class="detail" style="margin:0"><p style="margin:0">Dragons cannot use bows, so no Archer class is open to them.</p></div></div>';return;}
  h+='<div class="grp"><h4>'+g+'</h4><div class="cls">'+cs.map(function(c){return '<button class="card'+(st.cls===c[1]?" sel":"")+'" data-act="cls" data-v="'+c[1]+'"><b>'+c[1]+'</b></button>';}).join("")+'</div></div>';});
 return '<div class="scr">'+stepHdr(1,"Choose your class",true)+'<div class="body">'+h+'</div>'
 +bar('<button class="btn pri'+(st.cls?"":" dis")+'" data-act="next" '+(st.cls?"":"disabled")+'>Continue</button>')+'</div>';};
R.quiz=function(){
 var i=st.qi,q=D.Q[st.deck[i]],perm=st.perm[i],cur=st.ans[i];
 return '<div class="scr">'+stepHdr(2,"Question "+(i+1)+" of 8",true)+'<div class="body"><div class="qwrap"><div class="stem"><small>Who are you?</small>'+esc(q.s)+'</div><div class="opts">'
 +perm.map(function(ai){return '<button class="opt'+(cur===ai?" sel":"")+'" data-act="ans" data-v="'+ai+'"><span>'+esc(q.a[ai].t)+'</span></button>';}).join("")
 +'</div></div></div>'+bar('<div style="flex:1;text-align:center;color:var(--bone2);font-size:14px;align-self:center">'+(cur===undefined||cur===null?"Pick one answer":"Tap another answer to change it")+'</div>')+'</div>';};
function swatches(field,arr,cur,label){return '<div class="fld"><div class="lbl"><span>'+label+'</span><b>'+esc(arr[cur][0])+'</b></div><div class="sws">'+arr.map(function(c,i){return '<button class="sw'+(i===cur?" sel":"")+'" data-act="pick" data-f="'+field+'" data-v="'+i+'" aria-label="'+esc(c[0])+'"><span style="background:'+c[1]+'"></span></button>';}).join("")+'</div></div>';}
function stepper(field,arr,cur,label){return '<div class="fld"><div class="lbl"><span>'+label+'</span></div><div class="step"><button class="btn" data-act="stepf" data-f="'+field+'" data-d="-1" aria-label="Previous '+label+'">&#8249;</button><div class="mid"><b>'+esc(arr[cur])+'</b><small>'+(cur+1)+' / '+arr.length+'</small></div><button class="btn" data-act="stepf" data-f="'+field+'" data-d="1" aria-label="Next '+label+'">&#8250;</button></div></div>';}
function stageBg(){var b=Art.BANNER[st.realm]?Art.BANNER[st.realm].c:"#4B525C";if(st.portrait)return "background:#14171B";return "background:radial-gradient(75% 80% at 50% 42%,"+b+"99 0,#14171B 100%)";}
function avatarHtml(){var A=D.A[st.race],l=st.look,b=Art.BANNER[st.realm]?Art.BANNER[st.realm].c:"#4B525C";
 return Art.avatar(st.race,st.sex,l.face,l.hair,A.skin[l.skin][1],A.eyes[l.eyes][1],A.hcol[l.hcol][1],b);}
R.look=function(){
 var A=D.A[st.race],l=st.look,dr=st.race==="dragon";
 return '<div class="scr">'+stepHdr(3,"Your appearance",true)+'<div class="stage" id="stage">'+(window.S3D?'<div class="ld" id="ld">Loading model…</div><div class="zm"><button class="btn sm" data-act="zoom" data-v="out" aria-label="Zoom out">&minus;</button><button class="btn sm" data-act="zoom" data-v="in" aria-label="Zoom in">+</button></div>':avatarHtml())+'<div class="tag">'+RSING[st.race]+" · "+(st.sex==="m"?"Male":"Female")+'</div></div><div class="body">'
 +'<div class="seg" role="group" aria-label="Sex"><button class="btn'+(st.sex==="m"?" on":"")+'" data-act="sex" data-v="m">Male</button><button class="btn'+(st.sex==="f"?" on":"")+'" data-act="sex" data-v="f">Female</button></div>'
 +stepper("face",A.faces,l.face,"Face shape")+stepper("hair",A.hair,l.hair,dr?"Crest and scales":"Hairstyle")
 +swatches("skin",A.skin,l.skin,dr?"Belly and soft skin":"Skin tone")+swatches("eyes",A.eyes,l.eyes,"Eye color")+swatches("hcol",A.hcol,l.hcol,dr?"Scale color":"Hair color")
  +'</div>'+bar('<button class="btn sm" data-act="rand">Randomize</button><button class="btn pri" data-act="next">Continue</button>')+'</div>';};
R.name=function(){
 ensureDefaultName();
 return '<div class="scr">'+stepHdr(4,"Your name",true)+'<div class="body"><div class="detail"><h4>Name your character</h4><p>A name has been rolled for you. Keep it, roll another, or type your own.</p>'
 +'<div class="fld"><div class="lbl"><span>Name</span></div><div class="name"><input id="nm" maxlength="20" value="'+esc(st.name)+'" autocomplete="off" aria-label="Character name"><button class="btn sm" data-act="rename">Re-roll</button></div></div></div></div>'
 +bar('<button class="btn pri" data-act="next">Continue</button>')+'</div>';};
function summaryCard(){   /* WO-TECH-7c: stats are computed and saved silently, never shown */
 return '<div class="sum"><div class="pic" style="'+stageBg()+'">'+(st.portrait?'<img alt="Your character" src="'+st.portrait+'">':avatarHtml())+'</div><div class="inf"><h2>'+esc(st.name||"Nameless")+'</h2><div class="sub">'+(st.sex==="m"?"Male ":"Female ")+RSING[st.race]+" "+st.cls+' · Starts in '+esc(kingdomName(st.realm))+'</div></div></div>';}
R.begin=function(){
 return '<div class="scr">'+stepHdr(6,"Ready to begin",!st.fromContinue)+'<div class="body">'+summaryCard()
 +'<div class="stop"><b>This is where this build ends</b>Play comes next. Your character is saved.</div><div class="credit">Designed and created by SlimeTrail Productions</div></div>'
 +bar((st.fromContinue?'<button class="btn" data-act="menu">Menu</button>':'')+'<button class="btn pri" data-act="begin">Begin</button>')+'</div>';};
R.realm=function(){
 var ks=st.kingdoms,sel=st.realm,vw=st.view||sel||ks[0];
 return '<div class="scr">'+stepHdr(5,"Your starting kingdom",true)+'<div class="stage kstage" id="k3d"><div class="tag">'+(vw?esc(kingdomName(vw)):"")+'</div></div><div class="body">'
+'<p class="lede">'+st.count+' kingdoms hold this world. Pick the one you start in. Their rulers are for you to find out in play.'+(kingdomOf(st.race)?"":" Your people, the "+RNAME[st.race]+", rule no kingdom in this world, so you live inside one of these.")+'</p>'+(st.manaProvider==="seepfolk"?'<p class="cc-note">'+esc(seepNote())+'</p>':"")+'<div class="cnt" style="gap:12px">'
 +ks.map(function(r){return kcard(r,sel===r);}).join("")+'</div></div>'
 +bar('<button class="btn pri'+(sel?"":" dis")+'" data-act="next" '+(sel?"":"disabled")+'>Choose kingdom</button>')+'</div>';};
/* ---- flow ---- */
var ORDER=["race","cls","quiz","look","name","realm","begin"];   /* WO-TECH-10B (t2722u/t2724u): dedicated Name step after Appearance */
function show(name){
 if(name==="stats")name="realm";
 if(name==="menu")freeRotate();
 if(name==="name")ensureDefaultName();
 if(name==="realm")defaultRealm();
 if(window.Create&&Create.has(name)){st.screen=name;Create.render(name);return;}
 if(window.Create)Create.leave();
 st.screen=name;app.innerHTML=R[name]();var b=app.querySelector(".body");if(b)b.scrollTop=0;
 app.querySelectorAll(".fill").forEach(function(f){requestAnimationFrame(function(){requestAnimationFrame(function(){f.style.width=f.dataset.w+"%";});});});
 mount3d(name);}
function lookParams(){var A=D.A[st.race],l=st.look;return {race:st.race,sex:st.sex,face:l.face,hair:l.hair,skinHex:A.skin[l.skin][1],eyesHex:A.eyes[l.eyes][1],hcolHex:A.hcol[l.hcol][1]};}
function mount3d(name){var S=window.S3D;if(!S)return;
 if(name==="menu"){var m=$("#menu3d");if(m){S.attach(m,"menu");}return;}
 if(name==="look"){var g=$("#stage");if(!g)return;S.attach(g,"char");S.char.frame(st.frame||"body");S.char.setLook(lookParams()).then(function(){var l=$("#ld");if(l)l.remove();}).catch(function(e){var l=$("#ld");if(l)l.textContent="Model failed to load";console.warn(e);});return;}
 if(name==="realm"){var k=$("#k3d");var vw=st.view||st.realm||st.kingdoms[0];if(!k||!vw)return;S.attach(k,"kingdom");S.kingdom.set(vw);return;}
 S.detach();}
function grabPortrait(){var S=window.S3D;if(!S||!S.char.ready())return;try{st.portrait=S.snapshot();}catch(e){}}
window.addEventListener("s3d:ready",function(){if(st.screen==="menu")show("menu");else mount3d(st.screen);});
function next(){var i=ORDER.indexOf(st.screen);
 if(st.screen==="cls"&&!st.deck.length){st.deck=drawEight();st.ans=[];st.qi=0;st.perm=st.deck.map(function(){return shuffle([0,1,2,3]);});show("quiz");return;}
 if(st.screen==="cls"){st.qi=0;st.perm=st.perm.map(function(){return shuffle([0,1,2,3]);});show("quiz");return;}
 if(st.screen==="race"&&(!st.cls||!E.legal(st.race,st.cls)))st.cls=null;
 if(st.screen==="race"&&(!st.look||st.look.race!==st.race)){st.look=defaultLook(st.race);st.look.race=st.race;}
 if(st.screen==="look")ensureDefaultName();
 show(ORDER[i+1]);}
function back(){var s=st.screen;
 if(s==="race"){show("menu");return;}
 if(s==="quiz"){if(st.qi>0){st.qi--;show("quiz");}else show("cls");return;}
 if(s==="look"){st.qi=7;show("quiz");return;}
 show(ORDER[ORDER.indexOf(s)-1]);}
/* landscape by default once play starts (Jeremy 2026-12-12): lock on New Game / Continue; the intro and menu stay free to rotate.
   Installed PWA: lock works directly. Chrome tab: fullscreen first, then lock. Any failure shows a small rotate hint in portrait. */
function lockLand(){var de=document.documentElement,so=screen.orientation;try{
 if(!so||!so.lock){de.classList.add("need-rotate");return;}
 var appMode=matchMedia("(display-mode: standalone)").matches||matchMedia("(display-mode: fullscreen)").matches,p=Promise.resolve();
 if(!appMode&&!document.fullscreenElement&&de.requestFullscreen)p=de.requestFullscreen({navigationUI:"hide"}).catch(function(){});
 p.then(function(){return so.lock("landscape");}).then(function(){de.classList.remove("need-rotate");},function(){de.classList.add("need-rotate");});
}catch(e){de.classList.add("need-rotate");}}
function freeRotate(){var de=document.documentElement;de.classList.remove("need-rotate");try{if(screen.orientation&&screen.orientation.unlock)screen.orientation.unlock();}catch(e){}}
/* ---- Gryphon loading scene (t2716u): rolls W, R, ruling races, mana fields & procedural kingdom names on New Game ---- */
function showGryphonLoad(){
 var el=document.getElementById("gryphon-load");
 if(el)el.remove();
 el=document.createElement("div");
 el.id="gryphon-load";
 el.setAttribute("role","status");
 el.setAttribute("aria-live","polite");
 el.style.cssText="position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:radial-gradient(80% 70% at 50% 42%,#242932 0%,#101318 100%);color:#E6DEC8;font-family:inherit;text-align:center;padding:24px;transition:opacity .25s ease;";
 el.innerHTML='<style>@keyframes gryphFloat{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-6px) scale(1.02)}}@keyframes gryphBar{0%{transform:translateX(-100%)}100%{transform:translateX(220%)}}</style>'
 +'<svg width="112" height="84" viewBox="0 0 112 84" aria-hidden="true" style="animation:gryphFloat 1.1s ease-in-out infinite;filter:drop-shadow(0 6px 14px rgba(0,0,0,.55))">'
 +'<path d="M58 34c-8-14-24-24-44-26 10 9 16 17 18 25-11-3-20-2-26 2 11 4 21 5 30 3-4 6-6 13-4 20 7-4 14-6 21-5 6 1 11 4 15 9 2-7 1-14-2-20 12 2 24 0 36-8-10-2-19-1-27 3 8-9 17-16 28-21-16 1-30 7-41 18z" fill="#D5C49A"/>'
 +'<path d="M59 35c5-4 11-5 16-3 3 1 5 3 7 6-3 1-6 1-9 0-2 3-5 6-9 7-4 1-8 0-11-2 2-3 4-6 6-8z" fill="#F0E5C8"/>'
 +'<circle cx="71" cy="34" r="1.4" fill="#181C22"/></svg>'
 +'<div style="font-size:20px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#F0E5C8">Charting the Realms</div>'
 +'<div style="font-size:14px;color:#B5AC97">Rolling the kingdoms of this world…</div>'
 +'<div style="width:180px;height:4px;border-radius:2px;background:rgba(230,222,200,.16);overflow:hidden"><div style="width:45%;height:100%;background:#D5C49A;animation:gryphBar .95s ease-in-out infinite"></div></div>';
 document.body.appendChild(el);
 return el;}
function hideGryphonLoad(el){
 if(!el)return;
 el.style.opacity="0";
 setTimeout(function(){if(el.parentNode)el.remove();},260);}
function newGame(){
 if(loadingWorld)return;
 loadingWorld=true;
 st.seed=0;st.genVersion=GEN_VERSION;st.count=0;st.kingdoms=[];st.kingdomNames={};st.manaProvider=null;st.manaRightsKingdom=null;st.manaTradeState={};
 st.realm=null;st.realmAuto=false;st.race=null;st.cls=null;st.deck=[];st.ans=[];st.qi=0;st.perm=[];st.look=null;st.name="";st.nameRace=null;st.nameCustom=false;st.sex="m";st.fromContinue=false;st.portrait=null;st.view=null;
 var ov=showGryphonLoad();
 var beatMs=(window.__app&&typeof window.__app.loadBeatMs==="number")?window.__app.loadBeatMs:900;
 var wait=beatMs>0?new Promise(function(res){setTimeout(res,beatMs);}):Promise.resolve();
 return Promise.all([loadKnt(),wait]).then(function(){
  st.seed=makeWorldSeed();
  rollWorld();
  loadingWorld=false;
  hideGryphonLoad(ov);
  show("race");
 }).catch(function(){
  st.seed=makeWorldSeed();
  rollWorld();
  loadingWorld=false;
  hideGryphonLoad(ov);
  show("race");
 });}
/* WO-TECH-7 / WO-TECH-10B (t2642u, t2703u, t2716u): pure integer named streams from per-player W.
   R = 3 + (H(W, "realmCount") % 2); ruling races via Fisher-Yates on RACES with H(W, "rulingRace", i). */
function seepNote(){return "The Dwarfs rule no kingdom here, so "+kingdomName(st.manaRightsKingdom)+" alone trades the Seepfolk's magic stone, said to come from an underground kingdom.";}
function rollWorld(){
 st.genVersion=GEN_VERSION;
 st.count=3+(H(st.seed,"realmCount")%2);
 var p=RACES.slice();
 for(var i=0;i<st.count;i++){
  var j=i+(H(st.seed,"rulingRace",i)%(6-i));
  var tmp=p[i];p[i]=p[j];p[j]=tmp;}
 st.kingdoms=p.slice(0,st.count);
 seedMana();
 st.kingdomNames=KNT?rollKingdomNames(st.seed,st.kingdoms,KNT):{};}
/* Magic-stone provider (WO-DES-WORLD-1 v2, Jeremy t2646u, world-generation.md §4): Dwarfs when they rule a kingdom,
   otherwise Seepfolk with one sole-rights kingdom picked via H(W, "manaRightsKingdom") % R. */
function freshTrade(){return {stock:"full",pinched:{},playerBanned:false};}
function seedMana(){st.manaProvider=kingdomOf("dwarf")?"dwarf":"seepfolk";
 delete st.manaEnclaves;delete st.manaEnclaveState;
 if(st.manaProvider==="dwarf"){st.manaRightsKingdom="dwarf";st.manaTradeState={};return;}
 var ks=st.kingdoms;st.manaRightsKingdom=ks.length?ks[H(st.seed,"manaRightsKingdom")%ks.length]:null;
 st.manaTradeState=freshTrade();}
function save(){var S=stats();lsSet(SK,{v:1,genVersion:st.genVersion||GEN_VERSION,name:st.name,race:st.race,cls:st.cls,realm:st.realm,count:st.count,seed:st.seed,kingdoms:st.kingdoms,kingdomNames:st.kingdomNames,sex:st.sex,look:st.look,deck:st.deck,ans:st.ans,stats:S.map(function(s){return s.total;}),manaProvider:st.manaProvider,manaRightsKingdom:st.manaRightsKingdom,manaTradeState:st.manaTradeState});}
function load(){var s=lsGet(SK);if(!s)return false;st.name=s.name;st.nameRace=s.race||null;st.nameCustom=true;st.race=s.race;st.cls=s.cls;st.realm=s.realm;st.count=s.count;st.seed=s.seed;st.genVersion=typeof s.genVersion==="number"?s.genVersion:1;st.kingdoms=s.kingdoms;st.sex=s.sex;st.look=s.look;st.deck=s.deck;st.ans=s.ans;st.fromContinue=true;
 /* Migrates legacy 8a035016 / v5.4 / v5.6 saves cleanly: keeps saved kingdoms/count/seed/realm, reconstructs mana & kingdomNames when missing. */
 if(!Array.isArray(st.kingdoms))st.kingdoms=[];
 seedMana();
 if(st.manaProvider==="seepfolk"){
  if(typeof s.manaRightsKingdom==="string"&&st.kingdoms.indexOf(s.manaRightsKingdom)>=0)st.manaRightsKingdom=s.manaRightsKingdom;
  var t=s.manaTradeState;
  if(t&&typeof t==="object"&&!Array.isArray(t)&&typeof t.stock==="string"&&t.pinched&&typeof t.pinched==="object"&&!Array.isArray(t.pinched)&&typeof t.playerBanned==="boolean")
   st.manaTradeState={stock:t.stock,pinched:t.pinched,playerBanned:t.playerBanned};}
 var validKN=s.kingdomNames&&typeof s.kingdomNames==="object"&&!Array.isArray(s.kingdomNames)&&st.kingdoms.every(function(r){return typeof s.kingdomNames[r]==="string"&&s.kingdomNames[r].length>0;});
 if(validKN){st.kingdomNames={};st.kingdoms.forEach(function(r){st.kingdomNames[r]=s.kingdomNames[r];});}
 else if(KNT&&st.kingdoms.length){st.kingdomNames=rollKingdomNames(st.seed>>>0,st.kingdoms,KNT);}
 else{st.kingdomNames={};}
 return true;}
function dlg(title,text,btns){modal.hidden=false;modal.innerHTML='<div class="box" role="dialog" aria-modal="true"><h3>'+esc(title)+'</h3><p>'+esc(text)+'</p><div class="row">'+btns+'</div></div>';}
function openHist(r){var K=D.K[r],P=D.P&&D.P[r];if(!P)return;var kn=kingdomName(r),el=$("#hpanel");if(!el){el=document.createElement("div");el.id="hpanel";el.className="hpanel";document.body.appendChild(el);}
 el.hidden=false;el.innerHTML='<div class="plate" role="dialog" aria-modal="true" aria-label="History of '+esc(kn)+'"><div class="hh"><h3>'+esc(kn)+'</h3><button class="btn close" data-act="histclose">Close</button></div><div class="rg">Region type: '+esc(K.region.replace(/ \(.*\)$/,""))+'</div><div class="win" id="hwin">'+P.map(function(p){return "<p>"+esc(p)+"</p>";}).join("")+'</div><i class="more" id="hmore"></i></div>';
 var w=$("#hwin"),m=$("#hmore");w.scrollTop=0;function upd(){m.hidden=w.scrollTop+w.clientHeight>=w.scrollHeight-2;}w.addEventListener("scroll",upd,{passive:true});upd();st.hist=r;}
function closeHist(){var el=$("#hpanel");if(el){el.hidden=true;el.innerHTML="";}st.hist=null;}
function closeDlg(){modal.hidden=true;modal.innerHTML="";}
/* ---- update (service worker) ---- */
function setUpd(t){var e=$("#updst");if(e)e.textContent=t;}
function checkUpdate(){
 if(!("serviceWorker" in navigator)){setUpd("Updates need a browser with service workers.");return;}
 setUpd("Checking for a new version…");
 navigator.serviceWorker.getRegistration().then(function(reg){
  if(!reg){setUpd("Offline mode is not installed yet. Reload once while online.");return;}
  if(!navigator.onLine){setUpd("You are offline. Using the version on this phone (Build 3 · v"+APPVER+").");return;}
  var done=false;function apply(w){if(done)return;done=true;setUpd("New version found. Updating…");
   var rl=false;navigator.serviceWorker.addEventListener("controllerchange",function(){if(rl)return;rl=true;location.reload();});w.postMessage("skipWaiting");}
  function watch(w){if(w.state==="installed"){apply(w);}else w.addEventListener("statechange",function(){if(w.state==="installed")apply(w);});}
  reg.addEventListener("updatefound",function(){if(reg.installing)watch(reg.installing);});
  if(reg.waiting){apply(reg.waiting);return;}
  reg.update().then(function(){setTimeout(function(){if(done)return;if(reg.waiting)apply(reg.waiting);else if(reg.installing)watch(reg.installing);else setUpd("You have the latest version (Build 3 · v"+APPVER+").");},900);}).catch(function(){setUpd("Could not check. Try again when you are online.");});
 });}
/* ---- events ---- */
document.addEventListener("click",function(e){
 var t=e.target.closest("[data-act]");if(!t||t.disabled)return;var a=t.dataset.act,v=t.dataset.v;
 if(a==="new"||a==="confirmnew"||a==="cont")lockLand();
 if(a==="new"){if(hasSave())dlg("Start a new game?","This deletes your saved game.",'<button class="btn" data-act="closedlg">Cancel</button><button class="btn pri" data-act="confirmnew">Delete and start</button>');else newGame();}
 else if(a==="confirmnew"){closeDlg();try{localStorage.removeItem(SK);}catch(x){}newGame();}
 else if(a==="closedlg")closeDlg();
 else if(a==="cont"){if(load()){st.portrait=null;show("begin");}}
 else if(a==="settings")show("settings");
 else if(a==="menu")show("menu");
 else if(a==="credits")show("credits");
 else if(a==="update")checkUpdate();
 else if(a==="back")back();
 else if(a==="next"){if(st.screen==="look")grabPortrait();next();}
 else if(a==="hist"){openHist(v);}
  else if(a==="histclose"){closeHist();}
  else if(a==="realm"){st.realm=v;st.realmAuto=false;st.view=v;show("realm");}
 else if(a==="race"){st.race=v;if(st.cls&&!E.legal(st.race,st.cls))st.cls=null;show("race");}
 else if(a==="cls"){if(!E.legal(st.race,v))return;st.cls=v;show("cls");}
 else if(a==="ans"){var i=st.qi;st.ans[i]=+v;show("quiz");setTimeout(function(){if(st.screen!=="quiz"||st.qi!==i)return;if(i<7){st.qi++;show("quiz");}else{if(!st.look||st.look.race!==st.race){st.look=defaultLook(st.race);st.look.race=st.race;}show("look");}},260);}
 else if(a==="sex"){st.sex=v;st.frame="body";refreshLook();}
  else if(a==="zoom"){if(window.S3D)S3D.char.zoomBy(v==="in"?1.25:0.8);}
 else if(a==="stepf"){var f=t.dataset.f,n=D.A[st.race][f==="face"?"faces":"hair"].length;st.look[f]=(st.look[f]+ +t.dataset.d+n)%n;st.frame="face";refreshLook();}
 else if(a==="pick"){st.look[t.dataset.f]=+v;st.frame=(t.dataset.f==="skin"&&st.race!=="dragon")?"body":(t.dataset.f==="skin"?"body":"face");refreshLook();}
 else if(a==="rename"){st.name=nameFor(st.race);st.nameRace=st.race;st.nameCustom=false;var inp=$("#nm");if(inp)inp.value=st.name;}
 else if(a==="rand"){var l=defaultLook(st.race);l.face=rnd(10);l.hair=rnd(10);l.race=st.race;st.look=l;st.sex=Math.random()<.5?"m":"f";st.frame="body";refreshLook();}
 else if(a==="begin"){if(st.screen==="begin"&&!st.fromContinue)save();dlg("Play comes next","Your character is saved. Gameplay is not in this build yet.",'<button class="btn pri" data-act="closedlg">OK</button>');}
});
function refreshLook(){var y=app.querySelector(".body").scrollTop;show("look");app.querySelector(".body").scrollTop=y;}
document.addEventListener("input",function(e){if(e.target.id==="nm"){st.name=e.target.value.slice(0,20);st.nameCustom=true;}});
function paintVer(){var els=document.querySelectorAll(".appver");for(var i=0;i<els.length;i++)els[i].textContent=APPVER;}
try{fetch("version.json",{cache:"no-store"}).then(function(r){return r.ok?r.json():null;}).then(function(j){if(j&&j.version){APPVER=String(j.version);paintVer();}}).catch(function(){});}catch(e){}
/* ---- boot ---- */
loadKnt();
show("menu");
if("serviceWorker" in navigator){window.addEventListener("load",function(){navigator.serviceWorker.register("sw.js").catch(function(){});});}
window.__app={st:st,show:show,next:next,back:back,newGame:newGame,load:load,drawEight:drawEight,defaultLook:defaultLook,nameFor:nameFor,ensureDefaultName:ensureDefaultName,stats:stats,rollWorld:rollWorld,rollKingdomNames:rollKingdomNames,kingdomName:kingdomName,raceKingdomLabel:raceKingdomLabel,defaultRealm:defaultRealm,seepNote:seepNote,setKingdomNameTables:setKingdomNameTables,makeWorldSeed:makeWorldSeed,H:H,GEN_VERSION:GEN_VERSION,loadBeatMs:900,save:save,openHist:openHist,shuffle:shuffle,grabPortrait:grabPortrait,RNAME:RNAME,RSING:RSING,RACES:RACES,kingdomOf:kingdomOf};

})();
