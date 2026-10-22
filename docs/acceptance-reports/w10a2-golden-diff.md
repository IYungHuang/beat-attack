# W10a2 match-golden 差異報告

> 2026-10-22。以既有工具 `node tests/browser/match-golden.mjs --capture` 重擷 9 個 fixture（PM Q9 裁定接受）。重擷前先以比對模式執行，確認在 `full` 的 `$[trace][65][1]`（20 → 8）第一次分歧。

## 為什麼會變

1. **NOVA 拍鬼牌**（§3）：`novaAi.onDeal` 在鬼牌落下時多取一次 `nova-deal` 亂數，且可能多排一個拍牌決策 → NOVA 分數、命中數、後續施法時機改變。
2. **NOVA skill**：hard 0.52 → 0.54、hell 0.57 → 0.585（只影響用到這兩檔的 fixture）。
3. **TIMESTOP 結束獎勵**（§5）：`deck-tempo` 每 4 小節施放 TIMESTOP，結束時回升 1 層（影響疊層計量，不影響計分公式）；新增 `stopReward` 欄位進快照。
4. `jokerTrap` 移除：行為不變。

腳本化玩家的輸入不變，所以多數 fixture 只有 `rival`（NOVA）欄位變化。

## 差異（final 欄位，舊 → 新；trace 列數、events 數）

| fixture | trace | events | final 變化 |
| --- | --- | --- | --- |
| deck-cleanse | 113 → 113 | 103 → 103 | 無變化 |
| deck-counter | 141 → 142 | 129 → 129 | rival: {"score": 5110, "combo": 2, "energy": 100, "hits": 37, "lates": 0, "harmonies": 3} → {"score": 4880, "combo": 2, "energy": 100, "hits": 37, "lates": 0, "harmonies": 3} |
| deck-fake | 111 → 113 | 115 → 115 | rival: {"score": 2130, "combo": 4, "energy": 31, "hits": 22, "lates": 0, "harmonies": 1} → {"score": 2280, "combo": 4, "energy": 51, "hits": 23, "lates": 0, "harmonies": 1} |
| deck-mix | 133 → 133 | 125 → 125 | 無變化 |
| deck-skim | 132 → 133 | 130 → 130 | rival: {"score": 4328, "combo": 2, "energy": 100, "hits": 31, "lates": 0, "harmonies": 3} → {"score": 4628, "combo": 2, "energy": 100, "hits": 33, "lates": 0, "harmonies": 3} |
| deck-tempo | 105 → 109 | 107 → 108 | extra: {"casts": [[48, "nova", 0, "FOG", "hit"], [240, "nova", 0, "REVERSE", "hit"], [320, "nova", 0, "FAKE", "hit"], [528, "nova", 0, "FAKE", "hit"], [592, "nova", 0, "FOG", "hit"], [656, "nova", 0, "LOCK", "hit"]], "abilities": [[64, "FORESIGHT"], [128, "TIMESTOP"], [192, "FORCELINK"], [256, "FORESIGHT"], [320, "TIMESTOP"], [384, "FORCELINK"], [448, "FORESIGHT"], [512, "TIMESTOP"], [576, "FORCELINK"], [640, "FORESIGHT"], [704, "TIMESTOP"]]} → {"casts": [[48, "nova", 0, "FOG", "hit"], [240, "nova", 0, "REVERSE", "hit"], [320, "nova", 0, "FAKE", "hit"], [400, "nova", 0, "REVERSE", "hit"], [528, "nova", 0, "REVERSE", "hit"], [656, "nova", 0, "LOCK", "hit"]], "abilities": [[64, "FORESIGHT"], [128, "TIMESTOP"], [192, "FORCELINK"], [256, "FORESIGHT"], [320, "TIMESTOP"], [384, "FORCELINK"], [448, "FORESIGHT"], [512, "TIMESTOP"], [576, "FORCELINK"], [640, "FORESIGHT"], [704, "TIMESTOP"]]}；misses: 7 → 8；rival: {"score": 4120, "combo": 3, "energy": 100, "hits": 18, "lates": 0, "harmonies": 4} → {"score": 4160, "combo": 6, "energy": 100, "hits": 22, "lates": 0, "harmonies": 3}；score: 4835 → 4785 |
| full | 83 → 86 | 104 → 104 | rival: {"score": 2910, "combo": 3, "energy": 100, "hits": 12, "lates": 0, "harmonies": 3} → {"score": 3160, "combo": 4, "energy": 100, "hits": 14, "lates": 0, "harmonies": 3} |
| night | 91 → 91 | 94 → 94 | rival: {"score": 4020, "combo": 3, "energy": 100, "hits": 16, "lates": 0, "harmonies": 5} → {"score": 3610, "combo": 2, "energy": 100, "hits": 17, "lates": 0, "harmonies": 4} |
| overclock | 116 → 118 | 126 → 126 | rival: {"score": 3440, "combo": 2, "energy": 100, "hits": 26, "lates": 0, "harmonies": 2} → {"score": 3550, "combo": 2, "energy": 100, "hits": 27, "lates": 0, "harmonies": 2} |

## 判讀

- 7／9 個 fixture 變了，`deck-cleanse`、`deck-mix` 完全不變（該局無 NOVA 可拍的缺口鬼牌）。
- NOVA 分數變化 −410～+300，命中數 +0～+4；方向不一：多拍到鬼牌會加分，但亂數流後移會改動後續拍牌與施法（例如 `deck-tempo` 的 NOVA 施法序列由 FAKE／FOG 變成 REVERSE）。
- 玩家分數只有 `deck-tempo` 變（4835 → 4785、漏拍 7 → 8），原因是 NOVA 施法序列改變（REVERSE 取代 FAKE），不是 TIMESTOP 獎勵本身。
- 無非預期欄位變化；重擷後比對模式 PASS。
