#!/usr/bin/env python3
# 把生成的海報圖去背，留下真實的撕邊，輸出帶透明的 webp。
# 用法：python3 tools/poster-cut.py <來源圖> <輸出.webp> [--crop x0,y0,x1,y1] [--height 960]
# 背景是四周連通、接近單一顏色的區域（白底或黑底）；紙的中間就算有相近顏色也不會被挖掉。
import argparse
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('out')
ap.add_argument('--crop'); ap.add_argument('--height', type=int, default=960); ap.add_argument('--tol', type=float, default=46); ap.add_argument('--erode', type=int, default=2)
a = ap.parse_args()
im = Image.open(a.src)
if im.mode in ('RGBA', 'LA', 'P'):  # 已去背但邊緣不乾淨的圖：鋪回白底再判斷一次，半透明的殘邊才會一起被去掉
    im = im.convert('RGBA'); white = Image.new('RGBA', im.size, (255, 255, 255, 255)); white.alpha_composite(im); im = white
im = im.convert('RGB')
if a.crop: im = im.crop(tuple(int(v) for v in a.crop.split(',')))
rgb = np.asarray(im, dtype=np.float32)
H, W, _ = rgb.shape
edge = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
bg = np.median(edge, axis=0)
near = np.linalg.norm(rgb - bg, axis=2) < a.tol
labels, _ = ndimage.label(near)
keep = set(np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))) - {0}
mask = ~np.isin(labels, list(keep))
# 只留最大的一塊（海報），去掉零星雜點；紙內部不留洞
l2, n = ndimage.label(mask)
if n > 1:
    sizes = ndimage.sum(mask, l2, range(1, n + 1))
    mask = l2 == (1 + int(np.argmax(sizes)))
mask = ndimage.binary_fill_holes(mask)
mask = ndimage.binary_erosion(mask, iterations=a.erode)  # 吃掉背景色的邊
alpha = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8))
ys, xs = np.where(mask)
box = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
out = im.convert('RGBA'); out.putalpha(alpha); out = out.crop(box)
k = a.height / out.height
if k < 1: out = out.resize((round(out.width * k), a.height), Image.LANCZOS)
out.save(a.out, 'WEBP', quality=86, alpha_quality=90, method=6)
print(a.out, out.size, 'bg', bg.round().tolist(), 'aspect', round(out.width / out.height, 3))
