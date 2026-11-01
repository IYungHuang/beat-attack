# W19 Retina／120Hz 掉幀修正 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 120Hz、2 倍像素密度的螢幕（製作人的 M1 Pro MacBook Pro）上，對局中不再每秒頓好幾下，開局與第一次施法不再凍住。

**Architecture:** 先建立能量到問題的效能量測（2 倍密度、解除幀率上限量顯示卡吞吐量；60Hz 量單幀卡頓），再依成因逐項修：對局中 3D 背景改用較低解析度畫（選單維持原畫質）、一次性卡頓改成開局前預熱、發牌路徑的強制排版、百合結束的卡頓。另加 `?perf=1` 的幀時間顯示，讓製作人在真的 120Hz Chrome 上驗收。規則不動。

**Tech Stack:** three（`src/bg3d.js`、`src/bgWhite.js`）、`src/hexPhysics.js`、Playwright（`--disable-frame-rate-limit --disable-gpu-vsync`、Chrome trace）、node:test。

**Spec:** 本 session 2026-11-01 的成因調查（製作人實機數據＋追蹤）：

- 製作人實機（Chrome、120Hz、DPR 2、1512×758）：躁動無場景 60 秒 6273 幀，298 幀 > 16.7 ms，開局 117 ms；靜謐 158／5666 幀，大卡頓 75～125 ms，其中百合結束那刻 83 ms。
- 顯示卡吞吐量（解除上限，DPR 2，1512×758，每秒最多幾幀）：躁動 174～212、靜謐 249；**拿掉 3D 背景**躁動 509、靜謐 622；背景改低畫質躁動 248、靜謐 327；拿掉物理特效畫布 197；拿掉牌桌 205。
- 追蹤到的一次性卡頓：`hexPhysics.js loop` 單幀 34.8 ms、NOVA 第一次施法後 600 ms 停頓、`scheduler` 內強制排版 9.6 ms、MajorGC 10 ms。

## Global Constraints

- 規則、引擎不動；`match-golden`、`music-golden` 逐位元相同。
- 選單／首頁的背景畫質不變（製作人看重主選單的視覺）；只改**對局中**（`body.in-game`）。
- 畫質變化要給製作人看過截圖才算定案：每個改畫面的任務都產出「改前／改後」同位置截圖（DPR 2），放進 PR 說明。
- 數值門檻全部【推測】：顯示卡吞吐量目標「對局中 ≥ 300 fps」（120Hz 預算 8.3 ms，約留 2.5 倍餘裕）；60Hz 下單幀 ≤ 50 ms（含開局、第一次施法、第一次拍碎、百合結束）。
- 量測一律 `BA_GPU=1`、DPR 2、1512×758、對局進行中；軟體繪圖下只跑邏輯斷言。
- 減少動態、低畫質設定照舊生效（低畫質可以更低，不可以更高）。
- 文件繁體中文；push／PR 等製作人說。

## Review Focus

1. **主題切換與選單／對局切換**：進出對局時背景解析度要切對（進對局降、回選單恢復），快速連續切換不會殘留錯的大小；測試進局→回選單→再進局三次後 canvas 尺寸正確。
2. **視窗縮放、外接螢幕換 DPR**：`resize` 時依目前狀態重算解析度；測試對局中 `setViewportSize` 後背景 canvas 寬 = CSS 寬 × 對局倍率。
3. **主題轉場截圖**（`snapshot()`／`readbackFrame`）：降解析度後轉場畫面不能錯位或模糊得明顯；`theme-white`、主題轉場相關既有測試要過。
4. **本地雙人**（已用 `setQuality('low')`／`setCalm`）：對局倍率與雙人的低畫質取較低者，不可反而變高。
5. **預熱造成的開機變慢**：預熱放在開局倒數（不在頁面載入時），不得讓首頁可互動時間變長超過 200 ms【推測】。

---

### Task 1：效能量測工具

**Files:** Create `tests/browser/perf-retina.mjs`、`tools/perf-trace.mjs`

**Interfaces:**
- `perf-retina.mjs` 段落（`BA_ONLY` 可選）：
  - `throughput`：每個主題各開一局（`?scene=off`），對局中解除幀率上限量 8 秒，印出 fps；斷言 ≥ 300（`BA_GPU=1` 才斷言）。
  - `hitches`：60Hz、DPR 2，模擬玩家拍牌 30 秒，含 NOVA 施法（`castChance` 提高）；記錄每幀間隔，斷言開局後最大幀 ≤ 50 ms、> 25 ms 的幀 ≤ 1%。
  - `bgScale`：對局中背景 canvas 寬度 ＝ CSS 寬 × 對局倍率；回選單恢復。
- `tools/perf-trace.mjs <theme> [秒數]`：錄 Chrome trace，印出主執行緒、GPU 執行緒各工作的總耗時，以及 > 8 ms 的單一工作與其中的函式（本 session 的分析腳本整理成工具）。

- [ ] Step 1：寫工具與測試；`BA_GPU=1 node tests/browser/perf-retina.mjs` → `throughput`、`hitches` FAIL（記下基準數字），`bgScale` FAIL（尚未實作）。
- [ ] Step 2：commit `test(w19): Retina／120Hz 效能量測（Task 1）`，基準數字寫進 commit 訊息。

### Task 2：對局中背景改用較低解析度

**Files:** Modify `src/bg3d.js`（`setQuality`、`resize`、`syncVisibility` 進出對局處）、`src/bgWhite.js`（`applyQuality` `:939-943`）、`index.html`（設定說明文字若需要）

**Interfaces:**
- 兩個背景都新增 `inGameScale`：對局中 pixel ratio = `min(devicePixelRatio, 1)`（低畫質或本地雙人取更低者 0.75【推測】）；選單維持現行（高 2、低 1.5／1）。進出對局（`in-game` class 變化）時切換並 `setSize`。
- 背景 canvas 的 CSS 大小不變（瀏覽器負責放大）。

- [ ] Step 1：`bgScale` 段落（Task 1 已寫）→ FAIL。
- [ ] Step 2：實作。
- [ ] Step 3：`bgScale` PASS；`throughput` 重量並記錄（未達 300 不在此任務硬修，進 Task 3 判斷）；Review Focus 1～4 的斷言加在 `bgScale`。
- [ ] Step 4：截圖：三個主題對局中同一時刻，改前／改後（DPR 2），存 `test-screenshots/w19/`（未追蹤），PR 附上。
- [ ] Step 5：`theme-white`、`smoke`、`two-player`、`match-golden` 通過。
- [ ] Step 6：commit `perf(w19): 對局中 3D 背景改用 1 倍解析度（Task 2）`

### Task 3：（視 Task 2 結果）降低躁動背景的重複繪製

只在 Task 2 後躁動 `throughput` 仍 < 300 時做；否則在 ledger 記「不需要」並跳過。

**Files:** Modify `src/bg3d.js`（對局中才生效：雨 `rainCount` 700、半透明層 `layerMeshes`、霧）

- [ ] Step 1：用 `tools/perf-trace.mjs` 與逐項隱藏（雨、各層、霧）量出各自的吞吐量貢獻，記入 guidance。
- [ ] Step 2：只對對局中生效：先減貢獻最大的一項（例如雨量減半、遠層合併），每改一項重量一次，達標即停。
- [ ] Step 3：改前／改後截圖給製作人；**畫面差異大的改動標【待製作人】，PR 不合併直到製作人看過**。
- [ ] Step 4：commit `perf(w19): 對局中減少躁動背景的重複繪製（Task 3）`

### Task 4：一次性卡頓改為開局前預熱

**Files:** Modify `src/hexPhysics.js`（新增 `prewarm()`：離屏跑一次最大量的碎片模擬與繪製，結束清空）、`index.html`（施法特效首次使用的資源／字型／canvas 在開局倒數時預熱；`startSong` 倒數期間呼叫各 `prewarm`）

- [ ] Step 1：`hitches` 段落加入「第一次 NOVA 施法」「第一次拍碎」「開局後 3 秒」的最大幀斷言（≤ 50 ms）→ FAIL（基準 600 ms／35 ms／117 ms）。
- [ ] Step 2：用 `tools/perf-trace.mjs` 確認每一次卡頓的函式與原因（JIT、配置、貼圖上傳、字型、著色器編譯），逐一記入 guidance；**沒有證據的不改**。
- [ ] Step 3：實作預熱（只針對 Step 2 證實的原因）。
- [ ] Step 4：PASS；首頁可互動時間量測不變慢超過 200 ms（Review Focus 5）。
- [ ] Step 5：commit `perf(w19): 開局前預熱施法與物理特效（Task 4）`

### Task 5：發牌路徑的強制排版

**Files:** Modify `index.html`（`scheduler` `:5930` → 發牌／`renderDeal` 路徑中「先寫樣式再讀版面」的地方）

- [ ] Step 1：用 `tools/perf-trace.mjs` 找出 `scheduler` 內 `Document::UpdateStyleAndLayout`（forced）的呼叫堆疊，定位讀版面的那一行。
- [ ] Step 2：在 `perf-retina.mjs` 加 `forcedLayout` 段落：錄 10 秒 trace，`scheduler` 內強制排版單次 ≤ 2 ms → FAIL。
- [ ] Step 3：把讀版面移到寫樣式之前或改用快取／下一幀讀。
- [ ] Step 4：PASS；`deal`、`deal-catchup`、`card-vfx` 通過。
- [ ] Step 5：commit `perf(w19): 移除發牌路徑的強制排版（Task 5）`

### Task 6：百合結束的卡頓

**Files:** Modify 依調查結果（候選：`index.html` `sceneLilyFx`／`updateHud` 能量條延長、`sereneGoldFlash` 的 `offsetWidth`、`src/sereneGl.js` 隱藏時的 `clear`）

- [ ] Step 1：`?scene=serene&sceneKind=lily`，用 `tools/perf-trace.mjs` 錄百合注入前後 2 秒，找出 83 ms 的來源並記入 guidance。
- [ ] Step 2：`tests/browser/scene-serene.mjs` 加段落：百合注入那一刻前後各 10 幀最大幀 ≤ 25 ms（`BA_GPU=1`）→ FAIL。
- [ ] Step 3：修（只針對 Step 1 證實的原因）。
- [ ] Step 4：PASS；`scene-serene` 全部通過。
- [ ] Step 5：commit `perf(w19): 修百合結束時的卡頓（Task 6）`

### Task 7：實機驗收用的幀時間顯示

**Files:** Modify `index.html`（網址 `?perf=1` 才啟用；右下角小面板）

**Interfaces:**
- 面板顯示：螢幕更新率估計（Hz）、最近 2 秒平均幀時間、超過 2 倍預算的幀數（累計）、最大幀；`P` 鍵複製一行 JSON（同本 session 的 PERF 格式）。不用時零成本（沒有 `?perf=1` 不建立、不掛 rAF）。

- [ ] Step 1：測試：`?perf=1` 時面板存在且數字會更新；沒有參數時不存在。
- [ ] Step 2：實作；PASS。
- [ ] Step 3：commit `feat(w19): ?perf=1 幀時間顯示（實機驗收用）（Task 7）`

### Task 8：文件

**Files:** Create `docs/construction/w19-guidance.md`（成因調查、每項量測前後數字、截圖位置、裁決）；Modify `docs/acceptance-tests.md` §C（W19：製作人用 `?perf=1` 在 120Hz 筆電上各主題玩 60 秒，超過 2 倍預算的幀 < 1%、無 > 50 ms 的幀【推測】）、`docs/handoff-construction.md`（W19 條目）、`CLAUDE.md`（瀏覽器測試段落補「效能量測請用 DPR 2；60Hz 量不到 120Hz 的問題」）。

- [ ] Step 1：寫入；commit `docs(w19): Retina／120Hz 效能調查與驗收（Task 8）`
