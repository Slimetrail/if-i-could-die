# Offline region masks for Meshy heroes: python3 hero_masks.py key [key...]
# Classifies the baked albedo (UV space) into skin / hair / eyes using colour samples taken at known body points
# (face front, top of head, eye band) plus per-texel body height, and writes models/hero/<key>_mask.png (R skin, G hair, B eyes)
# and the regions' mean luminance into models/hero/masks.json for the shader's value-preserving recolour.
import json,struct,sys,io,os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
SRC="/workspace/projects/if-i-could-die/assets-src/raw/meshy/"; OUT="/workspace/projects/if-i-could-die/wt-chars/models/hero/"
R=1024
def glb(path):
    f=open(path,"rb").read(); L=struct.unpack("<I",f[12:16])[0]; j=json.loads(f[20:20+L]); b0=20+L; BL=struct.unpack("<I",f[b0:b0+4])[0]; B=f[b0+8:b0+8+BL]
    def acc(i):
        a=j["accessors"][i]; bv=j["bufferViews"][a["bufferView"]]; off=bv.get("byteOffset",0)+a.get("byteOffset",0)
        dt={5126:np.float32,5125:np.uint32,5123:np.uint16,5121:np.uint8}[a["componentType"]]; n={"SCALAR":1,"VEC2":2,"VEC3":3,"VEC4":4}[a["type"]]
        return np.frombuffer(B,dtype=dt,count=a["count"]*n,offset=off).reshape(-1,n) if n>1 else np.frombuffer(B,dtype=dt,count=a["count"],offset=off)
    pr=j["meshes"][0]["primitives"][0]; P=acc(pr["attributes"]["POSITION"]).astype(np.float64); UV=acc(pr["attributes"]["TEXCOORD_0"]).astype(np.float64); I=acc(pr["indices"]).astype(np.int64).reshape(-1,3)
    t=j["materials"][pr.get("material",0)]["pbrMetallicRoughness"]["baseColorTexture"]["index"]; im=j["images"][j["textures"][t]["source"]]; bv=j["bufferViews"][im["bufferView"]]
    img=Image.open(io.BytesIO(B[bv.get("byteOffset",0):bv.get("byteOffset",0)+bv["byteLength"]])).convert("RGB")
    return P,UV,I,img
def lab(rgb):
    c=rgb/255.0; c=np.where(c>0.04045,((c+0.055)/1.055)**2.4,c/12.92)
    X=c@np.array([[0.4124,0.2126,0.0193],[0.3576,0.7152,0.1192],[0.1805,0.0722,0.9505]]); X/=np.array([0.9505,1.0,1.089])
    f=np.where(X>0.008856,np.cbrt(X),7.787*X+16/116); return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],-1)
def run(key):
    P,UV,I,img=glb("/workspace/hf-trial/meshy-hero/agent_warrior/warrior_remesh.glb" if key=="human_m" else SRC+key+".glb"); img=img.resize((R,R),Image.LANCZOS); A=np.asarray(img).astype(np.float64); LAB=lab(A)
    y0,y1=P[:,1].min(),P[:,1].max(); H=y1-y0; ny=(P[:,1]-y0)/H; cx=(P[:,0].max()+P[:,0].min())/2; nx=(P[:,0]-cx)/H
    head=ny>0.84; zc=np.median(P[head,2]); nz=(P[:,2]-zc)/H
    px=lambda uv: (np.clip((uv[:,0]%1.0)*R,0,R-1).astype(int), np.clip((uv[:,1]%1.0)*R,0,R-1).astype(int))
    def sample(sel,top=40,by=None):
        idx=np.where(sel)[0]
        if len(idx)==0: return None
        if by is not None: idx=idx[np.argsort(-by[idx])[:top]]
        u,v=px(UV[idx]); return np.median(LAB[v,u],axis=0)
    face=head&(ny>0.885)&(ny<0.93)&(np.abs(nx)<0.035); skinRef=sample(face,40,nz)
    hairRef=None if key.startswith("dragon") else sample(head&(ny>0.975)&(np.abs(nx)<0.05),60,ny)
    # per-texel body height and eye band via triangle rasterisation in UV space
    hm=Image.new("L",(R,R),0); em=Image.new("L",(R,R),0); dh=ImageDraw.Draw(hm); de=ImageDraw.Draw(em)
    fr=nz.copy(); eyeV=head&(ny>0.895)&(ny<0.945)&(np.abs(nx)>0.008)&(np.abs(nx)<0.05)
    zf=np.percentile(nz[head&(ny>0.895)&(ny<0.945)],85) if head.any() else 0
    eyeV&=nz>zf-0.02
    for t in I:
        q=[(UV[k,0]%1.0*R,UV[k,1]%1.0*R) for k in t]
        if max(abs(q[0][0]-q[1][0]),abs(q[0][0]-q[2][0]))>R/2: continue
        dh.polygon(q,fill=int(255*ny[t].mean()))
        if eyeV[t].all(): de.polygon(q,fill=255)
    HM=np.asarray(hm)/255.0; EM=np.asarray(em.filter(ImageFilter.MaxFilter(3)))>0
    ds=np.linalg.norm(LAB-skinRef,axis=-1); skin=np.clip((24-ds)/8,0,1)*(HM>0.02)
    hair=np.zeros_like(skin)
    if hairRef is not None and np.linalg.norm(hairRef-skinRef)>12:
        dhh=np.linalg.norm(LAB-hairRef,axis=-1); hair=np.clip((20-dhh)/7,0,1)*(HM>0.8); skin*=1-hair
    eye=EM*(ds>14)*1.0; skin*=1-eye
    M=np.stack([skin,hair,eye],-1)
    mi=Image.fromarray((M*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)).resize((512,512),Image.LANCZOS)
    mi.save(OUT+key+"_mask.png",optimize=True)
    lum=A@np.array([0.2126,0.7152,0.0722])/255.0
    refL=[float((lum*w).sum()/max(w.sum(),1)) for w in (skin,hair,eye)]
    cov=[float(w.mean()) for w in (skin,hair,eye)]
    # preview for checking
    pv=(A*0.35+np.stack([skin,hair,eye],-1)*255*0.65).clip(0,255).astype(np.uint8); Image.fromarray(pv).resize((512,512)).save("/tmp/c4/mask_"+key+".png")
    return {"refL":[round(x,4) for x in refL],"cov":[round(x,4) for x in cov],"skinRef":[round(x,1) for x in skinRef],"hairRef":None if hairRef is None else [round(x,1) for x in hairRef]}
mj=OUT+"masks.json"; D=json.load(open(mj)) if os.path.exists(mj) else {}
for k in sys.argv[1:]:
    D[k]=run(k); print(k,D[k],os.path.getsize(OUT+k+"_mask.png")//1024,"KB",flush=True)
json.dump(D,open(mj,"w"),indent=0)
