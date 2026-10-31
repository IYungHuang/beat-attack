# W18a 悍馬燻煙 施工計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `?scene=neon` 的場景事件改成「跑車或悍馬」隨機出場。悍馬不撞牌，而是用燒胎的煙燻住兩條軌 16 步：雙方都受影響，在煙裡拍中就能把那一軌的煙吹散。

**Architecture:**
- **規則（引擎）**：
  - `src/scene.js` 用種子一次決定每個場景小節的載具（`kinds`）與路線（`routes`），寫進回放 meta。
  - `schedule.js` 把 `kind`／`route` 帶進 `scenePreview`／`sceneSweep` 事件。
  - `match.js` 的 `sceneSweep` 遇到 `kind: 'smoke'` 時設定 `side.smoke`（用到才設），由拍中吹散與 CLEANSE 清除。
  - `novaAi.js`／`playerAi.js` 只把「在煙裡」併進既有的霧化布林判斷，不多呼叫亂數。
- **畫面**：
  - `src/sceneFx.js` 拆成「共用時間軸」與「載具演出」登錄表（`BA.sceneVehicles.car`／`.smoke`，之後無人機再加一筆）。
  - `src/sceneCar3d.js` 用同一個 WebGL renderer 切換兩個模型，並加上「煙雲」粒子池。
  - 煙雲與逐軌 CSS 模糊（`.track.smoked`）每一幀都從引擎狀態讀，不自己計時。
- **模型**：沿用跑車管線，加參數產出 `assets/models/car-warden.js`（`BA.carModels.WARDEN`）。

**Tech Stack:** UMD 引擎（node:test）、vendor three r186、Blender 5.2 背景執行（`/opt/homebrew/bin/blender`）、Playwright（`tests/browser/helpers.mjs`）。

**Spec:** `docs/design/w18a-hummer-smoke-design.md`（H1～H5、§3.1～3.6、§4、裁決 Q-H1／H2／H7／H8）。

**環境：**
- shell 是 zsh，參數用陣列傳。
- 暫存檔一律放 `/private/tmp/claude-501/-Users-appgongyong-beat-attack/8b714c4b-e11f-49e9-8ed9-e14bacb80acc/scratchpad/`（下文簡寫 `$SP`，指令裡請寫完整路徑）。
- heredoc 一律用 `<<'EOF'`。

## Global Constraints

- 載具在開局由種子一次決定，用 `eventRng`，亂數鍵 `'scene-kind'`。機率：跑車 50%、悍馬 50%【推測，之後依試玩調】。
- 載具種類做成清單：`BA.SCENE_KINDS = ['car', 'smoke']`。
- 悍馬路線（A 橫向煙牆／B 定點燒胎）由種子決定，亂數鍵 `'scene-route'`。路線**只影響畫面**。
- 回放 meta 的 `sceneFx` 新增 `kinds: ['car' | 'smoke', …]`（和 `bars` 一一對應）與 `routes`。**舊回放沒有這兩個欄位時，全部當跑車**，逐位元重播不變。
- 新增 `BA.sceneKinds(chart, seed)`、`BA.sceneRoute(seed, bar)`，**不改 `sceneBars` 的回傳值**。
- 煙持續 16 步（1 小節）【推測，比照霧化卡預設】。
- 狀態欄位 `side.smoke = { ids: [...], until }`，**用到才設**。
- 影響雙方，範圍是目標的那兩條軌（`sceneLanes`）。時停中的一方不被燻；沒開的 NOVA 不受影響。
- 悍馬小節**不撞牌**。
- NOVA：目標牌在煙裡那一軌時，命中率 × `FOG.novaHit`（0.70）。仍有任一軌在煙裡時，共鳴機率 × `FOG.novaHarm`（0.7）。
- NOVA 陷阱率：煙裡的軌比照霧化（`fog ? 0.5 : 0.18`）。
- 模擬玩家（`playerAi`）：
  - 煙裡的軌命中 × `FOG_MULT`（0.75）、陷阱 × 1.5。
  - 有煙時可以施放 CLEANSE；TIMESTOP 不因煙觸發。
- 和 FOG 並存、分別到期。同一軌同時有霧和煙時，NOVA 命中率與陷阱率只算一次，不連乘。NOISE／REVERSE 的乘數照乘。
- 吹散（Q-H2）：
  - 算：判定為 perfect、good、late；鬼牌、共鳴牌、能力牌命中。
  - 不算：拍錯、拍到陷阱、按共鳴鍵（不分軌）。
  - 只清自己那一方的那一軌。NOVA 也適用。
- CLEANSE **會**清掉自己的煙，清掉時 `cleansed.cleared` 多列 `'SMOKE'`。只有煙時施放 CLEANSE，照現行規則給 16 步控制免疫。CLEANSE 只在 `side.smoke` 存在時才刪除它。
- 寵物 LUME **不清**煙（Q-H1）。
- 煙**不算**被控制：不進 `controlledAt`，不經過 `applyControl`、`castQ`、`resist`，不設 `immuneUntil`，不套天賦，沒有等級。
- NOVA 亂數流不變：煙的係數只併進既有的 `r() <` 門檻。NOVA 在**落牌決策時**判斷牌是否在煙裡。
- 參數放在 `SCENE_CFG`，原型期不改 `cfgHash`。
- `node tests/browser/match-golden.mjs` 的 11 個 fixture 必須逐位元不變。
- 模型：
  - 車長比跑車大約 10～15%【推測】，**不套用 C5**。
  - 預算比照跑車：三角面 15,000～25,000、貼圖 1024² JPEG、`assets/models/car-warden.js` ≤ 1,000,000 bytes。
  - 按需載入，比照跑車。
- 授權標註文字（完整照抄）：
  `悍馬模型「Shadow Warden」— 作者：gavin，以 Meshy AI 生成；授權 CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）；本遊戲已減面、縮小貼圖並重新置中。`
- 不改跑車的規則與動作；不改霧化卡本身的規則與數值；不做無人機（只預留結構）；不做輪子轉動。
- 原型期限制：場景只在單人對 NOVA 時開啟，伺服器不跑場景。
- 沿用跑車計畫的約束：
  - 3D 特效亂數用自帶 xorshift；
  - 時間一律用 `tau`，`dt` 夾到 ≤ 0.1；
  - renderer pixelRatio 上限：桌面 1.5、行動 1.0。

## Review Focus

1. **畫面和規則不同步**：吹散、CLEANSE、到期之後，那一軌的 3D 煙雲或 CSS 模糊還留著，或者規則還在、畫面先沒了。玩家會以為「還在煙裡」或「煙散了」。→ Task 6 測試 `scene-hummer: 吹散／淨化／到期後模糊與煙雲同步消失`。
2. **煙還在時版面改變**（REVERSE、3↔4 軌、SWAP）：模糊和煙雲要跟著軌道 id 走，不能留在舊位置。→ Task 6 測試 `scene-hummer: 燻煙中 REVERSE 後煙雲跟著軌道`。
3. **燻煙中重開一局或回主選單**：選單畫面不會執行 `stageFrame`，`.track.smoked` 會殘留。`sceneReset()` 要同時清掉 class 和煙雲。→ Task 6 測試 `scene-hummer: sceneReset 後沒有 .smoked、煙雲為 0`。
4. **悍馬模型載入失敗或沒有 WebGL**：要改畫 2D 悍馬加 2D 煙，模糊照常，不能拋錯，也不能拿跑車模型代替。→ Task 6 測試 `scene-hummer: car-warden.js 載入失敗 → 2D 悍馬` 與 `無 WebGL → 2D 悍馬與 2D 煙`。
5. **暫停或分頁切到背景再回來**：煙雲要停住，回來時不能瞬移或爆出大量粒子，透明度要和剩餘步數一致。→ Task 5 單元測試 `clouds：dt = 0 不動、上限 40`；Task 6 測試 `scene-hummer: 凍結時鐘 30 幀煙雲不變`。

---

### Task 1: 載具種類與路線、事件帶 kind／route、回放 meta、sim 選項、開局 meta

**Files:**
- Modify: `src/scene.js`
  - L9-16 `SCENE_CFG`：加 `kindWeights`、`smokeSteps`、`routes`
  - L59 之後：新函式
- Modify: `src/engine/schedule.js` L19-24：事件加 `kind`、`route`
- Modify: `src/engine/match.js`
  - L1055：`scenePreview` 轉發 `kind`、`route`
  - L1015：跑車的 `sceneGo` 加 `kind: 'car'`
- Modify: `tools/sim-nova.mjs`
  - L24：用法註解
  - L71：新旗標 `--scene-kind`
  - L172：改用 `BA.sceneFxMeta`
- Modify: `index.html`
  - L7905-7907：改用 `BA.sceneFxMeta(def, dealSeed, sceneForce())`
  - 在 `sceneWanted`（L8029）旁新增 `sceneForce()`
- Test: `tests/scene-fx.test.mjs`（加測試；`build()` 加 `sceneFx` 參數）

**Interfaces:**
- Produces（`src/scene.js`，Node 與瀏覽器都可用）：
  - `BA.SCENE_KINDS = ['car', 'smoke']`
  - `BA.SCENE_CFG.kindWeights = { car: 0.5, smoke: 0.5 }`【推測】
  - `BA.SCENE_CFG.smokeSteps = 16`【推測】
  - `BA.SCENE_CFG.routes = ['A', 'B']`
  - `BA.sceneKinds(chart, seed) → string[]`
    - 長度等於 `BA.sceneBars(chart, seed)`。
    - 第 i 個：取 `u = BA.eventRng(seed, 'scene-kind', bars[i], 0)()`，依 `SCENE_KINDS` 的順序累加 `kindWeights`，取第一個累加值大於 u 的種類。
  - `BA.sceneRoute(seed, bar) → 'A' | 'B'`：`BA.eventRng(seed, 'scene-route', bar, 0)() < 0.5 ? 'A' : 'B'`
  - `BA.sceneFxMeta(chart, seed, force) → { scene: 'neon', bars, kinds, routes, seed }`
    - `force` 可省略，形狀為 `{ kind?: 'car'|'smoke', route?: 'A'|'B' }`。有 `force.kind` 時，`kinds` 全部是它。
    - `routes[i] = kinds[i] === 'smoke' ? (force.route || BA.sceneRoute(seed, bars[i])) : null`
  - `BA.sceneEventAt(SF, bar) → { kind, route }`
    - `i = SF.bars.indexOf(bar)`；`kind = (SF.kinds && SF.kinds[i]) || 'car'`；`route = (SF.routes && SF.routes[i]) || null`。
    - **舊 meta 預設全部是跑車，就由這個函式處理**；`replay.js` 不改。
- Produces（排程事件）：
  - `{ t, type: 'sceneSweep', bar, tracks, kind, route }`
  - `{ t, type: 'scenePreview', bar, tracks, kind, route }`
- Produces（引擎事件）：
  - `{ type: 'scenePreview', side: -1, bar, tracks, kind: e.kind || 'car', route: e.route || null }`
  - 跑車的 `sceneGo` 加 `kind: 'car'`，其餘不變。
  - 沒帶 `kind` 的事件一律當跑車，包括 `scene-car.mjs` 直接注入的事件。
- Produces（sim）：`--scene-kind mix|car|smoke`
  - 帶值旗標，預設 `mix`。不要做成布林旗標，否則 `CHART_ID` 解析會把下一個參數吃掉。
  - `mix` → `BA.sceneFxMeta(CHART, seed)`；其他值 → `BA.sceneFxMeta(CHART, seed, { kind })`。
- Produces（index）：`sceneForce() → { kind, route } | null`
  - 讀網址的 `sceneKind=(car|smoke)`、`sceneRoute=(A|B)`；兩者都沒有時回 `null`。
  - 給測試和製作人截圖用。

- [ ] **Step 1：寫失敗的測試**（`tests/scene-fx.test.mjs`）

```js
test('sceneKinds／sceneRoute：同種子同結果、與 sceneBars 一一對應、只有 car／smoke；路線只有 A／B', () => {
  for (const c of SONGS) for (const seed of [1, 7, 4242, 99999]) {
    const bars = BA.sceneBars(c, seed), kinds = BA.sceneKinds(c, seed);
    assert.equal(kinds.length, bars.length);
    assert.deepEqual(kinds, BA.sceneKinds(c, seed));
    kinds.forEach((k) => assert.ok(BA.SCENE_KINDS.includes(k)));
    bars.forEach((b) => assert.ok(['A', 'B'].includes(BA.sceneRoute(seed, b))));
  }
  assert.deepEqual(BA.SCENE_KINDS, ['car', 'smoke']);
  assert.equal(BA.SCENE_CFG.smokeSteps, 16);
});
test('sceneKinds：悍馬比例大約一半（全部曲目 × 200 種子：0.4～0.6）', () => {
  let n = 0, s = 0;
  for (const c of SONGS) for (let seed = 1; seed <= 200; seed++) BA.sceneKinds(c, seed).forEach((k) => { n++; if (k === 'smoke') s++; });
  assert.ok(s / n > 0.4 && s / n < 0.6, `smoke 比例 ${(s / n).toFixed(3)}`);
});
test('sceneFxMeta：force 全悍馬／全跑車；routes 只在 smoke 有值；bars 與 sceneBars 相同', () => {
  const c = BA.charts.full;
  const a = BA.sceneFxMeta(c, 5, { kind: 'smoke', route: 'B' });
  assert.deepEqual(a.bars, BA.sceneBars(c, 5));
  assert.ok(a.kinds.every((k) => k === 'smoke') && a.routes.every((r) => r === 'B'));
  const b = BA.sceneFxMeta(c, 5, { kind: 'car' });
  assert.ok(b.kinds.every((k) => k === 'car') && b.routes.every((r) => r === null));
  assert.deepEqual(Object.keys(BA.sceneFxMeta(c, 5)).sort(), ['bars', 'kinds', 'routes', 'scene', 'seed']);
});
test('舊 meta（只有 scene／bars／seed）：每個場景事件都是 car、route null', () => {
  const { events } = drive(4242, BA.charts.full, { scene: true });   // build() 在 scene=true 時仍建立舊形狀 { scene, bars, seed }
  const ev = events.filter((e) => e.type === 'scenePreview' || e.type === 'sceneGo');
  assert.ok(ev.length >= 6);
  ev.forEach((e) => { assert.equal(e.kind, 'car'); assert.equal(e.route || null, null); });
});
test('新 meta：事件的 kind／route 與 meta 對應', () => {
  const sf = BA.sceneFxMeta(BA.charts.full, 4242, { kind: 'smoke', route: 'A' });
  const { events } = drive(4242, BA.charts.full, { sceneFx: sf });  // build() 新參數：直接指定 sceneFx
  events.filter((e) => e.type === 'scenePreview').forEach((e) => { assert.equal(e.kind, 'smoke'); assert.equal(e.route, 'A'); });
});
test('回放：舊 meta 沒有 kinds 時 scenePreview 全是 car；有 kinds 時重播兩次相同', () => {
  // 沿用既有「回放：meta 有 sceneFx…」測試的 rep；sf 用舊形狀 vs BA.sceneFxMeta(full, 5, { kind: 'smoke' })
  // 斷言：舊形狀 replaySolo 的 scenePreview 全部 kind === 'car'；新形狀兩次 replaySolo 的 sig 相同、scenePreview 全部 kind === 'smoke'
});
```

既有的 `{ scene: 'neon', bars, seed }` 測試不要改形狀，包括「沒開場景」「同種子跑兩次」「預告先於撞牌」「撞牌」系列。它們就是「舊 meta 全部當跑車」的證明，請在檔頭註解寫明。

- [ ] **Step 2：執行，確認失敗**

Run: `node --experimental-websocket --test tests/scene-fx.test.mjs`
Expected: FAIL（`BA.sceneKinds is not a function`）

- [ ] **Step 3：實作**

照 Interfaces 修改，另外注意：
- `schedule.js` L20 與 L23：先取 `var ke = BA.sceneEventAt(SF, bar)`（預告用 `bar + 1`），再把 `kind: ke.kind, route: ke.route` 放進事件。
- index：`sceneForce` 只在 `sceneWanted()` 時有意義。回放分支（`opts.replay.sceneFx`）不經過 `sceneFxMeta`，原樣使用。
- `sim-nova.mjs` 的輸出標頭行加上 `scene=neon(kind=<值>)`。

- [ ] **Step 4：執行，確認通過**

```bash
node --experimental-websocket --test tests/scene-fx.test.mjs
npm test
node tests/browser/match-golden.mjs
```
Expected: 全部 PASS；match-golden 的 11 個 fixture 逐位元相同。

- [ ] **Step 5：Commit**

```bash
git add src/scene.js src/engine/schedule.js src/engine/match.js tools/sim-nova.mjs index.html tests/scene-fx.test.mjs
git commit -m "$(cat <<'EOF'
feat(w18a): 場景載具種類與悍馬路線由種子決定，事件與回放 meta 帶 kind／route

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: 引擎燻煙狀態、拍中吹散、CLEANSE

**Files:**
- Modify: `src/engine/match.js`
  - L71-76 附近：新增頂層 helper
  - L1001-1017 `sceneSweep`：開頭加分支 `if (e.kind === 'smoke') { sceneSmoke(e); return; }`
  - L531 `slap()`：在 `slapResult` 之後加吹散
  - L454-464 `aiInput` 的 slap 分支：late 提早 return 之前、hit／joker 結算之後都加吹散
  - L595：CLEANSE 的「沒東西可清」判斷
  - L628-638：CLEANSE 清煙
- Test: `tests/scene-fx.test.mjs`
  - `build()` 加 `side` 初始參數（LUME 測試用）
  - `rig().sweep(bar, tracks, extra)` 多帶第三個參數

**Interfaces:**
- Produces（頂層純函式，`novaAi`／`playerAi`／`index.html` 共用）：
  - `BA.sceneSmokeAt(S, id, st) → bool`：`!!S.smoke && st < S.smoke.until && S.smoke.ids.indexOf(id) >= 0`
  - `BA.sceneSmokeLive(S, st) → bool`：`!!S.smoke && st < S.smoke.until && S.smoke.ids.length > 0`
- Produces（狀態）：`side.smoke = { ids: [...e.tracks], until: e.bar * 16 + BA.SCENE_CFG.smokeSteps }`
  - 只在被燻時設定。
  - 吹散時從 `ids` 移除那一軌；`ids` 空了就 `delete side.smoke`。
- Produces（事件）：
  - `{ type: 'sceneGo', side: -1, bar, tracks, kind: 'smoke', route, swept: {}, smoked: { [si]: ids } }`
    - `swept` 一定是空物件，因為畫面端會讀 `e.swept[0]`。
    - 不發 `sceneSweep`。
  - `{ type: 'smokeBlow', side, track }`：人類在 `slapResult` 之後發；NOVA 在 `aiAct` 之後發。
  - `{ type: 'cleansed', side, cleared: [..., 'SMOKE'] }`：`'SMOKE'` 排在最後，只在 `st < until` 時列入。
- 條件（照抄 Global Constraints）：
  - `sceneSmoke` 跳過的對象比照跑車：`(S.kind === 'ai' && !S.on) || st < S.stopUntil`。
  - 吹散只在這兩種情況觸發：人類 `res === 'hit' || res === 'late'`；NOVA 的 `q.act` 為 `hit`／`joker`（含 late 分支）。
  - **不要**掛在 `hit()`／`aiScore()`：這兩個函式共鳴時也會跑，而 Q-H2 排除共鳴。
- `controlledAt` **不改**。它同時給 `blockedAt`、`suppressMult`、`petReact`、HUD 的 `ctl` 使用。
- L595 改成：`if (id === 'CLEANSE' && !controlledAt(side, curStep()) && !BA.sceneSmokeLive(side, curStep()))`。

- [ ] **Step 1：寫失敗的測試**（`tests/scene-fx.test.mjs`）

```js
test('燻煙：雙方被燻兩軌 16 步；不撞牌、不動分數連擊；sceneGo 帶 smoked、swept 為空、沒有 sceneSweep', () => {
  const { m, card, sweep, events } = rig();
  const P = m.sides[0], N = m.sides[1];
  m.place(0, 'A', null, card(0)); m.place(1, 'A', null, card(0));
  sweep(1, ['A', 'S'], { kind: 'smoke', route: 'A' });
  assert.deepEqual(P.smoke, { ids: ['A', 'S'], until: 32 }); assert.deepEqual(N.smoke, { ids: ['A', 'S'], until: 32 });
  assert.ok(P.tops.A && N.tops.A, '不撞牌');
  const go = events.find((e) => e.type === 'sceneGo');
  assert.deepEqual([go.kind, go.route, go.swept, go.smoked], ['smoke', 'A', {}, { 0: ['A', 'S'], 1: ['A', 'S'] }]);
  assert.equal(events.filter((e) => e.type === 'sceneSweep').length, 0);
  assert.equal(BA.sceneSmokeAt(P, 'A', 31), true); assert.equal(BA.sceneSmokeAt(P, 'A', 32), false); assert.equal(BA.sceneSmokeAt(P, 'D', 20), false);
});
test('燻煙：時停中的一方、沒開的 NOVA 不被燻，也不設 smoke 欄位', () => {
  const t = rig({ nova: false }); t.m.sides[0].stopUntil = 99999;
  t.sweep(1, ['A'], { kind: 'smoke' });
  assert.equal('smoke' in t.m.sides[0], false); assert.equal('smoke' in t.m.sides[1], false);
});
test('燻煙不算控制：不給免疫；NOVA 對玩家的 FOG 照常命中（不被擋、不退能量）', () => {
  const { m, sweep, events } = rig();
  sweep(1, ['A', 'S'], { kind: 'smoke' });
  assert.equal(m.sides[0].immuneUntil, 0);
  m.cast(1, 0, 'FOG', 0);
  assert.equal(events.filter((e) => e.type === 'cast').pop().result, 'hit');
});
test('吹散（Q-H2）：perfect／good／late、缺口鬼牌、能力牌命中會清該軌；拍錯、陷阱、共鳴鍵、鎖住的軌不會；只清自己那一方', () => {
  // 每種情況各建一個 rig：P.smoke = N.smoke = { ids: ['A','S'], until: 99999 }；在 A 軌擺牌（t0 = 0），於 T 秒 input slap A
  // 目標牌用測試內的 aim(m, 'A') 找出 m.cardIsTarget(c, prev) 為真的 num／color 組合
  // perfect：T=0.5；good：T=1.5；late：T=2.5（judge 960／1920 ms）→ P.smoke.ids 變 ['S']、N.smoke 不變、事件有 { type:'smokeBlow', side:0, track:'A' }
  // 能力牌（fx 'ABL'）、缺口鬼牌（jokerNeeded 為真）→ 同上
  // 非目標牌（拍錯）、trap、按共鳴（input {type:'harmony'}）、P.lock = { id:'A', until:99999 } → P.smoke 不變、沒有 smokeBlow
  // 兩軌都吹散 → 'smoke' in P === false
});
test('吹散：NOVA 在煙裡拍中（含 late）會清 NOVA 那一軌；誤拍、陷阱不會', () => {
  // N.smoke = { ids:['A'], until: 99999 }；N.tops.A = c；
  // m.input(1, { type:'slap', p:{ id:'A', card:c, act:'hit', t:0.5, t0:0 } }, 0.5) → 'smoke' in N === false、事件 smokeBlow side 1
  // act:'hit' 但 t:2.5（late）→ 同樣清掉
  // act:'trap'／'wrong' → N.smoke 不變
});
test('CLEANSE（Q-H7）：只有煙時可放；清煙、cleared === [\'SMOKE\']、給 16 步免疫；FOG＋煙 → [\'FOG\', \'SMOKE\']', () => {
  // loadout ['CLEANSE']、energy 100、P.smoke = { ids:['A','S'], until: 99999 }
  // input ability i:0 → cleansed.cleared 為 ['SMOKE']、'smoke' in P === false、P.immuneUntil === curStep + 16
  // 另一局：再加 P.fogUntil = 99999 → cleared 為 ['FOG','SMOKE']
});
test('CLEANSE：煙已到期（st ≥ until）、沒有其他控制 → reason nothing、不扣能量、不給免疫', () => {
  // P.smoke = { ids:['A'], until: 0 }；energy 100 → ability 事件 ok:false reason:'nothing'、energy 仍 100、immuneUntil 0
});
test('LUME 不清煙（Q-H1）：NOVA 放 FOG 時流明清 FOG，煙不動', () => {
  // build 帶 side: { pet:'LUME' }；P.smoke = { ids:['A'], until: 99999 }；m.cast(1, 0, 'FOG', 0)
  // → petAct.cleared === 'FOG'、P.smoke 深等於原物件
});
```

- [ ] **Step 2：執行，確認失敗**

Run: `node --experimental-websocket --test tests/scene-fx.test.mjs`
Expected: FAIL（`P.smoke` undefined）

- [ ] **Step 3：實作**

照 Interfaces 修改，另外注意：
- `sceneSmoke(e)` 的走訪順序比照 `sceneSweep`（`sides` 由小到大）。
- 吹散的 helper 寫成 `blowSmoke(si, id)`，人類與 NOVA 共用：
  - 該方沒有 `smoke`，或那一軌不在 `ids` 裡 → 什麼都不做。
  - 已經到期（`st ≥ until`）→ 也不做，不發事件。
- CLEANSE 在 L635 那一行之後補上：`if (side.smoke) { if (BA.sceneSmokeLive(side, st)) cl.push('SMOKE'); delete side.smoke; }`。

- [ ] **Step 4：執行，確認通過（含 golden）**

```bash
node --experimental-websocket --test tests/scene-fx.test.mjs
npm test
node tests/browser/match-golden.mjs
```
Expected: 全部 PASS；match-golden 的 11 個 fixture 逐位元相同，特別要看 `deck-cleanse`、`deck-pet`。

- [ ] **Step 5：Commit**

```bash
git add src/engine/match.js tests/scene-fx.test.mjs
git commit -m "$(cat <<'EOF'
feat(w18a): 引擎燻煙狀態（雙方兩軌 16 步）、拍中吹散、CLEANSE 清煙

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: NOVA 與模擬玩家在煙裡的命中、陷阱、共鳴

**Files:**
- Modify: `src/engine/novaAi.js`
  - L30 附近新增 `var smk = BA.sceneSmokeAt(S, id, st)`
  - 修改 L39（hit）、L40（trap）、L47（joker）、L58（`harmRoll` 的 fog 參數）、L85（`onBeat` 的 fog 參數）
- Modify: `src/engine/playerAi.js`
  - L48 新增 `smk`
  - 修改 L61（joker）、L70（target）、L74（trap × 1.5）、L126（smart CLEANSE）
  - L130 的 TIMESTOP **不改**
- Test: `tests/scene-smoke-ai.test.mjs`（新檔）

**Interfaces:**
- Consumes：Task 2 的 `BA.sceneSmokeAt`、`BA.sceneSmokeLive`
- **改法限定（為了 golden 逐位元相同）**：
  - 每個既有運算式只把布林 `fog` 換成 `(fog || smk)`。
  - 不要重構成預先算好的乘數。浮點乘法不滿足結合律，就算 `smk` 為 false，換了乘法順序也會改到 golden。
  - 煙沿用 `FG.novaHit`、`FG.novaHarm`、`0.5`／`0.18`、`FOG_MULT`、`× 1.5`，所以「霧和煙只算一次、不連乘」自然成立。**不新增煙專用係數**。
- 共鳴參數：
  - `onDeal` L58 改成 `fog || BA.sceneSmokeLive(S, st)`。
  - `onBeat` L85 改成 `st < S.fogUntil || BA.sceneSmokeLive(S, st)`。
  - 這就是 Global Constraints 的「仍有任一軌在煙裡」。
- playerAi 的 smart CLEANSE：在既有條件後面加 `|| BA.sceneSmokeLive(S, st)`。
- 不新增任何 `r()`／`R()` 呼叫。

- [ ] **Step 1：寫失敗的測試** `tests/scene-smoke-ai.test.mjs`

```js
// 用 stub 的 m／x 建 createNovaController；erng 回傳常數 r 並計數呼叫次數
function novaDeal({ r, smoke, fog = false, card = C(), target = true, lane = 'A' }) {
  let calls = 0; const evs = [];
  const S = { on: true, ai: { skill: 0.78, harmChance: 0.5, delayMin: 0.25, delayMax: 0.65 }, tops: {}, prevs: {}, pending: [], fogUntil: fog ? 999 : 0, doubleBar: {}, linkUntil: 0 };
  if (smoke) S.smoke = { ids: smoke, until: 999 };
  const x = { erng: () => () => { calls++; return r; }, cardFor: () => card, curStep: () => 10, isLinked: () => false, now: () => 0,
    cardIsTarget: () => target, activeIds: () => ['A', 'S', 'D'], harmonyInfo: () => null, jokerNeeded: () => false, cfg: BA.CONFIG,
    emit: (e) => evs.push(e), trackCode: { A: 1, S: 2, D: 3, F: 4 }, recordTops() {}, mode: () => 'song', stepSec: () => 0.125 };
  BA.createNovaController({ sides: [{}, S], input() {} }, x).onDeal(lane, 10, 0);
  return { act: S.pending[0] && S.pending[0].act, calls, evs };
}
test('NOVA：煙裡的軌命中 × 0.70（r=0.6：沒煙 hit、有煙不出手）；別的軌不受影響', () => {
  assert.equal(novaDeal({ r: 0.6 }).act, 'hit');
  assert.equal(novaDeal({ r: 0.6, smoke: ['A'] }).act, undefined);
  assert.equal(novaDeal({ r: 0.6, smoke: ['S'] }).act, 'hit');
});
test('NOVA：霧＋煙不連乘（r=0.45：只有煙 hit、霧＋煙 hit；連乘 0.382 會 miss）', () => {
  assert.equal(novaDeal({ r: 0.45, smoke: ['A'] }).act, 'hit');
  assert.equal(novaDeal({ r: 0.45, smoke: ['A'], fog: true }).act, 'hit');
});
test('NOVA：煙裡陷阱率 0.5（r=0.3：有煙 trap、沒煙 0.18 不拍）', () => {
  const trap = C({ trap: true });
  assert.equal(novaDeal({ r: 0.3, card: trap, target: false, smoke: ['A'] }).act, 'trap');
  assert.equal(novaDeal({ r: 0.3, card: trap, target: false }).act, undefined);
});
test('NOVA：不多呼叫亂數（同結果時有煙／沒煙的 r() 次數相同）', () => {
  assert.equal(novaDeal({ r: 0.45 }).calls, novaDeal({ r: 0.45, smoke: ['A'] }).calls);
  assert.equal(novaDeal({ r: 0.9 }).calls, novaDeal({ r: 0.9, smoke: ['A'] }).calls);
});
test('NOVA 共鳴：任一軌在煙裡 × 0.7（rh=0.4：沒煙 ok、有煙 0.35 不 ok）；onDeal 與 onBeat 兩條路都一樣', () => {
  // isLinked → true、harmonyInfo → { kind:'sum' }、target=false（只看共鳴）；onBeat 用 c.onBeat(0, 4)
  // 斷言 aiHarmRoll 事件的 ok：沒煙 true、smoke:['S'] false（兩條路各一次）
});
test('playerAi：煙裡命中 × 0.75（p=0.9、R=0.7：沒煙拍、有煙不拍）；陷阱 × 1.5（p=0.7、R=0.25：有煙拍、沒煙不拍）', () => {
  // stub m：sides、world.tracks（A～D active）、on(fn) 收 handler、curStep → 10、isTarget、harmonyInfo → null、input 收集
  // handler({ type:'deal', side:0, track:'A', card, at:0 }); pl.run(10) → 看 input 有沒有 slap A
});
test('playerAi smart：只有煙時會放 CLEANSE；TIMESTOP 不因煙觸發', () => {
  // loadout ['CLEANSE','TIMESTOP']、energy 100、S.smoke 有效 → bar 事件後 run → input { type:'ability', i:0 }，沒有 i:1
});
```

- [ ] **Step 2：執行，確認失敗**

Run: `node --experimental-websocket --test tests/scene-smoke-ai.test.mjs`
Expected: FAIL（有煙時仍是 `'hit'`）

- [ ] **Step 3：先擷取改動前的 sim 基準**（沒開場景；玩家模型走 playerAi）

```bash
node tools/sim-nova.mjs full --human --runs 300 --seed 7 > $SP/sim-before.txt
node tools/sim-nova.mjs night --human --player-cards smart --loadout CLEANSE,FOG,ABSORB --runs 300 --seed 7 > $SP/sim-before-cleanse.txt
```

- [ ] **Step 4：實作**

照 Interfaces 修改：只換布林，不動乘法順序。

- [ ] **Step 5：執行，確認通過；golden 與 sim 逐字不變**

```bash
node --experimental-websocket --test tests/scene-smoke-ai.test.mjs
npm test
node tests/browser/match-golden.mjs
node tools/sim-nova.mjs full --human --runs 300 --seed 7 > $SP/sim-after.txt && diff $SP/sim-before.txt $SP/sim-after.txt
node tools/sim-nova.mjs night --human --player-cards smart --loadout CLEANSE,FOG,ABSORB --runs 300 --seed 7 > $SP/sim-after-cleanse.txt && diff $SP/sim-before-cleanse.txt $SP/sim-after-cleanse.txt
```
Expected: 全部 PASS；兩個 `diff` 沒有輸出；match-golden 逐位元相同。

- [ ] **Step 6：Commit**

```bash
git add src/engine/novaAi.js src/engine/playerAi.js tests/scene-smoke-ai.test.mjs
git commit -m "$(cat <<'EOF'
feat(w18a): NOVA 與模擬玩家在煙裡比照霧化（不連乘、不多擲亂數），smart 玩家用淨化清煙

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 4: 悍馬模型資產（Shadow Warden）與授權標註

**Files:**
- Modify: `tools/car-model.py`：新參數 `--front -x|+x|-y|+y`（預設 `-x`，維持跑車現行行為），`conv()` 依參數旋轉
- Modify: `tools/build-car-model.mjs`：
  - 新參數 `--name`（預設 `PREDATOR`）、`--out`（預設 `assets/models/car-predator.js`）、`--title`（預設 `跑車「Midnight Predator」`）
  - 檔頭註解與 `BA.carModels[<name>]` 跟著參數走
- Create: `assets/models/car-warden.js`（產物，要提交）
- Modify: `assets/models/README.md`：新增「悍馬（W18a）：car-warden.js」一節，格式比照跑車那一節
- Modify: `README.md`「素材授權」一節（L175 之後）
- Modify: `index.html` L3644 `#creditsPanel`：加一段 `<p>`（悍馬標註）
- Modify: `tests/browser/scene-car.mjs` 的 `runCredits`：多查 `'Shadow Warden'`
- Test: `tests/car-model.test.mjs`

**Interfaces:**
- Produces：`BA.carModels.WARDEN = { verts, tris, size: [L, H, W], pos, nrm, uv, idx, tex }`
  - 格式、量化、座標系和 `PREDATOR` 完全相同：Y 向上、車頭朝 +X、車寬沿 Z，車長 1，底部 y = 0，XZ 置中。
- 不重建 `car-predator.js`：這個 Task 結束時，`git diff --stat assets/models/car-predator.js` 必須為空。

- [ ] **Step 1：寫失敗的測試**（`tests/car-model.test.mjs`）

```js
test('car-warden：預算與座標系', () => {
  require('../assets/models/car-warden.js');
  const M = globalThis.BA.carModels.WARDEN;
  const bytes = fs.statSync(path.join(root, 'assets/models/car-warden.js')).size;
  assert.ok(bytes <= 1_000_000, `檔案 ${bytes} bytes`);
  assert.ok(M.tris >= 15000 && M.tris <= 25000, `三角面 ${M.tris}`);
  assert.ok(M.verts < 65536);
  assert.ok(Math.abs(M.size[0] - 1) < 0.01, '車長正規化為 1');
  assert.ok(M.size[1] > 0.25 && M.size[1] < 0.6, `車高比 ${M.size[1]}`);   // 首次建置後收緊到「實測 ± 0.05」並寫進註解
  assert.ok(M.size[2] > 0.3 && M.size[2] < 0.7, `車寬比 ${M.size[2]}`);
  // 底部貼 y=0、tex 為 JPEG、idx 長度 = tris*3：同 car-predator 測試
});
test('兩個模型同時載入互不覆蓋', () => {
  require('../assets/models/car-predator.js'); require('../assets/models/car-warden.js');
  assert.ok(globalThis.BA.carModels.PREDATOR && globalThis.BA.carModels.WARDEN);
});
```

- [ ] **Step 2：執行，確認失敗**

Run: `node --experimental-websocket --test tests/car-model.test.mjs`
Expected: FAIL（找不到 `assets/models/car-warden.js`）

- [ ] **Step 3：參數化兩支工具**

照 Files 修改。不帶新參數時，兩支工具的行為與輸出路徑必須和現在相同。

- [ ] **Step 4：建置資產**

```bash
/opt/homebrew/bin/blender -b --factory-startup -P tools/car-model.py -- "$HOME/Downloads/Meshy_AI_Shadow_Warden_20261030_texture_obj/Meshy_AI_Shadow_Warden_20261030_texture.obj" $SP/warden --front -x
```

打開 `$SP/warden/prev_plusX.png`，確認看到的是**車頭**。不是的話，看 `prev_top.png` 判斷原檔車頭朝哪一軸，改 `--front` 重跑。

OBJ 有 37.7 MB，Blender 匯入可能要 1～2 分鐘；Bash 的 timeout 設 600000。

```bash
node tools/build-car-model.mjs $SP/warden/car.json $SP/warden/car.jpg --name WARDEN --out assets/models/car-warden.js --title '悍馬「Shadow Warden」'
```

記下輸出的面數、頂點數、bytes、size，用來收緊 Step 1 的車高比與車寬比範圍。

- [ ] **Step 5：執行測試，確認通過**

Run: `node --experimental-websocket --test tests/car-model.test.mjs`
Expected: PASS

- [ ] **Step 6：文件與授權 UI**

- `assets/models/README.md`：寫入來源路徑、授權標註全文（Global Constraints）、原始面數 → 減面後面數、所用的 `--front`、重建指令（Step 4）。
- `README.md`、`#creditsPanel`：各加一行同一段標註。
- 跑 `BA_GPU=1 node tests/browser/scene-car.mjs`，確認 `credits` 段通過（已查 `Shadow Warden`）。

- [ ] **Step 7：Commit**

```bash
git add tools/car-model.py tools/build-car-model.mjs assets/models/car-warden.js assets/models/README.md README.md index.html tests/car-model.test.mjs tests/browser/scene-car.mjs
git commit -m "$(cat <<'EOF'
feat(w18a): 悍馬模型 Shadow Warden 內嵌資產（管線參數化）與 CC BY 4.0 標註

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 5: 載具演出拆分、悍馬路線 A／B、3D 煙雲（Node 可測的部分）

**Files:**
- Modify: `src/sceneFx.js`
  - L9-153：把跑車的常數、`waypoints`、`carAt`、cues 收進 `BA.sceneVehicles.car`
  - 新增 `BA.sceneVehicles.smoke`、`BA.sceneHummerPath`、`BA.sceneHummerAt`、`BA.smokeCloudAlpha`
  - 既有的 `BA.sceneCarPath`／`sceneCarAt`／`sceneTauEnd`／`sceneDonut`／`sceneSlowEnd` 保留，指向跑車的實作
- Modify: `src/sceneCar3d.js`
  - L49-170 `carFxSim`：加 `clouds()`、`blow()`；`step()` 依 `car.burn` 噴燒胎煙
  - L232-660：`addModel`／`setVehicle`、煙雲 sprite 池、`stats.clouds`、`_debug.clouds`
- Test: `tests/scene-fx-path.test.mjs`、`tests/scene-car3d.test.mjs`

**Interfaces:**
- Produces（`src/sceneFx.js`）：
  - `BA.sceneVehicles[kind] = { kind, model, tauEnd, lenK, impacts, cues(tauStart, route) → [{ at, kind }], path(P, route) → wp, at(wp, tau, len) → car }`
    - **car**：`model: 'PREDATOR'`、`tauEnd: 3.45`、`lenK: 1`、`impacts: true`。`cues` 與現行 `plan()`＋`start()` 推進的 cue 完全相同；`path`／`at` 就是現有的 `waypoints`／`carAt`，行為不變。
    - **smoke**：`model: 'WARDEN'`、`tauEnd: 2.8`、`lenK: 1.12`【推測，在 10～15% 範圍內】、`impacts: false`。
  - `car` 物件多一個欄位 `burn`（0～1，燒胎煙量）；跑車恆為 0。
  - 悍馬路線共用定義：`P` 同 `waypoints` 的輸入；`xm = (x1 + x2) / 2`；`dir = xm <= 0 ? +1 : -1`；`zF = max(z1, z2)`。
  - **路線 A（橫向煙牆）**：
    - 預告：從 `−dir` 側遠處（`z = zf − 1200`）慢慢開進來，tau −0.6 到 `(xm − dir·(|x2 − x1|/2 + 1.2L), zF + 130)`。
    - tau 0：車中心在 `(xm, zF + 130)`，車頭朝 `dir`。
    - tau 0.6：位置在 `xm + dir·(|x2 − x1|/2 + 1.2L)`。
    - 之後慢慢往同側駛離，`tauEnd` 前淡出。
    - `burn = 1` 的區間：tau ∈ [−0.4, 0.6]。
  - **路線 B（定點燒胎）**：
    - 預告：從中線遠處（`z = zf − 1400`）低速開來，最後 0.4 秒甩尾 90°。
    - tau −0.45：停在 `(xm + dir·0.25·|x2 − x1|, zF + 0.6L)`，車頭朝 +z（`ang ≈ π/2`，車尾朝牌堆）。
    - tau −0.45～0：停住。
    - tau 0～1.2：原地燒胎，`burn = 1`。
    - tau 1.2～2.5：J 型迴轉，往 `dir` 側開出畫面，`tauEnd` 前淡出。
  - 兩條路線的預告最高速都 ≤ 1600 px/s【推測，跑車是 3200】。
  - `BA.smokeCloudAlpha(stepNow, until, stepSec) → 0..1`
    - `inAt = until − BA.SCENE_CFG.smokeSteps`
    - 值 = `clamp((stepNow − inAt) * stepSec / 0.3, 0, 1) * clamp((until − stepNow) / 4, 0, 1)`
    - 也就是 0.3 秒內長滿，最後 1 拍散去。步數換秒一律用 `stepSec`，因為各曲 BPM 不同。
- Produces（`src/sceneCar3d.js`）：
  - `api.addModel(kind, M)`：同一個 renderer、同一份材質設定，另建 geometry 與貼圖。
  - `api.setVehicle(kind) → bool`：切換 `carMesh.geometry` 與 `carMat.map`；沒有登錄該模型時回 `false`。`createSceneCar3d` 傳入的 `model` 自動登錄為 `'car'`。
  - 車燈與尾燈位置依模型的 `size` 換算：車頭 x = +0.5、高 0.55H、左右 ±0.35W，車尾對稱。不需要再量頂點。
  - `api.render(st, car, fx)` 的 `fx` 新增 `clouds: [{ id, x, z, alpha }]`，每一幀依清單維持煙雲：
    - 每軌 `CLOUD_PER_LANE = 10` 顆大 sprite，總數上限 `CLOUD_MAX = 40`。
    - 位置在牌堆前方（z + 40～90）、高 0～184 px，大小為牌堆寬 132 的 0.9～1.4 倍。
    - 不透明度 = `alpha` × 0.55。
    - 清單裡沒有的軌，0.5 秒內淡掉。
  - `api.blow(id)`：那一軌的煙雲改成往外的徑向速度 900 px/s、壽命 0.45 秒，之後移除。
  - `api.stats.clouds`；`api._debug.clouds() → [{ id, x, z, n }]`（每軌中心與顆數，測試用）。
  - `carFxSim`：
    - `sim.clouds(list, dt)`、`sim.blow(id)`：純函式版本，Node 可測。
    - `sim.step` 依 `car.burn` 從後輪噴煙：`burn = 1` 時約為甩尾煙量 2.2 倍的速率，往 −z（牌堆方向）飄，沿用 `SMOKE_MAX` 上限。

- [ ] **Step 1：寫失敗的測試**

`tests/scene-fx-path.test.mjs`：

```js
const PH = (T) => ({ ...P2(T) });  // 沿用 4 軌 FOUR 版面：目標 x ∓135、z 70
for (const route of ['A', 'B']) test(`sceneHummerPath ${route}：各預告長度時間嚴格遞增；預告最高速 ≤ 1600；tauEnd 時 alpha = 0`, () => {
  for (const T of [-1.0, -1.5, -2.5, -4]) {
    const wp = BA.sceneHummerPath(PH(T), route);
    for (let i = 1; i < wp.length; i++) assert.ok(wp[i][0] > wp[i - 1][0]);
    let vmax = 0;
    for (let t = T + 0.02; t <= -0.45; t += 0.01) { const a = BA.sceneHummerAt(wp, t - 0.01, 600), b = BA.sceneHummerAt(wp, t + 0.01, 600); vmax = Math.max(vmax, Math.hypot(b.x - a.x, b.z - a.z) / 0.02); }
    assert.ok(vmax <= 1600, `${route} T=${T}: ${vmax.toFixed(0)}`);
    assert.equal(BA.sceneHummerAt(wp, BA.sceneVehicles.smoke.tauEnd + 0.01, 600).alpha, 0);
  }
});
test('悍馬 A：tau 0 在兩軌中點前方（z ≥ 170）；tau −0.4～0.6 burn = 1；不撞牌（車中心 z 一直 > 牌堆 z + 100）', () => { /* ... */ });
test('悍馬 B：tau −0.45～0 速度 ≤ 5 px/s、ang 與 π/2 相差 ≤ 0.15（車尾朝牌堆）；tau 0～1.2 burn = 1', () => { /* ... */ });
test('sceneVehicles.car 與現行相同：tauEnd 3.45、lenK 1、impacts true；sceneCarPath === sceneVehicles.car.path', () => { /* ... */ });
test('smokeCloudAlpha：inAt 起 0.3 秒內長滿；最後 4 步線性散去；到期為 0', () => {
  const s = 0.125, until = 32;
  assert.equal(BA.smokeCloudAlpha(16, until, s), 0);
  assert.equal(BA.smokeCloudAlpha(16 + 0.3 / s, until, s), 1);
  assert.equal(BA.smokeCloudAlpha(30, until, s), 0.5);
  assert.equal(BA.smokeCloudAlpha(32, until, s), 0);
});
```

`tests/scene-car3d.test.mjs`：

```js
test('clouds：每軌 10 顆、上限 40；清單移除的軌 0.5 秒內清空；dt = 0 不動', () => {
  const sim = BA.carFxSim(1), L = (id, x) => ({ id, x, z: 70, alpha: 1 });
  for (let i = 0; i < 30; i++) sim.clouds([L('A', -400), L('S', -135), L('D', 135), L('F', 400), L('X', 600)], 1 / 60);
  assert.ok(sim.counts().clouds <= 40);
  const snap = JSON.stringify(sim.snapshot()); sim.clouds([L('S', -135)], 0); assert.equal(JSON.stringify(sim.snapshot()), snap);
  for (let i = 0; i < 31; i++) sim.clouds([L('S', -135)], 1 / 60);
  assert.equal(sim.counts().clouds, 10);
});
test('blow：該軌 0.5 秒內清空、另一軌不變', () => { /* clouds S、D 各 10 → blow('S') → 0.5 秒後 S 0、D 10 */ });
test('burn：同樣 slip = 0，burn 1 會噴煙、burn 0 不噴', () => { /* step 60 幀比較 counts().smoke */ });
test('沒有 WebGL 時 createSceneCar3d 仍回 null；addModel／setVehicle 不在 null 上呼叫', () => { /* 沿用既有測試形狀 */ });
```

- [ ] **Step 2：執行，確認失敗**

Run: `node --experimental-websocket --test tests/scene-fx-path.test.mjs tests/scene-car3d.test.mjs`
Expected: FAIL（`BA.sceneHummerPath is not a function`）

- [ ] **Step 3：實作**

照 Interfaces 修改。
- 跑車的路徑與時間不能有任何數值變化，既有的 `scene-fx-path` 跑車測試必須照舊通過。
- 煙雲沿用現有的煙 sprite 材質與 `smokeCols`，`renderOrder` 比照煙。遮擋板照樣會擋住牌堆後方的煙。

- [ ] **Step 4：執行，確認通過**

```bash
node --experimental-websocket --test tests/scene-fx-path.test.mjs tests/scene-car3d.test.mjs
npm test
```
Expected: PASS

- [ ] **Step 5：Commit**

```bash
git add src/sceneFx.js src/sceneCar3d.js tests/scene-fx-path.test.mjs tests/scene-car3d.test.mjs
git commit -m "$(cat <<'EOF'
feat(w18a): 載具演出拆分（跑車／悍馬）、悍馬路線 A／B、3D 煙雲與吹散

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 6: 接進對局（煙雲跟著狀態、逐軌模糊、HUD、場景列、吹散音效、降級）

**Files:**
- Modify: `src/sceneFx.js` L162-476（`createSceneFx`）：
  - `start(impactStep, tracks, leadSteps, kind = 'car', route = null)`：依 `BA.sceneVehicles[kind]` 決定路徑、cue、`tauEnd`、車長。車長 = `lenFor(l0) * lenK`，悍馬不夾範圍、不套 C5。
  - `go(impactStep, tracks, swept, info)`，`info = { kind, smoked }`：
    - 悍馬不做撞擊判定。
    - fallback 分支（沒有預告、或減少動態）在 `kind === 'smoke'` 時**絕不**呼叫 `launchCard`。
  - `blow(side, id)`：
    - 3D：`car3d.blow(id)`。
    - 2D：該軌畫 1 圈衝擊波加 12 顆往外的煙。
    - 一律呼叫 `o.sfx('whoosh')`；減少動態時只有音效。
  - 新 hook `o.smoke(side) → [{ id, x, z, sx, sy, alpha }]`，`draw()` 每一幀都讀：
    - 3D：把 `{ id, x, z, alpha }` 傳給 `render` 的 `fx.clouds`。
    - 2D，或 `setVehicle('smoke')` 回 false：在 `#sceneFxCv` 的 `(sx, sy − 92)` 畫半徑 `110·sc` 的徑向漸層，不透明度 `alpha × 0.5`。
    - 煙雲還在時，就算 `S === null` 也要繼續畫。
  - 2D 悍馬：`drawCar(c, lights, alpha, shape)`；`shape === 'smoke'` 時 `L = 126·sc`、`Wd = 64·sc`，車身改方正輪廓。
  - `debug() → { kind, hummer2d, clouds2d }`（測試用）。
- Modify: `index.html`
  - CSS（L1044-1055 之後）：
    - `.track.smoked .card .big, .track.smoked .card .sym, .track.smoked .card .corner { filter: blur(14px) brightness(.55) contrast(.85); }`
    - `.track.smoked .pile::before`：同霧化的漸層，第二層透明度 .16
    - `body.low-q .track.smoked .pile::before { content: none; }`
    - `.fogged` 維持套在整個 camera，不改。
  - L3299 `#sceneBar` 的 `<b>`：改成 `<b id="sceneKind">跑車</b>`。
  - L3644：Task 4 已加。
  - L4716-4718：加 `case 'smokeBlow': sceneBlow(e); break;`。單人時事件一律進 `onSideEvent(e, 0)`，所以要讀 `e.side`，不能用 `t`。
  - L5213 NOVA 面板 tags：`BA.sceneSmokeLive(NV(), st)` 時加 `被燻`，不算進 `nctl`。
  - L6012-6020 `updatePills`：在 `ctl` 算完**之後**，若 `BA.sceneSmokeLive(S, st)`，push `['smoke', `${S.smoke.ids.join('／')} 軌被燻`]`。
  - L6051 `stageFrame`：`trs.forEach((t) => t.el.classList.toggle('smoked', BA.sceneSmokeAt(S, t.id, st)))`。
  - L7976 `sceneReset()`：同時移除兩側所有 `.track.smoked`。
  - L8033-8050 `sceneCarLoad`：
    - 先載 `car-predator.js`，再載 `car-warden.js`。
    - 有 WARDEN 時呼叫 `sceneCar3d.addModel('smoke', BA.carModels.WARDEN)`。
    - 兩個都結束（成功或失敗）才 `settle()`。
    - 悍馬載入失敗時 `console.warn('[sceneCar3d] 悍馬模型載入失敗，退回 2D')`，跑車照用 3D。
  - L8068-8088 `createSceneFx` 新增 `smoke: (sd) => …` hook：
    - 只在 `sideOf(sd).smoke` 有效時回資料。
    - `alpha = BA.smokeCloudAlpha(sceneStepNow(), S.smoke.until, STEP)`。
    - 位置沿用 `sceneLane()` 的快取。
    - side 1 只在 `pveSplit()` 時回，而且只畫 2D。
  - L8091-8103 `scenePreview`／`sceneGo` 依 `e.kind` 處理：
    - 預告：`#sceneKind` 顯示 `悍馬・燻煙`，軌道顯示 `D・F 軌`，倒數照舊。
    - 悍馬的 `sceneGo`：`sceneShow.res = { text: n0 ? `被燻 ${n0} 軌` : '沒被燻', hit: n0 > 0, smoke: true, blown: 0 }`。每收到一次 side 0 的 `smokeBlow` 就 `blown++`，文字改成 `被燻 N 軌／吹散 M 軌`。
    - `sceneBarRender`：悍馬的結果在 `st >= at + 16 + 8` 時隱藏（跑車仍是 `at + 8`）。
  - `sceneBlow(e)`：side 0，或 side 1 且 `pveSplit()` → `sceneFx.blow(e.side, e.track)`；其餘情況只播音效。
  - `startSong`：Task 1 已接上 `sceneForce()`。
- Create: `tests/browser/scene-hummer.mjs`
- Modify: `tests/browser/scene-car.mjs`：所有 `engine(page, {...})` 事件加 `kind: 'car'`；所有 `launchGame` 網址加 `&sceneKind=car`。

**Interfaces:**
- Consumes：
  - Task 1：`kind`／`route` 事件、`sceneForce`
  - Task 2：`BA.sceneSmokeAt`／`BA.sceneSmokeLive`、`sceneGo.smoked`、`smokeBlow`
  - Task 4：`BA.carModels.WARDEN`
  - Task 5：`BA.sceneVehicles`、`BA.smokeCloudAlpha`、`api.addModel`／`setVehicle`／`blow`／`stats.clouds`／`_debug.clouds`
- Produces：`sceneFx.start/go/blow/debug` 新簽章；`window.__sceneCar3d.vehicle()` 回傳目前的載具種類（測試用）。

- [ ] **Step 1：寫失敗的瀏覽器測試** `tests/browser/scene-hummer.mjs`

harness 從 `scene-car.mjs` 複製 `settled`、`setup`、`engine`、`frames`、`drive`、`setTau`（不重構 `scene-car.mjs`）。另外新增：
- `aim(page, sd, id)`：在該軌放一張 `match.cardIsTarget(c, prev)` 為真的牌，`t0 = clockNow()`。
- `TARGETS = ['S', 'D']`。

需要的段落：

```js
// 1. route A：engine({ type:'scenePreview', bar:BAR, tracks:TARGETS, kind:'smoke', route:'A' }) → tau −1.0 時
//    __sceneCar3d.vehicle() === 'smoke'、stats.drawn 增加；#sceneKind 文字含 '悍馬'、#sceneLanes 含 'S・D'
//    engine({ type:'sceneSweep', ..., kind:'smoke', route:'A' }) → match.sides[0].smoke.ids 深等於 ['S','D']；
//    下一幀 .track.smoked 只有 S、D；__launched.length === 0；推進 tau 到 0.6 → stats.clouds ≥ 20；截圖 scene-hummer-A.png
// 2. route B：同上；tau −0.2 時 sceneFx.lastCar().ang 與 π/2 相差 ≤ 0.15；截圖 scene-hummer-B.png
// 3. 吹散：aim(page, 0, 'S') 後 match.input(0, {type:'slap', track:'S'}, clockNow())
//    → 收到 smokeBlow；包住 sfx 記錄到 'whoosh'；下一幀 .track.smoked 只剩 D；0.5 秒內 _debug.clouds() 沒有 S、D 仍 10 顆；
//    #sceneLanes 含 '吹散 1 軌'；截圖 scene-hummer-blow.png
// 4. Review Focus 1：吹散／淨化／到期後模糊與煙雲同步消失
//    loadout ['CLEANSE']、energy 100 → useAbility → 2 幀內 .track.smoked 為 0、0.5 秒內 stats.clouds === 0
//    另一局：tau 推到 16*STEP + 0.1 → stats.clouds === 0；把 match.sides[0].smoke.until 設成 0 → 下一幀 .smoked 為 0
// 5. Review Focus 2：燻煙中 REVERSE 後煙雲跟著軌道
//    match.sides[0].reverseUntil = curStep()+64; applyLayout(); 等 1.5 s
//    → _debug.clouds() 的 S 中心 x 與 sceneLaneM(trackOf(0,'S')).x 相差 ≤ 4、D 同理；.smoked 仍在 S、D 的元素上
// 6. Review Focus 3：sceneReset 後沒有 .smoked、煙雲為 0
//    燻煙中呼叫 sceneReset() → 立即 document.querySelectorAll('.track.smoked').length === 0；下一幀 stats.clouds === 0
// 7. Review Focus 4a：car-warden.js 載入失敗 → 2D 悍馬
//    page.route('**/car-warden.js', r => r.abort()) → __sceneCarSettled、__sceneCar3d 不為 null（跑車照常）；
//    悍馬事件 → sceneFx.debug().hummer2d === true、.smoked 正常、沒有 pageerror
// 8. Review Focus 4b：無 WebGL → 2D 悍馬與 2D 煙（beforeGoto 改寫 getContext，同 scene-car runNoGL）
//    sceneFx.debug().clouds2d > 0、.smoked 正常、沒有 pageerror
// 9. Review Focus 5：凍結時鐘 30 幀煙雲不變
//    tau 固定 0.8 → 30 幀內 _debug.clouds() 與 stats.particles 不變；之後 tau 一次跳 +2 → stats.particles ≤ 250
// 10. 減少動態（contextOptions.reducedMotion:'reduce'）：__sceneCar3d === null；悍馬事件 → sceneFx.running() === false、
//     .smoked 在 S、D；getComputedStyle(pile,'::before').content !== 'none'（靜態半透明層）；吹散 → 有 'whoosh'、.smoked 少一軌
// 11. split=pve：NOVA 的 S、D（#half2）有 .smoked；match.input(1, { type:'slap', p:{ id:'S', card, act:'hit', t, t0 } }) → NOVA 的 S 軌 .smoked 消失
// 12. 網址強制：launchGame(?scene=neon&sceneKind=smoke&sceneRoute=B) → startMatch 後
//     match.world.sceneFx.kinds 全是 'smoke'、routes 全是 'B'；recorder 的 meta.sceneFx.kinds 相同
// 每段結束檢查沒有 pageerror
```

- [ ] **Step 2：執行，確認失敗**

Run: `BA_GPU=1 node tests/browser/scene-hummer.mjs`
Expected: FAIL（`vehicle is not a function`，或 `.track.smoked` 數量為 0）

- [ ] **Step 3：實作 `sceneFx.js` 與 `index.html` 接線**

照 Files 清單修改。`window.__sceneCar3d.vehicle` 由 `sceneCar3d` 的 api 提供，回傳最後一次 `setVehicle` 成功的種類。

- [ ] **Step 4：執行，確認通過**

```bash
BA_GPU=1 node tests/browser/scene-hummer.mjs
BA_GPU=1 node tests/browser/scene-car.mjs
```
Expected: 全部 PASS，截圖寫入 `BA_OUT_DIR`；`scene-car` 全部段落照舊通過（跑車行為不變）。

- [ ] **Step 5：回歸檢查**

```bash
npm test
node tests/browser/match-golden.mjs
node tests/browser/smoke.mjs
node tests/browser/nova.mjs
node tests/browser/theme-white.mjs
```

Expected: 全部通過；match-golden 逐位元相同。

另外，在 `scene-hummer.mjs` 的 `BA_GPU=1` 執行中，量測「預告開始 → 撞擊後 1 秒」的平均幀時間並印出（只記錄、不斷言），量法同 `scene-car` 的 perf 段。

- [ ] **Step 6：Commit**

```bash
git add src/sceneFx.js index.html tests/browser/scene-hummer.mjs tests/browser/scene-car.mjs
git commit -m "$(cat <<'EOF'
feat(w18a): 悍馬燻煙接進對局（逐軌模糊、煙雲跟著狀態、吹散音效、場景列、2D／減少動態降級）

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 7: sim 量測與文件同步

**Files:**
- Modify: `docs/handoff-w18a-scene-fx.md`：新增「悍馬燻煙」一節，內容包括狀態、新檔案、測試指令與結果、sim 表格、未驗證事項
- Modify: `docs/acceptance-tests.md` §C：新增「W18a 悍馬燻煙」小節
- Modify: `docs/design/feedback-matrix.md` §1：加一列「吹散：『呼』音效（`whoosh`）＋該軌煙往外炸散 0.45 秒；減少動態只有音效」
- Modify: `docs/design/w18a-hummer-smoke-design.md`：開頭狀態行補「已施工（計畫 `docs/construction/w18a-hummer-smoke-plan.md`）」

**Interfaces:**
- Consumes：Task 1 的 `--scene-kind`。`tools/sim-suite.mjs` 會把其餘參數原樣傳給 sim-nova。

- [ ] **Step 1：跑 sim（全部曲目中位數，參考玩家 `--ref`）**

```bash
node tools/sim-suite.mjs --runs 500 > $SP/suite-none.txt
node tools/sim-suite.mjs --runs 500 --scene neon --scene-kind car > $SP/suite-car.txt
node tools/sim-suite.mjs --runs 500 --scene neon --scene-kind smoke > $SP/suite-smoke.txt
node tools/sim-suite.mjs --runs 500 --scene neon > $SP/suite-mix.txt
node tools/sim-nova.mjs full --human --scene neon --scene-kind smoke --runs 2000 > $SP/full-smoke.txt
```

每個指令的 Bash timeout 設 600000；超時就改用 `run_in_background`，跑完再讀結果。

- [ ] **Step 2：寫進 handoff**

- 表格：難度 × {無場景、全跑車、全悍馬、混合} 的中位數勝率，外加「全悍馬 − 無場景」的差值。
- 整張表標【推測】，並寫明以下兩點：
  - 模擬玩家不會「預告時先拍掉」，也不會「在煙裡拍中吹散」，所以這是**下限**。
  - 煙的持續時間、50% 機率、NOVA 係數，都等試玩後才定案。
- 這個工作包內不校正任何數值。依 w10e §3，只在工作包結束時校正一次；這次只量測。

- [ ] **Step 3：驗收項與回饋矩陣**

`acceptance-tests.md` §C「W18a 悍馬燻煙」：
- 自動：`npm test`、`match-golden`、`BA_GPU=1 scene-hummer`、`BA_GPU=1 scene-car`、`car-model`。
- 製作人手動（`?scene=neon&sceneKind=smoke&sceneRoute=A`／`B`）：
  - 看得出是哪兩軌被燻；
  - 吹散有「呼」的音效、煙會散；
  - 淨化會清煙；
  - 減少動態時只剩模糊加靜態層；
  - 3 軌版面、`split=pve`、手機各看一次。

- [ ] **Step 4：一致性檢查**

```bash
npm test
node tests/browser/match-golden.mjs
```

用 `consistency-check` skill 檢查：文件中的 16 步、50%、0.70／0.7／0.75、0.5／0.18，是否和 `src/scene.js`、`src/config.js` 一致。

- [ ] **Step 5：Commit**

```bash
git add docs/handoff-w18a-scene-fx.md docs/acceptance-tests.md docs/design/feedback-matrix.md docs/design/w18a-hummer-smoke-design.md
git commit -m "$(cat <<'EOF'
docs(w18a): 悍馬燻煙 sim 量測（【推測】下限）、驗收項、回饋矩陣、handoff

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

## 不在本計畫內（要製作人另外決定或做）

- 授權：合併前再到 Meshy 頁面確認一次「Shadow Warden」的授權與署名（Q-H8）。
- 數值定案：煙持續 16 步、悍馬 50%、悍馬車長 ×1.12、預告最高速 1600 px/s，等試玩與 sim 校正後再定。
- 模擬玩家的「預告先拍掉」「煙裡吹散」行為：要有真人回放才能擬合（w10e §3）。
- 無人機、輪子轉動、線上對戰開放場景（搬進 `CONFIG`、`cfgHash`）。
- 推送、開 PR、更新 PR #128／#127 描述：等製作人說才做。

---

## 追加（試玩回饋，設計 §8）

### Task 8：只留路線 B、悍馬懸吊與活的燒胎

**Files:** `src/scene.js`（routes）、`src/sceneFx.js`（hummerAt 輸出姿態用的加速度／燒胎相位）、`src/sceneCar3d.js`（悍馬姿態：pitch／roll／彈簧—阻尼／燒胎抖動與甩尾，套在 lean group 或新 group；跑車不變）、Node 測試、`tests/browser/scene-hummer.mjs`（截圖與既有段落仍過）。

- 姿態函式 `BA.hummerPose(state, input, dt)`（純函式）：input 含縱向加速度、橫向加速度、burn；回傳 `{ pitch, roll, lift, yawJitter }` 與新 state。Node 測試：急停後 pitch 至少過零兩次（欠阻尼）、加速時車尾下沉（符號）、同輸入確定性、dt 夾 0.1 不爆。
- 燒胎：burn=1 時 yaw 來回（±4～8°）、高頻抖動、車尾下蹲；亂數用 sceneCar3d 自己的 xorshift（表演用），凍結時鐘時不變。
- 行進方向跟速度方向，帶延遲。
- 驗收：`npm test`、`match-golden`、`BA_GPU=1 scene-hummer`、`BA_GPU=1 scene-car`（跑車不變）；平均幀時間仍 ≤ 16.7 ms 級。

### Task 9：震撼瞬間（畫面震、牌堆晃、V8 重低音）

**Files:** `src/sceneFx.js`（cue：`hummerSlam` 在急停、`hummerLaunch` 在起步）、`index.html`（cue → 畫面震：`#scaler` 外層加 class 短暫位移，振幅 ≤ 6 px、≤ 0.35 s；目標兩軌牌堆晃動 CSS 動畫；新 sfx `hummerV8`：合成低頻鋸齒＋失真，燒胎期間一陣陣催油）、`tests/browser/scene-hummer.mjs`。

- 純畫面，不改引擎、不影響判定與輸入。減少動態：不震不晃，只播音效。low-q 照常。
- 驗收：browser 測試抓到 cue 時 class 出現且 0.5 s 內移除；減少動態下沒有 class；音效被呼叫；`npm test`、`match-golden`。
