# 字體工具（Umbra Pulse）

產出兩樣東西：

| 產物 | 腳本 | 底稿 |
| --- | --- | --- |
| `assets/fonts/UmbraPulse-Display.woff2`（英文展示字體） | `build_umbra_pulse.py` | Cinzel（OFL），wght 900 |
| `assets/art/brand/umbra-zh-mark.svg`（「蝕脈」字標，64px 以上）＋ `umbra-zh-mark-sm.svg`（小尺寸版，約 26～44px，`--gap 130`） | `build_zh_mark.py` | Noto Serif TC（OFL），wght 900 |

底稿字型不進版控，要重建時從 Google 官方字型庫下載：

- `https://github.com/google/fonts/raw/main/ofl/cinzel/Cinzel%5Bwght%5D.ttf`（約 125 KB）
- `https://github.com/google/fonts/raw/main/ofl/notoseriftc/NotoSerifTC%5Bwght%5D.ttf`（約 17 MB）

```bash
python3 -m venv .venv-font
.venv-font/bin/pip install fonttools brotli skia-pathops
.venv-font/bin/python -I tools/font/build_umbra_pulse.py --src <Cinzel[wght].ttf> --out assets/fonts/UmbraPulse-Display.woff2
.venv-font/bin/python -I tools/font/build_zh_mark.py --src <NotoSerifTC[wght].ttf> --out assets/art/brand/umbra-zh-mark.svg
.venv-font/bin/python -I tools/font/build_zh_mark.py --src <NotoSerifTC[wght].ttf> --out assets/art/brand/umbra-zh-mark-sm.svg --gap 130
```

改完字體或字標後，要再產生遊戲用的內嵌 CSS（`src/brandFont.css`，file://、網頁、Electron 都能離線載入）：

```bash
python3 tools/font/embed_brand_css.py
```

試樣頁：`npm run dev` 後開 `http://localhost:8000/prototypes/umbra-pulse-font-specimen.html`。

## 品牌記號在哪裡調

- `build_umbra_pulse.py` 的 `MODS`：每個字母套哪種記號、位置與大小；`GAP` 是日蝕弧縫最寬處的寬度。
- `build_zh_mark.py` 的 `ARC_*`：橫跨兩字的日蝕弧；`TAILS` 是撇捺收尾的針刺（試過，預設關閉）。

## 授權

兩個底稿都是 SIL OFL 1.1，且沒有保留字型名稱，因此可改名為 Umbra Pulse。衍生字體仍是 OFL：可內嵌在遊戲（含商業販售），字體檔須附 `assets/fonts/OFL.txt`，不得單獨販售字體。
