# Handoff：W18a 霓虹・跑車穿越（3D 車已接入）

> 給下一個 session。先讀這份，再讀 `docs/design/w18a-car-3d-design.md`、`docs/construction/w18a-car-3d-plan.md` 與 `CLAUDE.md`。
> **一句話：車已經換成真的 3D 模型（Meshy 生成的 Midnight Predator），接進對局並通過測試；但「手機」「實機幀率」「動態中的貼片閃爍」都還沒驗證，另有三個要製作人看過才能決定的問題。**

---

## 1. 現在的狀態

| 項目 | 狀態 |
|---|---|
| 分支／worktree | `feat/w18a-neon-sweep` → `/Users/appgongyong/beat-attack-wt-sweep` |
| PR | [#128](https://github.com/IYungHuang/beat-attack/pull/128)（draft；**描述仍寫著 CSS 車燈那一版，要更新**）、[#127](https://github.com/IYungHuang/beat-attack/pull/127)（draft，指引文件；§6 要補 3D 車） |
| 啟用方式 | 網址帶 `?scene=neon`（可加 `&split=pve`）→ 對戰 NOVA。**預設行為完全不變**：沒帶參數時不載入車模型（650 KB）、不建 WebGL。沒有 WebGL 時走 2D 車；減少動態（系統設定**或**遊戲內設定）時不演車，被撞的牌直接消失 |
| 測試 | 最後一輪修正（2026-10-30）：`npm test` 512 項全過；`match-golden` 逐位元不變；`BA_GPU=1 scene-car` 11 段全過；`scene-floor`、`smoke`、`nova`、`two-player`、`BA_GPU=1 pet-vfx` 通過；`theme-white` 第一次失敗（白色主題髮絲數 0，與跑車無關的時序問題）、重跑通過 |

## 2. 這一輪做了什麼（白話）

製作人說上一版 canvas 畫的車「遠低於想法」。這一輪把車換成 3D 模型：

- **模型**：Meshy 生成，原本 253,598 個三角面，減到 22,000，內嵌成 `assets/models/car-predator.js`（約 650 KB）。
- **地板**：新增 `src/sceneFloor.js`，用數學重現 CSS 透視地板，讓 3D 車的路徑和牌桌地板對得上。實測對齊誤差 ≤ 0.2 px。
- **車與特效**：新增 `src/sceneCar3d.js`，用 three 畫車、甩尾、側傾、車燈、煙、胎痕與撞擊特效。撞擊時車放大到蓋住被撞的牌堆。
- **接進對局**：`index.html` 接上預告（整個小節）與撞擊；動作編排沿用上一版的 `sceneFx.js` 時間軸。
- **幀時間**（設計 §5.6：1280×800 實機 GPU 演車期間 60fps）：`BA_GPU=1 BA_ONLY=perf node tests/browser/scene-car.mjs`，同一段（預告開始 → 撞擊後 1 秒，210 幀）：
  - 沒有場景：平均 16.67 ms、p95 16.8 ms、最大 16.8 ms、超過 25 ms 0 幀
  - 有場景：平均 16.67 ms、p95 16.7 ms、最大 16.8 ms、超過 25 ms 0 幀；跑車每幀主執行緒約 1.9 ms（p95 2.8 ms）
  - **結論：這台機器（Metal GPU）的穩定期達標**。上面的量法在撞擊前先暖機 10 幀、也丟掉第一個間隔，所以不含「本局第一次畫車」那一幀。另外量了第一次出現（暫存腳本，跑 2 次）：一次在預告開始後掉了 1 幀（33.3 ms），另一次沒有掉。疑似第一次 render 的著色器編譯或貼圖上傳，**沒有驗證、也沒有處理**。
  - 無頭瀏覽器的 rAF 鎖在 60Hz，只能證明「沒有掉幀」，看不出還剩多少餘裕。之前寫的 17.3 ms 和這次的 16.67 ms **差在哪裡沒有查證**；兩次的量法不同（這次有暖機、丟掉第一個間隔、一次連續推進）。
  - 這輪也把每幀的強制排版拿掉了（地板參數、軌道位置改成快取，版面改變後 1.2 秒內每幀重讀），但在這台機器上量不出差別（改前同方法量也是 16.67 ms、跑車 1.85 ms）。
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
- 色弱沒有測。減少動態已有自動測試（系統設定：不建 3D 車；遊戲內設定：演出中途打開會收掉車、不震動、牌直接消失）。
- 素材授權面板只有用眼睛看過 dystopia 主題；neon、white 只有自動檢查「不透明」，沒看過實際畫面。
- 平衡 sim（見 §3）。
- 低優先、還沒做的：
  - 目標軌的青色虛線（`.scene-target`）整個小節都亮著，有點吵；可考慮只在最後一拍閃。
  - 「牌要停留 4 步才會被撞」（Q-W18-3）不在 v1；目前規則是停留 ≥ 2 拍。
- 已在最後一輪修掉：CSS 多一個 `}` 吃掉雙人局縮小地板的規則；車模型改成只在 `?scene=neon` 時載入；`#pills,#rival` 的 z-index 只在有 3D 車時套用（`body.scene-car`）；短預告時路徑點順序；預告中軌數改變（3→4）車長不夠蓋過牌堆。
- `pet-vfx` 之前失敗一次：在基準 commit（bf0ecc2）與最後的 head 用 `BA_GPU=1` 各跑一次都通過，判定為間歇。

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
