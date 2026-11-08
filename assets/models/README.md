# 靜謐主題人體模型

| 檔案 | 來源 | 頂點 / 三角面 | 說明 |
|---|---|---|---|
| figure-a.glb / .js | model-a.glb（`asset.generator: meshy-scene`，Meshy AI；作者 gavin，CC BY 4.0） | 12,492 / 25,000（原 39,503 / 79,022） | 漂浮、後仰姿態 |
| figure-b.glb / .js | model-b.glb（Meshy AI；作者 gavin，CC BY 4.0） | 12,494 / 25,000（原 42,549 / 85,110） | 舞蹈、抬腿姿態 |
| figure-c.glb / .js | model-c.glb（作者 gavin 以 Meshy 製作，CC BY 4.0；檔內 `asset.generator: Tripo`） | 12,496 / 25,000（原 86,556 / 160,314） | 站姿、正臉。臉部辨識度最高，用於臉部特寫 |

- **A/B 原始檔**：只有 POSITION 與索引，沒有 copyright 或 extras 欄位；授權由製作人 2026-10-31 確認為 CC BY 4.0（https://creativecommons.org/licenses/by/4.0/），作者 gavin。
- **C 原始檔**（8.4 MB）：
  - 內容：POSITION、NORMAL、TEXCOORD_0，加上 PBR 材質和 basecolor、rm、normal 三張貼圖，以及 KHR_materials_volume、FB_ngon_encoding 擴充。
  - 沒有骨架和動畫。
  - 原始尺寸為 y 0–1、寬約 0.27，建置時置中並縮放到高 1.76，與 A/B 一致。
- **建置時**：去掉材質、貼圖、法線、UV，只保留 POSITION 與索引，再依序做 dedup、weld、置中縮放、simplify（meshoptimizer，目標 2.5 萬面）、prune。
- **輸出**：
  - `.glb`：額外做 KHR_mesh_quantization 量化。
  - `.js`：int16 位置加 uint16 索引的 base64，約 300 KB，用 `<script>` 注入，file:// 也能讀。執行期只載入 `.js`。
- 沒有使用 Draco 或 meshopt 壓縮，因此不需要另外 vendor 解碼器。
- 重新產生：`NODE_PATH=… node tools/build-white-models.mjs model-a.glb model-b.glb model-c.glb`

## 第五輪：線稿（figure-{a,b,c}-lines.js）
- 由**減面前原始網格**產生：水平環切（1.6cm）、兩族斜向環切（7.5cm）、兩個角度的縱向流線（8.5cm 平面族）、頭部細環切（6.5mm）、臉部凹處等值線（眼瞼、唇、鼻翼、髮際線）。各線段先重取樣、Chaikin 平滑兩次，再以 12mm（頭部 5mm、五官 4mm）重取樣。
- A：475 條／19,475 點（236KB）；B：405 條／16,457 點（200KB）；C：470 條／17,703 點（215KB）。
- 第四輪的 cavity 與頭部子網格已不再內嵌（figure-*.js 回到約 300KB）；cavity 只在建置時用來找五官線。

### 第 6 輪：線稿精修（figure-*-lines.js）
- 線種：0 稀疏水平環（5.5 cm）、2 曲率流線（Jobard–Lefer 等距播種，dsep 3 cm）、3 頭部環（1.7 cm）、4 五官特徵線（凹陷／脊線等值線＋髮際線）、5 髮絲流線（dsep 1.2 cm）。
- A：309 條／11,083 點（135KB）；B：365 條／11,435 點（139KB）；C：333 條／10,979 點（134KB）。
- 重建：`node tools/build-white-models.mjs model-a.glb model-b.glb model-c.glb`

## 跑車（W18a）：car-predator.js
- **來源**：使用者提供的 Meshy AI 匯出 `Meshy_AI_Midnight_Predator_20261029_texture_obj/*.obj`（含 PNG 貼圖與 MTL；不在 repo 內）。
- **授權標註**：跑車模型「Midnight Predator」— 作者：gavin，以 Meshy AI 生成；授權 CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）；本遊戲已減面、縮小貼圖並重新置中。
- **面數**：原始 253,598 面 → 減面後 22,000 三角面（18,990 頂點，依法線／UV 不連續處拆點）。貼圖 2048² PNG → 1024² JPEG（品質 85）。檔案約 650 KB（上限 1,000,000）。
- **座標系**：Y 向上、車頭朝 +X、車寬沿 Z；車長正規化為 1，底部 y = 0，XZ 置中。原檔在 Blender 內車頭朝 −X，建置時繞 Z 轉 180° 並換軸。
- **格式**：`BA.carModels.PREDATOR = { verts, tris, size, pos, nrm, uv, idx, tex }`，量化方式寫在 `tools/build-car-model.mjs` 檔頭；UV 的 v 已翻成 glTF／three 慣例，貼圖請用 `flipY = false`。`<script>` 與 Node `require` 都能載入。
- **重建**（`<outdir>` 為任意暫存目錄）：
  ```bash
  blender -b --factory-startup -P tools/car-model.py -- "$HOME/Downloads/Meshy_AI_Midnight_Predator_20261029_texture_obj/Meshy_AI_Midnight_Predator_20261029_texture.obj" <outdir>
  node tools/build-car-model.mjs <outdir>/car.json <outdir>/car.jpg
  ```
  `<outdir>` 內另有 `prev_*.png` 四角度預覽，用來確認車頭朝向與貼圖。

## 悍馬（W18a）：car-warden.js
- **來源**：使用者提供的 Meshy AI 匯出 `Meshy_AI_Shadow_Warden_20261030_texture_obj/*.obj`（含 PNG 貼圖與 MTL；不在 repo 內）。
- **授權標註**：悍馬模型「Shadow Warden」— 作者：gavin，以 Meshy AI 生成；授權 CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）；本遊戲已減面、縮小貼圖並重新置中。
- **面數**：原始 378,154 面 → 減面後 22,000 三角面（18,336 頂點，依法線／UV 不連續處拆點）。貼圖 2048² PNG → 1024² JPEG（品質 85，平均色與原圖差 < 0.5）。檔案約 754 KB（上限 1,000,000）。
- **座標系**：Y 向上、車頭朝 +X、車寬沿 Z；車長正規化為 1（高 0.511、寬 0.690），底部 y = 0，XZ 置中。原檔在 Blender 內車頭朝 −X（`--front -x`，與跑車相同），建置時繞 Z 轉 180° 並換軸。
- **格式**：`BA.carModels.WARDEN = { verts, tris, size, pos, nrm, uv, idx, tex }`，與跑車同一格式與量化。
- **重建**（`<outdir>` 為任意暫存目錄）：
  ```bash
  blender -b --factory-startup -P tools/car-model.py -- "$HOME/Downloads/Meshy_AI_Shadow_Warden_20261030_texture_obj/Meshy_AI_Shadow_Warden_20261030_texture.obj" <outdir> --front -x
  node tools/build-car-model.mjs <outdir>/car.json <outdir>/car.jpg --name WARDEN --out assets/models/car-warden.js --title '悍馬「Shadow Warden」'
  ```

## 水晶百合（W18c 靜謐・賜福）：prop-lily.js
- **來源**：使用者提供的 Meshy AI 匯出 `Meshy_AI_Crystal_Blossom_20261031_texture_obj/*.obj`（含 PNG 貼圖與 MTL；不在 repo 內）。
- **授權標註**：水晶百合模型「Crystal Blossom」— 作者：gavin，以 Meshy AI 生成；授權 CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）（製作人 2026-10-31 確認）；本遊戲已減面並轉為點雲。
- **面數**：原始 521,096 面 → 減面後 25,000 三角面（25,066 頂點）。貼圖 2048² PNG → 1024² JPEG。檔案約 743 KB。
- **用途**：不是 3D 渲染的模型，而是粒子的形狀來源：`BA.sampleLilyParticles(model, n, seed)`（`src/sceneSerene.js`）在表面依面積加權取點，貼圖依 uv 查顏色，在 2D 圖層畫成粒子（長出、展示、碎裂注入能量條）。
- **座標系**：Y 向上、花朵朝上（含花莖與葉）；高 = 1（寬 0.899、深 0.785）。**Y 置中儲存（`centerY: true`，y ∈ [−0.5, 0.5]）**：int16 量化只涵蓋 ±0.5 × 三軸最大，細高的道具若底部 y = 0 會在 0.5 處被截平，所以用 `tools/car-model.py --center-y`；解碼端（`sampleLilyParticles`）加上 H/2 還原成底部 y = 0。
- **格式**：`BA.propModels.LILY = { verts, tris, size, centerY, pos, nrm, uv, idx, tex }`。
- **重建**（`<outdir>` 為任意暫存目錄）：
  ```bash
  blender -b --factory-startup -P tools/car-model.py -- "$HOME/Downloads/Meshy_AI_Crystal_Blossom_20261031_texture_obj/Meshy_AI_Crystal_Blossom_20261031_texture.obj" <outdir> --norm height --out-name lily --tris 25000 --center-y
  node tools/build-car-model.mjs <outdir>/lily.json <outdir>/lily.jpg --name LILY --out assets/models/prop-lily.js --global propModels --title '水晶百合（W18c 靜謐・賜福）'
  ```

## holo-props.js（W25 霓虹全息小物）

- 錦鯉、安眠膠囊：Blender 程序建模（本專案）。
- 半身像：Poly Haven「Marble Bust 01」，作者 Rico Cilliers，CC0（https://polyhaven.com/a/marble_bust_01），切掉底座後程序加上機械零件。

## 機械聖心（prop-heart.js，W26c）

製作人以 Meshy 製作（Meshy_AI_Clockwork_Coronary），原圖由製作人生成。製作人確認以付費方案生成（2026-11-06）。 12,017 頂點／14,000 三角面（原 246,338）。流程見 `docs/construction/w26c-guidance.md`。

## 開場全景結構（W34）：cosmos-structures.js
- **內容**：月球穹頂基地（主穹頂＋5 座衛星穹頂、走道、起降場、通訊塔、散熱片）與 4 種戴森環模組（居住艙、城區、碼頭、施工骨架）。程序建模，頂點烘環境遮蔽。
- **面數**：基地約 3.5 萬面＋玻璃 1,700 面；環模組每種 260～1,300 面，全環 360 節。約 1 MB。
- **重建**：`/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/build-cosmos-models.py`（背景執行，不動開著的 Blender）。
- **格式**：`BA.cosmosModels`，位置 uint16、法線 int8、遮蔽與材質 uint8、索引 uint16，皆 base64；由 `src/cosmos.js` 的 `structGeo` 解開。
