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
  assert.ok(c.smoke <= 180, `煙 ${c.smoke}`);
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

test('尾燈光帶的最前端每幀都跟著車（高更新率也一樣），長度不隨幀率變', () => {
  for (const hz of [60, 120, 240]) {
    const sim = BA.carFxSim(9);
    let prev = -Infinity;
    for (let i = 0; i < 2 * hz; i++) {
      sim.step({ x: i * 600 / hz, z: 0, ang: 0, slip: 0, len: 600, lights: 1 }, 1 / hz);
      const head = sim.trail[0][0].x;
      assert.ok(head > prev, `${hz}Hz 第 ${i} 幀光帶前端沒有前進`);
      prev = head;
    }
    const tr = sim.trail[0], span = tr[0].x - tr[tr.length - 1].x;
    assert.ok(tr.length <= 40 && span > 0.6 * 600 * 0.85 && span < 0.75 * 600, `${hz}Hz 光帶長 ${span}`);
  }
});

test('胎痕存在時間不隨幀率變（約 1.6 秒）', () => {
  for (const hz of [60, 120, 240]) {
    const sim = BA.carFxSim(9);
    for (let i = 0; i < 3 * hz; i++) sim.step({ x: i * 300 / hz, z: 0, ang: 0, slip: 0.7, len: 600, lights: 1 }, 1 / hz);
    const sk = sim.skids[0], span = sk[sk.length - 1].x - sk[0].x;
    assert.ok(sk.length <= 128 && span > 300 * 1.45 && span < 300 * 1.65, `${hz}Hz 胎痕長 ${span}`);
  }
});

test('carPose：側傾以外側輪胎著地為軸，最低的輪胎剛好貼地、不陷進地板', () => {
  const HALF_W = 0.222;                       // 模型輪胎最外緣（車寬方向，車長 = 1）
  for (const slip of [-2, -0.6, -0.3, 0, 0.3, 0.56, 0.6, 2]) {
    const L = 650, p = BA.carPose({ slip, len: L });
    assert.equal(p.lean, Math.max(-0.1, Math.min(0.1, slip * 0.18)));
    // 車身座標的點 (y, z) 經 rotateX(−lean) 後再抬高 lift：兩側輪胎底 (0, ±HALF_W·L) 的高度
    const ys = [-1, 1].map((s) => p.lift + (0 * Math.cos(-p.lean) - s * HALF_W * L * Math.sin(-p.lean)));
    assert.ok(Math.abs(Math.min(...ys)) < 1e-9, `slip ${slip}：最低輪 ${Math.min(...ys)}`);
    assert.ok(Math.max(...ys) >= 0);
  }
});

test('挑釁甩尾：car.smoke 加大煙量（同樣甩尾角度，煙比較多）', () => {
  const a = BA.carFxSim(5), b = BA.carFxSim(5);
  for (let i = 0; i < 20; i++) { a.step(CAR, 1 / 60); b.step(Object.assign({}, CAR, { smoke: 2.2 }), 1 / 60); }
  assert.ok(b.counts().smoke >= 1.8 * a.counts().smoke, `煙 ${b.counts().smoke} vs ${a.counts().smoke}`);
});

// ---- W18a 悍馬燻煙（Task 5）：煙雲、吹散、燒胎煙 ----
const LN = (id, x) => ({ id, x, z: 70, alpha: 1 });

test('clouds：每軌 10 顆、上限 40；清單移除的軌 0.5 秒內清空；dt = 0 不動', () => {
  const sim = BA.carFxSim(1), L = LN;
  for (let i = 0; i < 30; i++) sim.clouds([L('A', -400), L('S', -135), L('D', 135), L('F', 400), L('X', 600)], 1 / 60);
  assert.ok(sim.counts().clouds <= 40);
  assert.equal(sim.counts().clouds, 40);
  const snap = JSON.stringify(sim.snapshot()); sim.clouds([L('S', -135)], 0); assert.equal(JSON.stringify(sim.snapshot()), snap);
  for (let i = 0; i < 31; i++) sim.clouds([L('S', -135)], 1 / 60);
  assert.equal(sim.counts().clouds, 10);
});

test('clouds：位置在牌堆前方（z + 40～90）、高 0～184、大小是牌堆寬 132 的 0.9～1.4 倍；跟著軌道移動', () => {
  const sim = BA.carFxSim(2);
  sim.clouds([LN('S', -135)], 1 / 60);
  sim.cloud.forEach((c) => {
    assert.ok(c.z >= 70 + 40 && c.z <= 70 + 90, `z ${c.z}`);
    assert.ok(c.h >= 0 && c.h <= 184, `h ${c.h}`);
    assert.ok(c.size >= 0.9 * 132 && c.size <= 1.4 * 132, `size ${c.size}`);
  });
  const xs = sim.cloud.map((c) => c.x);
  sim.clouds([LN('S', 135)], 1 / 60);                 // REVERSE 之類：軌道換位置，煙雲跟著走
  sim.cloud.forEach((c, i) => assert.ok(Math.abs(c.x - (xs[i] + 270)) < 5, `x ${c.x} vs ${xs[i] + 270}`));
  const d = BA.carFxSim(2); d.clouds([LN('S', -135)], 1 / 60);
  assert.deepEqual(d.lanes(), [{ id: 'S', x: -135, z: 70, n: 10 }]);
});

test('blow：該軌 0.5 秒內清空、另一軌不變；吹散後清單裡還有該軌也不重生', () => {
  const sim = BA.carFxSim(4), list = [LN('S', -135), LN('D', 135)];
  for (let i = 0; i < 10; i++) sim.clouds(list, 1 / 60);
  assert.equal(sim.counts().clouds, 20);
  sim.blow('S');
  const before = sim.cloud.filter((c) => c.id === 'S').map((c) => Math.hypot(c.x + 135, c.z - 70));
  sim.clouds(list, 0.1);
  const after = sim.cloud.filter((c) => c.id === 'S').map((c) => Math.hypot(c.x + 135, c.z - 70));
  assert.ok(after.length === 10 && after.every((r, i) => r > before[i] + 40), '吹散：往外飛');
  for (let i = 0; i < 24; i++) sim.clouds(list, 1 / 60);
  assert.equal(sim.cloud.filter((c) => c.id === 'S').length, 0);
  assert.equal(sim.cloud.filter((c) => c.id === 'D').length, 10);
  // 該軌離開清單一次之後，再次被燻就會重新長出來
  sim.clouds([LN('D', 135)], 1 / 60); sim.clouds(list, 1 / 60);
  assert.equal(sim.cloud.filter((c) => c.id === 'S').length, 10);
});

test('burn：同樣 slip = 0，burn 1 會噴煙、burn 0 不噴；煙往 −z（牌堆方向）飄；沒有 burn 的車亂數序列不變', () => {
  const car = { x: 0, z: 400, ang: Math.PI / 2, slip: 0, len: 600, lights: 1 };
  const a = BA.carFxSim(5), b = BA.carFxSim(5), c = BA.carFxSim(5);
  for (let i = 0; i < 60; i++) { a.step(Object.assign({}, car, { burn: 1 }), 1 / 60); b.step(Object.assign({}, car, { burn: 0 }), 1 / 60); c.step(car, 1 / 60); }
  assert.equal(b.counts().smoke, 0);
  assert.ok(a.counts().smoke >= 100, `燒胎煙 ${a.counts().smoke}`);
  assert.ok(a.counts().smoke <= 180);
  assert.ok(a.smoke.every((p) => p.vz < 0), '煙往 −z 飄');
  // 路線 A：車頭沿 x 開（ang 0）時，煙也一樣往 −z（牌堆方向）飄
  const ax = BA.carFxSim(6);
  for (let i = 0; i < 60; i++) ax.step(Object.assign({}, car, { ang: 0, burn: 1 }), 1 / 60);
  assert.ok(ax.counts().smoke >= 100 && ax.smoke.every((p) => p.vz < 0), '沿 x 開：煙往 −z 飄');
  const ax2 = BA.carFxSim(6);
  for (let i = 0; i < 60; i++) ax2.step(Object.assign({}, car, { ang: Math.PI, burn: 1 }), 1 / 60);
  assert.ok(ax2.smoke.every((p) => p.vz < 0), '沿 −x 開：煙往 −z 飄');
  assert.equal(JSON.stringify(b.snapshot()), JSON.stringify(c.snapshot()));
  // 燒胎（burn 1）速率約為挑釁甩尾（smoke 1）的 2.2 倍
  const d = BA.carFxSim(5), e = BA.carFxSim(5);
  for (let i = 0; i < 20; i++) { d.step(Object.assign({}, car, { burn: 1 }), 1 / 60); e.step(Object.assign({}, CAR, { slip: 0.6 }), 1 / 60); }
  const r = d.counts().smoke / e.counts().smoke;
  assert.ok(r >= 1.8 && r <= 2.6, `比例 ${r.toFixed(2)}`);
});

test('沒有 WebGL 時 createSceneCar3d 仍回 null（含帶悍馬模型的參數）；不拋錯', () => {
  const W = { pos: 'AAAA', size: [1, 0.511, 0.69] };
  assert.equal(BA.createSceneCar3d({ canvas: { getContext: () => null }, THREE: { WebGLRenderer: function () {} }, model: W, reduced: () => false }), null);
  assert.equal(BA.createSceneCar3d({ canvas: { getContext: () => null }, THREE: {}, model: null, reduced: () => false }), null);
});

test('carLights：跑車沿用量得的燈位；其他模型依 size 換算（車頭 x +0.5、高 0.55H、左右 ±0.35W）', () => {
  const car = BA.carLights(null);
  assert.deepEqual(car.head, { x: 0.455, y: 0.075, z: 0.135 });
  assert.deepEqual(car.tail, { x: -0.49, y: 0.162, z: 0.155 });
  const h = BA.carLights([1, 0.5, 0.7]);
  assert.deepEqual(h.head, { x: 0.5, y: 0.275, z: 0.35 * 0.7 });
  assert.deepEqual(h.tail, { x: -0.5, y: 0.275, z: 0.35 * 0.7 });
});
