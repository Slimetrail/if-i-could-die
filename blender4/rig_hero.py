# Rig a ready-made (Meshy) hero mesh: proportional humanoid skeleton, automatic (heat) weights with a nearest-bone fallback,
# cloak guard (no arm weights on the cape behind the back), arms lowered from A-pose to a relaxed stance and baked as rest pose.
# Usage: blender -b --factory-startup -P rig_hero.py -- in.glb out.glb [arm_down_deg]
import bpy, bmesh, math, sys, json
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
a=sys.argv[sys.argv.index('--')+1:]; IN,OUT=a[0],a[1]; DOWN=float(a[2]) if len(a)>2 else -1
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=IN)
meshes=[o for o in bpy.data.objects if o.type=='MESH']
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active=meshes[0]
if len(meshes)>1: bpy.ops.object.join()
body=bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
for o in [o for o in bpy.data.objects if o.type=='EMPTY']: bpy.data.objects.remove(o)
V=[v.co.copy() for v in body.data.vertices]
zmin=min(c.z for c in V); zmax=max(c.z for c in V); Hh=zmax-zmin
cx=sum(c.x for c in V)/len(V); 
def sl(z0,z1): return [c for c in V if z0<=c.z<=z1]
mid=sl(zmin+0.45*Hh,zmin+0.6*Hh); cy=sorted(c.y for c in mid)[len(mid)//2]
# hands = lateral extremes; wrist a bit inward along the arm
L=max(V,key=lambda c:c.x); R=min(V,key=lambda c:c.x)
Z=lambda f: zmin+f*Hh
shL=Vector((cx+0.105*Hh,cy,Z(0.815))); shR=Vector((cx-0.105*Hh,cy,Z(0.815)))
def arm(sh,hand):
    d=(hand-sh); wr=sh+d*0.86; el=sh+d*0.47+Vector((0,0.02,0)); hd=sh+d*1.0; return el,wr,hd
elL,wrL,hdL=arm(shL,L); elR,wrR,hdR=arm(shR,R)
print('H',round(Hh,3),'handL',[round(x,3) for x in L],'cy',round(cy,3))
arm_ob=bpy.data.objects.new('Armature',bpy.data.armatures.new('Armature')); bpy.context.collection.objects.link(arm_ob)
bpy.context.view_layer.objects.active=arm_ob; bpy.ops.object.mode_set(mode='EDIT'); eb=arm_ob.data.edit_bones
def bone(n,h,t,par=None,conn=False):
    b=eb.new(n); b.head=h; b.tail=t
    if par: b.parent=eb[par]; b.use_connect=conn
    return b
P=lambda x,z,y=0: Vector((cx+x*Hh,cy+y*Hh,Z(z)))
bone('hips',P(0,0.50),P(0,0.56)); bone('spine',P(0,0.56),P(0,0.64),'hips',True); bone('chest',P(0,0.64),P(0,0.76),'spine',True); bone('upperchest',P(0,0.76),P(0,0.84),'chest',True)
bone('neck',P(0,0.84),P(0,0.875),'upperchest',True); bone('head',P(0,0.875),P(0,0.99),'neck',True)
for s,sh,el,wr,hd in (('L',shL,elL,wrL,hdL),('R',shR,elR,wrR,hdR)):
    sx=1 if s=='L' else -1
    bone('shoulder.'+s,P(sx*0.02,0.805),sh,'upperchest'); bone('upperarm.'+s,sh,el,'shoulder.'+s,True); bone('forearm.'+s,el,wr,'upperarm.'+s,True); bone('hand.'+s,wr,hd,'forearm.'+s,True)
    bone('thigh.'+s,P(sx*0.055,0.50),P(sx*0.06,0.28,-0.005),'hips'); bone('shin.'+s,P(sx*0.06,0.28,-0.005),P(sx*0.062,0.05,0.01),'thigh.'+s,True); bone('foot.'+s,P(sx*0.062,0.05,0.01),P(sx*0.065,0.01,-0.07),'shin.'+s,True)
bpy.ops.object.mode_set(mode='OBJECT')
# weights: heat first
bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); arm_ob.select_set(True); bpy.context.view_layer.objects.active=arm_ob
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
vg=body.vertex_groups; nonzero=0
for v in body.data.vertices:
    if any(g.weight>0.01 for g in v.groups): nonzero+=1
print('HEAT coverage',nonzero,'/',len(V))
bones=[(b.name,b.head_local.copy(),b.tail_local.copy()) for b in arm_ob.data.bones]
def segd(p,a_,b_):
    ab=b_-a_; t=max(0,min(1,(p-a_).dot(ab)/max(ab.length_squared,1e-9))); return (p-(a_+ab*t)).length
if nonzero<0.97*len(V):
    print('HEAT incomplete -> nearest-bone weights for uncovered vertices')
    for v in body.data.vertices:
        if any(g.weight>0.01 for g in v.groups): continue
        ds=sorted((segd(v.co,h,t),n) for n,h,t in bones)[:2]; w0=1/(ds[0][0]+1e-3)**2; w1=1/(ds[1][0]+1e-3)**2
        vg[ds[0][1]].add([v.index],w0/(w0+w1),'REPLACE'); vg[ds[1][1]].add([v.index],w1/(w0+w1),'REPLACE')
# cloak guard: geometry behind the back (and outside the arm volume) follows the spine, not the arms
ARMS=[n for n,_,_ in bones if n.split('.')[0] in ('upperarm','forearm','hand','shoulder')]
back_y=lambda z: max([c.y for c in V if abs(c.z-z)<0.02 and abs(c.x-cx)<0.08*Hh] or [cy])
nguard=0
for v in body.data.vertices:
    c=v.co
    if c.z>Z(0.83) or c.z<Z(0.15): continue
    by=back_y(c.z) if False else None
    # far from every arm bone axis but behind the body centre -> cape
    da=min(segd(c,h,t) for n,h,t in bones if n in ARMS); dt=min(segd(c,h,t) for n,h,t in bones if n in ('chest','spine','upperchest','hips'))
    if c.y>cy+0.06*Hh and da>0.045*Hh:
        for n in ARMS:
            try: vg[n].remove([v.index])
            except Exception: pass
        nguard+=1
print('cloak-guard verts',nguard)
bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); bpy.context.view_layer.objects.active=body
bpy.ops.object.vertex_group_normalize_all(lock_active=False)
# relax the arms: rotate the upper arms down toward the body around the forward axis, bend elbows slightly
bpy.context.view_layer.objects.active=arm_ob; bpy.ops.object.mode_set(mode='POSE'); pb=arm_ob.pose.bones
for s,sh,wr in (('L',shL,wrL),('R',shR,wrR)):
    d=(wr-sh); ang=math.degrees(math.atan2(abs(d.x),-d.z)); want=9.0; down=(ang-want) if DOWN<0 else DOWN
    sx=1 if s=='L' else -1
    b=pb['upperarm.'+s]; b.rotation_mode='XYZ'
    q=Matrix.Rotation(math.radians(-sx*down),4,'Y')   # world-space rotation about the front axis (Y)
    M=arm_ob.matrix_world.inverted()@q@arm_ob.matrix_world
    b.matrix=Matrix.Translation(b.matrix.translation)@(M.to_3x3()@b.matrix.to_3x3()).to_4x4()
    bpy.context.view_layer.update()
    f=pb['forearm.'+s]; f.rotation_mode='XYZ'; f.rotation_euler.x+=math.radians(-10); bpy.context.view_layer.update()
    print('arm',s,'A-pose angle',round(ang,1),'lowered by',round(down,1))
bpy.ops.object.mode_set(mode='OBJECT')
# bake pose into the mesh and make it the rest pose
bpy.context.view_layer.objects.active=body
mod=[m for m in body.modifiers if m.type=='ARMATURE'][0]
bpy.ops.object.modifier_apply(modifier=mod.name)
bpy.context.view_layer.objects.active=arm_ob; bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.armature_apply(selected=False); bpy.ops.object.mode_set(mode='OBJECT')
m2=body.modifiers.new('Armature','ARMATURE'); m2.object=arm_ob
tri=sum(len(p.vertices)-2 for p in body.data.polygons)
print('TRIS',tri)
for o in bpy.data.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_yup=True,export_animations=False,export_skins=True,export_apply=False,export_image_format='AUTO')
json.dump({'tris':tri,'height':Hh,'bones':[b[0] for b in bones]},open(OUT.replace('.glb','.json'),'w'))
