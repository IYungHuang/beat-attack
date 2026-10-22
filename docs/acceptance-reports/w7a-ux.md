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

## 鬼牌顯示（手繪小丑帽資產＋0 哨兵修正）

- `num = 0` 只存在引擎內部，不是牌值。
- 卡面主圖改用製作人提供的手繪小丑帽：`assets/art/joker-hat.png`（309×360、透明底 RGBA）。
- 主牌顯示 100×112、預知 NEXT 40×46、NOVA 小牌 24×28；以 `object-fit: contain` 保留帽型。
- `★` 只留在主牌卡角當萬用記號；手刻 `BA.art.jokerSvg`／`BA.artNeon.jokerSvg` 保留為缺圖 fallback。
- 三個位置都不再把 0 畫出來；`tests/browser/card-art.mjs` 檢查圖片載入（`naturalWidth > 0`）、`鬼牌` 標籤與 `0` 不出現。
- 另修掉牌面層的 0：鬼牌殘影（`num = 0`）先前會被雙生／陷阱偽裝／FAKE 覆蓋複製成一張正常牌或陷阱牌的 `num`，現在只以一般牌當偽裝底；`tests/deal.test.mjs` 的多譜面／多種子不變量守住。

## #5 牌面下方顯示（NEXT／戰鬥飄字）

- `NEXT` 預知小卡移到牌面下方、軌道標頭右側；不再浮在牌的上方。
- 戰鬥飄字移到牌面下緣外，動畫往下離場；同軌飄字出現時，NEXT／軌道標頭暫時讓位，避免文字疊在一起。
- 功能卡（能力卡）的卡名與施放結果也走同一套下方規則：全域能力卡文字放在所有牌面下緣外，所有軌道的 NEXT／軌道標頭在這 0.9 秒內讓位；一般共鳴／系統提示仍維持牌面上方。
- 三種 3D 版面（SPREAD／STAGGER／DRIFT）都檢查：NEXT 在 card bottom 之下、不壓 dock／法則提示，戰鬥與功能卡飄字也在牌面下方；全域系統提示仍在牌面上方。
- `tests/browser/under-card.mjs` 為此新增的瀏覽器回歸。

## 共鳴提示

- 3 軌顯示 `Σ = 10`；4 軌顯示 `Σ = 10／20`。
- 即時 Σ chip 仍只在連線時顯示；和聲計算機才顯示目標與鬼牌補點。

## 換牌可讀性（掉幀補牌／兩軌版面）

- 兩軌段落不再沿用三軌版面的 `-330／0` 位置，改用置中的 `-150／+150`（SPREAD／FOUR），STAGGER／CONVERGE／DRIFT 也補上兩軌位置。
- 主執行緒掉幀或切分頁回來時，排程可能一次補消化多個逾期落點。現在同一幀只保留每軌最後一張；事件時間超過 200ms 的逾期牌直接定位，不播 `.34s` 入場動畫，避免 2～3 張牌在 300ms 內連續閃換。
- 正常換牌仍保留原本的入場／前牌退場動畫；不動譜面、密度、判定或平衡。
- 對局中關閉背景 3D 的故障後處理（`renderGlitch` 的 framebuffer copy + fullscreen pass）；它在 Retina／M1 Pro 實測會造成 208ms 長任務，正好對應「偶爾一次補好幾張」。
- 後續（fix/glitch-perf）：對局中恢復故障後處理。`FramebufferTexture` 改在主題切換／resize／畫質切換時預配置，shader 預編譯（`compileAsync`），並在下一幀以強度 0 預熱一次 copy＋pass；觸發時不再配置或編譯。量測工具：`tools/glitch-perf.mjs`、`tools/glitch-first.mjs`；回歸：`tests/browser/glitch-ingame.mjs`。
- `tests/browser/deal-catchup.mjs` 為此新增的瀏覽器回歸。

## 測試

- `npm test`：247/247 PASS。
- 瀏覽器：`deal-catchup`、`under-card`、`feedback`、`card-art`、`new-cards --no-shots`、`match-golden`、`deal`、`bpm`、`music-golden`、`track-buffer` PASS。
