# W24 新手教學與設定頁 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 教學改用節奏模式並縮短；少見機制改成「對戰中一行提示 → 結算新發現（示範＋小練習）→ 機制圖鑑」；設定頁難度看得懂；結算依輸贏建議升降難度或先做延遲校正。

**Architecture:** 純播放層與流程，不動引擎規則。可在 Node 測的純邏輯（機制表、難度建議判斷、難度白話描述）放新檔 `src/onboard.js`（UMD，掛 `BA`）；畫面與教學腳本在 `index.html`，沿用現有 `#coach` 逐步腳本（`TUT1`／`TUT2`、`place()`、`goStep()`、`tutEvent()`）。示範與小練習都用同一套教學執行環境跑（`startTutorial` 泛化成 `startCoachRun(steps, opts)`），不另做影片或獨立畫布。

**Tech Stack:** 原生 JS（無打包）、Node `node:test`、Playwright 瀏覽器測試（`tests/browser/*.mjs`，`BA_GPU=1`）。

**Spec:** `docs/design/w24-onboarding-settings.md`

## Global Constraints

- 文件與註解用繁體中文；說明白話。
- 不改引擎規則；`npm test` 全過；`node tests/browser/match-golden.mjs` 既有情境逐位元不變（教學不寫回放、不進 golden）。
- 新的 `profile` 欄位「用到才設」；舊存檔缺欄位＝預設值（沒看過、沒做過）。
- 動畫只動 transform／opacity（120Hz 規則）；三主題（dystopia／neon／white）都要截圖確認。
- 數字標【推測】者集中在 `src/onboard.js` 的 `BA.ONBOARD_CFG`，不散落。
- 每完成一個 Task 就 commit；不推送（推送合併等製作人說）。

## 與設計的差異（主控裁決）

- 設計 §6 的「結算畫面上約 5 秒、重複播放的引擎示範」改為：結算畫面列出新機制，按「看示範」後在**遊戲畫面**用教學執行環境播放約 5 秒示範（可重播），播完回結算。理由：結算畫面沒有牌桌與 3D 相機，要在結算上直接演，得另做一套縮小版牌桌；沿用教學執行環境，示範、練習、圖鑑共用同一套，三主題自動正確。代價：玩家要多按一下才看得到示範。

## Review Focus

- **教學中途離開再進來**：狀態（`world.rhythm`、慢速譜、`tut.active`、`#coach`）要乾淨重設，正式對戰不得殘留教學的慢速譜或腳本——在 Task 1 加「教學中離開→開正式對戰，`STEP` 與譜面是正式的」測試。
- **輸入延遲設很大**（例如藍牙 200 ms）時，教學的踩拍步不能永遠過不了：連續 5 次沒踩到就放寬到「拍中即過」並建議做延遲校正——Task 2 測。
- **舊存檔**（`tut1/tut2` 已完成、沒有 `mechSeen`／`levelHist`）打開不報錯、不被強迫重玩——Task 6／Task 8 測。
- **難度建議不要每場都跳**：拒絕後要冷卻；每日挑戰、教學、雙人、線上不跳——Task 7 單元測。
- **示範／練習從結算畫面進去再出來**要回到同一個結算畫面（不重新結算、不重複發獎勵）——Task 4 測。

---

### Task 1: 教學執行環境改用節奏模式（慢速）

**Files:**
- Modify: `index.html`（`startTutorial`、`place()`、`tutEvent`、`rhythmEvent`、`startSong` 的 `/^tut/` 例外、法則標籤位置 CSS）
- Create: `charts/tutorial.js`（教學用慢速譜，登錄於 `charts/manifest.js`；或在 `index.html` 由 `PRACTICE_CHART` 複製改 `bpm` 產生——擇一，見 Step 3）
- Test: `tests/browser/tutorial-rhythm.mjs`

**Interfaces:**
- Produces: `startCoachRun(steps, { id, title, chart, rival, onExit })`（取代 `startTutorial` 的內部實作；`startTutorial(1|2)` 改成呼叫它）；`place(id, prev, top)` 放牌時把頂牌 `t0` 設成現在、`step` 設成目前步，並畫拍擊點光環（同 `renderDeal` 的節奏模式路徑）；`tutEvent` 會收到 `{ type: 'rhythm', kind, id }`（kind＝onbeat／off／hold／holdFail／fever）；新的 expect 產生器 `onBeatIs(id)`、`holdOk(id)`。

- [ ] **Step 1: 寫失敗的瀏覽器測試** `tests/browser/tutorial-rhythm.mjs`：
  - 開教學 1（`startTutorial(1)`），斷言 `match.world.rhythm` 存在、`STEP` 對應教學慢速 BPM（`BA.ONBOARD_CFG.tutBpm`，預設 90）。
  - 在教學步驟放一張雙生牌（`place`），斷言牌上有 `.rb-ring`；在 `t0 + 1 拍` 送 keydown，斷言 `tutEvent` 收到 `{ type: 'rhythm', kind: 'onbeat' }`。
  - 斷言法則標籤（`#lawPill` 或畫面下方法則膠囊）與 `#coach` 的 `getBoundingClientRect` 不重疊。
  - 教學中按「離開教學」→ 開正式對戰 `startMatch('full')`，斷言 `STEP` ＝ full 的拍長、`tut.active === false`。
- [ ] **Step 2: 跑測試確認失敗**：`BA_GPU=1 node tests/browser/tutorial-rhythm.mjs` → 斷言 `world.rhythm` 失敗。
- [ ] **Step 3: 實作**：`startCoachRun` 設 `match.world.rhythm = BA.rhythmInit(null)`、`setSong(慢速譜)`；慢速譜用 `PRACTICE_CHART` 深拷貝、`bpm = BA.ONBOARD_CFG.tutBpm`（不新增譜檔，免得進選曲）；`place` 補 `t0`／`step`／光環；`rhythmEvent` 開頭轉發 `tutEvent({ type: 'rhythm', kind: e.kind, id: e.track })`（只在 `state.mode === 'tut'`）；`startSong` 拿掉 `/^tut/` 例外（教學的實戰練習也用節奏模式）；法則膠囊在 `#coach` 顯示時上移到 coach 上方。
- [ ] **Step 4: 跑測試確認通過**，並跑 `node tests/browser/rhythm-mode.mjs`、`node tests/browser/match-golden.mjs`（逐位元不變）。
- [ ] **Step 5: Commit** `feat(w24): 教學執行環境改用節奏模式（慢速譜、光環、律動事件轉發）`

### Task 2: 教學 1「節奏與雙生」重寫

**Files:** Modify `index.html`（`TUT1`）；Modify `tests/browser/full-flow.mjs`（機器人會依 expect 類型在拍擊點出手、長按到頂放開）；Test `tests/browser/tutorial-rhythm.mjs`（新增情境）

**Interfaces:** Consumes Task 1 的 `place`、`onBeatIs`、`holdOk`、`startCoachRun`。

- [ ] **Step 1: 失敗測試**：`tutorial-rhythm.mjs` 新增「教學 1 共 6 步」：步驟文字依設計 §5（新牌殘影與雙生／踩拍／長按／法則／陷阱／30 秒練習）；踩拍步：拍歪→`#cHint` 顯示「早了一點／晚了一點」且不過關，踩準→過關；**連續 5 次沒踩到**→放寬為拍中即過，並在提示裡建議延遲校正（`BA.ONBOARD_CFG.tutBeatGrace = 5`）；長按步：放太早不過、到頂放開過、按太久顯示溢出提示不過。
- [ ] **Step 2: 跑確認失敗。**
- [ ] **Step 3: 改寫 `TUT1`** 為 6 步；刪掉過時的「主歌稀疏、漸強變密、副歌三軌同時落牌」；第 6 步實戰練習用節奏模式、跑慢速譜，練習中第一次 FEVER 時 `coachSay` 說明 FEVER。更新 `full-flow.mjs` 的機器人：步驟 expect 是 `onBeatIs` 時在 `t0 + 1 拍` 出手，`holdOk` 時再按住到放開點。
- [ ] **Step 4: 跑** `tutorial-rhythm.mjs`、`full-flow.mjs` 通過。
- [ ] **Step 5: Commit** `feat(w24): 教學 1 重寫（節奏與雙生，6 步）`

### Task 3: 教學 2「對戰 NOVA」重寫

**Files:** Modify `index.html`（`TUT2`、`runLiveTutorial`）；Modify `tests/browser/full-flow.mjs`；Test `tests/browser/tutorial-rhythm.mjs`

**Interfaces:** Consumes Task 1。甩牌示範：教學 2 的 `startCoachRun` 設 `match.world.flick = BA.flickInit('easy')`；放一張帶 `flick: 方向` 的目標牌讓玩家拍中→扇形→方向鍵；「NOVA 也會甩你」用 `match.input(1, …)` 不可行（NOVA 甩牌在 `aiInput`），改用腳本直接在玩家那一軌顯示牌背（呼叫畫面函式 `flickHoverStart(track, false)` → `flickSlam`）並在說明裡講——**只是畫面示範，不經引擎**。

- [ ] **Step 1: 失敗測試**：教學 2 共 5 步（共鳴＋能量牌／能力卡選第一張、霧化、干擾吸收擋預告／甩牌：拍中→扇形→方向鍵→NOVA 那一軌被蓋＋被蓋示範／FEVER 示範：腳本讓玩家連續踩拍進 FEVER，說明三個好處／實戰簡單 NOVA）；甩牌步斷言收到引擎 `flick` 事件且 `NV().flickCover` 有值。
- [ ] **Step 2: 跑確認失敗。**
- [ ] **Step 3: 改寫 `TUT2`**；實戰（`runLiveTutorial('tut2')`）用 `novaLevel: 'easy'`、節奏模式。更新 `full-flow.mjs` 機器人處理甩牌步（拍中後按推薦方向鍵）。
- [ ] **Step 4: 跑** `tutorial-rhythm.mjs`、`full-flow.mjs`、`demo.mjs`（`#tutDemoLink` 這時移到圖鑑，見 Task 6——本 Task 先保留連結，Task 6 再改測試）通過。
- [ ] **Step 5: Commit** `feat(w24): 教學 2 重寫（對戰 NOVA，5 步：共鳴、能力卡、甩牌、FEVER、實戰）`

### Task 4: 機制表＋對戰中一行提示＋結算「這局新發現」

**Files:**
- Create: `src/onboard.js`（`BA.ONBOARD_CFG`、`BA.MECHS`、`BA.mechFromEvent`）；Test `tests/onboard.test.mjs`
- Modify: `index.html`（載入 `src/onboard.js`；事件掛勾；結算 `#rNew` 區塊；示範與練習入口）
- Test: `tests/browser/mech-tips.mjs`

**Interfaces:**
- Produces（`src/onboard.js`）：
  - `BA.MECHS`：`{ [id]: { name, tip, desc, taughtIn? } }`，id 至少：`swap`、`joker`、`law-STAR`、`law-PAIR10`、`law-THREE`、`judge`、`overflow`、`covered`、`scene-car`、`scene-hummer`、`scene-hack`、`scene-police`、`scene-lily`、`scene-hush`、`pet`、`ult`；`taughtIn: 1|2` 表示教學已教（圖鑑直接解鎖：雙生、踩拍、長按、法則 SEVEN、陷阱、能量、共鳴、能力卡、甩牌、FEVER）。
  - `BA.mechFromEvent(e, side)` → 機制 id 或 `null`（純函式：例 `e.type === 'slapResult' && e.grade === 'late'` → `'judge'`；`e.type === 'rhythm' && e.kind === 'holdFail' && !e.early` → `'overflow'`；`e.type === 'flickCover' && e.side === 0` → `'covered'`；`e.type === 'law'` 依 `e.law` → `'law-…'`；換位／鬼牌／場景／寵物依既有事件名）。
- Produces（index.html）：`mechSeen(id)`（寫 `profile.mechSeen[id] = true`，回傳是否第一次）、`RUN_NEW`（這局第一次碰到的 id 陣列）、`startMechDemo(id)`、`startMechDrill(id)`（都用 `startCoachRun`，`onExit` 回到結算畫面且不重新結算）。

- [ ] **Step 1: 失敗的單元測試** `tests/onboard.test.mjs`：`mechFromEvent` 對上列每種事件回傳正確 id、對無關事件回傳 `null`；`BA.MECHS` 每項都有 `name`／`tip`／`desc`，`tip` ≤ 24 字。
- [ ] **Step 2: 跑** `node --experimental-websocket --test tests/onboard.test.mjs` → 失敗（模組不存在）。
- [ ] **Step 3: 實作 `src/onboard.js`**（UMD，同 `src/rhythm.js` 寫法）；`index.html` 在 `onSideEvent` 呼叫 `mechFromEvent`，第一次時用 `popAbility(tip, 'info')` 顯示一行提示（不暫停）、加入 `RUN_NEW`；結算畫面（`finish()` 之後）新增 `#rNew` 區塊：每項 `name`、`desc`、按鈕「看示範」「練習一下」。示範與練習的步驟腳本放在 `MECH_DEMOS[id]`／`MECH_DRILLS[id]`（index.html，沿用 `place`／expect 寫法；每個示範約 5 秒自動播放、每個練習 1～3 張牌做對才算過）。
- [ ] **Step 4: 跑單元測試通過；寫並跑** `tests/browser/mech-tips.mjs`：對戰中觸發換位與按太久 → 一行提示出現一次（第二局不再出現）→ 結算 `#rNew` 列出兩項 → 按「練習一下」完成 → 回到同一結算畫面、金幣不重複發。
- [ ] **Step 5: Commit** `feat(w24): 機制表、對戰中一行提示、結算「這局新發現」（示範＋練習）`

### Task 5: 看狀況重提

**Files:** Modify `src/onboard.js`（`BA.mechStruggle(counts)`）、`index.html`；Test `tests/onboard.test.mjs`、`tests/browser/mech-tips.mjs`

**Interfaces:** Produces `BA.mechStruggle(counts)` → 需要重提的機制 id 陣列；`counts`＝這局各機制的出錯次數（`overflow`：按太久次數；`covered`：被蓋後拍錯次數；`judge`：LATE 次數）；門檻 `BA.ONBOARD_CFG.struggleAt = 3`【推測】。

- [ ] **Step 1: 失敗測試**：`mechStruggle({ overflow: 3 })` → `['overflow']`；`{ overflow: 2 }` → `[]`；已在這局重提過的不再重提（`counts` 帶 `re: { overflow: true }`）。
- [ ] **Step 2: 跑確認失敗。**
- [ ] **Step 3: 實作**：對戰中累計出錯次數，達門檻再顯示一次提示；結算時重提過的機制在 `#rNew` 以「建議練習」標出（即使不是第一次碰到）。
- [ ] **Step 4: 跑測試通過。**
- [ ] **Step 5: Commit** `feat(w24): 同一機制一直出錯時重提並建議練習`

### Task 6: 機制圖鑑（特訓選單）

**Files:** Modify `index.html`（特訓選單：「核心戰術圖解」入口改「機制圖鑑」；新 screen `#codex`）；Modify `tests/browser/demo.mjs`；Test `tests/browser/mech-tips.mjs`

**Interfaces:** Consumes Task 4 的 `BA.MECHS`、`profile.mechSeen`、`startMechDemo`、`startMechDrill`。

- [ ] **Step 1: 失敗測試**：圖鑑列出全部機制；`taughtIn` 的與 `mechSeen` 的顯示名稱、說明與兩個按鈕；其他顯示「？？？」；舊的戰術圖解（`openDemo`）作為圖鑑第一項「核心戰術圖解」保留可開；舊存檔（沒有 `mechSeen`）開圖鑑不報錯。
- [ ] **Step 2: 跑確認失敗。**
- [ ] **Step 3: 實作** `#codex` 畫面；教學 1 第 1 步的 `#tutDemoLink` 改指向圖鑑；`demo.mjs` 改測新入口。特訓選單在 `profile.tut1 && profile.tut2 && !profile.tutV2` 時顯示「教學已更新」標籤（完成新教學設 `profile.tutV2 = true`）。
- [ ] **Step 4: 跑** `mech-tips.mjs`、`demo.mjs`、`full-flow.mjs` 通過；三主題截圖確認。
- [ ] **Step 5: Commit** `feat(w24): 機制圖鑑（取代戰術圖解入口，未見過顯示？？？）`

### Task 7: 難度建議（結算）

**Files:** Modify `src/onboard.js`（`BA.levelAdvice`）、`index.html`（`renderLevelHint` 改寫、`profile.levelHist`）；Test `tests/onboard.test.mjs`、`tests/browser/level-hint.mjs`

**Interfaces:** Produces `BA.levelAdvice(hist, run)` → `{ action: 'down'|'up'|'latency'|null, to? }`。
- `hist`：`{ level, streakLoss, streakWin, songLoss: { [chartId]: n }, declinedAt? }`（同一難度的連輸／連贏，換難度歸零）。
- `run`：`{ kind, level, chartId, win, score, novaScore, onBeat, rhythmHits, hits, judged }`。
- 規則（數字在 `BA.ONBOARD_CFG`，【推測】）：`kind` 不是 `'match'`（每日、教學、雙人、線上）→ `null`；節奏模式且 `onBeat/(onBeat+off) < 0.10` 且拍中率 ≥ 0.60 → `'latency'`；`streakLoss ≥ 3` 或 `songLoss[chartId] ≥ 3` → `'down'`（已是 easy → `null`）；拒絕後要再多輸 3 場（`declinedAt`）才再問；`streakWin ≥ 3` 且 `score ≥ 1.3 × novaScore` → `'up'`（已是 hell → `null`）。

- [ ] **Step 1: 失敗測試**（`tests/onboard.test.mjs`）：上列每條規則各一組正例與反例；每日挑戰永遠 `null`；拒絕冷卻；`latency` 優先於 `down`。
- [ ] **Step 2: 跑確認失敗。**
- [ ] **Step 3: 實作** `levelAdvice`；`index.html` 結算後更新 `profile.levelHist`（用到才設），`renderLevelHint` 依結果顯示「要不要改成〇〇難度？」（一鍵切換＋「不用」）或「先做延遲校正」（按鈕打開設定頁的延遲校正）。取代原本只在簡單→普通、只問一次的提示（`NORMAL_HINT_WINS`／`normalHintSeen` 保留讀取相容但不再使用）。
- [ ] **Step 4: 跑單元測試；寫並跑** `tests/browser/level-hint.mjs`：連輸 3 場跳降級建議、按「不用」後第 4 場不跳、第 6 場再跳；踩拍率 < 10% 時跳延遲校正。
- [ ] **Step 5: Commit** `feat(w24): 結算依輸贏建議升降難度，或先做延遲校正`

### Task 8: 設定頁難度卡片＋清理＋教學後第一次流程

**Files:** Modify `src/onboard.js`（`BA.levelCard(level)`）、`src/config.js`（`BA.novaDescribe` 去掉同軌間隔、保留技術數字給「詳細」）、`index.html`（設定頁難度區、主題標籤、`?dev=1` 才顯示一鍵解鎖、教學後流程、舊玩家延遲提示）；Test `tests/onboard.test.mjs`、`tests/browser/settings-level.mjs`

**Interfaces:** Produces `BA.levelCard(level)` → `{ fit, rows: [[標籤, 白話]], details }`；白話依 `BA.novaProfile(level)`、`BA.RHYTHM_CFG.novaOnBeat`、`BA.FLICK_CFG.rate`、`BA.swapTier(level, 5)`、`BA.CONFIG.coins.levelMult` 產生（數字改了文字跟著變）。`fit` 文案（設計 §7）：easy「第一次玩、還在熟悉規則」、normal「規則都懂、想要有來有往」、hard「踩拍穩定、能應付干擾」、hell「每拍都準、想挑戰極限」。

- [ ] **Step 1: 失敗測試**：`levelCard` 四級都有 `fit` 與 4 列白話（NOVA 準度／速度、干擾、換位、金幣）；白話不含「延遲 0.」這類技術字；`details` 含命中率與延遲；`novaDescribe` 不再出現「同軌落牌間隔」。瀏覽器：設定頁四張卡、「詳細」可展開、註明每日挑戰固定普通；主題標籤沒有「原型」「原版」；無 `?dev=1` 看不到一鍵解鎖；新存檔走完教學 2 → 出現選難度（預設簡單）→ 延遲校正（可略過）→ 主選單；舊存檔（`tut2` 完成、沒有 `latencyPrompted`）開第一場對戰前提示一次延遲校正。
- [ ] **Step 2: 跑確認失敗。**
- [ ] **Step 3: 實作。**
- [ ] **Step 4: 跑** `tests/onboard.test.mjs`、`settings-level.mjs`、`full-flow.mjs` 通過；三主題截圖。
- [ ] **Step 5: Commit** `feat(w24): 設定頁難度卡片、清理過時說明、教學後選難度與延遲校正`

### Task 9: 收尾——整合測試、文件

**Files:** Modify `docs/acceptance-tests.md`（W24 §C 驗收項）、`docs/handoff-construction.md`（W24 一列）；Test：全部

- [ ] **Step 1: 跑** `npm test`、`node tests/browser/match-golden.mjs`（逐位元不變）、`full-flow.mjs`、`tutorial-rhythm.mjs`、`mech-tips.mjs`、`level-hint.mjs`、`settings-level.mjs`、`demo.mjs`、`rhythm-mode.mjs`、`two-player.mjs`、`lan-mp.mjs`。
- [ ] **Step 2: 新存檔從頭走一遍**（Playwright）：教學 1 → 教學 2 → 選難度 → 校正 → 第一場對戰 → 結算新發現 → 練習 → 圖鑑，三主題截圖，對照設計 §5～§8 逐項確認。
- [ ] **Step 3: 寫驗收項與交接列**（標【推測】的數字列出待試玩）。
- [ ] **Step 4: Commit** `docs(w24): 驗收項與交接`
