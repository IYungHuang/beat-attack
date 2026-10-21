// W6f：輸出延遲補償與校正（src/latency.js）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/latency.js');
const L = BA.latency;
const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };

test('預設 0、鍵為 ba.latencyMs（Q-G8）、範圍 −100…400（Q-G7）', () => {
  const s = store();
  assert.equal(L.KEY, 'ba.latencyMs');
  assert.equal(L.load(s), 0);
  assert.equal(L.save(s, 123.4), 123); assert.equal(L.load(s), 123); assert.equal(s.m.get('ba.latencyMs'), '123');
  assert.equal(L.save(s, 999), 400); assert.equal(L.save(s, -500), -100);
  s.setItem(L.KEY, 'abc'); assert.equal(L.load(s), 0);
  assert.equal(L.load(null), 0);
});

test('自動補償預設開，可關（Q-G5）', () => {
  const s = store();
  assert.equal(L.loadAuto(s), true);
  L.saveAuto(s, false); assert.equal(L.loadAuto(s), false);
});

test('outSec：outputLatency → baseLatency → 0，加手動值；自動關閉只剩手動值', () => {
  assert.equal(L.outSec({ outputLatency: 0.04, baseLatency: 0.01 }, 20, true), 0.06);
  assert.equal(L.outSec({ outputLatency: 0, baseLatency: 0.01 }, 0, true), 0.01);
  assert.equal(L.outSec({}, 0, true), 0);
  assert.equal(L.outSec({ outputLatency: 0.04 }, 20, false), 0.02);
  assert.equal(L.outSec(null, 0, true), 0);
});

test('calibrate：丟前 4 拍、中位數、扣掉自動補償；離群值不影響', () => {
  const beats = Array.from({ length: 16 }, (_, i) => 1 + i * 0.5);
  const presses = beats.map((b, i) => b + (i < 4 ? 0.2 : 0.09) + (i === 10 ? 0.15 : 0));
  const r = L.calibrate(beats, presses, 40);
  assert.equal(r.ok, true); assert.equal(r.n, 12);
  assert.ok(Math.abs(r.median - 90) < 1e-6); assert.equal(r.ms, 50);
});

test('calibrate：按太少或超出範圍 → 不採用', () => {
  const beats = Array.from({ length: 16 }, (_, i) => i * 0.5);
  assert.equal(L.calibrate(beats, [beats[5] + 0.05, beats[6] + 0.05], 0).ok, false);
  const late = beats.map((b) => b + 0.24); // 240 ms 偏差；自動補償 −200（不合理）→ 440 超出
  const r = L.calibrate(beats, late, -200);
  assert.equal(r.ok, false); assert.equal(r.reason, 'range');
});
