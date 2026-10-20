# 極白主題人體模型

| 檔案 | 來源 | 頂點 / 三角面 | 說明 |
|---|---|---|---|
| figure-a.glb / .js | model-a.glb（使用者提供，`asset.generator: meshy-scene`，Meshy AI 生成） | 11,845 / 23,706（原 39,503 / 79,022） | 漂浮、後仰姿態 |
| figure-b.glb / .js | model-b.glb（同上） | 12,760 / 25,532（原 42,549 / 85,110） | 舞蹈、抬腿姿態 |

- 原始檔只有 POSITION 與索引，沒有材質、貼圖、骨架或動畫，也沒有 copyright 或 extras 授權欄位。授權依 Meshy 帳號方案條款，正式上線前需確認。
- 處理方式：gltf-transform dedup、weld、simplify（meshoptimizer，ratio 0.3）、prune，.glb 再加 KHR_mesh_quantization 量化。沒有使用 Draco 或 meshopt 壓縮，因為執行期不需要另外 vendor 解碼器。
- 執行期只載入 `.js`：base64 編碼的 int16 位置與 uint16 索引，用 `<script>` 注入，所以 file:// 也能讀。`.glb` 留作原始資產與日後工具使用。
- 重新產生：`tools/build-white-models.mjs`。
