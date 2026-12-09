#!/usr/bin/env python3
"""Umbra Pulse 展示字體建置（試樣階段）。

以 Cinzel（OFL）wght 900 為底稿，加入兩種品牌語彙後輸出 woff2：
  1. 日蝕弧切（eclipse）：圓弧字母的筆畫內側切出一道偏心弧縫，像月影掠過日面。
  2. 脈衝橫筆（pulse）：A E F H 的橫筆中段改成心電圖 QRS 波形，波峰帶針狀尖角。
  3. 針狀出鋒（needle）：A 頂點、V W M 的尖角延長成細針。

字寬與字距（GPOS kern）沿用 Cinzel，只換輪廓。

用法：
  python3 tools/font/build_umbra_pulse.py --src Cinzel[wght].ttf --out assets/fonts/UmbraPulse-Display.woff2
需要：fonttools、brotli、skia-pathops。
"""
import argparse
import math

import pathops
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.subset import Subsetter, Options
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

FAMILY = "Umbra Pulse"
STYLE = "Display"
VERSION = "0.1 specimen"

# 收錄字元：A–Z、0–9、常用標點（含全形｜：對應到半形字形）
CHARS = (
    [chr(c) for c in range(ord("A"), ord("Z") + 1)]
    + [chr(c) for c in range(ord("0"), ord("9") + 1)]
    + list(" |·—–:!?.,+-/'&")
)
ALIASES = {0xFF5C: "bar", 0xFF1A: "colon"}  # 全形｜： → 半形字形


# ---------- 幾何小工具 ----------

def poly(points):
    p = pathops.Path()
    pen = p.getPen()
    pen.moveTo(points[0])
    for pt in points[1:]:
        pen.lineTo(pt)
    pen.closePath()
    return p


def circle(cx, cy, r):
    k = 0.5522847498 * r
    p = pathops.Path()
    pen = p.getPen()
    pen.moveTo((cx + r, cy))
    pen.curveTo((cx + r, cy + k), (cx + k, cy + r), (cx, cy + r))
    pen.curveTo((cx - k, cy + r), (cx - r, cy + k), (cx - r, cy))
    pen.curveTo((cx - r, cy - k), (cx - k, cy - r), (cx, cy - r))
    pen.curveTo((cx + k, cy - r), (cx + r, cy - k), (cx + r, cy))
    pen.closePath()
    return p


def ring(cx, cy, r, gap):
    """寬 gap 的圓環（r 為中線半徑）。"""
    return op(circle(cx, cy, r + gap / 2), circle(cx, cy, r - gap / 2), pathops.PathOp.DIFFERENCE)


def op(a, b, kind):
    return pathops.op(a, b, kind, fix_winding=True, keep_starting_points=False)


def union(a, b):
    return op(a, b, pathops.PathOp.UNION)


def diff(a, b):
    return op(a, b, pathops.PathOp.DIFFERENCE)


def inter(a, b):
    return op(a, b, pathops.PathOp.INTERSECTION)


def stroke_polyline(pts, t, miter_limit=8.0):
    """把折線描成寬 t 的實心輪廓，轉角用尖角（miter）→ 波峰自然成針。"""
    p = pathops.Path()
    p.moveTo(*pts[0])
    for pt in pts[1:]:
        p.lineTo(*pt)
    p.stroke(t, pathops.LineCap.BUTT_CAP, pathops.LineJoin.MITER_JOIN, miter_limit)
    return pathops.simplify(p, fix_winding=True, clockwise=True)


def needle(tip, base_l, base_r):
    return poly([base_l, tip, base_r])


# ---------- 品牌語彙 ----------

def pulse_bar(path, xp, y_lo, y_hi, up, down, base=88):
    """在橫筆上長出一組心電圖尖波：一根往上的主峰（R 波）＋緊鄰一根往下的小谷（S 波）。
    xp 為主峰位置；up/down 為尖端離橫筆上緣／下緣的高度。"""
    r_wave = needle((xp, y_hi + up), (xp - base / 2, y_lo + 2), (xp + base / 2, y_lo + 2))
    xs = xp + base * 0.78
    s_wave = needle((xs, y_lo - down), (xs - base * 0.36, y_hi - 2), (xs + base * 0.36, y_hi - 2))
    return union(union(path, r_wave), s_wave)


def _edges_along(path, cx, cy, ang, rmax=900, step=2.0):
    """沿射線找筆畫的內緣、外緣距離（最後一段實心區）。"""
    ca, sa = math.cos(ang), math.sin(ang)
    inside, enter, last = False, None, None
    r = 0.0
    while r < rmax:
        hit = path.contains((cx + ca * r, cy + sa * r))
        if hit and not inside:
            enter = r
        if not hit and inside:
            last = (enter, r)
        inside = hit
        r += step
    return last


def eclipse(path, theta, d_frac=0.16, span=88, gap=None, center=None):
    """日蝕弧縫：圓環中心往 theta 方向偏移，只穿過該側筆畫的中線，
    在外緣留下一道細日冕。theta 為角度（0=右、90=上）。"""
    gap = gap or GAP
    x0, y0, x1, y1 = path.bounds
    cx, cy = center or ((x0 + x1) / 2, (y0 + y1) / 2)
    ang = math.radians(theta)
    e = _edges_along(path, cx, cy, ang)
    if not e:
        return path
    ri, ro = e
    rm = ri + (ro - ri) * 0.58          # 偏外側：外緣留細日冕
    d = rm * d_frac
    ccx, ccy = cx + math.cos(ang) * d, cy + math.sin(ang) * d
    # 新月形：兩個同半徑圓錯開 gap → 中段最寬、兩端收成尖角（真正的蝕相幾何）
    r = rm - d
    ux, uy = math.cos(ang), math.sin(ang)
    cut = diff(circle(ccx + ux * gap / 2, ccy + uy * gap / 2, r),
               circle(ccx - ux * gap / 2, ccy - uy * gap / 2, r))
    # 只保留 theta ± span 的扇形
    R = 2000
    a0, a1 = math.radians(theta - span), math.radians(theta + span)
    wedge = [(cx, cy)] + [(cx + R * math.cos(a0 + (a1 - a0) * i / 12), cy + R * math.sin(a0 + (a1 - a0) * i / 12)) for i in range(13)]
    cut = inter(cut, poly(wedge))
    return diff(path, cut)


def box(x0, y0, x1, y1):
    return poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])


GAP = 46  # 弧縫寬（font units；cap height 700）

MODS = {
    # 脈衝橫筆
    "A": lambda p: union(pulse_bar(p, 290, 166, 216, up=122, down=56, base=66),
                         needle((351, 856), (335, 700), (367, 700))),
    "E": lambda p: pulse_bar(p, 410, 320, 370, up=152, down=76),
    "F": lambda p: pulse_bar(p, 410, 320, 370, up=152, down=76),
    "H": lambda p: pulse_bar(p, 425, 325, 375, up=172, down=86),
    # 日蝕弧縫（角度：弧縫所在方位）
    "O": lambda p: eclipse(p, 40),
    "Q": lambda p: eclipse(p, 40, center=(453, 350)),
    "zero": lambda p: eclipse(p, 40),
    "C": lambda p: eclipse(p, 215, center=(394, 350)),
    "G": lambda p: eclipse(p, 215, center=(420, 350)),
    "D": lambda p: eclipse(p, 25, center=(400, 350)),
    "U": lambda p: eclipse(p, -40, center=(428, 330), span=75),
    "S": lambda p: eclipse(p, 150, center=(325, 520), span=70),
    "B": lambda p: eclipse(p, 30, center=(420, 520)),
    "P": lambda p: eclipse(p, 30, center=(400, 490)),
    "R": lambda p: eclipse(p, 30, center=(400, 510)),
    # 針狀出鋒
    "V": lambda p: union(p, needle((369, -150), (348, 0), (390, 0))),
    "W": lambda p: union(union(p, needle((291, -145), (271, 0), (311, 0))),
                         needle((716, -145), (696, 0), (736, 0))),
    "M": lambda p: union(p, needle((435, -150), (414, 0), (456, 0))),
}


# ---------- 建置 ----------

def glyph_to_path(glyphset, name):
    p = pathops.Path()
    glyphset[name].draw(p.getPen(glyphSet=glyphset))
    return pathops.simplify(p, fix_winding=True, clockwise=True)


def path_to_ttglyph(path, glyphset):
    tt = TTGlyphPen(glyphset)
    path.draw(Cu2QuPen(tt, max_err=0.8, reverse_direction=True))
    return tt.glyph()


def build(src, out, wght=900):
    font = instantiateVariableFont(TTFont(src), {"wght": wght})
    cmap = font.getBestCmap()
    unicodes = [ord(c) for c in CHARS if ord(c) in cmap]

    opts = Options()
    opts.layout_features = ["kern", "liga", "case", "cpsp"]
    opts.name_IDs = ["*"]
    opts.hinting = False
    opts.notdef_outline = True
    sub = Subsetter(options=opts)
    sub.populate(unicodes=unicodes)
    sub.subset(font)

    glyf = font["glyf"]
    gs = font.getGlyphSet()
    names = set(font.getGlyphOrder())
    paths = {}
    for gname in names:
        if gname == ".notdef":
            continue
        rp = RecordingPen()
        gs[gname].draw(rp)
        if rp.value:
            paths[gname] = glyph_to_path(gs, gname)
    for gname, path in paths.items():
        if gname in MODS:
            path = pathops.simplify(MODS[gname](path), fix_winding=True, clockwise=True)
        glyf[gname] = path_to_ttglyph(path, gs)
        g = glyf[gname]
        g.recalcBounds(glyf)
        font["hmtx"][gname] = (font["hmtx"][gname][0], g.xMin if hasattr(g, "xMin") else 0)

    # 全形別名
    for table in font["cmap"].tables:
        if table.isUnicode():
            for u, gname in ALIASES.items():
                if gname in names:
                    table.cmap[u] = gname

    # 命名
    name = font["name"]
    name.removeNames(nameID=1); name.removeNames(nameID=2); name.removeNames(nameID=3)
    name.removeNames(nameID=4); name.removeNames(nameID=5); name.removeNames(nameID=6)
    name.removeNames(nameID=16); name.removeNames(nameID=17); name.removeNames(nameID=25)
    for nid, val in {
        1: FAMILY, 2: "Regular", 3: f"{FAMILY} {STYLE} {VERSION}",
        4: f"{FAMILY} {STYLE}", 5: f"Version {VERSION}", 6: "UmbraPulse-Display",
        16: FAMILY, 17: STYLE,
    }.items():
        name.setName(val, nid, 3, 1, 0x409)
        name.setName(val, nid, 1, 0, 0)
    copyright_ = name.getDebugName(0) or ""
    name.setName(f"Umbra Pulse modifications 2026. Based on Cinzel: {copyright_}", 0, 3, 1, 0x409)
    font["OS/2"].usWeightClass = wght
    font["head"].fontRevision = 0.1

    font.flavor = "woff2"
    font.save(out)
    print("wrote", out, "glyphs", len(font.getGlyphOrder()))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--wght", type=float, default=900)
    a = ap.parse_args()
    build(a.src, a.out, a.wght)
