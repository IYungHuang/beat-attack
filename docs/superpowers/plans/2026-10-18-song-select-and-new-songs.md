# 選曲畫面與兩首新曲 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 對戰前可在 3D 卡片式選曲畫面選曲，並新增兩首與 `full` 節奏、旋律皆不同的合成曲。

**Architecture:** 譜面新增 `meta`（曲名、難度、主題色、圖、目標）與 `music`（和弦、根音、音階、鼓型、旋律動機）選用欄位，由 `src/chart.js` 驗證；`src/music.js` 提供 `musicOf(chart)`（缺省＝v0.4 寫死的值，`full` 不變）；`charts/manifest.js` 列出譜面檔，以 `document.write` 同步載入（`file://` 可用）；選曲畫面是新的 `#songSelect` 螢幕，圖像由 `src/cover.js` 生成 SVG。

**Tech Stack:** 原生 HTML/JS/CSS（CSS 3D）、Web Audio、Node 22（`node:test`）、Playwright（既有）。

**Spec:** `docs/superpowers/specs/2026-10-18-song-select-and-new-songs-design.md`

## Global Constraints

- 瀏覽器雙擊 `index.html`（`file://`）可用，不用 fetch，不引入框架。
- 可調數值放 `BA.CONFIG`（動畫時間、難度星數上限等），不散落在程式各處。
- `full` 譜面不加 `music` 時，聲音與落牌必須與 v0.4 完全一致（Task 2 以黃金測試把關）。
- 開啟系統「減少動態」（`REDUCED`）時，立體傾斜與滑動改為淡入淡出。
- 手機直向（390×780）可用：選曲改成單張輪播。
- 教學流程與解鎖條件不變；選曲只在完成教學 2 後出現；教學曲 `practice` 不進選曲清單。
- 新存檔欄位（`bestScores`、`lastSong`）必須相容舊存檔。
- 單一譜面檔載入失敗只略過該曲並 `console.error`，不當機。
- 沿用 NOVA 難度、判定窗口、疊層等 v0.4 系統，三首都適用。
- 瀏覽器測試沿用 `tests/browser/helpers.mjs`（`launchGame`，服務去掉 IIFE 外層的副本）；不用緊的牆鐘門檻，以頁內音訊時鐘取樣。

## Review Focus

1. `full` 不加 `music` 時，聲音與落牌與改動前逐步相同（隨機數固定後，`scheduleStep` 事件與 `tone()`/`noiseHit()` 呼叫序列相等）。（Task 2）
2. `manifest.js` 缺檔、列了不存在的檔、列了無效譜、全部都無效、或列了 `practice`：選曲畫面不當機，`practice` 不出現；沒有任何可選曲時顯示訊息並停用對戰。（Task 4、6）
3. 舊存檔缺 `bestScores`／`lastSong`，或 `lastSong` 的 id 已不在清單：載入不報錯並退回第一首。（Task 4）
4. 選曲畫面：只有 1 首、多達 8 首時版面可用；`Esc` 回主選單；鍵盤焦點與 `aria` 屬性；`REDUCED` 時無傾斜／滑動。（Task 6）
5. `music` 欄位格式錯誤（和弦數不是 4、音高超出 0–127、鼓型名稱未知、動機超出音階範圍）被 `validateChart` 擋下，不會到執行時才壞。（Task 1）

## 角色與模型分派

實作與審查依 v0.4 慣例：一般任務實作 sonnet、審查 sonnet；高風險任務（Task 2 音訊黃金測試、整分支最終審查）審查用 opus。

## 檔案結構

- Create: `src/music.js`、`src/cover.js`、`charts/manifest.js`、`charts/night.js`、`charts/overclock.js`
- Create: `tests/music.test.mjs`、`tests/cover.test.mjs`、`tests/browser/songselect.mjs`、`tests/browser/manifest.mjs`、`tests/browser/music-golden.mjs`、`tests/fixtures/music-golden-full.json`
- Modify: `src/chart.js`、`src/config.js`、`charts/full.js`（只加 `meta`）、`index.html`（chart 載入、`startMatch(chartId)`、`finish`、`playInst`/`drums`/`playLayers`/`sfx` 的音樂參數、選曲畫面）、`tools/chart-editor.html`、`tools/sim-nova.mjs`、`tests/chart.test.mjs`、`tests/browser/{full-flow,nova,real-file,nochart}.mjs`、`README.md`、`docs/progress-report.md`

## 排程與依賴

Task 1 → 2 → 3（需 1 的 meta／music 驗證與 2 的鼓型）→ 4 → 5 → 6（需 4 的歌單與 5 的圖）→ 7 → 8。全部依序執行（多個任務改 `index.html` 同一批函式）。

---

### Task 1: 譜面 meta／music 驗證與長度工具

**Files:**
- Modify: `src/chart.js`、`src/config.js`、`tests/chart.test.mjs`、`tests/config.test.mjs`

**Interfaces:**
- Consumes: 既有 `BA.validateChart(chart) -> string[]`
- Produces:
  - `meta: { title: string(非空), difficulty: int 1..BA.CONFIG.song.maxDifficulty, theme: { primary: '#rrggbb', secondary: '#rrggbb', motif: 'pulse'|'night'|'bolt' }, cover?: string, goal?: { score: int>0, harmonies: int>=0 } }`
  - `music: { chords: 4 組各 ≥3 個 0–127 整數, roots: 4 個 0–127 整數, scale: ≥5 個 0–127 整數, kit: 'straight'|'syncopated'|'fourfloor', motif?: 整數陣列，每個值 ∈ [0, scale.length-1] }`
  - `BA.CONFIG.song = { maxDifficulty: 5 }`
  - `BA.chartDuration(chart: Chart) -> number`（秒，`sum(bars) * 4 * 60 / bpm`）、`BA.formatDuration(sec: number) -> string`（`m:ss`，四捨五入到秒）
  - `meta`、`music` 缺省皆合法（`practice` 不需要）。

- [ ] **Step 1:** 在 `tests/chart.test.mjs` 寫失敗測試：合法 meta＋music 通過；`meta.title` 為空字串、`difficulty` 0／6／1.5、`theme.primary` 不是 `#rrggbb`、`motif` 未知、`goal.score` 為 0 各產生 ≥1 則錯誤；`music.chords` 長度 3、和弦少於 3 音、音高 128／-1、`kit` 為 `'x'`、`motif` 含超出音階的度數各產生 ≥1 則錯誤；`BA.chartDuration` 對 `{bpm:120, 8 bars}` 回傳 16；`BA.formatDuration(92)` 為 `'1:32'`、`(59.6)` 為 `'1:00'`；`charts/full.js` 與 `charts/practice.js` 仍 `validateChart` 回傳 `[]`。
- [ ] **Step 2:** 執行 `node --test "tests/*.test.mjs"`，預期新測試 FAIL。
- [ ] **Step 3:** 在 `src/chart.js` 擴充 `validateChart`（簽名不變）並新增 `BA.chartDuration`、`BA.formatDuration`；在 `src/config.js` 加 `song.maxDifficulty`，並在 `tests/config.test.mjs` 斷言其值為 5。
- [ ] **Step 4:** 執行單元測試，預期全部 PASS；`npm run test:browser` 中 `smoke.mjs`、`nochart.mjs` 仍 PASS。
- [ ] **Step 5:** Commit `feat: validate chart meta/music fields, chart duration helpers`。

---

### Task 2: 音樂參數引擎（和弦、根音、音階、鼓型、旋律動機）

**Files:**
- Create: `src/music.js`、`tests/music.test.mjs`、`tests/browser/music-golden.mjs`、`tests/fixtures/music-golden-full.json`
- Modify: `index.html`：`CHORDS`/`ROOTS`/`PENTA`（~1828）、`pad`（~1869）、`playInst`（~1894）、`drums`（~1914）、`playLayers`（~1948）、`sfx`（~2035/2053）、`setSong`（~1146）

**Interfaces:**
- Consumes: Task 1 的 `music` 欄位格式
- Produces:
  - `BA.DEFAULT_MUSIC = { chords: [[57,60,64],[53,57,60],[60,64,67],[55,59,62]], roots: [33,29,36,31], scale: [69,72,74,76,79,81,84], kit: 'straight' }`（即 v0.4 現行值）
  - `BA.musicOf(chart: Chart) -> Music`（缺 `music` 或缺欄位以 `DEFAULT_MUSIC` 補齊；`motif` 缺省為 `null`）
  - `BA.KITS = ['straight','syncopated','fourfloor']`
  - 遊戲內 `let MUSIC`：`setSong(chart)` 時設為 `BA.musicOf(chart)`，取代所有 `CHORDS`／`ROOTS`／`PENTA` 讀取；`drums(sec, bi, s, t, bar)` 依 `MUSIC.kit` 選鼓型：`straight` ＝現行行為，`syncopated`（反拍底鼓與 ghost snare）與 `fourfloor`（每拍底鼓、反拍開 hat、副歌加 clap）由實作者設計，但同一 `sec.drums` 名稱（`intro`/`verse`/`build`/`drop`/`outro`/`none`）在三種鼓型下都要有定義；`playInst('lead')` 在 `MUSIC.motif` 有值時依 `bar` 與步數取 `scale[motif[…]]`（確定性、不用 `Math.random`），缺省維持現行隨機取音。

- [ ] **Step 1（改動前）:** 在現行程式碼上產生黃金檔：寫 `tests/browser/music-golden.mjs` 的擷取模式——以固定亂數種子取代 `Math.random`，包裝 `tone`、`noiseHit`（以及它們的呼叫者所用的參數），對 `full` 譜面呼叫 `scheduleStep` 前 24 小節（含 `drums`、`playInst`、`playLayers`），把 `tone`/`noiseHit` 的呼叫序列（函式名、時間、頻率或濾波參數、音量、目的節點索引）與 `events` 內容寫成 `tests/fixtures/music-golden-full.json`。在乾淨工作樹上用 `node tests/browser/music-golden.mjs --capture` 產生並 commit 這個黃金檔（此時尚未改程式）。
- [ ] **Step 2:** 寫失敗單元測試 `tests/music.test.mjs`：`BA.musicOf({})` 等於 `DEFAULT_MUSIC` 的副本；部分欄位（只有 `kit`）會以預設補齊；`BA.KITS` 為上列三項；回傳物件不是 `DEFAULT_MUSIC` 同一個參照（修改不影響預設）。執行，預期 FAIL。
- [ ] **Step 3:** 實作 `src/music.js`（UMD，並在 `index.html` 以 `<script src="src/music.js">` 載入於 `src/chart.js` 之前或之後均可，需在主腳本之前）。
- [ ] **Step 4:** 改 `index.html` 使所有音樂參數來自 `MUSIC`，並加入鼓型與動機邏輯。`drums`／`playInst` 新分支只在非預設值時生效。
- [ ] **Step 5:** 執行 `node tests/browser/music-golden.mjs`（比對模式），預期與黃金檔逐筆相等（`full` 無 `music`）。再加兩個瀏覽器斷言：`MUSIC.kit = 'fourfloor'` 時 `drums` 在 `drop` 段的底鼓步數集合與 `straight` 不同；`motif` 設為 `[0,2,4]` 時兩次排程同一小節的 `lead` 音高序列完全相同。
- [ ] **Step 6:** `npm test`、`smoke.mjs`、`layers.mjs`、`linkhold.mjs`、`bpm.mjs`、`feedback.mjs` 皆 PASS；Commit `feat: per-chart music parameters (chords, roots, scale, drum kit, motif)`。

---

### Task 3: `full` 加 meta，兩首新曲

**Files:**
- Create: `charts/night.js`、`charts/overclock.js`、`tests/songs.test.mjs`
- Modify: `charts/full.js`（只加 `meta`）、`tools/sim-nova.mjs`（接受譜面 id 參數，預設 `full`）、`docs/design/balance-v0.4.md`（新增每曲目標值一節）

**Interfaces:**
- Consumes: Task 1 欄位、Task 2 `kit`／`motif`
- Produces:
  - `charts/full.js`：`meta: { title: '霓虹心跳', difficulty: 2, theme: { primary: '#ff3d6e', secondary: '#37e8ff', motif: 'pulse' } }`；不加 `music`，不改任何 `sections`。
  - `charts/night.js`（id `night`，暫名「夜行」）：約 100 BPM、約 1:40、`difficulty: 1`、`theme.motif: 'night'`、`music.kit: 'syncopated'`、小調和弦進行與音階、可選 `motif`；段落結構與 `full` 不同。
  - `charts/overclock.js`（id `overclock`，「超頻」）：約 140 BPM、約 1:20、`difficulty: 3`、`theme.motif: 'bolt'`、`music.kit: 'fourfloor'`、大調和弦進行與音階、副歌更密。
  - 三份皆 `validateChart` 通過；新曲以 `meta.goal` 設定目標。
  - `BA.chartDensity(chart) -> number`（每小節平均落牌數，放在 `src/chart.js`，定義：所有段落、所有軌的 `deal` 以小節型循環展開後的落牌總數 ÷ 總小節數）。

- [ ] **Step 1:** 寫失敗測試 `tests/songs.test.mjs`：三份譜都 `validateChart` 通過；`BA.chartDuration` 約為上列長度（±5 秒）、BPM 為上列值；`BA.chartDensity` 依難度嚴格遞增（night < full < overclock）；三份的 `music.kit`／和弦進行／BPM 兩兩不同（`full` 以 `musicOf` 的預設比較）；`full.js` 的 `sections` 與 `tests/fixtures/full-song.json` 深度相等（沒被改動）；每份的 `meta.title` 互不相同。
- [ ] **Step 2:** 執行，預期 FAIL。
- [ ] **Step 3:** 建立兩份新譜（樂句、落牌型重用 `full` 的段落樣板為基礎再變化，`link:true` 段落至少 2 小節且鼓型不是 `none`）；`full.js` 加 `meta`；`chart.js` 加 `BA.chartDensity`。
- [ ] **Step 4:** 擴充 `tools/sim-nova.mjs` 接受譜面 id；以 `full` 在命中率 0.8、NOVA 普通下「達成分數與共鳴目標」的比例為基準，為新曲設 `meta.goal`，使同條件下達標比例與 `full` 相近（±5 個百分點，無法達到就在 `balance-v0.4.md` 記錄偏離與原因）。把三首的結果與使用的指令寫進 `docs/design/balance-v0.4.md` 新一節。
- [ ] **Step 5:** 單元測試 PASS；`node tools/sim-nova.mjs <id>` 可執行；Commit `feat: add two new songs and meta for full`。

---

### Task 4: 歌單載入、最高分、每曲目標

**Files:**
- Create: `charts/manifest.js`、`tests/browser/manifest.mjs`
- Modify: `index.html`（chart 載入區 ~1124–1150、`startMatch` ~2549、`finish` ~2566、`goalLabels`/`renderGoalList`、`freshProfile` ~1177、profile 載入）、`tests/browser/nochart.mjs`

**Interfaces:**
- Consumes: Task 1–3
- Produces:
  - `charts/manifest.js`：`BA.manifest = ['full.js', 'night.js', 'overclock.js', 'practice.js']`；`index.html` 在它之後用一段同步內嵌腳本對每個檔名 `document.write('<script src="charts/' + f + '"><\/script>')`，並移除原本寫死的 `charts/full.js`、`charts/practice.js` 標籤。
  - 遊戲內：`songList(): Chart[]`（`CHART_OK` 中、依 manifest 順序、排除 `id === 'practice'` 且必須有 `meta` 的譜面）、`chartById(id: string): Chart | null`、`goalFor(chart: Chart): { score: number, harmonies: number }`（`chart.meta.goal` 或 `BA.CONFIG.goal`）、`recordBest(chartId: string, score: number): boolean`（高於紀錄才更新並 `save()`，回傳是否刷新）、`startMatch(chartId?: string)`（缺省用 `profile.lastSong`，再退回 `songList()[0]`）。
  - `profile.bestScores: Record<string, number>`（預設 `{}`）、`profile.lastSong: string | null`（預設 `null`）；`FULL_CHART` 常數改為 `chartById('full')`，保留給教學／既有程式使用。
  - `finish()`：目標與標籤改用 `goalFor(目前曲子)`；對戰結束呼叫 `recordBest`（不論勝負）；結算畫面在刷新紀錄時顯示「新紀錄」。

- [ ] **Step 1:** 寫失敗瀏覽器測試 `tests/browser/manifest.mjs`（用 `launchGame` 的 `beforeGoto` 攔截請求）：預設載入後 `songList().map(c => c.id)` 為 `['full','night','overclock']`；`manifest` 多列一個不存在的檔 → 清單仍是三首，頁面無 `pageerror`（只容許該檔的 `Failed to load resource` console 錯誤）；列一份 `validateChart` 失敗的譜 → 被略過並 `console.error`；列了 `practice` → 不在 `songList()`；三份都失效 → `songList()` 為空，無 `pageerror`；舊存檔（無 `bestScores`/`lastSong`）載入後兩者為預設；`lastSong` 為不存在的 id → `startMatch()` 退回第一首；`recordBest('full', 100)` 回傳 `true`、再 `recordBest('full', 50)` 回傳 `false` 且紀錄仍是 100、等分回傳 `false`；`goalFor` 對無 `meta.goal` 的譜回傳 `BA.CONFIG.goal`，對有的回傳覆寫值；對戰結束時把 `state.score` 設高並呼叫 `finish()`，斷言 `profile.bestScores` 更新（輸掉 NOVA 時也更新）。
- [ ] **Step 2:** 執行，預期 FAIL。
- [ ] **Step 3:** 實作上述介面；`nochart.mjs` 配合新的載入方式更新（兩份內建譜被強制失效時的行為不變：訊息顯示、按鈕停用）。
- [ ] **Step 4:** 單元與瀏覽器測試（`manifest.mjs`、`nochart.mjs`、`smoke.mjs`、`judge.mjs`、`nova.mjs`、`real-file.mjs`）全 PASS。
- [ ] **Step 5:** Commit `feat: manifest-driven song list, best scores, per-song goals`。

---

### Task 5: SVG 封面生成器

**Files:**
- Create: `src/cover.js`、`tests/cover.test.mjs`
- Modify: `index.html`（載入 `src/cover.js`）

**Interfaces:**
- Consumes: Task 1 `meta.theme`
- Produces: `BA.coverSvg(meta: Meta, opts?: { width?: number, height?: number }) -> string`（回傳完整 `<svg …>…</svg>`，不含 `<script>` 與外部資源，所有顏色來自 `theme.primary`/`secondary`，圖形依 `theme.motif`：`pulse`＝同心脈衝圈與波形、`night`＝月牙與城市天際線、`bolt`＝閃電與放射線；`meta.title` 若出現在 SVG 內需做 XML 跳脫）；`meta.cover` 有值時由呼叫端改用該圖，生成器不處理。

- [ ] **Step 1:** 寫失敗測試：三種 motif 各回傳以 `<svg` 開頭、以 `</svg>` 結尾的字串，且三者互不相同；輸出包含傳入的 `primary` 與 `secondary` 色碼；`opts.width/height` 反映在 `viewBox`/屬性；回傳字串不含 `<script`、`http://`、`https://`、`onload`；`title` 含 `<&>"` 時被跳脫（不產生可解析成額外標籤的字串）；未知 motif 退回 `pulse`；`theme` 缺失時不丟錯並用預設色。
- [ ] **Step 2:** 執行，預期 FAIL；實作；執行，預期 PASS。
- [ ] **Step 3:** 把三種封面各輸出成 PNG 螢幕截圖（用 Playwright 渲染）放到 scratchpad 並在報告中描述是否可辨識、是否不同。
- [ ] **Step 4:** Commit `feat: procedural SVG cover generator`。

---

### Task 6: 選曲畫面（3D 卡片、切換動畫、主題背景）與對戰流程

**Files:**
- Create: `tests/browser/songselect.mjs`
- Modify: `index.html`（`#songSelect` 螢幕、CSS、`SCREENS`、`#mMatch` 處理、`openBuild`、`btnStart`）、`src/config.js`、`tests/browser/{full-flow,nova,real-file}.mjs`

**Interfaces:**
- Consumes: Task 4 `songList/chartById/goalFor/profile.lastSong/bestScores`、Task 5 `BA.coverSvg`、Task 1 `BA.chartDuration/formatDuration`
- Produces:
  - `BA.CONFIG.songSelect = { slideMs: 420, tiltDeg: 38, selectedScale: 1.18, glow: true }`（動畫相關數值）。
  - 流程：主選單 `#mMatch` → `openSongSelect()` → 選定後「選這首」→ 沿用 `openBuild()`（構築畫面標題顯示所選曲名，目標清單改用 `goalFor`）→ `#btnStart` → `startMatch(selectedChartId)`；`selectedChartId` 同時寫入 `profile.lastSong`。`Esc` 在選曲畫面回主選單。
  - 卡片（`.song-card`，每首一張）：圖像（`meta.cover` 或 `BA.coverSvg`）、曲名、難度星數（`★`×difficulty ＋ `☆` 補到 `maxDifficulty`）、長度（`formatDuration(chartDuration)`）、最高分（無紀錄顯示「—」，否則 `toLocaleString`）；容器 `role="listbox"`、卡片 `role="option"` 與 `aria-selected`。
  - 切換：`←`/`→`、點擊卡片、手機左右滑（pointer events）；選中卡片放大朝前、鄰近卡片以 `rotateY(±tiltDeg)` 內傾、`transform` 動畫時間 `slideMs`；選中時 `#songSelect` 背景漸層改為該曲 `theme.primary/secondary`；`REDUCED` 時改為只做不透明度過渡，不做 `rotateY`/`scale`/平移。
  - 窄螢幕（寬 < 520px）：只顯示選中卡片（單張輪播），左右按鈕與滑動切換。
  - `songList()` 為空：畫面顯示「沒有可玩的曲目」並停用確認，不丟錯。

- [ ] **Step 1:** 寫失敗瀏覽器測試 `tests/browser/songselect.mjs`（桌機與手機視窗各一輪；預先把 `profile.tut1/tut2` 設為完成並裝上能力卡）：點 `#mMatch` 後 `#songSelect` 可見、有三張 `.song-card`、`practice` 不在其中；選中卡片顯示曲名／難度／長度／最高分四項，最高分在預先設 `bestScores.full = 4820` 後顯示 `4,820`；按 `→` 後 `aria-selected` 移到下一張，背景漸層的 CSS 變數（或 `style`）改為該曲主題色；點擊另一張卡片選中它；`Esc` 回主選單；確認後進構築畫面且標題含所選曲名，再開始對戰後 `state` 內的目前譜 id 等於所選；選過的曲子下次進入時預選（`profile.lastSong`）；`REDUCED` 為真時選中與鄰近卡片的 `getComputedStyle().transform` 不含 `rotateY`／scale 變化（無 3D 傾斜）；一般模式下鄰近卡片的 transform 含旋轉（有立體感）；窄螢幕只有一張卡片可見；只有 1 首與 8 首（以注入假譜）時版面無溢出（卡片不重疊視窗外時仍可用鍵盤到達全部）；`songList()` 為空時顯示訊息且確認鈕停用；零 `pageerror`。
- [ ] **Step 2:** 執行，預期 FAIL。
- [ ] **Step 3:** 實作畫面、CSS 3D 與切換邏輯；更新 `full-flow.mjs`、`nova.mjs`、`real-file.mjs` 中從 `#mMatch` 直接走到構築畫面的步驟，加入選曲步驟。
- [ ] **Step 4:** 手動視覺驗證：桌機 1280×800 與手機 390×780 的選曲畫面截圖（含切換中途）放到 scratchpad，在報告中描述立體感與是否遮擋資訊。
- [ ] **Step 5:** `npm test`、`songselect.mjs`、`manifest.mjs`、`smoke.mjs`、`real-file.mjs`、`nova.mjs`、`judge.mjs` 全 PASS（不跑 `full-flow`，留到 Task 8）；Commit `feat: song select screen with 3D cards and theme backgrounds`。

---

### Task 7: 編譜工具保留與編輯 meta／music

**Files:**
- Modify: `tools/chart-editor.html`、`tests/browser/editor.mjs`

**Interfaces:**
- Consumes: Task 1 欄位格式
- Produces: 匯入再匯出一份帶 `meta`、`music`、`audio` 與任意其他譜面層級欄位的譜，輸出與輸入的這些欄位深度相等；編輯器新增 `meta.title`（文字）與 `meta.difficulty`（1–5 選單）欄位，欄位留空則不輸出 `meta`；匯出仍須先通過 `BA.validateChart`（含新規則）。

- [ ] **Step 1:** 寫失敗測試（`editor.mjs` 擴充）：匯入 `charts/night.js` 的內容，不做修改直接匯出，匯出物的 `meta`、`music`（含 `motif`）與 `sections` 深度等於 `BA.charts.night`；匯入帶未知欄位 `x: 1` 的譜，匯出仍保留 `x`；把 `difficulty` 改成 4、`title` 改成「測試」後匯出，讀回值為 4 與「測試」；填入 `difficulty` 0 時匯出被擋並顯示 `validateChart` 的錯誤；`meta` 兩欄皆空時匯出物沒有 `meta` 鍵。
- [ ] **Step 2:** 執行，預期 FAIL；實作；執行，預期 PASS，且既有編輯器測試仍 PASS。
- [ ] **Step 3:** Commit `feat: chart editor preserves and edits meta/music`。

---

### Task 8: 整合、文件與最終驗證

**Files:**
- Modify: `README.md`、`docs/progress-report.md`、`tests/browser/full-flow.mjs`、`docs/design/v0.4-backlog.md`（新增「選曲與新曲」一節）

**Interfaces:**
- Consumes: Task 1–7

- [ ] **Step 1:** 更新 `full-flow.mjs`（若 Task 6 未完整處理）：流程含選曲；改為對三首曲各自斷言：選曲畫面可選到它、構築畫面標題含曲名、對戰能開始並在曲長內不丟錯（完整流程只跑一首完整對戰，其餘兩首各跑前 20 秒即停止，以免測試過久）。
- [ ] **Step 2:** `npm test`、全部 `tests/browser/*.mjs`（含 `full-flow`，桌機與手機）皆 PASS；`full-flow` 跑 2 次確認不 flaky。
- [ ] **Step 3:** 更新 `README.md`（新增曲子的流程：寫譜、放進 `charts/`、在 `charts/manifest.js` 加一行；譜面 `meta`／`music` 欄位說明；選曲畫面操作）與 `docs/progress-report.md`（選曲與新曲已完成、仍待試玩）；把 v0.4 README 中「只有 full 與 practice 可玩」的描述改正；在 backlog 加本輪遺留項目。
- [ ] **Step 4:** 以最高階模型審查整個 `feature/song-select` 分支（對照 spec 與本計劃 Review Focus），修正發現的問題。
- [ ] **Step 5:** Commit；詢問 Yung 是否推送與合併。

---

## Self-Review

- **Spec 覆蓋：** §4 選曲畫面（3D 卡片、切換動畫、主題背景、四項資訊、流程、記住上次）→ Task 6；資料（meta、最高分、目標覆寫、manifest）→ Task 1、4；音樂參數與三首暫定曲 → Task 2、3；圖像 → Task 5；編譜工具 → Task 7；§5 驗收（`validateChart` 測試、選曲畫面測試、三首完整跑、難度與密度遞增、`full` 逐步相同、最高分規則）→ Task 1、2、3、4、6、8；§3 限制（file://、無 fetch、減少動態、手機、教學不變）→ Global Constraints 與 Task 4、6。
- **型別一致：** `validateChart`、`chartDuration`、`formatDuration`、`musicOf`、`DEFAULT_MUSIC`、`KITS`、`coverSvg`、`chartDensity`、`songList`、`chartById`、`goalFor`、`recordBest`、`startMatch`、`profile.bestScores/lastSong` 的名稱與簽名在定義與使用任務中一致。
- **比例：** 計劃只給簽名、數值與斷言，函式本體留給實作者；Task 2 的黃金檔與 Task 6 的視覺驗證是唯二需要較多步驟的地方，因為它們把關最大的風險。
- **偏離 spec 之處（需 Yung 確認）：** 流程採「對戰 → 選曲 → 構築（能力卡）→ 開始」，spec 寫「選曲 → 開始對戰 →（沿用）構築／出戰流程」，兩種順序都說得通，我取前者，因為構築畫面要顯示所選曲的目標。
