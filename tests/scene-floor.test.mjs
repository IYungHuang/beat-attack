// W18a 3D 車：地板投影（src/sceneFloor.js）。重現 CSS 透視：#viewport perspective → #scaler（位移＋scale）→ #camera（zoom／tilt／yaw）。
// 這裡只驗數學本身（原點、透視放大、scale 中心、tilt 方向、matrices 與 project 一致）；和瀏覽器實際排版的對齊由 tests/browser/scene-floor.mjs 把關。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/sceneFloor.js');
const F = BA.sceneFloor;

const near = (a, b, eps = 0.01) => Math.abs(a - b) <= eps;
const st0 = { vw: 1280, vh: 800, persp: 1100, ox: 640, oy: 288, sx: 640, sy: 432, scale: 1, zoom: 0, tilt: 0, yaw: 0 };

// 照 three 的慣例：clip = proj * view * [x,y,z,1]（column-major），NDC y 朝上 → viewport px（y 朝下）
function viaMatrices(m, st, x, y, z) {
  const mul = (M, v) => [0, 1, 2, 3].map((r) => M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r] * v[3]);
  const c = mul(m.proj, mul(m.view, [x, y, z, 1]));
  const nx = c[0] / c[3], ny = c[1] / c[3];
  return { x: (nx + 1) / 2 * st.vw, y: (1 - ny) / 2 * st.vh, w: c[3], nz: c[2] / c[3] };
}

test('FLOOR_Y 是 210', () => { assert.equal(F.FLOOR_Y, 210); });
test('原點投影到 #scaler 原點', () => { const p = F.project(st0, 0, 0, 0); assert.ok(near(p.x, 640) && near(p.y, 432)); assert.ok(near(p.w, 1)); });
test('z 往鏡頭靠近會放大（相對透視原點）', () => {
  const a = F.project(st0, 100, 0, 0), b = F.project(st0, 100, 0, 550);
  assert.ok(near(b.x - 640, (a.x - 640) * 2, 0.5));          // d/(d-z) = 1100/550 = 2
});
test('scale 以 #scaler 原點為中心', () => { const p = F.project({ ...st0, scale: 0.5 }, 200, 0, 0); assert.ok(near(p.x, 740)); });
test('scale 是 CSS 的 2D scale：z 不縮放', () => {
  const st = { ...st0, scale: 0.5 }, p = F.project(st, 100, 0, 550);
  assert.ok(near(p.w, 0.5));                                   // (1100-550)/1100，z 沒有被乘上 0.5
  assert.ok(near(p.x, 640 + 50 * 2, 0.01));
});
test('tilt 讓地板遠處往上縮', () => {
  const st = { ...st0, tilt: 9 }, near1 = F.project(st, 0, 210, 200), far = F.project(st, 0, 210, -800);
  assert.ok(far.y < near1.y);
});
test('yaw 正值讓前方（z>0）的點往右（CSS rotateY 規格）', () => {
  const p = F.project({ ...st0, yaw: 10 }, 0, 0, 300);
  assert.ok(p.x > 640);
});
test('matrices 與 project 一致', () => {
  const st = { ...st0, tilt: 9, yaw: 3, zoom: -40, scale: 0.9 };
  const m = F.matrices(st);
  assert.equal(m.view.length, 16); assert.equal(m.proj.length, 16);
  for (const [x, y, z] of [[0, 210, 0], [-400, 210, -60], [400, 210, 300], [135, -26, 70]]) {
    const p = F.project(st, x, y, z), q = viaMatrices(m, st, x, y, z);
    assert.ok(near(p.x, q.x, 0.01) && near(p.y, q.y, 0.01), `${[x, y, z]}: ${p.x},${p.y} vs ${q.x},${q.y}`);
    assert.ok(q.w > 0 && q.nz > -1 && q.nz < 1, `${[x, y, z]} 在 near／far 之間`);
  }
});
test('matrices：透視原點偏移（pve-split 35%）也一致', () => {
  const st = { ...st0, ox: 448, sx: 448, tilt: 6, yaw: -2, zoom: 30, scale: 0.75 };
  const m = F.matrices(st);
  for (const [x, y, z] of [[-900, 210, -300], [900, 210, 250], [0, 0, 0]]) {
    const p = F.project(st, x, y, z), q = viaMatrices(m, st, x, y, z);
    assert.ok(near(p.x, q.x, 0.01) && near(p.y, q.y, 0.01));
  }
});
