// W18a 悍馬燻煙接進對局（docs/design/w18a-hummer-smoke-design.md、計畫 Task 6）。
// 做法同 scene-car.mjs：開局後凍結規則推進（state.running = false），直接開 4 軌、擺好頂牌，再經引擎佇列送出
// scenePreview／sceneSweep（kind: 'smoke'）。動畫時間 tau 由 window.__tau 控制（改寫 sceneStepNow）。
// 規則凍結時 frame() 不跑 stageFrame／sceneBarRender，所以 setup 另掛一個 rAF 迴圈呼叫真的 stageFrame／sceneBarRender（對局中由 frame() 呼叫）。
// 撞擊小節 BAR 依開局後的真實時鐘往後取（引擎的煙到期看 curStep()，固定小節號會在慢的段落中途到期）。
// 建議以 BA_GPU=1 執行；預設無頭軟體繪圖一幀常 0.5～1.5 秒，只能驗證邏輯，不代表實機。
import assert from 'node:assert/strict';
import path from 'node:path';
import { launchGame, GAME_URL, DESKTOP, OUT_DIR, T } from './helpers.mjs';

const TARGETS = ['S', 'D'];
const shot = (page, name) => page.screenshot({ path: path.join(OUT_DIR, name) });
const URL0 = GAME_URL + '?scene=neon';

// ---- 共用 harness（從 scene-car.mjs 複製，不重構那一支）----
const settled = (page) => page.waitForFunction(() => window.__sceneCarSettled === true, null, { timeout: T(20000) });

async function setup(page, { pve = false, n = 4, loadout = ['FORESIGHT'] } = {}) {
  await settled(page);
  await page.evaluate(({ n, loadout }) => {
    startSong(BA.charts.practice, { kind: 'match', loadout, rival: true, castChance: 0.0001, skill: 0.0001 });
    state.running = false; state.playing = true; updateHud();
    tracks.forEach((t, i) => { match.world.tracks[t.id].active = i < n; });
    applyLayout();
    window.__BAR = Math.max(4, Math.ceil(curStep() / 16) + 10); // 煙到期（BAR*16+16）在真實時鐘 ≥ 10 小節之後
    window.__AT = window.__BAR * 16;
    window.__tau = -2.5;
    sceneStepNow = () => window.__AT + window.__tau / STEP;
    window.__launched = [];
    const orig = sceneLaunchCard;
    sceneLaunchCard = (sd, id) => { window.__launched.push({ sd, id }); orig(sd, id); };
    window.__sfx = [];
    const os = sfx; sfx = (k, ...a) => { window.__sfx.push(k); return os(k, ...a); };
    window.__ev = [];
    match.on((e) => { if (e.type === 'smokeBlow' || e.type === 'sceneGo') window.__ev.push({ type: e.type, side: e.side, track: e.track, smoked: e.smoked }); });
    // 規則凍結時 frame() 不跑 HUD：每幀補呼叫真的 stageFrame／sceneBarRender
    const hud = () => { if (!state.running && state.playing) { const st = curStep(); stageFrame(0, st); if (pveSplit()) stageFrame(1, st); if (sceneShow) sceneBarRender(st); } requestAnimationFrame(hud); };
    requestAnimationFrame(hud);
  }, { n, loadout });
  await page.waitForTimeout(T(1500)); // 軌道 transform 有 1s 過場
  await page.evaluate(({ pve }) => {
    const BAR = window.__BAR;
    const C = (num, color, sym, step) => ({ num, color, sym, trap: false, fx: null, slapped: false, joker: false, step });
    for (const sd of (pve ? [0, 1] : [0])) {
      ['A', 'S', 'D', 'F'].forEach((id, i) => {
        match.place(sd, id, C(1 + i, 'CYAN', '★', BAR * 16 - 32), C(5 + i, 'RED', '●', BAR * 16 - 16));
        const t = trackOf(sd, id); if (t) renderDeal(t, { instant: true });
      });
    }
  }, { pve });
}

function engine(page, ev) {
  return page.evaluate((ev) => {
    const Q = match.queue(); Q.length = 0;
    match.enqueue(Object.assign({ t: -1, bar: window.__BAR }, ev));
    state.running = true;
    try { match.advance(clockNow()); } finally { state.running = false; }
  }, ev);
}
const frames = (page, n) => page.evaluate((n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
function drive(page, to, rate = 1) {
  return page.evaluate(({ to, rate }) => new Promise((res) => {
    const iv = []; let last = performance.now();
    const f = (now) => {
      iv.push(now - last); const d = (now - last) / 1000 * rate; last = now;
      window.__tau = Math.min(to, window.__tau + d);
      if (window.__tau >= to) res(iv); else requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }), { to, rate });
}
async function setTau(page, tau, n = 3) { await page.evaluate((tau) => { window.__tau = tau; }, tau); await frames(page, n); }
const tauNow = (page) => page.evaluate(() => window.__tau);
const waitTex = (page) => page.waitForFunction(() => !window.__sceneCar3d || window.__sceneCar3d.texReady(), null, { timeout: T(20000) });

// 該軌放一張目標牌（和前一張同數字＝雙生），t0 = 現在
function aim(page, sd, id) {
  return page.evaluate(({ sd, id }) => {
    const S = match.sides[sd], prev = S.tops[id];
    const c = { num: prev.num, color: 'GOLD', sym: '▲', trap: false, fx: null, slapped: false, joker: false, step: window.__AT };
    match.place(sd, id, prev, c);
    c.t0 = clockNow();
    const t = trackOf(sd, id); if (t) renderDeal(t, { instant: true });
    return match.cardIsTarget(S.tops[id], S.prevs[id]);
  }, { sd, id });
}
const smokedIds = (page, sd = 0) => page.evaluate((sd) => stageTracks(sd).filter((t) => t.el.classList.contains('smoked')).map((t) => t.id).sort(), sd);
const c3 = (page) => page.evaluate(() => { const c = window.__sceneCar3d; return c && { drawn: c.stats.drawn, clouds: c.stats.clouds, particles: c.stats.particles, vehicle: c.vehicle(), lanes: c._debug.clouds() }; });
// 震撼瞬間（Task 9）的標記：body[data-scene-shake]（畫面震）與 .pile.jolt（牌堆晃）出現／移除的時刻（MutationObserver）
function watchJolt(page) {
  return page.evaluate(() => {
    window.__jolt = [];
    new MutationObserver((ms) => {
      for (const m of ms) {
        const el = m.target, now = performance.now();
        if (m.attributeName === 'data-scene-shake' && el === document.body) window.__jolt.push({ k: 'shake', on: el.hasAttribute('data-scene-shake'), v: el.dataset.sceneShake || null, t: now });
        else if (m.attributeName === 'class' && el.classList.contains('pile')) {
          const was = /(^|\s)jolt(\s|$)/.test(m.oldValue || ''), on = el.classList.contains('jolt');
          if (was !== on) { const t = tracks.find((x) => x.pileEl === el); window.__jolt.push({ k: 'pile:' + (t ? t.id : '?'), on, t: now }); }
        }
      }
    }).observe(document.body, { attributes: true, attributeFilter: ['data-scene-shake', 'class'], attributeOldValue: true, subtree: true });
  });
}
// 每個標記：出現 n 次，每次都在 0.5 秒內移除；回傳 { key: [持續 ms…] }
function joltSpans(log) {
  const open = {}, spans = {};
  for (const e of log) {
    if (e.on) { if (open[e.k] == null) open[e.k] = e.t; }
    else if (open[e.k] != null) { (spans[e.k] = spans[e.k] || []).push(e.t - open[e.k]); open[e.k] = null; }
  }
  for (const k in open) if (open[k] != null) (spans[k] = spans[k] || []).push(Infinity);
  return spans;
}
// 等標記都移除（畫面震與牌堆晃都收掉）；慢機上不用固定秒數
const joltSettled = (page) => page.waitForFunction(() => !document.body.hasAttribute('data-scene-shake') && !document.querySelector('.pile.jolt'), null, { timeout: T(5000) });
const pre = (route) => ({ type: 'scenePreview', tracks: TARGETS, kind: 'smoke', route });
const sweep = (route) => ({ type: 'sceneSweep', tracks: TARGETS, kind: 'smoke', route });

// ---------------- 1／3：路線 A、吹散 ----------------
async function runRouteA() {
  const g = await launchGame(DESKTOP, { url: URL0 });
  const { page, errors } = g;
  try {
    await setup(page);
    await engine(page, pre('A'));
    await waitTex(page);
    const d0 = (await c3(page)).drawn;
    await drive(page, -1.0);
    await frames(page, 2);
    const r1 = await c3(page);
    const bar = await page.evaluate(() => ({ kind: $('#sceneKind').textContent, lanes: $('#sceneLanes').textContent, hidden: $('#sceneBar').hidden }));
    console.log('A tau -1.0', JSON.stringify({ vehicle: r1.vehicle, drawn: r1.drawn, d0 }), JSON.stringify(bar));
    assert.equal(r1.vehicle, 'smoke', '1: 3D 載具切到悍馬');
    assert.ok(r1.drawn > d0, '1: 預告期間有畫車');
    assert.ok(bar.kind.includes('悍馬'), `1: 場景列顯示悍馬（${bar.kind}）`);
    assert.ok(bar.lanes.includes('S・D'), `1: 場景列顯示 S・D（${bar.lanes}）`);
    await engine(page, sweep('A'));
    const ids = await page.evaluate(() => match.sides[0].smoke && match.sides[0].smoke.ids.slice());
    assert.deepEqual(ids, ['S', 'D'], '1: 引擎燻了 S、D');
    await frames(page, 2);
    assert.deepEqual(await smokedIds(page), ['D', 'S'], '1: 只有 S、D 有 .smoked');
    assert.equal(await page.evaluate(() => window.__launched.length), 0, '1: 悍馬不撞牌');
    const pills = await page.evaluate(() => { lastPills = ''; updatePills(curStep(), false); return $('#pills').textContent; });
    assert.ok(pills.includes('被燻'), `1: HUD 列出被燻（${pills}）`);
    await drive(page, 0.6);
    await frames(page, 2);
    const r2 = await c3(page);
    console.log('A tau 0.6 clouds', r2.clouds, JSON.stringify(r2.lanes));
    assert.ok(r2.clouds >= 20, `1: 煙雲 ≥ 20（${r2.clouds}）`);
    await shot(page, 'scene-hummer-A.png');
    // 3：吹散
    assert.ok(await aim(page, 0, 'S'), '3: S 軌放好目標牌');
    const n0 = await page.evaluate(() => window.__sfx.length);
    await page.evaluate(() => { match.input(0, { type: 'slap', track: 'S' }, clockNow()); });
    const ev = await page.evaluate(() => window.__ev.filter((e) => e.type === 'smokeBlow'));
    assert.deepEqual(ev.map((e) => [e.side, e.track]), [[0, 'S']], '3: 收到 smokeBlow（side 0、S）');
    assert.ok((await page.evaluate((n0) => window.__sfx.slice(n0), n0)).includes('whoosh'), '3: 吹散有「呼」音效');
    await frames(page, 2);
    assert.deepEqual(await smokedIds(page), ['D'], '3: 吹散後 .smoked 只剩 D');
    const t3 = await tauNow(page);
    await drive(page, t3 + 0.5);
    await frames(page, 1);
    const r3 = await c3(page);
    console.log('吹散後 0.5 秒', JSON.stringify(r3.lanes), 'clouds', r3.clouds);
    assert.ok(!r3.lanes.some((l) => l.id === 'S'), '3: S 的煙雲散了');
    const dl = r3.lanes.find((l) => l.id === 'D');
    assert.ok(dl && dl.n === 10, `3: D 仍 10 顆（${dl && dl.n}）`);
    const txt = await page.evaluate(() => $('#sceneLanes').textContent);
    assert.ok(txt.includes('吹散 1 軌'), `3: 場景列顯示吹散 1 軌（${txt}）`);
    await shot(page, 'scene-hummer-blow.png');
    assert.deepEqual(errors, [], '1／3：無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 2：路線 B（RH9：停在兩軌旁，車尾對準兩軌中心 ±0.2 rad）----------------
async function runRouteB() {
  const g = await launchGame(DESKTOP, { url: URL0 });
  const { page, errors } = g;
  try {
    await setup(page);
    await watchJolt(page);
    await engine(page, pre('B'));
    await waitTex(page);
    // Task 9：急停（tau −0.45）→ 畫面輕震（≤ 6px）＋ S、D 牌堆晃，0.5 秒內移除；V8 音效開始。tau 凍結時等標記移除，姿態不受影響
    // 標記只留 0.32～0.38 秒：預設無頭一幀常 0.5～1.5 秒，事後讀即時狀態會讀不到，所以一律看 MutationObserver 的記錄 window.__jolt
    await drive(page, -0.43);
    await frames(page, 2);
    await joltSettled(page);
    const j1 = await page.evaluate(() => ({ log: window.__jolt.slice(), sfx: window.__sfx.slice() }));
    const on1 = j1.log.filter((e) => e.on);
    console.log('B 急停', JSON.stringify(on1.map((e) => e.k + (e.v ? '=' + e.v : ''))), 'sfx', j1.sfx.filter((k) => /^hummer|^car/.test(k)).join(','));
    const sh1 = on1.find((e) => e.k === 'shake');
    assert.ok(sh1 && +sh1.v <= 6, `2（T9）: 急停畫面輕震（振幅 ${sh1 && sh1.v}）`);
    assert.deepEqual(on1.filter((e) => e.k.startsWith('pile:')).map((e) => e.k.slice(5)).sort(), ['D', 'S'], '2（T9）: 只有目標兩軌的牌堆晃');
    assert.ok(j1.sfx.includes('hummerV8'), '2（T9）: 急停時播 hummerV8');
    let sp = joltSpans(j1.log);
    console.log('B 急停標記持續（ms）', JSON.stringify(sp));
    for (const k of ['shake', 'pile:S', 'pile:D']) assert.ok(sp[k] && sp[k].length === 1 && sp[k][0] <= 500, `2（T9）: ${k} 出現一次、0.5 秒內移除（${sp[k]}）`);
    assert.ok(!Object.keys(sp).some((k) => !['shake', 'pile:S', 'pile:D'].includes(k)), `2（T9）: 其他牌堆不晃（${Object.keys(sp)}）`);
    await drive(page, -0.38);
    await frames(page, 2);
    await shot(page, 'scene-hummer-B-hardstop.png');   // Task 8：急煞剛停（車頭下沉、車身回彈）
    await drive(page, -0.2);
    await frames(page, 2);
    const r = await page.evaluate((ids) => {
      const c = sceneFx.lastCar(), now = performance.now();
      const L = ids.map((id) => sceneLaneM(trackOf(0, id), now));
      const xm = (L[0].x + L[1].x) / 2, zm = (L[0].z + L[1].z) / 2;
      return { x: c.x, z: c.z, ang: c.ang, xm, zm, vehicle: window.__sceneCar3d && window.__sceneCar3d.vehicle() };
    }, TARGETS);
    let d = r.ang + Math.PI - Math.atan2(r.zm - r.z, r.xm - r.x);
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    console.log('B tau -0.2', JSON.stringify(r), '車尾偏差', d.toFixed(3));
    assert.equal(r.vehicle, 'smoke', '2: 3D 載具是悍馬');
    assert.ok(Math.abs(d) <= 0.2, `2: 車尾對準兩軌中心（偏差 ${d.toFixed(3)} rad）`);
    await shot(page, 'scene-hummer-B-stop.png');
    await drive(page, 0.5);
    await frames(page, 2);
    await shot(page, 'scene-hummer-B-burnout.png');   // Task 8：燒胎中（車尾下蹲、左右甩、細抖）
    // 凍結時鐘（tau 不動）：30 幀姿態逐位元不變（讀 3D 層的 stats.pose；整頁截圖有雨、格線動畫，不能比對）
    const pose = () => page.evaluate(() => JSON.stringify(window.__sceneCar3d.stats.pose));
    const p0 = await pose();
    await frames(page, 30);
    assert.equal(await pose(), p0, '2: 凍結時鐘 30 幀後悍馬姿態不變');
    const pp = JSON.parse(p0);
    console.log('B burnout pose', p0);
    assert.ok(Math.abs(pp.yaw) > 0.005 || Math.abs(pp.pitch) > 0.01, '2: 燒胎中姿態不是 0');
    await engine(page, sweep('B'));
    await drive(page, 0.8);
    await frames(page, 2);
    const cl = (await c3(page)).clouds;
    assert.ok(cl >= 20, `2: 煙雲 ≥ 20（${cl}）`);
    await shot(page, 'scene-hummer-B.png');
    // Task 9：暴衝起步（tau 1.2）→ 再一次輕震＋牌堆晃，0.5 秒內移除
    await drive(page, 1.25);
    await frames(page, 2);
    await joltSettled(page);
    sp = joltSpans(await page.evaluate(() => window.__jolt));
    console.log('B 起步後標記持續（ms）', JSON.stringify(sp));
    for (const k of ['shake', 'pile:S', 'pile:D']) assert.ok(sp[k] && sp[k].length === 2 && sp[k].every((x) => x <= 500), `2（T9）: 起步 ${k} 第二次出現、0.5 秒內移除（${sp[k]}）`);
    assert.ok((await page.evaluate(() => window.__jolt.filter((e) => e.k === 'shake' && e.on).map((e) => +e.v))).every((v) => v <= 6), '2（T9）: 起步振幅 ≤ 6px');
    assert.equal((await page.evaluate(() => window.__sfx.filter((k) => k === 'hummerV8'))).length, 1, '2（T9）: hummerV8 一場只播一次');
    assert.deepEqual(errors, [], '2：無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 4：淨化／到期後模糊與煙雲同步消失 ----------------
async function runCleanse() {
  let g = await launchGame(DESKTOP, { url: URL0 });
  try {
    const { page, errors } = g;
    await setup(page, { loadout: ['CLEANSE'] });
    await engine(page, pre('A'));
    await waitTex(page);
    await drive(page, -0.5);
    await engine(page, sweep('A'));
    await drive(page, 0.6);
    await frames(page, 2);
    assert.ok((await c3(page)).clouds >= 20, '4: 淨化前有煙雲');
    assert.deepEqual(await smokedIds(page), ['D', 'S'], '4: 淨化前 S、D 被燻');
    await page.evaluate(() => { match.sides[0].energy = 100; useAbility(0); });
    assert.equal(await page.evaluate(() => !!match.sides[0].smoke), false, '4: 引擎煙已清');
    await frames(page, 2);
    assert.deepEqual(await smokedIds(page), [], '4: 淨化後 2 幀內沒有 .smoked');
    await drive(page, 0.6 + 0.6);
    await frames(page, 1);
    assert.equal((await c3(page)).clouds, 0, '4: 淨化後 0.6 秒內煙雲歸零');
    assert.deepEqual(errors, [], '4：無頁面錯誤');
  } finally { await g.close(); }
  g = await launchGame(DESKTOP, { url: URL0 });
  try {
    const { page, errors } = g;
    await setup(page);
    await engine(page, pre('A'));
    await waitTex(page);
    await drive(page, -0.5);
    await engine(page, sweep('A'));
    await drive(page, 0.6);
    const step = await page.evaluate(() => STEP);
    // 到期：煙雲不透明度最後 1 拍降到 0，到期當下清單移除，再 CLOUD_FADE（0.5 秒）淡掉
    await drive(page, 16 * step + 0.1 + 0.5);
    await frames(page, 1);
    const r = await c3(page);
    console.log('到期後', r.clouds, 'tau', await tauNow(page));
    assert.equal(r.clouds, 0, '4: 到期後煙雲歸零');
    assert.deepEqual(await smokedIds(page), ['D', 'S'], '4: 引擎仍在燻（真實時鐘未到期）');
    await page.evaluate(() => { match.sides[0].smoke.until = 0; });
    await frames(page, 2);
    assert.deepEqual(await smokedIds(page), [], '4: 引擎到期後 .smoked 消失');
    assert.deepEqual(errors, [], '4b：無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 5：燻煙中 REVERSE，煙雲跟著軌道 ----------------
async function runReverse() {
  const g = await launchGame(DESKTOP, { url: URL0 });
  const { page, errors } = g;
  try {
    await setup(page);
    // setup 的 applyLayout 發生在前奏（curStep() < 0 < reverseUntil||0 → slotOf 當成反轉中）；先在 curStep ≥ 0 時重排一次，才是正常順序
    await page.waitForFunction(() => curStep() >= 0, null, { timeout: T(10000) });
    await page.evaluate(() => applyLayout());
    await page.waitForTimeout(T(1500));
    await engine(page, pre('A'));
    await waitTex(page);
    await drive(page, -0.5);
    await engine(page, sweep('A'));
    await drive(page, 0.6);
    const x0 = await page.evaluate(() => sceneLaneM(trackOf(0, 'S'), performance.now()).x);
    await page.evaluate(() => { match.sides[0].reverseUntil = curStep() + 64; applyLayout(); });
    await drive(page, 0.6 + 1.5);
    await frames(page, 2);
    const r = await page.evaluate((ids) => {
      const now = performance.now(), L = window.__sceneCar3d._debug.clouds();
      return ids.map((id) => ({ id, lane: sceneLaneM(trackOf(0, id), now).x, cloud: (L.find((l) => l.id === id) || {}).x }));
    }, TARGETS);
    console.log('REVERSE', 'S 原 x', x0.toFixed(0), JSON.stringify(r));
    assert.ok(Math.abs(r[0].lane - x0) > 50, '5: REVERSE 後 S 軌換了位置');
    r.forEach((l) => assert.ok(Math.abs(l.cloud - l.lane) <= 4, `5: ${l.id} 煙雲 x ${l.cloud} 跟著軌道 ${l.lane.toFixed(1)}`));
    assert.deepEqual(await smokedIds(page), ['D', 'S'], '5: .smoked 仍在 S、D');
    await shot(page, 'scene-hummer-reverse.png');
    assert.deepEqual(errors, [], '5：無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 6：sceneReset（新對局）後沒有 .smoked、煙雲為 0 ----------------
async function runReset() {
  const g = await launchGame(DESKTOP, { url: URL0 });
  const { page, errors } = g;
  try {
    await setup(page);
    await engine(page, pre('A'));
    await waitTex(page);
    await drive(page, -0.5);
    await engine(page, sweep('A'));
    await drive(page, 0.6);
    await frames(page, 2);
    assert.ok((await c3(page)).clouds > 0, '6: 重設前有煙雲');
    const n = await page.evaluate(() => { sceneReset(); return document.querySelectorAll('.track.smoked').length; });
    assert.equal(n, 0, '6: sceneReset 後立即沒有 .smoked');
    // 真正的新對局：resetRun 先換新的 match（沒有煙）再呼叫 sceneReset
    await page.evaluate(() => { delete match.sides[0].smoke; });
    await frames(page, 1);
    assert.equal((await c3(page)).clouds, 0, '6: 下一幀煙雲為 0');
    assert.deepEqual(errors, [], '6：無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 6b（Task 9）：hummerV8 一次排約 2.5 秒 → sceneReset、暫停後回主選單都要收掉；暫停→繼續不收 ----------------
// 控制柄 audio.v8（[{ g, oscs }]）；把每支振盪器的 stop 與 ctx.resume 包起來記順序（stop 要在 stopAll 恢復 AudioContext 之前）
async function runV8Stop() {
  const g = await launchGame(DESKTOP, { url: URL0 });
  const { page, errors } = g;
  const spy = () => page.evaluate(() => {
    window.__v8log = [];
    (audio.v8 || []).forEach((h) => h.oscs.forEach((o) => { const st = o.stop.bind(o); o.stop = (t) => { window.__v8log.push({ k: 'stop', t, now: audio.ctx.currentTime }); return st(t); }; }));
    if (!audio.ctx.__spied) { const rs = audio.ctx.resume.bind(audio.ctx); audio.ctx.resume = () => { (window.__v8log || []).push({ k: 'resume' }); return rs(); }; audio.ctx.__spied = true; }
    return (audio.v8 || []).length;
  });
  try {
    await setup(page);
    await engine(page, pre('B'));
    await waitTex(page);
    await drive(page, -0.43);
    await frames(page, 2);
    assert.equal(await spy(page), 1, '6b: 急停後有一份 hummerV8 控制柄');
    // 新對局（resetRun → sceneReset）
    await page.evaluate(() => sceneReset());
    let r = await page.evaluate(() => ({ n: audio.v8.length, log: window.__v8log }));
    console.log('V8 sceneReset', JSON.stringify(r));
    assert.equal(r.n, 0, '6b: sceneReset 清掉控制柄');
    assert.equal(r.log.filter((e) => e.k === 'stop' && e.t <= e.now + 1e-6).length, 3, '6b: sceneReset 立刻停掉三支振盪器');
    // 暫停 → 繼續：不收（接續播）
    await page.evaluate(() => sfx('hummerV8', { tau: -0.45, until: 1.2, burn0: 0 }));
    assert.equal(await spy(page), 1, '6b: 再排一份 hummerV8');
    await page.evaluate(() => { state.running = true; pauseGame(); state.running = false; resumeGame(); });
    r = await page.evaluate(() => ({ n: audio.v8.length, log: window.__v8log }));
    assert.equal(r.n, 1, '6b: 暫停→繼續 不清控制柄');
    assert.equal(r.log.filter((e) => e.k === 'stop').length, 0, '6b: 暫停→繼續 不停振盪器');
    // 暫停 → 回主選單（#btnQuit → toMenu → stopAll）：恢復 AudioContext 之前先停
    await page.evaluate(() => { window.__v8log = []; state.running = true; pauseGame(); });
    await page.waitForFunction(() => audio.ctx.state === 'suspended', null, { timeout: T(5000) });
    await page.evaluate(() => document.getElementById('btnQuit').click());
    r = await page.evaluate(() => ({ n: (audio.v8 || []).length, log: window.__v8log, mode: state.mode }));
    console.log('V8 回主選單', JSON.stringify(r));
    assert.equal(r.mode, 'menu', '6b: 回到主選單');
    assert.equal(r.n, 0, '6b: 回主選單清掉控制柄');
    const stops = r.log.filter((e) => e.k === 'stop'), ri = r.log.findIndex((e) => e.k === 'resume');
    assert.equal(stops.length, 3, '6b: 回主選單停掉三支振盪器');
    assert.ok(stops.every((e) => e.t <= e.now + 1e-6), '6b: 立刻停（不是排在以後）');
    assert.ok(ri > 0 && r.log.findIndex((e) => e.k === 'stop') < ri, '6b: 先停 V8 再恢復 AudioContext');
    assert.deepEqual(errors, [], '6b：無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 7：car-warden.js 載入失敗 → 跑車照用 3D、悍馬 2D ----------------
async function runWardenFail() {
  const g = await launchGame(DESKTOP, {
    url: URL0,
    beforeGoto: (page) => page.addInitScript(() => {
      const ap = Node.prototype.appendChild;
      Node.prototype.appendChild = function (n) {
        if (n && n.tagName === 'SCRIPT' && /car-warden/.test(n.src || '')) n.src = 'assets/models/__no_such_warden__.js';
        return ap.call(this, n);
      };
      window.__warns = [];
      const w = console.warn; console.warn = (...a) => { window.__warns.push(a.join(' ')); w.apply(console, a); };
    }),
  });
  const { page, errors } = g;
  try {
    await settled(page);
    const s = await page.evaluate(() => ({ car: !!window.__sceneCar3d, warden: !!(BA.carModels && BA.carModels.WARDEN), pred: !!(BA.carModels && BA.carModels.PREDATOR), warns: window.__warns }));
    console.log('warden 失敗', JSON.stringify(s));
    assert.equal(s.warden, false, '7: WARDEN 沒有載入');
    assert.ok(s.pred && s.car, '7: 跑車照用 3D');
    assert.ok(s.warns.some((w) => w.includes('悍馬模型載入失敗')), '7: 有警告');
    await setup(page);
    await engine(page, pre('A'));
    await drive(page, -1.0);
    await frames(page, 2);
    const d = await page.evaluate(() => sceneFx.debug());
    assert.equal(d.hummer2d, true, '7: 悍馬用 2D');
    // Task 9：有 WebGL 但悍馬用 2D → 輕震要震畫著悍馬的 #sceneFxCv，不是 #sceneCar3d
    const sk = await page.evaluate(() => { sceneJolt('hummerSlam', ['S']); return { fx: $('#sceneFxCv').getAnimations().length, c3: $('#sceneCar3d').getAnimations().length }; });
    assert.ok(sk.fx > 0 && sk.c3 === 0, `7（T9）: 2D 悍馬輕震震 #sceneFxCv（${JSON.stringify(sk)}）`);
    await engine(page, sweep('A'));
    await drive(page, 0.6);
    await frames(page, 2);
    assert.deepEqual(await smokedIds(page), ['D', 'S'], '7: .smoked 正常');
    const d2 = await page.evaluate(() => sceneFx.debug());
    assert.ok(d2.clouds2d > 0, `7: 2D 煙（${d2.clouds2d}）`);
    await shot(page, 'scene-hummer-warden-fail.png');
    // 刻意讓 car-warden.js 404：那一筆「Failed to load resource」是預期的，其餘不能有
    assert.deepEqual(errors.filter((e) => !/Failed to load resource: net::ERR_FILE_NOT_FOUND/.test(e)), [], '7：無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 8：沒有 WebGL → 2D 悍馬與 2D 煙 ----------------
async function runNoGL() {
  const g = await launchGame(DESKTOP, {
    url: URL0,
    beforeGoto: (page) => page.addInitScript(() => {
      const gc = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...a) {
        if (this.id === 'sceneCar3d' && /^(webgl|webgl2|experimental-webgl)$/.test(type)) return null;
        return gc.call(this, type, ...a);
      };
    }),
  });
  const { page, errors } = g;
  try {
    await settled(page);
    assert.equal(await page.evaluate(() => window.__sceneCar3d), null, '8: 沒有 WebGL');
    await setup(page);
    await engine(page, pre('B'));
    await drive(page, -1.0);
    await frames(page, 2);
    const ink = await page.evaluate(() => { const c = document.getElementById('sceneFxCv'), g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; });
    assert.ok(ink > 2000, `8: 2D 悍馬有畫出來（${ink}）`);
    assert.equal((await page.evaluate(() => sceneFx.debug())).hummer2d, true, '8: hummer2d');
    await engine(page, sweep('B'));
    await drive(page, 0.6);
    await frames(page, 2);
    const d = await page.evaluate(() => sceneFx.debug());
    assert.ok(d.clouds2d > 0, `8: 2D 煙（${d.clouds2d}）`);
    assert.deepEqual(await smokedIds(page), ['D', 'S'], '8: .smoked 正常');
    await shot(page, 'scene-hummer-nogl.png');
    assert.deepEqual(errors, [], '8：無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 9：凍結時鐘 30 幀煙雲不變；跳 2 秒粒子 ≤ 250 ----------------
async function runFreeze() {
  const g = await launchGame(DESKTOP, { url: URL0 });
  const { page, errors } = g;
  try {
    await setup(page);
    await engine(page, pre('B'));
    await waitTex(page);
    await drive(page, -0.5);
    await engine(page, sweep('B'));
    await drive(page, 0.8);
    await frames(page, 2);
    const fr = await page.evaluate(() => new Promise((res) => {
      const c = window.__sceneCar3d, a = JSON.stringify(c._debug.clouds()), p0 = c.stats.particles; let k = 0, same = true;
      const f = () => { same = same && JSON.stringify(c._debug.clouds()) === a && c.stats.particles === p0; if (++k >= 30) res({ same, p0, a }); else requestAnimationFrame(f); };
      requestAnimationFrame(f);
    }));
    assert.ok(fr.same, '9: 凍結 30 幀煙雲與粒子不變');
    await setTau(page, 2.8, 3);
    const p = (await c3(page)).particles;
    console.log('凍結', fr.p0, '跳 2 秒後粒子', p);
    assert.ok(p <= 250, `9: 粒子 ${p} ≤ 250`);
    assert.deepEqual(errors, [], '9：無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 10：減少動態 → 不演車、只有牌面模糊＋靜態煙層，吹散只有音效 ----------------
async function runReduced() {
  const g = await launchGame(DESKTOP, { url: URL0, contextOptions: { reducedMotion: 'reduce' } });
  const { page, errors } = g;
  try {
    await settled(page);
    assert.equal(await page.evaluate(() => window.__sceneCar3d), null, '10: reduced → __sceneCar3d === null');
    await setup(page);
    await watchJolt(page);
    await engine(page, pre('B'));
    await drive(page, -0.5);
    assert.equal(await page.evaluate(() => sceneFx.running()), false, '10: 不演車');
    await engine(page, sweep('B'));
    await drive(page, 0.6);
    await frames(page, 2);
    assert.deepEqual(await smokedIds(page), ['D', 'S'], '10: S、D 被燻');
    // Task 9：減少動態 → 急停不震不晃（沒有任何標記），V8 音效照播
    const rj = await page.evaluate(() => ({ log: window.__jolt.slice(), sfx: window.__sfx.slice() }));
    console.log('reduced 震撼瞬間', JSON.stringify(rj.log), 'sfx', rj.sfx.join(','));
    assert.deepEqual(rj.log, [], '10: 減少動態沒有畫面震／牌堆晃');
    assert.ok(rj.sfx.includes('hummerV8'), '10: 減少動態仍播 hummerV8');
    assert.ok(!rj.sfx.some((k) => k === 'carRev' || k === 'carDrift'), '10: 減少動態看不見車，不出 carRev／carDrift（同跑車）');
    const pc = await page.evaluate(() => ({ c: getComputedStyle(trackOf(0, 'S').pileEl, '::before').content, a: getComputedStyle(trackOf(0, 'A').pileEl, '::before').content, lowq: document.body.classList.contains('low-q') }));
    console.log('reduced ::before', JSON.stringify(pc));
    assert.equal(pc.lowq, false, '10: 不是低畫質');
    assert.notEqual(pc.c, 'none', '10: 被燻的軌有靜態煙層');
    assert.equal((await page.evaluate(() => sceneFx.debug())).clouds2d, 0, '10: 減少動態不畫動態煙');
    assert.ok(await aim(page, 0, 'S'), '10: S 放好目標牌');
    const n0 = await page.evaluate(() => window.__sfx.length);
    await page.evaluate(() => { match.input(0, { type: 'slap', track: 'S' }, clockNow()); });
    await frames(page, 2);
    assert.ok((await page.evaluate((n0) => window.__sfx.slice(n0), n0)).includes('whoosh'), '10: 吹散有音效');
    assert.deepEqual(await smokedIds(page), ['D'], '10: .smoked 少一軌');
    await shot(page, 'scene-hummer-reduced.png');
    assert.deepEqual(errors, [], '10：無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 11：split=pve：NOVA 的兩軌也被燻；NOVA 拍中吹散 ----------------
async function runPve() {
  const g = await launchGame(DESKTOP, { url: URL0 + '&split=pve' });
  const { page, errors } = g;
  try {
    await setup(page, { pve: true });
    assert.ok(await page.evaluate(() => pveSplit()), '11: pve-split 版面');
    await engine(page, pre('A'));
    await waitTex(page);
    await drive(page, -0.5);
    await engine(page, sweep('A'));
    await drive(page, 0.6);
    await frames(page, 2);
    assert.deepEqual(await smokedIds(page, 1), ['D', 'S'], '11: NOVA 的 S、D 有 .smoked');
    assert.deepEqual(await smokedIds(page, 0), ['D', 'S'], '11: 玩家的 S、D 有 .smoked');
    const d = await page.evaluate(() => sceneFx.debug());
    assert.ok(d.clouds2d >= 2, `11: NOVA 側 2D 煙（${d.clouds2d}）`);
    const tags = await page.evaluate(() => { renderRival(); return $('#rvTags').textContent; });
    assert.ok(tags.includes('被燻'), `11: NOVA 面板標被燻（${tags}）`);
    await shot(page, 'scene-hummer-pve.png');
    await page.evaluate(() => {
      const N = match.sides[1], c = N.tops.S, t = clockNow();
      match.input(1, { type: 'slap', p: { id: 'S', card: c, act: 'hit', t, t0: t } }, t);
    });
    const ev = await page.evaluate(() => window.__ev.filter((e) => e.type === 'smokeBlow').map((e) => [e.side, e.track]));
    assert.deepEqual(ev, [[1, 'S']], '11: NOVA 吹散 S');
    await frames(page, 2);
    assert.deepEqual(await smokedIds(page, 1), ['D'], '11: NOVA 的 S 軌 .smoked 消失');
    assert.deepEqual(await smokedIds(page, 0), ['D', 'S'], '11: 玩家側不受影響');
    assert.deepEqual(errors, [], '11：無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 12：網址強制 sceneKind／sceneRoute ----------------
async function runForce() {
  const g = await launchGame(DESKTOP, { url: URL0 + '&sceneKind=smoke&sceneRoute=B' });
  const { page, errors } = g;
  try {
    await settled(page);
    const r = await page.evaluate(() => {
      startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, castChance: 0.0001, skill: 0.0001 });
      const f = match.world.sceneFx;
      return { kinds: f && f.kinds, routes: f && f.routes, meta: recorder && recorder.meta.sceneFx && recorder.meta.sceneFx.kinds };
    });
    console.log('網址強制', JSON.stringify(r));
    assert.ok(r.kinds && r.kinds.length > 0, '12: 有場景小節');
    assert.ok(r.kinds.every((k) => k === 'smoke'), '12: 全是悍馬');
    assert.ok(r.routes.every((k) => k === 'B'), '12: 全是路線 B');
    assert.deepEqual(r.meta, r.kinds, '12: 回放 meta 相同');
    assert.deepEqual(errors, [], '12：無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 13：預告中版面改變（3→4 軌）：路線 B 重算（限速）、車尾仍對準兩軌、draw 不爆 ----------------
async function runLayout() {
  const g = await launchGame(DESKTOP, { url: URL0 });
  const { page, errors } = g;
  try {
    await setup(page, { n: 3 });
    await page.evaluate(() => { window.__tau = -1.8; });
    await engine(page, pre('B'));
    await waitTex(page);
    await drive(page, -1.5);
    await page.evaluate(() => {
      window.__drawMs = []; const d = sceneFx.draw;
      sceneFx.draw = function () { const t0 = performance.now(); try { return d.apply(this, arguments); } finally { window.__drawMs.push(performance.now() - t0); } };
      match.world.tracks.F.active = true; applyLayout();
    });
    await drive(page, -0.2, 0.5); // 過場 1 秒期間 tau 走 0.65 秒
    await frames(page, 2);
    const r = await page.evaluate((ids) => {
      const c = sceneFx.lastCar(), now = performance.now(), L = ids.map((id) => sceneLaneM(trackOf(0, id), now));
      const a = window.__drawMs.slice().sort((x, y) => x - y);
      return { x: c.x, z: c.z, ang: c.ang, xm: (L[0].x + L[1].x) / 2, zm: (L[0].z + L[1].z) / 2, drawMax: a[a.length - 1], drawP95: a[Math.floor(a.length * 0.95)], n: a.length };
    }, TARGETS);
    let d = r.ang + Math.PI - Math.atan2(r.zm - r.z, r.xm - r.x);
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    console.log(`版面改變（3→4 軌）：draw 最大 ${r.drawMax.toFixed(1)}ms、p95 ${r.drawP95.toFixed(2)}ms（${r.n} 幀）；車尾偏差 ${d.toFixed(3)} rad`);
    assert.ok(Math.abs(d) <= 0.2, `13: 版面改變後車尾仍對準兩軌中心（偏差 ${d.toFixed(3)}）`);
    assert.deepEqual(errors, [], '13：無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 效能：預告開始 → 撞擊後 1 秒的平均幀時間（只記錄）----------------
const stats = (iv) => {
  const a = iv.slice(1).sort((x, y) => x - y), n = a.length, avg = a.reduce((x, y) => x + y, 0) / n;
  return { n, avg: +avg.toFixed(2), p95: +a[Math.floor(n * 0.95)].toFixed(1), max: +a[n - 1].toFixed(1), over25: a.filter((x) => x > 25).length };
};
async function runPerf(route) {
  const g = await launchGame(DESKTOP, { url: URL0 });
  const { page, errors } = g;
  try {
    await setup(page);
    await page.evaluate(() => { window.__tau = -1.8; });
    await page.evaluate(() => {
      window.__drawMs = []; const d = sceneFx.draw;
      sceneFx.draw = function () { const t0 = performance.now(); try { return d.apply(this, arguments); } finally { window.__drawMs.push(performance.now() - t0); } };
    });
    await engine(page, pre(route));
    await waitTex(page);
    await frames(page, 10);
    const iv1 = await drive(page, 0);
    await engine(page, sweep(route));
    const iv2 = await drive(page, 1.0);
    const r = stats(iv1.concat(iv2.slice(1)));
    const dm = await page.evaluate(() => { const a = window.__drawMs.slice().sort((x, y) => x - y); return { avg: a.reduce((x, y) => x + y, 0) / a.length, p95: a[Math.floor(a.length * 0.95)], max: a[a.length - 1] }; });
    console.log(`幀時間（悍馬路線 ${route}，預告 → 撞擊後 1 秒）：平均 ${r.avg}ms、p95 ${r.p95}ms、最大 ${r.max}ms、>25ms ${r.over25} 幀／${r.n} 幀；sceneFx.draw 平均 ${dm.avg.toFixed(2)}ms、p95 ${dm.p95.toFixed(2)}ms、最大 ${dm.max.toFixed(1)}ms ${process.env.BA_GPU ? '（BA_GPU=1 實機 GPU）' : '（無頭軟體繪圖，不代表實機）'}`);
    assert.deepEqual(errors, [], '效能：無頁面錯誤');
  } finally { await g.close(); }
}

const RUNS = { routeA: runRouteA, routeB: runRouteB, cleanse: runCleanse, reverse: runReverse, reset: runReset, v8stop: runV8Stop, wardenFail: runWardenFail, nogl: runNoGL,
  freeze: runFreeze, reduced: runReduced, pve: runPve, force: runForce, layout: runLayout, perf: async () => { await runPerf('A'); await runPerf('B'); } };
const only = (process.env.BA_ONLY || '').split(',').filter(Boolean);
for (const [k, f] of Object.entries(RUNS)) {
  if (only.length && !only.includes(k)) continue;
  await f();
  console.log(`${k} OK`);
}
console.log('scene-hummer：' + (only.length ? only.join(',') : '全部') + ' 通過；截圖在 ' + OUT_DIR);
