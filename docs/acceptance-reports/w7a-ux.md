# W7a UX 驗收（獎勵連續領取／飄字翻轉／TIMESTOP 說明）

日期：2026-10-22  
環境：macOS／Node v22.23.1／Playwright Chromium（桌面 1280×800、手機 390×780）

## #1 多個目標獎勵連續 3 選 1

- `rewardQueue = ['FOG','FAKE','LOCK']`，按一次「領取目標獎勵」後：
  - 第 1 次：`目標達成 · 3 選 1（剩 3 次）`
  - 第 2 次：`目標達成 · 3 選 1（剩 2 次）`
  - 第 3 次：`目標達成 · 3 選 1`
- 每次選牌後直接開下一輪，不會先跳回結算；第 3 次選完 `#pickModal` 關閉、`#results` 顯示、領取按鈕移除。
- 單一目標與教學流程不受影響；`full-flow` 通過。

## #3 靠邊牌的飄字翻轉

- 在 390×780、四軌 A/S/D/F 展開後，對最左 A 與最右 F 各丟長文字 `×2 下一小節此軌得分加倍`。
- 最左：`--pop-x: 0%`（向右展開）；最右：`--pop-x: -100%`（向左展開）。
- 兩者 `getBoundingClientRect()` 都在 `#viewport` 寬度內，沒有被 `#pops` 的 `overflow: hidden` 切掉。
- 縮減動態（`prefers-reduced-motion: reduce`）也使用同一個 `--pop-x`。

## #4 TIMESTOP 清晰度

- 施放後 pill 顯示 `❄ 時停（只有你）· 剩 4 拍`，每拍遞減。
- 卡片說明改為「凍結你的牌面 1 小節：不落新牌、不算漏拍，可慢慢拍現有牌；NOVA 照常。」
- 費用維持 20；規則與 golden 不變。

## 鬼牌顯示（真小丑插畫＋0 哨兵修正）

- `num = 0` 只存在引擎內部，不是牌值。
- 新增 `BA.art.jokerSvg`（預設印刷風）與 `BA.artNeon.jokerSvg`（霓虹風）：三尖小丑帽、鈴鐺、面具臉、紅鼻子、鋸齒領。
- 主牌用 88px 小丑插畫；預知 NEXT 用 42px；NOVA 小牌用 24px。`★` 只留在主牌卡角當萬用記號。
- 三個位置都不再把 0 畫出來；`tests/browser/card-art.mjs` 檢查小丑 SVG、`鬼牌` 標籤與 `0` 不出現。

## 共鳴提示

- 3 軌顯示 `Σ = 10`；4 軌顯示 `Σ = 10／20`。
- 即時 Σ chip 仍只在連線時顯示；和聲計算機才顯示目標與鬼牌補點。

## 測試

- `npm test`：223/223 PASS。
- 瀏覽器：`feedback`、`personal-fx`、`full-flow`、`smoke`、`card-art`、`judge` PASS。
- `match-golden` 7/7 PASS（重擷差異見 `w7a-golden-diff.md`）。
