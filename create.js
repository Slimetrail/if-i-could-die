/* Build 3 character creation UI (b3-chars): Baldur's Gate 3-style structure.
   Top step bar, left live summary, right choice panel with trait cards and tooltips, centred confirm.
   Portrait phones: both side panels are collapsible drawers and the camera re-centres the character in the free area. */
(function(){
"use strict";
var D=window.DATA,E=window.Engine,Art=window.Art;
var STEPS=[["race","Race"],["cls","Class"],["quiz","Questions"],["look","Appearance"],["stats","Stats"],["realm","Kingdom"]];
var HAS={race:1,cls:1,quiz:1,look:1,stats:1,realm:1,begin:1};
var SHORT={quiz:"Quiz",look:"Looks",realm:"Realm"};   /* portrait step bar: short labels so none are cut off */
var SPLIT={cls:1,quiz:1,stats:1,realm:1};   /* portrait: text-heavy steps put the panel on the left 60%, hero on the right 40% */
var A=function(){return window.__app;};
var st=function(){return A().st;};
var app=document.getElementById("app");
var ui={left:null,right:null,hl:{},cat:"face",tip:null,done:{},mounted:false,thumbs:{},qsel:null,wasWide:null};   /* wasWide: layout (wide()) the creator was last rendered in */
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
function wide(){return innerWidth>=820||(innerWidth>=560&&innerWidth/innerHeight>1.3);}   /* landscape 3-column layout on any wide phone (S24 Chrome tab is ~870x380) */
/* ---------- icons (in-house SVG) */
var IC={up:'<path d="M6 15l6-6 6 6"/>',down:'<path d="M6 9l6 6 6-6"/>',
 face:'<circle cx="12" cy="11" r="7"/><circle cx="9.5" cy="10" r="1"/><circle cx="14.5" cy="10" r="1"/><path d="M9 14q3 2 6 0"/>',
 hair:'<path d="M5 15q0-10 7-10t7 10"/><path d="M8 15q0-6 4-7 4 1 4 7"/><path d="M5 15v4M19 15v4"/>',
 beard:'<path d="M6 8q0 12 6 13 6-1 6-13"/><path d="M9 11q3 2 6 0"/>',
 eyes:'<path d="M2 12q10-9 20 0-10 9-20 0z"/><circle cx="12" cy="12" r="3"/>',
 skin:'<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M5 14l5-4 9 7"/>',
 body:'<circle cx="12" cy="5" r="2.5"/><path d="M8 21l1-8-3-4h12l-3 4 1 8"/>',
 scars:'<path d="M5 5l14 14M9 4l-2 3M13 8l-2 3M17 12l-2 3"/>',
 tattoo:'<path d="M12 3v18M6 8l6 4 6-4M6 16l6-4 6 4"/>',
 voice:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11q0 6 7 6t7-6M12 17v4"/>',
 horns:'<path d="M6 20q-3-9 2-15 0 7 4 9M18 20q3-9-2-15 0 7-4 9"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
 moon:'<path d="M15 3a9 9 0 1 0 6 13A7 7 0 0 1 15 3z"/>',
 menu:'<path d="M4 7h16M4 12h16M4 17h16"/>', close:'<path d="M6 6l12 12M18 6L6 18"/>',
 STR:'<path d="M4 14l4-4 3 3 6-6 3 3-9 9z"/>',DEX:'<path d="M4 20L20 4M14 4h6v6"/>',STA:'<path d="M3 12h4l2-5 4 10 2-5h6"/>',CON:'<path d="M12 3l8 3v6q0 6-8 9-8-3-8-9V6z"/>',
 WIS:'<path d="M2 12q10-9 20 0-10 9-20 0z"/><circle cx="12" cy="12" r="2"/>',INT:'<path d="M9 3h6l3 6-6 12L6 9z"/>',CHA:'<path d="M12 20s-8-5-8-11a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z"/>',
 kingdom:'<path d="M4 20V9l4 3 4-6 4 6 4-3v11z"/>',bow:'<path d="M7 3q11 9 0 18"/><path d="M7 3v18"/><path d="M3 12h16M16 9l3 3-3 3"/>',sword:'<path d="M14 4h6v6L9 21l-3-3zM5 15l4 4"/>',book:'<path d="M4 4h7v16H4zM13 4h7v16h-7z"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v1"/>'};
function ic(n,cls){return '<svg class="ic '+(cls||"")+'" viewBox="0 0 24 24" aria-hidden="true">'+(IC[n]||IC.info)+'</svg>';}
/* ---------- data helpers */
var RACEFACT={human:"Humans are the baseline: no stat changes.",dwarf:"Dwarfs always rule a kingdom. They have no magic.",tiefling:"Tieflings trade Strength and Constitution for Charisma.",elf:"Elves are quick and wise but less strong.",dragon:"Dragon stat changes are not decided yet.",orc:"Orcs are very strong and tough, less wise and clever."};
var STATTXT={STR:"Strength: raw power, lifting and striking.",DEX:"Dexterity: speed of hand and foot.",STA:"Stamina: how long you can keep going.",CON:"Constitution: toughness against wounds and illness.",WIS:"Wisdom: judgement and awareness.",INT:"Intelligence: learning and reasoning.",CHA:"Charisma: presence and persuasion."};
var GROUPTXT={Warrior:"Front-line fighters who win up close.",Rogue:"Quick, quiet and hard to pin down.",Archer:"Strike from range with bow or crossbow.",Mage:"Bend magic to your will."};
var CLASSTXT={Barbarian:"A furious fighter who hits hard.",Knight:"An armoured soldier sworn to hold the line.",Crook:"A thief and swindler with quick hands.",Scout:"A tireless runner who finds the way.",Military:"A drilled soldier with a bow.",Hunter:"A patient tracker of the wilds.",Nature:"Magic of growth, beasts and weather.",Illusion:"Magic that fools the eye and mind.",Necromancer:"Magic over death and what lies past it."};
var HAIRNAME={short01:"Close Crop",short02:"Field Crop",short03:"Pixie Cut",short04:"Swept Short",long01:"Long Loose",ponytail01:"High Tail",braid01:"Braided Crown",bob01:"Shoulder Bob",bob02:"Chin Bob",afro01:"Full Curls"};
var BEARDN=["Clean shaven","Short beard","Full beard","Long beard"];
var SCARN=["No scars","Cheek slash","Brow cut","Jaw scar","Across the nose"];
var TATN=["No markings","Brow band","Cheek lines","Chin marks","Face glyph"];
var VOICEN=[["Low and steady",0.75,0.92],["Warm",0.95,0.98],["Bright",1.2,1.05],["Rough rasp",0.6,0.88]];
var HORNN=["Ram curl","Swept back","Short hook"];
function cats(){var s=st(),r=s.race,m=s.sex==="m",dr=r==="dragon";var c=[["face","Face"]];
 if(!dr)c.push(["hair","Hair"]);if(m&&!dr&&r!=="elf")c.push(["beard","Beard"]);if(r==="tiefling"||dr)c.push(["horns","Horns"]);
 c.push(["eyes","Eyes"],["skin",dr?"Scale Color":"Skin Tone"],["body","Body Type"],["scars","Scars"],["tattoo",(r==="elf"||r==="tiefling"||dr)?"Runes":"Tattoos"],["voice","Voice"]);return c;}
function look(){var s=st();if(!s.look||s.look.race!==s.race){s.look=A().defaultLook(s.race);s.look.race=s.race;if(!s.name)s.name=A().nameFor(s.race);}var l=s.look;l.adj=l.adj||{jaw:0,nose:0,brow:0,cheek:0};
 ["beard","horns","scar","tattoo","runes","voice"].forEach(function(k){if(l[k]==null)l[k]=0;});if(l.build==null)l.build=0.5;if(l.height==null)l.height=0.5;return l;}
function params(){var s=st(),Ar=D.A[s.race],l=look();var p={race:s.race,sex:s.sex,cls:s.cls,skinHex:Ar.skin[l.skin][1],eyesHex:Ar.eyes[l.eyes][1],hcolHex:Ar.hcol[l.hcol][1]};
 ["face","hair","beard","horns","scar","tattoo","runes","build","height","adj"].forEach(function(k){p[k]=l[k];});if(s.sex!=="m")p.beard=0;return p;}
function quizDone(){var s=st();return s.deck&&s.deck.length===8&&s.ans&&s.ans.filter(function(x){return x!=null;}).length===8;}
function statRows(){var s=st();if(quizDone()&&s.cls)return A().stats();return null;}
/* ---------- 3D */
var S3=function(){return window.S3D;};
function mount3d(){var S=S3();if(!S)return;var host=document.getElementById("c3d");if(!host)return;S.attach(host,"char");refresh3d();}
var pend=null;
function refresh3d(){var S=S3();if(!S||!st().race)return;var p=params();var ld=document.getElementById("cld");
 pend=S.char.setLook(p).then(function(){if(ld)ld.hidden=true;insets();if(st().screen==="look")queueThumbs();}).catch(function(e){if(ld)ld.textContent="Model failed to load";console.warn(e);});}
function insets(){var S=S3();if(!S)return;var L=document.querySelector(".cc-left"),R=document.querySelector(".cc-right"),T=document.querySelector(".cc-top"),B=document.querySelector(".cc-foot");
 var TC=document.querySelector(".cc-tipcard"),t=Math.max(T?T.getBoundingClientRect().bottom:0,TC&&!wide()?TC.getBoundingClientRect().bottom:0),b=B?innerHeight-B.getBoundingClientRect().top:0,l=0,r=0;
 if(wide()){l=L&&!L.classList.contains("shut")?L.getBoundingClientRect().right:0;r=R&&!R.classList.contains("shut")?innerWidth-R.getBoundingClientRect().left:0;}
 else{/* portrait: choices sit in a bottom sheet, the appearance rail is a strip above it; the summary drawer overlays */
  var CU=document.getElementById("ccui");if(CU&&CU.classList.contains("split")&&R)l=R.getBoundingClientRect().right;
  else if(R&&!R.classList.contains("shut"))b=Math.max(b,innerHeight-R.getBoundingClientRect().top);
  if(L&&L.classList.contains("rail")&&!L.classList.contains("shut"))b=Math.max(b,innerHeight-L.getBoundingClientRect().top);}
 S.char.setInset({l:l,r:r,t:t,b:b+8});}
/* ---------- thumbnails rendered from the live character */
var tq=[],tbusy=false;
function queueThumbs(){var S=S3();if(!S||!S.char.ready())return;var c=ui.cat,o=S.char.options()||{},key=st().race+st().sex+JSON.stringify(params());tq=[];
 var add=function(kind,n){for(var i=0;i<n;i++)tq.push([kind,i,key]);};
 if(c==="hair")add("hair",o.hairs.length);else if(c==="beard")add("beard",4);else if(c==="face")add("face",10);else if(c==="horns")add("horns",3);
 if(!tbusy)pump();}
function pump(){var S=S3();if(!tq.length){tbusy=false;return;}tbusy=true;var j=tq.shift(),id="th-"+j[0]+"-"+j[1],k=j[2]+"|"+id;
 var img=document.getElementById(id);if(!img){pump();return;}
 if(ui.thumbs[k]){img.src=ui.thumbs[k];img.classList.add("on");setTimeout(pump,0);return;}
 var patch={};patch[j[0]]=j[1];var url=null;try{url=S.char.thumb(patch);}catch(e){console.warn(e);}
 if(url){ui.thumbs[k]=url;img.src=url;img.classList.add("on");}setTimeout(pump,30);}
/* ---------- tooltip card */
function tip(title,text,icon,anchor){closeTip();var el=document.createElement("div");el.className="cc-tip glass";el.setAttribute("role","dialog");
 el.innerHTML='<div class="th">'+ic(icon||"info")+'<b>'+esc(title)+'</b></div><p>'+esc(text)+'</p><button class="cc-btn sm" data-c="tipx">Close</button>';document.body.appendChild(el);
 var r=anchor.getBoundingClientRect(),w=Math.min(280,innerWidth-24);el.style.width=w+"px";var x=Math.min(innerWidth-w-12,Math.max(12,r.left+r.width/2-w/2));el.style.left=x+"px";
 var h=el.offsetHeight,y=r.top-h-8;if(y<70)y=r.bottom+8;el.style.top=Math.min(innerHeight-h-12,y)+"px";ui.tip=el;}
function closeTip(){if(ui.tip){ui.tip.remove();ui.tip=null;}}
function card(icon,title,sub,text,cls){return '<button class="cc-card '+(cls||"")+'" data-c="tip" data-t="'+esc(title)+'" data-x="'+esc(text)+'" data-i="'+icon+'">'+ic(icon)+'<span><b>'+esc(title)+'</b><small>'+esc(sub)+'</small></span></button>';}
/* ---------- panels */
function stepBar(cur){var s=st(),ci=STEPS.findIndex(function(x){return x[0]===cur;});
 return '<nav class="cc-steps glass" aria-label="Creation steps">'+STEPS.map(function(x,i){var done=ui.done[x[0]]&&i!==ci,can=done||i<ci;return '<button class="cc-step'+(i===ci?" cur":"")+(done?" done":"")+'" data-c="goto" data-v="'+x[0]+'"'+(can?"":" disabled")+' aria-current="'+(i===ci?"step":"false")+'"><i>'+(i+1)+'</i><span class="lg">'+x[1]+'</span><span class="sh" aria-hidden="true">'+(SHORT[x[0]]||x[1])+'</span></button>';}).join("")+'</nav>';}
function summary(){var s=st(),rows=statRows(),hide=s.screen==="quiz",nost=s.screen==="cls",   /* WO-TECH-1: no abilities block while picking a class */
 m=s.race?E.RACE_MOD[s.race]:[0,0,0,0,0,0,0],c=s.cls?E.CLASSES.filter(function(x){return x[1]===s.cls;})[0]:null;
 var grid=E.STATS.map(function(k,i){var v;if(hide)v="?";else if(rows)v=rows[i].total;else{var d=m[i]+(c&&c[2]===k?1:0);v=d?(d>0?"+"+d:"\u2212"+Math.abs(d)):"\u2013";}
  return '<button class="cc-ab" data-c="tip" data-t="'+E.STAT_NAMES[k]+'" data-x="'+esc(STATTXT[k])+'" data-i="'+k+'"><small>'+k+'</small><b>'+v+'</b></button>';}).join("");
 return '<div class="cc-sum"><div class="cc-crest">'+(s.race&&Art&&Art.shield?Art.shield(s.race):"")+'</div><h2>'+esc(s.name||"Unnamed")+'</h2>'
 +'<dl><dt>Race</dt><dd>'+(s.race?A().RSING[s.race]+" \u00b7 "+(s.sex==="m"?"Male":"Female"):"Not chosen")+'</dd><dt>Class</dt><dd>'+(s.cls?esc(s.cls):"Not chosen")+'</dd>'
 +'<dt>Kingdom</dt><dd>'+(s.realm?"Kingdom of the "+A().RNAME[s.realm]:"Not chosen")+'</dd></dl>'+(nost?'':'<h3>Abilities</h3><div class="cc-grid">'+grid+'</div>'
 +(hide?'<p class="cc-note">Scores stay hidden until you finish the questions.</p>':(!rows?'<p class="cc-note">Your answers set the base scores.</p>':'')))+'</div>';}
function optList(items,sel,act){return '<div class="cc-opts" role="listbox">'+items.map(function(it){return '<button role="option" class="cc-opt'+(it[0]===sel?" sel":"")+(it[3]?" off":"")+'" data-c="'+act+'" data-v="'+esc(it[0])+'"'+(it[3]?" disabled":"")+' aria-selected="'+(it[0]===sel)+'">'+(it[2]||"")+'<span>'+esc(it[1])+'</span></button>';}).join("")+'</div>';}
function rightRace(){var s=st(),sel=s.race||"human";if(!s.race){s.race=sel;}var K=D.K[sel],m=E.RACE_MOD[sel],cards="";
 E.STATS.forEach(function(k,i){if(m[i])cards+=card(k,E.STAT_NAMES[k]+" "+(m[i]>0?"+":"\u2212")+Math.abs(m[i]),"Race bonus","Your race "+(m[i]>0?"adds ":"takes ")+Math.abs(m[i])+" "+(m[i]>0?"to ":"from ")+E.STAT_NAMES[k]+".",m[i]>0?"up":"dn");});
 if(!cards)cards=card("info","No stat changes",sel==="dragon"?"Profile pending":"Balanced",RACEFACT[sel]);
 cards+=card("kingdom",sel==="dwarf"?"Always a kingdom":"Kingdom rolled","Homeland",sel==="dwarf"?"Dwarfs always rule a kingdom.":"Whether they rule a kingdom is rolled at the kingdom step.");
 if(sel==="dwarf")cards+=card("book","No magic","Restriction","Dwarfs have no magic, so no Mage class is open to them.");
 return '<h3 class="cc-h">Choose your race</h3><div class="cc-igrid" role="listbox" aria-label="Race">'+A().RACES.map(function(r){return '<button class="cc-ig'+(r===sel?" sel":"")+'" data-c="race" data-v="'+r+'" role="option" aria-selected="'+(r===sel)+'"><span class="cc-sh">'+(Art&&Art.shield?Art.shield(r):"")+'</span><span>'+A().RNAME[r]+'</span></button>';}).join("")+'</div>'
 +'<div class="cc-seg" role="group" aria-label="Body"><button class="cc-btn sm'+(s.sex==="m"?" on":"")+'" data-c="sex" data-v="m">Male</button><button class="cc-btn sm'+(s.sex==="f"?" on":"")+'" data-c="sex" data-v="f">Female</button></div>'
 +'<div class="cc-desc"><h4>'+A().RNAME[sel]+'</h4><p>'+esc(K.blurb)+'</p></div><div class="cc-cards">'+cards+'</div>';}
function rightClass(){var s=st(),h='<h3 class="cc-h">Choose your class</h3>',sel=s.cls;
 ["Warrior","Rogue","Archer","Mage"].forEach(function(g){var cs=E.CLASSES.filter(function(c){return c[0]===g;}),dis=g==="Mage"&&s.race==="dwarf";
  h+='<div class="cc-grp"><h4>'+ic(g==="Mage"?"book":g==="Archer"?"bow":g==="Rogue"?"eyes":"sword")+g+'</h4>'+optList(cs.map(function(c){return [c[1],c[1],"",dis];}),sel,"cls")+(dis?'<p class="cc-note">Dwarfs have no magic.</p>':"")+'</div>';});
 if(sel){var c=E.CLASSES.filter(function(x){return x[1]===sel;})[0];h+='<div class="cc-desc"><h4>'+esc(sel)+'</h4><p>'+esc(CLASSTXT[sel]+" "+GROUPTXT[c[0]])+'</p></div><div class="cc-cards">'+card(c[0]==="Mage"?"book":c[0]==="Archer"?"bow":c[0]==="Rogue"?"eyes":"sword",c[0],"Class group",GROUPTXT[c[0]])+'</div>';}
 return h;}
function rightBegin(){var s=st(),A0=A(),S=A0.stats(),c=s.cls?E.CLASSES.filter(function(x){return x[1]===s.cls;})[0]:null;
 return '<h3 class="cc-h">Ready to begin</h3><div class="cc-ready"><b class="nm">'+esc(s.name||"Nameless")+'</b>'
 +'<div class="rows"><span>Race</span><b>'+(s.sex==="m"?"Male ":"Female ")+esc((A0.RSING||{})[s.race]||s.race)+'</b><span>Class</span><b>'+esc(s.cls||"")+(c?' <small>('+c[0]+')</small>':'')+'</b><span>Kingdom</span><b>'+(s.realm?esc("Kingdom of the "+A0.RNAME[s.realm]):"Not chosen")+'</b></div>'
 +'<div class="cc-statbox">'+S.map(function(x){return '<div><b>'+x.total+'</b><small>'+esc(x.stat)+'</small></div>';}).join("")+'</div>'
 +'<p class="cc-note">This is where this build ends. Play comes next; your character is saved.</p><small class="cred">Designed and created by SlimeTrail Productions</small></div>';}
function rightQuiz(){var s=st(),i=s.qi,q=D.Q[s.deck[i]],perm=s.perm[i],cur=s.ans[i];
 return '<h3 class="cc-h">Question '+(i+1)+' of 8</h3><div class="cc-qprog">'+s.deck.map(function(_,k){return '<i class="'+(s.ans[k]!=null?"a":"")+(k===i?" c":"")+'"></i>';}).join("")+'</div>'
 +'<div class="cc-desc stem"><small>Who are you?</small><p>'+esc(q.s)+'</p></div>'+optList(perm.map(function(ai){return [String(ai),q.a[ai].t];}),cur==null?null:String(cur),"ans");}
function slider(field,label,val,min,max){return '<label class="cc-sl"><span>'+label+'</span><input type="range" min="'+min+'" max="'+max+'" step="0.05" value="'+val+'" data-cs="'+field+'" aria-label="'+label+'"></label>';}
function arrows(field,label,name,i,n){return '<div class="cc-arr"><span class="lbl">'+label+'</span><div class="row"><button class="cc-btn sm" data-c="arr" data-f="'+field+'" data-d="-1" aria-label="Previous '+label+'">\u2039</button><b>'+esc(name)+'<small>'+(i+1)+' / '+n+'</small></b><button class="cc-btn sm" data-c="arr" data-f="'+field+'" data-d="1" aria-label="Next '+label+'">\u203a</button></div></div>';}
function thumbs(kind,names,cur){return '<div class="cc-thumbs">'+names.map(function(n,i){return '<button class="cc-th'+(i===cur?" sel":"")+'" data-c="pick" data-f="'+kind+'" data-v="'+i+'"><img id="th-'+kind+'-'+i+'" alt=""><span>'+esc(n)+'</span></button>';}).join("")+'</div>';}
function swatches(field,arr,cur){return '<div class="cc-sws">'+arr.map(function(c,i){return '<button class="cc-sw'+(i===cur?" sel":"")+'" data-c="pick" data-f="'+field+'" data-v="'+i+'" aria-label="'+esc(c[0])+'"><span style="background:'+c[1]+'"></span></button>';}).join("")+'</div><p class="cc-cap">'+esc(arr[cur][0])+'</p>';}
function hairNames(){var S=S3(),o=S&&S.char.options();return (o&&o.hairs.length?o.hairs:["Hair_short02"]).map(function(k){var b=k.replace("Hair_","");return HAIRNAME[b]||b;});}
function rightLook(){var s=st(),l=look(),Ar=D.A[s.race],dr=s.race==="dragon",c=ui.cat,h="",S0=S3(),hero=!!(S0&&S0.char.isHero&&S0.char.isHero());
 var title=cats().filter(function(x){return x[0]===c;})[0];title=title?title[1]:"Face";
 /* the new heroes are single baked meshes: shape and style controls are hidden until the rigged versions land; colours work through region masks */
 var NOTE=function(t){return '<p class="cc-note">'+t+'</p>';};
 if(hero&&c==="face")h+=NOTE("Face shape and sculpt sliders arrive with the rigged hero. Skin, hair and eye colours already work.");
 else if(hero&&c==="hair")h+=NOTE("Hair styles arrive with the rigged hero. Hair colour works now.")+'<span class="lbl">Color</span>'+swatches("hcol",Ar.hcol,l.hcol);
 else if(hero&&c==="beard")h+=NOTE("Beard styles arrive with the rigged hero. Beard colour follows hair colour.")+'<span class="lbl">Color</span>'+swatches("hcol",Ar.hcol,l.hcol);
 else if(hero&&c==="horns")h+=NOTE("Horn styles arrive with the rigged hero.");
 else
 if(c==="face"){var fn=Ar.faces;h+=arrows("face","Face shape",fn[l.face],l.face,fn.length)+thumbs("face",fn,l.face)+slider("adj.jaw","Jaw width",l.adj.jaw,-0.6,1)+slider("adj.nose",dr?"Snout length":"Nose length",l.adj.nose,-0.6,1)+slider("adj.brow","Brow ridge",l.adj.brow,-0.6,1)+(dr?"":slider("adj.cheek","Cheekbones",l.adj.cheek,-0.6,1));}
 else if(c==="hair"){var hn=hairNames();h+=arrows("hair","Style",hn[l.hair%hn.length],l.hair%hn.length,hn.length)+thumbs("hair",hn,l.hair%hn.length)+'<span class="lbl">Color</span>'+swatches("hcol",Ar.hcol,l.hcol);}
 else if(c==="beard"){h+=arrows("beard","Beard",BEARDN[l.beard],l.beard,4)+thumbs("beard",BEARDN,l.beard)+'<span class="lbl">Color</span>'+swatches("hcol",Ar.hcol,l.hcol);}
 else if(c==="horns"){h+=arrows("horns","Horns",HORNN[l.horns],l.horns,3)+thumbs("horns",HORNN,l.horns);}
 else if(c==="eyes"){h+='<span class="lbl">Eye color</span>'+swatches("eyes",Ar.eyes,l.eyes);}
 else if(c==="skin"){h+='<span class="lbl">'+(dr?"Scale color":"Skin tone")+'</span>'+swatches(dr?"hcol":"skin",dr?Ar.hcol:Ar.skin,dr?l.hcol:l.skin)+(dr?'<span class="lbl">Belly</span>'+swatches("skin",Ar.skin,l.skin):"");}
 else if(c==="body"){h+=slider("build","Build",l.build,0,1)+slider("height","Height",l.height,0,1)+'<div class="cc-seg"><button class="cc-btn sm'+(s.sex==="m"?" on":"")+'" data-c="sex" data-v="m">Male</button><button class="cc-btn sm'+(s.sex==="f"?" on":"")+'" data-c="sex" data-v="f">Female</button></div>';}
 else if(c==="scars"){h+=arrows("scar","Scar",SCARN[l.scar],l.scar,5)+optList(SCARN.map(function(n,i){return [String(i),n];}),String(l.scar),"pickscar");}
 else if(c==="tattoo"){h+=arrows("tattoo","Pattern",TATN[l.tattoo],l.tattoo,5)+optList(TATN.map(function(n,i){return [String(i),n];}),String(l.tattoo),"picktat")
   +'<div class="cc-seg"><button class="cc-btn sm'+(!l.runes?" on":"")+'" data-c="runes" data-v="0">Ink</button><button class="cc-btn sm'+(l.runes?" on":"")+'" data-c="runes" data-v="1">Glowing runes</button></div>';}
 else if(c==="voice"){h+=arrows("voice","Voice",VOICEN[l.voice][0],l.voice,4)+'<button class="cc-btn wide" data-c="hear">'+ic("voice")+'Hear this voice</button><p class="cc-note">Uses your phone\u2019s built-in voice.</p>';}
 return '<h3 class="cc-h">'+esc(title)+'</h3>'+h;}
function leftLook(){var c=ui.cat;return '<div class="cc-cats" role="tablist">'+cats().map(function(x){return '<button role="tab" class="cc-cat'+(x[0]===c?" sel":"")+'" data-c="cat" data-v="'+x[0]+'" aria-selected="'+(x[0]===c)+'">'+ic(x[0]==="skin"?"skin":x[0])+'<span>'+x[1]+'</span></button>';}).join("")+'</div>';}
function rightStats(){var s=st(),S=A().stats(),tot=0,h="";
 S.forEach(function(x){tot+=x.total;h+='<div class="cc-stat"><div class="nm">'+ic(x.stat)+'<b>'+E.STAT_NAMES[x.stat]+'</b><em>'+x.total+'</em></div><div class="tr"><div class="fl" style="width:'+(x.total/16*100)+'%"></div><i style="left:'+(9/16*100)+'%"></i></div><small>Answers '+x.fromAnswers+(x.race?" \u00b7 race "+(x.race>0?"+":"\u2212")+Math.abs(x.race):"")+(x.cls?" \u00b7 class +1":"")+'</small></div>';});
 return '<h3 class="cc-h">Your starting stats</h3><label class="cc-name"><span>Name</span><input id="ccname" maxlength="20" value="'+esc(s.name||"")+'" autocomplete="off"><button class="cc-btn sm" data-c="rename">Suggest</button></label>'+h+'<div class="cc-tot"><span>All seven together</span><b>'+tot+'</b></div><p class="cc-note">The mark on each bar is the average of 9.</p>';}
function rightRealm(){var s=st(),ks=s.kingdoms,sel=s.realm,vw=sel||ks[0],K=D.K[vw];
 return '<h3 class="cc-h">Your starting kingdom</h3><div class="cc-seg"><button class="cc-btn sm'+(s.count===3?" on":"")+'" data-c="count" data-v="3">3 kingdoms</button><button class="cc-btn sm'+(s.count===4?" on":"")+'" data-c="count" data-v="4">4 kingdoms</button></div>'
 +optList(ks.map(function(r){return [r,"Kingdom of the "+A().RNAME[r],'<span class="cc-sh">'+(Art&&Art.shield?Art.shield(r):"")+'</span>'];}),sel,"realm")
 +'<div class="cc-desc"><h4>Kingdom of the '+A().RNAME[vw]+'</h4><p>'+esc(K.blurb)+'</p>'+(A().kingdomOf(s.race)?"":'<p class="cc-note">The '+A().RNAME[s.race]+' rule no kingdom here, so you live inside one of these.</p>')+'</div>'
 +'<div class="cc-cards">'+card("kingdom","Region","Land",K.region.replace(/ \(.*\)$/,""))+'<button class="cc-card" data-c="hist" data-v="'+vw+'">'+ic("book")+'<span><b>History</b><small>Read the full history</small></span></button></div>';}
/* ---------- render */
function render(name){var s=st();closeTip();if(name==="race"&&!s.race){s.race="human";}
 var leftHtml=name==="look"?leftLook():summary(),rightHtml={race:rightRace,cls:rightClass,quiz:rightQuiz,look:rightLook,stats:rightStats,realm:rightRealm,begin:rightBegin}[name]();
 var ok=name==="race"?!!s.race:name==="cls"?!!s.cls:name==="quiz"?s.ans[s.qi]!=null:name==="realm"?!!s.realm:true;
 var lbl=name==="quiz"?(s.qi<7?"Next question":"Finish questions"):name==="realm"?"Choose kingdom":"Confirm";
 var ws=wide(),lsh=ui.left==null?(!ws&&name!=="look"):ui.left,rsh=ui.right==null?false:ui.right;if(!ws&&name==="look")lsh=false;
 ui.wasWide=ws;
 if(!ui.mounted||!document.getElementById("c3d")){app.innerHTML='<div class="cc" id="cc"><div class="cc-3d" id="c3d"><div class="cc-ld" id="cld">Loading character\u2026</div></div><div class="cc-ui" id="ccui"></div></div>';ui.mounted=true;mount3d();}
 var S=S3(),night=S&&S.char.time&&S.char.time()==="night";
 var CU=document.getElementById("ccui");var split=!ws&&SPLIT[name];CU.className="cc-ui st-"+name+(split?" split":"")+(name==="look"?" is-look":"")+(rsh&&!ws?" pt-shut":"");CU.innerHTML='<header class="cc-top">'+stepBar(name)+'</header>'
 +'<aside class="cc-left glass'+(lsh?" shut":"")+(name==="look"?" rail":"")+'" aria-label="'+(name==="look"?"Appearance categories":"Character summary")+'">'+leftHtml+'</aside>'
 +(!ws?'<button class="cc-tab l'+(lsh?"":" open")+'" data-c="tl" aria-label="'+(lsh?"Show":"Hide")+' left panel">'+ic(lsh?(name==="look"?"face":"menu"):"close")+'</button>':"")
 +'<aside class="cc-right glass'+(rsh?" shut":"")+'" aria-label="Choices"><div class="cc-scroll">'+rightHtml+'</div></aside>'
 +(!ws&&!split?'<button class="cc-tab r'+(rsh?"":" open")+'" data-c="tr" aria-label="'+(rsh?"Show":"Hide")+' choices">'+ic(rsh?"up":"down")+'</button>':"")
 +(name==="race"&&s.race&&false?'<aside class="cc-tipcard glass" aria-live="polite"><div class="th">'+'<span class="cc-sh">'+(Art&&Art.shield?Art.shield(s.race):"")+'</span><div><b>'+A().RNAME[s.race]+'</b><small>'+(s.sex==="m"?"Male":"Female")+' \u00b7 Race</small></div></div><p>'+esc(D.K[s.race].blurb)+'</p></aside>':"")
 
 +(name==="begin"?'<footer class="cc-foot"><button class="cc-btn" data-act="menu">Menu</button><button class="cc-btn pri" data-act="begin">Begin</button><span class="cc-sp"></span></footer>':'<footer class="cc-foot"><button class="cc-btn" data-c="back">Back</button><button class="cc-btn pri'+(ok?"":" dis")+'" data-c="ok"'+(ok?"":" disabled")+'>'+lbl+'</button>'+(name==="look"?'<button class="cc-btn" data-c="rand">Randomize</button>':'<span class="cc-sp"></span>')+'</footer>');
 refresh3d();requestAnimationFrame(insets);if(name==="race"){raceEdge();requestAnimationFrame(raceEdge);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(raceEdge);}
 var S2=S3();if(S2)S2.char.frame(name==="look"&&(ui.cat==="face"||ui.cat==="hair"||ui.cat==="beard"||ui.cat==="eyes"||ui.cat==="scars"||ui.cat==="tattoo"||ui.cat==="horns")?"face":"body");}
/* WO-TECH-6c-ui: Step 1 race panel. At scrollTop 0 the panel's bottom edge could fall inside the race heading
   (e.g. "HUMANS") or inside the first line under it, leaving a sliced heading or sliced letter tops peeking at the edge.
   If a heading or the first line of the description crosses the bottom edge, end the scroll area just above that element,
   in the gap before it, so nothing is half-sliced at the edge. The rest is reached by scrolling as before. */
function raceEdge(){var sc=document.querySelector(".cc-ui.st-race .cc-right .cc-scroll");if(!sc)return;
 sc.style.maxHeight="";sc.style.flex="";if(sc.scrollTop>0)return;
 var sr=sc.getBoundingClientRect(),top=sr.top+sc.clientTop,edge=top+sc.clientHeight,cut=null,keep=[],i,j;
 function lines(el){var g=document.createRange();g.selectNodeContents(el);var rs=[].slice.call(g.getClientRects()).filter(function(x){return x.width>0&&x.height>0;});
  if(!rs.length)return [el.getBoundingClientRect()];
  /* merge rects on the same line */var out=[];rs.forEach(function(x){var m=out.filter(function(o){return Math.abs(o.top-x.top)<3;})[0];
   if(m){m.top=Math.min(m.top,x.top);m.bottom=Math.max(m.bottom,x.bottom);}else out.push({top:x.top,bottom:x.bottom});});return out;}
 var heads=[].slice.call(sc.querySelectorAll("h3,h4")).map(function(h){return h.getBoundingClientRect();});
 var pieces=[];heads.forEach(function(r){pieces.push({top:r.top,bottom:r.bottom});});
 [].slice.call(sc.querySelectorAll(".cc-desc p")).forEach(function(p){lines(p).forEach(function(r){pieces.push(r);});});
 for(i=0;i<pieces.length;i++){var r=pieces[i];
  if(r.top<edge-0.5&&r.bottom>edge+0.5){var c=r.top-4;if(cut==null||c<cut)cut=c;}}
 if(cut==null)return;
 /* never leave a heading half-sliced: if the cut would fall inside a heading, cut above that heading */
 for(i=0;i<heads.length;i++){var h=heads[i];if(h.top-4<cut+0.5&&h.bottom>cut+0.5&&h.top<edge)cut=Math.min(cut,h.top-4);}
 if(cut-top>80){sc.style.flex="0 1 auto";sc.style.maxHeight=Math.floor(cut-top)+"px";}}
function rerender(){var r=document.querySelector(".cc-right .cc-scroll"),y=r?r.scrollTop:0;render(st().screen);r=document.querySelector(".cc-right .cc-scroll");if(r)r.scrollTop=y;}
/* WO-TECH-3: an answer tap plays that answer’s QR01..QR21 reaction on the hero (table in quizreact.js). Nothing here advances the quiz: the Next button is the only way on,
   so the 1.5-2.8 s clip is never cut by an auto-advance, and the hero stays mounted when the question changes, so the clip finishes. Never throws into the flow. */
function quizReact(ai,already){try{var S=S3(),QR=window.QuizReact,s=st();if(!S||!S.char||!S.char.react||!QR)return;var q=D.Q[s.deck[s.qi]],clip=q&&QR.clipFor(q.id,ai);if(clip)S.char.react({key:QR.keyOf(q.id,ai),clip:clip,selected:!!already});}catch(e){}}
function leave(){closeTip();ui.mounted=false;ui.wasWide=null;try{var S=S3();if(S&&S.char&&S.char.reactCancel)S.char.reactCancel({immediate:true});}catch(e){}}
/* ---------- flow */
function go(name){var s=st();A().show(name);}
function confirm(){var s=st(),n=s.screen;ui.done[n]=1;
 if(n==="race"){if(!s.cls||!E.legal(s.race,s.cls))s.cls=null;look();go("cls");}
 else if(n==="cls"){if(!s.deck.length){s.deck=A().drawEight();s.ans=[];s.qi=0;s.perm=s.deck.map(function(){return A().shuffle([0,1,2,3]);});}else s.qi=0;go("quiz");}
 else if(n==="quiz"){if(s.qi<7){s.qi++;rerender();}else{ui.done.quiz=1;look();go("look");}}
 else if(n==="look"){go("stats");}
 else if(n==="stats"){go("realm");}
 else if(n==="realm"){A().grabPortrait();go("begin");}}
function back(){var s=st(),n=s.screen;if(n==="race")go("menu");else if(n==="cls")go("race");else if(n==="quiz"){if(s.qi>0){s.qi--;rerender();}else go("cls");}else if(n==="look"){s.qi=7;go("quiz");}else if(n==="stats")go("look");else if(n==="realm")go("stats");}
function speak(){var l=look(),v=VOICEN[l.voice],S=S3();var line="I have walked a long road to stand here.";
 try{if(window.speechSynthesis){speechSynthesis.cancel();var u=new SpeechSynthesisUtterance(line);u.pitch=v[1]*(st().sex==="f"?1.25:1);u.rate=v[2];speechSynthesis.speak(u);}}catch(e){}
 if(S)S.char.speak(2.4);}
document.addEventListener("click",function(e){var t=e.target.closest("[data-c]");if(!t){if(ui.tip&&!e.target.closest(".cc-tip"))closeTip();return;}if(t.disabled)return;
 var s=st(),a=t.dataset.c,v=t.dataset.v,l;
 if(a==="tip"){tip(t.dataset.t,t.dataset.x,t.dataset.i,t);return;}if(a==="tipx"){closeTip();return;}closeTip();
 if(a==="goto"){go(v);}
 else if(a==="ok")confirm();else if(a==="back")back();
 else if(a==="tl"){ui.left=!document.querySelector(".cc-left").classList.contains("shut");rerender();}
 else if(a==="tr"){ui.right=!document.querySelector(".cc-right").classList.contains("shut");rerender();}
 else if(a==="daynight"){var S=S3();if(S){S.char.setTime(S.char.time()==="night"?"day":"night");}rerender();}
 else if(a==="race"){s.race=v;s.look=null;look();rerender();}
 else if(a==="sex"){s.sex=v;rerender();}
 else if(a==="cls"){s.cls=v;rerender();}
 else if(a==="ans"){var was=s.ans[s.qi];s.ans[s.qi]=+v;rerender();quizReact(+v,was===+v);}
 else if(a==="cat"){ui.cat=v;if(!wide())ui.right=false;rerender();}
 else if(a==="arr"){l=look();var f=t.dataset.f,n={face:10,hair:hairNames().length,beard:4,horns:3,scar:5,tattoo:5,voice:4}[f];l[f]=((l[f]|0)+ +t.dataset.d+n)%n;rerender();if(f==="voice")speak();}
 else if(a==="pick"){l=look();l[t.dataset.f]=+v;rerender();}
 else if(a==="pickscar"){look().scar=+v;rerender();}else if(a==="picktat"){look().tattoo=+v;rerender();}else if(a==="runes"){look().runes=+v;rerender();}
 else if(a==="hear")speak();
 else if(a==="rand"){l=look();var r=function(n){return Math.floor(Math.random()*n);};l.face=r(10);l.hair=r(5);l.skin=r(10);l.eyes=r(10);l.hcol=r(10);l.beard=r(4);l.horns=r(3);l.scar=Math.random()<0.4?r(5):0;l.tattoo=Math.random()<0.4?r(5):0;l.runes=r(2);l.build=Math.random();l.height=Math.random();l.adj={jaw:Math.random()*1.2-0.4,nose:Math.random()*1.2-0.4,brow:Math.random()*1.2-0.4,cheek:Math.random()*1.2-0.4};rerender();}
 else if(a==="rename"){s.name=A().nameFor(s.race);rerender();}
 else if(a==="count"){if(s.count!==+v){s.count=+v;s.realm=null;A().rollWorld();}rerender();}
 else if(a==="realm"){s.realm=v;rerender();}
 else if(a==="hist"){A().openHist(v);}
});
var slT=null;
document.addEventListener("input",function(e){var t=e.target;if(t.id==="ccname"){st().name=t.value.slice(0,20);return;}
 if(t.dataset&&t.dataset.cs){var l=look(),k=t.dataset.cs,val=+t.value;if(k.indexOf("adj.")===0)l.adj[k.slice(4)]=val;else l[k]=val;var S=S3();if(S)S.char.setLook(params());clearTimeout(slT);slT=setTimeout(queueThumbs,400);}});
/* rotation / resize: coalesce bursts of resize + orientationchange into one check per frame.
   If the layout flips portrait<->landscape while the creator is up, drop the per-orientation drawer state
   (portrait drawers vs landscape columns) and rebuild #cc so .cc-tab.l / .cc-left / .cc-right match the new layout.
   Any other resize only re-fits the 3D camera insets, as before. */
var rzF=0;
function onResize(){if(rzF)return;rzF=requestAnimationFrame(function(){rzF=0;
 if(!ui.mounted||!document.getElementById("cc"))return;
 var ws=wide();
 if(ui.wasWide!=null&&ws!==ui.wasWide){ui.left=null;ui.right=null;rerender();}
 else insets();});}
addEventListener("resize",onResize);
addEventListener("orientationchange",onResize);
window.Create={has:function(n){return !!HAS[n];},render:render,leave:leave,ui:ui,params:params};
})();
