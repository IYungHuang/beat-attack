#!/usr/bin/env python3
"""W13a：產生寵物演出用的 3 張 256×256 灰階遮罩，base64 內嵌到 src/petFxTex.js（file:// 可用、不另外載檔）。
crack＝光束落點的放射裂紋（流明解除）、soft＝柔光點（粒子／光束端點）、ink＝墨點（白主題粒子，不靠加法混合也看得清）。
固定亂數種子 → 每次輸出相同；每張必須 <= 20 KB。用法：python3 tools/pet-fx-tex.py"""
import base64, io, math, random
from PIL import Image, ImageDraw, ImageFilter

N = 256
rng = random.Random(1307)

def png(img):
    b = io.BytesIO()
    img.save(b, 'PNG', optimize=True)
    return b.getvalue()

def soft():
    im = Image.new('L', (N, N), 0)
    px = im.load()
    for y in range(N):
        for x in range(N):
            d = math.hypot(x - N / 2 + 0.5, y - N / 2 + 0.5) / (N / 2)
            v = max(0.0, 1 - d)
            px[x, y] = int(255 * (v ** 2.2))
    return im

def crack():
    im = Image.new('L', (N, N), 0)
    dr = ImageDraw.Draw(im)
    c = N / 2
    for i in range(9):
        a = i / 9 * math.tau + rng.uniform(-0.25, 0.25)
        x, y, w = c, c, 7
        for s in range(7):
            a += rng.uniform(-0.45, 0.45)
            l = rng.uniform(12, 20)
            nx, ny = x + math.cos(a) * l, y + math.sin(a) * l
            dr.line([(x, y), (nx, ny)], fill=255, width=max(1, int(w)))
            if rng.random() < 0.35:  # 分岔
                b = a + rng.choice([-1, 1]) * rng.uniform(0.6, 1.1)
                dr.line([(nx, ny), (nx + math.cos(b) * l * 0.7, ny + math.sin(b) * l * 0.7)], fill=200, width=max(1, int(w * 0.6)))
            x, y, w = nx, ny, w * 0.78
    im = im.filter(ImageFilter.GaussianBlur(0.8))
    # 中心亮、外圍淡
    m = soft().point(lambda v: min(255, int(v * 1.6) + 40))
    return Image.composite(im, Image.new('L', (N, N), 0), m)

def ink():
    im = Image.new('L', (N, N), 0)
    dr = ImageDraw.Draw(im)
    c = N / 2
    pts = []
    for i in range(28):
        a = i / 28 * math.tau
        r = 70 + rng.uniform(-14, 14)
        pts.append((c + math.cos(a) * r, c + math.sin(a) * r))
    dr.polygon(pts, fill=255)
    for i in range(7):  # 濺點
        a = rng.uniform(0, math.tau); r = rng.uniform(88, 112); s = rng.uniform(4, 10)
        dr.ellipse([c + math.cos(a) * r - s, c + math.sin(a) * r - s, c + math.cos(a) * r + s, c + math.sin(a) * r + s], fill=255)
    return im.filter(ImageFilter.GaussianBlur(2.2))

out = {}
for name, fn in (('crack', crack), ('soft', soft), ('ink', ink)):
    data = png(fn())
    assert len(data) <= 20 * 1024, (name, len(data))
    out[name] = data
    print(name, len(data), 'bytes')

js = ['// 由 tools/pet-fx-tex.py 產生，請勿手改。W13a 寵物演出的灰階遮罩（256×256 PNG，各 <= 20 KB）。',
      '(function (root) {', "  'use strict';", '  var BA = root.BA = root.BA || {};', '  BA.PET_FX_TEX = {']
for k, v in out.items():
    js.append("    %s: 'data:image/png;base64,%s'," % (k, base64.b64encode(v).decode()))
js += ['  };', "})(typeof window !== 'undefined' ? window : globalThis);", '']
open('src/petFxTex.js', 'w').write('\n'.join(js))
