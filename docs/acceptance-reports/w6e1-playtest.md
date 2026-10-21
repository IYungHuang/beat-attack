## 驗收報告：W6e1 個人化效果試玩（2026-10-21，main @ 68eeb70＋TIMESTOP 費用調整）

> 試玩與首輪自動測試在 `abbdd5e` 進行；結束後 rebase 到 `68eeb70`（W6e2／W6f），重擷 deck-tempo golden 並重跑測試。

環境：macOS 15（darwin）／Node v22.23.1／Chrome 152（Electron 44.4.5，OpenCode 內建瀏覽器）
對局：`http://localhost:8000/?seed=153`、赤道脈動（125 BPM、49 小節）、NOVA 普通、卡組＝時停／超頻／強制電弧
方法：節奏輸入由頁面內的自動拍牌器代打（只拍合法目標：雙生／當前法則／特效卡，陷阱跳過），能力和共鳴在小節邊界觸發；證據取自畫面文字、DOM class 與 80 ms 取樣時間戳。手感與聽感由製作人判斷。

### 自動測試
- `npm test`：pass 214 / fail 0（rebase 後；首輪為 201）
- `match-golden`：7 個 fixture 全 PASS；deck-tempo 因 TIMESTOP 20 與 rebase 重擷（只有玩家能量欄改變，分數／步數／命中不變）
- `personal-fx`、`deal`、`nova`、`match-bot`、`linkhold`、`sim-consistency`、`tick-raf`、`cast-warning`、`latency`：PASS
- 平衡模擬 `sim-nova full --mirror --human --players 0.7:0.6:0.3,0.6:0.7:0.3`：勝率與改動前相同（92.7 / 78.0 / 38.8 / 20.2%；66.9 / 42.6 / 9.9 / 4.0%）

### 手動試玩（製作人）
- #1 TIMESTOP ✅ 標籤「❄ 時停（只有你）」、`#camera.frozen` 連續約 1.9 秒（1 小節）；凍結期間連擊不變（6→6、另一場 8→8）、0 MISS、分數停住，解凍後照常累加；NOVA 面板照常。
- #2 OVERDRIVE ✅ 標籤「超頻 ×1.5」；連擊 25 時一般 PERFECT +525，超頻中 +788（×1.5），結束後回 +525；落牌密度不變。
- #3 ×2 特效牌 ✅ 拍到 DOUBLE 卡→「×2 下一小節此軌得分加倍」；該軌下一小節 `dbl-armed`→`dbl`；命中跳出「×2 PERFECT +600」（同連擊區間一般 +300，同小節其他軌 +315）＝精確 ×2。製作人判定：**有感**。
- #4 FORCELINK ✅ 施放後 30 ms 內「跨軌共鳴 同色 +630」；牌面沒有停一拍（落牌間隔維持 0.24–1.4 秒）。
- #5 副歌連線段 ✅ 進入連線段出現「⚡ 電弧連線中」與 whoosh；停 1 拍由 `linkhold` 測試鎖定。製作人判定：**OK**。
- #6 整體 —— FORCELINK 變弱：**可接受**；TIMESTOP 價值：**只值 20 能量**（已將 `src/config.js` 費用 35→20，並同步 `docs/design/evolution.md`、文件與 deck-tempo golden）；normal 難度：本場為自動拍牌器代打（20,668 : 2,570、S、98%、漏拍 0），**不足以代表人體感**，依平衡模擬 normal 勝率 78.0% 觀察。

### 其他觀察
- 自動拍牌器在整場出現 1 次「拍錯 −100」（把非目標卡拍掉），與遊戲規則無關；正式玩家不會依此判定。
- 試玩用的瀏覽器存檔曾臨時授予時停／超頻／強制電弧三張卡（原始存檔已備份），僅為本次試玩設置。
- 既有的 Rapier 初始化 deprecation warning 未處理（依指示先不改）。
