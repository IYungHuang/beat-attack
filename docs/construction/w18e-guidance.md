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

- Ruling：整首音檔（8 首曲目）原本直接進 destination、不經 master／壓縮器。音樂濾波器若接 master 會讓整局音檔變小聲，所以音檔另外一個濾波器直接進 destination（`audio.trackLp`），兩個濾波器同時自動化。
- Ruling：靜默只放在不會跨進共鳴段（link）的那幾次事件（Q-W18-8）。echo 在少數種子（200 個裡 3 個）放不下第二個靜默，就只有 1 次。
- Ruling：靜默的狀態 class 掛在 `#hushVeil`、能量條、軌道上，不掛 `body`（掛 body 會整頁重算樣式，預告開始那一幀 25～32 ms）。
- 共鳴（2026-11-01 製作人追加）：靜默中按共鳴也不得分、牌桌中央龜裂。Ruling：同拍牌扣 10 能量、共用上限 30、失去獎勵（製作人只說「不得分、會龜裂」，比照拍牌最一致）；NOVA 共鳴依 hushSlip（亂數鍵 `'nova-hush'` 軌道碼 9）；模擬玩家的共鳴同樣以 0.2 機率忍不住。
- 已知：暫停中的靜默沒有自動化測試（暫停靠 AudioContext 暫停，濾波器自動化跟著停；畫面 class 不受影響），只靠推論。

## 120Hz 實測（有視窗 Chromium、DPR 2、`Q='?scene=serene&sceneKind=hush' BA_HEADED=1 TH=14 BA_GPU=1 node tools/perf-lily-hitch.mjs 50`，三輪）

| 階段 | p99 | 最大 |
| --- | --- | --- |
| 預告 | 10.3～16.7 ms | 24～25 ms（偶發一幀） |
| 靜默中 | 10.1～10.4 ms | 10.4～17 ms |
| 其他 | 10.3 ms | 75～92 ms（開局） |

## 冷霜與龜裂（製作人追加，2026-11-01）

- 全螢幕邊緣冷霜（`#hushFrost`）：開局時趁空檔（requestIdleCallback）畫一次的靜態畫布，1 倍解析度、不用 shadowBlur（帶模糊的版本讓顯示卡第一次合成卡上秒）。預告時 opacity＋scale 從四周往內長，靜默中維持，結束 0.35 秒退掉。
- 錯擊龜裂（`#hushCrack`）：拍的那一下從被拍的牌往外畫裂紋（1.5 倍解析度），同一次靜默拍越多下裂紋越多越長；結束時淡出並清掉。裂紋會蓋過被拍的那張牌（結束就退）。
- 120Hz 實測（加冷霜與龜裂後，9 輪）：靜默中 p99 10.3～16.3 ms；預告 p99 10.3～23 ms。約 20 次預告中有 2 次出現 448／934 ms 的單幀卡頓，之後 9 次預告重現不出來；加冷霜前 12 次預告沒有出現過。**未查明，待製作人用 `?perf=1` 實機確認**。

## 三、sim（`node tools/sim-suite.mjs --runs 500 --scene serene`，全曲目中位數）

| | easy | normal | hard | hell |
| --- | --- | --- | --- | --- |
| 改前（賜牌＋百合） | 80.4 | 49.8 | 28.4 | 9.4 |
| 改後（加靜默） | 81.4 | 50.8 | 25.6 | 7.8 |

變化都在 ±5 內，不調整（`docs/construction/w10e-guidance.md` §3）。
