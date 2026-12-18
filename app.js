(function(){
"use strict";
var D=window.DATA,E=window.Engine,Art=window.Art;
var RACES=["human","dwarf","tiefling","elf","dragon","orc"];
var RNAME={human:"Humans",dwarf:"Dwarfs",tiefling:"Tieflings",elf:"Elves",dragon:"Dragons",orc:"Orcs"};
var RSING={human:"Human",dwarf:"Dwarf",tiefling:"Tiefling",elf:"Elf",dragon:"Dragon",orc:"Orc"};
var $=function(s){return document.querySelector(s);};
var app=$("#app"),modal=$("#modal");
var SK="iicdiw.save",DK="iicdiw.deck";
var STEPS=["Race","Class","Questions","Appearance","Stats","Kingdom","Begin"];
var st={screen:"menu",seed:0,count:0,kingdoms:[],manaProvider:null,manaRightsKingdom:null,manaTradeState:{},realm:null,race:null,cls:null,deck:[],ans:[],qi:0,perm:[],look:null,name:"",sex:"m",fromContinue:false};
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
function lsGet(k){try{return JSON.parse(localStorage.getItem(k));}catch(e){return null;}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
function rnd(n){return Math.floor(Math.random()*n);}
function shuffle(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=rnd(i+1),t=a[i];a[i]=a[j];a[j]=t;}return a;}
function mul32(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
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
function lookNames(){var A=D.A[st.race];return {face:A.faces,hair:A.hair};}
function toast(t){var el=document.createElement("div");el.className="toast";el.textContent=t;document.body.appendChild(el);setTimeout(function(){el.remove();},2400);}
function stats(){return E.finalStats(D.Q,st.deck.map(function(q,i){return {q:q,a:st.ans[i]};}),st.race,st.cls);}
function stepHdr(n,title,back){
 var p="";for(var i=0;i<7;i++)p+='<i class="'+(i<=n?"on":"")+'"></i>';
 return '<div class="hdr">'+(back?'<button class="btn back" data-act="back" aria-label="Back">&#8592;</button>':'')+'<div class="ttl"><small>Step '+(n+1)+' of 7 · '+STEPS[n]+'</small><b>'+esc(title)+'</b></div></div><div class="prog">'+p+'</div>';}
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
 +'<div class="foot"><span id="updst" role="status"></span>SlimeTrail Productions · Build 3 · v<span class="appver">5.4</span> · <span style="white-space:nowrap">works offline</span></div></div></div></div>';};
R.credits=function(){return '<div class="scr">'+'<div class="hdr"><button class="btn back" data-act="menu" aria-label="Back">&#8592;</button><div class="ttl"><small>Menu</small><b>Credits</b></div></div><div class="body"><div class="detail"><h4>Credits</h4><p>Designed and created by SlimeTrail Productions.</p><p>3D scans, textures and skies: Poly Haven (CC0). Human base meshes, skins, eyes and hair: MakeHuman / MPFB system assets (CC0). Rendering: three.js (MIT). Fonts: Atkinson Hyperlegible and Cinzel (SIL OFL).</p></div></div></div>';};
R.settings=function(){return '<div class="scr">'+'<div class="hdr"><button class="btn back" data-act="menu" aria-label="Back">&#8592;</button><div class="ttl"><small>Menu</small><b>Settings</b></div></div><div class="body"><div class="detail"><h4>Settings</h4><p>Settings are a stub in this build. Sound, text size and controls arrive in a later build.</p><div class="note">PLACEHOLDER: no settings yet.</div></div><div class="credit">Designed and created by SlimeTrail Productions</div></div></div>';};
function kcard(r,sel){var b=Art.BANNER[r],K=D.K[r],sh=(b.t==="#FFFFFF"?";text-shadow:0 1px 0 #1A1A1A,0 0 3px #1A1A1A":"");
 return '<div class="card kcard'+(sel?" sel":"")+'"><div class="ban" style="background:'+b.c+';color:'+b.t+sh+'"><button class="bopen" data-act="hist" data-v="'+r+'" aria-label="Read the history of the Kingdom of the '+RNAME[r]+'">'+Art.shield(r)+'<div><h3>Kingdom of the '+RNAME[r]+'</h3><small>Region type: '+esc(K.region.replace(/ \(.*\)$/,""))+'</small><span class="hist"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2h5l1 1 1-1h5v11H9l-1 1-1-1H2z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 3v10" stroke="currentColor" stroke-width="1.4"/></svg>History</span></div></button></div><button class="txt" data-act="realm" data-v="'+r+'" style="all:unset;display:block;box-sizing:border-box;width:100%;padding:10px 12px 12px;background:var(--ui2);font-size:15px;line-height:20px;cursor:pointer;min-height:48px">'+esc(K.blurb)+'<span style="display:block;margin-top:8px;font-weight:700;color:var(--bone)">'+(sel?"Chosen":"Choose this kingdom")+'</span></button></div>';}
R._oldrealm=function(){
 var ks=st.kingdoms;
 return '<div class="scr">'+stepHdr(1,"Where do you start?",true)+'<div class="body"><p class="lede">'+st.count+' kingdoms hold this world. Any kingdom may be your starting realm. Their rulers are for you to find out in play.</p><div class="cnt" style="gap:12px">'
 +ks.map(function(r){return kcard(r,st.realm===r);}).join("")+'</div><div class="note">PLACEHOLDER: kingdom names. Which races rule is rolled here with a simple seed; the real world roll comes with world generation.</div></div>'
 +bar('<button class="btn pri'+(st.realm?"":" dis")+'" data-act="next" '+(st.realm?"":"disabled")+'>Choose realm</button>')+'</div>';};
function modChips(r){var m=E.RACE_MOD[r],h="";E.STATS.forEach(function(s,i){if(m[i])h+='<span class="chip '+(m[i]>0?"up":"dn")+'">'+s+" "+(m[i]>0?"+":"&minus;")+Math.abs(m[i])+"</span>";});
 return r==="human"?'<span class="chip">no changes</span>':r==="dragon"?'<span class="chip">profile pending</span>':h;}
R.race=function(){
 var sel=st.race,d="";
 if(sel){var K=D.K[sel];d='<div class="detail"><h4>'+RNAME[sel]+'</h4><p>'+esc(K.blurb)+'</p><p style="color:var(--bone2);font-size:14px">Whether they rule a kingdom is rolled when you pick your starting kingdom. Without one, they live mixed inside the ruling kingdoms.</p>'
  +(sel==="dragon"?'<div class="note">PLACEHOLDER: the Dragon stat profile is still open, so Dragons have no stat changes for now.</div>':"")+'</div>';}
 return '<div class="scr">'+stepHdr(0,"Choose your race",true)+'<div class="body"><div class="grid2">'
 +RACES.map(function(r){return '<button class="card rcard'+(sel===r?" sel":"")+'" data-act="race" data-v="'+r+'"><div class="top">'+Art.shield(r)+'</div><div class="nm">'+RNAME[r]+'</div><div class="kg">Kingdom rolled later</div><div class="mods">'+modChips(r)+'</div></button>';}).join("")
 +'</div>'+d+'</div>'+bar('<button class="btn pri'+(sel?"":" dis")+'" data-act="next" '+(sel?"":"disabled")+'>Continue</button>')+'</div>';};
R.cls=function(){
 var groups=["Warrior","Rogue","Archer","Mage"],h="";
 groups.forEach(function(g){var cs=E.CLASSES.filter(function(c){return c[0]===g;});
  if(g==="Mage"&&st.race==="dwarf"){h+='<div class="grp"><h4>Mage</h4><div class="detail" style="margin:0"><p style="margin:0">Dwarfs have no magic, so no Mage class is open to them.</p></div></div>';return;}
  h+='<div class="grp"><h4>'+g+'</h4><div class="cls">'+cs.map(function(c){return '<button class="card'+(st.cls===c[1]?" sel":"")+'" data-act="cls" data-v="'+c[1]+'"><b>'+c[1]+'</b></button>';}).join("")+'</div></div>';});
 return '<div class="scr">'+stepHdr(1,"Choose your class",true)+'<div class="body">'+h
 +(st.race==="dragon"?'<div class="note">PLACEHOLDER: whether a Dragon can be a Mage is still open. Mage classes are shown for Dragons for now.</div>':"")+'</div>'
 +bar('<button class="btn pri'+(st.cls?"":" dis")+'" data-act="next" '+(st.cls?"":"disabled")+'>Continue</button>')+'</div>';};
R.quiz=function(){
 var i=st.qi,q=D.Q[st.deck[i]],perm=st.perm[i],cur=st.ans[i];
 var L=["A","B","C","D"];
 return '<div class="scr">'+stepHdr(2,"Question "+(i+1)+" of 8",true)+'<div class="body"><div class="qwrap"><div class="stem"><small>Who are you?</small>'+esc(q.s)+'</div><div class="opts">'
 +perm.map(function(ai,k){return '<button class="opt'+(cur===ai?" sel":"")+'" data-act="ans" data-v="'+ai+'"><span>'+esc(q.a[ai].t)+'</span></button>';}).join("")
 +'</div></div></div>'+bar('<div style="flex:1;text-align:center;color:var(--bone2);font-size:14px;align-self:center">'+(cur===undefined||cur===null?"Pick one answer":"Tap another answer to change it")+'</div>')+'</div>';};
R.stats=function(){
 var S=stats(),tot=0,h="";
 S.forEach(function(s){tot+=s.total;h+='<div class="stat"><div class="nm"><b>'+E.STAT_NAMES[s.stat]+'</b></div><div class="track"><div class="fill'+(s.cls?" cls":"")+'" data-w="'+(s.total/16*100)+'"></div><span class="tick" style="left:'+(9/16*100)+'%"></span></div><div class="val">'+s.total+'</div>'
  +'<div class="why">from your answers '+s.fromAnswers+(s.race?' · race '+(s.race>0?"+":"&minus;")+Math.abs(s.race):"")+(s.cls?" · class +1":"")+'</div></div>';});
 return '<div class="scr">'+stepHdr(4,"Your starting stats",true)+'<div class="body"><p class="lede">Your eight answers, your race and your class set these seven stats. The mark on each bar is the average of 9.</p>'+h
 +'<div class="total"><span>All seven stats together</span><b>'+tot+'</b></div>'+(st.race==="dragon"?'<div class="note">PLACEHOLDER: the Dragon race adds no stat changes until its profile is decided.</div>':"")+'</div>'
 +bar('<button class="btn pri" data-act="next">Continue</button>')+'</div>';};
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
 +'<div class="fld"><div class="lbl"><span>Name</span></div><div class="name"><input id="nm" maxlength="20" value="'+esc(st.name)+'" autocomplete="off" aria-label="Character name"><button class="btn sm" data-act="rename">Suggest</button></div><div class="note">PLACEHOLDER: names come from a simple syllable list until the naming rules exist.</div></div>'
 +'</div>'+bar('<button class="btn sm" data-act="rand">Randomize</button><button class="btn pri" data-act="next">Continue</button>')+'</div>';};
function summaryCard(){var S=stats(),A=D.A[st.race];
 return '<div class="sum"><div class="pic" style="'+stageBg()+'">'+(st.portrait?'<img alt="Your character" src="'+st.portrait+'">':avatarHtml())+'</div><div class="inf"><h2>'+esc(st.name||"Nameless")+'</h2><div class="sub">'+(st.sex==="m"?"Male ":"Female ")+RSING[st.race]+" "+st.cls+' · Starts in the Kingdom of the '+RNAME[st.realm]+'</div><div class="mini">'
 +S.map(function(s){return '<div><b>'+s.total+'</b><small>'+s.stat+'</small></div>';}).join("")+'</div></div></div>';}
R.begin=function(){
 return '<div class="scr">'+stepHdr(6,"Ready to begin",!st.fromContinue)+(st.fromContinue?"":"")+'<div class="body">'+summaryCard()
 +'<div class="stop"><b>This is where this build ends</b>Play comes next. Your character is saved.</div><div class="credit">Designed and created by SlimeTrail Productions</div></div>'
 +bar((st.fromContinue?'<button class="btn" data-act="menu">Menu</button>':'')+'<button class="btn pri" data-act="begin">Begin</button>')+'</div>';};
R.realm=function(){
 var ks=st.kingdoms,sel=st.realm,vw=st.view||sel||ks[0];
 return '<div class="scr">'+stepHdr(5,"Your starting kingdom",true)+'<div class="stage kstage" id="k3d"><div class="tag">'+(vw?"Kingdom of the "+RNAME[vw]:"")+'</div></div><div class="body">'
+'<p class="lede">'+st.count+' kingdoms hold this world. Pick the one you start in. Their rulers are for you to find out in play.'+(kingdomOf(st.race)?"":" Your people, the "+RNAME[st.race]+", rule no kingdom in this world, so you live inside one of these.")+'</p>'+(st.manaProvider==="seepfolk"?'<p class="cc-note">'+seepNote()+'</p>':"")+'<div class="cnt" style="gap:12px">'
 +ks.map(function(r){return kcard(r,sel===r);}).join("")+'</div><div class="note">PLACEHOLDER: kingdom names. Which races rule is rolled here with a simple seed; the real world roll comes with world generation.</div></div>'
 +bar('<button class="btn pri'+(sel?"":" dis")+'" data-act="next" '+(sel?"":"disabled")+'>Choose kingdom</button>')+'</div>';};
/* ---- flow ---- */
var ORDER=["race","cls","quiz","look","stats","realm","begin"];
function show(name){if(name==="menu")freeRotate();if(window.Create&&Create.has(name)){st.screen=name;Create.render(name);return;}if(window.Create)Create.leave();st.screen=name;app.innerHTML=R[name]();var b=app.querySelector(".body");if(b)b.scrollTop=0;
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
 if(st.screen==="race"&&(!st.look||st.look.race!==st.race)){st.look=defaultLook(st.race);st.look.race=st.race;st.name=nameFor(st.race);}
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
 var app=matchMedia("(display-mode: standalone)").matches||matchMedia("(display-mode: fullscreen)").matches,p=Promise.resolve();
 if(!app&&!document.fullscreenElement&&de.requestFullscreen)p=de.requestFullscreen({navigationUI:"hide"}).catch(function(){});
 p.then(function(){return so.lock("landscape");}).then(function(){de.classList.remove("need-rotate");},function(){de.classList.add("need-rotate");});
}catch(e){de.classList.add("need-rotate");}}
function freeRotate(){var de=document.documentElement;de.classList.remove("need-rotate");try{if(screen.orientation&&screen.orientation.unlock)screen.orientation.unlock();}catch(e){}}
function newGame(){st.seed=(Math.random()*4294967296)>>>0;st.count=0;st.kingdoms=[];st.realm=null;st.race=null;st.cls=null;st.deck=[];st.ans=[];st.look=null;st.name="";st.sex="m";st.fromContinue=false;st.portrait=null;st.view=null;rollWorld();show("race");}
/* WO-TECH-7 (Jeremy t2642u, WO-DES-WORLD-1): the world seed alone decides how many kingdoms (3 or 4, 50/50) and which
   races rule them, drawn uniformly from all 6 races. The Dwarf kingdom is no longer forced. */
function seepNote(){return "The Dwarfs rule no kingdom here, so the Kingdom of the "+RNAME[st.manaRightsKingdom]+" alone trades the Seepfolk's magic stone, said to come from an underground kingdom.";}
function rollWorld(){var r=mul32(st.seed);
 st.count=r()<0.5?3:4;
 var pool=RACES.slice(),pick=[];
 while(pick.length<st.count){var k=Math.floor(r()*pool.length);pick.push(pool.splice(k,1)[0]);}
 st.kingdoms=RACES.filter(function(x){return pick.indexOf(x)>=0;});
 seedMana(r);}
/* Magic-stone provider (WO-DES-WORLD-1 v2, Jeremy t2646u): Dwarfs when they rule a kingdom, otherwise the Seepfolk.
   On a Seepfolk seed exactly one rolled ruling kingdom holds the sole trade rights, picked uniformly from st.kingdoms
   with the next draw of the world-seed PRNG r. v1 enclave fields (manaEnclaves, manaEnclaveState) are removed. */
function freshTrade(){return {stock:"full",pinched:{},playerBanned:false};}
function seedMana(r){st.manaProvider=kingdomOf("dwarf")?"dwarf":"seepfolk";
 delete st.manaEnclaves;delete st.manaEnclaveState;
 if(st.manaProvider==="dwarf"){st.manaRightsKingdom="dwarf";st.manaTradeState={};return;}
 if(!r){r=mul32(st.seed);r();for(var q=0;q<st.count;q++)r();}   /* load path: replay the roll's draws so the rights pick uses the same stream position */
 var ks=st.kingdoms;st.manaRightsKingdom=ks[Math.floor(r()*ks.length)];
 st.manaTradeState=freshTrade();}
function save(){var S=stats();lsSet(SK,{v:1,name:st.name,race:st.race,cls:st.cls,realm:st.realm,count:st.count,seed:st.seed,kingdoms:st.kingdoms,sex:st.sex,look:st.look,deck:st.deck,ans:st.ans,stats:S.map(function(s){return s.total;}),manaProvider:st.manaProvider,manaRightsKingdom:st.manaRightsKingdom,manaTradeState:st.manaTradeState});}
function load(){var s=lsGet(SK);if(!s)return false;st.name=s.name;st.race=s.race;st.cls=s.cls;st.realm=s.realm;st.count=s.count;st.seed=s.seed;st.kingdoms=s.kingdoms;st.sex=s.sex;st.look=s.look;st.deck=s.deck;st.ans=s.ans;st.fromContinue=true;
 /* WO-TECH-7b: migrates 8a035016 saves (no mana fields) and v1 dd2257ac saves (enclave fields). Saved kingdoms, count, seed and realm are kept as saved. */
 if(!Array.isArray(st.kingdoms))st.kingdoms=[];
 seedMana();
 if(st.manaProvider==="seepfolk"){
  if(typeof s.manaRightsKingdom==="string"&&st.kingdoms.indexOf(s.manaRightsKingdom)>=0)st.manaRightsKingdom=s.manaRightsKingdom;
  var t=s.manaTradeState;
  if(t&&typeof t==="object"&&!Array.isArray(t)&&typeof t.stock==="string"&&t.pinched&&typeof t.pinched==="object"&&!Array.isArray(t.pinched)&&typeof t.playerBanned==="boolean")
   st.manaTradeState={stock:t.stock,pinched:t.pinched,playerBanned:t.playerBanned};}
 return true;}
function dlg(title,text,btns){modal.hidden=false;modal.innerHTML='<div class="box" role="dialog" aria-modal="true"><h3>'+esc(title)+'</h3><p>'+esc(text)+'</p><div class="row">'+btns+'</div></div>';}
function openHist(r){var K=D.K[r],P=D.P&&D.P[r];if(!P)return;var el=$("#hpanel");if(!el){el=document.createElement("div");el.id="hpanel";el.className="hpanel";document.body.appendChild(el);}
 el.hidden=false;el.innerHTML='<div class="plate" role="dialog" aria-modal="true" aria-label="History of the Kingdom of the '+RNAME[r]+'"><div class="hh"><h3>'+RNAME[r]+'</h3><button class="btn close" data-act="histclose">Close</button></div><div class="rg">Region type: '+esc(K.region.replace(/ \(.*\)$/,""))+'</div><div class="win" id="hwin">'+P.map(function(p){return "<p>"+esc(p)+"</p>";}).join("")+'</div><i class="more" id="hmore"></i></div>';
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
  else if(a==="realm"){st.realm=v;st.view=v;show("realm");}
 else if(a==="race"){st.race=v;show("race");}
 else if(a==="cls"){st.cls=v;show("cls");}
 else if(a==="ans"){var i=st.qi;st.ans[i]=+v;show("quiz");setTimeout(function(){if(st.screen!=="quiz"||st.qi!==i)return;if(i<7){st.qi++;show("quiz");}else{if(!st.look||st.look.race!==st.race){st.look=defaultLook(st.race);st.look.race=st.race;st.name=nameFor(st.race);}show("look");}},260);}
 else if(a==="sex"){st.sex=v;st.frame="body";refreshLook();}
  else if(a==="zoom"){if(window.S3D)S3D.char.zoomBy(v==="in"?1.25:0.8);}
 else if(a==="stepf"){var f=t.dataset.f,n=D.A[st.race][f==="face"?"faces":"hair"].length;st.look[f]=(st.look[f]+ +t.dataset.d+n)%n;st.frame="face";refreshLook();}
 else if(a==="pick"){st.look[t.dataset.f]=+v;st.frame=(t.dataset.f==="skin"&&st.race!=="dragon")?"body":(t.dataset.f==="skin"?"body":"face");refreshLook();}
 else if(a==="rename"){st.name=nameFor(st.race);var inp=$("#nm");if(inp)inp.value=st.name;}
 else if(a==="rand"){var l=defaultLook(st.race);l.face=rnd(10);l.hair=rnd(10);l.race=st.race;st.look=l;st.sex=Math.random()<.5?"m":"f";st.frame="body";refreshLook();}
 else if(a==="begin"){if(st.screen==="begin"&&!st.fromContinue)save();dlg("Play comes next","Your character is saved. Gameplay is not in this build yet.",'<button class="btn pri" data-act="closedlg">OK</button>');}
});
function refreshLook(){var y=app.querySelector(".body").scrollTop;show("look");app.querySelector(".body").scrollTop=y;}
document.addEventListener("input",function(e){if(e.target.id==="nm")st.name=e.target.value.slice(0,20);});
/* WO-TECH-6c-ui: visible version. Shows "Build 3 · vX.Y" on the menu footer and in the Update status, so an update is visible.
   X.Y starts as 5.4 (the sw.js VERSION in this build), then follows version.json "version" (kept equal to sw.js VERSION). */
var APPVER="5.4";
function paintVer(){var els=document.querySelectorAll(".appver");for(var i=0;i<els.length;i++)els[i].textContent=APPVER;}
try{fetch("version.json",{cache:"no-store"}).then(function(r){return r.ok?r.json():null;}).then(function(j){if(j&&j.version){APPVER=String(j.version);paintVer();}}).catch(function(){});}catch(e){}
/* ---- boot ---- */
show("menu");
if("serviceWorker" in navigator){window.addEventListener("load",function(){navigator.serviceWorker.register("sw.js").catch(function(){});});}
window.__app={st:st,show:show,next:next,back:back,drawEight:drawEight,defaultLook:defaultLook,nameFor:nameFor,stats:stats,rollWorld:rollWorld,save:save,openHist:openHist,shuffle:shuffle,grabPortrait:grabPortrait,RNAME:RNAME,RSING:RSING,RACES:RACES,kingdomOf:kingdomOf};

})();
