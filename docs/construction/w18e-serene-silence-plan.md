# W18e 靜謐・靜默 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 靜謐場景新增負面事件「靜默」（`hush`）：預告一小節後，2～3 小節內拍牌只扣能量；整段忍住的人結束時 +20 能量（滿則暫時延長上限）。

**Architecture:** 排程（`src/scene.js` meta、`src/engine/schedule.js` 事件）→ 規則（`src/engine/match.js`：靜默窗口由 meta 推算，不靠狀態；拍牌攔截、漏拍豁免、結束獎勵；NOVA 在 `aiInput` 依失手率決定）→ 畫面（`index.html` 訂閱事件；有靜默的對局才建立帶低通濾波的音樂匯流排）。

**Tech Stack:** UMD 引擎、node:test、Playwright。

**Spec:** `docs/design/w18e-serene-silence-design.md`（§9 製作人裁決）。

## Global Constraints

- 沒開場景的對局逐位元不變：`match-golden`、`music-golden` 不得重擷（音樂匯流排只在有靜默的對局建立）。
- 新引擎狀態欄位「用到才設」（`side.hushLost` 等）。
- 新亂數鍵只新增，不改既有鍵的取用順序：`'scene-hush'`（選哪幾次是靜默）、`'nova-hush'`（NOVA 失手）。霓虹、躁動的 meta 與排程輸出不變。
- 數值【推測】：每拍 −10、每次上限 −30、獎勵 +20；NOVA `hushSlip` easy 0.35／normal 0.20／hard 0.10／hell 0.05；長度 `bpm >= 160 → 3 小節，否則 2`；每首 4～5 次、靜默 1 次、曲長 ≥ 150 秒 2 次。
- 靜默不出現在第一次事件；不緊接在百合之後；靜默中不得分、只扣能量；沒拍被蓋掉的目標牌不算漏拍（玩家與 NOVA）。
- 不加音效；說明文字不新增（場景列名稱「靜默」照既有格式）。
- 文件繁體中文；push／PR 等製作人說。

## Review Focus

1. **舊回放**：舊的靜謐回放 meta 沒有 `hush`、沒有 `hushSteps` → 重播與以前逐位元相同（`scene-serene.test` 加重播測試）。
2. **靜默跨段落／遇到 link 段、曲尾**：靜默窗口若跨到 link 段或曲子結束前，獎勵事件仍要在曲尾前送出（排程 tail 要含靜默長度）。
3. **暫停與倒數**：靜默中暫停再恢復，音樂濾波器狀態與畫面要接回；回選單後濾波器要拆掉，下一局（非靜謐）音樂路由與以前相同。
4. **時停（TIMESTOP）中的一方**：`st < S.stopUntil` 的一方不參與獎勵（同百合）。
5. **減少動態**：畫面降級為靜態褪色＋光條，不飛碎片；規則不變。

---

### Task 1：靜默的排程與 meta

**Files:** Modify `src/scene.js`、`src/engine/schedule.js`；Test `tests/scene-serene.test.mjs`

**Interfaces:**
- Produces:
  - `BA.SCENE_CFG.serene = { minCount: 4, maxCount: 5, longSec: 150, fastBpm: 160, hushCost: 10, hushMax: 30, hushReward: 20 }`
  - `BA.sceneHushSteps(bpm) → 32 | 48`
  - `BA.SCENES.serene.kinds` 加 `'hush'`（weights 不變：hush 不靠抽籤）
  - `BA.sceneFxMeta(chart, seed, force, 'serene')`：bars 改用 serene 次數；kinds 內含 `'hush'`；含 hush 時多 `m.hushSteps`
  - 排程：靜默小節的前一小節推 `scenePreview`（`tracks: []`）；小節開頭 `sceneSweep`（同 card／lily 只開演）；事件小節開頭 + `hushSteps` 那一步、該步發牌之後推 `{ type: 'sceneAct', bar, kind: 'hush' }`（結束與獎勵）

- [ ] Step 1：測試（全部 SONGS × 種子 1..200）：
  - 每首總數 4～5；`hush` 次數 = 曲長 ≥ 150 秒 ? 2 : 1（候選不足時至少不超過總數 −1）
  - `kinds[0] !== 'hush'`；`hush` 的前一個不是 `lily`；兩個 hush 不相鄰
  - `sceneHushSteps(100) === 32`、`(150) === 32`、`(170) === 48`、`(180) === 48`
  - 靜默結束步（`bar*16 + hushSteps`）＜ 曲子總步數 − 16（尾端留一小節）
  - 霓虹、躁動的 `sceneFxMeta` 與改前相同（用改前的實作算出的快照比較 3 首 × 5 種子）
  - 排程：以 `scheduleRules` 跑一首，靜默小節前一小節第 `previewStep` 步有 `scenePreview kind:'hush'`、結束步有 `sceneAct kind:'hush'`，且排在同一步的 `deal` 之後
- [ ] Step 2：跑 → FAIL
- [ ] Step 3：實作。sceneBars 加 serene 次數（`scene === 'serene'` 時用 `SCENE_CFG.serene` 的 min／max，計次亂數鍵不變）；tail 取 `max(百合, 靜默)` 所需小節＋1。hush 位置：候選索引 `1..n−1` 用 `'scene-hush'` 抽；長歌第二個從不相鄰的索引再抽；抽中後若前一個是 lily 改成 card。
- [ ] Step 4：PASS；`npm test` 全綠（既有 serene 次數斷言改成新規則，PR 說明列出）。
- [ ] Step 5：commit `feat(w18e): 靜默的排程與 meta（Task 1）`

### Task 2：靜默的規則（玩家）

**Files:** Modify `src/engine/match.js`；Test `tests/scene-serene.test.mjs`

**Interfaces:**
- Consumes：Task 1 的 meta 與 `sceneAct kind:'hush'`。
- Produces：
  - `hushAt(step) → { bar, from, to } | null`（由 `world.sceneFx` 推算；`api.hushAt` 對外）
  - 事件 `{ type: 'hushSlap', side, track, lost, total }`（`lost` 這次扣了多少，0＝已扣滿）、`{ type: 'sceneHush', side: -1, bar, held: [si…], gain: {si: n}, ext: {si: n} }`
  - `side.hushLost = { bar, n }`（用到才設）

- [ ] Step 1：測試（用 `tests/scene-serene.test.mjs` 既有的 match 建立方式，強制 `kind: 'hush'`）：
  - 靜默中拍目標牌：分數不變、連擊不變、牌沒有 `slapped`、能量 −10、發 `hushSlap`
  - 連拍 4 次：總共只扣 30，第 4 次 `lost === 0`
  - 靜默中目標牌被下一張蓋掉：`misses` 不增、連擊保留
  - 靜默結束：沒拍過的一方 +20，滿則 `energyCapBonus` 延長、`until = 結束步 + hushSteps`；拍過的一方沒有獎勵
  - 靜默外拍牌照常判定
  - 時停中的一方不拿獎勵
- [ ] Step 2：FAIL
- [ ] Step 3：實作（`slap()` 開頭 banned 檢查之後攔截；`deal()` 漏拍條件加 `!hushAt(curStep())`；`sceneAct` 加 hush 分支，獎勵寫法同百合）
- [ ] Step 4：PASS；`npm test`；`node tests/browser/match-golden.mjs` PASS（沒開場景不變）
- [ ] Step 5：commit `feat(w18e): 靜默規則——拍牌扣能量、不算漏拍、忍住獎勵（Task 2）`

### Task 3：NOVA 的靜默

**Files:** Modify `src/config.js`（`CONFIG.nova.*.hushSlip`、`novaProfile` 回傳）、`src/engine/match.js`（`aiInput` slap）、`src/engine/novaAi.js`（`onDeal` 漏拍豁免，經 `x.hushAt`）、`index.html`（startSong ai 參數、回放）、`tools/sim-nova.mjs`

- [ ] Step 1：測試：NOVA 在靜默中排好的出手，依 `'nova-hush'` 擲骰：`< hushSlip` → 扣能量（同玩家，上限 30）、不得分；否則取消（沒有效果）。`hushSlip: 0` 時 NOVA 一定拿到獎勵；`hushSlip: 1` 時一定沒有。NOVA 被蓋掉的目標牌在靜默中不歸零連擊。舊回放 ai 沒有 `hushSlip` → 預設 0.2【推測】，重播不變。
- [ ] Step 2：FAIL → Step 3 實作 → Step 4 PASS、`npm test`
- [ ] Step 5：commit `feat(w18e): NOVA 的靜默（大多忍住、依難度失手）（Task 3）`

### Task 4：畫面與音樂

**Files:** Modify `index.html`；Test `tests/browser/scene-serene.mjs`（新段落 `hush`、`hushReduced`、`hushAudio`）

畫面（設計 §5）：
- 預告：`body.hush-pre`（`bgWhite` 收光、`#viewport` 褪色濾鏡漸入、能量條銀霜 `.energy.en-frost`）
- 靜默中：`body.hush-on`（牌桌薄霧不影響牌面；軌道底部光條隨 `sceneStepNow()` 消失，沿用 `.bless-aim` 光條樣式）
- `hushSlap`：該軌波紋（CSS 動畫）＋能量條灰色碎片往下落（`sereneGoldFlow` 的反向，新 `sereneGreyDrop`）；`lost === 0` 只有波紋
- `sceneHush`：拿到獎勵的一方 `sereneGoldFlash()`；延長走既有 `energyCap` 畫法
- 減少動態：只有靜態褪色＋光條＋能量條直接變短
- 音樂：有 hush 的對局在 startSong 建 `audio.musicBus`（lowpass，平時 20000 Hz）→ master；疊層 gain、pad、riser、鼓、樂器改接它；預告小節 `frequency` 指數下降到 500 Hz【推測】，結束時 0.15 秒內回到 20000。離開對局拆掉並把疊層 gain 接回 master。

- [ ] Step 1：瀏覽器測試：預告與靜默的 class、光條進度遞減、拍了出現碎片元素、沒拍拿到閃金、減少動態沒有碎片、`audio.musicBus.frequency` 在靜默中 < 1000 且結束後回 20000、回選單後 `audio.musicBus` 為 null、無頁面錯誤 → FAIL
- [ ] Step 2：實作 → PASS（`BA_GPU=1`）；截圖（預告、靜默中、拍了、結束）存 `test-screenshots/w18e/`
- [ ] Step 3：`scene-serene`（全部）、`scene-theme`、`music-golden`、`match-golden`、`smoke` 通過
- [ ] Step 4：commit `feat(w18e): 靜默的畫面與音樂悶住（Task 4）`

### Task 5：sim、文件

- [ ] Step 1：`node tools/sim-nova.mjs <曲> --human --scene serene`（四難度，全曲目中位數，依 `docs/construction/w10e-guidance.md` §3）改前／改後對照，寫進 guidance；中位數偏離目標 ±5 以上標【待製作人】，不在本工作包調整。
- [ ] Step 2：`docs/construction/w18e-guidance.md`（施工裁決、數字）、`docs/acceptance-tests.md` §C W18e、`docs/handoff-construction.md` W18e 條目
- [ ] Step 3：commit `docs(w18e): 靜默施工紀錄與驗收（Task 5）`
