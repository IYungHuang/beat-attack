// 心臟跳動與心電圖激動度：純畫面的計算，不碰規則。
import test from 'node:test';
import assert from 'node:assert/strict';

await import('../src/ecg.js');
await import('../src/heart3d.js');
const { BA } = globalThis;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} !== ${b}`);

test('heartPulse: 平常每拍跳一次，跳點落在拍上', () => {
  const p = BA.heartPulse;
  near(p(3, false), p(4, false));
  assert.ok(p(3, false) > 0.09, 'strong on the beat');
  assert.ok(p(3.5, false) < p(3, false) * 0.2, 'decayed by the off-beat');
  assert.ok(p(3.25, false) > 0.02, 'still visible a sixteenth later');
});

test('heartPulse: 共振時每拍跳兩次，而且一直有細碎震動', () => {
  const p = BA.heartPulse;
  assert.ok(p(3.5, false) < 0.03);
  assert.ok(p(3.5, true) > 0.09, 'second kick on the off-beat');
  const samples = Array.from({ length: 64 }, (_, i) => p(3 + i / 64, true));
  assert.ok(samples.every((s) => Number.isFinite(s)));
  assert.notEqual(p(3.0625, true), p(3.0625, false), 'live differs between kicks');
});

test('heartPulse: 拍點在歌曲開始前也不出錯', () => {
  const v = BA.heartPulse(-0.25, false);
  assert.ok(Number.isFinite(v) && v >= 0);
});

test('ecg.heat: 得分越快越激動，上限 1', () => {
  const run = (gain) => {
    const h = BA.ecg.heat(); let score = 0, v = 0;
    for (let i = 0; i < 40; i++) { score += gain; v = h.update(i * 0.5, score, 0.5, 400); }
    return v;
  };
  assert.equal(run(0), 0);
  assert.ok(run(100) < run(200) && run(200) < run(300));
  assert.equal(run(5000), 1);
});

test('ecg.heat: 停止得分後回落；扣分不會變負數', () => {
  const h = BA.ecg.heat(); let score = 0, t = 0, high = 0;
  for (let i = 0; i < 40; i++) { score += 300; t = i * 0.5; high = h.update(t, score, 0.5, 400); }
  assert.ok(high > 0.5);
  const later = h.update(t + 0.5 * 9, score, 0.5, 400);
  assert.equal(later, 0, 'quiet after the eight-beat window');
  const hurt = h.update(t + 0.5 * 10, Math.max(0, score - 900), 0.5, 400);
  assert.equal(hurt, 0);
});

test('ecg.heat: 新局 reset 清掉舊分數', () => {
  const h = BA.ecg.heat();
  h.update(1, 9000, 0.5, 400);
  h.reset();
  assert.equal(h.update(0.1, 0, 0.5, 400), 0);
});

test('ecg.density: 越激動波越密', () => {
  assert.equal(BA.ecg.density(0), 1);
  assert.equal(BA.ecg.density(0.5), 2);
  assert.equal(BA.ecg.density(1), 4);
});

test('ecg.wave: 密集時波峰仍夠寬，畫得出來', () => {
  const peak = (n, per) => { let m = 0; for (let u = 0; u < 1; u += 1 / 400) m = Math.max(m, BA.ecg.wave(u, n, per)); return m; };
  assert.ok(peak(1, 1) > 0.9);
  assert.ok(peak(4, 0.67) > 0.8, 'dense spike stays tall');
  // 螢幕一格約 9ms：密集波峰至少跨兩格
  const per = 0.67, sub = per / 4, cell = 0.009 / sub;
  let wide = 0;
  for (let u = 0; u < 1; u += cell) if (BA.ecg.wave(u, 4, per) > 0.4) wide++;
  assert.ok(wide >= 2, `spike spans ${wide} cells`);
});
