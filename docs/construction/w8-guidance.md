# W8 施工指引：本地雙人（A 型鏡像競速）

> 基準：`main` @ d50f4b9（W10a、W10b #53、本指引 #54 已合併）。`檔案:行` 與次數已於 2026-10-22 對照此提交重新查證；開工前請再對照一次。
> 分支：`feat/local-2p`（`docs/handoff-construction.md` §3 W8 列）。
> 範圍：handoff §3 W8、§4 W8；D3（A 型分割畫面先做）、D4（左右、上下都做原型）；評審 `docs/reviews/2026-10-20/03-architect.md` §4、`04-engineer.md` L 項。
> **裁決（2026-10-22 製作人）**：雙人第一版走 A 型；Q-J1～Q-J12 全部照 §6 建議。
> **進度（2026-10-22）**：引擎一般化、輸入動作層、分割畫面、P2 HUD、雙人流程與結算已實作（分支 `ccr-fa3a2a90-roglj0`，PR 待審）。與本指引的差異見 §9。本文件的數字（人日、幀率門檻）為估計，標【推測】。
> **本包有意改規則**：引擎從「1 個玩家＋1 個 NOVA」一般化為「N 個人類 side（本包 N≤2）＋0～1 個 AI side」。單人對戰的 golden 必須逐位元不變。
> **不改**：牌堆生成（兩人仍是同一副鏡像牌堆）、譜面、軌數、NOVA 難度參數、不引入打包工具（file:// 必須可玩）、**不做** B 型搶拍／C 型合作（另包）、**不做**線上（W9）、**不做**數值成長（雙人一律標準配裝，見 §2.7）。

## 0. 目標與非目標

**目標**
1. 兩位玩家在同一台裝置上對戰同一首歌：各自一副看到相同牌的牌桌，比反應與分數，可互相施放干擾卡。
2. 輸入動作層：鍵盤雙區、手把、觸控各分區；裝置 → 玩家對應；按鍵測試畫面（防鬼鍵）。
3. 分割畫面：左右、上下兩種原型，可切換（D4）。
4. 引擎一般化：`sides[]` 中任一 side 可為人類；`input(sideIdx, …)` 對人類 side 走同一條規則（目前 `sideIdx === 1` 一律走 NOVA）。
5. HUD、結算、暫停、教學入口改以 side 為單位。
6. 單人對戰（含 NOVA）行為與 golden 不變。

**非目標**：同桌搶拍（B）、合作（C）、線上（W9）、2 人以上、雙人專用新卡、P2 帳號與存檔、天梯（W10c）。

## 1. 現況分析

### 1.1 引擎是「一個玩家＋一個 NOVA」寫死的
- `src/engine/match.js:142`：`var sides = [side, nova]`；`newSide`（`:17`）是人類，`newAiSide`（`:84`）是另一個形狀的 AI side（`kind: 'ai'`，沒有 `nexts`、`castQ`、`loadout` 等人類欄位）。
- 閉包變數 `side`（玩家）在 `match.js` 出現約 157 次，`sides[` 17 次，`nova.` 6 次——規則函式（`deal`、`hit`、`slap`、`harmony`、`useAbility`、`cardFor('you', …)`）都直接讀 `side`，不是吃 side 參數。
- `match.js:195-210` `cardFor(sideKey, …)`：用**字串** `'you'`／`'nova'` 選 side（`:207`），並把同一個字串傳給 `deck.view`；`src/deal.js:269` 以 `strCode(side)` 當偽訊號（FAKE）覆蓋層的亂數種子。P2 需要新的鍵名，且單人局的 `'you'`／`'nova'` 不能改，否則 golden 會變。
- 事件的 `side` 欄位：`match.js` 內寫死 `side: 0` 的 `emit` 約 61 處。
- `match.js:773` `input(sideIdx, …)`：`sideIdx === 1` 一律 `aiInput(act)`（NOVA）；其餘走玩家的 `slap／harmony／useAbility`。**人類 P2 目前沒有入口。**
- `match.js:630` `deal(tid, step, at)`：只發給 `side`（玩家）；NOVA 是 `rdeal` 事件 → `ai.onDeal`（`:712`）。P2 需要自己的 `deal`／`tops`／`prevs`／`nexts`。
- `match.js:693` `consume`：TIMESTOP 凍結（`:704`）只看 `side.stopUntil`；共鳴停牌 `world.holdUntil` 是全局，由譜面 link 段觸發（`:728-731`）——一人按鍵不會凍結全場，這點多人沒問題。
- `cast(from, to, id)` 已是 side 索引（W6c），`blocked(to, …)`／`resist`／`skimBlocked` 也吃 `to`——干擾卡互打的骨架已在。

### 1.2 表現層是單人寫死的
- `index.html:3640-3641`：`ME = () => match.sides[0]`、`NV = () => match.sides[1]`；`ME()` 約 96 次（74 行）、`NV()` 約 59 次（38 行）。
- `index.html:3770` `tracks`：只建一組 DOM 軌道，掛在唯一的 `#camera`／`#scaler` 底下；`slapped` 由 `pointerdown` 直接 `slap(tr)`。
- HUD（`index.html:2629`）：單一 `#score`、`#combo`、`#enFill`、`#pips`；NOVA 用另一個 `#rival` 面板（`:2662`）。
- 輸入（`index.html:7158` 起）：`e.key.toLowerCase()` 比對 `tracks[].key`；`Space` 共鳴；`q/w/e` 能力卡。P2 沒有鍵位。
- 輸入時刻：`inputNow()`（W6f）把輸出延遲扣在**單一** `LATENCY` 設定上。

### 1.3 已有、可沿用
- 版面個人化（W10a）：`side.slots`、`shiftUntil`、`reverseUntil` 都在 side 上——兩個玩家各自的版面本來就分開。
- 疊層：`layerMeter` 已是 side 欄位。
- 延遲補償：輸入時刻與排程時刻分離（Q-G2），雙人可共用同一個 AudioContext。
- sim／golden：`BA.createMatch` 純邏輯，可在 Node 跑；`tests/browser/match-golden.mjs` 有逐事件黃金向量。

## 2. 設計

### 2.1 引擎一般化（先做、先單獨合併）
**目標：** 把規則函式從「讀閉包 `side`」改成「吃 side 物件」，其餘行為不變。

1. 規則函式簽名改成 `fn(S, …)`（`deal(S, tid, step, at)`、`slap(S, tid)`、`harmony(S)`、`useAbility(S, i)`、`cardFor(S, …)`），`S` 是 `sides[i]`。`cardFor`／`deck.view` 的 side 鍵名保留 `'you'`／`'nova'`，人類 P2 用新鍵名（建議 `'p2'`），使單人局亂數流不變。目前 `side.` 的 157 處逐一改成 `S.`。
2. `input(sideIdx, act, now)`：以 `sides[sideIdx].kind` 分派——`'ai'` 走 `aiInput`，`'human'` 走人類規則。**單人局 `sideIdx 0` 的行為與現在逐位元相同。**
3. `newSide(loadout)` 已是人類形狀；`init.sides[1]` 新增 `{ kind: 'human', loadout }` 選項（取代 NOVA 的 `newAiSide`）。`init.nova.on` 在雙人局為 `false`。
4. 發牌：`consume` 的 `deal` 事件改為對每個人類 side 各 `deal` 一次（同一個 `e.step`、同一副牌 `dk.cardAt`），每方各自的 `fakeLeft`、`foreUntil`、`stopUntil` 決定看到什麼或略過（既有的個人化已是這個模型）。`rdeal` 只給 `kind:'ai'`。
5. 事件的 `side` 欄位原本寫死 `0`（如 `emit({ type: 'deal', side: 0, … })`，約 61 處）：改為實際 side 索引。**這是 `onMatchEvent` 與所有測試的介面變更**，列為本包最大的相容風險（§5）。
6. `rivalOn()`（`nova.on`）改為「有另一個 side 在場」；`reason: 'noRival'` 的判斷同步。
7. 干擾卡目標：雙人局 `to` 固定為對手（唯一的另一方），不需要選目標 UI。

**驗收：** `npm test` 全綠；`match-golden`、`music-golden` 逐位元不變；新增 `tests/two-player.test.mjs`（Node，不需瀏覽器）：兩個 human side 用同一個 seed 與同一份輸入序列，分數／事件序列與預期 fixture 一致；兩方互打 FOG／LOCK／REVERSE／SKIM／STEAL、MIRROR／ABSORB／DECOY／CLEANSE 的交互與 W10a 表一致。

### 2.2 輸入動作層
- 新增 `src/input.js`（純函式，可在 Node 測）：`InputMap`——`deviceId → pid`，把原始事件轉成 `{ pid, type: 'slap'|'harmony'|'ability', track|i }`。
- 鍵盤改用 `e.code`（不隨輸入法／大小寫變）：

| | 軌道 A S D F | 共鳴 | 能力卡 1 2 3 |
|---|---|---|---|
| P1 | `KeyA KeyS KeyD KeyF` | `Space` | `KeyQ KeyW KeyE` |
| P2 | `KeyJ KeyK KeyL Semicolon` | `Enter` | `KeyU KeyI KeyO` |

  單人局維持現狀（任何鍵位都算玩家 1，且保留 `e.key` 相容，Q-J6）。
- Gamepad API：每支手把一個 `deviceId`，預設依連接順序對應 P1／P2，可在「配對畫面」互換。軌道＝四個面鍵，共鳴＝肩鍵，能力卡＝其餘。手把輸入時刻用 `gamepad.timestamp` 還是輪詢時刻，見 Q-J7。
- 觸控：分割畫面每半邊各自的軌道 `pointerdown` 只對該半邊的玩家 `slap`。多點觸控由瀏覽器原生支援。
- 按鍵測試畫面（設定 > 輸入）：顯示每個鍵／鈕是否被偵測到；提示「同時按住 P1 ASDF＋P2 JKL; 是否全部被讀到」，偵測鬼鍵。
- 暫停（`Esc`／`P`）與選單鍵屬全局，不屬於任一玩家。
- 輸入延遲：`LATENCY` 仍是裝置屬性，兩位玩家共用同一個補償值（同一個音訊輸出）。

### 2.3 分割畫面
- 兩種版面：**左右**（桌機／Steam 預設）、**上下**（平板預設，面對面）；設定可切換（D4）。以 `state.split = 'lr' | 'tb'` 保存在 localStorage（裝置屬性，不進存檔 profile）。
- 實作方向：不複製整份 DOM。把 `#scaler／#camera／tracks` 抽成「牌桌」元件，建構兩份，各自掛在 `#viewport` 的左／右（或上／下）半，縮放約 0.96（評審建議）。每張牌桌持有自己的 `tracks[]`、`pile`、`ghost`。
- 單一 WebGL 背景（`#bg3d`）與單一 `#hexPhys` 畫布：背景維持一個；`hexPhys` 的錨點（`lanesRect()`、`scoreRect()`）改為「依 side 查詢」。
- 雙人預設低畫質、`pixelRatio 1`（沿用 `profile.graphicsQuality`，雙人局暫時覆蓋）。
- 效能風險：每幀 `getBoundingClientRect`——需快取座標，只在 resize 與版面切換時重算（§5）。

### 2.4 HUD 與結算
- 每個 side 一組 HUD（分數、連擊、Groove 能量、層燈、能力卡槽）。雙人局把現有 `#hud` 的左右欄複製成各半邊；中間保留法則欄 `#lawBox`（全局）。
- NOVA 的 `#rival` 面板在雙人局隱藏（對手就是另一位玩家，其狀態直接看對面 HUD）。
- 狀態標籤（`#pills`：霧化／鎖軌／反轉／被抽成…）每半邊各自顯示自己的。
- 曲終結算：兩欄並列（分數、命中率、最大連擊、共鳴次數），勝者標記；**平手規則**見 Q-J5。
- 疊層／音樂層（`playLayers`）：取兩人 `layerMeter` 較高者（評審建議，Q-J4）。
- 回饋（`fireFeedback`、`popAt`）：飄字錨點依 side 決定落在哪半邊。

### 2.5 音訊
- 同一個 AudioContext、同一份音樂。音效（命中／失誤／施法）依 side 聲像：P1 偏左（−0.6）、P2 偏右（+0.6）；上下分割時兩邊不分聲像（Q-J8）。
- 音樂層疊層用 §2.4 規則。
- 暫停／可見性：沿用 `visibilitychange` 自動暫停。

### 2.6 流程與入口
- 首頁新增「雙人對戰」入口（不取代單人對戰）。流程：選曲（沿用）→ 配對畫面（鍵盤／手把確認各自的裝置、按鍵測試）→ 倒數 → 對戰 → 雙人結算。
- 教學／練習曲／教學 2 維持單人。
- 難度選單在雙人局隱藏（沒有 NOVA）；「干擾卡」仍可用（`MAX_HEX` 規則不變）。
- 卡組：見 §2.7。

### 2.7 存檔、經濟與成長
- P2 為訪客：使用**預設構築**（`STARTERS` 三張，`index.html:3270`）。P1 用自己的構築。
- **兩位玩家的升級等級（W10b）與 PvE 成長一律不套用**，雙人局全員標準配裝，確保公平。引擎只收 `loadout`，`levels`／`branches`／`growth` 在雙人局傳空物件。
- 獎勵（金幣、解鎖、勝場）：**不發放**或僅 P1 發放（Q-J9）。建議：雙人局不寫入存檔、不加 `profile.wins`（`index.html:6534` 勝利時 +1；W10b 依它解鎖出戰格，`src/progression.js:8` `slotUnlock.wins: 8`）。
- W10b 懲罰（`src/punish.js`、`index.html:6536` 起 `BA.punish.scheduleSteal`）是掛在存檔上的，雙人局結算不得觸發。
- P2 不寫任何 localStorage；`ba.latencyMs`、分割方向、鍵位設定是裝置層設定，兩人共用。

## 3. 實作步驟（建議順序，每步一個提交）

> 每一步結束：`npm test` 全綠；瀏覽器測試至少 `smoke`、`match-golden`、`music-golden`、`full-flow` 不退步（本環境若有時序不穩的測試，標明並與合併前對照，不得略過）。

1. **文件**：本指引 PM 裁決後定稿（把 Q-J* 結論寫入 §6）。
2. **引擎一般化 a**：規則函式改吃 `S`；單人行為不變（golden 逐位元不變）。獨立 PR。
3. **引擎一般化 b**：`input` 依 `kind` 分派；`deal` 對多個人類 side；事件 `side` 欄位正確化；`tests/two-player.test.mjs`。獨立 PR。
4. **sim**：`tools/sim-nova.mjs` 加 `--2p`（兩個 playerAi 對打），驗證兩方對稱時勝率約 50±3%（`playerAi` 同參數、不同亂數流）。這是引擎一般化沒引入先後偏差的檢查。
5. **輸入動作層**：`src/input.js`＋Node 測試；`index.html` 鍵盤／手把／觸控接線；按鍵測試畫面。
6. **牌桌元件化**（單人局先換，行為不變）：把 `tracks`／`#camera` 抽成可建多份的元件，單人局只建一份，瀏覽器測試全過後再往下。
7. **分割畫面**：左右、上下；切換設定；HUD 雙份；pills／feedback／hexPhys 錨點依 side。
8. **雙人流程**：入口、配對畫面、倒數、暫停、雙人結算、平手規則。
9. **音訊**：聲像、疊層取較高者。
10. **測試**：`tests/browser/two-player.mjs`（雙 side 並行輸入、分割切換、鬼鍵頁、結算）＋`tests/two-player.test.mjs`；截圖兩種版面。
11. **文件**：`acceptance-tests.md` 加 W8 試玩項目、`handoff-construction.md` 施工紀錄、README。

## 4. 測試計畫

| 層 | 內容 |
|---|---|
| Node 單元 | `two-player.test.mjs`：同 seed 同輸入 → 分數與事件序列逐位元一致；任一方 TIMESTOP／LOCK 不影響另一方的牌；互打交互表；MIRROR 反射回施法者。`input.test.mjs`：`e.code` 對應、同時按下多鍵、手把對應與互換。 |
| golden | `match-golden`、`music-golden` 單人局逐位元不變（本包的硬性門檻）；雙人局另錄 `match-golden-2p.json`（一次，附說明）。 |
| sim | `--2p` 對稱勝率 50±3%。 |
| 瀏覽器 | 雙人局：P1／P2 同時按鍵各自計分；干擾卡互打；分割切換；暫停恢復；結算並列；P2 不寫存檔。 |
| 手動（製作人） | 實體雙人鍵盤同按（鬼鍵）、手把兩支、平板上下分割面對面、Android 平板 60 fps。 |

## 5. 風險與緩解

| 風險 | 等級 | 緩解 |
|---|---|---|
| 事件 `side` 欄位從寫死 `0` 改為實際索引，`onMatchEvent` 與約 96／59 次 `ME()`／`NV()`、所有瀏覽器測試受影響 | **高** | 步驟 2、3 先在引擎內做，單人局 `side` 值不變；表現層依 `e.side` 分派前，保留 `ME()`／`NV()` 薄包裝。 |
| 引擎一般化改動面積大（`side.` 約 157 處）易引入單人回歸 | **高** | 分兩個 PR；golden 逐位元為硬門檻；不與其他改動混在同一提交。 |
| 雙牌桌效能（每幀 `getBoundingClientRect`、強制 reflow、後處理） | 中 | 快取座標；雙人預設低畫質；先用 `?nophys`／降低動態量測。目標 60 fps【推測】，實測才算數。 |
| 鍵盤鬼鍵／輸入法 | 中 | `e.code`、P1／P2 鍵位分區（左右手各一區）、按鍵測試畫面、手把優先。 |
| 先後手偏差：同一幀兩人輸入由事件順序決定先後 | 中 | 判定只看各自的反應時間（`t − t0`），不比先後；干擾卡排到下一小節開頭（W6e2），同拍施法的結算順序固定為 sideIdx 小者先，寫進測試。 |
| 手把輸入時刻不準（輪詢 vs 事件時間戳） | 中 | Q-J7；先用輪詢＋`requestAnimationFrame` 外的 scheduler tick，驗證與鍵盤差距。 |
| P2 誤寫存檔造成經濟漏洞 | 低 | 雙人局整體不寫 profile（單一開關，測試覆蓋）。 |

## 6. 待裁決問題（PM／製作人）——2026-10-22 全部照建議

| # | 問題 | 建議 |
|---|---|---|
| Q-J1 | **引擎一般化的範圍**：只做 2 個人類 side（本包），還是一次做成 N 個（為 W9 四人鋪路）？ | 做成 `sides[]` 通用，但本包 UI 與測試只開 2。避免 W9 再改一次。 |
| Q-J2 | 雙人局是否保留 NOVA（二對一？）還是只有兩位玩家 | 只有兩位玩家；NOVA 不在場。 |
| Q-J3 | 雙人干擾卡目標：固定對手 | 固定對手，不做選目標。 |
| Q-J4 | 疊層取兩人較高者 vs 平均（評審分歧項） | 較高者。 |
| Q-J5 | 平手規則（總分相同） | 比最大連擊，再比共鳴次數，仍同則平手。 |
| Q-J6 | 單人局是否保留舊鍵位（`e.key`、任意鍵） | 保留，只有雙人局啟用 P1／P2 分區鍵位。 |
| Q-J7 | 手把輸入時刻：`gamepad.timestamp` 還是輪詢時刻 | 先輪詢，量測偏差後再決定。 |
| Q-J8 | 音效聲像：上下分割時是否取消 | 取消。 |
| Q-J9 | 雙人局獎勵：完全不發，還是只發 P1 | 完全不發（也不加 `profile.wins`、不觸發懲罰）。 |
| Q-J10 | P2 構築：固定預設，還是可選預設構築 | 固定 `STARTERS`；之後再議。 |
| Q-J11 | 預設分割方向的判斷：依螢幕比例還是觸控裝置 | 觸控裝置＋直向比例 → 上下，其餘左右；設定可改。 |
| Q-J12 | 是否把「按鍵測試畫面」設為雙人局開局前必經步驟 | 必經但可跳過。 |

## 7. 工時估計【推測】

| 項目 | 人日 |
|---|---|
| 引擎一般化 a、b（含 Node 測試與 golden 守住） | 4–6 |
| sim `--2p` 對稱驗證 | 1 |
| 輸入動作層（鍵盤、手把、觸控、測試畫面） | 2–3 |
| 牌桌元件化＋分割畫面（兩種方向）＋HUD／結算 | 4–6 |
| 流程（入口、配對、倒數、暫停）＋音訊 | 1–2 |
| 瀏覽器測試、文件、試玩修正 | 2–3 |
| **合計** | **14–21** |

評審估 11–15 人日（工程）／14–20（架構）；本文件把「引擎一般化」獨立計入，故上限略高。

## 8. 完成定義

- 單人局：全部既有測試通過、golden 逐位元不變。
- 雙人局：兩位玩家可在同一台裝置完整打完一首歌，結算正確，P2 不寫存檔。
- 左右、上下兩種分割皆可用，可切換。
- 鍵盤雙區與手把可用，按鍵測試畫面可偵測鬼鍵。
- `docs/acceptance-tests.md` 有 W8 試玩項目；`handoff-construction.md` §5 追加施工紀錄；Q-J1～Q-J12 結論寫回本文件 §6。

## 9. 實作紀錄與差異（2026-10-22）

**和本指引不同的地方**
- **引擎一般化的寫法（§2.1-1）**：沒有把 `side.` 約 157 處改成函式參數，改用「目前作用中的人類 side」指標 `withSide(i, fn)`（`src/engine/match.js`）：`input(i, …)`／`dealNow`／發牌／每步推進進入時指向 `sides[i]`，結束時還原。單人局永遠是 `sides[0]`，所以行為與 golden 逐位元不變。理由：改動面小、與既有 `enter()`／`leave()` 時間管理同一種寫法。
- **Q-J1 只做到 2 人**：建議是「`sides[]` 通用、只開 2」，實作是固定兩個 side（`init.p2` 旗標，`sides[1]` 為人類），干擾目標寫成 `1 - me`。N 人（W9）時仍需再一般化：目標選擇、`humanIdx`、`cardFor` 鍵名。列入 handoff 待辦池。
- **上下分割沒有做「面對面」旋轉**：P2 牌桌與 HUD 不旋轉 180°；P2 的飄字在共用的 `#pops` 圖層，旋轉會讓座標與文字方向不一致。留待平板實測後再決定（Q-J11 只定預設方向）。
- **HUD（已改為對稱，2026-10-23）**：頂部數值列 P1 在左、P2 在右（鏡像），各自有疊層燈（音樂仍取兩人較高者），共用的法則框、暫停在中間；法則橫條只有一條，置中在兩條操作列交界上方；底部操作列左右各半（P1 Q／W／E／Space、P2 U／I／O／Enter，接手把時顯示 LB／RB／LT）。寬度 ≤ 1100px 的左右分割，能力卡只留圖示、鍵帽與費用。上下分割時 P1 操作列貼在上半底部、P2 數值列貼在下半頂部；共用區仍在頂部。手機不支援雙人。
- **雙人局關閉雜訊類渲染（2026-10-23，製作人）**：兩張牌桌縮半時，全畫面顆粒、掃描線、暗角、3D 背景的雨絲、招牌／窗戶閃爍、躁動主題 10 秒一次的全螢幕故障讓眼睛疲勞。雙人局一律關閉（3D 背景暫用低畫質），離開時還原。**待辦**：找出雙人局也能順暢、不傷眼的做法再打開（例如只在中線外側、降低頻率或對比、雨絲不越過牌桌）。
- **雙人局不掉能力卡**（`dropChance` 0）、落牌節奏沿用普通難度的同軌間隔與最長空窗；P1 用自己的卡組（不帶等級），P1 卡組為空時用 `STARTERS`。
- **曲目選擇不寫 `profile.lastSong`**：整個雙人流程不寫存檔（瀏覽器測試會比對存檔前後完全相同）。

**檔案**
- 引擎：`src/engine/match.js`（`init.p2`、`withSide`、`humanIdx`、`sideKey`、`twoPlayer`）。
- 輸入：`src/input.js`（`KEYS_2P`、`createPadPoller`、`ghostCheck`）。
- 畫面：`index.html`（`buildTracks`／`tracks2`、`SD(t)`、`trackOf`、`twoPEvent`、`stageFrame`、`updateHud2`、`setTwoPMode`、`open2P`、`start2P`、`finish2P`、`pollGamepads`、`panBus`）。
- 測試：`tests/two-player.test.mjs`（12）、`tests/input.test.mjs`（6）、`tests/browser/two-player.mjs`。

**對稱性檢查（§3 步驟 4，模擬估計）**：`node tools/sim-2p.mjs --songs full,night,shells --seeds 400`，兩方同一套策略（目標牌 80% 出手、反應 0.55±0.18 s）、亂數各自獨立。P1 勝率 full 46.8%、night 49.5%、shells 49.3%，平均分差 22／19／−4（單局分數約 5000–10000）。400 局的 95% 信賴區間約 ±4.9%，沒有看到先後手偏差。註：這不是 `playerAi`（它寫死 `sides[0]`），只用來檢查引擎。

**還沒驗證（需要人）**：實體鍵盤雙人同按的鬼鍵、兩支實體手把、平板上下分割、Android 60 fps、雙人局的實際手感與平衡（P1 用自己卡組 vs P2 預設卡組是否明顯不公平）。
