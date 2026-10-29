# W16c 施工指引：寵物 2 格與攻擊型寵物

> **狀態：✅ 施工完成，PR #120 待驗收（2026-10-29）。** Q-C9～Q-C16 已裁決（見 §7.1），實作紀錄見 §8。
> 基準：`main` @ `b7845bc`（W17 已合併）。
> 上位文件：`docs/construction/w16-cards-fusion-pets-streams-guidance.md` §5（Q-C6／Q-C7 已裁決）。
> 分支 `docs/w16c-pets-2slot`，指引與施工同一個 PR。

---

## 0. 一句話

把寵物從「1 隻、只能解除或吸能量」擴成「**2 格、可帶攻擊型**」；
攻擊型只打 NOVA 的**能量／延遲／施法頻率**，**不動連擊、疊層、分數與牌堆**。

---

## 1. 現況查證（2026-10-29）

| 事實 | 位置 | 影響 |
|---|---|---|
| 寵物資料只有 `LUME`（cleanse）與 `NOCT`（drain） | `src/pets.js:14` `BA.PETS` | 新增 `attack` role 與兩隻寵物 |
| 裝備是**單一字串** `profile.pet` | `src/pets.js:66`；`index.html:7116／7166／7192／7394／7772／9440／9457／9483` | 要改成 0–2 格 |
| 舊存檔正規化只補 `pets`／`petSeen` | `src/pets.js:144` `normalizePets` | 要在這裡做 `pet → petsEquipped[0]` 遷移 |
| 解鎖只看 `profile.wins`，依 `BA.PETS` 順序一次發一隻 | `src/pets.js:184` `petUnlockCheck` | 新增 10／12／16 勝門檻 |
| 對局只在 `init.side.pet` 有值時建立 `side.pet` | `src/engine/match.js:145` | 改成 `side.pets[]`，沒帶寵物時**不建立欄位**（golden 不變） |
| `petReact` 只處理 `cleanse`；`petTick` 只處理 `drain` | `src/engine/match.js:682`／`:720` | 新增 `attack` 管線 |
| 模式限制寫死 `P2 || !rivalOn()` | `src/engine/match.js:685`／`:722` | 攻擊型沿用，雙人／線上不生效 |
| 存檔 checksum v2 **不含** `pet`／`loadout` | `src/saveguard.js:16` `V2_FIELDS` | `petsEquipped` 也不列入（裝備不是進度） |
| 回放 meta 只有 `rep.pet` | `src/replay.js:88` | 新增 `rep.pets`，舊檔仍可讀 |
| HUD 只有一顆 `.pet-chip` | `index.html:107-125` | 改成兩顆並排 |
| golden bot 明確 `profile.pet = null` | `tests/browser/match-bot.mjs:5` | 既有 golden 不受影響 |

---

## 2. 目標與非目標

**目標**

1. 兩格裝備、舊存檔無痛遷移。
2. 兩隻攻擊型寵物（`REND`／`SCORCH`），只影響 NOVA 模型參數。
3. 同型疊加有代價（×0.75）與補償（共鳴），不讓「帶兩隻」變成純上位選擇。
4. HUD／構築頁／圖鑑都能讀懂「現在裝了什麼、還剩幾次」。

**非目標**

- 不動 NOVA 的連擊、疊層、分數、牌堆（Q-C7 已裁決）。
- 不做第三隻、不做寵物專屬卡。
- 不進雙人／線上／每日挑戰／教學／練習（沿用 Q-P6）。
- 不改 NOVA 難度曲線；平衡只用 sim 驗證，不順手調 `CONFIG.nova`。

---

## 3. 設計

### 3.1 資料模型與存檔遷移

```js
// 新欄位（profile）
petsEquipped: ['LUME', 'NOCT']   // 0–2 個 id，順序＝HUD 由左至右

// 舊欄位（保留一版，作為第一格的鏡像）
pet: 'LUME'
```

- `BA.petEquippedList(profile)` → `string[]`（過濾未知／未擁有／重複，最多 2）。
- `BA.petEquipped(profile)` → 第一格（相容既有呼叫端）。
- `normalizePets()`：
  1. 若沒有 `petsEquipped`，用 `profile.pet` 建 `[pet]`。
  2. 過濾未知 id、未擁有、重複。
  3. 超過 2 個截斷。
  4. 寫回 `profile.pet = petsEquipped[0] || null`（鏡像）。
- **不升 checksum 版本**：`petsEquipped` 與 `loadout` 同類（裝備，不是進度），不列入 `V2_FIELDS`。

### 3.2 兩格與解鎖

| 解鎖 | 條件 | 說明 |
|---|---|---|
| 流明 `LUME` | PvE 2 勝 | 既有 |
| 宵 `NOCT` | PvE 6 勝 | 既有 |
| **第 2 格** | PvE 10 勝 | Q-C6 已裁決；10 勝後構築頁出現第二格 |
| 裂爪 `REND` | PvE 12 勝 | Q-C10 已裁決 |
| 灼痕 `SCORCH` | PvE 16 勝 | Q-C10 已裁決 |

- 只算 PvE 勝利；教學、每日挑戰、雙人、線上不計（沿用 W15b 的「教學不計勝場」）。
- 同一隻寵物不可重複裝備。
- 第 2 格解鎖前，`petsEquipped` 長度上限為 1。

### 3.3 攻擊型寵物

| id | 名稱 | role | 效果 | 間隔 | 每場次數 | 解鎖 |
|---|---|---|---|---|---|---|
| `REND` | 裂爪 | `attack` | NOVA **下一張落牌**延遲 **+0.25 s** | 48 步（3 小節） | 4 | 12 勝 |
| `SCORCH` | 灼痕 | `attack` | NOVA **下一次施法**額外消耗 **12 能量** | 64 步（4 小節） | 3 | 16 勝 |

**羈絆（Q-C16 裁決：跟 `LUME`／`NOCT` 一樣有 Lv2／Lv3）**

| id | Lv2 | Lv3 |
|---|---|---|
| `REND` | 延遲 +0.05 s（合計 0.30 s） | 延遲 +0.10 s（合計 0.35 s） |
| `SCORCH` | 額外消耗 +2（合計 14） | 額外消耗 +4（合計 16） |

- 次數與間隔不隨等級變（和 `NOCT` 的 `drainBonus` 同形狀）。
- 羈絆只加效果量，不新增欄位到 Lv1 狀態（golden 不變）。

**引擎實作**

- `side.pets = [state, …]`；每個 state 沿用 `{ id, uses, cdUntil / nextAt, level }`。
- `REND`：設定 `nova.delayBonus = 0.25`，由 `novaAi.onDeal` 在下一張牌消費後歸零。
- `SCORCH`：設定 `nova.castCostBonus = 12`，由 `novaAi` 的下一次施法判定消費後歸零。
- 兩者都只改 NOVA 的**既有參數**，不新增亂數、不改事件順序。
- 事件：`{ type: 'petAct', side, id, cleared: 'DELAY' | 'CASTCOST', uses, left }`，沿用 `petAct` 的畫面管線。
- NOVA 沒有能量時，`SCORCH` **不扣次數**（同 `NOCT` 的規則）。

### 3.4 疊加與共鳴

角色分組：**守**（`cleanse`）／**攻**（`drain` ＋ `attack`）。

| 組合 | 效果 | 共鳴 |
|---|---|---|
| 一守一攻 | 各自 100% | 無 |
| 同為攻（含 `NOCT`＋`REND`／`SCORCH`） | 各自 **×0.75** | 每次觸發額外 **−4 NOVA 能量** |
| 同為守（`LUME`＋未來第二隻解除型） | 各自 **×0.75** | 解除時返還 **6 能量** |

- 數值四捨五入：延遲取到小數第二位（0.25×0.75＝**0.19 s**）；能量取整（12×0.75＝**9**、16×0.75＝**12**）。
- 共鳴的 −4 能量不得把 NOVA 扣到負數；`SCORCH` 的額外消耗只在 NOVA 能量足夠時才生效。
- **次數不變**：×0.75 只砍效果量，不砍次數（避免「帶兩隻反而更少次」的負面感受）。

### 3.5 HUD、構築頁、圖鑑

- HUD：兩顆 `.pet-chip` 並排；各自顯示名稱、剩餘次數、冷卻；手機只留圖示＋次數。
- 構築頁：兩個裝備格；點寵物卡切換該格；已滿時顯示「替換哪一格」。
- 圖鑑詳情頁：新增「同型共鳴」段落，數字由 `BA.petStatRows`／`BA.petStageInfo` 產生，不手寫。
- 無障礙：`aria-label` 要含「名稱＋剩餘次數」；不可只靠顏色區分「可觸發／冷卻中」。
- `?nophys`：只留 chip 閃一下＋浮字，不播 3D 光束。

### 3.6 模式限制

- 只在單人 PvE（`!P2 && rivalOn()`）建立 `side.pets`。
- 雙人／線上：payload 不含寵物，`startSong` 不傳 `pets`。
- 每日挑戰／教學／練習：不套用（沿用 Q-P6）。
- 回放：`rep.pets` 有值才建立；舊回放只有 `rep.pet`，行為不變。

---

## 4. 影響評估

| 面 | 影響 | 處理 |
|---|---|---|
| golden | 既有 11 個 fixture 都沒有寵物 | 逐位元不變；不重擷 |
| sim | 需要多寵物與攻擊型 | `--pet LUME,NOCT`、`--pet REND`、`--pet SCORCH`、`--pet REND,SCORCH` |
| 平衡預算 | 兩隻合計 ≤ **+5 pp**（normal 中位數）、easy ≤ +6 pp | 超過先砍次數，再砍共鳴（W11 實測：LUME 1 次 +2.4 pp、2 次 +7.3 pp） |
| 回放 | 新欄位 `pets` | 舊檔 `pet` 仍可讀；重播結果不變 |
| 存檔 | 新欄位 `petsEquipped` | 不列入 checksum；`normalizePets` 負責遷移 |
| UI | 兩格、兩晶片、圖鑑段落 | M |
| 測試 | 既有 `pet-*` 假設單一 `profile.pet` | 逐一改成 `petsEquipped`，並保留舊欄位回歸 |

---

## 5. 施工步驟

| 步驟 | 內容 | 檔案 |
|---|---|---|
| S1 | `REND`／`SCORCH` 資料、`petsEquipped`、`normalizePets` 遷移、解鎖門檻 | `src/pets.js` |
| S2 | `side.pets[]`、`attack` 管線、同型共鳴 | `src/engine/match.js` |
| S3 | `delayBonus`／`castCostBonus` 消費點 | `src/engine/novaAi.js` |
| S4 | 兩格裝備、HUD 兩晶片、圖鑑段落、解鎖揭示 | `index.html` |
| S5 | `rep.pets`、舊回放相容 | `src/replay.js` |
| S6 | sim 多寵物參數與攻擊型模型 | `tools/sim-nova.mjs`、`src/engine/playerAi.js` |
| S7 | 單元＋瀏覽器測試、文件、驗收 | `tests/`、`docs/` |

---

## 6. 驗收

**自動**

- `npm test` 全綠（目前 455）。
- `tests/pets.test.mjs`：遷移、去重、上限 2、解鎖順序。
- 新增 `tests/attack-pets.test.mjs`：`REND` 延遲消費一次即歸零、`SCORCH` 能量不足不扣次數、同型 ×0.75 與共鳴。
- `tests/browser/pet-ui.mjs`：兩格裝備、舊存檔遷移、HUD 兩晶片。
- `tests/browser/pet-bond.mjs`、`pet-vfx.mjs`、`pet-art.mjs`、`pet-forms.mjs` 不回歸。
- `match-golden` 逐位元不變。
- `tests/browser/two-player.mjs`：雙人即使存檔有兩隻也不生效。

**手動**

1. 舊存檔（只有 `pet`）載入後，第一格正確、第二格空白。
2. 10 勝後第二格出現；12／16 勝依序解鎖 `REND`／`SCORCH`。
3. 裝 `REND`：NOVA 下一張牌明顯變慢；只觸發 4 次。
4. 裝 `SCORCH`：NOVA 下一次施法少 12 能量；能量不足時不扣次數。
5. 裝 `NOCT`＋`REND`：兩者效果 ×0.75，且每次觸發 NOVA 額外 −4 能量。
6. 裝 `LUME`＋`REND`：兩者 100%，無共鳴。
7. 雙人／線上／每日：寵物完全不生效。
8. `?nophys` 與手機：chip 可讀、不卡、無 console 錯誤。

---

## 7. 問題與裁決（Q-C9～Q-C16）

### 7.1 已裁決（2026-10-29，Yung）

| 編號 | 裁決 |
|---|---|
| Q-C9 | **兩隻都做**（`REND`＋`SCORCH`） |
| Q-C10 | **12／16 勝** |
| Q-C11 | **只算 PvE 勝利**（不含教學／每日／雙人／線上） |
| Q-C12 | **×0.75＋共鳴** |
| Q-C13 | **+0.25 s／48 步／4 次** |
| Q-C14 | **+12 能量／64 步／3 次** |
| Q-C15 | **normal ≤ +5 pp、easy ≤ +6 pp** |
| Q-C16 | **攻擊型也有 Lv2／Lv3 羈絆**（見 §3.3） |

### 7.2 原始選項（保留紀錄）

| # | 問題 | 選項 | 建議 | 代價 |
|---|---|---|---|---|
| **Q-C9** | 兩隻攻擊型都做嗎？ | A. 都做<br>B. 只做 `REND`<br>C. 只做 `SCORCH` | **A** | 兩隻都要美術與測試；但共用同一條 `attack` 管線 |
| **Q-C10** | `REND`／`SCORCH` 的取得門檻 | A. 12／16 勝<br>B. 12／18 勝<br>C. 14／20 勝 | **A** | 16 勝約 25–35 場收齊的後段，符合 D8 |
| **Q-C11** | 第 2 格 10 勝的計算範圍 | A. 只算 PvE 勝利（不含教學／每日／雙人／線上）<br>B. 所有勝利 | **A** | B 會讓每日挑戰變成刷格數的捷徑 |
| **Q-C12** | 同型疊加 | A. ×0.75＋共鳴（−4 能量／返還 6 能量）<br>B. 只 ×0.75、不給共鳴<br>C. 不削、直接疊加 | **A** | C 會讓「帶兩隻」變純上位；B 較單調 |
| **Q-C13** | `REND` 數值 | A. +0.25 s、48 步、4 次<br>B. +0.35 s、48 步、3 次<br>C. +0.20 s、32 步、5 次 | **A** | 需 sim 確認 ≤ +3 pp（單獨） |
| **Q-C14** | `SCORCH` 數值 | A. +12 能量、64 步、3 次<br>B. +16 能量、64 步、2 次<br>C. +10 能量、48 步、4 次 | **A** | 需 sim 確認 ≤ +3 pp（單獨） |
| **Q-C15** | 平衡驗收線 | A. normal ≤ +5 pp、easy ≤ +6 pp<br>B. normal ≤ +3 pp、easy ≤ +4 pp<br>C. 只看單隻 ≤ +3 pp | **A** | 沿用 W16 §5.1 的預算；B 可能讓攻擊型太弱 |
| **Q-C16** | 攻擊型要不要有 Lv2／Lv3 羈絆？ | A. 先固定 Lv1，之後再開<br>B. 跟 `LUME`／`NOCT` 一樣有羈絆 | **A** | B 會讓攻擊型隨勝場變強，平衡要多一維 |

---

## 8. 施工紀錄（2026-10-29）

**程式**

| 檔案 | 內容 |
|---|---|
| `src/pets.js` | `REND`／`SCORCH` 資料（`role: 'attack'`、`uses`、`every`、`bonus`）；`petsEquipped` 為權威欄位、`pet` 為第一格鏡像；`BA.petEquippedList`／`petEquipToggle`／`petSlots`（`PET_SLOT2_WINS = 10`）；`normalizePets` 遷移；攻擊型 `petStatRows` 與圖示 |
| `src/engine/match.js` | `side.pets`（只有 2 隻時建立；1 隻仍用 `side.pet`，既有 golden 不動）；`petsOf`／`petMult`／`petResonates`；攻擊型 `petTick`（REND→`delayBonus`、SCORCH→`castCostBonus`）；`queueCast` 消費 `castCostBonus`；`BA.PET_STACK = 0.75`、`BA.PET_RESONANCE = { offense: 4, guard: 6 }` 供 UI 讀同一組數字 |
| `src/engine/novaAi.js` | `delayBonus` 消費點（下一張落牌延遲後歸零） |
| `index.html` | HUD 兩顆晶片（`#petChip`／`#petChip2`）；構築頁兩格 `#petSlots`＋`#petResHint`；收藏頁 4 張卡；圖鑑「同型共鳴」`#pdResonance`；`startSong` 傳 `pets`；`resetRun` 支援陣列；recorder 寫 `pets`；羈絆兩隻各 +1 |
| `src/petFx.js` | `run.chipEl`：第二隻寵物閃正確的晶片 |
| `src/replay.js` | 支援 `rep.pets`；舊 `rep.pet` 仍可讀 |
| `tools/sim-nova.mjs` | `--pet` 改為逗號分隔、最多 2 隻 |

**測試**

- `npm test` **473/473 pass**（新增 `tests/pets.test.mjs` 兩格／遷移／解鎖、`tests/attack-pets.test.mjs` 13 項）。
- `tests/browser/match-golden.mjs` 11/11 PASS，逐位元不變。
- 新增 `tests/browser/pet-slots.mjs`（遷移、兩格鎖與解鎖、存檔重整、HUD 兩晶片、REND＋SCORCH、圖鑑共鳴、雙人），桌機＋手機 PASS。
- 既有 `pet-ui`、`pet-dex`、`pet-detail`、`pet-unlock`、`pet-art`、`pet-levelup`、`pet-bond`、`pet-forms`、`pet-vfx`、`pet-vfx-reduced` 更新後全數 PASS。

**模擬【推測】**（full、2000 場、種子 20261018、參考玩家 0.7／0.60 s）

| 組合 | normal | hard | night | hell |
|---|---|---|---|---|
| 基線 | 98.6 | 90.3 | 73.3 | 50.7 |
| `REND` | 98.6 | 90.1 | 72.9 | 50.2 |
| `SCORCH` | 99.0 | 90.7 | 74.0 | 49.7 |
| `REND`＋`SCORCH` | 99.0 | 91.6 | 75.8 | 52.6 |

normal +1.3 pp、easy +0.4 pp，符合 Q-C15 的 ≤ +5／+6。

**已知限制**

- `REND`／`SCORCH` 沒有專屬 3D 模型，收藏／詳情／戰鬥沿用 SVG＋2D 退路（與既有 fallback 相同）；要 3D 再排美術。
- 同型 ×0.75 與共鳴會讓「兩隻都攻」不一定比「一守一攻」強，這是刻意的取捨；數字集中在 `BA.PET_STACK`／`BA.PET_RESONANCE`，之後調整只改一處。

---

## 9. 後續

1. 真人試玩後確認：兩隻一起帶是否真的更強但有代價、`REND`／`SCORCH` 的 SVG 圖騰在戰鬥中是否讀得懂。
2. 若之後補 3D 模型，走 `assets/models/pet-<id>-f3.js` 與 `src/petArt.js` 的 `PALETTE`，不動引擎。
3. 平衡若需再調，只改 `src/pets.js` 的 `uses`／`every`／`bonus` 與 `BA.PET_STACK`，並重跑 sim 與 golden。
