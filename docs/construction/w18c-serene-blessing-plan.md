# W18c 靜謐場景事件（賜福：賜牌／水晶百合）施工計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 網址帶 `?scene=serene` 時，每場 3～4 次場景事件為「賜牌」或「水晶百合」：賜牌讓一張頂牌化成當前法則的目標牌（點中多得能量）；水晶百合在畫面中央長出、碎成粒子注入能量條，能量已滿時能量條暫時長出一段。兩種都有一小節的預告（靜謐人形轉頭、光束落下）。

**Architecture:**
- **規則（引擎）**：沿用 W18b 的框架。`src/scene.js` 登錄 `BA.SCENES.serene`；`schedule.js` 在事件小節第 0 步推 `sceneSweep`（只讓畫面開演）、預告步推 `scenePreview`、生效步推 `sceneAct`；`match.js` 的 `sceneAct` 新增 `card`／`lily` 兩個分支。賜牌只改各側自己那張頂牌物件（`blessed`），不碰共用牌堆。百合生效步位因曲速而異，由 meta 的 `lilySteps` 帶進引擎（引擎不讀 BPM）。能量上限的硬寫 `100` 全部加上 `capBonus(S)`。
- **畫面**：牌面光暈、場景列、能量條延長走 `index.html` DOM／CSS；人形與光束、百合粒子走 `src/sceneSerene.js` 的獨立 canvas 圖層。靜謐主題下改由背景人形（`bgWhite.bless(cue)`）演出，其他主題用同一個 `cue` 介面的線稿人形圖層。引擎只吐事件。
- **模型**：水晶百合由製作人用 Meshy 生成，走跑車管線產出 `assets/models/prop-lily.js`；人形沿用專案自有模型。

**Tech Stack:** UMD 引擎（node:test）、vendor three r186、Blender 背景執行（`/opt/homebrew/bin/blender`，只用 `-b`）、Playwright（`tests/browser/helpers.mjs`）。

**Spec:** `docs/design/w18c-serene-blessing-design.md`（§3 規則、§4 規則設計、§5 畫面、§6 素材、§7 驗證）。

**環境：**
- worktree：`/Users/appgongyong/beat-attack-wt-serene`，分支 `feat/w18c-serene-scene`。推送、合併、開 PR 等製作人說。
- shell 是 zsh：參數用陣列傳；`echo` 不要放 `====` 之類開頭的字串；heredoc 一律 `<<'EOF'`。
- 暫存檔放 `/private/tmp/claude-501/-Users-appgongyong-beat-attack-wt-serene/cfe7319b-3375-4579-8fe2-fd7a5463d0b7/scratchpad/`（下文 `$SP`，指令裡寫完整路徑）。
- 一個 Task 一個 commit；commit 訊息結尾加 `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`。

## Global Constraints

- 只在單人對 NOVA（含 `split=pve`）且網址帶 `?scene=serene` 時開；與 `profile.theme` 無關、不進線上與本地雙人。`?scene=neon`／`?scene=dystopia` 的行為、亂數、回放、`match-golden`、`music-golden`、`scene-car`／`scene-hummer`／`scene-dystopia` 測試逐位元不變。
- 種類表 `['card', 'lily']`，比例 `{ card: 0.5, lily: 0.5 }`【推測】；每場次數沿用 `sceneBars`（3～4 次，`minGap 6`）。
- 兩種都預告：`SCENE_CFG.previewStep = 0`（前一小節開頭）。賜牌預告軌 `tracks` 恰一條，百合預告 `tracks` 為 `[]`。
- 新亂數鍵：`'scene-bless'`（`BA.sceneBlessLane(seed, bar, activeIds)` 挑預告軌）。種類沿用 `'scene-kind'`。
- 新設定（`BA.SCENE_CFG`，全部【推測】）：`actStep.card = 6`、`cardEnergy = 15`、`lilyEnergy = 20`、`lilyCapSteps = 64`、`lilyGrowSec = 2`、`lilyShowSec = 2`、`lilyPourSec = 1`。原型期不改 `cfgHash`。
- 賜牌可被賜福的牌：存在、未拍、非 `trap`、非 `joker`、非 `banned`、且 `cardIsTarget` 為 false 的頂牌；預告軌不符合時依「距離預告軌的作用中軌道順序，同距離取前者」找第一張符合的；找不到該側落空。轉牌用 `BA.LAWS[world.law].make(c, prev)`，先在複本上試、`lawMatch` 為真才套用到原牌；`world.law` 為空視為不符合。成功時設 `blessed = true`、`c.t0 = T()`（反應時間從降臨起算，同駭客）。
- 賜牌拍中：玩家路徑在 `hit()` 內對 `side.tops[tr].blessed` 額外 `addEnergy(SCENE_CFG.cardEnergy)`；NOVA 路徑在 `match.js` 約 414 行同樣加（夾上限用 `100 + capBonus`）。沒拍：不扣分、不斷連擊、不算漏拍。
- 百合：生效步 = `bar * 16 + SF.lilySteps`；生效時每個可受益的側 `energy += lilyEnergy`（不吃 FLOW／成長），超出目前上限的部分 `over` 記入 `side.energyCapBonus = { amt, until }`（`amt` 累加、`until = 生效步 + lilyCapSteps`）。到期（`curStep() >= until`）時刪除欄位、`energy = min(energy, 原上限)` 並發 `energyCap` 事件。
- `capBonus(S)` = `S.energyCapBonus ? S.energyCapBonus.amt : 0`。所有 `Math.min(100, …)`／`100 + growth.energyMax` 的上限（`match.js` 約 313、414、768、847、906、1145、1146、1197 行）改為加上 `capBonus`；不開場景時數值與現況相同。
- 時停中的一方、沒開的 NOVA 跳過（同霓虹與躁動）。
- 旗標「用到才設」：`blessed`、`energyCapBonus` 只在事件發生時才出現在牌物件或 side 上；不開場景時 `snapshot()` 不多欄位。
- 候選小節：serene 的 `sceneBars` 多排除末端 `tail = ceil(lilySteps / 16)` 個小節，讓百合生效步 < `(總小節 - margin) * 16`；霓虹與躁動 `tail = 0`，輸出不變。
- 減少動態：人形不動、不做粒子；百合淡入淡出、能量條直接更新；牌面照換、音效照播。音效全部合成，不用音檔。
- 場景列（`#sceneBar`）顯示：賜牌「賜福・牌」、百合「賜福・百合」（≤4 字圖示＋文字，不只靠顏色）。

## Review Focus

1. 百合生效那一步剛好時停中 → 該側不加能量、不延長（Task 3 `lily-timestop-skip`）。
2. 延長期間退還能量（取消排隊施法、排隊後被抵抗退一半、時停結束獎勵）→ 不被夾回 100（Task 3 `clamp-paths-honor-bonus`）。
3. 短曲或事件靠近曲尾 → 百合生效步一定在曲子結束前（Task 1 `lily-lands-before-end`）。
4. 預告軌頂牌是陷阱／鬼牌／已是目標牌 → 飄到相鄰軌，全軌都不符合時落空且不報錯、不留旗標（Task 2 `card-fallback-adjacent`、`card-fizzle-when-none`）。
5. 預告與降臨之間法則切換 → 以降臨當下的 `world.law` 為準；法則為空時落空（Task 2 `card-act-time-law`）。

---

### Task 1: 場景 meta、排程、sim 旗標

**Files:**
- Modify: `src/scene.js`（`SCENE_CFG`、`SCENES`、`sceneBars`、`sceneCandidates`、`sceneFxMeta`）
- Modify: `src/engine/schedule.js:14-60`
- Modify: `tools/sim-nova.mjs`（約 73～78 行 `--scene`／`--scene-kind` 驗證）、`tools/sim-suite.mjs`（轉傳）
- Test: 新 `tests/scene-serene.test.mjs`（載入方式照 `tests/scene-fx.test.mjs` 前 20 行）

**Interfaces:**
- Produces:
  - `BA.SCENES.serene = { kinds: ['card', 'lily'], weights: { card: 0.5, lily: 0.5 }, preview: true }`。
  - `BA.sceneLilySteps(bpm: number) → number`：`Math.ceil((lilyGrowSec + lilyShowSec + lilyPourSec) / (60 / bpm / 4))`（120 BPM → 40）。
  - `BA.sceneBlessLane(seed: number, bar: number, activeIds: string|string[]) → string`：用 `eventRng(seed, 'scene-bless', bar, 0)` 在作用中軌道均勻挑一條。
  - `BA.sceneCandidates(chart, tail?: number)`、`BA.sceneBars(chart, seed, tail?: number)`：`tail` 預設 0（輸出與現況相同）。
  - `BA.sceneFxMeta(chart, seed, force?, 'serene')` → `{ scene: 'serene', bars, kinds, routes（全 null）, seed, lilySteps }`；`force.kind` 可為 `'card'`／`'lily'`。其他場景的輸出**不含** `lilySteps` 鍵。
  - 排程事件：`{ type: 'scenePreview', bar, tracks: kind === 'card' ? [BA.sceneBlessLane(…)] : [], kind, route: null }`（前一小節第 0 步）；`{ type: 'sceneSweep', bar, tracks: [], kind, route: null }`（事件小節第 0 步）；`{ type: 'sceneAct', bar, kind }`（card：`bar*16 + actStep.card`；lily：`bar*16 + lilySteps`），排在該步 `deal`／`rdeal` 之後。

- [ ] **Step 1: 寫失敗測試**（`tests/scene-serene.test.mjs`）
  - `sceneLilySteps`：`(120) === 40`、`(60) === 20`、`(200) === 67`。
  - `serene meta`：SONGS × 種子 1..50，`kinds` 只含 `card`／`lily`、`routes` 全 null、`lilySteps === BA.sceneLilySteps(chart.bpm)`；種類比例（種子 1..200 累計）card 在 0.4～0.6。
  - `lily-lands-before-end`：同範圍內每個 `lily` 事件小節 `bar * 16 + lilySteps < (總小節 - SCENE_CFG.margin) * 16`。
  - `霓虹與躁動不變`：`deepEqual(BA.sceneFxMeta(c, s), BA.sceneFxMeta(c, s, null, 'neon'))` 且沒有 `lilySteps` 鍵；並對一首曲子＋一個種子與動工前量下來寫死的 `bars`／`kinds` 字面值相等（動工前先在 HEAD 跑一次記下）。
  - `sceneBlessLane`：結果必屬於 activeIds；種子 1..200 對 `'ASDF'` 四軌都出現過；同輸入兩次相同。
  - `scheduleRules serene`：照 `tests/scene-fx.test.mjs` 的 schedule 測試寫法掃完全曲：每個事件小節第 0 步恰一個 `sceneSweep`（`tracks: []`）；前一小節第 0 步恰一個 `scenePreview`（card → `tracks.length === 1`，lily → `[]`）；card 的 `sceneAct` 在 `bar*16+6`、lily 的在 `bar*16+lilySteps`，各恰一次；同一步 `sceneAct` 在 `deal` 事件之後。
  - `force`：`sceneFxMeta(full, 5, { kind: 'lily' }, 'serene').kinds.every(k => k === 'lily')`。
- [ ] **Step 2: 跑測試確認失敗**：`node --experimental-websocket --test tests/scene-serene.test.mjs`，預期 FAIL（`BA.SCENES.serene` undefined）。
- [ ] **Step 3: 實作 `src/scene.js`、`schedule.js`**。`sceneKinds` 不用改（已依 `SCENES[scene]`）；`sceneFxMeta` 對 serene 呼叫 `sceneBars(chart, seed, Math.ceil(lilySteps / 16))`；`schedule.js` 的 lily `sceneAct` 在每一步檢查 `step - SF.lilySteps` 是否為某個 lily 事件小節的第 0 步。
- [ ] **Step 4: sim 旗標**：`--scene` 接受 `serene`；`--scene-kind` 對 serene 驗證 `mix|card|lily`；輸出標頭 `scene=serene(kind=…)`；`sim-suite.mjs` 轉傳。驗證：`node tools/sim-nova.mjs full --human --runs 50 --scene serene --scene-kind lily` 結束碼 0。
- [ ] **Step 5: 跑測試**：`npm test` 全過；`node tests/browser/match-golden.mjs` PASS。
- [ ] **Step 6: Commit**：`feat(w18c): 場景 meta／排程支援 serene、sim --scene serene（Task 1）`

---

### Task 2: 引擎——賜牌

**Files:**
- Modify: `src/engine/match.js`（`sceneAct` 加 `card` 分支、`hit()`、NOVA 拍中處約 414 行、`sceneSweep` 對 `card`／`lily` 只發 `sceneGo`、API 加 `isBlessed`）
- Test: `tests/scene-serene.test.mjs`

**Interfaces:**
- Consumes: Task 1 的事件與 `BA.sceneBlessLane`。
- Produces:
  - `{ type: 'sceneGo', side: -1, bar, kind: 'card'|'lily', tracks: [], swept: {} }`（事件小節第 0 步，畫面開演）。
  - `{ type: 'sceneBless', side: -1, bar, kind: 'card', lanes: { [si]: id }, fizzled: [si…], at }`：`lanes` 只列成功的側；`fizzled` 列找不到可賜福牌的側。
  - 牌物件旗標 `blessed: true`；`match.isBlessed(card) → bool`。

- [ ] **Step 1: 寫失敗測試**（直接擺牌的寫法照 `tests/scene-dystopia.test.mjs`）
  - `card-picks-preview-lane`：擺四軌頂牌皆非目標，法則 SEVEN，送 `sceneAct(card)` → 預告軌（`sceneBlessLane`）那張 `num === 7`、`blessed === true`，其他牌不變；`sceneBless.lanes[0]` 等於預告軌。
  - `card-fallback-adjacent`：預告軌頂牌分別是 trap、joker、banned、slapped、已是目標牌時，改選相鄰最近軌（距離相同取前者）。
  - `card-fizzle-when-none`：四軌都不符合 → `fizzled` 含該側、`lanes` 為空、沒有任何牌多出 `blessed`。
  - `card-act-time-law`：預告後、降臨前改 `world.law`（SEVEN→STAR）→ 轉成 `sym === '★'`；`world.law` 為 null → 落空。
  - `card-hit-energy`：玩家拍中 `blessed` 牌 → 分數與連擊等同拍中一張普通目標牌，能量比普通拍中多 `cardEnergy`（15）；拍中沒 `blessed` 的牌不多。
  - `card-nova-hit-energy`：NOVA 路徑同上（能量夾在 `100 + capBonus`）。
  - `card-miss-no-penalty`：`blessed` 牌被下一張蓋過 → `misses`、連擊、分數、能量不變。
  - `card-both-sides`：玩家與 NOVA 頂牌相同時兩側 `lanes` 相同軌；時停中的一側、`on:false` 的 NOVA 不被轉。
  - `no-scene-no-keys`：不開場景跑完一首，`snapshot()` 與 tops 牌物件沒有 `blessed` 鍵。
- [ ] **Step 2: 跑測試確認失敗**。
- [ ] **Step 3: 實作**。`sceneAct` 的 `card` 分支：`st = e.bar*16 + actStep.card`；`ok` 側的篩法照現有躁動；每側各自依 Global Constraints 的順序找牌；轉牌後 `emit sceneBless`。`hit()` 開頭讀 `side.tops[tr]`（先用測試確認呼叫時牌還在 `tops` 上）。
- [ ] **Step 4: 跑測試**：`npm test`；`node tests/browser/match-golden.mjs` PASS（逐位元相同）。
- [ ] **Step 5: Commit**：`feat(w18c): 引擎 sceneAct——賜牌（Task 2）`

---

### Task 3: 引擎——能量上限統一與水晶百合

**Files:**
- Modify: `src/engine/match.js`（`capBonus(S)`、`addEnergy`、約 414／768／847／906／1145／1146／1197 行的上限、`sceneAct` 加 `lily` 分支、`advance()` 內到期處理）
- Test: `tests/scene-serene.test.mjs`

**Interfaces:**
- Consumes: Task 1 的 `lilySteps`、Task 2 的 `sceneGo`。
- Produces:
  - `{ type: 'sceneLily', side: -1, bar, sides: [si…], gain: { [si]: number }, ext: { [si]: number }, at }`（生效步；`gain` 是實際加的能量，`ext` 是該側新增的延長量，0 表示沒溢出）。
  - `{ type: 'energyCap', side: si, cap: number, until: number }`（延長生效時；到期時 `until: 0`、`cap` 為縮回後的上限）。
  - `side.energyCapBonus = { amt, until }`（用到才設）。

- [ ] **Step 1: 寫失敗測試**
  - `lily-partial`：能量 50 → 70，無延長、不發 `energyCap`、`energyCapBonus` 不存在。
  - `lily-partial-overflow`：能量 90 → 100（上限）＋ `ext = 10`、`energy === 110`、`energyCapBonus = { amt: 10, until: 生效步 + 64 }`。
  - `lily-full-extends`：能量 100 → `ext = 20`、`energy === 120`；之後 `addEnergy` 可以加到 120、不超過。
  - `cap-expiry-clips`：步進到 `until` → `energyCapBonus` 被刪、`energy` 夾到 100、發 `energyCap { until: 0 }`；期間 `energy` 被花掉到 100 以下則縮回時不變。
  - `lily-timestop-skip`：生效步時 `stopUntil > 步` 的一側不加能量；沒開的 NOVA 不動。
  - `clamp-paths-honor-bonus`：延長中（上限 120）能量 120 時，取消排隊施法的退還、排隊後被抵抗退一半、時停結束獎勵、STEAL 偷來的能量都不把能量夾回 100。
  - `growth-cap-unchanged`：帶 `growth.energyMax` 的 PvE side 不開場景時，上述各路徑的結果與動工前逐位元相同（動工前先在 HEAD 對固定腳本記下數值寫成字面值）。
  - `deterministic-two-runs`：同曲同種子 `--scene serene` 跑兩次，事件序列 `deepEqual`。
  - `no-scene-no-keys`：不開場景沒有 `energyCapBonus` 鍵。
- [ ] **Step 2: 跑測試確認失敗**。
- [ ] **Step 3: 實作**。先寫 `capBonus` 並把各上限改成加上它（不開場景時 `capBonus = 0`，結果不變）；再寫 `lily` 分支與到期處理。百合的 `ok` 側篩法與生效步時停判斷用 `st = e.bar*16 + SF.lilySteps`。
- [ ] **Step 4: 跑測試**：`npm test`；`node tests/browser/match-golden.mjs`、`music-golden.mjs` PASS。
- [ ] **Step 5: Commit**：`feat(w18c): 引擎——能量上限加成與水晶百合（Task 3）`

---

### Task 4: 互動表、NOVA 與模擬玩家

**Files:**
- Create: `docs/construction/w18c-serene-guidance.md`（互動表＋施工裁決）
- Modify: `src/engine/novaAi.js`、`src/engine/playerAi.js`（仿 `onHack`）、`src/engine/match.js`（`sceneAct` card 成功後呼叫 `ai.onBless(track)`）
- Test: `tests/scene-serene.test.mjs`

**Interfaces:**
- Consumes: Task 2 的 `sceneBless`、Task 3 的 `sceneLily`。
- Produces: `ai.onBless(id: string)`：NOVA 對該軌被賜福的牌重新判定一次出手（沿用既有目標牌的判定與延遲，不新增亂數呼叫）；`playerAi` 同樣對自己那側。

- [ ] **Step 1: 互動表**。讀 `.claude/skills/card-design-review/SKILL.md`，把設計 §4.6 的表逐格回答（FAKE、跑車撞掉、共鳴／雙生、法則切換、CLEANSE／LUME／TIMESTOP／FOG／LOCK／REVERSE、STEAL、`energyMax`／FLOW、NOVA 施法），寫進 guidance；未決項標【待製作人】。
- [ ] **Step 2: 寫失敗測試**
  - `nova-reacts-to-bless`：固定種子，NOVA 該軌牌被賜福後在既有延遲窗內拍中（能量增加）；同種子重跑結果相同。
  - `nova-cast-with-extension`：能量延長中 NOVA 的施法決策不報錯，能量不超過 `100 + capBonus`。
  - `sim-runs`：`node tools/sim-nova.mjs full --human --runs 100 --scene serene --scene-kind mix` 無錯誤、`bannedSlap` 等躁動事件為 0。
- [ ] **Step 3: 實作**。`onBless` 仿 `onHack` 的簽名與呼叫位置，只對 `sceneBless.lanes` 含自己那側的軌呼叫。
- [ ] **Step 4: 跑測試**：`npm test`；`match-golden` PASS。
- [ ] **Step 5: Commit**：`feat(w18c): 互動表、NOVA／模擬玩家處理賜福（Task 4）`

---

### Task 5: 畫面——旗標、場景列、牌面、能量條、音效（不含 3D）

**Files:**
- Modify: `index.html`（約 8160～8165 行 `sceneName`／`sceneForce`、`sceneKindLabel`、`scenePreview`／`sceneGo` 的 serene 分支、事件訂閱 `sceneBless`／`sceneLily`／`energyCap`、`updateHud` 約 6242 行與 `#rvEn` 約 5255 行、`sfx`、CSS）
- Test: 新 `tests/browser/scene-serene.mjs`（結構照 `tests/browser/scene-dystopia.mjs`）

**Interfaces:**
- Consumes: Task 2～3 的事件。
- Produces:
  - 網址：`?scene=serene`、`&sceneKind=card|lily`。
  - CSS：`.card.blessed`（暖色光暈＋右上角 ✦ 圖示）、`.track.bless-aim`（預告軌邊的柔光，亮度隨預告進度 CSS 變數 `--bless-k` 0→1）、能量條容器寬度 = 原寬 × `(100 + capBonus) / 100`，填色比例相對目前上限；延長與縮回有 300 ms 過渡。
  - `sfx` 新類型：`blessHum`（預告環境音）、`blessChime`（降臨）、`blessTake`（拍中）、`blessFizzle`（落空）、`lilyGrow`、`lilyShatter`、`lilyPour`。
  - 場景列文字：`賜福・牌`／`賜福・百合`。

- [ ] **Step 1: 寫失敗測試**（`tests/browser/scene-serene.mjs`，`launchGame(DESKTOP, { url: GAME_URL + '?scene=serene&sceneKind=card' })`，用 `match.enqueue` 送事件）
  - 預告：`#sceneBar` 可見且文字含「賜福・牌」；預告軌有 `.bless-aim`。
  - 降臨：`.card.blessed` 恰一張；拍中後 `#enNum` 增加量 = 普通拍中 + 15。
  - 落空：沒有 `.blessed`、不出現錯誤橫幅。
  - 百合（`sceneKind=lily`）：`sceneLily` 後 `#enNum` 增加；能量 100 時 `.energy` 寬度變為原寬 × 1.2，64 步後恢復。
  - 減少動態（emulate `prefers-reduced-motion`）：無動畫 class，牌面仍換。
  - `?scene=neon` 的 `scene-car.mjs`、`?scene=dystopia` 的 `scene-dystopia.mjs` 仍通過。
- [ ] **Step 2: 跑測試確認失敗**：`BA_GPU=1 node tests/browser/scene-serene.mjs`。
- [ ] **Step 3: 實作**。`sceneName()` 改成認 `scene=(neon|dystopia|serene)`（霓虹行為不變）；serene 不載入任何 3D 模型（Task 6／7 再接）；`#sceneBar` 對 serene 顯示。`updateHud` 與 `rivalBoard` 的能量比例改除以 `100 + capBonus`（從 `match` 的 side 讀）。
- [ ] **Step 4: 驗收**：`npm test`、`node tests/browser/match-golden.mjs`、`BA_GPU=1 node tests/browser/scene-serene.mjs`、`scene-car.mjs`、`scene-dystopia.mjs`。
- [ ] **Step 5: Commit**：`feat(w18c): 賜福畫面接線——場景列、牌面光暈、能量條延長、合成音效（Task 5）`

---

### Task 6: 演出——靜謐人形轉頭與光束（預告與賜牌匯聚）

**Files:**
- Create: `src/sceneSerene.js`（UMD；純函式＋瀏覽器圖層 `BA.createSereneOverlay`）
- Modify: `src/bgWhite.js`（加 `bless(cue)`）、`index.html`（載入 script、依事件呼叫 `blessCue`）
- Test: 新 `tests/scene-serene-fx.test.mjs`

**Interfaces:**
- Produces:
  - `cue` 形狀：`{ phase: 'look' | 'beam' | 'converge' | 'release', k: number /* 0..1 */, x: number, y: number /* 螢幕 px，光束落點或匯聚目標 */ }`。
  - `bgWhite.bless(cue)`；`BA.createSereneOverlay(canvas, { quality }) → { bless(cue), setActive(on), resize(w, h), destroy() }`（其他主題用，線稿人形 `figure-*-lines.js` 延遲載入，只在 `?scene=serene` 時）。兩者共用同一個 `cue`。
  - 純函式：`BA.sereneStepK(step: number, fromStep: number, toStep: number) → number`（夾在 0..1）、`BA.sereneBeamLevel(k: number) → number`（0..1，單調遞增，`(0) === 0`、`(1) === 1`）。

- [ ] **Step 1: 寫失敗測試**：`sereneStepK` 端點與夾值；`sereneBeamLevel` 單調（k 取 0..1 等距 21 點）、端點；`cue.phase` 各值對 `bless()` 的呼叫在 Node 用假 canvas 不拋錯（只測純函式與參數檢查）。
- [ ] **Step 2: 跑測試確認失敗**，實作純函式至通過。
- [ ] **Step 3: `bgWhite.bless(cue)`**：預告期間（`look`／`beam`）人形必須處於組裝完成的 HOLD，必要時延後下一次拆解；轉頭目標偏向鏡頭（沿用 `figMotion.js` 的 `headTurn` 彈簧，不新增位移區域）；`beam` 畫一道光束到 `(x, y)`，亮度 = `sereneBeamLevel(k)`；`converge`／`release` 粒子匯聚到 `(x, y)` 再散開。其他主題改走 `createSereneOverlay`。
- [ ] **Step 4: 接線**：`scenePreview(serene)` 起每幀以 `sereneStepK(curStep(), 預告起步, 事件小節起步)` 呼叫 `blessCue`；賜牌的 `(x, y)` 取預告軌頂牌元素中心（在 rAF 內讀版面，不在事件處理中讀）；降臨時 `converge` → `release`；落空時只 `release`。減少動態：不呼叫 `bless`，只留 Task 5 的軌邊柔光。
- [ ] **Step 5: 驗收**：`npm test`；`BA_GPU=1 node tests/browser/scene-serene.mjs`（加：靜謐主題與霓虹主題各截一張預告中途圖到 `BA_OUT_DIR`，確認光束、人形出現；`?scene=neon` 不載入 serene 圖層）。把截圖交製作人看。
- [ ] **Step 6: Commit**：`feat(w18c): 靜謐人形轉頭與光束演出（Task 6）`

---

### Task 7: 演出——水晶百合（等 Meshy 模型）

> **前置條件：** 製作人提供 Meshy 生成的水晶百合 OBJ（規格見設計 §6）並確認商用授權。沒有模型時，本 Task 不開始；Task 1～6 與 8 不受影響。

**Files:**
- Create: `assets/models/prop-lily.js`（`BA.propModels.LILY`，≤ 1 MB，面數約 2～3 萬）
- Modify: `src/sceneSerene.js`（百合粒子）、`index.html`（`sceneLily` 的演出、能量條注入動畫）、`tools/car-model.py`／`tools/build-car-model.mjs`（只在需要時加選項，不改預設）
- Test: `tests/scene-serene-fx.test.mjs`

**Interfaces:**
- Produces:
  - `BA.sampleLilyParticles(model, n: number, seed: number) → Float32Array`（長度 `n * 3`，在模型表面依面積加權取樣，同種子同結果）。
  - `BA.lilyGrowK(tSec: number) → number`（0→1，2 秒內單調；`(0) === 0`、`(2) === 1`）。
  - `BA.lilyShardPos(from: number[3], to: number[3], k: number) → number[3]`（碎片沿弧線飛向能量條，`k=0` 在 `from`、`k=1` 在 `to`）。
  - 時間軸：長出 `lilyGrowSec`、展示 `lilyShowSec`、碎裂注入 `lilyPourSec`；碎片抵達能量條的那一幀對齊 `sceneLily` 事件的 `at`，能量條在那一刻亮起並（`ext > 0` 時）開始延長動畫；延長到期收束動畫對齊 `energyCap { until: 0 }`。

- [ ] **Step 1: 模型轉檔**：用 `blender -b --factory-startup -P tools/car-model.py -- <obj> $SP/lily …` 產出，再以 `tools/build-car-model.mjs` 產 `assets/models/prop-lily.js`；看預覽圖確認花瓣分明。面數與檔案大小寫進 guidance。
- [ ] **Step 2: 寫失敗測試**：`sampleLilyParticles` 同種子兩次逐位元相同、不同種子至少 5% 點不同、點數正確、所有點落在模型包圍盒內；`lilyGrowK` 端點與單調；`lilyShardPos` 端點。
- [ ] **Step 3: 實作**至通過，再接圖層：中央長出（粒子由內而外堆疊成百合）→ 展示（輕微旋轉、折光）→ 碎裂成碎片粒子飛向 `#enFill`（取其螢幕座標）。
- [ ] **Step 4: 驗收**：`npm test`；`BA_GPU=1 node tests/browser/scene-serene.mjs`（加：百合事件期間超過 25 ms 的幀 ≤ 3；`?scene=serene` 以外不載入模型）。連拍長出、展示、碎裂、注入四張截圖交製作人看。
- [ ] **Step 5: Commit**：`feat(w18c): 水晶百合演出——粒子長出、碎裂注入能量條（Task 7）`

---

### Task 8: sim 量測、驗收、文件

**Files:**
- Modify: `docs/construction/w18c-serene-guidance.md`（sim 結果）、`docs/acceptance-tests.md` §C、`docs/design/scene-fx-proposal.md`（Q15 改為已裁決並指向設計）、`docs/design/w18c-serene-blessing-design.md` §7（改為「同種子兩次一致的確定性測試，不另開 golden fixture」）
- Create: `docs/handoff-w18c-serene.md`

- [ ] **Step 1: sim**：`node tools/sim-suite.mjs` 取基準；再分別跑 `--scene serene --scene-kind card`、`lily`、`mix`。把 none 對 serene 的全曲目中位數差記進 guidance；**不調任何數值**，差超過 ±5 就標出來交製作人（`w10e-guidance.md` §3）。數字全標【推測】。
- [ ] **Step 2: 全面驗證**：`npm test`；`node tests/browser/match-golden.mjs`、`music-golden.mjs`（逐位元不變）；`BA_GPU=1` 跑 `scene-serene.mjs`、`scene-car.mjs`、`scene-hummer.mjs`、`scene-dystopia.mjs`。
- [ ] **Step 3: 文件**：handoff 寫清楚怎麼開（`?scene=serene[&sceneKind=card|lily][&split=pve]`）、規則一頁、已知限制（動態沒人在實機看過、Meshy 授權、時序數值皆【推測】、躁動 Task 7 要 merge 同步）；驗收項加到 `acceptance-tests.md` §C。
- [ ] **Step 4: Commit**：`docs(w18c): sim 量測、handoff、驗收項（Task 8）`
