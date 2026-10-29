# Handoff：W18a 霓虹・跑車穿越（3D 車已接入）

> 給下一個 session。先讀這份，再讀 `docs/design/w18a-car-3d-design.md`、`docs/construction/w18a-car-3d-plan.md` 與 `CLAUDE.md`。
> **一句話：車已經換成真的 3D 模型（Meshy 生成的 Midnight Predator），接進對局並通過測試；但「手機」「實機幀率」「動態中的貼片閃爍」都還沒驗證，另有三個要製作人看過才能決定的問題。**

---

## 1. 現在的狀態

| 項目 | 狀態 |
|---|---|
| 分支／worktree | `feat/w18a-neon-sweep` → `/Users/appgongyong/beat-attack-wt-sweep` |
| PR | [#128](https://github.com/IYungHuang/beat-attack/pull/128)（draft；**描述仍寫著 CSS 車燈那一版，要更新**）、[#127](https://github.com/IYungHuang/beat-attack/pull/127)（draft，指引文件；§6 要補 3D 車） |
| 啟用方式 | 網址帶 `?scene=neon`（可加 `&split=pve`）→ 對戰 NOVA。**預設行為完全不變**；減少動態或沒有 WebGL 時不建 3D 車，改走 2D 降級（牌直接消失） |
| 測試 | 以最後一次提交時的結果為準，見 PR；`npm test` 全過、`match-golden` 逐位元不變 |

## 2. 這一輪做了什麼（白話）

製作人說上一版 canvas 畫的車「遠低於想法」。這一輪把車換成 3D 模型：

- **模型**：Meshy 生成，原本 253,598 個三角面，減到 22,000，內嵌成 `assets/models/car-predator.js`（約 650 KB）。
- **地板**：新增 `src/sceneFloor.js`，用數學重現 CSS 透視地板，讓 3D 車的路徑和牌桌地板對得上。實測對齊誤差 ≤ 0.2 px。
- **車與特效**：新增 `src/sceneCar3d.js`，用 three 畫車、甩尾、側傾、車燈、煙、胎痕與撞擊特效。撞擊時車放大到蓋住被撞的牌堆。
- **接進對局**：`index.html` 接上預告（整個小節）與撞擊；動作編排沿用上一版的 `sceneFx.js` 時間軸。
- **幀時間**：實機 GPU（`BA_GPU=1`）平均 17.3 ms 一幀。
- **授權**：設定面板底部有「素材授權」按鈕，內容同 README「素材授權」一節（CC BY 4.0）。

### 新檔案
- `src/sceneFloor.js`、`src/sceneCar3d.js`
- `assets/models/car-predator.js`（產物）、`tools/car-model.py`（Blender 處理）、`tools/build-car-model.mjs`（轉成內嵌 JS）
- 測試：`tests/scene-floor.test.mjs`、`tests/scene-car3d.test.mjs`、`tests/car-model.test.mjs`、`tests/browser/scene-floor.mjs`、`tests/browser/scene-car.mjs`

### 測試指令
```bash
npm test
node tests/browser/scene-floor.mjs
BA_GPU=1 node tests/browser/scene-car.mjs      # 預設無頭軟體繪圖一幀 0.5～1.5 秒，只能驗邏輯
BA_ONLY=credits node tests/browser/scene-car.mjs   # 只跑素材授權那一項（不需要 GPU）
```

## 3. 規則層與其他畫面層（沒有改動，仍然穩定）

- 規則層：`src/scene.js`（`sceneBars`、`sceneLanes`、`SCENE_CFG`）、`match.js` 的 `sceneSweep`、`novaAi.js` 殘影沿用、`schedule.js` 推 `scenePreview`／`sceneSweep`、回放 meta `sceneFx`。事件：`scenePreview`、`sceneGo`、`sceneSweep`。
- 預告長度是**整個小節**（`previewStep: 0`），已同步寫進 `docs/design/scene-fx-proposal.md` §3。場景列位置（Q13）採「自己牌桌上緣置中」，也已標註。
- `tools/sim-nova.mjs --scene neon` 可跑；預告拉長後的平衡 sim **還沒重跑**（不屬於畫面工作）。

## 4. 要給製作人看的三個問題

1. **撞擊時車很大。** 為了蓋住被撞的牌堆，車放大到約 790 px 寬；近看模型表面有點皺。大小要不要縮？
2. **預告時車會畫在牌堆上面。** 預告的路徑在軌道後方，但車的畫布在牌桌上方，所以車會蓋住牌堆。要保持，還是讓牌堆蓋住車？
3. **署名。** 模型作者名還沒有，標註裡暫時是 `<署名待製作人提供>`。提供後要替換三處：設定面板（`index.html`）、`README.md`、`assets/models/README.md`。

## 5. 還沒驗證的事（請不要當作已完成）

- **手機**：版面（場景列、車的位置、設定面板的授權按鈕）沒測；手機上 WebGL 效能也沒測。
- **實機 fps**：17.3 ms 是這台機器的 Metal GPU 量到的；一般筆電、舊手機沒量。
- **動態中的貼片閃爍（z-fighting）**：地面貼片（胎痕、陰影）只看過靜止畫面，車在動時有沒有閃爍沒驗證。
- 色弱、`prefers-reduced-motion` 的自動測試：reduced-motion 已確認不建 3D 車，其餘沒有測。
- 平衡 sim（見 §3）。
- 已記下但沒處理的小項：`car-predator.js` 每頁都會載入（650 KB），可改成只在 `?scene=neon` 時注入；`#pills,#rival` 的 z-index 是全域套用，應限縮到場景；`tauStart` 取下限 −1.0 時路徑點順序會讓車跳一段；`pet-vfx` 曾失敗一次（疑似間歇，未在基準 commit 上重驗）。

## 6. 本機環境的坑（今天踩到的）

- **共用資料夾會被另一個工作階段切分支**。我曾經在不知情的情況下建立在別人的分支上。用 worktree 工作，動手前先看 `git branch --show-current`。
- macOS 沒有 `timeout`；`sed -i` 要寫 `sed -i ''`；zsh 變數不切字（用陣列或 `${=var}`）。
- **無頭 Chromium 預設軟體繪圖，一幀常 0.5～1.5 秒**。`pet-vfx`、`pet-vfx-perf` 在預設下會失敗，要加 `BA_GPU=1`（#126 已合併）。動畫類的截圖在這種環境下時間點不準，要用 tau 判斷。
- 內建瀏覽器窗格被藏起來時 `requestAnimationFrame` 會被節流，量不到實機 fps；且視窗模擬在回合結束時會被清掉。
- 開發伺服器：`PORT=8124 node tools/dev-server.mjs`（在 worktree 裡跑才會載到該分支）。
- `tests/browser/*.mjs` 的 `launchGame` 會移除 index.html 的 IIFE，所以測試裡可以直接用 `sceneShow`、`match`、`STEP` 等頂層變數。
- 瀏覽器測試很慢，覆核時不要整套重跑；`two-player` 曾有間歇失敗（#126 修過一次根因）。
- **分割畫面（V0，#124）**：`?split=pve`，桌面 ≥ 900 寬才啟用；NOVA 被 REVERSE 時右側版面不翻轉；沒有 NOVA 狀態列。

## 7. 製作人的工作偏好（已確認，請照做）

- **要改程式碼前先通知**；新功能一律新分支＋worktree。
- 合併、推送、開 PR 等動作等他說，不要自己做。
- 說明要白話；他說過我的說法「看不懂」。先講結論與狀況，再講細節。
- 沒驗證的事要明講（無頭環境、相對數字、沒跑的測試）。
- 玩法設計上他要的是「驚喜／可與對手博弈」，不是純運氣；影響輸入手感的效果（例如打亂軌位）要特別小心。

## 8. 怎麼接手（第一個 30 分鐘）

1. `cd /Users/appgongyong/beat-attack-wt-sweep && git log --oneline -8`，確認有「3D 跑車接進對局」的 commit。
2. `npm test`、`node tests/browser/match-golden.mjs`，確認綠燈。
3. 開 `PORT=8124 node tools/dev-server.mjs`，網址 `http://localhost:8124/index.html?scene=neon&split=pve`，玩一局看看現在的樣子（第一次跑車在第 2～6 小節附近）。
4. **先把 §4 的三個問題給製作人看**（車的大小、車壓在牌堆上、署名），再決定要不要調。
5. 動手前先通知製作人；有重大改動時更新 PR #128 描述與指引文件（§4）。
