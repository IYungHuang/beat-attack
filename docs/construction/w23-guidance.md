# W23 施工指引：節奏模式正式化

設計：`docs/design/w23-rhythm-mode.md`。分支 `feat/w23-rhythm`。原型程式（#149）在 `index.html`（`RHYTHM_TEST`、`rhythmChart`、`rb`、`rhythmSlap`…），本工作包把規則搬進引擎、畫面改由引擎事件驅動。

## 任務

### T1 參數與譜面轉換（`src/rhythm.js`，新檔）
- `BA.RHYTHM_CFG`：`every 2、winMs 120、onBeat 40、hold 60、holdBeats 2、holdRate 0.3、multStep 0.25、multMax 2、feverAt 8、feverBeats 16、feverMult 2、novaOnBeat{easy .5, normal .7, hard .7, hell .75}、novaHold{.5,.7,.75,.85}（以踩拍 40% 校正、漏拍規則修正後）`。
- `BA.rhythmInit(level, every?)` → `world.rhythm` 物件（含該難度的 `novaOnBeat`／`novaHold`；沒難度用普通）。
- `BA.rhythmChart(chart, every)`：複本，每段 `deal` 改成每 `every` 拍一張、開放軌輪流。
- 測試 `tests/rhythm.test.mjs`：轉換後相鄰兩張間隔恰為 `every` 拍（連線停牌除外）、輪流順序、原譜不被改。

### T2 引擎（`src/engine/match.js`、`src/engine/novaAi.js`）
- `world.rhythm` 有值才啟用；`side.rb = { streak, feverUntil, feverNeed }` 用到才設。
- 發牌時（玩家 `deal`、NOVA `onDeal` 經 hook）`c.hold` 由 `erng('rhythm-hold', 軌碼, 步)` < `holdRate` 決定（雙方同一張）。
- 玩家拍中（`slap` 的 `res === 'hit'`）→ `rhythmJudge(me, c, T())`：ON BEAT 加分／歸零、FEVER；長按牌開 `side.holds[tid]`。
- `input` 新增 `{ type: 'release', track }` → `rhythmRelease`。過期未放開的長按在每次 advance 的人類 tick 收掉（發 `holdFail`）。
- `miss`／`mistake`／LATE → 歸零（FEVER 結束）。
- NOVA：`onDeal` 決定 `hit` 後以 `rhythm-nova` 流決定是否踩拍（改 `t`）、長按成不成功（存在 pending 上）；`aiInput` 結算時用 `q.t` 判定、長按直接結算；`aiScore` 失誤分支歸零；`onDeal` 的漏拍歸零。
- 事件：`{ type: 'rhythm', side, kind: 'onbeat'|'off'|'hold'|'holdFail'|'fever'|'feverEnd', track, pts, mult, streak, early }`；分數走 `score` 事件。
- FEVER 到期：每次 advance 檢查雙方，到期發 `feverEnd`。
- 測試：ON BEAT 加分與倍率、早晚歸零、FEVER 進出與重新累積、長按成功／早放／晚放／不放、NOVA 依機率踩拍、沒有 `world.rhythm` 快照不多欄位。

### T3 回放、線上、模擬
- `src/replay.js`：release 碼 `a s d f`；`buildSoloMatch` 有 `rep.rhythm` 時用 `BA.rhythmChart` 的譜面、`init.world.rhythm`。
- `src/engine/online.js`：線上一律節奏模式（`BA.onlineRhythm()`／`BA.onlineChart()`，伺服器與客戶端同一份），`cleanAct` 收 `release`。
- `src/engine/playerAi.js`：`pp.rhythm = { onBeat, hold }`【推測】；沒有時亂數流不變。
- `tools/sim-nova.mjs`：預設節奏模式（與遊戲一致），`--no-rhythm` 關閉；`--rhythm-onbeat`、`--rhythm-hold` 調模擬玩家。

### T4 畫面（`index.html`）
- 開局：教學以外一律 `world.rhythm = BA.rhythmInit(level)`、譜面轉換、`laneGapMs 0`；`?rhythm=0|1|2`；回放沿用 meta；測試旗標 `__BA_TEST_NO_RHYTHM`。
- 移除原型的畫面端判定；光環、長按光帶、HUD（律動倍率、FEVER 倒數、律動分改為「其中律動分」）、邊框光由引擎狀態與事件驅動。NOVA 小面板顯示 NOVA 的律動倍率／FEVER。
- 鍵盤 keyup、觸控 pointerup、手把放開（`createPadPoller({ releases: true })`）→ `release`；只在那一軌真的有長按中的牌才送；錄進回放。

### T5 golden、瀏覽器測試、sim、文件
- `match-bot`：既有情境 `__BA_TEST_NO_RHYTHM`；新增 `deck-rhythm`。
- `tests/browser/rhythm-mode.mjs`：預設開局有節奏模式、踩拍加分進總分、長按、FEVER、回放逐位元。
- sim-suite（節奏模式、【推測】模擬玩家）回報；不校正。
- `docs/acceptance-tests.md` W23、`docs/handoff-construction.md` 一列。

## 完成條件
`npm test` 全過；既有 golden 逐位元不變；新 golden、瀏覽器測試通過；sim 數字回報（標【推測】）；不推送（等製作人）。
