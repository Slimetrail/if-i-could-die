# Offline Cycles render of the character-creation vista as parallax layers (sky, far, mid, near).
# All assets CC0: Poly Haven models + textures; sky is Blender's Nishita physical sky. No character, no dais (those are live).
# Usage: blender -b --factory-startup -P render_vista.py -- OUTDIR W H SAMPLES [layers]
import bpy, bmesh, math, random, sys, os, json
from mathutils import Vector, noise
a=sys.argv[sys.argv.index('--')+1:]; OUT=a[0]; RW=int(a[1]); RH=int(a[2]); SPP=int(a[3]); ONLY=a[4].split(',') if len(a)>4 else ['sky','far','mid','near']
PH='/workspace/projects/if-i-could-die/assets-src/raw/ph/'; TX='/workspace/projects/if-i-could-die/assets-src/raw/tex3jpg/'
os.makedirs(OUT,exist_ok=True); random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=SPP; sc.cycles.use_denoising=True
sc.render.use_simplify=True; sc.cycles.texture_limit_render='2048'; sc.cycles.max_bounces=6; sc.cycles.transparent_max_bounces=24
sc.render.resolution_x=RW; sc.render.resolution_y=RH; sc.render.resolution_percentage=100
sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=0.0
sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'; sc.render.image_settings.compression=60
# camera = the live three.js body camera (three (x,y,z) -> blender (x,-z,y)); vertical fov 50 so every phone/tablet aspect is covered
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera=cam
cam.data.sensor_fit='VERTICAL'; cam.data.angle=math.radians(50); cam.location=(0,-7.0,1.15)
cam.rotation_euler=(Vector((0,0,0.95))-cam.location).to_track_quat('-Z','Y').to_euler(); cam.data.clip_end=4000
# golden-hour physical sky
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; nt=w.node_tree; nt.nodes.clear()
sky=nt.nodes.new('ShaderNodeTexSky'); sky.sky_type='NISHITA'; sky.sun_elevation=math.radians(14); sky.sun_rotation=math.radians(-35); sky.air_density=1.6; sky.dust_density=2.2; sky.sun_intensity=0.7
bg=nt.nodes.new('ShaderNodeBackground'); bg.inputs[1].default_value=0.55; o_=nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(sky.outputs[0],bg.inputs[0]); nt.links.new(bg.outputs[0],o_.inputs[0])
sun=bpy.data.objects.new('sun',bpy.data.lights.new('sun','SUN')); sc.collection.objects.link(sun); sun.data.energy=3.2; sun.data.color=(1.0,0.78,0.55); sun.data.angle=math.radians(1.5)
sd=Vector((math.cos(math.radians(14))*math.sin(math.radians(-35)),math.cos(math.radians(14))*math.cos(math.radians(-35)),math.sin(math.radians(14))))
sun.rotation_euler=(-sd).to_track_quat('-Z','Y').to_euler()   # light travels away from the sun direction
# collections per layer
COL={}
for n in ('far','mid','near'):
    c=bpy.data.collections.new(n); sc.collection.children.link(c); COL[n]=c
def pbr(name,rep):
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; P=t.nodes['Principled BSDF']
    tc=t.nodes.new('ShaderNodeTexCoord'); mp=t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(rep,rep,rep); t.links.new(tc.outputs['UV'],mp.inputs[0])
    def img(suf,cs):
        n=t.nodes.new('ShaderNodeTexImage'); n.image=bpy.data.images.load(TX+name+'_'+suf+'.jpg'); n.image.colorspace_settings.name=cs; t.links.new(mp.outputs[0],n.inputs[0]); return n
    d=img('diffuse','sRGB'); t.links.new(d.outputs[0],P.inputs['Base Color'])
    ar=img('arm','Non-Color'); sp=t.nodes.new('ShaderNodeSeparateColor'); t.links.new(ar.outputs[0],sp.inputs[0]); t.links.new(sp.outputs[1],P.inputs['Roughness'])
    nm=img('nor_gl','Non-Color'); nn=t.nodes.new('ShaderNodeNormalMap'); t.links.new(nm.outputs[0],nn.inputs[1]); t.links.new(nn.outputs[0],P.inputs['Normal'])
    return m
def H(x,y):
    n=noise.fractal(Vector((x*0.02,y*0.02,0.3)),0.5,2.0,5); n2=noise.fractal(Vector((x*0.006,y*0.006,1.7)),0.5,2.0,4)
    if y<10: h=-1.7+0.25*n
    elif y<130: t=(y-10)/120.0; h=-1.7-28*(t*t*(3-2*t))
    else: h=-29.7+min(90.0,(y-130)*0.16)
    h+=min(45.0,25*(abs(x)/140.0)**2)*min(1.0,max(0.0,(y+10)/60.0))     # gentle side hills framing the valley
    h+=5*n*min(1,max(0,(y-12)/50))+18*n2*min(1,max(0,(y-150)/150))
    h+=0.9*noise.fractal(Vector((x*0.15,y*0.15,2)),0.5,2.0,3)*min(1,max(0,(y-4)/10))
    return h
def terrain(name,y0,y1,x0,x1,step,col,mat,rep,uvs=8.0):
    bm=bmesh.new(); nx=int((x1-x0)/step)+1; ny=int((y1-y0)/step)+1; vs=[]
    for j in range(ny):
        for i in range(nx):
            x=x0+i*step; y=y0+j*step; vs.append(bm.verts.new((x,y,H(x,y))))
    uv=bm.loops.layers.uv.new()
    for j in range(ny-1):
        for i in range(nx-1):
            f=bm.faces.new([vs[j*nx+i],vs[j*nx+i+1],vs[(j+1)*nx+i+1],vs[(j+1)*nx+i]])
            for l in f.loops: l[uv].uv=(l.vert.co.x/uvs,l.vert.co.y/uvs)
    if col.name not in ONLY: bm.free(); return None
    me=bpy.data.meshes.new(name); bm.to_mesh(me); o=bpy.data.objects.new(name,me); col.objects.link(o); me.materials.append(mat)
    for p in me.polygons: p.use_smooth=True
    return o
grass=pbr('aerial_grass_rock',1.0); forest=pbr('forrest_ground_01',3.0); rockm=pbr('rocky_terrain_02',2.0); brick=pbr('castle_brick_07',1.0); plaster=pbr('plastered_stone_wall',1.0)
terrain('T_near',-4,16,-40,40,0.5,COL['near'],forest,1)
terrain('T_mid',15.5,90,-140,140,1.5,COL['mid'],grass,1,uvs=14.0)
terrain('T_far',89,700,-600,600,5,COL['far'],grass,1,uvs=40.0)
# model library (gltf), normalised to a target height
LIB={}
def lib(name):
    if name in LIB: return LIB[name]
    d=PH+name+'/'; f=[x for x in os.listdir(d) if x.endswith('.gltf')][0]
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=d+f); new=[o for o in bpy.data.objects if o not in before]
    meshes=[o for o in new if o.type=='MESH']
    for o in new:
        for c in o.users_collection: c.objects.unlink(o)
    zs=[(o.matrix_world@Vector(c)).z for o in meshes for c in o.bound_box]; xs=[(o.matrix_world@Vector(c)).x for o in meshes for c in o.bound_box]
    LIB[name]=(meshes,min(zs),max(zs)-min(zs)); return LIB[name]
def place(name,col,x,y,height,rot=None,sink=0.0,zfix=None):
    if col.name not in ONLY: return None          # one layer per process: only that layer's assets are loaded (memory)
    meshes,z0,hgt=lib(name); s=height/max(hgt,1e-3); r=random.uniform(0,6.283) if rot is None else rot
    z=(H(x,y) if zfix is None else zfix)-sink
    e=bpy.data.objects.new(name+'_e',None); col.objects.link(e); e.location=(x,y,z-z0*s); e.rotation_euler=(0,0,r); e.scale=(s,s,s)
    for m in meshes:
        o=m.copy(); col.objects.link(o); o.parent=e; o.matrix_parent_inverse.identity()
    return e
# far: big cliffs and crags framing the valley
for (n,x,y,h,r) in [('namaqualand_cliff_01',-170,300,75,0.4),('namaqualand_cliff_02',190,330,85,2.6),('coastal_cliff_01',-230,520,110,1.2),('namaqualand_cliff_01',250,600,120,3.6),('coastal_cliff_01',300,220,60,4.4),('namaqualand_cliff_02',-300,230,65,5.1),('namaqualand_cliff_02',30,700,70,0.9)]:
    place(n,COL['far'],x,y,h,r,sink=8)
for i in range(70):
    x=random.uniform(-400,400); y=random.uniform(100,420)
    if abs(x)<30 and y<200: continue
    place(random.choice(['island_tree_01','island_tree_02']),COL['far'],x,y,random.uniform(12,22),sink=0.5)
# mid: trees, ruined gate + statue
for i in range(110):
    x=random.uniform(-110,110); y=random.uniform(18,88)
    if abs(x)<9+0.25*y and y<60: continue
    if math.hypot(x-(-9),y-44)<16 or math.hypot(x-11,y-32)<8: continue
    place(random.choice(['island_tree_01','island_tree_02','jacaranda_tree','island_tree_02','island_tree_01']),COL['mid'],x,y,random.uniform(8,15),sink=0.3)
def box(col,mat,loc,size,rot=0):
    if col.name not in ONLY: return None
    bpy.ops.mesh.primitive_cube_add(size=1); o=bpy.context.active_object; o.scale=size; o.location=loc; o.rotation_euler=(0,0,rot)
    for c in o.users_collection: c.objects.unlink(o)
    col.objects.link(o); o.data.materials.append(mat)
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active=None
    uvp=o.modifiers.new('uv','UV_PROJECT') if False else None
    return o
gx,gy=-9,44; gz=H(gx,gy)
for k,(dx,h) in enumerate([(-7.5,16),(-3.6,19),(3.6,12.5),(7.5,17)]):
    box(COL['mid'],brick,(gx+dx,gy,gz+h/2-0.8),(2.4,2.4,h))
box(COL['mid'],brick,(gx-5.5,gy,gz+18.2),(6.6,2.5,2.0)); box(COL['mid'],plaster,(gx+12,gy+1.5,gz+3.5),(9,1.8,8),0.1); box(COL['mid'],plaster,(gx-14,gy+3,gz+2.5),(7,1.6,5.5),-0.2)
place('gothic_statue',COL['mid'],11,32,9.5,rot=math.radians(205),sink=0.2)
for o in COL['mid'].all_objects:
    if o.type=='MESH' and o.data.materials and o.data.materials[0] in (brick,plaster):
        bpy.context.view_layer.objects.active=o
# simple box UVs for the masonry
for o in [o for o in COL['mid'].objects if o.type=='MESH' and o.data.materials and o.data.materials[0] in (brick,plaster)]:
    me=o.data; uvl=me.uv_layers[0] if me.uv_layers else me.uv_layers.new()
    for p in me.polygons:
        nrm=p.normal
        for li in p.loop_indices:
            v=o.matrix_world@me.vertices[me.loops[li].vertex_index].co
            uvl.data[li].uv=((v.x if abs(nrm.x)<0.5 else v.y)/3,v.z/3) if abs(nrm.z)<0.5 else (v.x/3,v.y/3)
# near: shrubs, ferns, grass, mossy rocks behind and beside the dais (kept out of a cone in front of the camera)
NEAR=['shrub_01','shrub_02','shrub_04','fern_02','grass_medium_01','grass_medium_02','grass_medium_01','fern_02']
for i in range(260):
    x=random.uniform(-22,22); y=random.uniform(-3,15)
    if math.hypot(x,y)<3.4: continue
    if y<2 and abs(x)<3.5: continue
    n=random.choice(NEAR); h={'shrub_01':1.4,'shrub_02':1.2,'shrub_04':1.6,'fern_02':0.8,'grass_medium_01':0.55,'grass_medium_02':0.6}[n]
    place(n,COL['near'],x,y,h*random.uniform(0.7,1.5))
for i in range(26):
    x=random.uniform(-18,18); y=random.uniform(-2,14)
    if math.hypot(x,y)<3.6 or (y<2 and abs(x)<4): continue
    place(random.choice(['rock_moss_set_01','boulder_01','moss_01']),COL['near'],x,y,random.uniform(0.5,1.8),sink=0.2)
for i in range(30):
    x=random.choice([-1,1])*random.uniform(9,30); y=random.uniform(4,15)
    place(random.choice(['island_tree_01','jacaranda_tree']),COL['near'],x,y,random.uniform(7,11))
# haze: mist pass -> warm aerial perspective in the compositor
vl=sc.view_layers[0]; vl.use_pass_mist=True; w.mist_settings.start=10; w.mist_settings.depth=650; w.mist_settings.falloff='QUADRATIC'
sc.use_nodes=True; ct=sc.node_tree; ct.nodes.clear()
rl=ct.nodes.new('CompositorNodeRLayers'); mix=ct.nodes.new('CompositorNodeMixRGB'); mix.blend_type='MIX'; mix.inputs[2].default_value=(0.93,0.80,0.62,1)
mr=ct.nodes.new('CompositorNodeMath'); mr.operation='MULTIPLY'; mr.inputs[1].default_value=0.62
sa=ct.nodes.new('CompositorNodeSetAlpha'); comp=ct.nodes.new('CompositorNodeComposite')
ct.links.new(rl.outputs['Mist'],mr.inputs[0]); ct.links.new(mr.outputs[0],mix.inputs[0]); ct.links.new(rl.outputs['Image'],mix.inputs[1])
ct.links.new(mix.outputs[0],sa.inputs[0]); ct.links.new(rl.outputs['Alpha'],sa.inputs[1]); ct.links.new(sa.outputs[0],comp.inputs[0])
ORDER=['far','mid','near']
def setup(layer):
    for i,n in enumerate(ORDER):
        c=COL[n]; idx=ORDER.index(layer) if layer in ORDER else -1
        c.hide_render = (layer=='sky' or i<idx)          # farther layers are not rendered at all (keeps nearer layers' alpha clean)
        for o in c.all_objects:
            o.visible_camera = (n==layer)                   # nearer layers stay as shadow/bounce casters only
    sc.render.film_transparent = layer!='sky'
    mr.inputs[1].default_value = 0.0 if layer=='sky' else 0.5
for L in ONLY:
    setup(L); sc.render.filepath=os.path.join(OUT,'vista_'+L+'.png'); bpy.ops.render.render(write_still=True); print('RENDERED',L,flush=True)
# camera + layer depths for the live parallax planes (three.js units, metres from the dais centre)
json.dump({'cam':[0,1.15,7.0],'target':[0,0.95,0],'fovV':50,'aspect':RW/RH,'depth':{'sky':900,'far':260,'mid':48,'near':14}},open(os.path.join(OUT,'vista.json'),'w'))
