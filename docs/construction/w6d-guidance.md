# W6d 施工指引：sim 改用引擎＋清掉轉接層

> 基準：`origin/main` @ 2246fd3（W6c #41、Rapier 干擾物理 #40／#42、#43、#44 已合併）。所有 `檔案:行` 都對照這個提交查證過。
> 分支：`refactor/w6d-sim-engine`。範圍：`docs/construction/w6-plan.md:30`、`:101-112`，以及 handoff §6 標 W6d 的待辦（`docs/handoff-construction.md:380`、`:387`、`:390`、`:392`）。
> **不改**：遊戲規則與數值、`charts/*.js`、`scheduleStep` 的音訊部分（music-golden）、NOVA 參數（不校正，除非 PM 另裁）、NOVA 不加追趕機制、雙方同一副鏡像牌堆、軌數。

## 0. 目標與非目標
**目標**
1. `tools/sim-nova.mjs` 改用 `BA.createMatch`：sides[0]＝參數化反應時間的「玩家 AI」（現有 `--human` 模型），sides[1]＝`novaAi.js`。刪掉 sim 內複製的發牌、計分、施法、共鳴規則。
2. 新增「會用卡」的玩家策略（數值規劃 P1）。
3. 保留 CLI 旗標與輸出格式；移除的舊模式寫進 README 與 sim 檔頭。
4. 引擎的 Node 單元測試補齊（排程、玩家 AI、兩個 AI side 的整局）。
5. 清掉 W6b／W6c 留下的轉接：`state`／`tracks` 的 getter 轉接、`match.debug`、`rival` 檢視與 `NOVA_AI`、舊函式包裝；瀏覽器測試改用引擎 API。
6. 干擾卡標記只留一份（`CONFIG.abil[id].hex`），index 改讀 config。
7. 效能：2000 場 × 16 組合 ≤ 60 秒。
8. 6 首曲 × 4 級重跑 sim，與 D2／§14 對照列表（不校正）。

**非目標**：任何規則改動（W6e1／W6e2）；rAF 迴圈與 `T()`（W6f）；LOCK 狀態形狀統一（W6e2，Q-C4）；新卡（W10a）。

**黃金向量**：瀏覽器 match-golden（7 個）與 music-golden **必須逐位元一致、不重擷**。sim 改寫不會動到遊戲規則；index 的轉接移除是純重構。

## 1. 現況分析

### 1.1 sim 的規則複本（`tools/sim-nova.mjs`，536 行）
| 區塊 | 位置 | 處理 |
| --- | --- | --- |
| 檔頭說明「機制複製自 index.html@fc15ff9」 | `tools/sim-nova.mjs:26-31` | 改寫 |
| 旗標解析（`CHART_ID`、`argVal`） | `:38-50` | 保留 |
| `--nova-judge`、`--no-nova-late`、`--legacy-player`、`--mirror`／`--fair`、`--human`、`--no-lane-gap` | `:54-56`、`:55`、`:60`、`:83`、`:91` | 見 §4 |
| 玩家模型（`PLAYERS`、`rtDraw`、`mulberry32`、`gauss`、`truncNormal`） | `:72-125` | **保留**（玩家 AI 的參數與亂數） |
| `LAWS` 複本 | `:126` | 刪，用 `BA.LAWS` |
| `CAST_COST` | `:132` | 刪，用 `CONFIG.abil` |
| 曲目複本 `FULL_SONG`、`secOfBar`、`TOTAL_STEPS` | `:152-155` | 刪，用 `BA.matchEnvFromChart` |
| `simMatch` 本體 | `:167-476` | 改寫 |
| 　`dealerCard`／`biasHarmony`／`disguise`／`maybeSpecial`／`genCard`（舊發牌） | `:190-248` | 刪（只保留 buildDeck 路徑＝引擎 `cardFor`） |
| 　玩家 `hit`／`mistake` | `:249-260` | 刪，走引擎 `input(0, slap)` |
| 　`dealsAt`／`timeToNextDeal` | `:261-273` | 刪，用共用排程（§2.3） |
| 　`attExtra`／`attMiss`／`playerSees`／`playerHarmonyCheck` | `:274-335` | **搬進玩家 AI**（決策部分），結算交給引擎 |
| 　`deal`／`rivalDeal`／`novaHarm`（W6c 手動移植）／`rivalMaybeCast` | `:336-412` | 刪，用引擎＋`novaAi.js` |
| 　`runActionsUntil`＋主迴圈 | `:413-476` | 改成「排程 → advance → AI tick」迴圈 |
| 統計與輸出（`runCell`、表格） | `:478-536` | 保留，資料來源改為 `match.sides` |

已知與遊戲的差距（W6c §10-4）：sim 先 NOVA 再玩家（主迴圈 `rivalDeal` 在 `deal` 前），遊戲是玩家 deal 再 rdeal；sim 用單一亂數流 `R`，遊戲用 `BA.eventRng`。W6d 之後這兩項自然消失。

### 1.2 排程（落點）只在 index 有
`index.html:4112-4158` `scheduleStep`：bar／section／beat 事件、休止（`restBar`）、倍速（`doubleBar`）、超頻追加（`overUntil`）、TIMESTOP（`stopUntil`）、落牌計畫 `dealPlan.keep`、同軌間隔、`deal`＋`rdeal`。其中只有 `pad`／`riser`／`drums`／`playLayers`／`playInst` 是音訊。**sim 要不複製規則，就得把落點判斷抽成引擎函式**（§2.3）。

### 1.3 轉接層（index.html）
| 項目 | 位置 |
| --- | --- |
| `RULE_SIDE`／`RULE_WORLD` 欄位表 | `index.html:3267-3270` |
| `MATCH_ENV`（讀全域 getter） | `:3271-3276` |
| `NOVA_AI`、`novaWasOn`（跨局保留 NOVA 參數與 on） | `:3277-3278` |
| `makeMatch`（含 hexPhys 訂閱 `:3282`） | `:3279-3285` |
| `let match` 初始 | `:3286` |
| `forwardProps` 與 `state` 轉接 | `:3287-3294` |
| `bindTrackRules`（`t.top/prev/next/active…`） | `:3295-3303` |
| `rival` 檢視 | `:3392-3395` |
| 薄包裝：`curStep`、`isLinkedAt`、`mult`、`addEnergy`、`hit`、`mistake`、`miss` | `:3570-3579` |
| `castOnPlayer`／`castOnRival`／`applyFx`／`deal` | `:3595-3602` |
| `resetRival`／`rivalDeal`／`rivalTick`／`rivalMaybeCast` | `:3607-3617` |
| `enterSection`／`onBar` | `:3670-3671` |
| `releaseHeldDeal`／`advanceRules` | `:4311`、`:4315` |
| `match.debug` | `src/engine/match.js:544-561`（index 內 14 處使用） |

### 1.4 干擾卡標記兩份
`index.html:3007-3010`（`ABIL[id].hex: true`）與 `src/config.js:64`（`CONFIG.abil[id].hex`）；index 讀 `ABIL[x].hex` 在 `:3229`、`:3234`、`:5185`、`:5318`；`tests/config.test.mjs:59` 鎖住 config 的清單。

### 1.5 干擾物理（#40／#42）
`makeMatch` 內 `m.on((e) => hexPhys.onEvent(e))`（`index.html:3282`）；`src/hexPhysics.js:427` 以 `e.to === 1 || e.to === 'nova'` 判斷目標，`:436` `api.onEvent`；`lockedLane` 讀 `match.sides[0].lock`（`index.html:3443`）。**W6d 不能改 `cast` 事件形狀**（from／to 數字），移除 `'nova'` 相容分支可以一起做（Q-D9）。

### 1.6 直接戳內部狀態的瀏覽器測試／工具
以 `state.<規則欄位>`、`rival.*`、`t.top/prev/next/active`、`match.debug`、舊函式（`deal(`、`hit(`、`rivalDeal(`…）粗略計數：nova 22、judge 18、feedback 18、layers 17、deal 10、linkhold 10、gaps 6、full-flow 5、hex-physics 5、match-bot／match-golden／redline 各 3、manifest 2、card-art／music-golden／smoke 各 1；工具 `tools/hex-physics-capture.mjs` 5、`tools/record-demo.mjs` 5、`tools/nova-harm-probe.mjs`。

## 2. 設計

### 2.1 sim 的結構
```
for each game:
  env  = BA.matchEnvFromChart(chart, { seed, mode:'song', kind:'match' })
  deck = BA.buildDeck({ seed, chart, slots: plan.list, dropChance })   // 鏡像：雙方同一副
  m    = BA.createMatch({ env, loadout, init:{ ai: novaParams(level), nova:{ on:true } }, fast:true })
  pl   = BA.createPlayerAi(m, 0, playerParams, R)                       // 新：tools/ 或 src/engine/playerAi.js
  for step: BA.scheduleRules(m, step, t)  → m.advance(now) 以 TICK 細分 → pl.tick(now)
```
玩家 AI 只產生 `input(0, {type:'slap'|'harmony'|'ability'})`；所有結算（判定、連擊、能量、施法效果）在引擎。

### 2.2 玩家 AI（`createPlayerAi`）
- 移植 `tools/sim-nova.mjs:274-335` 的決策：看到牌（訂閱 `deal` 事件）→ 依 `rtDraw` 抽反應時間（含 `--lat`、注意力 `attExtra`、法則切換成本、掃視）→ 排一個 slap；陷阱／誤拍依 `wrong-mult`；共鳴依 `harmRate` 與 `--harm-extra`。
- 時間：AI 的「按下時刻」交給 `input(0, …, now)`，引擎以 `t0`（排程時刻）判定 Perfect／Good／Late，與遊戲相同。
- 亂數：玩家 AI 用 sim 自己的 `R`（mulberry32，依 `--seed` 與格子衍生）；NOVA 與牌堆用 `eventRng(seed)`。兩者分開，NOVA 行為不受玩家抽樣影響。
- **用卡策略**（新）`--player-cards <policy>`：`none`（預設＝現行行為，對 §14 可比）、`greedy`（能量夠就用第一張可用卡）、`smart`（hex 段才用干擾卡；ABSORB／MIRROR 在 NOVA `castQueued` 後用；FORCELINK 在非連線段；OVERDRIVE 在連擊 ≥ 8）；`--loadout A,B,C` 指定卡組（預設 `CONFIG` 新手卡組）。

### 2.3 共用排程：`BA.scheduleRules`（新，`src/engine/schedule.js`）
把 `index.html:4112-4158` 的**規則部分**抽成純函式：輸入 `(match, step, t)`，回傳／推入事件 `bar`、`section`、`beat`、`deal`、`rdeal`，並更新 `world.tracks[id].lastDealStep`、`world.lastAnyDealStep`。index 的 `scheduleStep` 保留音訊呼叫，落點改呼叫它。
- **music-golden 風險**：`playInst` 在 `set.has(s)` 內、間隔判斷之前呼叫；抽出時要讓 index 仍在同一條件下發聲（函式回傳「該軌本步有發聲」與「是否落牌」兩個旗標）。
- 事件推入順序不變（bar → section → beat → 各軌 deal → rdeal），否則 match-golden 會變。

### 2.4 引擎快速模式（效能）
- 基準量測：現行 sim `full --mirror --human` 2000 場 × 16 組合 ≈ 22 秒（本機）。引擎路徑預估慢 2–4 倍（事件物件、閉包、TICK 細分）。
- `createMatch({ fast:true })`：不發純畫面事件（`feedback`、`hitFx`、`layers`、`hud`、`ghost`、`fx`、`fxTip`、`section`、`lawNext`、`link` 等），只留 AI 需要的 `deal`、`aiDeal`、`castQueued`、`cast`、`slapResult`、`score`。用 `emit` 前的旗標判斷，不改規則碼順序。
- 時間推進：sim 不用固定 TICK，改「下一個事件時刻」驅動（排程時刻、玩家 AI 的動作時刻、NOVA `pending[].t`）。引擎 `advance(now)` 本來就只看 `now`，跳著推進結果相同（需 Node 測試驗證：TICK 5 ms 與事件驅動結果一致）。
- 目標達不到時：`--workers N`（`worker_threads` 分格子）作為退路（Q-D6）。

### 2.5 移除轉接層（index.html）
1. index 內所有 `state.<規則欄位>` 改讀 `match.sides[0]`／`match.world`（`RULE_SIDE`／`RULE_WORLD` 清單就是待改清單）；`tracks[i]` 的 `top/prev/next/active/...` 改讀 `match.sides[0].tops[id]`、`match.world.tracks[id]`。`state` 只留 UI 欄位（`playing`、`running`、`mode`、`kind`、`chartId`、`seenFx`、`novaLevel`…）。
2. 刪 `forwardProps`／`bindTrackRules`、`rival` 檢視、`NOVA_AI`、`novaWasOn`：NOVA 參數每局由 `startSong(opts)` 經 `createMatch({ init:{ ai: …, nova:{ on } } })` 一次帶入（**不再跨局保留**；教學 2 明確傳參數，Q-D4）。
3. 刪 `match.debug`：測試改用公開 API（§2.6）；index 內 14 處改為直接呼叫 `match.input`／`match.advance`／`match.cast`。
4. 舊名包裝（`hit`、`deal`、`rivalDeal`、`castOnRival`…）刪除；`resetRival` 只剩 UI（面板顯示／清空）。
5. `ABIL[id].hex` 刪除，`hexCount` 等改讀 `BA.CONFIG.abil[id].hex`；`config.test.mjs:59` 保留。

### 2.6 測試用公開 API（取代 `match.debug`）
- `match.input(side, act, now)`、`match.advance(now)`、`match.cast(from, to, id, now)`（已有）。
- 新：`BA.createMatch({ init })` 已能設初始狀態；另加 `match.setup(side, patch)`（只在建立後、第一次 `advance` 前允許；之後呼叫丟錯），取代 `debug.set`。
- 新：`match.dealNow(trackId, step, at)`＝把一個 `deal` 事件推入佇列並立刻消化（取代 `debug.deal`／`debug.aiDeal`）；`match.enqueue` 已有。
- 測試要的 `hit`／`miss`／`mistake` 直接結算：改用「擺牌＋input」重現（`place` 擺目標牌 → `input(0, slap)`）。少數無法重現的（judge 的特定反應時間）用虛擬時鐘控制 `now`。

## 3. 舊 → 新對照表
| 舊 | 新 |
| --- | --- |
| sim `genCard`／`dealerCard` 等 | 引擎 `cardFor`（buildDeck 鏡像） |
| sim `hit`／`mistake`、NOVA 結算 | 引擎 `input(0/1, …)`＋`side.rules` |
| sim `dealsAt`＋主迴圈落點 | `BA.scheduleRules`（與 index 共用） |
| sim `rivalDeal`／`novaHarm`／`rivalMaybeCast` | `novaAi.js` |
| sim `playerSees`／`playerHarmonyCheck` | `createPlayerAi`（決策）＋引擎（結算） |
| `state.score` 等轉接 | `match.sides[0].score` |
| `t.top` 等轉接 | `match.sides[0].tops[id]`／`match.world.tracks[id]` |
| `rival.*`、`NOVA_AI` | `match.sides[1]`、`sides[1].ai`（每局帶入） |
| `match.debug.*` | 公開 API（§2.6） |
| `ABIL[id].hex` | `BA.CONFIG.abil[id].hex` |
| `hexPhysics.js:427` 的 `'nova'` 相容 | 只認 `e.to === 1`（Q-D9） |

## 4. CLI 旗標
| 旗標 | W6d 後 |
| --- | --- |
| `<chart>`、`--runs`、`--seed`、`--goal`、`--set lvl.k=v`、`--lat`、`--harm-extra`、`--judge`、`--players`、`--att-*`、`--rule-cost`、`--scan`、`--wrong-mult`、`--human` | 保留（`--judge`／`--set` 以覆寫 `CONFIG` 副本傳給 `createMatch({cfg})`） |
| `--mirror` | 變成唯一模式；旗標仍接受（無作用） |
| `--fair`（雙方各自一副） | **移除**（違反鏡像約束；遊戲沒有這模式） |
| 不加 `--mirror` 的 v0.5 genCard 模式 | **移除** |
| `--legacy-player` | **移除**（v0.4 樂觀玩家） |
| `--nova-judge`（假設槓桿） | 移除，或改成 `--set rules.ai.judgeMult=true`（Q-D3） |
| `--no-nova-late` | 移除（遊戲固定有 late 規則）（Q-D3） |
| `--no-lane-gap` | 保留（`laneGapMs=0` → 不建 dealPlan，同遊戲練習模式） |
| `--nova-harm-beat 0|1`（W6c） | 改為 `--set novaHarmBeat=false`；舊旗標保留為別名 |
| 新：`--player-cards`、`--loadout`、`--fast`（預設開）、`--workers` | 新增 |
移除項寫進 README「工具」段與 sim 檔頭；舊表（§10 等）保留在 balance 文件、註明「W6d 前模型」。

## 5. 確定性陷阱
1. **落點事件順序**：`scheduleRules` 必須維持 bar → section → beat → 各軌（TRACK_DEFS 順序）deal → rdeal；index 的 `for (const tr of tracks)`（`index.html:4126`）走陣列順序；SWAP（`src/engine/match.js:380-386`）只交換 `slot`，index 內沒有對 `tracks` 陣列排序或重排，所以順序與 `TRACK_IDS` 相同。
2. **`playInst` 條件**（music-golden）：見 §2.3。
3. **時間推進**：事件驅動與 TICK 細分必須等價。風險點：`advance` 內 link 邊緣在 `releaseHeldDeal`／佇列前判斷，跳過中間時刻可能漏掉「連線開→關」的短暫邊緣（link 以 2 小節為單位，不會短於一個排程步；但 FORCELINK `linkUntil` 可能在步中間結束）→ 每個步邊界至少 advance 一次。
4. **轉接移除**：`Object.assign(state, {...})` 型的重置（`resetRun`，`index.html:5379-`）改成新 match 本身的初值；任何遺漏都會讓 match-golden 變，所以每改一個檔區就跑一次 golden。
5. **NOVA 參數不再跨局**：教學 2（`rival.on = true; resetRival()`）與 `record-demo` 依賴 `NOVA_AI` 當下的值：`resetRival()` 把 skill 設回 0.78，其餘（castChance、延遲、harmChance）沿用**上一局留下的值**；開機後沒打過對戰時 harmChance 是 undefined（`undefined * x` 為 NaN，比較永遠 false，NOVA 不共鳴）。也就是教學 2 的 NOVA 行為取決於玩家之前打過什麼，這本身是 bug。改成明確參數（Q-D4）。
6. **sim 結果改變的來源**（預期，非 bug）：發牌順序（玩家先）、t0＝排程時刻、亂數分流、NOVA 每拍共鳴改由引擎、超頻／倍速追加牌走 `extraAt`、偽訊號套在 `view()`。PR 要列各項的方向。

## 6. 測試計畫
- 每個提交：`node --test tests/*.test.mjs`；match-golden（7）＋music-golden 逐位元一致；改到的瀏覽器測試本身。
- 新 Node 測試：
  - `tests/schedule.test.mjs`：`scheduleRules` 對 full／night／overclock 產生的落點序列＝現行 index（先用瀏覽器擷取一份落點 fixture，Node 比對）。
  - `tests/player-ai.test.mjs`：同種子結果相同；反應時間分佈（中位數、late 比例）符合參數；用卡策略真的施放。
  - `tests/sim-engine.test.mjs`：小場數（例 50 場）跑完不丟錯、雙方分數 > 0、TICK 與事件驅動等價、`fast` 與非 `fast` 結果相同。
- 瀏覽器（最後全跑）：match-golden、music-golden、deal、nova、gaps、judge、layers、linkhold、feedback、hex-physics、full-flow、redline、manifest、smoke、card-art、real-file；songselect 已知不穩。
- sim：6 首（full、night、overclock、shells、tempest、echo）× 4 級，`--human` 2000 場、種子 20261018，`--player-cards none` 與 `smart` 各一次；對照 W6c 後表（handoff §5 W6c）與 D2／§14（94.5／77.7／40.6／20.5，D2 文字）。偏離 ±3 只列表交 PM（不校正）。
- 效能：`time node tools/sim-nova.mjs full --human`（16 組合 × 2000 場）≤ 60 秒，記錄於 PR。

## 7. 建議提交順序（每步遊戲可玩、golden 一致）
1. `refactor(engine): 抽出 BA.scheduleRules`（index scheduleStep 改呼叫；music-golden、match-golden 一致）＋`tests/schedule.test.mjs`。
2. `refactor(config): 干擾卡標記只讀 CONFIG.abil[id].hex`。
3. `refactor(index): state／tracks 轉接移除（第一批：分數／連擊／能量類）`；4. 第二批（世界欄位、tracks）；每批跑 golden。
5. `refactor(index): rival 檢視、NOVA_AI、舊包裝移除；NOVA 參數每局帶入`（含 hexPhysics `'nova'` 相容清除，視 Q-D9）。
6. `test(browser): 測試改用公開 API；移除 match.debug`（含 `setup`、`dealNow`）。
7. `feat(engine): fast 模式`＋Node 等價測試。
8. `feat(sim): createPlayerAi＋sim 改用引擎（刪規則複本）`、CLI 整理、README。
9. `feat(sim): 會用卡的玩家策略`。
10. `docs: sim 對照表（6 曲 × 4 級、none／smart）、balance 附錄、handoff`。

## 8. 風險
1. **轉接移除牽動面大**（index 中 `state.` 規則欄位與 `t.top` 等用法數百處）：分批、每批 golden；可考慮保留只讀的 `state` getter 一個版本（Q-D1）。
2. **效能**：引擎每場的事件與閉包成本；先量 `fast`＋事件驅動，不夠再 workers。
3. **sim 數字跳動**：舊 sim 與遊戲本來就有差（W6a 時 full 偏玩家 1–3 點）；PR 要把差異拆成來源。若 full 偏離 §14 超過 ±3，PM 需決定在 W6d 或 W6e 校正。
4. **測試改寫遺漏**：nova／judge／feedback／layers 直接戳狀態最多，改寫可能讓測試意義改變；每個改寫保留原斷言的意思並在 PR 列表。
5. **教學 2 NOVA 行為**（§5-5）。
6. **共用排程抽出**影響 music-golden（`playInst` 條件）。

## 9. 待裁決事項
- **Q-D1　轉接層一次移除或保留只讀過渡？** 建議：本包全部移除（handoff 已排在 W6d）；分 2 批提交降低風險，不留只讀過渡。
- **Q-D2　玩家 AI 檔案位置？** 建議：`src/engine/playerAi.js`（UMD，與 `novaAi.js` 並列）；之後教學示範、自動試玩可共用。sim 只放參數與統計。
- **Q-D3　`--nova-judge`、`--no-nova-late` 是否保留？** 建議：兩者移除（遊戲沒有這些規則）；需要試算時用 `--set` 覆寫 `rules`（W6e 以後再加）。
- **Q-D4　NOVA 參數不再跨局保留後，教學 2 的 NOVA 參數？** 建議：明確寫成開機後的預設值（skill 0.78、cast 0.35、延遲 0.25–0.65、harmChance 0＝不共鳴），不再受前一局影響；golden 不受影響（golden 每局由 startSong 帶參數）。
- **Q-D5　排程抽成引擎函式（`BA.scheduleRules`）是否在本包做？** 建議：做。否則 sim 必須保留一份落點規則複本，違反「刪除複製的規則」；music-golden 必須一致。
- **Q-D6　效能不達標的退路？** 建議：先 `fast`＋事件驅動；仍超過 60 秒時加 `--workers`（預設 CPU 數），不降低場數。
- **Q-D7　sim 預設是否用卡？** 建議：預設 `--player-cards none`（與 §14 可比）；`smart` 另出一張表作為 P1 數值規劃參考，不作為 D2 驗收。
- **Q-D8　W6d 的 sim 數字偏離 D2／§14 時？** 建議：只列表與拆解原因、不校正（與 Q-C6 一致）；校正放 W6e1 之後（規則改完一次校正），除非 full 偏離超過 ±5 由 PM 決定是否提前。
- **Q-D9　`hexPhysics.js:427` 的 `'nova'` 字串相容分支？** 建議：一起移除（cast 事件自 W6c 起都是數字），並在 `hex-physics.mjs` 加一條 `to:1` 斷言。
- **Q-D10　移除的 sim 舊模式（`--fair`、v0.5 genCard、`--legacy-player`）的舊表？** 建議：balance 文件舊表保留、標「W6d 前模型，不可重現」；README 註明移除的旗標與最後可用提交（2246fd3）。
- **Q-D11　`tools/nova-harm-probe.mjs` 與 `match-bot.mjs` 的去留？** 建議：保留，改用公開 API；sim 改用引擎後，探針可加一個「同參數下 sim 與瀏覽器結果一致」的對照（W6d 驗收的佐證）。

---
## PM 裁決（2026-10-21）
製作人核准 §9 全部建議（Q-D1–Q-D11），照建議執行。
