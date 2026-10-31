// W18b FORBIDDEN 印章的「缺墨遮罩」（純函式）：確定性、不憑空長墨、墨重（保留大部分墨）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/forbiddenStamp.js');
const W = 300, H = 120;
const solid = () => new Uint8Array(W * H).fill(255);
const frac = (a) => a.reduce((n, v) => n + (v ? 1 : 0), 0) / a.length;

test('同種子同結果、不同種子不同', () => {
  const a = BA.stampDistress(solid(), W, H, 3), b = BA.stampDistress(solid(), W, H, 3), c = BA.stampDistress(solid(), W, H, 4);
  assert.deepEqual(a, b);
  let diff = 0; for (let i = 0; i < a.length; i++) if ((a[i] > 0) !== (c[i] > 0)) diff++;
  assert.ok(diff / a.length >= 0.05, `只有 ${(diff / a.length * 100).toFixed(1)}% 不同`);
});
test('不憑空長墨：alpha 為 0 的像素輸出仍為 0', () => {
  const src = new Uint8Array(W * H); for (let y = 30; y < 90; y++) for (let x = 40; x < 260; x++) src[y * W + x] = 255;
  const out = BA.stampDistress(src, W, H, 9);
  for (let i = 0; i < src.length; i++) if (!src[i]) assert.equal(out[i], 0);
  assert.ok(frac(out) > 0);
});
test('墨重：實心矩形保留 55%～90% 的墨，且不超過原本的 alpha', () => {
  for (const seed of [1, 2, 3, 4, 5, 77]) {
    const out = BA.stampDistress(solid(), W, H, seed), f = frac(out);
    assert.ok(f > 0.55 && f < 0.9, `seed ${seed}: 保留 ${f.toFixed(3)}`);
    assert.ok(out.every((v) => v <= 255));
  }
});
test('墨不打折：留下的像素保留原本的 alpha（斑駁是洞，不是把墨調淡；半透明的紅疊在牌面上會變黃褐）', () => {
  const src = solid(); src[5] = 200;
  const out = BA.stampDistress(src, W, H, 5);
  for (let i = 0; i < out.length; i++) if (out[i]) assert.equal(out[i], src[i]);
});
