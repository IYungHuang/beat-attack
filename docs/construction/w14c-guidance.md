# W14c 寵物奧義：施工紀錄（2026-11-01，`feat/w14c-pet-ult`）

- 設計：`docs/design/w14c-pet-ult-design.md`（製作人定案）。
- 計畫：`docs/construction/w14c-pet-ult-plan.md`。

## 一、做了什麼

| 部分 | 檔案 | 摘要 |
|---|---|---|
| 資料 | `src/pets.js`、`src/config.js` | 四隻 `def.ult`；`CONFIG.ult = { max 100, perfect 10, good 6, hitBy 25, minBar 8, endGuardBars 2, pauseSteps 16 }` |
| 計量 | `src/engine/match.js` | `side.ult = { g, used }`，只在單人局、有 Lv3 寵物時建立；`hit()` 拍中加、`cast()` 被 NOVA 命中加（擋下的不算）；`ultGauge` 事件 |
| 發動 | 同上 | `input {type:'ult', slot}` → `ultFire`；擋下發 `ultDenied`（gauge／used／early／late／slot）；`ultGo` → 停發 → `ultLand` → `ultEnd` |
| 停發 | 同上 | `world.ultPause`；`consume()` 略過區間內的 deal／rdeal（`ultSkip`，不算漏拍）；`releaseHeldDeal` 停發中丟掉留著的牌 |
| 效果 | 同上 | 曙光聖域 `side.ultSanct`（`cast()` 反彈，結果 `'sanct'`）；全蝕 `nova.ultEclipse`（能量歸零、排隊施法取消、`aiScore` 不回能量）；斷界 `nova.ultSever`（`aiInput` 拍牌／共鳴取消；`novaAi` 被蓋掉不算漏拍）；焚天 `nova.ultBurn`（`aiScore` frozen） |
| 回放 | `src/replay.js` | 碼 `U`＝第 1 格、`V`＝第 2 格 |
| 模擬 | `src/engine/playerAi.js`、`tools/sim-nova.mjs` | `pp.ult` first／smart；`--pet-ult`、`--ult-policy`、`--ult-gain p,g,h`；集滿／發動小節統計表 |
| 畫面 | `index.html` | 晶片計量環、R／T 與點晶片、`#ultStage` 演出、`#ultAura` 效果持續畫面、NOVA 面板狀態、音樂低通（排在音訊時鐘上）、`ultRise`／`ultSlam` 音效 |
| 字圖 | `assets/ult/*.svg`、`assets/ult/ult-art.js`、`tools/build-ult-art.mjs` | 製作人的毛筆字向量化；包成 data URI 的 script，有奧義的局才載入 |
| 測試 | `tests/pet-ult.test.mjs`（14）、`tests/browser/pet-ult.mjs`（gauge／fire／slot2／denied／reduced）、golden `deck-ult` | 既有 golden 逐位元不變 |

## 二、Rulings（我做的決定，製作人可改）

1. **計量數字**：PERFECT 10、GOOD 6、被干擾 25。
   - 用參考玩家（`--ref`，真人回放校正）量：normal 在曲長 30～36% 集滿（full 35.9%、shells 29.4%、overclock 29.8%、night 35.5%）。
   - 原本的推測值 2／1／12 要到 76～91%，太晚。
   - 錯了的代價：只改 `CONFIG.ult` 三個數字。
2. **golden `deck-ult` 移到畫面接好之後才擷取**（計畫原在 Task 4）。golden 要透過網頁開局，得先接上寵物等級與奧義輸入。
   - 只影響施工順序。
3. **字圖改成 `ult-art.js`（data URI）**。
   - 用 `file://` 開遊戲時，CSS 遮罩不能讀本機 SVG（CORS）。
   - 約 0.8 MB，只在帶 Lv3 寵物的局才載入。
   - 錯了的代價：多一個產生腳本。
4. **演出裡「寵物衝到中央」用晶片的 SVG 圖示放大＋光暈，不是 Lv3 的 3D 形態**。
   - 裂爪、灼痕沒有 3D 模型；對局中再開一個 WebGL 檢視有掉幀風險。
   - **比設計描述弱**，待製作人看過決定是否補美術。
5. **毛筆字用「砸下＋墨點」**，沒有做「一筆揮出」的筆順動畫。
   - 遮罩位移動畫每幀重繪，120Hz 下有掉幀風險。
   - 「砸下來」符合設計 §5 的描述，但沒有筆順。
6. **曙光聖域的持續畫面是金色邊框光罩**，沒有「光翼罩住牌桌」的造型；斷界只在 NOVA 面板劃一道紅線。比描述弱，待製作人看。
7. 計量只算拍牌命中，**共鳴不算**。【我的決定；設計只說「拍中」】
8. 全蝕期間 NOVA 被抵抗時退回的能量照退（`resist`），量很小，沒擋。
9. 模擬玩家 smart 策略：自己被控制→放曙光聖域；否則 NOVA 能量 ≥ 60 才放攻擊型。

## 三、sim（`node tools/sim-suite.mjs --runs 500`，11 曲中位數 easy／normal／hard／hell）

| 情境 | easy | normal | hard | hell |
|---|---|---|---|---|
| 不帶寵物（基準） | 81.0 | 53.0 | 27.6 | 9.2 |
| 流明 Lv3（不放奧義） | 84.0 | 55.2 | 29.8 | 11.4 |
| 流明 Lv3＋奧義 smart | 84.6 | 55.0 | **32.2** | 12.4 |
| 宵 Lv3（不放奧義） | 83.8 | 54.8 | 30.0 | 11.2 |
| 宵 Lv3＋奧義 smart | 85.0 | **59.4** | **33.6** | 12.2 |
| 裂爪 Lv3（不放奧義） | 81.4 | 52.8 | 27.6 | 9.8 |
| 裂爪 Lv3＋奧義 smart | 82.0 | 52.2 | **30.4** | 10.4 |
| 灼痕 Lv3＋奧義 smart | 82.8 | 54.2 | **31.8** | 13.0 |
| 流明＋裂爪 Lv3＋奧義 smart | 84.2 | **57.4** | **31.8** | 10.8 |

- 粗體＝超出目標 80／50／25／10 ±5。
- 奧義本身約 +0～4.6 pp。不放奧義的 Lv3 寵物本來就貼近上限（流明 Lv3 normal 55.2 已超出）。
- 依設計 §7，超標時應先讓計量集滿晚一點。但這和「約 1/3 集滿」互相拉扯，**交給製作人決定，數字先不動**。
- 每曲 500 場，誤差約 ±2 pp。

## 四、效能

- `tools/perf-ult.mjs`（臨時，未提交）：從按下到效果落地後約 1.5 秒，記錄每幀間隔。
- **無頭 GPU（60Hz）**：四種奧義共 11 輪。10 輪每幀 16.7 ms、p99 16.8 ms，沒有長幀。1 輪（全蝕）出現一幀 350 ms，之後 6 輪重現不出來。
- **實機視窗（`BA_HEADED=1`）**：這次量測時視窗被限制在 30fps（每幀 33 ms，平常是 8.3 ms），**沒量到 120Hz**。
  - 其中一輪全蝕在按下後約 4.3 秒有一幀 442 ms，時間點約在效果落地後，原因未查明。
  - 推測是全蝕落地時 NOVA 面板的 `filter`，加上全螢幕暗角第一次合成。
- 已先把 `#rival.ult-eclipse` 的 `filter` 改成半透明蓋層（`::before`），避免面板整塊重新點陣化。改完後無頭 GPU 再量，見下一行；**仍待製作人用 `?perf=1` 實機確認**。
