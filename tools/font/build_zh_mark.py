#!/usr/bin/env python3
"""「蝕脈」品牌字標（SVG）建置（試樣階段）。

以 Noto Serif TC（OFL）wght 900 的「蝕」「脈」輪廓為底稿，套上與 Umbra Pulse 英文字體相同的語彙：
  1. 日蝕弧縫：一道橫跨兩字的大新月形細縫（兩同半徑圓錯位，中段最寬、兩端收尖），
     呼應 3D 徽章的日蝕弧。
  2. 脈衝針刺（試過、預設關閉）：撇捺收尾延長成細針；鈍頭筆鋒接針不自然，見 TAILS。

輸出單色 SVG（fill="currentColor"），三勢力配色交給 CSS。

用法：
  python3 tools/font/build_zh_mark.py --src NotoSerifTC[wght].ttf --out assets/art/brand/umbra-zh-mark.svg
"""
import argparse
import math
import sys
from pathlib import Path

import pathops
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_umbra_pulse import circle, diff, union, needle, inter, poly  # noqa: E402

ADV = 1000      # 每字寬（em）
TRACK = 60      # 兩字間距

# 大日蝕弧：圓心、半徑、最寬處縫寬、新月朝向（度）
ARC_C = (ADV + TRACK / 2, 250)
ARC_R = 560
ARC_GAP = 72
ARC_THETA = 90


def load(src):
    f = instantiateVariableFont(TTFont(src), {"wght": 900})
    gs = f.getGlyphSet()
    cmap = f.getBestCmap()
    out = []
    for i, ch in enumerate("蝕脈"):
        p = pathops.Path()
        gs[cmap[ord(ch)]].draw(p.getPen(glyphSet=gs))
        p = pathops.simplify(p, fix_winding=True, clockwise=True)
        dx = i * (ADV + TRACK)
        p = p.transform(1, 0, 0, 1, dx, 0)
        out.append(p)
    return out


def eclipse_arc(path, gap=ARC_GAP):
    cx, cy = ARC_C
    a = math.radians(ARC_THETA)
    ux, uy = math.cos(a), math.sin(a)
    cut = diff(circle(cx + ux * gap / 2, cy + uy * gap / 2, ARC_R),
               circle(cx - ux * gap / 2, cy - uy * gap / 2, ARC_R))
    return diff(path, cut)


def _walk(pts, i, step, dist):
    """沿輪廓點從 i 往 step 方向走，回傳第一個距離 ≥ dist 的點。"""
    n = len(pts)
    x0, y0 = pts[i]
    j = i
    for _ in range(n):
        j = (j + step) % n
        if math.hypot(pts[j][0] - x0, pts[j][1] - y0) >= dist:
            return pts[j]
    return pts[j]


def tail_needle(path, tip, length=70, back=28, probe=90):
    """在筆尖 tip 沿筆畫中線方向延長出細針；針底貼在輪廓上，與筆畫無縫接合。"""
    best = None
    for c in path.contours:
        pts = list(c.points)
        for i, q in enumerate(pts):
            dd = math.hypot(q[0] - tip[0], q[1] - tip[1])
            if best is None or dd < best[0]:
                best = (dd, pts, i)
    _, pts, i = best
    tx, ty = pts[i]
    a1, a2 = _walk(pts, i, 1, probe), _walk(pts, i, -1, probe)
    mx, my = (a1[0] + a2[0]) / 2, (a1[1] + a2[1]) / 2
    ux, uy = tx - mx, ty - my
    L = math.hypot(ux, uy)
    ux, uy = ux / L, uy / L
    b1, b2 = _walk(pts, i, 1, back), _walk(pts, i, -1, back)
    return needle((tx + ux * length, ty + uy * length), b1, b2)


# 收尾針刺：筆尖位置（組合後字標座標）
# 試樣結論：Noto 黑體的撇捺是鈍頭筆鋒，硬接細針像外加零件，先關閉，只留日蝕弧。
TAILS = [
    # (121, -105),   # 蝕：左撇
    # (1958, -83),   # 脈：捺筆收尾
]


def lowest_point(path, x_from, x_to):
    best = None
    for contour in path.contours:
        for (x, y) in contour.points:
            if x_from <= x <= x_to and (best is None or y < best[1]):
                best = (x, y)
    return best


def build(src, out, gap=ARC_GAP):
    shi, mai = load(src)
    shi = eclipse_arc(shi, gap)
    mai = eclipse_arc(mai, gap)
    mark = union(shi, mai)
    for tip in TAILS:
        mark = union(mark, tail_needle(mark, tip))

    x0, y0, x1, y1 = mark.bounds
    pad = 12
    vb = (x0 - pad, -(y1 + pad), (x1 - x0) + pad * 2, (y1 - y0) + pad * 2)
    pen = SVGPathPen(None, ntos=lambda v: ("%.1f" % v).rstrip("0").rstrip("."))
    mark.draw(pen)
    d = pen.getCommands()
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s" role="img" aria-label="蝕脈">\n'
        '  <title>蝕脈</title>\n'
        '  <path transform="scale(1,-1)" fill="currentColor" d="%s"/>\n'
        '</svg>\n' % (" ".join("%.0f" % v for v in vb), d)
    )
    Path(out).write_text(svg, encoding="utf-8")
    print("wrote", out, "bytes", len(svg), "viewBox", vb)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--gap", type=float, default=ARC_GAP,
                    help="日蝕弧最寬處縫寬；小尺寸版（≤32px 用）建議 130")
    a = ap.parse_args()
    build(a.src, a.out, a.gap)
