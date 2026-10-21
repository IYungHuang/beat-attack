# W6e2 施工指引：疊層退層、共鳴 400 ms 寬限、施法預告與量化、控制上限與免疫

> 基準：`origin/main` @ abbdd5e（W6e1 #47、#46 已合併）。所有 `檔案:行` 都對照這個提交查證過。
> 分支：`rules/w6e2-layers-harmony-cast`（`docs/construction/w6-plan.md:32` 的命名）。
> 範圍：`w6-plan.md:32`、`:126-134`，Q4–Q6（`:152-154`）、Q9（`:157`）；handoff §2 D1（`docs/handoff-construction.md:39`）、D13（`:52`）、§4 W6e2（`:156`）；§6 待辦：LOCK 狀態形狀統一（`:424`，Q-C4）、NOVA 面板 ×2／個人連線顯示（`:415`，W6e1）、SWAP／SHIFT 個人化（`:414`，Q-E5，本包評估）；`docs/design/card-diversity-and-progression.md:28`、`:83`（「預警」卡與施法預告重疊，§8-4）、`:85`（控制上限與新卡，§8-6）。
> **本包有意改規則**：黃金向量要重擷（獨立提交、逐檔差異說明）；sim 重跑並依 Q9 校正 NOVA。
> **不改**：NOVA 不加追趕機制、雙方同一副鏡像牌堆、軌數、`charts/*.js`、不引入打包工具（`index.html` 以 file:// 直接開啟必須可玩）、rAF 迴圈（W6f）、新卡（W10a）。sim 數字一律標「模擬估計」。

## 0. 目標與非目標
**目標**
1. **疊層計量（D1、Q4）**：玩家新增 `side.layerMeter`，與計分連擊 `combo` 分開。命中 +1；失誤（late／miss／wrong／trap、共鳴失敗）時降到「目前層數 −1」的門檻值；STEAL 降 2 層。疊層等級由計量決定；`combo` 照舊歸零（計分不變）。
2. **共鳴 400 ms 寬限（Q5）**：連線中，若最近 `harmonyGraceMs`（400）內任一刻頂牌組合成立（和 10 或全同色、無陷阱），按下就算成功。譜面 link 段的靜態停牌保留。
3. **施法預告與量化（Q6、D13）**：干擾卡（FOG／FAKE／LOCK／STEAL）不論誰施放，都先預告、再於**下一小節開頭**生效；預告至少 1 拍。雙方規則相同。
4. **控制上限與免疫**：同一目標同時最多 1 個控制效果（FOG／LOCK／FAKE）；控制結束後 16 步免疫。STEAL 不是控制效果。
5. **LOCK 狀態形狀統一（Q-C4）**：NOVA 的 `lockTrack／lockUntil` 改成與玩家相同的 `lock{id, until}`。
6. **W6e1 遺留**：NOVA 面板顯示 NOVA 自己的 ×2（DOUBLE）與個人連線；把 W6e1 的 Q9 校正（`nova.normal.skill` 0.47→0.45）寫回 `docs/design/balance-v0.4.md` §14。
7. 重擷 golden、重跑 sim、必要時校正 NOVA；更新 feedback-matrix（有意推翻「失誤全部抽層」）與驗收手冊。

**非目標**：SWAP／SHIFT 個人化（見 Q-F10，建議再延後）；「預警」卡本身的實作（W10a，本包只定它和施法預告的分工）；新控制卡分類（W10a）；NOVA 的疊層音樂（NOVA 沒有音樂層）。

## 1. 現況分析（abbdd5e）

### 1.1 疊層＝連擊
| 位置 | 內容 |
| --- | --- |
| `src/layers.js:12-17` | `BA.layerLevel(combo, thresholds)`：純由連擊算層數 |
| `src/config.js:17-18` | `layers: { thresholds: [2,4,6,9,13], upFade, downFade, staggerBeats: 0.2, onGain }` |
| `src/engine/match.js:189`、`:211`、`:222`、`:390`、`:468` | 每次 hit／mistake／miss／cast／onBar 都 `emit layers` 並以 `side.combo` 算層 |
| `src/engine/match.js:192-212`（`mistake`）、`:214-223`（`miss`） | 失誤時 `side.combo = 0` → 層數歸零 |
| `src/engine/match.js:387-389` | STEAL：`D.combo = 0`，註解「其餘卡不抽層」 |
| `index.html:3983-4005`（`syncLayers`） | `BA.layerLevel(ME().combo, …)`；`layerDownPlan` 由上往下錯開淡出所有高於 level 的層 |
| `index.html:4313` | 連擊數字彩虹（層數 ≥5）讀 combo |
| `docs/design/feedback-matrix.md:11`、`:22-29`、`:46` | 「失誤＝連擊歸零＝全部疊層依序淡出」 |
| `tests/feedback-matrix.test.mjs:16`、`:96-104`、`:108-113` | 斷言 loss 事件「全部」「抽」「歸零」、layerDown 抽掉全部五層 → 本包**有意推翻** |

### 1.2 共鳴判定只看按下瞬間
- 玩家 `harmony()`（`src/engine/match.js:304-325`）：按下時取 `side.tops`；有陷阱→失敗；和 10／同色→成功，否則「不和諧」。
- NOVA：`novaAi.js` 的 `harmRoll` 在頂牌成立時擲骰並排入 `{act:'harm', snap}`，延遲 0.4–0.8 s；結算 `match.js:245-249` 要求**結算時**頂牌仍等於快照。
- 玩家 AI（`src/engine/playerAi.js:66-80`）同樣要求動作時刻頂牌不變（`:76-78`）。

### 1.3 施法
| 位置 | 內容 |
| --- | --- |
| `src/engine/novaAi.js:84-90`（`onBar`） | 干擾段每小節開頭擲一次；`queueCast` 的 `t = at + 0.5`（小節開頭後 0.5 s，**沒有量化**） |
| `src/engine/match.js:258-262` | `queueCast`：扣能量、`S.cast = {id, t}`、`emit castQueued` |
| `src/engine/novaAi.js` `tick` 結尾（`:71-76`） | `S.cast.t <= now` 時施放 |
| `src/engine/match.js:338`（`useAbility`）→ `:393` `castOut` | 玩家施放**立即生效**（沒有預告） |
| `src/engine/match.js:354-392`（`cast`） | 生效：FOG `fogUntil = st+16`、FAKE `fakeLeft = 3`、LOCK 16 步、STEAL 25 能量＋歸零連擊；ABSORB／MIRROR 只保護玩家（`:369-382`） |
| `index.html:3385` | `castQueued` → 對手欄「NOVA 準備施放【X】」 |
| `index.html:4243` | 狀態標籤「NOVA 準備施放【X】」 |
| `index.html:6017-6019` | 教學 tut2 用 `NV().cast = {id:'FAKE', t: Infinity}` 假預告，再 `match.cast(1,0,'FAKE')` |
| `src/hexPhysics.js:437` | 只聽 `cast` 事件做物理演出（預告不演） |
| `src/engine/playerAi.js:92-93`、`:108`、`:118` | smart 策略在 `castQueued` 後反應時間內開 ABSORB／MIRROR |

**沒有控制上限、沒有免疫**：FOG 可以疊在 LOCK 上，同一張 FOG 結束立刻可再中。

### 1.4 LOCK 形狀不一致（Q-C4）
- 玩家：`side.lock = {id, until}`（`match.js:386`；`index.html` 多處 `ME().lock`）。
- NOVA：`lockTrack／lockUntil`（`match.js:41` 一帶的 `newAiSide`、`:358-362`；`novaAi.js:29`；`index.html:3590`（`resetRival`）、`:3613`、`:3620`）。

### 1.5 W6e1 遺留
- `index.html:3603-3622`（`renderRival`）：只顯示霧化、偽訊號、鎖軌；沒有 NOVA 的 `doubleBar`、`linkUntil`。
- `docs/design/balance-v0.4.md:568`：§14 表仍寫 normal「skill 0.47（D2）」；`src/config.js:34` 已是 0.45（W6e1 Q9）。

### 1.6 「預警」卡（card-diversity §8-4）
- `docs/design/card-diversity-and-progression.md:28`：提案「對手出干擾牌前 1 拍有提示」，`:83` 已指出與本包施法預告重疊：預告做完後所有人都看得到 1 拍提示，「預警」若保留須改成不同效果（例如顯示是哪張卡／目標軌，或提早到 2 拍），否則刪除。

## 2. 設計

### 2.1 疊層計量
- `side.layerMeter`（初始 0）。`hit()`：`layerMeter++`（共鳴命中也 +1，與現行 combo 相同）。
- `dropLayers(n)`：`lv = layerLevel(meter)`；`target = max(0, lv − n)`；`meter = target === 0 ? 0 : thresholds[target − 1]`。
  - `mistake`、`miss`：`dropLayers(1)`；STEAL：`dropLayers(2)`；其他干擾不動計量。
  - 例：門檻 [2,4,6,9,13]，計量 11（4 層）→ 失誤 → 6（3 層）；計量 3（1 層）→ 0。
- `emit layers` 一律用 `layerLevel(side.layerMeter)`；`combo` 照舊歸零（計分、`maxCombo`、FLOW 不變）。
- index `syncLayers`、`:4313` 改讀 `ME().layerMeter`；`layerDownPlan` 自動只淡出被抽掉的層（現有實作已依 level 計算）。
- 回饋：`layerDown` 只在真的有層被抽掉時觸發（現行 `:4002`）；`comboDown` 仍在連擊歸零時觸發。
- NOVA 不加計量（沒有音樂層，Q-F3）。

### 2.2 共鳴寬限（400 ms）
- `CONFIG.harmonyGraceMs = 400`。
- 每方記錄最近的「頂牌組合歷史」：連線中每次頂牌改變（deal）與連線上升緣，push `{t, tops: [...]}`，只保留 `t ≥ now − grace` 的項目與最後一項。
- 玩家 `harmony()`：
  1. 未連線：若最近 grace 內曾連線（連線剛結束）也走下一步（Q-F5），否則照舊「未連線」。
  2. 先看當下組合；若不成立（不和諧或有陷阱），再看歷史中 `t ≥ now − grace` 的組合，有任一成立（和 10／同色、無陷阱）就成功，計分用**成立那組**的判定文字。
  3. 都不成立：照現行規則失敗（當下有陷阱→陷阱懲罰；否則不和諧）。
- NOVA：結算時若當下快照不符，但 `snap` 在 grace 內仍是頂牌組合（被換掉的時間 ≤ 400 ms 前）→ 成功（Q-F4，雙方規則相同）。
- 玩家 AI（`playerAi.js:76-78`）：改為呼叫引擎判定（不再自己比對快照）；預期共鳴成功率上升。
- 譜面 link 段的靜態停牌（`planDeals`、`world.holdUntil`）**保留**。

### 2.3 施法預告與量化（雙方）
- 新 `side.castQ = { id, from, to, at: 生效步, warnStep }`（每方最多 1 個排隊中的施法）。
- **NOVA 決策時點**：由小節開頭改為**每小節第 4 拍**（`step % 16 === 12`，`onBeat` 已每拍呼叫），擲骰邏輯與機率不變（`erng('nova-cast', bar, 0)`）；生效步＝下一小節開頭（`(bar+1)*16`）。預告剛好 1 拍（Q-F6）。
- **玩家施放**：`useAbility` 對干擾卡只扣能量並排入；生效步＝下一個小節開頭，但若距離不足 4 步（1 拍）則延到再下一小節（保證對手也有 1 拍預告）。提示「已排入下一小節」。
- `castQueued` 事件帶 `{from, to, id, at}`；生效時才 `emit cast`（hexPhysics 不改，只在生效時演出）。
- 生效時才判定 ABSORB／MIRROR／控制上限／免疫（在預告期間開 ABSORB 有效，這是預告的價值）。
- 曲尾：生效步超過曲長時取消並退回能量。
- 同一方已有排隊中的施法時不能再排（玩家按鈕顯示「排隊中」，能量不扣）。
- 教學 tut2（`index.html:6017-6019`）：改用引擎的排隊（`t: Infinity` 的假預告改為 `castQ.at = Infinity` 或保留 index 腳本，見 Q-F11）。

### 2.4 控制上限與免疫
- 控制效果＝FOG、LOCK、FAKE。目標「受控中」＝`st < fogUntil` 或 `lock && st < lock.until` 或 `fakeLeft > 0`。
- 控制結束時記 `immuneUntil = 結束步 + 16`。FAKE 的結束步＝`fakeLeft` 歸零那張牌的步。
- 生效時若目標受控中或 `st < immuneUntil`：施法**被抵抗**（`cast` 事件 `result: 'resisted'`），能量退一半（Q-F7）。
- AI 與玩家 UI 在**排隊時**就看得到：若生效步時目標仍會受控或免疫（可由 until 值預算），NOVA 不排（`onBeat` 跳過，擲骰仍取同一個流以保持確定性）；玩家干擾按鈕顯示「對手免疫中」並拒絕（不扣能量）。只有排隊後才變成受控（例如 MIRROR 反射）才會出現「被抵抗」。
- MIRROR 反射的施法以**原施放者**為目標，同樣受上限與免疫約束；ABSORB 吸收不算控制、不給免疫。
- STEAL 不受上限；STEAL 對玩家退 2 層（2.1）。

### 2.5 LOCK 統一
- NOVA `lock: {id, until}`；`novaAi.js:29`、`match.js:358-362`、`index.html:3590`、`:3613`、`:3620` 一起改。純重構，**golden 逐位元相同**（fixture 的 NOVA 終態若含欄位名，見 §5）。

### 2.6 UI
- 預告：對手欄與狀態標籤顯示「NOVA 將在下一小節施放【X】」＋剩餘拍數（4…1，玩家施放的顯示在自己的干擾按鈕上）；生效前最後一拍在目標軌畫面邊緣閃警示色。
- 免疫：玩家被控結束後標籤「🛡 免疫 n 步」；NOVA 面板同樣顯示。
- 被抵抗：浮字「抵抗」。
- 退層：HUD 層燈只熄滅被抽掉的層（現行 `renderPips` 依 level，已支援）。
- NOVA 面板（W6e1 遺留）：NOVA 該軌 `doubleBar` 為當前小節時晶片角標 ×2；NOVA 個人連線時面板邊框電弧色＋「≈ 連線」標籤。
- 卡片說明：FOG／LOCK／FAKE／STEAL 加「下一小節生效」；STEAL 加「對方退 2 層音樂」。

### 2.7 sim
- sim 已用引擎（W6d），規則改動自動生效。`playerAi.js`：共鳴改呼叫引擎判定；smart 策略在 `castQueued`（現在有 1 拍以上預告）後開 ABSORB／MIRROR，並在目標免疫時不施放干擾。
- `tools/sim-nova.mjs` 不需新旗標；輸出加一欄「被抵抗次數」（可選）。

## 3. 舊 → 新對照表
| 舊 | 新 |
| --- | --- |
| `layerLevel(side.combo)` | `layerLevel(side.layerMeter)` |
| 失誤：層數歸零 | 失誤：退 1 層；STEAL：退 2 層 |
| 共鳴：按下瞬間組合 | 400 ms 內任一刻組合成立即成功 |
| NOVA 施法：小節開頭決策、+0.5 s 生效 | 第 4 拍決策、下一小節開頭生效 |
| 玩家施法：立即 | 排入下一小節（≥1 拍預告） |
| 控制效果可疊加、無免疫 | 同時最多 1 個、結束後 16 步免疫 |
| NOVA `lockTrack／lockUntil` | `lock{id, until}` |

## 4. 確定性
- 不新增亂數流；NOVA 決策仍用 `erng('nova-cast', bar, 0)`，只是改在第 4 拍呼叫。跳過（目標免疫）時也先取同樣的亂數，以免後續值錯位。
- 寬限歷史只依事件時刻（排程時刻），不依幀率。
- 生效步是整數步，雙方一致（多人前提）。

## 5. 黃金向量與測試影響
- 步驟 2（LOCK 統一＋`layerMeter` 欄位但仍等於 combo 的行為）必須**逐位元相同**；若 fixture 的 `final.rival` 記錄了 `lockTrack` 欄位名而變動，則在步驟 2 說明並視為格式改動（不改值）。
- 規則提交後預期 **7 個 match-golden 全變**：所有情境都有 NOVA 施法（時刻改變）、都有共鳴機會（寬限）、都有失誤（層數）。music-golden：只有在錄音路徑包含失誤／施法時會變；先跑，變了才重擷並說明。
- 重擷在獨立提交，附 `docs/acceptance-reports/w6e2-golden-diff.md` 逐檔說明。
- 有意改寫：`tests/feedback-matrix.test.mjs:96-113`（改成「退 1 層／STEAL 退 2 層、連擊歸零」）；`tests/browser/nova.mjs` 的施法時刻斷言；`tests/browser/layers.mjs`、`feedback.mjs` 的抽層期望。

## 6. sim 與校正（Q9）
- 重跑 6 曲（full、night、overclock、shells、tempest、echo）× 4 級，`--mirror --human`，2000 場，種子 20261018；`--player-cards none` 與 `smart` 各一張表。對照 D2／§14（full 94.5／77.7／40.6／20.5）與 W6e1 校正後表（full 92.7／78.0／38.8／20.2）。全部標「模擬估計」。
- 規則：**full、`--player-cards none`** 任一級偏離 §14 超過 ±3 → 工程師在本包內只調 `BA.CONFIG.nova` 的 `skill`／`castChance`／`harmChance`（維持難度單調、不加追趕），校正提交獨立並附前後表與改了哪些參數；校正若影響 golden，另一個重擷提交。±3 內只列表，PM 決定。
- 預期方向（推測，需 sim 確認）：共鳴寬限雙方都受益；施法量化讓 smart 玩家更容易吸收；控制上限減少 hell 的連續控制 → hell 勝率可能上升。

## 7. 測試計畫
**Node**
- `tests/layers.test.mjs`：`dropLayers` 表格測試（各門檻、STEAL 2 層、0 層不變）。
- `tests/harmony-grace.test.mjs`（新）：成立後 399 ms 換牌再按→成功；401 ms→失敗；當下有陷阱但 300 ms 前成立→成功；連線結束 200 ms 內按→依 Q-F5；NOVA 快照被換 300 ms 內結算→成功。
- `tests/cast-quantize.test.mjs`（新）：NOVA 第 4 拍決策、下一小節開頭生效；玩家距小節頭 <4 步施放→延一小節；ABSORB 在預告期間開→吸收；控制中／免疫中→抵抗＋退一半能量；FAKE 用完後 16 步免疫；STEAL 不受限並退 2 層；曲尾取消退能量。
- `tests/engine.test.mjs`：NOVA `lock` 新形狀。
- `tests/feedback-matrix.test.mjs`：改寫 `:96-113`。
- `tests/personal-effects.test.mjs`、`player-ai`、`sim-engine` 照跑。

**瀏覽器**
- 改：layers、feedback、nova、judge（共鳴文字）、hex-physics（演出改在生效時，含 file:// 與 Rapier 被擋 fallback）。
- 新增 `tests/browser/cast-warning.mjs`：預告標籤與拍數倒數、免疫標籤、NOVA 面板 ×2／連線標記。
- 重擷後：match-golden、music-golden；照跑 deal、gaps、linkhold、sim-consistency、personal-fx、smoke、full-flow（songselect 已知不穩）。
- `index.html` 以 file:// 直接開啟（`hex-physics` 已有此情境）必須無錯誤。

## 8. 建議提交順序（每步遊戲可玩、`node --test` 綠）
1. `docs(construction): W6e2 PM 裁決`
2. `refactor(engine): NOVA lock 形狀統一＋side.layerMeter 欄位（行為不變）`：golden 逐位元相同。
3. `rules(engine): 疊層計量退 1 層／STEAL 退 2 層`（golden 預期失敗）
4. `rules(engine): 共鳴 400 ms 寬限（玩家＋NOVA）`
5. `rules(engine): 施法預告 1 拍、量化到下一小節（雙方）`
6. `rules(engine): 控制上限 1＋16 步免疫`
7. `test: 新規則 Node 測試、feedback-matrix 測試改寫、瀏覽器期望更新`
8. `feat(ui): 預告倒數、免疫／抵抗、退層燈、NOVA 面板 ×2／連線、卡片說明`
9. `test(golden): 重擷`＋差異說明檔（music-golden 只在有變時）
10. `chore(sim)`／必要時 `balance(nova): Q9 校正`（＋必要時再重擷）
11. `docs`：feedback-matrix（推翻「全部抽層」）、balance §14 寫回 0.45 並加 W6e1／W6e2 sim 表、card-diversity §8-4 註記預告已上線、acceptance-tests W6e2 節、handoff §3／§5／§6

## 9. 驗收手冊新增（製作人試玩）
| # | 操作 | 預期 |
| --- | --- | --- |
| 1 | 疊到 4 層後失誤一次 | 只熄 1 層（聽感：音樂變薄一點但不垮）；連擊歸零 |
| 2 | 被 STEAL | 退 2 層 |
| 3 | 連線中頂牌剛換掉的瞬間才按共鳴 | 400 ms 內仍成功；評估是否「太寬」或「仍太嚴」 |
| 4 | NOVA 施法 | 至少 1 拍前看到「下一小節施放【X】」與倒數；在小節頭生效；預告期間開 ABSORB 能擋 |
| 5 | 自己施放 FOG | 顯示「已排入下一小節」，下一小節頭才命中 NOVA |
| 6 | 被 FOG 期間 NOVA 又想施 LOCK | 不會疊加；結束後顯示免疫倒數 |
| 7 | 拿到 ×2 牌 | NOVA 面板也看得到 NOVA 的 ×2 與連線 |
| 8 | 整體 | hell 是否仍「很難」；施法是否太好防 |

## 10. 風險
- 三項規則同時改，sim 偏離可能互相抵消或疊加，校正難歸因 → 每個規則提交後各跑一次 full（none）記錄（模擬估計）。
- 共鳴寬限需要歷史緩衝，邊界（換牌與按下同一幀、連線剛結束）容易出錯 → Node 邊界測試。
- 施法量化讓 smart 玩家幾乎每次都能吸收，ABSORB／MIRROR 可能過強。
- 推翻 HANDOFF §7「失誤全部淡出」與 feedback-matrix，測試和文件要一起改，否則矛盾。
- 教學 tut2 依賴即時假預告。
- 曲尾、段落切換（干擾段結束）時已排隊的施法處理。
- file:// 限制：不能用 ES module 或打包；新程式碼維持 UMD／全域。

## 11. 待裁決事項
| # | 問題 | 建議 |
| --- | --- | --- |
| Q-F1 | 退層的「目前層數 −1 的門檻」：計量直接設成下一層的門檻值，還是保留超出部分？ | **設成門檻值**（例：計量 11、4 層 → 6、3 層）；簡單、可預期，再命中 3 次即回到 4 層 |
| Q-F2 | 共鳴失敗（未連線、不和諧、陷阱）也退 1 層嗎？ | **是**（它們都走 `mistake`，與其他失誤一致） |
| Q-F3 | NOVA 要不要有疊層計量？ | **不要**（NOVA 沒有音樂層；sim 與畫面都不需要） |
| Q-F4 | 共鳴寬限也套用到 NOVA？ | **套用**（雙方規則相同，多人必需）；sim 校正吸收 NOVA 變強的部分 |
| Q-F5 | 連線剛結束 400 ms 內按共鳴算不算？ | **算**（寬限的本意是補償反應時間；連線結束視同頂牌組合改變） |
| Q-F6 | NOVA 施法決策改到第 4 拍（剛好 1 拍預告），還是維持小節開頭決策（4 拍預告）？ | **第 4 拍**（符合「預告 1 拍」；預告太長會讓 ABSORB 過強） |
| Q-F7 | 被抵抗（目標受控／免疫）時能量怎麼處理？ | **排隊時能預知的直接拒絕、不扣能量；排隊後才變成被抵抗的退一半** |
| Q-F8 | 免疫期間可以被 STEAL 嗎？ | **可以**（STEAL 不是控制效果）；但 STEAL 期間的退 2 層照算 |
| Q-F9 | 玩家施放距離下一小節不足 1 拍時？ | **延到再下一小節**（保證對手 1 拍預告；多人公平） |
| Q-F10 | SWAP／SHIFT 個人化（W6e1 Q-E5 延後項）本包做嗎？ | **不做**，留給 W6f 或之後（與本包三項規則無關，避免校正難歸因） |
| Q-F11 | 教學 tut2 的 FAKE 示範改走引擎排隊嗎？ | **改走引擎**（`castQ` 設 `at = Infinity`，步驟完成時改成下一小節）；教學文字補「NOVA 施法前會預告」 |
| Q-F12 | 「預警」卡（card-diversity §8-4）怎麼處理？ | **保留但改效果**：預告改為 2 拍並顯示目標軌（LOCK 的軌道、FOG 範圍），W10a 再實作；若 W10a 前仍無明確效果則刪除 |
| Q-F13 | 新控制卡（反轉、雜訊）是否算控制效果、Lv3 進化是否受上限？ | 本包只定義「控制效果＝FOG／LOCK／FAKE」並把清單放進 `CONFIG.controlFx`；新卡歸類由 W10a 裁決，建議**都算控制、受上限** |
| Q-F14 | 校正門檻與方式？ | 沿用 Q-E12：**full、`--player-cards none`** 對 §14 判 ±3；可調 `skill`／`castChance`／`harmChance`，維持難度單調；smart 表只列 |
| Q-F15 | W6e1 遺留：balance §14 寫回 0.45 的方式？ | 在 §14 表的 normal 列改為「0.45（W6e1 Q9，模擬估計）」並加一節「W6e1／W6e2 引擎 sim 對照」，舊數字保留並標「W6d 前模型」 |
| Q-F16 | 規則提交（步驟 3–6）期間 golden 失敗的中間提交可推？ | **可以**（同 Q-E8），提交訊息標註；PR 合併時全綠 |

## PM 裁決（2026-10-21）
製作人同意 Q-F1～Q-F16 全部照建議。依 §8 提交順序施工；校正依 Q-F14。
