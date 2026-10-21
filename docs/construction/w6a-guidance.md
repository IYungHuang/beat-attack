> 歸檔：本文件是施工當時給 agent 的原始指引（2026-10-21），文中 `/tmp/...scratchpad/...` 路徑已失效；現況以 docs/handoff-construction.md 為準。

# W6a 實作指引：確定性牌堆＋事件衍生亂數＋排程 t0＋對局黃金向量（Advisor）

> 基準：`main` @ 5abe642。分支 `refactor/w6a-deterministic-deck`。行號皆指此版本。
> 目標：牌堆只由「種子＋譜面＋落牌計畫」決定，與玩家行為、畫面幀時機無關；NOVA 的隨機決策與 rAF 時機無關；建立「同種子＋同輸入腳本 → 分數軌跡逐位元相同」的黃金向量，作為 W6b／W6c 搬家的安全網。
> **不改**：`charts/*.js`（W3 並行中）、規則數值、`state`／`rival` 結構、rAF 迴圈的位置（W6f）。

## 1. 現況重點與陷阱

### 牌堆（`src/deal.js`）
- `createDealer` 惰性產生（`src/deal.js:112-171`）。四軌共用一條 `deck` 亂數流，加上全局保底狀態（`law`、`win`、`sinceTrap`）。**第 k 張牌的內容取決於所有軌的呼叫順序**。
- ctx 的四個執行期輸入（`index.html:3354-3362` `dealCtx`）會讓牌堆隨玩家行為分岔：
  - `linked: isLinkedAt(st)`：包含 `state.linkUntil`，由 FORCELINK（`index.html:3565`）與 LINK 牌（`3630`）設定，`isLinkedAt` 在 `3425` 讀取，進而影響 `biasHarmony`（`src/deal.js:130`）。
  - `activeIds: activeTracks()`：執行期的軌道狀態；靜態上等於該段 `sec.tracks`。
  - `drop: state.dropPending`：在 `onBar` 設定（`index.html:3819`），被第一張 ABL 清除（`3371`）。
  - `fakeActive`：偽訊號會壓掉自然陷阱，`src/deal.js:134`（`trapOk`）與 `:159`（`sinceTrap`）兩處都要移除。
- 索引是 `dealIdx[side][track]` 的第 k 張（`index.html:3334`、`3364-3378`）：
  - 倍速／超頻追加的落點（`index.html:4294-4295`）會多消耗 k。
  - 預知會提前取 k+1（`index.html:3563` 施放時、`3658` 落牌時）。
- `view()` 的偽訊號覆蓋以 (seed, side, track, **k**) 衍生（`src/deal.js:175-187`），要改成以 step 為鍵。

### 落牌計畫
- `state.dealPlan` 只在有 `laneGapMs` 時存在，也就是對戰（`index.html:5608`）；教學 2 的實戰與練習沒有計畫。
- `BA.planDeals(chart, {gapMs, maxEmptyMs, holdSteps})` 的 `list` 依「步升冪、同步內 A→S→D→F」排列（`src/chart.js:113-165`），**和 `scheduleStep` 的發牌順序相同**，可以直接當預產生的順序。
- 沒有計畫時用 `BA.planDeals(chart, { holdSteps: CONFIG.linkHoldSteps })`：沒有間隔、只排除靜態停牌，作為落點全集。
- 執行期可能發生、但不在計畫中的落點：
  - 倍速（`4294`）與超頻（`4295`）的追加落點：W6e1 才移除，本包要能產生牌。
  - 被動態停牌吃掉、之後補發的牌（`releaseHeldDeal`，`index.html:4469-4477`）：它補發的是**原本的計畫落點** `h.step`，只是在 `st` 才發。鍵要用 `h.step`。注意 `heldDeal` 目前只存 `{tr, step}`，handleEvent 的 `e.step` 就是原始步，可以直接用。
  - 休止被覆寫而照發（`index.html:4291-4292`）：是計畫落點，沒問題。

### 亂數
- `brng`（behave 流）的用途：NOVA 拍牌決策與延遲（`index.html:3684-3690`）、NOVA 共鳴（`3697`）、NOVA 施法（`3750-3751`）、兩方 LOCK 選軌（`3581`、`3608`）。呼叫順序取決於 rAF 與事件處理順序。
- `crng`（cosmetic 流）的 SWAP／SHIFT（`3624`、`3634`）只影響表演，**保留**，但同樣改成事件衍生，避免和其他呼叫交錯。
- `Math.random` 只在音訊與粒子（`2963-2964`、`3952`、`4034` 等），不影響規則，不動。

### 時間
- 玩家：`c.t0 = audio.ctx.currentTime`（`index.html:3653`），這是 rAF 消化事件的時刻，比排程時刻 `e.t` 晚 0–16 ms（分頁節流時更多）。
- NOVA：`rivalDeal` 的 `now = audio.ctx.currentTime`（`3688`）同時當作 `t0` 與延遲基準；施法 `rival.cast.t = currentTime + 0.5`（`3753`）。
- `slap` 的反應時間：`audio.ctx.currentTime - c.t0`（`3504`）；`curStep()`（`3421`）。
- 規則推進位置：`frame()`（`4493-4525`）裡的連線邊緣、`releaseHeldDeal`、事件消化、`rivalTick`。

### 現有測試的假設
- `tests/deal.test.mjs:12-46` 自己用 k 驅動 `createDealer`，要改用新 API。斷言的意義（鏡像、偽訊號不改基礎牌、保底、比率）都保留。
- `tests/browser/deal.mjs` 的 `__RUN` 會自己跑 `scheduleStep`，並在 `newDealer(seed)` 之後才開始。它斷言「施放 FAKE 前 40 張相同」（`deal.mjs` 約第 74 行）；本包之後應該變成**全部相同**。
- `music-golden.mjs` 錄的是 `scheduleStep` 的音訊呼叫與事件。本包不改 `scheduleStep` 的事件內容，**必須逐位元一致**。

## 2. 設計

### 2.1 `src/deal.js`：`BA.buildDeck`
```js
// 開局一次產生整副牌。slots：[{id, step}]，依 (step, ASDF) 排序（planDeals.list）。
BA.buildDeck = function (opts) {
  // opts: { seed, chart, slots, cfg, dropChance, ablPicker }
  // 回傳 { seed, rng, cardAt(track, step), extraAt(track, step, prevBase, law), nextSlotAfter(track, step), view(base, prevView, side, track, step, fake), log, size }
};
```
- **實作**：沿用 `createDealer` 的 `generate()`，依 `slots` 順序呼叫。遇到段落起點時先 `setRule(sec.law, sec.start*16)`，順序與現行 `enterSection` 相同（段落事件在同一步的 deal 之前，`index.html:4272-4274`；deal 事件由 `4310-4311` 推入）。
- **ctx 全部改成靜態**：
  - `linked = !!sec.link && (bar - sec.start) % 2 === 1`（同 `isLinkedAt` 去掉 `linkUntil`）。
  - `activeIds = sec.tracks.split('')`。
  - `specials = !!sec.specials`。
  - `dropChance = opts.dropChance`（對戰為 `CONFIG.dropChance`，其他為 0）。
  - `drop`：模擬 `onBar` 的規則，在 `bi === sec.dropAt` 那一小節開頭設 pending，第一張產生出 ABL 的落點清掉。
- **從 `generate` 移除 `fakeActive`**（`src/deal.js:134`、`159`、`162` 的 log 欄位）。
- **產生的牌存在** `Map('A:123' → base)`。`cardAt` 只讀，沒有就回 `null`。
- **`extraAt(track, step, prevBase, law)`**：計畫外的落點（倍速／超頻）用 `mulberry32(mix(seed ^ mix(strCode('extra:' + track) ^ mix(step + 1))))` 產生。
  - 只做「雙生／法則目標／一般」三種，不出陷阱、特效與 ABL。
  - **不更新保底狀態**。
  - 結果快取在另一個 Map，雙方拿到同一張。
  - 註解寫明「W6e1 移除追加落點後刪除」。
- **`nextSlotAfter(track, step)`**：該軌下一個計畫落點的步，給預知用。
- **`view(...)`** 的最後一個鍵由 k 改為 step。
- **保留 `createDealer`**：`buildDeck` 內部使用；`tools/sim-nova.mjs` 在 W6d 前仍會用到。

### 2.2 `index.html` 改動清單
| 位置 | 改動 |
| --- | --- |
| `3334` `dealIdx`、`3345`、`5585` | 移除 |
| `3341-3347` `newDealer(seed)` | 只決定種子：`dealSeed = ...`。牌堆在 `startSong` 設定 `dealPlan` 之後才建，見下一列 |
| `startSong`（`5591` 起，`state.dealPlan` 設定之後，`5608` 的下一行） | `deck = BA.buildDeck({ seed: dealSeed, chart: def, slots: (state.dealPlan || BA.planDeals(def, { holdSteps: BA.CONFIG.linkHoldSteps })).list, dropChance: opts.kind === 'match' ? BA.CONFIG.dropChance : 0, ablPicker: (rnd) => drawOptions(1, WEIGHTS.drop, [], rnd)[0] })` |
| `3349-3352` `brng`／`bpick`／`crng`／`cpick` | 改成 `erng(kind, a, b)`：回傳一個以 `mix(seed ^ mix(strCode(kind) ^ mix((a >>> 0) ^ mix(b >>> 0))))` 為種子的 mulberry32 函式。`BA.mix` 與 `BA.strCode` 要從 deal.js 匯出 |
| `3354-3378` `dealCtx`／`nextCard` | `nextCard(side, trackId, prevView, step)` 改為 `const base = deck.cardAt(trackId, step) \|\| deck.extraAt(trackId, step, prevView && prevView.base, state.law)`。偽訊號計數（`fakeLeft--`）邏輯不變。`dealCtx` 刪除 |
| `3371` | 刪除（ABL 的 drop 已在預產生時決定）。`onBar` 裡的 `state.dropPending = true`（`3819`）也刪除，`state.dropPending` 欄位一併移除；全文搜尋確認沒有其他讀取點 |
| `3563`（預知施放） | `t.next = nextCard('you', t.id, t.top, deck.nextSlotAfter(t.id, curStep()))` |
| `3646-3660` `deal(t, step, at)` | 多一個參數 `at`（排程時刻）。`c.t0 = at`（取代 `3653`）。`t.next` 只有在 `t.next.step === step`（view 帶上 `step`）時才使用，否則丟棄並重取。預知落牌時（`3658`）改用 `deck.nextSlotAfter(t.id, step)` |
| `3672-3700` `rivalDeal(id, step, at)` | `now` 改用 `at`；`brng` 改為 `const r = erng('nova-deal', TRACK_CODE[id], step)`，依序呼叫 `r()`。共鳴改用 `erng('nova-harm', TRACK_CODE[id], step)` |
| `3748-3756` `rivalMaybeCast(sec, at)` | `erng('nova-cast', bar, 0)`；`rival.cast.t = at + 0.5`。`onBar(bar, at)` 由 `handleEvent` 傳入 `e.t` |
| `3581`、`3608` LOCK 選軌 | `erng('lock', casterCode, curStep())`，casterCode：玩家 1、NOVA 2 |
| `3624`、`3634` SWAP／SHIFT | `erng('fx-swap', TRACK_CODE[t.id], step)`、`erng('fx-shift', 0, step)` |
| `4481-4491` `handleEvent` | `deal(e.tr, e.step, e.t)`、`rivalDeal(e.id, e.step, e.t)`、`onBar(e.bar, e.t)` |
| `4469-4477` `releaseHeldDeal` | 補發時鍵用 `h.step`（原計畫步），`at` 用 `songStart + st * STEP`。`deal(h.tr, h.step, at)`，`rivalDeal` 同理 |
| `3421` `curStep`、`3504` `slap`、`3703` `rivalTick` | 讀時間一律改成 `clockNow()`：`let clockOverride = null; const clockNow = () => clockOverride != null ? clockOverride : audio.ctx.currentTime;` |
| `4493-4525` `frame()` | 把「連線邊緣偵測＋`releaseHeldDeal`＋事件消化＋`rivalTick`」原樣搬到 `function advanceRules(now)`，frame 改呼叫 `advanceRules(clockNow())`。DOM 相關的部分（`classList.toggle`、`#head`）留在 frame 或改為回傳旗標，**行為不變** |
| `6095` 結算畫面種子 | 改讀 `deck.seed`（`deck` 為 null 時維持空字串） |

- **`TRACK_CODE`**：`{A:1, S:2, D:3, F:4}`。
- **教學**（`state.mode === 'tut'`）：教學用 `place()` 擺牌、不走牌堆，不受影響。教學 2 的實戰走 `startSong`，會建牌堆。

### 2.3 為什麼 `t0 = e.t` 可以接受
- 判定變嚴大約半幀（平均約 8 ms），相對 Perfect 960 ms 可以忽略。
- 這是報告 §4.2 定案的時間基準，W6f 再扣輸出延遲。
- NOVA 的 late 判定已經用 `p.t − p.t0`（`index.html:3721`），t0 改成排程時刻後兩邊定義一致。

## 3. 對局黃金向量（新增 `tests/browser/match-golden.mjs`）

**目的**：同種子、同輸入腳本 → 分數軌跡逐位元相同。W6b／W6c 必須維持一致；W6e 有意改動時才重擷。

**作法**（參考 `tests/browser/deal.mjs` 的 `__RUN`、`music-golden.mjs` 的 `--capture` 模式）：
1. 用 `launchGame`（剝 IIFE），在**一次同步的 `page.evaluate`** 內跑完整首，避免 rAF 或 scheduler 插隊。開始前呼叫 `audio.ctx.suspend()`，讓背景的 `scheduler()` 直接返回（`index.html:4316` 檢查 `ctx.state`）。
2. 設定 `profile`：loadout 固定，例如 `['OVERDRIVE','FOG','ABSORB']`；`novaLevel: 'normal'`。呼叫 `startMatch(chartId)`，接著用固定種子：`?seed=` 或新的 `newDealer(seed)`，然後重建 deck。
3. 虛擬時鐘：`clockOverride = songStart + step*STEP`；每一步呼叫 `scheduleStep(step, clockOverride)`，再以 5 ms 細分呼叫 `advanceRules(clockOverride)`，處理 NOVA 的延遲動作與玩家腳本。
4. **玩家腳本（確定性 bot）**：
   - 每次 `deal` 事件後，若 `isTarget(t)`，在 `t0 + rt` 時 `slap(t)`。`rt = [0.45, 0.70, 1.10, 2.10][(step*7 + code) % 4]`，涵蓋 Perfect、Good、late。
   - 陷阱每第 5 張拍一次。
   - 連線中每小節 +0.3 s 按一次 `harmony()`。
   - 第 8、24、40 小節開頭依序 `useAbility(0..2)`（能量不足時自然失敗，也是確定的）。
5. **記錄**：每次 `advanceRules` 後，若 `[state.score, state.combo, state.energy, state.hits, state.misses, rival.score, rival.combo, rival.energy, BA.layerLevel(state.combo, …)]` 有變，就 push `[step, ...值]`；結束時另存最終統計。
6. 曲目：`full`、`night`、`overclock`（W3 不會改這三首），種子各一個（例如 4242）。fixture：`tests/fixtures/match-golden-<id>.json`。
7. 自我檢查：同一頁面跑兩次，結果要相同（證明確定性）；換種子結果要不同。
8. `--capture` 重擷，預設是比對；失敗時印出第一個差異（沿用 `music-golden.mjs` 的 `firstDiff`）。

## 4. 測試
- **`tests/deal.test.mjs`**：改用 `buildDeck`（用 `planDeals(chart, {holdSteps:4}).list` 當 slots）。保留鏡像、保底、比率測試，並新增：
  - 「同種子兩次 `buildDeck` 的所有 `cardAt` 相同」。
  - 「`extraAt` 對同一 (track, step) 結果相同，且不影響 `cardAt`」。
  - 「`view` 的偽訊號只改觀看那一邊，基礎牌不變；以 step 為鍵確定」。
- **`tests/browser/deal.mjs`**：`__RUN` 改用新 API。把「FAKE 前 40 張相同」加強為「**整場**基礎牌相同」，並新增：在第 n 張施放 FORCELINK、TIMESTOP、OVERDRIVE、FORESIGHT 時，所有計畫落點的基礎牌與無干擾時相同。
- **新增 `tests/browser/match-golden.mjs`**（§3）。
- **必跑**：`npm test`；瀏覽器 `deal.mjs`、`match-golden.mjs`、`nova.mjs`、`gaps.mjs`、`judge.mjs`、`linkhold.mjs`、`music-golden.mjs`（逐位元一致）、`full-flow.mjs`、`smoke.mjs`、`real-file.mjs`。

## 5. sim 與數值漂移
- `tools/sim-nova.mjs` 的 `--mirror` 路徑（`tools/sim-nova.mjs:168-177`）改用 `buildDeck`，讓 sim 與遊戲牌堆一致：
  - slots 用同一份 `plan.list`。
  - 追加落點用 `extraAt`。
  - 移除 sim 裡的 `fakeActive` 與 `drop` ctx。
  - NOVA 決策亂數維持 sim 自己的 `R()`；W6d 才統一。
- 重跑 `node tools/sim-nova.mjs <full|night|overclock> --mirror --human`，和 `balance-v0.4.md` §14 比較。每格差異 ≤ 2 個百分點就不校正（Q8）。結果寫在施工紀錄，**不改 §14**。

## 6. 範圍邊界與風險
- **不做**：
  - 不搬 `state`／`rival`。
  - 不改 `scheduleStep` 的事件內容與順序（music-golden）。
  - 不移除倍速／超頻的追加（W6e1）。
  - 不把規則推進移出 rAF（W6f）。
  - 不改譜面。
- **風險**：
  1. **保底計數以計畫落點為準**，執行時跳過的落點（TIMESTOP、REST、動態停牌）會讓實際看到的保底間隔略長。在紀錄註明；`deal.test.mjs` 的保底測試以 slots 序列驗證。
  2. **`t.next`（預知）與 slot 對不上**：倍速的追加落點落在預知牌之前時，要丟棄 `t.next`。漏掉這點會讓雙方牌面不同，`deal.mjs` 的鏡像斷言會抓到。
  3. **`advanceRules` 搬移時漏掉順序**：連線邊緣必須在事件消化之前（`index.html:4498` 的註解），否則停牌會漏掉同一步的落牌。`linkhold.mjs`、`gaps.mjs` 會抓到。
  4. **`erng` 的鍵碰撞**：kind 字串加數字鍵；同一事件需要多個亂數時，從同一個流依序取，不要重建。
  5. **教學 2 實戰沒有 `dealPlan`**：slots 用不帶 gap 的 `planDeals`；`full-flow.mjs` 會跑到。
- **估計**：4–5 天（牌堆 1.5、index 接線 1.5、黃金向量 1–1.5、測試調整與 sim 0.5）。

---
## PM 裁決（2026-10-21，plan.md §3）
全部採用 Advisor 建議：Q1 TIMESTOP 期間牌照常前進、算略過；Q2 FORCELINK／LINK 牌只給個人、不觸發全局停牌；Q3 DOUBLE 只對該軌下一小節 ×2；Q4 計分連擊歸零、疊層計量退到上一層門檻；Q5 400 ms 寬限與譜面連線段開頭停牌 1 拍並存；Q6 雙方干擾都量化到下一小節；Q7 教學維持舊路徑；Q8 W6a 的小幅漂移接受（±2 個百分點內不重校）；Q9 規則包由工程師用 sim 校正、超出 ±3 交 PM，W6e 後重跑 W3 各曲 goal。
W6a 範圍內只需遵守 Q8；其餘屬後續子包。
