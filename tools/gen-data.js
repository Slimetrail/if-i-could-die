
const fs=require('fs');
const S='/workspace/projects/if-i-could-die/specs/';
const app=fs.readFileSync(S+'creation-appearance/creation-appearance.md','utf8').split('\n');
const qs=fs.readFileSync(S+'creation-questions-stats.md','utf8').split('\n');
const draft=fs.readFileSync('/workspace/scratch/creation-questions/questions-draft.md','utf8');
const kh=fs.readFileSync(S+'kingdom-history.md','utf8');
// ---- appearance lists
const raceOf={H:'human',D:'dwarf',T:'tiefling',E:'elf',O:'orc',G:'dragon'};
const A={};for(const k of Object.values(raceOf))A[k]={faces:[],hair:[],skin:[],eyes:[],hcol:[]};
for(const l of app){const m=l.match(/^\| ([HDTEOG])-([FHC])(\d\d) \| ([^|]+?) \|/);if(m){const r=A[raceOf[m[1]]];(m[2]==='F'?r.faces:r.hair).push(m[4].trim());}}
let cur=null;const start=app.findIndex(l=>l.startsWith('## 7. Palettes'));
for(let i=start;i<app.length;i++){const l=app[i];
 let h=l.match(/^#### (\d)\. (\w+)/);if(h){const n=h[1];cur={'2':'tiefling','3':'dwarf','4':'dragon'}[n]||null;}
 let f=l.match(/^##### (\d)\.(\d) (.*)/);
 if(f){let race=cur;if(f[1]==='6'){race=['human','human','human','elf','elf','elf','orc','orc','orc'][+f[2]-1];}
  const t=f[3];let field=/^Skin|Belly|: skin/i.test(t)?'skin':/eyes/i.test(t)?'eyes':/Hair|Scale|: hair/i.test(t)?'hcol':null;
  if(/Horn and crest/.test(t)||!race||!field||(f[1]!=='6'&&+f[2]>4)){field=null;}
  if(f[1]==='6')cur2=null;
  if(field&&A[race]){const rows=[];for(let j=i+1;j<app.length&&!/^#/.test(app[j]);j++){const m=app[j].match(/^\| (\d+) \| ([^|]+?) \| (#[0-9A-Fa-f]{6}) \|/);if(m)rows.push([m[2].trim(),m[3].toUpperCase()]);}
   if(A[race][field].length===0)A[race][field]=rows.slice(0,10);}}
}
for(const [r,v] of Object.entries(A))console.error(r,Object.entries(v).map(([k,a])=>k+':'+a.length).join(' '));
// ---- questions
const Q=[];
const tbl=qs.slice(qs.findIndex(l=>l.startsWith('## 4. All 40')));
for(const l of tbl){const m=l.match(/^\| (\d+) \| (.*) \|$/);if(!m)continue;const n=+m[1];
 const cells=m[2].split(/ \| (?=\*\*[ABCD]\*\* ")/);const ans=[];
 for(const c of cells){const a=c.match(/^\*\*([ABCD])\*\* "(.*)" \[([^\]]+)\] (.*)$/);if(!a)throw new Error('bad '+n+' '+c);
  const [up,down]=a[4].split(' / ');const lean={};
  for(const t of (up||'').trim().split(/\s+/).filter(Boolean)){const x=t.match(/^\+(\d)([A-Z]{3})$/);if(!x)throw new Error('up '+t);lean[x[2]]=(lean[x[2]]||0)+ +x[1];}
  for(const t of (down||'').trim().split(/\s+/).filter(Boolean)){const x=t.match(/^-(\d)([A-Z]{3})$/);if(!x)throw new Error('dn '+t);lean[x[2]]=(lean[x[2]]||0)-+x[1];}
  ans.push({t:a[2],g:a[3],l:lean});}
 if(ans.length!==4)throw new Error('n '+n);Q[n-1]={id:n,a:ans};}
// Dialogue's questions-draft.md (sha bf7de074) supplies every stem and answer; the stats table supplies the leans, matched by tag and letter.
const draftFixed=draft.replace("An honest candidate is useless;","An honest candidate is hopeless;");
let qa=0;
for(const m of draftFixed.matchAll(/^(\d+)\. (.*)$/gm)){const n=+m[1],s=m[2];
 const parts=[...s.matchAll(/([ABCD])\) (.*?) \[([^\]]+)\]/g)];
 if(parts.length!==4)throw new Error('draft answers '+n);
 parts.forEach((pp,k)=>{const L='ABCD'.indexOf(pp[1]);if(L!==k)throw new Error('order '+n);const a=Q[n-1].a[k];
  if(a.g!==pp[3])throw new Error('tag mismatch q'+n+' '+pp[1]+' '+a.g+' vs '+pp[3]);
  a.t=pp[2].trim();qa++;});
}
if(qa!==160)throw new Error('answers '+qa);
for(const m of draftFixed.matchAll(/^(\d+)\. (.*)$/gm)){const n=+m[1];const s=m[2];const i=s.indexOf(' A) ');let stem=s.slice(0,i).trim();
 stem=stem.replace(/\s*(Do|Would|Will|Does) (you|he|she|they)( [a-z ]{0,25})?$/i,'').trim();Q[n-1].s=stem;}
for(const q of Q){if(!q||!q.s)throw new Error('nostem '+(q&&q.id));
 // verify answer text matches draft
 for(const a of q.a){ if(!draftFixed.includes(a.t))console.error('answer text not found in draft',q.id,a.t);}}
// ---- kingdom blurbs
const K={};const names=['human','dwarf','tiefling','elf','dragon','orc'];
const parts=kh.split(/^## \d\. /m).slice(1);
parts.forEach((p,i)=>{const lines=p.split('\n');const reg=lines.find(l=>l.startsWith('Region type:')).replace('Region type: ','');
 const blurb=lines.filter(l=>l.trim()&&!l.startsWith('Region type')&&!l.startsWith('Citations')&&i>=0&&l!==lines[0])[0];K[names[i]]={region:reg,blurb};});
const kp=fs.readFileSync(S+'kingdom-history-panels.md','utf8');
const P={};kp.split(/^## (?=\d\. )/m).slice(1).forEach((p,i)=>{const lines=p.split(/^## /m)[0].split('\n').slice(1);
 const body=lines.filter(l=>l.trim()&&!l.startsWith('Region type')&&!l.startsWith('Citations')&&!l.startsWith('## '));
 P[names[i]]=body;});
for(const r of names){if(!P[r]||!P[r].length)throw new Error('panel '+r);const c=P[r].join(' ').length;console.error('panel',r,c,'chars');}
for(const r of names){console.error('blurb',r,K[r].blurb.length);}
fs.writeFileSync('/workspace/projects/if-i-could-die/build-app/data.js','window.DATA='+JSON.stringify({A,Q,K,P})+';');
console.error(JSON.stringify(K,null,1));
console.error(Q.map(q=>q.id+': '+q.s.slice(-50)).join('\n'));

