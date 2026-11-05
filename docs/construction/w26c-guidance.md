# W26c 牌桌化：拿掉 footer、手牌、機械聖心、心電圖窄條

分支 `feat/w26c-no-footer`，從 `feat/w26b-card-page` 開出。設計與製作人決定見 `docs/design/w26c-no-footer.md`。

純畫面，不碰規則：`src/engine/`、`src/config.js` 不改，`match-golden` 必須逐位元相同。

## 做法

沿用既有元素（`#hud`、`#lawBox`、`#dock`、`.abil`、`#btnHarmony`），只改外觀與位置，所以按鍵、事件、判定都不動。CSS 全部在 `@media (min-width: 521px) and (min-height: 501px)` 內，**手機維持 W26b 的窄條**（`src/mobile.css`），之後另做。

- 上緣窄條固定 44px；`#lawBox` 抽離版面，法則印在桌上；`#lawRibbon` 隱藏。雙人下半／右半用 `#law2`，以 MutationObserver 跟 `#lawBox` 同步。
- `src/ecg.js`：心電圖。振幅＝音樂層數，連擊歸零斷成平線，FEVER 變粗，雙人各一條。
- `#docks` 改絕對定位，不佔高度；`.abil` 是左下角三張扇形手牌（縮圖＋按鍵＋費用＋牌名），能量不足變灰。
- `src/heart3d.js`：機械聖心，three.js。平常隨拍子跳，電弧連線時血管變亮。120Hz 螢幕平常只畫 60 次。載入前或 WebGL 失敗時，共鳴鍵顯示 `assets/art/heart.webp`。
- `src/heartFx.js`：放電。`harmonyBurst` 時聖心猛縮、血管亮白，電流由近到遠打到參與共鳴的牌，再沿牌框走一圈（`.card.shock`）。只走牌與牌之間和牌框邊緣，不蓋數字。`harmonyResult` 失敗：聖心抽一下、血管閃紅，不放電。得分時間不變。
- 上下分割：聖心放右邊空位（牌在正中，放中間會擋牌）。

## 模型

`assets/models/prop-heart.js`：14,000 面。流程：FBX 在 Blender 以預設軸向匯出 OBJ → `tools/car-model.py` 減面 → `tools/heart-align.py` 對準原圖輪廓（吻合 91.5%，yaw −2°、pitch 7°）→ `tools/heart-project.py` 把原圖投影到模型 UV 並抽出血管發光層 → `tools/build-car-model.mjs` 打包，再附上發光層與法線圖。

- 目標顏色是製作人原圖：黃銅、紅銅線圈、發光青紫血管。不加環（製作人否決）。
- 只小幅左右轉（約 ±18°），因為投影照不到的側背面是調色過的 Meshy 原貼圖。

## 未驗證

- 線上實際連線、製作人機器 120Hz 的效能。
- 模型與原圖的授權待製作人確認。

## W26d 修補（分支 `fix/w26d-table-polish`）

- `#sceneBar` 移到法則下方；`#banner` 下移；`#mechTip` 移到聖心右邊（雙人另有位置）。
- 靜謐主題：窄條淺色，法則與 Σ 改深色字（`src/theme-white.css`）。
- `src/bg3d.js` 的 `isMobile` 改看整個螢幕短邊 < 700 或觸控，不看載入當下的視窗寬度；否則桌機窄視窗載入後，女體、半身像、3D 鯉魚藥丸都不會出現。
- 測試：`node tests/browser/table-polish.mjs`（開場景事件；窄視窗載入要用 `contextOptions.screen` 指定桌機螢幕）。
