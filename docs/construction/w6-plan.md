> 歸檔：本文件是施工當時給 agent 的原始指引（2026-10-21），文中 `/tmp/...scratchpad/...` 路徑已失效；現況以 docs/handoff-construction.md 為準。

# W6 拆分方案：引擎抽出＋規則類改動（Advisor 開工前審閱）

> 基準：`main` @ 5abe642（W1、W2、W4 已合併）。行號皆指此版本。
> 依據：handoff §4 W6、報告 §4.2–4.3、`03-architect.md` 定稿 §2–3、`04-engineer.md` 定稿 §2.2–2.5。
> 共同限制：W3 並行改 `charts/*.js` 與 `tests/songs-<id>.test.mjs`。**W6 各子包不改任何譜面檔**，只讀取。

## 0. 現況中會阻礙確定性的地方（已查證）

| # | 問題 | 位置 |
| --- | --- | --- |
| 1 | 牌堆是**惰性產生**。四軌共用同一條 `deck` 亂數流與保底狀態（`law`、`win`、`sinceTrap`），所以牌的內容取決於呼叫順序與當下 ctx | `src/deal.js:112-171` |
| 2 | ctx 會讀到執行中的狀態：`linked`（FORCELINK、LINK 牌的 `linkUntil`）、`activeIds`、`drop: state.dropPending`、`fakeActive` | `index.html:3354-3362`；`src/deal.js:130,134,159` |
| 3 | 牌以 `dealIdx[side][track]` 第 k 張索引。倍速、超頻追加的牌、TIMESTOP 跳過的牌，都會讓後面的 k 對應到不同時間點 | `index.html:3334,3364-3378`、`4294-4295`（倍速／超頻追加） |
| 4 | 預知（FORESIGHT）提前產生下一張，產生順序因此改變 | `index.html:3563`（施放時）、`3658`（落牌時） |
| 5 | `brng` 由 NOVA 拍牌、施法、鎖軌選軌共用一條流，呼叫順序取決於 rAF 時機 | `index.html:3349-3351,3581,3608,3684-3697,3750-3751` |
| 6 | `t0` 用 rAF 處理事件的時刻：玩家 `c.t0 = audio.ctx.currentTime`、NOVA 的 `now` | `index.html:3653,3688-3690` |
| 7 | 規則推進（事件消化、停牌、NOVA）在 rAF 的 `frame()` 裡做，分頁隱藏時會被節流 | `index.html:4493-4525` |
| 8 | 世界狀態與個人狀態混在 `state`／`rival`／`tracks`，雙方不對稱 | `index.html:3246-3275` |
| 9 | 規則有兩份：`tools/sim-nova.mjs` 是複製品（例如 sim 先 `rivalDeal` 再 `deal`，順序和遊戲相反） | `tools/sim-nova.mjs:437-440` |

## 1. 子包總表（依序合併；每包合併後遊戲可玩、測試全綠）

| 子包 | 分支 | 內容 | 依賴 | 估計 | 玩法數值會變嗎 |
| --- | --- | --- | --- | --- | --- |
| **W6a** | `refactor/w6a-deterministic-deck` | 開局預先產生牌堆並以 (軌, 步) 為鍵；FAKE 只作用在 view；事件衍生亂數；`t0` 用排程時刻；時鐘間接層＋`advanceRules()`；**對局黃金向量測試框架** | — | 4–5 天 | 小（FAKE 不再壓陷阱、LINK 牌與 FORCELINK 不再提高共鳴發牌機率、t0 晚一幀左右）。重跑 sim，±2 個百分點內即可 |
| **W6b** | `refactor/w6b-engine-core` | `src/engine/`：`Match{world, sides[]}`、`input()`／`advance(songTime)`／事件輸出；把玩家的計分、判定、連擊、能量、疊層等級搬進引擎；index.html 改為訂閱事件來渲染 | W6a | 5–6 天 | **不變**：黃金向量逐位元一致 |
| **W6c** | `refactor/w6c-nova-side` | NOVA 成為 AI side（`rules: {judgeMult:false, harmChance, harmBase, harmComboK}`）；`cast(from,to,id)` 合併兩份施法；`rival` 物件改為 sides[1] 的視圖 | W6b | 3–4 天 | **不變**：黃金向量逐位元一致 |
| **W6d** | `refactor/w6d-sim-engine` | `tools/sim-nova.mjs` 改用引擎（刪除複製的規則）；加會用卡的玩家 AI；Node 端引擎單元測試；瀏覽器測試逐步改用引擎 API，減少依賴剝 IIFE | W6c | 3–4 天 | sim 數字會小幅變（舊 sim 本身和遊戲有差）。重出 §14 表，Advisor 檢查 |
| **W6e1** | `rules/w6e1-personal-effects` | 個人化效果：OVERDRIVE 不加牌、DOUBLE 改計分型、TIMESTOP 凍結自己、FORCELINK／LINK 牌只開自己的共鳴資格（不觸發全局停牌）、REST 維持全局 | W6d | 3–4 天 | **會變**：更新黃金向量、重跑 sim、製作人試玩 |
| **W6e2** | `rules/w6e2-layers-harmony-cast` | 失誤退 1 層（STEAL 退 2 層），疊層計量與連擊分開；共鳴 400 ms 寬限；施法預告 1 拍並量化到下一小節、16 步免疫、控制上限 1 | W6e1 | 3–4 天 | **會變**：同上 |
| **W6f** | `refactor/w6f-tick-latency` | 規則推進從 rAF 移到 scheduler（25 ms `setInterval`）；`songTime = ctx.currentTime − songStart − outputLatency`；輸出延遲校正畫面（存在 localStorage `ba.latencyMs`，Q-G8） | W6b（可與 W6c–e 並行，但建議排在 W6e2 之後，避免和規則包同時改 `frame()`） | 3–4 天 | 判定體感會變（延遲補償）。黃金向量不變（虛擬時鐘） |

合計約 24–31 人日（工程師原估 E0＋E0b 13–18、E0c 剩下的延遲部分 1–2，加上規則改動約 4–6；多出來的是黃金向量框架與分包的整合成本）。

**為什麼這樣排：**
- 先做 **W6a**：確定性牌堆加上黃金向量，是之後每一步「逐位元不變」的安全網。沒有它，W6b／W6c 的大搬家無法驗證。
- **W6b／W6c 只搬家、不改規則**，用黃金向量鎖住。
- **W6d** 讓 sim 和遊戲共用同一份規則，**規則改動（W6e）才能用 sim 校正**；否則要改三份。
- **W6e** 拆成兩包：效果範圍（e1）和疊層、共鳴、施法（e2）各自需要試玩判斷，混在一起很難歸因。
- **W6f** 改的是時間來源與迴圈，和規則無關。建議最後做，降低同時改 `frame()` 的衝突。

## 2. 各子包說明

### W6a　確定性牌堆＋衍生亂數＋排程 t0（詳細指引：`W6a-guidance.md`）
- **範圍**：
  - `BA.buildDeck(...)`：開局依「計畫落點」一次產生所有牌，以 `track:step` 為鍵，ctx 只看譜面靜態資料。
  - 追加落點（倍速／超頻，W6e1 前仍存在）用 (seed, 軌, 步) 衍生的獨立亂數產生，不影響主牌堆。
  - 移除 `fakeActive` 對牌堆的影響（`src/deal.js:134,159`）。
  - FORESIGHT 改為讀「該軌下一個計畫落點」。
  - `brng` 改成事件衍生 `erng(kind, a, b)`。
  - `t0` 改用事件排程時刻。
  - 規則碼讀時間改走 `clockNow()`。
  - 從 `frame()` 抽出 `advanceRules(now)`（仍由 frame 呼叫）。
  - 新增對局黃金向量測試。
- **不做**：不搬 `state`／`rival` 結構；不改任何規則數值；不移出 rAF；不改譜面。
- **驗收**：
  - `npm test`。
  - `deal.test.mjs` 補「施放 FAKE／FORCELINK／TIMESTOP／OVERDRIVE 後，計畫落點的基礎牌與無干擾時**完全相同**」。
  - `tests/browser/deal.mjs`、`nova.mjs`、`gaps.mjs`、`judge.mjs`、`music-golden.mjs`（必須逐位元一致）、`full-flow.mjs`。
  - 新的 `tests/browser/match-golden.mjs` 產生 fixture。
  - sim 三曲四級勝率和 §14 相差 ≤ 2 個百分點（工程師跑，Advisor 覆核）。
- **風險**：
  - 保底（pity）是以「計畫落點」計數，執行時被跳過的落點（TIMESTOP、REST、動態停牌）會讓玩家實際看到的保底間隔略長。可以接受，記在紀錄中。
  - `tests/deal.test.mjs` 裡依 k 索引的斷言要改成依步。

### W6b　引擎核心（搬家，不改規則）
- **範圍**：
  - 新增 `src/engine/match.js`（UMD，和 `src/*.js` 同風格）：
    - `createMatch({chart, seed, cfg, sides:[{kind:'human'|'ai', loadout, rules}]})`
    - `input(sideId, {type:'slap'|'harmony'|'ability', track, i}, songTime)`
    - `advance(songTime)` → `events[]`
    - `snapshot()`
  - 世界狀態：`law`、`sec`、計畫落點、`holdUntil`、`stopUntil`（在 W6e1 前仍是全局）。
  - 個人狀態：score、combo、maxCombo、energy、hits／misses／perfects…、tops、pending、fog／lock／fake／shield／mirror。
  - 搬入的規則：`slap`、`harmony`、`hit`、`miss`、`mistake`、`mult`、`addEnergy`、`useAbility` 的規則部分、`deal`／`applyFx` 的規則部分、`onBar`、`enterSection` 的規則部分、`releaseHeldDeal`、`isLinkedAt`。
  - index.html 保留：DOM、音效、`fireFeedback`、`popAt`、`renderDeal`、`updateHud`、教學。全部由引擎事件驅動，例如 `{type:'hit', side, track, grade, pts}`、`{type:'deal', side, track, card}`、`{type:'layer', level}`。
  - **NOVA 在這包仍用舊程式**（`rival`），只讀引擎提供的牌，W6c 才搬。
- **不做**：不改 NOVA、不改 sim、不改規則。
- **驗收**：
  - 黃金向量逐位元一致（分數軌跡、每個事件的 grade／pts）。
  - 所有瀏覽器測試通過；直接改 `state.*` 的測試（例如 `layers.mjs` 設 `state.combo`）改走引擎的測試入口。
  - 引擎在 Node 可以 `require`，並有 smoke 單元測試。
- **風險**：搬家量最大（約 600–900 行），測試裡對 `state` 的直接操作很多。建議在 PR 中附「舊函式 → 引擎函式」對照表。
- **教學（tut1／tut2 腳本）**：教學用 `place()` 手動擺牌、`state.tutLink`，**維持舊路徑**，引擎只負責 `kind: 'match'`、`'tut2'` 實戰與練習。這點要在 W6b 開工時確認，可能讓 W6b 多 1 天。

### W6c　NOVA 成為 AI side
- **範圍**：
  - `rivalDeal`、`rivalTick`、`rivalMaybeCast` 改寫成 AI 控制器，產生和玩家相同型態的 `input()`。
  - 規則差異集中到 `side.rules`：
    - `judgeMult: false`（NOVA 不吃 Perfect 倍率）
    - `harmChance`、`harmBase: 500`、`harmComboK: 10`
    - `trapPenalty`／`wrongPenalty`（NOVA 現行踩陷阱 −200、拍錯 −100，`index.html:3733-3737`；玩家走 `mistake()` 的 penalty 參數）
    - `energyGain`
  - 兩份施法（`castOnRival`／`castOnPlayer`，`index.html:3576-3615`）合併成 `cast(from, to, id)`。
- **不做**：不改施法規則（量化與免疫在 W6e2）。
- **驗收**：黃金向量逐位元一致（含 NOVA 分數軌跡）；`nova.mjs`、`deal.mjs`。
- **風險**：NOVA 的 late 規則、霧化與鎖軌對 NOVA 的影響，要和現行完全一樣。

### W6d　sim 改用引擎
- **範圍**：
  - `tools/sim-nova.mjs` 用 `createMatch` 加上兩個 AI side（玩家模型＝`--human` 參數化反應時間的 AI；NOVA＝W6c 的 AI）。
  - 刪除 sim 內複製的發牌、計分、施法規則。
  - 新增「會用卡」的玩家策略（數值規劃 P1 需要）：例如有能量就用、hex 段才用干擾。
  - 保留現有 CLI 旗標與輸出格式；`--legacy-player`、`--fair` 等舊模式可以移除，在 README 註明。
- **驗收**：
  - 三曲四級勝率和 §14 的差異列表，差異來源要能解釋（例如發牌順序、t0）。
  - 由 Advisor 覆核，PM 決定是否重新校正 NOVA。
  - `node --test` 加入引擎的 Node 測試。
- **風險**：sim 跑得變慢。目標是 2000 場 × 16 組合在 60 秒內；若太慢，引擎要提供無渲染事件的快速模式。

### W6e1　個人化效果（規則改動）
- **範圍**（報告 §2、03 §3、04 §2.2）：
  - OVERDRIVE 不加牌（移除 `index.html:4295` 的追加；DOUBLE 的 `4294` 同理）。
  - DOUBLE 改成計分型：拿到 DOUBLE 牌的人，下一小節該軌得分 ×2，不加牌。
  - TIMESTOP：凍結自己的牌面 1 小節，期間的落點跳過、不算漏拍、不影響對手。
  - FORCELINK、LINK 牌：只開啟施放者（或拿到牌的人）的共鳴資格，**不觸發全局停牌**；全局停牌只由譜面的 link 段觸發（`planDeals` 已預先排除這些落點）。
  - REST：維持全局（基礎牌在排程時觸發，雙方一致）。
  - W6a 的「追加落點衍生牌」在本包移除（沒有追加落點了）。
- **驗收**：
  - 黃金向量重新擷取（PR 附差異說明）。
  - sim 重跑；若勝率偏離 §14 目標 ±3 以上，數值校正（PM 決定是否在本包內完成）。
  - 製作人試玩（驗收手冊加項目）。
- **待裁決**：見 §3 的 Q1–Q3。

### W6e2　疊層退層、共鳴寬限、施法量化
- **範圍**：
  - **疊層計量**：`side.layerMeter` 與 `combo` 分開。命中 +1；失誤時降到「目前層數 −1」的門檻值；STEAL 降 2 層；疊層等級由計量決定（D1）。
    - 要改 `feedback-matrix.md` 的「全部抽層」相關列與 `tests/feedback-matrix.test.mjs:96-113`（這次是有意推翻）。
  - **共鳴 400 ms 寬限**：在連線中，若最近 400 ms 內任一刻頂牌組合成立，按下就算成功。`harmonyGraceMs: 400` 放進 CONFIG。
  - **施法**：預告 1 拍（UI 提示），生效時間量化到下一小節開頭；同一目標同時最多 1 個控制效果（FOG／LOCK／FAKE）；被控制結束後 16 步免疫。
- **驗收**：黃金向量重擷；sim 重跑並校正 NOVA；製作人試玩（退層的聽感、共鳴手感）。
- **待裁決**：Q4–Q6。

### W6f　規則推進移出 rAF＋輸出延遲校正
- **範圍**：
  - `advance()` 改由 `scheduler()`（`index.html:4315`，25 ms）呼叫；rAF 只渲染。
  - 分頁隱藏時，PvE 仍維持現行的「暫停」（`visibilitychange` → `pauseGame`）；只是規則推進不再依賴 rAF。
  - `songTime` 扣除 `ctx.outputLatency`（或 `getOutputTimestamp`）加上使用者校正值。
  - 設定頁新增「延遲校正」：聽節拍按鍵 8–16 次，取中位數，存在 localStorage `ba.latencyMs`（Q-G8）。
- **驗收**：黃金向量不變；新增測試「rAF 停止時規則仍推進」（例如把 `requestAnimationFrame` 換成空函式，事件仍被消化）；製作人在桌機與 Android 各試一次校正。
- **風險**：判定時間基準改變，Perfect 和 Good 的體感會偏移。校正值預設 0，避免沒校正的人受影響。

## 3. 需要 PM／製作人裁決

| # | 問題 | 建議 | 影響子包 |
| --- | --- | --- | --- |
| Q1 | TIMESTOP 凍結期間被跳過的牌：k 前進（算略過）還是暫停（之後和對手錯開）？ | **前進、算略過**（牌以步為鍵，所有人在同一時間收到同一張；這是多人確定性的前提） | W6e1 |
| Q2 | LINK 特效牌與 FORCELINK 改成個人、不觸發全局停牌 | **同意**（D10 已接受 FORCELINK 變弱）；LINK 牌讓「拿到它的每個人」各自開連線 | W6e1 |
| Q3 | DOUBLE 計分型的範圍：該軌下一小節 ×2，還是全軌？ | **該軌、下一小節、×2**（最接近原本的「該軌倍速」） | W6e1 |
| Q4 | 退 1 層後的連擊與計量：計分連擊照舊歸零，疊層計量降到上一層門檻？ | **是**（D1：兩者分開） | W6e2 |
| Q5 | 共鳴寬限與現行「連線開始停牌 1 拍」並存嗎？ | **並存**。譜面 link 段的靜態停牌保留（`planDeals` 已處理），另加 400 ms 寬限；動態停牌（FORCELINK、LINK 牌觸發的）在 W6e1 已移除 | W6e2 |
| Q6 | 玩家施放的干擾也要量化到下一小節嗎？ | **是**，雙方規則相同（多人必需）；玩家看到「已排入下一小節」提示 | W6e2 |
| Q7 | 教學腳本是否維持舊路徑（不進引擎）？ | **維持**，W8 前再評估 | W6b |
| Q8 | W6a 造成的小幅數值漂移（FAKE 不再壓陷阱、FORCELINK 不再提高共鳴發牌機率）接受嗎？ | **接受**，±2 個百分點內不校正 | W6a |
| Q9 | W6e 後的數值校正由誰做、在哪包完成？ | **各規則包內由工程師用 sim 校正 NOVA**，目標沿用 §14；超出 ±3 時交 PM | W6e1／e2 |

## 4. 與 W3 及其他工作並行
- W3 只改 `charts/*.js` 與 `tests/songs-<id>.test.mjs`，W6 不碰這些檔案。
- 對局黃金向量**只用 `full`、`night`、`overclock`**（W3 不改這三首），避免 W3 合併時 fixture 失效。
- W3 新曲改變 `planDeals` 結果時，`deal.test.mjs` 的統計測試（10k seeds、full）不受影響。
- W6e 之後 sim 數字會變，W3 已校正的 `meta.goal` 要重跑確認（分數達標 70–85%）。這是 W6e 的驗收項目之一。
