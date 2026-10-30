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

// ---- W18a 悍馬重量感（Task 8，設計 §8）：hummerPose 純函式 ----
// input：{ al（縱向加速度，車長／秒²，往車頭為正）, at（橫向加速度，往模型 +Z 為正）, burn（0～1）, phase（燒胎抖動相位 = tau 秒）, len（車長 px） }
// 回傳 { pitch（車頭上揚為正）, roll（同 carPose 的 lean：rotateX(−roll)）, lift（px）, yawJitter（弧度，加在車頭方向上）, state }
const HP = (al, at = 0, burn = 0, phase = 0) => ({ al, at, burn, phase, len: 432 });
function runPose(inputs, dt = 1 / 60) {
  let s = null; const out = [];
  for (const inp of inputs) { const p = BA.hummerPose(s, inp, dt); s = p.state; out.push(p); }
  return out;
}
const crossings = (xs, eps = 0.002) => { let n = 0, sg = 0; for (const x of xs) { if (Math.abs(x) < eps) continue; const g = Math.sign(x); if (sg && g !== sg) n++; sg = g; } return n; };

test('hummerPose：急煞（減速 0.4 秒後歸零）→ 車頭先下沉，之後前後晃 ≥ 2 次才穩（欠阻尼）', () => {
  const inp = [];
  for (let i = 0; i < 24; i++) inp.push(HP(-8));      // 0.4 秒強減速
  for (let i = 0; i < 180; i++) inp.push(HP(0));      // 停住 3 秒
  const ps = runPose(inp).map((p) => p.pitch);
  assert.ok(Math.min(...ps.slice(0, 30)) < -0.03, `煞車時車頭下沉 ${Math.min(...ps.slice(0, 30))}`);
  assert.ok(crossings(ps) >= 2, `pitch 過零 ${crossings(ps)} 次`);
  assert.ok(Math.abs(ps[ps.length - 1]) < 0.002, `3 秒後趨穩 ${ps[ps.length - 1]}`);
});

test('hummerPose：加速 → 車尾下沉（pitch > 0）；減速 → 車頭下沉；轉彎 → 側傾比跑車（±0.1）大', () => {
  const acc = runPose(Array.from({ length: 30 }, () => HP(6)));
  assert.ok(acc[29].pitch > 0.02, `加速 pitch ${acc[29].pitch}`);
  const brk = runPose(Array.from({ length: 30 }, () => HP(-6)));
  assert.ok(brk[29].pitch < -0.02, `減速 pitch ${brk[29].pitch}`);
  const turn = runPose(Array.from({ length: 60 }, () => HP(0, 12)));
  assert.ok(Math.max(...turn.map((p) => p.roll)) > 0.1, `側傾 ${Math.max(...turn.map((p) => p.roll))}`);
  const turnR = runPose(Array.from({ length: 60 }, () => HP(0, -12)));
  assert.ok(Math.min(...turnR.map((p) => p.roll)) < -0.1);
});

test('hummerPose：同輸入結果相同；不改傳入的 state；dt 夾到 0.1；dt = 0（凍結）姿態不變', () => {
  const inp = Array.from({ length: 50 }, (_, i) => HP(i < 20 ? 7 : -5, i % 7 - 3, i > 30 ? 1 : 0, i / 60));
  assert.deepEqual(runPose(inp), runPose(inp));
  const a = BA.hummerPose(null, HP(5), 0.05), st = JSON.stringify(a.state);
  const b = BA.hummerPose(a.state, HP(-5), 0.05);
  assert.equal(JSON.stringify(a.state), st, '不改傳入的 state');
  assert.deepEqual(BA.hummerPose(a.state, HP(-9, 4), 5), BA.hummerPose(a.state, HP(-9, 4), 0.1));
  let s = b.state;
  for (let i = 0; i < 40; i++) { const p = BA.hummerPose(s, HP(-9, 4), 5); s = p.state; for (const k of ['pitch', 'roll', 'lift', 'yawJitter']) assert.ok(Number.isFinite(p[k]) && Math.abs(p[k]) < 1e3, k); }
  const f = BA.hummerPose(b.state, HP(-9, 4, 1, 0.37), 0);
  for (let i = 0; i < 30; i++) assert.deepEqual(BA.hummerPose(b.state, HP(-9, 4, 1, 0.37), 0), f);
  assert.deepEqual(f.state, b.state);
});

test('hummerPose：燒胎 burn = 1 → 車尾左右甩 4～8°、高頻細抖、車尾下蹲；burn = 0 沒有抖動與甩尾', () => {
  const D = Math.PI / 180;
  let ymax = 0, s = null, pit = [];
  for (let i = 0; i < 600; i++) {
    const p = BA.hummerPose(s, HP(0, 0, 1, i / 60), 1 / 60); s = p.state;
    assert.ok(Math.abs(p.yawJitter) <= 8 * D + 1e-12, `yaw ${(p.yawJitter / D).toFixed(2)}°`);
    ymax = Math.max(ymax, Math.abs(p.yawJitter)); pit.push(p.pitch);
  }
  assert.ok(ymax >= 4 * D, `甩尾最大 ${(ymax / D).toFixed(2)}°`);
  const tail = pit.slice(120);
  assert.ok(tail.reduce((a, b) => a + b, 0) / tail.length > 0.01, '燒胎時車尾下蹲（平均 pitch > 0）');
  let flips = 0; for (let i = 2; i < tail.length; i++) if (Math.sign(tail[i] - tail[i - 1]) !== Math.sign(tail[i - 1] - tail[i - 2])) flips++;
  assert.ok(flips > tail.length / 4, `高頻抖動（斜率變號 ${flips} 次）`);
  // 同一個 phase 甩尾掃過兩邊
  const ys = Array.from({ length: 200 }, (_, i) => BA.hummerPose(null, HP(0, 0, 1, i / 100), 0).yawJitter);
  assert.ok(Math.min(...ys) < -3 * D && Math.max(...ys) > 3 * D, '左右來回');
  const z = BA.hummerPose(null, HP(0, 0, 0, 0.73), 1 / 60);
  assert.equal(z.yawJitter, 0); assert.equal(z.pitch, 0); assert.equal(z.roll, 0); assert.equal(z.lift, 0);
});

test('hummerPose：lift 讓最低的輪胎剛好貼地（四輪著地點經 rotateX(−roll)·rotateZ(pitch) 後）', () => {
  const X = 0.32, W = 0.44 * 0.690, L = 432;
  const inp = Array.from({ length: 120 }, (_, i) => HP(i < 40 ? -9 : 6, (i % 30) - 15, 0, i / 60));
  for (const p of runPose(inp)) {
    const ys = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const y1 = sx * X * L * Math.sin(p.pitch), z1 = sz * W * L, r = -p.roll;
      ys.push(p.lift + y1 * Math.cos(r) - z1 * Math.sin(r));
    }
    assert.ok(Math.abs(Math.min(...ys)) < 1e-6, `最低輪 ${Math.min(...ys)}`);
  }
});

// ---- W18a 悍馬震撼瞬間（Task 9，設計 §8「活的燒胎」）：催油節奏共用一條包絡 ----
test('hummerRevEnv：0.6 + 0.4·max(0, sin(2π·2.2·ph))；hummerPose 的細抖用同一條（burn 倍數）', () => {
  assert.equal(BA.hummerRevEnv(0), 0.6);
  assert.ok(Math.abs(BA.hummerRevEnv(0.25 / 2.2) - 1) < 1e-12, '催油峰值');
  assert.ok(Math.abs(BA.hummerRevEnv(0.75 / 2.2) - 0.6) < 1e-12, '低谷');
  for (let i = 0; i < 300; i++) {
    const ph = i / 97, e = BA.hummerRevEnv(ph);
    assert.equal(e, 0.6 + 0.4 * Math.max(0, Math.sin(2 * Math.PI * 2.2 * ph)));
  }
});

test('hummerRevCurve：在 [tau0, tau1] 均勻取 n 點 env(max(0, tau − burn0))；燒胎開始前是怠速 0.6', () => {
  const c = BA.hummerRevCurve(-0.45, 1.2, 0, 34);
  assert.equal(c.length, 34);
  for (let i = 0; i < 34; i++) {
    const tau = -0.45 + 1.65 * i / 33;
    assert.ok(Math.abs(c[i] - BA.hummerRevEnv(Math.max(0, tau))) < 1e-6, `第 ${i} 點`);
  }
  assert.ok(c[0] === Math.fround(0.6) && c.every((v) => v >= 0.59 && v <= 1.0001));
  assert.equal(BA.hummerRevCurve(0, 1, 0, 1).length, 2, 'n 至少 2（setValueCurveAtTime 的下限）');
});

test('燒胎煙跟著催油一陣陣（有 ph 時）：催油那半拍比低谷濃；整數個週期的平均速率與不脈動相近；burn = 0 不取亂數', () => {
  const car = { x: 0, z: 400, ang: Math.PI / 2, slip: 0, len: 600, lights: 1, burn: 1 };
  const P = 1 / 2.2, N = 240, dt = P * 2 / N;   // 2 個整週期（0.91 秒：煙壽命 ≥ 1.8 秒、總數 < 上限 180，活著的數量 = 噴出量）
  const a = BA.carFxSim(5), b = BA.carFxSim(5);
  let hi = 0, lo = 0;
  for (let i = 0; i < N; i++) {
    const ph = i * dt, n0 = a.counts().smoke;
    a.step(Object.assign({}, car, { ph }), dt); b.step(car, dt);
    const d = a.counts().smoke - n0;
    if ((ph % P) < P / 2) hi += d; else lo += d;
  }
  const ca = a.counts().smoke, cb = b.counts().smoke;
  assert.ok(ca < 180 && cb < 180, `沒碰到上限（${ca}、${cb}）`);
  assert.ok(hi > lo * 1.8, `催油半拍 ${hi}、低谷 ${lo}`);
  assert.ok(Math.abs(ca - cb) / cb < 0.12, `平均速率：脈動 ${ca}、不脈動 ${cb}`);
  // burn = 0 帶 ph：序列與跑車一樣不變
  const c = BA.carFxSim(7), d2 = BA.carFxSim(7), CARb = { x: 0, z: 400, ang: 0.3, slip: 0.7, len: 600, lights: 1 };
  for (let i = 0; i < 60; i++) { c.step(Object.assign({}, CARb, { burn: 0, ph: i / 60 }), 1 / 60); d2.step(CARb, 1 / 60); }
  assert.equal(JSON.stringify(c.snapshot()), JSON.stringify(d2.snapshot()));
});
