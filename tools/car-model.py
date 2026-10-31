# W18a：Meshy 跑車 OBJ → 減面、正規化的 JSON + JPEG 貼圖 + 預覽圖（給 tools/build-car-model.mjs 用）。
# 用法：blender -b --factory-startup -P tools/car-model.py -- <src.obj> <outdir> [--front -x|+x|-y|+y] [--up z|y] [--norm length|height|max]
#        [--out-name car] [--tris 22000] [--panel] [--view-front]
# --front：原檔（Blender 匯入後）車頭朝哪個軸，預設 -x（跑車）。
# W18b 道具（警帽、螢幕）加的選項，預設值＝原本的行為：
#   --up：原檔（Blender 匯入後）哪個軸向上，預設 z；y 時先把 Y 轉成 Z。
#   --norm：正規化用哪個尺寸當 1，預設 length（X 長）；height＝高、max＝三軸最大。
#   --out-name：輸出檔名（<name>.json、<name>.jpg），預設 car。
#   --tris：減面目標三角面數，預設 22000。
#   --panel：量「正面（three +Z）最前方的平面」外框（螢幕面板），寫進 JSON 的 panel = { x0, x1, y0, y1, z }（輸出座標）。
#   --center-y：把 Y 方向置中（y ∈ [−H/2, H/2]）並在 JSON 寫 centerY: true。高度大於 0.5 × 三軸最大的道具（細高的花）要用：
#                輸出用 int16 量化 ±0.5 × 三軸最大，底部 y = 0 的高個子會被截在 0.5 以上（預設行為不變）。
#   --view-front：預覽多一張正面（three +Z 方向）的 prev_front.png（看帽帶文字、螢幕面板用）。
# 輸出座標系（three 慣例）：Y 向上、車頭朝 +X、車寬沿 Z；車長 = 1，底部 y = 0，XZ 置中。
# 原檔（Blender 匯入後）車長沿 X、高沿 Z、車頭朝 −X。
import bpy, bmesh, sys, os, json, math, mathutils

_args = sys.argv[sys.argv.index('--') + 1:]
src, outdir = _args[:2]
_opt = lambda k, d: _args[_args.index(k) + 1] if k in _args else d
FRONT = _opt('--front', '-x')
assert FRONT in ('-x', '+x', '-y', '+y'), FRONT
UP = _opt('--up', 'z'); assert UP in ('z', 'y'), UP
NORM = _opt('--norm', 'length'); assert NORM in ('length', 'height', 'max'), NORM
NAME = _opt('--out-name', 'car')
TARGET_TRIS = int(_opt('--tris', '22000'))
PANEL = '--panel' in _args
VIEW_FRONT = '--view-front' in _args
os.makedirs(outdir, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.obj_import(filepath=src)
o = [x for x in bpy.context.scene.objects if x.type == 'MESH'][0]
bpy.context.view_layer.objects.active = o
o.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# 先三角化再減面，原始面數以三角面計
bm = bmesh.new(); bm.from_mesh(o.data)
bmesh.ops.triangulate(bm, faces=bm.faces[:])
bm.to_mesh(o.data); bm.free()
orig = len(o.data.polygons)
print('ORIG_TRIS', orig)
m = o.modifiers.new('dec', 'DECIMATE')
m.ratio = TARGET_TRIS / orig
bpy.ops.object.modifier_apply(modifier='dec')
me = o.data
me.calc_loop_triangles()
print('DEC_TRIS', len(me.loop_triangles))

# 繞 Z 轉到車頭 → +X（-x：180°），再 Blender (x, y, z) → three (x, z, −y)
def conv(v):
    if UP == 'y': v = mathutils.Vector((v.x, -v.z, v.y))  # Y 向上 → Z 向上
    if FRONT == '-x': x, y = -v.x, -v.y
    elif FRONT == '+x': x, y = v.x, v.y
    elif FRONT == '-y': x, y = -v.y, v.x
    else: x, y = v.y, -v.x
    return (x, v.z, -y)

cos = [conv(v.co) for v in me.vertices]
mn = [min(c[i] for c in cos) for i in range(3)]
mx = [max(c[i] for c in cos) for i in range(3)]
ext = [mx[i] - mn[i] for i in range(3)]
s = 1.0 / (ext[0] if NORM == 'length' else ext[1] if NORM == 'height' else max(ext))
off = ((mn[0] + mx[0]) / 2, mn[1], (mn[2] + mx[2]) / 2)

uvl = me.uv_layers.active.data
nrms = me.corner_normals
table, pos, nrm, uv, idx = {}, [], [], [], []
for lt in me.loop_triangles:
    tri = []
    for li in lt.loops:
        vi = me.loops[li].vertex_index
        n = nrms[li].vector
        # 法線同樣轉軸（旋轉不需縮放）
        nx, ny, nz = conv(mathutils.Vector(n))
        u, v = uvl[li].uv
        key = (vi, round(nx, 3), round(ny, 3), round(nz, 3), round(u, 5), round(v, 5))
        j = table.get(key)
        if j is None:
            j = len(pos) // 3
            table[key] = j
            c = cos[vi]
            pos += [(c[0] - off[0]) * s, (c[1] - off[1]) * s, (c[2] - off[2]) * s]
            nrm += [nx, ny, nz]
            uv += [u, 1.0 - v]  # three 慣例 v 向下
        tri.append(j)
    idx += tri
print('VERTS', len(pos) // 3, 'TRIS', len(idx) // 3)
out = {'pos': pos, 'nrm': nrm, 'uv': uv, 'idx': idx, 'origTris': orig}
if PANEL:
    # 螢幕面板：法線朝 +Z（cos > 0.9）的三角面，依 z 分層（每層 1% 物件深度）取面積最大的那一層，量 XY 外框
    cand = []
    for lt in me.loop_triangles:
        n = conv(mathutils.Vector(lt.normal))
        if n[2] < 0.9: continue
        P = [cos[v] for v in lt.vertices]
        cand.append(([(p[0] - off[0]) * s for p in P], [(p[1] - off[1]) * s for p in P], [(p[2] - off[2]) * s for p in P], lt.area * s * s))
    bw = 0.01 * ext[2] * s
    bins = {}
    for c in cand:
        k = round(sum(c[2]) / 3 / bw)
        bins[k] = bins.get(k, 0) + c[3]
    kb = max(bins, key=bins.get)
    front = [c for c in cand if abs(round(sum(c[2]) / 3 / bw) - kb) <= 1]
    xs = [x for c in front for x in c[0]]; ys = [y for c in front for y in c[1]]; zs = [z for c in front for z in c[2]]
    out['panel'] = {'x0': min(xs), 'x1': max(xs), 'y0': min(ys), 'y1': max(ys), 'z': max(zs), 'area': sum(c[3] for c in front), 'tris': len(front)}
    print('PANEL', out['panel'])
if '--center-y' in _args:
    _ys = pos[1::3]; _mid = (min(_ys) + max(_ys)) / 2
    for _i in range(1, len(pos), 3): pos[_i] -= _mid
    out['centerY'] = True
json.dump(out, open(os.path.join(outdir, NAME + '.json'), 'w'))

# 貼圖：取 base color 圖，縮成 1024² 存 JPEG 85
sc = bpy.context.scene
img = None
for mat in me.materials:
    if mat and mat.use_nodes:
        for n in mat.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image:
                img = n.image; break
    if img: break
if img is None:
    img = bpy.data.images[0]
print('TEX', img.name, tuple(img.size))
img.scale(1024, 1024)
sc.view_settings.view_transform = 'Standard'  # 避免 AgX/Filmic 把貼圖存暗
sc.view_settings.look = 'None'
sc.render.image_settings.file_format = 'JPEG'
sc.render.image_settings.quality = 85
img.save_render(os.path.join(outdir, NAME + '.jpg'), scene=sc)

# 預覽：把物件改成 three 座標（頂點直接改寫），四個角度
for i, v in enumerate(me.vertices):
    c = cos[i]
    v.co = ((c[0] - off[0]) * s, -(c[2] - off[2]) * s, (c[1] - off[1]) * s)  # 轉回 Blender 軸：x, y=−z3, z=y3
me.update()
sc.render.image_settings.file_format = 'PNG'
sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [i.identifier for i in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
sc.render.resolution_x = 640; sc.render.resolution_y = 360
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (0.6, 0.6, 0.65, 1); bg.inputs[1].default_value = 1.0
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
tgt = mathutils.Vector((0, 0, 0.1 if NORM == 'length' else 0.5 * ext[1] * s))  # 道具（--norm height|max）對準半高
views = [('plusX', (1, 0, 0.25)), ('q34', (0.7, -0.7, 0.5)), ('top', (0.01, 0, 1)), ('minusX', (-1, 0, 0.25))]
if VIEW_FRONT: views.append(('front', (0, -1, 0.12)))  # three +Z = Blender −Y
for name, d in views:
    cam.location = mathutils.Vector(d).normalized() * 2.2 + tgt
    cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(outdir, f'prev_{name}.png')
    bpy.ops.render.render(write_still=True)
