# Handoff：W46 故事模式底層、地球篇 Day 1–4 桌面原型與引擎橋接

> 給製作人與本地端接手之開發／AI 工作階段。建議同時參照：[story-timeline.md](design/story-timeline.md)、[w30-faction-base-design.md](design/w30-faction-base-design.md)（§3／§6）、[belief-network.md](design/belief-network.md)、[factions-roster-and-cards.md](design/factions-roster-and-cards.md)、[earth-day1-prototype.md](design/earth-day1-prototype.md)〜[earth-day4-prototype.md](design/earth-day4-prototype.md)。
>
> **一句話狀態（2026-12-06）：地球篇第一幕（Day 1–4）底層資料／純邏輯狀態機、接上 `BA.story` 的 v4 桌面查案互動原型，以及 `index.html` 無感開局轉譯橋接與存檔隔離均已完成並通過自動測試；4 段線性堆疊 commit 已推送至 `origin/feat/w46-index-story-bridge`（基於 `origin/main` `9ec8978`），對應 [PR #200](https://github.com/IYungHuang/beat-attack/pull/200)（OPEN 待覆核合併）。所有 Day 1–4 的 `chartId` 維持 `null`，對局增益數值均標記 `【推測】` 待真人試玩校正。**

---

## 1. 分支與合併進度總表

| 階段 | 分支／PR | Commit | 狀態 | 內容摘要 |
| :--- | :--- | :--- | :--- | :--- |
| 前置底層 | `feat/w46-story-core`（[PR #198](https://github.com/IYungHuang/beat-attack/pull/198)） | `d6b6c22` | ✅ 已合併 `main` | 修補 `home-panel.mjs`／`real-file.mjs`；同步轉譯規格至設計文件；新增地球篇 Day 1–2（`src/missions/earth.js`、`src/story.js`、`tests/story.test.mjs`） |
| Day 3–4 樣張 | `docs/earth-day3-4-prototype`（[PR #199](https://github.com/IYungHuang/beat-attack/pull/199)） | `9ec8978` | ✅ 已合併 `main` | 新增 `docs/design/earth-day3-prototype.md` 與 `docs/design/earth-day4-prototype.md`（M6 第三／四層、記憶與信念衝擊、環／月解鎖） |
| 步驟 1｜Day 1–4 狀態機 | `feat/w46-earth-day3-4`（含於 [PR #200](https://github.com/IYungHuang/beat-attack/pull/200)） | `ac5a67d` | 🚀 已推送（OPEN） | 擴充 `earth.js` 至 Day 1–4、`story.js` 新增記憶／信念狀態（`linked`/`shaken`/`broken`＋重連）／陣營解鎖、Day 1→4 `BA.replaySolo` 全流程測試 |
| 步驟 2｜桌面原型 v4 | `feat/w46-earth-prototype-d1-4`（含於 [PR #200](https://github.com/IYungHuang/beat-attack/pull/200)） | `a67f8b6` | 🚀 已推送（OPEN） | `prototypes/earth-desktop-prototype.html` 移除重複狀態、全面改由 `BA.story` 驅動 Day 1–4，新增 `tests/browser/earth-story-prototype.mjs` |
| 步驟 3｜引擎轉譯橋接 | `feat/w46-index-story-bridge`（[PR #200](https://github.com/IYungHuang/beat-attack/pull/200)） | `dae8e5d` | 🚀 已推送（OPEN） | `index.html` 載入故事模組與 `startStoryMatch`／`finishStory`／`profile.story` 轉譯隔離橋接，新增 `tests/browser/story-bridge.mjs` |
| 步驟 4｜接手文件與本地提示 | `feat/w46-index-story-bridge`（[PR #200](https://github.com/IYungHuang/beat-attack/pull/200)） | `911e1a5`（含本更新） | 🚀 已推送（OPEN） | 新增 `docs/handoff-w46-story.md`（含本地 AI 接手提示詞）、同步 `docs/handoff-construction.md` §3／§5 與 PR #200 狀態 |

> **接手提醒**：上述 `ac5a67d` → `a67f8b6` → `dae8e5d` → `911e1a5`（與接手文件同步 commit）已線性推送至遠端 `origin/feat/w46-index-story-bridge`，本地端只要拉取該單一分支即可取得完整進度（PR #200 保持開啟，待本地試玩與覆核後再合併進 `main`）。

---

## 2. 本地端接手步驟（拉取、試開與自動驗證）

### 2.1 拉取與環境準備
```bash
# 初次在本地建立追蹤分支
git fetch origin
git checkout -b feat/w46-index-story-bridge origin/feat/w46-index-story-bridge

# 若本地已有 feat/w46-index-story-bridge，直接快轉同步
git pull --ff-only

# 安裝相依套件（若已安裝可省略）
npm ci --no-audit --no-fund
```

### 2.2 直接檢視與啟動（無須等真實配曲）
- **桌面查案互動原型（獨立 Day 1–4 樣張）**：可直接用瀏覽器以 `file://` 開啟 `prototypes/earth-desktop-prototype.html`，或執行 `npm run dev` 後瀏覽 `/prototypes/earth-desktop-prototype.html`。
- **主遊戲橋接檢查（瀏覽器／Electron 桌面版）**：執行 `npm run dev`（瀏覽器）或 `npm run electron`（桌面殼試玩），於 DevTools Console 呼叫 `startStoryMatch({ chartId: 'night', seed: 777 })` 即可實際打一場帶桌面／路線增益的故事對局，結束後會寫入 `profile.story`。

### 2.3 自動化驗證指令清單
*(Linux 環境若使用系統 Chrome，請加上 `PW_CHROMIUM=/usr/bin/google-chrome`；macOS 本機若 Playwright 已裝 Chromium 可省略)*

```bash
# 1. 故事狀態機＋重播確定性＋存檔簽章單元測試（26 項）
node --experimental-websocket --test tests/story.test.mjs tests/replay.test.mjs tests/saveguard.test.mjs

# 2. 全套 Node 單元測試（879 項；缺少 ffmpeg 時 tests/onsets.test.mjs 預期略過 2 項）
npm test

# 3. 地球篇桌面原型 Day 1–4 E2E（含 B 級遮罩、CRT 補齊、DECOY/OVERDRIVE/SKIM 圖檔、信念斷線與阻擋）
node tests/browser/earth-story-prototype.mjs

# 4. index.html 故事橋接 E2E（參數注入、自由模式完全隔離、BA.replaySolo、saveguard v2 跨 reload、斷線過濾）
node tests/browser/story-bridge.mjs

# 5. 關鍵瀏覽器與黃金向量回歸
node tests/browser/smoke.mjs
node tests/browser/real-file.mjs
node tests/browser/replay.mjs
node tests/browser/earth-wall.mjs
node tests/browser/match-golden.mjs
```

---

## 3. 已定案架構與不可破壞鐵律

1. **零規則與零 `cfgHash` 改動**：
   - 絕不修改 `src/engine/`、`src/config.js`、`src/judge.js`、`src/saveguard.js`、`src/replay.js` 或 `BA.cfgHash()`。
   - 所有故事路線分岔與桌面籌備增益，一律由 `BA.story.buildMatchParams()` 轉譯為開局參數 `{ energy, ai, rhythm, growth, loadout, pets }` 注入既有引擎，並隨 `BA.createRecorder` 完整寫入回放 `rep.*`。
2. **雙模式完全隔離**：
   - `startSong`／`resetRun` 於 `opts.story` 路徑透過 `replayInit` 屏蔽自由模式的 `profile.talents`、`BA.growthFor(profile)`、`profile.cardLevels` 與 `profile.cardBranches`。
   - `finish()` 在 `recorder.done()` 之後早退進入 `finishStory()`，**不寫入** `profile.coins`、`profile.wins`、`profile.bestScores`、`profile.petBond`、`profile.owned`（局內掉落）或 `profile.levelHist`。
   - 信念動搖（`shaken`）／斷線（`broken`）只影響故事模式待命池，`BELIEF` 自由模式（回憶宮殿）永遠不斷線。
3. **存檔向下相容與純資料邊界**：
   - `freshProfile()` 不預先塞入 `story`；`adoptSavedProfile()` 僅在舊檔帶 `data.story` 時執行 `BA.story.normalize()`，未開始故事時不污染舊存檔。
   - `BA.saveguard.v2Checksum` 的 `V2_FIELDS` 未更動，`profile.story` 不觸發存檔篡改判定。
   - `src/missions/*.js` 與 `src/story.js` 皆位於 `src/` 目錄下，自動被 `tools/build-pages.mjs` 與 `server/server.mjs`（`STATIC_ALLOW`）涵蓋。
4. **正典防劇透與不卡關原則**：
   - 文本絕不確認或否認神諭真假／外星接觸；貴族絕不下場；地球線絕不提前揭露「月球職員 3 秒轉交公文」或「月球糧水結構依賴」。
   - `chartId` 在製作人聽歌指定前一律為 `null`。
   - 不論對決為 S／A、B 或 C／Fail，隔日皆恢復完整 `power: 3` 夜班時段，絕不軟鎖；Day 4 結算不論勝負必解鎖 `['ring', 'moon']` 並生成記憶節點 `'that-night'`。

---

## 4. 檔案與關鍵符號索引

| 檔案 | 職責 | 關鍵符號／入口 |
| :--- | :--- | :--- |
| [src/missions/earth.js](../src/missions/earth.js) | 地球篇 Day 1–4 任務資料、路線、`actions` 與 `onResolve` 規則 | `BA.MISSIONS.earth.days`（`earth-d1`〜`earth-d4`） |
| [src/story.js](../src/story.js) | 純邏輯狀態機與引擎開局參數轉譯層（無 DOM／無副作用） | `freshState`、`normalize`、`markCompared`、`linkRedString`、`pickTactic`、`pickBeliefs`、`getBeliefState`、`reconnectBelief`、`performPrep`、`strikeCheck`、`buildMatchParams`、`gradeMatchResult`、`resolveStrike` |
| [prototypes/earth-desktop-prototype.html](../prototypes/earth-desktop-prototype.html) | v4 地下室查案互動桌面原型（直連 `BA.story`，可 `file://` 開） | `renderDesk`、`openDualPapers`、`openCorkboard`、`openNotebook`、`openStrikePrep`、`renderCompletionDialog`、`resolveDay` |
| [index.html](../index.html) | 主程式無感開局轉譯橋接、存檔正規化與故事結算分流 | `adoptSavedProfile`、`storyStateOf`、`startSong`、`finish`、`startStoryMatch`、`finishStory` |
| [tests/story.test.mjs](../tests/story.test.mjs) | 狀態機、舊存檔升級、`saveguard`、Day 1→4 真實引擎＋重播單元測試 | 8 項 Subtest（含全流程 `BA.replaySolo` 逐位元檢驗） |
| [tests/browser/earth-story-prototype.mjs](../tests/browser/earth-story-prototype.mjs) | 桌面查案原型 Day 1–4＋信念斷線＋陣營解鎖 Playwright E2E | `run()`（雙情境全桌面熱區與圖檔檢查） |
| [tests/browser/story-bridge.mjs](../tests/browser/story-bridge.mjs) | `index.html` 故事橋接 Playwright E2E | `startStoryMatch` → 實戰 → `finishStory` → reload → `broken` 過濾 |

---

## 5. 已通過之驗證紀錄（實測數字）

- **Story / Replay / Saveguard 單元測試**：`26/26 PASS`（含 `tests/story.test.mjs` `8/8 PASS`）
- **全套單元測試（`npm test`，於 `ac5a67d` 時全量執行）**：`877 passed, 0 failed, 2 skipped`（`tests/onsets.test.mjs` 缺少系統 `ffmpeg` 之預期略過）
- **原型 E2E（`tests/browser/earth-story-prototype.mjs`）**：`PASS`（0 console/page errors，全圖片載入正常）
- **`index.html` 橋接 E2E（`tests/browser/story-bridge.mjs`）**：`PASS`（0 console/page errors）
- **既有瀏覽器與黃金對局回歸**：
  - `smoke.mjs`：`PASS`（`1280x800` 與 `390x780`）
  - `real-file.mjs`：`PASS`
  - `replay.mjs`：`PASS`（實戰錄製＋`#r=` URL 分享往返重播一致）
  - `earth-wall.mjs`：`PASS`（`earth-wall OK`＋`earth-wall paper OK`）
  - `match-golden.mjs`：**`15/15 PASS`**（全部維持逐位元不變）

---

## 6. 後續接手清單

### A. 待製作人本地端試讀／試玩裁決（人工前置）
1. 審閱 [earth-day3-prototype.md](design/earth-day3-prototype.md) §6 與 [earth-day4-prototype.md](design/earth-day4-prototype.md) §6 製作人試讀檢核表。
2. 實開 [earth-desktop-prototype.html](../prototypes/earth-desktop-prototype.html) 體驗 Day 1–4 的 42 天反推、亮轉冷節奏、信念斷線紅線劃痕與陣營解鎖提示。
3. 聽歌指定地球篇 Day 1–4 各自對應的 `chartId`，實機對決後校正 `src/missions/earth.js` 內標記為 `【推測】` 的增益數字（能量、`winMs`、`aiSkillDelta`、`aiCastMult`、`flowMult` 等）。

### B. 下一階段可施工工作包
1. **W46 正式介面與太陽系遠景接線**：
   - 把地球查案桌面（或獨立 `src/storyUi.js`）正式接上 `#mStory`（「線索」海報）並移除 `aria-label="線索（尚未開放）"`，將 `finishStory()` 結束後的 CTA 導回查案桌面呈現早晨承接／結算。
   - 將 `profile.story.unlockedFactions`（預設僅 `['earth']`、Day 4 後解鎖 `['ring', 'moon']`）接入 `src/cosmos.js` 故事遠景可選天體鎖定／解鎖發亮邏輯（僅作用於故事流程；自由模式維持可自由切換外觀）。
2. **地球篇後半（階段四「公開」與階段五「貢船」）**：
   - 依 `docs/design/story-timeline.md` §6 補齊 Day 5+ 設計樣張與 `src/missions/earth.js` 後段（謹守「地表發射港／運糧線攔截、絕不上太空攻擊月球、貴族不下場」邊界）。
3. **戴森環篇／月球篇（`src/missions/ring.js`、`src/missions/moon.js` 與桌面設計）**：
   - 待地球篇確定後展開，並於月球線桌面事件首次揭露「3 秒轉交公文」與「糧水結構性不自給」交會視角。

---

## 7. 已知陷阱與注意事項

- **`index.html` 的 IIFE 包裝不可更動**：`tests/browser/helpers.mjs` 與 `tests/browser/real-file.mjs` 以精確字串移除 `<script>\n(() => {\n'use strict';` 與 `\n})();\n</script>`；改動前後空白或結構會導致多數瀏覽器測試失效。
- **引擎單雙寵儲存差異**：`src/engine/match.js`（L152–167）在僅裝備 1 隻信念時存於 `ME().pet`、裝備 2 隻時存於 `ME().pets`（`petsOf()` 讀兩者）；測試與 UI 檢查時需兩者相容（例如信念斷線後只剩 1 隻出戰的情況）。
- **`#mStory` 主題顯示規則**：`index.html:457` 預設隱藏，但 W32 在 `src/theme.css:488` 已讓 `dystopia` 主題顯示 `#mStory`（「線索」海報，由 `tests/browser/earth-wall.mjs` 驗證），而 `neon`／`white` 仍保持 `display: none`。
- **既存無關提醒（未動）**：`index.html:13602` 舊程式檢查 `window.BA.beliefOf`，而 `src/beliefs.js` 實際匯出為 `BA.belief.line(...)`（目前安全 no-op，與本任務無關，留待日後清理）。
- **無頭 `match-golden.mjs` 耗時較長**：在無頭軟體 WebGL（SwiftShader）環境跑完 15 條約需 5–6 分鐘；建議單獨執行 `match-golden.mjs`，避免和全套其他瀏覽器測試串在同一個長指令內觸發逾時。

---

## 8. 給本地端 AI 工作階段的接手提示詞（可直接複製貼上）

````markdown
你正在本地端接手 Beat Attack（`IYungHuang/beat-attack`）的 W46 故事模式開發工作階段。

### 目前分支與 PR 狀態
- `origin/main` 位於 `9ec8978`（已合併 PR #198 故事底層 Day 1–2 與 PR #199 地球篇 Day 3–4 設計樣張）。
- 目前工作分支為 `feat/w46-index-story-bridge`（對應 **PR #200**，開啟中、尚未合併），依序包含以下線性堆疊 commit：
  1. `ac5a67d`：地球篇第一幕（Day 1–4）任務資料（`src/missions/earth.js`）＋純邏輯狀態機（`src/story.js`）＋全流程 `BA.replaySolo` 測試（`tests/story.test.mjs`）。
  2. `a67f8b6`：桌面查案互動原型 v4（`prototypes/earth-desktop-prototype.html`）改由 `BA.story` 驅動 Day 1–4 ＋ E2E 驗收（`tests/browser/earth-story-prototype.mjs`）。
  3. `dae8e5d`：`index.html` 無感轉譯橋接（`startStoryMatch`、`finishStory`、`profile.story` 正規化與自由模式隔離）＋ E2E 驗收（`tests/browser/story-bridge.mjs`）。
  4. `911e1a5`（與接手文件更新 commit）：`docs/handoff-w46-story.md` 與 `docs/handoff-construction.md`。

### 必讀接手文件順序
1. `docs/handoff-w46-story.md`（W46 全貌、不變量、檔案索引、驗證指令、地雷與後續清單）
2. `docs/handoff-construction.md`（§3 與 §5 W46 紀錄）
3. `docs/design/earth-day1-prototype.md` 〜 `docs/design/earth-day4-prototype.md`（§6 製作人試讀檢核表）
4. `docs/design/story-timeline.md`、`docs/design/w30-faction-base-design.md`（§3／§6）、`docs/design/belief-network.md`

### 不可破壞鐵律
1. **零引擎／零 `cfgHash` 改動**：絕不修改 `src/engine/`、`src/config.js`、`src/judge.js`、`src/saveguard.js`、`src/replay.js` 或 `BA.cfgHash()`；故事效果一律經 `BA.story.buildMatchParams()` 轉譯為開局參數。
2. **雙模式完全隔離**：`opts.story` 經 `replayInit` 屏蔽天賦／成長／等級分歧，`finishStory()` 不寫金幣／勝場／高分／羈絆／局內掉落；信念 `shaken`/`broken` 僅作用於故事模式，不影響 `BELIEF` 自由模式。
3. **存檔相容**：`freshProfile()` 不預塞 `story`，`adoptSavedProfile()` 僅在舊檔有 `data.story` 時執行 `BA.story.normalize()`，不觸發 `saveguard` v2 篡改判定。
4. **`index.html` IIFE 包裝不可更動**：不可改變 `<script>\n(() => {\n'use strict';` 與 `\n})();\n</script>` 格式，否則瀏覽器測試輔助工具會解析失敗。
5. **正典邊界與不卡關**：Day 1–4 `chartId` 預設為 `null` 等製作人指定；絕不確認/否認神諭真假或外星接觸、貴族不下場、地球線不提前揭露月球「3 秒轉交公文」或糧水依賴；Day 4 結算不論勝負必解鎖 `['ring', 'moon']`。

### 本地端起手驗證指令
```bash
node --experimental-websocket --test tests/story.test.mjs tests/replay.test.mjs tests/saveguard.test.mjs
npm test
node tests/browser/earth-story-prototype.mjs
node tests/browser/story-bridge.mjs
```
（Linux 若使用系統 Chrome 請加 `PW_CHROMIUM=/usr/bin/google-chrome`；`node tests/browser/match-golden.mjs` 建議單獨執行。）

### 目前待配合事項與下一步
- **製作人試讀／試玩裁決**：審閱 Day 3–4 樣張 §6、實開 `prototypes/earth-desktop-prototype.html`、聽歌指定 Day 1–4 `chartId` 並校正 `src/missions/earth.js` 內標記 `【推測】` 的增益數值；透過 `npm run dev` 或 `npm run electron` 實測 `startStoryMatch({ chartId: 'night', seed: 777 })`。
- **後續施工順序**：
  1. 依試玩裁決更新 `src/missions/earth.js`（`chartId` 與增益數值）並覆核合併 PR #200。
  2. 將地球查案桌面正式掛上 `#mStory`（「線索」海報）＋ `finishStory()` 結算 CTA 回流 ＋ `src/cosmos.js` 依 `profile.story.unlockedFactions` 顯示陣營解鎖。
  3. 補齊地球篇後半（階段四「公開」、階段五「貢船」），之後展開戴森環篇／月球篇。

請先確認目前工作區 `git status` 與 `docs/handoff-w46-story.md`，並協助製作人跑完本地驗證與試玩前置準備，等待製作人對試玩與曲目指定的指示再動手改碼。
````

