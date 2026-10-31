// W18c-2 水晶百合點雲預計算（src/sereneCloud.js）：載入時算一次，之後 WebGL 疊層只更新 uniform。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/sceneSerene.js');
const BA = require('../src/sereneCloud.js');
require('../assets/models/prop-lily.js');
const LILY = BA.propModels.LILY;

test('buildLilyCloud：點數、範圍正確', () => {
  const c = BA.buildLilyCloud(LILY, 4000, 7);
  assert.equal(c.n, 4000);
  assert.equal(c.pos.length, 12000);
  for (const k of ['delay', 'lum', 'seed']) assert.equal(c[k].length, 4000);
  for (let i = 0; i < c.n; i++) {
    const y = c.pos[i * 3 + 1];
    assert.ok(y >= -1e-6 && y <= 1 + 1e-6, `y ${y}`);
    assert.ok(c.delay[i] >= 0 && c.delay[i] <= 1, `delay ${c.delay[i]}`);
    assert.ok(c.lum[i] >= 0 && c.lum[i] <= 1);
    assert.ok(c.seed[i] >= 0 && c.seed[i] < 1);
  }
});

test('buildLilyCloud：低處（莖）比高處（花）先長出', () => {
  const c = BA.buildLilyCloud(LILY, 4000, 7);
  let lo = 0, nl = 0, hi = 0, nh = 0;
  for (let i = 0; i < c.n; i++) {
    const y = c.pos[i * 3 + 1];
    if (y < 0.3) { lo += c.delay[i]; nl++; } else if (y > 0.7) { hi += c.delay[i]; nh++; }
  }
  assert.ok(nl > 0 && nh > 0);
  assert.ok(lo / nl < hi / nh, `莖 ${lo / nl} 應小於花 ${hi / nh}`);
});

test('buildLilyCloud：同種子逐位元相同', () => {
  const a = BA.buildLilyCloud(LILY, 2000, 3), b = BA.buildLilyCloud(LILY, 2000, 3);
  assert.deepEqual(Buffer.from(a.pos.buffer), Buffer.from(b.pos.buffer));
  assert.deepEqual(Buffer.from(a.delay.buffer), Buffer.from(b.delay.buffer));
});

test('buildLilyCloud：12000 點 < 150 ms', () => {
  BA.buildLilyCloud(LILY, 500, 1);
  const t = performance.now();
  BA.buildLilyCloud(LILY, 12000, 1);
  const ms = performance.now() - t;
  assert.ok(ms < 150, `${ms.toFixed(1)} ms`);
});
