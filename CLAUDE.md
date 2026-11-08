# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Beat Attack! 節拍心臟病：音樂節奏 × 搶拍的瀏覽器遊戲。無打包步驟，`index.html`（約 1 萬行）直接用 `<script src>` 載入 `src/`、`charts/`。文件與註解以繁體中文為主，沿用該語言。

## 指令

```bash
npm install
npm run dev                     # tools/dev-server.mjs，http://localhost:8000（讀工作目錄，切分支就換內容）
npm test                        # node --experimental-websocket --test tests/*.test.mjs
node --experimental-websocket --test tests/judge.test.mjs        # 單一單元測試
npm run test:browser            # 全部 Playwright 測試，約 10 分鐘；覆核時不要整套重跑
node tests/browser/match-golden.mjs            # 單一瀏覽器測試
node tests/browser/match-golden.mjs --capture  # 重擷黃金向量（有意改規則才做，PR 要附差異說明）
node tools/sim-nova.mjs <曲id> --human [--runs 2000] [--seed N]   # NOVA 勝率模擬
node tools/sim-suite.mjs                                          # 全部曲目中位數
npm run build:pages             # 產生 dist/pages（Cloudflare Pages 靜態站）
npm run lan                     # server/server.mjs，線上房間伺服器
```

瀏覽器測試環境變數：`PW_CHROMIUM`（指定 Chromium）、`BA_SLOW=5`（低幀率環境放寬等待）、`BA_OUT_DIR`（截圖輸出）。`BA_GPU=1`：macOS 用 Metal 實機 GPU；預設無頭軟體繪圖一幀常 0.5～1.5 秒，`pet-vfx`、`pet-vfx-perf` 在預設下會失敗（本機實測），要驗證寵物演出請加 `BA_GPU=1`。`songselect.mjs` 時序不穩，失敗可重跑最多 2 次。

效能：製作人的機器是 120Hz、DPR 2（每幀 8.3 ms）。60Hz、DPR 1 的無頭測試量不到掉幀；效能量測用 `BA_GPU=1 node tests/browser/perf-retina.mjs`（DPR 2、解除幀率上限量吞吐量），找成因用 `BA_GPU=1 node tools/perf-trace.mjs <theme> [秒數]`。實機驗收網址加 `?perf=1`。

## 架構

**對局引擎與畫面分離。** `src/engine/match.js` 是 UMD 模組（瀏覽器掛 `globalThis.BA`、Node 以 `module.exports` 匯出），不碰 `document`／audio／window。它只吃輸入與音訊時間、只吐事件（`match.on`）；`index.html` 訂閱事件做畫面與音效。規則改動只能寫在引擎裡。

- `Match{ world, sides[] }`：`sides[0]` 是玩家，`sides[1]` 是 NOVA（`kind:'ai'`）、本地 P2 或線上對手。規則差異集中在 `side.rules`（`RULES.human`／`RULES.ai`）。目標選擇用 `sides[1 - me]`，不要寫死索引。
- `src/engine/novaAi.js`：NOVA 控制器，只讀狀態、經 `match.input(1, …)` 出手；沒有軌道 DOM，畫面端只用 `S.tops`／`S.pending` 等狀態與 `aiDeal`／`aiAct` 事件畫出。
- `src/engine/playerAi.js`（模擬玩家）、`online.js`（線上 prepare／同步）、`schedule.js`（小節規則排程）。
- 亂數一律走 `erng(kind, a, b)` → `BA.eventRng(seed, …)`，亂數鍵與取用順序改動會讓 golden 失效。
- 數值與規則表在 `src/config.js`（`CONFIG`，含 `abil`、`controlFx`、`judge`、`layers`）。`cfgHash` 是規則版本戳：網頁與 `server/` 必須同 commit 部署，否則伺服器拒絕加入；改 config 會改 hash。
- 判定窗口、疊層、回饋矩陣分別在 `src/judge.js`、`src/layers.js`、`src/feedback.js`；譜面格式與驗證在 `src/chart.js`，譜面資料在 `charts/<id>.js`（登錄於 `charts/manifest.js`，新增曲目步驟見 README）。
- `index.html` 內的 `twoP()`／`online.on` 決定畫面模式：本地雙人用 `#half2`／`camera2`／`tracks2` 與 `body.two-p.split-lr|tb`；單人對 NOVA 只有 `#rival` 小面板。`NV()` 取 NOVA（線上回傳 stub）。
- 多國語言：`src/i18n.js` 與 `src/i18n/<語言>.js`。新文字（尤其故事、任務）走 `BA.t(鍵)`／`data-i18n`，不要寫死；舊文字等定稿再搬。語言只影響顯示。規則見 `docs/construction/w33-guidance.md`。
- 主題（`dystopia`／`neon`／`white`）是個人存檔 `profile.theme`，只改外觀，不進對局、回放或線上同步。
- `server/`：Node + ws，房間、對時、伺服器端跑同一份引擎並在結束時重播驗證。

## 測試與數值紀律

- **對局黃金向量**（`tests/browser/match-golden.mjs`，fixture 在 `tests/fixtures/`）：同種子＋同輸入腳本必須逐位元相同。新增的引擎狀態欄位要「用到才設」，避免 `snapshot()` 多出欄位而改動 golden。`music-golden.mjs` 同理，改音樂引擎必過。
- **平衡校正規則**（`docs/construction/w10e-guidance.md` §3）：模擬玩家參數必須來自真人 `.bareplay` 回放，不得拿未驗證的機器人模型當依據；看 `sim-suite` 全曲目中位數而非只看 full；只在工作包結束時校正一次；中位數在目標 ±5 內不動。數字未經 sim 量測前標【推測】。
- 不跳過、不停用測試。數值、卡牌、文件之間的矛盾用專案 skill：`balance-check`、`card-design-review`、`consistency-check`。

## 流程與文件

- 進度唯一來源：`docs/handoff-construction.md`（工作包 W\*、已定案事項 D\*）；接手先讀 `docs/handoff-successor.md`。每個工作包一條分支、一個 PR，施工指引放 `docs/construction/<wN>-guidance.md`，驗收項放 `docs/acceptance-tests.md` §C。未裁決的提案放 `docs/design/`。
- 規則類改動（改變判定）才動引擎；純資料／設定／播放層改動不碰規則。
- 回放 `.bareplay` meta 由 `src/replay.js` 記錄；新增 meta 欄位時，舊檔缺欄位必須有預設值，逐位元重播不變。

## 本機環境的坑

- zsh 不會切開未加引號的變數：參數用陣列（`a=(...)`、`"${a[@]}"`）。
- 用 shell 寫文件的 heredoc 一律 `<<'EOF'`，否則內容中的反引號會被執行。
- 舊回放在新規則下：Node 的 `replaySolo` 會因 `cfg` 不同拒絕，分析時先刪掉 `cfg`。
- `gh` CLI 可用；PR 用 `gh pr create`。
- `tools/` 與 `test-screenshots/` 有未追蹤的暫存檔（agents sim、截圖），別當成專案正式內容。
