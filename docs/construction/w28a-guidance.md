# W28a 地球牌面（施工指引）

分支 `feat/w28a-earth-arcana`。方向、生圖規則與 21 張提示詞在 `docs/design/arcana-deck.md` 的「地球牌組」。

## 範圍

- 純畫面：不動 `src/engine/`、`src/config.js`，規則與 `cfgHash` 不變。主題只改外觀，不進對局、回放或線上同步。
- `assets/art/arcana-earth/`：地球版牌圖，512×768 webp。
- `src/arcana.js`：`EARTH` 列出已有地球版的牌與翻牌上移量（翻牌時畫面上移，下方留給名字；海報的臉位置較高，共用值會切到臉）。躁動主題用地球版，其餘主題用共用大牌。`BA.arcana.url(img)` 是唯一的路徑來源，翻牌、小牌、手牌、卡片頁共用。
- `index.html`：`.arc-reveal.earth::before` 疊一層 42% 暗色。實測舊紙底會蓋過白色規則文字。用疊色不用 CSS `filter`，大面積動畫不多一道濾鏡。小牌、手牌、卡片頁維持原色。

## 常駐牌翻牌（三主題）

製作人 2026-11-06 決定：常駐牌開局依序翻一次，按下再翻一次，都在牌後面，翻完飛回左上角亮一下。`flipPassive`（`src/arcana.js`）：翻牌中連按不疊圖；開局的排程放在 `timers`，換局時由 `clear()` 取消。減少動態模式與放不下的版面只亮小牌。

## 加一張牌

1. 製作人依提示詞生圖（1376×768）。
2. 裁切：`cwebp -q 80 -crop 432 0 512 768 <圖> -o assets/art/arcana-earth/<檔名>.webp`。
3. 把檔名與上移量加進 `src/arcana.js` 的 `EARTH`，放進對局看臉有沒有被切到，並更新 `arcana-deck.md` 的狀態表。

## 地球心臟（W28b，躁動主題）

`assets/models/prop-heart-earth.js`：14,000 面，製作人原圖＋Meshy 模型。躁動用它，霓虹、靜謐維持機械聖心；2D 備援是 `assets/art/heart-earth.webp`。`index.html` 的 `heartKey()` 依主題選模型並按需載入；`src/heart3d.js` 的 `setModel` 在同一個畫布換模型，模型可用 `yaw0`、`tilt`、`ambient`、`key`、`glow` 覆寫角度、打光與發光色。

流程同 W26c，差別：

1. FBX 在 Blender 匯出 OBJ，Meshy 貼圖轉成同目錄 `Image_0.jpg`，再跑 `tools/car-model.py -- heart.obj out --front -y --up z --norm max --center-y --out-name heart --tris 14000`。
2. `tools/build-car-model.mjs`（`--name HEART --global propModels --out <工作目錄>/out/prop-heart.js`）給對準工具用，再跑 `tools/heart-align.py`（吻合 89%，yaw −19°、pitch −7°）。
3. `tools/heart-project-earth.py` 投影：側背面調成黑白印刷色，發光層是青色偷接線的白色遮罩（顏色由 `glow` 決定，失誤才閃得出紅色）。
4. 用 `build-car-model.mjs --name HEART_EARTH` 打包 `alb.jpg`，再附上 `emit`、`nrmTex`（Meshy 法線圖 1024px）與 `Object.assign(... { yaw0: -0.332, tilt: -0.122, ambient: 1.3, key: 1.5, glow: 0x33d1c0 })`。

已知：青線有輕微重影（原圖的線投影在肉上，模型另有立體的線）；只能小幅左右轉，背面沒有縫線與噴漆。

## 心臟與心電圖的表現（W28c，三主題）

製作人 2026-11-07 決定，純畫面：

- 心臟縮小 10%（`--heart` 172／136／96 → 155／122／86，共鳴鍵的點擊範圍跟著縮）。
- `BA.heartPulse(beats, live)`：平常每拍一跳；共鳴鍵亮起時每拍兩跳，再疊細碎震動。減少動態模式不跳。
- 心電圖看「最近 8 拍的得分速度」：波變高，密度從每 2 拍 1 個到 2 個、4 個，密度每 2 拍定一次，走過的線不改形。取代原本由音樂層數決定高度。
- 滿激動的基準 `ecgFullRate()`：這首歌每拍幾張牌 × 滿連擊 PERFECT 一張的分數（525）× 0.75【推測】；密度門檻 0.4、0.75【推測】。只影響畫面，不進 `CONFIG`，`cfgHash` 不變。

## 測試

`node --test tests/heart-ecg-motion.test.mjs`：跳動落在拍上、共振加速；得分速度與回落；密集波仍畫得出來。

`node tests/browser/arcana-earth.mjs`：躁動 23 張都用地球版且翻牌壓暗；小牌與卡片頁不壓暗；霓虹維持共用大牌。

`node tests/browser/arcana-passive.mjs`：開局依序各翻一次；按下再翻；連按不疊圖；換局取消舊排程。

`node tests/browser/heart-earth.mjs`：躁動用地球心臟；換主題換模型；放電、失誤不出錯；2D 備援依主題。

## 未驗證

- 翻牌的閃動感要實際打過才知道（攻擊牌只停約 0.35 秒）。
- 地球版牌圖的來源與授權要等製作人確認生圖工具條款。
