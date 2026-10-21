// 霓虹全息人形（src/holoAd.js）純 JS 部分：待機變形不得把髖部／大腿往外推（第 3 輪修正的根因）、髮絲生成與風動
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

globalThis.window = globalThis;
globalThis.atob = globalThis.atob || ((s) => Buffer.from(s, 'base64').toString('binary'));
for (const k of 'abc') (0, eval)(fs.readFileSync(new URL(`../assets/models/figure-${k}-lines.js`, import.meta.url), 'utf8'));
(0, eval)(fs.readFileSync(new URL('../src/figMotion.js', import.meta.url), 'utf8'));
(0, eval)(fs.readFileSync(new URL('../src/holoAd.js', import.meta.url), 'utf8'));
const BA = globalThis.BA;
const dec = (s, T) => { const b = Buffer.from(s, 'base64'); return new T(b.buffer, b.byteOffset, b.length / T.BYTES_PER_ELEMENT); };
function load(k) {
  const L = BA.whiteLines[k], q = dec(L.pos, Int16Array), P = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) P[i] = q[i] * L.scale[i % 3] + L.offset[i % 3];
  return { L, P, len: dec(L.len, Uint16Array), kind: dec(L.kind, Uint8Array), body: BA.holoInternals.bodyFrame(P, L.head) };
}

for (const k of ['a', 'b', 'c']) {
  test(`pose ${k}: idle motion keeps hip/thigh silhouette width (≤3% over 60 s, any view angle)`, () => {
    const { L, P, body } = load(k);
    for (const th of [0, 0.29, 0.8, 1.57, 2.6]) {
      for (const [y0, y1] of [[-0.1, 0.0], [-0.25, -0.15]]) {
        let worst = 0;
        for (let t = 0; t < 60; t += 0.5) {
          const r = [1e9, -1e9], d = [1e9, -1e9];
          for (let i = 0; i < P.length; i += 3) {
            if (P[i + 1] <= y0 || P[i + 1] >= y1) continue;
            const q = BA.holoDeform([P[i], P[i + 1], P[i + 2]], { mt: t, mot: 1, yaw: 0, head: L.head, body });
            const s0 = Math.cos(th) * P[i] - Math.sin(th) * P[i + 2], s1 = Math.cos(th) * q[0] - Math.sin(th) * q[2];
            r[0] = Math.min(r[0], s0); r[1] = Math.max(r[1], s0); d[0] = Math.min(d[0], s1); d[1] = Math.max(d[1], s1);
          }
          worst = Math.max(worst, (d[1] - d[0]) / (r[1] - r[0]));
        }
        assert.ok(worst < 1.03, `${k} θ=${th} y∈[${y0},${y1}] width ratio ${worst.toFixed(3)}`);
      }
    }
  });
  test(`pose ${k}: hip/leg points are never classified as arms`, () => {
    const { L, P, body } = load(k);
    let bad = 0;
    for (let i = 0; i < P.length; i += 3) if (P[i + 1] < body[3] + 0.1 && BA.holoInternals.regionOf([P[i], P[i + 1], P[i + 2]], L.head, body) === 'arms') bad++;
    assert.equal(bad, 0);
  });
  test(`pose ${k}: flowing hair strands grow down from the back of the head and sway with wind`, () => {
    const { L, P, len, kind, body } = load(k);
    let seed = 7; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const S = BA.holoInternals.growStrands(P, len, kind, L.head, 60, r);
    assert.equal(S.length, 60);
    for (const st of S) {
      assert.ok(st.length >= 8 && st.length <= 14);
      assert.ok(st[st.length - 1][1] < st[0][1] - 0.08, 'strand hangs downward');
      assert.ok(Math.hypot(st[0][0] - L.head[0], st[0][2] - L.head[2]) < 0.25, 'root near head');
    }
    const u = (t) => ({ mt: t, mot: 1, yaw: 0, head: L.head, body, wind: [1, 0, 0.8] });
    const tip = S[0][S[0].length - 1].slice(0, 3), root = S[0][0].slice(0, 3);
    const mv = (p, h) => { let m = 0; for (let t = 0; t < 20; t += 0.5) { const a = BA.holoDeform(p, u(t), h), b = BA.holoDeform(p, u(t), 0); m = Math.max(m, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); } return m; };
    assert.ok(mv(tip, 1) > 0.03, 'tip flutters: ' + mv(tip, 1));
    assert.ok(mv(tip, 1) > mv(root, 0.25) * 3, 'tip moves much more than root');
    const red = BA.holoDeform(tip, Object.assign(u(3), { mot: 0.3 }), 1), full = BA.holoDeform(tip, u(3), 1), rest = BA.holoDeform(tip, Object.assign(u(3), { mot: 0 }), 1);
    assert.ok(Math.hypot(red[0] - rest[0], red[2] - rest[2]) < Math.hypot(full[0] - rest[0], full[2] - rest[2]), 'reduced motion = gentler wind');
  });
}
test('self-rotation period is slow (40–60 s) and slower under reduced motion', () => {
  const { SPIN_PERIOD, SPIN_PERIOD_REDUCED } = BA.holoInternals;
  assert.ok(SPIN_PERIOD >= 40 && SPIN_PERIOD <= 60);
  assert.ok(SPIN_PERIOD_REDUCED > SPIN_PERIOD * 1.5);
});
