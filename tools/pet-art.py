# Beat Attack W12d — 搭檔 3D 圖騰建模（Blender 5.x）
#
# 用法：在 Blender 的 Scripting 工作區開啟本檔執行，或
#       blender -b <任何 .blend> --python tools/pet-art.py
# 產出：<OUT>/lume.json、<OUT>/noct.json（每個材質群一組頂點／三角面），以及 <OUT>/preview.png 預覽。
# 接著執行：node tools/build-pet-models.mjs <OUT>/lume.json <OUT>/noct.json
# 會寫出 assets/models/pet-lume.js、pet-noct.js（int16 位置 + uint16 索引，base64 內嵌）。
#
# 設計：兩隻都是「圖騰」不是人形。
#   流明（LUME）：八面體光核＋三道環（主環面向鏡頭、兩道傾斜）＋六片碎光＋上下尖針。
#   宵（NOCT）：月牙＋內側暗核＋三根外指針＋兩道傾斜細環。
# 不動既有 HeavyOni_Armature；所有物件都放在 PetArt collection，重跑會先清掉舊的 PetArt_*。
#
# W14a：Lv3 形態（--forms 1,3；預設只有 1，輸出與 W12d 逐位元相同）
#   blender -b --python tools/pet-art.py -- --forms 1,3
#   form 3 另輸出 <OUT>/lume-f3.json、<OUT>/noct-f3.json、<OUT>/preview-f3.png，
#   再 node tools/build-pet-models.mjs <OUT>/lume.json <OUT>/noct.json <OUT>/lume-f3.json <OUT>/noct-f3.json
#   曙光（LUME_F3）：八面體光核＋正面光環＋傾斜細環＋上方放射冠＋左右光翼（翼弧＋三片翼刃）。
#   蝕月（NOCT_F3）：黑核（void 材質球）＋發光日冕環＋上下拉長的日冕焰尖＋左側細月牙弧＋傾斜細環。
# Lv2 不在這裡：由 src/petArt.js 以程式化配件疊在 Lv1 上（W14a 裁決，不進 Blender）。

import bpy, bmesh, json, math, os, sys
from mathutils import Vector, Matrix

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.tmp-pet-art')
OUT = os.path.abspath(OUT)
os.makedirs(OUT, exist_ok=True)
ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
FORMS = {1}
if "--forms" in ARGV:
    FORMS = {int(x) for x in ARGV[ARGV.index("--forms") + 1].split(",") if x.strip()}
scene = bpy.context.scene

for ob in list(bpy.data.objects):
    if ob.name.startswith("PetArt"): bpy.data.objects.remove(ob, do_unlink=True)
for me in list(bpy.data.meshes):
    if me.name.startswith("PetArt"): bpy.data.meshes.remove(me)
for mat in list(bpy.data.materials):
    if mat.name.startswith("PetArt"): bpy.data.materials.remove(mat)
for li in list(bpy.data.lights):
    if li.name.startswith("PetArt"): bpy.data.lights.remove(li)
for ca in list(bpy.data.cameras):
    if ca.name.startswith("PetArt"): bpy.data.cameras.remove(ca)

coll = bpy.data.collections.get("PetArt") or bpy.data.collections.new("PetArt")
if coll.name not in scene.collection.children: scene.collection.children.link(coll)

RX = lambda d: Matrix.Rotation(math.radians(d), 4, 'X')
RY = lambda d: Matrix.Rotation(math.radians(d), 4, 'Y')
T = lambda x, y, z: Matrix.Translation((x, y, z))


def octa(r=(1, 1, 1), c=(0, 0, 0)):
    x, y, z = r; cx, cy, cz = c
    return ([(cx + x, cy, cz), (cx - x, cy, cz), (cx, cy + y, cz), (cx, cy - y, cz), (cx, cy, cz + z), (cx, cy, cz - z)],
            [(0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5)])


def torus(R=0.5, r=0.02, seg=64, side=8):
    v = []; f = []
    for i in range(seg):
        a = math.tau * i / seg; ca, sa = math.cos(a), math.sin(a)
        for j in range(side):
            b = math.tau * j / side; cb, sb = math.cos(b), math.sin(b)
            v.append(((R + r * cb) * ca, (R + r * cb) * sa, r * sb))
    for i in range(seg):
        i2 = (i + 1) % seg
        for j in range(side):
            j2 = (j + 1) % side
            f.append((i * side + j, i2 * side + j, i2 * side + j2, i * side + j2))
    return v, f


def crescent(R=0.60, r=0.42, t=0.10, seg=44, a0=math.radians(-132), a1=math.radians(132)):
    v = []; f = []; n = seg
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n; ca, sa = math.cos(a), math.sin(a)
        v += [(R * ca, R * sa, -t / 2), (R * ca, R * sa, t / 2), (r * ca, r * sa, -t / 2), (r * ca, r * sa, t / 2)]
    for i in range(n):
        b = i * 4; c = (i + 1) * 4
        f += [(b + 0, c + 0, c + 2, b + 2), (b + 1, b + 3, c + 3, c + 1),
              (b + 0, b + 1, c + 1, c + 0), (b + 2, c + 2, c + 3, b + 3)]
    for b in (0, n * 4): f.append((b + 0, b + 2, b + 3, b + 1))
    return v, f


def sphere(r=0.35, seg=24, rings=12):
    """UV 球（極點各一個頂點）；蝕月黑核用。"""
    v = [(0, 0, r)]
    for i in range(1, rings):
        p = math.pi * i / rings
        for j in range(seg):
            a = math.tau * j / seg
            v.append((r * math.sin(p) * math.cos(a), r * math.sin(p) * math.sin(a), r * math.cos(p)))
    v.append((0, 0, -r)); bot = len(v) - 1
    f = []
    for j in range(seg):
        f.append((0, 1 + j, 1 + (j + 1) % seg))
    for i in range(rings - 2):
        b = 1 + i * seg; c = b + seg
        for j in range(seg):
            j2 = (j + 1) % seg
            f.append((b + j, c + j, c + j2, b + j2))
    b = 1 + (rings - 2) * seg
    for j in range(seg):
        f.append((b + (j + 1) % seg, b + j, bot))
    return v, f


def ray(a_deg, r0, length, w=0.03, t=0.03):
    """XZ 平面（正面）上沿半徑方向的細長八面體：a_deg＝與 +X 夾角，從半徑 r0 往外長 2*length。"""
    a = math.radians(a_deg)
    cx, cz = (r0 + length) * math.cos(a), (r0 + length) * math.sin(a)
    return (*octa((w, t, length)), T(cx, 0, cz) @ RY(90 - a_deg))


def make(name, parts, loc=(0, 0, 0)):
    bm = bmesh.new()
    for vs, fs, M, mi in parts:
        vs2 = [bm.verts.new(M @ Vector(v)) for v in vs]
        bm.verts.ensure_lookup_table()
        for f in fs:
            try:
                face = bm.faces.new([vs2[i] for i in f]); face.material_index = mi
            except ValueError:
                pass
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.update()
    ob = bpy.data.objects.new(name, me); ob.location = loc; coll.objects.link(ob)
    return ob


def norm(ob, height):
    """置中並縮放到指定高度（執行期只做等比例縮放）。"""
    me = ob.data
    xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; zs = [v.co.z for v in me.vertices]
    cx = (min(xs) + max(xs)) / 2; cy = (min(ys) + max(ys)) / 2; cz = (min(zs) + max(zs)) / 2
    s = height / (max(zs) - min(zs))
    for v in me.vertices:
        v.co = Vector(((v.co.x - cx) * s, (v.co.y - cy) * s, (v.co.z - cz) * s))
    me.update()


CORE, FRAME, SHARD, VOID = 0, 1, 2, 3
MATS = ["core", "frame", "shard", "void"]
OBJS = []

# ---------------- 流明 ----------------
L = []
L.append((*octa((0.30, 0.30, 0.38)), RX(90), CORE))
L.append((*torus(0.62, 0.024, 80, 8), RX(90), FRAME))
L.append((*torus(0.64, 0.016, 80, 8), RX(90) @ RY(34), FRAME))
L.append((*torus(0.64, 0.016, 80, 8), RX(90) @ RY(-34), FRAME))
for k in range(6):
    a = math.tau * k / 6 + 0.30
    L.append((*octa((0.056, 0.056, 0.16)), T(0.86 * math.cos(a), 0.10 * math.sin(a * 2), 0.86 * math.sin(a)), SHARD))
L.append((*octa((0.045, 0.045, 0.26)), T(0, 0, 0.60), SHARD))
L.append((*octa((0.035, 0.035, 0.20)), T(0, 0, -0.58), SHARD))
if 1 in FORMS:
    lume = make("PetArt_LUME", L, (-1.45, 0, 0)); norm(lume, 1.55); OBJS.append((lume, "lume.json", True, 1))

# ---------------- 宵 ----------------
N = []
N.append((*crescent(t=0.11), RX(90), FRAME))
N.append((*octa((0.20, 0.20, 0.23), (-0.08, 0, 0.0)), RX(90), CORE))
for k in range(3):
    a = math.radians(38 + 52 * k)
    N.append((*octa((0.048, 0.048, 0.19)), T(1.02 * math.cos(a), 0, 1.02 * math.sin(a)) @ RY(-math.degrees(a)), SHARD))
N.append((*torus(0.86, 0.014, 80, 6), RX(90) @ RY(28), FRAME))
N.append((*torus(0.90, 0.011, 80, 6), RX(90) @ RY(-40), FRAME))
if 1 in FORMS:
    noct = make("PetArt_NOCT", N, (1.45, 0, 0)); norm(noct, 1.42); OBJS.append((noct, "noct.json", False, 1))

# ---------------- W14a Lv3：曙光 ----------------
if 3 in FORMS:
    L3 = []
    L3.append((*octa((0.26, 0.26, 0.36)), RX(90), CORE))
    L3.append((*torus(0.50, 0.026, 72, 8), RX(90), FRAME))            # 正面光環
    L3.append((*torus(0.66, 0.014, 72, 6), RX(90) @ RY(38), FRAME))   # 傾斜細環
    for k in range(7):                                                 # 上方放射冠
        a = 50 + 13.33 * k
        L3.append((*ray(a, 0.58, 0.26 if k == 3 else (0.20 if k % 2 == 0 else 0.13)), SHARD))
    for k in range(5):                                                 # 下方短光刺
        L3.append((*ray(220 + 25 * k, 0.58, 0.08, 0.025, 0.025), SHARD))
    for side in (1, -1):                                               # 光翼
        a0, a1 = (math.radians(-55), math.radians(48)) if side > 0 else (math.radians(132), math.radians(235))
        L3.append((*crescent(0.80, 0.72, 0.05, 28, a0, a1), RX(90), FRAME))
        for j, (ang, ln) in enumerate([(8, 0.20), (24, 0.17), (40, 0.13)]):
            d = math.radians(ang)
            cx, cz = side * (0.62 + ln * math.sin(d)), 0.50 + ln * math.cos(d)
            L3.append((*octa((0.06, 0.018, ln)), T(cx, 0, cz) @ RY(side * ang), SHARD))
    for k in range(6):                                                 # 環上小晶
        a = math.tau * k / 6 + 0.26
        L3.append((*octa((0.035, 0.035, 0.06)), T(0.50 * math.cos(a), 0, 0.50 * math.sin(a)), SHARD))
    lume3 = make("PetArt_LUME_F3", L3, (-1.45, 0, 0)); norm(lume3, 1.6); OBJS.append((lume3, "lume-f3.json", True, 3))

# ---------------- W14a Lv3：蝕月 ----------------
if 3 in FORMS:
    N3 = []
    N3.append((*sphere(0.34, 24, 12), RX(90), VOID))                   # 黑核
    N3.append((*torus(0.44, 0.045, 72, 8), RX(90), CORE))              # 日冕環（發光）
    for k in range(16):                                                # 日冕焰尖：上下拉長
        a = 360 * k / 16 + 11.25
        s_ = abs(math.sin(math.radians(a)))
        ln = (0.15 if k % 2 == 0 else 0.09) * (1 + 0.9 * s_)
        N3.append((*ray(a, 0.47, ln), SHARD))
    N3.append((*crescent(0.80, 0.73, 0.06, 40, math.radians(105), math.radians(255)), RX(90), FRAME))  # 左側細月牙
    N3.append((*torus(0.66, 0.010, 72, 6), RX(90) @ RY(-36), FRAME))  # 傾斜細環
    for k, (x, z) in enumerate([(0.62, 0.52), (-0.18, -0.86)]):        # 兩顆星
        N3.append((*octa((0.03, 0.03, 0.06)), T(x, 0, z), SHARD))
    noct3 = make("PetArt_NOCT_F3", N3, (1.45, 0, 0)); norm(noct3, 1.5); OBJS.append((noct3, "noct-f3.json", False, 3))


def mat(name, base, emit, strength, metal=0.5, rough=0.3):
    m = bpy.data.materials.new("PetArt_" + name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*base, 1)
    b.inputs["Emission Color"].default_value = (*emit, 1)
    b.inputs["Emission Strength"].default_value = strength
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    return m


def export(ob, path):
    """每個材質群一組頂點／三角面；座標保留 6 位小數，量化交給 tools/build-pet-models.mjs。"""
    me = ob.data; me.calc_loop_triangles()
    parts = []
    for mi in (CORE, FRAME, SHARD, VOID):
        tris = [t for t in me.loop_triangles if t.material_index == mi]
        if not tris: continue
        used = sorted({i for t in tris for i in t.vertices})
        remap = {v: k for k, v in enumerate(used)}
        verts = []
        for v in used: verts += [round(c, 6) for c in me.vertices[v].co]
        parts.append({"mat": MATS[mi], "verts": len(used), "tris": len(tris),
                      "pos": verts, "idx": [remap[i] for t in tris for i in t.vertices]})
    with open(path, "w") as fh:
        json.dump({"name": ob.name.replace("PetArt_", ""), "parts": parts}, fh)
    return [[p["verts"], p["tris"]] for p in parts]


info = {ob.name.replace("PetArt_", ""): export(ob, os.path.join(OUT, fn)) for ob, fn, _, _ in OBJS}

# 預覽材質（在匯出之後才換，否則清空材質會把 face.material_index 歸零）
def paint(ob, gold):
    ob.data.materials.clear()
    cols = [(1.0, 0.78, 0.30), (1.0, 0.82, 0.45), (1.0, 0.90, 0.60)] if gold else \
           [(0.55, 0.40, 1.0), (0.30, 0.24, 0.62), (0.70, 0.55, 1.0)]
    for i, c in enumerate(cols):
        ob.data.materials.append(mat("p%d_%d" % (gold, i), c, c, 3.0 if i != 1 else 1.2, 0.4, 0.3))
    ob.data.materials.append(mat("p%d_void" % gold, (0.02, 0.015, 0.04), (0, 0, 0), 0.0, 0.2, 0.5))


for ob, _, gold, _ in OBJS: paint(ob, gold)




# ---------------- 預覽 ----------------
cam_data = bpy.data.cameras.new("PetArtCam"); cam = bpy.data.objects.new("PetArtCam", cam_data)
scene.collection.objects.link(cam); cam.location = (0, -6.5, 0.1)
cam.rotation_euler = (math.radians(90), 0, 0); cam_data.lens = 52; scene.camera = cam
for i, (loc, energy, size) in enumerate([((-2.6, -3.2, 3.0), 1200, 3.5), ((2.8, -2.8, 1.6), 800, 3.0), ((0, 3.0, 1.2), 700, 3.5)]):
    ld = bpy.data.lights.new("PetArtLight%d" % i, 'AREA'); ld.energy = energy; ld.size = size
    lo = bpy.data.objects.new("PetArtLight%d" % i, ld); lo.location = loc
    lo.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(lo)
world = scene.world or bpy.data.worlds.new("PetArtWorld"); scene.world = world; world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
bg.inputs[0].default_value = (0.012, 0.012, 0.03, 1); bg.inputs[1].default_value = 1.0
scene.render.resolution_x = 1000; scene.render.resolution_y = 560
try:
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
except TypeError:
    scene.render.engine = 'BLENDER_EEVEE'
for ob in scene.objects:  # 預設場景的方塊等非 PetArt 物件不進預覽
    if ob.type == 'MESH' and not ob.name.startswith("PetArt"): ob.hide_render = True
for form, fn in ((1, "preview.png"), (3, "preview-f3.png")):
    if form not in FORMS: continue
    for ob, _, _, f in OBJS: ob.hide_render = f != form
    scene.render.filepath = os.path.join(OUT, fn)
    bpy.ops.render.render(write_still=True)

print(json.dumps({"out": OUT, "info": info}))
