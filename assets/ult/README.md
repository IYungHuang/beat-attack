# 奧義名毛筆字（W14c）

| 檔案 | 奧義 | 寵物 |
|---|---|---|
| `sanct.svg` | 曙光聖域 | 流明 |
| `eclipse.svg` | 全蝕 | 宵 |
| `sever.svg` | 斷界 | 裂爪 |
| `burn.svg` | 焚天 | 灼痕 |

- **來源**：作者 gavin，以 AI 生成（製作人 2026-11-01 提供，確認無版權問題）。
  - 原圖是透明底黑墨的 PNG／WebP，保存在 repo 外：`/Users/appgongyong/beat-attack-ult-art/`。
- **授權**：製作人自己生成（2026-11-02 確認），不另做授權標示，也不列入「素材授權」。
- **轉檔**：
  1. 原圖疊白底，放大 4 倍（LANCZOS），高斯模糊 2 px，以 140 為門檻二值化。
  2. 用 `potrace`（npm `potrace@2.1.8`，參數 turdSize 20、optTolerance 0.4）描成向量。
  3. 只有黑色外框路徑，顏色與發光由 `index.html` 的 CSS 遮罩上色（見 design §5）。
- 已知：筆畫末端最細的飛白絲在描圖時被抹圓，乾筆感比原圖稍弱。
