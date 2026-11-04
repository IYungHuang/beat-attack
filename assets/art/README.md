# Art assets

- `joker-hat.png` — producer-supplied hand-painted jester hat, transparent RGBA, resized to 309×360 for the in-game joker card. Used by `index.html` on the main joker card, FORESIGHT `NEXT` ghost, and NOVA chip. Vector fallback: `BA.art.jokerSvg` / `BA.artNeon.jokerSvg`.
- `skim-hand-neon.png`、`skim-hand-dystopia.png`、`skim-hand-white.png` — **AI 生成概念素材**（AI-generated concept assets，非最終美術）：竊分（SKIM）鬼手：五指人手（無臉）從傳送門伸出捏住硬幣，三主題各一張。來源 1024² JPG（`/workspace/skim-art/`），以亮度鍵（霓虹／躁動，黑底；內部暗部補洞）與背景色差鍵（靜謐，淺灰底，四角雙線性估背景）去背，縮為 512² RGBA。由 `src/skimHand.js` 以相對路徑 `<img>` 載入（同 joker-hat.png，file:// 可用、無 bundler）。
- `dystopia-src/hacker-mask.webp` — **AI 生成**（製作人提供，2026-10-31）：賽博風蓋伊·福克斯面具（像素眼、電路紋、裂痕），1376×768 RGBA，駭客小丑牌的圖案來源（W18b，設計 `docs/design/w18b-dystopia-hacker-police-design.md`）。刻意與電影《V 怪客》版區隔。授權：作者 gavin，以 AI 生成；CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）。
- `dystopia-src/forbidden-stamp-sample.png` — 程式產生的 FORBIDDEN 印章樣本 A「墨重」（製作人選定）；遊戲內每次蓋印由程式重新產生，此檔僅作外觀對照。
- `../models/prop-cap.js`、`../models/prop-monitor.js` — **AI 生成 3D 模型**（製作人以 Meshy 生成，2026-10-31；W18b 躁動場景道具，設計 §6）：
  - 警帽 `Meshy_AI_Police_Cap_20261031`（原 213,698 面 → 減面 22,000 三角面）。帽帶貼圖用修好字的版本（原「ROLICE」→「POLICE」）：`.superpowers/brainstorm/assets/police-cap/police-cap-texture-fixed.png`（主 repo，修圖腳本同目錄）；徽章小字為亂碼，遊戲尺寸看不出，未處理。正面朝 +Z、三軸最大 = 1。
  - 電腦螢幕 `Meshy_AI_Silent_Screen_20261031`（原 31,498 面 → 減面 12,000 三角面）。正面朝 +Z；`panel`＝平的黑色面板外框（`--panel` 量得），遊戲在上面疊一層即時畫面（捲動的 shader 程式碼）。
  - 原始 OBJ 只在製作人的「下載」資料夾，不在 repo。重建（`<outdir>` 為任意暫存目錄；警帽先把 OBJ 資料夾複製一份、`.mtl` 的 `map_Kd` 改指向修好字的貼圖）：
    ```bash
    blender -b --factory-startup -P tools/car-model.py -- <cap-src>/Meshy_AI_Police_Cap_20261031_texture.obj <outdir>/cap --out-name cap --front +x --norm max --view-front
    node tools/build-car-model.mjs <outdir>/cap/cap.json <outdir>/cap/cap.jpg --name CAP --global propModels --out assets/models/prop-cap.js --title '警帽（W18b 躁動・警察）' --license '授權：作者 gavin，以 Meshy AI 生成；CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）。' --coord '座標：Y 向上、帽子正面（徽章、POLICE 帽帶）朝 +Z；三軸最大（帽寬）= 1，底部 y = 0，XZ 置中。'
    blender -b --factory-startup -P tools/car-model.py -- "$HOME/Downloads/Meshy_AI_Silent_Screen_20261031_texture_obj/Meshy_AI_Silent_Screen_20261031_texture.obj" <outdir>/monitor --out-name monitor --front +x --norm max --tris 12000 --panel --view-front
    node tools/build-car-model.mjs <outdir>/monitor/monitor.json <outdir>/monitor/monitor.jpg --name MONITOR --global propModels --out assets/models/prop-monitor.js --title '電腦螢幕（W18b 躁動・駭客）' --license '授權：作者 gavin，以 Meshy AI 生成；CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）。' --coord '座標：Y 向上、螢幕正面朝 +Z；三軸最大（螢幕寬）= 1，底部 y = 0，XZ 置中；panel＝面板外框（tools/car-model.py --panel）。'
    ```
    `<outdir>/*/prev_front.png` 是正面預覽：確認帽帶讀作 `POLICE`（不是鏡像）。
  - **授權**：作者 gavin，以 Meshy AI 生成；CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）（製作人 2026-10-31 確認）。
- `thermo-{dystopia,neon,white}-{shell,fill}.png` — W23 長按牌溫度計（製作人 2026-11-03）。製作人以 AI 生成參考圖（細長玻璃管、琥珀液體球、金屬頂環），在 Blender 照圖**手工建模**（非圖轉 3D），Cycles 正交正面預渲染、透明背景，裁成同一框 96×597。`shell`＝玻璃外殼＋底部液體球＋頂環；`fill`＝液柱（占圖高 9.6%～88.8%，遊戲用 translateY 往上滑出）。三主題：躁動＝銅色頂環＋亮黃液（橘色天際線上才看得清楚）、霓虹＝鉻頂環＋薄荷綠液（青色會和青色牌混在一起）、靜謐＝銀頂環＋琥珀液。原始檔 `thermo-src/thermometer.blend`。授權：作者 gavin；CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）（製作人 2026-11-03 確認）。
- `thermo-{shatter,snap}-{dystopia,neon,white}.png` — W23 長按溫度計被撞飛的碎裂動畫（製作人 2026-11-03：兩種隨機播放）。`shatter`＝碎成片（管子分段裂成玻璃碎片、液體球殼裂開、頂環彈飛、液滴噴出）；`snap`＝攔腰折斷（上半截連頂環翻轉飛走、下半截連液體球傾倒、斷口噴液滴）。以 `thermo-src/thermometer.blend` 的材質燈光為底，`tools/thermo-shatter.py` 程式產生碎片與關鍵影格（Cycles，30 格／秒物理），`tools/thermo-strip.py` 拼成 12 格橫條（每格 256×597＝靜止圖框的 4 倍寬、1.5 倍高，pngquant 壓縮）。重建：
  ```bash
  /Applications/Blender.app/Contents/MacOS/Blender -b assets/art/thermo-src/thermometer.blend -P tools/thermo-shatter.py -- <outdir>
  python3 tools/thermo-strip.py <outdir>
  ```
  授權同上：作者 gavin；CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）。

## neon-city/（W25 霓虹城市）

Blender Cycles 算圖（本專案），`node tools/build-neon-layers.mjs` 包成 `neon-city-layers.js`。外牆用到 Poly Haven「Concrete」（Rob Tuytel）與 Exterior Aircon Unit（Monsta3D）、Modular Airduct Rectangular 01（James Ray Cock），皆 CC0；店招字型為 macOS 系統字型 Hiragino Sans GB（算成圖片）。
