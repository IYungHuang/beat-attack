# W10a golden 差異紀錄

## 重錄 1（步驟 3：卡表新增 4 張）
原因：`drawOptions` 的卡池多了 CLEANSE/DECOY/REVERSE/SKIM，同一 rng 序列抽出的掉卡名稱改變。
逐 fixture 檢查：除 `final.runDrops` 外**全部逐位元相同**（音訊呼叫、事件、分數、能量）。music-golden 未變，不重錄。

| fixture | runDrops 前 → 後 |
|---|---|
| full | FAKE → DECOY |
| night | （無）→（無），檔案不變 |
| overclock | ABSORB,FAKE,FORCELINK,LOCK,LOCK,TIMESTOP,ABSORB,OVERDRIVE → MIRROR,CLEANSE,ABSORB,REVERSE,REVERSE,ABSORB,MIRROR,FOG |
| deck-tempo | FAKE → DECOY |
| deck-counter | 同 overclock |
| deck-fake | TIMESTOP,FAKE,TIMESTOP,OVERDRIVE → ABSORB,DECOY,ABSORB,FOG |
| deck-mix | FAKE,FOG,ABSORB → DECOY,STEAL,GLITCHSIGHT |

## 重錄 2（步驟 4–7：新規則＋NOVA 卡池）
原因兩個，皆為規則變更（Q-H9／Q-H10），不是時序或亂數流改動：
- **NOVA 卡池**：一般池 FOG／FAKE/LOCK → FOG/FAKE/LOCK/REVERSE（`floor(r()*4)`），高能量池 STEAL → STEAL/SKIM（多取一個 r()）。同一 `nova-cast` 流、同一決策時點，只有抽到的卡變了。
- **反制待命互斥**：deck-fake 每 4 小節重按 MIRROR；舊規則會在已待命時再扣 30 能量，現在 `armed` 拒絕、不扣能量 → 能量軌跡改變，後續用卡時點跟著移動（320 的 MIRROR 消失、192 多一次 FORESIGHT）。
music-golden：未變（逐位元相同），不重錄。

| fixture | 分數（你 vs NOVA）前 → 後 | 第一個差異（trace 列, 欄 9＝能量） | NOVA 施法變化 |
|---|---|---|---|
| full | 5160 vs 1900 → 5160 vs 1900 | [26] 20 → 25 | 抽卡換成 REVERSE 等（無 extra 紀錄） |
| night | 2360 vs 2880 → 2490 vs 2880 | [34] 10 → 15 | 同上 |
| overclock | 7730 vs 3600 → 6855 vs 3600 | [39] 22 → 27 | 同上 |
| deck-tempo | 5680 vs 4250 → 5360 vs 4250 | [78] 75 → 70 | 528／656 FOG → FAKE |
| deck-counter | 7230 vs 4760 → 7230 vs 4610 | [44] 34 → 39 | 240／400／543 LOCK → REVERSE；528 FOG → FAKE |
| deck-fake | 4235 vs 2640 → 5096 vs 3404 | [1] 10 → 5 | 48 FAKE→LOCK、512 STEAL→SKIM、528 LOCK→REVERSE…；玩家 320 MIRROR 被 armed 拒絕 |
| deck-mix | 5140 vs 6080 → 6310 vs 6080 | [6] 18 → 13 | 79／479／624 FAKE→LOCK、352／672 LOCK→REVERSE |

## 新 fixture
| fixture | 曲／種子／難度 | 卡組 | 結果 | 涵蓋 |
|---|---|---|---|---|
| deck-cleanse | full／4242／hell | CLEANSE, DECOY, REVERSE | 4500 vs 4120 | 誘餌吃 LOCK／REVERSE／FAKE（decoyed ×3）、淨化（256）、玩家反轉 NOVA ×3、NOVA 反轉玩家 |
| deck-skim | overclock／4242／hard | SKIM, MIRROR, OVERDRIVE | 5954 vs 5197 | 玩家竊分 ×4、MIRROR 反射 REVERSE／FAKE、OVERDRIVE 疊竊分 |

## 重錄 3（步驟 11：sim 校正 NOVA 參數）
原因：Q-H12 先動 NOVA 參數——`hard.skill 0.59→0.60`、`hell.skill 0.635→0.65`；sim 玩家模型加「反轉中命中 ×0.85、反應 +0.12 s」（模擬假設，不影響 golden：golden 的玩家是腳本 bot）。
只有用到 hard／hell 且 NOVA 判定剛好落在門檻附近的情境會變；full／night／overclock（normal）、deck-mix、deck-skim 逐位元不變。music-golden 不變。

| fixture | NOVA 分數 前 → 後 | 玩家分數 |
|---|---|---|
| deck-tempo（hell） | 4250 → 4500 | 5360 不變 |
| deck-counter（hell） | 4610 → 5270 | 7230 不變 |
| deck-fake（hard） | 3404 → 3474 | 5096 不變 |
| deck-cleanse（hell） | 4120 → 4370 | 4500 不變 |
