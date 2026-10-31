# W18d 場景事件綁主題（正式開放）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 不用網址參數，一般對戰 NOVA 與每日挑戰依玩家選的主題自動帶入對應場景事件；設定可關；`?scene=` 留給測試。

**Architecture:** `src/scene.js` 新增主題→場景登錄表 `BA.THEME_SCENES` 與 `BA.sceneForTheme(theme)`。`index.html` 新增 `sceneForMatch()`：網址 `?scene=`（含 `off`）優先，其次 `profile.sceneEvents === false` → 不開，其餘依 `profile.theme` 查表。只有「選歌對戰 NOVA」與「每日挑戰」兩個呼叫點把結果放進 `startSong` 的 `opts.scene`；`startSong` 只認 `opts.scene`（不再自己讀網址），所以直接呼叫 `startSong` 的測試、訓練、教學、本地雙人、線上都不會開場景（golden 不變）。三個場景的模型載入改成依「目前會用到的場景」：開機時載入、換主題時補載，已載入的不重載。規則與引擎不動。

**Tech Stack:** 既有 UMD 模組、Playwright、node:test。

**Spec:** 製作人 2026-10-31 裁決（本 session）：只在 PVE（一般對戰 NOVA＋每日挑戰）；綁主題、一主題一場景（neon→neon、dystopia→dystopia、white→serene），做成可擴充的登錄表；設定面板「場景事件」開關，預設開；`?scene=` 保留給測試且優先於主題；規則衝突以最新決定為準（躁動依曲長 6～10 次，霓虹 3～4 次）。

## Global Constraints

- 規則、引擎、`SCENE_CFG` 數值不動；`match-golden`、`music-golden` 逐位元相同。
- 場景只在 `kind === 'match' && rival && !twoP && !online.on`，且由一般對戰或每日挑戰呼叫點傳入 `opts.scene` 時開啟。訓練（tut／tut2）、本地雙人、線上、直接呼叫 `startSong` 都不開。
- 回放沿用錄製時的 `sceneFx` meta（現有行為）。
- 存檔新欄位 `profile.sceneEvents`：舊存檔沒有此欄位 → 視為 `true`（開）；只有玩家關掉才寫 `false`。
- `?scene=neon|dystopia|serene` 優先於主題與開關；新增 `?scene=off` 強制不開。`sceneKind`／`sceneRoute`／`noGl` 照舊。
- 模型只載入會用到的場景；切換主題時補載新場景的模型，不卸載舊的。
- 主題切換只影響下一局（已開局的 meta 在開局時決定）。
- `SCENE_CFG` 不進 `CONFIG`、不改 `cfgHash`：場景只在 PVE，伺服器不跑場景（裁決，見 Task 5 文件）。
- 文件繁體中文；push／PR 等製作人說。

## Review Focus

1. **舊存檔**：沒有 `sceneEvents` 欄位的存檔開局 → 場景開；測試以清空的 profile 開一般對戰檢查 `match.world.sceneFx.scene`。
2. **每日挑戰的公平性**：每日固定種子，但場景依各人主題不同 → 同一天不同主題的分數不可比；目前沒有排行榜，記為已知限制（文件），不擋施工。
3. **主題在對局中切換**：對局中改主題（若 UI 允許）不改 `match.world.sceneFx`；測試開局後 `setTheme` 再讀 meta 不變。
4. **模型尚未載完就開局**：沿用各場景既有降級（跑車 2D、躁動不畫 3D 道具、百合沒有點雲就跳過畫面）；測試在模型 script 被攔下的情況下開一般對戰，無頁面錯誤、規則事件照常。
5. **減少動態**：與以前相同（各場景自己的減少動態路徑）；開關與減少動態互不影響。

---

### Task 1：主題→場景登錄表

**Files:** Modify `src/scene.js`；Test `tests/scene-theme.test.mjs`（新）

**Interfaces:**
- Produces: `BA.THEME_SCENES = { neon: 'neon', dystopia: 'dystopia', white: 'serene' }`（註解：值之後可改成陣列以掛多個場景；`sceneForTheme` 是唯一讀取點）；`BA.sceneForTheme(theme: string) → 'neon'|'dystopia'|'serene'|null`（未知主題 → null；值為陣列時回第一個，留待擴充）。

- [ ] Step 1：測試：三個主題各對應正確；`sceneForTheme('xxx') === null`；`sceneForTheme(undefined) === null`；每個值都在 `BA.SCENES` 裡有定義。
- [ ] Step 2：`node --test tests/scene-theme.test.mjs` → FAIL（未定義）。
- [ ] Step 3：實作。
- [ ] Step 4：PASS；`npm test`。
- [ ] Step 5：commit `feat(w18d): 主題→場景登錄表（Task 1）`

### Task 2：開局時依主題決定場景

**Files:** Modify `index.html`（`sceneName`／`sceneWanted` 一帶 `:8218-8222`、`startSong` `:8086-8088`、一般對戰呼叫點 `:8139`、每日挑戰呼叫點 `:9479`）；Test `tests/browser/scene-theme.mjs`（新）

**Interfaces:**
- Produces: `sceneUrl() → 'neon'|'dystopia'|'serene'|'off'|null`（只看網址）；`sceneForMatch() → 場景名或 null`：`sceneUrl()` 非 null 時用它（`'off'` → null），否則 `profile.sceneEvents === false` → null，否則 `BA.sceneForTheme(profile.theme)`。
- `startSong`：`sceneFx` 改成 `opts.replay ? … : (opts.kind === 'match' && opts.rival && !opts.twoP && !online.on && opts.scene ? BA.sceneFxMeta(def, dealSeed, sceneForce(opts.scene), opts.scene) : null)`。
- 一般對戰與每日挑戰的 `startSong` opts 加 `scene: sceneForMatch()`。
- `sceneName()` 保留，改成「目前會用到的場景」＝`sceneForMatch()`（給模型載入與既有程式判斷用）。

- [ ] Step 1：瀏覽器測試（用 UI 的一般對戰入口函式，不直接呼叫 `startSong`）：
  - 白色主題、沒有網址參數 → `match.world.sceneFx.scene === 'serene'`；霓虹 → `'neon'`；躁動 → `'dystopia'`。
  - `profile.sceneEvents = false` → `sceneFx === null`。
  - 清空 profile（舊存檔沒有欄位）→ 開。
  - `?scene=neon` + 白色主題 → `'neon'`；`?scene=off` → null。
  - 每日挑戰入口 → 有 `sceneFx`；`kind: 'tut2'` 與 `twoP` 直接呼叫 → null。
  - 開局後 `setTheme('neon')` → `sceneFx.scene` 不變（Review Focus 3）。
- [ ] Step 2：`node tests/browser/scene-theme.mjs` → FAIL。
- [ ] Step 3：實作。
- [ ] Step 4：PASS；`node tests/browser/match-golden.mjs`、`music-golden.mjs` 相同；`BA_GPU=1` 跑 `scene-car`、`scene-hummer`、`scene-dystopia`、`scene-serene`（它們用 `?scene=`，行為應不變）；`node tests/browser/daily.mjs`。
- [ ] Step 5：commit `feat(w18d): 一般對戰與每日挑戰依主題開場景事件（Task 2）`

### Task 3：設定面板「場景事件」開關

**Files:** Modify `index.html`（設定面板，仿 `#mReducedMotion` `:6791-6795` 的按鈕與文字；存檔讀寫）；Test `tests/browser/scene-theme.mjs`（擴充）

**Interfaces:**
- Produces: 按鈕 `#mSceneEvents`（`aria-pressed`、文字「開／關」），點擊切換 `profile.sceneEvents`（`true`↔`false`）並 `save()`；未設定時顯示「開」。

- [ ] Step 1：測試：新存檔按鈕顯示「開」、`aria-pressed="true"`；點一次 → `profile.sceneEvents === false`、重新整理後仍為關、下一局 `sceneFx === null`；再點 → 開。
- [ ] Step 2：跑 → FAIL。
- [ ] Step 3：實作。
- [ ] Step 4：PASS；`node tests/browser/settings*.mjs`（若有）或設定相關既有測試。
- [ ] Step 5：commit `feat(w18d): 設定面板場景事件開關（Task 3）`

### Task 4：模型依目前場景載入

**Files:** Modify `index.html`（`sceneCarLoad` `:8229`、`scenePropsLoad` `:8314`、`sereneLilyLoad` `:8397`、`setTheme` `:4420`、設定開關切換時）；Test `tests/browser/scene-theme.mjs`（擴充）

**Interfaces:**
- Produces: `sceneAssetsEnsure(scene)`：依場景呼叫對應的載入函式；每個載入函式改成「可重入、只載一次」（已載入或載入中就直接返回），不再在 script 頂層用網址判斷。開機時呼叫 `sceneAssetsEnsure(sceneName())`；`setTheme` 與開關切換後再呼叫一次；開關為關且無網址參數時不載。
- `window.__sceneCarSettled` 等既有旗標保留（既有測試依賴）：未用到的場景開機即 settle（與以前「沒有網址參數」相同）。

- [ ] Step 1：測試：白色主題開機 → 有 `script[src*="prop-lily"]`、沒有 `car-predator`、`prop-cap`；切到霓虹 → 出現 `car-predator`、`car-warden`；開關關掉＋無網址參數 → 三種都不載。模型 script 被 `page.route` 擋掉時開一般對戰 → 無頁面錯誤、引擎照常排場景事件（Review Focus 4）。
- [ ] Step 2：跑 → FAIL。
- [ ] Step 3：實作。
- [ ] Step 4：PASS；`BA_GPU=1` 四個場景測試、`noLoad` 段落（靜謐、躁動的「沒有旗標不載入」改成「主題不是該場景時不載入」，Step 3 一併更新斷言並在 ledger 記 Ruling）。
- [ ] Step 5：commit `feat(w18d): 場景模型依主題載入（Task 4）`

### Task 5：文件與數值

**Files:** Modify `README.md`（場景事件怎麼開）、`docs/handoff-construction.md`（新增 W18d 條目與 D 決定：PVE 限定、綁主題、開關、`?scene=` 測試用、次數以最新決定為準）、`docs/acceptance-tests.md` §C（W18d 表）、`docs/handoff-w18a-scene-fx.md`／`handoff-w18b-dystopia.md`／`handoff-w18c-serene.md`（「怎麼開」改寫）；新增 `docs/construction/w18d-guidance.md`（裁決：不進 cfgHash 的理由、每日挑戰公平性限制、sim 基準）。

- [ ] Step 1：`node tools/sim-suite.mjs --runs 500 --scene neon`、`--scene dystopia`、`--scene serene` 重量一次，記入 guidance（預設開啟後各主題玩家實際遇到的勝率）；躁動 normal 若仍在 ±5 外，照製作人「先維持」記【待製作人】，不調數值。
- [ ] Step 2：寫文件；跑 `consistency-check` skill。
- [ ] Step 3：commit `docs(w18d): 場景綁主題的裁決、驗收與 handoff（Task 5）`
