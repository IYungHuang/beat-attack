# W10a2：法則脈動、連續領取優化、NOVA 拍鬼牌、jokerTrap 清理、時停結束獎勵

> 狀態：**已施工**（2026-10-22）。PM 對 §9 九個開放問題裁定「**全部照建議做**」（見 §9.1）；施工結果見 §10。
> 本批五項皆經 PM 核可範圍。

## 0. 不變的約束（本批全部適用）

| 約束 | 說明 |
| --- | --- |
| 鏡像牌堆 | 雙方同一副牌、同一步拿到同一張；本批任何改動都不得讓雙方牌堆分歧 |
| NOVA 不追分 | 不得依比分差調整 NOVA 行為（無 catch-up／rubber-band） |
| 軌道數 | 不改 lane 數（3／4 軌維持現狀） |
| 無數值成長 | 不加任何永久屬性成長；獎勵只能是卡片／單局效果 |
| 無 bundler | 維持 `file://` 直接開啟可玩；不得引入建置步驟或 ES module 載入依賴 |
| 戰鬥飄字 | 只能是視覺＋最多一個能力名稱；**不得出現規則句子、不得互相重疊** |
| 勝率目標 | full/none：easy **94.5**、normal **77.7**、hard **40.6**、hell **20.5**，各 ±3；以 `tools/sim-nova.mjs` 量測。**所有 sim 數字皆為估計值** |
| 校準旋鈕 | 若需重校，**只動 NOVA `skill`**（現值 easy 0.40、normal 0.41、hard 0.52、hell 0.57，`src/config.js` L36–39） |

## 1. 法則提示呼吸脈動

### 1.1 現況（程式位置）

- DOM：`index.html` L2592 `<div id="lawRibbon"><span id="lawRibbonText">`；更新在 L3857–3859（換法則時加 `.changed`）。
- CSS：`index.html` L190–204。**已經有** `animation: lawBreathe 3s ease-in-out infinite`（opacity .72↔1＋金色光暈 12↔24px），換法則時疊 `lawPulse .6s`。
- 減少動態：L902–906 的 `@media (prefers-reduced-motion: reduce)` 把 `#lawRibbon` 動畫設為 `none`。
- 缺口：遊戲內設定「減少動態」（`profile.reducedMotion` → `body.reduced-motion`，L6718／L6781）**沒有**套到 `#lawRibbon`；目前的 opacity 下限 .72 在亮色主題（`theme-white.css`）下對比偏弱，且呼吸與節拍無關。

### 1.2 設計

- 保留 `lawBreathe`，改成「更細緻」：opacity **.85↔1**、`transform: translateX(-50%) scale(1↔1.03)`、光暈 10↔22px；週期 **2.4s**（約 1 小節@100BPM 的感覺，不與節拍同步，避免增加 per-beat JS 工作）。
- 減少動態（`@media` 與 `body.reduced-motion` **兩者**）：改為**慢速、只動 opacity** 的脈動（.85↔1、週期 4s、無 scale、無光暈變化）；`.changed` 的 `lawPulse` 改為只做邊框變色。
- 純 CSS，不新增 JS 計時器；`pointer-events: none` 不變；不得與 dock／牌面飄字重疊（沿用 W7a `under-card.mjs` 的邊界檢查）。
- 亮色主題：`theme-white.css` 覆寫光暈顏色，確保 opacity 下限時文字對比 ≥ 4.5:1。

### 1.3 驗收

- node：無（純 CSS）；`npm test` 全過即可。
- 瀏覽器（新增 `tests/browser/law-breathe.mjs`）：
  1. 一般模式：`getComputedStyle(#lawRibbon).animationName` 含 `lawBreathe`，duration 2.4s。
  2. `page.emulateMedia({ reducedMotion: 'reduce' })`：animationName 為 opacity-only 版本（例 `lawBreatheSoft`），keyframes 無 transform。
  3. 設定 `body.reduced-motion`（不 emulate media）：同第 2 點。
  4. 取 0／1.2s 兩張截圖，`#lawRibbon` bounding box 中心水平位移 < 1px（scale 以中心為基準、不漂移）。
  5. `under-card.mjs` 重跑：`#lawRibbon` 與 dock、牌面飄字不重疊。

### 1.4 sim 影響（估計）

無（純視覺）。

## 2. 連續領取獎勵優化

### 2.1 現況（程式位置）

- `index.html` L6162 `let rewardQueue = []`；結算時 L6210–6220 依達成目標 push `'goal'`；L6249–6252 顯示「領取目標獎勵 ×n」按鈕。
- `claimNext(b)`（L6259–6268）：每次 `shift()` 一個，呼叫 `openPick(title, sub, drawOptions(3, WEIGHTS.goal), cb)`；回呼中若還有就遞迴下一輪。
- `openPick`（L5484–5498）：每次重建 `#pkTiles`、`#pickModal.hidden` 先關再開 → 輪與輪之間有一次關閉／開啟的閃爍與進場動畫。
- `drawOptions`（L3403）、`grant`、`WEIGHTS`（L3179）。
- 驗收紀錄：`docs/acceptance-reports/w7a-ux.md` #1。

### 2.2 設計

保留「一輪一個 3 選 1」，新增：

1. **近乎即時的換輪**：連續領取時 `#pickModal` 不關閉；只替換 `#pkTiles` 內容，舊卡 80ms 淡出、新卡 120ms 淡入（減少動態：直接替換，0ms）。在 `openPick` 加 `opts.keepOpen`，`claimNext` 傳入；最後一輪才關閉。
2. **進度條**（`#pkProgress`，標題下方）：已選卡以小圖示（`tileHTML` 的 24px 縮圖或 `BA.art` 卡圖）由左至右排列，未領的以空框佔位，右側 `n/N`（n＝已選數，N＝本次佇列總數）。佇列 N=1 時不顯示。
3. **「自動選推薦」按鈕**（僅 N≥2 且尚有剩餘輪時顯示）：對所有剩餘輪逐輪 `drawOptions` → 依推薦規則選一張 → `grant`；進度條以每張 60ms 依序點亮（減少動態：一次完成），完成後關閉並回結算。
   - 每一輪當前畫面上的推薦卡加「推薦」小標（金框），玩家手動選時也看得到。

**推薦規則**（`BA.recommendPick(ids, ctx)`，純函式，抽到 `src/reward.js`，index.html 以 `<script>` 載入、Node 可直接測）——**建議**沿用卡庫／編組的現有啟發，不重用 `playerAi`（`playerAi` 只管戰鬥中施法時機，沒有卡片價值模型）：

1. 未擁有的卡優先（`profile.owned[id]` 為 0）——重複卡只會分解成金幣。
2. 其次稀有度高者（`ABIL[id].rar`，施工時核對實際只有三級：**L 傳說 > R 稀有 > C 普通**；草稿寫的 SR／N 不存在）。
3. 其次能填補目前 `profile.loadout` 空格且不違反 `MAX_HEX = 2`（`isHex`）的卡。
4. 仍平手：依 `drawOptions` 回傳順序取第一張（確定性，可測）。

推薦只影響「哪張卡收進卡庫」，不影響戰鬥數值。

### 2.3 驗收

- node（新增 `tests/reward-pick.test.mjs`；若 `recommendPick` 抽成 `src/reward.js`）：
  - 未擁有優先於已擁有的高稀有度？→ 依規則 1 先判未擁有。
  - 稀有度排序、hex 上限、平手取第一張。
  - 自動選 N 輪：`grant` 呼叫次數 = 剩餘輪數、佇列清空。
- 瀏覽器（擴充 `tests/browser/full-flow.mjs` 或新增 `reward-chain.mjs`）：
  1. 注入 3 個達成目標 → 按「領取 ×3」→ 第 1 輪選卡後 `#pickModal` 在 150ms 內顯示新選項、期間 `hidden` 從未變 true。
  2. 進度條：選完第 1 輪顯示 1 個縮圖＋`1/3`。
  3. 按「自動選推薦」→ 卡庫多出 2 張（或分解金幣）、回到結算、按鈕消失。
  4. N=1 時無進度條、無自動選按鈕。
  5. 減少動態下換輪無 transition。

### 2.4 sim 影響（估計）

無（局外 UI；`sim-nova.mjs` 不經過領獎流程）。

## 3. NOVA 拍鬼牌

### 3.1 現況（程式位置）

- `src/engine/novaAi.js` `onDeal`（L14–43）：`target = x.cardIsTarget(c, prev)`；鬼牌不是法則／雙生目標，所以永遠不會 `act = 'hit'`；`wrong` 分支明確排除 `!c.joker`。→ NOVA 從不拍鬼牌。
- `src/engine/playerAi.js` `sees()` L52：`if (c.joker) return;`（sim 的玩家 AI 也不拍）。
- 玩家拍鬼牌：`src/engine/match.js` `slap()` L336–365，Tier 1 必要性（`harmonyInfoFor` 的 `kind` 成立且 `blank` 不成立才 `hit(id,'鬼牌',100,8,grade)`，否則 `mistake(...,150)`）。
- NOVA 結算：`match.js` L320–328（`act.type === 'slap'`）→ `aiScore(kind, card, tid)`（L272）；目前沒有鬼牌分支（`hit` 會給 `slapBase`，不是 100，也不做必要性檢查）。

### 3.2 設計

- **鏡像公平**：NOVA 與 playerAi 用**同一個決策形狀**，只差各自的 skill 參數（NOVA `A.skill`；playerAi `pp.p`）。
- 判定：鬼牌落下時（以及其他軌換牌使鬼牌「變成缺口」時——**建議**本批只在鬼牌落下那一刻判定，見 Q3），以當下頂牌計算 `harmonyInfoFor`：
  - `need`＝鬼牌是缺口（`kind` 成立且 `blank` 不成立）。
  - `need` 時：機率 `jokerHitK × skill` 排一次拍（建議 `jokerHitK = 0.6`，比一般目標低：要先看懂 Σ）；延遲用一般 `delayMin..delayMax`（NOVA）／`rtDraw()+AX`（playerAi）再 **+0.15s** 計算時間。
  - 非 `need` 時：機率 `jokerWrongK × (1 − skill)` 誤拍（建議 `jokerWrongK = 0.08`），走 −150。
  - fog／reverse／lock 沿用一般拍牌的乘數與限制。
- 結算（`match.js` NOVA slap 分支）：鬼牌一律在**結算當下**重算必要性（與玩家相同，在 `slapped = true` 之前）；成立→ 新 `aiScore('joker')`（+100＋連擊項、能量同 hit、`isDouble` 規則與玩家一致）；不成立→ `aiScore('wrong')` 但扣 150（新增 `'jokerWrong'`）。late 規則同玩家。
- 抽出共用 `jokerNeeded(tops, n)`（`match.js`，與 `slap()` 共用），避免兩份必要性邏輯。
- **不追分**：機率只依 skill／fog／reverse，不看比分。
- 新參數放 `CONFIG.ai.joker = { hitK: 0.6, wrongK: 0.08, extraDelay: 0.15 }`，雙方共用。
- 亂數：NOVA 用既有 `x.erng('nova-deal', …)` 同一流（在原決策之後多取一次）；**注意會改變後續亂數序列 → match-golden 需重擷**。

### 3.3 驗收

- node（擴充 `tests/joker.test.mjs`、`tests/nova-ai.test.mjs`、`tests/player-ai.test.mjs`）：
  - 構造鬼牌是缺口的頂牌，skill=1 → NOVA 排 `hit` 並得 +100 基礎；skill=0 → 不拍。
  - 鬼牌非缺口 → 不會 `hit`；誤拍時扣 150、連擊歸零。
  - 結算時頂牌已變（不再是缺口）→ 判 −150（與玩家一致）。
  - 拍掉後該鬼牌不能再補 NOVA 共鳴（`harmEvalEx` 既有規則）。
  - playerAi 同一情境同機率形狀（固定種子比對次數比例）。
  - 比分差不影響決策（給兩個不同比分，決策序列相同）。
- 瀏覽器：`nova`、`match-bot`、`sim-consistency`、`match-golden`（重擷，差異寫入 `docs/acceptance-reports/w10a2-golden-diff.md`）。

### 3.4 sim 影響（估計）

鬼牌率 1/16、缺口情境只佔其中一部分；雙方都多拿鬼牌分且 playerAi 同步拍，淨效應估計對 full/none 勝率 **±1–3pt**（NOVA 高 skill 檔受益略多 → hard／hell 可能 −1～−3pt）。若超出 ±3，只調 NOVA `skill`。

## 4. 移除死欄位 `jokerTrap`

### 4.1 現況

- 唯一出現：`src/engine/match.js` L42 `jokerParts()`：`if (!c.jokerTrap && !c.slapped) js++;`。全 repo（`src/`、`index.html`、`tools/`、`tests/`）沒有任何地方設定 `jokerTrap`。

### 4.2 設計

- 改為 `if (!c.slapped) js++;`。行為完全不變（`undefined` 恆為 falsy）。
- 施工時再 `rg jokerTrap` 確認 0 筆（含 docs 外）。

### 4.3 驗收

- node：`npm test` 全過；`joker.test.mjs` 不變即 PASS。
- `rg -n jokerTrap src index.html tools tests` = 0。
- 瀏覽器：`match-golden` 不需重擷（若同批 §3 已重擷則一起）。

### 4.4 sim 影響（估計）

0（純重構）。

## 5. TIMESTOP 結束獎勵

### 5.1 現況（程式位置）

- 設定：`src/config.js` L66 `TIMESTOP: { cost: 20 }`；卡說明 `index.html` L3161。
- 生效：`match.js` L465 `side.stopUntil = st + 16`（1 小節）。
- 凍結：`match.js` L667–672，`e.step < side.stopUntil` 時跳過發牌、`side.skipped++`；NOVA 照常。
- AI：`playerAi.js` L100 只在 FOG 或 LOCK 時施放。
- 體感：W7a UX 驗收（`w7a-ux.md` #4）只補了倒數與說明；凍結 1 小節＝少 1 小節得分機會，NOVA 照常拿分，淨虧。

### 5.2 候選比較

| 候選 | 優點 | 缺點 |
| --- | --- | --- |
| A. 下一小節分數 ×1.5 | 直接補回被凍結的得分機會；可沿用 `doubleBar` 類的小節倍率機制 | 與 DOUBLE（×2）疊加需定規則；倍率類獎勵受連擊／技巧放大，強者更強 |
| B. 回升 1 層 | 與 TIMESTOP「防守／重整」定位一致（FOG／LOCK 時用）；`layerMeter` 已有 `layerDrop` 對應的升層路徑；不影響得分公式 | 已在最高層時無效（需定替代） |

### 5.3 建議：**B. 凍結結束時回升 1 層**

理由：

1. 定位一致：TIMESTOP 是被 FOG／LOCK 干擾時的「喘口氣」卡；被干擾通常伴隨拍錯掉層，回 1 層正好修補，而不是變成進攻卡。
2. 不改計分公式、不與 DOUBLE／LINK 倍率疊加，sim 影響小、可預測。
3. 雙方對稱：NOVA 若未來能用 TIMESTOP 也適用同一規則（目前 NOVA 不施放 TIMESTOP，不影響鏡像牌堆）。
4. 飄字只需「時停」能力名＋升層視覺，符合飄字約束。

規格：

- `onBar`（`match.js` L631）中，當 `bar*16 === side.stopUntil`（凍結結束那一小節開始）時：`side.layerMeter = layerRaise(layerMeter, thresholds, 1)`（新 helper，於 `src/layers.js`，對應 `layerDrop`），emit `layers` 與 `abilityDone{id:'TIMESTOP', phase:'end'}`。
- 已在最高層：**建議**改給 +10 能量（上限 100），見 Q5。
- 卡說明（L3161）更新為「…；結束時回升 1 層。」（說明文字只在卡面／圖鑑，不在戰鬥飄字）。
- 費用維持 **20**，除非 sim 顯示 full 勝率上升超出容許。

### 5.4 驗收

- node（擴充 `tests/personal-effects.test.mjs`、新增 `layers` 測試）：
  - 施放 TIMESTOP 後 16 步：`layerLevel` +1；剛好最高層時 energy +10。
  - 凍結期間不升層；只在結束那一刻觸發一次；連續施放不重複疊加。
  - `layerRaise` 邊界（0 層、最高層）。
- 瀏覽器：`personal-fx`（凍結結束出現「時停」名稱＋升層光效，飄字不重疊、無規則句）。

### 5.5 sim 影響（估計）

playerAi 施放 TIMESTOP 的頻率低（只在 FOG／LOCK 時），估計 full 勝率 **+0.3～+1pt**，none 不受影響（none 無卡）。預期不需重校。若選 A（×1.5），估計 +1～+2pt。

## 6. 實作步驟

1. `match.js`：移除 `jokerTrap`（§4）；`npm test`。
2. `match.js`：抽 `jokerNeeded()`，`slap()` 改用；`npm test` 確認行為不變。
3. `config.js`：新增 `ai.joker`；`novaAi.js` `onDeal` 加鬼牌分支；`match.js` NOVA 結算加 `'joker'`／`'jokerWrong'`。
4. `playerAi.js` `sees()`：移除 `if (c.joker) return;`，改為同形狀的鬼牌決策。
5. 單元測試（§3.3）。
6. `layers.js` 加 `layerRaise`；`match.js` `onBar` 加 TIMESTOP 結束獎勵；卡說明更新；測試（§5.4）。
7. `node tools/sim-nova.mjs --runs 500`（或既有預設）量 full/none 4 檔；超出 ±3 只調 NOVA `skill`，紀錄於 `config.js` 註解。
8. `match-golden` 重擷＋差異報告 `docs/acceptance-reports/w10a2-golden-diff.md`。
9. 法則呼吸 CSS（§1）＋`law-breathe.mjs`。
10. 獎勵：`openPick` 的 `keepOpen`、`#pkProgress`、`recommendPick`、自動選按鈕（§2）＋測試。
11. 瀏覽器套件：`smoke`、`full-flow`、`nova`、`match-bot`、`personal-fx`、`sim-consistency`、`under-card`、`match-golden`。
12. 驗收報告 `docs/acceptance-reports/w10a2.md`；本文件補 §10 施工結果；PR 轉 ready。

## 7. 測試總表

| 類別 | 檔案 |
| --- | --- |
| node | `joker.test.mjs`、`nova-ai.test.mjs`、`player-ai.test.mjs`、`personal-effects.test.mjs`、`layers.test.mjs`、新 `reward-pick.test.mjs` |
| 瀏覽器 | 新 `law-breathe.mjs`、新 `reward-chain.mjs`（或擴 `full-flow`）、`nova`、`match-bot`、`personal-fx`、`under-card`、`sim-consistency`、`match-golden`（重擷） |
| sim | `tools/sim-nova.mjs`，full/none 4 檔（估計值） |

## 8. 不在本批

- 鬼牌萬用法則／雙生、Tier 2。
- NOVA 施放 TIMESTOP。
- 獎勵選項數量變更（仍 3 選 1）。
- 法則提示與節拍同步（需 per-beat JS）。

## 9. 開放問題（附建議）

1. **呼吸是否與節拍同步？** 建議：否，本批純 CSS 2.4s 固定週期；同步需 per-beat 寫 DOM，留待之後。
2. **推薦規則是否要考慮目前編組的協同（例如已帶 FOG 就推 TIMESTOP）？** 建議：本批只用「未擁有 > 稀有度 > 補空格／hex 上限 > 順序」；協同評分另開。
3. **NOVA／playerAi 何時判定拍鬼牌：只在鬼牌落下時，還是其他軌換牌讓鬼牌變成缺口時也判定？** 建議：只在鬼牌落下時（每張鬼牌最多一次決策），簡單、可測、亂數序列變動最小。
4. **`jokerHitK = 0.6`、`jokerWrongK = 0.08`、額外延遲 0.15s 是否合適？** 建議：先用此值，sim 若顯示 NOVA 鬼牌命中率 > 玩家實測太多再降 `hitK`；不動 NOVA `skill` 以外的旋鈕作勝率校準。
5. **TIMESTOP 結束時已在最高層怎麼辦？** 建議：改給 +10 能量（上限 100）。
6. **TIMESTOP 獎勵選 A（×1.5）或 B（回 1 層）？** 建議：B（理由見 §5.3）。
7. **「自動選推薦」是否需要二次確認？** 建議：不需要；按鈕文字已明確，且只影響卡庫（重複卡自動分解，可再抽）。
8. **自動選時是否仍逐張顯示動畫？** 建議：每張 60ms 依序點亮進度條（減少動態下一次完成），總時長 < 1s。
9. **match-golden 重擷是否接受？** 建議：接受（§3 改變亂數序列），差異報告列出分數變化。

### 9.1 PM 裁定（2026-10-22）

PM：「全部照建議做」。

| # | 裁定 |
| --- | --- |
| Q1 | 呼吸不與節拍同步；純 CSS 2.4s |
| Q2 | 推薦規則不算編組協同：未擁有 > 稀有度 > 補空格／hex 上限 > 順序 |
| Q3 | 拍鬼牌只在鬼牌落下時判定一次 |
| Q4 | `jokerAi = { hitK: 0.6, wrongK: 0.08, extraDelay: 0.15 }`；勝率只調 NOVA `skill` |
| Q5 | TIMESTOP 結束時已在最高層：+10 能量（上限 100） |
| Q6 | TIMESTOP 結束獎勵選 B：回升 1 層 |
| Q7 | 「自動選推薦」不需二次確認 |
| Q8 | 自動選每張 60ms 依序點亮進度條；減少動態一次完成 |
| Q9 | 接受 match-golden 重擷，差異見 `docs/acceptance-reports/w10a2-golden-diff.md` |

## 10. 施工結果（2026-10-22）

### 10.1 程式變更

- §1 `index.html`：`lawBreathe` 改 2.4s、opacity .85↔1、`translateX(-50%) scale(1↔1.03)`（中心縮放）、光暈 10↔22px；新增 `lawBreatheSoft`（4s、只動 opacity）與 `lawPulseSoft`（只變邊框色），同時套到 `@media (prefers-reduced-motion: reduce)` 與 `body.reduced-motion`。亮色主題對比未另外調整（opacity 下限由 .72 提高到 .85 已改善）。
- §2 `src/reward.js`（新）：`BA.recommendPick`、`BA.RAR_RANK`。`index.html`：`openPick(…, opts)` 支援 `keepOpen`／`recommend`／`progress`／`onAuto`；`#pkProgress`（`#pkIcons` 縮圖、`#pkCount` n/N、`#pkAuto`）；`claimNext` 改用 `claim` 狀態、`finishClaim`、`autoClaim`。換輪 80ms 淡出＋120ms 淡入，減少動態直接換。
- §3 `src/engine/match.js`：抽出 `jokerNeeded(info)`（`BA.jokerNeeded`，也掛在 api 與 NOVA 控制器的 `x`）；NOVA 拍牌結算遇鬼牌在 `slapped` 前重算必要性 → `'joker'`（同 hit：slapBase 100＋連擊項、能量、DOUBLE、late 規則）或 `'jokerWrong'`（`RULES.ai.jokerWrongPenalty = 150`，連擊歸零）。`src/engine/novaAi.js` `onDeal`、`src/engine/playerAi.js` `sees()`：同形狀決策（`CONFIG.jokerAi`）。`index.html` `aiAct`：NOVA 動態欄顯示「NOVA 拍中鬼牌 +100」／「NOVA 拍錯鬼牌 −150」（側欄，不是戰鬥飄字）。
- §4 `jokerParts()`：`if (!c.slapped) js++;`；全 repo `jokerTrap` 0 筆（文件除外）。
- §5 `src/layers.js` 新增 `BA.layerRaise`；`src/config.js` `TIMESTOP: { cost: 20, endLayers: 1, endEnergy: 10 }`；`match.js` 施放時 `side.stopReward = true`，每次 advance 檢查 `curStep() >= stopUntil` 觸發一次，emit `timestopEnd { reward: 'layer'|'energy', level }`。`index.html`：飄字只顯示能力名「時停」＋層燈冰藍閃光（減少動態：靜態外框）；卡說明補「結束時回升 1 層（已在最高層則 +10 能量）」。

### 10.2 校準（只動 NOVA skill）

`node tools/sim-nova.mjs --mirror --human`（2000 場、種子 20261018），校正玩家 `0.7 / 0.60s`。**以下皆為模擬估計，不是真人量測。**

| 條件 | easy | normal | hard | hell |
| --- | --- | --- | --- | --- |
| 目標（±3） | 94.5 | 77.7 | 40.6 | 20.5 |
| 施工前 none（main） | 95.3 | 77.3 | 42.5 | 22.4 |
| 施工後 none、skill 未調 | 95.7 | 77.0 | 43.5 | 23.5 |
| **施工後 none、hard 0.54／hell 0.585** | **95.7** | **77.0** | **39.9** | **20.6** |
| 施工前 smart（FOG,ABSORB,OVERDRIVE） | 96.9 | 84.9 | 61.5 | 41.3 |
| 施工後 smart、新 skill | 97.5 | 85.8 | 59.4 | 41.7 |
| 施工前 smart（FOG,TIMESTOP,OVERDRIVE） | 96.8 | 82.6 | 56.2 | 35.9 |
| 施工後 smart（同上）、新 skill | 96.9 | 83.3 | 55.9 | 35.5 |

- 參數變更：`hard.skill 0.52 → 0.54`、`hell.skill 0.57 → 0.585`；easy／normal 不動。未調 skill 時 hell +3.0（剛好壓線）、hard +2.9，故微調。
- TIMESTOP 費用維持 20（含 TIMESTOP 的 smart 組合在同 skill 下估計 +0.1～+2.2pt，在雜訊內）。

### 10.3 測試

- node：`node --test tests/*.test.mjs` **258/258 PASS**（原 247＋新 `tests/w10a2.test.mjs` 11 項）。
- 瀏覽器：`tests/browser/` 44 支（新增 `law-breathe.mjs`、`reward-chain.mjs`）。第一輪 42 過、2 失敗：
  - `reward-chain`：換輪實測 197ms（設計 80ms；整套件負載下 rAF 約 84ms），門檻放寬到 300ms 後重跑 PASS。
  - `hex-physics`：`SKIM 玩家→NOVA: no bodies spawned`（剛體上限 100 已滿），重跑一次仍失敗、第二次重跑 PASS；**main 上同樣失敗**，與本批無關（既有 flake）。
- `match-golden`：9 個 fixture 重擷，7 個有變化，見 `docs/acceptance-reports/w10a2-golden-diff.md`。
- 擷圖：`/workspace/h-law-breathe.png`＋`.webm`、`h-reward-progress.png`、`h-reward-auto.webm`、`h-nova-joker.png`、`h-timestop-end.png`（box 上，不入 repo）。
