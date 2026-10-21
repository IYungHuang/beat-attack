# 靜謐主題人體模型

| 檔案 | 來源 | 頂點 / 三角面 | 說明 |
|---|---|---|---|
| figure-a.glb / .js | model-a.glb（`asset.generator: meshy-scene`，Meshy AI） | 12,492 / 25,000（原 39,503 / 79,022） | 漂浮、後仰姿態 |
| figure-b.glb / .js | model-b.glb（Meshy AI） | 12,494 / 25,000（原 42,549 / 85,110） | 舞蹈、抬腿姿態 |
| figure-c.glb / .js | model-c.glb（使用者以 Meshy 製作，CC 授權；檔內 `asset.generator: Tripo`） | 12,496 / 25,000（原 86,556 / 160,314） | 站姿、正臉。臉部辨識度最高，用於臉部特寫 |

- **A/B 原始檔**：只有 POSITION 與索引，沒有 copyright 或 extras 欄位，授權依 Meshy 方案條款。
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
