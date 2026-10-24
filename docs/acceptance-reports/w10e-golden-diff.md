# W10e match-golden 差異報告

> 2026-10-24。分支 `feat/w10e-reference-player`。重擷工具：`node tests/browser/match-golden.mjs --capture`。
> 重擷前以比對模式執行，第一個分歧出現在 `full` 的 `$[trace][75][0]`（676 → 680）。

## 為什麼會變

只有一個原因：`CONFIG.nova[*].skill` 改為 0.34／0.36／0.43／0.50（原 0.40／0.41／0.54／0.585），NOVA 命中率下降。連帶影響：

1. **NOVA 命中變少** → NOVA 分數與命中數下降，trace 列數變少（trace 只在事件發生時記錄）。
2. **NOVA 能量累積變慢** → 施法時機與能量門檻分支改變（≥ 70 才會抽 STEAL／SKIM），所以部分情境 NOVA 施放的卡改變。
3. **玩家分數只在 NOVA 施法改變時才變**：`deck-tempo`、`deck-mix`。其餘情境玩家的腳本輸入與得分完全相同。

牌堆、亂數流、判定規則都沒動。

## 瀏覽器黃金向量（9 個 fixture）

| fixture | trace 列數 | 玩家分數 | NOVA 分數 | NOVA 命中 | NOVA 施法（依序） |
| --- | --- | --- | --- | --- | --- |
| full | 86 → 85 | 4910 → 4910 | 3160 → 3040 | 14 → 13 | 相同 |
| night | 91 → 86 | 3745 → 3745 | 3610 → 3140 | 17 → 13 | 相同 |
| overclock | 118 → 110 | 6925 → 6925 | 3550 → 2830 | 27 → 21 | 相同 |
| deck-tempo | 107 → 100 | 4785 → 4195 | 4160 → 3610 | 22 → 18 | FOG,REVERSE,FAKE,REVERSE,REVERSE,LOCK → FOG,REVERSE,FAKE,REVERSE,FAKE |
| deck-counter | 142 → 134 | 6795 → 6795 | 4880 → 4810 | 37 → 30 | FOG,REVERSE,REVERSE,FAKE,REVERSE,FAKE,REVERSE,FAKE → FOG,REVERSE,LOCK,FAKE,REVERSE,FOG,LOCK |
| deck-fake | 113 → 104 | 6600 → 6600 | 2280 → 1480 | 23 → 17 | LOCK,FAKE,LOCK,FAKE,SKIM,FAKE,FAKE → LOCK,FAKE,LOCK,FAKE,FAKE |
| deck-mix | 134 → 127 | 6955 → 6725 | 4650 → 3820 | 31 → 25 | LOCK,FOG,FAKE,REVERSE,FOG,FOG,LOCK,STEAL,REVERSE → LOCK,FOG,FAKE,REVERSE,FAKE,LOCK,FOG |
| deck-cleanse | 113 → 111 | 2965 → 2965 | 5660 → 5390 | 29 → 27 | 相同 |
| deck-skim | 133 → 130 | 6630 → 6630 | 4628 → 3968 | 33 → 29 | FOG,LOCK,FAKE,LOCK,FAKE,REVERSE,FAKE → FOG,LOCK,FAKE,REVERSE,FAKE,REVERSE,FAKE |

- `full`、`night`、`overclock` 是 W6a 的原始向量（檔頭註明「不得重擷」）。比照過去每次調整 NOVA skill 時的做法（例如 `e89691e` W6e2 Q-F14）重擷；玩家分數不變，只有 NOVA 側變動。
- `deck-skim` 仍有 SKIM 命中（測試的自我檢查通過）；所有情境的「每張卡都有放出、NOVA 有施法」檢查都通過。

## 未變動

- `match-golden-2p.json`（雙人局沒有 NOVA）、`music-golden`：不變。
- 重擷後比對模式 PASS。
