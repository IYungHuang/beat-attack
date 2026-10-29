// W18a 3D 車：src/sceneCar3d.js 的 Node 可測部分（車長換算、建立失敗回 null、特效模擬的上限與時間規則）。
// 實際畫面（three／WebGL）由瀏覽器測試與人工截圖把關。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/sceneCar3d.js');

test('carLength：讓車高蓋過最大的牌堆離地距離', () => {
  const r = 0.24;
  assert.equal(BA.carLength([118 - (-26)], r), (144 + 12) / r);   // FOUR 版面中間兩軌
  assert.equal(BA.carLength([10], r), 360);                         // 下限
  assert.equal(BA.carLength([400], r), 900);                        // 上限
});

test('沒有 WebGL 時 createSceneCar3d 回 null 不拋錯', () => {
  assert.equal(BA.createSceneCar3d({ canvas: { getContext: () => null }, THREE: {}, model: null, reduced: () => false }), null);
  // 減少動態：連 canvas 都不碰
  assert.equal(BA.createSceneCar3d({ canvas: { getContext: () => { throw new Error('不該呼叫'); } }, THREE: {}, model: {}, reduced: () => true }), null);
});

const CAR = { x: 0, z: 0, ang: 0.3, slip: 0.7, len: 600, lights: 1 };

test('粒子數有上限：大量撞擊與暴衝的 dt 都不會超過池子', () => {
  const sim = BA.carFxSim(7);
  for (let i = 0; i < 40; i++) sim.impact(i * 10, 0, 0.2, true);
  for (let i = 0; i < 300; i++) sim.step(CAR, 5);       // dt 先夾到 0.1
  for (let i = 0; i < 40; i++) sim.impact(i * 10, 0, 0.2, true);
  const c = sim.counts();
  assert.ok(c.smoke <= 90, `煙 ${c.smoke}`);
  assert.ok(c.sparks <= 160, `火花 ${c.sparks}`);
  assert.ok(c.trail <= 40, `尾燈 ${c.trail}`);
  assert.ok(c.sparks > 0 && c.smoke > 0);
});

test('一次撞擊（hit）放 26 顆火花；沒撞到只有小衝擊波', () => {
  const sim = BA.carFxSim(1);
  sim.impact(0, 0, 0.2, true);
  assert.equal(sim.counts().sparks, 26);
  assert.equal(sim.counts().rings, 1);
  assert.equal(sim.counts().flashes, 1);
  const s2 = BA.carFxSim(1);
  s2.impact(0, 0, 0.2, false);
  assert.equal(s2.counts().sparks, 0);
  assert.equal(s2.counts().rings, 1);
  assert.equal(s2.counts().flashes, 0);
  assert.ok(s2.rings[0].r1 < sim.rings[0].r1, '沒撞到的衝擊波比較小');
});

test('dt = 0（暫停）時什麼都不動、不噴新粒子', () => {
  const sim = BA.carFxSim(3);
  for (let i = 0; i < 10; i++) sim.step(CAR, 1 / 60);
  const before = JSON.stringify(sim.snapshot());
  for (let i = 0; i < 30; i++) sim.step(CAR, 0);
  assert.equal(JSON.stringify(sim.snapshot()), before);
});

test('同種子同輸入 → 同結果；clear 後回到初始', () => {
  const run = () => { const s = BA.carFxSim(42); for (let i = 0; i < 30; i++) s.step(CAR, 1 / 60); s.impact(0, 0, 0.2, true); s.step(CAR, 1 / 60); return s; };
  assert.equal(JSON.stringify(run().snapshot()), JSON.stringify(run().snapshot()));
  const s = run(); s.clear();
  assert.equal(s.alive(), false);
  const fresh = BA.carFxSim(42);
  for (let i = 0; i < 30; i++) { s.step(CAR, 1 / 60); fresh.step(CAR, 1 / 60); }
  assert.equal(JSON.stringify(s.snapshot()), JSON.stringify(fresh.snapshot()));
});

test('車離開（car = null）後特效會自然消失', () => {
  const sim = BA.carFxSim(5);
  for (let i = 0; i < 60; i++) sim.step(CAR, 1 / 60);
  sim.impact(0, 0, 0.2, true);
  assert.equal(sim.alive(), true);
  for (let i = 0; i < 60 * 5; i++) sim.step(null, 1 / 60);
  assert.equal(sim.alive(), false);
});
