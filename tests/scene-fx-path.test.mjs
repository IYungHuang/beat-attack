// W18a 跑車路徑（src/sceneFx.js 的 BA.sceneCarPath）：檢查點時間必須嚴格遞增，預告很短（tauStart 接近 −1.0）時也一樣，
// 否則 Hermite 內插會讓車跳一段。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/sceneFx.js');

const P = (T) => ({ tauStart: T, x1: -135, z1: 70, x2: 135, z2: 70, zr: 70, len: 600, ext: { xl: -900, xr: 900, xrf: 900 } });

test('sceneCarPath：各種預告長度下檢查點時間嚴格遞增', () => {
  for (const T of [-1.0, -1.03, -1.07, -1.1, -1.5, -2.5, -4]) {
    const wp = BA.sceneCarPath(P(T));
    for (let i = 1; i < wp.length; i++) assert.ok(wp[i][0] > wp[i - 1][0], `T=${T}: 第 ${i} 點 ${wp[i][0]} ≤ 前一點 ${wp[i - 1][0]}`);
    assert.equal(wp[0][0], T);
  }
});

test('sceneCarPath：長預告時第二次轉向點不變（T + 0.58|T|）', () => {
  const wp = BA.sceneCarPath(P(-2.5));
  assert.ok(Math.abs(wp[3][0] - (-2.5 + 0.58 * 2.5)) < 1e-9);
});
