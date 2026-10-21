# W6e1 施工指引：個人化效果（OVERDRIVE／DOUBLE／TIMESTOP／FORCELINK／LINK）

> 基準：`origin/main` @ ab9f293（W6d #45 已合併）。所有 `檔案:行` 都對照這個提交查證過。
> 分支：`rules/w6e1-personal-effects`。範圍：`docs/construction/w6-plan.md:31`、`:113-125`，Q1–Q3（`w6-plan.md:149-151`）、Q9（`:157`），handoff §4（`docs/handoff-construction.md:155`）、D10（`:48`）、D13（`:52`），handoff §6 標 W6e1 的待辦（`:404`：移除 `extraAt` 與 sim 的 DOUBLE 追加）。
> **本包有意改規則**：黃金向量（7 個 match-golden，music-golden 視情況）**要重擷**，在獨立提交、附逐檔差異說明。
> **不改**：`charts/*.js`、軌數、雙方同一副鏡像牌堆、NOVA 不加追趕機制、REST（維持全局）、W6e2 的東西（退層、共鳴寬限、施法量化）、rAF（W6f）、LOCK 狀態形狀（W6e2，Q-C4）。

## 0. 目標與非目標
**目標**（皆為「拿到／施放的那一方」個人生效，不影響對手）
1. **OVERDRIVE**：只剩得分 ×1.5、持續 16 步（D13；`src/config.js:60-63` 目前即 `cost:30, mult:1.5, steps:16`，不改數值）；**不加牌**。狀態改成每方一份（`side.overUntil`）。
2. **DOUBLE（×2 特效牌）**：改計分型。拿到的那一方，**該軌、下一小節**拍中得分 ×2（Q3）；不加牌、不再減半同軌間隔。
3. **TIMESTOP**：凍結**自己**的牌面 1 小節（16 步）。期間自己這邊的落點跳過，**k 前進、算略過**（Q1）：不發牌、不算漏拍；對手照常收牌。
4. **FORCELINK、LINK 特效牌**：只開「施放者／拿到牌的那一方」的連線（共鳴資格），**不觸發全局停牌**（Q2、D10）。全局停牌只由譜面 link 段觸發。
5. **REST**：維持全局（雙方一致），但改成在**排程時**觸發，不依賴玩家有沒有收到那張牌（否則 TIMESTOP 期間玩家沒收牌，REST 就不生效，雙方會不一致）。
6. 刪除 `deck.extraAt`（沒有追加落點了）與排程裡的倍速／超頻追加（sim 已共用 `scheduleRules`，一併消失）。
7. UI：個人時停凍結的視覺、DOUBLE 計分提示、卡片說明與教學文字改寫。
8. 重擷 golden（獨立提交）、重跑 sim、必要時依 Q9 校正 NOVA。

**非目標**：SWAP／SHIFT 個人化（仍是全局版面效果，見 Q-E5）；新卡（W10a）；NOVA 使用 TIMESTOP／OVERDRIVE 等自身增益（NOVA 目前只施干擾）。

## 1. 現況分析（ab9f293）

### 1.1 世界狀態（全局）
| 欄位 | 位置 | 目前用途 | W6e1 |
| --- | --- | --- | --- |
| `world.linkUntil` | `src/engine/match.js:46`、`:111`、`:327`、`:393` | FORCELINK（+32 步）、LINK 牌（到下下小節開頭） | 移到每方 `side.linkUntil`（NOVA 也要一份） |
| `world.holdUntil` | `:46`、`:458`、`:472`、`:492` | 任何連線上升緣都停牌 `linkHoldSteps`（`src/config.js:20`＝4） | 只在**譜面 link 段**上升緣設定 |
| `world.stopUntil` | `:46`、`:326`；`src/engine/schedule.js:26` | TIMESTOP：排程整個跳過（雙方都不落牌） | 改 `side.stopUntil`；排程不再看它 |
| `world.overUntil` | `:46`、`:149`、`:330`；`schedule.js:33` | 得分倍率＋每拍 +4 步追加落點 | 改 `side.overUntil`；只留倍率 |
| `tracks[id].doubleBar` | `:51`、`:400`；`schedule.js:32`、`:40` | 下一小節 +2 步追加、間隔減半 | 改每方 `side.doubleBar[id]`；只用於計分 |
| `tracks[id].restBar` | `:51`、`:403`；`schedule.js:29-30` | 下一小節休止 | **維持全局**，但觸發點改到排程（§2.5） |

### 1.2 特效只在玩家收牌時生效
- `deal()`（`match.js:412-427`）收到牌後在 `:426` 呼叫 `applyFx`（`:381-406`）。NOVA 的 `onDeal`（`src/engine/novaAi.js:14-38`）**不套特效**，但因為效果寫在 world，NOVA 也一起受影響（LINK、DOUBLE 追加、REST）。
- 鏡像牌堆下雙方同一步拿到同一張特效牌，所以改成「拿到的那一方」生效後，NOVA 也要在自己的 `onDeal` 套 LINK／DOUBLE（見 Q-E1）。

### 1.3 追加落點與 `extraAt`
- `schedule.js:31-33`：DOUBLE（+2）、OVERDRIVE（+4）追加；`:38-42` 追加落點的間隔檢查（倍速減半）。
- `cardFor`（`match.js:133-143`）`deck.cardAt(...) || deck.extraAt(...)`。
- `src/deal.js:9`（註解）、`:194`（回傳說明）、`:245-283`（`extraAt`）、`:285`（匯出）。
- `match.js:414-416`：預知牌被追加落點插隊時退回 `fakeLeft`（W6a 待辦補丁）。沒有追加落點後只剩「TIMESTOP 跳過」會讓預知牌步不符，保留這段邏輯。
- index：`index.html:3495` 註解。

### 1.4 連線判定
- `isLinkedAt(st)`（`match.js:109-115`）：`linkUntil` 或譜面 link 段奇數小節。單一份，玩家與 NOVA（`novaAi.js:36`、`:61` 的 `x.isLinked()`）共用。
- 上升緣（`match.js:488-494`）：`linkedVis` 改變時重設 `side.harmonyClaimed`，連線開始就設 `holdUntil`。

### 1.5 UI 與文字（index.html）
| 位置 | 內容 | W6e1 |
| --- | --- | --- |
| `:2992` | LINK 提示「電弧連結所有軌道」 | 改「你的軌道進入連線（只對你）」 |
| `:2994` | DOUBLE「倍速：下一小節落牌加倍（對戰中同軌間隔減半）」 | 改名與說明（Q-E3） |
| `:3001` | FORCELINK「立刻連結所有軌道 2 小節」 | 加「只對你」 |
| `:3002` | TIMESTOP「所有軌道停止落牌 1 小節，音樂照常」 | 改「凍結你的牌面 1 小節：不落新牌、不算漏拍；NOVA 照常」 |
| `:3007` | OVERDRIVE「1 小節內落牌加倍，得分 ×1.5」 | 改「1 小節內得分 ×1.5」 |
| `:3339`、`:3341` | fx 浮字「≈ 電弧連線」、「×2 下一小節倍速」 | 改「×2 下一小節此軌得分加倍」 |
| `:4219-4220` | 狀態標籤讀 `match.world.stopUntil`／`overUntil` | 改讀 `ME()` |
| `:4250` | `camera.frozen` 讀 `match.world.stopUntil` | 改讀 `ME().stopUntil` |
| `:5963` | 教學第 2 段「換位、倍速這類特殊牌」 | 「倍速」改新名 |
| `:353` | `.fx-DOUBLE .badge` 樣式 | 保留 |

`src/hexPhysics.js` 不參考這些卡（只處理干擾卡物理），**不用改**；但 TIMESTOP 期間干擾物理落在凍結的牌面上時仍照常演出（Q-E7）。

### 1.6 測試與工具依賴舊行為
| 檔案 | 位置 | 內容 |
| --- | --- | --- |
| `tests/browser/deal.mjs` | `:89`、`:99` | 斷言 OVERDRIVE 產生計畫外落點 → 改斷言**沒有**計畫外落點 |
| `tests/browser/nova.mjs` | `:173-190`、`:216-218` | 以 world 的 stop／over／doubleBar 測 NOVA 落牌 → 改：玩家 TIMESTOP／OVERDRIVE／DOUBLE 不影響 NOVA 落牌數 |
| `tests/browser/linkhold.mjs` | `:60-72`、`:81-92` | 用 `world.linkUntil` 觸發全局停牌 → 改：個人連線**不**停牌；譜面 link 段仍停牌 |
| `tests/browser/gaps.mjs` | `:23-27` | 自己重算 hold → 改用譜面 link 段 |
| `tests/deal.test.mjs` | `:97-111` | `extraAt` 測試 → 刪除 |
| `tests/engine.test.mjs` | `:69` | `setup(-1, { overUntil })` → `setup(0, …)` |
| `src/engine/playerAi.js` | `:95`、`:97` | smart 策略讀 `W.overUntil`／`W.stopUntil` → 讀 `S.` |
| `tests/browser/match-golden.mjs` | `:21`、`:24` | deck-tempo（TIMESTOP、FORCELINK）、deck-mix（FORCELINK）；`:56` 斷言每張卡都有用到 |

### 1.7 文件
- `docs/design/feedback-matrix.md:30`、`:43`：共鳴停牌描述 → 註明「只由譜面 link 段觸發」。
- `docs/acceptance-tests.md:161`（W4 #4 OVERDRIVE）：保留；新增 W6e1 節。
- README（`:35` 特殊牌徽章說明）、`docs/HANDOFF.md:63`（OVERDRIVE 數值）。

## 2. 設計

### 2.1 每方狀態
`newSide()`（玩家，`match.js` 的 side 建構處）與 NOVA 狀態（`match.js:40` 一帶）各加：
```
linkUntil: 0, linkedVis: false,  // 個人連線（NOVA 同）
stopUntil: 0,                    // 只有玩家會用（NOVA 不施 TIMESTOP），NOVA 也放 0 以便日後對稱
overUntil: 0,
doubleBar: { A:-1, S:-1, D:-1, F:-1 },
```
`world` 移除 `linkUntil`、`stopUntil`、`overUntil`；`world.tracks[id]` 移除 `doubleBar`。`world.holdUntil`、`restBar` 保留。

### 2.2 連線
- `isLinkedAt(st, who)`：`who` 為 0／1（預設 0）。`st < sides[who].linkUntil` 或譜面 link 段。`isChartLinkAt(st)` 拆出來。
- 上升緣：每方各自偵測（`side.linkedVis`），重設自己的 `harmonyClaimed`／NOVA `harmKey`。**只有 `isChartLinkAt` 的上升緣**設 `world.holdUntil`（`world.chartLinkedVis` 另存）。
- NOVA：`novaAi.js:36`、`:61` 改 `x.isLinked(1)`。
- index `isLinked()`、`isLinkedAt()` 維持（玩家）。

### 2.3 TIMESTOP（Q1：前進、算略過）
- `useAbility('TIMESTOP')`：`side.stopUntil = st + 16`。
- `consume` 的 `deal`（`match.js:473-476`）：`e.step < side.stopUntil` 時**不呼叫 `deal()`**，記 `side.skipped++`（新統計）並發 `{type:'skip', side:0, track, step}`；`world.lastDealtStep` 照常更新（落點本身在世界上發生了，maxEmpty 補發不該因個人凍結觸發）。
- 被略過的牌：不 `cardFor`（不消耗 `fakeLeft`）、不套特效、能力卡／資源牌掉落作廢。頂牌不換，凍結期間頂牌**仍可拍**（Q-E2）；凍結結束後第一張新牌換上時，舊頂牌若是未拍的目標照常算漏拍（同現行 `match.js:412`）。
- 預知（FORESIGHT）的 `side.nexts[tid]` 若步被跳過，下一張實發時 `:414-416` 的步不符退回邏輯會處理。
- NOVA 照常收 `rdeal`。

### 2.4 DOUBLE（Q3：該軌、下一小節、×2）
- 拿到牌時 `side.doubleBar[tid] = floor(st/16) + 1`（NOVA 拿到同牌時設自己的，Q-E1）。
- `hit(tr, …)`：`tr` 有值且 `curBar === side.doubleBar[tr]` 時 `pts ×2`。共鳴（`tr` 為 null）不加倍。與 OVERDRIVE、FLOW **相乘**（Q-E4）。
- NOVA 的得分處（`match.js` 的 `input(1,…)` 結算）同樣套 DOUBLE（NOVA 無 OVERDRIVE）。
- 計分時刻以**拍下的那一步**（`curStep(now)`）判定小節，不是牌的排程步。

### 2.5 REST（全局，排程觸發）
- 目前在玩家 `deal()` → `applyFx` 才設 `restBar`。改為 `consume` 收到 `deal` 事件時就看 `deck.cardAt(tid, step).fx === 'REST'` 設 `world.tracks[tid].restBar`（不論玩家是否凍結、是否共鳴停牌）。fx 浮字仍只在玩家真的收到牌時發。
- 共鳴停牌吃掉的落點：現行是玩家沒收到所以 REST 不生效；改後會生效 → golden 差異來源之一（記錄在差異說明）。若想讓 golden 差異最小化，見 Q-E6。

### 2.6 OVERDRIVE
- `side.overUntil = st + cfg.abil.OVERDRIVE.steps`；`mult()` 讀 `side.overUntil`。`schedule.js:33` 刪除。

### 2.7 排程與牌堆
- `schedule.js`：刪 `:26`（stopUntil）、`:31-33` 追加、`:38-42` 的 else 分支（追加落點間隔）。保留計畫落點 `plan.keep` 檢查與 REST／maxEmpty。
- `o.sound(id)` 只對基礎落點呼叫 → music-golden 會不會變取決於 fixture 是否觸發 DOUBLE／OVERDRIVE／TIMESTOP（§5）。
- `deal.js`：刪 `extraAt` 與相關註解；`cardFor` 只用 `cardAt`；`cardAt` 回 null 時（不應發生）丟錯。

### 2.8 UI
- **個人時停**：`camera.frozen` 讀 `ME().stopUntil`；被跳過的落點在軌道上顯示冰晶殘影（`skip` 事件，0.3 s），讓玩家知道「這裡本來有牌、被凍結」；NOVA 面板不受影響。狀態標籤「❄ 時停（只有你）」。
- **DOUBLE 計分提示**：`fx` 事件後該軌標頭顯示「×2」徽章到 `doubleBar` 小節結束；在該小節拍中時浮字顯示「×2」（`feedback` 事件帶 `dbl:true`）。NOVA 拿到 DOUBLE 時 NOVA 面板該軌亮 ×2（小字）。
- **個人連線**：玩家個人連線時電弧照現在畫；NOVA 個人連線只在 NOVA 面板顯示「≈」。全局停牌那一拍的 harmony swell（feedback-matrix `:30`）只在譜面 link 段。
- 卡片說明、浮字、教學文字（§1.5）。

### 2.9 sim
- sim 已共用 `scheduleRules`＋引擎，追加落點自動消失（handoff `:404` 的「sim DOUBLE 追加」即完成）。
- `playerAi.js:95`、`:97` 改讀 `S.overUntil`／`S.stopUntil`。smart 策略的 TIMESTOP 條件（被霧化／鎖住時用）保留。

## 3. 舊 → 新對照表
| 舊 | 新 |
| --- | --- |
| `world.linkUntil` | `sides[i].linkUntil` |
| `world.stopUntil` | `sides[0].stopUntil` |
| `world.overUntil` | `sides[0].overUntil` |
| `world.tracks[id].doubleBar` | `sides[i].doubleBar[id]` |
| `deck.extraAt` | 刪除 |
| `isLinkedAt(st)` | `isLinkedAt(st, who=0)`、`isChartLinkAt(st)` |
| 連線上升緣設 `holdUntil` | 只譜面 link 段上升緣設 |
| REST 在玩家 deal 時觸發 | 排程事件 consume 時觸發 |

## 4. 確定性
- 雙方仍讀同一副牌堆（`cardAt`），沒有新亂數。被跳過的牌不消耗任何亂數流（`cardFor` 不呼叫、`eventRng` 以 (kind, 軌, 步) 為鍵，不受順序影響）。
- NOVA 在 `onDeal` 套 LINK／DOUBLE 不取亂數。
- SWAP／SHIFT 仍由玩家 `applyFx` 觸發（全局版面）；TIMESTOP 期間玩家沒收牌 → SWAP／SHIFT 也不發生。這是 Q-E5 的取捨。

## 5. 黃金向量重擷（獨立提交）
- 先完成規則提交，跑 `tests/browser/match-golden.mjs` 記錄每個 fixture 的差異（第一個不同的 trace 列、最終分數、`runDrops`），寫進 PR 與 `docs/acceptance-reports/w6e1-golden-diff.md`。
- 預期：
  - **全部 7 個都會變**：每局都有 DOUBLE／LINK 特效牌（鏡像牌堆），原本追加落點與全局連線停牌消失。
  - deck-tempo（`match-golden.mjs:21`，TIMESTOP、FORCELINK）：差異最大（凍結只略過玩家、FORCELINK 不停牌）。
  - deck-mix（`:24`，FORCELINK）：FORCELINK 不停牌。
  - full／night／overclock（無增益卡）：只有 DOUBLE／LINK 牌與 REST 觸發點的差異。
  - `:56`「每張卡都有用到」斷言保持。
- music-golden：先跑；若不變就不重擷。若因追加落點的樂器聲消失而改變，同一提交重擷並說明（樂器聲只跟基礎落點）。
- 重擷指令與擷取用的 bot 不改；不要在規則提交裡混入 fixture。

## 6. sim 與校正（Q9）
- 重跑 6 曲（full、night、overclock、shells、tempest、echo）× 4 級，`--mirror --human`，2000 場，種子 20261018，`--player-cards none` 與 `smart` 各一張表。
- 對照：D2／§14（full 94.5／77.7／40.6／20.5）與 W6d 表（handoff §5 W6d：full 93.8／73.9／38.8／19.4 …）。
- **若 full 任一級偏離 §14 目標超過 ±3**：工程師在本包內用 `--set` 調 NOVA `skill`／`castChance`（只動 `BA.CONFIG.nova`，不改規則、不加追趕），校正提交獨立、附前後表；其他 5 曲只列表。**±3 以內**：只列表，PM 決定。
- 預期方向：玩家失去 OVERDRIVE 追加牌（smart 表勝率下降）、TIMESTOP 不再拖慢 NOVA（smart 表下降）；none 表主要受 DOUBLE（追加牌 → 計分）與 LINK 個人化影響，NOVA 也會拿到 LINK／DOUBLE。
- 一致性：`tests/browser/sim-consistency.mjs` 必須仍過。

## 7. 測試計畫
**Node（`node --test tests/*.test.mjs`）**
- `tests/personal-effects.test.mjs`（新）：
  - TIMESTOP：玩家 16 步內 0 張 `deal`、`skip` 數＝該區間計畫落點數；NOVA `aiDeal` 數不變；凍結結束後未拍目標照常漏拍；被略過的 FAKE 不扣 `fakeLeft`。
  - OVERDRIVE：使用前後 `deal` 數相同；16 步內得分 ×1.5、第 17 步恢復。
  - DOUBLE：該軌下一小節拍中 ×2；其他軌、當小節、再下一小節不加倍；與 OVERDRIVE 相乘；NOVA 拿到同牌時 NOVA 該軌加倍。
  - FORCELINK／LINK：施放方 `isLinkedAt(st,0)` 為真、`isLinkedAt(st,1)` 為假（FORCELINK）；`holdUntil` 不變；譜面 link 段仍設 `holdUntil`。LINK 牌雙方都拿到 → 雙方各自連線。
  - REST：玩家 TIMESTOP 期間的 REST 牌仍讓雙方下一小節休止。
- `tests/schedule.test.mjs`：刪追加落點相關期望；deals ＝ 計畫落點（不受 over／double 影響）。
- `tests/deal.test.mjs`：刪 `extraAt` 測試；加「deck 不再匯出 extraAt」。
- `tests/engine.test.mjs:69` 改 side 0。
- `tests/sim-engine.test.mjs`、`tests/player-ai.test.mjs` 照跑。

**瀏覽器**
- 改：deal（`:89-99`）、nova（`:173-218`）、linkhold（`:60-92`）、gaps（`:23-27`）。
- 重擷後：match-golden、music-golden。
- 照跑：judge、layers、feedback、hex-physics（含 file:// 與 fallback）、full-flow、sim-consistency、smoke、manifest、card-art、redline、real-file。songselect 已知不穩。
- 新增 `tests/browser/personal-fx.mjs`：TIMESTOP 時 `camera.frozen`、NOVA 面板仍更新；DOUBLE 徽章出現在正確軌道並在小節結束消失；卡片說明文字已改。

## 8. 建議提交順序（每步遊戲可玩、`node --test` 綠）
1. `docs(construction): W6e1 PM 裁決`
2. `refactor(engine): 每方狀態欄位（linkUntil／stopUntil／overUntil／doubleBar）`：只搬欄位、行為不變（讀寫仍等價），**golden 逐位元相同**。
3. `rules(engine): OVERDRIVE／DOUBLE 不加牌，DOUBLE 改計分型；刪 extraAt`
4. `rules(engine): TIMESTOP 只凍結自己（落點略過、不算漏拍）；REST 改排程觸發`
5. `rules(engine): FORCELINK／LINK 個人連線，全局停牌只由譜面 link 段`；NOVA 套 LINK／DOUBLE
6. `test: 個人化效果 Node 測試；瀏覽器 deal／nova／linkhold／gaps 改期望`
7. `feat(ui): 個人時停視覺、DOUBLE ×2 提示、卡片說明與教學文字`
8. `test(golden): 重擷 match-golden（＋music-golden 若有變）`＋差異說明檔
9. `chore(sim): 重跑 6 曲 × 4 級（none／smart）`；必要時 `balance(nova): 依 Q9 校正`
10. `docs: README／HANDOFF／feedback-matrix／acceptance-tests W6e1 節／handoff §3 §5 §6`

步驟 3–5 之間 golden 會失敗，這是預期；這幾步只要求 Node 測試與其他瀏覽器測試綠，golden 在步驟 8 一次重擷（Q-E8）。

## 9. 驗收手冊新增（`docs/acceptance-tests.md` W6e1 節，製作人試玩）
| # | 操作 | 預期 |
| --- | --- | --- |
| 1 | 對戰中用 TIMESTOP | 自己牌面凍結 1 小節、出現冰晶殘影；NOVA 面板照常換牌、照常得分；結束後不扣連擊 |
| 2 | 用 OVERDRIVE | 落牌密度不變，標籤「超頻 ×1.5」，得分變高 |
| 3 | 拿到 ×2 特效牌 | 該軌標頭亮 ×2，下一小節在該軌拍中的分數翻倍；主觀上是否有感 |
| 4 | 用 FORCELINK | 可以發動共鳴；**不會**停牌一拍；NOVA 不因此獲得共鳴機會 |
| 5 | 譜面副歌連線段 | 仍停牌 1 拍、和弦 swell |
| 6 | 拿到 ≈ 連線牌 | 自己進入連線；NOVA 面板也顯示它拿到連線 |
| 7 | 整體 | FORCELINK 變弱（D10）是否可接受；TIMESTOP 是否還值 20 能量（試玩裁決：只值 20，已下調） |

## 10. 風險
- **全部 golden 重擷**：失去逐位元保護，規則錯誤可能被一起「錄」進去。對策：步驟 2 先做純搬欄位並保持逐位元相同；步驟 3–5 每步寫 Node 單元測試鎖新行為；差異說明逐檔對照。
- **REST 觸發點改變**會讓雙方都多出休止小節（共鳴停牌吃掉的 REST 現在生效），影響密度與勝率。
- **NOVA 也套 LINK／DOUBLE** 會讓 NOVA 變強一點，可能抵消玩家增益；sim 會量到。
- **music-golden** 可能因追加落點的樂器聲消失而變（合成曲 `playInst`）。
- TIMESTOP 變成「保護自己」而不是「拖慢雙方」：smart 策略下價值可能大跌；試玩後裁決費用由 35 下調到 20。
- FORCELINK 變弱（D10 已接受），smart 表勝率會降。
- 教學 tut1 的 fxTip（`match.js:383`）與第 2 段文字要同步，否則說明與行為不符。

## 11. 待裁決事項
| # | 問題 | 建議 |
| --- | --- | --- |
| Q-E1 | NOVA 拿到 LINK／DOUBLE 特效牌時，自己也生效嗎？ | **生效**（Q2「拿到它的每個人」；鏡像牌堆對稱）。NOVA 的 DOUBLE 加倍它該軌得分，LINK 讓它各自連線 |
| Q-E2 | TIMESTOP 凍結期間，玩家還能拍目前的頂牌嗎？ | **能**（凍結的是「換牌」，不是輸入）；凍結結束後換牌時舊目標未拍照常算漏拍 |
| Q-E3 | DOUBLE 特效牌改名？ | 改為「×2 加倍」，說明「這條軌道下一小節拍中得分 ×2」；圖示仍 ×2 |
| Q-E4 | DOUBLE 與 OVERDRIVE、FLOW 疊加方式？ | **相乘**（最多 ×2×1.5×1.5＝×4.5）；共鳴不吃 DOUBLE |
| Q-E5 | SWAP／SHIFT 本包要不要個人化？ | **不做**（版面效果，影響小）；記入待辦池給 W6e2 或之後 |
| Q-E6 | REST 改為排程觸發（不受停牌／凍結影響）？ | **改**（REST 全局要雙方一致，否則 TIMESTOP 會讓兩邊不同）；接受 golden 多一項差異 |
| Q-E7 | TIMESTOP 期間被干擾（FOG／LOCK／FAKE）？ | **照常生效**（只凍結落牌，不是免疫）；FAKE 次數在凍結期間不消耗，留到之後的牌 |
| Q-E8 | 步驟 3–5 golden 失敗的中間提交可以推嗎？ | **可以**，在提交訊息標「golden 預期失敗，步驟 8 重擷」；PR 合併時一定全綠 |
| Q-E9 | 被 TIMESTOP 略過的資源牌／能力卡掉落？ | **作廢**（Q1「算略過」；不補發，避免多人不一致） |
| Q-E10 | `side.skipped` 要不要顯示在結算畫面？ | **不顯示**，只進 snapshot 與 sim 統計 |
| Q-E11 | 全局停牌時 NOVA 個人連線的上升緣也要停嗎？ | **不停**（全局停牌只由譜面 link 段，Q2） |
| Q-E12 | sim 校正門檻以哪張表為準？ | 以 **`--player-cards none`、full** 對 §14 判 ±3（與歷來校正一致）；smart 表只列 |

## PM 裁決（2026-10-21）
製作人同意 Q-E1～Q-E12 全部照建議。依 §8 提交順序施工；校正門檻依 Q-E12（full、`--player-cards none` 對 §14 ±3）。
