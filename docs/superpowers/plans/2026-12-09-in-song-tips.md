# 曲中提示（擴充第一次碰到的一行提示）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 沒做過教學的玩家在一曲裡第一次碰到共鳴、甩牌、陷阱、長按、能量、FEVER、踩拍，以及 NOVA 每種干擾時，看到一行說明並圈出位置。

**Architecture:** 判斷「哪個事件算第一次碰到哪個機制」、「做過教學要不要提示」都放 `src/onboard.js` 的純函式（可單元測試）；`index.html` 只負責呼叫、排隊顯示、圈出元素。引擎不動。

**Tech Stack:** 無打包瀏覽器 JS；`node --test`；Playwright（`tests/browser/helpers.mjs`）。

**Spec:** `docs/superpowers/specs/2026-12-09-in-song-tips-design.md`

## Global Constraints

- 不改 `src/engine/`、`src/config.js`；`match-golden`、`music-golden` 逐位元不變。
- 提示 3.5 秒、不暫停；同時多條依序顯示；一曲開始時清空佇列。
- 新文字放 `BA.MECHS`（`tip` ≤ 24 字），不另開 `BA.t` 鍵。
- 雙人、看回放、教學中不提示（沿用 `mechHook`）；`nova-*` 在線上（`online.on`）也不提示（對手是真人）。
- NOVA 干擾六條文字照 spec §3 原文。

## Review Focus

1. 同一張牌同時是長按又是甩牌：只回傳一個機制，另一個留給之後的牌。→ Task 1 測試（優先序）。
2. 線上對手放干擾不得出現「NOVA 放…」。→ Task 2 瀏覽器測試。
3. 做過教學 1·2 的存檔：教學教過的不提示，NOVA 干擾仍提示。→ Task 1 測試（`mechTipWanted`）＋ Task 2 測試。
4. 圈出目標不存在（例如 `#rival` 隱藏）：只顯示文字、不丟錯。→ Task 2 實作說明＋測試。
5. 一曲中途結束（離開、重打）時佇列還有東西：下一曲不得冒出上一曲的提示。→ Task 2 測試。

---

### Task 1: onboard.js 純函式與文字

**Files:**
- Modify: `src/onboard.js`（`BA.MECHS`、`BA.mechFromEvent`；新增 `BA.mechTipWanted`）
- Test: `tests/onboard.test.mjs`

**Interfaces:**
- Produces:
  - `BA.MECHS['nova-FOG'|'nova-FAKE'|'nova-LOCK'|'nova-REVERSE'|'nova-STEAL'|'nova-SKIM']`：`{ name, tip, desc, nova: true }`
  - `BA.mechFromEvent(e, me)` 新增：
    - `link`：`e.on` 為真且 `e.side === me || e.side === -1` → `'harmony'`
    - `deal`（`e.side === me`）：優先序 `joker` > `trap`（`card.trap`）> `hold`（`card.hold`）> `flick`（`card.flick`）> `energy`（`card.fx === 'RES'`）
    - `rhythm`：`kind === 'off'` → `'onbeat'`；`kind === 'fever'` → `'fever'`（都要 `e.side === me`）
    - `castQueued`：`e.to === me && e.from !== me` 且 `BA.MECHS['nova-' + e.id]` 存在 → `'nova-' + e.id`
  - `BA.mechTipWanted(id, prof): boolean` — 機制不存在 → false；`taughtIn === 1` → `!prof.tut1`；`taughtIn === 2` → `!prof.tut2`；其他 → true。

- [ ] **Step 1: 寫失敗的測試**

在 `tests/onboard.test.mjs` 新增 `test('mechFromEvent：曲中提示新來源', …)`：
```js
const f = BA.mechFromEvent;
assert.equal(f({ type: 'link', side: -1, on: true }, 0), 'harmony');
assert.equal(f({ type: 'link', side: -1, on: false }, 0), null);
assert.equal(f({ type: 'deal', side: 0, card: { trap: true } }, 0), 'trap');
assert.equal(f({ type: 'deal', side: 0, card: { hold: true, flick: 'L' } }, 0), 'hold', '長按優先於甩牌');
assert.equal(f({ type: 'deal', side: 0, card: { flick: 'L' } }, 0), 'flick');
assert.equal(f({ type: 'deal', side: 0, card: { fx: 'RES' } }, 0), 'energy');
assert.equal(f({ type: 'deal', side: 1, card: { trap: true } }, 0), null);
assert.equal(f({ type: 'rhythm', side: 0, kind: 'off' }, 0), 'onbeat');
assert.equal(f({ type: 'rhythm', side: 0, kind: 'fever' }, 0), 'fever');
assert.equal(f({ type: 'castQueued', from: 1, to: 0, id: 'FOG' }, 0), 'nova-FOG');
assert.equal(f({ type: 'castQueued', from: 0, to: 1, id: 'FOG' }, 0), null, '自己放的不算');
assert.equal(f({ type: 'castQueued', from: 1, to: 0, id: 'CLEANSE' }, 0), null, '沒有提示的卡');
```
和 `test('mechTipWanted：教學教過的只在沒做教學時提示', …)`：
```js
const w = BA.mechTipWanted;
assert.equal(w('harmony', { tut1: true, tut2: false }), true);
assert.equal(w('harmony', { tut1: true, tut2: true }), false);
assert.equal(w('trap', { tut1: false }), true);
assert.equal(w('trap', { tut1: true }), false);
assert.equal(w('nova-FOG', { tut1: true, tut2: true }), true);
assert.equal(w('nope', {}), false);
```
並確認六個 `nova-*` 的 `tip` 長度 ≤ 24。

- [ ] **Step 2: 跑測試確認失敗**

Run: `node --experimental-websocket --test tests/onboard.test.mjs`
Expected: FAIL（`harmony` 回傳 null）

- [ ] **Step 3: 實作**（`mechFromEvent` 原有 `deal → joker` 改成上述優先序；六條 `nova-*` 文字照 spec §3，`desc` 取 `index.html` 卡牌說明的白話版）

- [ ] **Step 4: 跑測試確認通過**

Run: `node --experimental-websocket --test tests/onboard.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/onboard.js tests/onboard.test.mjs docs/superpowers/specs/2026-12-09-in-song-tips-design.md docs/superpowers/plans/2026-12-09-in-song-tips.md
git commit -m "feat(onboard): in-song tip sources for taught mechanics and NOVA hexes"
```

### Task 2: index.html 排隊、圈出、接線＋瀏覽器測試

**Files:**
- Modify: `index.html`（`mechHook` 約 10281 行；`mechTipShow` 約 10302 行；一曲開始的重設約 10448／13551 行；CSS 在 `#mechTip` 規則旁）
- Create: `tests/browser/in-song-tips.mjs`

**Interfaces:**
- Consumes: Task 1 的 `BA.mechFromEvent`、`BA.mechTipWanted`、`BA.MECHS[*].nova`。
- Produces（index.html）：
  - `mechTipShow(id, e)`：加入佇列 `MECH_TIP_Q`；目前沒在顯示就立刻顯示，否則等前一條 3.5 秒後接著顯示。
  - `mechTipReset()`：清佇列、清計時器、藏 `#mechTip`、移除圈；在兩處一曲重設呼叫。
  - `mechAnchor(id, e): Element|null` — `harmony` → `#btnHarmony`；`nova-*` → `#rival`；其他有 `e.track` 的 → 該軌牌堆元素（`tracks.find((t) => t.id === e.track).el`）；否則 null。
  - CSS class `.mech-ring`：脈動外框（`outline` + `box-shadow` 動畫，`pointer-events: none`），提示消失時移除；`body.reduced-motion` 不動畫。

- [ ] **Step 1: 寫失敗的瀏覽器測試 `tests/browser/in-song-tips.mjs`**

`launchGame(DESKTOP)`，新存檔（`tut1`／`tut2` 皆 false）開一曲對 NOVA（同 `results-earth.mjs` 的 `startMatch()` 方式），用 `page.evaluate` 直接呼叫 `mechHook(e)` 餵事件：
1. `mechHook({ type: 'link', side: -1, on: true })` → `#mechTip` 顯示且含「跨軌共鳴」；`#btnHarmony` 有 `.mech-ring`。
2. 立刻再 `mechHook({ type: 'castQueued', from: 1, to: 0, id: 'FOG' })` → `#mechTip` 仍是「跨軌共鳴」（排隊）；等 3.7 秒 → 換成含「迷霧」，`#rival` 有 `.mech-ring`、`#btnHarmony` 沒有。
3. 同一事件再餵一次 → 不再出現（已看過）。
4. `profile.tut1 = profile.tut2 = true; profile.mechSeen = {}`，`mechTipReset()` 後餵 `link` → 不顯示；餵 `castQueued FOG` → 顯示。
5. 佇列有東西時呼叫 `mechTipReset()` → `#mechTip` 隱藏、沒有任何 `.mech-ring`，3.7 秒後仍隱藏。
6. `online.on` 設真時餵 `castQueued` → 不顯示（測完復原）。
7. 把 `#rival` 設 `hidden` 再餵 `castQueued LOCK` → 文字顯示、不丟錯。

- [ ] **Step 2: 跑測試確認失敗**

Run: `PW_CHROMIUM="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node tests/browser/in-song-tips.mjs`
Expected: FAIL（斷言 1：`link` 沒有提示）

- [ ] **Step 3: 實作**

- `mechHook`：把 `BA.MECHS[id].taughtIn ||` 換成 `!BA.mechTipWanted(id, profile) ||`；`id` 以 `nova-` 開頭且 `online.on` 時 return；`mechTipShow(id, e)`。
- `mechErr` 的重提照舊呼叫 `mechTipShow(k)`（進同一佇列）。
- 排隊、圈出、`mechTipReset` 照 Interfaces。

- [ ] **Step 4: 跑測試確認通過**

Run: 同 Step 2
Expected: PASS（印出 `in-song-tips: ok`）

- [ ] **Step 5: 回歸**

Run（各自）：`npm test`；瀏覽器 `match-golden`、`music-golden`、`results-earth`、`tutorial-rhythm`、`story-bridge`、`story-nudge`，以及 `grep -l mechTip tests/browser/*.mjs` 找到的測試
Expected: 全部 PASS

- [ ] **Step 6: 截圖確認**：真打一曲（新存檔）截一張共鳴提示＋心臟被圈的畫面。

- [ ] **Step 7: Commit**

```bash
git add index.html tests/browser/in-song-tips.mjs
git commit -m "feat(ui): queue in-song tips and ring what they point at"
```
