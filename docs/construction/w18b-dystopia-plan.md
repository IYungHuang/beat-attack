# W18b 躁動場景事件（駭客／警察）施工計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 網址帶 `?scene=dystopia` 時，每場 3～4 次場景事件改為「駭客」或「警察」：駭客把一張頂牌改成故障錯位的蓋伊·福克斯小丑牌；警察的警帽掉到左下角，在小丑牌（或 50% 誤傷一張普通牌）上蓋斑駁的 FORBIDDEN，被蓋的牌失效。

**Architecture:**
- **規則（引擎）**：
  - `src/scene.js` 讓場景 meta 帶 `scene`（`'neon'`／`'dystopia'`），各場景有自己的事件種類表；霓虹的輸出逐位元不變。
  - `schedule.js` 在事件小節開頭推 `sceneSweep`（只讓畫面開演），在 `actStep` 推 `sceneAct`（規則生效點）。
  - `match.js` 的 `sceneAct` 在那一刻看各側頂牌，只改「該側那張牌物件」的旗標（`joker`／`hacked`／`banned`），不碰共用牌堆。
  - `harmEvalEx`、`cardIsTarget`、`isTwin`、`lawMatch`、`slap`、NOVA 出手各加一個 `banned` 判斷。
- **畫面**：
  - 牌面（駭客小丑牌、FORBIDDEN 印章）走 DOM／CSS，在 `index.html` 的牌元素上加 class 與疊圖。
  - 印章斑駁用 `src/forbiddenStamp.js`：純函式做「缺墨遮罩」（Node 可測），瀏覽器畫字後套用。
  - 螢幕與警帽是**獨立的** 3D 層 `src/sceneProps3d.js`（自己的 canvas、renderer、相機），**不改**霓虹的 `sceneCar3d.js`，只在 `?scene=dystopia` 載入。
- **模型**：沿用跑車管線（`tools/car-model.py` → `tools/build-car-model.mjs`）產出 `assets/models/prop-cap.js`、`assets/models/prop-monitor.js`。

**Tech Stack:** UMD 引擎（node:test）、vendor three r186、Blender 5.2 背景執行（`/opt/homebrew/bin/blender`，只用 `-b`，不碰製作人的 GUI）、Playwright（`tests/browser/helpers.mjs`）。

**Spec:** `docs/design/w18b-dystopia-hacker-police-design.md`（§3 規則、§4 畫面、§5 我的決定、§6 素材、§7 驗證）。

**環境：**
- worktree：`/Users/appgongyong/beat-attack-wt-dystopia`，分支 `feat/w18b-dystopia-scene`（從 `feat/w18a-hummer-smoke` 分出）。
- shell 是 zsh，參數用陣列傳；heredoc 一律 `<<'EOF'`。
- 暫存檔放 `/private/tmp/claude-501/-Users-appgongyong-beat-attack/8b714c4b-e11f-49e9-8ed9-e14bacb80acc/scratchpad/`（下文寫 `$SP`，指令裡請寫完整路徑）。
- 素材原檔：
  - 警帽 OBJ：`/Users/appgongyong/Downloads/Meshy_AI_Police_Cap_20261031_texture_obj/`
  - 修好字的貼圖：`/Users/appgongyong/beat-attack/.superpowers/brainstorm/assets/police-cap/police-cap-texture-fixed.png`
  - 螢幕 OBJ：`/Users/appgongyong/Downloads/Meshy_AI_Silent_Screen_20261031_texture_obj/`
  - 面具：`assets/art/dystopia-src/hacker-mask.webp`（已在分支裡）。

## Global Constraints

- 只在單人對 NOVA（含 `split=pve`）且網址帶 `?scene=dystopia` 時開；不綁 `profile.theme`、不進線上與本地雙人。`?scene=neon` 的行為、亂數、回放、`match-golden`、`scene-car`／`scene-hummer` 全部不變。
- 每場事件次數沿用 `sceneBars`（3～4 次，合計上限 4）。**Task 7 起躁動改為 3 組＝6 次（設計 §9）；Task 10 起改為不固定配對、依曲長 4～8 次（設計 §10）；Task 12 起依曲長 6～10 次、駭客後必跟警察（設計 §11）；霓虹不變。**躁動的種類表 `['hack', 'police']`，比例 `{ hack: 0.5, police: 0.5 }`【推測】，亂數鍵沿用 `'scene-kind'`。
- **不預告**：躁動不推 `scenePreview`。
- 規則生效點 `SCENE_CFG.actStep = { hack: 6, police: 8 }`（小節內第幾步）【推測】；目標在生效那一刻才選。
- 新亂數鍵：`'scene-hack'`（`erng('scene-hack', bar, 0)` 挑軌）、`'scene-police'`（`erng('scene-police', bar, 0)` 判 50% 誤傷；`erng('scene-police', bar, 1)` 挑誤傷軌）。雙方共用同一個亂數結果。
- 誤傷機率 `SCENE_CFG.policeMisfire = 0.5`。
- 「桌上」只看各側作用中軌道的**頂牌**。
- 駭客：一次只改一張；可改的牌＝存在、未拍、非 `trap`、非 `joker`、非 `banned`。被改的牌設 `joker: true, hacked: true`（原本的 RES／ABL／雙生／法則全部失效）。
- 警察：每一側各自看——該側有「存在、未拍、未 banned 的 `joker`」頂牌時，全部設 `banned: true`，不誤傷；沒有時，依共用的 50% 誤傷一張可誤傷的牌（存在、未拍、非 `trap`、非 `joker`、非 `banned`）。
- 挑軌（駭客挑軌、警察誤傷挑軌）：候選＝「至少一側符合條件」的作用中軌道（`TRACK_IDS` 順序），用亂數挑一個；各側該軌不符合就跳過該側。
- `banned` 的牌：拍了沒有作用（不 `slapped`、不加分、不扣分、不斷連擊）；不算目標（被發牌蓋過不算漏拍）；不能當雙生或 `PAIR10` 法則的前一張；該側頂牌裡只要有 `banned`，共鳴判定為 `'bad'`（設計 §3.3 方案 B）。
- 時停中的一方、沒開的 NOVA 跳過（同霓虹）。
- 旗標「用到才設」：不開場景時牌物件與 `snapshot()` 不多欄位。
- 所有新數值標【推測】。
- 減少動態：不做雜訊、不彈跳、不晃、不畫 3D 道具；牌面照換（駭客小丑牌、印章靜態顯示），音效照播。
- 音效全部合成，不用音檔。

## Review Focus

1. 生效前那張牌被玩家拍走或被新牌蓋過 → 用生效當下的頂牌重新選，不撲空（Task 2 測試 `act-time-pick`）。
2. 桌上只有「已拍掉的小丑牌」 → 不算有小丑牌，走 50% 誤傷路線（Task 2 測試 `slapped-joker-not-counted`）。
3. 被蓋章的牌當前一張 → 下一張不成雙生、不成 PAIR10（Task 2 測試 `banned-prev`）。
4. 霓虹不受影響 → 同種子 `sceneFxMeta` 霓虹輸出與改動前相同，`match-golden` 逐位元相同（Task 1、Task 2 測試）。
5. NOVA 已排好要拍的牌在等待中被蓋章 → 出手時沒有效果、不計分（Task 3 測試 `nova-banned-skip`）。

---

### Task 1: 場景 meta 分場景、排程 `sceneAct`、sim 選項

**Files:**
- Modify: `src/scene.js`（`SCENE_KINDS` 改成依場景、`sceneKinds`、`sceneFxMeta`、`sceneEventAt`、`SCENE_CFG`）
- Modify: `src/engine/schedule.js:14-26`
- Modify: `tools/sim-nova.mjs`（`--scene neon|dystopia`、`--scene-kind`）、`tools/sim-suite.mjs`（轉傳 `--scene`）
- Test: `tests/scene-fx.test.mjs`（加段落）、新 `tests/scene-dystopia.test.mjs`

**Interfaces:**
- Produces:
  - `BA.SCENES = { neon: { kinds: ['car', 'smoke'], weights: { car: 0.5, smoke: 0.5 }, preview: true }, dystopia: { kinds: ['hack', 'police'], weights: { hack: 0.5, police: 0.5 }, preview: false } }`；`BA.SCENE_KINDS` 保留且等於 `BA.SCENES.neon.kinds`（舊測試用）；`SCENE_CFG.kindWeights` 保留且是 `BA.SCENES.neon.weights` 的同一個物件。
  - `BA.SCENE_CFG.actStep = { hack: 6, police: 8 }`、`BA.SCENE_CFG.policeMisfire = 0.5`。
  - `BA.sceneKinds(chart, seed, scene?)`：`scene` 省略＝`'neon'`。
  - `BA.sceneFxMeta(chart, seed, force?, scene?)` → `{ scene, bars, kinds, routes, seed }`；躁動的 `routes` 全為 `null`；`force.kind` 可為 `'hack'`／`'police'`。
  - 排程事件：`{ type: 'sceneSweep', bar, tracks: [], kind: 'hack'|'police', route: null }`（小節第 0 步）；`{ type: 'sceneAct', bar, kind }`（第 `actStep[kind]` 步）。霓虹的事件形狀不變。
  - sim：`node tools/sim-nova.mjs <曲> --scene dystopia [--scene-kind mix|hack|police]`。

- [ ] **Step 1: 寫失敗測試**（`tests/scene-dystopia.test.mjs`，載入方式照 `tests/scene-fx.test.mjs` 前 20 行）
  - `sceneFxMeta 躁動：scene、kinds 只有 hack／police、routes 全 null、bars 與霓虹相同`：對 SONGS × 種子 1..50，`m = BA.sceneFxMeta(c, s, null, 'dystopia')`；`m.scene === 'dystopia'`；`m.kinds.every(k => k === 'hack' || k === 'police')`；`m.routes.every(r => r === null)`；`deepEqual(m.bars, BA.sceneBars(c, s))`。
  - `霓虹 meta 不變`：對同樣範圍，`deepEqual(BA.sceneFxMeta(c, s), BA.sceneFxMeta(c, s, null, 'neon'))` 且 `.scene === 'neon'`；並與本 Task 開工前用 `git stash` 量下來寫死的三組種子結果比對（把 `full`、`echo` 種子 1、7、4242 的 `kinds`／`routes` 寫進測試）。
  - `躁動比例約一半`：SONGS × 種子 1..200 的 hack 比例在 0.4～0.6。
  - `scheduleRules 躁動`：照 `tests/scene-fx.test.mjs` 現有的 schedule 測試寫法，`world.sceneFx = sceneFxMeta(…,'dystopia')`，掃完全曲：每個事件小節第 0 步恰有一個 `sceneSweep`（`tracks` 為 `[]`、kind 對得上），第 `actStep[kind]` 步恰有一個 `sceneAct`；全程沒有 `scenePreview`。
  - `force`：`sceneFxMeta(full, 5, { kind: 'police' }, 'dystopia').kinds.every(k => k === 'police')`。
- [ ] **Step 2: 跑測試確認失敗**：`node --experimental-websocket --test tests/scene-dystopia.test.mjs`，預期 FAIL（`scene` undefined 或 kinds 非 hack／police）。
- [ ] **Step 3: 實作 `src/scene.js`、`schedule.js`**。`sceneKinds` 依 `BA.SCENES[scene]` 的 `kinds`／`weights` 累加（亂數鍵、呼叫順序與霓虹相同）；`schedule.js` 用 `BA.SCENES[SF.scene || 'neon']` 決定要不要推預告、要不要推 `sceneAct`；舊 meta 沒有 `scene` 一律當 `'neon'`。
- [ ] **Step 4: sim 選項**：`--scene` 接受 `neon|dystopia`；`--scene-kind` 依場景驗證（躁動：`mix|hack|police`）；輸出標頭寫 `scene=dystopia(kind=…)`。`sim-suite.mjs` 把 `--scene`／`--scene-kind` 原樣轉傳。
- [ ] **Step 5: 跑測試**：`npm test` 全過；`node tests/browser/match-golden.mjs` PASS。
- [ ] **Step 6: Commit**：`feat(w18b): 場景 meta 分霓虹／躁動、排程 sceneAct、sim --scene dystopia（Task 1）`

---

### Task 2: 引擎規則——駭客改牌、警察蓋章、失效牌

**Files:**
- Modify: `src/engine/match.js`（`harmEvalEx`、`isTwin`、`lawMatch`、`cardIsTarget`、`slap`、`sceneSweep`、`consume` 加 `sceneAct`）
- Test: `tests/scene-dystopia.test.mjs`

**Interfaces:**
- Consumes: Task 1 的 `sceneSweep`／`sceneAct` 事件形狀、`SCENE_CFG.policeMisfire`。
- Produces（事件，畫面與 AI 用）：
  - `{ type: 'sceneGo', side: -1, bar, kind: 'hack'|'police', tracks: [], swept: {} }`（小節開頭；`swept` 為空物件，沿用畫面端讀法）。
  - `{ type: 'sceneHack', side: -1, bar, track: id|null, sides: [si…], at }`：`track` 為 null 表示沒有可改的牌（Task 5 的 3D 螢幕顯示 ACCESS DENIED；製作人 2026-10-31 裁決：躁動不顯示場景列文字）；`sides` 是實際被改的側；`at`＝生效時刻（引擎時間，秒），模擬玩家重判用它當反應時間起點（修正 1 補記）。被駭的牌 `t0` 也重設為這個時刻。
  - `{ type: 'sceneBan', side: -1, bar, misfire: bool, hits: { [si]: [id…] } }`：`hits` 空＝警帽落地但沒蓋到牌。
  - `{ type: 'bannedSlap', side: si, track: id }`：拍到失效牌（只給畫面播音效）。
  - 牌物件旗標：`hacked: true`（同時 `joker: true`）、`banned: true`、`banSeed`（蓋章時才設，＝bar×8＋軌序，畫面重繪印章用；修正 1 補記）。
  - `{ type: 'aiHarmVoid', side: 1, res: 'banned' }`：NOVA 已排好的共鳴快照裡有 banned，結算時作廢（修正 1 補記）。
  - 排程順序（製作人裁決 RW1，修正 1）：`sceneAct` 排在同一步的 `deal`／`rdeal` 之後。
  - `match` API 加 `isBanned(card) → bool`（AI 共用）。

- [ ] **Step 1: 寫失敗測試**（直接擺牌的寫法照 `tests/new-cards.test.mjs`／既有 smoke 測試；用 `m.input`／`m.enqueue` 送 `sceneAct`）
  - `hack：一張頂牌變 joker+hacked；陷阱／已是鬼牌／已拍的不選`：擺四軌頂牌（含一張 trap、一張 joker），送 `sceneAct(hack)`，恰有一軌 `hacked`，且不是 trap／joker 那兩軌；同種子兩次結果相同。
  - `hack：雙方同一軌`：玩家與 NOVA 頂牌相同時，兩側被改的軌 id 相同；`sceneHack.sides` 含 0 與 1。
  - `act-time-pick`：小節開頭可選軌只有 S；在 `sceneAct` 之前玩家拍掉 S、發新牌到 D → 生效時選 D（不撲空）。
  - `hack 沒有可改的牌`：全是 trap／joker → `sceneHack.track === null`，牌不變。
  - `police 有鬼牌：只蓋鬼牌、不誤傷`：兩張 joker（一張 hacked）＋兩張普通 → 兩張 joker `banned`，普通牌無 `banned`，`misfire === false`。
  - `slapped-joker-not-counted`：唯一的 joker 已 `slapped` → 走誤傷路線（`misfire` 依亂數）；用找到的「會誤傷」與「不會誤傷」兩個種子各驗一次：會誤傷時恰一張非 trap 非 joker 牌 `banned`；不會時沒有牌 `banned` 且 `hits` 為空。
  - `police 各側各自判斷`：玩家側有 joker、NOVA 側該 joker 已拍 → 玩家側蓋 joker；NOVA 側走同一個 50% 結果與同一軌。
  - `banned：拍了沒作用`：分數、連擊、能量、`misses`、`layerMeter` 拍前拍後相同；牌 `slapped` 仍為 falsy；發出 `bannedSlap`。
  - `banned：不算目標`：把一張 RES 牌蓋章後發下一張 → `misses` 不增加。
  - `banned：共鳴 bad`：四軌 Σ=20 可共鳴的組合，蓋章其中一張後 `m.harmonyInfo(S).kind === 'bad'`。
  - `banned-prev`：前一張 banned 且與新牌同點數 → 新牌 `cardIsTarget` 為 false（不成雙生）；PAIR10 法則下同理。
  - `時停／NOVA off 跳過`：`stopUntil` 未到的一側、`on:false` 的 NOVA 不被改。
  - `不開場景不多欄位`：沒有 `world.sceneFx` 跑完一首，`snapshot()` 與 tops 牌物件沒有 `hacked`／`banned` 鍵。
- [ ] **Step 2: 跑測試確認失敗**：`node --experimental-websocket --test tests/scene-dystopia.test.mjs`。
- [ ] **Step 3: 實作**。`sceneSweep` 對 `hack`／`police` 只發 `sceneGo`；新函式 `sceneAct(e)` 依 Global Constraints 的挑軌規則改各側 `S.tops[id]`；`harmEvalEx` 在 trap 檢查後加 `banned → 'bad'`；`isTwin`／`lawMatch`／`cardIsTarget` 排除 `banned`（當前一張或本張）；`slap` 在 `lock` 檢查之後、`slapped = true` 之前遇 `banned` 發 `bannedSlap` 後 return。
- [ ] **Step 4: 跑測試**：`npm test` 全過；`node tests/browser/match-golden.mjs` PASS（逐位元相同）。
- [ ] **Step 5: Commit**：`feat(w18b): 引擎 sceneAct——駭客改牌、警察蓋章、失效牌規則（Task 2）`

---

### Task 3: 卡牌互動表、NOVA 與模擬玩家

**Files:**
- Create: `docs/construction/w18b-dystopia-guidance.md`（互動表＋施工裁決）
- Modify: `src/engine/match.js`（NOVA 出手結算處，約 `q.card.joker` 那段）、`src/engine/novaAi.js`、`src/engine/playerAi.js`
- Test: `tests/scene-dystopia.test.mjs`

**Interfaces:**
- Consumes: Task 2 的 `sceneHack` 事件、`banned` 旗標、`m.isBanned`。
- Produces: `novaAi` 與 `playerAi` 收到 `sceneHack` 後，對該軌（自己那側被改了）以既有 `cfg.jokerAi` 形狀重新判一次是否出手；`playerAi` 永不拍 `banned` 牌。

- [ ] **Step 1: 互動表**。讀 `.claude/skills/card-design-review/SKILL.md`，照它的「二、互動表」逐格回答「駭客小丑牌」「FORBIDDEN 失效牌」與 ABSORB／MIRROR／DECOY、CLEANSE、TIMESTOP／OVERDRIVE／DOUBLE／FLOW、FOG／LOCK／FAKE／REVERSE／SKIM／STEAL、共鳴／連線／疊層、霓虹煙霧的互動。預設裁決（與設計一致時直接採用）：場景事件不是卡、不進控制上限、不能被 ABSORB／MIRROR／DECOY 攔、CLEANSE **不**清 FORBIDDEN 也不還原駭客牌；LOCK 中的軌可被改／蓋章；FAKE 疊層的牌被駭後以小丑牌為準。表寫進 guidance，並列出「待製作人看」的格子（不阻擋施工）。
- [ ] **Step 2: 寫失敗測試**
  - `nova-banned-skip`：NOVA 已排要拍某軌，該牌在出手前被蓋章 → 出手時 NOVA 分數、連擊不變，發出 `aiAct` 的 `res` 為 `'banned'`（畫面用）。
  - `NOVA 對駭客牌重新判定`：固定種子，NOVA 該軌牌被駭後，若 `jokerNeeded` 為真則在 `JK` 延遲內出手為 `joker` 命中；同種子重跑結果相同。
  - `playerAi 不拍 banned`：sim 一首躁動 police-only（`--scene-kind police`），計數 `bannedSlap` 的 side 0 事件 = 0。
- [ ] **Step 3: 實作**。NOVA 結算時 `banned` → 不計分、`aiAct` `res:'banned'`；`novaAi`／`playerAi` 訂閱 `sceneHack`，只對 `e.sides` 含自己那側的軌，重跑既有鬼牌落牌判定（不新增亂數鍵種類，沿用各自既有的亂數流；若會改變不開場景時的取用順序則禁止）。
- [ ] **Step 4: 跑測試**：`npm test`、`match-golden` PASS；`node tools/sim-nova.mjs full --human --runs 200 --scene dystopia` 無錯誤。
- [ ] **Step 5: Commit**：`feat(w18b): 互動表、NOVA／模擬玩家處理駭客牌與失效牌（Task 3）`

---

### Task 4: 牌面——駭客小丑牌、FORBIDDEN 印章、音效

**Files:**
- Create: `src/forbiddenStamp.js`（UMD；純函式＋瀏覽器繪製）
- Create: `assets/art/hacker-mask.png`（由 `dystopia-src/hacker-mask.webp` 裁成正方形、縮 256²、RGBA）
- Modify: `index.html`（載入 script、牌元素 class／疊圖、NOVA chip 與 `split=pve` 的 NOVA 軌、`sfx` 新類型、事件訂閱）
- Test: 新 `tests/forbidden-stamp.test.mjs`；新 `tests/browser/scene-dystopia.mjs`

**Interfaces:**
- Consumes: Task 2 的 `sceneHack`／`sceneBan`／`bannedSlap` 事件與旗標。
- Produces:
  - `BA.stampDistress(alpha: Uint8Array, w, h, seed) → Uint8Array`：輸入「字＋雙框」的 alpha，輸出斑駁後 alpha（低頻＋中頻＋高頻值雜訊決定缺墨、約 6% 細斑點、邊緣毛糙）；亂數用自帶 xorshift。
  - `BA.stampCanvas(doc, seed, { w, h }) → HTMLCanvasElement`：畫粗黑字 `FORBIDDEN`＋雙圓角框，套 `stampDistress`，色 `rgb(200,34,30)`、整體 α 0.92，旋轉 −11°±3°（依 seed）。外觀對照 `assets/art/dystopia-src/forbidden-stamp-sample.png`（樣本 A「墨重」）。
  - CSS：`.card.hacked`（RGB 錯位＋掃描線撕裂，動畫 0.6 s 一次、之後偶發）、`.card .stamp`（印章疊圖，落下 120 ms 放大到 1、帶一下震動）。
  - `sfx` 新類型：`hackKeys`（鍵盤敲擊串）、`hackClick`、`hackGlitch`、`copFall`、`copThud`、`stampHit`、`bannedTap`（拍到失效牌的悶聲）。

- [ ] **Step 1: 寫失敗測試**（`tests/forbidden-stamp.test.mjs`）
  - `同種子同結果、不同種子不同`：`stampDistress(a, 300, 120, 3)` 兩次逐位元相同；種子 3 與 4 至少 5% 像素不同。
  - `不憑空長墨`：輸入 alpha 為 0 的像素，輸出仍為 0。
  - `墨重：保留大部分墨`：輸入為實心矩形時，輸出非零像素比例在 0.55～0.9。
- [ ] **Step 2: 跑測試確認失敗**，然後實作 `src/forbiddenStamp.js`，跑到通過。
- [ ] **Step 3: 牌面與音效接線**（`index.html`）。`sceneHack` → 該側該軌牌元素先 120 ms 雜訊（減少動態省略）再加 `.hacked`，牌面圖換 `assets/art/hacker-mask.png`；`sceneBan` → 各被蓋的牌疊 `stampCanvas`（種子＝`bar*8 + 軌序`）；`bannedSlap` → `bannedTap`。NOVA 側（`#rival` chip、`split=pve` 的 NOVA 軌）同步顯示。
- [ ] **Step 4: 瀏覽器測試**（`tests/browser/scene-dystopia.mjs`，結構照 `tests/browser/scene-hummer.mjs`：`launchGame(DESKTOP, { url: GAME_URL + '?scene=dystopia' })`，用 `match.enqueue` 送事件）段落：`hack`（被改的牌有 `.hacked`、截圖）、`ban`（印章 canvas 存在、截圖）、`bannedSlap`（按該軌鍵，分數不變、`sfx('bannedTap')` 被呼叫）、`reduced`（`reducedMotion: 'reduce'`：有 `.hacked` 但無動畫、印章靜態）、`pve`（`split=pve` NOVA 側同步）、`neonUnchanged`（`?scene=neon` 沒有 `.hacked`／印章元素）。
- [ ] **Step 5: 驗收**：`npm test`；`node tests/browser/match-golden.mjs`；`BA_GPU=1 node tests/browser/scene-dystopia.mjs`；`BA_GPU=1 node tests/browser/scene-car.mjs`（霓虹不變）。
- [ ] **Step 6: Commit**：`feat(w18b): 駭客小丑牌與 FORBIDDEN 印章牌面、合成音效（Task 4）`

---

### Task 5: 3D 道具——電腦螢幕、警帽、游標

**Files:**
- Modify: `tools/car-model.py`（只加選項，不改預設：`--up z|y`、`--norm height|max`、`--out-name`）
- Create: `assets/models/prop-cap.js`（`BA.propModels.CAP`）、`assets/models/prop-monitor.js`（`BA.propModels.MONITOR`），用 `tools/build-car-model.mjs --name … --out …`（若需要加 `--global propModels` 選項）
- Create: `src/sceneProps3d.js`（UMD；純函式＋three 繪製）
- Modify: `index.html`（新 canvas `#sceneProps3d`、只在 `?scene=dystopia` 載入 `vendor/three` 與兩個模型、事件接線）、`assets/art/README.md`（模型來源與授權待確認）
- Test: 新 `tests/scene-props3d.test.mjs`；`tests/browser/scene-dystopia.mjs` 加段落

**Interfaces:**
- Consumes: Task 2 的 `sceneGo`（`kind`）、`sceneHack`（`track`）、`sceneBan`（`hits`）；Task 1 的 `actStep`；`index.html` 既有的牌元素畫面座標（`getBoundingClientRect`）。
- Produces:
  - `BA.capDrop(t, opts) → { x, y, rotZ, rotX, landed }`：純函式，`t` 秒；從畫面左上（`x0`）掉到螢幕位置（`x1, yFloor`），重力 + 落地彈跳（恢復係數 0.35【推測】）＋搖晃阻尼（ζ 0.25、2.2 Hz【推測】），1.2 s 內停穩。
  - `BA.cursorPath(t, from, to, clickAt) → { x, y, down }`：游標從螢幕中心到目標牌中心，ease-in-out，`clickAt` 秒按下 120 ms。
  - `BA.createSceneProps3d({ canvas, THREE, cap, monitor, reduced }) → { show(kind, bar), hack(track|null, at), ban(hits, at), frame(now), clear(), resize(w,h,dpr), stats }`；失敗回 null（不拋錯）。
  - 螢幕面板貼圖：`CanvasTexture`，內容是專案內真的 shader 片段（從 `src/sceneCar3d.js` 的 shader 字串取），每秒捲動約 6 行，結尾游標閃爍；駭客點下時顯示 `> inject OK`，沒有目標時顯示 `ACCESS DENIED`。

- [ ] **Step 1: 模型轉檔**。用 `blender -b --factory-startup -P tools/car-model.py -- <obj> $SP/cap --out-name cap …` 產出 JSON＋JPEG，警帽的貼圖改用修好字的 `police-cap-texture-fixed.png`（先複製 OBJ 資料夾到 `$SP/cap-src` 並改 `.mtl` 指向它）；面數警帽 ≤ 22,000、螢幕 ≤ 12,000；兩檔各 ≤ 1 MB。看預覽圖確認帽帶字是 `POLICE`。
- [ ] **Step 2: 寫失敗測試**（`tests/scene-props3d.test.mjs`）
  - `capDrop：從上方掉下、最後停在地面、會彈跳`：`t=0` 時 `y` 高於地面；`t=1.5` 時 `landed` 為真、`|rotZ|<0.01`；`y` 序列（每 1/60 s）落地後至少再離地一次（彈跳）。
  - `capDrop：確定性`：同 `t` 同結果。
  - `cursorPath：起點、終點、按下`：`t=0` 在 `from`；`t>=clickAt` 在 `to`；`down` 只在 `[clickAt, clickAt+0.12)` 為真。
- [ ] **Step 3: 實作 `src/sceneProps3d.js`** 與 `index.html` 接線：`sceneGo(hack)` → 螢幕從左下淡入；`sceneHack` → 游標移到牌、點下（`hackClick`），之後螢幕淡出；`sceneGo(police)` → 警帽從左上掉到螢幕位置（`copFall`／落地 `copThud`）；`sceneBan` → 帽子落地後才觸發印章（Task 4）。凍結時鐘（暫停）時畫面不動；`clear()` 在換曲／回主選單時呼叫。WebGL 或模型失敗 → 不畫 3D 道具，牌面規則與 Task 4 演出照常。
- [ ] **Step 4: 瀏覽器測試**加段落：`props`（`stats.cap`／`stats.monitor` 為真、截圖 `dystopia-hack-cursor.png`、`dystopia-cap-landed.png`）、`noWebGL`（停用 WebGL 後無錯誤、牌面照換）、`perf`（`BA_GPU=1`：事件期間平均幀 ≤ 16.8 ms、>25 ms 幀 ≤ 1；另以 `split=pve` 再量一次）。
- [ ] **Step 5: 驗收**：`npm test`；`match-golden`；`BA_GPU=1 node tests/browser/scene-dystopia.mjs`；`BA_GPU=1 node tests/browser/scene-car.mjs`、`BA_GPU=1 node tests/browser/scene-hummer.mjs`（霓虹不變）。
- [ ] **Step 6: Commit**：`feat(w18b): 3D 電腦螢幕與警帽、游標、警帽落地彈跳（Task 5）`

---

### Task 6: sim 量測與文件同步

**Files:**
- Modify: `docs/handoff-w18a-scene-fx.md`（新增 §11 躁動）或新 `docs/handoff-w18b-dystopia.md`（擇一，建議新檔）、`docs/acceptance-tests.md` §C、`docs/design/feedback-matrix.md`（新事件列）
- Modify: `docs/construction/w18b-dystopia-guidance.md`（附 sim 結果）

- [ ] **Step 1: sim**：全部曲目各跑 `node tools/sim-suite.mjs --scene dystopia`（mix、hack、police 三種）與不開場景對照，記錄 normal 中位數；與不開場景差距在 ±5 內視為通過，超出則記錄、不改數值（交製作人）。所有數字標【推測】（模擬玩家沿用鬼牌參數、不拍 FORBIDDEN）。
- [ ] **Step 2: 文件**：handoff 寫目前狀態、怎麼開（`?scene=dystopia`、`&sceneKind=hack|police`）、已知限制；acceptance §C 加試玩項（駭客改牌看得懂、印章有斑駁、警帽彈跳自然、FORBIDDEN 拍了沒反應、減少動態）；feedback-matrix 加 `sceneHack`／`sceneBan`／`bannedSlap` 三列。
- [ ] **Step 3: 驗收**：`npm test` 全過。
- [ ] **Step 4: Commit**：`docs(w18b): 躁動場景 sim 量測、handoff、驗收項（Task 6）`

### Task 7: 試玩調整——成組、6 次、感染、小丑牌機率（規則）

依設計 §9。只動躁動；`?scene=neon`、無場景、`match-golden`、`scene-car`／`scene-hummer` 逐位元不變。

**Files:**
- Modify: `src/scene.js`（`SCENE_CFG.dystopia`：`pairs: 3`、`pairGap: 2`、`jokerRate: 0.1625`；`sceneBars`／`sceneKinds` 躁動走成組排法）
- Modify: `src/deal.js`（`buildDeck(opts)` 接受 `opts.jokerRate`，省略＝`cfg.jokerRate`）
- Modify: `index.html` `rebuildDeck`、`src/replay.js:84`、`tools/sim-nova.mjs:168`（場景 meta 是躁動時傳 `jokerRate`；開局 meta 要在 `rebuildDeck` 前算好）
- Modify: `src/engine/match.js`（`sceneAct` hack 設感染、`deal()` 套用感染、police 結束感染）、`src/engine/novaAi.js`、`src/engine/playerAi.js`（新感染牌沿用 `onHack` 重判）
- Test: `tests/scene-dystopia.test.mjs`、`tests/scene-fx.test.mjs`（霓虹不變）

**Interfaces:**
- **【已由 Task 10 取代】** 下列 `'scene-pair'`／固定成對（`bars:[X1, X1+2, …]`、組數 ≤ 3）是 Task 7 的介面。現行介面：群（駭客＋70% 警察、單獨警察）、事件數 `E=clamp(floor(候選/6),4,8)`、meta 多 `paired`、亂數鍵 `'scene-group'`；見設計 §10 與 Task 10。
- `BA.sceneFxMeta(chart, seed, force, 'dystopia')` → `{ scene, bars:[X1, X1+2, X2, X2+2, …], kinds:['hack','police',…], routes, seed }`；組數 ≤ 3，上一組警察到下一組駭客 ≥ `minGap`；X、X+2 都要在 `sceneCandidates` 裡；排不下就減組（最少 1 組；候選不足 1 組則 0 次）。亂數鍵 `'scene-bar'` 類沿用現有 `sceneBars` 的鍵命名，新鍵用 `'scene-pair'`。
- `BA.sceneJokerRate(meta)` → 躁動回 `SCENE_CFG.dystopia.jokerRate`，其他回 `undefined`。
- 引擎狀態 `world.sceneInfect = { track, untilStep }`：只在駭客命中時設（用到才設，golden 不多欄位）；`untilStep` = 同組警察的 `bar*16 + actStep.police`。警察 `sceneAct` 開頭清掉（設為 null 或刪除，與 snapshot 慣例一致）。
- `deal()`：`world.sceneInfect` 存在、`tid === track`、當下步 < `untilStep`、新牌 `live`（不是陷阱／不是鬼牌／未 banned）、該側沒時停 → 套同一組駭客旗標（`joker/hacked/num=0/color/sym/fx=null`），`t0` 照發牌時刻；emit 的 `deal` 事件帶 `infected: true`。NOVA 那側呼叫 `ai.onHack(tid)`（用 `sides.indexOf` 找 NOVA，不寫死 1）。
- 預知（`nexts`）拿到的是未感染的牌：只在 `deal()` 落下時套用，預知顯示不變。

- [ ] **Step 1：測試先寫**
  - `dystopia meta 成組`：多個種子 × 全部曲目，kinds 交錯 hack/police，`bars[2k+1] - bars[2k] === 2`，組間 ≥ 6，組數 ≤ 3；`night`（22 候選）至少 2 組【推測，以實際算出為準】。
  - `neon meta 不變`：既有 neon 測試全過。
  - `jokerRate`：同種子下躁動牌堆鬼牌比例約 16.25%（大樣本 ±2%）；無場景牌堆與改動前逐張相同。
  - `感染`：駭客後在被駭軌落下的新牌（雙方）都是 `hacked`；陷阱／鬼牌不感染；時停側跳過；警察 `sceneAct` 後再落下的牌不感染；別條軌不受影響。
  - `NOVA 重判`：感染牌落下時 NOVA 依鬼牌規則出手（不拍 banned）。
  - `回放`：躁動 meta 下 `replaySolo` 兩次一致，且 jokerRate 經 replay 重建牌堆也一致。
- [ ] **Step 2：實作**，跑 `npm test`、`node tests/browser/match-golden.mjs`（必須 PASS，不得重擷）。
- [ ] **Step 3：Commit** `feat(w18b): 躁動成組 6 次、感染到警察、小丑牌 16.25%（Task 7）`

### Task 8: 試玩調整——感染期間的畫面

**Files:** `index.html`、`src/sceneProps3d.js`、`tests/browser/scene-dystopia.mjs`

- 感染期間螢幕保持顯示、程式碼持續跑（`show` 持續到警察 `sceneBan` 或對應 bar 的警察 `sceneGo`）；警帽落下時螢幕關閉。
- 收到 `deal` 且 `infected` → 新牌用駭客牌面（沿用 Task 4 的 class／換面流程），游標一幀內點到那張牌（RW4 同規則）；不新增文字橫幅。
- 減少動態：只換牌面、不跑游標。
- 效能：感染期間 ≤ 1 幀超過 25 ms（含 `split=pve`），`BA_GPU=1`。
- [ ] 測試：`infect` 段（被駭軌新牌是駭客牌面、游標點擊、螢幕到警察才關）；`perf` 段延長涵蓋一整組。
- [ ] Commit `feat(w18b): 感染期間螢幕常駐、新感染牌游標點擊（Task 8）`

### Task 9: sim 重量與文件

- [ ] `node tools/sim-suite.mjs --scene dystopia`（mix）與無場景對照，記錄四難度中位數與最差單曲；超出 ±5 只記錄、不改數值（交製作人）。標【推測】。
- [ ] 更新 `docs/handoff-w18b-dystopia.md`（§9 調整、怎麼測、新數字）、`docs/construction/w18b-dystopia-guidance.md`（sim）、`docs/acceptance-tests.md` §C（感染、成組、小丑變多）。
- [ ] `npm test` 全過；Commit `docs(w18b): 試玩調整 sim 與文件（Task 9）`

### Task 10: 第二次試玩調整——不固定配對、依曲長 4～8 次（規則）

依設計 §10。只動躁動；霓虹、無場景、`match-golden`、`scene-car`／`scene-hummer` 逐位元不變。小丑牌機率與感染機制沿用 Task 7。

**Files:** `src/scene.js`（`SCENE_CFG.dystopia`：移除 `pairs`；新增 `groupWeights: { hack: 0.6, police: 0.4 }`、`pairChance: 0.7`、`pairGap: 2`、`perBars: 6`、`minEvents: 4`、`maxEvents: 8`、`soloInfectSteps: 16`；`sceneBars`／`sceneKinds` 躁動排法）、`src/engine/match.js`（感染 `untilStep`：有配對＝同群警察生效步；沒配對＝駭客生效步 + `soloInfectSteps`）、`index.html`（只在需要時：未配對駭客的螢幕保持時間用同一個 `untilStep`）、`tests/scene-dystopia.test.mjs`、`tests/browser/scene-dystopia.mjs`（若期望值因排法改變）

**Interfaces:**
- `BA.sceneFxMeta(chart, seed, force, 'dystopia')` → `{ scene, bars, kinds, routes, seed, paired }`；`paired[i]` 只在 hack 項出現（true＝下一項是它的警察）。舊 meta 沒有 `paired` → 依 Task 7 規則（hack 後一項是 police 就視為配對）推定，回放不壞。
- 目標事件數 `E = clamp(floor(sceneCandidates(chart).length / perBars), minEvents, maxEvents)`；群間 ≥ `minGap`；配對警察在 X+`pairGap` 且必須是候選；總數不超過 E；排不下就少於 E（記錄各曲實際分布）。
- 新亂數鍵 `'scene-group'`：`eventRng(seed, 'scene-group', k, 0)` 決定群種類、`(k, 1)` 決定是否配對。

- [ ] **Step 1：測試先寫**：各曲 × 多種子，事件數在 [min(E, 可排上限), E]；長曲（redline、echo）能到 8；群間距；配對警察在 +2；單獨警察存在；未配對駭客的感染在 16 步後結束、之後落下的牌不感染；有配對的仍到警察為止；回放兩次一致；霓虹 meta 不變。
- [ ] **Step 2：實作**，`npm test`、`match-golden`（PASS、不重擷）、`BA_GPU=1 scene-dystopia`。
- [ ] **Step 3：Commit** `feat(w18b): 躁動不固定配對（70%）、單獨警察、依曲長 4～8 次（Task 10）`

### Task 11: sim 與文件

- [ ] `sim-suite` 無場景 vs `--scene dystopia`（mix），記錄四難度中位數、最差單曲、各曲平均事件數；不改數值，標【推測】。
- [ ] 更新 handoff §9→§10、guidance（新節）、acceptance §C（單獨警察、警察犯錯、次數隨曲長）；把文件裡「3 組＝6 次」改成新規則。
- [ ] `npm test`；Commit `docs(w18b): 第二次試玩調整 sim 與文件（Task 11）`

---

## 不在本計畫內（要製作人另外決定或做）

- 素材授權（警帽、螢幕、面具皆 AI 生成）：合併前確認各工具商用條款。
- 正式開放場景（搬進 `CONFIG`、`cfgHash`、跟主題或選單綁定、線上對戰）。
- 模擬玩家「看到駭客牌／印章」的行為校正：要有躁動場景的真人回放（w10e §3）。
- 靜謐場景事件。
- 推送、合併、開 PR：等製作人說。
