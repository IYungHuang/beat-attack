# W14：寵物形態、Lv3 目標任務與特殊奧義（施工指引骨架）

> **2026-11-01 更新：W14c 奧義已重新設計並由製作人定案，見 [`docs/design/w14c-pet-ult-design.md`](../design/w14c-pet-ult-design.md)。它取代本文件與 w13-guidance 的奧義部分（Q-P39～Q-P43）；W14b 改為暫不施工（Lv3 直接解鎖奧義）。**
>
> 狀態（2026-10-28）：W14a **已合併**（PR #109，merge `cae92c0`）；W14d **已合併**（PR #110，merge `77eb391`）；W14b／W14c 設計已裁決、**等真人試玩後施工**（W14c 另等奧義鍵 `R` 裁決）。完整設計與裁決見 [w13-guidance.md](w13-guidance.md) §5、§9（Q-P22、Q-P26、Q-P32～Q-P47，全部照建議）。
> 依賴：W13a（戰鬥圖騰 `buildTotem`、`petFx`）、W13b（升級卡、`petSeen`）。
> 施工前要先把本文件補成完整指引（照 w11／w12／w13 格式：範圍、檔案指標、測試、sim 表）。

## 1. 分段（Q-P32：W14a → W14b → W14c）

| 段 | 內容 | 影響平衡 | 前置 | 狀態 | 估計 |
| --- | --- | --- | --- | --- | --- |
| W14a | 每階段形態：Lv1 微光／新月（現行 W12d 模型）、Lv2 流明環／弦月（程式化配件＋調色）、Lv3 曙光／蝕月（各一個 Blender 新輪廓，約 3k 三角面、≤ 50 KB）；形態跟著羈絆等級自動切換，收藏頁預覽各階；W13b 升級卡接 `form` 參數播變身 | 否 | W13a、W13b | ✅ #109（`cae92c0`） | 2～3 人日【推測】 |
| W14b | Lv3 目標任務＋材料：曙光碎片／月砂；對 NOVA 單人 PvE 勝利 easy 1／normal 2／hard 3／hell 4（裝備中、Lv3、任務未完成），每日挑戰每天第一勝 +2；任務＝收集 24 → hard 以上試煉勝利 1 場；存檔 `petQuest` | 否 | W14a、B6（已合併）、checksum v2 | ⏸ 等真人試玩；指引 §5 待補 | 1.5～2 人日【推測】 |
| W14d | 寵物圖鑑展示頁（§4）：大 3D 舞台＋進化鏈＋風味文＋完整規則＋數值／羈絆；已裁決 Q-P49～Q-P56 | 否 | W14a | ✅ #110（`77eb391`） | 1.5～2 人日【推測】 |
| W14c | 特殊奧義：流明「曙光結界」、宵「蝕月」；手動、一場一次、第 8 小節後；只在對 NOVA 單人 PvE；寫進回放；sim 校正 | **是** | W14b；奧義鍵 `R` 待確認 | ⏸ 未施工 | 3～4 人日【推測】 |

## 2. 施工前必查

- **鍵位衝突（Q-P42 施工前檢查結果）**：單人局 `q`／`w`／`e` 已是能力卡 1～3（`index.html` keydown 約 8771 行），雙人 P1 也是 `KeyQ/W/E`（`src/input.js`）。**`E` 不能用**。建議改用 **`R`**（單人局與雙人 P1 區都未使用、在 QWE 旁邊）；手機照裁決點寵物晶片。需製作人確認 `R`。
- 存檔 checksum v2（Q-P46）：`_ckv: 2`、納入 `petBond`／`petQuest`，舊 `_ck` 對得上就靜默改簽；先修 B6 第 1～2 項（＝B6a／B6b，施工指引 [b6-guidance.md](b6-guidance.md)）。B6 已施工（PR #107）：v2 已含 `petQuest`；**W14b 發材料與 `petQuest` 進度前必須檢查 `BA.punish.canEarnProgress(profile)`**（Q-S1 方案 B：篡改存檔不發）。
- 奧義 sim（Q-P44）：`tools/sim-nova.mjs` 加 `--pet-ult`、`--ult-policy first|smart`；Lv3＋奧義（smart）下 `tools/sim-suite.mjs` 參考玩家 11 曲中位數維持 **W10e 目標 80／50／25／10 ±5**（W15 Q-T1 更正）；所有數字實測前標【估計】。
- golden：既有 fixture 逐位元不變；另加奧義 fixture。

## 3. W14a 每階段形態（施工指引）

> 狀態：**已施工**（分支 `feat/w14a-pet-forms`，draft PR #109；施工筆記見 §3.10）。裁決來源：w13-guidance §5.2（Q-P26、Q-P33～Q-P35）。

### 3.1 範圍

| 做 | 不做 |
| --- | --- |
| 每隻寵物 Lv1／Lv2／Lv3 三種 3D 外觀，**形態＝目前羈絆等級**（`BA.petBondLevel`），不加存檔欄位 | 不改平衡、不改引擎狀態快照（golden 逐位元不變） |
| Lv1＝現行 W12d 模型（不重建、檔案不變） | 不改戰鬥 HUD 晶片的 SVG（`BA.petIconSvg`，各形態共用） |
| Lv2＝`buildTotem` 內程式化配件＋調色（不進 Blender） | 不做 Lv3「奧義時完全展開」動畫（W14c） |
| Lv3＝每隻一個 Blender 新輪廓（`pet-lume-f3.js`／`pet-noct-f3.js`） | 不做 W14b 任務／材料 |
| 收藏頁：每張卡可切換預覽 Lv1～Lv3；構築頁／結算頁顯示目前形態 | |
| 戰鬥圖騰（W13a `petFx`）用開局時的等級形態 | |
| W13b 升級卡播變身（舊→白光→新，≤ 1.6 s、不擋按鈕；減少動態直接顯示新形態） | |

形態名（Q-P34 暫名，放在 `src/pets.js` 的 `forms`，改名只改一處）：

| 寵物 | Lv1 | Lv2 | Lv3 |
| --- | --- | --- | --- |
| 流明 `LUME` | 微光 | 流明環 | 曙光 |
| 宵 `NOCT` | 新月 | 弦月 | 蝕月 |

### 3.2 W12d 的 Blender → three.js 流程（沿用）

1. **建模**：`tools/pet-art.py`（Blender 背景模式 `blender -b --python tools/pet-art.py`）。用 bmesh 拼基本形（`octa`、`torus`、`crescent`…）、`make()` 三角化、`norm()` 縮到指定高度，每個零件掛 `core`／`frame`／`shard` 三種材質之一；`export()` 依材質分 part 寫 `{mat, verts, tris, pos, idx}` 到 `.tmp-pet-art/<name>.json`，順便用 EEVEE 出一張 `preview.png` 對照。
2. **編碼**：`node tools/build-pet-models.mjs lume.json noct.json` → 位置量化成 **int16**（`off` + `scale` 每軸共用）、索引 **uint16**，都 base64，寫成 `assets/models/pet-<id>.js`，內容是 `BA.petModels.<ID> = { size, off, scale, parts:[{mat,pos,idx}] }`（一般 `<script>`，file:// 可用、不需 bundler／fetch）。
3. **解碼**：`src/petArt.js` `geometry()` 解 base64、**換軸 (x, z, −y)**（Blender Z-up → three Y-up，純旋轉、繞向不變）、`computeVertexNormals()`；`buildTotem()` 用 `fit = 1.2 / max(size)` 統一畫面高度，每個 part 一個 Mesh＋`EdgesGeometry(28)` 霓虹線框，背後一個柔光 Sprite（`white` 主題改 NormalBlending、不透明度 .35）。
4. **箱上 Blender**：原本沒有，已裝 **Blender 5.2.3 LTS**（官方 linux-x64 tar.xz 解到 `/home/box/opt/blender-5.2.3-linux-x64/`）。驗證：用它重跑 `pet-art.py` → `build-pet-models.mjs`，`pet-lume.js`／`pet-noct.js` **逐位元相同**（git 無 diff），流程可重現。

W14a 的擴充：
- `pet-art.py` 加 `--forms 1,3`（`--` 之後的參數；預設 `1` 與現在完全相同）。form 3 另建 `PetArt_LUME_F3`／`PetArt_NOCT_F3`，輸出 `lume-f3.json`／`noct-f3.json`、`preview-f3.png`。
- `build-pet-models.mjs` 改成吃任意個 json：檔名 `lume-f3.json` → `assets/models/pet-lume-f3.js`、`BA.petModels.LUME_F3`。超過 50 KB 直接報錯退出。
- 新材質種類 `void`（蝕月黑核：深色、低金屬、幾乎不發光）；`petArt.material()` 認得它，其他種類照舊。

### 3.3 三種形態做法

**Lv1**：不動。`buildTotem(id, {form:1})` 的輸出（幾何、材質、mesh 數）與 W13 完全相同。

**Lv2（程式化，`src/petArt.js` `addFormAccessories()`）**：在 Lv1 模型外加：
- 流明環：一圈新的傾斜軌道環（`TorusGeometry`＋其 `EdgesGeometry`）＋**一個 `InstancedMesh`（8 顆八面體碎光衛星）**沿環公轉；core `emissiveIntensity` 1.5 → 2.1；調色＝frame 往暖白偏。
- 弦月：外圍**星屑環**（`InstancedMesh` 14 顆小八面體＋細環）＋第二道內側細環；core 加亮；調色＝frame 往藍紫偏。（「月牙加厚」改成內側細環加粗月牙觀感：不改 Lv1 幾何，避免進 Blender；見 §3.8 D3）
- 衛星公轉走 `totem.update(t)`（只改 InstancedMesh 的 matrix，不建物件）；`makeView` 與 `petFx` 每幀呼叫，減少動態時固定不轉。
- 共用材質種類 → 不增加新 shader program（`InstancedMesh` 會多一個 instancing 變體，於 prepare 時一起預編譯）。

**Lv3（Blender 新輪廓）**：
- 曙光：八面體核心＋**放射冠**（12 根錐形光刺扇形排開）＋左右各 3 片**光翼**（細長菱形葉片）＋一圈細環；約 3k 三角面。
- 蝕月：**黑核**（icosphere、`void` 材質）＋**日冕環**（粗環＋16 根放射焰尖）＋外側一道細月牙弧；約 3k 三角面。
- 每檔 ≤ 50 KB（base64，build 時檢查）；換軸、fit 1.2 規則同 W12d。

### 3.4 程式介面（檔案指標）

| 檔案 | 改動 |
| --- | --- |
| `src/pets.js` | 每隻 def 加 `forms: {1,2,3}` 名稱；`BA.petFormName(id, lv)`、`BA.petForm(profile, id)`（＝`petLevel`，未擁有回 1） |
| `tools/pet-art.py`、`tools/build-pet-models.mjs` | §3.2 擴充 |
| `assets/models/pet-lume-f3.js`、`pet-noct-f3.js` | 新檔；`index.html` 在 `pet-lume.js`／`pet-noct.js` 後面加 `<script>` |
| `src/petArt.js` `buildTotem(id, {theme, form, glow})` | `form` 1/2/3 真正生效：3 → 用 `petModels[ID_F3]`（沒有就退回 Lv1 並 `console.info` 一次）；2 → Lv1＋`addFormAccessories`；`group.userData.form` 記實際形態；回傳多 `update(t)` |
| `src/petArt.js` `makeView` | 新增 `opts.morph = {from, to}`（升級卡）：兩個 totem 都預先建好、放同一場景；`view.setForm(f)`（收藏頁切換預覽，換 totem 不換 renderer）；`opts.silhouette` 由 CSS 處理（見 §3.6） |
| `src/petFx.js` `prepare(id, theme, form)` / `build3d(id, theme, form)` | 快取鍵加 form；開局一次建好＋預編譯 |
| `index.html` 約 7257 行 | `petFx.prepare(ME().pet.id, profile.theme, ME().pet.level || 1)`（從回放的 runInit 也成立） |
| `index.html` `renderPetDex` | 卡片加 3 顆形態鈕（`.pet-form-btn`，`aria-pressed`），預設＝目前等級；未達成的階段可預覽但顯示剪影＋「Lv3 解鎖」 |
| `index.html` `renderResultPet` | 升級時 `mount(..., {morph:{from:levelBefore,to:levelAfter}})`＋形態字 `.plv-form`「Lv2・流明環」 |
| `index.html` `renderPetBox`／`remountResultPet`／`showPetGet` | 傳目前形態（新獲得＝Lv1） |

### 3.5 升級卡變身時間軸（`makeView` morph，t 從掛載起算）

| t | 畫面 |
| --- | --- |
| 0～400 ms | 舊形態由小放大（沿用 introMs 400） |
| 400～700 ms | 白光 Sprite 由 0 放大到蓋住模型並回落、整體縮放脈衝 1 → 1.12 → 1；550 ms 左右（白光最亮）舊 group 隱藏、新 group 顯示 |
| 700～1000 ms | 新形態 y 軸轉一圈（ease-out）後回到一般擺動 |
| 700～1000 ms | `.plv-form`「Lv2・流明環」淡入（CSS animation-delay .7s） |
| 1000～1300 ms | 新效果文字（perk，沿用 W13b，delay 往後挪到 1.0s） |

- 只改 `visible`／scale／rotation，不改材質（不觸發 shader 重編）；兩個 totem 在掛載時就建好、首幀一起 render 一次（預編譯）。
- 全長 1.3 s（≤ 1.6 s）；按鈕不受影響（canvas `pointer-events:none`，`#rCta` 300 ms 內可點，沿用 W13b 測法）。
- 減少動態：直接新形態、不轉不閃，文字一次出現＋一次色閃（沿用 W13b `plv-rm`）。

### 3.6 收藏頁預覽與三主題

- 預覽鈕切換用 `view.setForm(f)`：第一次切到某形態時建 totem（收藏頁非戰鬥，允許這一次的建構／編譯），之後快取。重繪收藏頁時回到目前形態。
- 未達成形態：canvas 加 class `is-silhouette` → CSS `filter: brightness(0)`＋主題色描邊陰影（dark/neon 用淡色光暈、white 用灰影），名稱照顯示（形態名非祕密），下方小字「Lv3 解鎖」。未擁有的寵物不顯示形態鈕（維持 W12 灰階剪影）。
- 三主題：形態只改造型與配件；調色是寵物色系內的小偏移，`white` 柔光沿用 NormalBlending .35；白光包覆在 `white` 改成 NormalBlending、偏暖白，不讓白底「消失」。

### 3.7 測試

| 檔案 | 內容 |
| --- | --- |
| `tests/pets.test.mjs`（擴） | 每隻 3 個形態名；`petForm` 跟等級（bond 0/3/8 → 1/2/3）；未擁有 → 1 |
| `tests/pet-models.test.mjs`（新） | 4 個模型檔都 ≤ 50 KB；f3 三角面 2.4k～3.6k；解碼後索引不越界；Lv1 檔 hash 與 W12d 相同 |
| `tests/pet-fx.test.mjs`（擴） | `prepare(id, theme, form)` 快取鍵含 form；同參數不重建 |
| `tests/browser/pet-art.mjs`（擴） | 兩隻 × 三形態都能 build、直立（包圍盒高 > 寬×0.6 的規則照舊）、高度 ≈ fit 1.2、`userData.form` 正確；三主題 |
| `tests/browser/pet-forms.mjs`（新） | 收藏頁形態鈕：預設目前等級、切換後 `userData.form` 變、未達成有 `is-silhouette`；桌機＋手機；無 console error |
| `tests/browser/pet-levelup.mjs`（擴） | 升級後 1.6 s 內 canvas 內是新形態（`userData.form === levelAfter`）、`.plv-form` 文字、`#rCta` 300 ms 內可點；減少動態直接新形態 |
| `tests/browser/pet-vfx-perf.mjs`（擴） | Lv2／Lv3 戰鬥圖騰：觸發時無 shader 編譯（`renderer.info.programs` 不變）、無 > 50 ms long task |
| 回歸 | `match-golden`、全部 `pet-*`、`hex-physics`、單元測試逐檔跑 |
| 截圖 | `/workspace/w14a-forms-<theme>.png`（兩隻 × 三形態，dark／white／neon）、`/workspace/w14a-levelup*.png|webm` |

### 3.8 估計與細節決定

- 估計：Blender 兩個輪廓 0.5、編碼／petArt 形態 0.75、收藏頁＋升級卡 0.5、petFx 0.25、測試＋截圖 0.5 → **約 2.5 人日【推測】**（在 §1 的 2～3 內）。
- 以下是**細節選擇，已直接決定並照此施工**（不影響範圍／平衡，製作人想改可事後調）：
  - D1 收藏頁「預覽各階」：三階都可點，未達成以剪影＋「LvN 解鎖」顯示（§5.2 原寫「已達成和下一階的剪影」，現在連 Lv3 也可預覽剪影，資訊量相同、操作較一致）。
  - D2 形態名在收藏頁永遠顯示（非祕密）；卡片 Lv 行改成「Lv2 流明環 · 5/8」。
  - D3 弦月「月牙加厚」改用內側細環＋星屑環表現，不改 Lv1 幾何（Lv2 不進 Blender 的裁決優先）。
  - D4 文字分隔用使用者指定的「Lv2・流明環」（全形中點）。
  - D5 戰鬥 HUD 晶片 SVG 各形態共用（3D 只在圖騰）。
  - D6 Lv3 曙光的光翼做成「半展開」靜態造型；「完全展開」留給 W14c 奧義。
  - D7 `void` 材質是新的 shader 參數組合但同為 MeshStandardMaterial，program 由 prepare 預編譯，戰鬥中不會首次編譯。

### 3.9 新的待決問題（Q-P48+）

**沒有會實質改變 W14a 範圍的新問題**；上面 D1～D7 都是細節，已決定並記錄。以下一題僅供製作人參考，不擋施工：

- **Q-P48（不擋）形態暫名定案時機**：Q-P34 的六個名字仍是暫名。建議：W14a 先用暫名上線（只在 `src/pets.js` `forms` 一處），W14c 奧義命名時一起定案。

### 3.10 施工筆記（與上文的差異）

- 收藏頁卡片多了 3 顆形態鈕，測試裡原本的 `querySelector('button')`（裝備鈕）改成 `.cta button`（`pet-dex`、`pet-levelup`）。
- 「Lv2 流明環 · 4/8」只放在收藏頁卡片；構築頁 `#petLv` 維持「Lv1 · 2/3」（版面窄，形態名改由 3D 圖示表現）。
- 變身預建拆兩個 task：掛載這一拍只建舊形態（第一幀照常編譯），新形態＋白光在 `setTimeout(0)` 的 `prep()` 建好並 `renderer.compile`；若 timer 被延遲，paint 在白光開始前（250 ms）同步補做。實測（SwiftShader）掛載 44～75 ms，與無變身的 45 ms 同級；換形前後 `renderer.info.programs` 不變（`pet-forms` ④ 驗）。
- 白光 Sprite 尺寸改成 `fit × (0.7 + 0.8 × 亮度)`，避免露出方形邊。
- `pet-vfx-perf` 改成在宵 Lv2、流明 Lv3 下跑，並驗 `__petFx.totemForm()`。
- 除錯掛鉤：`BA.petArt._paintAt(view, ms)`（截圖／逐格驗證用）、`petFx.totemForm()`、`BA.petArt.MORPH`（時間軸常數）。
- 已知：`pet-vfx-perf` 的 long task 寬鬆門檻（基準 + 60 ms）在本機 SwiftShader 上**連 main 也會偶發失敗**（main 2 跑 1 敗；本分支 Lv1 設定 2 跑 1 敗）；單幀 render 量測 Lv1／Lv2／Lv3 差 ≤ 0.3 ms，非形態造成。嚴格項（programs 不增、play／每幀 < 8 ms、補跑 ≤ 2 步）都通過。

## 4. 寵物圖鑑展示頁（進化型態＋說明）——**已裁決，已施工**（W14d，PR #110；差異見 §4.11）

> 來源：製作人追加需求（2026-10-28）：「像寶可夢一樣華麗的展示進化型態與說明的頁面」。設計選擇列為 §4.9 Q-P49～Q-P56，**2026-10-28 製作人已裁決**：Q-P52 改為「進頁自動播」，其餘照建議（細節見 §4.10）。暫定段名 **W14d**（不影響平衡）。

### 4.1 目標

一隻寵物一頁的「圖鑑詳情」：大尺寸可旋轉的 3D 模型、Lv1 → Lv2 → Lv3 進化鏈（箭頭上寫條件）、每階形態名＋風味文＋能力說明、數值與羈絆進度。**完整規則寫在這裡**（戰鬥 HUD 只放短版 `short`）。

### 4.2 版面

靜態示意（一次性腳本，用 W14a 真模型＋單一 renderer 出縮圖；不是正式實作）：`/workspace/w14a-showcase-mock-{dystopia-lume-desktop,white-noct-desktop,neon-lume-desktop,dystopia-noct-mobile}.png`。

桌機（≥ 900 px，兩欄）：

```
┌───────────────────────────────────────────────────────────┐
│ ← 收藏    流明  LUME   〔解除〕                    裝備中 ✓ │
├──────────────────────────────┬────────────────────────────┤
│                              │ Lv2・流明環                 │
│     （大 3D 舞台 420×420）      │ 「風味文 1～2 句」             │
│   自動慢轉＋拖曳旋轉            │ ── 能力 ──                  │
│   背景：寵物色放射光＋地台光環    │ 完整規則（desc＋此階 perk）    │
│                              │ ── 數值 ──  Lv1 / Lv2 / Lv3 │
│                              │ 回復能量     0 /  4 /  8    │
│                              │ ── 羈絆 ── ████████░░ 5/8   │
├──────────────────────────────┴────────────────────────────┤
│  [Lv1 微光] ──羈絆 3──▶ [Lv2 流明環] ──羈絆 8──▶ [Lv3 曙光(剪影)] │
│                      ▶ 播放進化                            │
└───────────────────────────────────────────────────────────┘
```

手機（< 640 px，單欄）：標題列 → 3D 舞台（`min(78vw, 46vh)`）→ 進化鏈（三格各約 92 px、箭頭縮成「›」＋條件小字，360 px 寬放得下）→ 形態名＋風味文 → 能力 → 數值表（橫向三欄）→ 羈絆條 → 底部固定「裝備／回收藏」。點進化鏈任一格＝切換舞台形態（`aria-pressed`），← → 鍵也可切換。

### 4.3 視覺（三主題）

| 主題 | 舞台背景 | 進化鏈 | 剪影 |
| --- | --- | --- | --- |
| dystopia（暗） | 寵物色徑向光（流明暖金、宵藍紫）＋地台橢圓光環、細掃描線 | 金色箭頭；目前階金框發光 | 黑剪影＋淡色外光暈 |
| white | 淺紙底＋寵物色淡暈（NormalBlending，不用加法）、灰色地台陰影 | 深灰箭頭；目前階寵物色框 | 黑剪影＋灰影（沿用 W14a） |
| neon | 洋紅／青雙色光暈、地台霓虹環 | 霓虹箭頭＋發光 | 黑剪影＋霓虹描邊 |

- 進場：舞台由小放大＋地台光環展開（≤ 600 ms），文字依序淡入；切換形態用 W14a 已有的 `setForm`（減少動態時直接換）。
- 進化動畫：用 W14a `makeView` 的 morph（白光包覆 → 換形 → 旋轉，1.3 s）；進頁自動播、可跳過、可重播，規則見 §4.10。

### 4.4 內容與資料

- 都放 `src/pets.js`（單一來源）：沿用 `name`／`role`／`desc`／`perk`／`forms`；新增 `lore: {1,2,3}`（風味文，每階 ≤ 40 字）。
- **能力說明與數值表由資料產生**（`desc`＋`perk[lv]`、`refund`／`drainBonus`／`uses`／`cooldown`），不手寫數字，避免與平衡漂移；測試驗文字裡的數字＝資料。
- 解鎖條件：Lv1＝獲得（`unlockWins`：流明 2 勝、宵 6 勝）；Lv2＝羈絆 3；Lv3＝羈絆 8。W14b 的 Lv3 目標任務／W14c 奧義上線後，鏈尾再加「奧義」節點（見 Q-P53）。
- 風味文暫稿（給製作人改，見 Q-P51）：
  - 流明｜微光：「在雜訊裡醒來的一點光，會替你擋下第一道干擾。」／流明環：「光繞成了環，每擋一次，就把能量還給你。」／曙光：「長出光冠與羽翼的流明，是 NOVA 最怕看見的黎明。」
  - 宵｜新月：「從 NOVA 的影子裡剝下來的一彎月，安靜地偷走它的能量。」／弦月：「星屑繞著弦月轉，吸得更深，也更安靜。」／蝕月：「黑核吞下月光，日冕在邊緣燃燒——NOVA 的能量無處可逃。」

### 4.5 鎖定階段

- 已擁有、未達成的階：舞台與鏈上都用剪影（沿用 W14a `is-silhouette`），顯示條件「羈絆 8 解鎖（目前 5）」；名稱／風味文／能力是否顯示見 Q-P50。
- 未擁有的寵物：只顯示 Lv1 剪影＋獲得條件（「對 NOVA 勝利 6 場（目前 3）」），Lv2／Lv3 為「？」（見 Q-P50）。

### 4.6 效能

- **整頁只用一個 WebGL renderer**：大舞台＝一個 `makeView`；進化鏈縮圖用同一個 renderer 依序 `_paintAt`＋`toDataURL` 成 `<img>`（W14a 截圖已驗證此法，避開約 16 個 context 上限），以 `(id, form, theme)` 快取。離開頁面 `unmount` 釋放。
- 進頁後下一個 task 預建另兩個形態＋`renderer.compile`（同 W14a `prep()` 做法），之後切換形態／播放進化不編 shader；拖曳旋轉只改 transform。
- 減少動態：不自動旋轉、不播進場與進化動畫（直接顯示最終狀態；重播鈕仍在，按了也是直接換形）、拖曳仍可用。
- 自動播放的鏈式變身（Lv1→Lv2→Lv3）共用同一個 view：三個形態在進頁的 `prep()` 一次建好＋預編譯，每段只改 visible／transform。

### 4.7 程式介面（預計）

| 檔案 | 改動 |
| --- | --- |
| `index.html` | 新 `<section class="screen" id="petDetail">`；`renderPetDetail(id, form?)`；收藏頁卡片點擊進入（Q-P49）；CSS `.pet-detail*`（三主題、手機） |
| `src/petArt.js` | `makeView` 加 `opts.drag`（pointer 拖曳旋轉、`touch-action: pan-y`）與 `view.snapshot(form)`（同 renderer 出縮圖）；`view.playMorph(from, to)` |
| `src/pets.js` | `lore`；`BA.petStageInfo(id, lv)` 回傳 `{name, lore, rules, stats, unlock}`（資料產生文字） |

### 4.8 測試（預計）

- `tests/pets.test.mjs`：`petStageInfo` 文字內數字＝資料；6 段 `lore` 存在且 ≤ 40 字。
- `tests/browser/pet-detail.mjs`（新）：桌機＋手機 × 三主題；進化鏈切換（`aria-pressed`、`userData.form`）；鎖定剪影與條件文字；未擁有狀態；頁面上 WebGL context 只有 1 個；預建後切換／播放進化 `programs` 不增；減少動態；手機不溢出、不重疊；無 console error。
- 回歸：golden、全部 `pet-*`。截圖 `/workspace/w14d-*.png`。
- 估計：**1.5～2 人日【推測】**。

### 4.9 新的待決問題（Q-P49～Q-P56）

> Q-P48 已在 §3.9 使用，所以從 Q-P49 起編。

- **Q-P49 入口**：(A) 收藏頁點卡片（圖或名字）進詳情頁，卡片保留裝備鈕；(B) 收藏頁直接改成詳情頁（左右切寵物）；(C) A＋升級卡加「查看進化」連結。**建議 A**：收藏頁維持一覽＋裝備，詳情是下一層；升級卡不加連結，以免打斷結算流程。
- **Q-P50 未達成階段要露多少（劇透）**：(A) 全露（剪影＋名稱＋風味文＋能力）；(B) 剪影＋名稱＋條件，風味文與能力顯示「？？？」直到達成；(C) 全藏（剪影＋「？？？」）。**建議 B**：W14a 已決定形態名非祕密（D2），能力數字留驚喜；未擁有的寵物只露 Lv1 剪影＋獲得條件，Lv2／Lv3 為「？」。
- **Q-P51 風味文誰寫、寫多長**：**建議**用 §4.4 暫稿上線（每階 ≤ 40 字、只有 zh-TW），放 `src/pets.js` `lore`，製作人／文案事後改一處即可。
- **Q-P52 頁面上要不要播進化動畫**：(A) 不播；(B) 已達成的箭頭旁有「▶ 播放進化」按鈕，按了才播；(C) 進頁自動播。原建議 B。**裁決：C 進頁自動播**（另保留重播鈕；細節 §4.10）。
- **Q-P53 Lv3 任務／奧義要不要先放進鏈**：W14b／W14c 尚未施工。**建議**：本段只做三節點；W14b 上線時鏈尾加「試煉」節點（材料 0/24 → 試煉勝利），W14c 再加奧義說明。不先放佔位（避免預告未完成內容）。
- **Q-P54 互動**：**建議**自動慢轉（約 0.25 圈／秒）＋拖曳旋轉（放手後慣性回到自動轉）；不做縮放、不做陀螺儀。
- **Q-P55 數值呈現**：(A) 三階對照表；(B) 只寫目前階的文字。**建議 A**（由資料產生的小表＋完整規則文字），未達成階的格子依 Q-P50 顯示「？」。
- **Q-P56 排程**：**建議**作為 W14d、在 W14a（PR #109）合併後另開分支與 PR，排在 W14b 之前（W14b 的任務進度需要地方顯示，本頁正好接）。不影響平衡、golden。

### 4.10 裁決紀錄（2026-10-28）

| 題 | 裁決 |
| --- | --- |
| Q-P49 入口 | 照建議 A：收藏頁點卡片（圖或名字）進詳情頁；卡片保留裝備鈕；升級卡不加連結 |
| Q-P50 劇透 | 照建議 B：未達成階＝剪影＋名稱＋條件，風味文／能力「？？？」；未擁有＝只露 Lv1 剪影＋獲得條件 |
| Q-P51 風味文 | 照建議：§4.4 暫稿上線（≤ 40 字、zh-TW），放 `src/pets.js` `lore` |
| Q-P52 進化動畫 | **C：進頁自動播**＋重播鈕（下列細節由施工者決定） |
| Q-P53 任務／奧義節點 | 照建議：本段只做三節點，W14b／W14c 上線時再加 |
| Q-P54 互動 | 照建議：自動慢轉＋拖曳，不縮放 |
| Q-P55 數值 | 照建議 A：三階對照表（資料產生），未達成格「？」 |
| Q-P56 排程 | 照建議：W14d，#109 合併後另開分支／PR，排在 W14b 之前 |

**Q-P52 自動播放細節（施工者決定）**：
1. **播什麼**：從 Lv1 依序播到**目前等級**（Lv2＝一段 1→2；Lv3＝1→2 再 2→3，兩段之間停 250 ms，總長約 2.9 s；實作約 2.1 s，見 §4.11）；目前 Lv1 或未擁有＝不播，只播進場放大。進化鏈的箭頭與節點跟著動畫依序點亮。
2. **頻率**：**每次進入詳情頁播一次**（從收藏頁點進來才算進入）；在頁內切換舞台形態、切換主題、重繪時不重播；不寫存檔。
3. **可跳過**：動畫期間點／按舞台、或按任意鍵（Space／Enter／Esc）→ 立刻跳到最終狀態（目前形態、白光關閉、文字全部顯示）。跳過不阻擋其他按鈕：裝備／回收藏／進化鏈在動畫中照樣可點，點進化鏈＝跳過並切到那一階。
4. **重播**：保留「▶ 重播進化」鈕（目前 ≥ Lv2 才顯示），按了照第 1 點從 Lv1 再播一次。
5. **減少動態**：不自動播，直接顯示最終狀態；重播鈕仍在，按了也直接換形（只有一次色閃，沿用 W13b `plv-rm`）。
6. **效能**：同 §4.6，進頁下一個 task 建好三個形態＋預編譯；自動播放開始前若還沒建好，在第一段白光前同步補做（W14a `prep()` 的保險）。動畫期間只改 visible／transform，不新編 shader。
7. **文字**：每段換形時，右側標題同步換成「Lv2・流明環」→「Lv3・曙光」，風味文跟著淡入；能力／數值表在動畫結束（或跳過）後才顯示最終階，避免中途閃爍。
8. **測試追加**：`pet-detail.mjs` 驗：進頁自動播（Lv3 時依序出現 form 1→2→3）、只播一次（頁內切換不重播、回收藏再進來才重播）、點舞台／按 Esc 跳到最終狀態、動畫中裝備鈕可點、重播鈕重播、減少動態直接最終狀態、`programs` 在動畫中不增。

### 4.11 施工筆記（與上文的差異）

- **API 名稱**：§4.7 的 `view.playMorph(from, to)` 改成 `makeView(opts.chain = [1, 2, 3])`（掛載即播）＋ `view.play(forms)`（重播）＋ `view.skip()`（跳到最終形態、關白光、回呼 `onForm`／`onDone(true)`）＋ `view.setForm(f)`（切階，清掉佇列）。其他新選項：`opts.drag`、`opts.spin`（rev/s，減少動態＝0）、`opts.forms`（要預建的形態）、`opts.intro`、`opts.thumb`、`onForm`／`onDone`／`onPrep`；常數 `BA.petArt.CHAIN_GAP = 250`。升級卡的 W14a morph 行為不變。
- **長度**：每段沿用 W14a 的 morph 時間軸（白光 → 換形 → 收光），兩段之間 250 ms；Lv3 實測約 2.1 s（SwiftShader，從點擊到 `playing=false` 1.7～2.2 s），不是 §4.10 估的 2.9 s。重播前留 150 ms（`REPLAY_LEAD`）。
- **WebGL**：進詳情頁先把收藏卡片的 3D 全部 unmount，整頁只有 1 個 renderer；回收藏時 `renderPetDex()` 重掛。進化鏈縮圖用同一個 renderer 的 `view.snapshot(f)`（2D canvas → dataURL，每個 task 一張，快取 key＝`id|form|theme`），不另開 context。
- **預建**：`prep()` 在掛載後的下一個 task 建好 `forms`（擁有＝1/2/3，未擁有＝1）＋白光並 `renderer.compile`；動畫前後 `renderer.info.programs` 不變（`pet-detail` 驗）。
- **跳過**：點舞台（canvas `pointerdown`，沒有 3D 時 `#pdStage` click）、Esc／Enter／Space **只在播放中**有效；焦點在按鈕上按 Enter／Space 時照常觸發按鈕並同時跳過。點進化鏈節點＝跳過＋切階。←／→ 在節點上切階（未擁有固定 Lv1）。
- **減少動態**：`isReducedMotion()` 或設定 `profile.reducedMotion` 任一成立 → 不自動播、不自轉（仍可拖曳）、重播＝直接換形＋ `.pd-rm` 色閃（不另用 `plv-rm` class，效果相同）。
- **換主題**：`setTheme()` 會重繪詳情頁（保留選中階、不重播、地台光環不重展開）。
- **手機**：單欄，順序 標題列 → 舞台 → 進化鏈 → 文字；「重播／裝備」鈕 sticky 在底部。
- **入口**：收藏卡片的名字改成 `<button class="pet-dex-name">`（aria-label「…：查看詳情」），3D 圖也可點；卡片裝備鈕保留。
- 測試：`tests/browser/pet-detail.mjs`（桌機＋手機＋減少動態，截圖 `w14d-*.png`）；單元 `tests/pets.test.mjs` 加 `petStageInfo`／`lore` 兩項。

## 5. W14b／W14c 待補

- 每段的檔案／函式指標、測試清單、sim 結果表、施工順序。
- **排程（2026-10-28）**：W14b／W14c 依製作人指示**等真人試玩後再施工**；W14c 另等奧義鍵 `R` 裁決，施工前必跑 `sim-suite`（W10e 目標）。本節會在開工前補成完整指引（照 w11／w12／w13 格式）。
