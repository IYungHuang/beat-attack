# W18b：把 <outdir>/albedo_edit.png（正面視圖上改好的字）投影回貼圖 tex-orig.png → tex-fixed.png。用法：blender -b --factory-startup -P tools/cap-texture-project.py -- <cap.obj> <outdir>
import bpy, sys, json, mathutils, numpy as np
from bpy_extras.object_utils import world_to_camera_view
src, out = sys.argv[sys.argv.index('--')+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.obj_import(filepath=src)
o=[x for x in bpy.context.scene.objects if x.type=='MESH'][0]
sc=bpy.context.scene; sc.render.resolution_x=sc.render.resolution_y=2048
cj=json.load(open(out+'/cam.json'))
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam
cam.location=cj['loc']; cam.rotation_euler=cj['rot']
bpy.context.view_layer.update()
N=2048
def img(p):
    from PIL import Image
    return np.asarray(Image.open(p).convert('RGB')).astype(np.float32)
try:
    import PIL
except ImportError:
    PIL=None
# load images through bpy to avoid PIL dependency
def load(p):
    im=bpy.data.images.load(p); w,h=im.size; a=np.array(im.pixels[:],dtype=np.float32).reshape(h,w,4); return a  # bottom-up rows
edit=load(out+'/albedo_edit.png')
tex=load(out+'/tex-orig.png'); TW,TH=tex.shape[1],tex.shape[0]
x0,x1,y0,y1=844,912,1176,1256
me=o.data; me.calc_loop_triangles(); uv=me.uv_layers.active.data
M=o.matrix_world; camdir=(cam.matrix_world.to_quaternion()@mathutils.Vector((0,0,-1)))
cnt=0
for t in me.loop_triangles:
    n=(M.to_3x3()@t.normal)
    if n.dot(camdir)>=0: continue
    P=[world_to_camera_view(sc,cam,M@me.vertices[v].co) for v in t.vertices]
    px=[(p.x*N,(1-p.y)*N) for p in P]
    if max(p[0] for p in px)<x0 or min(p[0] for p in px)>x1 or max(p[1] for p in px)<y0 or min(p[1] for p in px)>y1: continue
    U=[uv[l].uv for l in t.loops]
    tx=[(u.x*TW,u.y*TH) for u in U]   # texture coords, bottom-up
    minx,maxx=int(min(q[0] for q in tx)),int(max(q[0] for q in tx))+1
    miny,maxy=int(min(q[1] for q in tx)),int(max(q[1] for q in tx))+1
    (ax,ay),(bx,by),(cx,cy)=tx; den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
    if abs(den)<1e-9: continue
    for yy in range(max(0,miny),min(TH,maxy+1)):
        for xx in range(max(0,minx),min(TW,maxx+1)):
            X,Y=xx+.5,yy+.5
            w0=((by-cy)*(X-cx)+(cx-bx)*(Y-cy))/den; w1=((cy-ay)*(X-cx)+(ax-cx)*(Y-cy))/den; w2=1-w0-w1
            if w0<-.02 or w1<-.02 or w2<-.02: continue
            ix=w0*px[0][0]+w1*px[1][0]+w2*px[2][0]; iy=w0*px[0][1]+w1*px[1][1]+w2*px[2][1]
            if not (x0<=ix<x1 and y0<=iy<y1): continue
            tex[yy,xx,:3]=edit[N-1-int(iy),int(ix),:3]; cnt+=1
print('TEXELS',cnt)
im=bpy.data.images.new('o',TW,TH); im.pixels[:]=tex.ravel(); im.filepath_raw=out+'/tex-fixed.png'; im.file_format='PNG'; im.save()
