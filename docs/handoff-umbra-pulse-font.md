# 專屬字體設計與實作交接（`Umbra Pulse` Display Font Handoff）

> 本文件記錄遊戲定名 **`UMBRA PULSE｜蝕脈`** 後，打造遊戲專屬展示字體（`Umbra Pulse` `.woff2`）與客製「蝕脈」字標的設計脈絡、現況盤點、技術管線、待決策項目與驗收標準，供後續工作階段或接手開發者直接接續執行。
>
> 建立日期：2026-12-09 · 基準主線：`main`（`8586d6f`）
>
> **進度（2026-12-09）**：製作人拍板風格 A、範圍＝片名（對局飄字維持原樣：遊戲沒有大字判定畫面，飄字 14～26px 記號看不出來）、「蝕脈」用 SVG 字標。v0.2 已整合（分支 `feat/umbra-pulse-font-specimen`）：字體與字標內嵌在 `src/brandFont.css`（因 file:// 會擋外部字體與遮罩），Google Fonts 不再載入 Cinzel。工具與重建步驟見 `tools/font/README.md`，試樣頁 `prototypes/umbra-pulse-font-specimen.html`。

---

## 1. 背景與目標

- **緣起**：遊戲已正式定名為 **`UMBRA PULSE｜蝕脈`**（PR #238），並於 PR #240 完成 3D 浮雕徽章（`assets/art/brand/umbra-emblem.webp`）與 Cosmos 開場整合。
- **現階段痛點**：
  1. 目前英文標題暫借 Google Fonts 的 `Cinzel`（700/900），中文副標暫借 `Noto Serif TC`（700/900），雖具莊重感，但仍屬於通用字型，尚未形成《UMBRA PULSE｜蝕脈》獨一無二的字形記憶點。
  2. Google Fonts 依賴外部網路 CDN；在 Electron 桌機版離線環境或無網狀態下會退回系統預設襯線體（`Times New Roman` / `Songti TC`），導致視覺落差。
- **最終目標**：
  1. 設計並編譯一款真正屬於本遊戲、以遊戲命名的展示字體 **`Umbra Pulse`**（`assets/fonts/UmbraPulse-Display.woff2`）。
  2. 搭配一套與徽章及字體語言一致的客製「**蝕脈**」中文標題字標，全面離線內嵌進 Web 與 Electron 打包產物。

---

## 2. 現況盤點（截至 `main` `8586d6f`）

| 項目 | 目前位置與狀態 | 備註 |
| --- | --- | --- |
| Google Fonts 載入 | `index.html`（L57） | 目前同時載入 `Chakra Petch`、`Space Mono`、`Noto Sans TC`、`Cinzel`、`Noto Serif TC` |
| 品牌字標樣式 | `src/brandLogo.css` | 定義 `.brand-lockup`、`.brand-en`、`.brand-zh`、`.cosmos-brand-gate`、`.cosmos-brand-top` 與三勢力材質樣式 |
| 開場片頭 DOM | `src/cosmos.js` | 於 `#cosmos` 內建立 `.cosmos-brand-gate` 與 `.cosmos-brand-top`；自由視角 `.is-free-view` 時強制隱藏 |
| 3D 浮雕徽章 | `assets/art/brand/umbra-emblem.webp` | 黑金日蝕與脈衝波形浮雕，已於 `index.html` preload |
| Electron 靜態伺服器 | `electron/main.js`（L13） | `MIME` 表已原生支援 `.woff2: 'font/woff2'`，無須額外修改伺服器 MIME |
| 靜態打包管線 | `tools/build-pages.mjs` | 自動打包所有 `git ls-files` 追蹤的 `assets/` 檔案（新增字體後須執行 `git add`） |

### 不可觸碰紅線（嚴格遵守）
- **絕不修改核心引擎與驗證規則**：`src/engine/`、`src/config.js`、`src/judge.js`、`src/saveguard.js`、`src/replay.js`、`BA.cfgHash()`。
- **不改動既有 `localStorage` 鍵名與 `BA.*` 命名空間**：確保舊存檔與回放相容性。
- **保持 `#cosmos.is-free-view` 零文字不變量**：`tests/browser/story-bridge.mjs` 會驗證從首頁「星圖」進入自由遠景時 `#cosmos` 內無任何可見文字。

---

## 3. 字體命名與核心設計語言

- **字體家族名稱**：`Umbra Pulse`
- **輸出檔案路徑**：`assets/fonts/UmbraPulse-Display.woff2`（以及可選源檔目錄 `assets/fonts/src/`）
- **核心視覺 DNA（與 3D 浮雕徽章呼應）**：
  1. **日蝕弧切角（Eclipse Arc Cut）**：圓弧字母（`C, G, O, Q, S, U`）與內緣帶有非對稱的「月蝕缺口」或偏心日冕細線，呼應「蝕（Umbra）」。
  2. **脈衝銳角襯線（Pulse Needle Serif）**：筆畫終端與橫筆連接處融入心電圖／音訊脈衝的銳利尖角（如 `M, N, W, A, V, E, P` 的針狀出鋒），呼應「脈（Pulse）」。
  3. **雕刻高對比比例（Sculpted High Contrast）**：主幹厚實可承載三勢力的凸版／霓虹／雕鑿光影，副筆劃俐落收束，確保在 13px 小字標與 30px+ 大片頭皆清晰可辨。
- **三勢力 CSS 材質相容原則**：字體幾何本身保持純淨輪廓（不把材質寫死在字型檔內），讓現有 [brandLogo.css](file:///Users/appgongyong/beat-attack/src/brandLogo.css) 的三套主題樣式能直接套用：
  - **地球（躁動）**：暖白紙墨＋紅黑錯位凸版陰影
  - **戴森環（霓虹）**：冰青漸層金屬＋電光發光
  - **月球（靜謐）**：深鈷藍雕鑿＋香檳金分隔線

---

## 4. 中文「蝕脈」務實策略

完整中文字型包含數千至上萬字，自製全字庫成本過高。建議採用**分層混合策略**：

1. **首階段（推薦，CP 值最高）**：
   - 製作完整 **`Umbra Pulse` 英文展示字體**（`A–Z`、可選 `a–z`、`0–9`、常用標點 `｜·—：!?.+-/`）。
   - 為「**蝕脈**」二字精雕**專屬 SVG 字標元件**（或雙色／單色矢量 `<svg class="brand-zh-mark">` 與可切換純文字 `aria-label`），與 `Umbra Pulse` 共享相同的日蝕弧切角與脈衝尖刺語彙，取代通用黑體／宋體副標。
2. **進階階段（可選）**：
   - 若希望將《UMBRA PULSE｜蝕脈》字體延伸到首頁大字按鈕（如「地球線／控制室／內室帳」、「審查／壓測／翻舊單」）與結果頁大標題（`PERFECT / GREAT / CLEAR`），可用 `fontTools` 產出包含這批**約 30–50 個關鍵漢字＋全英數字**的子集字體。

---

## 5. 建議實作管線（三階段）

### Phase 1：英文展示字體 `UmbraPulse-Display.woff2` 建置
1. **字形母稿設計（1000 UPM / 座標網格統一）**：
   - 於 `tools/font/glyphs/`（或以 SVG 路徑定義檔）為 `A–Z`、`0–9`、常用標點建立 1000 UPM 閉合路徑（順時針外輪廓、逆時針內孔，確保無自交）。
2. **自動化編譯腳本（`tools/build-font.mjs` 或 `tools/build-font.py`）**：
   - 使用 Python `fontTools`（`fontTools.fontBuilder` + `svgPathPen` + `brotli` 壓縮）將 SVG 母稿編譯為 `assets/fonts/UmbraPulse-Display.woff2`（並同步寫入正確 `name` 表：Family `Umbra Pulse`、Copyright、Version）。
   - 配置基礎 **Kerning（字距微調）表**（特別是 `UM`, `MB`, `RA`, `PU`, `UL`, `SE`, `VA`, `AV`, `AT`, `TA` 等高頻配對）。
3. **字體檢視與校對頁**：
   - 建立 `prototypes/umbra-pulse-font-specimen.html`，並列展示大小字級（12px / 18px / 32px / 64px）、三勢力配色效果與字距測試句（`UMBRA PULSE`, `SYNCHRONIZE`, `0123456789`），供製作人直接審閱微調。

### Phase 2：客製「蝕脈」字標設計
1. 依 `Umbra Pulse` 同一套筆畫粗細與尖刺角度，繪製「蝕脈」專屬 SVG 字標（保留高對比明暗與可套色 `currentColor` / 漸層能力）。
2. 確認在首頁左上角（小尺寸）與 Cosmos 奇點待機畫面（大尺寸）皆不糊邊、比例協調。

### Phase 3：遊戲整合與完全離線化
1. 在 `src/brandLogo.css` 加入 `@font-face` 宣告：
   ```css
   @font-face {
     font-family: "Umbra Pulse";
     src: url("../assets/fonts/UmbraPulse-Display.woff2") format("woff2");
     font-weight: 400 900;
     font-style: normal;
     font-display: swap;
   }
   ```
2. 在 `index.html` 加入 `<link rel="preload" href="assets/fonts/UmbraPulse-Display.woff2" as="font" type="font/woff2" crossorigin>`，並在 `src/brandLogo.css` 將 `.brand-en`、`.cbg-en`、`.cbt-en` 的 `font-family` 設為 `"Umbra Pulse", "Cinzel", Georgia, serif`。
3. 視決策範圍，決定是否保留或移除 Google Fonts 的 `Cinzel` 外部請求，並執行 `git add assets/fonts/UmbraPulse-Display.woff2` 讓 `npm run build:pages` 與 `npm run dist:electron` 自動封裝。

---

## 6. 待製作人拍板項目（下次討論可直接選）

| # | 決策項目 | 選項 | 建議 |
| --- | --- | --- | --- |
| 1 | **風格取向** | **A. 銳利日蝕襯線**（典雅科幻，承襲現有方向，加日蝕缺口與脈衝針刺）<br>**B. 幾何未來軌道體**（無襯線寬扁、像星圖與戴森環儀表）<br>**C. 蝕刻裂紋粗黑體**（厚重地下印刷感、強衝擊力） | **A（銳利日蝕襯線）**：最能同時融合地球／戴森環／月球三種截然不同的美術風格 |
| 2 | **適用範圍** | **範圍 1**：僅片名 `UMBRA PULSE`（含首頁、開場片頭、浮水印）<br>**範圍 2**：片名 ＋ 對局大字（`PERFECT / GREAT / CLEAR`、標題大字）<br>**範圍 3**：全英文展示標題 ＋ 數字計分 | 先做 **範圍 1 + 2**（全大寫 `A–Z`＋數字 `0–9`＋標點） |
| 3 | **「蝕脈」處理** | **方案 1**：英文自製字體 ＋ 「蝕脈」精雕獨立 SVG 字標<br>**方案 2**：連同高頻中文字（約 40 字）一起收進 `.woff2` 子集 | **方案 1**：視覺完成度最高、設計自由度最大，日後再視需求擴充子集 |

---

## 7. 驗收標準

1. **離線載入驗證**：在斷網／阻擋 `fonts.googleapis.com` 下開啟 `http://localhost:8081` 與 Electron `UMBRA PULSE.app`，`document.fonts.check('16px "Umbra Pulse"')` 回傳 `true`，開場片頭與首頁字標不再退回系統字體。
2. **三主題視覺檢查**：地球（躁動）、戴森環（霓虹）、月球（靜謐）三種主題下的 `.title-brand` 與 `.cosmos-brand-gate` / `.cosmos-brand-top` 無裁切、無重疊、字距平衡。
3. **既有測試零迴歸**：
   - `npm test` 全數通過。
   - `PW_CHROMIUM="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"` 執行 `tests/browser/story-bridge.mjs`（含 `is-free-view` 零文字檢查）、`earth-wall.mjs`、`cosmos.mjs` 全數通過。
4. **Electron 打包確認**：`npm run dist:electron` 產物內包含 `Contents/Resources/pages/assets/fonts/UmbraPulse-Display.woff2` 且正常顯示。
