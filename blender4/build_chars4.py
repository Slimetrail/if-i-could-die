# Build 3 (b3-chars) characters. MakeHuman/MPFB (CC0) body per race with default rig, relaxed rest pose baked in.
# New over build_chars3: sculpted breastplate shell (max-filtered torso hull, keel ridge, engraved steel), layered pauldron lames,
# tunic skirt + heraldic tabard + leather tassets (no bare-crotch "underwear" read), baldric strap + buckle, five swappable hair
# proxies, procedural beard cards (styles), face morph targets, race kits: modelled dragon head (snout, jaw, teeth, slit eyes,
# lids, horns, frill, scales), dragon claws and tail, tiefling ridged horn variants + spade tail, orc tusks + heavy brow, elf ears.
import bpy, bmesh, addon_utils, sys, math, json, os, random
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
addon_utils.enable('bl_ext.user_default.mpfb', default_set=True)
from bl_ext.user_default.mpfb.services.humanservice import HumanService
A=sys.argv[sys.argv.index('--')+1:]; RACE,SEX,OUT=A[0],A[1],A[2]
TX='/workspace/projects/if-i-could-die/assets-src/ph/tex/'
HAIRDIR='/home/box/.config/blender/4.2/extensions/.user/user_default/mpfb/data/hair/'
random.seed(sum(map(ord,RACE+SEX)))
M=SEX=='m'
R={
 'human':dict(ph=dict(gender=1.0 if M else 0.0,age=0.45,muscle=0.62,weight=0.5,proportions=0.7,height=0.55),race=dict(asian=0.15,african=0.15,caucasian=0.7),skin='young_caucasian_male' if M else 'young_caucasian_female',tg=[]),
 'elf':dict(ph=dict(gender=1.0 if M else 0.0,age=0.4,muscle=0.5,weight=0.35,proportions=0.95,height=0.8),race=dict(asian=0.35,african=0.05,caucasian=0.6),skin='young_caucasian_male2' if M else 'young_caucasian_female2',tg=[('l-ear-shape-pointed',1.0),('r-ear-shape-pointed',1.0),('l-ear-scale-vert-incr',1.0),('r-ear-scale-vert-incr',1.0),('l-ear-rot-backward',0.4),('r-ear-rot-backward',0.4)]),
 'dwarf':dict(ph=dict(gender=1.0 if M else 0.0,age=0.6,muscle=0.85,weight=0.75,proportions=0.2,height=0.0),race=dict(asian=0.1,african=0.1,caucasian=0.8),skin='middleage_caucasian_male' if M else 'middleage_caucasian_female',tg=[]),
 'orc':dict(ph=dict(gender=1.0 if M else 0.0,age=0.45,muscle=1.0,weight=0.7,proportions=0.5,height=0.85),race=dict(asian=0.1,african=0.6,caucasian=0.3),skin='young_african_male' if M else 'young_african_female',tg=[('l-ear-shape-pointed',0.7),('r-ear-shape-pointed',0.7)]),
 'tiefling':dict(ph=dict(gender=1.0 if M else 0.0,age=0.4,muscle=0.55,weight=0.45,proportions=0.8,height=0.6),race=dict(asian=0.3,african=0.2,caucasian=0.5),skin='young_asian_male' if M else 'young_asian_female',tg=[('l-ear-shape-pointed',1.0),('r-ear-shape-pointed',1.0)]),
 'dragon':dict(ph=dict(gender=1.0 if M else 0.0,age=0.5,muscle=0.9,weight=0.6,proportions=0.6,height=0.9),race=dict(asian=0.3,african=0.4,caucasian=0.3),skin='young_african_male' if M else 'young_african_female',tg=[]),
}[RACE]
HAIRS={'m':['short02','short04','short01','long01','ponytail01'],'f':['long01','braid01','bob01','ponytail01','bob02']}[SEX]
if RACE=='dwarf': HAIRS=['short04','long01','ponytail01','short02','braid01'] if M else ['braid01','long01','ponytail01','bob02','bob01']
if RACE=='orc' and M: HAIRS=['short01','ponytail01','short04','long01','afro01']
if RACE=='dragon': HAIRS=[]
bpy.ops.wm.read_factory_settings(use_empty=True)
ph=dict(R['ph']); ph.update(cupsize=0.5,firmness=0.5,race=R['race'])
hi={"phenotype":ph,"rig":"default","eyes":"high-poly/high-poly.mhclo","eyebrows":("eyebrow001" if M else "eyebrow010")+"/"+("eyebrow001" if M else "eyebrow010")+".mhclo","eyelashes":"eyelashes01/eyelashes01.mhclo",
 "hair":"","teeth":"teeth_base/teeth_base.mhclo","tongue":"tongue01/tongue01.mhclo",
 "skin_mhmat":R['skin']+"/"+R['skin']+".mhmat","skin_material_type":"GAMEENGINE","eyes_material_type":"MAKESKIN","clothes_material_type":"MAKESKIN",
 "targets":[{"target":t,"value":v} for t,v in R['tg']],"alternative_materials":{}}
st=HumanService.get_default_deserialization_settings(); st["subdiv_levels"]=0
body=HumanService.deserialize_from_dict(hi,st)
rig=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]
hair_objs=[]
for hn in HAIRS:
    before=set(bpy.data.objects)
    try: HumanService.add_mhclo_asset(HAIRDIR+hn+'/'+hn+'.mhclo',body,asset_type='Hair',subdiv_levels=0,material_type='MAKESKIN')
    except Exception as e: print('HAIRFAIL',hn,e); continue
    new=[o for o in bpy.data.objects if o not in before and o.type=='MESH']
    for o in new: o.name='Hair_'+hn; o.data.name='Hair_'+hn; hair_objs.append(o)
print('HAIRS',[o.name for o in hair_objs])
meshes=[o for o in bpy.data.objects if o.type=='MESH']
def act(o):
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active=o
for o in meshes:
    act(o)
    if o.data.shape_keys: bpy.ops.object.shape_key_remove(all=True,apply_mix=True)
    for m in list(o.modifiers):
        if m.type in ('MASK','SUBSURF'):
            with bpy.context.temp_override(object=o,active_object=o): bpy.ops.object.modifier_apply(modifier=m.name)
def find(sub):
    for o in bpy.data.objects:
        if o.type=='MESH' and sub in o.name.lower(): return o
    return None
brows=find('eyebrow'); lashes=find('eyelash'); eyes=find('high-poly'); teeth=find('teeth'); tongue=find('tongue')
print('PROXIES',[o and o.name for o in (brows,lashes,eyes,teeth,tongue)])
V=body.data.vertices
B=lambda n: rig.matrix_world@rig.data.bones[n].head_local
BT=lambda n: rig.matrix_world@rig.data.bones[n].tail_local
BONES=set(b.name for b in rig.data.bones)
def dom(o):
    names={g.index:g.name for g in o.vertex_groups}; out=[]
    for v in o.data.vertices:
        best=None;bw=0
        for g in v.groups:
            if g.weight>bw and names.get(g.group,'') in BONES: best=names[g.group]; bw=g.weight
        out.append(best or '')
    return out
DOM=dom(body)
def base(n): return n.split('.')[0]
sh=B('upperarm01.L'); el=B('lowerarm01.L'); wr=BT('lowerarm02.L'); hip=B('upperleg01.L'); kn=B('lowerleg01.L'); an=B('foot.L'); nk=B('neck01')
HB=B('head'); EYE=B('eye.L'); htop=max(v.co.z for v in V)
ORB=B('orbicularis03.L') if 'orbicularis03.L' in BONES else EYE
JAW='jaw' if 'jaw' in BONES else 'head'
print('LM sh',tuple(round(x,3) for x in sh),'hip',tuple(round(x,3) for x in hip),'HB',tuple(round(x,3) for x in HB),'EYE',tuple(round(x,3) for x in EYE),'ORB',tuple(round(x,3) for x in ORB),'htop',round(htop,3),'JAW',JAW)
headv=[v.co.copy() for v in V if v.co.z>HB.z-0.01 and abs(v.co.x)<0.12]
yF=min(c.y for c in headv if abs(c.x)<0.02 and c.z<EYE.z and c.z>EYE.z-0.07)   # nose tip
yB=max(c.y for c in headv)
HS=(htop-HB.z)/0.139; REF=Vector((0,yF,EYE.z))
def canon(fn):
    def g(c):
        q=REF+(c-REF)/HS; return REF+(fn(q)-REF)*HS
    return g
print('FACE yF',round(yF,3),'yB',round(yB,3),'HS',round(HS,3))
def sm(e0,e1,x):
    t=max(0.0,min(1.0,(x-e0)/(e1-e0))); return t*t*(3-2*t)
def gauss(d,s): return math.exp(-(d*d)/(2*s*s))
# ---------------- permanent race face shaping (applied to body + brows + lashes so they stay attached)
def race_shape(c):
    c=c.copy()
    if c.z<HB.z-0.02 or c.y>yF+0.11: return c
    fr=sm(yF+0.10,yF+0.02,c.y)  # front-of-face weight
    if M:
        k=gauss(c.z-(EYE.z-0.10),0.028)*fr; c.x*=1+0.06*k                       # squarer male jaw
        c.y-=0.003*gauss(c.z-(EYE.z+0.018),0.012)*fr*gauss(c.x,0.06)             # heavier brow
        c.z-=0.004*gauss(c.z-(EYE.z-0.125),0.015)*fr*gauss(c.x,0.03)             # longer chin
    if RACE=='orc':
        c.y-=0.009*gauss(c.z-(EYE.z+0.018),0.012)*fr*gauss(c.x,0.05)            # heavy brow
        k=gauss(c.z-(EYE.z-0.095),0.03)*fr; c.x*=1+0.13*k                      # wide jaw
        c.y-=0.006*gauss(c.z-(EYE.z-0.075),0.012)*gauss(c.x,0.03)*fr             # forward mouth
        k=gauss(c.z-(EYE.z-0.04),0.012)*gauss(c.x,0.02)*fr; c.x*=1+0.35*k; c.y+=0.004*k  # flat broad nose
    if RACE=='elf':
        k=gauss(c.z-(EYE.z-0.10),0.03)*fr; c.x*=1-0.07*k                       # fine narrow jaw
        k=gauss(c.z-(EYE.z-0.025),0.012)*gauss(abs(c.x)-0.045,0.012)*fr; c.x*=1+0.06*k  # high cheekbones
    if RACE=='dwarf':
        k=gauss(c.z-(EYE.z-0.04),0.014)*gauss(c.x,0.02)*fr; c.x*=1+0.25*k; c.y-=0.004*k   # broad nose
        c.y-=0.005*gauss(c.z-(EYE.z+0.018),0.012)*fr
    if RACE=='tiefling':
        k=gauss(c.z-(EYE.z-0.02),0.012)*gauss(abs(c.x)-0.05,0.012)*fr; c.x*=1+0.07*k
        c.y-=0.004*gauss(c.z-(EYE.z+0.02),0.01)*fr
    return c
if RACE!='dragon':
    for o in [body,brows,lashes]:
        if not o: continue
        rs=canon(race_shape)
        for v in o.data.vertices: v.co=rs(v.co)
def mat_tex(name,tex):
    m=bpy.data.materials.new(name); m.use_nodes=True; P=m.node_tree.nodes['Principled BSDF']; P.inputs['Base Color'].default_value=(0.6,0.6,0.6,1); return m
linen=mat_tex('Linen',0); wool=mat_tex('Wool',0); leather=mat_tex('Leather',0); plate=mat_tex('Plate',0); trim=mat_tex('Trim',0)
strapm=mat_tex('Strap',0); brass=mat_tex('Brass',0); skirtm=mat_tex('Skirt',0); tabard=mat_tex('Tabard',0); horn=mat_tex('Horn',0); tusk=mat_tex('Tusk',0)
beardm=mat_tex('Beard',0); dhide=mat_tex('DragonHide',0); dbelly=mat_tex('DragonBelly',0); deye=mat_tex('DragonEye',0); claw=mat_tex('Claw',0); capem=mat_tex('Cape',0)
def link(o):
    bpy.context.collection.objects.link(o); return o
def rig_it(o,mode='transfer',bone=None):
    if mode=='bone':
        g=o.vertex_groups.new(name=bone); g.add(list(range(len(o.data.vertices))),1.0,'REPLACE')
    else:
        dt=o.modifiers.new('dt','DATA_TRANSFER'); dt.object=body; dt.use_vert_data=True; dt.data_types_verts={'VGROUP_WEIGHTS'}; dt.vert_mapping='POLYINTERP_NEAREST'
        with bpy.context.temp_override(object=o,active_object=o):
            bpy.ops.object.datalayout_transfer(modifier='dt'); bpy.ops.object.modifier_apply(modifier='dt')
    o.parent=rig; am=o.modifiers.new('Armature','ARMATURE'); am.object=rig
    return o
def solidify(o,th,rim_mat=None):
    s=o.modifiers.new('sol','SOLIDIFY'); s.thickness=th; s.offset=1.0; s.use_rim=True
    if rim_mat: o.data.materials.append(rim_mat); s.material_offset_rim=len(o.data.materials)-1
    with bpy.context.temp_override(object=o,active_object=o): bpy.ops.object.modifier_apply(modifier='sol')
def smooth_shade(o):
    for p in o.data.polygons: p.use_smooth=True
def layer(name,sel,offset,thick,mat,uvscale=10.0):
    o=body.copy(); o.data=body.data.copy(); o.name=name; link(o)
    for m in list(o.modifiers):
        if m.type!='ARMATURE': o.modifiers.remove(m)
    bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    keep=set(i for i,v in enumerate(bm.verts) if sel(i,v.co))
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.index not in keep],context='VERTS')
    for it in range(14):
        newp={}
        for v in [v for v in bm.verts if v.is_boundary]:
            nb=[e.other_vert(v) for e in v.link_edges if e.is_boundary]
            if len(nb)==2: newp[v]=v.co*0.5+(nb[0].co+nb[1].co)*0.25
        for v,c in newp.items(): v.co=c
    bm.normal_update()
    for v in bm.verts: v.co+=v.normal*offset
    uvl=bm.loops.layers.uv.active
    if uvl:
        for f in bm.faces:
            for l in f.loops: l[uvl].uv=l[uvl].uv*uvscale
    bm.to_mesh(o.data); bm.free()
    o.data.materials.clear(); o.data.materials.append(mat)
    if thick>0: solidify(o,thick,trim)
    smooth_shade(o); return o
def is_(i,*names): return base(DOM[i]) in names
TORSO=('spine01','spine02','spine03','spine04','spine05','clavicle','breast','pectoral')
ARMU=('shoulder01','upperarm01','upperarm02'); ARML=('lowerarm01','lowerarm02')
LEG=('upperleg01','upperleg02','lowerleg01','lowerleg02','pelvis')
ARMSET=set(ARMU+ARML+('wrist','metacarpal1','metacarpal2','metacarpal3','metacarpal4','finger1-1','finger1-2','finger1-3','finger2-1','finger2-2','finger2-3','finger3-1','finger3-2','finger3-3','finger4-1','finger4-2','finger4-3','finger5-1','finger5-2','finger5-3'))
layers=[]
def bvh_of(o,vsel=None):
    me=o.data; vs=[v.co.copy() for v in me.vertices]
    polys=[list(p.vertices) for p in me.polygons if (vsel is None or all(vsel(i) for i in p.vertices))]
    return BVHTree.FromPolygons(vs,polys)
# ---------------- clothing
layers.append(layer('Shirt',lambda i,c: is_(i,*TORSO,*ARMU,*ARML) and c.z>hip.z-0.07 and c.z<nk.z+0.02 and abs(c.x)<abs(wr.x)-0.03,0.010,0.002,linen,8))
layers.append(layer('Trousers',lambda i,c: base(DOM[i]) not in ARMSET and c.z<hip.z+0.13 and c.z>an.z+0.06,0.008,0.002,wool,7))
# ---- boots: constructed leather boots (toe box, sole, stacked heel, shaft), not a shrink-wrap of the foot (b3: toes showed through)
FOOTB=('foot','toe1-1','toe1-2','toe2-1','toe2-2','toe2-3','toe3-1','toe3-2','toe3-3','toe4-1','toe4-2','toe4-3','toe5-1','toe5-2','toe5-3')
def build_boot(sx):
    fv=[V[i].co.copy() for i in range(len(V)) if is_(i,*FOOTB) and V[i].co.x*sx>0]
    lv=[V[i].co.copy() for i in range(len(V)) if is_(i,'lowerleg01','lowerleg02') and V[i].co.x*sx>0]
    zmin=min(c.z for c in fv); yt=min(c.y for c in fv); yh=max(c.y for c in fv)
    bm=bmesh.new(); NSb=26; NRb=28; rings=[]
    toe_len=0.05; heel_len=0.035
    for k in range(NSb+1):
        u=k/NSb; y=yh+0.012+(yt-0.018-(yh+0.012))*u
        sl=[c for c in fv if abs(c.y-y)<0.012] or [c for c in fv if abs(c.y-y)<0.03] or fv
        xs=[c.x for c in sl]; xc=(max(xs)+min(xs))/2; w=(max(xs)-min(xs))/2+0.013
        top=max(c.z for c in sl)+0.014
        # toe box: rounded, slightly squared; heel rounded
        dt=(yt-0.018)-y; dh=y-(yh+0.012)
        ft=1.0; 
        if abs(dt)<toe_len: q=1-abs(dt)/toe_len; ft=math.sqrt(max(0.0,1-q*q))
        if abs(dh)<heel_len: q=1-abs(dh)/heel_len; ft=min(ft,math.sqrt(max(0.0,1-q*q)))
        ft=max(ft,0.08)
        w=max(0.02,w)*(0.55+0.45*ft); hh=(top-zmin)*(0.35+0.65*ft)
        row=[]
        for j in range(NRb):
            th=j/NRb*2*math.pi; c_=math.cos(th); s_=math.sin(th); pe=3.2
            x=xc+w*math.copysign(abs(c_)**(2/pe),c_); z=zmin+hh*0.5+hh*0.5*math.copysign(abs(s_)**(2/pe),s_)
            row.append(bm.verts.new((x,y,max(zmin-0.002,z))))
        rings.append(row)
    for k in range(NSb):
        for j in range(NRb): bm.faces.new([rings[k][j],rings[k][(j+1)%NRb],rings[k+1][(j+1)%NRb],rings[k+1][j]])
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    # shaft: rings fitted to the shin from ankle to mid-calf, flared cuff at the top
    sh_rings=[]; z0=an.z-0.03; z1=an.z+0.25; NZb=14; NRs=28; prof_=[]
    for k in range(NZb+1):
        z=z0+(z1-z0)*k/NZb; src=[c for c in lv if abs(c.z-z)<0.02]
        if len(src)<6: prof_.append(None); continue
        cx=sum(c.x for c in src)/len(src); cy=sum(c.y for c in src)/len(src)
        prof_.append([z,cx,cy,max(abs(c.x-cx) for c in src),max(abs(c.y-cy) for c in src)])
    good=[p for p in prof_ if p]; prof_=[p if p else dict(enumerate(good))[0][:] for p in prof_]
    for k in range(NZb+1): prof_[k][0]=z0+(z1-z0)*k/NZb
    for _ in range(4):
        prof_=[[prof_[k][0]]+[(prof_[max(0,k-1)][q]+2*prof_[k][q]+prof_[min(NZb,k+1)][q])/4 for q in (1,2,3,4)] for k in range(NZb+1)]
    for k,(z,cx,cy,rx,ry) in enumerate(prof_):
        cuff=0.010*sm(0.82,1.0,k/NZb); row=[]
        for j in range(NRs):
            th=j/NRs*2*math.pi
            row.append(bm.verts.new((cx+math.sin(th)*(rx+0.014+cuff),cy-math.cos(th)*(ry+0.014+cuff),z)))
        sh_rings.append(row)
    for k in range(len(sh_rings)-1):
        for j in range(NRs): bm.faces.new([sh_rings[k][j],sh_rings[k][(j+1)%NRs],sh_rings[k+1][(j+1)%NRs],sh_rings[k+1][j]])
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    uvl=bm.loops.layers.uv.new()
    for f in bm.faces:
        for l in f.loops: c=l.vert.co; l[uvl].uv=((c.x+c.y)*9,c.z*9)
    me=bpy.data.meshes.new('Boots'); bm.to_mesh(me); o=link(bpy.data.objects.new('Boots' if sx>0 else 'Boots.R',me)); me.materials.append(leather); smooth_shade(o)
    # sole + stacked heel (dark strap leather), slightly proud of the upper
    sb=bmesh.new(); outl=[]
    for k in range(NSb+1):
        row=rings[k]; outl.append((min(v.co.x for v in row)-0.004,max(v.co.x for v in row)+0.004,row[0].co.y))
    bm.free()
    def slab(y0,y1,zb,zt,pts):
        top=[];bot=[]
        for (xa,xb,y) in pts+[(xb_,xa_,y_) for (xa_,xb_,y_) in pts[::-1]]: pass
        L=[(p[0],p[2]) for p in pts]; R_=[(p[1],p[2]) for p in pts][::-1]; ring=L+R_
        vt=[sb.verts.new((x,y,zt)) for x,y in ring]; vb=[sb.verts.new((x,y,zb)) for x,y in ring]
        n=len(ring); sb.faces.new(vt); sb.faces.new(vb[::-1])
        for j in range(n): sb.faces.new([vb[j],vb[(j+1)%n],vt[(j+1)%n],vt[j]])
    slab(0,0,zmin-0.016,zmin+0.004,outl)
    hk=max(2,int(NSb*0.28)); slab(0,0,zmin-0.034,zmin-0.012,outl[:hk])
    bmesh.ops.recalc_face_normals(sb,faces=sb.faces[:])
    uvl=sb.loops.layers.uv.new()
    for f in sb.faces:
        for l in f.loops: c=l.vert.co; l[uvl].uv=(c.x*12+c.z*12,c.y*12)
    me=bpy.data.meshes.new('Sole'); sb.to_mesh(me); so=link(bpy.data.objects.new('Sole' if sx>0 else 'Sole.R',me)); me.materials.append(strapm); sb.free()
    rig_it(o); rig_it(so); return [o,so]
for sx_ in (1,-1): layers.extend(build_boot(sx_))
if RACE=='dragon':
    # three hooked claws breaking out through each boot toe
    tcb=bmesh.new(); tcv=[]
    for sx_ in (1,-1):
        fv=[V[i].co for i in range(len(V)) if is_(i,*FOOTB) and V[i].co.x*sx_>0]
        zmin=min(c.z for c in fv); yt=min(c.y for c in fv); xs=[c.x for c in fv if c.y<yt+0.04]; xc=(max(xs)+min(xs))/2
        for kx in (-1,0,1):
            r=bmesh.ops.create_cone(tcb,cap_ends=True,segments=6,radius1=0.012,radius2=0.0008,depth=0.065)
            for v in r['verts']:
                q=Matrix.Rotation(math.radians(-100),4,'X')@v.co; v.co=Vector((q.x+xc+kx*0.024,q.y+yt-0.05,q.z+zmin+0.016))
    me=bpy.data.meshes.new('ToeClaws'); tcb.to_mesh(me); tco=link(bpy.data.objects.new('ToeClaws',me)); me.materials.append(claw); me.uv_layers.new(); rig_it(tco); layers.append(tco)
# ---- breastplate: torso hull with max-filter (no anatomy), keel ridge, offset shell
torso_bvh=bvh_of(body,lambda i: is_(i,*TORSO))
tv=[V[i].co for i in range(len(V)) if is_(i,*TORSO)]
z0c=hip.z+0.05; z1c=nk.z-0.06
NZ=40; NT=72
def ctr(z):
    pts=[c for c in tv if abs(c.z-z)<0.03]
    if not pts: return Vector((0,0))
    return Vector((0, sum(c.y for c in pts)/len(pts)))
HULL=[]
for iz in range(NZ+1):
    z=z0c+(z1c-z0c)*iz/NZ; cc=ctr(z); row=[]
    for it in range(NT):
        th=it/NT*2*math.pi; d=Vector((math.sin(th),-math.cos(th),0))   # th=0 -> front (-y)
        o=Vector((cc.x,cc.y,z))+d*0.6; hit=torso_bvh.ray_cast(o,-d,0.7)
        row.append((hit[0]-Vector((cc.x,cc.y,z))).length if hit[0] is not None else 0.0)
    HULL.append((z,cc,row))
def maxfilt():
    out=[]
    for iz in range(NZ+1):
        row=[]
        for it in range(NT):
            m=0
            for dz in range(-6,7):
                jz=min(NZ,max(0,iz+dz))
                for dt in range(-6,7): m=max(m,HULL[jz][2][(it+dt)%NT])
            row.append(m)
        out.append(row)
    for _ in range(6):   # smooth
        out=[[ (out[iz][(it-1)%NT]+2*out[iz][it]+out[iz][(it+1)%NT]+out[max(0,iz-1)][it]+out[min(NZ,iz+1)][it])/6 for it in range(NT)] for iz in range(NZ+1)]
    return out
HF0=maxfilt()
def ellfit():
    out=[]
    for iz in range(NZ+1):
        row=HULL[iz][2]; R0=[r for r in row]
        a=max(R0[NT//4],R0[3*NT//4]); bf=max(R0[k%NT] for k in range(-4,5)); bb=max(R0[(NT//2+k)%NT] for k in range(-4,5))
        rr=[]
        for it in range(NT):
            th=it/NT*2*math.pi; cx=abs(math.sin(th)); cy=abs(math.cos(th)); b=bf if math.cos(th)>0 else bb
            p=2.4; rr.append(1.0/((cx/a)**p+(cy/b)**p)**(1/p) if a>0 and b>0 else 0)
        out.append(rr)
    for _ in range(40 if M else 8):   # males: a long smooth barrel, no pectoral/bust moulding
        out=[[ (out[max(0,iz-1)][it]+2*out[iz][it]+out[min(NZ,iz+1)][it])/4 for it in range(NT)] for iz in range(NZ+1)]
    return out
HE=ellfit()
if M:
    # monotone front profile: the plate never dips under the chest (flat male breastplate)
    for it in range(NT):
        col=[HE[iz][it] for iz in range(NZ+1)]; pk=max(range(NZ+1),key=lambda q:col[q])
        for iz in range(pk-1,-1,-1): col[iz]=max(col[iz],col[iz+1]*0.985)
        for iz in range(NZ+1): HE[iz][it]=col[iz]
    HF=[[0.08*HF0[iz][it]+0.92*max(HE[iz][it],HF0[iz][it]*0.88) for it in range(NT)] for iz in range(NZ+1)]
else:
    HF=[[0.35*HF0[iz][it]+0.65*max(HE[iz][it],HF0[iz][it]*0.9) for it in range(NT)] for iz in range(NZ+1)]
def hull_r(z,th):
    fz=(z-z0c)/(z1c-z0c)*NZ; iz=int(max(0,min(NZ-1,math.floor(fz)))); a=max(0,min(1,fz-iz))
    ft=(th%(2*math.pi))/(2*math.pi)*NT; it=int(math.floor(ft))%NT; b=ft-math.floor(ft)
    r00=HF[iz][it]; r01=HF[iz][(it+1)%NT]; r10=HF[iz+1][it]; r11=HF[iz+1][(it+1)%NT]
    return (r00*(1-b)+r01*b)*(1-a)+(r10*(1-b)+r11*b)*a
cu=layer('Cuirass',lambda i,c: is_(i,*TORSO) and hip.z+0.05<c.z<nk.z-0.07 and abs(c.x)<abs(sh.x)*0.9,0.0,0.0,plate,3)
for v in cu.data.vertices:
    c=v.co; z=max(z0c,min(z1c,c.z)); cc=ctr(z); dx=c.x-cc.x; dy=c.y-cc.y; th=math.atan2(dx,-dy)
    r=hull_r(z,th)+0.024
    keel=0.010*gauss(math.atan2(math.sin(th),math.cos(th)),0.22)*sm(z0c,z0c+0.12,z)
    r+=keel
    v.co=Vector((cc.x+math.sin(th)*r, cc.y-math.cos(th)*r, c.z))
solidify(cu,0.006,trim); smooth_shade(cu); layers.append(cu)
# fauld: two steel bands under the breastplate edge
for k in range(2):
    zt=z0c+0.012-k*0.032; zb=zt-0.036
    fb=bmesh.new(); ring=[]
    NT2=64
    for j,z in enumerate((zt,zb)):
        row=[]
        for it in range(NT2):
            th=it/NT2*2*math.pi; cc=ctr(z0c); r=hull_r(z0c,th)+0.03+0.008*k+0.012*j
            row.append(fb.verts.new((cc.x+math.sin(th)*r, cc.y-math.cos(th)*r, z)))
        ring.append(row)
    for it in range(NT2): fb.faces.new([ring[0][it],ring[0][(it+1)%NT2],ring[1][(it+1)%NT2],ring[1][it]])
    me=bpy.data.meshes.new('Fauld%d'%k); fb.to_mesh(me); o=link(bpy.data.objects.new('Fauld%d'%k,me)); me.materials.append(plate)
    uv=me.uv_layers.new()
    for p in me.polygons:
        for li in p.loop_indices:
            q=me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv=(math.atan2(q.x,-q.y)*0.6,q.z*3)
    solidify(o,0.004,trim); smooth_shade(o); layers.append(rig_it(o))
# ---- pauldrons: three lames per side
for sx in (1,-1):
    S=Vector((sx*abs(sh.x)*1.02,sh.y,sh.z+0.015))
    for k,(rad,e0,e1,dz) in enumerate(((0.105,0,62,0.0),(0.112,48,82,-0.012),(0.118,68,100,-0.026))):
        pb_=bmesh.new(); rows=[]
        NE=10; NA=28
        for ie in range(NE+1):
            e=math.radians(e0+(e1-e0)*ie/NE); row=[]
            for ia in range(NA+1):
                a=math.radians(-110+220*ia/NA)
                x=sx*math.sin(e)*math.cos(a); y=math.sin(e)*math.sin(a); z=math.cos(e)
                row.append(pb_.verts.new(S+Vector((x*rad*(1.0 if x*sx>0 else 0.7),y*rad,z*rad*0.85+dz))))
            rows.append(row)
        for ie in range(NE):
            for ia in range(NA):
                f=[rows[ie][ia],rows[ie][ia+1],rows[ie+1][ia+1],rows[ie+1][ia]]
                pb_.faces.new(f if sx>0 else f[::-1])
        me=bpy.data.meshes.new('Pauldron'); pb_.to_mesh(me); o=link(bpy.data.objects.new('Pauldron',me)); me.materials.append(plate)
        uv=me.uv_layers.new()
        for p in me.polygons:
            for li in p.loop_indices:
                q=me.vertices[me.loops[li].vertex_index].co-S; uv.data[li].uv=(q.y*6+0.3*k,q.z*6+q.x*3)
        solidify(o,0.005,trim); smooth_shade(o); layers.append(rig_it(o))
layers.append(layer('Bracers',lambda i,c: is_(i,*ARML) and (Vector((abs(c.x),c.y,c.z))-Vector((abs(el.x),el.y,el.z))).length>0.06 and (Vector((abs(c.x),c.y,c.z))-Vector((abs(wr.x),wr.y,wr.z))).length>0.03,0.018,0.004,leather,5))
layers.append(layer('Belt',lambda i,c: is_(i,*TORSO,'pelvis') and hip.z+0.03<c.z<hip.z+0.085,0.05,0.006,leather,6))
# ---- skirt hull (legs + pelvis, no arms)
leg_bvh=bvh_of(body,lambda i: base(DOM[i]) not in ARMSET)
zs0=hip.z+0.065; zs1=kn.z+(0.10 if not M else 0.06)
NZs=18; NTs=56
def hull2(z,th):
    d=Vector((math.sin(th),-math.cos(th),0)); o=Vector((0,0.0,z))+d*0.7; hit=leg_bvh.ray_cast(o,-d,0.75)
    return (hit[0]-Vector((0,0,z))).length if hit[0] is not None else 0.1
SK=[]; prev=[0]*NTs
for iz in range(NZs+1):
    z=zs0+(zs1-zs0)*iz/NZs; row=[]
    for it in range(NTs):
        th=it/NTs*2*math.pi; r=max(prev[it],hull2(z,th)); prev[it]=r; row.append(r)
    SK.append((z,row))
def skirt_r(iz,th_i,extra):
    z,row=SK[iz]; t=iz/NZs
    r=(row[(th_i-1)%NTs]+2*row[th_i]+row[(th_i+1)%NTs])/4+0.016+extra+t*0.035
    th=th_i/NTs*2*math.pi
    return r+0.009*t*math.sin(11*th+1.7)+0.005*t*math.sin(23*th)
sb=bmesh.new(); rows=[]
for iz in range(NZs+1):
    row=[]
    for it in range(NTs):
        th=it/NTs*2*math.pi; r=skirt_r(iz,it,0); z=SK[iz][0]
        row.append(sb.verts.new((math.sin(th)*r,-math.cos(th)*r,z)))
    rows.append(row)
for iz in range(NZs):
    for it in range(NTs): sb.faces.new([rows[iz][it],rows[iz][(it+1)%NTs],rows[iz+1][(it+1)%NTs],rows[iz+1][it]])
me=bpy.data.meshes.new('Skirt'); sb.to_mesh(me); sk=link(bpy.data.objects.new('Skirt',me)); me.materials.append(skirtm)
uv=me.uv_layers.new()
for p in me.polygons:
    for li in p.loop_indices:
        q=me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv=(math.atan2(q.x,-q.y)*1.2,q.z*4)
solidify(sk,0.004); smooth_shade(sk); layers.append(rig_it(sk))
# ---- tabard flaps front/back and leather tassets at the sides
def panel(name,thc,half,iz0,iz1,extra,mat,uvs=3.0,taper=0.0):
    pb2=bmesh.new(); rows=[]; NA=14
    for iz in range(iz0,iz1+1):
        row=[]; t=(iz-iz0)/max(1,iz1-iz0)
        for ia in range(NA+1):
            th=thc+(-half+2*half*ia/NA)*(1-taper*t)
            it=int(round(th/(2*math.pi)*NTs))%NTs
            r=skirt_r(iz,it,extra); z=SK[iz][0]
            row.append(pb2.verts.new((math.sin(th)*r,-math.cos(th)*r,z)))
        rows.append(row)
    # pointed hem
    for ia in range(NA+1):
        v=rows[-1][ia]; v.co.z-=0.03*(1-abs(ia/NA*2-1))
    for iz in range(len(rows)-1):
        for ia in range(NA): pb2.faces.new([rows[iz][ia],rows[iz][ia+1],rows[iz+1][ia+1],rows[iz+1][ia]])
    me=bpy.data.meshes.new(name); pb2.to_mesh(me); o=link(bpy.data.objects.new(name,me)); me.materials.append(mat)
    uv=me.uv_layers.new()
    for p in me.polygons:
        for li in p.loop_indices:
            q=me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv=(math.atan2(q.x,-q.y)*uvs*0.5,q.z*uvs)
    solidify(o,0.004,trim); smooth_shade(o); return rig_it(o)
layers.append(panel('TabardF',0.0,0.36,0,NZs,0.012,tabard,3.0,0.15))
layers.append(panel('TabardB',math.pi,0.42,0,NZs,0.012,tabard,3.0,0.15))
for sx in (1,-1): layers.append(panel('Tasset',sx*math.pi/2+sx*0.25,0.42,0,int(NZs*0.45),0.022,leather,4.0,0.1))
# ---- belt pouches + buckle
pbm=bmesh.new()
for sx in (-1,1):
    r=bmesh.ops.create_cube(pbm,size=1.0)
    for v in r['verts']: v.co=Vector((v.co.x*0.075,v.co.y*0.045,v.co.z*0.09))+Vector((sx*abs(hip.x)*1.6,-0.035,hip.z+0.01))
bmesh.ops.bevel(pbm,geom=pbm.edges[:],offset=0.01,segments=3,affect='EDGES')
pm=bpy.data.meshes.new('Pouches'); pbm.to_mesh(pm); po=link(bpy.data.objects.new('Pouches',pm)); pm.materials.append(leather)
uv=pm.uv_layers.new()
for poly in pm.polygons:
    for li in poly.loop_indices:
        p=pm.vertices[pm.loops[li].vertex_index].co; uv.data[li].uv=(p.x*20+p.y*20,p.z*20)
smooth_shade(po); layers.append(rig_it(po))
# ---- baldric strap across the breastplate (front + back), with a brass buckle
cbvh=BVHTree.FromObject(cu,bpy.context.evaluated_depsgraph_get())
def strap(name,ysgn,a,b,wid=0.019):
    stb=bmesh.new(); prs=[]
    for k in range(25):
        t=k/24; x=a[0]+(b[0]-a[0])*t; z=a[1]+(b[1]-a[1])*t
        o=Vector((x,ysgn*0.6,z)); hit=cbvh.ray_cast(o,Vector((0,-ysgn,0)),0.9)
        if hit[0] is None: continue
        prs.append((hit[0],hit[1]))
    for k in range(len(prs)):
        p,n=prs[k]; q=prs[min(k+1,len(prs)-1)][0]-prs[max(k-1,0)][0]; tg=n.cross(q).normalized()
        stb.verts.new(p+n*0.004+tg*wid); stb.verts.new(p+n*0.004-tg*wid)
    stb.verts.ensure_lookup_table()
    for k in range(len(prs)-1):
        f=[stb.verts[2*k],stb.verts[2*k+1],stb.verts[2*k+3],stb.verts[2*k+2]]; stb.faces.new(f if ysgn<0 else f[::-1])
    me=bpy.data.meshes.new(name); stb.to_mesh(me); o=link(bpy.data.objects.new(name,me)); me.materials.append(strapm)
    uv=me.uv_layers.new()
    for p in me.polygons:
        for li in p.loop_indices:
            q=me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv=(q.x*8,q.z*8)
    solidify(o,0.004); smooth_shade(o); return rig_it(o)
layers.append(strap('StrapF',-1,(-abs(sh.x)*0.62,nk.z-0.07),(abs(hip.x)*1.05,z0c+0.02)))
layers.append(strap('StrapB',1,(-abs(sh.x)*0.62,nk.z-0.07),(abs(hip.x)*1.05,z0c+0.02)))
bb=bmesh.new(); bmesh.ops.create_cube(bb,size=1.0)
for v in bb.verts: v.co=Vector((v.co.x*0.05,v.co.y*0.012,v.co.z*0.04))
bmesh.ops.bevel(bb,geom=bb.edges[:],offset=0.004,segments=2,affect='EDGES')
mid=(-abs(sh.x)*0.62*0.45+abs(hip.x)*1.05*0.55, (nk.z-0.07)*0.45+(z0c+0.02)*0.55)
hit=cbvh.ray_cast(Vector((mid[0],-0.6,mid[1])),Vector((0,1,0)),0.9)
me=bpy.data.meshes.new('Buckle'); bb.to_mesh(me); o=link(bpy.data.objects.new('Buckle',me)); me.materials.append(brass)
if hit[0] is not None: o.location=hit[0]+hit[1]*0.008
bpy.context.view_layer.update(); o.data.transform(o.matrix_world); o.location=(0,0,0)
uv=me.uv_layers.new(); smooth_shade(o); layers.append(rig_it(o,'bone','spine03' if 'spine03' in BONES else 'spine01'))
bb=bmesh.new(); bmesh.ops.create_cube(bb,size=1.0)
for v in bb.verts: v.co=Vector((v.co.x*0.06,v.co.y*0.014,v.co.z*0.05))
bmesh.ops.bevel(bb,geom=bb.edges[:],offset=0.005,segments=2,affect='EDGES')
me=bpy.data.meshes.new('BeltBuckle'); bb.to_mesh(me); o=link(bpy.data.objects.new('BeltBuckle',me)); me.materials.append(brass)
fy=min(V[i].co.y for i in range(len(V)) if abs(V[i].co.x)<0.04 and abs(V[i].co.z-(hip.z+0.06))<0.03)
o.data.transform(Matrix.Translation((0,fy-0.058,hip.z+0.058))); uv=me.uv_layers.new(); smooth_shade(o); layers.append(rig_it(o,'bone','spine01'))
# ---- cape (as build_chars3)
try:
    w=abs(sh.x)*2.3; top=sh.z+0.02; L=top-kn.z+(-0.12)
    cb=bmesh.new(); nx,ny=18,30; vv={}
    for j in range(ny+1):
        for i in range(nx+1): vv[i,j]=cb.verts.new((-w/2+w*i/nx,0.16,top-L*j/ny))
    for j in range(ny):
        for i in range(nx): cb.faces.new([vv[i,j],vv[i+1,j],vv[i+1,j+1],vv[i,j+1]])
    cm=bpy.data.meshes.new('Cape'); cb.to_mesh(cm); cape=link(bpy.data.objects.new('Cape',cm))
    uvc=cm.uv_layers.new()
    for poly in cm.polygons:
        for li in poly.loop_indices:
            p=cm.vertices[cm.loops[li].vertex_index].co; uvc.data[li].uv=(p.x*3,p.z*3)
    fullbvh=BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get())
    for v in cm.vertices:
        t=(top-v.co.z)/L; x=v.co.x
        hit=fullbvh.ray_cast(Vector((x*(1-0.25*t),0.6,v.co.z)),Vector((0,-1,0)),1.0)
        backy=hit[0].y if hit[0] is not None else 0.12
        if t<0.35: y=backy+0.035+0.03*t
        else: y=max(backy+0.045,0.13)+0.10*(t-0.35)
        fold=0.026*math.sin(x*36+1.3)*min(1,t*1.6)+0.009*math.sin(x*83)*t
        v.co=Vector((x*(1-0.10*t*(1-t)),y+fold,v.co.z-0.02*math.cos(x*36)*t))
    cm.materials.append(capem); solidify(cape,0.006); smooth_shade(cape); layers.append(rig_it(cape)); print('CAPE ok')
except Exception as e: print('CAPE fail',e)
# ---------------- race kits
extra=[]
def curve_obj(name,pts,radii,mat,bone,res=6):
    cu_=bpy.data.curves.new(name,'CURVE'); cu_.dimensions='3D'; sp=cu_.splines.new('POLY'); sp.points.add(len(pts)-1)
    for k,p in enumerate(pts): sp.points[k].co=(*p,1); sp.points[k].radius=radii[k]
    cu_.bevel_depth=1.0; cu_.bevel_resolution=res; cu_.use_fill_caps=True
    o=link(bpy.data.objects.new(name,cu_)); act(o); bpy.ops.object.convert(target='MESH'); o=bpy.context.view_layer.objects.active
    o.data.materials.clear(); o.data.materials.append(mat)
    if not o.data.uv_layers:
        uv=o.data.uv_layers.new()
        for p in o.data.polygons:
            for li in p.loop_indices:
                q=o.data.vertices[o.data.loops[li].vertex_index].co; uv.data[li].uv=(q.x*20+q.y*14,q.z*20)
    smooth_shade(o); return rig_it(o,'bone',bone)
def horn_pts(style,sx,root,s=1.0):
    pts=[];rad=[]; n=40
    for k in range(n):
        t=k/(n-1)
        if style=='A':   # ram curl: back, down, forward around the ear
            a=t*4.4; r=0.055*s*(1-0.45*t)
            p=(sx*(0.012+0.04*t*s), 0.01+r*math.sin(a)*0.9+0.015*t, r*(math.cos(a)-1)*0.9+0.03*s*t)
        elif style=='B': # tall swept back
            p=(sx*(0.01+0.035*t*s), 0.10*s*t*t+0.02*t, 0.13*s*t-0.04*s*t*t)
        else:            # short forward hook
            p=(sx*(0.012+0.03*t*s), 0.03*s*math.sin(t*2.2), 0.06*s*t+0.01*math.sin(t*3))
        pts.append((root.x+p[0],root.y+p[1],root.z+p[2]))
        base_r={'A':0.021,'B':0.018,'C':0.016}[style]*s
        rad.append(base_r*(1-t)**0.75*(1+0.10*math.sin(t*46))+0.0015)
    return pts,rad
if RACE=='tiefling':
    for style in ('A','B','C'):
        for sx in (-1,1):
            root=Vector((sx*0.040*HS,yF+0.060*HS,htop-0.035*HS))
            p,r=horn_pts(style,sx,root,(1.0 if M else 0.85)*HS*{'A':1.45,'B':1.7,'C':1.6}[style]); extra.append(curve_obj('Horn'+style,p,r,horn,'head'))
    # tail with a spade tip
    base_z=hip.z+0.03; yb=max(V[i].co.y for i in range(len(V)) if is_(i,'spine01','pelvis') and abs(V[i].co.x)<0.03)
    pts=[];rad=[]
    for k in range(30):
        t=k/29; pts.append((0.30*math.sin(t*3.1)*t, yb-0.01+0.24*t, base_z-0.85*t+0.32*t*t)); rad.append(0.028*(1-0.75*t)+0.004)
    extra.append(curve_obj('Tail',pts,rad,horn if False else trim,'spine01'))
    tp=Vector(pts[-1]); dv=(Vector(pts[-1])-Vector(pts[-3])).normalized()
    spb=bmesh.new(); sd=Vector((1,0,0)).cross(dv).normalized(); side=dv.cross(sd).normalized()
    ring=[tp+side*0.035, tp+dv*0.07, tp-side*0.035, tp-dv*0.008]
    vs=[spb.verts.new(p+sd*0.006) for p in ring]+[spb.verts.new(p-sd*0.006) for p in ring]
    spb.faces.new(vs[:4]); spb.faces.new(vs[4:][::-1])
    for k in range(4): spb.faces.new([vs[k],vs[4+k],vs[4+(k+1)%4],vs[(k+1)%4]][::-1])
    me=bpy.data.meshes.new('TailTip'); spb.to_mesh(me); o=link(bpy.data.objects.new('TailTip',me)); me.materials.append(trim); me.uv_layers.new()
    extra.append(rig_it(o,'bone','spine01'))
if RACE=='orc':
    for sx in (-1,1):
        mz=EYE.z-0.085*HS; root=Vector((sx*0.024*HS,yF+0.022*HS,mz-0.008*HS))
        pts=[];rad=[]
        for k in range(14):
            t=k/13; pts.append((root.x+sx*0.012*t*HS, root.y+(-0.014*t+0.012*t*t)*HS, root.z+0.042*(1 if M else 0.75)*t*HS)); rad.append((0.0085*(1-t)**0.8+0.0012)*HS)
        extra.append(curve_obj('Tusk',pts,rad,tusk,JAW))
beards=[]
if M and RACE in ('human','dwarf','orc','tiefling'):
    hv=[(i,REF+(V[i].co-REF)/HS,V[i].normal.copy()) for i in range(len(V)) if V[i].co.z>EYE.z-0.15*HS and V[i].co.z<EYE.z-0.035*HS and V[i].co.y<yF+0.085*HS and abs(V[i].co.x)<0.075*HS]
    mouthz=EYE.z-0.078
    def beard(name,L0,L1,dens,fork=False,mous=True):
        bb_=bmesh.new(); rr=random.Random(5); uvsl=[]
        rr.shuffle(hv)
        cnt=0
        for (i,c,n) in hv:
            if rr.random()>dens: continue
            inlip=abs(c.x)<0.028 and abs(c.z-mouthz)<0.012 and c.y<yF+0.03
            if inlip: continue
            mst=c.z>mouthz+0.004
            if mst and (not mous or abs(c.x)>0.03 or c.z>mouthz+0.02): continue
            if not mst and c.z>mouthz+0.03 and abs(c.x)<0.045: continue   # keep cheeks under the eyes clear
            chin=gauss(c.x,0.03)
            Lg=(L0+(L1-L0)*chin) if not mst else L0*0.6
            dn=Vector((0,0,-1)); nn=Vector((n.x,n.y,0)).normalized() if (n.x or n.y) else Vector((0,-1,0))
            if mst: dn=Vector((math.copysign(0.6,c.x),0,-1)).normalized()
            if fork and not mst: dn=Vector((math.copysign(0.18,c.x) if abs(c.x)>0.004 else 0,0,-1)).normalized()
            d=(dn*1.0+nn*0.35).normalized(); tg=nn.cross(d).normalized(); w=0.0075+0.004*rr.random()
            u0=rr.randrange(8)/8.0
            pts=[]; segs=4
            for s_ in range(segs+1):
                t=s_/segs; p=c+n*0.0015+d*Lg*t+nn*0.01*t*t*(1 if not fork else 0.4)
                if fork and not mst: p.x*= (1-0.55*t) if abs(c.x)<0.03 else 1-0.25*t
                pts.append(p)
            vs=[]
            for s_,p in enumerate(pts):
                ww=w*(1-0.55*s_/segs); vs.append((bb_.verts.new(p+tg*ww),bb_.verts.new(p-tg*ww)))
            for s_ in range(segs):
                f=bb_.faces.new([vs[s_][0],vs[s_][1],vs[s_+1][1],vs[s_+1][0]]); uvsl.append((f,u0,s_/segs,(s_+1)/segs))
            cnt+=1
        bb_.faces.ensure_lookup_table(); uvl=bb_.loops.layers.uv.new()
        for (f,u0,v0,v1) in uvsl:
            ls=f.loops; ls[0][uvl].uv=(u0,1-v0); ls[1][uvl].uv=(u0+0.125,1-v0); ls[2][uvl].uv=(u0+0.125,1-v1); ls[3][uvl].uv=(u0,1-v1)
        for v in bb_.verts: v.co=REF+(v.co-REF)*HS
        me=bpy.data.meshes.new(name); bb_.to_mesh(me); o=link(bpy.data.objects.new(name,me)); me.materials.append(beardm)
        smooth_shade(o); o=rig_it(o); print('BEARD',name,cnt); return o
    beards.append(beard('Beard_short',0.012,0.022,0.55))
    beards.append(beard('Beard_full',0.03,0.07,0.7))
    beards.append(beard('Beard_long',0.05,0.20 if RACE=='dwarf' else 0.15,0.75,fork=(RACE=='dwarf')))
# ---------------- dragon head
dragon_morph=None
if RACE=='dragon':
    for o in (brows,lashes,eyes,teeth,tongue):
        if o: bpy.data.objects.remove(o,do_unlink=True)
    NECKB=('neck01','neck02','neck03')+TORSO
    zmid=nk.z+0.5*(HB.z-nk.z)
    kill=set(i for i in range(len(V)) if V[i].co.z>HB.z+0.01 or (V[i].co.z>zmid and base(DOM[i]) not in NECKB))
    hv_=[V[i].co for i in kill]
    hz=min(c.z for c in hv_)+0.01
    print('DRAGON cut',round(hz,3),'killed',len(kill))
    hmin=Vector((min(c.x for c in hv_),min(c.y for c in hv_),min(c.z for c in hv_))); hmax=Vector((max(c.x for c in hv_),max(c.y for c in hv_),max(c.z for c in hv_)))
    bm=bmesh.new(); bm.from_mesh(body.data); bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.index in kill],context='VERTS')
    # thicken the neck a little
    for v in bm.verts:
        if v.co.z>nk.z-0.02:
            k=sm(nk.z-0.06,hz,v.co.z); v.co.x*=1+0.60*k; v.co.y=v.co.y*(1+0.40*k)
    bm.to_mesh(body.data); bm.free()
    sc=(1.0 if M else 0.9)*HS*1.35
    yBk=hmax.y+0.02; yTip=yF-0.24*sc; ye=EYE.y+0.005; ze=ORB.z
    zcr=ze+0.02
    def prof(s,P):
        y=yBk+(yTip-yBk)*s
        back=math.sqrt(max(0.0,math.sin(math.pi/2*min(1.0,s/0.16))))
        w=(0.068*sc*(1-sm(0.45,1.0,s)*0.55)+P['wide']*sm(0.3,0.5,s)*(1-sm(0.6,0.9,s)))*(0.35+0.65*back)
        hu=(0.075*sc*(1-sm(0.3,0.95,s)*0.62))*(0.4+0.6*back)
        hd=(zcr-hz+0.015)*(1-sm(0.32,0.6,s))+0.022*sc*sm(0.32,0.6,s)
        hd*=(0.6+0.4*back)
        zc=zcr-P['drop']*sm(0.42,1.0,s)
        return y,w,hu,hd,zc
    P0=dict(wide=0.0,drop=0.045*sc,brow=0.012,snout=0.0)
    NS=30; NR=32
    def head_verts(P):
        out=[]
        for i_ in range(NS+1):
            s=i_/NS; s2=min(1.0,s*(1+P['snout'])) if s>0.45 else s
            y,w,hu,hd,zc=prof(s,P)
            if s>0.45: y=yBk+(yTip-yBk)*(0.45+(s-0.45)*(1+P['snout']))
            for j in range(NR):
                th=j/NR*2*math.pi; cth=math.cos(th); sth=math.sin(th); pexp=2.6
                x=w*math.copysign(abs(cth)**(2/pexp),cth); zz=(hu if sth>0 else hd)*math.copysign(abs(sth)**(2/pexp),sth)
                # brow ridges over the eyes, nostril bumps near the tip, scale ridge on top
                bro=P['brow']*gauss(s-0.43,0.05)*gauss(abs(x)-w*0.7,w*0.25)*(1 if sth>0.2 else 0)
                zz+=bro*0.6; x+=math.copysign(bro*0.5,x)
                nos=0.008*gauss(s-0.93,0.03)*gauss(abs(x)-w*0.45,w*0.18)*(1 if sth>0.3 else 0)
                zz+=nos
                cheek=0.010*gauss(s-0.3,0.06)*gauss(sth+0.1,0.3)
                x+=math.copysign(cheek,x)
                if i_==NS: x*=0.25; zz*=0.4
                out.append(Vector((x,y,zc+zz)))
        return out
    hvs=head_verts(P0)
    hb_=bmesh.new(); vs=[hb_.verts.new(p) for p in hvs]
    for i_ in range(NS):
        for j in range(NR): hb_.faces.new([vs[i_*NR+j],vs[i_*NR+(j+1)%NR],vs[(i_+1)*NR+(j+1)%NR],vs[(i_+1)*NR+j]])
    hb_.faces.new([vs[j] for j in range(NR)][::-1]); hb_.faces.new([vs[NS*NR+j] for j in range(NR)])
    uvl=hb_.loops.layers.uv.new()
    for f in hb_.faces:
        for l in f.loops:
            k=l.vert.index; i_=k//NR; j=k%NR; l[uvl].uv=(j/NR*3.0,i_/NS*4.0)
    bmesh.ops.recalc_face_normals(hb_,faces=hb_.faces[:]); hb_.normal_update()
    me=bpy.data.meshes.new('DragonHead'); hb_.to_mesh(me); dh=link(bpy.data.objects.new('DragonHead',me)); me.materials.append(dhide)
    smooth_shade(dh); rig_it(dh,'bone','head'); extra.append(dh)
    # alternate snout shapes as shape keys later (same topology)
    dragon_morph=dict(obj=dh,keys={'snout_long':head_verts(dict(P0,snout=0.18)),'brow_heavy':head_verts(dict(P0,brow=0.026)),'jaw_wide':head_verts(dict(P0,wide=0.018)),'snout_drop':head_verts(dict(P0,drop=0.07*sc))})
    # lower jaw
    jb=bmesh.new(); NJ=22; NRJ=20; jv=[]
    for i_ in range(NJ+1):
        s=0.36+0.60*i_/NJ; y,w,hu,hd,zc=prof(s,P0); top=zc-hd-0.002; dep=(0.036*sc*(1-sm(0.3,1.0,s)*0.55)); wj=w*0.86
        for j in range(NRJ+1):
            th=math.pi+math.pi*j/NRJ; x=wj*math.cos(th); z=top+dep*math.sin(th)
            if j in (0,NRJ): z=top
            jv.append(jb.verts.new((x,y,z)))
    for i_ in range(NJ):
        for j in range(NRJ):
            a=i_*(NRJ+1)+j; b=a+NRJ+1; jb.faces.new([jv[a],jv[a+1],jv[b+1],jv[b]])
    uvl=jb.loops.layers.uv.new()
    for f in jb.faces:
        for l in f.loops:
            k=l.vert.index; l[uvl].uv=((k%(NRJ+1))/NRJ*2.0,(k//(NRJ+1))/NJ*3.0)
    bmesh.ops.recalc_face_normals(jb,faces=jb.faces[:])
    me=bpy.data.meshes.new('DragonJaw'); jb.to_mesh(me); dj=link(bpy.data.objects.new('DragonJaw',me)); me.materials.append(dbelly)
    solidify(dj,0.004); smooth_shade(dj); rig_it(dj,'bone',JAW); extra.append(dj)
    # teeth along upper and lower jaw edges
    tb=bmesh.new()
    for i_ in range(12):
        s=0.55+0.4*i_/11; y,w,hu,hd,zc=prof(s,P0)
        for sx in (-1,1):
            x=sx*w*0.80; zt=zc-hd
            r=bmesh.ops.create_cone(tb,cap_ends=True,segments=6,radius1=0.0045,radius2=0.0003,depth=0.016 if i_%3 else 0.026)
            for v in r['verts']: v.co=Vector((v.co.x+x,v.co.y+y,-v.co.z+zt-0.004))
    me=bpy.data.meshes.new('DragonTeeth'); tb.to_mesh(me); dt_=link(bpy.data.objects.new('DragonTeeth',me)); me.materials.append(tusk); me.uv_layers.new(); rig_it(dt_,'bone','head'); extra.append(dt_)
    # eyes (slit-pupil shader in three) + lids on the orbicularis bones (blink)
    se=(ye-yBk)/(yTip-yBk); y_,w_,hu_,hd_,zc_=prof(se,P0)
    for sx in (-1,1):
        er=0.017*sc; ex=sx*(w_*0.95)
        ec=Vector((ex,ye,ORB.z))
        eb=bmesh.new(); bmesh.ops.create_uvsphere(eb,u_segments=24,v_segments=16,radius=er)
        rot=Matrix.Rotation(math.radians(90),4,'X')
        for v in eb.verts: v.co=rot@v.co
        az=Matrix.Rotation(sx*math.radians(-55),4,'Z')
        for v in eb.verts: v.co=az@v.co+ec
        uvl=eb.loops.layers.uv.new()
        for f in eb.faces:
            for l in f.loops:
                q=az.inverted()@(l.vert.co-ec); l[uvl].uv=(0.5+q.x/er*0.5,0.5+q.z/er*0.5)
        me=bpy.data.meshes.new('DragonEye'); eb.to_mesh(me); eo=link(bpy.data.objects.new('DragonEye',me)); me.materials.append(deye); smooth_shade(eo)
        rig_it(eo,'bone','eye.'+('L' if sx>0 else 'R')); extra.append(eo)
        for (nm,e0,e1,bn) in (('DragonLidU',22,95,'orbicularis03'),('DragonLidD',-95,-12,'orbicularis04')):
            lb=bmesh.new(); rows=[]
            for ie in range(9):
                el_=math.radians(e0+(e1-e0)*ie/8); row=[]
                for ia in range(17):
                    a=math.radians(-100+200*ia/16)
                    q=Vector((math.sin(a)*math.cos(el_),-math.cos(a)*math.cos(el_),math.sin(el_)))*er*1.16
                    row.append(lb.verts.new(az@q+ec))
                rows.append(row)
            for ie in range(8):
                for ia in range(16):
                    f=[rows[ie][ia],rows[ie][ia+1],rows[ie+1][ia+1],rows[ie+1][ia]]; lb.faces.new(f)
            uvl=lb.loops.layers.uv.new()
            for f in lb.faces:
                for l in f.loops: l[uvl].uv=(l.vert.co.x*40,l.vert.co.z*40)
            me=bpy.data.meshes.new(nm); lb.to_mesh(me); lo=link(bpy.data.objects.new(nm,me)); me.materials.append(dhide); solidify(lo,0.0015); smooth_shade(lo)
            bname=bn+('.L' if sx>0 else '.R'); rig_it(lo,'bone',bname if bname in BONES else 'head'); extra.append(lo)
    # horns (three styles) and a frill of spines down the back of the skull and neck
    for style in ('A','B','C'):
        for sx in (-1,1):
            root=Vector((sx*0.045*sc,yBk-0.05,zcr+0.05*sc))
            pts=[];rad=[]
            for k in range(30):
                t=k/29
                if style=='A': p=(sx*(0.02*t),0.16*t*sc,0.05*t-0.03*t*t)
                elif style=='B': p=(sx*(0.05*t),0.10*t*sc,0.13*t*sc)
                else: p=(sx*(0.03*t+0.01*math.sin(t*6)),0.12*t*sc,-0.02*t+0.05*t*t)
                pts.append((root.x+p[0],root.y+p[1],root.z+p[2])); rad.append(0.019*sc*(1-t)**0.8*(1+0.06*math.sin(t*36))+0.0015)
            extra.append(curve_obj('Horn'+style,pts,rad,horn,'head'))
    fb_=bmesh.new()
    for k in range(9):
        t=k/8; y=yBk-0.02+0.09*t; z=zcr+0.06*sc-0.17*t; h=0.03*(1-0.6*t)*sc
        r=bmesh.ops.create_cone(fb_,cap_ends=True,segments=4,radius1=0.008*(1-0.5*t),radius2=0.0004,depth=h)
        for v in r['verts']:
            q=Matrix.Rotation(math.radians(-120),4,'X')@v.co; v.co=Vector((q.x*0.5,q.y+y+h*0.3,q.z+z))
    me=bpy.data.meshes.new('Frill'); fb_.to_mesh(me); fo=link(bpy.data.objects.new('Frill',me)); me.materials.append(horn); me.uv_layers.new(); rig_it(fo,'bone','head' if True else 'neck01'); extra.append(fo)
    # claws on every fingertip
    clb=bmesh.new(); clv={}
    for side in ('L','R'):
        for f in range(1,6):
            n='finger%d-3.%s'%(f,side)
            if n not in BONES: continue
            h=B(n); t_=BT(n); d=(t_-h).normalized()
            r=bmesh.ops.create_cone(clb,cap_ends=True,segments=6,radius1=0.0045,radius2=0.0003,depth=0.022)
            q=Vector((0,0,1)).rotation_difference(d).to_matrix().to_4x4()
            for v in r['verts']: v.co=q@(v.co+Vector((0,0,0.011)))+t_-d*0.004; clv[v]=n
    me=bpy.data.meshes.new('Claws'); clb.to_mesh(me); co_=link(bpy.data.objects.new('Claws',me)); me.materials.append(claw); me.uv_layers.new()
    groups={}
    for k,(v,n) in enumerate(clv.items()): groups.setdefault(n,[]).append(k)
    for n,ids in groups.items(): g=co_.vertex_groups.new(name=n); g.add(ids,1.0,'REPLACE')
    co_.parent=rig; am=co_.modifiers.new('Armature','ARMATURE'); am.object=rig; extra.append(co_)
    # heavy tail with a spine ridge
    base_z=hip.z+0.02; yb=max(V[i].co.y for i in range(len(V)) if is_(i,'spine01','pelvis') and abs(V[i].co.x)<0.03)
    pts=[];rad=[]
    for k in range(30):
        t=k/29; pts.append((0.10*math.sin(t*2.6)*t, yb-0.03+0.30*t, base_z-0.80*t+0.18*t*t)); rad.append(0.07*sc*(1-0.85*t)+0.006)
    extra.append(curve_obj('Tail',pts,rad,dhide,'spine01',res=8))
print('EXTRA',[o.name for o in extra])
# ---------------- relaxed standing pose -> rest pose
act(rig); bpy.ops.object.mode_set(mode='POSE'); pb=rig.pose.bones
def rot(n,axis,deg):
    if n in pb: b=pb[n]; b.rotation_mode='XYZ'; e=list(b.rotation_euler); e['XYZ'.index(axis)]+=math.radians(deg); b.rotation_euler=e
bpy.ops.object.mode_set(mode='OBJECT')
def aim(n,target):
    b=pb[n]; h=b.head.copy(); d=(b.tail-b.head).normalized(); q=d.rotation_difference(Vector(target).normalized())
    b.matrix=Matrix.Translation(h)@q.to_matrix().to_4x4()@Matrix.Translation(-h)@b.matrix
    bpy.context.view_layer.update()
spread=0.34 if RACE in ('orc','dwarf','dragon') else 0.29
for side,sx in (('L',1),('R',-1)):
    s_='.'+side
    aim('upperarm01'+s_,(spread*sx,0.04,-1.0)); aim('upperarm02'+s_,(spread*sx,0.04,-1.0))
    aim('lowerarm01'+s_,(0.16*sx,-0.24,-1.0)); aim('lowerarm02'+s_,(0.16*sx,-0.24,-1.0))
    for f in range(1,6):
        for k in (1,2,3): rot('finger%d-%d%s'%(f,k,s_),'X',12 if f>1 else 5)
bpy.context.view_layer.update()
for o in [x for x in bpy.data.objects if x.type=='MESH']:
    arm=[m for m in o.modifiers if m.type=='ARMATURE']
    if not arm: continue
    name=arm[0].name
    with bpy.context.temp_override(object=o,active_object=o): bpy.ops.object.modifier_copy(modifier=name)
    with bpy.context.temp_override(object=o,active_object=o): bpy.ops.object.modifier_apply(modifier=name)
act(rig); bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.select_all(action='SELECT'); bpy.ops.pose.armature_apply(selected=False); bpy.ops.object.mode_set(mode='OBJECT')
for o in [x for x in bpy.data.objects if x.type=='MESH']:
    for m in o.modifiers:
        if m.type=='ARMATURE': m.object=rig
# ---------------- face morph targets (after the pose bake; head is unchanged by the arm pose)
def add_keys(o,fn_map):
    if not o: return
    o.shape_key_add(name='Basis',from_mix=False)
    for nm,fn in fn_map.items():
        k=o.shape_key_add(name=nm,from_mix=False)
        for i,v in enumerate(o.data.vertices): k.data[i].co=fn(v.co.copy())
if RACE!='dragon':
    def fr(c): return sm(yF+0.10,yF+0.02,c.y)*(1 if c.z>HB.z-0.02 else 0)
    def m_jaw(c): k=gauss(c.z-(EYE.z-0.10),0.03)*fr(c); c.x*=1+0.12*k; return c
    def m_chin(c): k=gauss(c.z-(EYE.z-0.115),0.018)*gauss(c.x,0.025)*fr(c); c.z-=0.010*k; c.y-=0.008*k; return c
    def m_nose(c): k=gauss(c.z-(EYE.z-0.04),0.016)*gauss(c.x,0.014)*fr(c); c.y-=0.010*k; c.z-=0.002*k; return c
    def m_brow(c): k=gauss(c.z-(EYE.z+0.02),0.01)*gauss(c.x,0.05)*fr(c); c.y-=0.007*k; c.z-=0.002*k; return c
    def m_cheek(c): k=gauss(c.z-(EYE.z-0.025),0.012)*gauss(abs(c.x)-0.048,0.014)*fr(c); c.x*=1+0.08*k; c.y-=0.004*k; return c
    def m_narrow(c): k=sm(EYE.z+0.06,EYE.z-0.02,c.z)*fr(c)*(1 if c.z>HB.z else 0); c.x*=1-0.06*k; return c
    EXo=abs(EYE.x) if abs(EYE.x)>0.012 else 0.032
    def eyed(c): return math.hypot(abs(c.x)-EXo,c.z-EYE.z)
    def m_eyetilt(c): k=gauss(eyed(c),0.014)*fr(c); c.z+=0.0045*k*max(-1.0,min(1.0,(abs(c.x)-EXo)/0.014)); return c
    def m_eyebig(c):
        d=eyed(c); k=gauss(d,0.012)*fr(c)
        if d>1e-5: c.z+=0.18*k*(c.z-EYE.z); c.x+=math.copysign(0.10*k*(abs(c.x)-EXo),c.x)
        return c
    def m_nosewide(c): k=gauss(c.z-(EYE.z-0.045),0.013)*gauss(c.x,0.018)*fr(c); c.x*=1+0.32*k; return c
    def m_lips(c): mz=EYE.z-0.075; k=gauss(c.z-mz,0.010)*gauss(c.x,0.02)*fr(c); c.y-=0.004*k; c.z+=0.25*k*(c.z-mz); return c
    def m_hollow(c): k=gauss(c.z-(EYE.z-0.06),0.016)*gauss(abs(c.x)-0.05,0.014)*fr(c); c.x*=1-0.06*k; c.y+=0.004*k; return c
    def m_age(c):
        f=fr(c); k=gauss(c.z-(EYE.z-0.10),0.025)*gauss(abs(c.x)-0.045,0.02)*f; c.z-=0.005*k; c.x*=1+0.03*k   # jowls
        k2=gauss(eyed(c)-0.012,0.006)*f*(1 if c.z<EYE.z else 0); c.z-=0.0015*k2; c.y-=0.001*k2               # under-eye bags
        k3=gauss(c.z-(EYE.z+0.012),0.008)*gauss(abs(c.x)-EXo,0.02)*f; c.z-=0.002*k3                          # lidded brows
        return c
    FM={k:canon(v) for k,v in {'jaw_wide':m_jaw,'chin_long':m_chin,'nose_long':m_nose,'brow_heavy':m_brow,'cheek_high':m_cheek,'face_narrow':m_narrow,
        'eye_tilt':m_eyetilt,'eye_big':m_eyebig,'nose_wide':m_nosewide,'lips_full':m_lips,'cheek_hollow':m_hollow,'age':m_age}.items()}
    add_keys(body,FM); add_keys(brows,{k:FM[k] for k in ('brow_heavy','face_narrow','cheek_high','eye_tilt','age')}); add_keys(lashes,{k:FM[k] for k in ('eye_tilt','eye_big','age')})
    for b_ in beards: add_keys(b_,{k:FM[k] for k in ('jaw_wide','chin_long','face_narrow')})
elif dragon_morph:
    o=dragon_morph['obj']; o.shape_key_add(name='Basis',from_mix=False)
    for nm,vs in dragon_morph['keys'].items():
        k=o.shape_key_add(name=nm,from_mix=False)
        for i in range(len(vs)): k.data[i].co=vs[i]
    for v_ in o.data.vertices: pass
tri=0; vis=0
for o in [x for x in bpy.data.objects if x.type=='MESH']:
    me=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); n=sum(len(p.vertices)-2 for p in me.polygons); tri+=n
    if not (o.name.startswith('Hair_') or o.name.startswith('Beard') or o.name.startswith('Horn')): vis+=n
print('TRIS total',tri,'always-visible',vis)
meta={'race':RACE,'sex':SEX,'hairs':[o.name for o in hair_objs],'beards':[o.name for o in beards],'eyeZ':EYE.z,'yF':yF}
json.dump(meta,open(OUT.replace('.glb','.json'),'w'))
for o in bpy.data.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_yup=True,export_animations=False,export_skins=True,export_morph=True,export_apply=False,export_image_format='JPEG',export_jpeg_quality=92,use_selection=False)
print('DONE')
