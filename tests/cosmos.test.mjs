// 開場遠鏡頭：鏡頭與馬賽克的計算。純畫面。
import test from 'node:test';
import assert from 'node:assert/strict';

await import('../src/cosmos.js');
const { cosmos } = globalThis.BA;

test('三個可選天體對應三個場景，太陽不可選', () => {
  assert.deepEqual(cosmos.BODIES.map((b) => [b.id, b.theme]), [['earth', 'dystopia'], ['ring', 'neon'], ['moon', 'white']]);
});

test('flyEase: 從 0 到 1 單調前進，不回彈；起步慢', () => {
  assert.equal(cosmos.flyEase(0), 0);
  assert.equal(cosmos.flyEase(1), 1);
  let prev = -1;
  for (let p = 0; p <= 1.0001; p += 0.02) {
    const v = cosmos.flyEase(Math.min(p, 1));
    assert.ok(v >= prev);
    prev = v;
  }
  assert.ok(cosmos.flyEase(0.3) < 0.12, 'slow start');
});

test('fovFor: 橫向固定 40°；越窄的螢幕垂直視角越大', () => {
  assert.equal(cosmos.fovFor(16 / 9), 40);
  assert.equal(cosmos.fovFor(1.45), 40);
  assert.ok(cosmos.fovFor(390 / 780) > 80);
  assert.ok(cosmos.fovFor(390 / 780) < 180);
});

test('cell: 前段清楚；後段方格變大，銜接點最粗；揭開時回到原圖', () => {
  assert.equal(cosmos.cellIn(0), 1);
  assert.equal(cosmos.cellIn(0.6), 1);
  assert.ok(cosmos.cellIn(0.9) > 4);
  assert.equal(cosmos.cellIn(1), cosmos.MAX_CELL);
  assert.equal(cosmos.cellOut(0), cosmos.MAX_CELL);
  assert.equal(cosmos.cellOut(1), 1);
  assert.ok(cosmos.cellOut(0.5) < cosmos.MAX_CELL);
});

test('distToPath: 點到折線的距離，用來判定滑鼠是否在環上', () => {
  const path = [[0, 0], [100, 0], [100, 100]];
  assert.equal(cosmos.distToPath(50, 10, path), 10);
  assert.equal(cosmos.distToPath(120, 50, path), 20);
  assert.equal(cosmos.distToPath(100, 0, path), 0);
  assert.equal(Math.round(cosmos.distToPath(-30, -40, path)), 50);
  assert.equal(cosmos.distToPath(0, 0, []), Infinity);
});
