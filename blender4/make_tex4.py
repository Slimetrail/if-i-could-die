# In-house textures for build 3 characters (SlimeTrail, original work):
#  engraved_steel_{diffuse,nor_gl,arm}: Poly Haven metal_plate_02 (CC0) base + procedural scrollwork engraving, seamless 2048
#  strands: alpha hair-strand atlas for beard cards (1024x1024)
# Also squares the fabric sources so every KTX2 is 2048x2048 (multiple of 4 at every mip down to 4x4).
import math, random, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
P='/workspace/projects/if-i-could-die/'
TX=P+'assets-src/ph/tex/'
OUT=P+'assets-src/raw/tex4/'; os.makedirs(OUT,exist_ok=True)
N=2048
random.seed(7)
# ---------- engraving height map (seamless: draw in 3x3 tiles and crop centre)
S=N; big=Image.new('L',(S*3,S*3),0); d=ImageDraw.Draw(big)
def spiral(cx,cy,r0,turns,dirn,w):
    pts=[]
    for k in range(int(80*turns)):
        t=k/(80*turns); a=dirn*t*turns*2*math.pi; r=r0*(1-t*0.85)
        pts.append((cx+r*math.cos(a),cy+r*math.sin(a)))
    d.line(pts,fill=255,width=w,joint='curve')
cells=[]
for gy in range(4):
    for gx in range(4):
        cx=(gx+0.5)*S/4+random.uniform(-40,40); cy=(gy+0.5)*S/4+random.uniform(-40,40)
        cells.append((cx,cy))
for ox in range(3):
    for oy in range(3):
        rnd=random.Random(11)
        for (cx,cy) in cells:
            X=cx+ox*S; Y=cy+oy*S; r=S/9*rnd.uniform(0.8,1.1); dirn=rnd.choice((-1,1))
            spiral(X,Y,r,2.2,dirn,9)
            # leaf sprigs off the spiral
            for k in range(6):
                a=k/6*2*math.pi+rnd.uniform(0,0.5); x0=X+math.cos(a)*r; y0=Y+math.sin(a)*r
                x1=X+math.cos(a+0.35*dirn)*r*1.45; y1=Y+math.sin(a+0.35*dirn)*r*1.45
                d.line([(x0,y0),((x0+x1)/2+math.cos(a+1.5)*14,(y0+y1)/2+math.sin(a+1.5)*14),(x1,y1)],fill=200,width=6,joint='curve')
        # connecting vine grid
        for gy in range(5):
            pts=[(ox*S+x,oy*S+gy*S/4+18*math.sin(x/S*8*math.pi)) for x in range(0,S+1,8)]
            d.line(pts,fill=230,width=7)
h=big.crop((S,S,2*S,2*S)).filter(ImageFilter.GaussianBlur(2.2))
H=np.asarray(h).astype(np.float32)/255.0
# ---------- base maps
def ld(name,mode='RGB'):
    im=Image.open(TX+'metal_plate_02/metal_plate_02_'+name+'_2k.jpg').convert(mode)
    return np.asarray(im.resize((N,N),Image.LANCZOS)).astype(np.float32)/255.0
dif=ld('diffuse'); nor=ld('nor_gl'); arm=ld('arm')
# grooves: darker, grimy in the cut, bright burnished lip next to it
gx=(np.roll(H,-1,1)-np.roll(H,1,1))*0.5; gy=(np.roll(H,-1,0)-np.roll(H,1,0))*0.5
lip=np.clip(np.hypot(gx,gy)*6,0,1)
g=dif.mean(axis=2,keepdims=True); dif=np.clip(0.18*dif+0.82*(0.30+g*0.75)*np.array([0.97,0.98,1.0]),0,1)
dif2=dif*(1-0.62*H[...,None])+np.array([0.03,0.025,0.02])*H[...,None]
dif2=np.clip(dif2+0.10*lip[...,None],0,1)
n=nor*2-1; n[...,0]+= -gx*9.0; n[...,1]+= gy*9.0  # GL convention (+Y up)
n/=np.linalg.norm(n,axis=2,keepdims=True); nor2=n*0.5+0.5
arm2=arm.copy(); arm2[...,0]=np.clip(arm[...,0]*(1-0.55*H),0,1)  # AO in the grooves
arm2[...,1]=np.clip(arm[...,1]*0.85+0.35*H-0.12*lip,0.12,1)       # roughness: rough grooves, polished lips
arm2[...,2]=np.clip(arm[...,2]*(1-0.5*H),0,1)                     # less metal where grime sits
for nm,a in (('engraved_steel_diffuse',dif2),('engraved_steel_nor_gl',nor2),('engraved_steel_arm',arm2)):
    Image.fromarray((a*255+0.5).astype(np.uint8)).save(OUT+nm+'.png')
# ---------- strand atlas (white strands, alpha), 1024
M=1024; st=Image.new('RGBA',(M,M),(0,0,0,0)); sd=ImageDraw.Draw(st)
rr=random.Random(3)
for i in range(1400):
    x=rr.uniform(0,M); w=rr.uniform(1.2,3.2); top=rr.uniform(0,M*0.15); bot=rr.uniform(M*0.6,M)
    v=int(rr.uniform(150,255)); pts=[]
    for k in range(12):
        t=k/11; pts.append((x+math.sin(t*3+x)*rr.uniform(2,6)+t*rr.uniform(-8,8),top+(bot-top)*t))
    for k in range(11):
        a=int(255*(1-(k/11)**1.6)); sd.line([pts[k],pts[k+1]],fill=(v,v,v,a),width=max(1,int(w*(1-k/14))))
st=st.filter(ImageFilter.GaussianBlur(0.6)); st.save(OUT+'strands.png')
# ---------- square fabrics (source 2k jpgs are 2048x2091 etc.)
for s in ('poly_wool_herringbone','quatrefoil_jacquard_fabric','rough_linen'):
    for k in ('diffuse','nor_gl','arm'):
        p=TX+s+'/'+s+'_'+k+'_2k.jpg'
        if os.path.exists(p): Image.open(p).convert('RGB').resize((N,N),Image.LANCZOS).save(OUT+s+'_'+k+'.png')
print('OK',sorted(os.listdir(OUT)))
