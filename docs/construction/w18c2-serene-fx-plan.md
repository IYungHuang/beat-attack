# W18c-2 靜謐賜福演出升級 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把賜牌光束與水晶百合從 2D canvas 換成 WebGL 發光演出，消除掉幀，演出對齊拍點，加上神聖感（暗場、目光光柱、星芒、光環、混響音效）。

**Architecture:** 新增透明 WebGL 疊層 `src/sereneGl.js`（`BA.createSereneGl`），放在牌桌之上（取代 `#sereneFx` 2D 的位置，z-index 4），畫面像素座標與 `sceneProps3d.js` 相同慣例。百合點雲在載入時預先算好（`BA.buildLilyCloud`），所有動畫由 shader uniform（拍數 `uBeat`）驅動，CPU 每幀只更新幾個數。由 `stageFrame` 驅動，不開自己的 rAF。WebGL 失敗時退回現有 2D `createSereneFx`（保留，不刪）。規則不動，只有 `sceneLilySteps` 改成以拍計（120 BPM 結果不變）。

**Tech Stack:** three（`vendor/three.min.js` 全域）、自訂 ShaderMaterial、WebAudio（ConvolverNode）、Playwright 瀏覽器測試、node:test。

**Spec:** `docs/design/w18c-serene-blessing-design.md`（含 2026-10-31 附錄「試玩回饋後的演出升級」）

## 對設計師提案的更正（施工前裁決）

- **bgWhite 的 bloom 在對局中是關的**（`src/bgWhite.js:1311` `!inGame()` 才走 composer），而且 `#bgWhite` 在牌桌**下面**（`index.html:3328`）。所以「把百合放進 bgWhite 場景吃現有 bloom」不成立：百合會被牌擋住、也沒有 bloom。改為**獨立透明 WebGL 疊層**，發光用「柔邊高斯點 sprite＋additive＋多層光暈 sprite」在 shader 內做，不加後處理 pass。
- 因為疊層與主題無關，**三個主題共用同一套 3D 演出**，不需要「其他主題用 2D 備援」；2D 只留給 WebGL 失敗時。
- 白底上 additive 看不見 → 演出期間先畫一層**暗場（veil，一般混合、深藍灰、放射漸層）**，光畫在暗場上。這同時是製作人要的「背景暗下來襯托光」。
- 光源＝人形眼睛：只有靜謐主題有人形 → `bgWhite.eyeScreen()` 回傳眼睛的畫面座標；其他主題光從畫面上緣中央的「天光」射下。

## Global Constraints

- 規則不動；`match-golden`、`music-golden` 必須逐位元相同；不改 `cfgHash`。
- 時長以拍計：百合 長出 4 拍、展示 4 拍、注入 2 拍（共 10 拍＝40 步）；賜牌預告 1 小節（4 拍）。所有動作落在拍上。數值全部【推測】。
- 百合配色：白金（核心 `#fff6e0`，邊緣淡藍 `#cfe4ff`），不再讀模型貼圖顏色（不做 `getImageData`）。
- 效能：桌機 DPR 上限 1.5、行動 1.0；百合點數 12000（降級 6000）；疊層 ≤ 6 個 draw call；演出期間平均幀時間 ≤ 17.5 ms、> 25 ms 的幀 ≤ 2%、不得有 > 50 ms 的幀（含百合第一拍）。
- 每幀不得讀版面（`getBoundingClientRect`）；座標在 cue 開始與 resize 時快取。
- `prefers-reduced-motion`（`sceneReduced()`）：不建 WebGL 疊層的光束／粒子；保留牌面光暈＋✦、百合 0.5 秒淡入淡出（沿用 2D 靜態路徑）、能量條直接延長。
- 只在 `?scene=serene` 載入模型與建立疊層。
- 文件繁體中文；push／PR 等製作人說。

## Review Focus

1. **快歌**（BPM 200）：10 拍只有 3 秒，長出只有 1.2 秒 → 仍要看得出由下往上長、不閃爍；測試在 200 BPM 曲目跑百合截圖。
2. **暫停／返回選單時演出進行中**：疊層要清空（veil 不殘留在畫面上）；測試暫停後 `_stats().visible === false`。
3. **視窗縮放中途**：快取的軌道／能量條座標要在 resize 時重算；測試 resize 後光柱落點等於新的軌道中心 ±4 px。
4. **WebGL context lost／建立失敗**：退回 2D，不拋錯；測試以 `?noGl=1` 強制失敗仍看得到百合。
5. **連續兩個事件**（百合尚未結束下一個預告就開始）：前一個收乾淨；測試相鄰小節的 card→lily。

---

### Task 1：百合時長改以拍計

**Files:** Modify `src/scene.js:97-99`、`src/sceneSerene.js`（`lilyPhase` 改拍數）、`src/config` 不動；Test `tests/scene-serene.test.mjs:24-27`

**Interfaces:**
- Produces: `SCENE_CFG.lilyGrowBeats=4, lilyShowBeats=4, lilyPourBeats=2`（取代 `lily*Sec`）；`BA.sceneLilySteps(bpm) → 40`（任何 BPM）；`BA.lilyPhase(beat) → {phase:'grow'|'show'|'pour'|'done', k:0..1}`，`beat` 為自百合開始起的拍數（浮點）。

- [ ] Step 1：改測試：`sceneLilySteps(120)===40`、`(60)===40`、`(200)===40`；`lilyPhase(0)` grow k=0、`lilyPhase(4)` show k=0、`lilyPhase(8)` pour k=0、`lilyPhase(10)` done。
- [ ] Step 2：`node --experimental-websocket --test tests/scene-serene.test.mjs` → FAIL（60 BPM 回 20）。
- [ ] Step 3：實作；`sceneLilySteps` 回 `(grow+show+pour)*4`。
- [ ] Step 4：同指令 PASS；`npm test` 全過；`node tests/browser/match-golden.mjs` 相同。
- [ ] Step 5：`node tools/sim-suite.mjs --runs 500 --scene serene --scene-kind lily`，結果記入 guidance §三（預期非 120 BPM 曲目略變，在 ±5 內不調）。
- [ ] Step 6：commit `feat(w18c2): 百合時長改以拍計（Task 1）`

### Task 2：百合點雲預計算

**Files:** Create `src/sereneCloud.js`；Test `tests/scene-serene-cloud.test.mjs`；Modify `index.html`（`sereneLilyLoad`：載入後 `requestIdleCallback` 呼叫，結果存 `sereneCloud`；刪除貼圖解碼成 canvas）

**Interfaces:**
- Produces: `BA.buildLilyCloud(model, n, seed) → { n, pos: Float32Array(3n) /* 正規化：底部 y=0、高度 1、x/z 置中 */, delay: Float32Array(n) /* 生長延遲 0..1 */, lum: Float32Array(n) /* 0..1，白金↔淡藍混合比 */, seed: Float32Array(n) /* 每點亂數 0..1 */ }`。
- `delay` 演算法：莖部（徑向距離 r < 0.08 的點）`delay = y * 0.55`；花瓣 `delay = 0.45 + 0.55 * clamp(r / rMax, 0, 1)`（由花心往外展開）；最後加 `seed*0.04` 抖動。
- `lum`：以法線朝上程度與 r 決定（邊緣＝淡藍、核心＝白金），不讀貼圖。

- [ ] Step 1：測試：`n` 正確、所有 `pos.y ∈ [0,1]`、`delay ∈ [0,1]`；莖部點的平均 delay < 花瓣點；同 seed 兩次結果逐位元相同；12000 點在 Node 計算 < 150 ms。
- [ ] Step 2：跑 → FAIL（未定義）。
- [ ] Step 3：實作（可重用 `sceneSerene.js` 的 `sampleLilyParticles` 取樣與 `centerY` 處理；取樣後再算 delay/lum）。
- [ ] Step 4：PASS；`npm test`。
- [ ] Step 5：commit `feat(w18c2): 百合點雲預計算（Task 2）`

### Task 3：WebGL 疊層骨架與降級

**Files:** Create `src/sereneGl.js`；Modify `index.html`（新增 `<canvas id="sereneGl">` 於 `#sereneFx` 之後，CSS 同 `#sceneProps3d`；載入 script）；Test `tests/browser/scene-serene.mjs` 新增 `glBoot`、`glFallback`

**Interfaces:**
- Produces: `BA.createSereneGl({ canvas, THREE, reduced, maxPts }) → api | null`；`api.resize(w,h,dpr)`、`api.setCloud(cloud)`、`api.cue(o)`（o 見 Task 4/5）、`api.frame(beat)`（拍數浮點，音訊時鐘換算）、`api.clear()`、`api.degrade(level)`、`api.dispose()`、`api._stats() → { visible, drawCalls, pts, level }`。
- 座標：畫面 CSS px，原點左上、y 向下；正交相機 `OrthographicCamera(0,W,0,-H)` 映射（世界 y = −px y）。
- `renderer.setClearColor(0,0)`、`alpha:true`、`premultipliedAlpha:true`；沒有可見元素時 `canvas.style.visibility='hidden'` 且不 render。
- 失敗（無 WebGL／例外）回 null；`?noGl=1` 強制回 null（測試用）。

- [ ] Step 1：瀏覽器測試 `glBoot`：`?scene=serene` 開局後 `window.sereneGl._stats().visible===false`；`glFallback`：`?scene=serene&noGl=1` 時 `window.sereneGl===null` 且 2D `sereneFx` 仍可建立。
- [ ] Step 2：`node tests/browser/scene-serene.mjs glBoot glFallback` → FAIL。
- [ ] Step 3：實作骨架；`index.html` 新增 `sereneGlEnsure()`（取代 `sereneFxEnsure` 的呼叫點；回 null 時走舊 2D）。`webglcontextlost` → 標記失效，之後走 2D。
- [ ] Step 4：PASS。
- [ ] Step 5：commit `feat(w18c2): WebGL 賜福疊層骨架與 2D 降級（Task 3）`

### Task 4：賜牌演出（暗場、目光光柱、光塵、星芒）

**Files:** Modify `src/sereneGl.js`、`src/bgWhite.js`（新增 `eyeScreen()`）、`index.html`（`serenePreview`／`sereneAimFrame`／`sceneBlessFx`／CSS `.card.blessed` 翻面動畫）；Test `tests/scene-serene-fx.test.mjs`（純函式）、`tests/browser/scene-serene.mjs`（`card` 擴充）

**Interfaces:**
- Consumes: Task 3 api。
- Produces: `api.cue({ phase:'aim', from:{x,y}, to:{x,y}, beat0 })`、`api.cue({ phase:'land', at:{x,y}, beat0 })`；純函式 `BA.blessBeam(b) → { veil, width, dust, rim }`，`b` 為預告開始起的拍數（0..4），分鏡：
  - 0–1 拍：`veil` 0→0.35（暗場）、人形轉頭；1–2 拍：光柱細線 `width` 0→0.15；2–3 拍：`width`→1、`dust` 0→1；3–4 拍：`rim`（軌道外框亮）0→1。
  - 降臨（`land`）：星芒 0.25 拍內放大後 0.75 拍衰減、120 點匯聚到牌、`veil` 1 拍內退回 0。
- `bgWhite.eyeScreen() → {x,y} | null`：頭部世界座標經相機投影，換成 `#viewport` CSS px（在 cue 開始呼叫一次、快取）；非靜謐主題用 `{ x: W*0.5, y: -20 }`。
- 光柱 shader：四邊形沿 from→to，橫向高斯衰減、縱向 3D noise 流動、端點加亮；光塵 Points 沿光柱緩升。
- CSS：`.card.blessed` 降臨時 `rotateY` 翻面 0.25 拍（以 `--beat-sec` 變數），翻出 ✦。

- [ ] Step 1：純函式測試：`blessBeam(0).veil===0`、`blessBeam(1).veil≈0.35`、`blessBeam(1.5).width∈(0,0.2)`、`blessBeam(3).width===1`、`blessBeam(4).rim===1`、單調不減。
- [ ] Step 2：瀏覽器 `card`：預告中段截圖，光柱落點像素在軌道中心 ±8 px 內有亮度峰；靜謐主題時光柱起點在 `eyeScreen()` ±8 px；`_stats().drawCalls ≤ 6`。
- [ ] Step 3：兩者跑 → FAIL。
- [ ] Step 4：實作；`sereneAimFrame` 只呼叫 `sereneGl.frame(beat)`，刪除每幀 `serenePoint`／`getBoundingClientRect`；座標在 `serenePreview` 與 resize 時快取到 `sereneAim.pts`。
- [ ] Step 5：PASS；`node tests/browser/scene-serene.mjs card cardReduced fizzle`。
- [ ] Step 6：commit `feat(w18c2): 賜牌目光光柱與降臨星芒（Task 4）`

### Task 5：百合演出（光陣、生長前緣、展開、光環、拖尾注入）

**Files:** Modify `src/sereneGl.js`、`index.html`（`sereneLilyFrame` 改呼叫 `sereneGl.cue/frame`）；Test `tests/scene-serene-fx.test.mjs`、`tests/browser/scene-serene.mjs`（`lily` 擴充）

**Interfaces:**
- Consumes: Task 1 `lilyPhase`、Task 2 cloud、Task 3 api。
- Produces: `api.cue({ phase:'lily', center:{x,y}, height, bar:{x,y,w}, beat0 })`；純函式 `BA.lilyPointK(beat, delay) → 0..1`（該點聚合程度：`smooth((beat/4 − delay*0.8)/0.2)`）、`BA.lilyShard(beat, seed) → { u: 0..1, arc }`（注入：8–10 拍，每點依 seed 錯開 ≤0.5 拍，二次貝茲弧線往能量條，帶拖尾長度）。GLSL 內實作與 JS 版一致（測試以 JS 版驗分鏡）。
- 分鏡：0–1 拍地面光陣（環形 sprite 擴開）；0–4 拍點依 `lilyPointK` 聚合，生長前緣（k 0.6–0.95 的點）加亮；4–8 拍展示：繞 y 軸慢轉共 30°、透視、光環每拍呼吸一次、花心閃爍；8 拍整：0.1 拍白閃；8–10 拍碎片沿弧線飛入能量條、能量條逐段點亮（CSS `--en-fill-k`）。

- [ ] Step 1：純函式測試：`lilyPointK(0, d)===0`；`lilyPointK(4, d)===1`（所有 d）；delay 小的點先到 0.5；`lilyShard(8, s).u===0`、`lilyShard(10, s).u===1`。
- [ ] Step 2：瀏覽器 `lily`：第 2 拍截圖下半部亮像素多於上半部（由下往上長）；第 6 拍花形完整（亮像素 bbox 高 ≥ 0.8×height）；第 9 拍有點位於中心與能量條之間。
- [ ] Step 3：跑 → FAIL。
- [ ] Step 4：實作；百合第一拍前雲必須已就緒（Task 2 載入時算好）；若未就緒，跳過長出、只做展示淡入。
- [ ] Step 5：PASS；`node tests/browser/scene-serene.mjs lily lilyReduced noLoad`。
- [ ] Step 6：commit `feat(w18c2): 百合白金點雲生長與拖尾注入（Task 5）`

### Task 6：神聖音效

**Files:** Modify `index.html`（`sfx` 中 bless*/lily* 類型，約 `:5801-5810`）

**Interfaces:**
- Produces: 共用 `sereneReverb()`（ConvolverNode，程式產生 2.5 秒指數衰減雜訊脈衝，惰性建立一次）；`blessHum` 改五度＋八度 pad 經混響；`blessChime` 落在降臨拍、三角波鐘聲＋高八度泛音；`lilyGrow` 依拍排程上行琶音（4 拍）；`lilyShatter` 落在第 8 拍；`lilyPour` 2 拍下行閃爍。所有 `t` 以拍格對齊（`nextBeatTime()`）。

- [ ] Step 1：瀏覽器測試 `sfxBeat`：攔截 `sfx` 排程時間，`blessChime` 與 `lilyShatter` 的開始時間與拍格誤差 ≤ 5 ms。
- [ ] Step 2：跑 → FAIL。
- [ ] Step 3：實作。
- [ ] Step 4：PASS；`node tests/browser/music-golden.mjs` 相同。
- [ ] Step 5：commit `feat(w18c2): 賜福混響音效對齊拍點（Task 6）`

### Task 7：效能護欄與實機驗證

**Files:** Modify `index.html`（幀時間監測）、`src/sereneGl.js`（`degrade`）；Test `tests/browser/scene-serene.mjs`（`lilyPerf`、`cardPerf`、`resize`、`pause`、`backToBack`、`fastBpm`）

**Interfaces:**
- Produces: 演出期間連續 30 幀 > 20 ms → `sereneGl.degrade(1)`（點數減半 drawRange、關光環第二層、DPR 1.0）；`degrade` 只降不升（此局）。

- [ ] Step 1：寫 `lilyPerf`／`cardPerf`（量測全段幀時間，門檻見 Global Constraints，第一拍無 > 50 ms 幀）、`resize`、`pause`、`backToBack`、`fastBpm`（Review Focus 1–5）。
- [ ] Step 2：`BA_GPU=1 node tests/browser/scene-serene.mjs lilyPerf cardPerf resize pause backToBack fastBpm` → 先看失敗項。
- [ ] Step 3：實作降級與修正直到全過。
- [ ] Step 4：`BA_GPU=1` 跑 `scene-serene`（全部）、`scene-car`、`scene-hummer`、`scene-dystopia`；`npm test`；`match-golden`、`music-golden`。
- [ ] Step 5：commit `perf(w18c2): 賜福演出降級護欄與效能測試（Task 7）`

### Task 8：文件

**Files:** Modify `docs/construction/w18c-serene-guidance.md`（新增「演出升級」節：更正裁決、分鏡表、效能數字）、`docs/acceptance-tests.md` §C W18c（新增演出驗收項：目光光柱、白金百合、拍點、無掉幀）、`docs/handoff-w18c-serene.md`、`docs/handoff-construction.md`。

- [ ] Step 1：寫入；`consistency-check` skill 檢查數字一致。
- [ ] Step 2：commit `docs(w18c2): 演出升級文件與驗收項（Task 8）`
