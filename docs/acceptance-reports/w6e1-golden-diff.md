# W6e1 黃金向量重擷差異說明（2026-10-21）

重擷前：步驟 2（`784a03e`，只搬欄位）時 7 個 match-golden 與 music-golden 皆逐位元相同。步驟 3–7 是有意的規則改動。
重擷：`node tests/browser/match-golden.mjs --capture`（擷取用 bot 與情境不變）。**music-golden 沒有變（16412 個音訊呼叫、227 個事件逐位元相同），不重擷**：合成曲 `playInst` 只在 `scheduleRules` 的 `o.sound` 呼叫，而 fixture 的錄音路徑沒有觸發倍速／超頻追加落點，也沒有 TIMESTOP。

| fixture | 卡組 | 軌跡列數 | 第一個不同的事件（步） | 玩家分數 | NOVA 分數 | 命中 | 共鳴 | 主要原因 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| full | OVERDRIVE,FOG,ABSORB | 93→92 | 步 550：舊版的超頻追加落點（0 分事件）消失；步 561 的命中改為 240 分 | 5165→5315 | 2120→2140 | 38→38 | 2→2 | OVERDRIVE 不加牌（少一張超頻追加牌）；之後連擊／倍率位置不同 |
| night | 同上 | 94→92 | 步 400／418：追加落點消失，步 424 改為 late | 1375→1375 | 2620→2480 | 20→20 | 0→0 | OVERDRIVE 不加牌；NOVA 少拍追加牌（雙方原本都收追加牌） |
| overclock | 同上 | 134→132 | 步 444：追加落點上的命中消失 | 7370→7160 | 3950→3800 | 51→50 | 1→1 | OVERDRIVE 不加牌 |
| deck-tempo | FORESIGHT,TIMESTOP,FORCELINK | 112→112 | 步 549：全局時停與 FORCELINK 停牌消失，落牌時刻改變 | 4825→4825 | 4130→4250 | 38→38 | 3→3 | TIMESTOP 只凍結玩家（NOVA 不再被凍結 → NOVA 多得分）；FORCELINK 不停牌 |
| deck-counter | MIRROR,LOCK,STEAL | 148→148 | 步 316：多一個 0 分事件（漏拍／略過）；步 318 命中 195→165 | 8425→7525 | 5180→4990 | 55→53 | 2→1 | 譜面前段的 DOUBLE 牌：舊版追加落點、新版改計分；LINK 牌只給個人連線、少一次共鳴 |
| deck-fake | FAKE,MIRROR,FORESIGHT | 115→112 | 步 197：同一命中 180→**360**（×2） | 3400→3370 | 2310→2360 | 34→33 | 0→0 | DOUBLE 改計分型（該軌下一小節 ×2）且不再追加 3 張牌 |
| deck-mix | STEAL,FORCELINK,LOCK | 128→134 | 步 514／530：舊版 FORCELINK 期間的兩次共鳴失敗，新版改成正常落牌與命中 | 4570→4665 | 3830→4140 | 44→45 | 2→2 | FORCELINK 不觸發全局停牌（停牌期間落牌不再被吃掉）；NOVA 拿到 LINK 牌時自己連線 |

情境斷言（每個卡組的卡都用到、NOVA 有施法、逐事件分數加總＝終分、不同種子軌跡不同）全部仍成立。
重擷後連跑兩次 `match-golden.mjs` 皆 PASS（確定性）。

> 「主要原因」是依第一個不同事件的位置與分數推定（例如 deck-fake 的 360＝180×2 直接對應 DOUBLE 計分）；之後的差異是連鎖反應（連擊、能量、施法時機）。

## 第二次重擷：Q9 校正 `nova.normal.skill` 0.47→0.45

只有使用 normal 難度的 3 個 fixture 改變（NOVA 拍牌機率降低 → 從第一批 NOVA 決策起不同）；4 個 deck-* 情境（hard／hell）逐位元不變。

| fixture | 軌跡列數 | 玩家分數 | NOVA 分數 |
| --- | --- | --- | --- |
| full | 92→87 | 5315→5620 | 2140→1900 |
| night | 92→91 | 1375→1375 | 2480→2350 |
| overclock | 132→132 | 7160→7465 | 3800→3400 |

（玩家分數也變，是因為 NOVA 施法時機與 FOG／ABSORB 交互跟著改變。）

## 第三次重擷：TIMESTOP 費用 35→20（W6e1 試玩裁決）

只改 `BA.CONFIG.abil.TIMESTOP.cost`（35→20）。重跑 `node tests/browser/match-golden.mjs` 只有 deck-tempo 的「玩家能量」欄改變：112 列中有 59 列的能量值 +15（第一次施放後 32→47），**施法步數、分數、NOVA 分數、命中、共鳴全部逐位元相同**（4825 vs 4250）。其餘 6 個 fixture 不變。

`node tests/browser/match-golden.mjs --capture --only=deck-tempo` 重擷後連跑一次全數 PASS。
平衡模擬 `node tools/sim-nova.mjs full --mirror --human --players 0.7:0.6:0.3,0.6:0.7:0.3` 的勝率表與改動前相同（0.7／0.60s：92.7 / 78.0 / 38.8 / 20.2%；0.6／0.70s：66.9 / 42.6 / 9.9 / 4.0%），因模擬的玩家卡組為 none。

## 第四次重擷：rebase 到 W6e2／W6f 之後（68eeb70）

本機 commit rebase 到 `68eeb70`（W6e2 疊層／共鳴寬限／施法量化／控制免疫＋W6f tick／延遲補償，含 `nova.normal.skill 0.45→0.46`）後，deck-tempo 的舊 fixture 與新引擎不符，重新擷取一次。

同樣只有「玩家能量」欄改變：117 列中 59 列 +15（第一次施放後 24→39），最終能量 65→80；**施法步數、分數（5680 vs 4250）、NOVA 分數、命中、共鳴全部逐位元相同**。其餘 6 個 fixture 不需要動。

`node tests/browser/match-golden.mjs --capture --only=deck-tempo` 重擷後，全數 7 個 fixture PASS。
