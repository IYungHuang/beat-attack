# W23 長按溫度計被撞飛的碎裂動畫（製作人 2026-11-03：兩種效果隨機播放）。
# 以 assets/art/thermo-src/thermometer.blend 的材質與燈光為底，程式產生碎片並打關鍵影格，
# 每個主題 × 每種效果輸出一串透明 PNG（之後由 tools/thermo-strip.py 拼成橫條）。
# 用法：/Applications/Blender.app/Contents/MacOS/Blender -b assets/art/thermo-src/thermometer.blend -P tools/thermo-shatter.py -- <outdir> [effect] [theme]
#   effect：shatter（碎成片）｜snap（攔腰折斷）；theme：dystopia｜neon｜white（省略＝全部）
import bpy, bmesh, math, random, sys
from mathutils import Vector, Euler

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else '/tmp/thermo-shatter'
EFFECTS = [argv[1]] if len(argv) > 1 and argv[1] != 'all' else ['shatter', 'snap']
THEMES = [argv[2]] if len(argv) > 2 else ['dystopia', 'neon', 'white']
FRAMES, FPS = 12, 30
R_T, R_B, Z0, LEN, TH = 0.40, 0.58, 0.25, 6.3, 0.045  # 與 thermometer.blend 的加粗版同尺寸
CAPZ = Z0 + LEN - 0.05

sc = bpy.context.scene
G, MT, LQ = bpy.data.materials['Glass'], bpy.data.materials['Metal'], bpy.data.materials['Liquid']

# ---- 算圖設定：正交相機框住「靜止圖框的 4 倍寬、1.5 倍高」，比例與 thermo-*-shell.png 一致 ----
IDLE_W, IDLE_ZT, IDLE_ZB = 1.2219, 6.982, -0.611
CW, CH = IDLE_W * 4, (IDLE_ZT - IDLE_ZB) * 1.5
CZ = (IDLE_ZT + IDLE_ZB) / 2
cam = sc.camera
cam.location = (0, -20, CZ); cam.data.ortho_scale = max(CW, CH)
sc.render.resolution_x, sc.render.resolution_y = 512, round(512 * CH / CW)
sc.render.film_transparent = True
sc.cycles.samples = 24
sc.cycles.use_denoising = True
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = True
    sc.cycles.device = 'GPU'
except Exception as e:
    print('GPU off:', e)

def clear_meshes():
    for o in list(bpy.data.objects):
        if o.type in ('MESH', 'EMPTY'): bpy.data.objects.remove(o, do_unlink=True)

def link(me, name, mat):
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    me.materials.append(mat)
    for p in me.polygons: p.use_smooth = True
    return o

def arc_shell(name, a0, a1, z0, z1, r_out=R_T, r_in=R_T - TH, n=10, jag=0.0, rnd=None):
    """一片圓柱殼碎片（角度 a0..a1、高度 z0..z1）；jag＞0 時上下緣鋸齒。原點在碎片中心。"""
    bm = bmesh.new(); rows = []
    for r in (r_out, r_in):
        bot, top = [], []
        for i in range(n + 1):
            a = a0 + (a1 - a0) * i / n
            jb = (rnd.uniform(-jag, jag) if rnd and 0 < i < n else 0)
            jt = (rnd.uniform(-jag, jag) if rnd and 0 < i < n else 0)
            bot.append(bm.verts.new((r * math.cos(a), r * math.sin(a), z0 + jb)))
            top.append(bm.verts.new((r * math.cos(a), r * math.sin(a), z1 + jt)))
        rows.append((bot, top))
    (ob, ot), (ib, it) = rows
    for i in range(n):
        bm.faces.new((ob[i], ob[i + 1], ot[i + 1], ot[i]))
        bm.faces.new((ib[i + 1], ib[i], it[i], it[i + 1]))
        bm.faces.new((ob[i + 1], ob[i], ib[i], ib[i + 1]))
        bm.faces.new((ot[i], ot[i + 1], it[i + 1], it[i]))
    bm.faces.new((ob[0], ot[0], it[0], ib[0])); bm.faces.new((ot[n], ob[n], ib[n], it[n]))
    c = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
    for v in bm.verts: v.co -= c
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = link(me, name, G); o.location = c
    return o

def sphere_patch(name, th0, th1, ph0, ph1, r_out=R_B, r_in=R_B - TH, n=8):
    """液體球的玻璃殼碎片（極角 th、方位角 ph）。"""
    bm = bmesh.new(); layers = []
    for r in (r_out, r_in):
        g = [[bm.verts.new((r * math.sin(th0 + (th1 - th0) * i / n) * math.cos(ph0 + (ph1 - ph0) * j / n),
                            r * math.sin(th0 + (th1 - th0) * i / n) * math.sin(ph0 + (ph1 - ph0) * j / n),
                            r * math.cos(th0 + (th1 - th0) * i / n))) for j in range(n + 1)] for i in range(n + 1)]
        layers.append(g)
    o_, i_ = layers
    for i in range(n):
        for j in range(n):
            try:
                bm.faces.new((o_[i][j], o_[i + 1][j], o_[i + 1][j + 1], o_[i][j + 1]))
                bm.faces.new((i_[i][j + 1], i_[i + 1][j + 1], i_[i + 1][j], i_[i][j]))
            except ValueError: pass
    c = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
    for v in bm.verts: v.co -= c
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = link(me, name, G); o.location = c
    return o

def cap_obj():
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=R_T + 0.1, depth=0.45, location=(0, 0, CAPZ + 0.225))
    c = bpy.context.object; c.name = 'Cap'; c.data.materials.append(MT)
    bpy.ops.object.shade_smooth()
    bv = c.modifiers.new('B', 'BEVEL'); bv.width = 0.04; bv.segments = 3
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=R_T - 0.03, depth=0.6, location=(0, 0, CAPZ + 0.25))
    h = bpy.context.object; h.hide_render = True; h.hide_viewport = True
    bo = c.modifiers.new('H', 'BOOLEAN'); bo.object = h; bo.operation = 'DIFFERENCE'
    return c

def droplet(name, loc, r):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=loc)
    d = bpy.context.object; d.name = name; d.data.materials.append(LQ); bpy.ops.object.shade_smooth()
    return d

def bulb_liquid():
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=R_B - 0.09, location=(0, 0, 0))
    b = bpy.context.object; b.name = 'BulbLiquid'; b.data.materials.append(LQ); bpy.ops.object.shade_smooth()
    return b

GRAV = Vector((0, 0, -38))
def fly(o, v, w, t0=0.0, scale_to=None):
    """拋體：第 1 格靜止，之後 p＝p0＋v·t＋½g·t²、旋轉 w·t（相機看 +Y，繞 Y 是畫面內翻轉）。"""
    p0, r0 = o.location.copy(), o.rotation_euler.copy()
    for f in range(1, FRAMES + 1):
        t = max(0.0, (f - 1) / FPS - t0)
        o.location = p0 + v * t + GRAV * (0.5 * t * t)
        o.rotation_euler = Euler((r0.x + w.x * t, r0.y + w.y * t, r0.z + w.z * t))
        if scale_to is not None:
            k = 1 + (scale_to - 1) * min(1, t / 0.3); o.scale = (k, k, k)
        o.keyframe_insert('location', frame=f); o.keyframe_insert('rotation_euler', frame=f)
        if scale_to is not None: o.keyframe_insert('scale', frame=f)

def build_shatter(rnd):
    """碎成片：管子每段切成 2～3 片往外噴、液體球殼裂成 4 片、頂環旋轉彈開、液滴從球噴出。撞擊從左下來（整體偏 +X）。"""
    NSEG = 7  # 平均分段再加一點抖動，避免出現特別長的碎片
    zs = [Z0] + [Z0 + LEN * i / NSEG + rnd.uniform(-0.2, 0.2) for i in range(1, NSEG)] + [Z0 + LEN]
    hit = Vector((-0.8, 0, 2.2))
    for si in range(len(zs) - 1):
        k = rnd.choice((2, 3)); off = rnd.uniform(0, math.tau)
        for j in range(k):
            a0 = off + math.tau * j / k; a1 = off + math.tau * (j + 1) / k
            s = arc_shell(f'S{si}_{j}', a0, a1, zs[si], zs[si + 1], jag=0.12, rnd=rnd)
            d = (s.location - hit); d.y *= 0.3; d.normalize()
            v = d * rnd.uniform(7, 12) + Vector((3.0, 0, rnd.uniform(2.0, 6.0)))
            fly(s, v, Vector((rnd.uniform(-6, 6), rnd.uniform(-14, 14), rnd.uniform(-6, 6))))
    for j in range(4):
        p = sphere_patch(f'B{j}', 0.35, math.pi, j * math.tau / 4, (j + 1) * math.tau / 4)
        d = p.location.normalized() if p.location.length > 1e-4 else Vector((1, 0, 0))
        fly(p, d * rnd.uniform(3.5, 6) + Vector((1.5, 0, rnd.uniform(1, 3))), Vector((rnd.uniform(-8, 8), rnd.uniform(-10, 10), 0)))
    c = cap_obj(); fly(c, Vector((rnd.uniform(1.5, 3), 0, rnd.uniform(5, 7))), Vector((0, rnd.choice((-1, 1)) * 16, 0)))
    bl = bulb_liquid(); fly(bl, Vector((1.0, 0, 0.5)), Vector((0, 0, 0)), scale_to=0.0)
    for i in range(18):
        a = rnd.uniform(0, math.tau)
        loc = Vector((math.cos(a) * 0.3, rnd.uniform(-0.2, 0.2), math.sin(a) * 0.3))
        dr = droplet(f'D{i}', loc, rnd.uniform(0.06, 0.15))
        fly(dr, Vector((math.cos(a) * rnd.uniform(3, 7) + 1.5, 0, abs(math.sin(a)) * rnd.uniform(4, 9))), Vector((0, 0, 0)), t0=0.0)

def build_snap(rnd):
    """攔腰折斷：上半截連頂環往右上翻轉飛走、下半截連液體球往左傾倒，斷口噴出一串液滴與幾片小碎片。"""
    zb = Z0 + LEN * 0.52
    piv_top = Vector((0, 0, zb)); piv_bot = Vector((0, 0, zb))
    top = bpy.data.objects.new('TopG', None); sc.collection.objects.link(top); top.location = piv_top
    bot = bpy.data.objects.new('BotG', None); sc.collection.objects.link(bot); bot.location = Vector((0, 0, -R_B))
    up = arc_shell('Up', 0, math.tau, zb + 0.06, Z0 + LEN, n=40, jag=0.0)
    lo = arc_shell('Lo', 0, math.tau, Z0, zb - 0.06, n=40, jag=0.0)
    cap = cap_obj()
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=R_B, location=(0, 0, 0))
    bulb = bpy.context.object; bulb.name = 'Bulb'; bulb.data.materials.append(G); bpy.ops.object.shade_smooth()
    bulb.modifiers.new('S', 'SOLIDIFY').thickness = TH
    bl = bulb_liquid()
    for o in (up, cap):
        mw = o.matrix_world.copy(); o.parent = top; o.matrix_world = mw
    for o in (lo, bulb, bl):
        mw = o.matrix_world.copy(); o.parent = bot; o.matrix_world = mw
    # 斷口的鋸齒：上下各一圈小碎片
    for j in range(6):
        a0 = j * math.tau / 6; a1 = a0 + math.tau / 6 * 0.9
        s = arc_shell(f'J{j}', a0, a1, zb - 0.1, zb + 0.1, jag=0.08, rnd=rnd)
        fly(s, Vector((math.cos(a0) * rnd.uniform(3, 6) + 2, 0, rnd.uniform(2, 6))), Vector((rnd.uniform(-10, 10), rnd.uniform(-16, 16), 0)))
    for f in range(1, FRAMES + 1):
        t = (f - 1) / FPS
        top.location = piv_top + Vector((5.0 * t, 0, 7.0 * t)) + GRAV * (0.5 * t * t)
        top.rotation_euler = Euler((0, 9.0 * t, 0))
        bot.location = Vector((0, 0, -R_B)) + Vector((-1.2 * t, 0, 0)) + GRAV * (0.25 * t * t)
        bot.rotation_euler = Euler((0, -4.0 * t * t * 3, 0))
        for o in (top, bot):
            o.keyframe_insert('location', frame=f); o.keyframe_insert('rotation_euler', frame=f)
    for i in range(16):
        dr = droplet(f'D{i}', (rnd.uniform(-0.15, 0.15), 0, zb), rnd.uniform(0.06, 0.14))
        fly(dr, Vector((rnd.uniform(1.5, 6), 0, rnd.uniform(3, 9))), Vector((0, 0, 0)), t0=rnd.uniform(0, 0.08))

THEME = {
    'dystopia': dict(liq=(1.0, 0.78, 0.18), em=(1.0, 0.8, 0.22), es=0.9, cap=(0.95, 0.52, 0.32), rough=0.25),
    'neon': dict(liq=(0.03, 0.9, 0.06), em=(0.05, 1.0, 0.08), es=0.6, cap=(0.92, 0.93, 0.98), rough=0.08),
    'white': dict(liq=(1.0, 0.26, 0.02), em=(1.0, 0.30, 0.03), es=0.9, cap=(0.85, 0.86, 0.88), rough=0.18),
}
L = next(n for n in LQ.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
M = next(n for n in MT.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
sc.frame_start, sc.frame_end = 1, FRAMES
for eff in EFFECTS:
    clear_meshes()
    (build_shatter if eff == 'shatter' else build_snap)(random.Random(23 if eff == 'shatter' else 47))
    for th in THEMES:
        T = THEME[th]
        L.inputs['Base Color'].default_value = T['liq'] + (1,); L.inputs['Emission Color'].default_value = T['em'] + (1,)
        L.inputs['Emission Strength'].default_value = T['es']
        M.inputs['Base Color'].default_value = T['cap'] + (1,); M.inputs['Roughness'].default_value = T['rough']
        for f in range(1, FRAMES + 1):
            sc.frame_set(f)
            sc.render.filepath = f'{OUT}/{eff}-{th}-{f:02d}.png'
            bpy.ops.render.render(write_still=True)
        print('done', eff, th, flush=True)
