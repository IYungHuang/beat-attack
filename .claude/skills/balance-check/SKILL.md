---
name: balance-check
description: 檢查 Beat Attack 的數值平衡（NOVA 勝率、卡牌費用、金幣經濟、疊層門檻）是否偏離目標。要調整 src/config.js 的數值、新增或改動卡牌、或想知道某次改動有沒有讓難度漂移時使用。會跑 sim 並回報「模擬估計」，不會憑感覺下結論。
argument-hint: "[曲目 id，預設 full] [--cards <卡id,...>] [--2p]"
---

# 數值平衡檢查

用這個專案自己的模擬器驗證數值，不憑直覺判斷。**所有勝率都要標「模擬估計」**（真人試玩數據是 W5，還沒有）。

## 先決定檢查什麼

| 想檢查 | 做法 |
| --- | --- |
| NOVA 四級難度勝率 | 跑下面的標準 sim，對照目標 |
| 新卡或改過費用的卡 | 同上，再加 `--player-cards smart --loadout <卡,卡,卡>` |
| 金幣收支 | 讀 `CONFIG.coins`、`BA.matchCoins`，用結算分數範例手算每場收入（見 `docs/design/balance-v0.4.md` §14） |
| 雙人（W8）是否有先後手偏差 | `node tools/sim-2p.mjs --songs full,night,shells --seeds 400`，P1 勝率應落在 50%±5% |

## 標準 sim（和歷史數字可比）

```bash
node tools/sim-nova.mjs <曲> --mirror --human --player-cards none   # 無卡玩家
node tools/sim-nova.mjs <曲> --mirror --human --player-cards smart --loadout FOG,ABSORB,OVERDRIVE
```

- 預設 2000 場、種子 `20261018`，以 `--human` 的**校正玩家**（反應中位數約 0.60 s）那一列為準。**不要換場數和種子**，否則和歷史數字不可比。
- 曲目預設 `full`；`night`、`overclock`、`shells` 也看（`charts/<id>.js`）。
- 試算用 `--set hard.skill=0.6` 覆寫，**不要直接改 config 再跑**，確認後才改。

## 目標與容忍度

- 目標（`docs/design/balance-v0.4.md` §14，full／none，easy／normal／hard／hell）：**94.5／77.7／40.6／20.5 %**，容忍 **±3**。最近一次校正：95.8／79.9／40.4／20.7。
- 單調性（`tests/config.test.mjs` 鎖住）：`skill`、`castChance`、`harmChance` 必須 easy < normal < hard < hell，`delayMax` 遞減。
- 調整順序：**只調 `CONFIG.nova.<級>.skill`**（必要時 castChance）。不要為了湊勝率去改規則或卡牌費用。
- 新卡：用卡的玩家（`--player-cards smart`）對 hell 不應明顯偏離 ±3 以外；偏離就調費用或數值，不調 NOVA。

## 退化策略（degenerate）檢查

逐項問，答「是」就列入報告：
1. 有沒有一張卡或一種組合，費用 ≤ 能量回復速度卻能讓對手完全無法反應？（控制類卡看 `controlFx` 上限與 `controlImmuneSteps`）
2. 反制卡（ABSORB／MIRROR／DECOY／CLEANSE）全帶上，是否讓干擾卡完全失效？
3. NOVA 是否只靠一種卡贏（看 `nova-cast` 抽法與 `novaAi.js`）？
4. 能量是否永遠滿或永遠空？（Groove 初始 40、上限 100，成長只在 PvE）
5. 任何效果是否「看比分」？**不允許**（NOVA 不加追趕機制，W10a 定案）。

## 回報格式

```
# 平衡檢查：<範圍>（<日期>，<commit>）
資料來源：<跑了哪些指令、場數、種子、讀了哪些檔>
結論：HEALTHY｜CONCERNS｜CRITICAL ISSUES｜NOT ASSESSED
| 級別 | 目標 | 本次（模擬估計） | 差 | 判定 |
離群值／退化策略：…
建議（依優先序）：…
```

- 缺資料就寫 **NOT ASSESSED — NO DATA**，不要補一個「大概沒問題」。缺資料不算通過。
- 建議只提議，不直接改 `src/config.js`。要改時：先確認、改完重跑、把前後數字寫進 `docs/design/balance-v0.4.md` 與 `docs/handoff-construction.md`。
- 改了規則（不只是數值）會讓 golden 變動：fixture 重錄要獨立提交並附逐檔差異（`docs/acceptance-reports/`）。
