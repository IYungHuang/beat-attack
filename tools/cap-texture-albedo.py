# W18b：警帽貼圖修字（ROLICE → POLICE）：先算正面平光視圖。用法：blender -b --factory-startup -P tools/cap-texture-albedo.py -- <cap.obj> <outdir>
import bpy, sys, math, mathutils, json
src, out = sys.argv[sys.argv.index('--')+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.obj_import(filepath=src)
o=[x for x in bpy.context.scene.objects if x.type=='MESH'][0]
bb=[o.matrix_world@mathutils.Vector(c) for c in o.bound_box]
mn=mathutils.Vector([min(v[i] for v in bb) for i in range(3)]); mx=mathutils.Vector([max(v[i] for v in bb) for i in range(3)])
c=(mn+mx)/2; r=(mx-mn).length/2
sc=bpy.context.scene; sc.render.engine='BLENDER_WORKBENCH'
sc.display.shading.light='FLAT'; sc.display.shading.color_type='TEXTURE'
sc.view_settings.view_transform='Standard'
sc.render.resolution_x=sc.render.resolution_y=2048
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam
az,el=-90,8
d=mathutils.Vector((math.cos(math.radians(el))*math.cos(math.radians(az)),math.cos(math.radians(el))*math.sin(math.radians(az)),math.sin(math.radians(el))))
cam.location=c+d*r*3.2
cam.rotation_euler=(c-cam.location).to_track_quat('-Z','Y').to_euler()
sc.render.filepath=out+'/albedo_front.png'; bpy.ops.render.render(write_still=True)
json.dump({'loc':list(cam.location),'rot':list(cam.rotation_euler)},open(out+'/cam.json','w'))
