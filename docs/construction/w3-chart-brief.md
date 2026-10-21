> 歸檔：本文件是施工當時給 agent 的原始指引（2026-10-21），文中 `/tmp/...scratchpad/...` 路徑已失效；現況以 docs/handoff-construction.md 為準。

# W3 單曲重新對拍：施工說明（每位工程師負責一首）

你在獨立 git worktree 中工作。專案：《Beat Attack!》瀏覽器原型。

## 開始
1. `git fetch origin main && git checkout -b chart/resync-<id> origin/main`
2. `npm install`

## 必讀
- `docs/handoff-construction.md`：§1 流程規則、§2 定案（D1、D12、D14）、§4 W2 與 **W3（含密度帶）**、§5 W2 紀錄（樣板流程、FLUX_LAG、link-quiet 理由）。
- `charts/tempest.js` 與 `tests/songs.test.mjs` 中 tempest 的鎖定段落：這是樣板成品。
- W2 的 Advisor 指引（背景，部分已被 W2 實作修正，以 handoff W2 紀錄為準）：/tmp/claude-0/-home-user-beat-attack/2090612b-88e9-5021-a74e-eb4137df8654/scratchpad/w2/advisor-guidance.md
- README「起音分析工具」一節。

## 流程（照 W2 樣板）
1. `node tools/audio-onsets.mjs <id>`：看最佳 offset、bpm、小節相位、漂移表。
   - offset 以工具的平台最佳值為準（精度約 ±15 ms）；漂移 ≤ 25 ms 時維持整數 bpm，否則可改非整數 bpm 並說明。
   - 小節相位若不是 j=0，需平移（offset 加減整拍），並在報告中說明依據。
2. 依「每小節強度」與 8 小節格切段落（前奏、主歌、漸強、副歌、橋段、尾奏…），頂層與 meta 的 `offset`／`audio` 同步修改。總小節數要對到音檔長度。
3. 依段落安排法則（null／SEVEN／STAR／PAIR10／THREE）、`link`、`hex`、`specials`、`tracks`。**每首都至少要有 2 段 hex 與 2 段 link**（abyssal、neural 原本完全沒有法則／連線／攻防段，echo、shells 原本沒有攻防段）。
4. `--suggest --grid 2 --min-pct 50 --link-quiet` 產生落牌草稿，再依樂句手修；切分多的曲子可用 `--grid 1`。
5. 檢查密度帶（handoff §4 W3 表；normal 保留後牌／秒）。若照歌寫出的密度落不進原星級，**改星級並說明**，不要硬塞牌。
6. 驗收門檻：拍點強度比 ≥ 最佳值 90%；落在強起音 ≥ 70%（各軌 ≥ 60%）；normal 刪牌 ≤ 10%；最長空窗 ≤ 上限；漂移 ≤ 25 ms。
7. 目標：先估「保留牌數 × 20」，再用 `node tools/sim-nova.mjs <id> --mirror --human --players 0.7:0.6:0.3 --goal <分數>,1 --runs 2000 --seed <s>`，三個 seed（20261018、1、2）下 normal「分數達標」都在 70–85%。共鳴目標 1。勝率只記錄不設門檻。
8. `meta.preview.startBar` 對準副歌開頭。
9. 產生試聽檔：`node tools/audio-onsets.mjs <id> --clicks /tmp/claude-0/-home-user-beat-attack/2090612b-88e9-5021-a74e-eb4137df8654/scratchpad/w3/<id>-clicks.wav --metro`（不要提交 wav）。

## 檔案範圍與衝突規則（多位工程師並行）
- 只改 `charts/<id>.js`，並新增 `tests/songs-<id>.test.mjs`（仿照 songs.test.mjs 的 tempest 鎖定：offset、goal、總小節數、hex／link 段數、預覽起點、normal 刪牌 ≤ 10%）。
- **不要改** `tests/songs.test.mjs`，除非裡面既有的斷言因你的曲目改動而失敗；那時只做最小修改（只改與你曲目有關的那一行），並在報告中列出。
- 不改 index.html、src/、tools/、docs/（handoff 與驗收手冊由 PM 更新）。`music` 合成參數不動（W7 處理）。

## 測試
`npm test`；`node tests/browser/manifest.mjs`。redline 另跑 `node tests/browser/redline.mjs`。

## 完成
- 提交到 `chart/resync-<id>`，訊息如 `chart(<id>): 照 mp3 重新對拍…`，結尾加：
  Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01RUEGNh2tK53TDLPppxpheH
- `git push -u origin chart/resync-<id>`（網路失敗以 2/4/8/16 秒退避重試最多 4 次）。不要開 PR。
- 遇到大問題：停在安全狀態，寫在報告「需要 Advisor 判斷」。

## 報告（繁體中文，精簡）
worktree 路徑、commit；新舊對照表（offset、bpm、小節相位、小節數、段落、hex/link 段數、星級、normal 保留牌數與牌／秒、刪牌比例、落在強起音（整體與各軌）、最長空窗、漂移、goal）；sim 三個 seed 的 normal 分數達標與四級勝率；段落對照表（小節、時間、聽感推斷、法則/link/hex）給製作人試聽；試聽 wav 路徑；測試 PASS/FAIL 行；是否改了 songs.test.mjs；需要判斷的問題。

---
## 第二批更新（2026-10-21，onsets-dp 合併後；與上文衝突時以本節為準）
- 工具已改版（PR #26）：`--suggest` 為動態規劃，預設 `--downbeat-bonus 0.8`；會印非連線段正拍／小節頭比例與 16 步分布、BPM 掃描警告、時域起音與通量 offset 的比較、漂移的「趨勢漂移」。先讀 README「起音分析工具」與 handoff §4 W3「W3 共通規則」、§5 的 tools/onsets-dp、goal、neural、abyssal 紀錄。
- 指令：`node tools/audio-onsets.mjs <id> --suggest --grid 2 --min-pct 50 --link-quiet`（切分明顯才用 `--grid 1`）。
- **BPM**：若工具出現 BPM 警告，先查明真正 bpm（abyssal 舊譜 136 實為 120）。
- **offset**：時域起音與通量最佳差 > 15 ms 時以時域為準並在報告說明；此時「強度比 ≥ 最佳 90%」改以時域起音為依據。
- **漂移**：看「趨勢漂移」> 25 ms 才考慮非整數 bpm；只是散布大時維持整數並註明。
- **連線段**：段內第 2、4…小節（共鳴小節）留白；若「整小節留白＋偶數小節末張移到第 15 步」守不住 maxEmpty，就在共鳴小節第 4 步放 1 張銜接牌（neural 的做法）。三個 seed 的 normal 共鳴達標都要 ≥ 12%。
- **新增門檻**：非連線段正拍（step%4==0）≥ 50%、小節頭（第 0、8 步）≥ 20%，報告附 16 步分布。
- **工作檔**一律放 scratchpad/w3/<id>-work/，不要用 w3/ 根目錄的通用檔名。試聽檔輸出 w3/<id>-clicks.wav。
- 已有分支的曲目（redline、abyssal）：在原分支上 `git fetch origin main && git merge origin/main` 後重產，沿用已確認的 bpm／offset／段落判斷，除非新工具提供更好的證據。
