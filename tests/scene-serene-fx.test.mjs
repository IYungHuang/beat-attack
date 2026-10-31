// W18c 靜謐演出的純函式（src/sceneSerene.js）：預告進度、光束亮度、粒子初值。畫面圖層另由 tests/browser/scene-serene.mjs 驗。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/sceneSerene.js');

test('sereneStepK：端點與夾值', () => {
  assert.equal(BA.sereneStepK(0, 0, 16), 0);
  assert.equal(BA.sereneStepK(8, 0, 16), 0.5);
  assert.equal(BA.sereneStepK(16, 0, 16), 1);
  assert.equal(BA.sereneStepK(-5, 0, 16), 0);
  assert.equal(BA.sereneStepK(99, 0, 16), 1);
  assert.equal(BA.sereneStepK(3, 5, 5), 0); // to <= from 不除以 0
});

test('sereneBeamLevel：端點為 0／1，且單調遞增', () => {
  assert.equal(BA.sereneBeamLevel(0), 0);
  assert.equal(BA.sereneBeamLevel(1), 1);
  let prev = -1;
  for (let i = 0; i <= 20; i++) { const v = BA.sereneBeamLevel(i / 20); assert.ok(v >= prev, `k=${i / 20}`); prev = v; }
  assert.equal(BA.sereneBeamLevel(-1), 0); assert.equal(BA.sereneBeamLevel(2), 1);
});

test('sereneBurst：同種子同結果、不同種子不同、長度正確、半徑在範圍內', () => {
  const a = BA.sereneBurst(3, 40, 120), b = BA.sereneBurst(3, 40, 120), c = BA.sereneBurst(4, 40, 120);
  assert.equal(a.length, 40 * 4);
  assert.deepEqual(Array.from(a), Array.from(b));
  assert.ok(Array.from(a).some((v, i) => v !== c[i]));
  for (let i = 0; i < 40; i++) assert.ok(Math.hypot(a[i * 4], a[i * 4 + 1]) <= 120 + 1e-6);
});
