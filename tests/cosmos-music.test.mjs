// 開場音樂的循環接縫：計算兩個音軌的音量。純播放層。
import test from 'node:test';
import assert from 'node:assert/strict';

await import('../src/cosmos.js');
const { loopGains, LOOP } = globalThis.BA.cosmos;

test('循環段：開頭之前與交叉淡化之前，只有目前這一軌', () => {
  assert.deepEqual(loopGains(0), { cur: 1, next: 0, swap: false });
  assert.deepEqual(loopGains(LOOP.end - LOOP.fade - 0.01), { cur: 1, next: 0, swap: false });
});

test('交叉淡化：等功率，音量不會中途掉一截', () => {
  for (let k = 0; k <= 1.0001; k += 0.1) {
    const { cur, next } = loopGains(LOOP.end - LOOP.fade + LOOP.fade * Math.min(k, 1) - 1e-6);
    assert.ok(Math.abs(cur * cur + next * next - 1) < 1e-3);
  }
  const mid = loopGains(LOOP.end - LOOP.fade / 2);
  assert.ok(mid.cur > 0.6 && mid.cur < 0.8);
});

test('淡化結束就換軌，超過結尾也不會重複換或出現負值', () => {
  assert.equal(loopGains(LOOP.end).swap, true);
  const after = loopGains(LOOP.end + 3);
  assert.equal(after.swap, true);
  assert.equal(after.cur, 0);
  assert.equal(after.next, 1);
});

test('循環段避開音檔頭尾：開頭的淡入與結尾的急收都不進循環', () => {
  assert.ok(LOOP.start >= 8);
  assert.ok(LOOP.end <= 165);
  assert.ok(LOOP.end - LOOP.start > 120);
});
