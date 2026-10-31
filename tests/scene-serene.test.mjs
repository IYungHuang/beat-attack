// W18c 靜謐場景（賜福：賜牌／水晶百合）：場景 meta、排程（src/scene.js、src/engine/schedule.js）與引擎規則（match.js sceneAct）。
// 設計：docs/design/w18c-serene-blessing-design.md；計畫：docs/construction/w18c-serene-blessing-plan.md。
// 沒開場景時所有行為必須與以前逐位元相同（另有 tests/browser/match-golden.mjs 把關）。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const f of ['config', 'chart', 'deal', 'judge', 'layers', 'scene']) require(`../src/${f}.js`);
const BA = require('../src/engine/match.js');
require('../src/engine/novaAi.js');
require('../src/engine/schedule.js');
require('../src/replay.js');
const manifest = fs.readFileSync(path.join(root, 'charts/manifest.js'), 'utf8');
for (const f of [...manifest.matchAll(/'([^']+\.js)'/g)].map((m) => m[1])) require(path.join(root, 'charts', f));
const SONGS = Object.values(BA.charts).filter((c) => c.meta);
const seeds = (n) => Array.from({ length: n }, (_, i) => i + 1);
const totalBars = (c) => c.sections.reduce((a, s) => a + s.bars, 0);

// ---- Task 1：meta 與排程 ----
test('sceneLilySteps：依 BPM 換算百合從開始到生效的步數', () => {
  assert.equal(BA.sceneLilySteps(120), 40);
  assert.equal(BA.sceneLilySteps(60), 20);
  assert.equal(BA.sceneLilySteps(200), 67);
});

test('serene meta：kinds 只有 card／lily、routes 全 null、lilySteps 與 BPM 對得上、比例約一半', () => {
  let card = 0, n = 0;
  for (const c of SONGS) for (const s of seeds(50)) {
    const m = BA.sceneFxMeta(c, s, null, 'serene');
    assert.equal(m.scene, 'serene');
    assert.ok(m.kinds.length === m.bars.length && m.bars.length >= 1);
    assert.ok(m.kinds.every((k) => k === 'card' || k === 'lily'));
    assert.ok(m.routes.every((r) => r === null));
    assert.equal(m.lilySteps, BA.sceneLilySteps(c.bpm));
    for (const k of m.kinds) { n++; if (k === 'card') card++; }
  }
  assert.ok(card / n > 0.4 && card / n < 0.6, `card 比例 ${(card / n).toFixed(3)}`);
});

test('lily-lands-before-end：百合生效步一定在曲子結束前（扣掉 margin）', () => {
  for (const c of SONGS) for (const s of seeds(50)) {
    const m = BA.sceneFxMeta(c, s, null, 'serene');
    m.bars.forEach((bar, i) => {
      if (m.kinds[i] !== 'lily') return;
      assert.ok(bar * 16 + m.lilySteps < (totalBars(c) - BA.SCENE_CFG.margin) * 16, `${c.id} seed ${s} bar ${bar}`);
    });
  }
});

test('霓虹與躁動 meta 不變（沒有 lilySteps、輸出與動工前相同）', () => {
  const c = BA.charts.full;
  assert.deepEqual(BA.sceneFxMeta(c, 7), { scene: 'neon', bars: [4, 11, 28, 34], kinds: ['smoke', 'smoke', 'smoke', 'car'], routes: ['B', 'B', 'B', null], seed: 7 });
  assert.deepEqual(BA.sceneFxMeta(c, 7, null, 'dystopia'), { scene: 'dystopia', bars: [4, 11, 28, 34], kinds: ['police', 'police', 'police', 'hack'], routes: [null, null, null, null], seed: 7 });
  for (const s of seeds(50)) {
    assert.deepEqual(BA.sceneFxMeta(c, s), BA.sceneFxMeta(c, s, null, 'neon'));
    assert.ok(!('lilySteps' in BA.sceneFxMeta(c, s)) && !('lilySteps' in BA.sceneFxMeta(c, s, null, 'dystopia')));
  }
});

test('sceneBlessLane：屬於作用中軌道、確定、四軌都會被選到', () => {
  const seen = new Set();
  for (const s of seeds(200)) {
    const a = BA.sceneBlessLane(s, 5, 'ASDF');
    assert.equal(a, BA.sceneBlessLane(s, 5, ['A', 'S', 'D', 'F']));
    assert.ok('ASDF'.includes(a));
    seen.add(a);
  }
  assert.equal(seen.size, 4);
  for (const s of seeds(20)) assert.ok('SD'.includes(BA.sceneBlessLane(s, 9, 'SD')));
});

export function build(seed, chart, { sceneFx, nova = true, loadout = ['FOG'], side } = {}) {
  const plan = BA.planDeals(chart, { gapMs: 800, maxEmptyMs: 1250, holdSteps: BA.CONFIG.linkHoldSteps });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed, mode: 'song', kind: 'match' });
  const deck = BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  env.deck = () => deck;
  const m = BA.createMatch({ env, loadout, init: { ...(side ? { side } : {}), nova: { on: nova }, ai: { skill: 0.78, castChance: 0, harmChance: 0.5, delayMin: 0.25, delayMax: 0.65 } } });
  m.world.dealPlan = plan; m.world.laneGapSteps = 4;
  if (sceneFx) m.world.sceneFx = sceneFx;
  return { m, env };
}

test('scheduleRules serene：預告、開演、生效步與順序', () => {
  const chart = BA.charts.full;
  for (const seed of [1, 7, 4242]) {
    const meta = BA.sceneFxMeta(chart, seed, null, 'serene');
    const { m, env } = build(seed, chart, { sceneFx: meta });
    const evs = [], STEP = env.step(), total = env.totalSteps;
    for (let step = 0; step < total; step++) {
      BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step, t: step * STEP, novaOn: true, push: (e) => evs.push({ ...e, step }) });
    }
    meta.bars.forEach((bar, i) => {
      const kind = meta.kinds[i];
      const pre = evs.filter((e) => e.type === 'scenePreview' && e.bar === bar);
      assert.equal(pre.length, 1);
      assert.equal(pre[0].step, (bar - 1) * 16);
      assert.equal(pre[0].kind, kind);
      assert.equal(pre[0].tracks.length, kind === 'card' ? 1 : 0);
      if (kind === 'card') assert.ok(env.secOfBar(bar).tracks.includes(pre[0].tracks[0]));
      const sw = evs.filter((e) => e.type === 'sceneSweep' && e.bar === bar);
      assert.equal(sw.length, 1);
      assert.equal(sw[0].step, bar * 16);
      assert.deepEqual(sw[0].tracks, []);
      const act = evs.filter((e) => e.type === 'sceneAct' && e.bar === bar);
      assert.equal(act.length, 1);
      assert.equal(act[0].kind, kind);
      assert.equal(act[0].step, kind === 'card' ? bar * 16 + BA.SCENE_CFG.actStep.card : bar * 16 + meta.lilySteps);
      // 同一步的 deal／rdeal 先於 sceneAct
      const idxAct = evs.indexOf(act[0]);
      evs.forEach((e, k) => { if ((e.type === 'deal' || e.type === 'rdeal') && e.step === act[0].step) assert.ok(k < idxAct); });
    });
    assert.equal(evs.filter((e) => e.type === 'sceneAct').length, meta.bars.length);
  }
});

test('force：sceneFxMeta 的 kind 強制', () => {
  assert.ok(BA.sceneFxMeta(BA.charts.full, 5, { kind: 'lily' }, 'serene').kinds.every((k) => k === 'lily'));
  assert.ok(BA.sceneFxMeta(BA.charts.full, 5, { kind: 'card' }, 'serene').kinds.every((k) => k === 'card'));
});

// ================= Task 2：賜牌（直接擺牌，送 sceneAct） =================
const chart = BA.charts.full;
const mkCard = (o = {}) => ({ num: 3, color: 'RED', sym: '●', trap: false, fx: null, joker: false, slapped: false, t0: 0, step: 0, ...o });
function mk({ seed = 7, nova = true, ids = ['A', 'S', 'D', 'F'], law = 'SEVEN', kind = 'card', deck = false } = {}) {
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed });
  if (deck) { // 要走真的 deal()（dealNow）時才接牌堆
    const plan = BA.planDeals(chart, { gapMs: 800, maxEmptyMs: 1250, holdSteps: BA.CONFIG.linkHoldSteps });
    const dk = BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
    env.deck = () => dk;
  }
  const m = BA.createMatch({ env, loadout: [], init: { nova: { on: nova }, ai: { skill: 0, castChance: 0, harmChance: 0, delayMin: 9, delayMax: 9 } } });
  ids.forEach((id) => { m.world.tracks[id].active = true; });
  m.world.law = law;
  m.world.sceneFx = BA.sceneFxMeta(chart, seed, { kind }, 'serene');
  const events = [];
  m.on((e) => events.push(e));
  const act = (k = kind, bar = 10) => {
    const st = bar * 16 + (k === 'card' ? BA.SCENE_CFG.actStep.card : m.world.sceneFx.lilySteps), t = st * env.step();
    m.enqueue({ t, type: 'sceneAct', bar, kind: k });
    m.advance(t);
    return t;
  };
  return { m, env, events, act, P: m.sides[0], N: m.sides[1], lane: BA.sceneBlessLane(seed, 10, env.secOfBar(10).tracks) };
}
const put = (m, si, id, o) => { const c = mkCard(o); m.place(si, id, null, c); return c; };
const last = (events, type) => events.filter((e) => e.type === type).pop();
const fill = (m, o = {}) => { [0, 1].forEach((si) => ['A', 'S', 'D', 'F'].forEach((id) => put(m, si, id, o))); };

test('card-picks-preview-lane：預告軌的頂牌變成當前法則的目標牌，其他牌不變，雙方同一軌', () => {
  const { m, act, events, lane } = mk();
  fill(m);
  act('card');
  const e = last(events, 'sceneBless');
  assert.equal(e.kind, 'card'); assert.deepEqual(e.fizzled, []);
  assert.deepEqual(e.lanes, { 0: lane, 1: lane });
  for (const si of [0, 1]) for (const id of ['A', 'S', 'D', 'F']) {
    const c = m.sides[si].tops[id];
    if (id === lane) { assert.equal(c.num, 7); assert.equal(c.blessed, true); assert.equal(m.cardIsTarget(c, null), true); }
    else { assert.equal(c.num, 3); assert.ok(!('blessed' in c)); }
  }
});

test('card-fallback-adjacent：預告軌的頂牌不符合時改選相鄰最近軌（距離相同取前者）', () => {
  for (const bad of [{ trap: true }, { joker: true, num: 0, color: 'JOKER' }, { banned: true }, { slapped: true }, { num: 7 }]) {
    const { m, act, events, lane } = mk();
    fill(m);
    put(m, 0, lane, bad); put(m, 1, lane, bad);
    act('card');
    const ids = ['A', 'S', 'D', 'F'], k = ids.indexOf(lane);
    const want = [k - 1, k + 1].filter((j) => j >= 0 && j < 4).map((j) => ids[j])[0];
    const e = last(events, 'sceneBless');
    assert.deepEqual(e.lanes, { 0: want, 1: want }, JSON.stringify(bad));
    assert.equal(m.sides[0].tops[want].blessed, true);
  }
});

test('card-fizzle-when-none：全軌都不符合 → 該側落空，沒有任何牌多出 blessed', () => {
  const { m, act, events } = mk();
  fill(m, { trap: true });
  act('card');
  const e = last(events, 'sceneBless');
  assert.deepEqual(e.lanes, {}); assert.deepEqual(e.fizzled.sort(), [0, 1]);
  for (const S of m.sides) for (const c of Object.values(S.tops)) assert.ok(!('blessed' in c));
});

test('card-act-time-law：以降臨當下的法則為準；法則為空則落空', () => {
  const a = mk({ law: 'SEVEN' }); fill(a.m); a.m.world.law = 'STAR'; a.act('card');
  assert.equal(a.m.sides[0].tops[a.lane].sym, '★');
  const b = mk(); fill(b.m); b.m.world.law = null; b.act('card');
  assert.deepEqual(last(b.events, 'sceneBless').fizzled.sort(), [0, 1]);
});

test('card-hit-energy：玩家拍中被賜福的牌，能量比拍中同樣的普通目標牌多 cardEnergy；沒拍不扣分', () => {
  const run = (bless) => {
    const { m, act, P, lane } = mk({ nova: false });
    fill(m);
    if (bless) { act('card'); } else { put(m, 0, lane, { num: 7 }); }
    P.energy = 40;
    const c = P.tops[lane]; c.t0 = 0;
    m.input(0, { type: 'slap', track: lane }, 0.1);
    return { energy: P.energy, score: P.score, combo: P.combo };
  };
  const a = run(true), b = run(false);
  assert.equal(a.score, b.score); assert.equal(a.combo, b.combo);
  assert.equal(a.energy - b.energy, BA.SCENE_CFG.cardEnergy);
});

test('card-miss-no-penalty：被賜福的牌沒拍就被新牌蓋過 → misses 與連擊不變（對照：沒賜福的目標牌會記漏拍）；NOVA 側同樣不斷連擊', () => {
  const run = (bless) => {
    const { m, P, N, env, act, lane } = mk({ deck: true });
    fill(m);
    if (bless) act('card'); else { put(m, 0, lane, { num: 7 }); put(m, 1, lane, { num: 7 }); }
    P.combo = 4; N.combo = 4;
    const st = 10 * 16 + 8, t = st * env.step();
    m.dealNow(0, lane, st, t, t);
    m.dealNow(1, lane, st, t, t);
    return { p: [P.misses, P.combo], n: [N.combo] };
  };
  assert.deepEqual(run(false), { p: [1, 0], n: [0] }, '對照組：普通目標牌沒拍就被蓋過＝漏拍');
  assert.deepEqual(run(true), { p: [0, 4], n: [4] });
});

test('card-nova-hit-energy：NOVA 拍中被賜福的牌也多得 cardEnergy', () => {
  const run = (bless) => {
    const { m, act, N, lane } = mk();
    fill(m);
    if (bless) act('card'); else put(m, 1, lane, { num: 7 });
    N.energy = 40; N.pending.push({ t: 0.1, t0: 0, id: lane, card: N.tops[lane], act: 'hit' });
    m.aiTick(1);
    return N.energy;
  };
  assert.equal(run(true) - run(false), BA.SCENE_CFG.cardEnergy);
});

test('card-skips：時停中的一側、沒開的 NOVA 不被賜福', () => {
  const a = mk(); fill(a.m); a.N.stopUntil = 10 * 16 + 100; a.act('card');
  assert.ok(!('blessed' in a.N.tops.A) && a.m.sides[0].tops[a.lane].blessed === true);
  assert.deepEqual(last(a.events, 'sceneBless').lanes, { 0: a.lane });
  const b = mk({ nova: false }); fill(b.m); b.act('card');
  assert.ok(!('blessed' in b.N.tops.A) && !('blessed' in b.N.tops.S));
});

test('no-scene-no-keys：不開場景跑完一首，tops 與 snapshot 沒有 blessed 鍵', () => {
  const { m, env } = build(7, chart, {});
  const STEP = env.step(), total = env.totalSteps;
  for (let step = 0; step < total + 16; step++) {
    const t = step * STEP;
    if (step < total) BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step, t, novaOn: true, push: (e) => m.enqueue(e) });
    m.advance(t);
    for (const S of m.sides) for (const c of Object.values(S.tops)) if (c) assert.ok(!('blessed' in c));
  }
  assert.ok(!JSON.stringify(m.snapshot()).includes('blessed'));
});
