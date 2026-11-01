# W18e 靜謐・靜默：施工紀錄

> 設計：`docs/design/w18e-serene-silence-design.md`；計畫：`docs/construction/w18e-serene-silence-plan.md`。數值全部【推測】。

## 一、實作重點

- **靜默窗口由 meta 推算**（`hushAt(step)`，`src/engine/match.js`），不靠事件設狀態：同一步的發牌與 `sceneAct` 誰先處理都不影響漏拍豁免。
- **只有結束有引擎事件**（`sceneAct kind:'hush'` 在 `bar*16 + hushSteps`，排在該步發牌之後）；開始只有畫面用的 `sceneGo`。
- **拍牌攔截**在 `slap()` 最前面（軌道作用中之後）：靜默中任何一拍（含空軌、鎖住的軌）都只扣能量。
- **NOVA**：`aiInput` 結算排好的出手時擲 `'nova-hush'`（軌道碼、牌的步數）；失手＝同玩家扣能量，否則取消。舊回放 `ai` 沒有 `hushSlip` → 0.2。
- **排程**：`sceneBars` 靜謐改 4～5 次，抽不滿換亂數重試（第 0 輪與以前相同；霓虹只跑第 0 輪）。靜默位置 `sceneHushPick` 從所有合法組合（第一次不放、不相鄰）抽一組；前一個是百合就改賜牌，再把另一個賜牌換成百合。200 種子統計：賜牌 4100、百合 3362、靜默 2400（賜牌：百合約 55:45）。
- **音樂悶住**：專案原本沒有音樂匯流排（音樂、音效都接 master）。為了不改 `music-golden`，只有 meta 含 `hushSteps` 的對局才建 `audio.musicLp`（lowpass，平時 20 kHz），把疊層 gain 改接它；`scheduleStep` 期間把 `audio.dest` 指向它（墊、鼓、樂器）；整首音檔也接它。回選單／新局拆掉。

## 二、裁決

- Ruling：模擬玩家在靜默中以 0.2 的機率忍不住（`playerAi`，`pp.hushSlip`）——沒有真人資料，只能先用與 NOVA normal 相同的推測值；勝率表標【推測】。代價：若真人更常忍不住，玩家實際勝率會比 sim 低。
- Ruling：靜默中拍牌不吃拍錯的原本懲罰（只扣能量）——製作人裁決「不得分且扣能量」，沒說要不要加罰，選最單純的。代價：若要更重，再加。
- Ruling：靜默的暗場用冷灰壓暗（不是設計稿寫的「灰白」）——靜謐主題背景本來就淡，灰白薄紗在截圖裡幾乎看不出來。截圖 `test-screenshots/w18e/`（未追蹤）。
- Ruling：瀏覽器測試 `tests/browser/scene-hush.mjs` 是畫面寫完才補的（沒有先看到失敗）；規則部分的單元測試都是先失敗再通過。

## 三、sim（`node tools/sim-suite.mjs --runs 500 --scene serene`，全曲目中位數）

| | easy | normal | hard | hell |
| --- | --- | --- | --- | --- |
| 改前（賜牌＋百合） | 80.4 | 49.8 | 28.4 | 9.4 |
| 改後（加靜默） | 81.4 | 50.8 | 25.6 | 7.8 |

變化都在 ±5 內，不調整（`docs/construction/w10e-guidance.md` §3）。
