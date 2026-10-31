# W18c-3 靜謐賜福減法 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 讓玩家不靠文字一眼看懂賜福（哪張、該拍、拍了有好處），同時消除掉幀並拿掉音效。

**Architecture:** 賜牌改成純 CSS／DOM：預告軌頂牌下方的金色呼吸光條 → 降臨後整張金色、略大、每拍擴散光圈的牌 → 拍中時少量 DOM 金點飛進能量條、能量條閃金。WebGL 疊層 `src/sereneGl.js` 只留百合點雲（砍掉暗場、光柱、光塵、星芒、匯聚、光環、光陣、殘影），百合注入時點雲轉金色，抵達時共用同一個能量條閃金。疊層在開局時預先編譯 shader，避免首次出現卡頓。規則不動。

**Tech Stack:** CSS animation（以 `--beat-sec` 對拍）、DOM、three（只剩百合 Points）、Playwright、node:test。

**Spec:** `docs/design/w18c-serene-blessing-design.md` 附錄二（2026-10-31）

## Global Constraints

- 不用任何說明文字（不加標籤、不改場景列文字傳達玩法）。
- 規則不動；`match-golden`、`music-golden` 逐位元相同；不改 `cfgHash`。
- 賜福與百合的音效全部拿掉（`blessHum`、`blessChime`、`blessTake`、`blessFizzle`、`lilyGrow`、`lilyShatter`、`lilyPour` 不再被呼叫；`sereneVerb`、`sereneGridT` 刪除）。
- 新手加強提示：不做。
- 砍掉：全畫面暗場、光柱、光塵、星芒、匯聚粒子、軌道外框（`.track.bless-aim .face` outline）、人形轉頭（`bgWhite.bless`、`eyeScreen` 呼叫）、百合光環／光陣／白閃／殘影。
- 三種牌以顏色、動態、大小同時區分：一般目標（現有樣式）、陷阱（現有紅）、賜福（金色填色、每拍擴散光圈、`.face` 放大 1.06）。
- 效能：在**靜謐主題**下量；演出期間平均 ≤ 17.5 ms、> 25 ms 的幀 ≤ 2%、**任一幀 ≤ 50 ms（含百合第一拍）**。百合點數 8000、疊層 DPR 上限 1.0。
- 減少動態：沒有呼吸、光圈擴散、金點飛行；牌照樣變金色、能量條照樣閃一次（不動畫，只換色 0.3 秒）。
- 數值全部【推測】。push／PR 等製作人說。

## Review Focus

1. **被賜福的牌被蓋過**：舊牌變成 `.prev`，金色要在半拍內褪成灰，不能留著金光蓋在新頂牌底下；測試蓋牌後 `.prev.blessed` 的 computed `filter` 含 `grayscale`。
2. **拍中被賜福的牌又是陷阱／被禁**：不可能（引擎保證），但金點飛行只在 `slapped` 且 `blessed` 時觸發；測試拍一般牌不產生金點。
3. **連拍兩張賜福牌（雙方各一或 NOVA 側）**：金點 DOM 元素要在動畫結束後移除；測試 1 秒後 `.gold-dot` 數量為 0。
4. **百合第一拍卡頓**：開局時已預先編譯；測試在靜謐主題下百合開始後前 10 幀最大幀時間 ≤ 50 ms（BA_GPU=1）。
5. **主題切換**：非靜謐主題同樣金色牌與金點；測試 `?scene=serene` 在預設主題下拍中也出金點。

---

### Task 1：拿掉賜福與百合音效

**Files:** Modify `index.html`（`sfx` 中 bless*/lily* 分支、呼叫點 `:4683`、`serenePreview`、`sceneBlessFx`、`sceneLilyFx`、`sereneLilyFrame`、lily sweep；刪 `sereneVerb`、`sereneGridT`）；Test `tests/browser/scene-serene.mjs`

- [ ] Step 1：改測試：所有 `sfxLog(...).includes('bless…'|'lily…')` 的斷言改成「不包含」；刪 `sfxBeat` 段落。新增斷言：賜牌預告→降臨→拍中、百合開演→注入整段，`window.__sfx` 不含任何 `bless`／`lily` 開頭的類型。
- [ ] Step 2：`BA_ONLY=card,lily node tests/browser/scene-serene.mjs` → FAIL（仍有 blessHum）。
- [ ] Step 3：刪除呼叫點與 `sfx` 分支、`sereneVerb`、`sereneGridT`。
- [ ] Step 4：PASS；`node tests/browser/music-golden.mjs` 相同。
- [ ] Step 5：commit `feat(w18c3): 拿掉賜福與百合音效（Task 1）`

### Task 2：賜牌改成金色的牌（CSS），砍掉全畫面演出

**Files:** Modify `index.html`（CSS `:425-434` 一帶；`serenePreview`、`sereneAimFrame`、`sereneAimClear`、`sceneBlessFx`、`sereneRetarget`、`sereneAimPts`；`cardEl` 的 blessmark）、`src/sereneGl.js`（刪 veil／beam／dust／star／conv 與 `aim`／`land`／`fizzle`／`retarget` cue）、`src/bgWhite.js`（刪 `eyeScreen`；`bless()` 保留但不再被呼叫——或一併刪，見 Step 3）；Test `tests/browser/scene-serene.mjs`（`card`、`fizzle`、`white` 改寫）

**Interfaces:**
- Produces（CSS）：
  - 預告：`.track.bless-aim .pile::after`——頂牌下緣一條金色光條（寬約牌寬 80%、高 6px、模糊光暈），`animation: blessBreath var(--beat-sec) ease-in-out infinite`，亮度乘 `calc(.35 + .65 * var(--bless-k))`；`animation-delay` 由 `serenePreview` 設為讓峰值落在拍上（`--bless-phase`）。
  - 賜福牌：`.card.blessed:not(.slapped) .face`——金色填色漸層（`#fff1c4`→`#e6b44a`）、金框、`transform: scale(1.06)`；`::after` 光圈 `animation: blessRing var(--beat-sec) ease-out infinite`（scale 1→1.25、opacity .7→0）。
  - `✦` 改成 `.blessmark` 置中淡浮水印（約牌高 55%、opacity .18），不再在角落。
  - 被蓋過：`.card.prev.blessed .face { filter: grayscale(1) brightness(.8); transition: filter calc(var(--beat-sec) / 2); }`，光圈停止。
  - 刪 `.track.bless-aim .face` outline／box-shadow、`.bless-land` 保留但時長 1 拍（`--beat-sec`）。
- `sereneAimFrame` 只寫 `--bless-k`（不讀版面、不呼叫 sereneGl、不呼叫 bgWhite）。

- [ ] Step 1：改 `card` 測試：預告中 `getComputedStyle(pile, '::after').animationName === 'blessBreath'`；不再建立 WebGL（`sereneGl === null` 或 `_stats().visible === false`）；降臨後頂牌 `.face` computed `transform` 含 scale 1.06、`::after` 的 `animationName === 'blessRing'`、`.blessmark` 置中（left 50%）。新增 `cover`：降臨後 `renderDeal` 蓋一張新牌，`.card.prev.blessed .face` computed `filter` 含 `grayscale`。`fizzle`：刪 GL 斷言。`white`：改成「靜謐主題下賜牌預告人形不停住」（`bgWhite._stats().phase` 照常前進，或直接刪除此段——見 Step 3 裁決）。
- [ ] Step 2：`BA_ONLY=card,cardReduced,fizzle,cover node tests/browser/scene-serene.mjs` → FAIL。
- [ ] Step 3：實作 CSS 與 JS；刪 sereneGl 中賜牌相關層與 cue。人形轉頭：刪 `bgWhite.bless` 呼叫；`bgWhite.js` 中 `bless()`、`blessT`、`eyeScreen` 一併刪除（沒有其他呼叫者），`white` 測試段落刪除。
- [ ] Step 4：PASS；`BA_GPU=1 node tests/browser/scene-serene.mjs`（只看 card 系列）＋截圖 `serene-card-preview.png`、`serene-card-blessed.png`（靜謐主題＋預設主題各一）。
- [ ] Step 5：commit `feat(w18c3): 賜牌改成金色的牌，砍掉全畫面演出（Task 2）`

### Task 3：拍中金光飛進能量條

**Files:** Modify `index.html`（新增 `sereneGoldFlow(fromRect, n)`；`slapped` 事件 `:4680-4684`；CSS `.gold-dot`、`.energy.en-gold`）；Test `tests/browser/scene-serene.mjs`（`card` 擴充、新增 `goldNormal`）

**Interfaces:**
- Produces: `sereneGoldFlow(fromRect: DOMRect, n = 10)`——在 `#viewport` 內產生 n 個 `.gold-dot`（8px 金色圓點、柔光），各自沿二次貝茲弧線（控制點在中點上方 0.25×距離）以 Web Animations API 飛到能量條 `.ebar` 中心，時長 0.45 秒、依序錯開 ≤ 0.1 秒，結束移除元素；最後一顆抵達時給 `.energy` 加 `.en-gold` 0.35 秒（金色光暈）。減少動態：不產生金點，只加 `.en-gold`。
- 賜牌拍中：`slapped` 且頂牌 `.blessed` → `sereneGoldFlow(t.topEl.getBoundingClientRect(), 10)`。
- 取代現有 `.en-pulse`（百合也改用 `.en-gold`，Task 4）。

- [ ] Step 1：`card` 測試：拍中被賜福牌後 0.1 秒內 `.gold-dot` 數量 = 10；0.8 秒後 = 0 且 `.energy.en-gold` 曾出現（MutationObserver 記錄）。`goldNormal`：拍一般目標牌 `.gold-dot` 數量 = 0。`cardReduced`：拍中 `.gold-dot` = 0、`.en-gold` 出現。
- [ ] Step 2：跑 → FAIL。
- [ ] Step 3：實作。
- [ ] Step 4：PASS。
- [ ] Step 5：commit `feat(w18c3): 拍中賜福牌時金光飛進能量條（Task 3）`

### Task 4：百合減法

**Files:** Modify `src/sereneGl.js`（刪 halo、trail、veil 白閃；注入階段點色轉金 `#ffd36a`）、`index.html`（`sceneLilyFx` 改用 `.en-gold`；刪 `.en-pulse`）；Test `tests/browser/scene-serene.mjs`（`lily`）

**Interfaces:**
- 百合長出／展示照舊（中央、白金、慢轉）；第 8 拍起點雲顏色在 0.25 拍內轉為金色，沿弧線飛進能量條；抵達（規則生效 `sceneLily` 事件）時 `.energy` 加 `.en-gold`。
- `_stats().drawCalls`：百合期間 = 1。

- [ ] Step 1：`lily` 測試：展示與注入時 `drawCalls === 1`；`sceneLily` 事件後 `.en-gold` 出現；不再有 `en-pulse`。
- [ ] Step 2：跑 → FAIL（現在 3 個 draw call）。
- [ ] Step 3：實作。
- [ ] Step 4：PASS；`BA_GPU=1` 截圖 `serene-lily-show.png`、`serene-lily-pour.png`（靜謐主題）。
- [ ] Step 5：commit `feat(w18c3): 百合砍掉光環與殘影，注入改成金光（Task 4）`

### Task 5：掉幀：預先編譯、降解析度、靜謐主題下量測

**Files:** Modify `src/sereneGl.js`（`warm()`：把百合設為可見、以 `renderer.compile(scene, camera)` 編譯並 render 一次到隱藏 canvas、再隱藏；`dprCap` 1.0）、`index.html`（`SERENE_PTS` 8000；`?scene=serene` 開局且點雲就緒後呼叫 `sereneGlEnsure()` 與 `sereneGl.warm()`，不在百合第一拍才建立）；Test `tests/browser/scene-serene.mjs`（`lilyPerf`、`cardPerf` 改在靜謐主題；新增首幀斷言）

**Interfaces:**
- Produces: `api.warm()`；`api._stats().warmed: boolean`。

- [ ] Step 1：`lilyPerf`／`cardPerf` 的 setup 加 `setTheme('white')` 並等 `bgWhite.isReady()`；量測從演出開始那一刻起算，加斷言「最大幀 ≤ 50 ms」（BA_GPU=1）；新增 `warm` 測試：開局點雲就緒後 `sereneGl._stats().warmed === true`，且在百合開演前已建立。
- [ ] Step 2：`BA_GPU=1 BA_ONLY=lilyPerf,cardPerf,warm node tests/browser/scene-serene.mjs` → FAIL（首幀卡頓、warmed 未定義）。
- [ ] Step 3：實作。
- [ ] Step 4：PASS；`BA_GPU=1` 跑 `scene-serene`（全部）、`scene-car`、`scene-hummer`、`scene-dystopia`；`npm test`；`match-golden`、`music-golden`。
- [ ] Step 5：commit `perf(w18c3): 百合預先編譯、降解析度，靜謐主題下量幀時間（Task 5）`

### Task 6：文件

**Files:** Modify `docs/construction/w18c-serene-guidance.md`（新增 §五：減法裁決、各狀態外觀表、效能數字；§四標註已被 §五取代的部分）、`docs/acceptance-tests.md` §C W18c（新增 W18c-3 表，取代 W1–W6 的畫面描述；W10 改靜謐主題門檻）、`docs/handoff-w18c-serene.md`（§3c）。

- [ ] Step 1：寫入；用 `consistency-check` skill 檢查數字一致（點數 8000、DPR 1.0、能量 +15／+20、幀時間門檻）。
- [ ] Step 2：commit `docs(w18c3): 減法裁決、驗收項與 handoff（Task 6）`
