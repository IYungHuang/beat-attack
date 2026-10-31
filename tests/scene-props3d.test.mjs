// W18b 躁動 3D 道具：src/sceneProps3d.js 的 Node 可測部分（警帽落下、游標路徑、建立失敗回 null）與兩個模型資產的預算。
// 實際畫面（three／WebGL）由 tests/browser/scene-dystopia.mjs 的 props／noWebGL／perf 段落把關。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const BA = require('../src/sceneProps3d.js');

const OPTS = { x0: 40, y0: -120, x1: 180, yFloor: 640, tLand: 0.5 };

test('capDrop：從上方掉下、最後停在地面、會彈跳', () => {
  const a = BA.capDrop(0, OPTS);
  assert.ok(a.y < OPTS.yFloor - 100, `t=0 在地面上方（y=${a.y}）`);
  assert.equal(a.landed, false);
  assert.equal(a.x, OPTS.x0);
  const z = BA.capDrop(1.5, OPTS);
  assert.equal(z.landed, true);
  assert.ok(Math.abs(z.rotZ) < 0.01, `t=1.5 停穩（rotZ=${z.rotZ}）`);
  assert.ok(Math.abs(z.y - OPTS.yFloor) < 1e-6 && z.x === OPTS.x1, '停在落點');
  // 每 1/60 秒取樣：落地（碰到地面）後至少再離地一次
  let touched = false, rebound = false;
  for (let i = 0; i <= 90; i++) {
    const q = BA.capDrop(i / 60, OPTS);
    assert.ok(q.y <= OPTS.yFloor + 1e-6, '不穿過地面');
    if (q.y >= OPTS.yFloor - 1e-6) touched = true;
    else if (touched && q.y < OPTS.yFloor - 5) rebound = true;
  }
  assert.ok(touched && rebound, '落地後彈起');
  // 第一次彈起高度＝落差 × 恢復係數²（0.35² ≈ 12%）
  let peak = Infinity;
  for (let t = 0.5; t < 0.9; t += 0.002) peak = Math.min(peak, BA.capDrop(t, OPTS).y);
  const drop = OPTS.yFloor - OPTS.y0, h1 = OPTS.yFloor - peak;
  assert.ok(Math.abs(h1 / drop - BA.PROPS_CFG.restitution ** 2) < 0.01, `第一次彈起 ${h1.toFixed(1)} px／落差 ${drop}`);
  // 落地後 1.2 秒內完全停穩
  const s = BA.capDrop(OPTS.tLand + BA.PROPS_CFG.settle, OPTS);
  assert.equal(s.settled, true); assert.equal(s.rotZ, 0); assert.equal(s.rotX, 0); assert.equal(s.squash, 0);
});

test('capDrop：落地前在 tLand 碰地；落地瞬間壓扁、搖晃有阻尼', () => {
  assert.equal(BA.capDrop(0.499, OPTS).landed, false);
  const l = BA.capDrop(0.5, OPTS);
  assert.equal(l.landed, true); assert.ok(l.squash > 0.1, `落地壓扁 ${l.squash}`);
  // 搖晃振幅遞減：每個週期的最大 |rotZ|
  const per = 1 / BA.PROPS_CFG.wobHz, peaks = [];
  for (let k = 0; k < 2; k++) { let m = 0; for (let t = 0.5 + k * per; t < 0.5 + (k + 1) * per; t += 0.002) m = Math.max(m, Math.abs(BA.capDrop(t, OPTS).rotZ)); peaks.push(m); }
  assert.ok(peaks[1] < peaks[0] * 0.5, `振幅遞減 ${peaks.map((v) => v.toFixed(3))}`);
});

test('capDrop：確定性', () => {
  for (const t of [0, 0.2, 0.5, 0.63, 0.81, 1.1, 2]) assert.deepEqual(BA.capDrop(t, OPTS), BA.capDrop(t, OPTS));
});

test('cursorPath：起點、終點、按下', () => {
  const from = { x: 100, y: 500 }, to = { x: 620, y: 260 }, clickAt = 0.6;
  const a = BA.cursorPath(0, from, to, clickAt);
  assert.deepEqual([a.x, a.y, a.down], [100, 500, false]);
  for (const t of [0.6, 0.65, 0.719, 1, 3]) {
    const p = BA.cursorPath(t, from, to, clickAt);
    assert.ok(Math.abs(p.x - to.x) < 1e-9 && Math.abs(p.y - to.y) < 1e-9, `t=${t} 在 to`);
  }
  for (let t = 0; t < 2; t += 0.01) {
    const want = t >= clickAt && t < clickAt + 0.12;
    assert.equal(BA.cursorPath(t, from, to, clickAt).down, want, `t=${t.toFixed(2)} down`);
  }
  // 中途在兩點之間（ease-in-out：一半時間約走一半）
  const m = BA.cursorPath(0.3, from, to, clickAt);
  assert.ok(m.x > 300 && m.x < 420, `中點 x=${m.x}`);
});

test('createSceneProps3d：缺 three／canvas／模型 → null（不拋錯）', () => {
  assert.equal(BA.createSceneProps3d({}), null);
  assert.equal(BA.createSceneProps3d({ THREE: {}, canvas: {} }), null);
  const canvas = { getContext: () => null };
  const THREE = { WebGLRenderer: function () {} };
  assert.equal(BA.createSceneProps3d({ THREE, canvas, cap: { pos: 'x' }, monitor: { pos: 'x' } }), null, '沒有 WebGL');
  assert.equal(BA.createSceneProps3d({ THREE, canvas: { getContext: () => ({}) }, cap: null, monitor: { pos: 'x' } }), null, '沒有模型');
  assert.equal(BA.createSceneProps3d({ THREE, canvas, cap: { pos: 'x' }, monitor: { pos: 'x' }, reduced: () => true }), null, '減少動態');
});

test('prop-cap／prop-monitor：預算與座標系', () => {
  require('../assets/models/prop-cap.js');
  require('../assets/models/prop-monitor.js');
  const { CAP, MONITOR } = globalThis.BA.propModels;
  for (const [M, file, max] of [[CAP, 'prop-cap.js', 22000], [MONITOR, 'prop-monitor.js', 12000]]) {
    const bytes = fs.statSync(path.join(root, 'assets/models', file)).size;
    assert.ok(bytes <= 1_000_000, `${file} ${bytes} bytes`);
    assert.ok(M.tris <= max && M.tris > max * 0.5, `${file} 三角面 ${M.tris}`);
    assert.ok(M.verts < 65536);
    assert.ok(Math.abs(Math.max(...M.size) - 1) < 0.01, `${file} 三軸最大 = 1`);
    assert.match(M.tex, /^data:image\/jpeg;base64,/);
    assert.equal(Buffer.from(M.idx, 'base64').length / 2, M.tris * 3);
  }
  const P = MONITOR.panel;
  assert.ok(P && P.x1 - P.x0 > 0.8 && P.y1 - P.y0 > 0.4 && P.y0 > 0.1, `螢幕面板 ${JSON.stringify(P)}`);
});
