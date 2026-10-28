# B6：存檔篡改判定與懲罰（🤡）修正（施工指引）

> 狀態：**Q-S1～Q-S11 已裁決（2026-10-28）；B6a～B6d 已施工完成並合併**（分支 `docs/b6-save-tamper`，PR #107，merge `b817a33`）。施工紀錄見 §10。
> 來源：`docs/backlog.md` B6（2026-10-27 Yung 回報對戰中出現 🤡）；W13 指引 §5.6／Q-P46（checksum v2）。
> 下游：**W14b（Lv3 目標任務＋材料）施工前必須先完成 B6a、B6b**（`w14-guidance.md` §1）。
> 本批分四段，每段可獨立提交：
>
> | 段 | 內容 | 是否需裁決 | 狀態 |
> | --- | --- | --- | --- |
> | B6a | 演出外洩：小丑與偷錢計時器在離開結算時一律清掉；教學不觸發 | 否（純 bug；教學豁免見 Q-S6） | ✅ 方案 B 下小丑與偷錢整段移除（§10） |
> | B6b | checksum v2：`_ckv: 2`、覆蓋欄位擴充、v1→v2 靜默改簽、沒有 `_ck` 不再誤判、`tampered` 不寫進存檔 | Q-S2～Q-S5 | ✅ `src/saveguard.js`（§10） |
> | B6c | 懲罰語意改版（標記＋停發進度獎勵，取代偷錢與小丑） | ✅ Q-S1＝方案 B | ✅ `_tf`＋🎭 說明＋重置存檔（§10） |
> | B6d | 測試與工具：抽出 `src/saveguard.js`、測試用簽章 helper、`npm test` 在 Node 20 的問題 | Q-S9～Q-S11 | ✅ `seedProfile()`、`package.json`、`?dev`（§10） |
>
> 原則：**寧可漏抓，不可誤判。** 這是單機、存檔在本機 localStorage 的原型，checksum 只擋「隨手改數字」，原始碼公開可讀，不是安全機制。任何正常玩家的存檔（W10b 前的舊檔、沒有 `_ck`、v1 簽章、W13 新增 `petSeen`）都不能被判成篡改。

---

## 1. 現況（2026-10-28 `main`，`50159bb` 之後）

| 位置 | 內容 |
| --- | --- |
| `index.html` 約 3977 行 | `SAVE_KEY = 'beat-attack-proto-v03'` |
| 約 3980 `computeChecksum(p)` | 31 進位滾動雜湊，覆蓋 `coins｜wins｜loadoutSlots（缺省 3）｜owned（排序後 k:v）｜JSON(cardLevels)｜JSON(cardBranches)` |
| 約 3996 `isSaveTampered(p)` | 沒有 `_ck`：只要 `wins > 0` 或有 `cardLevels`／`cardBranches` 就判篡改；有 `_ck`：`_ck !== computeChecksum(p)` 就判篡改 |
| 約 4013～4019 | 讀檔：`adoptSavedProfile()`（與 `freshProfile()` 合併）**之後**、正規化（`loadoutSlots` 重算、`normalizePets`）**之前**判定，寫入 `profile.tampered` |
| 約 4022 | 判篡改時 300ms 後在首頁主題按鈕旁掛 🎭（`showMask`） |
| 約 4160 `save()` | 先重算 `_ck`，再把**整個** `profile`（含 `tampered`）寫進 localStorage |
| 約 7858 `finish()` | 單人結算時若 `isActive` → `scheduleSteal()`＋`spawnClown()`。`online`／`playback`／`daily`／`pvp` 前面已提早 return，不會觸發；教學 `tut1`／`tut2` **會**觸發 |
| 約 8096 `finishClaim()` | `removeClown()` 的**唯一**呼叫點（3 選 1 獎勵流程結束才會走到） |
| 約 8765 匯出 | `JSON.stringify(profile)`（含 `tampered`、`_ck`） |
| 約 8773 匯入 | `adoptSavedProfile(data)` → `normalizePets` → `save()`；**不驗證**，直接重新簽章 |
| `src/punish.js` | `isActive = !!profile.tampered`；`scheduleSteal`：2～5 次、每次延遲 2～10 秒、扣 10～30 金幣，**不存檔**，只有 `console.warn`；`spawnClown`：48px 🤡 每 50ms 移 8px；`removeClown`；`showMask`／`hideMask` |

---

## 2. 重現與根因

重現方式：Playwright＋`tests/browser/helpers.mjs` 的 `launchGame`（`file://`，IIFE 拆開後可直接讀 `profile`、`computeChecksum`），用系統 Chrome（`PW_CHROMIUM=/usr/bin/google-chrome`）。腳本只在本機跑、**未提交**；步驟寫在下表，施工時改寫成正式測試（§7）。

| 編號 | 情境 | 結果 | 標記 |
| --- | --- | --- | --- |
| R1 | 正常存檔後，直接 `localStorage.setItem` 改 `wins`（不重簽）再開頁 | `tampered = true`，首頁出現 🎭 | ✅ 已重現 |
| R2 | 帶著 R1 的存檔打一場**輸掉、沒有目標獎勵**的單人局 | 結算畫面有 🤡；回首頁 🤡 還在；進下一場對戰 🤡 還在走（與 Yung 錄影 t=0.3s 就在走一致）；偷錢在 `save()` **之後**才發生：記憶體 500→428，存檔仍是 540；整個 session 維持 `tampered`；存檔裡多了 `"tampered": true` | ✅ 已重現 |
| R2' | R2 之後重新整理 | `tampered = false`、沒有 🤡：結算時的 `save()` 已用竄改後的數值重新簽章。**篡改被洗白，偷掉的錢也沒存進去** | ✅ 已重現 |
| R3 | 篡改存檔下完成教學 2 | 結算後出現 🤡（教學 2 的獎勵 `openPick` 回呼不走 `finishClaim`，不會清掉） | ✅ 已重現 |
| R4 | 刪掉 `_ck`、保留 `wins > 0` | `tampered = true`（backlog 第 2 項的誤判來源） | ✅ 已重現 |
| R5 | 刪掉 `_ck`、`wins = 0`、`coins = 999999` | `tampered = false`、金幣 999999 照收（漏抓） | ✅ 已重現 |
| R6a | 匯入一份**簽章正確**、但帶 `"tampered": true` 的 JSON（例如在判定中匯出的檔） | 該 session `tampered = true`（匯入不重算判定，直接沿用欄位）；重開頁才恢復 | ✅ 已重現 |
| R6b | 匯入一份改過 `coins`／`wins`、`_ck` 對不上的 JSON | 照單全收、重新簽章、`tampered = false`（匯入＝洗白管道） | ✅ 已重現 |
| R7 | 改 `petBond`（例如 `LUME: 99`）或 `petSeen` | 不會被抓（不在覆蓋範圍） | ✅ 已重現 |
| R8 | 有效 v1 存檔刪掉 `loadoutSlots`（簽章時是 4 格） | `tampered = true`：判定看的是合併預設值後的 3 | ✅ 已重現（正常流程寫不出這種檔，屬健壯性問題） |
| R9 | Yung 2026-10-27 的實際存檔 | 無法取得；最可能是 W12 驗收時在 `localhost:8000` 用瀏覽器工具直接注入狀態（繞過 `save()`），與 R1 同型 | 【推測】 |

### 2.1 根因整理

1. **演出外洩（R2、R3）**：小丑在**結算**時產生（`punish.js` 註解寫「對戰中小丑」，實際並不在對戰中產生），卻只有 `finishClaim()` 會移除。沒有目標獎勵、教學 2、從結算按「回首頁」／「再來一場」等路徑都不經過 `finishClaim()`，於是小丑跟著到首頁與下一場。`show()`、`toMenu`、`startSong` 都沒有清理；偷錢計時器也沒有清。
2. **誤判來源**：
   - 繞過 `save()` 的外部寫入（R1／R9）。repo 內 `tests/browser/pet-bond.mjs`（約 111 行，`wins = 10`）與 `pet-unlock.mjs`（約 185 行，`wins = 4`）就是同一寫法：複製存檔、改勝場、直接 `setItem`、不重簽，所以這兩支測試其實一直在「篡改狀態」下跑，只是沒有斷言 `tampered`。【已讀程式碼確認寫法；R1 證明此寫法必定觸發】
   - 「沒有 `_ck` 但有勝場」一律判篡改（R4）：舊檔、測試種子、手動清掉 `_ck` 的人都會踩到。
   - `tampered` 被寫進存檔與匯出，匯入時原樣沿用（R6a）。
   - 判定看的是「合併預設值後」的物件，且覆蓋到會在讀檔時重算的衍生欄位 `loadoutSlots`（R8）。
3. **漏抓**：匯入不驗證（R6b）；`wins = 0` 時刪 `_ck` 可任意改金幣（R5）；`petBond`、`pets`、`talents`、`bestScores` 不在覆蓋範圍（R7）。
4. **懲罰本身無效**：偷錢不存檔、沒有畫面回饋、在結算或下一場才發生；而判定中任何一次 `save()` 都會把竄改值重新簽章（R2'），**懲罰只持續一個 session，竄改的好處卻永久保留**。

---

## 3. B6a：演出外洩（純 bug，不需裁決）

- `src/punish.js` 新增 `BA.punish.clear()`＝`removeClown()`＋清空 `stealTimers`。
- 呼叫點集中在 `index.html` 的 `show(sel)`（約 6090 行）：**目標畫面不是 `#results` 時**呼叫 `clear()`；`startSong()`（約 7161 行）開頭再呼叫一次保險。`finishClaim()` 裡原本的 `removeClown()` 可保留（冪等）。
- 教學 `tut1`／`tut2` 結算不觸發懲罰（Q-S6 建議豁免）。
- 若 Q-S1 裁決後已不再有小丑與偷錢，本段只剩 `clear()` 的清理與測試，仍先做（避免日後再加演出時重蹈覆轍）。

---

## 4. B6b：checksum v2 與版本遷移

### 4.1 存檔格式

```jsonc
{
  "coins": 540, "wins": 9, "...": "...",
  "_ck": "1a2b3c4d",   // v2 雜湊
  "_ckv": 2             // 新增；沒有此欄位＝v1
  // 不再寫 "tampered"（只存在記憶體）
}
```

### 4.2 v2 覆蓋欄位

| 欄位 | v1 | v2 | 理由 |
| --- | --- | --- | --- |
| `coins`、`wins`、`owned`、`cardLevels`、`cardBranches` | ✅ | ✅ | 核心經濟與成長 |
| `loadoutSlots` | ✅ | ❌ | 讀檔時由 `BA.loadoutSlots(profile)` 重算（約 4033 行），改它沒有效果，留在雜湊裡只會造成 R8 類誤判 |
| `petBond` | — | ✅ | Q-P46；羈絆等級影響戰鬥數值 |
| `petQuest` | — | ✅ | Q-P46；W14b 材料與任務進度（W14b 前欄位不存在，以 `{}` 計） |
| `pets`（擁有表） | — | ✅（建議，Q-S4） | 由勝場解鎖，改 `true` 可提前拿寵物 |
| `talents`、`talentResets` | — | ✅（建議，Q-S4） | `talents` 可改到超過點數；`talentResets` 影響重置費用 |
| `petSeen` | — | ❌ | W13b 純 UI 旗標（升級卡補播），改了不得利；**必須排除**以免 W13 舊檔誤判 |
| `bestScores`、`bestByLevel`、每日挑戰紀錄 | — | ❌（Q-S4） | 目前只在本機顯示；等 W10c4 排行榜上線再評估（屆時應由伺服器驗回放，不靠 checksum） |
| 設定與外觀（`theme`、`cbSafe`、`novaLevel`、`graphicsQuality`、`previewMute`、`lastSong`）、`loadout`、`pet`（裝備中）、`starter`、`tut1`／`tut2` | — | ❌ | 偏好或由覆蓋欄位推得出；改了不得利 |

- 序列化改用**穩定排序**（遞迴依 key 排序的 JSON），不再依賴物件插入順序；缺欄位一律以空值（`0`／`{}`）計，**不讀合併預設值後的物件**，而是讀 `JSON.parse` 出來的原始資料。
- 雜湊演算法可沿用 31 進位（擋隨手改即可）；文件與註解明說這不是安全機制。

### 4.3 讀檔判定流程（取代 `isSaveTampered`）

```
raw = JSON.parse(localStorage[SAVE_KEY])
verdict = verifySave(raw):
  _ck 不存在                         → 'unsigned'   （不判篡改，見 Q-S2）
  _ckv 不存在（v1）
      v1Checksum(raw) === _ck        → 'migrate'    （靜默改簽 v2，Q-P46）
      否則                            → 'tampered'
  _ckv === 2
      v2Checksum(raw) === _ck        → 'ok'
      否則                            → 'tampered'
  _ckv > 2（新版存檔被舊版打開）      → 'unknown'    （不判篡改，見 Q-S5）
profile = adoptSavedProfile(raw)；正規化；
profile.tampered = (verdict === 'tampered')   // 只在記憶體
'unsigned'／'migrate'／'unknown' → 立刻 save()（寫成 v2）
```

- `v1Checksum` 必須與現行 `computeChecksum` **逐位元相同**（含 `loadoutSlots || 3` 與 `JSON.stringify` 插入順序），否則所有舊檔會一次全部誤判。測試用固定 fixture 鎖住（§7）。
- 讀到的 `tampered` 欄位一律忽略；`save()` 與匯出都不寫 `tampered`。
- 匯入走同一個 `verifySave()`（Q-S3）：判篡改時照樣匯入，但標記 `tampered`；不再「匯入即洗白」。

### 4.4 不誤判清單（每一項都要有測試）

| 存檔 | 預期 |
| --- | --- |
| 全新（localStorage 空） | `ok`（新簽 v2） |
| W10b 前舊檔（無 `_ck`、無勝場） | `unsigned` → 靜默簽 v2，不懲罰 |
| 無 `_ck` 但有勝場／等級（舊測試種子、手動清掉） | `unsigned` → 靜默簽 v2，不懲罰（Q-S2） |
| v1 簽章正確（W10b～W13 的正常玩家） | `migrate` → 靜默簽 v2，不懲罰 |
| v1 簽章正確＋W13 新增的 `petSeen`、W12 的 `pets`／`petBond` | `migrate`（v1 不看這些欄位） |
| v1 簽章正確但缺 `loadoutSlots` 以外的非覆蓋欄位 | `migrate` |
| v2 簽章正確、key 順序被打亂（例如匯出後別的工具重排） | `ok`（穩定排序） |
| 帶 `"tampered": true` 的正確存檔 | `ok`／`migrate`，記憶體 `tampered = false` |

### 4.5 判篡改（`tampered`）時的效果

依 Q-P46 已裁決部分：**不發 W14b 材料、不推進 `petQuest`**。其餘效果見 §6（Q-S1）。

---

## 5. 遷移時程與相容性

- B6b 合併後第一次開頁：所有 v1／無簽章的正常存檔都會被靜默改寫成 v2，玩家看不到任何變化。
- 回退（舊版程式打開 v2 存檔）：舊版會用 v1 公式比對 v2 的 `_ck` → **判篡改**。原型階段只有 `main` 一個版本、沒有發佈通道，可接受；寫進 PR 說明即可。若擔心，可在 v2 存檔裡**同時**保留 `_ck1`（v1 雜湊）給舊版看——不建議，徒增欄位（Q-S5）。
- `SAVE_KEY` 不變（不另開 `-v04`），避免玩家「存檔消失」。

---

## 6. B6c：懲罰語意（**需製作人裁決**）

現行設計（W10b 骨架）＝首頁 🎭＋結算後小丑＋偷錢；如 §2.1 第 4 點，實際效果是「一個 session 的騷擾、竄改值永久保留」。候選方案：

| 方案 | 內容 | 優點 | 缺點 |
| --- | --- | --- | --- |
| A 維持現狀（只修 bug） | 小丑只在結算畫面、偷錢存檔並飄字 | 改動最小 | 仍是騷擾型；`save()` 一次就洗白，治標不治本 |
| **B 標記＋停發進度（建議）** | `tampered` 寫進簽章內的 `_tf` 欄位（黏著，存檔不洗白）；首頁 🎭 改成可點的說明「存檔異常：本存檔不再獲得材料／任務進度／天賦點」；停發 W14b 材料與 `petQuest`（Q-P46）、未來排行榜不上傳；**取消偷錢與小丑**；設定頁「重置存檔」可清除 | 可預期、不誤傷遊玩體驗、無法靠存一次檔洗白 | 判錯時影響較久 → 更依賴 §4.4 的不誤判清單 |
| C 回滾 | 判篡改時退回上一份已知正確快照（需另存備份） | 直接抵銷竄改 | 要多一份存檔與備份邏輯；誤判時會吃掉玩家真實進度，風險最高 |
| D 不懲罰 | 判篡改只記 `console.info`，重簽 | 零誤傷 | W14b 材料無保護（與 Q-P46 衝突） |

建議 **B**。✅ **裁決（2026-10-28）：方案 B，完全移除小丑與偷錢。**

---

## 7. 測試計畫

### 7.1 單元測試（Node，`tests/saveguard.test.mjs`）

前提：把 `computeChecksum`／`isSaveTampered` 從 `index.html` 抽到 UMD 模組 `src/saveguard.js`（`BA.saveguard = { v1Checksum, v2Checksum, verifySave, sign }`），`index.html` 改呼叫它。

- `v1Checksum` 對固定 fixture 的輸出等於現行 `computeChecksum`（先在抽出前用瀏覽器記下 3～4 組實際值寫死）。
- §4.4 每一列一個案例；`verifySave` 回傳值正確。
- v2：改 `coins`／`wins`／`owned`／`cardLevels`／`cardBranches`／`petBond`／`petQuest`（＋ Q-S4 定案欄位）任一個 → `tampered`；改 `petSeen`／`theme`／`loadoutSlots` → `ok`。
- key 順序打亂 → `ok`；`tampered` 欄位不影響結果。
- `_ckv: 3` → `unknown`。

### 7.2 瀏覽器測試（`tests/browser/save-guard.mjs`，桌機即可）

- R1～R8 改寫成斷言（預期值改成修正後行為）：
  - 篡改 v2 存檔 → 🎭 出現；打一場輸掉、沒有目標獎勵 → 離開結算後 `#punish-clown` 不存在（B6a）；下一場對戰中不存在。
  - 教學 2 結算不觸發。
  - 無 `_ck`＋勝場 → 不判篡改、重開後 `_ckv === 2`。
  - v1 正確存檔 → 不判篡改、重開後已改簽 v2，其他欄位逐一不變。
  - 匯入簽章錯誤的 JSON → 標記 `tampered`；匯入帶 `tampered: true` 的正確 JSON → 不標記。
  - 匯出 JSON 不含 `tampered`。
  - 依 Q-S1 結果：方案 B 時重新整理後仍為 `tampered`（黏著）、材料不增加。
- 既有測試：`pet-bond.mjs`、`pet-unlock.mjs` 改用簽章 helper（Q-S10）；其餘以 `file://` 新 context 跑、`wins = 0` 不帶 `_ck` 的種子（`real-file`、`colorblind`、`manifest`、`nova`）在新規則下仍不判篡改，維持不變。
- 回歸：`npm test` 全過、`match-golden` 全過（存檔判定不碰引擎，應逐位元不變）。

---

## 8. 施工順序與估計

| 步 | 內容 | 估計 |
| --- | --- | --- |
| 1 | B6a：`BA.punish.clear()`、`show()`／`startSong()` 清理、教學豁免＋瀏覽器測試 | 0.25～0.5 人日【推測】 |
| 2 | 抽出 `src/saveguard.js`（v1 逐位元相容）＋單元測試鎖 fixture | 0.5 人日【推測】 |
| 3 | B6b：v2 公式、`verifySave`、讀檔／匯入／匯出改寫、`tampered` 不落地＋測試 | 0.5～1 人日【推測】 |
| 4 | 測試 helper `seedProfile()`、修 `pet-bond`／`pet-unlock` | 0.25 人日【推測】 |
| 5 | B6c：依 Q-S1 裁決（方案 B：`_tf`、說明 UI、停發進度、拿掉偷錢） | 0.5～1 人日【推測】 |
| 合計 | | **2～3.25 人日【推測】**；W14b 只需等第 1～3 步 |

---

## 9. 裁決（Q-S 系列，製作人 2026-10-28）

| 編號 | 問題 | 裁決 |
| --- | --- | --- |
| Q-S1 | 懲罰語意 | ✅ **方案 B**：篡改標記 `_tf` 納入簽章（存檔洗不掉）；首頁 🎭 可點、顯示說明；依 Q-P46 停發材料／任務進度，未來排行榜不上傳；**完全移除小丑與偷錢**。 |
| Q-S2 | 沒有 `_ck` 的存檔 | ✅ 照建議：靜默簽 v2、不懲罰。 |
| Q-S3 | 匯入要不要驗證 | ✅ 照建議：走同一個 `verifySave()`；簽章錯 → 照樣匯入但標記篡改；忽略檔案裡的 `tampered` 欄位。 |
| Q-S4 | v2 覆蓋欄位 | ✅ 照建議：`coins`、`wins`、`owned`、`cardLevels`、`cardBranches`、`petBond`、`petQuest`、`pets`、`talents`、`talentResets`（＋`_tf`）；拿掉 `loadoutSlots`；`petSeen`、最高分、設定不納入。 |
| Q-S5 | 版本相容 | ✅ 照建議：`_ckv` 比程式新 → 不判篡改；B6 前的程式讀 v2 會誤判，接受，不保留 `_ck1`。 |
| Q-S6 | 教學 | ✅ 豁免。（方案 B 下已沒有任何對戰／結算懲罰，教學自然不受影響。） |
| Q-S7 | 偷錢回饋 | ✅ 照建議：方案 B 下刪除偷錢。 |
| Q-S8 | 持續多久 | ✅ 黏著到玩家重置存檔為止。 |
| Q-S9 | `package.json` 測試指令 | ✅ 改成 `node --experimental-websocket --test tests/*.test.mjs`（不加引號）；須實測 Node 20 會跑到全部測試。 |
| Q-S10 | 測試 helper | ✅ 新增 `seedProfile()`，`pet-bond`／`pet-unlock` 改用它。 |
| Q-S11 | 開發注入入口 | ✅ `?dev` 時掛 `BA.dev.patchProfile()`（內部走 `save()`）。 |

---

## 10. 施工紀錄（2026-10-28，`docs/b6-save-tamper`）

### 10.1 做了什麼

| 段 | 檔案 | 內容 |
| --- | --- | --- |
| B6b | `src/saveguard.js`（新，`BA.saveguard`，UMD） | `v1Checksum`（與 W10b `computeChecksum` 逐位元相容，單元測試用 `origin/main` 算出的 3 組 fixture 鎖住）、`v2Checksum`（`h31('v2|'+欄位=穩定序列化值)`，欄位依 Q-S4，缺欄位＝空值）、`verifySave(raw)` → `empty`／`unsigned`／`migrate`／`ok`／`unknown`／`tampered`，`tampered = status==='tampered' \|\| !!raw._tf`、`sign()`、`toSaved()`（去掉 `tampered`、篡改中加 `_tf: 1`、簽 v2） |
| B6b | `index.html` 讀檔 | 判定改看 `JSON.parse` 的原始物件（R8）；`unsigned`／`migrate`／`unknown`／`tampered` 在正規化後立刻 `save()`（靜默改簽 v2、`_tf` 落地）。`computeChecksum()`／`isSaveTampered()` 保留為包裝（`pet-levelup.mjs` 用到） |
| B6b | `index.html` `save()`／匯出／匯入 | `save()` 與匯出都走 `toSaved()`，存檔與匯出 JSON 不再有 `tampered`；匯入先 `verifySave(data)`，再以判定結果覆寫 `profile.tampered`（Q-S3：簽章錯照樣匯入但標記；檔案裡的 `tampered` 忽略） |
| B6a／B6c | `src/punish.js` 改寫、`index.html` | 刪除 `scheduleSteal`／`spawnClown`／`removeClown`／`showMask`／`hideMask`；`finish()` 的懲罰區塊與 `finishClaim()` 的 `removeClown()` 移除。新 API：`isActive`、`canEarnProgress`（W14b 發材料／`petQuest` 前必呼叫）、`canUpload`（W10c4 排行榜）、`INFO`（說明文字） |
| B6c | `index.html` UI | 首頁 HUD 靜態按鈕 `#punish-mask`（🎭，只在篡改時顯示）→ 點開 `#tamperInfo`（`role=dialog`、`aria-modal`，Esc／✕／「知道了」／點背景關閉，開著時遊戲快捷鍵不穿透）；內含「重置存檔…」（`confirm` → `removeItem(SAVE_KEY)` → 重新整理），是清除標記的唯一方式（Q-S8） |
| B6d | `package.json` | `"test": "node --experimental-websocket --test tests/*.test.mjs"`；Node 20.19.2 實測跑到 54 個檔、425 項 |
| B6d | `tests/browser/helpers.mjs` | `seedProfile(page, obj, { version: 2 \| 1 \| 'unsigned' })`：在頁面內用 `BA.saveguard` 簽章後寫入 |
| B6d | `pet-bond.mjs`／`pet-unlock.mjs` | 「舊存檔」情境改用 `seedProfile(..., { version: 1 })`（真正的 v1 舊檔），並斷言讀檔後不判篡改、`_ckv === 2` |
| B6d | `index.html` `?dev` | `BA.dev.patchProfile(patch)`：合併欄位 → `normalizePets` → `save()`，回傳寫入的存檔；**不清除既有篡改標記**（`?dev` 任何人都能開） |

### 10.2 測試

- 單元：`tests/saveguard.test.mjs` 10 項（v1 fixture、不誤判清單、v2 每個欄位竄改、R5／R6a／R7／R8、穩定序列化、`_tf` 黏著、Q-S5）。
- 瀏覽器：`tests/browser/save-guard.mjs`（桌機＋手機）：R1（🎭＋說明在畫面內、焦點、Esc 只關說明）、R2／R2′（輸一場無小丑、不偷錢、存檔與記憶體金幣一致、重新整理仍黏著、`canEarnProgress`／`canUpload` 為 false）、R3（教學 2）、重置存檔（取消不變／確定清空）、R4、v1 遷移欄位不變、R8、R5、R7、R6a／R6b 匯入、匯出、`?dev`。截圖 `b6-mask-*.png`、`b6-tamper-info-*.png`。

### 10.3 與指引的差異（施工時決定）

- **§3 的 `BA.punish.clear()` 沒做**：方案 B 已經沒有任何會殘留的演出或計時器，整段刪除比加清理更乾淨；R2／R3 由 `save-guard.mjs` 斷言「不存在 `#punish-clown`」守住。
- **重置存檔放在 🎭 說明裡，不放設定頁**：repo 原本沒有重置功能；只有被標記的存檔需要它，放在說明對話框裡可避免一般玩家誤按。之後若要通用的重置，可再加到設定頁。
- **天賦點不停發**：§6 方案 B 原文寫「不再獲得…天賦點」，但裁決只列材料／任務進度／排行榜；停發天賦點等於改平衡，故未做。說明文字也只寫材料、任務進度、排行榜。
- **材料／任務進度的「停發」目前沒有可接的程式**：W14b 尚未施工，只提供 `BA.punish.canEarnProgress(profile)`，W14b 發放時必須呼叫（已寫進 `w14-guidance.md`）。
- **R5 仍是已知漏洞**（Q-S2 接受）：同時刪掉 `_ck` 與 `_tf` 的存檔視為未簽章舊檔，一律放行。
- **v1 存檔的 R8**：v1 簽章包含 `loadoutSlots`，有效 v1 存檔若被刪掉 `loadoutSlots` 仍會判篡改（正常流程寫不出這種檔）；v2 已不含此欄位。
- 匯入一份簽章正確、沒有 `_tf` 的存檔會清除標記（等於換成另一份正常存檔），符合 Q-S3「同一個判定」。

