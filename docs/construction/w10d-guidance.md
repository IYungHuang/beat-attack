# W10d：卡牌平衡第一批（TIMESTOP、LOCK、FOG）

> 狀態：**待製作人確認本文件**（2026-10-24）。Q-N1～Q-N6 已裁決「照建議」（見 §1）；本文件把裁決寫成可施工的規格。
> 基準：`origin/main` @ c243895（PR #90 FORESIGHT 模擬假設／干擾卡輪流施放、PR #91 `--od-any` 合併之後）。
> 來源：2026-10-24 card-design-review（OVERDRIVE、TIMESTOP、LOCK）與後續試算。**所有 sim 數字皆為估計值**（full、2000 場、校正玩家 0.7／0.60s、`--human`）。

## 0. 不變的約束

| 約束 | 說明 |
| --- | --- |
| 鏡像牌堆 | 本批不改 `deck.cardAt`；只改效果與計分 |
| NOVA 不追分 | 任何效果不得依比分變化。TIMESTOP 新效果讀的是「是否凍結中」，不讀比分 |
| 確定性 | 不新增亂數抽取。LOCK 第二條軌用固定規則決定（§3.2），不用 `erng` |
| 無 bundler | 維持 `file://` 可玩 |
| 規則寫在引擎 | 全部在 `src/engine/match.js`／`novaAi.js`；`index.html` 只改說明文字與狀態標籤 |
| 多人預備 | 目標用 `sides[to]`，不寫死 `to === 1`；雙人與標準配裝不套用卡牌等級（D5） |
| 勝率目標 | full/none：easy **94.5**、normal **77.7**、hard **40.6**、hell **20.5**，各 ±3 |

## 1. 裁決摘要

| 編號 | 內容 | 裁決 |
| --- | --- | --- |
| Q-N1 | 模擬玩家 OVERDRIVE 出卡條件（`--od-any`） | 已完成（PR #91）；卡本身不改 |
| Q-N2 | TIMESTOP：凍結期間 NOVA 也不得分 | 照建議：只在對 NOVA 時生效，雙人對戰維持 Q1（只影響自己） |
| Q-N3 | TIMESTOP 限制一直停住 | 費用 20 → **25**，**每場最多 3 次** |
| Q-N4 | LOCK 加強 | 基本 LOCK 只降費用 35 → **30**（仍鎖 1 軌） |
| Q-N5 | LOCK Lv3「鎖 2 軌」分支（`progression.js` 已定義但引擎未實作） | 補實作；只有玩家帶等級時生效，NOVA 與標準配裝不受影響 |
| Q-N6 | FOG 打 NOVA 的效果 | 命中「固定 0.35」→ **原命中率 ×0.75**；共鳴 ×0.4 → **×0.7**。NOVA 放 FOG 打玩家的規則不變 |

### 1.1 試算依據（hell 欄，比不帶卡多出的勝率百分點）

| 卡 | 現行 | 本批之後 |
| --- | --- | --- |
| STEAL | +12 | +12（不改） |
| OVERDRIVE | +0（模擬玩家幾乎不放）→ `--od-any` +11 | +11（不改） |
| FOG | +18 | **+9** |
| TIMESTOP（smart） | −5 | **+6** |
| LOCK | +3 | **+5** |
| FORESIGHT | +1 | +1（不改；`--fore-att 1` 時 +11，待試玩） |

預設卡組（FOG、ABSORB、OVERDRIVE，`--hex-rotate`）：hell +23 → 約 **+16**。

## 2. TIMESTOP

### 2.1 現況

- `match.js` L559：`side.stopUntil = st + 16; side.stopReward = true;`。凍結期間自己不落新牌、不算漏拍，NOVA 照常。
- 結束獎勵（L866–873）：回升 1 層；已在最高層改 +10 能量。**疊層只影響音樂與畫面，不影響得分**（唯一例外是天賦 `flowMult`），所以這個獎勵對勝負沒有作用；改成 2 層試算結果逐位相同。

### 2.2 新規格

1. **凍結期間 NOVA 不得分**：施法方是人類 side、且對手是 NOVA（`rivalOn()`）時，`aiScore` 在 `curStep() < 施法方.stopUntil` 期間不加分。NOVA 的**連擊、能量、命中數、共鳴數照算**（只擋分數），NOVA 的施法照常排隊與生效。
   - 只有一個人類 side 對 NOVA 時才有這條（現行 PvE）。若之後出現多個人類對 NOVA，任何一人凍結都不擋 NOVA 得分（待 Q-N7）。
   - 雙人／線上對戰：維持 Q1，只凍結自己，不影響對手。
2. **費用 25**（`CONFIG.abil.TIMESTOP.cost`）。
3. **每場最多 3 次**：`CONFIG.abil.TIMESTOP.maxUses: 3`；side 狀態加 `stopUses`（`match.js` L23 初始化為 0）。第 4 次施放時拒絕、不扣能量，事件 `{ type: 'ability', ok: false, reason: 'limit' }`。所有模式都套用（含雙人），規則單純。
   - **覆核追加（2026-10-24，製作人同意）**：凍結中（`stopUntil > 0 && curStep() < stopUntil`）再放 TIMESTOP 一律拒絕，`reason: 'active'`，不扣能量、不計次、不改凍結時間。檢查順序：次數上限（`limit`）優先，其次 `active`，最後才是能量。
4. 結束獎勵（回升 1 層／+10 能量）**保留不變**。它雖然不影響勝負，但有音樂回饋；移除會讓 golden 多出無意義的差異。

### 2.3 為什麼有效，以及要知道的性質

雙方都停 1 小節時，hell 每小節得分比較多的是 NOVA，所以停下來對比較弱的一方有利。這不違反「不看比分」（規則沒有讀比分），但效果像是在縮短比賽，所以需要次數上限。試算（費用 25，hell）：

| 限制 | smart | greedy | greedy 每場次數 |
| --- | --- | --- | --- |
| 不限制 | +8 | +11 | 10.6 |
| 每段落 1 次 | +5 | +3 | 8.6 |
| **每場最多 3 次** | **+6** | **+2** | 3.0 |
| 結束後冷卻 8 小節 | +4 | +1 | 5.9 |

### 2.4 互動表

| 機制 | 結果 |
| --- | --- |
| ABSORB／MIRROR／DECOY | 無關（TIMESTOP 只作用自己） |
| CLEANSE | 無關；凍結期間仍可用 CLEANSE |
| 控制上限與免疫 | 不是控制效果，不進 `controlFx`；凍結期間受到的控制照常計時 |
| OVERDRIVE／FLOW／DOUBLE | 凍結期間自己沒有新牌，倍率照常作用在拍現有牌的得分上 |
| SKIM（玩家對 NOVA 施放） | 凍結期間 NOVA 不得分，抽成為 0 |
| SKIM（NOVA 對玩家施放） | 照現行規則，抽玩家拍現有牌的得分 |
| STEAL（NOVA 對玩家施放） | 照常：扣能量、歸零連擊、退 2 層 |
| 共鳴、連線 | NOVA 共鳴照算次數、不加分；玩家自己凍結期間的共鳴規則不變 |

### 2.5 UI

- `index.html` L3585 卡面說明改為：「凍結雙方的得分 1 小節：你不落新牌、不算漏拍，可慢慢拍現有牌；NOVA 這段時間的命中不加分。每場最多 3 次。」（雙人局另一段文字：「NOVA 照常」改「對手照常」）。
- 狀態標籤：凍結中在 NOVA 分數旁顯示「FROZEN」靜態字（不飄字、不重疊）。
- 用完 3 次：卡格變灰並顯示 `0/3`；`docs/design/feedback-matrix.md` 加 `timestopLimit` 事件（拒絕音效沿用 `castBlocked` 的 shield，不另做）。
- 減少動態：FROZEN 只改色，不做動畫。

## 3. LOCK

### 3.1 基本 LOCK

- 費用 35 → **30**（`CONFIG.abil.LOCK.cost`）。效果不變：鎖對手 1 條軌 16 步。
- NOVA 也持有 LOCK，抽法（`novaAi.js` L100）不變，但能量門檻變低 → NOVA 放得較多。試算 full/none hell −2.3，在 ±3 內。

### 3.2 Lv3「鎖 2 軌」分支（Q-N5）

- `BA.UPGRADE_EFFECTS.LOCK[3].lanes = { steps: 16, lanes: 2 }` 已存在；`applyControl` 目前只讀 `steps`。
- 新規格：`eff.lanes === 2` 時 `D.lock = { id, id2, until }`。`id2` 取 `activeIds()` 中 `id` 的**下一條**（循環；只剩 1 條啟用軌時 `id2 = null`）。不新增亂數。
- 所有讀 `lock.id` 的地方都要改成「`id` 或 `id2`」：
  - `match.js` L430（人類拍被鎖的軌）
  - `novaAi.js` L30（NOVA 的被鎖軌）
  - `playerAi.js` L56（模擬玩家）
  - `hexPhysics.js` L557（演出）與 `host.lockedLane()`：要能回傳兩條軌
- 線上同步：`server/runner.mjs` 只轉送事件；客戶端副本靠 `cast(..., lane)` 拿到第一條軌（`match.js` L905）。`id2` 由引擎從 `id` 固定推出，客戶端算出來會一樣，不必另外傳。要加一個雙副本測試確認。
- 只剩 2 條啟用軌時，鎖 2 軌等於整個盤面都鎖住 1 小節。**建議接受**：Lv3 是 PvE 限定成長，且有 16 步免疫；如果試玩覺得太強，改成「啟用軌 ≤ 2 時只鎖 1 條」（待 Q-N8）。

### 3.3 互動表

| 機制 | 結果 |
| --- | --- |
| ABSORB／MIRROR／DECOY | 不變（MIRROR 反射時，用施法方的等級決定鎖幾條） |
| CLEANSE | 一次清掉整個 `lock`（兩條都解），之後 16 步免疫 |
| 控制上限與免疫 | 鎖 2 軌仍算 **1 個**控制效果；免疫照 `steps + 16` 計 |
| TIMESTOP | 被鎖期間可放 TIMESTOP（smart 模擬玩家就是這樣用） |
| FOG／FAKE／REVERSE／SKIM／STEAL | 控制上限照舊：已有控制時 FOG／FAKE／REVERSE 不能疊；SKIM、STEAL 不是控制，可同時存在 |

## 4. FOG（Q-N6）

### 4.1 現況

`novaAi.js`：霧化中 NOVA 命中率直接變成固定 0.35（L35、L43），陷阱 0.5（L36），共鳴機率 ×0.4（L66）。固定 0.35 對 easy（原本 0.40）幾乎沒作用，對 hell（原本 0.585）砍掉四成。

### 4.2 新規格

- 新設定 `CONFIG.abil.FOG: { cost: 25, hex: true, novaHit: 0.75, novaHarm: 0.7 }`（與 REVERSE 同樣的欄位名）。
- `novaAi.js` L35、L43：`(fog ? 0.35 : A.skill)` → `A.skill * (fog ? FG.novaHit : 1)`。
- `novaAi.js` L66：`(fog ? 0.4 : 1)` → `(fog ? FG.novaHarm : 1)`。
- 陷阱 0.5 **不變**（保留 FOG 和 REVERSE 的差別：FOG 讓 NOVA 踩陷阱，REVERSE 讓 NOVA 誤拍）。
- NOVA 放 FOG 打玩家：規則不變（玩家看到的是畫面模糊），`playerAi.js` 的 `FOG_MULT 0.75` 不變。
- 卡面說明（`index.html` L3592）不變（沒有寫數字）。

### 4.3 試算（hell 欄）

| NOVA 被霧化時 | FOG 單帶 | 預設卡組 |
| --- | --- | --- |
| 現行 | +18 | +23 |
| **命中 ×0.75＋共鳴 ×0.7** | **+9** | **+16** |

不帶卡的勝率逐位相同（本項只影響玩家放的 FOG）。

## 5. 施工順序與驗收

每一步獨立提交；golden 重錄獨立提交，附逐檔差異 `docs/acceptance-reports/w10d-golden-diff.md`。

| 步驟 | 內容 | Node 測試 | golden |
| --- | --- | --- | --- |
| 1 | FOG（§4） | `tests/new-cards.test.mjs` 加：霧化中 NOVA 命中＝`skill × 0.75`、共鳴 ×0.7、陷阱 0.5 不變 | 只有「玩家放 FOG 打 NOVA」的情境會變。含 FOG 的檔案：deck-cleanse、counter、fake、mix、skim、tempo、overclock；其中 NOVA 放 FOG 打玩家的部分不變，依實際差異列出 |
| 2 | LOCK 費用 30（§3.1） | `config.test.mjs` 費用斷言 | NOVA 放 LOCK 的時機會變：full、night、overclock、2p、各 deck golden 可能都會變 |
| 3 | LOCK Lv3 鎖 2 軌（§3.2） | 鎖 2 軌時兩條都不能拍、NOVA 兩條都不拍；CLEANSE 兩條一起解；只剩 1 條啟用軌時 `id2 = null`；Lv1／Lv2 與無等級時逐位元不變 | 不變（golden 不帶等級） |
| 4 | TIMESTOP（§2） | 凍結中 NOVA 分數不變、連擊與能量照加；第 4 次拒絕不扣能量；雙人局不擋對手得分；`maxUses` 計數在新局歸零 | deck-tempo 會變（5 次 TIMESTOP） |
| 5 | UI 與文件（§2.5） | 瀏覽器：卡面說明、FROZEN 標籤、`0/3` 灰卡；`under-card.mjs` 不重疊 | — |
| 6 | 重校與驗收 | — | — |

### 5.1 步驟 6：sim 驗收

```
node tools/sim-nova.mjs full --mirror --human
node tools/sim-nova.mjs night --mirror --human
node tools/sim-nova.mjs shells --mirror --human
node tools/sim-nova.mjs full --mirror --human --player-cards smart --loadout FOG,ABSORB,OVERDRIVE --hex-rotate
node tools/sim-nova.mjs full --mirror --human --player-cards smart --loadout TIMESTOP --cast-log
node tools/sim-nova.mjs full --mirror --human --player-cards smart --loadout LOCK --cast-log
node tools/sim-nova.mjs full --mirror --human --player-cards smart --loadout OVERDRIVE,FORESIGHT,TIMESTOP --od-any
```

- full/none 必須在 §0 目標 ±3 內。超出時**只動 NOVA `skill`**（`src/config.js` L36–39）。
- 用 balance-check 回報；預設卡組與各卡單帶的數字更新到 `docs/handoff-construction.md` 施工紀錄（取代 W10a 的 88.8／61.6／44.3）。
- `music-golden`、`sim-consistency` 必須通過。

### 5.2 工作量估計【推測】

| 步驟 | 估計 |
| --- | --- |
| 1 FOG | S |
| 2 LOCK 費用 | S（主要是 golden 重錄） |
| 3 LOCK Lv3 | M（四處判定＋演出＋線上同步） |
| 4 TIMESTOP | M |
| 5 UI | S |
| 6 驗收 | S |

## 6. 待裁決（新增）

| 編號 | 問題 | 建議 |
| --- | --- | --- |
| Q-N7 | 多個人類 side 對 NOVA 時，TIMESTOP 是否擋 NOVA 得分 | 不擋（現在沒有這個模式；等需要時再定） |
| Q-N8 | LOCK Lv3 在只剩 2 條啟用軌時會鎖住整個盤面 | 先接受，試玩後再決定是否改成「啟用軌 ≤ 2 時只鎖 1 條」 |
| Q-N9 | FOG 與 REVERSE 打 NOVA 的數字相同（×0.75／×0.7），兩張卡太像 | 本批保留陷阱 0.5 作為差別；卡牌定位之後另審 |
| Q-N10 | 節奏卡組（OVERDRIVE、FORESIGHT、TIMESTOP）三張搶能量，`--od-any` 時 TIMESTOP 每場 0 次 | 不在本批處理；本批完成後用新數字重審節奏卡組與天賦網格（加 `--hex-rotate`） |

## 7. 本批不做

- OVERDRIVE 不改（Q-N1：問題在模擬玩家）。
- FORESIGHT 不改；它的價值取決於 `--fore-att` 假設，要靠試玩確認。
- 防禦卡費用：等本批完成、預設卡組的基準更新後再決定。
