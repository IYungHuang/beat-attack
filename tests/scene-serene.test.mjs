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
