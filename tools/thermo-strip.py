# W23：把 tools/thermo-shatter.py 算出的逐格 PNG 拼成遊戲用的橫條 assets/art/thermo-<效果>-<主題>.png。
# 每格縮成 256×597（＝靜止溫度計圖框 64 px 寬的 4 倍；遊戲依實際大小縮放），12 格左到右。
# 有 pngquant 時自動壓縮。
# 用法：python3 tools/thermo-strip.py <逐格目錄> [輸出目錄＝assets/art]
import glob, os, shutil, subprocess, sys
from PIL import Image

src = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '..', 'assets', 'art')
FW, FH = 256, 597
for eff in ('shatter', 'snap'):
    for th in ('dystopia', 'neon', 'white'):
        fs = sorted(glob.glob(f'{src}/{eff}-{th}-*.png'))
        if not fs: continue
        strip = Image.new('RGBA', (FW * len(fs), FH), (0, 0, 0, 0))
        for i, f in enumerate(fs):
            strip.alpha_composite(Image.open(f).convert('RGBA').resize((FW, FH), Image.LANCZOS), (i * FW, 0))
        p = os.path.join(out, f'thermo-{eff}-{th}.png')
        strip.save(p, optimize=True)
        if shutil.which('pngquant'):  # 有 pngquant 就壓成 256 色（約 1/3 大小，肉眼看不出差別）
            subprocess.run(['pngquant', '--quality=70-90', '--speed', '1', '--force', '--output', p, p], check=True)
        print(p, len(fs), 'frames', os.path.getsize(p) // 1024, 'KB')
