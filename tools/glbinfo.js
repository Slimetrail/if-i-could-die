
const fs=require('fs');for(const f of process.argv.slice(2)){const b=fs.readFileSync(f);const len=b.readUInt32LE(12);const j=JSON.parse(b.slice(20,20+len).toString());
let tris=0;const meshes=j.meshes.map(m=>{let t=0;m.primitives.forEach(p=>{const a=j.accessors[p.indices];t+=a.count/3;});tris+=t;return m.name+':'+Math.round(t)+':'+(m.extras&&m.extras.targetNames?m.extras.targetNames.join('/'):'')+':'+m.primitives.map(p=>j.materials[p.material].name+(p.attributes.COLOR_0!==undefined?'+c':'')).join(',')});
const nodes=j.nodes.filter(n=>n.mesh!==undefined).map(n=>n.name);
const bones=j.skins?j.skins[0].joints.map(i=>j.nodes[i].name):[];
console.log(f,'tris',tris,'\n meshes',meshes.join(' | '),'\n meshnodes',nodes.join(','),'\n bones',bones.length,bones.filter(n=>/eye|lid|hair|tail|spine/.test(n)).join(','),'\n anims',(j.animations||[]).map(a=>a.name).join(','));}
