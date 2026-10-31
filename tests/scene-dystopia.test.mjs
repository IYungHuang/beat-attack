// W18b 躁動場景事件（駭客／警察）：場景 meta（src/scene.js）、排程（schedule.js sceneAct）與引擎規則（match.js）。
// 設計：docs/design/w18b-dystopia-hacker-police-design.md；施工：docs/construction/w18b-dystopia-plan.md。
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

test('sceneFxMeta 躁動：scene、kinds 只有 hack／police、routes 全 null、bars 與霓虹相同', () => {
  for (const c of SONGS) for (const s of seeds(50)) {
    const m = BA.sceneFxMeta(c, s, null, 'dystopia');
    assert.equal(m.scene, 'dystopia');
    assert.ok(m.kinds.every((k) => k === 'hack' || k === 'police'), `${c.id}/${s}`);
    assert.ok(m.routes.every((r) => r === null));
    assert.deepEqual(m.bars, BA.sceneBars(c, s));
  }
});

test('霓虹 meta 不變：省略 scene＝neon，且與改動前量下來的結果相同', () => {
  for (const c of SONGS) for (const s of seeds(50)) {
    const m = BA.sceneFxMeta(c, s);
    assert.equal(m.scene, 'neon');
    assert.deepEqual(m, BA.sceneFxMeta(c, s, null, 'neon'));
    assert.deepEqual(BA.sceneKinds(c, s), BA.sceneKinds(c, s, 'neon'));
  }
  // 改動前（git stash）量下來的寫死值
  const base = {
    full1: [['smoke', 'smoke', 'smoke', 'car'], ['B', 'B', 'B', null]],
    full7: [['smoke', 'smoke', 'smoke', 'car'], ['B', 'B', 'B', null]],
    full4242: [['smoke', 'car', 'car', 'smoke'], ['B', null, null, 'B']],
    echo1: [['smoke', 'car', 'smoke', 'car'], ['B', null, 'B', null]],
    echo7: [['car', 'smoke', 'car', 'smoke'], [null, 'B', null, 'B']],
    echo4242: [['smoke', 'car', 'smoke', 'car'], ['B', null, 'B', null]],
  };
  for (const [k, [kinds, routes]] of Object.entries(base)) {
    const id = k.startsWith('full') ? 'full' : 'echo', seed = Number(k.slice(id.length));
    const m = BA.sceneFxMeta(BA.charts[id], seed);
    assert.deepEqual(m.kinds, kinds, k); assert.deepEqual(m.routes, routes, k);
  }
  assert.deepEqual(BA.SCENE_KINDS, BA.SCENES.neon.kinds);
  assert.equal(BA.SCENE_CFG.kindWeights, BA.SCENES.neon.weights);
});

test('躁動比例約一半', () => {
  let hack = 0, n = 0;
  for (const c of SONGS) for (const s of seeds(200)) for (const k of BA.sceneFxMeta(c, s, null, 'dystopia').kinds) { n++; if (k === 'hack') hack++; }
  assert.ok(hack / n > 0.4 && hack / n < 0.6, `hack 比例 ${(hack / n).toFixed(3)}`);
});

// ---- 引擎：照 tests/scene-fx.test.mjs 的作法推進（scheduleRules → enqueue → advance） ----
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

test('scheduleRules 躁動：每個事件小節第 0 步一個 sceneSweep、actStep 一個 sceneAct、沒有 scenePreview', () => {
  const chart = BA.charts.full;
  for (const seed of [1, 7, 4242]) {
    const meta = BA.sceneFxMeta(chart, seed, null, 'dystopia');
    const { m, env } = build(seed, chart, { sceneFx: meta });
    const evs = [], STEP = env.step(), total = env.totalSteps;
    for (let step = 0; step < total; step++) {
      BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step, t: step * STEP, novaOn: true, push: (e) => evs.push({ ...e, step }) });
    }
    assert.equal(evs.filter((e) => e.type === 'scenePreview').length, 0);
    const sweeps = evs.filter((e) => e.type === 'sceneSweep'), acts = evs.filter((e) => e.type === 'sceneAct');
    assert.equal(sweeps.length, meta.bars.length); assert.equal(acts.length, meta.bars.length);
    meta.bars.forEach((bar, i) => {
      const kind = meta.kinds[i];
      assert.deepEqual(sweeps[i].tracks, []); assert.equal(sweeps[i].kind, kind); assert.equal(sweeps[i].step, bar * 16);
      assert.equal(acts[i].kind, kind); assert.equal(acts[i].bar, bar); assert.equal(acts[i].step, bar * 16 + BA.SCENE_CFG.actStep[kind]);
    });
  }
});

test('force：sceneFxMeta(…{ kind: police }, dystopia) 全是 police', () => {
  assert.ok(BA.sceneFxMeta(BA.charts.full, 5, { kind: 'police' }, 'dystopia').kinds.every((k) => k === 'police'));
});
