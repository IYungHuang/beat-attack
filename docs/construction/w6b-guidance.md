# W6b 實作指引：引擎核心 `src/engine/match.js`（搬家，不改規則）（Advisor）

> 基準：`main` @ e1a7a40（`e1a7a40e39dcc1cf373466644dafc9d556dedc51`，W6a 已合併、W3 7/7 完成）。分支 `refactor/w6b-engine-core`。行號皆指此版本，均已對照程式查證。
> 目標：把「玩家這一邊」的判定、計分、連擊、能量、能力、發牌、段落、停牌、連線等規則搬進 `src/engine/match.js`；`index.html` 只負責 DOM、音效、回饋、HUD 與教學腳本，並以**訂閱引擎事件**的方式渲染。對局黃金向量（`tests/browser/match-golden.mjs`）**逐位元一致**。
> **不改**：任何規則與數值；`charts/*.js`；`tools/sim-nova.mjs`（W6d）；NOVA 的程式（`rival`、`rivalDeal`／`rivalTick`／`rivalMaybeCast`，W6c）；`scheduleStep` 的事件內容與順序（music-golden）；rAF 迴圈位置（W6f）；教學腳本（Q7）。
> 依據：`docs/construction/w6-plan.md` §2 W6b；`docs/handoff-construction.md` §2（D1–D14）、§4 W6（PM 裁決 Q1–Q9）、§5 W6a 紀錄、§6 待辦池「W6b：`advanceRules` 內仍有 DOM 操作與 `sfx`，改成發出事件」。

## 0. 目標與非目標

**目標**
- `src/engine/match.js`：UMD（與 `src/judge.js`、`src/layers.js` 同寫法：`(function (root) { var BA = root.BA = root.BA || {}; ... if (typeof module !== 'undefined' && module.exports) module.exports = BA; })(globalThis)`），不碰 `document`／`audio`／`window`，可在 Node `require`。
- `BA.createMatch(opts)` → `Match { world, sides[], input(), advance(), snapshot(), on() }`。
- 搬入的函式（17 個）：`slap`、`harmony`、`hit`、`miss`、`mistake`、`mult`、`addEnergy`、`useAbility`（規則部分）、`castOnRival`／`castOnPlayer`（規則部分，見 §3.4）、`deal`、`applyFx`（規則部分）、`nextCard`、`enterSection`（規則部分）、`onBar`（規則部分）、`releaseHeldDeal`、`isLinkedAt`（＋`isLinked`、`curStep`）、`advanceRules`＋`handleEvent` 的規則部分。
- 上述函式內所有 DOM／`sfx`／`fireFeedback`／`popAt`／`burst`／`updateHud`／`syncLayers`／`renderDeal`／`renderGhost`／`applyLayout`／`coachSay`／`tutEvent` 呼叫，一律改成**同步發出的事件**（順序與現行呼叫順序完全相同）。
- 新增 Node smoke 測試 `tests/engine.test.mjs`。

**非目標（不做）**
- 不改規則、數值、判定窗口、亂數鍵（`erng` 的 kind／a／b 字串與數字都不動）。
- **NOVA 維持舊路徑**：`rival` 物件與 `rivalDeal`（`index.html:3670`）、`rivalTick`（`3703`）、`rivalMaybeCast`（`3749`）、`renderRival`、`rivalFeed` 留在 index.html；只改成「向引擎要牌」（`match.cardFor('nova', ...)`）、「向引擎問連線」（`match.isLinked()`）以及施法透過引擎的橋接（§3.4）。
- 不改 `tools/sim-nova.mjs`（W6d 才改用引擎）。
- **教學 tut1／tut2 腳本維持舊路徑（Q7）**：`place()`（`6205`）、`setLink()`（`6214`）、`tutEvent()`（`6349`）、`coachSay()`（`6374`）與教學流程留在 index；規則仍由引擎執行（見 §3.6 與待裁決 Q-B1）。
- 不把規則推進移出 rAF（W6f），不扣輸出延遲（W6f）。
- 不搬 `scheduleStep`（`4269-4314`）：它決定落點（停牌、休止、倍速／超頻追加、同軌間隔），music-golden 鎖住它的事件；本包只讓它改讀引擎的世界狀態（待裁決 Q-B3）。

## 1. 現況分析（基準 e1a7a40）

### 1.1 狀態容器
- `state`（`index.html:3246-3256`）混了 UI 狀態（`mode`、`kind`、`playing`、`running`、`layout`、`chartId`、`linkedVis`、`seenFx`、`tutLink`）與規則狀態；`resetRun()`（`5579-5598`）另外補上 `laneGapSteps`、`dealPlan`、`lastAnyDealStep`、`lastDealtStep`、`heldDeal`（`5585`）。
- `has(id)`（`3257`）讀 `state.loadout`。
- `rival`（`3259-3262`）：NOVA，本包不動。
- `tracks[]`（`3271-3284`）同時是 DOM 物件（`el`、`pileEl`、`shadowEl`、`ghostEl`、`topEl`、`ringEl`）與規則狀態（`active`、`top`、`prev`、`next`、`restBar`、`doubleBar`、`lastDealStep`、`slot`）。`activeTracks()`（`3286`）以 **TRACK_DEFS 順序（A,S,D,F）** 過濾，不是 slot 順序——這點影響 `epick`（§5）。
- 牌堆：`deck`／`dealSeed`／`dealCfg`（`3334`）、`newDealer`（`3343-3348`）、`rebuildDeck`（`3349-3353`）、`erng`／`epick`（`3356-3357`）、`nextCard`（`3360-3369`）。
- 時間：`clockOverride`／`clockNow`（`3412-3413`）、`curStep()`（`3414`）＝`Math.floor((clockNow() - songStart) / STEP)`；`songStart`（`3939`）、`STEP`（`2973`，`setSong` `3048-3057` 重設）、`TOTAL_STEPS`／`song`（`3046`）、`secOfBar`（`3058`）。
- 規則資料在 index：`LAWS = BA.LAWS`（`2979`）、`FX`（`2981`）、`ABIL`（`2992-3005`，`cost` 來自 `BA.CONFIG.abil`，`passive`／`hex` 只在 index）、`WEIGHTS`（`3007`）、`drawOptions`（`3230`）、`isTwin`／`lawMatch`／`cardIsTarget`／`isTarget`（`3324-3327`）。

### 1.2 要搬的函式與其中的 DOM／音效呼叫（全部要改成事件）

| 函式 | 位置 | 規則部分 | 要變成事件的 DOM／sfx 呼叫 |
| --- | --- | --- | --- |
| `curStep` / `isLinked` / `isLinkedAt` | `3414`、`3415`、`3416-3422` | 全部（`tut` 分支讀 `state.tutLink`，`3417`） | 無 |
| `mult` | `3423-3428` | 全部（`has('FLOW')`、`overUntil`） | 無 |
| `addEnergy` | `3429-3432` | 全部（`n *= 1.5` 後 `Math.round`） | 無 |
| `hit` | `3434-3452` | `3435-3440` | `fireFeedback(grade/harmony)` `3442-3443`；`fireFeedback('comboUp')` `3444`；`topEl.classList`／`pileEl` bump／`burst` `3445-3449`；`syncLayers()` `3450`；`updateHud()` `3451` |
| `mistake` | `3453-3471` | `3454-3456`（吸收）、`3461-3466` | `fireFeedback('castBlocked')` `3457`；`updateHud` `3458`；`fireFeedback(trap/wrong)` `3467`；`comboDown` `3468`；`syncLayers` `3469`；`updateHud` `3470` |
| `miss` | `3472-3480` | `3473-3476` | `fireFeedback(id)` `3475`；`comboDown` `3477`；`syncLayers` `3478`；`updateHud` `3479` |
| `slap` | `3482-3520` | `3483-3487`、`3490`、`3493-3518` | `popAt('鎖軌中')` `3486`；`topEl.classList.add('slapped')` `3488`；`.trapmark` 顯示 `3491-3492`；`sfx('harmony')` `3508`（ABL 掉落）；`tutEvent` `3519` |
| `harmony` | `3522-3542` | `3523-3534`、`3536`、`3539` | `tutEvent` `3524`、`3530`、`3537`、`3540`；`burst` `3535` |
| `useAbility` | `3545-3570` | `3546-3548`、`3551-3565` | `popAt` `3549`、`3550`、`3551`、`3566`；`renderGhost` `3558`；`sfx('skill')` `3567`；`updateHud` `3568`；`tutEvent` `3569` |
| `castOnRival` | `3572-3582` | `3573-3578`（改 `rival.*`＋自己 `addEnergy`） | `fireFeedback('castHit')` `3579`；`rivalFeed` `3580`；`renderRival` `3581` |
| `castOnPlayer` | `3583-3611` | `3585-3587`、`3593-3594`、`3596`、`3600-3605` | `fireFeedback('castBlocked')` `3588`、`3595`；`rivalFeed` `3589`、`3608`；`updateHud` `3590`、`3597`、`3610`；`fireFeedback('castReceived')` `3606`；`comboDown` `3607`；`syncLayers` `3609` |
| `applyFx` | `3614-3640` | `3615`、`3617-3621`、`3626`、`3629-3630`、`3634`、`3637` | `coachSay` `3616`（tut1）；`applyLayout` `3622`；`popAt` `3623`、`3627`、`3631`、`3635`、`3638`；`sfx('whoosh')` `3624`、`3632` |
| `nextCard` | `3360-3369` | 全部（讀 `state.fakeLeft`／`rival.fakeLeft`） | 無 |
| `deal` | `3643-3658` | `3644-3651`、`3653`、`3655-3656` | `renderDeal` `3652`；`coachSay` `3654`（tut1）；`renderGhost` `3657` |
| `enterSection` | `3795-3817` | `3796-3798`（`setLaw` 的 `state.law`，`3792`）、`3799-3803` | `setLaw` 的 `#lawText` `3793`；`popAt('第四軌浮現')` `3801`；`applyLayout` `3804`；鏡頭 `3805-3807`；`#secName` `3808`；`#lawNext` `3809`；`#lawBox` `3810-3814`；`showBanner` `3815`；`.seg` `3816` |
| `onBar` | `3818-3828` | `3819-3820`、`3826`（呼叫 NOVA 的 `rivalMaybeCast`） | `#lawNext` `3821-3825`；`syncLayers` `3827` |
| `releaseHeldDeal` | `4469-4479` | 全部（`4477` 呼叫 `deal`＋`rivalDeal`） | 無（間接經 `deal`） |
| `handleEvent` | `4483-4494` | `4484-4491` | `pulse`（`beat`）`4492`、`finish()` `4493` 留在 index |
| `advanceRules` | `4497-4518` | `4498-4504`、`4507` 的 `holdUntil`、`4509-4516`、`4517` 呼叫 `rivalTick` | `tracks…classList.toggle('linked')` `4505`；`#btnHarmony` `4506`；`sfx('whoosh')` `4507`（待辦池那一條） |

**規則讀者（留在 index，但改讀引擎）**：`scheduleStep` 讀 `state.stopUntil`（`4288`）、`tr.restBar`／`state.dealPlan`／`state.lastAnyDealStep`（`4291-4292`）、`tr.doubleBar`（`4294`、`4305`）、`state.overUntil`（`4295`）、`state.laneGapSteps`／`tr.lastDealStep`（`4305-4309`）；`frame()` 讀 `stopUntil`／`fogUntil`／`lock`／`foreUntil`（`4532-4535`）、`shiftUntil`／`shiftDir`（`4543`）；`updatePills`（`4449-4465`）；`renderGhost`（`3400-3406`）；`updateHud`（`4561-4572`）；`syncLayers`（`4165-4187`，讀 `state.combo`）；`finish()`（`6087` 起，`6092-6136` 讀統計）；`renderRival`、`rivalDeal`（`3691` 呼叫 `isLinked`、`3692` `activeTracks`）、`rivalTick`（`3710`、`3746` 呼叫 `castOnPlayer`）。

### 1.3 搬家量
- 被搬出的原始碼約 330 行（上表合計）；引擎檔預估 **550–700 行**（含 UMD、狀態初始化、事件、snapshot、註解）；index.html 淨減約 150–200 行（新增事件訂閱 `onMatchEvent` 約 120–150 行）；測試修改約 200–300 行。與 w6-plan 估的 600–900 行一致。

## 2. 引擎 API（`src/engine/match.js`）

```js
// 依賴（script 順序在 deal.js、judge.js、layers.js、chart.js 之後；Node 端由測試先 require 這些檔案）：
// BA.CONFIG, BA.LAWS, BA.buildDeck, BA.planDeals, BA.eventRng, BA.judgeReaction, BA.layerLevel
BA.createMatch = function (opts) {
  // opts: {
  //   chart,            // 譜面（未複製；引擎自己複製 sections 並算 start，與 setSong 3048-3057 相同）
  //   seed,             // dealSeed（index 的 newDealer 決定）
  //   cfg,              // 預設 BA.CONFIG
  //   songStart,        // 絕對音訊時刻（秒）。W6b 時間一律用「音訊絕對時刻」，見 §5.3
  //   step,             // STEP（秒）
  //   kind, mode,       // 'match'|'tut2'|...；'song'|'tut'
  //   dealPlan, laneGapSteps, dropChance, slots,   // 由 index 的 startSong 算好傳入（5616-5619）
  //   abil,             // { [id]: {cost, passive, hex} }（見待裁決 Q-B5）
  //   ablPicker,        // (rnd) => abilityId（index 的 drawOptions(1, WEIGHTS.drop, [], rnd)[0]）
  //   sides: [{ kind: 'human', loadout: [...], energy: 40 }],  // W6b 只有 sides[0]；NOVA 見 Q-B2
  //   hooks: {          // 舊 NOVA 路徑的同步回呼（W6c 刪除）
  //     rivalOn: () => rival.on,
  //     onRivalDeal(id, step, at),   // releaseHeldDeal／handleEvent 的 rdeal
  //     onBar(sec, at, bar),         // → rivalMaybeCast
  //     rivalTick(now),
  //     castOnRival(id, reflected) → { stolen }   // 改 rival.*，回傳 STEAL 偷到的量
  //   }
  // }
  return match;
};
match.input(sideIdx, { type: 'slap', track } | { type: 'harmony' } | { type: 'ability', i }, now);  // → events[]
match.enqueue(e);            // index 的 scheduleStep 推入 {t, type:'deal'|'rdeal'|'bar'|'section'|'beat'|'end', ...}（取代 events.push）
match.advance(now);          // = 現行 advanceRules(now)，→ events[]
match.castOn(sideIdx, id, now);  // NOVA 施法到玩家（現行 castOnPlayer），由 rivalTick 呼叫
match.cardFor(side, trackId, prevView, step);  // 現行 nextCard（'you'｜'nova'），NOVA 向引擎要牌
match.isLinked(now) / match.curStep(now) / match.isLinkedAt(st);
match.place(sideIdx, trackId, card, prev);     // 教學 place() 用（Q-B1）
match.on(fn);                // 同步訂閱：事件一產生就呼叫 fn(e)，順序＝產生順序（§5.1）
match.snapshot();            // 深拷貝（純資料，不含函式；card 以 {num,color,sym,trap,fx,abl,step,slapped,t0} 表示）
match.world; match.sides;    // 唯讀使用；測試入口見 §6
```

- `now` 一律是**與現行 `clockNow()` 相同的絕對音訊時刻**（不是 songTime），引擎內 `curStep(now) = Math.floor((now - songStart) / STEP)`，運算式與 `3414` 一字不差（§5.3）。
- `input()` 與 `advance()` 回傳本次產生的事件陣列（方便 Node 測試）；index 用 `on()` 同步訂閱，**不要**等 `advance()` 回來再批次處理（§5.1）。
- `advance()` 內的 `end` 事件：引擎標記 `world.ended = true` 並發出 `{type:'end'}`，`finish()` 由 index 訂閱處理；引擎在 `end` 之後停止消化（同 `4514` 的 `break`）。

### 2.1 世界狀態 `match.world`

| 欄位 | 來源 | 說明 |
| --- | --- | --- |
| `seed`, `deck` | `dealSeed`、`deck`（`3334`） | 牌堆由引擎建（`BA.buildDeck`，參數同 `rebuildDeck` `3350-3351`） |
| `chart`, `song[]`, `totalSteps`, `step`, `songStart` | `setSong`（`3048-3057`）、`3939` | 引擎自算 `song` 的 `start`；`secOfBar` 同 `3058` |
| `kind`, `mode` | `state.kind`／`state.mode` | 只讀；`mode==='tut'` 分支照搬（Q-B1） |
| `sec`, `law` | `state.sec`、`state.law` | `enterSection` 寫 |
| `linkUntil` | `state.linkUntil` | W6e1 前仍是全局 |
| `holdUntil`, `heldDeal`, `lastDealtStep` | `state.holdUntil`、`heldDeal`、`lastDealtStep` | 動態停牌 |
| `stopUntil` | `state.stopUntil` | W6e1 前全局（TIMESTOP） |
| `overUntil` | `state.overUntil` | 影響 `scheduleStep` 追加落點（全局）與玩家 `mult()`（個人）；W6b 放 world，W6e1 拆 |
| `shiftUntil`, `shiftDir` | `state.shiftUntil`、`shiftDir` | 表演用，但由規則（SHIFT 牌）寫入 |
| `dealPlan`, `laneGapSteps`, `lastAnyDealStep` | `resetRun` `5585`、`startSong` `5616-5617`、`4309` | `scheduleStep` 仍在 index 寫 `lastAnyDealStep`（Q-B3） |
| `linkedVis` | `state.linkedVis` | 連線邊緣偵測（`4502`），是規則狀態（會清 `harmonyClaimed`、設停牌） |
| `tracks[id]` | `tracks[]` 的規則欄位 | `{ id, active, restBar, doubleBar, lastDealStep, slot }`；`slot` 由 SWAP 改（表演，但在規則碼內交換，留在引擎並發事件） |
| `queue[]` | `events`（`3940`） | 排程事件佇列（index 的 `scheduleStep` 經 `enqueue` 推入） |
| `tutLink` | `state.tutLink` | 教學 `setLink`（`6214`）寫；Q-B1 |

### 2.2 個人狀態 `match.sides[0]`

| 欄位 | 來源 |
| --- | --- |
| `kind`, `loadout` | `state.loadout`（`has()` 改為 `side.has(id)`） |
| `score`, `combo`, `maxCombo`, `energy` | `state.*` |
| `hits`, `misses`, `wrongs`, `traps`, `harmonies`, `perfects`, `goods`, `lates` | `state.*` |
| `runDrops` | `state.runDrops` |
| `harmonyClaimed` | `state.harmonyClaimed` |
| `foreUntil` | `state.foreUntil` |
| `fogUntil`, `lock`, `fakeLeft`, `shield`, `mirror` | `state.*` |
| `tops[id]`, `prevs[id]`, `nexts[id]` | `tracks[i].top`／`prev`／`next`（**同一個牌物件**，index 的 `t.top` 改為指向它，見 §4） |
| `layerLevel` | 新增：`BA.layerLevel(combo, cfg.layers.thresholds)`，只供 `layer` 事件比較，不改規則 |

`state` 保留 UI 欄位：`mode`、`kind`、`playing`、`running`、`layout`、`chartId`、`novaLevel`、`seenFx`。

## 3. 事件（共 26 種）

所有事件都帶 `side`（0；世界事件為 `-1`）。index 的訂閱者把每個事件 1:1 對應回原本的呼叫。

| # | type | payload | 原呼叫（index 訂閱後做的事） |
| --- | --- | --- | --- |
| 1 | `feedback` | `{ side, id, track: id\|null, text?, castId? }` | `fireFeedback(id, trackById(track), {text, id: castId})`。涵蓋 perfect／good／harmony／comboUp／comboDown／trap／wrong／miss／late／castBlocked／castHit／castReceived（`3442-3444`、`3457`、`3467-3468`、`3475-3477`、`3579`、`3588`、`3595`、`3606-3607`） |
| 2 | `layers` | `{ side, level }` | `syncLayers()`（`3450`、`3469`、`3478`、`3609`、`3827`）。每個原呼叫點都發一次，**即使 level 沒變**（`onBar` 每小節都呼叫） |
| 3 | `hud` | `{ side }` | `updateHud()`（`3451`、`3458`、`3470`、`3479`、`3568`、`3590`、`3597`、`3610`） |
| 4 | `hitFx` | `{ side, track }` | `topEl.classList.add('hit')`、bump、`burst(t,'#4dffb0')`（`3445-3449`） |
| 5 | `harmonyBurst` | `{ side, tracks: [id] }` | `burst(t,'#ffd75e')`（`3535`） |
| 6 | `slapped` | `{ side, track, trap: bool }` | `classList.add('slapped')`、trapmark 顯示（`3488`、`3491-3492`） |
| 7 | `locked` | `{ side, track }` | `popAt(t,'鎖軌中','miss')`（`3486`） |
| 8 | `slapResult` | `{ side, track, res: 'trap'\|'late'\|'hit'\|'wrong', grade? }` | `tutEvent({type:'slap', id, res})`（`3519`） |
| 9 | `harmonyResult` | `{ side, ok }` | `tutEvent({type:'harmony', ok})`（`3524`、`3530`、`3537`、`3540`） |
| 10 | `drop` | `{ side, abl }` | `sfx('harmony')`（`3508`）。發出位置在 `hit` 的事件之後 |
| 11 | `ability` | `{ side, id, ok: bool, reason?: 'passive'\|'noRival'\|'energy', cost? }` | 失敗：`popAt` 三種文字（`3549-3551`，文字由 index 用 `ABIL[id].name` 組）；成功：非 hex 時 `popAt(a.name)`（`3566`）、`sfx('skill')`（`3567`），之後是 `hud`，最後 `tutEvent({type:'ability'})`（`3569`） |
| 12 | `ghost` | `{ side, track, card\|null }` | `renderGhost(t)`（`3558`、`3657`） |
| 13 | `cast` | `{ from, to, id, reflected, result: 'hit'\|'absorbed'\|'reflected' }` | `rivalFeed`／`renderRival`（`3580-3581`、`3589`、`3608`）；`fireFeedback` 另由 #1 發 |
| 14 | `deal` | `{ side, track, step, at, card }` | `renderDeal(t)`（`3652`） |
| 15 | `fxTip` | `{ side, fx }` | tut1 首次看到特效：`state.seenFx` 檢查與 `coachSay(FX[fx].tip)`（`3616`、`3654`）。**seenFx 留在 index**，引擎只要 `kind==='tut1'` 就發 |
| 16 | `fx` | `{ side, track, fx: 'SWAP'\|'LINK'\|'SHIFT'\|'DOUBLE'\|'REST', step, other?, dir?, bar? }` | SWAP：`applyLayout()`＋`popAt`＋`sfx('whoosh')`（`3622-3624`）；LINK `3627`；SHIFT `3631-3632`；DOUBLE `3635`；REST `3638` |
| 17 | `section` | `{ sec, lawChanged, law, layout }` | `#lawText`（`3793`）、`applyLayout(sec.layout)`、鏡頭、`#secName`、`#lawNext` 隱藏、`#lawBox`、`showBanner`、`.seg`（`3804-3816`） |
| 18 | `trackOn` | `{ track }` | `popAt(t,'第四軌浮現','gold')`（`3801`，只有 F 軌；**在 `section` 之前**發，順序同原碼） |
| 19 | `lawNext` | `{ law }` | `#lawNext` 文字與顯示（`3821-3825`） |
| 20 | `bar` | `{ bar, at }` | index 不需處理（NOVA 施法由 `hooks.onBar` 同步呼叫，見 §5.1） |
| 21 | `link` | `{ on, step }` | `.track.linked`、`#btnHarmony.live`（`4505-4506`），`on` 時 `sfx('whoosh')`（`4507`）——待辦池那一條 |
| 22 | `hold` | `{ until }` | 無畫面（給測試與之後的 UI 用） |
| 23 | `heldRelease` | `{ track, step, atStep }` | 無畫面（`releaseHeldDeal` 補發，之後跟著 `deal`） |
| 24 | `beat` | `{ down }` | `pulse = e.down ? 1 : 0.55`（`4492`） |
| 25 | `end` | `{}` | `finish()`（`4493`） |
| 26 | `score` | `{ side, score, combo, energy, delta }` | 無畫面；給 Node 測試與黃金向量逐事件比對（每次分數／連擊／能量變動後發，**位置固定在同一函式內狀態改完之後**） |

事件順序以「原碼的呼叫順序」為準，例如 `hit`：`score` → `feedback(grade)` → `feedback(comboUp)` → `hitFx` → `layers` → `hud`；`mistake` 吸收：`feedback(castBlocked)` → `hud`；`deal`：（前一張漏拍時的 `miss` 一串）→ `deal` → `fxTip`／`fx` → `ghost`。

## 4. 舊 → 新對照表

| 舊（index.html） | 新 | 留在 index 的部分 |
| --- | --- | --- |
| `curStep()` `3414` | `match.curStep(now)` | 薄包裝 `curStep = () => match ? match.curStep(clockNow()) : 0`（教學、渲染仍呼叫） |
| `isLinked()`／`isLinkedAt` `3415-3422` | `match.isLinked(now)`／`match.isLinkedAt(st)` | 同上薄包裝（`rivalDeal` `3691`、`frame` `4531`、測試 gaps 用） |
| `mult` `3423` | 引擎內部 `mult(side, st)` | — |
| `addEnergy` `3429` | 引擎內部 `addEnergy(side, n)` | — |
| `hit` / `mistake` / `miss` `3434-3480` | 引擎內部；事件 #1–#4、#26 | 事件訂閱者 |
| `slap(t)` `3482` | `match.input(0, {type:'slap', track: t.id}, clockNow())` | `slap(t)` 變一行包裝（`3282` pointerdown 與鍵盤繼續呼叫它）；`state.playing` 檢查留在包裝 |
| `harmony()` `3522` | `match.input(0, {type:'harmony'}, now)` | 包裝 |
| `useAbility(i)` `3545` | `match.input(0, {type:'ability', i}, now)` | 包裝；FORESIGHT 的 `renderGhost` 由 `ghost` 事件做 |
| `castOnRival` `3572` | 引擎內部 `castOut(from, id, reflected)` → `hooks.castOnRival` | `rival.*` 的修改留在 index 的 hook 內（W6c 搬） |
| `castOnPlayer` `3583` | `match.castOn(0, id, now)` | `rivalTick` `3746` 改呼叫它 |
| `applyFx` `3614` | 引擎內部 | `fx` 事件訂閱 |
| `nextCard` `3360` | `match.cardFor(side, id, prev, step)` | `rivalDeal` `3674` 改呼叫它（NOVA 只讀引擎提供的牌） |
| `deal(t, step, at)` `3643` | 引擎內部（由佇列的 `deal` 事件觸發） | `renderDeal`、`renderGhost` |
| `enterSection` `3795` | 引擎內部；`section`、`trackOn` | DOM 全部 |
| `onBar` `3818` | 引擎內部；`lawNext`、`layers`；`hooks.onBar` → `rivalMaybeCast` | — |
| `releaseHeldDeal` `4469` | 引擎內部；`hooks.onRivalDeal` | — |
| `handleEvent` `4483` | 引擎內部 `consume(e)` | `beat`／`end` 經事件回 index |
| `advanceRules(now)` `4497` | `match.advance(now)`；`hooks.rivalTick(now)` 在最後 | `advanceRules = (now) => match && match.advance(now)`（保留名字給 frame 與 match-golden） |
| `events.push(...)`（`4273-4280`、`4310-4311`、`4325`） | `match.enqueue(...)` | `scheduleStep` 本體不動（music-golden 錄的是推入的事件內容；`enqueue` 收到的物件要與原本相同，或讓 music-golden 的攔截點改到 `enqueue`） |
| `newDealer`／`rebuildDeck` `3343-3353` | `createMatch` 時建牌堆；`match.reseed(seed)`（測試換種子） | `newDealer` 薄包裝（match-golden 與 deal.mjs 用） |
| `resetRun` `5579` | 規則欄位改由 `createMatch` 初始化 | DOM 重置留下 |
| `startSong` `5600` | 在 `5619`（`rebuildDeck()`）的位置改為 `match = BA.createMatch({...})`，並 `match.on(onMatchEvent)` | 其餘不動 |
| `place()` `6205`、`setLink()` `6214` | `match.place(...)`、`match.world.tutLink = on; side.harmonyClaimed = false` | 教學腳本 |

**`tracks[i].top` 的處理**：大量程式（`renderDeal`、`renderGhost`、`centerOf`、`drawFx`、`pointerdown`、match-golden 的 bot `watch()`）讀 `t.top`／`t.prev`／`t.next`／`t.active`／`t.restBar`／`t.doubleBar`。建議在 `startSong` 建 match 後，用 `Object.defineProperty` 讓這些欄位變成讀取引擎的 getter（`get top() { return match.sides[0].tops[this.id]; }`），**牌物件的身分（identity）必須保留**——bot 用 `t.top === c` 比對。`state` 的規則欄位用同樣手法轉接（見待裁決 Q-B4）。

## 5. 會破壞逐位元一致的陷阱

### 5.1 事件與 NOVA 交錯（最重要）
- 現行一次 `advanceRules` 裡，`deal`（玩家）與 `rivalDeal`（NOVA）**交錯執行**（`handleEvent` 依佇列順序，`4511-4515`）；`rivalDeal` 讀 `isLinked()`（`3691`，受同一批次稍早的 LINK 牌 `3626` 影響）、`activeTracks()`（受同批次稍早的 `section` 影響）、`rival.fakeLeft`（經 `nextCard`）。
- 因此引擎**不能**先處理完所有玩家事件、再把 `rdeal` 交給 index 批次處理。必須在 `consume(e)` 中遇到 `rdeal` 時**同步**呼叫 `hooks.onRivalDeal(id, step, at)`，`releaseHeldDeal` 也是 `deal` 之後立刻 `onRivalDeal`（`4477`）。
- 同理 `onBar` 中 `rivalMaybeCast`（`3826`）必須在 `lawNext` 之後、`layers` 之前同步呼叫；`rivalTick` 必須在 `advance` 最後（`4517`），且 `rivalTick` 內呼叫 `match.castOn` 時又會重入引擎——引擎要允許這種重入（不要在 `advance` 開頭鎖住）。
- 事件訂閱者也必須同步（`match.on`）：`fireFeedback`、`syncLayers` 讀 `audio.ctx.currentTime`，延後執行會改變層的淡入時刻（不影響黃金向量，但會讓 `layers.mjs`／`feedback.mjs` 的時序斷言漂掉）。
- 連線邊緣必須在 `releaseHeldDeal` 與佇列消化之前（`4499` 註解）；`releaseHeldDeal` 在 `!held` 判斷前；`curStep()` 在 `advance` 開頭算一次（`4500`），`handleEvent` 裡每個事件**重新**算 `curStep()`（`4484`）——兩者在虛擬時鐘下相同，但不要合併成一個變數以外的東西，照搬即可。

### 5.2 亂數（erng）
- `erng` 是事件衍生、無狀態，呼叫順序本身不影響結果；但**同一事件內從同一個流依序取**的次數不能變：`rivalDeal` 的 `r()`（NOVA，不搬）；`rivalMaybeCast` 的 `r()`（不搬）。
- 引擎內的鍵要完全一致：LOCK 選軌 `epick(activeTracks().map(id), 'lock', 1, st)`（`3577`）與 `epick(activeTracks(), 'lock', 2, st)`（`3604`）；SWAP `epick(others, 'fx-swap', TRACK_CODE[t.id], st)`（`3620`）；SHIFT `erng('fx-shift', 0, st)`（`3630`）。
- `activeTracks()` 的順序是 **TRACK_DEFS 順序（A,S,D,F）**，不是 `slot` 順序；引擎的 active 清單必須照 A,S,D,F 排，否則 `epick` 取到不同軌。SWAP 只交換 `slot`，不改陣列順序（`3621`）。
- `erng` 的種子用 `ensureSeed()`（`3354`）＝`dealSeed`；引擎用 `world.seed`，`match.reseed(seed)` 要同時重建牌堆並更新 erng 的種子。
- `drawOptions(..., rnd)` 的 `ablPicker` 在建牌堆時被呼叫；`Math.random`（`burst` `4409`、`drawFx` `4429`）不影響規則，留在 index。

### 5.3 時間與浮點
- **W6b 不引入 songTime**。`c.t0 = at`（`3651`）、`clockNow() - c.t0`（`3497`）、`Math.floor((now - songStart) / STEP)`（`3414`）都用絕對音訊時刻。若改成 `now - songStart` 再相減，`(a - s) - (b - s)` 與 `a - b` 在浮點上不一定相等，Perfect／Good 邊界（`judge.perfectMs`／`goodMs`）可能翻轉。songTime 留給 W6f（屆時重擷或證明不變）。
- `releaseHeldDeal` 的 `at = songStart + st * STEP`（`4476`）照抄運算式。
- `STEP` 必須是 `setSong` 算出的同一個值（`60 / BPM / 4`，`3051`）；引擎從 opts 收 `step`，不要自己用 `chart.bpm` 重算成不同運算順序。
- 計分運算順序照抄：`Math.round((base + Math.min(combo, 25) * 10) * mult() * gm)`（`3438`）；`mult()` 先乘 OVERDRIVE 再乘 FLOW（`3425-3426`）；`addEnergy` 先 `n *= 1.5` 再 `Math.round`、夾在 0–100（`3430-3431`）；`mistake` 的 `Math.max(0, score - penalty)`（`3465`）。
- `hit` 內 `combo++` 在算分**之前**（`3435`），`FLOW` 判斷讀的是加完後的 combo；`addEnergy(en)` 在加分**之後**（`3440`），FLOW 判斷同一個 combo。

### 5.4 狀態細節
- `slap` 的 `curStep()` 在 lock 判斷用；`hit` 裡 `mult()` 又呼叫一次 `curStep()`——引擎用同一個 `now` 算，兩次結果相同，可以共用，但不要改成用 `c.step`。
- `deal` 中漏拍判斷（`3645`）在換牌**之前**，用舊 `t.top`/`t.prev`；`isLinked()` 清 `harmonyClaimed`（`3653`）在 `applyFx` **之前**，所以同一張 LINK 牌不會清掉自己這次的 claimed 狀態；順序不可調。
- `applyFx` 只在 `c.fx` 且非 ABL／RES 時呼叫（`3654-3655`），傳入的是原始 `step`（可能是 `undefined`，`applyFx` 內再退回 `curStep()`，`3615`）。
- 預知：`t.next.step === st0` 才沿用（`3647`），落牌後 `st0 < foreUntil` 再預取（`3656`）；`nextCard` 會消耗 `fakeLeft`，預取時也會（已知問題，待辦池「`fakeLeft` 多扣一次」，**本包不修**，W6c 前處理）。
- `castOnPlayer` 的 STEAL 改 `rival.energy`（`3605`），`castOnRival` 的 STEAL 改 `rival.energy`／`rival.combo` 並 `addEnergy(s)`（`3578`，FLOW 會放大！）——hook 回傳偷到的量，`addEnergy` 在引擎內呼叫，順序同原碼。
- `useAbility` 先扣能量（`3552`）再取 `st`（`3553`）；hex 卡在 `rival.on` 為假時失敗（`3550`），引擎用 `hooks.rivalOn()`。
- `advanceRules` 的守門條件 `!audio.ctx || !(state.running || state.mode === 'tut')`（`4498`）：`audio.ctx` 檢查留在 index 包裝，`running`／`mode` 由 index 傳入或同步到 `world`（Q-B4）。
- `handleEvent` 的 `held` 在 `deal` 事件：`state.lastDealtStep = e.step; state.heldDeal = null`（`4486`）；`state.dealPlan` 為空時不記 `heldDeal`（`4487`）。
- `layers` 事件之於黃金向量：trace 的最後一欄是 `BA.layerLevel(state.combo)`，不是 `syncLayers` 的結果，所以 `syncLayers` 留在 index 不影響黃金向量。

## 6. index.html 如何訂閱

```js
let match = null;
function onMatchEvent(e) {
  const t = e.track ? trackById(e.track) : null;
  switch (e.type) {
    case 'feedback': fireFeedback(e.id, t, e.text !== undefined || e.castId ? { text: e.text, id: e.castId } : undefined); break;
    case 'layers': syncLayers(); break;
    case 'hud': updateHud(); break;
    case 'hitFx': t.topEl.classList.add('hit'); t.pileEl.classList.remove('bump'); void t.pileEl.offsetWidth; t.pileEl.classList.add('bump'); burst(t, '#4dffb0'); break;
    case 'deal': renderDeal(t); break;
    case 'ghost': renderGhost(t); break;
    case 'section': /* 3793、3804-3816 */ break;
    case 'link': tracks.forEach((x) => x.el.classList.toggle('linked', e.on && x.active)); $('#btnHarmony').classList.toggle('live', e.on); if (e.on) sfx('whoosh'); break;
    case 'slapResult': tutEvent({ type: 'slap', id: e.track, res: e.res }); break;
    case 'end': finish(); break;
    // ...其餘依 §3
  }
}
```

- `fireFeedback` 的 `info` 參數：原碼傳 `undefined` 的地方（`miss` 非教學，`3475`）要維持 `undefined`，不要傳 `{}`（`info.text !== undefined` 判斷，`4373`）。
- 文字組裝留在 index 還是引擎：引擎現在就組好 `text`（與原碼相同的字串，如 `` `${grade === 'perfect' ? 'PERFECT' : 'GOOD'} +${pts}` ``），因為 `custom` 判斷（`3441`，`/^獲得/`）依 label；label `` `獲得【${ABIL[c.abl].name}】` `` 需要卡名 → 引擎從 `opts.abilNames` 取（或 Q-B5 的決定）。
- `updateHud`、`renderGhost`、`updatePills`、`frame()`、`scheduleStep` 讀規則狀態時改讀 `match.sides[0]`／`match.world`（或經 Q-B4 的轉接 getter）。

## 7. 測試計畫

### 7.1 必須通過
- `node --test tests/*.test.mjs`（`npm test`，Node 20 上若有問題直接用此指令）。
- **`tests/browser/match-golden.mjs`：三首 fixture 逐位元一致，不得 `--capture`。** RUN（`match-golden.mjs:19-74`）讀 `state.*`、`rival.*`、`tracks[].top`、`deck.log`、`TRACK_CODE`、`isTarget`、`isLinked`、`slap`、`harmony`、`useAbility`、`advanceRules`、`scheduleStep`、`newDealer`、`events.length = 0`、`songStart`、`stepIdx`、`endQueued`、`clockOverride`：
  - 第 1–6 步提交時以「轉接 getter＋保留包裝函式名」讓 RUN **不修改**就通過（最強的證明）。
  - 最後一步才把 RUN 改讀 `match.sides[0]`／`match.world.deck`，fixture 仍不得變。`events.length = 0`（`25`、`66`）改為 `match.world.queue.length = 0`。
  - 建議新增：除了分數軌跡，額外比對每個 `score` 事件的 `{side, delta}` 序列的雜湊（新 fixture 欄位需重擷 → 本包**不加**，改列 Q-B6）。
- `tests/browser/music-golden.mjs`：逐位元一致（`scheduleStep` 不動；若攔截點在 `events.push`，改到 `match.enqueue` 時要確保錄到的內容相同）。
- `deal.mjs`、`nova.mjs`、`gaps.mjs`、`judge.mjs`、`layers.mjs`、`linkhold.mjs`、`feedback.mjs`、`full-flow.mjs`、`smoke.mjs`、`real-file.mjs`、`manifest.mjs`、`redline.mjs`。`songselect.mjs` 為已知環境 flake（待辦池）。

### 7.2 直接改 `state.*`／呼叫內部函式的測試與遷移方式
| 測試 | 直接操作（行號為該測試檔） | 遷移 |
| --- | --- | --- |
| `layers.mjs` | `state.combo =`（約 `62`）、`state.shield =`（`80`）、呼叫 `hit(`（`139`）、`miss(`（`29`）、`mistake(`（`80`） | 新增測試入口 `match.debug.set(0, {combo, shield})`、`match.debug.hit(0, track, ...)`；或在轉接 getter 期間維持原樣，最後一步改 |
| `judge.mjs` | `state.combo/goods/lates/misses/perfects/score =`（`26`）、`state.law =`（`16`）、`state.harmonies =`（`103`）、`deal(`（`40`）、`slap(`（`27`） | 重置改 `match.debug.set`；`state.law` 改 `match.world.law`；`deal(` 改 `match.debug.deal(0, 'A', step, at)` |
| `feedback.mjs` | `state.combo =`（`97`）、`state.mode =`（`91`）、`hit(`／`miss(`／`mistake(`（`88`）、`deal(`（`93`） | 同上；`state.mode` 留 index 但要同步到 `world.mode` |
| `gaps.mjs` | `state.holdUntil =`（`19`）、`state.heldDeal =`／`state.lastDealtStep =`（`26`）、`isLinkedAt(`（`19`）、`releaseHeldDeal(`（`20`）、`enterSection(`（`25`）、`deal(`（`26`） | 改 `match.world.*`；`match.debug.releaseHeldDeal(st)`、`match.debug.enterSection(sec)` |
| `linkhold.mjs` | `state.holdUntil =`（`21`）、`state.linkedVis =`（`64`）、`state.linkUntil =`（`65`）、`handleEvent(`（`23`） | 改 `match.world.*`；`handleEvent(e)` 改 `match.debug.consume(e)` |
| `nova.mjs` | `state.dealPlan =`（`214`）、`state.laneGapSteps =`（`163`）、`state.overUntil`／`stopUntil =`（`174`） | 改 `match.world.*`（`scheduleStep` 讀 world） |
| `deal.mjs` | `state.energy`／`loadout =`（`32`）、`state.mirror`／`shield =`（`31`）、`enterSection(`（`27`）、`deal(`（`35`）、`useAbility(`（`32`） | `loadout` 在 createMatch 時決定 → 測試改在 `startMatch` 前設 `profile.loadout`，或 `match.debug.set(0, {loadout})` |
| `manifest.mjs` | `state.score =`（`133`） | `match.debug.set(0, {score})`（僅結算畫面用） |
| `card-art.mjs` | `state.loadout =`（`64`） | UI 欄位，維持（`renderDockAbilities` 讀） |

- **`match.debug`**：只給測試用的入口（`set`、`deal`、`consume`、`enterSection`、`releaseHeldDeal`、`hit`、`miss`、`mistake`），在檔頭註明「W6d 前測試專用」。
- 行號是 `rg` 找到的第一處，同檔可能有多處，搬時全文搜尋 `state\.` 與函式名。

### 7.3 新增 `tests/engine.test.mjs`（Node smoke）
1. `require` `src/config.js`、`deal.js`、`judge.js`、`layers.js`、`chart.js`、`engine/match.js`，在無 `document` 的環境載入不丟錯。
2. 用 `charts/full.js`（或 `practice`）建 match：`songStart: 0`、`step: 60/bpm/4`、`sides:[{loadout:['OVERDRIVE','FOG','ABSORB']}]`，空 hooks。
3. 模擬 `scheduleStep` 的最小版本（只推 `bar`／`section`／`deal`，用 `planDeals(...).list`）跑 32 小節，以固定反應時間對目標牌 `input('slap')`：斷言分數 > 0、`hits` > 0、事件裡有 `deal`／`feedback`／`score`、`snapshot()` 可 `JSON.stringify`。
4. 確定性：同種子跑兩次 `snapshot()` 相同；換種子不同。
5. 單點規則：perfect／good／late 分級與 `pts` 公式（含 OVERDRIVE 與 FLOW 疊乘）、ABSORB 吸收、LOCK 中拍軌回 `locked` 事件。
6. 事件順序：一次 `hit` 的事件順序為 `score → feedback(perfect|good) → feedback(comboUp) → hitFx → layers → hud`。

## 8. 建議提交順序（每一步遊戲可玩、`npm test`＋match-golden 綠）

1. **骨架**：新增 `src/engine/match.js`（`createMatch`、`world`／`sides` 初始化、`snapshot`、`on`、`curStep`、`isLinkedAt`、`cardFor`、`reseed`），`index.html` 加 `<script src="src/engine/match.js">`（`2942` `chart.js` 之後）；`tests/engine.test.mjs` 只測建立與 snapshot。index 尚未使用。
2. **狀態轉接**：`startSong` 建 match（取代 `rebuildDeck`，`5619`）；`state` 的規則欄位與 `tracks[i]` 的規則欄位改為轉接到 `match` 的 getter／setter；`nextCard`、`curStep`、`isLinkedAt` 改成薄包裝。跑 match-golden。
3. **計分核心**：`hit`／`miss`／`mistake`／`mult`／`addEnergy` 搬入，加上事件發送與 `onMatchEvent`（feedback、layers、hud、hitFx、score）。跑 match-golden、layers、feedback、judge。
4. **輸入**：`slap`／`harmony`／`useAbility`／`castOnRival`／`castOnPlayer` 搬入（`input()`、`castOn()`、hooks.castOnRival）；`rivalTick` 改呼叫 `match.castOn`。跑 match-golden、nova、deal。
5. **發牌與特效**：`deal`／`applyFx` 搬入；`rivalDeal` 改用 `match.cardFor('nova', ...)`。跑 match-golden、deal、nova、full-flow。
6. **段落與推進**：`enterSection`／`onBar`／`releaseHeldDeal`／`handleEvent`／`advanceRules` 搬入（`enqueue`、`advance`、hooks.onRivalDeal／onBar／rivalTick，`link`／`hold`／`section`／`lawNext`／`beat`／`end` 事件）；`scheduleStep` 的 `events.push` 改 `match.enqueue`（內容不變）。關閉待辦池「W6b：`advanceRules` 內仍有 DOM 操作與 sfx」。跑全部必跑測試。
7. **測試遷移**：§7.2 各測試改走 `match.debug`／`match.world`；match-golden RUN 改讀 `match`（fixture 不變）；`engine.test.mjs` 補 §7.3 3–6。
8. **收尾**（Q-B4 決定是否保留轉接層）、更新 `docs/handoff-construction.md` §3／§5／§6、README／HANDOFF 架構段一兩句。

估計：5–6 天（骨架＋轉接 1、計分與輸入 1.5、發牌段落推進 1.5、測試遷移 1–1.5、整理 0.5）。教學若要額外處理（Q-B1 選 b）再 +1 天。

## 9. 風險
1. **NOVA 交錯順序**（§5.1）：最可能讓黃金向量對不上的地方；`nova.mjs` 與 match-golden 的 `rival.*` 欄位會抓到。
2. **牌物件身分**：`t.top` 若變成拷貝，bot 的 `t.top === c` 失效、NOVA 的 `rival.tops[p.id] !== p.card`（`3718`）不受影響但玩家漏拍判斷會錯。轉接 getter 必須回傳同一物件。
3. **轉接 getter 漏欄位**：`Object.assign(state, {...})`（`resetRun` `5580`）會呼叫 setter；若 match 尚未建立要能吞掉或暫存，否則選單畫面報錯。`smoke.mjs`、`full-flow.mjs` 會抓到。
4. **教學路徑**：tut1 不走 `startSong`（`state.mode = 'tut'`，`6297`），沒有 match。若規則改由引擎執行，教學也需要一個 match（`mode:'tut'`，沒有牌堆）；漏掉會讓教學在第一次拍牌時丟錯。`full-flow.mjs` 會跑到 tut2，tut1 要手動試。
5. **`syncLayers`／`fireFeedback` 的時刻**：改成延後處理會改變層淡入時間與回饋時序（非黃金向量），`layers.mjs`、`feedback.mjs` 會抓到——訂閱必須同步。
6. **music-golden 攔截點**：`music-golden.mjs:47` 清空 `events`、`:54` 直接讀 `events` 陣列（`e.t`、`e.type`、`e.bar`、`e.sec`、`e.tr.id`、`e.id`、`e.down`）。建議 `match.world.queue` 就是同一個陣列（index 保留 `events` 變數指向它，`resetRun`／`stopAll` 的 `events = []` 改為清空而非換新陣列），否則要同步改測試；事件物件內容（含 `tr` 是 track 物件而非 id，`4310`）不能變；引擎內部再轉成 id。
7. **file:// 載入**：新檔在子目錄 `src/engine/`，用一般 `<script src>` 即可（不是 module，無 CORS 問題）；`real-file.mjs` 驗證。
8. **測試改動量大**：`state.*` 直接操作 80+ 處（`rg -c` 結果：layers 17、nova 14、linkhold 12、judge 11、feedback 10、manifest 7、deal 5、gaps 3…），建議第 7 步獨立提交，方便覆核。

## 10. 待裁決事項

| # | 問題 | 建議 |
| --- | --- | --- |
| Q-B1 | 教學（tut1 `place()`／`setLink`、`mode==='tut'` 分支）在 Q7「腳本維持舊路徑」下，規則函式要（a）在 index 保留一份舊的 `slap/hit/miss/mistake/harmony/useAbility` 給教學用，還是（b）教學也建一個 `mode:'tut'` 的 match，規則照搬原碼的 `tut` 分支，只有腳本（`place`、`tutEvent`、`coachSay`）留在 index？ | **（b）**。原碼的 tut 分支只有 6 處（`3417`、`3441`、`3463`、`3467`、`3475`、`3497`），照搬即可，避免兩份規則（正是 W6 要消滅的問題）；`place()` 改呼叫 `match.place()`。多約 0.5–1 天，在本包內完成。 |
| Q-B2 | `sides[]` 在 W6b 要不要放 NOVA 的 `sides[1]`？ | **不放**。W6b 只有 `sides[0]`；NOVA 經 `hooks` 走舊 `rival`。`rival.fakeLeft` 仍由 `cardFor('nova')` 讀寫 `rival`（透過 hook 或傳入的 counter 物件）。W6c 再把 `rival` 變成 `sides[1]` 的視圖。 |
| Q-B3 | `scheduleStep` 的落點決策（停牌、休止、倍速／超頻追加、同軌間隔，`4283-4312`）是規則，要不要本包搬進引擎？ | **不搬**，只改讀 `match.world`／`match.world.tracks`。它和音訊排程綁在一起且受 music-golden 鎖定；W6d（sim 用引擎）時把「落點決策」拆成純函式 `world.planStep(step)` 搬入，W6e1 移除追加落點時一起簡化。 |
| Q-B4 | `state.*`／`tracks[i].*` 的轉接 getter 是過渡（第 7 步移除）還是保留到 W6d？ | **保留到 W6d**，W6b 第 7 步只把測試遷到 `match.debug`／`match.world`，index 內部的讀取改直接讀 match；轉接層標註「W6d 移除」。這樣 W6b PR 較小、回歸風險低，W8（雙人）前必定移除。 |
| Q-B5 | 能力卡的規則屬性（`passive`、`hex`）與卡名目前在 index 的 `ABIL`（`2992-3005`）。引擎從哪裡拿？ | **把 `passive`／`hex` 搬到 `BA.CONFIG.abil`**（`src/config.js`，純資料，不改數值），引擎只讀 CONFIG；卡名留在 index，引擎事件只帶卡 id，需要卡名的文字（`獲得【…】`、`對 NOVA 施放【…】`）由 index 在訂閱時組。惟 `hit` 的 `custom` 判斷依 label（`3441`），改成依事件欄位 `kind:'drop'` 判斷——文字結果相同。`config.test.mjs` 需補兩個欄位的斷言。 |
| Q-B6 | 黃金向量要不要在本包加「逐事件」比對（例如每個 `score` 事件的 delta 序列雜湊），符合 w6-plan「每個事件的 grade／pts」？ | **本包不加**：加欄位就得重擷 fixture，失去「W6a fixture 原封不動」這個最強證明。改在本包結束、確認舊 fixture 全綠之後，**另一個提交**加上新欄位並重擷（PR 說明只新增欄位、舊欄位不變），供 W6c 使用。 |
| Q-B7 | 引擎時間參數用絕對音訊時刻還是 songTime（`now - songStart`）？ | **W6b 用絕對時刻**（§5.3 浮點理由）。API 參數名寫 `now` 不寫 `songTime`；W6f 改 songTime 時一起處理延遲補償並驗證黃金向量。 |
| Q-B8 | `match.debug` 測試入口放在正式檔案裡可以嗎？ | **可以**，與現行測試剝 IIFE 取全域一樣是測試便利；檔頭註明、W6d 改由 Node 引擎測試取代大部分瀏覽器內部操作後再縮減。 |
| Q-B9 | 待辦池「預知牌被丟棄時 `fakeLeft` 多扣一次」要不要順手修？ | **不修**。會改變偽訊號牌出現的位置 → 黃金向量（FAKE 由 NOVA 施放時）可能變。留給 W6c 前處理（待辦池原定）。 |

---
## PM 裁決（2026-10-21）
製作人 Yung 核准 §10 全部建議，照建議執行：
- Q-B1：教學也走引擎（`mode:'tut'` 的 match，照搬原碼 tut 分支）；`place()`／`tutEvent()`／`coachSay()` 留在 index。
- Q-B2：W6b 不放 `sides[1]`，NOVA 經 `hooks` 走舊 `rival`。
- Q-B3：`scheduleStep` 不搬，只改讀 `match.world`。
- Q-B4：`state`／`tracks` 轉接 getter 保留到 W6d。
- Q-B5：`passive`／`hex` 搬到 `BA.CONFIG.abil`；卡名留 index。
- Q-B6：本包不加逐事件黃金欄位；之後另一提交加欄位。
- Q-B7：引擎時間用絕對音訊時刻。
- Q-B8：`match.debug` 測試入口可放正式檔。
- Q-B9：`fakeLeft` 多扣問題本包不修。
