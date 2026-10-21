# W6c 實作指引：NOVA 成為 AI side（sides[1]）＋連線期間定期評估共鳴（Advisor）

> 基準：`main` @ d0c2605（`d0c26053f70cf43fb36abfe48a2b1fb5f3209c28`，W6b、多卡組黃金向量、fakeLeft 修正、逐事件欄位都已合併）。分支 `refactor/w6c-nova-side`。行號皆指此版本，均已對照程式查證。
> 目標：NOVA 的規則從 `index.html` 的 `rival` 路徑搬進引擎，成為 `match.sides[1]`。NOVA 由 AI 控制器產生和玩家相同型態的 `input()`；規則差異集中到 `side.rules`；兩份施法合併成 `cast(from, to, id)`；`rival` 改為 `sides[1]` 的唯讀視圖（含轉接 setter）。另外加入一項**會改數值**的修正：NOVA 在連線期間定期評估共鳴，不再只在自己發牌時檢查。
> **分兩階段**：
> - **前半（搬家）**：7 個 match-golden fixture（full／night／overclock／deck-tempo／deck-counter／deck-fake／deck-mix，含 `final.extra` 與 `events`）＋music-golden **逐位元一致，不得重擷**。
> - **後半（共鳴評估）**：單獨的提交改規則、另一提交重擷 fixture，並用 sim 量測勝率，對照目標。
> **不改**：玩家規則、`scheduleStep`（music-golden）、`charts/*.js`、rAF 迴圈（W6f）、施法量化與免疫（W6e2）、個人化效果（W6e1）。`tools/sim-nova.mjs` 改用引擎是 W6d；本包只在後半移植共鳴評估（§8）。
> 依據：`docs/construction/w6-plan.md` §2 W6c；`docs/handoff-construction.md` §4 W6 子包表（W6c 列）、§5「W3 勝率偏高」、§2 D2／D6／D13；`docs/construction/w6b-guidance.md`（Q-B2：W6b 不放 sides[1]）。

## 0. 目標與非目標

**目標**
1. `match.sides[1]`：NOVA 的個人狀態（score、combo、energy、hits、lates、tops、prevs、fogUntil、lockTrack／lockUntil、fakeLeft、pending、cast…）由引擎持有。
2. AI 控制器（`src/engine/novaAi.js`，或放在 `match.js` 內的 `createNovaController`，見 Q-C1）：把 `rivalDeal`／`rivalTick`／`rivalMaybeCast` 的決策部分改成產生輸入（`slap`、`harmony`、`cast`），規則判定改走引擎。
3. `side.rules`：把 NOVA 和玩家的差異集中成資料（§3）。
4. `cast(from, to, id)`：合併 `castOut`（`src/engine/match.js:277`）與 `castOn`（`:285`）兩個方向。
5. `rival` 變成 `sides[1]` 的視圖：index.html 的 HUD（`renderRival`）、結算（`finish`）、教學（`rivalBoard`）、測試照常讀寫。
6. （後半）NOVA 在連線期間定期評估共鳴：每拍＋頂牌變動時評估（§7）。

**非目標**
- 不改 NOVA 的任何數值（skill、castChance、harmChance、delay）；後半若勝率偏離，**本包不校正**，交 PM（Q-C6）。
- 不給 NOVA 追趕機制（落後時不提高命中、不加施法）；雙方仍是同一副鏡像牌堆（`deck.cardAt` 以軌＋步為鍵，`src/deal.js` `buildDeck`）。
- 不改 sim 的主體（W6d）。
- 不改教學腳本流程（Q7），只把 `rival.*` 的直接寫入改成經視圖。

## 1. 現況分析（基準 d0c2605）

### 1.1 NOVA 相關程式位置
| 項目 | 位置 | 內容 |
| --- | --- | --- |
| `rival` 物件 | `index.html:3389-3392` | `on, score, combo, energy, hits, lates, skill, castChance, delayMin, delayMax, tops, prevs, fogUntil, lockTrack, lockUntil, fakeLeft, pending, cast`；`harmChance` 在 `startSong` 才加（`5476`） |
| `MATCH_HOOKS` | `index.html:3272-3288` | `rivalOn`、`takeNovaFake`、`castOnRival`、`stealFromPlayer`、`onRivalDeal`、`onBar`、`rivalTick`：W6b 的過渡回呼，**本包全部刪除** |
| `castOnPlayer`／`castOnRival` 包裝 | `index.html:3560`、`3562` | 前者給 `rivalTick` 與教學 2（`6130`），後者給 `tests/browser/deal.mjs` |
| `resetRival(skill)` | `index.html:3572-3578` | 重置＋顯示 `#rival`＋`rivalFeed('')`＋`renderRival()` |
| `rivalDeal(id, step, at)` | `index.html:3579-3611` | 取牌（`3583` `nextCard('nova')`）、上一張未拍的目標牌讓連擊歸零（`3584`）、決策 `erng('nova-deal', TRACK_CODE[id], st0)`（`3582`）依序取 hit／trap／wrong（`3592-3596`）與延遲（`3599`）、連線時共鳴判斷 `erng('nova-harm', …)`（`3600-3609`）、`renderRival`（`3610`） |
| `rivalTick()` | `index.html:3612-3657` | **倒序**走 `pending`（`3614`）；共鳴（`3618-3626`）；拍牌結果（`3627-3650`，late 判定用 `p.t − p.t0`，`3631`）；施法到點（`3652-3656`）呼叫 `castOnPlayer` |
| `rivalMaybeCast(sec, at, bar)` | `index.html:3658-3667` | 只在 `state.mode === 'song'`、hex 段、沒有施法排隊時；`erng('nova-cast', bar, 0)`（`3660`）；扣能量（`3663`）；`rival.cast = { id, t: at + 0.5 }`（`3664`） |
| `rivalFeed`／`renderRival` | `index.html:3669-3695` | DOM，留在 index |
| `startSong` 設定 NOVA 參數 | `index.html:5472-5478` | `on`、`resetRival(opts.skill)`、`castChance`、`harmChance`、`delayMin`、`delayMax` |
| 排程 `rdeal` | `index.html:4204` | `scheduleStep` 在玩家 `deal` 事件之後推 `rdeal`（music-golden 鎖定，**不改**） |
| 其他讀者 | `4344`（`updatePills` 讀 `rival.cast`）、`4380`（frame 每 0.25 s `renderRival`）、`5963-5966`（結算勝負）、`5349`（`stopAll` 關 NOVA）、`6075-6076`、`6112`、`6122-6130`、`6153`（教學） | 改讀視圖 |

### 1.2 引擎內與 NOVA 有關的地方（`src/engine/match.js`）
| 位置 | 內容 |
| --- | --- |
| `:84` `rivalOn` | 讀 `hooks.rivalOn` |
| `:113-124` `cardFor` | `sideKey === 'nova'` 時經 `hooks.takeNovaFake` 扣 `rival.fakeLeft`（`:120`） |
| `:136` `scoreEv`、`:138-153` `hit`、`:155-175` `mistake`、`:177-187` `miss` | 只寫 `side`（＝sides[0]），事件 `side: 0` 寫死 |
| `:249-275` `useAbility` | hex 卡檢查 `rivalOn()`（`:254`） |
| `:277-283` `castOut` | 玩家 → NOVA：LOCK 選軌 `epick(activeIds(), 'lock', 1, st)`（`:279`），NOVA 狀態經 `hooks.castOnRival`（`:280`），STEAL 偷到的量由引擎 `addEnergy`（`:281`） |
| `:285-311` `castOn` | NOVA → 玩家：吸收、反射（`castOut(id, true)`）、FOG／FAKE／LOCK（`epick(…, 'lock', 2, st)`）／STEAL（`hooks.stealFromPlayer`，`:305`） |
| `:377-386` `onBar` | `hooks.onBar(sec, at, bar)`（`:383`，＝`rivalMaybeCast`），在 `lawNext`／`bar` 事件之後、`layers` 之前 |
| `:388-401` `releaseHeldDeal` | 玩家 `deal` 之後 `hooks.onRivalDeal`（`:397`） |
| `:403-414` `consume` | `rdeal` → `hooks.onRivalDeal`（`:409`） |
| `:416-437` `advance` | 最後 `hooks.rivalTick(now)`（`:436`） |

### 1.3 NOVA 與玩家的規則差異（查證）
| 項目 | 玩家（引擎） | NOVA（index.html） |
| --- | --- | --- |
| 命中得分 | `Math.round((base + min(combo,25)*10) * mult() * gm)`，`gm`＝perfect／good 倍率（`match.js:141-142`） | `100 + min(combo,25)*10`，**無 Perfect 倍率、無 OVERDRIVE／FLOW**（`3639`） |
| 判定時間 | `T() − c.t0`（實際拍下時刻，`match.js:202`） | `p.t − p.t0`（**排程**的反應時間，`3631`）；只分 late／非 late |
| 能量 | `addEnergy`（FLOW ×1.5，`Math.round`，夾 0–100） | `Math.min(100, energy + 8/20)`（`3640`），不 round、不 FLOW |
| 陷阱／拍錯 | `mistake`：−200／−100，ABSORB 可擋，計 traps／wrongs（`match.js:155-175`） | −200／−100（`3644`、`3647`），不能擋，不計次數 |
| 漏拍 | 下一張落下時舊目標牌沒拍 → `miss()`：misses++、連擊歸零、事件（`match.js:344`） | 只有連擊歸零（`3584`），不計 misses |
| late | `lates++`、`miss(…,'late')`（misses 也 +1） | `combo = 0; lates++`（`3632`），misses 不加 |
| 共鳴得分 | `hit(null, …, 500, 18)`（吃 `mult()`），`harmonies++` | `combo += 1; score += 500 + min(combo,25)*10; energy +18`（`3621-3623`），無倍率、無 harmonies 計數 |
| 共鳴機率 | 玩家自己按 | `harmChance × (fog ? 0.4 : 1)`，只在**自己發牌時**檢查（`3600-3608`），執行時確認頂牌沒變（`3620`） |
| 施法 | 能力卡（能量、loadout） | 小節開頭機率施放（`3658-3667`），0.5 s 後生效 |
| 霧化 | 只是畫面 | 命中機率 0.35、陷阱機率 0.5（`3593-3594`）、共鳴 ×0.4 |
| 鎖軌 | 拍鎖住的軌 → `locked` 事件 | 發牌時鎖住的軌不出手（`3589`、`3591`） |

## 2. 設計

### 2.1 `sides[1]` 與 `side.rules`
```js
// createMatch(opts)：opts.sides = [{ kind:'human', loadout }, { kind:'ai', ai: {skill, castChance, harmChance, delayMin, delayMax}, rules: BA.NOVA_RULES }]
// W6c：sides[1] 只在 opts.rival 為真時建立；沒有對手時 sides.length === 1（取代 hooks.rivalOn）。
BA.HUMAN_RULES = { judgeMult: true, abilityMods: true, missCounts: true, mistakeCounts: true, shieldable: true,
  harmBase: 500, harmComboK: 10, harmComboInc: 1, harmEnergy: 18, harmUsesMult: true,
  trapPenalty: 200, wrongPenalty: 100, energyGain: { hit: 8, res: 20, round: true, flow: true }, judgeTime: 'actual' };
BA.NOVA_RULES  = { judgeMult: false, abilityMods: false, missCounts: false, mistakeCounts: false, shieldable: false,
  harmBase: 500, harmComboK: 10, harmComboInc: 1, harmEnergy: 18, harmUsesMult: false,
  trapPenalty: 200, wrongPenalty: 100, energyGain: { hit: 8, res: 20, round: false, flow: false }, judgeTime: 'scheduled' };
```
- `harmChance` 屬於 AI 控制器（`ai.harmChance`，`CONFIG.nova[*].harmChance`），不是規則；`rules` 只放「同一個動作怎麼結算」。
- 計分函式改成 `hit(sideIdx, …)`／`mistake(sideIdx, …)`／`miss(sideIdx, …)`，依 `rules` 分支。**sides[0] 的分支運算式必須與現行逐字相同**（黃金向量）；sides[1] 的分支逐字對應 `rivalTick`（`3618-3648`）。
- 事件的 `side` 欄位改為實際的 sideIdx；sides[1] 的計分也發 `score` 事件（index 不渲染玩家 HUD，只在 `side === 1` 時 `renderRival`）。

### 2.2 AI 控制器（`createNovaController(match, sideIdx)`）
- **onDeal(id, step, at)**＝現行 `rivalDeal` 的決策部分：
  1. `const r = erng('nova-deal', TRACK_CODE[id], st0)` **在取牌之前建立**（同 `3582-3583`）。
  2. 取牌：`cardFor(1, id, prev, st0)`（偽訊號讀 `sides[1].fakeLeft`）。
  3. 上一張未拍目標牌：`side.combo = 0`（`rules.missCounts=false`，不計 misses）。
  4. 依序抽 `r()`：hit／trap／wrong（短路順序同 `3592-3596`），有動作再抽一次延遲（`3599`）。
  5. 推入 `side.pending`：`{ t, t0: at, id, card, act }`（**物件形狀與欄位順序不變**，`nova.mjs` 會讀）。
  6. 連線時共鳴（前半照舊：只在發牌時、`erng('nova-harm', TRACK_CODE[id], st0)`）。
- **tick(now)**＝`rivalTick`：**倒序**走 `pending`，到點的動作轉成引擎輸入：
  - `{type:'slap', track, card, at: p.t, t0: p.t0, act}` → 引擎 `slapAi(1, …)`：卡片仍是頂牌且未拍才結算；`act === 'hit'` 時以 `rules.judgeTime==='scheduled'` 用 `p.t − p.t0` 判 late；`act === 'trap'`／`'wrong'` 走 `mistake(1, …)`。
  - `{type:'harmony', snap}` → 引擎 `harmonyAi(1, snap)`：頂牌與 snap 相同才得分。
  - 施法到點 → `cast(1, 0, id)`。
- **onBar(sec, at, bar)**＝`rivalMaybeCast`（條件、亂數鍵、扣能量順序不變）。
- **為什麼 NOVA 的「slap」不直接用玩家的 `slap()`**：NOVA 的動作在**發牌時**就決定（含 trap／wrong 的「故意」拍），不是看牌後判斷；而且 late 用排程時刻。`input(1, …)` 收的是「已決定的動作」，結算才共用（見 Q-C2）。

### 2.3 `cast(from, to, id)`
```js
function cast(from, to, id, reflected) {
  const T = sides[to], S = sides[from];
  if (T.shield) { … 吸收（現行 castOn 的 shield 分支，只有 sides[0] 會有 shield） … }
  if (T.mirror) { … 反射：cast(to, from, id, true) … }
  const st = curStep();
  FOG: T.fogUntil = st + 16
  FAKE: T.fakeLeft = 3
  LOCK: 玩家 → NOVA：T.lockTrack = epick(activeIds(), 'lock', 1, st); T.lockUntil = st + 16
        NOVA → 玩家：T.lock = { id: epick(activeIds(), 'lock', 2, st), until: st + 16 }
  STEAL：玩家 → NOVA：s = min(25, T.energy); T.energy -= s; T.combo = 0; addEnergy(from, s)
         NOVA → 玩家：T.energy = max(0, T.energy − 25); T.combo = 0; S.energy = min(100, S.energy + 25)
  emit cast {from, to, id, reflected, result}
}
```
- **LOCK 欄位不統一**（玩家 `lock:{id,until}`、NOVA `lockTrack／lockUntil`）：前半保留兩種形狀，避免動到 `updatePills`、`frame`、`renderRival` 與測試；W6e2（控制上限）再統一（Q-C4）。
- **erng 鍵**：`'lock'` 的 a 值仍是「施放者代碼」：玩家施放 1、NOVA 施放 2。合併時用 `from === 0 ? 1 : 2`，**不要**改成 sideIdx（0／1），否則 LOCK 選軌改變、deck-counter／deck-mix fixture 會抓到。
- STEAL 兩個方向的能量算法不同（一邊 `min(25, …)` 後 `addEnergy`、一邊固定 25 與 `Math.min(100, …)`），照抄。
- `castOnPlayer`（`3560`）、`castOnRival`（`3562`）保留為薄包裝：`match.cast(1, 0, id)`／`match.cast(0, 1, id)`。

### 2.4 `rival` 視圖
- `rival` 改為 `Object.defineProperty` 轉接：`score／combo／energy／hits／lates／tops／prevs／fogUntil／lockTrack／lockUntil／fakeLeft／pending／cast` → `match.sides[1]`；`skill／castChance／harmChance／delayMin／delayMax` → 控制器的 `ai` 參數；`on` → `match.sides.length > 1`（setter：建立或移除 sides[1]，見 §2.5）。
- 沒有對手時（選單、教學 1、練習）`match.sides[1]` 不存在：視圖 getter 回傳一個**惰性的空 side**，避免 `renderRival`（`3676` 第一行就 `if (!rival.on) return`）以外的讀者報錯；或在 `resetRun()` 一律建立 sides[1] 但標 `on:false`（建議，見 Q-C3）。
- 教學 2 直接寫 `rival.tops`／`rival.prevs`（`6075-6076`）、`rival.tops.D`（`6122`）、`rival.score`／`combo`（`6123`）、`rival.cast = { id:'FAKE', t: Infinity }`（`6128`）：視圖 setter 轉寫到 sides[1]，行為不變。

### 2.5 index.html 改動清單
| 位置 | 改動 |
| --- | --- |
| `3272-3288` `MATCH_HOOKS` | 刪除；`makeMatch`（`3289`）改傳 `sides` 設定 |
| `3389-3392` `rival` | 改成視圖（§2.4） |
| `3560`、`3562` | 改呼叫 `match.cast` |
| `3572-3578` `resetRival` | 只做 DOM（顯示、`rivalFeed('')`、`renderRival()`）；狀態由 `resetRun` 新建的 match 負責 |
| `3579-3667` `rivalDeal`／`rivalTick`／`rivalMaybeCast` | 刪除，改由引擎控制器；保留同名薄包裝給 `nova.mjs`（`rivalDeal('A', i*4, now)`、`rivalTick()`） |
| `3669-3695` `rivalFeed`／`renderRival` | 留下；改由事件驅動（§4） |
| `5472-5478` | `rival.on = …`、`resetRival(opts.skill)`、NOVA 參數 → `match.setOpponent({ ai: {...}, rules: BA.NOVA_RULES })`，參數物件同 `BA.novaProfile`（`src/config.js`） |
| `4204` `rdeal` | 不改（music-golden）；引擎 `consume` 的 `rdeal` 改呼叫控制器 `onDeal` |
| `4344`、`4380`、`5963-5966` | 不改（讀視圖） |

## 3. 規則表（`side.rules`，前半必須重現現行行為）
| 規則 | sides[0]（玩家） | sides[1]（NOVA） | 出處 |
| --- | --- | --- | --- |
| `judgeMult` | true | false | `match.js:141`；`3639` |
| `judgeTime` | `'actual'`（`T() − t0`） | `'scheduled'`（`p.t − p.t0`） | `match.js:202`；`3631` |
| `abilityMods`（OVERDRIVE、FLOW 乘到得分與能量） | true | false | `match.js:126-135`；`3639-3640` |
| `harmBase`／`harmComboK`／`harmComboInc` | 500／10／1（經 `hit`，combo++ 後算） | 500／10／1（combo += 1 後算） | `match.js:240`；`3621-3622` |
| `harmEnergy` | 18（經 `addEnergy`） | 18（`Math.min(100, …)`） | `match.js:240`；`3623` |
| `harmUsesMult` | true | false | 同上 |
| `trapPenalty`／`wrongPenalty` | 200／100 | 200／100 | `match.js:208`、`221`；`3644`、`3647` |
| `shieldable`（ABSORB） | true | false | `match.js:156-162` |
| `mistakeCounts`（traps／wrongs 計數） | true | false | `match.js:165`；`3643-3648` |
| `missCounts`（漏拍計 misses、發 miss 回饋） | true | false | `match.js:344`；`3584` |
| `lateCountsMiss`（late 也加 misses） | true | false | `match.js:204-205`；`3632` |
| `energyGain` | 8／20，`Math.round`、FLOW | 8／20，不 round、不 FLOW | `match.js:132-135`；`3640` |
| `hitsCountHarmony`（共鳴算 hits） | true（`hit()` 會 hits++） | false（共鳴不加 hits） | `match.js:139`；`3621` |
| `harmoniesCounter` | true | false（NOVA 沒有 harmonies 欄位；建議新增但不進黃金向量，Q-C5） | — |

## 4. 事件改動
- 現有事件的 `side` 欄位改為實際 sideIdx（目前 `match.js` 內寫死 `side: 0`）。index 的 `onMatchEvent` 對 `side === 1` 的事件：
  - `score`／`hud`／`layers` → `renderRival()`（不碰玩家 HUD 與疊層）。
  - `feedback` → 不發玩家回饋，改 `rivalFeed`（文字見下）。
- 新增：
  | type | payload | index 對應 |
  | --- | --- | --- |
  | `aiAct` | `{ side:1, act:'hit'\|'late'\|'trap'\|'wrong', track }` | `rivalFeed('NOVA 拍中 X 軌'｜'NOVA 慢了一拍（X 軌）'｜'NOVA 踩到陷阱 −200'｜'NOVA 拍錯 −100')`＋`renderRival()`（`3633-3648`）；`hit` 時 `card.flash = true` 在引擎內 |
  | `aiHarmony` | `{ side:1 }` | `rivalFeed('NOVA 跨軌共鳴！','bad')`（`3624`） |
  | `castQueued` | `{ from:1, id, at }` | `rivalFeed('NOVA 準備施放【…】','warn')`＋`renderRival()`（`3665-3666`） |
  | `aiDeal` | `{ side:1, track, step, card }` | `renderRival()`（`3610`） |
- `cast` 事件 `from`／`to` 改為 sideIdx（0／1），舊的 `'nova'` 字串在 index 端轉換。**match-golden 的 `final.extra.casts` 記的是 `e.from`／`e.to`**：前半要讓 fixture 不變，引擎事件保留 `'nova'` 字串，或在測試端把 1 轉回 `'nova'`（建議後者，Q-C7）。
- 黃金向量的 `events`（逐事件）只記 `side 0` 的 `score`／`slapResult`／`harmonyResult`；sides[1] 的 `score` 事件**必須在測試端過濾掉**（`e.side === 0`），否則前半 fixture 會變。

## 5. 舊 → 新對照表
| 舊 | 新 |
| --- | --- |
| `rival`（`index.html:3389`） | `match.sides[1]`＋控制器 `ai` 參數的視圖 |
| `resetRival(skill)`（`3572`） | `resetRun()` 新建 match 時建立 sides[1]；`resetRival` 只剩 DOM |
| `rivalDeal(id, step, at)`（`3579`） | 控制器 `onDeal`；引擎 `cardFor(1, …)`、`aiDeal` 事件 |
| `rivalTick()`（`3612`） | 控制器 `tick(now)`（由 `advance` 末尾呼叫，取代 `match.js:436`）→ `slapAi`／`harmonyAi`／`cast(1,0,id)` |
| `rivalMaybeCast(sec, at, bar)`（`3658`） | 控制器 `onBar`（取代 `match.js:383`） |
| `castOut`（`match.js:277`）＋`hooks.castOnRival`（`index.html:3276-3282`） | `cast(0, 1, id)` |
| `castOn`（`match.js:285`）＋`hooks.stealFromPlayer`（`3284`） | `cast(1, 0, id)` |
| `hooks.takeNovaFake`（`3274`） | `cardFor` 直接讀 `sides[1].fakeLeft` |
| `hooks.rivalOn`（`3273`）、`rivalOn()`（`match.js:84`） | `sides.length > 1`（或 `sides[1].on`，Q-C3） |
| `hooks.onRivalDeal`（`match.js:397`、`409`） | 控制器 `onDeal`（同步、同位置） |
| NOVA 計分（`3618-3648`） | `hit`／`mistake`／`miss` 依 `rules` 分支，或獨立 `scoreAi`（Q-C2） |

## 6. 確定性陷阱（前半逐位元一致的關鍵）
1. **玩家與 NOVA 交錯**：`rdeal` 在玩家 `deal` 之後（`index.html:4204`），`releaseHeldDeal` 也是先 `deal` 再 NOVA（`match.js:397`）。控制器 `onDeal` 必須在同一個呼叫點同步執行，不能延到 `advance` 末尾批次處理。NOVA 的共鳴判斷讀 `isLinked()` 與 `activeIds()`，會受同一批次稍早的 LINK 牌與 `section` 影響。
2. **erng 鍵與取數順序**：`nova-deal`（`TRACK_CODE[id], st0`）在取牌**之前**建立，但取數在取牌之後；hit／trap／wrong 是 `else if` 短路，**只有走到的分支才抽**；有動作才抽延遲。`nova-harm` 先抽機率、成功才抽延遲（`3608`）。`nova-cast`（`bar, 0`）：先抽 castChance，`energy >= 70` 時才抽 STEAL，否則／失敗時再抽 FOG／FAKE／LOCK（`3662`），`&&` 短路決定抽幾次。
3. **`rivalTick` 倒序**（`3614` `for (let i = len-1; i >= 0; i--)`＋`splice`）：同一 tick 內多個到點動作的**結算順序是「後推入先結算」**，會影響 combo 與分數。控制器必須照抄。
4. **時間**：`rivalTick` 讀 `clockNow()`（`3613`），不是 `advance(now)` 的參數；兩者在虛擬時鐘與實機同一幀內相同，引擎改用 `T()` 即可。施法 `t: at + 0.5`（`3664`），`at` 是 `bar` 事件的排程時刻。NOVA 的 t0 是排程時刻 `at`（`3597-3599`）。
5. **`rivalDeal` 內 `st = curStep()`**（`3587`）判斷霧化／鎖軌，與 `st0`（排程步）不同。照抄。
6. **浮點**：NOVA 能量 `Math.min(100, energy + n)` 不 round；施法扣 `ABIL[id].cost`（`3663`，等於 `CONFIG.abil[id].cost`），扣完可能為負嗎？不會（`energy >= 40` 才施放、最貴 40）。照抄。
7. **偽訊號計數**：`cardFor('nova')` 現在經 `hooks.takeNovaFake` 扣 `rival.fakeLeft`；改讀 `sides[1].fakeLeft` 時順序不變。教學 2 自己寫 `rival.fakeLeft`（`6122`）要經視圖。
8. **`resetRival` 的 `skill || 0.78`**（`3573`）：`opts.skill` 為 0 時會變 0.78（現行行為）。控制器參數照抄這個 `||`。
9. **NOVA 的 `pending` 物件形狀**：`nova.mjs` 直接讀 `p.t`、`p.t0`、`p.act`、`p.id`（`tests/browser/nova.mjs:39`、`63`）並推入假的 pending（`86`、`92`）。保留形狀。
10. **事件 side 欄位**：黃金向量的 `events` 與 `extra.casts` 直接讀事件；前半在測試端過濾與轉換（§4），不要讓 fixture 因事件欄位變化而變。

## 7. 後半：NOVA 連線期間定期評估共鳴（會改數值）

### 7.1 為什麼
- handoff §5「W3 勝率偏高」：NOVA 只在**自己發牌當下**檢查能否湊共鳴；用 link-quiet 寫的譜在共鳴小節不發牌，NOVA 幾乎失去共鳴（shells 0.04、tempest 0.03 次／場，night 0.83），玩家卻有穩定窗口。PM 裁決在 W6c 修。

### 7.2 規則（建議）
- 觸發點：(a) 連線期間每一拍（`beat` 事件，`scheduleStep` 每 4 步推一次，`index.html:4173`）；(b) NOVA 任一軌頂牌改變時（現行的發牌時檢查）。
- **同一組頂牌只擲一次骰**（Q-C8）：控制器記住上次評估過的頂牌組合（各軌牌物件的身分）；組合沒變就不再擲，避免「每拍都擲」讓共鳴機率隨拍數膨脹。這樣改動的效果只是「發牌時沒成立、之後才成立（或發牌時不在連線、之後進入連線）的組合」多了一次機會。
- 亂數鍵：發牌時沿用 `erng('nova-harm', TRACK_CODE[id], st0)`；拍點評估用新的 `erng('nova-harm-beat', 0, step)`，`step` 為該拍的排程步。
- 霧化仍 ×0.4；`harmChance` 不變；延遲仍 0.4–0.8 s；執行時頂牌須與 snap 相同（`3620`）。
- 和玩家的 `harmonyClaimed` 對齊：NOVA 每次連線段的每組頂牌最多成功一次（現行的 snap 檢查已等效）。

### 7.3 如何量測（sim 仍有自己的規則副本，W6d 才改用引擎）
- **建議：同時移植到 sim**（`tools/sim-nova.mjs`）：
  - sim 的 NOVA 共鳴在 `rivalDeal`（`tools/sim-nova.mjs:347-386`，共鳴 `371-385`）；新增 `--nova-harm-beat`（本包預設開），在 sim 的主迴圈每 4 步、連線中呼叫同一段判斷，並用「同一組頂牌只擲一次」的記憶。
  - sim 用單一亂數流 `R()`，與遊戲的 erng 不同，**數字不會與遊戲逐場一致**，只比較統計（勝率、NOVA 共鳴次數／場）。
  - 跑 `node tools/sim-nova.mjs <曲> --mirror --human`（關／開 `--nova-harm-beat` 各一次，2000 場、種子 20261018），曲目：full、night、overclock、shells、tempest、echo（link-quiet 代表曲），四個難度。
- **瀏覽器交叉驗證**（建議，成本低）：新增 `tools/nova-harm-probe.mjs`（Playwright，沿用 match-golden 的同步虛擬時鐘 RUN），對 shells、tempest、night 各 50 個種子，只量「NOVA 共鳴次數／場」改動前後的比值，確認 sim 移植的方向與幅度一致（±30% 內）。不用來算勝率（bot 不是校正玩家）。
- **對照目標**：任務指定 80／60／40／20%（easy／normal／hard／hell）；但 D2 與 balance §14 定的 easy／normal 目標是約 90–95%／約 75%（W4 校正後 94.5／77.7／40.6／20.5）。兩組目標的差異列入 Q-C9。
- **限制**：不給 NOVA 追趕機制；所有難度共用同一副鏡像牌堆；本包**不調** NOVA 參數，只量測與報告（Q-C6）。

### 7.4 預期影響
- link-quiet 曲（shells、tempest、echo、goal、neural、equator、abyssal、redline）：NOVA 共鳴次數上升，勝率下降（玩家勝率約 −2～−8 個百分點，視曲目；需 sim 確認）。
- 非 link-quiet 曲（night、full、overclock）：影響小。

## 8. 測試計畫

### 8.1 前半（每個提交）
- `node --test tests/*.test.mjs`。
- **`tests/browser/match-golden.mjs`：7 個 fixture 逐位元一致（含 `final.rival`、`extra.casts`、`events`），不得重擷。** RUN 讀 `rival.score／combo／energy／hits／lates`（`match-golden.mjs:53`、`99`）、`rival.pending.length = 0`（`93`）：經視圖照常運作；測試端加「`events` 只收 side 0」「casts 的 1 轉 'nova'」兩項過濾（與 fixture 相容）。
- `tests/browser/music-golden.mjs` 逐位元一致。
- `tests/browser/nova.mjs`：直接呼叫 `rivalDeal`、`rivalTick`、推假 pending、讀 `rival.*`（`7-92`）：保留同名包裝與 pending 形狀。
- `tests/browser/deal.mjs`：呼叫 `castOnRival`、`rivalDeal`，讀 `rival.tops`。
- `gaps.mjs`（包 `window.rivalDeal` 記錄，`gaps.mjs:9-10`）：`rivalDeal` 變成包裝後，引擎內部呼叫不經 `window.rivalDeal` → 改用 `aiDeal` 事件記錄（同 W6b 對 `deal` 的做法）。
- `linkhold.mjs`、`judge.mjs`、`feedback.mjs`、`smoke.mjs`、`redline.mjs`、`manifest.mjs`（結算讀 `rival.score`）。
- 新增 `tests/engine.test.mjs` 項目：
  - 兩個 side 的 Node smoke：sides[1] 會得分、會施法、會共鳴；同種子兩次 `snapshot()` 相同。
  - `cast(0,1,'STEAL')` 與 `cast(1,0,'STEAL')` 的能量算法各自正確；MIRROR 反射走 `cast(1,0)` → `cast(0,1, reflected)`。
  - NOVA 規則表（§3）逐項：無 Perfect 倍率、late 用排程時刻、陷阱不可吸收、不計 misses。
  - `pending` 倒序結算。

### 8.2 後半
- 共鳴評估提交：`node --test`；`engine.test.mjs` 新增「link-quiet 共鳴小節（無發牌）NOVA 仍會在拍點評估」「同一組頂牌只擲一次」。
- 重擷提交：`match-golden.mjs --capture` 全部 7 個，PR 附每個 fixture 的 final 差異（NOVA 分數、NOVA 共鳴次數、勝負）；**玩家側 `events` 與 trace 的玩家欄位應不變**（NOVA 共鳴不影響玩家狀態，除非影響 NOVA 能量 → 施法時機 → 玩家；若玩家欄位變了要在 PR 解釋）。
- sim：§7.3 的表；瀏覽器探針比值。
- 收尾跑一次 `full-flow.mjs`。

## 9. 建議提交順序
前半（每步都要 7 個 fixture＋music-golden 逐位元一致、遊戲可玩）：
1. **規則資料**：`BA.HUMAN_RULES`／`BA.NOVA_RULES`；`hit`／`mistake`／`miss` 改成 `(sideIdx, …)`，sides[0] 行為不變；`engine.test` 補規則表測試。
2. **sides[1] 狀態與 `rival` 視圖**：`resetRun` 建 sides[1]；`rival` 轉接；`takeNovaFake`、`castOnRival`、`stealFromPlayer`、`rivalOn` 改讀 sides[1]；`rivalDeal`／`rivalTick`／`rivalMaybeCast` 仍在 index、改寫視圖。
3. **`cast(from, to, id)`**：合併 `castOut`／`castOn`，刪 `hooks.castOnRival`／`stealFromPlayer`。
4. **控制器**：`rivalDeal`／`rivalTick`／`rivalMaybeCast` 搬進引擎（`onDeal`／`tick`／`onBar`），刪 `MATCH_HOOKS`；新事件 `aiAct`／`aiHarmony`／`castQueued`／`aiDeal`；index 改為事件渲染；保留同名包裝。
5. **測試遷移**：`gaps.mjs` 改用 `aiDeal` 事件；match-golden 加 side 過濾；`engine.test.mjs` 補兩個 side 的測試；handoff §5／§6。

後半：

6. **規則改動**：NOVA 連線期間每拍＋頂牌變動評估共鳴（§7.2）；`engine.test` 新測試。只有這個提交改規則。
7. **sim 移植**：`tools/sim-nova.mjs` 加 `--nova-harm-beat`（預設開），附關／開對照表；`tools/nova-harm-probe.mjs`（可選，Q-C10）。
8. **重擷**：7 個 match-golden fixture；commit message 附差異摘要。
9. **文件**：`docs/design/balance-v0.4.md` 新增一節（W6c 前後勝率對照，**不改 §14**）、handoff §3／§5／§6。

估計：前半 3–4 天、後半 1–1.5 天（含 sim 對照）。

## 10. 風險
1. **倒序結算與交錯順序**（§6.1、§6.3）最可能讓前半 fixture 對不上；deck-counter（MIRROR 反射、STEAL）與 deck-fake（雙向 FAKE）會先抓到。
2. **視圖的惰性 sides[1]**：選單、教學 1 沒有對手時，HUD 與 `updatePills`（`4344` 讀 `rival.cast`）不能報錯。
3. **教學 2 直接改 `rival.*`**（`6075-6130`）：視圖 setter 漏欄位會讓教學 2 的腳本失效；`full-flow.mjs` 會跑到。
4. **sim 與遊戲的差距**：sim 先 NOVA 再玩家（`tools/sim-nova.mjs:455-456`），與遊戲順序相反（w6-plan §0 #9），且用單一亂數流。後半的 sim 數字只能看趨勢；W6d 改用引擎後要再跑一次。
5. **後半影響玩家欄位**：NOVA 共鳴 +18 能量 → 更早施法 → 玩家被干擾，玩家側 trace 也會變。要在重擷說明裡分開「NOVA 直接效果」與「施法連鎖」。
6. **目標不一致**（Q-C9）：用錯目標會導致錯誤的校正方向。

## 11. 待裁決事項
| # | 問題 | 建議 |
| --- | --- | --- |
| Q-C1 | 控制器放 `match.js` 內，還是新檔 `src/engine/novaAi.js`？ | **新檔 `src/engine/novaAi.js`**（UMD，`BA.createNovaController`）。W6d 的 sim 玩家 AI、W9 的伺服器 AI 代打都會再加控制器，分檔比較清楚；`index.html` 多一個 `<script>`（在 `match.js` 之後）。 |
| Q-C2 | NOVA 的結算要（a）共用 `hit`／`mistake`／`miss` 並依 `rules` 分支，還是（b）另寫 `scoreAi`？ | **（a）共用並依 `rules` 分支**，這正是 W6c「規則差異集中到 rules」的目的；但 `input(1, …)` 收的是「已決定的動作」（`act` 與排程時刻），不重新判斷目標牌（NOVA 的 trap／wrong 是故意的失誤模型）。 |
| Q-C3 | 沒有對手時 sides[1] 是否存在？ | **一律建立，加 `on` 旗標**（`rival.on` 轉接到 `sides[1].on`）。少一堆 `sides[1] &&` 判斷，教學 2 中途開 NOVA（`6112`）也只是改旗標。引擎所有 NOVA 邏輯以 `sides[1].on` 為門。 |
| Q-C4 | LOCK 狀態形狀要不要統一（玩家 `lock:{id,until}` vs NOVA `lockTrack／lockUntil`）？ | **本包不統一**，`cast` 內依目標 side 寫對應形狀。W6e2（控制上限、免疫）要重寫控制效果，屆時統一。 |
| Q-C5 | NOVA 要不要新增 `harmonies`、`misses`、`traps`、`wrongs` 計數？ | **新增 `harmonies`**（後半量測要用，sim 也有 `V.harms`），其他不加。新增欄位不進黃金向量的 `final.rival`（前半保持 fixture 不變），後半重擷時再決定是否加入（建議加入 `harmonies`）。 |
| Q-C6 | 後半若勝率偏離目標超過 ±3，本包要不要校正 NOVA 參數？ | **不校正，只量測並交 PM**。依 Q9 規則包才由工程師校正；本項雖會改數值，但 W6e1／e2 還會再大改，現在校正會白做。若偏離極大（任一難度 > ±10），PM 可決定在本包把 `harmChance` 回調。 |
| Q-C7 | `cast` 事件的 from／to：改成數字（0／1）後，黃金向量的 `extra.casts` 會變。怎麼處理？ | **事件改成數字，測試端把 1 轉回 `'nova'`**，前半 fixture 不變；後半重擷時改成數字並在 PR 說明。 |
| Q-C8 | 共鳴定期評估：每拍都擲骰，還是同一組頂牌只擲一次？ | **同一組頂牌只擲一次**（拍點只是「多一個看見機會」，不是「多擲很多次」）。每拍都擲會讓共鳴次數隨連線長度暴增，遠超「修正不對稱」的意圖。 |
| Q-C9 | 勝率目標用哪一組：任務的 80／60／40／20%，還是 D2／§14 的約 90–95／75／40／20%？ | **以 D2／§14 為準**（製作人 W4 已裁決 easy、normal 放寬），報告同時列出與 80／60／40／20 的差距。若製作人要改回 80／60，屬推翻 D2，需另外裁決，且應在 W6e 校正時一起做。 |
| Q-C10 | 後半要不要做瀏覽器探針 `tools/nova-harm-probe.mjs`？ | **做**（約 0.5 天）。sim 的規則副本與遊戲有已知差異（順序、亂數流），探針用真引擎確認 NOVA 共鳴次數變化的方向與幅度，避免只靠 sim 下結論。W6d 之後可刪。 |
| Q-C11 | `nova.mjs`、`gaps.mjs`、`deal.mjs` 直接呼叫 `rivalDeal`／`rivalTick`／`castOnRival`：保留包裝還是改測試？ | **保留同名包裝到 W6d**（與 W6b 的 Q-B4 一致），本包只改 `gaps.mjs` 的記錄方式（不然量不到引擎內部的 NOVA 發牌）。 |

---
## PM 裁決（2026-10-21）
製作人裁決：
- **Q-C9**：勝率目標採 D2／balance §14（基準 94.5／77.7／40.6／20.5，目標文字依 D2）；報告另列與 80／60／40／20 的差距只供參考。
- Q-C1–Q-C8、Q-C10、Q-C11：全部照建議執行（控制器放 `src/engine/novaAi.js`；共用結算依 `rules` 分支；sides[1] 一律建立並用 `on` 旗標；LOCK 形狀不統一；NOVA 只加 `harmonies`；不校正 NOVA；cast 事件改數字、測試端轉換；同一組頂牌只擲一次；做瀏覽器探針；保留舊函式包裝到 W6d）。
