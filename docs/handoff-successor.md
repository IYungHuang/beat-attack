# 接手指南（給下一位 PM／AI 工作階段）

> 寫於 2026-10-21，`main` @ 77739c0 之後。讀完這份就能接手本輪施工：知道現在在哪、怎麼派工、怎麼避坑、下一步做什麼。
> 進度與每個工作包的細節以 [handoff-construction.md](handoff-construction.md) 為準（唯一進度來源）；本文件只講「怎麼接手」。
> 專案總覽、怎麼跑、架構重點：[HANDOFF.md](HANDOFF.md)。驗收步驟：[acceptance-tests.md](acceptance-tests.md)。

---

## 1. 先讀什麼（依序，約 30 分鐘）

1. 本文件。
2. [handoff-construction.md](handoff-construction.md)：§1 流程、§2 已定案事項（D1–D14，**不要重新討論**）、§3 排程與狀態、§4 你要接的工作包、§6 待辦池。§5 施工紀錄只讀跟你下一步有關的節。
3. [reviews/2026-10-20/00-pm-report.md](reviews/2026-10-20/00-pm-report.md)：這一輪施工的源頭（可玩性、數值、多人架構）。
4. 要接 W6：[construction/w6-plan.md](construction/w6-plan.md)（Advisor 的拆分方案）與 [construction/w6a-guidance.md](construction/w6a-guidance.md)（第一包指引，可當後續子包指引的格式範本）。
5. 要再寫譜：[construction/w3-chart-brief.md](construction/w3-chart-brief.md)（單曲對拍施工說明；末尾「第二批更新」為準）與 README「起音分析工具」。

`construction/` 下的文件是當時給 agent 的原始指引，裡面的 `/tmp/...scratchpad/...` 路徑已失效，只當參考。

---

## 2. 目前狀態（2026-10-21）

| 工作包 | 狀態 | 備註 |
| --- | --- | --- |
| W0 評審文件 | ✅ | PR #17 |
| W1 mp3 改 AudioBuffer | ✅ 已驗收 | PR #18、#21（測試修正） |
| W2 tempest 樣板＋起音工具 | ✅ 已驗收 | PR #20、#23（★5→★4） |
| W3 其餘 7 首 | ✅ 已驗收 | 7/7 全數試聽通過；見驗收報告 [docs/acceptance-reports/w3-all-charts-resync.md](acceptance-reports/w3-all-charts-resync.md) |
| W3 工具改版 | ✅ | onsets-dp（PR #26）、onsets-multi（PR #29）、onsets-linkfill（PR #31） |
| W4 數值急救 | ✅ 已驗收 | PR #22 |
| W5 試玩 #1 | ⏸ | 製作人安排 5–8 人 |
| W6 引擎抽出 | 🔧 W6a–W6e2 ✅；W6f 🔍（PR #49 draft） | W6f 合併後 W6 完成；見 handoff-construction §5 W6f |
| W7 分軌疊層 | ⏸ | 等製作人提供分軌 |
| W8 本地雙人、W9 線上、W10 成長系統 | ⬜ | W8、W9 依賴 W6 |

測試基準：`npm test` 176 pass；瀏覽器測試除 `songselect.mjs`（既有環境問題）外全綠。

---

## 3. 工作方式（這一輪實際運作的流程）

### 角色
- **製作人（Yung，使用者）**：裁決、試聽、試玩、驗收報告（推到 `docs/acceptance-reports/`）。
- **PM（你）**：排程、寫派工說明、轉交問題、核對、更新 handoff、開 PR、**直接合併**、通知製作人測試。
- **Advisor／Reviewer**：資深工程師 agent，**Opus**。開工前寫指引、施工中回答問題、施工後覆核。
- **施工工程師**：工程 agent，**Sonnet**，一個工作包一位，用 worktree 隔離。

### 一個工作包的生命週期
1. **Advisor 寫指引**：讀程式、附 `檔名:行號`、列陷阱、測試計畫、範圍邊界、待裁決事項。指引寫成檔案。
2. **PM 裁決**指引中的待決事項。屬於已定案事項延伸或數值微調的，PM 自己決定並告知製作人；改變玩法或推翻定案的，問製作人。裁決附在指引末尾。
3. **派工程師**（Agent 工具，`model: sonnet`、`isolation: worktree`、背景執行），prompt 只放：工作包定義在哪、指引路徑、檔案範圍與衝突規則、驗收測試、提交格式（含 Co-Authored-By 與 Claude-Session 兩行）、**push 但不開 PR**、報告格式。
4. **工程師報告** → **轉給 Advisor 覆核**（SendMessage 延續同一個 Advisor，保留上下文）。覆核以讀 diff 為主，只重跑新增與 1–2 支關鍵測試，不要整套重跑。
5. **需修改** → 用 SendMessage 把清單轉回同一位工程師（它保留 worktree 與上下文）。修正很小時，PM 自己核對差異與重跑相關測試即可，不必再整輪覆核。
6. **通過** → PM 在該分支：`git merge origin/main`、跑 `npm test`（必要時關鍵瀏覽器測試）、更新 handoff §3／§5／§6 與驗收手冊 §C、push、開 PR、合併。
7. **通知製作人**測試，附測試重點；需要試聽的附上 `--clicks --metro` 產生的 wav（用 SendUserFile）。
8. 製作人回報結果 → 記入 handoff（可併入下一個合併的分支，不必另開 PR）。

### 溝通注意
- 子 agent 之間不能直接對話，一律由 PM 轉交（SendMessage 給對方的 agent id）。
- Advisor 同時只能處理一件事，訊息會排隊；多件覆核時，在訊息中寫明順序。
- 工程師報告的數字要抽查（例如用起音工具或 sim 自己跑一次），這一輪就抓到過「共鳴 0.5%」「落點往小節尾漂」等問題。
- 回覆製作人用繁體中文、簡短、先講結論與需要他做的事。

### 合併與分支
- 主線是 `main`。每個工作包從最新 `main` 開分支，一包一 PR。PR 描述沒有範本，照以往格式寫（改動、數字、測試），結尾加 Claude Code 署名。
- 多包並行時，誰先完成誰先合併；後者合併前 `git merge origin/main`。衝突幾乎只會出在 `docs/handoff-construction.md`，保留兩邊內容即可。

---

## 4. 環境的坑（雲端工作階段）

| 坑 | 解法 |
| --- | --- |
| Playwright 1.64 要 `chromium_headless_shell-1248`，環境只有 1194，瀏覽器測試會失敗 | 建立符號連結（只在容器內，不進 repo）：`mkdir -p /opt/pw-browsers/chromium_headless_shell-1248/chrome-headless-shell-linux64 && ln -sf /opt/pw-browsers/chromium_headless_shell-1194/chrome-linux/headless_shell /opt/pw-browsers/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell` |
| 首次要 `npm install`（worktree 也要各自裝） | 寫在派工說明的「開始」步驟 |
| agent worktree 在 `.claude/worktrees/`，git 會顯示未追蹤 | `echo ".claude/worktrees/" >> .git/info/exclude`（本機設定，不提交） |
| 同時開多個 worktree 偶爾失敗（`failed to read ... commondir`） | 失敗的那個重新派一次即可；大量並行時分批啟動 |
| scratchpad 是共用目錄，多位工程師用通用檔名（gen.mjs、draft.mjs…）會互相覆蓋 | 派工時規定工作檔放 `<工作包>/<id>-work/` |
| 起音工具需要 ffmpeg | 雲端環境已有；製作人本機用 `brew install ffmpeg` |
| `tests/browser/songselect.mjs` 時序不穩（`card transform did not settle`），main 上也會失敗 | 已在待辦池；驗收時重跑最多 2 次，仍失敗就記錄、不算失敗 |
| 瀏覽器測試很慢（軟體 GL），`full-flow.mjs` 約 6–10 分鐘 | 覆核不要整套重跑；長測試設足夠 timeout |
| scratchpad 內容換工作階段就消失 | 有價值的指引、方案要搬進 `docs/construction/`；可重現的參數寫進 handoff |
| GitHub 操作沒有 `gh` CLI | 用 GitHub MCP 工具（create_pull_request、merge_pull_request） |

---

## 5. 下一步

### 優先：W6b（抽出引擎核心）
- 範圍見 [construction/w6-plan.md](construction/w6-plan.md) 的 W6b，以及 handoff §4 W6 的子包表與 PM 裁決（Q1–Q9）。
- 開工前請 Advisor 依 w6-plan 寫 **W6b 指引**（格式同 w6a-guidance），包含：`advanceRules` 內的 DOM 操作與 `sfx` 改成事件（W6a 待辦）、哪些函式搬進 `src/engine/`、事件清單、`match-golden.mjs` 必須逐位元一致。
- W6c 範圍已加入「NOVA 在連線期間定期評估共鳴」（W3 勝率偏高的修正），會改數值，需重擷黃金向量與重跑 sim。

### 其他
- **echo、shells 試聽**：製作人實測已確認手感通過（副歌起點維持第 33 小節），W3 正式全部結項。
- **W5 試玩**：製作人安排後，結果回填 sim 玩家模型（`tools/sim-nova.mjs` 參數）。
- **W7 分軌**：製作人提供分軌後開工，建在 W6 的疊層事件上（D12）。
- **待辦池**：handoff §6，包含 songselect flake、tempest／goal 可用新工具選擇性重產、W10 的 NOVA 強度依星級與曲長正規化等。

---

## 6. 重建團隊的提示詞範本

### Advisor（Opus，背景執行；之後一律 SendMessage 延續）
> 你是《Beat Attack!》專案（/home/user/beat-attack）的資深工程師 Advisor 兼 Reviewer，會持續整輪施工：PM 會把施工工程師的問題轉給你，並請你覆核每個工作包。回答用繁體中文，具體、務實、附 `檔名:行號`。只讀不改 repo。先讀 docs/handoff-successor.md 與 docs/handoff-construction.md §1–§2。
> 本次任務：（寫指引／覆核某分支某 commit）。覆核以讀 diff 為主，只重跑 npm test 與 1–2 支關鍵測試。結論給「通過」或「需修改（具體清單）」，並列出施工紀錄重點與待裁決事項。

### 施工工程師（Sonnet，worktree，背景執行）
> 你是《Beat Attack!》的施工工程師，負責工作包 X。你在獨立 git worktree。開始：`git fetch origin main && git checkout -b <分支> origin/main`、`npm install`。必讀：handoff §1、§2、§4 的 X；**Advisor 指引（含 PM 裁決，照它做）**：<路徑>。規則：只改範圍內檔案；不改 handoff（PM 更新）；不跳過測試；大問題停下寫在報告「需要 Advisor 判斷」。測試：<清單>（songselect 已知不穩）。完成：提交（結尾加 Co-Authored-By 與 Claude-Session 兩行）、`git push -u origin <分支>`（網路失敗退避重試）、**不要開 PR**。報告（繁體中文、精簡）：commit、改了什麼、與指引差異、數字、測試 PASS/FAIL、需要判斷的問題、建議寫入紀錄與待辦的事。
