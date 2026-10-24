# W10d match-golden 差異報告

> 本文件累積 W10d 各步驟的 golden 重錄差異；每次重錄都是獨立提交。
> 2026-10-24。分支 `feat/w10d-card-balance`。重擷一律用既有工具：
> `node tests/browser/match-golden.mjs --capture`、`UPDATE_GOLDEN=1 node --test tests/two-player-golden.test.mjs`。

## 步驟 2：LOCK 費用 35 → 30

> 重擷前先以比對模式執行，確認第一個分歧出現在 `deck-counter` 的 `$[trace][15][4]`（玩家能量 15 → 20）。

### 為什麼會變

`CONFIG.abil.LOCK.cost` 由 35 降為 30，效果不變（鎖 1 軌 16 步）。連帶影響：

1. **玩家放 LOCK 後能量多 5**：腳本化玩家每 4 小節依序嘗試用卡，LOCK 降價後可用能量增加，`deck-counter` 多放一次 STEAL。
2. **NOVA 放 LOCK 後能量多 5**：NOVA 的施法決策會看能量（≥ 70 時 20% 抽 STEAL／SKIM），因此不只 LOCK 的時機，連帶改變後續抽到的卡（`deck-fake` 的 FOG → SKIM）。
3. 其餘亂數流、牌堆、判定規則都沒動。

### 瀏覽器黃金向量（9 個 fixture）

| fixture | trace | 玩家分數 | NOVA 分數 | 第一個差異 | 說明 |
| --- | --- | --- | --- | --- | --- |
| full | 86 → 86 | 4910 → 4910 | 3160 → 3160 | — | 不變 |
| night | 91 → 91 | 3745 → 3745 | 3610 → 3610 | — | 不變 |
| overclock | 118 → 118 | 6925 → 6925 | 3550 → 3550 | — | 不變 |
| deck-tempo | 109 → 109 | 4785 → 4785 | 4160 → 4160 | `trace[95][9]` NOVA 能量 32 → 37 | 只有 NOVA 能量 +5，之後回到 100 |
| deck-counter | 142 → 142 | 6795 → 6795 | 4880 → 4880 | `trace[15][4]` 玩家能量 15 → 20 | 玩家多放一次 STEAL（第 191 步） |
| deck-fake | 113 → 113 | 6600 → 6600 | 2280 → 2280 | `trace[3][9]` NOVA 能量 25 → 30 | NOVA 第 512 步的施法由 FOG 變成 SKIM（能量門檻分支） |
| deck-mix | 133 → 134 | 7010 → 6955 | 4650 → 4650 | `trace[8][9]` NOVA 能量 33 → 38 | NOVA 多放 STEAL（第 655 步）與 REVERSE（第 672 步），最終能量 60 → 38 |
| deck-cleanse | 113 → 113 | 2965 → 2965 | 5660 → 5660 | — | 不變 |
| deck-skim | 133 → 133 | 6630 → 6630 | 4628 → 4628 | `trace[35][9]` NOVA 能量 36 → 41 | 只有 NOVA 能量 +5 |

### 雙人局黃金向量（`match-golden-2p.json`）

| 情境 | 事件雜湊 | 最終狀態 | 說明 |
| --- | --- | --- | --- |
| full-mix | 變 | 不變 | 玩家放 LOCK 後能量 +5（`trace` 第 12、13、24、25、26、36、37 列），最後能量同為 83 |
| night-steal | 不變 | 不變 | 此局沒有放 LOCK |
| full-steal-absorb | 不變 | 不變 | 此局沒有放 LOCK |

### 判讀

- 9 個瀏覽器 fixture 中 5 個有差異，全部可追溯到 LOCK 降價造成的能量差；4 個完全不變。
- 分數只有 `deck-mix` 變（7010 → 6955），原因是 NOVA 多放兩張干擾卡；其餘分數不變。
- 沒有非預期的欄位或牌堆變化；重擷後比對模式 PASS。

## 步驟 4：TIMESTOP 費用 25、每場最多 3 次、凍結期間 NOVA 不得分

> 重擷前以比對模式執行，第一個分歧出現在 `deck-tempo` 的 `$[trace][10][4]`（玩家能量 19 → 14）。

### 為什麼會變

1. **費用 20 → 25**：腳本化玩家每 4 小節輪流用卡，`deck-tempo` 的 TIMESTOP 變貴，第 256 步的 FORESIGHT 因此放不出來。
2. **每場最多 3 次**：`deck-tempo` 原本在第 128、320、512、704 步各放一次 TIMESTOP；第 4 次（704）現在被拒絕，不扣能量。
3. **凍結期間 NOVA 不得分**：只影響「人類對 NOVA 且 TIMESTOP 生效中」的計分；這 9 個 fixture 的腳本玩家沒有在 NOVA 凍結期間讓 NOVA 得分，所以分數不變。
4. **side 新增 `stopUses`**：所有狀態快照多一個欄位，雙人局 3 個情境的 `snapshotHash` 都會變（即使沒放 TIMESTOP）。

### 瀏覽器黃金向量（9 個 fixture）

| fixture | trace | 玩家分數 | NOVA 分數 | 說明 |
| --- | --- | --- | --- | --- |
| full | 86 → 86 | 4910 → 4910 | 3160 → 3160 | 不變 |
| night | 91 → 91 | 3745 → 3745 | 3610 → 3610 | 不變 |
| overclock | 118 → 118 | 6925 → 6925 | 3550 → 3550 | 不變 |
| deck-tempo | 109 → 107 | 4785 → 4785 | 4160 → 4160 | 第 256 步少放 FORESIGHT、第 704 步 TIMESTOP 被上限拒絕；最終能量 80 → 100 |
| deck-counter | 142 → 142 | 6795 → 6795 | 4880 → 4880 | 不變 |
| deck-fake | 113 → 113 | 6600 → 6600 | 2280 → 2280 | 不變 |
| deck-mix | 134 → 134 | 6955 → 6955 | 4650 → 4650 | 不變 |
| deck-cleanse | 113 → 113 | 2965 → 2965 | 5660 → 5660 | 不變 |
| deck-skim | 133 → 133 | 6630 → 6630 | 4628 → 4628 | 不變 |

### 雙人局黃金向量（`match-golden-2p.json`）

| 情境 | 事件雜湊 | 快照雜湊 | 最終狀態 | 說明 |
| --- | --- | --- | --- | --- |
| full-mix | 變 | 變 | 不變 | P2 的 TIMESTOP 貴 5 能量（`trace` 第 12～15、24～27、36～38 列），最終能量同為 93 |
| night-steal | 不變 | 變 | 不變 | 只有 `stopUses` 欄位造成快照差異 |
| full-steal-absorb | 不變 | 變 | 不變 | 只有 `stopUses` 欄位造成快照差異 |

### 判讀

- 9 個瀏覽器 fixture 只有 `deck-tempo` 變，且分數不變；差異來自 TIMESTOP 變貴與次數上限。
- 雙人局的事件流只有 `full-mix` 變（P2 放 TIMESTOP 的能量差）；3 個情境的快照都因新增 `stopUses` 而變。
- 沒有非預期的牌堆或判定變化；重擷後比對模式 PASS。
