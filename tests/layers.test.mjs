import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js');
const BA = require('../src/layers.js');
const T = BA.CONFIG.layers.thresholds;

test('layerLevel thresholds', () => {
  assert.equal(BA.layerLevel(0, T), 0);
  assert.deepEqual(T, [2, 4, 6, 9, 13]);
  assert.equal(BA.layerLevel(1, T), 0);
  assert.equal(BA.layerLevel(3, T), 1);
  assert.equal(BA.layerLevel(4, T), 2);
  assert.equal(BA.layerLevel(13, T), 5);
  assert.equal(BA.layerLevel(14, T), 5);
  assert.equal(BA.layerLevel(999, T), 5);
});

test('layerLevel negative and NaN are 0', () => {
  assert.equal(BA.layerLevel(-1, T), 0);
  assert.equal(BA.layerLevel(NaN, T), 0);
  assert.equal(BA.layerLevel(undefined, T), 0);
});

test('LAYER_DEFS order bottom to top', () => {
  assert.deepEqual(BA.LAYER_DEFS, ['shimmer', 'counter', 'strings', 'choir', 'sparkle']);
});

test('nextBeatTime quantizes up to the next beat', () => {
  // songStart 10, beat 0.5
  assert.equal(BA.nextBeatTime(10.0, 10, 0.5), 10.0);
  assert.equal(BA.nextBeatTime(10.1, 10, 0.5), 10.5);
  assert.equal(BA.nextBeatTime(10.49, 10, 0.5), 10.5);
  assert.equal(BA.nextBeatTime(9.0, 10, 0.5), 10.0, 'before song start -> song start');
});

test('layerDownOrder: top layer first, ~1/5 beat stagger', () => {
  // on = [shimmer, counter, strings] -> strings, counter, shimmer
  const plan = BA.layerDownPlan([true, true, true, false, false], 0.5, 0.2);
  assert.deepEqual(plan.map((p) => p.i), [2, 1, 0]);
  assert.deepEqual(plan.map((p) => +p.delay.toFixed(3)), [0, 0.1, 0.2]);
  const full = BA.layerDownPlan([true, true, true, true, true], 0.5, 0.2);
  assert.deepEqual(full.map((p) => p.i), [4, 3, 2, 1, 0]);
  assert.equal(+full[4].delay.toFixed(3), 0.4);
  assert.deepEqual(BA.layerDownPlan([false, false, false, false, false], 0.5, 0.2), []);
  // stagger is a parameter (fraction of a beat), not hard-coded
  const wide = BA.layerDownPlan([true, true, true, false, false], 0.5, 0.5);
  assert.deepEqual(wide.map((p) => +p.delay.toFixed(3)), [0, 0.25, 0.5]);
});

test('W6e2 layerDrop: 退到「目前層數 − n」的門檻值（D1、Q-F1）', () => {
  const T = [2, 4, 6, 9, 13];
  const cases = [[0, 1, 0], [1, 1, 0], [3, 1, 0], [4, 1, 2], [5, 1, 2], [11, 1, 6], [13, 1, 9], [40, 1, 9], [40, 2, 6], [11, 2, 4], [4, 2, 0], [2, 2, 0]];
  for (const [m, n, want] of cases) assert.equal(BA.layerDrop(m, T, n), want, `meter ${m} drop ${n}`);
});
