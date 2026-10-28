# Beat Attack! 接手文件（Handoff）

> 寫給接手的人（或下一個 AI 工作階段）。目標：讀完這一份就能跑起來、改得動、知道哪些坑與哪些事還沒決定。
> 最後更新：2026-10-28（§2 下一步、§3 Node 版本與測試指令、§10 測試數）· 狀態基準：`main`（已推送）
>
> **接手本輪施工請先讀 [handoff-successor.md](handoff-successor.md)**；**2026-10-21 起的施工排程與進度請看 [handoff-construction.md](handoff-construction.md)**；本文件部分內容已過時，將於該排程的 W4 更新。

## 1. 這是什麼

《Beat Attack! 節拍心臟病》：音樂節奏 × 心臟病（搶拍）卡牌原型。玩家在 3D 多軌牌桌上看牌依音樂落下，辨識「雙生／法則」牌並搶拍，連擊會疊上樂器層，失誤會抽掉；可與 AI 對手 NOVA 同場較勁、互相干擾；有教學、能力卡構築、商城、選曲。目前是**瀏覽器原型**，音樂以即時合成為主；共 11 首對戰曲，其中 8 首（abyssal、echo、equator、goal、neural、redline、shells、tempest）搭配 `assets/music/*.mp3` 音檔，其餘 3 首（full、night、overclock）為純合成。圖像是程式／CSS 佔位，卡面與場景已有向量插畫與 3D 場景。

## 2. 目前狀態（重要）

| 項目 | 狀態 |
| --- | --- |
| 已完成 | v0.4（搶拍判定、疊樂器層、共鳴停牌、色弱紋路、編譜工具、構築演化「設計文件」）＋選曲畫面；之後 NOVA 四級（v0.5–v0.7）、公平發牌（v0.6）、3D 場景與 11 首曲目；2026-10 施工進度見 `handoff-construction.md` |
| 試玩 | Yung 試玩過一次：能進行對戰；**難度偏高**（普通幾乎等於困難）。尚無其他真人試玩，所有數值仍是估計 |
| Git | 主線是 `main`（`feature/3d-scene-overhaul` 已於 PR #16 合併回 `main`）；之後每個工作包一條分支、一個 PR（見 `handoff-construction.md`）。`spike/backing-track`（背景曲實驗，不採用）仍留在 GitHub。Remote：`https://github.com/IYungHuang/beat-attack`（私有） |
| 下一步 | 以 `docs/handoff-construction.md` §3 總表為準（2026-10-28：W11～W13 已合併 #105／#106；W9 伺服器加固 #96 已合併，下一步真機試玩；W14 等製作人確認奧義鍵 `R`；B6 指引 `docs/construction/b6-guidance.md` 待裁決 Q-S1，W14b 前須先修）。待辦清單見 `docs/backlog.md`「2026-10-22 更新」表（N1、N2、N4～N8、B5、B6）；B1–B4、N3（W10b #53）、N7（W13 #106）已完成 |
| 另有紀錄 | `docs/design/v0.4-backlog.md`（延後項與裁決）、`docs/progress-report.md`（版本進度與 P2／P3） |

## 3. 怎麼跑

- 執行：用瀏覽器直接開 `index.html`（`file://`，無需伺服器；已用 Chrome 驗證，其他瀏覽器沒測過）。
- 要玩對戰須先完成教學 1、教學 2（`對戰／構築／商城` 在完成前是灰的，這是設計）。
- 單元測試：`npm test`（含 `server-*` 伺服器測試，約 1 分鐘）。**Node 版本注意**：
  - **Node 22+**：`npm test` 直接可用。
  - **Node 20**：`npm test` 的引號 glob（`"tests/*.test.mjs"`）要 Node 21+ 才會展開，Node 20 會回報找不到檔案、**但 npm 仍以 0 結束**（看起來像通過）；而且 `server-bots`／`server-latency`／`server-lobby` 需要全域 `WebSocket`。請改用
    `node --experimental-websocket --test tests/*.test.mjs`（不加引號，交給 shell 展開）。沒加旗標會有 7 項失敗且測試程序掛住不結束。
  - 是否改 `package.json`（`engines` 或 `test` 指令）列為待決 Q-S9（`docs/construction/b6-guidance.md`）。
- 瀏覽器測試（Playwright／Chromium）：逐檔執行 `node tests/browser/<name>.mjs`。`npm run test:browser` 會跑全部，含約 6–10 分鐘的 `full-flow.mjs`（教學→構築→整場對戰→結算→商城），平常**不要整套跑**。
- 首次使用：`npm install`，再 `npx playwright install chromium`。若無法下載瀏覽器，可設 `PW_CHROMIUM=<Chrome 執行檔路徑>`（例如 `/usr/bin/google-chrome`；見 `tests/browser/helpers.mjs`）。
- 不要直接改 localStorage 存檔（會被判成篡改，見 B6）；測試或驗收要注入狀態時，改完記得重算 `_ck`。
- 編譜工具：用瀏覽器開 `tools/chart-editor.html`。
- NOVA 數值模擬：`node tools/sim-nova.mjs [曲目 id]`。

## 4. 專案結構

```
index.html          遊戲本體（單一檔案，整段腳本包在 IIFE 內，約 6700 行）
src/                純邏輯，UMD（瀏覽器掛 window.BA，Node 用 require）
  deal.js             BA.createDealer：種子牌堆（mulberry32）、法則保底、陷阱上限、偽訊號覆蓋（v0.6）
  config.js           BA.CONFIG：所有可調數值（判定窗口、疊層門檻、NOVA 四級、目標、選曲動畫、能力卡費用、金幣公式…）
  judge.js            搶拍判定 perfect / good / late
  layers.js           連擊→疊層等級、降層時間表
  feedback.js         14 種回饋事件的資料表（音效／視覺／閃光）
  music.js            每首曲子的音樂參數（和弦、根音、音階、鼓型、旋律動機）
  chart.js            譜面驗證 validateChart、chartToJs、chartDuration、chartDensity
  cover.js            程式生成的 SVG 封面
charts/             譜面資料（純資料）
  manifest.js         列出要載入的譜面檔；新增曲子在這裡加一行
  full.js night.js overclock.js   三首對戰曲（霓虹心跳／夜行／超頻）
  practice.js         教學用練習曲（不出現在選曲）
tools/              chart-editor.html、sim-nova.mjs、make-click-wav.mjs
tests/              *.test.mjs（單元）、browser/*.mjs（Playwright）、fixtures/
docs/               HANDOFF.md、backlog.md、progress-report.md、design/、superpowers/{specs,plans}
```

## 5. 架構重點

- **音樂與牌的關係：** 音樂是即時合成。每個「段落」有鼓型、墊音、riser；4 條牌軌（A/S/D/F，對應 bass／lead／arp／vox 四種合成樂器）依譜面的 `deal` 型落牌並發聲。落牌密度由譜面固定，**連擊與失誤不得改變密度**，只能疊／抽樂器層（5 個合成疊層，連擊門檻 2/4/6/9/13，D1／W4）。
- **譜面格式：** `{ id, bpm, sections[], meta?, music?, audio? }`。`sections[].deal` 是「軌 → 每小節的 16 分音符步數陣列」，依小節循環。`meta`：曲名、難度 1–5、主題色（`theme.primary/secondary/motif`＝`pulse|night|bolt`）、可選 `goal`、`cover`（圖片路徑，已支援但尚無圖）。`music`：`chords`（4 組）、`roots`（4 個）、`scale` 都是 **MIDI 音高**（不是度數）、`kit`（`straight|syncopated|fourfloor`）、可選 `motif`（`scale` 的索引）。細節與驗證規則看 `src/chart.js`。
- **載入譜面：** `charts/manifest.js` 列檔名，一段同步內嵌腳本用 `document.write` 載入（`file://` 下不能 fetch）。**chart.id 必須等於檔名（不含 .js）**，否則該曲被略過並 console.error。選曲清單只收有 `meta` 的有效譜，排除 `practice`。
- **存檔：** `localStorage` 鍵 `beat-attack-proto-v03`（沿用舊名以相容舊存檔）。欄位：`coins, owned, loadout, starter, tut1, tut2, cbSafe, novaLevel, bestScores{id:分數}（不分難度的最高分）, bestByLevel{id:{easy,normal,hard,hell}}（W4 新增；舊存檔沒有難度資訊的最高分一律視為 normal）, lastSong`。載入用 `Object.assign(freshProfile(), …)`，新增欄位要給預設值以相容舊存檔。最高分只存在該瀏覽器。
- **對戰流程：** 主選單 `#mMatch` → 選曲（`#songSelect`，3D 卡片）→ 構築（選 3 張能力卡）→ `#btnStart` → `startMatch(chartId)` → 結算（`finish()` 以該曲目標判定、更新最高分）。
- **判定：** 以牌出現到拍下的反應時間（音訊時鐘）分級：≤960 ms Perfect（×1.5）、≤1920 ms Good、更慢＝漏拍（連擊歸零）。NOVA 的拍擊同樣受 `judge.goodMs` 限制。對戰另有依 NOVA 難度的同軌最短間隔 `laneGapMs`（v0.7，見 `docs/design/balance-v0.4.md` §12）。
- **共鳴停牌：** 連線開始時該拍不落新牌（`state.holdUntil`），音樂與時間軸不停。
- **NOVA：** 命中率／施法機率／共鳴機率（`harmChance`）／反應延遲四級（easy／normal／hard／hell）在 `BA.CONFIG.nova`；能力卡費用與 OVERDRIVE 數值在 `BA.CONFIG.abil`（W6e1 起 OVERDRIVE／DOUBLE／TIMESTOP／FORCELINK／LINK 牌都只影響自己，REST 全局；見 `docs/construction/w6e1-guidance.md`）、金幣公式在 `BA.CONFIG.coins`（`BA.matchCoins`）；NOVA 與玩家共用同一組落牌步數，因此受玩家時停／休止／倍速／超頻影響。
- **發牌（v0.6）：** `src/deal.js` 的 `BA.createDealer`：每局一個種子（結算畫面顯示、`?seed=` 可固定），玩家與 NOVA 拿同一副牌（同牌、同軌、同時機）；法則保底（7 張內／切換後 4 張內／1.5 小節內必出目標）與陷阱上限，數值在 `BA.CONFIG.deal`。偽訊號只是單邊覆蓋。見 `docs/design/balance-v0.4.md` §11。
- **回饋層：** `fireFeedback(事件id)`，資料來自 `src/feedback.js`，設計依據 `docs/design/feedback-matrix.md`。

## 6. 測試方法與注意事項（坑）

- **IIFE 與測試：** `index.html` 的腳本包在 IIFE 內，瀏覽器測試用 `tests/browser/helpers.mjs` 的 `launchGame()`，它把頁面副本的外層包裝剝掉，讓測試能直接用 `state`、`slap`、`startSong`、`songList` 等名稱。**真實檔案沒有這些全域**；`tests/browser/real-file.mjs` 與最終審查時的手動腳本是唯二載入真實檔案的測試。
- **黃金測試：** `tests/browser/music-golden.mjs` 以固定亂數逐筆比對 `full` 前 24 小節的所有音訊呼叫與事件（`tests/fixtures/music-golden-full.json`，約 512 KB）。改動音樂引擎、`drums`、`playInst`、`playLayers` 時它是第一道防線；`full` 不加 `music` 時聲音必須與 v0.4 完全相同。
- **headless 音訊：** 測試用 `--autoplay-policy=no-user-gesture-required --disable-audio-output`；音訊時鐘在本機音訊裝置卡住時可能停住，測試一律以頁內 `audio.ctx.currentTime` 取樣，不要用牆鐘門檻。
- **已知不穩：** `full-flow.mjs` 曾有一次手機版教學 1 未結束，原因不明、後來未重現；測試輸出的 rAF 幀間隔（約 32–46 ms）是 headless 軟體 3D，不代表實機。
- **模擬器是複製品：** `tools/sim-nova.mjs` 複製了遊戲的規則（落牌、NOVA 行為、計分）；改遊戲規則後要手動同步，並重跑校準（`docs/design/balance-v0.4.md`）。
- **沒人聽過的東西：** 兩首新曲的鼓型（`syncopated`、`fourfloor`）與旋律動機、五個合成疊層的混音，都只過自動檢查，沒有人用耳朵驗證。
- **spike-audio/：** 本機未追蹤、被 `.gitignore` 忽略的資料夾，放 Yung 的音檔實驗素材，**不要提交**。

## 7. 已做過的決定（不要重複討論，除非 Yung 提起）

- 音樂維持**合成**；真音樂當背景曲的實驗（分支 `spike/backing-track`，報告在該分支的 `docs/spike-backing-track-report.md`（`main` 上沒有這個檔案））同步沒問題但效果不佳，Yung 決定不採用，之後自己另開分支研究。
- 超過 5 層但只有少數真實分軌時，多的層維持合成音色。
- `src/*.js` 拆檔（不再是單一檔案）已被接受。
- 遲到（拍太慢）算漏拍；失誤時所有疊層一起由上往下淡出。**（2026-10 D1 已推翻「失誤全部淡出」：改為失誤退 1 層、STEAL 退 2 層，疊層計量與計分連擊分開；門檻已於 W4 改為 2/4/6/9/13，退層規則於 W6 實作，在那之前現行行為仍是全部淡出。）**
- 簡單級 NOVA 要讓弱玩家（命中率 0.6）也有五成以上勝率。（W4：easy／normal 再放寬，見 `balance-v0.4.md` §14。）
- NOVA 沒有 Perfect 加成；共鳴計分為 500 + 連擊×10、連擊 +1（與玩家一致，W4 起）。
- 每曲目標：得分目標對命中率 0.8 的玩家 70–85% 能達成；共鳴條件讓達標比例隨難度遞減。
- 兩個豁免的音效細節：`castReceived` 低通壓低、`harmony` 增益。

完整的裁決紀錄（含理由與代價）見 `docs/design/v0.4-backlog.md`。

## 8. 待決與風險

1. **難度太高**（Yung 回饋）：普通幾乎等於困難；見 `docs/backlog.md` B2（改 4 級）。另有判定窗口 600 ms、三連共鳴目標（命中率 0.8 的玩家只有約 4–8% 達成）兩個旋鈕待指定。
2. 四項新需求（B1–B4）都有「要先決定的事」，需 Yung 回答。
3. 低階 Android 的 CSS 3D 效能沒測過；手機直向牌桌版面（牌小、面板遮牌）是 P3 項目。
4. 進度只存在瀏覽器；伺服器存檔、帳號、真人連線、遊玩數據紀錄、5–8 人內部試玩都未做（進度報告的 P2／P3）。
5. 構築演化只有設計文件（`docs/design/evolution.md`），沒有程式；其中數值護欄需要「會用能力卡的玩家」模擬才能驗證，現行模擬器的玩家不用能力卡。

## 9. 這個專案怎麼被做出來的（流程備忘）

- 兩輪都走「設計文件 → 施工計劃 → 每個任務一個新的 subagent 實作＋獨立審查 → 整分支最終審查」。文件在 `docs/superpowers/specs/` 與 `plans/`。
- 模型分派：機械式、規格寫得很細的任務用較低階模型；需要判斷或高風險的任務用 sonnet／opus，審查者不低於 sonnet。
- 逐任務的審查與裁決紀錄在 `.superpowers/sdd/<計劃名>/progress.md`（**已被 `.gitignore` 忽略，只在原本那台電腦上**）。重點內容已整理進 `docs/design/v0.4-backlog.md`，遺失 ledger 不影響接手。
- 要再走一輪同樣流程：先對 `docs/backlog.md` 的項目逐項確認「要先決定的事」，再寫設計文件。

## 10. 快速檢查清單（接手第一天）

1. `git log --oneline | head`、`git branch -vv`：確認你在哪個分支、是否已推送。
2. `npm install`、`npm test`（2026-10-28 為 415 項通過；Node 20 請照 §3 的指令跑）。
3. 開 `index.html`，走一遍教學 → 構築 → 選曲 → 對戰。
4. 跑 `node tests/browser/songselect.mjs`、`music-golden.mjs`、`real-file.mjs` 確認瀏覽器環境正常。
5. 讀 `docs/backlog.md`，與 Yung 確認 B1–B4 的優先序與「要先決定的事」。
