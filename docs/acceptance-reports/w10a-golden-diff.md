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

## 重錄 4（合併 origin/main W7a：鬼牌／Σ10·20，2026-10-22）
指令：`git merge origin/main`（非 rebase）→ `node tests/browser/match-golden.mjs --capture` → 不帶 `--capture` 重跑比對 PASS。JSON 未手動合併，9 個 fixture 全部用工具重新擷取。
原因：W7a 改了牌堆（每張 1/16 鬼牌、PAIR10 段不注入）與共鳴判定（3 軌 Σ10、4 軌 Σ10/20、鬼牌萬用）；本 PR 另依 sim 重校 NOVA skill（見下）。
- `deck-cleanse` 種子 4242 → **4243**：新牌堆下 4242 的 NOVA 沒有對玩家施控制，CLEANSE 沒有東西可清（自檢「ability CLEANSE never fired」）。4243 仍涵蓋誘餌吃下施法＋淨化。

| fixture | W10a 重錄 3 後（你 vs NOVA） | 合併＋重校後 |
|---|---|---|
| full | 5160 vs 1900 | 4910 vs 2910 |
| night | 2490 vs 2880 | 3745 vs 4020 |
| overclock | 6855 vs 3600 | 6925 vs 3440 |
| deck-tempo | 5360 vs 4500 | 4835 vs 4120 |
| deck-counter | 7230 vs 5270 | 6795 vs 5110 |
| deck-fake | 5096 vs 3474 | 6600 vs 2130 |
| deck-mix | 6310 vs 6080 | 7010 vs 4650 |
| deck-cleanse | 4500 vs 4370（種子 4242） | 2965 vs 5660（種子 4243） |
| deck-skim | 5954 vs 5197 | 6630 vs 4328 |

### sim（估計值；full、`--mirror --human`、2000 場、種子 20261018、校正玩家 0.7 / 0.60 s；easy／normal／hard／hell 勝率）
| 情境 | none | smart |
|---|---|---|
| 合併前（W10a 重錄 3） | 95.8／79.9／40.4／20.7 | 97.2／88.8／61.6／44.3 |
| 合併後、未重校 | 93.5／68.8／28.0／12.0 | 95.6／82.1／49.8／29.4 |
| 合併後、重校後 | **95.8／77.8／41.5／21.6** | 97.4／84.3／64.3／42.5 |

目標 full／none 94.5／77.7／40.6／20.5 ±3：重校後差 +1.3／+0.1／+0.9／+1.1，皆在範圍內（估計值）。
重校只動 NOVA `skill`：easy 0.44→0.40、normal 0.46→0.41、hard 0.60→0.52、hell 0.65→0.57（維持單調 easy ≤ normal < hard < hell）。原因：鬼牌＋Σ20 讓 NOVA 共鳴次數上升，NOVA 的 harmChance 在可共鳴的局面變多時受益比玩家多。
