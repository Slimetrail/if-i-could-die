/* Drawn heraldry and the procedural hero preview. PLACEHOLDER art: the real 3D showcase models do not exist yet. */
(function(){
"use strict";
var BANNER={human:{c:"#ECC94F",t:"#000000",light:"#CDD5DE",trim:"#E3D9C4"},dwarf:{c:"#24478E",t:"#FFFFFF",light:"#F2F2EE",trim:"#E3D9C4"},
 tiefling:{c:"#A1301C",t:"#FFFFFF",light:"#F0E27A",trim:"#DABDBD"},elf:{c:"#5AA742",t:"#000000",light:"#E9F2C4",trim:"#E3D9C4"},
 dragon:{c:"#1F5648",t:"#FFFFFF",light:"#DCDDDA",trim:"#81D5A1"},orc:{c:"#4A2610",t:"#FFFFFF",light:"#F6E8D6",trim:"#EFBA7B"}};
var NAMES={human:"Humans",dwarf:"Dwarfs",tiefling:"Tieflings",elf:"Elves",dragon:"Dragons",orc:"Orcs"};
function shield(r){var b=BANNER[r],L=b.light,T=b.trim,F="#23272D",s="",body="";
 if(r==="human"){body='<path d="M10 8H90V58Q90 98 50 114Q10 98 10 58Z" fill="'+F+'" stroke="'+T+'" stroke-width="5"/>';
  var teeth="";for(var i=0;i<6;i++)teeth+='<rect x="45" y="12" width="10" height="12" fill="'+L+'" transform="rotate('+(i*60)+' 50 44)"/>';
  s=body+teeth+'<circle cx="50" cy="44" r="19" fill="'+L+'"/><circle cx="50" cy="44" r="7" fill="#111"/><path d="M14 104Q50 70 86 104L50 114Z" fill="#14171B" opacity=".6"/>';}
 else if(r==="dwarf"){s='<path d="M8 32L18 22H82L92 32V88L82 98H18L8 88Z" fill="'+F+'" stroke="'+T+'" stroke-width="5"/><path d="M16 40H84M16 58H30M70 58H84M16 76H30M70 76H84" stroke="'+T+'" stroke-width="3" opacity=".7"/><path d="M34 98V64Q34 46 50 46Q66 46 66 64V98Z" fill="'+b.c+'" stroke="'+T+'" stroke-width="4"/><path d="M50 66L58 71V80L50 85L42 80V71Z" fill="'+L+'"/>';}
 else if(r==="tiefling"){s='<path d="M50 6L92 30V108H8V30Z" fill="'+F+'" stroke="'+T+'" stroke-width="5"/><path d="M26 34H74L66 50H34Z" fill="'+L+'"/><path d="M8 108L30 70L44 88L62 60L92 108Z" fill="#14171B" opacity=".7"/>';}
 else if(r==="elf"){s='<path d="M50 4Q94 40 90 70Q84 100 50 116Q16 100 10 70Q6 40 50 4Z" fill="'+F+'" stroke="'+T+'" stroke-width="5"/><rect x="45" y="56" width="10" height="46" fill="#7F8A5E"/><path d="M50 62Q18 56 24 34Q44 36 50 62Z" fill="'+L+'"/><path d="M50 62Q82 56 76 34Q56 36 50 62Z" fill="'+L+'"/>';}
 else if(r==="dragon"){s='<ellipse cx="50" cy="60" rx="46" ry="38" fill="'+F+'" stroke="'+T+'" stroke-width="5"/><path d="M14 92Q30 80 46 84L42 66Q36 46 44 34L70 30L88 40L74 48L60 52Q62 70 70 86Q40 96 14 92Z" fill="'+L+'"/><circle cx="64" cy="38" r="2.6" fill="#111"/>';}
 else {s='<circle cx="50" cy="62" r="44" fill="'+F+'" stroke="'+T+'" stroke-width="6"/><circle cx="50" cy="62" r="12" fill="#14171B"/><path d="M38 100V70Q34 46 46 30L50 22L56 30Q66 40 62 52L70 62L66 70L62 100Z" fill="'+L+'"/><rect x="62" y="40" width="8" height="30" fill="#CBB8A0"/>';}
 return '<svg viewBox="0 0 100 120" aria-hidden="true">'+s+'</svg>';}
function sh(hex,a){var n=parseInt(hex.slice(1),16),r=n>>16,g=n>>8&255,b=n&255,f=function(v){return Math.max(0,Math.min(255,Math.round(v*(1+a))));};return "#"+((1<<24)+(f(r)<<16)+(f(g)<<8)+f(b)).toString(16).slice(1);}
function avatar(race,sex,face,hair,skin,eyes,hcol,bg){
 var cx=130,cy=152,fem=sex==="f",dr=race==="dragon";
 var fwB={human:44,dwarf:51,tiefling:42,elf:38,orc:50,dragon:37}[race],fhB={human:56,dwarf:52,tiefling:57,elf:61,orc:56,dragon:52}[race];
 var fw=fwB+(((face*7)%5)-2)*2,fh=fhB+(((face*3)%4)-1)*2,jw=.58+((face*3)%7)*.055,cp=(face*5)%4;
 if(fem){fw*=.92;jw*=.9;}
 var sk=dr?hcol:skin,belly=dr?skin:skin,hc=hcol,dark=sh(sk,-.3),i;
 var x1=cx-fw,x2=cx+fw,top=cy-fh,bot=cy+fh+(dr?8:0);
 var head='M'+cx+' '+top+'C'+(cx+fw*1.12)+' '+top+' '+x2+' '+(cy-fh*.3)+' '+x2+' '+(cy+fh*.05)+'C'+x2+' '+(cy+fh*.45)+' '+(cx+fw*jw*1.15)+' '+(cy+fh*.82)+' '+(cx+3+cp*3)+' '+bot+'L'+(cx-3-cp*3)+' '+bot+'C'+(cx-fw*jw*1.15)+' '+(cy+fh*.82)+' '+x1+' '+(cy+fh*.45)+' '+x1+' '+(cy+fh*.05)+'C'+x1+' '+(cy-fh*.3)+' '+(cx-fw*1.12)+' '+top+' '+cx+' '+top+'Z';
 var sw=fem?82:98,sy=254;
 var o='<svg viewBox="30 50 200 250" preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg"><defs>'
 +'<radialGradient id="bgl" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="'+(bg||"#4B525C")+'"/><stop offset="1" stop-color="#14171B"/></radialGradient>'
 +'<linearGradient id="lit" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></linearGradient>'
 +'<clipPath id="hc"><path d="'+head+'"/></clipPath></defs>'
 +'';
 // shoulders and cloth
 o+='<path d="M'+(cx-sw-16)+' 300V'+(sy+22)+'Q'+(cx-sw-10)+' '+(sy-4)+' '+(cx-26)+' '+(sy-12)+'L'+(cx+26)+' '+(sy-12)+'Q'+(cx+sw+10)+' '+(sy-4)+' '+(cx+sw+16)+' '+(sy+22)+'V300Z" fill="#2B323D" stroke="#14171B" stroke-width="3"/>'
 +'<path d="M'+(cx-sw-16)+' 300V'+(sy+22)+'Q'+(cx-sw-10)+' '+(sy-4)+' '+(cx-26)+' '+(sy-12)+'L'+(cx-26)+' 300Z" fill="#fff" opacity=".05"/>';
 // neck
 var nw=dr?15:(fem?15:19);
 o+='<path d="M'+(cx-nw)+' '+(cy+fh-10)+'L'+(cx-nw-3)+' '+(sy-6)+'Q'+cx+' '+(sy+10)+' '+(cx+nw+3)+' '+(sy-6)+'L'+(cx+nw)+' '+(cy+fh-10)+'Z" fill="'+sk+'"/><path d="M'+(cx-nw)+' '+(cy+fh)+'Q'+cx+' '+(cy+fh+26)+' '+(cx+nw)+' '+(cy+fh)+'L'+(cx+nw+3)+' '+(sy-6)+'Q'+cx+' '+(sy+10)+' '+(cx-nw-3)+' '+(sy-6)+'Z" fill="#000" opacity=".22"/>';
 if(dr){o+='<path d="M'+(cx-9)+' '+(cy+fh)+'L'+(cx+9)+' '+(cy+fh)+'L'+(cx+11)+' '+(sy+4)+'Q'+cx+' '+(sy+14)+' '+(cx-11)+' '+(sy+4)+'Z" fill="'+belly+'"/>';for(i=0;i<5;i++)o+='<path d="M'+(cx-10)+' '+(cy+fh+8+i*12)+'H'+(cx+10)+'" stroke="#0005" stroke-width="2"/>';}
 o+='<path d="M'+(cx-30)+' '+(sy-10)+'Q'+cx+' '+(sy+18)+' '+(cx+30)+' '+(sy-10)+'" fill="none" stroke="#E3D9C4" stroke-width="3" opacity=".55"/>';
 // back hair
 function B(p){o+=p;}
 var hs=(!dr)?hair:-1;
 if(hs===2)B('<path d="M'+(x1-6)+' '+(cy-fh*.3)+'Q'+(x1-16)+' '+(cy+fh*.9)+' '+(x1-4)+' '+(cy+fh+30)+'Q'+cx+' '+(cy+fh+44)+' '+(x2+4)+' '+(cy+fh+30)+'Q'+(x2+16)+' '+(cy+fh*.9)+' '+(x2+6)+' '+(cy-fh*.3)+'Z" fill="'+hc+'"/>');
 if(hs===6)B('<path d="M'+(x1-8)+' '+(cy-fh*.3)+'Q'+(x1-26)+' '+(cy+fh*1.2)+' '+(x1-14)+' '+(sy+26)+'Q'+cx+' '+(sy+40)+' '+(x2+14)+' '+(sy+26)+'Q'+(x2+26)+' '+(cy+fh*1.2)+' '+(x2+8)+' '+(cy-fh*.3)+'Z" fill="'+hc+'"/>');
 if(hs===1)B('<path d="M'+(cx+fw*.5)+' '+(cy-fh*.7)+'Q'+(x2+34)+' '+(cy-fh*.3)+' '+(x2+18)+' '+(cy+fh*1.1)+'Q'+(x2+8)+' '+(cy+fh*.2)+' '+(cx+fw*.4)+' '+(cy-fh*.3)+'Z" fill="'+hc+'"/>');
 // horns behind
 if(race==="tiefling"||dr){var hn=dr?"#6D5F42":"#3F352C",hh=dr?30:40;
  B('<path d="M'+(cx-fw*.62)+' '+(top+8)+'Q'+(cx-fw-18)+' '+(top-hh*.6)+' '+(cx-fw-6)+' '+(top-hh)+'Q'+(cx-fw*.9)+' '+(top-hh*.2)+' '+(cx-fw*.3)+' '+(top+2)+'Z" fill="'+hn+'"/><path d="M'+(cx+fw*.62)+' '+(top+8)+'Q'+(cx+fw+18)+' '+(top-hh*.6)+' '+(cx+fw+6)+' '+(top-hh)+'Q'+(cx+fw*.9)+' '+(top-hh*.2)+' '+(cx+fw*.3)+' '+(top+2)+'Z" fill="'+hn+'"/>');}
 // ears
 if(race==="elf")B('<path d="M'+(x1+3)+' '+(cy-8)+'L'+(x1-30)+' '+(cy-30)+'L'+(x1+2)+' '+(cy+16)+'Z" fill="'+sk+'"/><path d="M'+(x2-3)+' '+(cy-8)+'L'+(x2+30)+' '+(cy-30)+'L'+(x2-2)+' '+(cy+16)+'Z" fill="'+sk+'"/>');
 else if(race==="orc")B('<path d="M'+(x1+3)+' '+(cy-6)+'L'+(x1-16)+' '+(cy-22)+'L'+(x1+2)+' '+(cy+14)+'Z" fill="'+sk+'"/><path d="M'+(x2-3)+' '+(cy-6)+'L'+(x2+16)+' '+(cy-22)+'L'+(x2-2)+' '+(cy+14)+'Z" fill="'+sk+'"/>');
 else if(!dr)B('<ellipse cx="'+(x1+1)+'" cy="'+(cy+4)+'" rx="6" ry="12" fill="'+sk+'"/><ellipse cx="'+(x2-1)+'" cy="'+(cy+4)+'" rx="6" ry="12" fill="'+sk+'"/>');
 // crest (dragon)
 if(dr){var cr=[[7,18],[1,26],[2,24],[6,12],[9,16],[5,14],[4,22],[0,0],[5,26],[0,0]][hair],n=cr[0],h=cr[1];
  for(i=0;i<n;i++){var px=cx-fw*.7+(n>1?i*(fw*1.4/(n-1)):fw*.7),hh2=h*(1-Math.abs(i-(n-1)/2)/(n+1));if(n===1){px=cx;hh2=h;}
   B('<path d="M'+(px-7)+' '+(top+10)+'L'+px+' '+(top-hh2)+'L'+(px+7)+' '+(top+10)+'Z" fill="'+sh(hc,-.35)+'"/>');}}
 // head
 B('<path d="'+head+'" fill="'+sk+'"/>');
 B('<g clip-path="url(#hc)"><rect x="0" y="0" width="260" height="300" fill="url(#lit)"/>');
 if(dr){B('<ellipse cx="'+cx+'" cy="'+(cy+fh*.62)+'" rx="'+(fw*.62)+'" ry="'+(fh*.42)+'" fill="'+belly+'" opacity=".92"/><path d="M'+(cx-fw*.5)+' '+(cy+fh*.36)+'H'+(cx+fw*.5)+'" stroke="#0004" stroke-width="2"/>');
  for(i=0;i<14;i++){B('<circle cx="'+(x1+10+((i*37)%(fw*2-20)))+'" cy="'+(top+10+((i*53)%(fh*1.0)))+'" r="3.2" fill="#000" opacity=".14"/>');}}
 B('</g>');
 // eyes
 var ey=cy-fh*.06,ex=fw*(dr?.5:.44),ec=eyes;
 for(var sgn=-1;sgn<=1;sgn+=2){var ex0=cx+sgn*ex;
  if(dr)B('<ellipse cx="'+ex0+'" cy="'+ey+'" rx="9" ry="6" fill="'+ec+'"/><rect x="'+(ex0-1.6)+'" y="'+(ey-6)+'" width="3.2" height="12" fill="#0A0A0A"/>');
  else B('<ellipse cx="'+ex0+'" cy="'+ey+'" rx="10" ry="5.6" fill="#EDE8DC"/><circle cx="'+ex0+'" cy="'+ey+'" r="5" fill="'+ec+'"/><circle cx="'+ex0+'" cy="'+ey+'" r="2.2" fill="#0A0A0A"/><circle cx="'+(ex0-1.6)+'" cy="'+(ey-1.6)+'" r="1.1" fill="#fff" opacity=".85"/>');
  var bl=(dr||race==="orc"||race==="dwarf")?5:3;
  B('<path d="M'+(ex0-12)+' '+(ey-10-(sgn<0?0:0))+'Q'+ex0+' '+(ey-16-bl)+' '+(ex0+12)+' '+(ey-8+(race==="orc"?-3:0)*sgn)+'" stroke="'+(dr?sh(hc,-.4):sh(hc,-.2))+'" stroke-width="'+(fem&&!dr?3:5)+'" fill="none" stroke-linecap="round" transform="'+(sgn<0?'':'')+'"/>');}
 // nose and mouth
 if(dr){B('<circle cx="'+(cx-8)+'" cy="'+(cy+fh*.38)+'" r="2.4" fill="#000" opacity=".55"/><circle cx="'+(cx+8)+'" cy="'+(cy+fh*.38)+'" r="2.4" fill="#000" opacity=".55"/><path d="M'+(cx-fw*.42)+' '+(cy+fh*.72)+'Q'+cx+' '+(cy+fh*.8)+' '+(cx+fw*.42)+' '+(cy+fh*.72)+'" stroke="#000" stroke-opacity=".55" stroke-width="3" fill="none"/>');}
 else{B('<path d="M'+cx+' '+(cy-fh*.05)+'Q'+(cx+9)+' '+(cy+fh*.28)+' '+(cx+2)+' '+(cy+fh*.32)+'Q'+cx+' '+(cy+fh*.35)+' '+(cx-7)+' '+(cy+fh*.31)+'" stroke="#000" stroke-opacity=".3" stroke-width="3" fill="none" stroke-linecap="round"/>');
  var my=cy+fh*.58;B('<path d="M'+(cx-12)+' '+my+'Q'+cx+' '+(my+(fem?5:3))+' '+(cx+12)+' '+my+'" stroke="'+sh(sk,-.5)+'" stroke-width="'+(fem?4:3)+'" fill="none" stroke-linecap="round"/>');
  if(race==="orc")B('<path d="M'+(cx-10)+' '+(my+1)+'L'+(cx-13)+' '+(my-12)+'L'+(cx-5)+' '+(my+1)+'Z M'+(cx+10)+' '+(my+1)+'L'+(cx+13)+' '+(my-12)+'L'+(cx+5)+' '+(my+1)+'Z" fill="#E9E1CC"/>');}
 // hair cap and extras
 if(!dr){var capUp=[4,6,8,10,14,4,8,1,6,12][hs],hy=cy-fh*([.5,.42,.46,.4,.5,.42,.44,.62,.4,.38][hs]);
  var cap='M'+(x1-4)+' '+(hy+14)+'C'+(x1-7)+' '+(top-capUp-8)+' '+(x2+7)+' '+(top-capUp-8)+' '+(x2+4)+' '+(hy+14)+'Q'+(cx+fw*.55)+' '+(hy-4)+' '+cx+' '+(hy+(hs===9||hs===5?-2:4))+'Q'+(cx-fw*.55)+' '+(hy-4)+' '+(x1-4)+' '+(hy+14)+'Z';
  B('<path d="'+cap+'" fill="'+hc+'"/><path d="'+cap+'" fill="url(#lit)"/>');
  if(hs===7)B('<path d="'+cap+'" fill="'+sk+'" opacity=".55"/>');
  if(hs===3)B('<path d="M'+(x1-3)+' '+(hy+6)+'Q'+cx+' '+(top-16)+' '+(x2+3)+' '+(hy+6)+'" stroke="'+sh(hc,.22)+'" stroke-width="9" fill="none" stroke-dasharray="7 3"/>');
  if(hs===5)B('<circle cx="'+cx+'" cy="'+(top-capUp-6)+'" r="15" fill="'+hc+'"/><path d="M'+(cx-14)+' '+(top-capUp-4)+'H'+(cx+14)+'" stroke="'+sh(hc,-.35)+'" stroke-width="3"/>');
  if(hs===4)for(i=0;i<6;i++)B('<circle cx="'+(x1+6+i*(fw*2-12)/5)+'" cy="'+(hy-8-((i%2)*6))+'" r="10" fill="'+hc+'"/>');
  if(hs===2||hs===6)B('<path d="M'+(x1-6)+' '+(cy-fh*.1)+'V'+(cy+fh*(hs===6?1.9:1.0))+'H'+(x1+10)+'V'+(cy+fh*.1)+'Z M'+(x2+6)+' '+(cy-fh*.1)+'V'+(cy+fh*(hs===6?1.9:1.0))+'H'+(x2-10)+'V'+(cy+fh*.1)+'Z" fill="'+hc+'"/>');
  if(hs===8)for(var s2=-1;s2<=1;s2+=2)for(i=0;i<7;i++)B('<ellipse cx="'+(cx+s2*(fw+8))+'" cy="'+(cy+fh*.2+i*17)+'" rx="8" ry="9.5" fill="'+(i%2?sh(hc,-.18):hc)+'"/>');
  }
 // dragon horns front shadow
 o+='</svg>';return o.replace(/<defs>/,'<defs>');
}
window.Art={BANNER:BANNER,NAMES:NAMES,shield:shield,avatar:avatar};
})();
