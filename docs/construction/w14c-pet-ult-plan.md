# W14c 寵物奧義 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 四隻寵物在 Lv3 各有一招奧義：場內集滿計量才能放、一場一次、演出那一小節雙方停發、四種壓倒性／絕對防禦效果、毛筆字演出。

**Architecture:**
- 規則全在 `src/engine/match.js`：計量、發動、停發、效果。引擎只吐事件（`ultGauge`／`ultGo`／`ultLand`／`ultEnd`），畫面在 `index.html` 訂閱。
- 新輸入 `{type:'ult', slot}` 走 `match.input`，回放碼 `U`／`V`。
- 新狀態欄位「用到才設」：沒有 Lv3 寵物時 `snapshot()` 不變，既有 golden 逐位元不變。

**Tech Stack:** 瀏覽器原生 JS（UMD 引擎）、Node test runner、Playwright、potrace 產生的 SVG。

**Spec:** `docs/design/w14c-pet-ult-design.md`

## Global Constraints

- 只在對 NOVA 單人 PvE：`!P2 && rivalOn()`；雙人、線上、每日挑戰不出現。
- 計量只有兩個來源：拍中（PERFECT＞GOOD）、被 NOVA 干擾或竊取（`controlFx`、STEAL、SKIM 命中）；不靠時間；被誘餌、預警、吸收、反射擋下的不算。
- 一場一次，兩格擇一：放了任一隻，兩隻都用掉。
- 第 8 小節前不能放；曲子剩不到 2 小節不能放。
- 停發：按下後下一小節開頭起 16 步，雙方都不發新牌；牌桌上已有的牌照常可拍。被停掉的落點不算漏拍。
- 效果從停發小節結束那一步（`land`）起算：曙光聖域 64 步、全蝕 32 步、斷界 16 步、焚天 32 步【推測，sim 校正】。
- 全蝕、斷界、焚天不是控制：無視 NOVA 的免疫與預警，也不讓 NOVA 進入免疫。
- 亂數：不新增 `erng` 鍵、不改既有取用順序。
- 按鍵：R＝第 1 格、T＝第 2 格；手機點寵物晶片。
- 平衡：Lv3＋奧義（smart）下 `sim-suite` 11 曲中位數在 80／50／25／10 ±5。超標先調計量，不先砍效果。
- 效能：120Hz＋DPR 2 下演出不得有 > 50 ms 的幀；只動 transform／opacity，字圖與光暈開局預建。

## Review Focus

1. 停發小節與共鳴停牌（`world.holdUntil`）、TIMESTOP（`side.stopUntil`）、場景事件重疊：發牌不可重複或補發錯亂；`heldDeal` 不可在停發後被補出。
2. 斷界期間 NOVA 已排好的拍牌決策（`novaAi` 佇列）：到期時要被取消，不能得分，也不能斷 NOVA 連擊（比照靜默）。
3. 全蝕時 NOVA 有排隊中的施法（`nova.cast`）：取消、不退能量；全蝕期間 `aiScore` 不能加能量，但 NOVA 連擊和得分照常。
4. 曙光聖域期間 NOVA 的 STEAL／SKIM 反彈：STEAL 反彈到 NOVA 身上走 `cast()` 的 NOVA 分支，玩家拿到能量；不能無限反彈（反彈回去的 `reflected=true` 不再反彈）。
5. 回放：舊回放沒有 `U`／`V`，逐位元不變；新回放重播與原場相同（含奧義）。

---

### Task 1: 資料與設定

**Files:**
- Modify: `src/pets.js`（四隻 def 加 `ult`）
- Modify: `src/engine/match.js:725-731`（`petFallbackById` 同步加 `ult`）
- Modify: `src/config.js`（`CONFIG.ult`）
- Test: `tests/pet-ult.test.mjs`（新）

**Interfaces:**
- Produces:
  - `def.ult = { id: 'SANCT'|'ECLIPSE'|'SEVER'|'BURN', name: '曙光聖域'|'全蝕'|'斷界'|'焚天', steps: 64|32|16|32 }`：LUME→SANCT、NOCT→ECLIPSE、REND→SEVER、SCORCH→BURN。
  - `CONFIG.ult = { max: 100, perfect: 2, good: 1, hitBy: 12, minBar: 8, endGuardBars: 2, pauseSteps: 16 }`（計量數字【推測】，Task 7 校正）。

- [ ] **Step 1:** 寫測試 `pet-ult data`：四隻 `BA.petById(id).ult.id` 等於上列；`BA.CONFIG.ult.max === 100`。
- [ ] **Step 2:** `node --experimental-websocket --test tests/pet-ult.test.mjs`。Expected：FAIL。
- [ ] **Step 3:** 加資料與設定。
- [ ] **Step 4:** 跑測試。Expected：PASS。
- [ ] **Step 5:** commit `feat(w14c): 奧義資料與設定`。

### Task 2: 計量

**Files:**
- Modify: `src/engine/match.js`（init 建 `side.ult`；`hit()` 加計量；`cast()` 人類被命中時加計量）
- Test: `tests/pet-ult.test.mjs`

**Interfaces:**
- Consumes: Task 1 的 `def.ult`、`CONFIG.ult`。
- Produces:
  - `side.ult = { g: 0, used: false }`：只在單人局、任一隻寵物 `level === 3` 時建立（init 時判斷）。
  - `function ultGain(D, n)`：夾到 `max`；值變了才 emit `{type:'ultGauge', side, g, full}`。
  - `api.ultSlots(sideIdx)` → `[{slot, id, ult}]`：可放的 Lv3 寵物清單（畫面用）。

- [ ] **Step 1:** 寫測試：
  - 沒寵物或 Lv1／Lv2 寵物：`snapshot().sides[0].ult === undefined`。
  - LUME Lv3：PERFECT 一次 `g === CONFIG.ult.perfect`；GOOD 一次 `+good`。
  - NOVA `cast(1,0,'FOG')` 命中後 `+hitBy`；玩家 `shield` 擋下時不加。
  - 夾到 100。
  - 寫法參考 `tests/scene-hush.test.mjs` 建局方式。
- [ ] **Step 2:** 跑。Expected：FAIL。
- [ ] **Step 3:** 實作。
- [ ] **Step 4:** 跑本檔與 `npm test`。Expected：PASS，既有全過。
- [ ] **Step 5:** commit `feat(w14c): 奧義計量`。

### Task 3: 發動、停發、四種效果

**Files:**
- Modify: `src/engine/match.js`：
  - `api.input` 加 `act.type === 'ult'` → `ultFire(slot)`。
  - `consume()` 停發。
  - `advance()` 到 `land` 套效果、到期收尾。
  - `cast()` 曙光反彈。
  - `aiInput()` 斷界取消。
  - `aiScore()` 焚天、全蝕。
  - novaAi env 加 `ultSever`。
- Modify: `src/engine/novaAi.js:23`（被斷界的步不算漏拍）
- Test: `tests/pet-ult.test.mjs`

**Interfaces:**
- Produces:
  - `world.ultPause = { from, to }`（用到才設）。
  - `side.ult` 加欄位 `{ id, slot, land, until }`。
  - NOVA 欄位 `nova.ultEclipse`／`nova.ultSever`／`nova.ultBurn`（各為 until 步，用到才設）。
  - `side.ultSanct`（until 步）。
  - 事件：
    - `ultGo {side, slot, id, from, land}`：按下時。
    - `ultLand {side, id, until}`：效果落地。
    - `ultEnd {side, id}`：到期。
    - `ultDenied {side, why}`，`why` 為 `'gauge'|'used'|'early'|'late'|'slot'`。
  - 曙光反彈用 `cast` 結果 `'sanct'`。

- [ ] **Step 1:** 寫測試（每項一個 test）：
  - 未滿、第 8 小節前、剩 < 2 小節、已用過、空格：都出 `ultDenied` 且狀態不變。
  - 放了 slot 0 之後，slot 1 也被拒（`used`）。
  - 停發：`from..to` 之間餵 `deal`／`rdeal`，兩邊 tops 不變、沒有 miss、NOVA 連擊不斷。
  - 曙光：按下時解除玩家 FOG；`land` 後 NOVA `cast(1,0,'LOCK')` → NOVA 被鎖（或因免疫被抵抗），玩家無 lock；STEAL 反彈後玩家能量增加；`reflected` 不再反彈。
  - 全蝕：`land` 時 NOVA 能量 0、`nova.cast` 被取消；期間 `aiScore('hit')` 能量不增、分數照加；到期後恢復。
  - 斷界：期間 `aiInput slap` 無效果、不標 slapped；NOVA deal 覆蓋未拍目標牌不斷連擊。
  - 焚天：期間 NOVA 拍中分數不變、連擊照加。
- [ ] **Step 2:** 跑。Expected：FAIL。
- [ ] **Step 3:** 實作（停發用 `world.ultPause`，在 `consume` 的 deal／rdeal 開頭判斷 `e.step` 落在區間就略過，並清 `heldDeal`）。
- [ ] **Step 4:** 跑本檔與 `npm test`。Expected：PASS。
- [ ] **Step 5:** commit `feat(w14c): 奧義發動、停發與四種效果`。

### Task 4: 回放、模擬玩家、sim 參數、golden

**Files:**
- Modify: `src/replay.js:57-58`（碼 `U`＝slot 0、`V`＝slot 1）
- Modify: `src/engine/playerAi.js`（`pp.ult`：`'first'` 一可放就放；`'smart'` NOVA 能量 ≥ 60 或玩家被控制時才放）
- Modify: `tools/sim-nova.mjs`（`--pet-ult`、`--ult-policy first|smart`；輸出計量集滿小節的中位數與 p25／p75）
- Modify: `tools/sim-suite.mjs`（轉傳上述參數）
- Modify: `tests/browser/match-golden.mjs`（新 case `deck-ult`：LUME＋REND Lv3、policy first）
- Create: `tests/fixtures/match-golden-deck-ult.json`（只 capture 這一個）
- Test: `tests/replay.test.mjs` 或 `tests/pet-ult.test.mjs`

- [ ] **Step 1:** 寫測試：
  - `replayCode({type:'ult',slot:1}) === 'V'`，`replayAct('U')` 回 `{type:'ult',slot:0}`。
  - 舊碼不變。
- [ ] **Step 2:** 跑。Expected：FAIL。
- [ ] **Step 3:** 實作 replay、playerAi、sim 旗標。
- [ ] **Step 4:** `node tools/sim-nova.mjs full --human --pet LUME --pet-level 3 --pet-ult --runs 200`。Expected：有奧義次數與集滿小節統計。
- [ ] **Step 5:** `node tests/browser/match-golden.mjs`（既有 fixture）。Expected：全過、逐位元不變。只 capture `deck-ult`。
- [ ] **Step 6:** commit `feat(w14c): 奧義回放、sim 與 golden`。

### Task 5: 畫面——計量環、按鍵、演出

**Files:**
- Create: `assets/ult/{sanct,eclipse,sever,burn}.svg`（由 `/Users/appgongyong/beat-attack-ult-art/svg/` 複製並改名）
- Modify: `index.html`：
  - 鍵 R／T。
  - 晶片點擊。
  - `.pet-chip` 計量環。
  - 事件 `ultGauge`／`ultGo`／`ultLand`／`ultEnd`／`ultDenied`。
  - 演出層 `#ultStage`。
  - 效果常駐視覺。
  - 回放 `startSong`／`playReplay` 帶寵物等級。
- Modify: `docs/` 素材授權清單（製作人提供，AI 生成）
- Test: `tests/browser/pet-ult.mjs`（新）

**Interfaces:**
- 演出時間軸（以停發小節的 16 步為 1.0）：
  - 0～0.15：壓暗＋音樂低通。
  - 0.1～0.45：圖騰衝到中央放大。
  - 0.35～0.6：毛筆字以遮罩由筆順方向揮出，墨點飛濺。
  - 0.6～0.9：停留。
  - 0.9～1.0：字與圖騰淡出、壓暗收回。
  - `land` 那一拍：音樂放開＋效果常駐視覺出現。
- 字圖：`mask-image` 用 SVG，背景用 design §5 的漸層，發光用預先畫好的模糊層。不對全螢幕元素逐幀套 filter。
- 減少動態：不衝、不揮筆；晶片色閃＋字靜態出現＋常駐視覺改靜態邊框。

- [ ] **Step 1:** 寫 `tests/browser/pet-ult.mjs`。段落：
  - `gauge`：設定滿格後晶片 `.ult-ready`。
  - `fire`：按 R → `#ultStage.on`、字圖元素可見、停發期間玩家牌不變。
  - `land`：常駐視覺 class 出現。
  - `reduced`：無 `.ult-rush` 動畫。
  - `denied`：未滿按 R 沒有演出。
  - `two`：放 slot 0 後 T 無效。
- [ ] **Step 2:** 跑。Expected：FAIL。
- [ ] **Step 3:** 實作。
- [ ] **Step 4:** `BA_GPU=1 node tests/browser/pet-ult.mjs`。Expected：PASS。
- [ ] **Step 5:** 拍四個奧義的演出中途與落地截圖，逐項對照 design §5 的描述。做不到的寫進施工指引並告訴製作人。
- [ ] **Step 6:** commit `feat(w14c): 奧義畫面與演出`。

### Task 6: 效能

- [ ] **Step 1:** `tools/perf-ult.mjs`（臨時，不 commit）：`BA_HEADED=1 BA_GPU=1`，四個奧義各量演出前後 2 秒每幀間隔。Expected：無 > 50 ms 的幀、p99 ≤ 17 ms。
- [ ] **Step 2:** 超標就改成預建層或降解析度，重量。
- [ ] **Step 3:** 結果寫進施工指引。

### Task 7: sim 校正與勝率驗收

- [ ] **Step 1:** 用參考玩家（`--human`，真人回放校正過）量計量集滿小節。目標：中位數約在曲子 1/3。
- [ ] **Step 2:** 調 `CONFIG.ult.perfect／good／hitBy`，只校正一次。
- [ ] **Step 3:** `node tools/sim-suite.mjs` 加 `--pet LUME,REND --pet-level 3 --pet-ult --ult-policy smart`，以及單寵各一。Expected：中位數在 80／50／25／10 ±5。超標先調計量，記錄改前改後。
- [ ] **Step 4:** commit `tune(w14c): 奧義計量校正`（若有改數字）。

### Task 8: 文件與驗收

**Files:**
- Create: `docs/construction/w14c-guidance.md`（施工紀錄、Ruling、量測）
- Modify: `docs/acceptance-tests.md` §C W14c
- Modify: `docs/handoff-construction.md`

- [ ] **Step 1:** 跑：
  - `npm test`
  - `match-golden`、`music-golden`、`smoke`、`pet-vfx`、`pet-ult`（`BA_GPU=1`）
  - Expected：全過；已知不穩的項目照實列出。
- [ ] **Step 2:** 寫文件，commit `docs(w14c): 施工紀錄與驗收項`。
