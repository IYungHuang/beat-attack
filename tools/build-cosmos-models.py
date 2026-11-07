# W34 開場全景的結構模型：月球穹頂基地、戴森環模組。全部程序建模，頂點烘環境遮蔽，匯出 assets/models/cosmos-structures.js。
# 重建：/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/build-cosmos-models.py
# 座標：three.js（Y 向上）。基地原點在月面（Y 朝外），單位＝場景單位（月球半徑 6.5），已照月球曲率擺放。
import base64, json, math, os, random, struct
import bpy, bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

OUT = os.path.join(os.path.dirname(os.path.abspath(bpy.data.filepath or __file__)), '..', 'assets', 'models', 'cosmos-structures.js')
try: OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'models', 'cosmos-structures.js')
except NameError: pass
BASE_SCALE = .62  # 設計空間 → 場景；基地在設計空間照這個月球半徑彎
R_MOON = 6.5 / BASE_SCALE
HULL, WINDOW, CITY, SOLAR, BEACON, DARK = 0, 1, 2, 3, 4, 5
random.seed(34)

class Mesh:
    """收三角面：每個頂點 位置、法線、材質。平面物件用面法線，圓柱與球用平滑法線。"""
    def __init__(self): self.v, self.n, self.m, self.M = [], [], [], Matrix.Identity(4)
    def tri(self, a, b, c, na=None, nb=None, nc=None, mat=HULL):
        M, N = self.M, self.M.to_3x3()
        a, b, c = M @ a, M @ b, M @ c
        if na is None:
            f = (b - a).cross(c - a)
            if f.length < 1e-12: return
            na = nb = nc = f.normalized()
        else: na, nb, nc = (N @ na).normalized(), (N @ nb).normalized(), (N @ nc).normalized()
        self.v += [a, b, c]; self.n += [na, nb, nc]; self.m += [mat] * 3
    def quad(self, a, b, c, d, mat=HULL):
        self.tri(a, b, c, mat=mat); self.tri(a, c, d, mat=mat)
    def box(self, c, s, yaw=0.0, mat=HULL, chamfer=0.0, top=None):
        """c 底面中心、s 寬高深；chamfer 切上緣，邊才抓得到光；top 上底縮放（做斜面）。"""
        Q = Matrix.Rotation(yaw, 3, 'Y'); x, y, z = s[0] / 2, s[1], s[2] / 2
        t = top if top is not None else 1.0
        P = lambda u, v, w: Vector(c) + Q @ Vector((u, v, w))
        h = y - chamfer
        b = [P(-x, 0, -z), P(x, 0, -z), P(x, 0, z), P(-x, 0, z)]
        m = [P(-x * t, h, -z * t), P(x * t, h, -z * t), P(x * t, h, z * t), P(-x * t, h, z * t)]
        for i in range(4): self.quad(b[i], m[i], m[(i + 1) % 4], b[(i + 1) % 4], mat)
        if chamfer > 0:
            k = lambda q: Vector((q.x, 0, q.z))
            cen = Vector(c); xt, zt = max(x * t - chamfer, .001), max(z * t - chamfer, .001)
            u = [P(-xt, y, -zt), P(xt, y, -zt), P(xt, y, zt), P(-xt, y, zt)]
            for i in range(4): self.quad(m[i], u[i], u[(i + 1) % 4], m[(i + 1) % 4], mat)
            self.quad(u[3], u[2], u[1], u[0], mat)
        else: self.quad(m[3], m[2], m[1], m[0], mat)
    def cyl(self, p0, p1, r, seg=10, mat=HULL, caps=True, r1=None):
        p0, p1 = Vector(p0), Vector(p1); ax = p1 - p0
        if ax.length < 1e-9: return
        w = ax.normalized(); u = (Vector((0, 1, 0)) if abs(w.y) < .9 else Vector((1, 0, 0))).cross(w).normalized(); v = w.cross(u)
        r1 = r if r1 is None else r1; dirs = [u * math.cos(i / seg * 2 * math.pi) + v * math.sin(i / seg * 2 * math.pi) for i in range(seg)]
        for i in range(seg):
            j = (i + 1) % seg
            a, b, c, d = p0 + dirs[i] * r, p0 + dirs[j] * r, p1 + dirs[j] * r1, p1 + dirs[i] * r1
            self.tri(a, b, c, dirs[i], dirs[j], dirs[j], mat); self.tri(a, c, d, dirs[i], dirs[j], dirs[i], mat)
            if caps:
                self.tri(p1, d, c, mat=mat); self.tri(p0, b, a, mat=mat)
    def disk(self, c, r, h, seg=24, mat=HULL, r_top=None):
        self.cyl(c, Vector(c) + Vector((0, h, 0)), r, seg, mat, True, r_top)

def surf(x, z):
    d2 = x * x + z * z
    return -(R_MOON - math.sqrt(max(R_MOON * R_MOON - d2, .01)))

def at(mesh, x, z, yaw=0.0, sink=0.0):
    """之後畫的東西放到月面 (x,z)，Y 順著月球法線。"""
    up = Vector((x, surf(x, z) + R_MOON, z)).normalized()
    mesh.M = Matrix.Translation((x, surf(x, z) - sink, z)) @ Vector((0, 1, 0)).rotation_difference(up).to_matrix().to_4x4() @ Matrix.Rotation(yaw, 4, 'Y')

def ico(sub):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    verts = [v.co.copy() for v in bm.verts]; edges = [(e.verts[0].index, e.verts[1].index) for e in bm.edges]; faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free(); return verts, edges, faces

def dome(op, gl, c, r, sub_frame, sub_glass, strut, collar=True):
    """多面體穹頂：實體桁架＋玻璃殼；只留地平線以上。"""
    verts, edges, _ = ico(sub_frame)
    C = Vector(c)
    for a, b in edges:
        if verts[a].y < -.02 and verts[b].y < -.02: continue
        A, B = C + verts[a] * r, C + verts[b] * r
        op.cyl(A, B, strut, 3, HULL, False)
    for lat in (.0, .24, .5):  # 三道環梁，骨架才有層次
        rr, yy = r * math.cos(lat), r * math.sin(lat); n = 32
        for i in range(n):
            t0, t1 = i / n * 2 * math.pi, (i + 1) / n * 2 * math.pi
            op.cyl(C + Vector((math.cos(t0) * rr, yy, math.sin(t0) * rr)), C + Vector((math.cos(t1) * rr, yy, math.sin(t1) * rr)), strut * 1.7, 3, HULL, False)
    gv, _, gf = ico(sub_glass); gl.M = op.M
    for f in gf:
        a, b, c2 = gv[f[0]], gv[f[1]], gv[f[2]]
        if max(a.y, b.y, c2.y) < -.01: continue
        gl.tri(C + a * r * .985, C + b * r * .985, C + c2 * r * .985, a, b, c2, HULL)
    if collar:
        op.disk(C + Vector((0, -.08 * r, 0)), r * 1.14, .1 * r, 48, HULL, r * 1.08)
        op.disk(C + Vector((0, .02 * r, 0)), r * 1.06, .075 * r, 48, HULL, r * 1.03)
        n = int(16 + 16 * r)
        for i in range(n):  # 扶壁：一圈向外的肋，投出細陰影
            t = i / n * 2 * math.pi
            op.box(C + Vector((math.cos(t) * r * 1.1, -.08 * r, math.sin(t) * r * 1.1)), (r * .1, .17 * r, r * .022), -t, HULL, top=.82)
            if i % 2 == 0:  # 環基座的窗帶
                op.box(C + Vector((math.cos(t + .05) * r * 1.075, .03 * r, math.sin(t + .05) * r * 1.075)), (r * .012, .022 * r, r * .07), -t - .05, WINDOW)

def city(op, r, count):
    """穹頂內的城：中央高、外圍低，主塔帶環形露台。"""
    for i in range(count):
        a, q = random.random() * 2 * math.pi, math.sqrt(random.random()) * r * .9
        h = (r * .07 + random.random() ** 2 * r * .34) * (1.0 - .72 * q / r)
        s = r * (.022 + random.random() * .05)
        p = (math.cos(a) * q, .03, math.sin(a) * q)
        op.box(p, (s, h, s * (.7 + random.random() * .6)), random.random() * 3.14, CITY, chamfer=s * .12 if s > r * .05 else 0.0, top=.86)
    op.cyl((0, 0, 0), (0, r * .34, 0), r * .13, 18, CITY)
    op.cyl((0, r * .34, 0), (0, r * .62, 0), r * .085, 18, CITY, True, r * .055)
    op.cyl((0, r * .62, 0), (0, r * .84, 0), r * .03, 10, BEACON, True, r * .006)
    for y, rr in ((.2, .2), (.34, .17), (.5, .115)):
        op.disk((0, r * y, 0), r * rr, r * .016, 24, HULL)

def tube(op, a, b, r=.055):
    """加壓走道：貼著月面，有支架與窗。a、b 為 (x,z)。"""
    n = max(4, int(math.hypot(b[0] - a[0], b[1] - a[1]) / .16)); dist = math.hypot(b[0] - a[0], b[1] - a[1])
    op.M = Matrix.Identity(4); yaw = -math.atan2(b[1] - a[1], b[0] - a[0])
    P = lambda t: Vector((a[0] + (b[0] - a[0]) * t, surf(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) + .1, a[1] + (b[1] - a[1]) * t))
    for i in range(n):
        p0, p1 = P(i / n), P((i + 1) / n)
        op.cyl(p0, p1, r, 10, HULL, False)
        op.cyl(p0, p0 + (p1 - p0).normalized() * .018, r * 1.28, 12, HULL)  # 接環
        op.cyl(p0 + Vector((0, -r, 0)), p0 + Vector((0, -.14, 0)), r * .34, 5, HULL, False)  # 支架
        m = (p0 + p1) / 2 + Vector((0, r * .82, 0))
        op.box(m, (dist / n * .5, r * .22, r * .34), yaw, WINDOW)

def pad(op, gl, x, z, ship):
    at(op, x, z, random.random() * 3)
    op.disk((0, -.05, 0), .36, .07, 8, HULL, .33)
    op.disk((0, .02, 0), .25, .012, 32, DARK)
    for i in range(8):
        t = i / 8 * 2 * math.pi
        op.box((math.cos(t) * .305, .02, math.sin(t) * .305), (.024, .018, .024), 0, BEACON)
        op.box((math.cos(t + .39) * .34, -.04, math.sin(t + .39) * .34), (.1, .07, .05), -t - .39, HULL, top=.7)
    if ship:  # 登月艇：機身、四腳、噴嘴
        op.cyl((0, .17, 0), (0, .34, 0), .082, 14, HULL, True, .05)
        op.cyl((0, .34, 0), (0, .4, 0), .05, 14, HULL, True, .012)
        op.cyl((0, .1, 0), (0, .17, 0), .05, 12, DARK, True, .082)
        for i in range(4):
            t = i / 4 * 2 * math.pi + .4; f = Vector((math.cos(t), 0, math.sin(t)))
            op.cyl(f * .07 + Vector((0, .19, 0)), f * .16 + Vector((0, .03, 0)), .009, 5, HULL)
            op.disk(f * .16 + Vector((0, .02, 0)), .028, .012, 8, HULL)
        op.box((.0, .28, .08), (.05, .018, .012), 0, WINDOW)

def tower(op, x, z):
    at(op, x, z, .6)
    h, w = 1.05, .07
    for i in range(7):  # 桁架塔
        y0, y1, s0, s1 = i / 7 * h, (i + 1) / 7 * h, w * (1 - i / 9), w * (1 - (i + 1) / 9)
        C = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        for k in range(4):
            a, b = C[k], C[(k + 1) % 4]
            op.cyl((a[0] * s0, y0, a[1] * s0), (a[0] * s1, y1, a[1] * s1), .007, 4, HULL, False)
            op.cyl((a[0] * s0, y0, a[1] * s0), (b[0] * s1, y1, b[1] * s1), .004, 4, HULL, False)
    op.cyl((0, h, 0), (.0, h + .2, 0), .006, 4, BEACON)
    # 碟型天線
    bowl, ctr = 12, Vector((.14, h * .78, 0)); ax = Vector((.7, .7, 0)).normalized()
    for i in range(bowl):
        t0, t1 = i / bowl * 2 * math.pi, (i + 1) / bowl * 2 * math.pi
        u = Vector((0, 0, 1)); v = ax.cross(u)
        for r0, r1 in ((.0, .08), (.08, .15)):
            P = lambda r, t: ctr + (u * math.cos(t) + v * math.sin(t)) * r + ax * (r * r * 2.6)
            op.quad(P(r0, t0), P(r1, t0), P(r1, t1), P(r0, t1), HULL)
            op.quad(P(r0, t1), P(r1, t1), P(r1, t0), P(r0, t0), DARK)

def solar_field(out, x, z, yaw, rows, cols):
    """極區太陽貼著地平線：直立板、兩板間留足距離，每根立柱的位置記下來，朝向由 three 端跟著太陽轉。"""
    c, sn = math.cos(yaw), math.sin(yaw)
    for i in range(rows):
        for j in range(cols):
            u, v = (i - (rows - 1) / 2) * .28, (j - (cols - 1) / 2) * .28
            px, pz = x + u * c - v * sn, z + u * sn + v * c
            out += [px * BASE_SCALE, surf(px, pz) * BASE_SCALE, pz * BASE_SCALE]

def radiators(op, x, z, yaw, n):
    at(op, x, z, yaw)
    op.box((0, -.03, 0), (.2, .1, n * .09 + .1), 0, HULL, chamfer=.012)
    for i in range(n):
        y = (i - (n - 1) / 2) * .09
        op.box((0, .07, y), (.44, .22, .012), 0, HULL, top=.94)
        op.box((0, .29, y), (.4, .006, .014), 0, BEACON)

def bake_ao(mesh, occluders, rays=20, dist=.75, ground=True):
    """每個頂點打半球射線，算出遮蔽（1＝完全開放）。縫隙與牆角會變暗，即時畫面就有立體感。"""
    verts = [tuple(v) for v in occluders.v]; polys = [(i, i + 1, i + 2) for i in range(0, len(verts), 3)]
    tree = BVHTree.FromPolygons(verts, polys, all_triangles=True, epsilon=0.0)
    S = []
    g = math.pi * (3 - math.sqrt(5))
    for i in range(rays):
        y = (i + .5) / rays; r = math.sqrt(1 - y * y); t = g * i
        S.append(Vector((math.cos(t) * r, y, math.sin(t) * r)))
    out, cache = [], {}
    C = Vector((0, -R_MOON, 0))
    for p, n in zip(mesh.v, mesh.n):
        key = (round(p.x, 4), round(p.y, 4), round(p.z, 4), round(n.x, 2), round(n.y, 2), round(n.z, 2))
        if key in cache: out.append(cache[key]); continue
        q = n.to_track_quat('Y', 'Z').to_matrix(); o = p + n * .004; hit = 0.0; W = 0.0
        for s in S:
            d = q @ s; w = s.y; W += w
            h = tree.ray_cast(o, d, dist)
            if h[0] is not None: hit += w * (1 - h[3] / dist) ** .5; continue
            if ground:  # 月面也算遮擋
                oc = o - C; b = oc.dot(d); disc = b * b - (oc.dot(oc) - R_MOON * R_MOON)
                if b < 0 and disc > 0: tt = -b - math.sqrt(disc); hit += w * (1 - min(tt, dist) / dist) ** .5 if tt < dist else 0
        v = 1 - hit / W; cache[key] = v; out.append(v)
    return out

def pack(mesh, ao):
    """去重後量化：位置 int16、法線 int8、ao／材質 uint8。"""
    index, idx, P, N, A, M = {}, [], [], [], [], []
    for p, n, a, m in zip(mesh.v, mesh.n, ao, mesh.m):
        k = (round(p.x, 4), round(p.y, 4), round(p.z, 4), round(n.x * 40), round(n.y * 40), round(n.z * 40), m)
        if k not in index:
            index[k] = len(P); P.append(p); N.append(n); A.append(a); M.append(m)
        idx.append(index[k])
    lo = [min(p[i] for p in P) for i in range(3)]; hi = [max(p[i] for p in P) for i in range(3)]
    sc = max(hi[i] - lo[i] for i in range(3)) or 1
    b64 = lambda b: base64.b64encode(b).decode()
    assert len(P) < 65536, len(P)
    return {
        'verts': len(P), 'tris': len(idx) // 3, 'lo': lo, 'scale': sc,
        'pos': b64(b''.join(struct.pack('<3H', *[round((p[i] - lo[i]) / sc * 65535) for i in range(3)]) for p in P)),
        'nrm': b64(b''.join(struct.pack('<3b', *[max(-127, min(127, round(n[i] * 127))) for i in range(3)]) for n in N)),
        'ao': b64(bytes(max(0, min(255, round(a * 255))) for a in A)),
        'mat': b64(bytes(M)),
        'idx': b64(struct.pack('<%dH' % len(idx), *idx)),
    }

def build_base():
    op, gl = Mesh(), Mesh()
    # 主穹頂
    at(op, 0, 0)
    MAIN = 1.3
    dome(op, gl, (0, 0, 0), MAIN, 4, 4, .0062)
    city(op, MAIN, 260)
    # 衛星穹頂
    subs = [(2.15, .45, .47), (2.5, 1.45, .36), (2.3, 2.6, .52), (2.7, 3.75, .33), (2.25, 5.0, .44)]
    for dist, ang, r in subs:
        x, z = math.cos(ang) * dist, math.sin(ang) * dist
        at(op, x, z)
        dome(op, gl, (0, 0, 0), r, 2, 3, .0048)
        city(op, r, 34)
        tube(op, (math.cos(ang) * 1.42, math.sin(ang) * 1.42), (math.cos(ang) * (dist - r * 1.1), math.sin(ang) * (dist - r * 1.1)))
    # 衛星之間的環道
    for i in (0, 2, 3):
        a, b = subs[i], subs[(i + 1) % len(subs)]
        p, q = (math.cos(a[1]) * a[0], math.sin(a[1]) * a[0]), (math.cos(b[1]) * b[0], math.sin(b[1]) * b[0])
        d = math.hypot(q[0] - p[0], q[1] - p[1]); u = ((q[0] - p[0]) / d, (q[1] - p[1]) / d)
        tube(op, (p[0] + u[0] * a[2] * 1.1, p[1] + u[1] * a[2] * 1.1), (q[0] - u[0] * b[2] * 1.1, q[1] - u[1] * b[2] * 1.1), .04)
    # 起降場、塔、太陽能田、散熱片
    pad(op, gl, 2.95, -1.35, True); pad(op, gl, 3.35, -.45, False); pad(op, gl, 3.15, .55, True); pad(op, gl, -1.15, -3.0, False)
    for s, e in (((2.5, -.95), (1.6, -.55)), ((2.85, .4), (1.9, .25))):
        tube(op, s, e, .03)
    tower(op, -1.75, 1.15); tower(op, .85, -2.0)
    solar = []
    solar_field(solar, -2.95, -1.0, .5, 5, 4); solar_field(solar, -1.0, 3.35, 1.2, 5, 3); solar_field(solar, 1.2, -3.3, -.3, 4, 3)
    radiators(op, -2.0, -2.05, .7, 8); radiators(op, -3.05, .95, 1.5, 6); radiators(op, .5, 2.75, .2, 5)
    op.M = gl.M = Matrix.Identity(4)
    print('base tris', len(op.v) // 3, 'glass', len(gl.v) // 3)
    ao = bake_ao(op, op)
    op.v = [p * BASE_SCALE for p in op.v]; gl.v = [p * BASE_SCALE for p in gl.v]
    domes = [[0, 0, 0, MAIN * BASE_SCALE]]
    for dist, ang, r in subs:
        x, z = math.cos(ang) * dist, math.sin(ang) * dist
        domes.append([round(x * BASE_SCALE, 4), round(surf(x, z) * BASE_SCALE, 4), round(z * BASE_SCALE, 4), r * BASE_SCALE])
    return {'opaque': pack(op, ao), 'glass': pack(gl, [1.0] * len(gl.v)), 'domes': domes, 'solar': [round(v, 4) for v in solar], 'solarSize': [.17, .3]}


# ---- 戴森環模組 ----
# 局部座標：+X 朝外（背離太陽）、-X 朝太陽、+Y 環面法線、Z 沿環。全長 RING_L，頭尾相接。
# 物理邏輯：內側面向太陽的是鋸齒狀集光板；外側背光處是窗；散熱片垂直於環、對太陽側身；桁架是受力主體，連續不斷。
RING_L = 3.0

def ring_truss(op, full=True):
    L = RING_L / 2
    chords = [(-2.7, .25), (-2.7, 2.15), (2.7, .25), (2.7, 2.15)]
    for x, y in chords:
        op.cyl((x, y, -L), (x, y, L), .11, 6, HULL, False)
    # 框架與斜撐：受力才走得通
    for z0, z1 in ((-L, 0), (0, L)):
        for (x, y), (x2, y2) in ((chords[0], chords[1]), (chords[2], chords[3]), (chords[0], chords[2]), (chords[1], chords[3])):
            op.cyl((x, y, z0), (x2, y2, z1), .04, 4, HULL, False)
            op.cyl((x2, y2, z0), (x, y, z1), .04, 4, HULL, False)
    for z in (-L, 0):
        for (x, y), (x2, y2) in ((chords[0], chords[1]), (chords[2], chords[3]), (chords[0], chords[2]), (chords[1], chords[3])):
            op.cyl((x, y, z), (x2, y2, z), .06, 4, HULL, False)

def ring_collectors(op):
    """內側（朝太陽）鋸齒集光板：上傾，鏡頭從上方也看得到亮面。"""
    L = RING_L / 2
    for k, (x0, y0, w, h) in enumerate(((-3.0, .1, 1.05, 1.12), (-3.55, 1.05, 1.05, 1.12), (-4.1, 2.0, 1.05, 1.12))):
        for i in range(2):
            z0, z1 = -L + i * RING_L / 2 + .03, -L + (i + 1) * RING_L / 2 - .03
            a, b, c, d = Vector((x0 - w, y0, z0)), Vector((x0 - w, y0, z1)), Vector((x0, y0 + h, z1)), Vector((x0, y0 + h, z0))
            op.quad(a, b, c, d, SOLAR)  # 面向太陽
            op.quad(d, c, b, a, DARK)
            op.cyl((x0, y0 + h, z0), (x0, y0 + h, z1), .025, 4, HULL, False)
        op.cyl((x0, y0 + h * .5, 0), (-2.7, .9 + k * .5, 0), .035, 4, HULL)

def ring_deck(op):
    """甲板：連續外殼，上面有管線與分段。"""
    L = RING_L / 2
    op.quad(Vector((-2.9, 2.5, -L)), Vector((-2.9, 2.5, L)), Vector((2.9, 2.5, L)), Vector((2.9, 2.5, -L)), HULL)
    op.quad(Vector((2.9, 2.5, -L)), Vector((2.9, 2.5, L)), Vector((3.05, 2.2, L)), Vector((3.05, 2.2, -L)), HULL)
    op.quad(Vector((-3.05, 2.2, -L)), Vector((-3.05, 2.2, L)), Vector((-2.9, 2.5, L)), Vector((-2.9, 2.5, -L)), HULL)
    for x in (-2.2, -1.9, 2.3):  # 管線
        op.cyl((x, 2.58, -L), (x, 2.58, L), .075, 6, HULL, False)
        for z in (-L + .3, 0.0 + .3):
            op.box((x, 2.5, z), (.22, .13, .08), 0, HULL)
    for z in (-L, 0):
        op.box((0, 2.5, z), (5.9, .06, .05), 0, DARK)
    op.box((2.72, 2.5, 0), (.1, .03, RING_L * .92), 0, WINDOW)  # 甲板外緣的走道燈

def ring_windows_wall(op, y0, y1, x=3.05):
    """背光外牆：一格一格的窗（窗在著色器裡排），加肋。"""
    L = RING_L / 2
    op.quad(Vector((x, y0, L)), Vector((x, y0, -L)), Vector((x, y1, -L)), Vector((x, y1, L)), HULL)
    n = 4
    for i in range(n):
        z = -L + (i + .5) * RING_L / n
        op.box((x + .02, y0 + .04, z), (.08, (y1 - y0) * .78, .5), 0, WINDOW)
    for i in range(n + 1):
        op.box((x + .06, y0, -L + i * RING_L / n * .999), (.16, y1 - y0, .05), 0, HULL)

def radiators_out(op, h=1.5):
    """散熱片：沿半徑伸出、垂直環面，對太陽側身。掛在下層，上層外牆的窗不被擋。"""
    for z in (-.75, .75):
        op.box((4.55, -.72, z), (2.9, h, .03), 0, HULL)
        op.cyl((3.1, -.72, z), (3.1, h - .72, z), .045, 5, HULL, False)
        op.cyl((3.05, .2, z), (3.6, .2, z), .05, 5, HULL, False)
        if z > 0: op.box((6.02, .0, z), (.04, .1, .06), 0, BEACON)

def ring_hab(op):
    """加壓艙：沿環的長圓筒，兩端接環框，兩側舷窗。"""
    L = RING_L / 2
    for x, r in ((.3, .78), (-1.05, .42)):
        y = 2.5 + r * .92
        op.cyl((x, y, -L), (x, y, L), r, 14, HULL, False)
        for z in (-L + .05, -.5, .5):
            op.cyl((x, y, z), (x, y, z + .09), r * 1.07, 14, HULL)
        for z in (-1.1, -.75, -.2, .15, .75, 1.1):
            op.box((x + r * .96, y - .04, z), (.05, .1, .2), 0, WINDOW)
            op.box((x, y + r * .97, z), (.2, .03, .13), 0, WINDOW)

def ring_city(op):
    """高塔區：朝外的階梯狀樓，最外側整面是窗；朝太陽的一側是遮陽板。"""
    L = RING_L / 2
    for z, sz, h in ((-.72, 1.32, 2.5), (.72, 1.32, 1.85)):
        op.box((.9, 2.5, z), (2.6, h * .55, sz), 0, HULL, chamfer=.04)
        op.box((1.2, 2.5 + h * .55, z), (1.9, h * .4, sz * .88), 0, HULL, chamfer=.04)
        op.box((1.5, 2.5 + h * .95, z), (1.1, h * .2, sz * .6), 0, HULL, chamfer=.03)
        for y, x, w in ((2.5, 2.2, h * .55), (2.5 + h * .55, 2.15, h * .4), (2.5 + h * .95, 2.05, h * .2)):
            op.box((x + .01, y + .03, z), (.03, w - .06, sz * .84), 0, WINDOW)
        # 朝太陽的一面：格柵遮陽，不是整片黑
        for k in range(int(h * 4)):
            op.box((-.46, 2.58 + k * .25, z), (.14, .035, sz * .96), 0, HULL)

def ring_dock(op):
    """碼頭：往上伸的龍門吊與一艘靠泊的貨船。"""
    L = RING_L / 2
    for z in (-1.15, 1.15):
        for x in (-1.2, 1.2):
            op.cyl((x, 2.5, z), (x, 5.0, z), .06, 5, HULL, False)
        op.cyl((-1.2, 5.0, z), (1.2, 5.0, z), .07, 5, HULL)
        op.cyl((-1.2, 3.9, z), (1.2, 5.0, z), .03, 4, HULL)
    for x in (-1.2, 1.2):
        op.cyl((x, 5.0, -1.15), (x, 5.0, 1.15), .07, 5, HULL)
    y = 3.75
    op.cyl((0, y, -1.4), (0, y, .7), .56, 12, HULL, False)
    op.cyl((0, y, .7), (0, y, 1.35), .56, 12, HULL, True, .2)
    op.cyl((0, y, -1.4), (0, y, -1.5), .3, 10, DARK)
    for z in (-.9, -.2, .4):
        op.box((.53, y - .03, z), (.05, .09, .28), 0, WINDOW)
    op.box((0, y + .54, 1.0), (.3, .12, .18), 0, BEACON)
    op.box((-.3, 2.5, -.2), (.2, .75, .3), 0, HULL)

def build_ring():
    variants = {}
    for name, parts in (('hab', (ring_hab, radiators_out)), ('city', (ring_city, radiators_out)), ('dock', (ring_dock,)), ('frame', ())):
        op = Mesh()
        ring_truss(op)
        if name != 'frame':
            ring_collectors(op); ring_deck(op); ring_windows_wall(op, .1, 2.3)
        for f in parts: f(op)
        if name == 'frame':  # 施工中的骨架：只有桁架與工作燈
            op.box((-2.7, 2.2, 0), (.08, .1, .08), 0, BEACON); op.box((2.7, .3, 1.0), (.08, .1, .08), 0, BEACON)
        print('ring', name, len(op.v) // 3)
        variants[name] = pack(op, bake_ao(op, op, rays=24, dist=2.2, ground=False))
    variants['length'] = RING_L
    return variants

data = {'base': build_base(), 'ring': build_ring()}
head = '/* 開場全景結構模型，由 tools/build-cosmos-models.py 產生，勿手改。程序建模，作者 gavin。 */\n'
body = '(function(){var BA=globalThis.BA=globalThis.BA||{};BA.cosmosModels=' + json.dumps(data, separators=(',', ':')) + ';})();\n'
with open(OUT, 'w', encoding='utf8') as f: f.write(head + body)
print('wrote', OUT, os.path.getsize(OUT))
