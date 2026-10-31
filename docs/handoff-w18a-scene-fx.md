# Handoff：W18a 霓虹・跑車穿越（3D 車已接入）

> **現況（補記）：** 這份檔案現在也涵蓋悍馬燻煙的工作，在分支 `feat/w18a-hummer-smoke`，見 §9。§1 說「尚未 commit」是較早的狀態；跑車的工作已 commit 在 `feat/w18a-neon-sweep` 的 39f21d8。

> 給下一個 session。先讀這份，再讀 `docs/design/w18a-car-3d-design.md`、`docs/construction/w18a-car-3d-plan.md` 與 `CLAUDE.md`。
> **一句話：車已經換成真的 3D 模型（Meshy 生成的 Midnight Predator），接進對局並通過測試；製作人 2026-10-30 的動作調整（預告遠處駛來、撞後遠處甩尾離場、牌堆遮擋）已做完、**尚未 commit**，等製作人看過。「手機」「實機幀率」「動態中的貼片閃爍」都還沒驗證。**

---

## 1. 現在的狀態

> **W18d（2026-10-31）起**：不必帶網址參數——對戰 NOVA 與每日挑戰依主題自動帶入（霓虹＝跑車／悍馬、躁動＝駭客／警察、靜謐＝賜福），設定可關；`?scene=` 留給測試，見 `docs/construction/w18d-guidance.md`。


| 項目 | 狀態 |
|---|---|
| 分支／worktree | `feat/w18a-neon-sweep` → `/Users/appgongyong/beat-attack-wt-sweep` |
| PR | [#128](https://github.com/IYungHuang/beat-attack/pull/128)（draft；**描述仍寫著 CSS 車燈那一版，要更新**）、[#127](https://github.com/IYungHuang/beat-attack/pull/127)（draft，指引文件；§6 要補 3D 車） |
| 啟用方式 | 網址帶 `?scene=neon`（可加 `&split=pve`）→ 對戰 NOVA。**預設行為完全不變**：沒帶參數時不載入車模型（650 KB）、不建 WebGL。沒有 WebGL 時走 2D 車；減少動態（系統設定**或**遊戲內設定）時不演車，被撞的牌直接消失 |
| 測試 | 動作調整（2026-10-30，未 commit）：`npm test` 517 項全過；`match-golden` 逐位元不變；`BA_GPU=1 scene-car` 13 段全過（含新的 `choreo`、`freeze`）；`scene-floor`、`smoke` 通過；其餘瀏覽器測試這輪沒重跑。上一輪（3D 車接入）：`npm test` 512 項全過；`match-golden` 逐位元不變；`BA_GPU=1 scene-car` 11 段全過；`scene-floor`、`smoke`、`nova`、`two-player`、`BA_GPU=1 pet-vfx` 通過；`theme-white` 第一次失敗（白色主題髮絲數 0，與跑車無關的時序問題）、重跑通過 |

## 2. 這一輪做了什麼（白話）

製作人說上一版 canvas 畫的車「遠低於想法」。這一輪把車換成 3D 模型：

- **模型**：Meshy 生成，原本 253,598 個三角面，減到 22,000，內嵌成 `assets/models/car-predator.js`（約 650 KB）。
- **地板**：新增 `src/sceneFloor.js`，用數學重現 CSS 透視地板，讓 3D 車的路徑和牌桌地板對得上。實測對齊誤差 ≤ 0.2 px。
- **車與特效**：新增 `src/sceneCar3d.js`，用 three 畫車、甩尾、側傾、車燈、煙、胎痕與撞擊特效。撞擊時車放大到蓋住被撞的牌堆。
- **接進對局**：`index.html` 接上預告（整個小節）與撞擊；動作編排原本沿用上一版的 `sceneFx.js` 時間軸，2026-10-30 依製作人回饋改了路線（見 §2.1）。
- **幀時間**（設計 §5.6：1280×800 實機 GPU 演車期間 60fps）：`BA_GPU=1 BA_ONLY=perf node tests/browser/scene-car.mjs`，同一段（預告開始 → 撞擊後 1 秒，210 幀）：
  - 沒有場景：平均 16.67 ms、p95 16.8 ms、最大 16.8 ms、超過 25 ms 0 幀
  - 有場景：平均 16.67 ms、p95 16.7 ms、最大 16.8 ms、超過 25 ms 0 幀；跑車每幀主執行緒約 1.9 ms（p95 2.8 ms）
  - **結論：這台機器（Metal GPU）的穩定期達標**。上面的量法在撞擊前先暖機 10 幀、也丟掉第一個間隔，所以不含「本局第一次畫車」那一幀。另外量了第一次出現（暫存腳本，跑 2 次）：一次在預告開始後掉了 1 幀（33.3 ms），另一次沒有掉。疑似第一次 render 的著色器編譯或貼圖上傳，**沒有驗證、也沒有處理**。
  - 無頭瀏覽器的 rAF 鎖在 60Hz，只能證明「沒有掉幀」，看不出還剩多少餘裕。之前寫的 17.3 ms 和這次的 16.67 ms **差在哪裡沒有查證**；兩次的量法不同（這次有暖機、丟掉第一個間隔、一次連續推進）。
  - 這輪也把每幀的強制排版拿掉了（地板參數、軌道位置改成快取，版面改變後 1.2 秒內每幀重讀），但在這台機器上量不出差別（改前同方法量也是 16.67 ms、跑車 1.85 ms）。
- **授權**：設定面板底部有「素材授權」按鈕，內容同 README「素材授權」一節（CC BY 4.0）。署名已提供：gavin（設定面板、`README.md`、`assets/models/README.md` 已替換）。

### 2.1 動作調整（預告遠處駛來、撞後遠處甩尾離場、牌堆遮擋）— 2026-10-30，未 commit

製作人原話：「車子在預告出現時，應該從遠處駛來，由小而大的視覺漸變。」「撞擊之後車速應該慢下來並駛向遠方不影響牌面處，作挑釁甩尾後駛離。」裁決記在 `docs/design/w18a-car-3d-design.md` §2 **C6**。

- **預告**（`src/sceneFx.js` `waypoints()`）：車在最遠作用中軌道後方 1800 px 出生（預告短於 1.8 秒時按比例拉近，每秒 1000 px、至少 1000，避免車速誇張），一開始只見車燈，車身 0.4 秒淡入（3D、2D 都有）；深度依時間比例一路開近，途中兩次甩尾（沿用兩個 `carDrift` 時間點），tau −0.45 到原本的衝撞起點。4 軌版面實測：預告開頭車身面積約為撞擊時的 6%。
- **撞擊**：tau 0 在第一條目標軌前、tau 0.30 在第二條，C5 與逐軌撞擊時機不變。
- **撞後（裁決 B）**：分兩段，界線是 `SLOW_END = 1.3`。
  - 慢速段（tau 0.30～1.3，車在牌堆旁／後方、看得到）：車速只減不增——0.30～0.50 維持約 0.85 倍衝撞平均速度，0.50～0.90 線性降到一半，之後維持一半（4 軌 L=650 實測：衝撞 865、0.5 時 760、0.9 時 387、1.3 前約 383 px/s）。路線：撞完第二軌在被撞的牌堆旁右彎（不越過與下一個牌堆的中線），車頭轉向後方慢慢退；1.3 時已在所有牌堆後方（z < 最遠軌 − 250）。
  - 加速段（1.3～2.35，車在牌堆後方）：加速開到甩尾點（最高約 1700 px/s）。甩尾點在撞後凍結路線時依畫面選（`sceneFx` 的 `pickDonut`）：所有牌堆都當成有牌（被撞的軌之後會補牌），挑車身外框被牌堆蓋住 ≤ 8%、在畫面內 ≥ 92% 的最大位置；4 軌版面選到牌頂上方的遠處（補牌後實測被蓋住 4.4%）。
  - 甩尾 tau 2.35～3.05，1.25 圈（煙量 2.2 倍、加一個 `carDrift`），出圈往更遠處駛離，最後 0.3 秒車身、車燈、尾燈光帶一起淡出。`TAU_END` 1.9 → 3.45，`past` 保險結算照舊。撞後路線在 tau ≥ 0.30 的第一幀凍結（`S.wp`），之後軌道開關、REVERSE 不會讓車跳位。
- **NOVA 側（pve）**：車不再往右出畫面，NOVA 牌堆改為「車的畫面 x 經過，或 tau ≥ 0.5 + 0.05 × 名次」觸發；實測在 tau 0.52／0.56（改前 0.52／0.56）。
- **牌堆遮擋**（`src/sceneCar3d.js` `setOccluders`）：玩家側每個有牌（頂牌或還沒飛走的前一張）的作用中牌堆，在 3D 裡放一塊只寫深度的平面（132×184，套軌道的 `rotateY`，renderOrder −1），車開到牌堆後方就被擋住。資料由 `index.html` 的 `piles` 回呼提供：軌道位置用快取的軌道矩陣（`sceneLaneM`，不每幀讀 transform、不強制排版）；「有沒有牌」每幀每軌做一次 `querySelector('.card.prev')`（不觸發排版，成本很低，但確實每幀碰 DOM）。撞飛後該軌沒有牌就移除。NOVA 側、2D 降級不處理。實測投影與 `.pile` 外框誤差 < 0.1 px。
- **煙**：煙粒子上限 90 → 180（甩尾加大煙量會頂到上限）。
- **測試**：`tests/browser/scene-car.mjs` 新增 `choreo` 段（由小變大、tau 1.4 起不蓋牌面、甩尾 ≥ 360°、補牌後甩尾被蓋住 ≤ 15%、結束時已淡出、遮擋板數量與位置）、`freeze` 段（撞後改版面車不跳）；`pve`、`layout`、`reverse` 的推進目標改到 `TAU_END + 0.6`；`credits` 改查 `gavin`。`tests/scene-fx-path.test.mjs`、`tests/scene-car3d.test.mjs` 補新路線與煙量倍率。

**這次還沒驗證的：**
- 只在 1280×800、4 軌 FOUR 版面、預告 2.5 秒（測試用）看過截圖；一般曲速（預告 1.4～2 秒）、3 軌／DRIFT／STAGGER 版面、`split=pve`、手機都沒看過實際畫面（自動測試的 C5 與遮擋數量有過）。
- 撞後慢速段（約 tau 0.5～1.3）車在被撞的牌堆旁邊與後方；之後在牌堆後方加速。慢下來的感覺與甩尾時機（2.35 秒後才開始）要製作人看實際動畫確認。
- 甩尾點離牌桌很遠（4 軌版面車身外框約 240×75 px，約撞擊時的 7%），看得清楚但比較小；其他版面（3 軌、DRIFT 等）選到哪裡沒看過畫面。
- 撞擊瞬間車身遠側在牌堆平面後面，那一小塊會被牌堆擋住（物理上正確）；只看過靜止截圖。
- 遮擋板只蓋 `.pile` 的範圍；「前一張」牌往右上偏（`translate3d(26px, -30px, -64px)`），偏出去那一小條不擋車。
- 2D 降級（沒有 WebGL）的新路線只有自動測試，沒看過畫面。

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
2. ~~預告時車會畫在牌堆上面~~：已處理（§2.1 牌堆遮擋，裁決 C6）。
3. **動作調整的實際觀感**（§2.1）：撞後減速的感覺、遠處甩尾的位置與大小，要製作人看實際動畫確認。

（署名已提供：gavin，已移出待辦。）

## 5. 還沒驗證的事（請不要當作已完成）

- **手機**：版面（場景列、車的位置、設定面板的授權按鈕）沒測；手機上 WebGL 效能也沒測。
- **實機 fps**：只量過這台機器的 Metal GPU（§2：穩定期平均 16.67 ms、p95 16.7 ms；先前另一種量法記過 17.3 ms，差異沒查證）；一般筆電、舊手機沒量。動作調整後演出從 1.9 秒拉長到 3.45 秒，perf 段只量到撞擊後 1 秒，後段（遠處甩尾，煙粒子較多）沒量。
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
4. **先把 §4 的問題給製作人看**（車的大小、動作調整的實際觀感），再決定要不要調。
5. 動手前先通知製作人；有重大改動時更新 PR #128 描述與指引文件（§4）。

---

## 9. 悍馬燻煙（2026-10-30，`feat/w18a-hummer-smoke`，尚未推送）

> 設計：`docs/design/w18a-hummer-smoke-design.md`；計畫：`docs/construction/w18a-hummer-smoke-plan.md`。分支從 `feat/w18a-neon-sweep` 開出；PR 尚未開，等製作人說。

### 狀態
- 場景事件現在是「跑車或悍馬」（種子決定，各 50%【推測】）。悍馬不撞牌，用燒胎的煙燻住兩條軌 16 步【推測】；雙方都受影響，在被燻的軌拍中牌（perfect／good／late）就吹散那一軌；CLEANSE 清掉整片煙。NOVA 在煙裡命中 × 0.70、陷阱 0.5、共鳴 × 0.7（沿用霧化係數，不連乘）；模擬玩家命中 × 0.75、陷阱 × 1.5。
- 悍馬路線 A（開過去）、B（停在兩軌旁邊、車尾對牌堆）。路線 B 的停車點是折衷（RH7／RH8）。
- 網址（測試／截圖用）：`?scene=neon&sceneKind=smoke&sceneRoute=A|B`。
- 引擎有改（`src/engine/match.js` 燻煙狀態、`novaAi.js`、`playerAi.js`），`match-golden` 逐位元不變。

### 新檔案
- `assets/models/car-warden.js`（產物，Meshy「Shadow Warden」，約 754 KB、22000 面；轉檔沿用 `tools/car-model.py`、`tools/build-car-model.mjs`）
- 測試：`tests/browser/scene-hummer.mjs`、`tests/scene-fx-path.test.mjs`、`tests/scene-smoke-ai.test.mjs`；其餘併入 `tests/scene-fx.test.mjs`、`tests/scene-car3d.test.mjs`、`tests/car-model.test.mjs`

### 測試指令與結果
```bash
npm test                                          # 558 項全過
node tests/browser/match-golden.mjs               # 逐位元不變
BA_GPU=1 node tests/browser/scene-hummer.mjs      # 全部通過（13 段）
BA_GPU=1 node tests/browser/scene-car.mjs         # 通過（Task 6 時）
```
- 實機 GPU 幀時間（`BA_GPU=1`，悍馬路線 A／B，預告到撞擊後 1 秒）：平均 16.67 ms、p95 16.7 ms、>25 ms 0 幀／168 幀；`sceneFx.draw` 平均約 1.8～2.0 ms。
- 最後補了一個小修：`scenePreview` 開始時清掉 `#sceneBar` 上一次結果的 `res` 樣式。

### sim 量測【推測】（只量測，沒有校正任何數值）
指令（參考玩家 `--ref`、每曲 500 場、11 首曲目的中位數）：
```bash
node tools/sim-suite.mjs --runs 500                                      # 無場景
node tools/sim-suite.mjs --runs 500 --scene neon --scene-kind car        # 全跑車
node tools/sim-suite.mjs --runs 500 --scene neon --scene-kind smoke      # 全悍馬
node tools/sim-suite.mjs --runs 500 --scene neon                         # 混合
node tools/sim-nova.mjs full --human --scene neon --scene-kind smoke --runs 2000
```

| 勝率中位數 % | easy | normal | hard | hell |
| --- | --- | --- | --- | --- |
| 目標（±5） | 80 | 50 | 25 | 10 |
| 無場景 | 81.0 | 53.0 | 27.6 | 9.2 |
| 全跑車 | 80.4 | 53.0 | 27.6 | 9.8 |
| 全悍馬 | 82.8 | 50.8 | 27.0 | 9.2 |
| 混合 | 81.0 | 49.8 | 28.4 | 9.4 |
| 全悍馬 − 無場景 | +1.8 | −2.2 | −0.6 | 0.0 |

- 這整張表是【推測】，11 首曲目全部納入。模擬玩家**不會**「預告時先拍掉」，也**不會**「在煙裡拍中吹散」，所以悍馬的影響是**下限**（真人比較不吃虧）。
- **舊的 7 首表是錯的，已作廢**（舊表顯示 normal 從 53 掉到 29～32）：`BA.sceneLanes` 在段落只有 ≤2 軌時回傳字串，引擎崩潰，`--scene neon` 下 echo／shells／abyssal／neural 四首 `Error: Command failed`，被 sim-suite 從中位數剔除，只剩 7 首、且剩下的偏難曲，中位數失真。修正（commit 365cfc4）後 11 首全跑，各情境與無場景只差 ±2.5 以內。
- 煙的持續時間、50% 機率、NOVA 係數，都等試玩後才定案。依 w10e §3，這個工作包內不校正；只量測。中位數都在目標 ±5 內，不需動。
- `full` 曲、`--human`、全悍馬（2000 場）：p0.7／0.60s 對 easy／normal／hard／hell = 97.8／83.3／61.1／35.9 %。

### 未驗證事項（給製作人）
1. **路線 B 的悍馬會蓋住畫面上「非目標」牌的下半**（Task 6 review m1；RH7／RH8 折衷：為了讓悍馬至少 70% 在畫面內，又要避開非目標牌堆，邊上兩軌只能用後備停車點）。需要試玩決定要不要調（縮短車、改停位）。
2. **main 上本來就有的 bug**：`slotOf` 把 `curStep() < 0`（倒數進場）當成「反轉」處理，所以開場版面會先顯示 F D S A，到下一次 `applyLayout` 才變回來。與悍馬無關，需另開修正。
3. **Meshy「Shadow Warden」授權**：合併前要再到 Meshy 頁面確認一次授權與署名（Q-H8）。
4. 數字都是暫定【推測】：煙 16 步、悍馬 50%、車長 1.6 × 兩軌間距、預告最高速 1600 px/s、NOVA／模擬玩家係數。
5. 手機、色弱、低畫質（`low-q`）沒有實機驗證；NOVA 側 2D 吹散沒有測試（Task 6 m6）。
6. 其他已記在 `.superpowers/sdd/w18a-hummer-smoke-plan/progress.md` 的 minor（路線 B 重算節流在版面剛改變時可能漏、煙雲每幀配置、`.smoked` 的測試沒走 stageFrame）。

## 10. 暫停點（2026-10-30）：悍馬重量感（Task 8–9）施工中

**一句話：** 悍馬 Task 1–7 已完成並通過整體覆核（`456e8a6`）；製作人試玩後要求加強悍馬的重量感，新增 Task 8–9，Task 8 做到一半就暫停了。

### 製作人試玩回饋與裁決（已寫進設計 §8、計畫 Task 8–9，commit `a6942d3`）
- 路線 B（定點燒胎）比較好；但悍馬沒有威力、重量感、彪悍，移動不像真的車；跑車的動力感反而比較好。
- 裁決：**只留路線 B**；做「懸吊重量感」「活的燒胎」「震撼瞬間」三項。輪子轉動這次不做。

### 目前分支狀態（`feat/w18a-hummer-smoke`，worktree `/Users/appgongyong/beat-attack-wt-hummer`，未推送）
- 最新 commit：`a6942d3`（只有文件）。
- **工作目錄有 Task 8 未 commit 的半成品**（備份：`.superpowers/sdd/w18a-hummer-smoke-plan/task-8-partial.patch`）：
  - `src/scene.js`：`SCENE_CFG.routes = ['B']`；`BA.sceneRoute` 改成從 `routes` 等機率抽（亂數鍵不變；`['A','B']` 時結果與舊版相同）。
  - `src/sceneCar3d.js`：新增純函式 `BA.hummerPose(state, input, dt)`（俯仰／側傾彈簧—阻尼、燒胎細抖與甩尾、以輪胎著地點算 lift），常數全標【推測】。
  - `tests/scene-car3d.test.mjs`、`tests/scene-fx.test.mjs`：對應的 Node 測試；這兩支 54/54 通過。整套 `npm test`、瀏覽器測試**還沒跑**。
- **Task 8 還沒做的部分：**
  1. `src/sceneFx.js` 的 `hummerAt` 輸出縱向／橫向加速度（由路徑點推得，同 tau 結果確定）。
  2. 路線 B 進場改成急煞滑停、離場改成暴衝起步，讓姿態有真的輸入；車頭方向跟著速度方向、帶延遲（不要像沿軌道滑）。要保持 RH7／RH8 停車點測試通過。
  3. `sceneCar3d` 的 `placeCar` 只對悍馬套用 `hummerPose`（跑車姿態不變）；凍結時鐘 30 幀姿態不變。
  4. `scene-hummer.mjs` 加急停後、燒胎中兩張截圖；跑 `npm test`、`match-golden`、`BA_GPU=1 scene-hummer`、`BA_GPU=1 scene-car`，記錄平均幀時間。
- **Task 9（未開始）：** 急停與起步的畫面輕震（≤ 6 px、≤ 0.35 s）、目標兩軌牌堆晃動、合成的 V8 重低音 `hummerV8`；減少動態只播音效。

### 接手步驟
1. 讀本節、設計 §8、計畫最後的「追加」段、施工帳本 `.superpowers/sdd/w18a-hummer-smoke-plan/progress.md`（git-ignored，含裁決 RH1–RH11）。
2. 在 worktree 跑 `git status`，確認半成品還在（不在就 `git apply` 備份 patch）。
3. 用 subagent-driven-development 接著做 Task 8（派**全新**的 subagent，帶 `task-8-brief.md` 與本節「還沒做的部分」），覆核後做 Task 9，再請製作人試玩。

### 待製作人決定（沿用 §9）
- 路線 B 停車時悍馬遮到非目標牌下半（RH10）——Task 8 改進場方式後再一起看。
- main 既有 bug：倒數期間 `slotOf` 把軌道當成反轉（開場顯示 F D S A），建議另開分支修。
- 合併前到 Meshy 確認 Shadow Warden 授權。
- 推送、合併、開 PR、更新 PR #128 描述：等製作人說。

### 本機
- 開發伺服器：port 8125，從這個 worktree 跑（背景執行中；停止或重開前先確認）。

### 進度更新（2026-10-30 晚）：Task 8、Task 9 完成
- **Task 8**（`297b2b2`、`8ec6845`）：只留路線 B、懸吊姿態 `BA.hummerPose`、急停車頭下栽與回彈、燒胎下蹲／甩尾／細抖、暴衝起步、車頭方向帶延遲。覆核通過。
- **Task 9**（`c04dfd4`、`5bdf050`）：急停與起步畫面輕震（沿用 `sceneShake`，≤ 6 px）、目標兩軌牌堆晃、合成 V8 低吼 `hummerV8` 跟燒胎細抖同拍一陣陣催油、燒胎煙同拍脈動；回主選單／新對局會立刻收掉 V8；減少動態只播 V8（裁決 RH12–RH14，見施工帳本）。覆核通過。
- 驗收：`npm test` 571/571、`match-golden` 逐位元相同、`BA_GPU=1 scene-hummer`／`scene-car` 全過，平均幀 16.67 ms。
- 已知：`scene-hummer` 的 cleanse 段在預設無頭模式會失敗（Task 9 之前就有：煙雲淡出每幀 dt 夾 0.1 秒，無頭一幀 0.5～1.5 秒），要加 `BA_GPU=1`。
- **下一步：製作人試玩**（`?scene=neon`）。新的音效、震動、晃動數值都是【推測】，沒人實際聽過、玩過。仍待決：RH10 遮牌、slotOf 倒數反轉 bug、Shadow Warden 授權、推送與 PR。

### 製作人試玩與裁決（2026-10-30 晚）
- Task 8–9 試玩：效果 OK。
- **每場場景專屬事件上限 4 次（所有載具合計）。** 霓虹之後加無人機時，也是跑車、悍馬、無人機共用這 3～4 次（`SCENE_CFG.minCount = 3`、`maxCount = 4`；載具比例由 `kindWeights` 分），不另外加次數。現行設定已符合，不用改程式。
- **另外兩個場景（`dystopia` 躁動、`white` 靜謐）也要做場景專屬事件。** 對玩家是正向還是反向不限。還沒設計，要先跟製作人討論（提案起點：`docs/design/scene-fx-proposal.md`）。
