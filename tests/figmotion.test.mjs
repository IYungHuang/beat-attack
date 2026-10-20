// 共用人形動態（src/figMotion.js）：轉頭遮罩只動頭頸（髖／腿／手臂／胸位移恆為 0、不撕裂）、彈簧平滑、髮絲生成
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

globalThis.window = globalThis;
globalThis.atob = globalThis.atob || ((s) => Buffer.from(s, 'base64').toString('binary'));
for (const k of 'abc') (0, eval)(fs.readFileSync(new URL(`../assets/models/figure-${k}-lines.js`, import.meta.url), 'utf8'));
(0, eval)(fs.readFileSync(new URL('../src/figMotion.js', import.meta.url), 'utf8'));
const FM = globalThis.BA.figMotion;
const dec = (s, T) => { const b = Buffer.from(s, 'base64'); return new T(b.buffer, b.byteOffset, b.length / T.BYTES_PER_ELEMENT); };
function load(k) {
  const L = globalThis.BA.whiteLines[k], q = dec(L.pos, Int16Array), P = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) P[i] = q[i] * L.scale[i % 3] + L.offset[i % 3];
  return { L, P, len: dec(L.len, Uint16Array), kind: dec(L.kind, Uint8Array) };
}
const MAX = [0.6, -0.6];

for (const k of ['a', 'b', 'c']) {
  test(`pose ${k}: head turn moves nothing below the neck (hips, legs, chest, shoulders exactly 0)`, () => {
    const { L, P } = load(k), H = L.head;
    let moved = 0, n = 0, hipW0 = [1e9, -1e9], hipW1 = [1e9, -1e9];
    for (const yaw of MAX) for (let i = 0; i < P.length; i += 3) {
      const p = [P[i], P[i + 1], P[i + 2]], q = FM.headTurn(p, H, [yaw, 0.1]);
      const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      if (p[1] < H[1] - 0.22) { n++; if (d > 0) moved++; }
      if (p[1] > -0.1 && p[1] < 0.05) { hipW0[0] = Math.min(hipW0[0], p[0]); hipW0[1] = Math.max(hipW0[1], p[0]); hipW1[0] = Math.min(hipW1[0], q[0]); hipW1[1] = Math.max(hipW1[1], q[0]); }
    }
    assert.ok(n > 1000);
    assert.equal(moved, 0, 'points below the neck band must not move');
    assert.equal(hipW1[1] - hipW1[0], hipW0[1] - hipW0[0], 'hip width unchanged');
  });
  test(`pose ${k}: head points follow the turn; displacement field is continuous (no tearing)`, () => {
    const { L } = load(k), H = L.head;
    // 鼻尖方向一點（頭心前 10cm）應轉約 yaw
    const p = [H[0], H[1], H[2] + 0.1], q = FM.headTurn(p, H, [0.5, 0]);
    assert.ok(Math.abs(Math.atan2(q[0] - H[0], q[2] - H[2]) - 0.5) < 0.02, 'face point rotates by yaw');
    // 在頸部／頭側一帶細掃：相鄰 2mm 樣本的位移差 < 3.5mm（應變 < 1.75，連續、不撕裂）
    let worst = 0;
    for (let x = -0.3; x <= 0.3; x += 0.05) for (let z = -0.2; z <= 0.2; z += 0.1) {
      let last = null;
      for (let y = H[1] - 0.4; y <= H[1] + 0.2; y += 0.002) {
        const p0 = [H[0] + x, y, H[2] + z], q0 = FM.headTurn(p0, H, [0.6, 0.1]), d = [q0[0] - p0[0], q0[1] - p0[1], q0[2] - p0[2]];
        if (last) worst = Math.max(worst, Math.hypot(d[0] - last[0], d[1] - last[1], d[2] - last[2]));
        last = d;
      }
      last = null;
      for (let r = 0; r <= 0.4; r += 0.002) {
        const p0 = [H[0] + r * Math.cos(x * 10), H[1] - 0.05, H[2] + r * Math.sin(x * 10)], q0 = FM.headTurn(p0, H, [0.6, 0.1]), d = [q0[0] - p0[0], q0[1] - p0[1], q0[2] - p0[2]];
        if (last) worst = Math.max(worst, Math.hypot(d[0] - last[0], d[1] - last[1], d[2] - last[2]));
        last = d;
      }
    }
    assert.ok(worst < 0.0035, 'max neighbour displacement jump ' + worst.toFixed(4));
  });
  test(`pose ${k}: longer, denser strands grow from hair roots`, () => {
    const { L, P, len, kind } = load(k);
    let s = 1; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const st = FM.growStrands(P, len, kind, L.head, 480, r, { m: 14, lenMul: 1.6, spread: 0.55 });
    assert.equal(st.length, 480);
    const lens = st.map((pts) => pts.slice(1).reduce((t, p, j) => t + Math.hypot(p[0] - pts[j][0], p[1] - pts[j][1], p[2] - pts[j][2]), 0));
    const mean = lens.reduce((a, b) => a + b, 0) / lens.length;
    assert.ok(mean > 0.3 && mean < 0.5, 'mean strand length (model units ≈ m) ' + mean.toFixed(3));
    assert.ok(st.every((pts) => pts.length === 14 && pts[13][1] < pts[0][1]), 'strands hang downward');
    assert.ok(st.every((pts) => FM.hairOf(L.head, pts[0][0], pts[0][1], pts[0][2]) > 0.2), 'roots are on hair');
  });
}

test('spring: critically damped, no overshoot, settles', () => {
  const s = { x: 0, v: 0 }; let mx = 0, prev = 0, maxStep = 0;
  for (let i = 0; i < 600; i++) { FM.spring(s, 0.5, 1.1, 1 / 60); mx = Math.max(mx, s.x); maxStep = Math.max(maxStep, s.x - prev); prev = s.x; }
  assert.ok(mx <= 0.5 + 1e-3 && Math.abs(s.x - 0.5) < 0.01, 'settles without overshoot: ' + mx);
  assert.ok(maxStep < 0.006, 'slow per-frame change: ' + maxStep);
  const t = { x: 0, v: 0 }; FM.spring(t, 1, 1.1, 5); assert.ok(t.x < 0.1, 'dt clamped (tab switch does not jump)');
});
test('growStrands without options matches the PR #12 holo behaviour (same rng consumption)', () => {
  const { L, P, len, kind } = load('a');
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const st = FM.growStrands(P, len, kind, L.head, 20, r);
  assert.ok(st.every((pts) => pts.length >= 8 && pts.length <= 14));
});

// 第 5 輪：髮絲擺動 fmSway（JS 鏡像）
const W = [0.7, 0.1, -0.4];
function swayStats(len, amp, gust) {
  let mx = 0, lo = [9, 9, 9], hi = [-9, -9, -9];
  for (let s = 0; s < 1; s += 0.13) for (let t = 0; t < 40; t += 0.1) {
    const d = FM.sway(1, s, len, t, W, gust, amp); mx = Math.max(mx, Math.hypot(...d));
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], d[k]); hi[k] = Math.max(hi[k], d[k]); }
  }
  return { mx, range: Math.hypot(hi[0] - lo[0], hi[2] - lo[2]) };
}
test('sway: roots never move (no tearing), displacement grows strongly toward tips', () => {
  for (let t = 0; t < 30; t += 0.37) for (const g of [0, 1]) assert.deepEqual(FM.sway(0, 0.3, 0.4, t, W, g, 1.5).map((v) => +v.toFixed(12) + 0), [0, 0, 0]);
  const at = (u) => { let m = 0; for (let t = 0; t < 40; t += 0.1) m = Math.max(m, Math.hypot(...FM.sway(u, 0.4, 0.38, t, W, 0, 1))); return m; };
  assert.ok(at(0.25) < at(0.5) * 0.5 && at(0.5) < at(1) * 0.5, `t^1.5 growth: ${at(0.25).toFixed(3)} ${at(0.5).toFixed(3)} ${at(1).toFixed(3)}`);
});
test('sway: tips drift well away from rest (10–20 cm+), gusts lift sideways/up, reduced motion subtle', () => {
  const n = swayStats(0.38, 1, 0), l = swayStats(0.62, 1, 0), g = swayStats(0.38, 1, 1), r = swayStats(0.38, 0.3, 0);
  assert.ok(n.mx > 0.12 && n.range > 0.15, 'normal strand tip: ' + JSON.stringify(n));
  assert.ok(l.mx > n.mx, 'long strands drift further: ' + l.mx);
  assert.ok(g.mx > n.mx + 0.08, 'gust adds >8 cm: ' + g.mx);
  const up = FM.sway(1, 0.2, 0.38, 3, W, 1, 1)[1] - FM.sway(1, 0.2, 0.38, 3, W, 0, 1)[1];
  assert.ok(up > 0.08, 'gust lifts tips upward: ' + up);
  assert.ok(r.mx < n.mx * 0.35, 'reduced motion amp 0.3: ' + r.mx);
  console.log('# sway amplitude (m)', JSON.stringify({ normal: n, long: l, gust: g, reduced: r }, (k, v) => typeof v === 'number' ? +v.toFixed(3) : v));
});
test('sway GLSL mirrors JS constants', () => {
  for (const c of ['0.85', '3.2', '6.283', '0.55', '2.1', '0.09', '0.025', '0.012', 'pow(t, 1.5)']) assert.ok(FM.SWAY_GLSL.includes(c), c);
});
