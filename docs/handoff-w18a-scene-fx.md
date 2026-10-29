# Handoff：W18a 霓虹・跑車穿越（2026-10-30 結束時）

> 給下一個 session。先讀這份，再讀 `docs/construction/w18a-scene-fx-guidance.md`（在 PR #127，尚未合併）與 `CLAUDE.md`。
> **一句話：規則層做完且有測試；畫面層的「車」被製作人判定遠低於預期，需要先重新決定做法再動手。**

---

## 1. 現在的狀態

| 項目 | 狀態 |
|---|---|
| 分支／worktree | `feat/w18a-neon-sweep` → `/Users/appgongyong/beat-attack-wt-sweep`（最新 commit `9921762`） |
| PR | [#128](https://github.com/IYungHuang/beat-attack/pull/128)（draft，功能；**需要更新 PR 描述**，仍寫著 CSS 車燈那一版）、[#127](https://github.com/IYungHuang/beat-attack/pull/127)（draft，指引文件） |
| `main` | `efc664d`，不含上面兩個 PR |
| 啟用方式 | 網址帶 `?scene=neon`（可加 `&split=pve`）→ 對戰 NOVA。**預設行為完全不變** |
| 測試 | `npm test` 488/488；`match-golden` 11 個舊 fixture 逐位元不變；`smoke`、`nova`、`cast-warning`、`timestop-ui`、`two-player`、`replay`、`theme-white`、`pet-ui` 通過（最後一次修完胎痕與文字後跑的） |
| 額外 worktree | `../beat-attack-wt-w18a`（`docs/w18a-neon-guidance`，PR #127 用）。合併後可清 |
| 背景程序 | 開發伺服器已關 |

## 2. 製作人今天的回饋（重點）

1. 第一版（CSS 車燈掃過）：「跟我想要的效果差太多了，我要的是**動畫般的效果**」。車輛應該**在預告時就出現，甚至跑來跑去甩尾**；車燈掃過太快，**根本不知道發生什麼事**；撞飛動效不如預期；**有時不確定有沒有觸發**。
2. 第二版（canvas 動畫，見下）看完後：「**車子的樣式遠遠低於我的想法**」。

**請接受這個評價，不要為現在的車辯護。** 動作編排（出場、甩尾、衝撞、撞飛文字）製作人沒有再抱怨，問題集中在**車的造型／美術品質**。

## 3. 已經做了什麼

### 規則層（穩定，有測試）
- `src/scene.js`：`BA.sceneBars`（每局 3～4 次、間隔 ≥ 6 小節、前後各 2 小節與 link 段不放）、`BA.sceneLanes`（作用中軌道取相鄰兩軌）、`BA.SCENE_CFG`。
- `src/engine/match.js` `sceneSweep`：小節開頭把兩軌「未被拍且已停留 ≥ 2 拍」的頂牌清成 `null`；不算 miss、不動分數／連擊；殘影保留（`deal()` 改成 `prevs = tops || prevs`）。時停中的一方、沒開的 NOVA、沒有 `step` 的牌不撞。
- `src/engine/novaAi.js`：殘影沿用（`ref = prev || S.prevs[id]`）。NOVA 排好的出手在 `tops` 被清後由既有檢查（`match.js` 約 456 行）自動取消。
- `src/engine/schedule.js`：推 `scenePreview`（**前一小節開頭**）與 `sceneSweep`（小節開頭，在 bar／section 之後、落牌之前）。遊戲、`sim-nova`、`sim-2p`、`online.js` 共用。
- 回放：meta 存 `sceneFx = {scene, bars, seed}`；舊回放沒有欄位＝不開場景（`buildSoloMatch` 與 `startSong` 都處理）。
- `tools/sim-nova.mjs --scene neon`。
- 事件：`scenePreview {bar, tracks}`、`sceneGo {bar, tracks, swept:{side:[軌…]}}`（先算結果再發）、`sceneSweep {side, track, bar}`。

### 畫面層（**待重做**）
- `src/sceneFx.js`（新）：canvas 動畫。以「相對撞擊時刻的秒數 tau」計時；預告（整個小節）車從左出場、Hermite 路徑跑來跑去、甩尾（車身角度 = 行進方向 + 由轉彎率算的偏角）、冒煙、胎痕；小節開頭衝過目標軌；車經過每軌時才讓牌飛走（WAAPI，`composite: 'add'`）；火花、衝擊波、「撞飛！／躲過」文字、閃光、震動；撞擊後場景列顯示「撞飛 N 張／撞空」。
- `index.html`：`#sceneBar`（場景列）、`#sceneFxCv`（canvas）、目標軌青色虛線（`.scene-target`）、`sceneLaunchCard`、`sceneShake`、`carRev`／`carDrift`／`carCrash` 三個合成音效、`renderDeal` 不把 `.flying` 的牌當頂牌。
- **車本身是 `drawCar()` 用 canvas 路徑畫的俯視霓虹輪廓**。這就是被判定「遠低於想法」的部分。

## 4. 與指引／提案文件不一致的地方（需要補）

- **預告長度改了**：提案與指引寫「預告 1 拍」（`previewStep: 12`），現在是**整個小節**（`previewStep: 0`），因為製作人要車在預告時就出場。指引 §2.1、提案 §3 都還沒更新；也代表「預告期間可以拍掉牌來閃避」的窗口變長了（博弈性提高，平衡影響未量測）。
- PR #128 描述仍描述舊的 CSS 車燈版本。
- 指引 §6「裁決與實作紀錄」寫的是第一版的實作，沒有 `sceneFx.js`。
- 兩份提案的 Q13（場景列位置）仍標「未裁決」，但現在實作用的是「自己牌桌上緣置中」。

## 5. 下一步建議（需要先和製作人決定）

**不要直接再調 `drawCar()`。** 先問製作人想要的樣子，因為這是美術方向，不是參數問題。建議向製作人要：參考圖或遊戲名稱、視角（俯視／側視／3/4）、風格（賽博霓虹？卡通？動漫？像素？低多邊形 3D？）。

可行的做法（各有取捨，我沒有實作過下面任何一個）：

| 做法 | 優點 | 風險／代價 |
|---|---|---|
| A. 3D 低多邊形車 + three.js | 專案已載入 three；`src/hexPhysics.js` 已有 Rapier ＋ three 疊層（`#hexPhys`），可真的做甩尾與碰撞；視角和場景一致 | 要弄清楚 `hexPhys` 的座標對應；效能（見 §6 的 GPU 問題）；建模工作量 |
| B. 用 Blender MCP 做模型／預渲染精靈圖序列 | 品質可控、可做動畫幀 | 這個 session 的 `mcp__blender__*` 工具需先確認可用；檔案大小；風格要和遊戲一致 |
| C. 製作人提供素材（插畫／精靈圖） | 品質最有保證 | 要等素材；要定規格 |
| D. 繼續程式繪製但大幅加強（漸層、車體分件、反光、動態模糊） | 零依賴 | 上限有限；製作人已判定現在遠低於預期，風險高 |

動畫編排（路徑、甩尾、衝撞時機、結果文字）可以直接沿用 `sceneFx.js`，只換「車的畫法」；`drawCar(c, lights)` 是唯一要換的函式（`c` 有 `x, y, ang, slip, sc`）。

其他待辦（優先序低於車）：
- 手機版面（場景列、車的位置）沒有測。
- 色弱、`prefers-reduced-motion` 的自動測試沒有；reduced-motion 目前不演車，只有場景列、目標軌虛線，牌直接消失。
- sim：`--scene neon` 跑 `full` 300 場，勝率差異在雜訊內（約 ±3 個百分點），**不能下結論**；全曲目中位數沒跑；模擬玩家不會閃避。預告拉長到整個小節後沒有重跑。
- 場景綁定關卡（提案 Q0）、停牌 4 步（Q-W18-3 裁決第一版不做）。
- 預告變長後，`.scene-target` 虛線整個小節都亮著，可能太吵；沒有人評價過。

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

1. `cd /Users/appgongyong/beat-attack-wt-sweep && git log --oneline -3`，確認在 `9921762`。
2. `npm test`、`node tests/browser/match-golden.mjs`，確認綠燈。
3. 開 `PORT=8124 node tools/dev-server.mjs`，網址 `http://localhost:8124/index.html?scene=neon&split=pve`，玩一局看看現在的樣子（第一次跑車在第 2～6 小節附近）。
4. **先問製作人車要長什麼樣、用哪種做法（§5）**，再動手。
5. 動手前先通知製作人；有重大改動時更新 PR #128 描述與指引文件（§4）。
