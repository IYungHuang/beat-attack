# W18a 施工指引：霓虹 · 跑車穿越（PvE）

> **狀態：草稿，待裁決（Q-W18-1～Q-W18-8），尚未施工。**
> 依據：`docs/design/scene-fx-proposal.md`（設計提案）、`docs/design/pve-split-view-proposal.md`（對戰檢視，V0 已合併 #124）。
> 本文把提案落到引擎：哪些地方要改、哪些現有機制可以直接用、哪裡有矛盾。**動手改程式碼前先通知製作人；新分支＋worktree；舊 golden 必須逐位元不變。**
> 建立：2026-10-29（`main` @ `efc664d`）。行號以該 commit 為準，動工前須重新核對。

---

## 0. 範圍

只做 **PvE**、只做**霓虹**、只做**跑車穿越**一個效果。靜謐、躁動、條件式效果、雙人／線上都不在本期。
線上對戰先強制 `sceneFx` 關閉。

---

## 1. 引擎現況查證

| # | 事實 | 位置 | 對跑車的意義 |
|---|---|---|---|
| E1 | 每個排程步由 `BA.scheduleRules` 推事件（`bar`／`section`／`beat`／`deal`／`rdeal`）。遊戲、`sim-nova`、`sim-2p`、`online.js`、`run-agents-sim` **全部呼叫同一個函式** | `src/engine/schedule.js`；呼叫端見 `grep scheduleRules` | 新事件加在這裡，遊戲與 sim 自動共用，不會兩邊不一致 |
| E2 | 事件由 `consume(e)` 消化；`bar` 事件在 `s === 0` 推出 | `src/engine/match.js` `consume`、`schedule.js:17` | 跑車的「小節邊界結算」有現成落點 |
| E3 | 新牌落下時，舊頂牌「未被拍且是目標」就走 `miss(tid)` | `match.js:938`（`deal`） | **要撞掉頂牌又不算 miss，必須在新牌落下前把頂牌清掉**，否則下一次 `deal` 會罰 |
| E4 | `slap` 遇到空頂牌或已拍的牌直接 `return`，不罰分 | `match.js:478` | 頂牌被清掉後玩家再按，不會被判 wrong |
| E5 | NOVA 的待出手在到期時檢查 `S.tops[q.id] !== q.card || q.card.slapped` 就丟棄 | `match.js:456` | **把 NOVA 的 `tops[id]` 設成 `null`，它排好的出手就自動取消**，`novaAi` 幾乎不用改 |
| E6 | 對局一開始 `tops` 全是 `null`（軌道沒牌的狀態早就存在） | `match.js` `newSide` | 「清空頂牌」不是新狀態，引擎已經支援 |
| E7 | 軌道的 `lastDealStep` 在**排程時**寫入，可能領先 `curStep()`（排程有預取） | `schedule.js:36` | 不能直接用它算「停留了幾拍」；**牌物件自帶 `step`（`src/deal.js:268`，`view()` 建立時寫入）**，停留拍數＝`(curStep() − card.step) / 4`，雙方一致（鏡像牌堆） |
| E8 | `restBar` 是**整小節**的休止，在排程時決定；`world.holdUntil` 是**全軌**的停牌，已有補發機制 | `schedule.js:29`、`match.js` `consume`／`releaseHeldDeal` | 提案的「該 2 軌停牌 4 步」沒有現成機制：`restBar` 太粗、`holdUntil` 是全軌 |
| E9 | 引擎亂數：`erng(kind,a,b)` → `BA.eventRng(env.seed(), …)`；`scheduleRules` 本身拿不到 seed | `match.js:128,252` | 事件小節要在建構時就算好，或由 `consume` 端決定（見 Q-W18-5） |
| E10 | `deal()` 以 `side.prevs[tid] = side.tops[tid]` 記殘影；頂牌為 `null` 時殘影也會變 `null` | `match.js` `deal` | 清掉頂牌後，下一張牌失去「雙生」的比對對象（見 Q-W18-2） |

---

## 2. 設計落地

### 2.1 時間線

- 事件在小節 N 開頭（step `16N`）生效。
- **預告在小節 N−1 的第 4 拍（step `16N−4`）**，與 NOVA 施法預告完全同節奏（`novaAi.castBeat` 也是在 step 12 決策、下一小節生效）。
- 預告顯示在「場景列」（位置見 Q-W18-6）：車燈圖示＋「跑車」（≤4 字）；不使用 `#pills` 的位置。

### 2.2 事件小節怎麼決定（有矛盾，需裁決）

提案寫「每 3～5 小節一次」且「每局上限 4 次」。**這兩條對實際曲長互相矛盾**：

| 曲 | 小節數 | 扣掉前後各 2 | 每 4 小節一次的次數 | 上限 4 次對應的間隔 |
|---|---|---|---|---|
| night | 42 | 38 | 約 9 | 約每 9～10 小節 |
| full | 46 | 42 | 約 10 | 約每 10 小節 |
| overclock | 47 | 43 | 約 10 | 約每 10 小節 |
| redline | 82 | 78 | 約 19 | 約每 19 小節 |
| echo | 88 | 84 | 約 21 | 約每 21 小節 |

（以 `charts/*.js` 各段 `bars` 加總計算，其餘曲介於其間。）

兩個條件同時成立時，上限 4 次才是真正在決定頻率，「3～5 小節」不會生效。需在 Q-W18-4 裁決。

### 2.3 撞什麼、怎麼撞

- 目標軌：**2 條相鄰的作用中軌**，由 `erng('scene-lane', bar, 0)` 決定；雙方同一組軌。
- 對每一方，只撞符合條件的頂牌：**未被拍（`!slapped`）且已停留 ≥ 2 拍**（`curStep() − 牌落下的步 ≥ 8`）。不用 `lastDealStep`（E7）。
- 效果：`tops[id] = null`，發 `sceneSweep` 事件（`{side, track}`）；**不呼叫 `miss`、不動 combo、不給分、不給能量**。
- 結果是「博弈」而不是純運氣：預告期間玩家把那張牌拍掉就安全（`slapped`），沒拍的會被撞。雙方因此可能受到不同的影響，這是設計意圖。

### 2.4 NOVA 等價

- `sides[1].tops[id] = null`；排好的出手自動取消（E5）。
- 已確認：`harmonyInfoFor` 只要有一軌頂牌為 `null` 就直接回 `null`（`match.js:78`），所以被清掉的軌上不會有共鳴；`harmRoll` 遇到 `info` 為空也直接 return。**仍需補測試**證明 NOVA 在頂牌為 `null` 時整段流程不丟例外。
- `novaAi.onDeal` 的 `prev = S.tops[id] || null` 已能處理空頂牌。

### 2.5 畫面（不碰規則）

- 玩家牌桌：`sceneSweep` 時移除 `.card.top`，播放車燈掃過動畫。
- 分割畫面開啟時（#124），NOVA 牌桌同步（`renderDeal` 已讀 `sideOf(1).tops`，需補「頂牌為空」的清除）。
- 車的橫掃用 `#fx` 全畫面畫布（其尺寸等於整個 `#viewport`，讀自 `resize()`，**未實測**）；單牌桌版面、手機也要成立。
- `prefers-reduced-motion`：只顯示靜態圖示；`?nophys`：不畫粒子；輪廓要能不靠顏色辨識（色弱）。

### 2.6 確定性與 golden

- `world.sceneFx` 預設 `undefined`；**沒有場景時不發任何新事件、不新增任何會被 `snapshot()` 序列化的欄位**。現有 11 個 golden fixture 必須逐位元不變。
- 新增 `tests/browser/scene-fx-golden.mjs` ＋專屬 fixture（霓虹、固定種子、跑車事件至少發生一次）。
- 新增確定性測試：同種子跑兩次，事件序列與 `snapshotHash` 一致。
- 回放：meta 新增 `scene`；舊檔缺欄位預設 `sceneFx: false`，逐位元重播不變。

### 2.7 sim

- `scheduleRules` 共用（E1），sim 自動看得到事件；但**模擬玩家不會在預告期間閃避**，所以會高估跑車的傷害。需在報告中標註，或讓 `playerAi` 在預告期間優先拍掉該軌（見 Q-W18-7）。
- 校正遵守 W10e：模擬玩家參數來自真人 `.bareplay`、看 `sim-suite` 全曲中位數。數字未量測前一律標【推測】。

---

## 3. 待決問題

| # | 問題 | 選項 | 建議 | 代價 |
|---|---|---|---|---|
| **Q-W18-1** | 「清掉頂牌」的做法 | A. `tops[id] = null`　B. 新增 `swept` 旗標，各處判斷都要改 | **A**：引擎已支援空頂牌（E4、E5、E6），改動最小 | 須驗證 `harmonyInfo`／`harmRoll` 對 `null` 的行為 |
| **Q-W18-2** | 清掉後下一張牌要不要保留殘影（雙生比對） | A. 保留（`prevs` 不清，`deal` 改成 `tops \|\| prevs`）　B. 不保留（現行行為） | **A**：否則跑車等於同時拿走「雙生」機會，罰得比提案寫的重 | 動到 `deal()` 一行；開機時兩者皆 `null`，不影響舊 golden |
| **Q-W18-3** | 「該 2 軌停牌 4 步」要不要做 | A. 不做（V1）　B. 每軌略過落牌　C. 全軌 `holdUntil` | **A**：同軌本來就有最短落牌間隔，清掉之後下一張不會馬上來；沒有現成的「單軌短停」機制（E8），做 B 要新增略過邏輯，C 變成全軌停牌 | A 少一個機制；若試玩發現清完立刻補牌，再回頭做 |
| **Q-W18-4** | 事件頻率 | A. 每局固定 3～4 次（間隔隨曲長，約 8～20 小節）　B. 3～5 小節一次、上限放寬到約 10　C. 3～5 小節一次、不設上限 | **A**，並限制最小間隔 ≥ 6 小節 | A 在短曲約每 10 小節一次，長曲約每 20 小節，長曲的場景感會偏稀 |
| **Q-W18-5** | 事件小節怎麼決定 | A. 對局建構時由種子預先算出小節清單，存進 `world.sceneFx`　B. 每小節由 `erng('scene', bar, 0)` 臨時擲 | **A**：頻率與上限可精確控制；只在有場景時才寫欄位 | 要在 `createMatch` 多一段初始化 |
| **Q-W18-6** | 場景列位置（對應提案 Q13） | A. 進度條下方、自己牌桌上緣的細帶　B. 跨兩個牌桌的全寬細帶　C. 右側 NOVA 面板內 | **A** | 需在 V0 畫面上實際排版確認；單牌桌與手機要另外處理 |
| **Q-W18-7** | 模擬玩家不會閃避的偏差 | A. 只標註，不處理　B. `playerAi` 在預告期間優先拍該軌 | **A**（先量測），若 sim 勝率偏移明顯再做 B | B 要改 `playerAi`，並影響其他 sim 的比較基準 |
| **Q-W18-8** | link 段與共鳴停牌期間是否排除 | A. 排除　B. 不排除 | **A**：跑車會清掉已備好的共鳴牌，在共鳴窗口裡會直接抵銷玩家的準備，且與「不打斷玩家的關鍵時刻」衝突 | 可放事件的小節變少，與 Q-W18-4 的頻率計算互相影響 |

---

## 4. 驗收項（草稿）

1. 現有 11 個 golden fixture **逐位元不變**（`match-golden.mjs`）。
2. 新 golden：霓虹＋固定種子，跑車事件發生、頂牌被清、無 miss、無 combo 變化。
3. 同種子跑兩次，事件序列與 `snapshotHash` 一致。
4. `slap` 打在被清掉的軌上不扣分（E4）；NOVA 待出手被取消（E5）。
5. 預告期間拍掉該軌頂牌 → 不被撞。
6. 舊 `.bareplay` 預設 `sceneFx: false` 可逐位元重播；新回放可重現。
7. 視覺：預告位置不與 NOVA 預告重疊；`?nophys`；reduced-motion；色弱；手機不遮觸控區。
8. `npm test` 與相關瀏覽器測試通過（`two-player`、`nova`、`cast-warning`、`timestop-ui`、`match-golden`、`pet-ui`、`theme-white`）；寵物演出相關測試在預設環境會失敗，需用 `BA_GPU=1`。

---

## 5. 不在本期

躁動、靜謐、除霧燈／過曝等條件式效果、多人與線上、場景選擇 UI、場景列在手機上的最終設計。
