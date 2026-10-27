# W11：寵物助手第一批（流明／解除型）

> 狀態：**施工完成，待製作人試玩**（2026-10-27，`feat/w11-pet-assistant`）。方向已由製作人裁決：Q-P1 採 **A**（解除 NOVA 放在玩家身上的負面效果），其餘照 2026-10-27 的建議。
> 基準：`main` @ `322d8b6`（PR #104 之後）。
> 本批只做「解除型」；干擾型（吸能量）、寵物養成／升級／獲得順延，見 §11。
> **施工後的數值調整**：每場次數由 2 降為 **1**。模擬顯示 2 次讓 normal 中位數 +7.3 pp（超出 §9.2 的 +2～4 pp），1 次為 +2.4 pp；依 §9.2「超過 +5 pp 先降次數」處理。冷卻 32 步保留在資料裡（單次版本不會觸發），供未來多次寵物使用。

## 0. 一句話

> 玩家帶一隻 PvE 專用的小搭檔「流明」。NOVA 的控制效果打到玩家時，流明自動解除其中 1 個；每場最多 1 次。牠不碰節拍、不加分、不給能量、不改牌堆。

## 1. 裁決摘要

| 編號 | 問題 | 裁決 |
| --- | --- | --- |
| Q-P1 | 「解除」的語意 | **A：解除 NOVA 放在玩家身上的負面效果**（FOG／LOCK／FAKE／REVERSE） |
| Q-P2 | 干擾方式 | 本批不做；干擾型（吸 NOVA 能量）順延到下一隻 |
| Q-P3 | 自動或手動 | **自動觸發**；不加第 4 個按鈕 |
| Q-P4 | 是否消耗玩家能量 | **不消耗**；用「每場次數＋冷卻」控制總量 |
| Q-P5 | 首發幾隻 | **1 隻**：流明（解除型） |
| Q-P6 | 模式 | **只在對 NOVA 的 PvE 生效**；雙人、線上、每日挑戰、教學、練習一律停用 |
| Q-P7 | 與天賦的關係 | 寵物＝主動戰術、天賦＝被動數值；共用 PvE 輔助預算，寵物固定 Lv1 |

## 2. 範圍

### 2.1 本批要做

- 一隻寵物「流明」的資料、存檔欄位、構築頁裝備／卸下。
- 引擎：控制效果命中玩家時，自動解除 1 個；次數與冷卻。
- HUD 小晶片：名稱、剩餘次數、冷卻狀態。
- 回饋事件 `petAct` 與飄字。
- 回放與模擬支援（`--pet LUME`）。
- Node 測試、瀏覽器測試、文件與驗收清單。

### 2.2 本批不做

- 寵物養成、升級、進化、獲得方式、金幣價格。
- 干擾型寵物（吸能量、弱化 hex、攔截）。
- 多隻寵物、寵物收藏頁、外觀。
- PvP／線上／每日挑戰的寵物標準化。
- NOVA 的寵物。
- 寵物專屬語音、3D 模型、複雜動畫。

## 3. 設計

### 3.1 流明（LUME）

| 欄位 | 值 |
| --- | --- |
| id | `LUME` |
| 名稱 | 流明 |
| 定位 | 解除型支援 |
| 效果 | NOVA 的控制效果命中你時，自動解除 1 個 |
| 可解除 | `FOG`、`LOCK`、`FAKE`、`REVERSE` |
| 不可解除 | `SKIM`、`STEAL`（與 CLEANSE 一致） |
| 每場次數 | 1 |
| 冷卻 | 32 步（2 小節；單次版本用不到，保留給未來多次寵物） |
| 能量 | 0 |
| 觸發 | 自動 |
| 模式 | 只在 `rivalOn()` 的單人 PvE |

卡面／構築頁文字：

> **流明**：NOVA 的控制效果命中你時，自動解除 1 個（霧化、鎖軌、偽訊號、反轉）。每場最多 1 次。不解除竊分與竊取。

### 3.2 觸發與次數

- 狀態放在玩家 side：`side.pet = { id: 'LUME', cdUntil: 0, uses: 0 }`。
- **只有裝備時才建立 `side.pet`**；沒裝備時 side 沒有這個欄位，狀態快照與現有 golden 逐位元不變。
- 觸發點：`cast()` 對人類 side 套用控制效果之後（`applyControl` 之後）。
- 條件（全部成立才觸發）：
  1. `side.pet` 存在且 id 有效。
  2. `rivalOn()` 為真（單人 PvE）。
  3. `uses < 1`（`uses < def.uses`）。
  4. `curStep() >= cdUntil`。
  5. 這次命中的是 `controlFx`（FOG／LOCK／FAKE／REVERSE）。
  6. 控制剩餘時間 > 4 步（1 拍）；`FAKE` 只看 `fakeLeft > 0`。剩不到 1 拍就不浪費次數。
- 成功解除後：
  - `uses++`
  - `cdUntil = st + 32`
  - 發出 `petAct` 事件
  - 發出 `hud` 事件
- 失敗／沒觸發不扣次數、不進冷卻。

### 3.3 清除規則

依序找第一個仍有效的效果，只清 1 個：

1. `FOG`：`fogUntil = 0`
2. `LOCK`：`lock = null`（兩條軌一起解）
3. `REVERSE`：`reverseUntil = 0`
4. `FAKE`：`fakeLeft = 0`

- **不給 16 步免疫**：不改 `immuneUntil`。原本 `applyControl` 設定的免疫時間照留。
- `FAKE` 被清掉後不補免疫；NOVA 之後可以再放，但流明有冷卻與次數限制。
- 不清 `SKIM`、`STEAL`；不清 `shield`／`mirror`／`decoy`（那些是玩家的反制，不是負面效果）。
- 若同一時間有多個控制（正常規則下不會，控制上限只允許 1 個），照上面的順序清第一個。

### 3.4 不做事項

- 不改分數、倍率、能量、連擊、疊層、共鳴條件、牌堆。
- 不觸發控制免疫、不改 `controlImmuneSteps`。
- 不歸零 NOVA 連擊、不退 NOVA 層。
- 不看比分。
- 不新增亂數。

## 4. 互動表

| 機制 | 結果 |
| --- | --- |
| ABSORB／MIRROR／DECOY | 流明不是施法，不經過反制優先序。NOVA 目前沒有反制卡；PvP 本批停用。 |
| CLEANSE | CLEANSE 先結算（玩家主動）；若流明先清掉，按 CLEANSE 會因「沒有控制」被拒絕、不扣能量（現有規則）。 |
| 控制上限與免疫 | 流明只清效果，不給免疫；原本的 `immuneUntil` 不變。 |
| TIMESTOP | 流明照常觸發；凍結只影響 NOVA 得分，不影響流明。 |
| OVERDRIVE／DOUBLE／FLOW | 無交互；流明不清這些效果，也不吃倍率。 |
| FOG／LOCK／FAKE／REVERSE | 可解除；LOCK 兩軌一起解。 |
| SKIM／STEAL | 不可解除；跟 CLEANSE 一致。 |
| 共鳴／連線／疊層 | 無交互。 |
| NOVA | 第一版不帶寵物。 |
| 雙人／線上／每日／教學／練習 | 停用；`rivalOn()` 為假或建立對局時不傳 `pet`。 |
| 回放 | 回放檔記錄 `pet` id；沒有 `pet` 的舊回放照舊。 |
| Golden | 沒裝備寵物的 9 個既有 fixture 不變；另加 `deck-pet` 情境。 |

## 5. 狀態與事件

### 5.1 引擎狀態

```js
side.pet = { id: 'LUME', cdUntil: 0, uses: 0 }
```

- 只在 `init.side.pet` 有值時建立；`createMatch` 正規化為上面的形狀。
- `cdUntil` 單位是步（16 分音符）。
- `uses` 是已使用次數。

### 5.2 事件

```js
{ type: 'petAct', side: 0, id: 'LUME', cleared: 'FOG', uses: 1, left: 0 }
```

- `side`：被保護的玩家 side（PvE 是 0）。
- `cleared`：`FOG`／`LOCK`／`REVERSE`／`FAKE`。
- `left`：剩餘次數。
- 只發一次；不另發 `feedback` 事件，畫面由 `petAct` 處理。

### 5.3 事件順序

`cast` 事件（NOVA 命中）→ `applyControl` → `petAct` → `hud`。  
若同時有 `layers` 等事件，照原本順序；流明不插入額外的計分事件。

## 6. 存檔與模式

### 6.1 存檔

```js
// freshProfile() 新增
pet: null,          // 目前裝備的寵物 id；null＝不帶
pets: { LUME: true } // 已擁有；本批只有流明，未來接獲得方式
```

- 舊存檔用 `Object.assign(freshProfile(), JSON.parse(raw))` 會自動拿到預設值。
- 讀檔後加 normalizer：
  - `profile.pet` 必須是 `BA.petById` 認得的 id，否則設回 `null`。
  - `profile.pets` 缺漏時補 `{ LUME: true }`。
- 不新增存檔 key，維持 `beat-attack-proto-v03`。

### 6.2 模式

| 模式 | 寵物 |
| --- | --- |
| 對 NOVA（PvE） | 可用，依 `profile.pet` |
| 本地雙人 | 停用 |
| 區網／線上 | 停用 |
| 每日挑戰 | 停用（標準化配裝） |
| 教學／練習 | 停用 |
| 回放 | 依回放檔的 `pet` 重建；舊檔沒有就停用 |

## 7. UI

### 7.1 構築頁

- 在「卡庫與構築」的目標框下方加一個「搭檔」小區塊。
- 顯示流明的圖示、名稱、效果、次數／冷卻；按鈕「裝備」／「卸下」。
- 只有一隻，不需要選擇器；未來多隻時再擴充。
- 說明文字要寫明「只在對 NOVA 時生效；雙人、線上、每日挑戰不套用」。

### 7.2 戰鬥 HUD

- 玩家分數／連擊旁加一個小晶片：圖示＋「流明」＋剩餘次數（例：`1/1`）。
- 冷卻中顯示細條或淡化；可用時加 `ready` 外框。
- 觸發時飄字：「流明：解除 FOG」；晶片閃一次。
- 減少動態：只換文字與顏色，不做脈衝、位移、粒子。
- 手機：只顯示圖示＋次數，名稱可省略；不得壓到牌軌或能力列。
- 雙人／線上／每日：不顯示。

### 7.3 回饋

`docs/design/feedback-matrix.md` 新增一列 `petAct`：

- 音效：沿用 `cleansed` 的 skill 音（不另做）。
- 視覺：小晶片閃一次＋飄字「流明：解除 <效果>」。
- 疊層：無。
- 減少動態：只有靜態文字與色閃。

## 8. 施工順序與測試

每一步獨立提交。

| 步驟 | 內容 | 測試 |
| --- | --- | --- |
| 1 | `src/pets.js`、`profile.pet`／`pets`、構築頁裝備／卸下、`index.html` 載入 | `tests/pets.test.mjs`：資料、`petById`、存檔 normalizer；瀏覽器：裝備後存檔、重整後仍在 |
| 2 | 引擎 `petReact`、`side.pet`、`petAct`、清除規則 | `tests/pet.test.mjs`：FOG／LOCK／FAKE／REVERSE、冷卻、次數、剩 4 步不觸發、SKIM／STEAL 不清、無寵物不變、雙人停用、不給免疫 |
| 3 | HUD 晶片、飄字、`feedback.js`／矩陣 | `tests/browser/pet-ui.mjs`：晶片顯示、次數、觸發飄字、手機不重疊、減少動態 |
| 4 | 回放 `pet` 欄位、`--pet LUME`、`deck-pet` golden | `tests/replay.test.mjs` 加寵物回放；`match-golden` 新 fixture；`sim-consistency` |
| 5 | 文件與驗收 | `npm test`、`music-golden`、`sim-consistency`、sim 表 |

### 8.1 Node 測試清單

`tests/pet.test.mjs`：

1. 沒裝備寵物：NOVA 的 FOG 照常生效，狀態與現有行為相同。
2. 裝備流明：FOG 命中後 `fogUntil = 0`、`uses = 1`、`cdUntil = st + 32`、事件 `petAct`。
3. 冷卻中：冷卻到第 32 步前再命中，不觸發。
4. 冷卻結束：第 32 步再命中，觸發（唯一 1 次）。
5. 次數用完：之後再命中都不觸發。
6. `LOCK`：`lock = null`（兩軌一起解）。
7. `FAKE`：`fakeLeft = 0`，且沒有新增 `immuneUntil`。
8. `REVERSE`：`reverseUntil = 0`。
9. `SKIM`／`STEAL`：不觸發。
10. 剩餘 ≤ 4 步：不觸發（節省次數）。
11. 雙人局：`rivalOn()` 為假，不觸發。
12. 無寵物時 `snapshot()` 沒有 `pet` 欄位（既有 golden 不變）。

### 8.2 瀏覽器測試清單

`tests/browser/pet-ui.mjs`：

- 構築頁看得到流明，按「裝備」後 `profile.pet === 'LUME'`，重整後仍在。
- 開始 PvE 對局，HUD 顯示 `1/1`。
- 用測試鉤子讓 NOVA 放 FOG，確認飄字與次數變 `0/1`。
- 手機 viewport：晶片不與牌軌、能力列重疊。
- 減少動態：沒有脈衝動畫。
- 雙人局：晶片隱藏。

## 9. Golden 與 sim

### 9.1 Golden

- 既有 9 個 `match-golden-*.json`：**不重錄**。`match-bot.mjs` 在沒有 `sc.pet` 時明確設 `profile.pet = null`。
- 新增 `deck-pet` 情境：
  - 曲目 `full`、種子 `4244`、`lvl: 'hell'`、`every: 4`、`pet: 'LUME'`。
  - `loadout: ['DECOY', 'REVERSE', 'OVERDRIVE']`。原本想放 CLEANSE，但流明會先清掉控制，CLEANSE 永遠沒機會施放；改成這組仍能讓 NOVA 放控制（實際記錄到 FAKE 被解除）。
  - 斷言流明至少觸發 1 次；`extra.pet` 記錄 `[step, id, cleared, uses]`。
- 新 fixture 單獨提交，附差異說明；其他 fixture 逐位元不變。

### 9.2 Sim

新增 `--pet LUME`：

```
node tools/sim-nova.mjs full --mirror --ref --pet LUME
node tools/sim-suite.mjs --pet LUME
node tools/sim-suite.mjs                 # 對照：不帶寵物
```

- 目標：normal 中位數比不帶寵物 **+2～4 pp**（模擬估計）。
- 若超過 +5 pp：先降次數（2→1）或延長冷卻（32→48），**不要**改 NOVA `skill`。
- 若幾乎沒差：先確認 NOVA 是否真的放到控制（`--cast-log`），再考慮提高次數。
- 照 W10e 規則：工作包結束只校正一次；中位數 ±5 內不動 NOVA。
- full／none 的基準仍是「不帶寵物」；寵物是額外容錯，不是新的校正基準。

### 9.3 施工後模擬結果（2026-10-27，`sim-suite` 全部 11 首、2000 場、參考玩家）

| 設定 | easy | normal | hard | hell | 備註 |
| --- | --- | --- | --- | --- | --- |
| 不帶寵物（基準） | 82.0 | 52.2 | 27.5 | 8.8 | 四級都在目標 ±5 內 |
| 流明 2 次／冷卻 32 | 83.4 | 59.5 | 32.4 | 13.3 | normal +7.3 pp，超出目標 |
| 流明 2 次／冷卻 48 | 84.4 | 57.2 | 32.5 | 12.9 | 仍超出（NOVA 施法間隔長，冷卻幾乎不綁） |
| 流明 2 次／冷卻 64 | 83.8 | 58.4 | 33.6 | 11.8 | 仍超出 |
| **流明 1 次／冷卻 32（採用）** | **83.0** | **54.6** | **30.0** | **11.2** | normal +2.4、hard +2.5、hell +2.4、easy +1.0 |

判讀：影響主要來自「每場幾次」而不是冷卻長度；採 1 次後四個難度都在 +2～4 pp 內，NOVA `skill` 不動。

## 10. 驗收

製作人試玩清單（之後追加到 `docs/acceptance-tests.md`）：

1. 構築頁裝備流明，進入 PvE 對局，HUD 看得到 `1/1`。
2. NOVA 放 FOG／LOCK／FAKE／REVERSE 時，流明自動解除，飄字正確。
3. 用完後顯示 `0/1`，之後再被控制都不觸發。
5. 流明不會解除 SKIM／STEAL。
6. 雙人、線上、每日挑戰沒有流明。
7. 減少動態模式下只有文字與色閃。
8. 手機上晶片不遮牌。

## 11. 未來（本批不做，先記錄）

- **寵物養成**：等級、經驗、進化分支、技能升級。
- **寵物獲得**：金幣、成就、曲目通關、賽季獎勵；不要新增第二種貨幣。
- **干擾型寵物**：每 2 小節吸 NOVA 能量（建議 8 能量、每場 4 次、不造成控制、不觸發免疫）。
- **攔截型寵物**：NOVA 施法時直接擋掉（像自動 DECOY），比解除型強，需另審。
- **多隻寵物與收藏頁**：每場帶 1 隻；能力固定 Lv1。
- **PvP 標準化**：雙人／線上／每日是否開放寵物，需另外定義公平規則。
- **NOVA 寵物**：第一版不做；若要做，必須同一套規則且 sim 可重現。
- **美術**：專屬 SVG／3D 模型、待機動畫、語音；本批先用簡單幾何圖示。

## 12. 待確認

| 編號 | 問題 | 建議 |
| --- | --- | --- |
| Q-P8 | 第一隻確定是解除型（流明），干擾型順延？ | 是（依 Q-P1 A） |
| Q-P9 | 控制剩不到 1 拍就不觸發，節省次數？ | 是；避免浪費 |
| Q-P10 | 是否新增 `deck-pet` golden fixture？ | 是；只新增檔案，不動既有 9 個 |
| Q-P11 | 寵物是否預設裝備？ | 否；預設 `null`，由玩家在構築頁裝備，避免既有對局與 golden 改變 |
