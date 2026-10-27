# W12：寵物系統第二批（發現、收藏、第二隻、養成、正式美術）

> 狀態：**施工中**（2026-10-27，`feat/w11-pet-assistant` 延續）。
> 基準：W11 完成（流明，解除型，每場 1 次）。W11 指引見 [w11-guidance.md](w11-guidance.md)。
> 本批分四段，每段可獨立提交、獨立試玩：
>
> | 段 | 內容 | 狀態 |
> | --- | --- | --- |
> | W12a | 發現／解鎖：第二場 PvE 勝利後才獲得流明 | ✅ 施工完成（本文件 §2） |
> | W12b | 收藏頁＋第二隻寵物「宵」（吸能量） | ✅ 施工完成（§3） |
> | W12c | 養成／羈絆等級 | ✅ 施工完成（§4） |
> | W12d | Blender 3D 模型與正式美術 | ⬜ 待模型（§5） |
>
> 原則不變：寵物是戰術支援，不是節奏輔助；不自動拍牌、不看 Perfect、不加分、不改牌堆。只在對 NOVA 的單人 PvE 生效。

---

## 1. 裁決與原則

| 編號 | 問題 | 裁決 |
| --- | --- | --- |
| Q-P12 | 什麼時候拿到第一隻寵物？ | **第二場 PvE 勝利後**（`profile.wins >= 2`）。新存檔一開始沒有流明；舊存檔沒有 `pets` 欄位者視為已擁有。 |
| Q-P13 | 發現要破梗嗎？ | 未獲得前只顯示剪影、「？？？」與「再贏 N 場」；能力文字與名字在揭示視窗才出現。 |
| Q-P14 | 第二隻的定位？ | **干擾型：吸 NOVA 能量**（W11 §11 的建議）。不做攔截型（直接擋施法，較強，需另審）。 |
| Q-P15 | 收藏頁範圍？ | 一個獨立畫面：所有寵物的圖示、定位、能力、擁有狀態、羈絆等級、裝備切換。每場仍只帶 1 隻。 |
| Q-P16 | 養成影響什麼？ | 只給**小幅度、可模擬**的效果；不增加控制解除次數（W11 已證明 2 次＝normal +7 pp）。等級上限 3。 |
| Q-P17 | 正式美術怎麼進遊戲？ | Blender 建模 → 匯出網格資料 → 內嵌成 JS（沿用 `assets/models/*.js` 的 file:// 作法）→ three.js 小 viewer。不引入外部 GLTFLoader。 |

---

## 2. W12a：發現與解鎖（✅）

### 2.1 規則

- 解鎖條件寫在寵物資料：`unlockWins: 2`。
- `BA.petUnlockCheck(profile)`：
  - 掃描 `BA.PETS`，找第一隻「有 `unlockWins`、尚未擁有、`profile.wins >= unlockWins`」的寵物。
  - 符合時寫入 `profile.pets[id] = true` 並回傳定義；不符合回傳 `null`。
  - 不負責存檔與畫面（由 `index.html` 的 `checkPetUnlock()` 做）。
- `profile.wins` 只在 PvE 結算勝利時 +1（`finish()`）；雙人、線上、每日、回放不計。
- 教學 1 與教學 2 都是 PvE，會計入勝場；也就是「教學 1 勝＋教學 2 勝」會在教學 2 結算時拿到流明。這是刻意設計：新玩家最早在教學結束就認識搭檔。

### 2.2 存檔

```js
// 新存檔
pets: { LUME: false }, pet: null

// 舊存檔（沒有 pets 欄位）
pets: { LUME: true }   // adoptSavedProfile() 在合併 freshProfile 前先看原始資料
```

- 不能只靠 `normalizePets` 判斷「缺漏」：讀檔會 `Object.assign(freshProfile(), raw)`，會先補上 `false`。因此新增 `adoptSavedProfile(raw)`，在合併前檢查 `raw.pets`。
- 匯入存檔走同一條 `adoptSavedProfile()`。
- 重置進度（`#mReset`）用 `freshProfile()`，回到未擁有。

### 2.3 畫面

- 構築頁「搭檔」區塊：
  - 未擁有：圖示灰階＋「?」徽章、名字「？？？」、說明「再贏 N 場 PvE 勝利後揭曉能力」、按鈕 disabled（淡化）。
  - 已擁有：原 W11 外觀（名稱、完整說明、裝備／卸下）。
- 揭示視窗 `#petGet`（獨立 fixed 覆蓋層，z-index 60，不在 `SCREENS`）：
  - 內容：圖示、`NEW PARTNER`、`獲得搭檔 · 流明`、完整能力說明、裝備並繼續／之後再說。
  - `finish()` 在 `show('#results')` 後延遲 700ms 呼叫 `checkPetUnlock()`，先讓勝負進場。
  - 啟動時也呼叫一次：若舊存檔已達條件但尚未領取，補揭示；一般情況不會觸發。
  - Esc、點背景、之後再說都只關閉視窗；擁有狀態已寫入，之後可在構築頁裝備。
- 減少動態：揭示視窗不淡入、圖示不呼吸。

### 2.4 測試

- `tests/pets.test.mjs`：`unlockWins`、`petUnlockCheck` 邊界、舊存檔不重複發放。
- `tests/browser/pet-unlock.mjs`（新）：
  - 新存檔鎖定、按鈕 disabled、名字「？？？」。
  - 第一勝只更新「再贏 1 場」，等 900ms 也不揭示。
  - 第二勝延遲揭示、擁有表與存檔同步、結算仍在下面。
  - 裝備並繼續 → `profile.pet` 與存檔都是 LUME；重整不重複揭示。
  - 之後再說 → 已擁有、不自動裝備。
  - 舊存檔（沒有 `pets`）→ 視為已擁有、不重複揭示。
  - 桌機與手機：揭示卡片不出界。

---

## 3. W12b：收藏頁與第二隻寵物「宵」

### 3.1 宵（NOCT，吸能量）

| 欄位 | 值（**已由 sim 校正**） |
| --- | --- |
| id | `NOCT` |
| 名稱 | 宵 |
| 定位 | 干擾型（吸能量） |
| 效果 | 每 2 小節吸走 NOVA 16 點能量（NOVA 剩餘不足時只吸剩下的；Lv2／Lv3 各 +1／+2） |
| 每場次數 | 6 |
| 間隔 | 32 步（2 小節） |
| 首次 | 第 32 步（開局 2 小節後） |
| 觸發 | 自動；只在對 NOVA 的單人 PvE |
| 不做事項 | 不造成控制、不觸發免疫、不改分數／牌堆／難度 |
| 解鎖 | `unlockWins: 6`（暫定；第二隻要有份量，但不拖太久） |

- 引擎：在 `humanTick()`（每次 `advance`）檢查 `side.pet` 是 `NOCT`、`rivalOn()`、非多人類局、`uses < 6`、`curStep() >= nextAt`。
- 觸發時：`nova.energy = max(0, nova.energy - drain)`；`uses++`；`nextAt = st + 32`；發 `petAct` 事件（`cleared: 'ENERGY'`, `amount`）。NOVA 能量為 0 時只把 `nextAt` 往後推，不扣次數。
- 沒有裝備時 side 沒有 `pet`，既有 golden 不變。
- 回放：`pet` 欄位照 W11；舊回放沒有就停用。
- sim 校正（參考玩家、11 首、每首 2000 場，`sim-suite --pet NOCT`）：

| 版本 | easy | normal | hard | hell |
| --- | --- | --- | --- | --- |
| 無寵物（基準） | 82.0 | 52.2 | 27.5 | 8.8 |
| 6 能量／4 次（初稿） | 81.6 | 50.4 | 28.3 | 9.4 |
| 18 能量／6 次（W12b） | 82.9 | 54.4 | 29.5 | 11.7 |
| 16 能量／6 次（W12c 基礎） | 82.8 | 54.4 | 29.6 | 11.5 |
| 18 能量／6 次（W12c Lv3） | 82.9 | 54.4 | 29.5 | 11.7 |

- 初稿 6／4 幾乎沒有體感（normal 甚至略低於基準）。20／6 時 hard 中位數 30.9，超出絕對目標 25±5 的上緣；退回 18／6 後 normal +2.2 pp、hard +2.0 pp、hell +2.9 pp，四個難度絕對值都在目標 ±5 內。
- **W12c 調整**：W12c 要給 Lv2／Lv3 留升級空間，但 18／6 已經吃掉 hard 的容許上限。因此把基礎降為 **16 能量**，Lv2／Lv3 各 **+1／+2**（最高回到 18）。16／6 與 18／6 的模擬中位數在誤差內（82.8／54.4／29.6／11.5 對 82.9／54.4／29.5／11.7），升級後不會超過原本校正過的強度。
- NOCT 的價值主要在拉長 NOVA 的施法間隔，對 hard／hell 的影響比 easy 明顯。

### 3.2 收藏頁

- 新畫面 `#petDex`，加入 `SCREENS`。
- 入口：
  - 構築頁搭檔區塊加「收藏」按鈕。
  - 主選單可之後再加（本批先從構築頁進）。
- 版面：`wrap` ＋ `pet-dex-grid`（桌機 2 欄、手機 1 欄）。
- 每張卡：
  - 圖示（未擁有：灰階＋?）、名字（未擁有：？？？）、定位標籤（解除／干擾）。
  - 能力說明（未擁有：只寫解鎖條件）。
  - 擁有狀態、羈絆等級（W12c 接上）。
  - 裝備／卸下按鈕；一次只能裝備 1 隻，切換時自動卸下另一隻。
- 回到構築頁時同步 `renderPetBox()`。
- 雙人／線上／每日的說明照舊寫在卡片底部。

### 3.3 構築頁調整

- 搭檔區塊保留「目前裝備」摘要；多一隻後不再寫死 `BA.petList()[0]`。
- 若尚未擁有任何寵物：顯示「第二場 PvE 勝利後揭曉」。
- 若已擁有但未裝備：顯示最後獲得的寵物或第一隻已擁有者，按鈕「裝備」。
- 切換裝備只寫 `profile.pet`，不影響對局中已建立的 `side.pet`。

### 3.4 測試

- `tests/pets.test.mjs`：NOCT 資料、`unlockWins`、`petUnlockCheck` 依序解鎖、一次只裝備一隻。
- `tests/pet.test.mjs`：NOCT 每 32 步吸 18 能量、6 次用完、NOVA 沒能量不扣次數、沒有 NOCT 不變、雙人停用、不觸發免疫。
- `tests/browser/pet-dex.mjs`（新）：收藏頁兩張卡、鎖定狀態、裝備切換、手機不溢出。
- `pet-ui.mjs`：HUD 晶片要能顯示 NOCT（名稱／次數）；NOCT 觸發時飄字「宵 吸取 18 能量」。
- Golden：既有 fixture 不重錄；新增 `deck-noct`（117 trace rows，6 次吸取）。
- 實測：`npm test` 391/391、`pet-dex`／`pet-ui`／`pet-unlock` 桌機＋手機 PASS、`match-golden` 11/11 PASS。

---

## 4. W12c：養成／羈絆（✅）

### 4.1 規則

- 每隻寵物獨立 `bond`（羈絆點）：**裝備該寵物並在 PvE 勝利**時 +1。輸局、雙人、線上、每日、回放不計。
- 等級：Lv1（0）→ Lv2（3 點）→ Lv3（8 點）。上限 Lv3。
- 存檔：`profile.petBond = {}`（每隻寵物一個 key）；缺漏＝0，舊存檔不追溯。`BA.petBond`／`petBondLevel`／`petBondNeed`／`petBondAdd` 是唯一入口。
- 效果只加在小地方，不增加解除次數、不改間隔：
  - 流明：Lv2 解除時回復 4 能量；Lv3 回復 8 能量（仍受能量上限限制）。
  - 宵：基礎吸能量由 W12b 的 18 降為 **16**，Lv2 每次 +1、Lv3 每次 +2（最高回到 18）。
- 引擎：`side.pet` 多了 `level`，但 **Lv1 不寫欄位**，既有 golden 的狀態快照逐位元不變。`petReact` 依等級回能量、`petTick` 依等級加吸能量。
- 回放：`pet` 欄位可以是字串（舊回放／Lv1）或 `{ id, level }`；錄製與重播都保留等級。
- 顯示：
  - 構築頁搭檔標題：`流明 Lv2 · 3/8`。
  - 收藏頁卡片：等級、羈絆進度、Lv2／Lv3 效果說明（未擁有時不顯示）。
  - 結算：勝利時在標題下加一行「宵 羈絆 +1（Lv1 · 1/3）」；升級時「宵 的羈絆提升到 Lv2！（吸取量 +1）」。
- 減少動態：沿用既有規則，沒有新增動畫。

### 4.2 sim

- **宵**：W12b 的 18／6 已接近 hard 的容許上限（29.5，目標 25±5）。W12c 把基礎降為 16／6（82.8／54.4／29.6／11.5，與 18／6 在誤差內），Lv3 回到 18／6（82.9／54.4／29.5／11.7），升級後不會超過原本校正過的強度。20／6 的 hard 30.9 超出上緣，不採用。
- **流明**：參考玩家（`sim-suite` 預設）不使用能力卡，能量對勝率沒有作用，因此 Lv3 的完整曲表與 Lv1 相同（83.0／54.6／30.0／11.2，差異來自模擬誤差）。另外用 5 首、每首 1000 場、`--player-cards smart --loadout FOG,ABSORB,OVERDRIVE` 比較 Lv1 與 Lv3：Lv1 76.1／47.3／22.7／8.7、Lv3 77.5／47.8／19.7／9.3（normal +0.5、easy +1.4、hard −3.0、hell +0.6，都在 1000 場的模擬誤差內）。能量回復只在實際用卡時才有價值，這是刻意的小幅度設計。

### 4.3 測試

- `tests/pets.test.mjs`：門檻、`petBondNeed`、每隻分開累積、升級只回報一次、舊存檔第一次增加才建立。
- `tests/pet.test.mjs`：流明 Lv2／Lv3 回 4／8 能量（含上限）、Lv1 不多帶欄位、宵 Lv2／Lv3 吸 17／18。
- `tests/replay.test.mjs`：帶等級的寵物回放保留等級與回復量。
- `tests/browser/pet-bond.mjs`（新）：構築／收藏顯示、勝利 +1 與升級提示、輸局不加、Lv3 效果真的進對局、舊存檔從 0 開始、桌機＋手機。
- Golden：既有 fixture 不重錄（Lv1 狀態與事件不變）。

---

## 5. W12d：Blender 正式美術（✅）

### 5.1 目標

- 流明與宵各一個低多邊形、可辨識的 3D 圖騰（不是人形）；金色發光線框＋半透明核心，符合遊戲霓虹／靜謐主題。
- 用途：
  1. 收藏頁的寵物圖示區（104px，待機擺動與呼吸）。
  2. 揭示視窗（W12a）播放一次登場動畫（150px）。
  3. 戰鬥 HUD 仍用 SVG（效能與可讀性），不塞 3D。
  4. **構築頁的搭檔框維持 SVG**（38px）：每個 renderer 都是一個 WebGL context，為了 38px 的圖示多開一個不划算，而且小尺寸下線框 SVG 反而更清楚。這是 W12d 的偏離項，若之後搭檔框放大到 80px 以上再評估。

### 5.2 管線

1. Blender 建立獨立 collection（`PetArt`，不動 `HeavyOni_Armature`），相機與燈光另建；渲染預覽確認輪廓。建模腳本：`tools/pet-art.py`。
2. 匯出網格：位置、索引 → 量化（bbox 置中、int16 位置＋uint16 索引）→ base64 → `assets/models/pet-<id>.js`（掛 `BA.petModels`）。轉檔工具：`tools/build-pet-models.mjs`；中間 JSON 與預覽圖放 `.tmp-pet-art/`（gitignore）。
3. `index.html` 用 three.js 建立小型 renderer（`antialias: true`、DPR 上限 2），只在收藏頁／揭示視窗可見時渲染。
4. 材質：`MeshStandardMaterial`；`core` 發光、`frame` 金屬、`shard` 碎光，另加霓虹 `LineSegments` 疊層與背後柔光 sprite。減少動態時停止旋轉、只顯示靜態。
5. 載入失敗或 WebGL 不可用：退回現有 SVG 圖示（`BA.petIconSvg`），不可空白。

**座標與尺寸（實作裁決）：**

- Blender 是 Z 軸向上、three 是 Y 軸向上。**在解碼時換軸**（`x, z, -y`）而不是靠 group 旋轉：這是純旋轉（det = +1，三角形繞向不變），group 的 rotation 就全部留給待機動畫，不必再分內外兩層。沒換軸的話模型會「躺平」（up 軸變成景深）。
- 模型原始高度 1.42～1.55，相機（`z=3.3`、`fov 28`）可視高約 1.65，直接畫會被撐滿裁切。統一縮到 **1.2 / max(size)**（LUME 0.774、NOCT 0.845），柔光 sprite 同步乘上 fit。

### 5.3 效能與測試

- 手機：模型面數上限約 3k 三角面（實際 LUME 1974 頂點／3912 三角面、NOCT 1164／2308）；renderer 尺寸不超過 220×220；只在可見時 `requestAnimationFrame`，`document.hidden` 時跳過，卸載即 `dispose()` 幾何／材質／貼圖。
- 內嵌體積：`pet-lume.js` 46.7 KB、`pet-noct.js` 27.8 KB（base64），不新增外部請求，`file://` 直開可載入。
- 測試：`tests/browser/pet-art.mjs`（desktop＋mobile）驗證模型可載入且頂點 > 0、轉軸後直立且縮放落在 1.2、收藏頁掛 canvas／鎖定留 SVG、揭示視窗 intro 由小放大到 fit、關閉即卸載、減少動態固定角度不轉、版面不溢出。
- 不影響既有 `bgWhite`／`holoAd` 模型與首頁 3D。

---

## 6. 施工順序

| 步驟 | 內容 | 測試 |
| --- | --- | --- |
| 1 | W12a 解鎖與揭示 | `pets.test.mjs`、`pet-unlock.mjs`、`pet-ui`、`npm test`、golden |
| 2 | W12b 資料與引擎（NOCT） | `pets.test.mjs`、`pet.test.mjs`、`match-golden`（新 fixture） |
| 3 | W12b 收藏頁與切換 | `pet-dex.mjs`、`pet-ui` |
| 4 | W12b sim 校正 | `sim-suite --pet NOCT` |
| 5 | W12c 羈絆 | Node＋瀏覽器 |
| 6 | W12d Blender 模型與 viewer | `pet-art.mjs`、手機效能 |
| 7 | 文件與驗收 | 全部 |

---

## 7. 待確認

| 編號 | 問題 | 建議 |
| --- | --- | --- |
| Q-P18 | 第二隻解鎖門檻 6 勝？ | 先 6 勝；若試玩覺得太久改 4 勝 |
| Q-P19 | 宵的吸能量數值？ | **已定案：18 能量／6 次／32 步**（sim：normal +2.2 pp，四難度絕對值都在 ±5 內） |
| Q-P20 | 羈絆要不要影響戰鬥？ | 要，但只給小效果（能量），不增加解除次數 |
| Q-P21 | 收藏頁入口只在構築頁？ | 是；主選單入口等有更多寵物再加 |
