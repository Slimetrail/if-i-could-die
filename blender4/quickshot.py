# quick Workbench shape check: full body front + 3/4, head front + side; composite into one PNG
import bpy, math, sys
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]; IN,OUT=a[0],a[1]; HIDE=a[2].split(',') if len(a)>2 else []
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=IN)
for o in bpy.data.objects:
    if o.type=='MESH' and any(o.name.startswith(h) for h in HIDE): o.hide_render=True
sc=bpy.context.scene; sc.render.engine='BLENDER_WORKBENCH'; sc.display.shading.light='STUDIO'; sc.display.shading.color_type='RANDOM' if 'RANDOM' in a else 'MATERIAL'
sc.display.shading.show_cavity=True; sc.display.shading.show_shadows=True
sc.render.resolution_x=400; sc.render.resolution_y=700
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
zs=[v.co.z for o in bpy.data.objects if o.type=='MESH' and not o.hide_render for v in o.data.vertices]
# glTF import: Y-up converted back to Z-up by importer
H=max(zs); hz=H-0.13*H/1.75
shots=[('f',0,H*0.5,H*1.55,35),('q',35,H*0.5,H*1.55,35),('hf',0,hz,0.55*H/1.75,40),('hs',80,hz,0.55*H/1.75,40)]
for nm,ang,tz,dist,lens in shots:
    cam.lens=lens; r=math.radians(ang); d=Vector((math.sin(r),-math.cos(r),0))
    co.location=Vector((0,0,tz))+d*dist*(lens/35); co.rotation_euler=(math.radians(90),0,r)
    sc.render.filepath=OUT+'_'+nm+'.png'; bpy.ops.render.render(write_still=True)
