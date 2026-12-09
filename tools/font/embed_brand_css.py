#!/usr/bin/env python3
"""把 Umbra Pulse 字體與「蝕脈」小尺寸字標內嵌成 src/brandFont.css（data URI）。

為什麼內嵌：遊戲也會用 file:// 開（瀏覽器測試、本機直接開），
Chrome 在 file:// 下會擋掉 @font-face 與 CSS mask 的外部檔案（CORS）。
內嵌後 file://、網頁版、Electron 都一樣可用，也不需要 preload。

改了字體或字標後重跑：
  python3 tools/font/embed_brand_css.py
只用標準函式庫。
"""
import base64
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FONT = ROOT / "assets/fonts/UmbraPulse-Display.woff2"
MARK = ROOT / "assets/art/brand/umbra-zh-mark-sm.svg"
OUT = ROOT / "src/brandFont.css"


def svg_data_uri(svg: str) -> str:
    svg = " ".join(svg.split())  # 壓成一行
    return "data:image/svg+xml," + urllib.parse.quote(svg, safe=" =:/,.-_#'()")


def main():
    font_b64 = base64.b64encode(FONT.read_bytes()).decode("ascii")
    mark_uri = svg_data_uri(MARK.read_text(encoding="utf-8"))
    css = f"""/* 自動產生：tools/font/embed_brand_css.py —— 不要手改。
   來源：assets/fonts/UmbraPulse-Display.woff2、assets/art/brand/umbra-zh-mark-sm.svg
   授權：assets/fonts/OFL.txt、assets/art/brand/umbra-zh-mark-OFL.txt（SIL OFL 1.1） */

/* 片名專屬展示字體（Cinzel 衍生，加日蝕弧縫／心電圖尖波／針狀出鋒） */
@font-face {{
  font-family: "Umbra Pulse";
  src: url("data:font/woff2;base64,{font_b64}") format("woff2");
  font-weight: 400 900;
  font-style: normal;
  font-display: block;
}}

/* 「蝕脈」向量字標（小尺寸版，約 26～44px）：遮罩吃 currentColor */
.brand-zh-mark {{
  -webkit-mask: url("{mark_uri}") center / contain no-repeat;
  mask: url("{mark_uri}") center / contain no-repeat;
}}
"""
    OUT.write_text(css, encoding="utf-8")
    print("wrote", OUT.relative_to(ROOT), len(css), "bytes")


if __name__ == "__main__":
    main()
