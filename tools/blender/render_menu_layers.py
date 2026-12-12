
# render_menu_layers.py -- b3-menu: path-traced (Cycles) parallax layers of the menu scene.
# Builds the scene with build_menu5.py (no glTF export), gives every surface a real PBR node material from the CC0 Poly Haven
# sources, then renders 4 layers: L0 sky, L1 far (castle, sea stack, islet, aqueduct, sea, far coast), L2 mid (terraced town,
# ridge), L3 near (boulders, scree, dry grass). Nearer layers use the farther ones as holdouts so shadows and reflections stay.
import bpy, os, sys, math, json, random
from mathutils import Vector, Euler
os.environ['M5_NOEXPORT']='1'; os.environ['M5_KIT']='1'
ARGV=sys.argv[sys.argv.index('--')+1:]
OUTDIR=ARGV[0]; PCT=int(ARGV[1]) if len(ARGV)>1 else 100; SAMPLES=int(ARGV[2]) if len(ARGV)>2 else 64; ONLY=ARGV[3].split(',') if len(ARGV)>3 else ['L0','L1','L2','L3']
BUILD='/workspace/projects/if-i-could-die/wt-menu/tools/blender/build_menu5.py'
sys.argv=[sys.argv[0],'--','/tmp/m5_unused.glb']
exec(compile(open(BUILD).read(),BUILD,'exec'))
import bmesh
sc=bpy.context.scene
A='/workspace/projects/if-i-could-die/assets-src/ph/'
# ------------------------------------------------------------ grab, don't make: ready-made CC0 scans/kits + TRELLIS.2 generated props
TR='/workspace/projects/if-i-could-die/assets-src/trellis/'
def kitimp(path):
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path)
    new=[o for o in bpy.data.objects if o not in before]; ms=[o for o in new if o.type=='MESH']
    for o in ms: o.data.transform(o.matrix_world); o.matrix_world.identity(); o.parent=None
    for o in new:
        if o.type!='MESH': bpy.data.objects.remove(o,do_unlink=True)
    if len(ms)>1:
        bpy.ops.object.select_all(action='DESELECT')
        for o in ms: o.select_set(True)
        bpy.context.view_layer.objects.active=ms[0]; bpy.ops.object.join()
    o=ms[0]
    bb=[Vector(c) for c in o.bound_box]; mn=Vector((min(v.x for v in bb),min(v.y for v in bb),min(v.z for v in bb))); mx=Vector((max(v.x for v in bb),max(v.y for v in bb),max(v.z for v in bb)))
    o.data.transform(Matrix.Translation(-Vector(((mn.x+mx.x)/2,(mn.y+mx.y)/2,mn.z)))); o.location=(0,0,-5000)
    o['size']=list(mx-mn); return o
def kitdecim(o,target):
    t0=sum(len(p.vertices)-2 for p in o.data.polygons)
    if t0>target:
        m=o.modifiers.new('d','DECIMATE'); m.ratio=target/t0
        with bpy.context.temp_override(object=o,active_object=o,selected_objects=[o],selected_editable_objects=[o]): bpy.ops.object.modifier_apply(modifier='d')
    print('KIT',o.name,t0,'->',sum(len(p.vertices)-2 for p in o.data.polygons),[round(v,1) for v in o['size']],flush=True)
INST=[]
def inst(src,loc,rz=0.0,s=(1,1,1),tilt=(0,0),L='L1'):
    o=src.copy(); o.location=loc; o.rotation_euler=(tilt[0],tilt[1],rz); o.scale=s; INST.append((o,L)); return o
# 1) remove the procedural castle and islet tower faces; ready-made models replace them
def drop_faces(o,pred):
    bm=bmesh.new(); bm.from_mesh(o.data); dele=[f for f in bm.faces if pred(o.matrix_world@f.calc_center_median())]
    bmesh.ops.delete(bm,geom=dele,context='FACES'); bm.to_mesh(o.data); bm.free()
oncastle=lambda p: (math.hypot(p.x-CX,p.y-CY)<47 and p.z>CTOP-9) or (math.hypot(p.x-IX,p.y-IY)<9 and p.z>ITOP-3)
for n in ('Stone','StoneTrim','RoofSlate','Window','WindowLit','Metal'):
    o=bpy.data.objects.get(n)
    if o: drop_faces(o,oncastle)
KTIPS=[]
# 2) castle: Poly Haven modular_fort_01 (CC0) curtain walls and round towers on the crag rim, TRELLIS.2 keep in the ward
fort={}
before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=A+'models/modular_fort_01/modular_fort_01_2k.gltf')
for o in [o for o in bpy.data.objects if o not in before]:
    if o.type!='MESH': continue
    o.data.transform(o.matrix_world); o.matrix_world.identity(); o.parent=None
    bb=[Vector(c) for c in o.bound_box]; mn=Vector((min(v.x for v in bb),min(v.y for v in bb),min(v.z for v in bb))); mx=Vector((max(v.x for v in bb),max(v.y for v in bb),max(v.z for v in bb)))
    o.data.transform(Matrix.Translation(-Vector(((mn.x+mx.x)/2,(mn.y+mx.y)/2,mn.z)))); o.location=(0,0,-5000); o['size']=list(mx-mn)
    fort[o.name.replace('modular_fort_01_','')]=o
for o in [o for o in bpy.data.objects if o not in before and o.type!='MESH']: bpy.data.objects.remove(o,do_unlink=True)
print('FORT',sorted(fort.keys()),flush=True)
tw=fort.get('tower_round'); wl=fort.get('wall_thick_straight_01')
ZB=CTOP-1.5
if tw and wl:
    TH=tw['size'][2]; WLL=max(wl['size'][0],wl['size'][1]); WX=wl['size'][0]>=wl['size'][1]
    for i,(x,y) in enumerate(poly):
        s=random.uniform(0.62,0.8); tall=random.uniform(2.0,2.6)
        inst(tw,(x,y,ZB-5),random.uniform(0,6.28),(s,s,tall*s))
        KTIPS.append((x,y,ZB-5+TH*tall*s))
    for i in range(len(poly)):
        a=poly[i]; b2=poly[(i+1)%len(poly)]; L=math.hypot(b2[0]-a[0],b2[1]-a[1]); ang=math.atan2(b2[1]-a[1],b2[0]-a[0]); n=max(1,round(L/WLL))
        for q in range(n):
            t=(q+0.5)/n; x=a[0]+(b2[0]-a[0])*t; y=a[1]+(b2[1]-a[1])*t
            inst(wl,(x,y,ZB-4),ang if WX else ang-math.pi/2,((L/n/WLL*1.03,1.0,1.5) if WX else (1.0,L/n/WLL*1.03,1.5)))
    # islet sea tower
    inst(tw,(IX,IY,ITOP-2),0.3,(0.75,0.75,1.9)); KTIPS.append((IX,IY,ITOP-2+TH*1.9))
KEEP=None
if os.path.exists(TR+'keep.glb'):
    KEEP=kitimp(TR+'keep.glb'); kitdecim(KEEP,250000)
    sk=92.0/KEEP['size'][2]
    inst(KEEP,(CX+4,CY+2,CTOP-3),-0.17,(sk,sk,sk))
    KTIPS.append((CX+4,CY+2,CTOP-3+92))
# 3) town: TRELLIS.2 houses on the terrace plots recorded by the builder
HV=[]
for n in ('house_a','house_b','house_c'):
    if os.path.exists(TR+n+'.glb'): o=kitimp(TR+n+'.glb'); kitdecim(o,60000); HV.append(o)
HFRONT=float(os.environ.get('M5_HFRONT','-0.5'))   # extra yaw so the modelled front faces the cove
for i,(x,y,z,w,d,h,rz) in enumerate(HOUSEP):
    if not HV: break
    big=w>7.6 and len(HV)>2
    src=HV[2] if big else HV[i%min(2,len(HV))]
    sz=src['size']; fp=max(sz[0],sz[1]); sc_=max(w,d)/fp*random.uniform(0.98,1.12)
    inst(src,(x,y,z-0.5),rz+HFRONT+random.choice([0,0,math.pi/2*0]),(sc_,sc_,sc_*random.uniform(0.95,1.15)),L='L2')
print('HOUSES placed',len(HOUSEP),'variants',len(HV),flush=True)
# 4) cliffs: Poly Haven coastal_cliff_04 / coastal_cliff_02 scans (CC0) wrapped around the sea stack in strata tiers, along the ridge toe and the cove
C4=kitimp(A+'models/coastal_cliff_04/coastal_cliff_04_2k.gltf'); kitdecim(C4,260000)
C2=kitimp(A+'models/coastal_cliff_02/coastal_cliff_02_2k.gltf'); kitdecim(C2,200000)
NC=kitimp(A+'models/namaqualand_cliff_02/namaqualand_cliff_02_2k.gltf'); kitdecim(NC,120000)
ST=kitimp(A+'models/namaqualand_stones_01/namaqualand_stones_01_2k.gltf'); kitdecim(ST,20000)
def ring_r(z): return lerp(64,47,max(0.0,min(1.0,(z+18)/(CTOP+18)))**0.65)
z=-8.0; tier=0
while z<CTOP-6:
    s=random.uniform(1.25,1.6); src=C4 if tier%2==0 else C2; hgt=src['size'][2]*s; wid=src['size'][0]*s
    rr=ring_r(z+hgt/2); n=max(5,int(2*math.pi*rr/(wid*0.62)))
    off=random.uniform(0,6.28)
    for k in range(n):
        a=off+k/n*math.tau
        if math.sin(a)>0.75 and z>40: continue      # back side, never seen
        x=CX+math.cos(a)*(rr-3.0); y=CY+math.sin(a)*(rr-3.0)
        inst(src,(x,y,z),a+math.pi/2+random.uniform(-0.12,0.12),(s,s*0.8,s*random.uniform(0.9,1.15)),(random.uniform(-0.05,0.05),random.uniform(-0.04,0.04)))
    z+=hgt*0.78; tier+=1
for k in range(9):
    yy=110+k*20+random.uniform(-4,4); xx=xc(yy)-Wf(yy)+6
    inst(C4,(xx,yy,-4+random.uniform(-1,2)),math.pi/2+random.uniform(-.3,.3)+math.pi,(1.0,1.0,random.uniform(1.0,1.6)),L='L2')
for k in range(5):
    a=random.uniform(0,6.28); inst(C2,(IX+math.cos(a)*18,IY+math.sin(a)*18,-3+random.uniform(0,10)),a+math.pi/2,(0.9,0.8,1.3))
# foreground outcrop and scree (near layer)
for (x,y,s,a) in [(-16,38,1.0,0.4),(18,46,1.1,-0.5),(-30,58,1.4,0.2),(30,62,1.2,-0.3)]:
    inst(NC,(x,y,H(x,y)-1.2),a+math.pi,(s,s,s),L='L3')
for k in range(90):
    x=random.uniform(-26,26); y=random.uniform(14,66)
    inst(ST,(x,y,H(x,y)-0.05),random.uniform(0,6.28),(random.uniform(2,5),)*3,L='L3')
for o,L in INST: pass
# ------------------------------------------------------------ split joined objects into far / mid / near by region
def town(p): return p.y<300 and math.hypot(p.x-CX,p.y-CY)>70 and math.hypot(p.x-IX,p.y-IY)>35
def near(p): return p.y<80 and abs(p.x)<70
def split(o,pred):
    me=o.data; inside=[pred(o.matrix_world@f.center) for f in me.polygons]
    if all(inside): return o,None
    if not any(inside): return None,o
    o2=o.copy(); o2.data=me.copy(); sc.collection.objects.link(o2)
    for ob,keep in ((o,True),(o2,False)):
        bm=bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table()
        dele=[f for f,i in zip(bm.faces,inside) if i!=keep]
        bmesh.ops.delete(bm,geom=dele,context='FACES'); bm.to_mesh(ob.data); bm.free()
    return o,o2
cols={n:bpy.data.collections.new(n) for n in ('L1','L2','L3')}
for c in cols.values(): sc.collection.children.link(c)
def put_in(o,L):
    for c in list(o.users_collection): c.objects.unlink(o)
    cols[L].objects.link(o)
KITSRC=set([o for o in [KEEP,C4,C2,NC,ST]+HV+list(fort.values()) if o])
for o in KITSRC:
    for c in list(o.users_collection): c.objects.unlink(o)
objs=[o for o in sc.objects if o.type=='MESH' and o not in KITSRC]
for o,L in INST: cols[L].objects.link(o)
objs=[o for o in objs if o not in [i for i,_ in INST]]
for o in objs:
    n=o.name
    if n in ('TerrainFar','Cliff'): put_in(o,'L1')
    elif n=='TerrainNear': put_in(o,'L2')
    elif n=='GroundNear' or n.startswith('Scan_boulder_02') or n.startswith('Scan_grass') or n.startswith('Scan_dry') or n.startswith('Scan_shrub'): put_in(o,'L3')
    elif n.startswith('Scan_boulder_01'):
        a,b=split(o,near); a and put_in(a,'L3'); b and put_in(b,'L1')
    elif n.startswith('Scan_rock_face'):
        a,b=split(o,town); a and put_in(a,'L2'); b and put_in(b,'L1')
    else:
        a,b=split(o,town); a and put_in(a,'L2'); b and put_in(b,'L1')
# sea
bpy.ops.mesh.primitive_plane_add(size=30000,location=(0,8000,0)); sea=bpy.context.active_object; sea.name='Sea'; put_in(sea,'L1')
# pines on the far hills and the ridge back (instanced Poly Haven pine_tree_01 / fir_tree_01)
def kit(path):
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); return [o for o in bpy.data.objects if o not in before and o.type=='MESH']
pines=[]
for p in ('fir_tree_01/fir_tree_01_1k.gltf',):
    try:
        ks=kit(A+'models/'+p)
        for k in ks:
            k.data.transform(k.matrix_world); k.matrix_world.identity(); k.parent=None
        if len(ks)>1:
            bpy.ops.object.select_all(action='DESELECT')
            for k in ks: k.select_set(True)
            bpy.context.view_layer.objects.active=ks[0]; bpy.ops.object.join()
        pines.append(ks[0]); ks[0].location=(0,0,-3000)
        for c in list(ks[0].users_collection): c.objects.unlink(ks[0])
    except Exception as ex: print('PINE fail',p,ex)
meta=json.load(open('/workspace/projects/if-i-could-die/wt-menu/models/menu5-meta.json')) if os.path.exists('/workspace/projects/if-i-could-die/wt-menu/models/menu5-meta.json') else {'trees':trees}
for i,t in enumerate(trees):
    if not pines: break
    src=pines[i%len(pines)]; o=src.copy()
    x,z,y=t[0],t[1],-t[2]; o.location=(x,y,z-0.3); o.rotation_euler=(0,0,random.uniform(0,6.28)); s=1.4*t[3]; o.scale=(s,s,s*random.uniform(0.9,1.25))
    cols['L1'].objects.link(o)
# ------------------------------------------------------------ materials
IM={}
def img(path,cs):
    k=(path,cs)
    if k not in IM:
        im=bpy.data.images.load(path,check_existing=False); im.colorspace_settings.name=cs; IM[k]=im
    return IM[k]
def T(n,f,cs='Non-Color'): return A+'tex/%s/%s_%s_2k.jpg'%(n,n,f)
class NB:
    def __init__(s,m):
        m.use_nodes=True; s.nt=m.node_tree; s.nt.nodes.clear(); s.L=s.nt.links
        s.out=s.N('ShaderNodeOutputMaterial'); s.bs=s.N('ShaderNodeBsdfPrincipled'); s.L.new(s.bs.outputs[0],s.out.inputs[0])
    def N(s,t): return s.nt.nodes.new(t)
    def vec(s,box,scale):
        tc=s.N('ShaderNodeTexCoord'); mp=s.N('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(scale,scale,scale)
        s.L.new(tc.outputs['Object' if box else 'UV'],mp.inputs[0]); return mp.outputs[0]
    def tex(s,path,cs,v,box):
        n=s.N('ShaderNodeTexImage'); n.image=img(path,cs)
        if box: n.projection='BOX'; n.projection_blend=0.35
        s.L.new(v,n.inputs[0]); return n
    def mix(s,a,b,fac,blend='MULTIPLY'):
        m=s.N('ShaderNodeMix'); m.data_type='RGBA'; m.blend_type=blend
        if isinstance(fac,float): m.inputs[0].default_value=fac
        else: s.L.new(fac,m.inputs[0])
        for i,x in ((6,a),(7,b)):
            if isinstance(x,tuple): m.inputs[i].default_value=x
            else: s.L.new(x,m.inputs[i])
        return m.outputs[2]
    def vcol(s):
        a=s.N('ShaderNodeVertexColor'); a.layer_name='Col'; return a
def pbr(name,tset,scale=1.0,box=False,vc=True,tint=(1,1,1,1),bump=0.25,normal=True,rough=None,bright=1.0):
    m=bpy.data.materials.get(name)
    if not m: return
    b=NB(m); v=b.vec(box,scale)
    d=b.tex(T(tset,'diffuse'),'sRGB',v,box); c=d.outputs[0]
    if tint!=(1,1,1,1): c=b.mix(c,tint,1.0)
    if bright!=1.0: c=b.mix(c,(bright,bright,bright,1),1.0)
    if vc: c=b.mix(c,b.vcol().outputs[0],1.0)
    b.L.new(c,b.bs.inputs['Base Color'])
    arm=b.tex(T(tset,'arm'),'Non-Color',v,box); sp=b.N('ShaderNodeSeparateColor'); b.L.new(arm.outputs[0],sp.inputs[0])
    if rough is None: b.L.new(sp.outputs[1],b.bs.inputs['Roughness'])
    else: b.bs.inputs['Roughness'].default_value=rough
    nrm=None
    if normal and not box:
        nm=b.N('ShaderNodeNormalMap'); nt=b.tex(T(tset,'nor_gl'),'Non-Color',v,box); b.L.new(nt.outputs[0],nm.inputs['Color']); nrm=nm.outputs[0]
    dp=os.path.exists(T(tset,'displacement'))
    if dp and bump>0:
        bn=b.N('ShaderNodeBump'); bn.inputs['Strength'].default_value=bump; bn.inputs['Distance'].default_value=0.4
        dt=b.tex(T(tset,'displacement'),'Non-Color',v,box); b.L.new(dt.outputs[0],bn.inputs['Height'])
        if nrm: b.L.new(nrm,bn.inputs['Normal'])
        nrm=bn.outputs[0]
    if nrm: b.L.new(nrm,b.bs.inputs['Normal'])
    return b
pbr('Cliff','cliff_side',1.0,False,True,(0.93,0.9,0.86,1),bump=0.9)
pbr('Stone','medieval_blocks_05',1.0,False,True,(1.0,0.95,0.86,1),bump=0.5)
pbr('StoneTrim','medieval_blocks_05',1.0,False,True,(0.85,0.8,0.72,1),bump=0.5)
pbr('Plaster','plastered_stone_wall',1.0,False,True,(1.0,0.86,0.68,1),bump=0.3,bright=2.4)
pbr('RoofClay','clay_roof_tiles_02',1.0,False,True,bump=0.5)
pbr('RoofSlate','grey_roof_tiles',1.0,False,True,(0.9,0.88,0.9,1),bump=0.5)
# terrain: splat of dry golden grass / cliff rock / dry earth by the painted vertex colour, box-projected in world space, bump from each height map
m=bpy.data.materials.get('Terrain'); b=NB(m)
vg=b.vec(True,0.25); vr=b.vec(True,1/9.0); ve=b.vec(True,0.25)
vc=b.vcol(); sp=b.N('ShaderNodeSeparateColor'); b.L.new(vc.outputs[0],sp.inputs[0])
cg=b.mix(b.tex(T('aerial_grass_rock','diffuse'),'sRGB',vg,True).outputs[0],(1.2,0.98,0.55,1),1.0)
cr=b.mix(b.tex(T('cliff_side','diffuse'),'sRGB',vr,True).outputs[0],(0.95,0.92,0.88,1),1.0)
ce=b.tex(T('dry_ground_rocks','diffuse'),'sRGB',ve,True).outputs[0]
c1=b.mix(cg,cr,sp.outputs[1],'MIX'); c2=b.mix(c1,ce,sp.outputs[2],'MIX'); b.L.new(c2,b.bs.inputs['Base Color'])
b.bs.inputs['Roughness'].default_value=0.92
hg=b.tex(T('aerial_grass_rock','displacement'),'Non-Color',vg,True).outputs[0]; hr=b.tex(T('cliff_side','displacement'),'Non-Color',vr,True).outputs[0]; he=b.tex(T('dry_ground_rocks','displacement'),'Non-Color',ve,True).outputs[0]
h1=b.mix(hg,hr,sp.outputs[1],'MIX'); h2=b.mix(h1,he,sp.outputs[2],'MIX')
bn=b.N('ShaderNodeBump'); bn.inputs['Strength'].default_value=0.7; bn.inputs['Distance'].default_value=0.6; b.L.new(h2,bn.inputs['Height']); b.L.new(bn.outputs[0],b.bs.inputs['Normal'])
# windows, lit windows, gold
for n,(col,em,r) in {'Window':((0.02,0.015,0.012,1),0,0.08),'WindowLit':((0.05,0.03,0.01,1),9.0,0.4),'Metal':((0.85,0.62,0.25,1),0,0.3)}.items():
    m=bpy.data.materials.get(n)
    if not m: continue
    b=NB(m); b.bs.inputs['Base Color'].default_value=col; b.bs.inputs['Roughness'].default_value=r
    if n=='Metal': b.bs.inputs['Metallic'].default_value=1.0
    if em: b.bs.inputs['Emission Color'].default_value=(1.0,0.62,0.3,1); b.bs.inputs['Emission Strength'].default_value=em
# sea: dark dielectric with wind-wave bump (stretched noise + waves) -> physically reflected sky, sun path and castle
m=bpy.data.materials.new('SeaM'); sea.data.materials.append(m); b=NB(m)
b.bs.inputs['Base Color'].default_value=(0.006,0.02,0.028,1); b.bs.inputs['Roughness'].default_value=0.035; b.bs.inputs['IOR'].default_value=1.333
tc=b.N('ShaderNodeTexCoord'); mp=b.N('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(0.05,0.16,0.05); b.L.new(tc.outputs['Object'],mp.inputs[0])
nz1=b.N('ShaderNodeTexNoise'); nz1.inputs['Scale'].default_value=4.0; nz1.inputs['Detail'].default_value=9; nz1.inputs['Roughness'].default_value=0.62; b.L.new(mp.outputs[0],nz1.inputs[0])
wv=b.N('ShaderNodeTexWave'); wv.inputs['Scale'].default_value=1.6; wv.inputs['Distortion'].default_value=6; wv.inputs['Detail'].default_value=6; b.L.new(mp.outputs[0],wv.inputs[0])
hm=b.mix(nz1.outputs[0],wv.outputs[0],0.35,'MIX')
bn=b.N('ShaderNodeBump'); bn.inputs['Strength'].default_value=0.32; bn.inputs['Distance'].default_value=0.5; b.L.new(hm,bn.inputs['Height']); b.L.new(bn.outputs[0],b.bs.inputs['Normal'])
# ------------------------------------------------------------ world, sun, camera
SUN_EL=math.radians(6.2); SUN_AZ=math.radians(-3.5)   # az from +y toward +x
w=bpy.data.worlds.new('Sky'); sc.world=w; w.use_nodes=True; nt=w.node_tree; nt.nodes.clear()
sky=nt.nodes.new('ShaderNodeTexSky'); sky.sky_type='NISHITA'; sky.sun_disc=False; sky.sun_elevation=SUN_EL
sky.sun_rotation=math.radians(90)-SUN_AZ if False else (math.pi/2 - SUN_AZ)   # Nishita rotation: 0 = +x, counter-clockwise; +y is 90 deg
sky.air_density=1.3; sky.dust_density=3.2; sky.ozone_density=1.0; sky.altitude=60
bg=nt.nodes.new('ShaderNodeBackground'); bg.inputs['Strength'].default_value=0.32; o=nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(sky.outputs[0],bg.inputs[0]); nt.links.new(bg.outputs[0],o.inputs[0])
w.mist_settings.start=60; w.mist_settings.depth=2600; w.mist_settings.falloff='LINEAR'
KEY_AZ=math.radians(-35); KEY_EL=math.radians(13)
d=Vector((math.sin(KEY_AZ)*math.cos(KEY_EL),math.cos(KEY_AZ)*math.cos(KEY_EL),math.sin(KEY_EL)))
ld=bpy.data.lights.new('Key','SUN'); ld.energy=4.2; ld.color=(1.0,0.66,0.40); ld.angle=math.radians(1.2)
ko=bpy.data.objects.new('Key',ld); sc.collection.objects.link(ko); ko.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
for (p,e,r) in [((-82,300,62),2500,0.6),((62,345,112),9000,2.0)]:
    pl=bpy.data.lights.new('Pt','POINT'); pl.energy=e; pl.color=(1.0,0.62,0.32); pl.shadow_soft_size=r
    po=bpy.data.objects.new('Pt',pl); po.location=p; sc.collection.objects.link(po)
FOVY=68.0; PITCH=-3.0; RW,RH=2400,2880
cd=bpy.data.cameras.new('Cam'); cd.sensor_fit='VERTICAL'; cd.angle_y=math.radians(FOVY); cd.clip_start=1; cd.clip_end=30000
cam=bpy.data.objects.new('Cam',cd); sc.collection.objects.link(cam); cam.location=CAM; cam.rotation_euler=(math.radians(90+PITCH),0,0); sc.camera=cam
r=sc.render; r.engine='CYCLES'; r.resolution_x=RW; r.resolution_y=RH; r.resolution_percentage=PCT
cy=sc.cycles; cy.device='CPU'; cy.samples=SAMPLES; cy.use_adaptive_sampling=True; cy.adaptive_threshold=0.02; cy.use_denoising=True; cy.denoiser='OPENIMAGEDENOISE'
cy.max_bounces=5; cy.diffuse_bounces=2; cy.glossy_bounces=3; cy.transmission_bounces=2; cy.transparent_max_bounces=8; cy.caustics_reflective=False; cy.caustics_refractive=False
cy.use_light_tree=True; r.use_persistent_data=False; cy.texture_limit_render=os.environ.get('M5_TEXLIM','2048')
bpy.ops.outliner.orphans_purge(do_local_ids=True,do_linked_ids=True,do_recursive=True)
sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Punchy'; sc.view_settings.exposure=0.35
r.image_settings.file_format='PNG'; r.image_settings.color_mode='RGBA'; r.image_settings.color_depth='8'
for o2 in [o for o in sc.objects if o.type=='MESH']:
    for slot in o2.material_slots:
        if slot.material and slot.material.name in ('Window',): pass
vl=sc.view_layers[0]; vl.use_pass_mist=True
# compositor: atmospheric depth haze from the mist pass (premultiplied, keeps alpha)
sc.use_nodes=True; ct=sc.node_tree; ct.nodes.clear()
rl=ct.nodes.new('CompositorNodeRLayers'); comp=ct.nodes.new('CompositorNodeComposite'); comp.use_alpha=True
hz=ct.nodes.new('CompositorNodeMixRGB'); hz.blend_type='MIX'
mul=ct.nodes.new('CompositorNodeMath'); mul.operation='MULTIPLY'; mul.inputs[1].default_value=0.62
ct.links.new(rl.outputs['Mist'],mul.inputs[0])
hzc=ct.nodes.new('CompositorNodeMixRGB'); hzc.blend_type='MULTIPLY'; hzc.inputs[1].default_value=(1.0,0.72,0.52,1)
ct.links.new(rl.outputs['Alpha'],hzc.inputs[2])
ct.links.new(mul.outputs[0],hz.inputs[0]); ct.links.new(rl.outputs['Image'],hz.inputs[1]); ct.links.new(hzc.outputs[0],hz.inputs[2])
sa=ct.nodes.new('CompositorNodeSetAlpha'); sa.mode='REPLACE_ALPHA'; ct.links.new(hz.outputs[0],sa.inputs[0]); ct.links.new(rl.outputs['Alpha'],sa.inputs[1])
ct.links.new(sa.outputs[0],comp.inputs[0])
lc=vl.layer_collection.children
def setup(L):
    for n in ('L1','L2','L3'):
        c=lc[n]; c.exclude=False; c.holdout=False
    if L=='L0':
        for n in ('L1','L2','L3'): lc[n].exclude=True
        r.film_transparent=False; mul.inputs[1].default_value=0.0
    elif L=='L1':
        lc['L2'].exclude=True; lc['L3'].exclude=True; r.film_transparent=True; mul.inputs[1].default_value=0.62
    elif L=='L2':
        lc['L1'].holdout=True; lc['L3'].exclude=True; r.film_transparent=True; mul.inputs[1].default_value=0.62
    elif L=='L3':
        lc['L1'].holdout=True; lc['L2'].holdout=True; r.film_transparent=True; mul.inputs[1].default_value=0.62
os.makedirs(OUTDIR,exist_ok=True)
import time
# memory: when one layer is rendered per process, drop every other layer's geometry (the box is shared, RAM is tight)
if len(ONLY)==1 and ONLY[0]!='L0':
    keep=ONLY[0]
    for n in ('L1','L2','L3'):
        if n!=keep:
            for o in list(cols[n].objects): bpy.data.objects.remove(o,do_unlink=True)
    bpy.ops.outliner.orphans_purge(do_local_ids=True,do_linked_ids=True,do_recursive=True)
    def setup(L):
        r.film_transparent=True; mul.inputs[1].default_value=0.62
for L in ONLY:
    setup(L); t=time.time()
    if L=='L0': r.resolution_percentage=max(10,PCT//2); cy.samples=16
    else: r.resolution_percentage=PCT; cy.samples=SAMPLES
    r.filepath=os.path.join(OUTDIR,'menu-'+L+'.png'); bpy.ops.render.render(write_still=True)
    print('RENDERED',L,round(time.time()-t),'s',flush=True)
tri=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in sc.objects if o.type=='MESH' and not o.hide_render and o.data.users==1)
json.dump({'w':RW,'h':RH,'fovY':FOVY,'pitch':PITCH,'cam':[CAM[0],CAM[2],-CAM[1]],'sunAz':-3.5,'sunEl':6.2,'flags':[[round(p[0],2),round(p[2],2),round(-p[1],2)] for p in KTIPS],'smoke':[[round(p[0],2),round(p[2],2),round(-p[1],2)] for p in SMOKE],'pathTracedTriangles':tri},open(os.path.join(OUTDIR,'menu-layers.json'),'w'))
print('ALLDONE')
