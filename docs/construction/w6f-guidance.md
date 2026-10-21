# W6f 施工指引：規則推進移出 rAF、輸出延遲補償、延遲校正畫面

> 基準：`origin/main` @ 44dafa3（W6e2 #48 已合併）。所有 `檔案:行` 都對照這個提交查證過。
> 分支：`refactor/w6f-tick-latency`（`docs/construction/w6-plan.md:33` 的命名）。
> 範圍：`w6-plan.md:33`、`:42`、`:136-143`；handoff §4 W6f（`docs/handoff-construction.md:158`）；§6 待辦：`T()` 固定時刻（`:413`）、事件佇列與 `env` getter 收進引擎（`:422`）。
> **本包不改規則**：黃金向量必須逐位元不變（虛擬時鐘路徑不受影響）；sim 不受影響（不讀瀏覽器時鐘），只做一次確認。
> **不改**：NOVA 不加追趕機制、雙方同一副鏡像牌堆、軌數、`charts/*.js`、不引入打包工具（`index.html` 以 file:// 直接開啟必須可玩）、判定窗口數值、W6e1／W6e2 規則。

## 0. 目標與非目標
**目標**
1. **規則推進移出 rAF**：`match.advance()` 改由 25 ms 的 `scheduler()` 呼叫；rAF 只負責渲染。分頁隱藏時 PvE 仍照現行暫停。
2. **輸出延遲補償**：規則用的「歌曲時間」扣掉輸出延遲（`ctx.outputLatency`，不支援時用 `baseLatency`，再加使用者校正值），讓「聽到的拍」與判定時刻對齊。
3. **延遲校正畫面**：設定 >「🔊 音訊主控」新增「延遲校正」：聽節拍按鍵 8–16 次取中位數，存 `profile.latencyMs`；預設 0。
4. **引擎內務（handoff §6）**：事件佇列與 `env` 全域 getter 收進引擎（`match.enqueue` 為唯一入口）；layers／gaps 測試不再攔截 `events.push`。
5. 新增測試「rAF 停止時規則仍推進」。

**非目標**：SWAP／SHIFT 個人化（Q-G9，建議另開小包）；曲間難度差（W5 試玩後／W10，Q-G10）；判定窗口重調；NOVA 參數校正（本包不動規則）；W8 多人的網路時鐘同步。

## 1. 現況分析（44dafa3）

### 1.1 規則推進在 rAF 裡
- `index.html:4302-4308`：`frame()` 每幀 `advanceRules(clockNow())`，條件 `state.running || state.mode === 'tut'`；`index.html:4297` 的註解明寫「W6f 才會移出 rAF」。
- `index.html:4298-4301`：`advanceRules(now)` 只是 `match.advance(now)` 的包裝（沒有 ctx 時不推進）。
- 影響：rAF 被節流（背景分頁、低階手機掉幀，full-flow 實測桌機 headless 平均幀距 ~73 ms）時，規則推進（發牌、late 判定、NOVA 出手、施法結算）跟著延後；判定時刻仍以 `clockNow()` 計，所以不影響分數，但 late／NOVA 事件的「發生時刻」會被量化到幀。

### 1.2 scheduler 只排音訊與事件
- `index.html:4128-4141`：`scheduler()` 每 25 ms 把 `ctx.currentTime + 0.12` 以前的步驟排進來（`scheduleStep` → `BA.scheduleRules` 推事件到全域 `events`，`index.html:4124-4126`），並在曲尾推 `end`；條件 `state.running && ctx.state === 'running'`。**教學（`mode === 'tut'`，`running` 為 false）不跑 scheduler**，只靠 rAF 推進（`frame()` 的 `|| state.mode === 'tut'`）。

### 1.3 時鐘
- `index.html:3579-3582`：`clockNow()`＝`clockOverride ?? audio.ctx.currentTime`；`curStep()` 走 `match.curStep(clockNow())`。
- `index.html:3292-3296`：`MATCH_ENV` 以 getter 把 `songStart／step／mode／kind／running／seed／deck／queue（＝全域 events）／now` 交給引擎。
- `src/engine/match.js:95`：引擎 `T()`＝進入點固定的 `tNow`，否則 `env.now()`；`:110` `curStep`；`:287` 判定 `ms = (T() − c.t0) × 1000`（c.t0＝發牌的排程音訊時刻）。
- 沒有任何地方讀 `outputLatency`／`baseLatency`／`getOutputTimestamp`；`AudioContext` 建立時沒有 `latencyHint`（`index.html:3785`）。
- 輸入：`pointerdown`（`index.html:3426`）與 keydown 都在事件處理當下以 `MATCH_ENV.now()` 取時，未用 `e.timeStamp`。

### 1.4 音樂軌
- AudioBuffer 路徑 `src.start(when, pos)`（`index.html:3725-3736`）與排程音訊同一時鐘；HTMLAudio 退路（file:// 或解碼失敗，`index.html:3738-3745`）用 `setTimeout` 對齊，誤差本來就較大（W1）。

### 1.5 暫停
- `index.html:6465-6468`：`visibilitychange` 隱藏 → `pauseGame()`（`index.html:5961-5969`）`ctx.suspend()`；`resumeGame()`（`:5971-5977`）`ctx.resume()`。scheduler 已檢查 `ctx.state === 'running'`，所以移出 rAF 後隱藏時也不會偷跑。

### 1.6 測試對全域 `events` 的依賴
- `tests/browser/layers.mjs:32` 攔截 `events.push` 擋掉 deal；`tests/browser/linkhold.mjs:89`、`:96` 直接 `events.push` 發牌（handoff `:422` 寫 layers／gaps，實查 gaps 已無攔截）。
- `tests/browser/match-golden.mjs:6` 在單次同步 `page.evaluate` 內以 `clockOverride` 跑完整首並直接呼叫 `advanceRules`——不經 rAF／scheduler，所以本包的迴圈改動**不影響黃金向量**；但延遲補償若放進 `clockNow()` 會影響，見 §2.2。

### 1.7 判定窗口
- `src/config.js:14`：`perfectMs 960／goodMs 1920`（反應時間判定，不是節拍準度判定）。輸出延遲（桌機約 10–40 ms、藍牙 150–300 ms）相對窗口很小；補償的主要價值是「聽感對拍」與 W7 分軌疊層／未來節拍準度判定的基礎，不是分數。

### 1.8 W6e1／W6e2 遺留（判斷是否屬 W6f）
- SWAP／SHIFT 仍是全局版面效果、由玩家收牌觸發（handoff `:415`；W6e2 Q-F10 延後到「W6f 或之後」）——屬**規則改動**，與 W6f「不改規則、golden 不變」衝突，建議不放本包（Q-G9）。
- 曲間難度差（overclock hard 27%、shells hard／hell 偏高、night 偏難；balance §14「W6e1／W6e2 引擎 sim 對照」）——W5 試玩後／W10 處理（Q-G10）。
- Playwright headless shell 版本靠容器符號連結（handoff 最後一條）——可順手在 `tests/browser/helpers.mjs` 支援 `executablePath` 環境變數（Q-G11）。

## 2. 設計

### 2.1 推進迴圈
- 新增 `tick()`：`if (!audio.ctx || ctx.state !== 'running') return; if (state.running || state.mode === 'tut') advanceRules(ruleNow());`。
- `scheduler()` 先排步驟再 `tick()`；`frame()` 拿掉 `advanceRules`，只渲染（讀狀態）。為了畫面即時，`frame()` 可在渲染前再呼叫一次 `tick()`（冪等：`advance` 對同一時刻重複呼叫無副作用）——Q-G1。
- 教學：scheduler 的 `state.running` 守衛只包住排步驟；`tick()` 在 tut 也跑。

### 2.2 延遲補償放在哪
- **規則時間**＝`ctx.currentTime − outLat`，`outLat = (ctx.outputLatency || ctx.baseLatency || 0) + profile.latencyMs/1000`。
- 只用在**輸入取時**（`slap／harmony／useAbility` 的 `now`），不用在排程與發牌：發牌時刻 c.t0 是「排程的音訊時刻」，玩家在 c.t0 + outLat 才聽／看到，所以把按下時刻減 outLat 等同把反應時間扣回。實作：`MATCH_ENV.now()` 不變（golden 不變），輸入包裝改傳 `inputNow() = clockNow() − outLat`——Q-G2。
- `clockOverride` 存在時 `outLat = 0`（測試與 golden 確定性）。
- 視覺：畫面也應延後 outLat 顯示新牌才完全對齊，但會讓畫面更慢；建議本包不延後畫面（Q-G3）。

### 2.3 延遲校正畫面
- 位置：設定 >「🔊 音訊主控」（`index.html:2597`）新增區塊「延遲校正」。
- 流程：開始 → 以 ctx 排 16 個節拍（120 BPM 喀聲）→ 玩家每拍按 Space／點擊 → 丟掉前 4 拍 → 每拍偏差＝按下時刻 − 該拍排程時刻 → 中位數 − 目前 outputLatency 補償 → 存 `profile.latencyMs`（夾在 −100…+400 ms）；可「重設為 0」。
- `freshProfile()`（`index.html:3117`）加 `latencyMs: 0`；舊存檔 `Object.assign` 自動補 0。
- 顯示目前裝置回報的 outputLatency 與合計補償值。

### 2.4 引擎內務
- 事件佇列移入引擎：`match.enqueue(e)`（已存在，`match.js` api）成為唯一入口；`scheduleStep` 的 `push` 改呼叫 `match.enqueue`；`MATCH_ENV.queue` 移除，引擎自有 `q`。`resetRun` 時新 match 自帶空佇列（取代 `events = []`，`index.html:5283`、`:5375`）。
- `env` getter 精簡為 `songStart／step／secOfBar／mode／seed／deck／now`（`kind／running` 若引擎仍用就保留，施工時以 grep 確認）。
- 測試改用 `match.on` 或引擎提供的 `match.filter(fn)`（測試專用鉤子，Q-G6）取代攔截 `events.push`。
- `T()` 進入點固定（handoff `:413`）已在 W6b 完成，本包只在文件標記結案。

### 2.5 sim
- sim 不讀瀏覽器時鐘、事件佇列已在 env.q（`tools/sim-nova.mjs:125-142`），應不受影響；若 §2.4 改了 env 介面，sim 同步改並以 sim-consistency 驗證逐場相同。

## 3. 舊 → 新對照表
| 項目 | 舊 | 新 |
| --- | --- | --- |
| 規則推進 | rAF `frame()` | 25 ms `scheduler()`（＋可選 rAF 補一次） |
| 教學推進 | rAF | scheduler `tick()` |
| 輸入時刻 | `ctx.currentTime` | `ctx.currentTime − outputLatency − latencyMs` |
| 校正 | 無 | 設定 > 音訊主控「延遲校正」，`profile.latencyMs` |
| 事件佇列 | 全域 `events`（`MATCH_ENV.queue`） | 引擎內部；`match.enqueue` |
| 測試鉤子 | 攔截 `events.push` | `match.on`／測試鉤子 |

## 4. 確定性
- 虛擬時鐘（`clockOverride`）下 outLat＝0，推進路徑與現行等價 → match-golden、music-golden 逐位元不變。
- 實機多了 25 ms 級的推進粒度（比現在 16–73 ms 的幀粒度更穩）；判定以輸入時刻計，不受推進粒度影響。

## 5. 黃金向量與測試影響
- **黃金向量：全部不變**（驗收條件；任何變動視為 bug）。
- 需改：`tests/browser/layers.mjs:32`（攔截）、`linkhold.mjs:89`／`:96`（直接 push，改 `match.enqueue`）、任何直接讀 `events` 的測試（施工時 `rg "events\b" tests/browser`）。
- 新增：`tests/browser/tick-raf.mjs`（rAF 換成空函式，事件仍被消化、late 判定照常、教學可推進）；`tests/browser/latency.mjs`（模擬 outputLatency／latencyMs，按下時刻扣回；校正流程中位數計算；file:// 可用）；Node：校正中位數函式的單元測試（若抽成 `src/latency.js`）。

## 6. sim 與校正
- 本包不改規則，不校正。仍跑一次 full／none 對 §14（94.5／77.7／40.6／20.5）判 ±3，應與 W6e2 後（94.8／77.5／38.6／20.8，模擬估計）完全相同；不同即為 bug。

## 7. 測試計畫
- `node --test` 全綠。
- 瀏覽器：match-golden、music-golden、deal、nova、gaps、judge、layers、linkhold、feedback、hex-physics（file:// ＋ fallback）、sim-consistency、smoke、full-flow、personal-fx、cast-warning、white-transitions，加新增的 tick-raf、latency。
- 手動：背景分頁切回、低幀率（DevTools CPU ×6 節流）下判定與 NOVA 行為不變。

## 8. 建議提交順序（每步遊戲可玩、golden 綠）
1. 指引＋PM 裁決。
2. 事件佇列收進引擎（`match.enqueue`），測試改鉤子 —— golden 不變。
3. `tick()`：scheduler 推進、rAF 只渲染（＋可選補推進）；新增 tick-raf 測試 —— golden 不變。
4. 輸入時刻扣 outputLatency（`latencyMs` 預設 0）；latency 測試。
5. 延遲校正畫面＋`profile.latencyMs`。
6. 文件：handoff §3／§5／§6、README、acceptance-tests；sim 確認一次。

## 9. 驗收手冊新增（製作人試玩）
| # | 操作 | 預期 |
| --- | --- | --- |
| 1 | 桌機有線耳機／喇叭，未校正打 full | 手感與 W6e2 相同（沒校正的人不受影響） |
| 2 | 設定 > 音訊主控 > 延遲校正，跟拍按 16 下 | 顯示中位數與合計補償；重開遊戲仍保留 |
| 3 | 校正後再打 full | 「按在聽到的拍上」的 Perfect 感更穩 |
| 4 | Android（Chrome）各做一次 2–3 | 補償值合理（通常 50–200 ms），判定不再系統性偏慢 |
| 5 | 藍牙耳機 | 校正值大（150–300 ms）；未超出上限 |
| 6 | 對局中切到其他分頁再回來 | 照常暫停／繼續，不偷跑、不爆一堆漏拍 |
| 7 | 低階手機或節流模式 | 畫面卡但 NOVA 出手、漏拍判定時刻不亂 |

## 10. 風險
- 輸入扣延遲後 Perfect 窗口實質變寬（反應時間變短）→ 勝率微升；窗口 960 ms 下影響小，但仍以 sim 外的實機試玩確認（sim 不模擬輸出延遲）。
- `outputLatency` 在部分瀏覽器（舊 Safari）不存在或回報 0 → 退回 `baseLatency`／0，靠手動校正。
- 移除全域 `events` 可能漏改（教學腳本直接 push 事件）→ 施工時全檔 grep。
- scheduler 也是 `setInterval`，背景分頁會被節流到 1 s——但隱藏即暫停，不影響。

## 11. 待裁決事項
| # | 問題 | 建議 |
| --- | --- | --- |
| Q-G1 | rAF 是否在渲染前補呼叫一次 `tick()`？ | **補**（冪等，畫面更即時；規則正確性只依賴 scheduler） |
| Q-G2 | 延遲補償只套在輸入取時，還是整個規則時鐘？ | **只套輸入**（發牌／排程仍用音訊時刻；golden 不變；概念最簡單） |
| Q-G3 | 畫面（新牌出現）要不要也延後 outLat 對齊聲音？ | **不延後**（畫面已比聲音晚一幀以上；延後會讓手機更慢；試玩後再議） |
| Q-G4 | 校正預設值？ | **0**，outputLatency 自動補償照用；沒校正的人體感與現在相同（僅差裝置回報值） |
| Q-G5 | 自動補償要不要預設開（outputLatency）？ | **開**，但設定頁可關（「僅用手動校正值」）；藍牙差異大，主要靠手動 |
| Q-G6 | 測試取代攔截 `events.push` 的方式？ | **引擎加 `match.filter(fn)` 測試鉤子**（入佇列前過濾，正式碼不用）；比改測試語意更直接 |
| Q-G7 | 校正值範圍與步數？ | **−100…+400 ms**、16 拍取後 12 拍中位數；超出範圍提示重測 |
| Q-G8 | 校正值存放：profile（跟存檔）還是 localStorage 獨立鍵（跟裝置）？ | **獨立鍵 `ba.latencyMs`**（延遲是裝置屬性，換裝置匯入存檔不該帶過去）；w6-plan 原寫 profile，此處建議修正 |
| Q-G9 | SWAP／SHIFT 個人化（W6e1 Q-E5、W6e2 Q-F10 延後）放 W6f 嗎？ | **不放**：W6f 不改規則、golden 必須不變；另開小包 W6g（或併入 W10a 前置），屆時重擷 golden＋sim |
| Q-G10 | 曲間難度差（overclock hard、shells、night）？ | **不在 W6f**：W5 試玩回填玩家模型後，於 W10（NOVA 依星級）處理 |
| Q-G11 | 順手處理 Playwright headless shell 版本（容器符號連結）？ | **做**：`helpers.mjs` 支援 `PW_CHROMIUM` 環境變數指定 `executablePath`，預設行為不變 |
| Q-G12 | 新增 `AudioContext({ latencyHint: 'interactive' })`？ | **加**（多數瀏覽器預設即 interactive，明寫無害）；若 music-golden 因此變（不應），撤回 |
| Q-G13 | 是否同時改用 `e.timeStamp` 換算輸入時刻（減少事件處理排隊延遲）？ | **不做**（timeStamp 與 ctx 時鐘換算需 `getOutputTimestamp`，跨瀏覽器不穩；留給節拍準度判定的時候） |

## PM 裁決（2026-10-21）
製作人同意 Q-G1～Q-G13 全部照建議（含 Q-G8：校正值存 localStorage `ba.latencyMs`，不放 profile；`w6-plan.md` 同步修正）。依 §8 提交順序施工；golden（match＋music）全程逐位元不變；sim full／none 必須與 W6e2 結果完全相同。
