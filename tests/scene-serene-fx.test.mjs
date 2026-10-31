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

// ---- Task 7：水晶百合 ----
require('../assets/models/prop-lily.js');
const LILY = BA.propModels.LILY;

test('sampleLilyParticles：點數正確、同種子逐位元相同、不同種子至少 5% 點不同、都落在模型包圍盒內', () => {
  const a = BA.sampleLilyParticles(LILY, 2000, 3), b = BA.sampleLilyParticles(LILY, 2000, 3), c = BA.sampleLilyParticles(LILY, 2000, 4);
  assert.equal(a.pos.length, 2000 * 3); assert.equal(a.uv.length, 2000 * 2);
  assert.deepEqual(Array.from(a.pos), Array.from(b.pos)); assert.deepEqual(Array.from(a.uv), Array.from(b.uv));
  let diff = 0; for (let i = 0; i < 2000; i++) if (a.pos[i * 3] !== c.pos[i * 3] || a.pos[i * 3 + 1] !== c.pos[i * 3 + 1]) diff++;
  assert.ok(diff / 2000 >= 0.05, `不同種子只差 ${diff}`);
  const [L, H, W] = LILY.size, eps = 0.01;
  let yMax = 0; for (let i = 0; i < 2000; i++) yMax = Math.max(yMax, a.pos[i * 3 + 1]);
  assert.ok(yMax > 0.9 * H, `模型頂端沒有被量化截斷（y 最大 ${yMax}，高 ${H}）`);
  for (let i = 0; i < 2000; i++) {
    assert.ok(Math.abs(a.pos[i * 3]) <= L / 2 + eps && a.pos[i * 3 + 1] >= -eps && a.pos[i * 3 + 1] <= H + eps && Math.abs(a.pos[i * 3 + 2]) <= W / 2 + eps, `點 ${i}`);
    assert.ok(a.uv[i * 2] >= 0 && a.uv[i * 2] <= 1 && a.uv[i * 2 + 1] >= 0 && a.uv[i * 2 + 1] <= 1);
  }
});

test('lilyGrowK：2 秒內 0→1，單調，夾值', () => {
  assert.equal(BA.lilyGrowK(0), 0); assert.equal(BA.lilyGrowK(2), 1);
  assert.equal(BA.lilyGrowK(-1), 0); assert.equal(BA.lilyGrowK(9), 1);
  let prev = -1; for (let i = 0; i <= 20; i++) { const v = BA.lilyGrowK(i / 10); assert.ok(v >= prev); prev = v; }
});

test('lilyShardPos：端點與弧線（中途在連線上方）', () => {
  const f = [0, 100, 0], t = [200, 100, 0];
  assert.deepEqual(BA.lilyShardPos(f, t, 0), f); assert.deepEqual(BA.lilyShardPos(f, t, 1), t);
  assert.ok(BA.lilyShardPos(f, t, 0.5)[1] < 100, '弧線向上（螢幕 y 較小）');
});

test('lilyPhase：長出 2 秒、展示 2 秒、其後碎裂注入到 landT；landT 之後 done', () => {
  assert.deepEqual(BA.lilyPhase(0, 5), { phase: 'grow', k: 0 });
  assert.equal(BA.lilyPhase(1, 5).phase, 'grow'); assert.equal(BA.lilyPhase(1, 5).k, 0.5);
  assert.equal(BA.lilyPhase(3, 5).phase, 'show');
  assert.equal(BA.lilyPhase(4, 5).phase, 'shatter'); assert.equal(BA.lilyPhase(4, 5).k, 0);
  assert.equal(BA.lilyPhase(4.5, 5).k, 0.5);
  assert.equal(BA.lilyPhase(5.01, 5).phase, 'done');
});
