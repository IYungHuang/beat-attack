# 本機玩家＋三個存檔位＋存檔看得見 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 開遊戲可選玩家與三個存檔位之一、可刪除；存檔時看得到 💾；每格第一次結算說明何時存檔。

**Architecture:** 名冊與存檔鍵的規則全放新純模組 `src/players.js`（UMD，可單元測試，在 `<head>` 主題腳本之前載入）。`index.html` 把固定的 `SAVE_KEY` 換成 `BA.players.currentKey()`；換玩家／換格＝寫名冊的 `last` 後 `location.reload()`（沿用 `resetSave()` 的做法）。選擇畫面、💾、說明便條是 `index.html` 的畫面層。

**Tech Stack:** 無打包瀏覽器 JS；`node --test`；Playwright（`tests/browser/helpers.mjs`）。

**Spec:** `docs/superpowers/specs/2026-12-09-players-and-save-slots-design.md`

## Global Constraints

- 舊鍵 `beat-attack-proto-v03` ＝ 玩家 `p1` 第 1 格，**不搬資料**；其餘格 `beat-attack-proto-v03:<玩家id>:<格號>`。
- 名冊鍵 `ba.players`：`{ v:1, players:[{ id, name, pinHash?, createdAt }], last:{ player, slot } }`。
- 沒有名冊時自動建立 `{ id:'p1', name:'玩家 1' }`、`last:{ player:'p1', slot:1 }`，不跳選擇畫面。
- 開場後跳「誰在玩」的條件：名冊 ≥ 2 位玩家，或目前玩家 ≥ 2 格有存檔。
- 密碼：4 位數字、選填、存雜湊；**只在切換到另一位玩家時問**，開遊戲接上次玩家不問。
- 刪一格要確認（寫出摘要＋「無法復原」）；刪玩家要輸入玩家名稱；正在玩的那格被刪 → 回選擇畫面。
- 💾「已存檔」：右上角 1.2 秒；3 秒內只閃一次；一曲進行中不閃、結算時補閃一次；`body.reduced-motion` 不淡入。
- 第一次說明：每格存檔內 `toldSave`；第一次看到結算時出便條（可關）。
- `ba.cardHints` 改進存檔欄位 `cardHints`；首次載入把舊裝置紀錄複製給 p1／第 1 格。延遲、雙人分割、`ba.lanName` 留在裝置。
- 「重置原型進度」改名「刪除這個存檔」，只刪目前這格。匯出／匯入只作用目前這格。
- 新文字走 `BA.t()`，四語（zh-TW、zh-CN、en、fr），`tests/i18n.test.mjs` 必過。
- 不動 `src/engine/`、`src/config.js`；`match-golden`、`music-golden` 逐位元不變。

## Review Focus

1. 名冊 JSON 壞掉或 `last` 指向不存在的玩家／格 → 退回 p1／第 1 格、不當機、不覆蓋舊存檔。→ Task 1 測試。
2. 舊玩家（只有舊鍵、沒有名冊）升級後進度完全一樣，主題在畫面繪製前就正確。→ Task 2 瀏覽器測試。
3. 刪掉「正在玩的那格」或「正在玩的玩家」→ 回選擇畫面，不會用空存檔把別格蓋掉。→ Task 3 測試。
4. 一曲進行中 `save()`（例如第一次碰到機制）不閃 💾；結算才閃一次。→ Task 4 測試。
5. 換格後重新載入不重播開場、不重複跳選擇畫面（迴圈）。→ Task 3 測試。

---

### Task 1: `src/players.js` 名冊純函式

**Files:**
- Create: `src/players.js`
- Test: `tests/players.test.mjs`

**Interfaces:**
- Produces（`BA.players`，Node 以 `module.exports` 匯出；全部吃／回傳普通物件，不碰 DOM，`store` 參數是有 `getItem/setItem/removeItem` 的物件）：
  - `LEGACY_KEY = 'beat-attack-proto-v03'`、`ROSTER_KEY = 'ba.players'`、`SLOTS = 3`
  - `keyFor(playerId, slot): string` — `p1`/1 → `LEGACY_KEY`；其他 → `` `${LEGACY_KEY}:${playerId}:${slot}` ``
  - `loadRoster(store): Roster` — 讀不到／壞掉／`last` 無效 → 修好的名冊（含 p1），不寫回
  - `saveRoster(store, roster): void`
  - `currentKey(store): string` — `keyFor(loadRoster(store).last...)`
  - `addPlayer(roster, name, pin?): { roster, id }` — id 為 `p` + 遞增數字；名字去頭尾空白、空字串 → 拋錯；最多 8 位玩家
  - `removePlayer(store, roster, id): Roster` — 刪三格存檔＋名冊項；刪到沒人 → 回到只有 p1 的新名冊；`last` 指向被刪者 → 改到第一位玩家第 1 格
  - `removeSlot(store, playerId, slot): void`
  - `slotSummary(store, playerId, slot): null | { day: number|null, coins: number, savedAt: number|null }` — 讀那格 JSON；`story.day`（沒 story → null）
  - `shouldPick(store, roster): boolean` — 名冊 ≥ 2 位，或 `last.player` 有 ≥ 2 格非空
  - `hashPin(pin): string`（同步、純 JS 的簡單雜湊，例如 FNV-1a 加鹽 `'ba-pin:'`；註明非安全用途）、`checkPin(player, pin): boolean`（沒設 pin → true）
  - `migrateCardHints(store, roster): void` — 沒有 `roster.cardHintsMigrated` 時，把 `ba.cardHints` 併進 p1／第 1 格存檔的 `cardHints` 欄位，設旗標並存名冊

- [ ] **Step 1: 寫失敗的測試 `tests/players.test.mjs`**（用記憶體版 store）
  - `keyFor('p1',1) === 'beat-attack-proto-v03'`；`keyFor('p2',3) === 'beat-attack-proto-v03:p2:3'`
  - 空 store → `loadRoster` 有 p1「玩家 1」、`last` 為 p1/1；壞 JSON → 同上；`last:{player:'p9',slot:2}` → 修成 p1/1；`slot:5` → 修成 1
  - `addPlayer(r,'  小華 ')` → name `'小華'`、id `'p2'`；`addPlayer(r,'')` 拋錯；第 9 位拋錯
  - `removePlayer`：p2 三格鍵都被 `removeItem`；`last` 是 p2 → 變 p1/1；刪 p1 且只剩 p1 → 新名冊仍有 p1、舊鍵被刪
  - `slotSummary`：空 → null；`{coins:120, savedAt:5, story:{day:3}}` → `{day:3,coins:120,savedAt:5}`；沒 story → day null
  - `shouldPick`：1 位 1 格 → false；1 位 2 格 → true；2 位 → true
  - `checkPin`：沒設 → true；設 `'1234'` → `'1234'` true、`'0000'` false；`hashPin('1234') !== '1234'`
  - `migrateCardHints`：`ba.cardHints='{"SKIM":1}'`、舊鍵 `{coins:1}` → 舊鍵變 `{coins:1,cardHints:{SKIM:1}}`；第二次呼叫不再改
- [ ] **Step 2: 跑** `node --experimental-websocket --test tests/players.test.mjs` → Expected: FAIL（找不到模組）
- [ ] **Step 3: 實作 `src/players.js`**（照 `src/onboard.js` 的 UMD 樣式）
- [ ] **Step 4: 跑同上** → Expected: PASS
- [ ] **Step 5: Commit** `git add src/players.js tests/players.test.mjs docs/superpowers/specs/2026-12-09-players-and-save-slots-design.md docs/superpowers/plans/2026-12-09-players-and-save-slots.md` ／ `feat(save): roster and per-slot save keys (pure module)`

### Task 2: 接上存檔鍵、主題早讀、`savedAt`、卡牌提示

**Files:**
- Modify: `index.html`（`<head>` 主題腳本約 3989–3995；`SAVE_KEY` 約 5313；`save()` 約 5542；讀檔約 5351；`cardHint` 約 6693；`resetSave` 約 8353；匯入／匯出處 `grep -n SAVE_KEY index.html`）
- Test: `tests/browser/save-slots.mjs`（新）

**Interfaces:**
- Consumes: Task 1 全部。
- Produces: 全域 `let SAVE_KEY = BA.players.currentKey(localStorage)`（其餘程式照用 `SAVE_KEY`）；`profile.savedAt`、`profile.cardHints`、`profile.toldSave`（用到才設，不放進 `freshProfile`）。

- [ ] **Step 1: 寫失敗的瀏覽器測試 `tests/browser/save-slots.mjs`（第一段）**：
  - `launchGame` 的 `beforeGoto` 只放舊鍵 `{ coins: 777, theme: 'white' }`、沒有名冊 → 載入後 `profile.coins === 777`、`document.documentElement.dataset.theme === 'white'`、`localStorage['ba.players']` 已建立且 `last` 為 p1/1、沒有顯示 `#playerPick`。
  - `save()` 後舊鍵 JSON 有數字 `savedAt`。
  - 名冊 `last` 設 `{player:'p1',slot:2}` 並放 `beat-attack-proto-v03:p1:2 = {coins:5, theme:'neon'}` → 重新載入後 `profile.coins === 5`、主題 neon；舊鍵仍是 777（沒被蓋）。
  - `ba.cardHints='{"SKIM":1}'` 加舊鍵 → 載入後 `profile.cardHints.SKIM === 1`；呼叫 `cardHint('SKIM')` 不再提示（`popAbility` 沒被叫）。
- [ ] **Step 2: 跑** `PW_CHROMIUM="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node tests/browser/save-slots.mjs` → Expected: FAIL（第 2 格沒讀到）
- [ ] **Step 3: 實作**
  - `<head>`：在主題腳本前 `<script src="src/players.js"></script>`；主題腳本改讀 `BA.players.currentKey(localStorage)`（失敗退回舊鍵）。
  - 開頭讀檔前：`BA.players.saveRoster(localStorage, BA.players.loadRoster(localStorage))`（首次建立名冊）、`BA.players.migrateCardHints(...)`。
  - `save()`：寫入前 `profile.savedAt = Date.now()`。
  - `cardHint`：改用 `profile.cardHints`（沒有就建），然後 `save()`；不再寫 `ba.cardHints`。
  - `resetSave()`：確認文字改「刪除這個存檔」意思（i18n 鍵 `save.deleteThisConfirm`），只刪 `SAVE_KEY`。設定頁按鈕文字 `#mReset` → `save.deleteThis`、說明段落 → `save.deleteThisHint`。
- [ ] **Step 4: 跑同上** → Expected: PASS
- [ ] **Step 5: 回歸**：`npm test`；瀏覽器 `home-theme`、`story-bridge`、`two-player`、`real-file`、`manifest`（直接用舊鍵的測試）→ 全 PASS
- [ ] **Step 6: Commit** `feat(save): load the current slot, savedAt, per-slot card hints`

### Task 3: 「誰在玩」選擇畫面、切換、刪除、密碼

**Files:**
- Modify: `index.html`（新 `<section class="screen" id="playerPick">`；主選單 `.menu-top-hud` 加 `#btnPlayers`；開機 `openCosmos(false)` 附近 14510；cosmos `onClosed` 約 14475）
- Modify: `src/i18n/*.js`（四語新鍵 `save.*`）
- Test: `tests/browser/save-slots.mjs`（第二段）

**Interfaces:**
- Consumes: Task 1、2。
- Produces（index.html）：`openPlayerPick({ boot })`、`switchTo(playerId, slot)`（寫 `last`、`sessionStorage['ba.skipBootPick']='1'`、`location.reload()`）。

視覺：製作人 2026-12-09 選 **A 地球卷宗風**（草圖 https://claude.ai/artifact/CYxupHSz2ngAdmPShrTiGk 的 Main、States 兩張）：玩家＝人員卡（上次那位紅色上緣）、存檔位＝三份卷宗（上次那份金框、Enter 繼續）、刪除叫「銷毀」、標題「誰在值班？」、底部說明「進度會自動存檔…」；密碼 4 格、刪人員要打名字。

- [ ] **Step 1: 寫失敗的測試（第二段）**：
  - 名冊 2 位玩家（p1、p2 有 `pinHash` of `'1234'`），開機（測試旗標 `__BA_TEST_NO_COSMOS` 時直接檢查）→ `#playerPick` 顯示，預選 p1 第 1 格；按 Enter → 選擇畫面關閉，`profile` 是 p1/1。
  - 點 p2 → 出現 4 位數輸入；輸入 `0000` → 顯示錯誤、不切換；輸入 `1234` → 顯示 p2 三格（空格顯示「開新遊戲」）。
  - 點 p2 第 1 格「開新遊戲」→ 重新載入後 `profile.coins === 0`、名冊 `last` 為 p2/1、**沒有再跳選擇畫面、沒有重播開場**（`sessionStorage` 旗標被清掉）。
  - 格子摘要：p1/1 存 `{coins:120,savedAt:...,story:{day:3}}` → 格子文字含「第 3 天」「120」。
  - 刪 p1 第 2 格：確認框（`page.on('dialog')` 或自製確認，視實作）出現含「無法復原」→ 確認後 `localStorage` 該鍵不存在。
  - 刪「正在玩」的那一格（p2/1）：確認後重新載入、跳選擇畫面，名冊 `last` 不再指向已刪的格；不會用空存檔寫回該鍵。
  - 刪「正在玩」的 p2：輸入名稱 `p2` 的名字才可按刪除 → 刪除後名冊沒有 p2、`last` 為 p1/1、畫面回選擇畫面。
  - 主選單 `#btnPlayers` 存在且開啟選擇畫面；1 位 1 格的名冊開機不跳選擇畫面。
- [ ] **Step 2: 跑** → Expected: FAIL（沒有 `#playerPick`）
- [ ] **Step 3: 實作**：開機在 `openCosmos(false)` 的關閉回呼（或沒有開場時直接）呼叫 `if (!sessionStorage['ba.skipBootPick'] && BA.players.shouldPick(...)) openPlayerPick({ boot:true })`，讀完旗標即刪；換格經 `switchTo`；刪除與新增玩家走自製對話框（可用 Enter／Esc 操作），文字全走 `BA.t('save.*')`。
- [ ] **Step 4: 跑同上** → Expected: PASS；`node --experimental-websocket --test tests/i18n.test.mjs` PASS
- [ ] **Step 5: 手機橫放截圖確認**（`MOBILE` viewport）選擇畫面能點、不超出畫面
- [ ] **Step 6: Commit** `feat(save): who's playing picker with three slots, delete and PIN`

### Task 4: 💾 已存檔與第一次說明

**Files:**
- Modify: `index.html`（`save()`；`finish()` 後的結算顯示；CSS）
- Modify: `src/i18n/*.js`（`save.saved`、`save.toldTitle`、`save.toldBody`、`save.toldOk`）
- Test: `tests/browser/save-slots.mjs`（第三段）

**Interfaces:**
- Produces: `saveBadge()`（節流顯示 `#saveBadge`）；`let saveBadgePending`（一曲中存檔時設 true，結算時補閃）。

- [ ] **Step 1: 寫失敗的測試（第三段）**：
  - 主選單 `save()` → `#saveBadge` 顯示且含「已存檔」；1.5 秒後隱藏；3 秒內連續 `save()` 3 次 → 只出現 1 次（用計數器包 `saveBadge` 的顯示）。
  - 開一曲，`state.running` 中 `save()` → 不顯示；`finish()` 進結算 → 顯示 1 次。
  - 新格第一次結算 → `#saveTold` 便條顯示，文字含「自動存檔」與「這台裝置」；關掉後 `profile.toldSave === true`；再打一曲結算 → 不再出現。
- [ ] **Step 2: 跑** → Expected: FAIL
- [ ] **Step 3: 實作**；說明便條文字（zh-TW，其他三語照翻）：
  - 標題「進度會自動存檔」
  - 內文「每次結算領獎、故事往前、改設定都會自動存。一曲打到一半離開，那一曲不會留下。存檔只在這台裝置、這個瀏覽器；換玩家或存檔位在主選單右上角。」
- [ ] **Step 4: 跑同上** → Expected: PASS
- [ ] **Step 5: 回歸**：`npm test`；瀏覽器 `match-golden`、`music-golden`、`results-earth`、`story-bridge`、`story-nudge`、`home-theme`、`two-player`、`in-song-tips`、`mech-tips`、`save-slots` → 全 PASS
- [ ] **Step 6: Commit** `feat(save): saved badge and first-results save explainer`

### Task 0（先做、不寫程式）：選擇畫面草圖

- [x] 已完成，製作人選 A。用 artifact 畫 2 個版本的「誰在玩／存檔位」畫面（A：沿用地球據點紙本／檔案夾風；B：乾淨的一般遊戲介面），含新增玩家、密碼輸入、刪除確認三個狀態，給製作人選。選定前不做 Task 3 的畫面。
