# W14：寵物形態、Lv3 目標任務與特殊奧義（施工指引骨架）

> 狀態：**設計已裁決，未施工**（2026-10-28）。完整設計與裁決見 [w13-guidance.md](w13-guidance.md) §5、§9（Q-P22、Q-P26、Q-P32～Q-P47，全部照建議）。
> 依賴：W13a（戰鬥圖騰 `buildTotem`、`petFx`）、W13b（升級卡、`petSeen`）。
> 施工前要先把本文件補成完整指引（照 w11／w12／w13 格式：範圍、檔案指標、測試、sim 表）。

## 1. 分段（Q-P32：W14a → W14b → W14c）

| 段 | 內容 | 影響平衡 | 前置 | 估計 |
| --- | --- | --- | --- | --- |
| W14a | 每階段形態：Lv1 微光／新月（現行 W12d 模型）、Lv2 流明環／弦月（程式化配件＋調色）、Lv3 曙光／蝕月（各一個 Blender 新輪廓，約 3k 三角面、≤ 50 KB）；形態跟著羈絆等級自動切換，收藏頁預覽各階；W13b 升級卡接 `form` 參數播變身 | 否 | W13a、W13b | 2～3 人日【推測】 |
| W14b | Lv3 目標任務＋材料：曙光碎片／月砂；對 NOVA 單人 PvE 勝利 easy 1／normal 2／hard 3／hell 4（裝備中、Lv3、任務未完成），每日挑戰每天第一勝 +2；任務＝收集 24 → hard 以上試煉勝利 1 場；存檔 `petQuest` | 否 | W14a、B6 第 1～2 項、checksum v2 | 1.5～2 人日【推測】 |
| W14c | 特殊奧義：流明「曙光結界」、宵「蝕月」；手動、一場一次、第 8 小節後；只在對 NOVA 單人 PvE；寫進回放；sim 校正 | **是** | W14b | 3～4 人日【推測】 |

## 2. 施工前必查

- **鍵位衝突（Q-P42 施工前檢查結果）**：單人局 `q`／`w`／`e` 已是能力卡 1～3（`index.html` keydown 約 8771 行），雙人 P1 也是 `KeyQ/W/E`（`src/input.js`）。**`E` 不能用**。建議改用 **`R`**（單人局與雙人 P1 區都未使用、在 QWE 旁邊）；手機照裁決點寵物晶片。需製作人確認 `R`。
- 存檔 checksum v2（Q-P46）：`_ckv: 2`、納入 `petBond`／`petQuest`，舊 `_ck` 對得上就靜默改簽；先修 B6 第 1～2 項（＝B6a／B6b，施工指引 [b6-guidance.md](b6-guidance.md)）。B6 已施工（PR #107）：v2 已含 `petQuest`；**W14b 發材料與 `petQuest` 進度前必須檢查 `BA.punish.canEarnProgress(profile)`**（Q-S1 方案 B：篡改存檔不發）。
- 奧義 sim（Q-P44）：`tools/sim-nova.mjs` 加 `--pet-ult`、`--ult-policy first|smart`；Lv3＋奧義（smart）下校正玩家四難度維持 94.5／77.7／40.6／20.5 ±3；所有數字實測前標【估計】。
- golden：既有 fixture 逐位元不變；另加奧義 fixture。

## 3. W14a 每階段形態（施工指引）

> 狀態：指引完成，施工中（分支 `feat/w14a-pet-forms`）。裁決來源：w13-guidance §5.2（Q-P26、Q-P33～Q-P35）。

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

## 4. W14b／W14c 待補

- 每段的檔案／函式指標、測試清單、sim 結果表、施工順序。
