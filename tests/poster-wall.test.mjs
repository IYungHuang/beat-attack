// 海報牆：從 CSS transform 讀出旋轉與縮放，紙才能對齊 DOM 按鈕。純計算。
import test from 'node:test';
import assert from 'node:assert/strict';

await import('../src/posterWall.js');
const { poseOf } = globalThis.BA.posterWall;

test('poseOf: 沒有 transform 時不轉不縮', () => {
  assert.deepEqual(poseOf('none'), { angle: 0, scale: 1 });
  assert.deepEqual(poseOf(''), { angle: 0, scale: 1 });
});

test('poseOf: 讀出旋轉角與縮放', () => {
  const a = 12 * Math.PI / 180, s = 1.05;
  const p = poseOf(`matrix(${s * Math.cos(a)}, ${s * Math.sin(a)}, ${-s * Math.sin(a)}, ${s * Math.cos(a)}, 10, -4)`);
  assert.ok(Math.abs(p.angle - a) < 1e-6);
  assert.ok(Math.abs(p.scale - s) < 1e-6);
});
