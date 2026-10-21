# W10a 施工指引：新卡第一批（淨化、反轉、誘餌、竊分）＋物理演出

> 基準：`origin/main` @ 68eeb70（W6 系列全部合併，W6f #49）。所有 `檔案:行` 都對照這個提交查證過。
> 分支：`feat/w10a-cards`（`docs/handoff-construction.md:72` 的命名）。
> 範圍：handoff §3 W10a（`:72`）、§4 W10a（`:180`）；`docs/design/card-diversity-and-progression.md` §2、§6-1、§7、§8（PM 審閱）；W6e2 Q-F12（預警卡）、Q-F13（新卡算控制效果）；W6f Q-G9（SWAP／SHIFT 個人化）。
> **本包有意改規則**：新卡規則進引擎；NOVA 卡池變動會改 golden（獨立提交、逐檔差異說明）；sim 重跑並依 §14 校正。
> **不改**：NOVA 不加追趕機制（任何效果不看比分）、雙方同一副鏡像牌堆（新卡只改「看到的樣子／計分」，不改牌堆）、軌數、`charts/*.js`、不引入打包工具（file:// 必須可玩）、**不做數值成長**（W10b）、卡牌升級／進化（W10b）。所有勝率均標「模擬估計」。

## 0. 目標與非目標
**目標**
1. 四張新卡進引擎：**淨化 CLEANSE**（反制）、**誘餌 DECOY**（反制）、**反轉 REVERSE**（干擾、控制）、**竊分 SKIM**（干擾、經濟）。
2. 每張卡的施法預告、控制上限／免疫、ABSORB／MIRROR／DECOY、DOUBLE／TIMESTOP、NOVA 使用規則列成交互表（§2.6），並寫進測試。
3. `hexPhysics.js` 四種新演出（目標以數字 side）。
4. NOVA 卡池加入反轉、竊分（不加防禦卡）；sim 玩家 AI 會用新卡；golden 新增多卡組情境；校正 full／none 對 §14 ±3。
5. **前置：版面效果個人化**（反轉需要每方各自的版面），順帶完成 SWAP／SHIFT 個人化（Q-G9 延後項）——見 Q-H1。
6. 「預警」卡的去留（Q-F12）與「倒數同步」排除（§8-2）在本包定案。

**非目標**：倒數同步（NOVA 不可持有；W10a 不做，見 Q-H11）；雜訊、節拍加速、充能、餘燼（第二批）；卡牌升級／進化、出戰格數、數值成長（W10b）；多人（W8／W9）實作——本包只把「多目標規則」寫成表（§2.7）。

## 1. 現況分析（68eeb70）

### 1.1 卡表與費用
- `src/config.js:63-69`：`abil` 費用（FOG 25、FAKE 30、LOCK 35、STEAL 40、ABSORB 20、MIRROR 30…）、`hex` 標記、`abilPassive`。
- `src/config.js:21`：`controlFx: ['FOG','LOCK','FAKE']`、`controlImmuneSteps: 16`；註解寫明「新卡歸類由 W10a 定」。
- `index.html:3059-3073`：`RARITY`、`ABIL`（名稱／類別／稀有度／說明）；`:3074` `STARTERS`；`:3291`、`:3295` `MAX_HEX = 2`；`:3299` `drawOptions`（稀有度權重）。
- `src/art.js:300`、`:326`：卡面圖依 id 分支（FOG、STEAL…），新卡需新增。

### 1.2 引擎
- `src/engine/match.js:365-394` `useAbility`：非干擾卡立即生效（ABSORB → `shield`、MIRROR → `mirror`）；干擾卡排入下一小節（`castQ`，W6e2）。
- `:403-412`：`blockedAt`／`blocked`／`applyControl`（控制上限＋免疫）；`:413-418` `resist`（退半）。
- `:419-456` `cast(from,to,id,reflected,lane)`：to＝1（NOVA）時**沒有吸收／反射**（`:421` 註解）；to＝0 依序 shield → mirror → 抵抗 → 效果。
- `:142-157` `cardFor`：FAKE 用 `fakeLeft` 改「看到的牌」（`deck.view`，`src/deal.js:243`）——這是「同一副牌、各自看到的樣子」的既有先例，反轉沿用同一層。
- `:462-478` `applyFx`：SWAP 改 `world.tracks[*].slot`、SHIFT 改 `world.shiftUntil`——**全局**，雙方共用；由玩家收牌觸發（handoff `:415`）。
- `:227` `aiScore`：NOVA 計分入口（竊分要掛在這裡與玩家 `hit()`，`:171-190`）。

### 1.3 NOVA
- `src/engine/novaAi.js:88-96` `castBeat`：能量 ≥ 40 且擲中 `castChance`；能量 ≥ 70 時 20% STEAL，否則 FOG／FAKE／LOCK 三選一；被 `x.blocked` 擋就不排。
- `:29-35`：霧化時 NOVA 命中率改為 0.35、陷阱誤踩 0.5；`:59` 共鳴機率 ×0.4。反轉對 NOVA 的效果要比照這裡定義。
- NOVA 沒有防禦卡（無 shield／mirror），本包維持。

### 1.4 sim／測試
- `src/engine/playerAi.js:86-104` smart 出卡規則（ABSORB／MIRROR 在 `castQueued` 時開）。
- `tests/browser/match-golden.mjs:21-24`：四個多卡組情境（deck-tempo／counter／fake／mix），斷言「每張卡都用到」（`:56`）。

### 1.5 物理演出
- `src/hexPhysics.js:419-432`：依 id 分派 `fxSteal／fxLock／fxFog／fxFake`、`fxShield`（MIRROR／ABSORB）；`result === 'resisted'` 不生剛體（W6e2）；目標以數字 `to` 判斷。

### 1.6 版面
- `index.html:3512-3520` `applyLayout`：依 `world.tracks[*].slot` 與 `state.layout` 排軌道；`:3408` SHIFT 只做全畫面偏轉提示。

## 2. 設計（每張卡的確切規則）

> 時間單位：步（16 步＝1 小節）。「生效」＝W6e2 的下一小節開頭（玩家距小節頭 <1 拍再延一小節；NOVA 第 4 拍決策）。費用為初值，校正可調（Q-H12）。

### 2.1 淨化 CLEANSE（反制、C、20 能量、非干擾卡、對自己、立即）
- 效果：立刻清除自己身上的 **FOG、LOCK、FAKE（剩餘次數）、REVERSE**；清除後照 W6e2 規則進入 16 步控制免疫（`immuneUntil = 現在 + 16`）。
- 不清除：STEAL／竊分（不是持續狀態）、自己的 TIMESTOP／OVERDRIVE／FORCELINK（正面）、已排隊尚未生效的對手施法（那是誘餌／吸收的工作）。
- 身上沒有任何控制效果時：拒絕、不扣能量（`reason: 'nothing'`，Q-H3）。
- 不是干擾卡：不經施法預告、不能被反射、不受 `MAX_HEX` 限制。
- NOVA：不持有（NOVA 沒有防禦卡）。

### 2.2 誘餌 DECOY（反制、C、15 能量、非干擾卡、立即待命）
- 效果：在自己面前放一個誘餌，**下一次打到你的干擾卡**（任何 hex，含竊分、STEAL）打在誘餌上：效果完全無效、不加能量（ABSORB 會 +15）、不開始控制免疫。待命直到被打中或曲終。
- 與 ABSORB 的差別：便宜 5；**只擋對手施法，不擋自己的拍錯／陷阱**（ABSORB 會被自己的失誤吃掉）；沒有 +15。
- 與 MIRROR／ABSORB 同時待命：建議「反制待命」一次只能一個，已有待命時拒絕、不扣能量（Q-H4）。
- 施法者那一側：被誘餌吃掉的施法算「已施放」（不退能量；與 ABSORB 一致），事件 `cast result: 'decoyed'`。
- NOVA：不持有。

### 2.3 反轉 REVERSE（干擾、R、30 能量、hex、**控制效果**）
- 效果：目標的軌道**顯示順序左右反轉 1 小節**（16 步）。按鍵仍綁軌道（A 鍵仍是 A 軌），但 A 軌畫在原本 D 的位置——要靠軌道標頭字母而不是位置找。牌、判定、牌堆完全不變（只改看到的版面）。
- 控制效果：加入 `controlFx`（Q-F13 建議）；受「同時最多 1 個＋結束後 16 步免疫」約束；淨化可清除。
- 施法預告：照 W6e2，1 拍預告、全部軌道閃（無單一目標軌）。
- 對 NOVA：反轉期間 NOVA 命中率 ×0.75、誤拍（拍到非目標）機率 +0.1（比 FOG 輕：FOG 命中 0.35），共鳴機率 ×0.7（Q-H6）。
- TIMESTOP：目標時停期間反轉仍計時（時停不暫停控制效果，與 FOG 一致）。
- 與個人化 SWAP／SHIFT 疊加：版面＝基礎版面 → 個人 SWAP → 反轉（最後套用），結束後回到個人 SWAP 後的版面。

### 2.4 竊分 SKIM（干擾、R、35 能量、hex、**非控制效果**）
- 原提案「偷走最近 1 小節 10% 分數」實際只有約 15–60 分（full 每小節約 150–600 分），不值 35 能量；改為**持續 1 小節的抽成**：生效後 16 步內，目標每次得分（拍中、共鳴），其中 **30%**（四捨五入）轉給施法者（Q-H7）。
- 抽成以最終得分計（含 Perfect、OVERDRIVE、FLOW、DOUBLE ×2）；不影響目標的連擊、能量、疊層。施法者得到的分數不加連擊、不加能量、不觸發 DOUBLE（只是分數轉移）。
- 不看比分（對稱、不是追趕機制）；不是控制效果（像 STEAL，不受上限／免疫限制，也不開始免疫）；同一目標同時只能有 1 個竊分（重疊時後到者被抵抗、退半）。
- 反制：誘餌／ABSORB 擋下；MIRROR 反射→變成反抽施法者；目標 TIMESTOP 期間不落牌＝抽不到（天然反制）。
- NOVA 持有：`castBeat` 卡池加入（見 §2.5）。

### 2.5 NOVA 卡池（鏡像牌堆不變）
- 能量 ≥ 70 時 20% → 在 STEAL／SKIM 兩者中擲一次（各半）；否則 FOG／FAKE／LOCK／REVERSE 四選一（原三選一）。同一條亂數流 `nova-cast`，抽數改變 → golden 必變（Q-H8）。
- 被 `x.blocked` 擋的照舊不排（反轉算控制；竊分不算控制，但目標已有竊分時視為擋）。
- 不加防禦卡、不看比分、`castChance` 不變（校正時才可能動）。

### 2.6 交互表
| 情況 | FOG／FAKE／LOCK | 反轉 | STEAL | 竊分 |
| --- | --- | --- | --- | --- |
| 控制效果（上限＋16 步免疫） | 是 | **是** | 否 | **否**（同目標同時 1 個） |
| 施法預告 1 拍、量化到小節頭 | 是 | 是（全軌閃） | 是 | 是（全軌閃） |
| 目標 ABSORB 待命 | 擋下 +15 | 擋下 +15 | 擋下 +15 | 擋下 +15 |
| 目標 DECOY 待命 | 吃掉、無效 | 吃掉 | 吃掉 | 吃掉 |
| 目標 MIRROR 待命 | 反射給施法者（受上限） | 反射（受上限） | 反射 | 反射（反抽施法者） |
| 被淨化 | 清除（STEAL 無狀態可清） | 清除 | — | 不清除（建議，Q-H5） |
| 目標 TIMESTOP 中 | 照常計時 | 照常計時 | 照常 | 不落牌＝抽不到 |
| 目標 DOUBLE ×2 | — | — | — | 抽成以 ×2 後的分數計 |
| 抵抗（生效時已受控／免疫） | 退半 | 退半 | — | 已有竊分時退半 |
| NOVA 持有 | 是 | 是 | 是 | 是 |

> 防禦優先序：MIRROR → DECOY → ABSORB（但建議一次只能一個待命，Q-H4，則不會同時存在）。

### 2.7 多目標規則（W8／W9 預定，本包只定案不實作）
- 干擾卡（含反轉、竊分）一律單一目標；2 人以上時目標＝施放時選定（預設：「最近一次對你施法者」，沒有則以 erng 隨機；不看比分，避免變成追趕機制）——留給 W8 指引裁決（Q-H10）。
- 誘餌只攔「打到自己」的下一次施法；MIRROR 反射回原施法者；竊分轉給施法者本人（不平分）。
- 控制上限與免疫按目標各自計算。

### 2.8 「預警」卡（Q-F12）
- W6e2 起所有人都有 1 拍預告＋LOCK 目標軌，W6e2 UI 已閃目標軌。改成「2 拍＋目標軌」只多 1 拍，效果不明確。依 Q-F12「效果不明確就刪」：**建議刪除**（不進卡池），保留設計紀錄（Q-H2）。

### 2.9 版面效果個人化（前置，含 SWAP／SHIFT）
- `world.tracks[*].slot` 與 `world.shiftUntil` 改為每方：`side.slots{A..D}`、`side.shiftUntil／shiftDir`；SWAP／SHIFT 由「收到該牌的那一方」各自生效（鏡像牌堆：雙方在同一步收到同一張牌，所以雙方都會換，但各自計算、TIMESTOP 中跳過的人不換）。
- 反轉＝`side.reverseUntil`，渲染時把個人版面左右翻轉。
- NOVA 沒有畫面，SWAP／SHIFT 對 NOVA 無規則效果（現行也無）；sim 不變。
- 這一步只改「誰的版面」，對玩家單人局行為不變 → golden 應不變（若變，逐檔說明）。

### 2.10 物理演出（`src/hexPhysics.js`，目標以數字 side）
| 卡 | 演出 | 剛體 |
| --- | --- | --- |
| 反轉 | 一面發光鏡面從受害方軌道左緣掃到右緣（kinematic 平板），掃過時各軌標頭碎片以鉸鏈翻 180° 後散落 | 鏡面 1＋碎片 ≤ 24 |
| 竊分 | 生效期間受害方每次得分，從分數處噴出 1 枚「分數籌碼」（八面體）拋物線飛到施法方分數處被吸入；同時最多 12 枚 | 籌碼 ≤ 12（加入 100 體上限） |
| 誘餌 | 施放時在自己面前立起一張空心半透明假卡（fixed 剛體）；被施法擊中時碎成 3×3 塊落地（顏色與 ABSORB 區分：灰綠） | 9 |
| 淨化 | 以自己牌軌中心為圓心放射衝量，把身上狀態的殘片（霧碎片、鎖鏈環、偽卡塊）吹散出畫面；沒有殘片時噴一圈光粒 | ≤ 20 |
- 被抵抗（`resisted`）照舊不生剛體；`decoyed` 只播誘餌碎裂。
- 降低動態（REDUCED）／Rapier 載入失敗：沿用現行停用與 fallback。

### 2.11 UI
- `ABIL` 四張新卡的名稱、類別、稀有度、說明（含「下一小節開頭生效」「控制類」字樣）；`src/art.js` 卡面。
- 反轉：受害方軌道標頭字母放大並閃，提示「看字母」；HUD 標籤「反轉中」。竊分：標籤「被抽成 30%」＋分數旁橘色「−n」飄字、施法方「+n」。誘餌：標籤「誘餌待命」。淨化：被拒絕時「沒有可清除的狀態（未扣能量）」。
- NOVA 面板：反轉中、被抽成中標籤。

## 3. 舊 → 新對照表
| 項目 | 舊 | 新 |
| --- | --- | --- |
| 卡數 | 12（C7 R4 L1） | 16（C9 R6 L1） |
| `controlFx` | FOG／LOCK／FAKE | ＋REVERSE |
| NOVA 卡池 | FOG／FAKE／LOCK ＋ STEAL | ＋REVERSE ＋ SKIM |
| 防禦待命 | ABSORB、MIRROR 可同時 | 一次一個（Q-H4）＋DECOY |
| SWAP／SHIFT | 全局 | 每方各自 |
| 預警卡 | 提案中 | 刪除（Q-H2） |

## 4. 確定性
- 新卡效果只依步數與 `erng`；反轉只改顯示（引擎狀態 `reverseUntil`），竊分轉移在 `hit()`／`aiScore()` 內同步計算，不引入新亂數流（NOVA 卡池擲骰沿用 `nova-cast`）。

## 5. 黃金向量與測試影響
- 步驟 2（版面個人化）：應不變；若變則逐檔說明。
- 步驟 7（NOVA 卡池）：所有 NOVA 會施法的 fixture 都會變 → 一次重擷，`docs/acceptance-reports/w10a-golden-diff.md` 逐檔說明。music-golden 應不變（不變則不重擷）。
- 新增情境：`deck-cleanse`（CLEANSE、DECOY、REVERSE，hell，full）、`deck-skim`（SKIM、MIRROR、OVERDRIVE，hard，overclock）；斷言每張卡都用到、有 `decoyed`、有被反射的竊分。
- 需改：`tests/config.test.mjs`（卡表、controlFx）、`tests/browser/hex-physics.mjs`（新卡雙向案例）、`tests/browser/cast-warning.mjs`（反轉／竊分全軌閃）。
- 新增：`tests/new-cards.test.mjs`（Node：§2.6 交互表逐格）、`tests/layout-personal.test.mjs`、`tests/browser/new-cards.mjs`（UI 標籤、反轉版面、竊分飄字、截圖 `/workspace/w10a-*.png`）。

## 6. sim 與校正
- 規則：**full、`--player-cards none`** 對 §14（94.5／77.7／40.6／20.5）判 ±3（沿用 Q-F14）；可調 `skill`／`castChance`／`harmChance`，維持難度單調；費用調整只在 smart 表明顯失衡時（Q-H12）。
- 另列 smart 表（6 曲 × 4 級，前後對照）與新卡組（`--loadout CLEANSE,DECOY,OVERDRIVE`、`REVERSE,SKIM,ABSORB`）勝率，全部標「模擬估計」。
- `playerAi` smart 規則：淨化＝自己受控時；誘餌＝`castQueued`（side 1）且無待命；反轉／竊分＝同其他 hex（干擾段）。

## 7. 測試計畫
- `node --test` 全綠；瀏覽器：match-golden、music-golden、deal、nova、gaps、judge、layers、linkhold、feedback、hex-physics（file:// ＋ fallback）、sim-consistency、smoke、full-flow、personal-fx、white-transitions、cast-warning、tick-raf、latency，加新增的 new-cards。

## 8. 建議提交順序
1. 指引＋PM 裁決。
2. 版面個人化（SWAP／SHIFT 每方、`reverseUntil` 欄位先空著）—— golden 預期不變。
3. 卡表：config／ABIL／art／drawOptions（新卡尚無效果，不進 NOVA 卡池）—— golden 不變。
4. 淨化＋誘餌（含一次一個待命）＋ Node 測試 —— 玩家側；既有 fixture 若用 ABSORB＋MIRROR 同時待命會變（標註）。
5. 反轉（控制、版面、NOVA 效果）。
6. 竊分（`hit`／`aiScore` 抽成、同目標 1 個）。
7. NOVA 卡池＋playerAi smart（golden 預期失敗，標註）。
8. 物理演出四種＋hex-physics 測試。
9. UI 文字／標籤／飄字＋new-cards 瀏覽器測試＋截圖。
10. golden 重擷（獨立提交＋差異說明）。
11. sim 校正（必要時再重擷）。
12. 文件：card-diversity（標記已實作／刪除預警／倒數同步排除）、balance §14 對照、feedback-matrix（新事件：decoyed、skim）、acceptance-tests、handoff、README。

## 9. 驗收手冊新增（製作人試玩）
| # | 操作 | 預期 |
| --- | --- | --- |
| 1 | 被霧化／鎖軌時用淨化 | 立刻解除，出現「控制免疫」；沒狀態時按下被拒絕且不扣能量 |
| 2 | 看到 NOVA 預告時開誘餌 | 施法打在假卡上碎掉、無效果；誘餌不會被自己拍錯吃掉 |
| 3 | 對 NOVA 用反轉；被 NOVA 反轉 | NOVA 失誤變多；自己的軌道左右顛倒 1 小節，按鍵仍跟字母 |
| 4 | 被反轉時再被霧化 | 霧化在預告時就被擋（控制上限） |
| 5 | 對 NOVA 用竊分 | 1 小節內 NOVA 每次得分噴出籌碼飛到你分數，+n 飄字 |
| 6 | 被竊分時開時停 | 抽不到（不落牌） |
| 7 | MIRROR 反射竊分 | 變成你抽 NOVA |
| 8 | 整體 | 四張卡是否各有用途；反轉是否太難讀；竊分 30% 是否值 35 能量；normal 手感 |

## 10. 風險
- 反轉對手機（直式小畫面）可讀性差；需要標頭字母大且清楚。
- 竊分讓雙方分數同時變動，比 STEAL 更直接影響勝負，hard／hell 勝率可能偏移，需校正 NOVA。
- 「反制待命一次一個」改變既有 ABSORB＋MIRROR 疊用（smart AI 本來就不疊，影響小）。
- 版面個人化動到 `applyLayout`，W6e1 的 TIMESTOP 冰晶殘影、×2 徽章位置需回歸測試。
- 物理體上限 100：竊分籌碼要限量。

## 11. 待裁決事項
| # | 問題 | 建議 |
| --- | --- | --- |
| Q-H1 | SWAP／SHIFT 個人化（Q-G9）在哪做？ | **在 W10a 步驟 2 做**（反轉需要每方版面，基礎建設相同）；獨立提交，golden 預期不變 |
| Q-H2 | 「預警」卡？ | **刪除**（W6e2 已給所有人 1 拍預告＋目標軌，2 拍版效果不明確；依 Q-F12）；保留設計紀錄 |
| Q-H3 | 淨化在沒有負面狀態時？ | **拒絕、不扣能量**（不做預先免疫，避免變成萬用盾） |
| Q-H4 | ABSORB／MIRROR／DECOY 可同時待命嗎？ | **一次一個**，已有待命時拒絕、不扣能量（避免疊盾、規則好懂） |
| Q-H5 | 淨化能清竊分嗎？ | **不能**（竊分不是控制效果；反制是誘餌／吸收／時停） |
| Q-H6 | 反轉對 NOVA 的效果數值？ | **命中 ×0.75、誤拍 +0.1、共鳴 ×0.7**（比 FOG 輕；校正時可調） |
| Q-H7 | 竊分規則改為「1 小節內抽成 30%」？ | **同意改**（原「最近 1 小節 10%」只值 15–60 分）；比例校正時可在 20–40% 調 |
| Q-H8 | NOVA 卡池加入反轉、竊分？ | **加入**（玩家需要在試玩中被這兩張卡打到；只加干擾卡，不加防禦卡；不看比分） |
| Q-H9 | 新卡稀有度與費用？ | **淨化 C 20、誘餌 C 15、反轉 R 30、竊分 R 35**；傳說仍只有 STEAL（§2 原則 2：傳說 2–3 張留給第二批） |
| Q-H10 | 多目標（2 人以上）的目標選擇？ | **本包只寫表，W8 指引裁決**；預設「最近一次對你施法者，否則隨機」 |
| Q-H11 | 倒數同步？ | **不做**（違反 NOVA 無追趕原則；替代的「雙方下一小節 ×1.5」留第二批再議） |
| Q-H12 | 校正時能不能動新卡費用？ | **可以，但先動 NOVA 參數**；full／none ±3 之內不動費用，smart 新卡組勝率偏離 smart 基準 ±5 以上才調費用 |
| Q-H13 | 規則提交期間 golden 失敗的中間提交可推？ | **可以**（同 Q-F16），提交訊息標註；合併時全綠 |
| Q-H14 | 新卡是否進教學？ | **不進**（教學 2 維持；新卡說明靠卡面文字與首次使用提示 `fxTip` 風格的一次性浮字） |
| Q-H15 | 新卡在起始卡（STARTERS）與商店的出現？ | **起始卡不變**；商店／掉落照稀有度權重自然出現；新存檔不送新卡 |

## PM 裁決（2026-10-21）
製作人同意 Q-H1～Q-H15 全部照建議。依 §8 提交順序施工；步驟 2 golden 必須逐位元不變；校正依 Q-H12（先動 NOVA 參數）。
