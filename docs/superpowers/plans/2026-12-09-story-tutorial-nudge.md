# 故事出擊前「阿哲便條」新手引導 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 沒做過教學 1 的玩家第一次在地球任務卷宗按「展開行動」時，先看到阿哲便條（去練手／直接上），練完回辦案桌。

**Architecture:** `src/storyUi.js` 只負責畫便條、問兩個 callback；判斷「要不要攔」、開教學、回桌面都在 `index.html`（它握有 `profile`、`startCoachRun`、`openStoryDesk`）。跳過旗標只放記憶體。規則引擎、config、回放都不碰。

**Tech Stack:** 無打包的瀏覽器 JS；Playwright 瀏覽器測試（`tests/browser/helpers.mjs`）；`node --test` 單元測試。

**Spec:** `docs/superpowers/specs/2026-12-09-story-tutorial-nudge-design.md`

## Global Constraints

- 只檢查 `profile.tut1`；教學 2 不攔。
- 只接地球篇（`openStoryDesk` 地球那支 `BA.storyUi.create`）。
- 「直接上」之後本次開遊戲期間不再攔；旗標不寫存檔、不進回放。
- 新文字走 `BA.t()`，鍵名 `story.nudge.*`，zh-TW／zh-CN／en／fr 四檔鍵集合必須相同（`tests/i18n.test.mjs` 檢查）。
- 不改 `src/engine/`、`src/config.js`（`cfgHash` 不變）。

## Review Focus

1. 教學中途按「離開教學」：從便條進來的要回辦案桌，不是主選單。→ Task 2 測試。
2. 已完成教學 1 的存檔：完全不出現便條，`#storyLaunchMatch` 直接開打。→ Task 2 測試（`story-bridge.mjs` 種子補 `tut1 = true` 後原流程不變）。
3. 從主選單「練手」正常進教學 1：結果頁維持原本「前往教學 2／回主選單」，不出現「回辦案桌」。→ Task 2 測試。
4. 「直接上」後同一次再進卷宗按展開行動：不再出現便條。→ Task 2 測試。
5. 便條的「放回桌面 ✕」：等於取消，不開打也不記成跳過。→ Task 1 實作說明（沿用 `openProp` 的關閉行為）。

---

### Task 1: storyUi 便條＋文字

**Files:**
- Modify: `src/storyUi.js`（`#storyLaunchMatch` 的 onclick，約 1510 行）
- Modify: `src/i18n/zh-TW.js`、`zh-CN.js`、`en.js`、`fr.js`

**Interfaces:**
- Produces（`BA.storyUi.create(opts)` 新增的選用 opts）：
  - `needsTutorial(): boolean` — 回 true 就先顯示便條。
  - `onGoTutorial(): void` — 「去練手」。
  - `onSkipTutorial(): void` — 「我懂，直接上」，之後由 storyUi 照原流程呼叫 `opts.onLaunchMatch(getSt())`。
- 便條 DOM：`#storyNudge`（容器）、`#storyNudgeGo`、`#storyNudgeSkip`。

- [ ] **Step 1: 加 i18n 鍵（四檔，鍵相同）**

zh-TW 定稿文字：
```
'story.nudge.title': '阿哲塞來的紙條',
'story.nudge.body': '第一單別空手上。先下地下室練手，跟著錄音帶拍一輪——十分鐘就好，NOVA 不會等你邊打邊學。',
'story.nudge.go': '去練手',
'story.nudge.skip': '我懂，直接上',
```
其他三檔給對應翻譯。

- [ ] **Step 2: 跑單元測試確認鍵集合一致**

Run: `node --experimental-websocket --test tests/i18n.test.mjs`
Expected: PASS

- [ ] **Step 3: 改 `#storyLaunchMatch` onclick**

`opts.needsTutorial && opts.needsTutorial()` 為真時：`openProp()` 顯示紙條（`real-paper` + `sticky-note` 樣式，文字用 `BA.t`），兩鈕綁 `onGoTutorial`（先 `closeProp()`）與 `onSkipTutorial` 後 `closeProp()`＋`opts.onLaunchMatch(getSt())`；否則照舊。

- [ ] **Step 4: Commit**

```bash
git add src/storyUi.js src/i18n/zh-TW.js src/i18n/zh-CN.js src/i18n/en.js src/i18n/fr.js
git commit -m "feat(story): Azhe nudge note before first strike (storyUi + i18n)"
```

### Task 2: index.html 接線、回程、瀏覽器測試

**Files:**
- Modify: `index.html`（地球 `BA.storyUi.create({...})` 約 12796 行；`startTutorial` 約 13298 行；tut1 結果 CTA 約 12510 行；`EARTH_TAG` 加 `desk: '回辦案桌'`）
- Modify: `tests/browser/story-bridge.mjs`（種子補 `profile.tut1 = true;`，讓既有流程不被便條攔）
- Create: `tests/browser/story-nudge.mjs`

**Interfaces:**
- Consumes: Task 1 的三個 opts 與 `#storyNudgeGo`／`#storyNudgeSkip`。
- Produces：
  - `let storyNudgeSkipped = false;`、`let tutFromStory = false;`（index.html 模組層）
  - `startTutorial(id, extra = {})`：`extra.onExit` 傳給 `startCoachRun`。
  - `backToEarthDesk(): void` — `tutFromStory = false; openStoryDesk({ faction: 'earth' })`。

- [ ] **Step 1: 寫失敗的瀏覽器測試 `tests/browser/story-nudge.mjs`**

照 `story-bridge.mjs` 開頭方式 `launchGame(DESKTOP)`、`profile = freshProfile(); profile.lastSong = 'practice'; save();`，點 `#mStory` 進桌面，走到 `#storyLaunchMatch`（可直接沿用 story-bridge 第 45–70 行的 Day 1 步驟）。斷言：
1. 點 `#storyLaunchMatch` → `#storyNudge` 出現、`state.running === false`。
2. 點 `#storyNudgeGo` → 進教學（`tut.active === true`、`state.kind === 'tut1'`）。
3. 點 `#cExit` → `#storyDesk` 可見（不是 `#menu`）。
4. 再走到 `#storyLaunchMatch`，點 `#storyNudgeGo`，再 `evaluate(() => { finish(); })` 結束教學 → `#rCta [data-act="desk"]` 存在且是 `.btn-main`；`profile.tut1 === true`；點它 → `#storyDesk` 可見。
5. 再按 `#storyLaunchMatch` → 不出現 `#storyNudge`，`state.running` 變 true。
6. 新存檔（reload + fresh profile），到便條點 `#storyNudgeSkip` → 開打；回桌面後同一次再按展開行動 → 不出現便條。
7. 從主選單 `startTutorial(1)` 正常進教學並 `finish()` → `#rCta [data-act="desk"]` 不存在，`[data-act="next"]` 存在。

- [ ] **Step 2: 跑測試確認失敗**

Run: `PW_CHROMIUM="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node tests/browser/story-nudge.mjs`
Expected: FAIL（斷言 1，`#storyNudge` 不存在）

- [ ] **Step 3: 實作接線**

- 地球 `create` 加：`needsTutorial: () => !profile.tut1 && !storyNudgeSkipped`、`onSkipTutorial: () => { storyNudgeSkipped = true; }`、`onGoTutorial: () => { tutFromStory = true; startTutorial(1, { onExit: backToEarthDesk }); }`。
- tut1 CTA：`tutFromStory` 為真時主要鈕是 `btn('回辦案桌', 'btn-main', backToEarthDesk, 'desk')`，`前往教學 2` 改 `btn-ghost`（act `next`）；否則照舊。
- 確認 `finish()` 對 `tut1` 不會呼叫 `tut.onExit`；若 `tut.onExit` 殘留，在 CTA 分支清成 null。

- [ ] **Step 4: 跑測試確認通過**

Run: 同 Step 2
Expected: PASS

- [ ] **Step 5: 回歸**

Run（各自）：`story-bridge`、`ring-story-bridge`、`moon-story-bridge`、`results-earth`、`tutorial-rhythm`、`i18n`、`match-golden`，以及 `npm test`
Expected: 全部 PASS

- [ ] **Step 6: Commit**

```bash
git add index.html tests/browser/story-bridge.mjs tests/browser/story-nudge.mjs
git commit -m "feat(story): route first strike through tutorial 1 and back to the desk"
```
