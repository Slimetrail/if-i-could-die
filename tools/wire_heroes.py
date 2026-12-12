# Slim downloaded Meshy heroes (KTX2 + meshopt via blender4/slim_hero.sh), add them to charstage.js HERO and sw.js BIG, bump sw VERSION.
import os, re, json, subprocess, sys
W="/workspace/projects/if-i-could-die/wt-chars/"; SRC="/workspace/projects/if-i-could-die/assets-src/raw/meshy/"
H={"human_f":1.72,"dwarf_m":1.38,"dwarf_f":1.32,"elf_m":1.88,"elf_f":1.80,"orc_m":2.02,"orc_f":1.92,"tiefling_m":1.84,"tiefling_f":1.76,"dragon_m":2.05,"dragon_f":1.95,"human_m":1.88}
done=[]
for f in sorted(os.listdir(SRC)):
    if not f.endswith(".glb"): continue
    k=f[:-4]; out=W+"models/hero/"+k+".glb"
    if not os.path.exists(out):
        r=subprocess.run(["bash",W+"blender4/slim_hero.sh",SRC+f,out,"1"],capture_output=True,text=True)
        if r.returncode!=0: print("SLIMFAIL",k,r.stderr[-300:]); continue
    done.append(k); print("ok",k,os.path.getsize(out)//1024,"KB")
cs=open(W+"charstage.js").read()
m=re.search(r"const HERO = \{(.*?)\};",cs,re.S)
ent=", ".join('%s: { url: "models/hero/%s.glb", height: %.2f, neck: 0.835, idle: false }'%(k,k,H.get(k,1.85)) for k in sorted(set(done+["human_m"])))
cs=cs.replace(m.group(0),"const HERO = { "+ent+" };"); open(W+"charstage.js","w").write(cs)
sw=open(W+"sw.js").read(); mb=re.search(r"const BIG=(\[.*?\]);",sw,re.S); B=json.loads(mb.group(1))
for k in done:
    p="models/hero/%s.glb"%k
    if p not in B: B.append(p)
v=re.search(r'const VERSION="([0-9.]+)"',sw).group(1); parts=v.split("."); nv=parts[0]+"."+str(int(parts[1] if len(parts)>1 else 0)+1)
sw=sw.replace(mb.group(1),json.dumps(B)).replace('const VERSION="%s"'%v,'const VERSION="%s"'%nv); open(W+"sw.js","w").write(sw)
print("HERO",sorted(set(done+["human_m"])),"sw",v,"->",nv)
