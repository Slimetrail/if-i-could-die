
# build_menu5.py  -- If I Could Die I Would, build 3 menu scene (b3-menu). Original golden-hour coastal castle scene.
# Blender 4.2.3 headless. Blender axes: x right, y forward (away from the menu camera), z up. Camera at (0,0,70) looking +y.
import bpy, bmesh, math, random, sys, json, os
from mathutils import Vector, noise, Matrix, Euler
random.seed(5)
KITMODE=bool(os.environ.get('M5_KIT')); HOUSEP=[]   # kit mode: record house plots, ready-made models are placed by render_menu_layers.py
A='/workspace/projects/if-i-could-die/assets-src/ph/'
OUT=sys.argv[sys.argv.index('--')+1]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
def sstep(a,b,x):
    t=max(0.0,min(1.0,(x-a)/(b-a))); return t*t*(3-2*t)
def lerp(a,b,t): return a+(b-a)*t
def nz(x,y,z=0.0): return noise.noise(Vector((x,y,z)))
def fbm(x,y,z=0.0,o=5):
    s=0.0;a=0.5;f=1.0
    for i in range(o): s+=a*nz(x*f,y*f,z+i*7.1); f*=2.03; a*=0.5
    return s
def ridged(x,y,z=0.0,o=4):
    s=0.0;a=0.5;f=1.0
    for i in range(o): s+=a*(1-abs(nz(x*f,y*f,z+i*3.3)))**2; f*=2.1; a*=0.5
    return s

# ------------------------------------------------------------------ layout constants
CAM=(0.0,0.0,70.0)
CX,CY,CTOP=60.0,345.0,95.0          # castle crag (sea stack promontory)
IX,IY,ITOP=-82.0,300.0,40.0         # lighthouse islet
STEP=7.0                            # town terrace height
def xc(y): return 30+0.12*y+6*nz(y*0.01,1.3)
def hc(y): return 44+42*sstep(70,300,y)+4*fbm(y*0.02,2.1)
def Wf(y): return 135+15*nz(y*0.008,4.4)
def coastx(y): return 95+0.16*y

def ridge_raw(x,y):
    d=xc(y)-x
    if d>=0:
        t=1-min(1.0,d/Wf(y)); h=hc(y)*(t**1.2)
    else:
        h=hc(y)*(1-0.25*sstep(0,120,-d))
    h*=sstep(25,75,y)
    h*=sstep(430,350,y) if x<coastx(y) else 1.0
    return h
def hinter(x,y):
    c=coastx(y)
    if x<c-60: return -99
    m=sstep(c-60,c+120,x)
    far=sstep(300,1600,y)
    return m*(40+70*far+ (90+120*far)*ridged(x*0.0022,y*0.0022,2.0))-28*(1-m)
def ledge(x,y):
    if y>110: return -99
    h=43+1.2*fbm(x*0.05,y*0.05,5.0)+2.5*max(0,ridged(x*0.08,y*0.08,4.1)-0.4)
    h=lerp(-26,h,sstep(80,52,y)*sstep(-300,-230,x))
    return h
def city_mask(x,y):
    d=xc(y)-x
    return sstep(78,96,y)*sstep(292,276,y)*sstep(2,8,d)*sstep(Wf(y)-6,Wf(y)-16,d)
def H(x,y,terrace=True):
    h=max(ridge_raw(x,y),hinter(x,y),ledge(x,y),-26)
    if h>-20:
        h+=1.8*fbm(x*0.03,y*0.03,9.0)*sstep(-10,10,h)
    if terrace:
        m=city_mask(x,y)
        if m>0 and 3<h<hc(y)-3:
            L=math.floor(h/STEP); fr=h/STEP-L
            hq=(L+sstep(0.80,0.97,fr))*STEP
            h=lerp(h,hq,m)
    # strata on the steep sea-facing toe of the ridge
    if 2<h<40:
        h+=0.9*math.sin(h*1.25+2*nz(x*0.02,y*0.02))*sstep(0.0,0.4,1-city_mask(x,y))
    return h

placed=[]
def link(o): sc.collection.objects.link(o); placed.append(o); return o
def imp(p):
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=p); return [o for o in bpy.data.objects if o not in before]
MATS={}
def mat(n):
    if n not in MATS:
        m=bpy.data.materials.new(n); k=len(MATS)+1; m.diffuse_color=(0.5+0.03*k,0.9-0.04*k,0.3+0.05*(k%7),1); MATS[n]=m   # distinct factors so gltf-transform dedup keeps every material
    return MATS[n]

# geometry buckets per material: each is a bmesh with a colour layer (grime / tint) and UVs set at the end by world projection
class Bucket:
    def __init__(s,name,uvs=0.5,smooth=False):
        s.name=name; s.bm=bmesh.new(); s.col=s.bm.loops.layers.color.new('Col'); s.uvs=uvs; s.smooth=smooth
    def face(s,pts,col=(1,1,1,1)):
        vs=[s.bm.verts.new(p) for p in pts]
        try: f=s.bm.faces.new(vs)
        except Exception: return None
        if col is None: col=(1,1,1,1)
        for l in f.loops: l[s.col]=col(l.vert.co) if callable(col) else col
        return f
B={}
def bk(n,uvs=0.5,smooth=False):
    if n not in B: B[n]=Bucket(n,uvs,smooth)
    return B[n]

def grime(z,z0,z1,x=0,y=0):
    # vertex-paint grime: darker toward the foot of a wall, streaky noise, lighter near the top
    t=sstep(z0,z0+(z1-z0)*0.6,z)
    n=0.5+0.5*nz(x*0.21,y*0.21,z*0.05)
    g=lerp(0.55,1.0,t)*lerp(0.82,1.05,n)
    return (g,g*0.98,g*0.95,1)

def boxp(b,c,sx,sy,sz,rz=0,top=True,bottom=False,tint=None,z0=None,z1=None):
    e=Euler((0,0,rz)); o=Vector(c)
    P=[]
    for (px,py,pz) in [(-1,-1,0),(1,-1,0),(1,1,0),(-1,1,0),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]:
        v=Vector((px*sx/2,py*sy/2,pz*sz)); v.rotate(e); P.append(v+o)
    F=[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    if top: F.append((4,5,6,7))
    if bottom: F.append((3,2,1,0))
    zz0=c[2] if z0 is None else z0; zz1=c[2]+sz if z1 is None else z1
    for f in F:
        pts=[P[i] for i in f]
        b.face(pts,tint or (lambda v: grime(v.z,zz0,zz1,v.x,v.y)))
    # per-vertex grime: recolour loops by vertex height
    return P

def ring_pts(c,r,z,seg,ph=0): return [Vector((c[0]+r*math.cos(ph+i/seg*math.tau),c[1]+r*math.sin(ph+i/seg*math.tau),z)) for i in range(seg)]
def cylp(b,c,r,h,seg=24,top=True,r2=None,z0=None,z1=None,tint=None):
    r2=r if r2 is None else r2
    A0=ring_pts(c,r,c[2],seg); A1=ring_pts(c,r2,c[2]+h,seg)
    zz0=c[2] if z0 is None else z0; zz1=c[2]+h if z1 is None else z1
    for i in range(seg):
        j=(i+1)%seg
        b.face([A0[i],A0[j],A1[j],A1[i]],tint or (lambda v: grime(v.z,zz0,zz1,v.x,v.y)))
    if top: b.face(A1,tint or (1,1,1,1))
def conep(b,c,r,h,seg=24,tint=(1,1,1,1),flare=0.0):
    # conical roof with a slight bell-cast flare at the eaves
    A0=ring_pts(c,r,c[2],seg); M=ring_pts(c,r*0.82,c[2]+h*0.12+flare,seg); tip=Vector((c[0],c[1],c[2]+h))
    for i in range(seg):
        j=(i+1)%seg
        b.face([A0[i],A0[j],M[j],M[i]],tint); b.face([M[i],M[j],tip],tint)
    return tip

# ------------------------------------------------------------------ windows (dark glass, some lit) -- pointed-arch quads placed just off a wall plane
def window(c,nrm,w,h,lit=False,arch=True):
    nrm=Vector(nrm).normalized(); up=Vector((0,0,1)); t=up.cross(nrm).normalized() if abs(nrm.z)<0.9 else Vector((1,0,0))
    o=Vector(c)+nrm*0.07
    b=bk('WindowLit' if lit else 'Window')
    pts=[o-t*w/2,o+t*w/2,o+t*w/2+up*h,o+up*(h+(w*0.55 if arch else 0)),o-t*w/2+up*h]
    b.face(pts,(1,1,1,1))
    # stone frame (sill + lintel band) for depth
    s=bk('StoneTrim')
    s.face([o-t*(w/2+0.25)-up*0.25+nrm*0.02,o+t*(w/2+0.25)-up*0.25+nrm*0.02,o+t*(w/2+0.25)+nrm*0.02,o-t*(w/2+0.25)+nrm*0.02],(0.9,0.9,0.88,1))

# ------------------------------------------------------------------ sculpted sea-stack crag: radial displacement with strata bands (overhangs) and gullies
def crag(name,cx,cy,ztop,rb,rt,seed,seg=200,nzr=110,zb=-18.0,lean=(0,0)):
    b=bk(name,1/6.0,True)
    rings=[]
    layers=[random.uniform(0.3,1.0) for _ in range(80)]
    for k in range(nzr+1):
        t=k/nzr; z=zb+(ztop-zb)*t
        prof=lerp(rb,rt,t**0.65)
        s=z/(5.0+3.0*(0.5+0.5*nz(z*0.02,seed*3)))+0.9*nz(z*0.04,seed); L=int(math.floor(s)); f=s-L
        band=4.2*layers[L%80]*(1-f)**0.45 - 2.1   # hard caps protrude over softer, eroded beds
        R=[]
        for i in range(seg):
            a=i/seg*math.tau; ca,sa=math.cos(a),math.sin(a)
            lob=prof*0.34*fbm(ca*1.3+seed,sa*1.3,z*0.010,4)
            gul=-prof*0.16*max(0,ridged(ca*3.4+seed,sa*3.4,z*0.016,3)-0.40)
            fine=1.2*fbm(ca*6+seed,sa*6,z*0.08,3)
            top=sstep(ztop-4,ztop,z)
            r=(prof+lob+gul+band*(1-top)+fine)*(1-0.10*top)
            R.append(Vector((cx+lean[0]*t+r*ca,cy+lean[1]*t+r*sa,z)))
        rings.append(R)
    for k in range(nzr):
        for i in range(seg):
            j=(i+1)%seg; p=[rings[k][i],rings[k][j],rings[k+1][j],rings[k+1][i]]
            z=p[0].z
            wet=sstep(4,-1,z); g=lerp(0.92,0.42,wet)*(0.85+0.15*nz(p[0].x*0.08,p[0].y*0.08,z*0.1))
            f=b.face(p,(g,g*0.97,g*0.92,1))
    # plateau cap
    cen=Vector((cx+lean[0],cy+lean[1],ztop+0.3))
    for i in range(seg):
        j=(i+1)%seg; b.face([rings[-1][i],rings[-1][j],cen],(0.8,0.78,0.7,1))
    return rings

# ------------------------------------------------------------------ castle (SlimeTrail design): irregular curtain on the crag rim, round towers, gatehouse,
# great hall, a tall square keep with corner bartizans, octagonal lantern and spire, and two slender spired towers.
TIPS=[]; LIT=[]; SMOKE=[]
ST='Stone'; RF='RoofSlate'
def merlons(p0,p1,z,T,h=1.6,w=1.3,gap=1.1):
    d=(p1-p0); L=d.length; ang=math.atan2(d.y,d.x); n=max(1,int(L/(w+gap)))
    for q in range(n):
        t=(q+0.5)/n; c=p0+d*t
        boxp(bk(ST),(c.x,c.y,z),w,T,h,ang,tint=(0.95,0.94,0.9,1))
def wall(p0,p1,zb,zt,T=3.0,crenel=True):
    p0=Vector((p0[0],p0[1],0)); p1=Vector((p1[0],p1[1],0)); d=p1-p0; L=d.length; ang=math.atan2(d.y,d.x); c=(p0+p1)/2
    boxp(bk(ST),(c.x,c.y,zb),L+0.4,T,zt-zb,ang,z0=zb,z1=zt)
    # corbel band (machicolation) just under the parapet, wider than the wall
    boxp(bk('StoneTrim'),(c.x,c.y,zt-1.2),L+0.6,T+1.0,1.2,ang,tint=(0.86,0.85,0.8,1))
    if crenel: merlons(p0,p1,zt,T+0.6)
    nrm=Vector((math.cos(ang-math.pi/2),math.sin(ang-math.pi/2),0))
    return nrm
def tower(x,y,zb,r,h,roof='cone',spire=2.4,slits=True,flag=True,seg=28):
    cylp(bk(ST),(x,y,zb),r,h,seg,z0=zb,z1=zb+h)
    cylp(bk('StoneTrim'),(x,y,zb+h-1.4),r+0.7,1.4,seg,tint=(0.86,0.85,0.8,1))
    top=zb+h
    if roof=='cone':
        tip=conep(bk(RF),(x,y,top),r+1.0,(r+1.0)*spire,seg,flare=0.4)
        TIPS.append((tip.x,tip.y,tip.z)) if flag else None
        # gold finial
        cylp(bk('Metal'),(tip.x,tip.y,tip.z-0.6),0.18,2.4,6)
    else:
        cylp(bk(ST),(x,y,top),r+0.7,0.2,seg)
        for i in range(10):
            a=i/10*math.tau; boxp(bk(ST),(x+(r+0.4)*math.cos(a),y+(r+0.4)*math.sin(a),top),1.2,0.8,1.6,a+math.pi/2,tint=(0.95,0.94,0.9,1))
    if slits:
        for zz in range(int(zb+6),int(top-4),7):
            for a in [random.uniform(0,6.28) for _ in range(3)]:
                n=Vector((math.cos(a),math.sin(a),0))
                window((x+n.x*r,y+n.y*r,zz),n,0.55,1.7,lit=random.random()<0.10)
    return top

# plateau polygon
poly=[]
NP=11
for i in range(NP):
    a=i/NP*math.tau+0.15; r=37+random.uniform(-3,3)
    poly.append((CX+r*math.cos(a),CY+r*math.sin(a)))
ZB=CTOP-1.0
for i in range(NP):
    p0=poly[i]; p1=poly[(i+1)%NP]
    wall(p0,p1,ZB-6,ZB+15)
    # arrow slits and a few windows along the curtain (outer face)
    d=Vector((p1[0]-p0[0],p1[1]-p0[1],0)); n=Vector((d.y,-d.x,0)).normalized()
    cc=Vector(((p0[0]+p1[0])/2,(p0[1]+p1[1])/2,0)); 
    if (cc-Vector((CX,CY,0))).dot(n)<0: n=-n
    for q in range(3):
        t=(q+1)/4; pp=Vector((p0[0],p0[1],0))+d*t+n*1.55
        window((pp.x,pp.y,ZB+7),n,0.6,1.8,lit=random.random()<0.15)
for i,(x,y) in enumerate(poly):
    r=random.uniform(4.2,5.8); h=random.uniform(24,31)
    tower(x,y,ZB-6,r,h+6,roof='cone' if i%3!=1 else 'flat',spire=random.uniform(1.9,2.7))
# gatehouse facing the town (toward -y/+x side, nearest the ridge)
ga=math.atan2(260-CY,62-CX)
gx,gy=CX+40*math.cos(ga),CY+40*math.sin(ga)
tn=Vector((-math.sin(ga),math.cos(ga),0))
for s in (-1,1):
    tower(gx+tn.x*6*s,gy+tn.y*6*s,ZB-8,4.6,34,spire=2.1)
boxp(bk(ST),(gx,gy,ZB-8),9,8,30,ga+math.pi/2)
window((gx+math.cos(ga)*4.1,gy+math.sin(ga)*4.1,ZB-7),(math.cos(ga),math.sin(ga),0),4.2,6.5,lit=False)
# great hall
hx,hy=CX-10,CY+14; hang=0.35
boxp(bk(ST),(hx,hy,ZB),32,14,17,hang,z0=ZB,z1=ZB+17)
e=Euler((0,0,hang))
def rot(v): v=Vector(v); v.rotate(e); return v
for s in (-1,1):
    n=rot((0,s,0))
    for q in range(7):
        p=Vector((hx,hy,0))+rot((-13+q*4.3,s*7,0))
        window((p.x,p.y,ZB+5),n,1.6,6.5,lit=random.random()<0.35)
        bp=Vector((hx,hy,0))+rot((-15+q*4.3,s*7.6,0)); boxp(bk(ST),(bp.x,bp.y,ZB),1.4,1.6,14,hang)   # buttresses
# hall roof: steep gable
r0=[rot(v)+Vector((hx,hy,ZB+17)) for v in [(-16.6,-7.8,0),(16.6,-7.8,0),(16.6,7.8,0),(-16.6,7.8,0)]]
rr=[rot(v)+Vector((hx,hy,ZB+17)) for v in [(-16.6,0,11),(16.6,0,11)]]
bk(RF).face([r0[0],r0[1],rr[1],rr[0]]); bk(RF).face([r0[2],r0[3],rr[0],rr[1]])
bk(ST).face([r0[1],r0[2],rr[1]]); bk(ST).face([r0[3],r0[0],rr[0]])
# keep: square tower with buttresses, bartizans, octagonal lantern and spire
kx,ky=CX+8,CY-4; KH=50; ka=0.62
boxp(bk(ST),(kx,ky,ZB),19,19,KH,ka,z0=ZB,z1=ZB+KH)
ek=Euler((0,0,ka))
def rk(v): v=Vector(v); v.rotate(ek); return v+Vector((kx,ky,0))
for (sx,sy) in [(-1,-1),(1,-1),(1,1),(-1,1)]:
    c=rk((sx*9.5,sy*9.5,0)); boxp(bk(ST),(c.x,c.y,ZB),3.2,3.2,KH-10,ka)
    # bartizan turret cantilevered at the corner
    c2=rk((sx*10.4,sy*10.4,0)); conep(bk(ST),(c2.x,c2.y,ZB+KH-12),0.4,0.01,12) if False else None
    cylp(bk(ST),(c2.x,c2.y,ZB+KH-8),2.6,9,16,r2=2.6)
    cylp(bk(ST),(c2.x,c2.y,ZB+KH-11),0.8,3,16,r2=2.6)
    tip=conep(bk(RF),(c2.x,c2.y,ZB+KH+1),3.2,10,16,flare=0.3); TIPS.append((tip.x,tip.y,tip.z))
boxp(bk('StoneTrim'),(kx,ky,ZB+KH-1.4),21,21,1.4,ka,tint=(0.86,0.85,0.8,1))
for (sx,sy) in [(-1,0),(1,0),(0,-1),(0,1)]:
    n=rk((sx,sy,0))-Vector((kx,ky,0))
    for row in range(4):
        for col in (-1,0,1):
            p=rk((sx*9.55+(col*4 if sx==0 else 0),sy*9.55+(col*4 if sy==0 else 0),0))
            window((p.x,p.y,ZB+12+row*9),n,1.2,3.4,lit=random.random()<0.18)
# merlons on the keep parapet
for i in range(4):
    a0=rk(((-1,1,1,-1)[i]*10.5,(-1,-1,1,1)[i]*10.5,0)); a1=rk(((-1,1,1,-1)[(i+1)%4]*10.5,(-1,-1,1,1)[(i+1)%4]*10.5,0))
    merlons(a0,a1,ZB+KH,1.2)
lz=ZB+KH
cylp(bk(ST),(kx,ky,lz),7.2,13,8)
for i in range(8):
    a=(i+0.5)/8*math.tau; n=Vector((math.cos(a),math.sin(a),0)); window((kx+n.x*6.8,ky+n.y*6.8,lz+3),n,1.3,5.0,lit=i%3==0)
cylp(bk('StoneTrim'),(kx,ky,lz+12),8.0,1.2,8,tint=(0.86,0.85,0.8,1))
tip=conep(bk(RF),(kx,ky,lz+13.2),8.2,30,8,flare=0.6); TIPS.append((tip.x,tip.y,tip.z))
cylp(bk('Metal'),(tip.x,tip.y,tip.z-0.8),0.25,4.0,6)
for (sx,sy) in [(-1,-1),(1,-1),(1,1),(-1,1)]:   # pinnacles
    c=rk((sx*6.2,sy*6.2,0)); conep(bk(RF),(c.x,c.y,lz+13.2),1.0,7,8)
KEEPTOP=tip.z
# two slender spired towers (asymmetric silhouette)
tower(CX-22,CY-12,ZB,5.4,58,spire=3.2,seg=32)
tower(CX+24,CY+16,ZB,4.2,44,spire=3.4)
tower(CX-4,CY+26,ZB,3.6,36,spire=3.6)
# chapel with a needle spire
cxh,cyh=CX+20,CY-22
boxp(bk(ST),(cxh,cyh,ZB),16,9,13,1.2)
ec=Euler((0,0,1.2)); 
def rc(v): v=Vector(v); v.rotate(ec); return v+Vector((cxh,cyh,ZB+13))
q0=[rc(v) for v in [(-8.4,-5,0),(8.4,-5,0),(8.4,5,0),(-8.4,5,0)]]; qq=[rc((-8.4,0,8)),rc((8.4,0,8))]
bk(RF).face([q0[0],q0[1],qq[1],qq[0]]); bk(RF).face([q0[2],q0[3],qq[0],qq[1]]); bk(ST).face([q0[1],q0[2],qq[1]]); bk(ST).face([q0[3],q0[0],qq[0]])
ct=rc((7,0,0)); boxp(bk(ST),(ct.x,ct.y,ZB),5,5,26,1.2); tip=conep(bk(RF),(ct.x,ct.y,ZB+26),3.8,16,4); TIPS.append((tip.x,tip.y,tip.z))
print('CASTLE top',KEEPTOP,'tips',len(TIPS))

# ------------------------------------------------------------------ crags
crag('Cliff',CX,CY,CTOP,64,47,1.7,seg=240,nzr=130)
crag('Cliff',IX,IY,ITOP,24,16,4.2,seg=120,nzr=60)
crag('Cliff',-30,205,16,9,5,7.7,seg=64,nzr=24)
crag('Cliff',-128,420,26,13,8,2.9,seg=72,nzr=30)
# lighthouse / sea tower on the islet
tower(IX,IY,ITOP-1,4.6,30,spire=2.0)
for i in range(6):
    a=i/6*math.tau; n=Vector((math.cos(a),math.sin(a),0)); window((IX+n.x*4.55,IY+n.y*4.55,ITOP+22),n,1.4,2.6,lit=True)

# ------------------------------------------------------------------ aqueduct: two tiers of round arches (upper tier doubled) from the crag to the islet
def arch_span(p0,p1,zs,r,ztop,T,seg=14):
    # one bay: spandrel faces both sides + soffit; p0,p1 are pier faces along the line
    d=(p1-p0); L=d.length; u=d.normalized(); n=Vector((-u.y,u.x,0))
    c=(p0+p1)/2; r=L/2
    arc=[c+u*(-r*math.cos(math.pi*i/seg))+Vector((0,0,zs+r*math.sin(math.pi*i/seg))) for i in range(seg+1)]
    b=bk(ST)
    for s in (-1,1):
        off=n*(T/2*s)
        for i in range(seg):
            a0=arc[i]+off; a1=arc[i+1]+off
            t0=Vector((a0.x,a0.y,ztop)); t1=Vector((a1.x,a1.y,ztop))
            pts=[a0,a1,t1,t0] if s>0 else [a1,a0,t0,t1]
            b.face(pts,lambda v: grime(v.z,zs-r-14,ztop,v.x,v.y))
    for i in range(seg):
        a0=arc[i]; a1=arc[i+1]
        b.face([a0-n*T/2,a1-n*T/2,a1+n*T/2,a0+n*T/2],(0.7,0.68,0.64,1))
def arcade(P0,P1,zbase,tiers):
    P0=Vector((P0[0],P0[1],0)); P1=Vector((P1[0],P1[1],0)); D=P1-P0; L=D.length; u=D.normalized(); ang=math.atan2(u.y,u.x)
    for (z0,z1,span,pier,T) in tiers:
        n=max(1,round(L/span)); bay=L/n
        for q in range(n+1):
            c=P0+u*(q*bay)
            boxp(bk(ST),(c.x,c.y,z0),pier,T+0.6,(z1-z0)-bay/2*0.0 if False else (z1-(bay-pier)/2-z0),ang,z0=z0,z1=z1)
            # string course
        for q in range(n):
            a=P0+u*(q*bay+pier/2); b=P0+u*((q+1)*bay-pier/2)
            arch_span(a,b,z1-(bay-pier)/2,0,z1,T)
        c=(P0+P1)/2; boxp(bk('StoneTrim'),(c.x,c.y,z1),L+2,T+1.2,1.0,ang,tint=(0.84,0.83,0.78,1))
    # channel parapets on the top deck
    zt=tiers[-1][1]+1.0; c=(P0+P1)/2
    for s in (-1,1):
        pc=c+Vector((-u.y,u.x,0))*s*(tiers[-1][4]/2)
        boxp(bk(ST),(pc.x,pc.y,zt),L+1,0.6,1.3,ang)
AQ0=(CX-62,CY-10); AQ1=(IX+18,IY+4)
arcade(AQ0,AQ1,-8,[(-8,22,12.0,3.4,5.0),(23,41,6.0,1.8,4.0)])
print('AQUEDUCT len',math.hypot(AQ1[0]-AQ0[0],AQ1[1]-AQ0[1]))

# ------------------------------------------------------------------ terraced town on the ridge's sea-facing flank
def x_at(level_h,y):
    # bisection on the raw (unterraced) flank: height rises toward the crest
    lo=xc(y)-Wf(y); hi=xc(y)
    if H(lo,y,False)>level_h or H(hi,y,False)<level_h: return None
    for _ in range(30):
        m=(lo+hi)/2
        if H(m,y,False)<level_h: lo=m
        else: hi=m
    return (lo+hi)/2
houses=0; ROOFT=[(0.95,0.55,0.38,1),(0.85,0.45,0.30,1),(0.62,0.40,0.32,1),(1.0,0.66,0.48,1),(0.55,0.56,0.60,1),(0.48,0.36,0.30,1),(0.9,0.72,0.55,1)]
WALLT=[(1.0,0.93,0.80,1),(0.95,0.86,0.72,1),(0.88,0.80,0.70,1),(1.0,0.97,0.9,1),(0.85,0.74,0.62,1),(0.78,0.70,0.62,1)]
def house(x,y,z,w,d,h,rz,roofh,front):
    if KITMODE:
        HOUSEP.append((x,y,z,w,d,h,rz)); return
    e=Euler((0,0,rz)); O=Vector((x,y,z))
    def P(a,b,c): v=Vector((a,b,c)); v.rotate(e); return v+O
    wt=random.choice(WALLT); wb=bk('Plaster',0.5)
    gz=lambda zz: tuple(min(1.0,c*lerp(0.62,1.0,sstep(z-2,z+3.5,zz))) for c in wt[:3])+(1,)
    C=[P(-w/2,-d/2,-3),P(w/2,-d/2,-3),P(w/2,d/2,-3),P(-w/2,d/2,-3),P(-w/2,-d/2,h),P(w/2,-d/2,h),P(w/2,d/2,h),P(-w/2,d/2,h)]
    for f in [(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
        wb.face([C[i] for i in f],lambda v: gz(v.z))
    # gable ends + roof (ridge along local x)
    G1=[P(-w/2,-d/2,h),P(-w/2,d/2,h),P(-w/2,0,h+roofh)]; G2=[P(w/2,d/2,h),P(w/2,-d/2,h),P(w/2,0,h+roofh)]
    wb.face(G1[::-1],wt); wb.face(G2[::-1],wt)
    o=0.45; rt=random.choice(ROOFT); rb=bk('RoofClay' if rt[2]<0.55 or random.random()<0.6 else 'RoofSlate')
    R=[P(-w/2-o,-d/2-o,h-0.3),P(w/2+o,-d/2-o,h-0.3),P(w/2+o,0,h+roofh),P(-w/2-o,0,h+roofh),P(-w/2-o,d/2+o,h-0.3),P(w/2+o,d/2+o,h-0.3)]
    rb.face([R[0],R[1],R[2],R[3]],rt); rb.face([R[3],R[2],R[5],R[4]],rt)
    # chimney
    cxp=random.uniform(-w/3,w/3); cyp=random.choice([-1,1])*d*0.22
    cp=P(cxp,cyp,0); boxp(bk('Plaster'),(cp.x,cp.y,z+h-0.5),0.8,0.8,roofh+1.6,rz,tint=(0.7,0.66,0.6,1))
    if random.random()<0.07: SMOKE.append((cp.x,cp.y,z+h+roofh+1.2))
    # windows + door on the front (local -y side faces 'front')
    fn=P(0,-1,0)-P(0,0,0)
    floors=max(1,int(h/3.1))
    nwin=max(1,int(w/2.3))
    for fl in range(floors):
        for k in range(nwin):
            px=-w/2+(k+0.5)*w/nwin
            if fl==0 and k==nwin//2:
                p=P(px,-d/2,0); window((p.x,p.y,z+0.0),fn,1.1,2.1,lit=False,arch=True)
            else:
                p=P(px,-d/2,0); window((p.x,p.y,z+0.9+fl*3.1),fn,0.75,1.25,lit=random.random()<0.16,arch=False)
    # side windows
    for s in (-1,1):
        sn=P(s,0,0)-P(0,0,0); p=P(s*w/2,0,0)
        if random.random()<0.6: window((p.x,p.y,z+1.0+(floors-1)*3.1),sn,0.7,1.1,lit=random.random()<0.12,arch=False)

walls=bk(ST)
levels=range(1,int(86/STEP)+1)
for L in levels:
    lvl=L*STEP
    ys=[y for y in [78+i*2.5 for i in range(int((292-78)/2.5)+1)]]
    prev=None; row=[]
    for y in ys:
        xl=x_at((L-1+0.80)*STEP,y); xh=x_at((L-1+0.97)*STEP,y)
        if xl is None or xh is None or city_mask(xl,y)<0.5: 
            if row: row.append(None)
            continue
        row.append((y,xl,xh))
    # retaining wall strip for this level
    seg=[]
    for it in row+[None]:
        if it is None:
            if len(seg)>=2:
                for a,b2 in zip(seg[:-1],seg[1:]):
                    y0,xl0,xh0=a; y1,xl1,xh1=b2
                    zb=lvl-STEP-1.0; zt=lvl+0.9
                    pa=[Vector((xl0-0.6,y0,zb)),Vector((xl1-0.6,y1,zb)),Vector((xl1-0.3,y1,zt)),Vector((xl0-0.3,y0,zt))]
                    walls.face(pa,lambda v,zb=zb,zt=zt: grime(v.z,zb,zt,v.x,v.y))
                    # re-grime by vertex
                    for l in walls.bm.faces[-1].loops if False else []: pass
                    walls.face([Vector((xl0-0.3,y0,zt)),Vector((xl1-0.3,y1,zt)),Vector((xh1+0.8,y1,zt)),Vector((xh0+0.8,y0,zt))],(0.85,0.83,0.78,1))
            seg=[]
        else: seg.append(it)
    # houses on platform L (between this level's top edge and the next wall)
    y=80.0+random.uniform(0,4)
    while y<290:
        w=random.uniform(5.0,9.0); d=random.uniform(4.5,6.5)
        yc=y+w/2
        xh=x_at((L-1+0.97)*STEP,yc); xn=x_at((L+0.80)*STEP,yc)
        if xh is None:
            y+=3; continue
        if xn is None: xn=xh+14
        avail=xn-xh-1.6
        if avail>=d and city_mask(xh+1,yc)>0.7 and math.hypot(xh-CX,yc-CY)>70:
            hh=random.choice([4.2,6.4,6.4,8.6,9.4])+random.uniform(-0.3,0.4)
            xcn=xh+1.5+d/2
            house(xcn,yc,lvl,w,d,hh,math.pi/2*0+math.pi/2-math.pi/2,random.uniform(2.4,4.2),None) if False else house(xcn,yc,lvl,d,w,hh,0.0,random.uniform(2.6,4.2),None) if False else None
            # orient: front faces -x (toward the cove and the sun side). local -y -> world -x  => rz = -pi/2
            house(xcn,yc,lvl,w,d,hh,-math.pi/2+random.uniform(-0.03,0.03),random.uniform(2.4,4.0),None)
            houses+=1
            if avail>=2*d+3 and random.random()<0.7:
                hh2=hh+random.uniform(1.5,3.5)
                house(xcn+d+1.2,yc+random.uniform(-1,1),lvl,w*random.uniform(0.8,1.1),d,hh2,-math.pi/2,random.uniform(2.6,4.2),None); houses+=1
        y+=w+random.uniform(0.6,2.8)
# church with bell tower mid-town
chy=180; chl=4; chx=x_at((chl-1+0.97)*STEP,chy)
if chx and not KITMODE:
    boxp(bk('Plaster'),(chx+8,chy,chl*STEP),9,18,11,0,tint=(1,0.95,0.85,1))
    tower(chx+8,chy-11,chl*STEP,3.0,26,spire=3.6,flag=False)
print('HOUSES',houses,'SMOKE',len(SMOKE))

# ------------------------------------------------------------------ terrain: far mesh + near/town patch (1.25 m) + displaced foreground ground patch (0.3 m)
NEAR=(-170,190,0,360)
def splat(x,y,z,nzv):
    rock=max(0.0,min(1.0,(0.86-nzv)*5.0)); rock=max(rock,sstep(3,-2,z))
    town=city_mask(x,y)
    earth=max(0.0,min(1.0,nz(x*0.02,y*0.02,3.0)*1.4+0.25))*(1-rock)
    earth=max(earth,town*(1-rock))
    grass=max(0.0,1-rock-earth)
    return (grass,rock,earth,1.0)
def grid_mesh(name,xs,ys,hf):
    b=bk(name,1/4.0,True)
    bm=b.bm; V={}
    for j,y in enumerate(ys):
        for i,x in enumerate(xs): V[i,j]=bm.verts.new((x,y,hf(x,y)))
    for j in range(len(ys)-1):
        for i in range(len(xs)-1): bm.faces.new([V[i,j],V[i+1,j],V[i+1,j+1],V[i,j+1]])
    bm.normal_update()
    for f in bm.faces:
        for l in f.loops:
            p=l.vert.co; l[b.col]=splat(p.x,p.y,p.z,l.vert.normal.z)
    return b
def warp(n,a,b,pw):
    out=[]
    for i in range(n+1):
        u=i/n; out.append(a+(b-a)*u**pw)
    return out
xsF=[-2600+(5600)*((i/220-0.5)*2)**3*0.5+2800-2600 if False else 0 for i in range(1)]
def symw(n,lo,hi,c,pw):
    out=[]
    for i in range(n+1):
        u=i/n*2-1; s=math.copysign(abs(u)**pw,u)
        out.append(c+(hi-c if s>0 else c-lo)*s)
    return out
xsF=symw(230,-2600,3200,10,2.2); ysF=warp(230,-120,3600,2.0)
def Hfar(x,y):
    h=H(x,y,False)
    inn=sstep(NEAR[0],NEAR[0]+8,x)*sstep(NEAR[1],NEAR[1]-8,x)*sstep(NEAR[2],NEAR[2]+8,y)*sstep(NEAR[3],NEAR[3]-8,y)
    return h-3.0*inn
grid_mesh('TerrainFar',xsF,ysF,Hfar)
DP=(-24,24,10,64)
dispimg=None
try:
    dispimg=bpy.data.images.load(A+'tex/dry_ground_rocks/dry_ground_rocks_displacement_2k.jpg')
    DW,DH=dispimg.size; DPX=list(dispimg.pixels[:])
except Exception as ex: print('NO DISP',ex)
def dsample(u,v):
    if not dispimg: return 0.5
    x=int((u%1.0)*DW)%DW; y=int((v%1.0)*DH)%DH; return DPX[(y*DW+x)*4]
def Hnear(x,y):
    h=H(x,y,True)
    inn=sstep(DP[0],DP[0]+3,x)*sstep(DP[1],DP[1]-3,x)*sstep(DP[2],DP[2]+3,y)*sstep(DP[3],DP[3]-3,y)
    return h-1.2*inn
xsN=[NEAR[0]+i*1.25 for i in range(int((NEAR[1]-NEAR[0])/1.25)+1)]; ysN=[NEAR[2]+i*1.25 for i in range(int((NEAR[3]-NEAR[2])/1.25)+1)]
grid_mesh('TerrainNear',xsN,ysN,Hnear)
def Hdisp(x,y):
    h=H(x,y,True); edge=sstep(DP[0],DP[0]+2.5,x)*sstep(DP[1],DP[1]-2.5,x)*sstep(DP[2],DP[2]+2.5,y)*sstep(DP[3],DP[3]-2.5,y)
    return h+edge*(dsample(x/4.0,y/4.0)-0.5)*0.35
xsD=[DP[0]+i*0.3 for i in range(int((DP[1]-DP[0])/0.3)+1)]; ysD=[DP[2]+i*0.3 for i in range(int((DP[3]-DP[2])/0.3)+1)]
gd=grid_mesh('GroundNear',xsD,ysD,Hdisp)

# ------------------------------------------------------------------ scanned CC0 rocks and plants (Poly Haven)
def recentre(o):
    bb=[o.matrix_world@Vector(c) for c in o.bound_box]
    mn=Vector((min(v.x for v in bb),min(v.y for v in bb),min(v.z for v in bb))); mx=Vector((max(v.x for v in bb),max(v.y for v in bb),max(v.z for v in bb)))
    o.data.transform(o.matrix_world); o.matrix_world=Matrix.Identity(4)
    c=Vector(((mn.x+mx.x)/2,(mn.y+mx.y)/2,mn.z)); o.data.transform(Matrix.Translation(-c)); o.parent=None
    return mx-mn
def decim(o,target):
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=0.0005); bm.to_mesh(o.data); bm.free()
    for _ in range(2): _decim1(o,target)
def _decim1(o,target):
    t=sum(len(p.vertices)-2 for p in o.data.polygons)
    if t<=target*1.15: return
    m=o.modifiers.new('d','DECIMATE'); m.ratio=target/t
    with bpy.context.temp_override(object=o,active_object=o,selected_objects=[o],selected_editable_objects=[o]):
        bpy.ops.object.modifier_apply(modifier='d')
    print('DECIM',o.name,t,'->',sum(len(p.vertices)-2 for p in o.data.polygons))
def load_kit(path,target):
    objs=[o for o in imp(path) if o.type=='MESH']
    for o in objs: recentre(o); decim(o,target); o.location=(0,0,-2000)
    return objs
NB=load_kit(A+'models/namaqualand_boulder_02/namaqualand_boulder_02_2k.gltf',14000)
RF1=load_kit(A+'models/rock_face_01/rock_face_01_2k.gltf',6000)
SCR=load_kit(A+'models/boulder_01/boulder_01_1k.gltf',700)
DB=load_kit(A+'models/dry_branches_medium_01/dry_branches_medium_01_1k.gltf',2500)
GR=load_kit(A+'models/grass_medium_02/grass_medium_02_1k.gltf',1800)
SH=load_kit(A+'models/shrub_04/shrub_04_1k.gltf',5000)
def put(src,loc,rz=0,s=1.0,tilt=(0,0)):
    o=src.copy(); o.data=src.data; sc.collection.objects.link(o); placed.append(o)
    o.location=loc; o.rotation_euler=(tilt[0],tilt[1],rz); o.scale=(s,s,s) if not isinstance(s,tuple) else s; return o
# foreground boulders (hero near rock, real scanned displacement)
FG=[(-7,24,5.5),(6,21,4.2),(12,34,6.5),(-12,40,7.0),(1,46,4.8),(-3,31,3.0),(9,50,5.5),(-18,52,8.0),(18,44,6.5),(-26,34,8.5),(25,28,7.5),(-34,56,9.0),(34,54,8.0),(0,60,4.0),(-6,58,3.2)]
for (x,y,s) in FG:
    put(NB[0],(x,y,H(x,y)-0.4*s),random.uniform(0,6.28),s)
# scree: small broken rocks in the foreground, between the boulders and along the ledge rim
for k in range(170):
    x=random.uniform(-30,30); y=random.uniform(12,66)
    put(SCR[0],(x,y,H(x,y)-0.15),random.uniform(0,6.28),random.uniform(0.25,1.1),(random.uniform(-.4,.4),random.uniform(-.4,.4)))
for k in range(70):
    a=random.uniform(math.pi*0.5,math.pi*1.6); rr=random.uniform(62,74); x=CX+math.cos(a)*rr; y=CY+math.sin(a)*rr
    put(SCR[0],(x,y,random.uniform(-1.5,1.0)),random.uniform(0,6.28),random.uniform(2.0,5.0))
# overhanging rock faces around the crag foot and the ridge toe (scanned)
for k in range(14):
    a=random.uniform(math.pi*0.55,math.pi*1.55); x=CX+math.cos(a)*62; y=CY+math.sin(a)*62
    put(RF1[0],(x,y,random.uniform(-6,30)),a+math.pi/2+random.uniform(-.4,.4),(4.5,4.5,5.5))
for k in range(12):
    y=random.uniform(110,290); x=xc(y)-Wf(y)+random.uniform(2,12)
    put(RF1[0],(x,y,-4+random.uniform(0,6)),random.uniform(0,6.28),(3.0,3.0,3.4))
# dry brush and grass in the foreground and among the rocks
for k in range(60):
    x=random.uniform(-24,24); y=random.uniform(14,66)
    put(GR[k%len(GR)],(x,y,H(x,y)-0.15),random.uniform(0,6.28),random.uniform(1.2,2.2))
for k in range(22):
    x=random.uniform(-26,26); y=random.uniform(18,70)
    put(DB[k%len(DB)],(x,y,H(x,y)-0.2),random.uniform(0,6.28),random.uniform(1.2,2.0))
for k in range(16):
    x=random.uniform(-60,60); y=random.uniform(30,95)
    if H(x,y)>40: put(SH[0],(x,y,H(x,y)-0.3),random.uniform(0,6.28),random.uniform(1.6,3.0))

# ------------------------------------------------------------------ trees (impostors in three.js): ridge back, crest, far hills, a few town gardens
trees=[]
for k in range(9000):
    x=random.uniform(-200,1600); y=random.uniform(60,2200)
    z=H(x,y,False)
    if z<8: continue
    if x<xc(y)+12 and y<420: continue
    if math.hypot(x-CX,y-CY)<75: continue
    if nz(x*0.01,y*0.01,7.0)<-0.05: continue
    trees.append([round(x,1),round(z,1),round(-y,1),round(0.7+random.random()*0.6,2)])
    if len(trees)>1500: break

# ------------------------------------------------------------------ build meshes from buckets, UVs by world projection
def bucket_obj(b):
    me=bpy.data.meshes.new(b.name); b.bm.normal_update(); b.bm.to_mesh(me); b.bm.free()
    o=bpy.data.objects.new(b.name,me); sc.collection.objects.link(o); me.materials.append(mat(b.name if not b.name.startswith('Terrain') and b.name!='GroundNear' else 'Terrain'))
    uv=me.uv_layers.new(name='UVMap'); s=b.uvs
    if b.name=='Cliff':
        # cylindrical-ish: horizontal coordinate from position along the dominant horizontal axis, vertical = z (keeps strata level)
        for poly in me.polygons:
            n=poly.normal
            for li in poly.loop_indices:
                p=me.vertices[me.loops[li].vertex_index].co
                hz=p.y if abs(n.x)>abs(n.y) else p.x
                uv.data[li].uv=(hz*s, p.z*s) if abs(n.z)<0.75 else (p.x*s,p.y*s)
    else:
        for poly in me.polygons:
            n=poly.normal
            for li in poly.loop_indices:
                p=me.vertices[me.loops[li].vertex_index].co
                if abs(n.z)>0.6 and not b.name.startswith('Roof'): uv.data[li].uv=(p.x*s,p.y*s)
                elif b.name.startswith('Roof'):
                    # roof: u along the eave, v up the slope
                    t=Vector((n.y,-n.x,0)).normalized() if abs(n.z)<0.999 else Vector((1,0,0))
                    uv.data[li].uv=(p.dot(t)*s,(p.z/ max(0.2,math.sqrt(max(1e-4,1-n.z*n.z))))*s*0+ (p.x*n.x+p.y*n.y)*-s*0+ p.z*s/ max(0.25,math.sqrt(max(1e-4,1-n.z*n.z))))
                elif abs(n.x)>abs(n.y): uv.data[li].uv=(p.y*s,p.z*s)
                else: uv.data[li].uv=(p.x*s,p.z*s)
    smooth=b.smooth
    for p in me.polygons: p.use_smooth=smooth
    return o
UVS={'Stone':0.5,'StoneTrim':0.5,'Plaster':0.45,'RoofClay':0.55,'RoofSlate':0.5,'Window':1.0,'WindowLit':1.0,'Metal':1.0}
for n,b in list(B.items()):
    if n in UVS: b.uvs=UVS[n]
    o=bucket_obj(b); print('BUCKET',n,len(o.data.polygons))
# remove kit sources, realise linked copies, join per material set
for o in [o for o in bpy.data.objects if o.type=='MESH' and o.location.z<-1000]: bpy.data.objects.remove(o,do_unlink=True)
for o in [o for o in bpy.data.objects if o.type!='MESH']: bpy.data.objects.remove(o,do_unlink=True)
for o in placed: o.data=o.data.copy()
groups={}
for o in placed: groups.setdefault(tuple(sorted(m.name for m in o.data.materials)),[]).append(o)
for key,objs in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
    bpy.ops.object.join()
    objs[0].name='Scan_'+key[0]
tri=0
for o in bpy.data.objects:
    if o.type=='MESH':
        t=sum(len(p.vertices)-2 for p in o.data.polygons); tri+=t; print('OBJ',o.name,t,[m.name for m in o.data.materials],len(o.data.color_attributes))
print('TRIS',tri,'TREES',len(trees))
T3=lambda p:[round(p[0],2),round(p[2],2),round(-p[1],2)]
meta={'trees':trees,'flags':[T3(p) for p in TIPS],'smoke':[T3(p) for p in SMOKE],'cam':T3(CAM),'castle':T3((CX,CY,CTOP)),'keepTop':round(KEEPTOP,1),'islet':T3((IX,IY,ITOP+30)),'tris':tri}
json.dump(meta,open(os.path.join(os.path.dirname(OUT),'menu5-meta.json'),'w'))
if not os.environ.get('M5_NOEXPORT'): bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_yup=True,export_animations=False,export_image_format='JPEG',export_jpeg_quality=90,export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True)
print('DONE')
