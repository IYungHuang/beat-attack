// 極白主題：人體模型最佳化與內嵌工具（開發用，不在執行期載入）
// 需求：在暫存資料夾 `npm i @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer`
// 用法：NODE_PATH=<that>/node_modules node tools/build-white-models.mjs <model-a.glb> <model-b.glb> <model-c.glb>
// 產出：assets/models/figure-{a,b,c}.glb（weld+simplify+quantize）與 assets/models/figure-{a,b,c}.js（file:// 可用的 base64 內嵌；含 cavity 與 B/C 高細節頭部子網格）
import { NodeIO } from '@gltf-transform/core';
import { KHRMeshQuantization } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../assets/models');
const TARGET_TRIS = 25000; // 各姿態約 2.5 萬面（js 內嵌約 290KB）
const io = new NodeIO().registerExtensions([KHRMeshQuantization]);
await MeshoptSimplifier.ready;

for (const [key, src] of [['a', process.argv[2]], ['b', process.argv[3]], ['c', process.argv[4]]]) {
  if (!src) continue;
  const doc = await io.read(src);
  // 只保留 POSITION＋索引：去掉材質／貼圖／法線／UV（執行期自行計算法線），讓 weld 能合併接縫
  for (const m of doc.getRoot().listMeshes()) for (const pr of m.listPrimitives()) {
    pr.setMaterial(null);
    for (const sem of pr.listSemantics()) if (sem !== 'POSITION') pr.setAttribute(sem, null);
  }
  doc.getRoot().listTextures().forEach((t) => t.dispose()); doc.getRoot().listMaterials().forEach((m) => m.dispose());
  await doc.transform(dedup(), weld(), prune());
  const p0 = doc.getRoot().listMeshes()[0].listPrimitives()[0];
  const tris0 = p0.getIndices().getCount() / 3;
  // 尺寸正規化：與 A/B 一致（xz 置中、y 置中、高約 1.76）
  {
    const acc = p0.getAttribute('POSITION'), a = acc.getArray(), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < a.length; i++) { const k = i % 3; mn[k] = Math.min(mn[k], a[i]); mx[k] = Math.max(mx[k], a[i]); }
    const sc = 1.76 / (mx[1] - mn[1]);
    if (Math.abs(sc - 1) > 0.02 || Math.abs((mn[1] + mx[1]) / 2) > 0.02) {
      for (let i = 0; i < a.length; i++) { const k = i % 3; a[i] = (a[i] - (mn[k] + mx[k]) / 2) * sc; }
      acc.setArray(a);
    }
  }
  // ---- 高解析度分析（減面前）：每頂點凹凸度（cavity，兩種尺度）＋頭部高細節子網格 ----
  const HI = hiRes(p0);
  const headSub = (key === 'b' || key === 'c') ? headMesh(HI) : null;
  await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, TARGET_TRIS / tris0), error: 0.002 }), prune());
  const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
  const pos = prim.getAttribute('POSITION').getArray();
  const idx = prim.getIndices().getArray();
  // 自製 16-bit 量化內嵌（int16 位置 + 縮放/位移，uint16 索引）
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) { const k = i % 3; mn[k] = Math.min(mn[k], pos[i]); mx[k] = Math.max(mx[k], pos[i]); }
  const q = new Int16Array(pos.length), sc = [], off = [];
  for (let k = 0; k < 3; k++) { off[k] = (mn[k] + mx[k]) / 2; sc[k] = (mx[k] - mn[k]) / 2 / 32767; }
  for (let i = 0; i < pos.length; i++) { const k = i % 3; q[i] = Math.round((pos[i] - off[k]) / sc[k]); }
  const vc = pos.length / 3; if (vc > 65535) throw new Error('too many verts');
  const id16 = Uint16Array.from(idx);
  const b64 = (ta) => Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength).toString('base64');
  // 把高解析 cavity 轉移到減面頂點（最近點）
  const cav = transferCav(HI, pos);
  const headJs = headSub ? `,\n  head: { verts: ${headSub.vc}, tris: ${headSub.idx.length / 3}, scale: ${JSON.stringify(headSub.sc)}, offset: ${JSON.stringify(headSub.off)}, center: ${JSON.stringify(HI.head.map((v) => +v.toFixed(4)))},\n    pos: '${b64(headSub.q)}',\n    idx: '${b64(headSub.idx)}',\n    cav: '${b64(headSub.cav)}' }` : '';
  const js = `/* 極白主題人體模型 ${key}（AI 生成：A/B Meshy、C Tripo；weld+simplify →約 ${TARGET_TRIS} 面後 16-bit 量化）。由 tools/build-white-models.mjs 產生，勿手改。 */\n` +
    `(window.BA = window.BA || {}).whiteModels = BA.whiteModels || {};\n` +
    `BA.whiteModels.${key} = { verts: ${vc}, tris: ${id16.length / 3}, scale: ${JSON.stringify(sc.map((v) => +v.toPrecision(8)))}, offset: ${JSON.stringify(off.map((v) => +v.toPrecision(8)))},\n` +
    `  pos: '${b64(q)}',\n  idx: '${b64(id16)}',\n  cav: '${b64(cav)}'${headJs} };\n`;
  fs.writeFileSync(path.join(OUT, `figure-${key}.js`), js);
  await doc.transform(quantize({ quantizePosition: 14 }));
  await io.write(path.join(OUT, `figure-${key}.glb`), doc);
  if (headSub) console.log(key, 'head sub-mesh verts', headSub.vc, 'tris', headSub.idx.length / 3);
  console.log(key, 'verts', vc, 'tris', id16.length / 3, 'js', js.length, 'glb', fs.statSync(path.join(OUT, `figure-${key}.glb`)).size);
}

// ======================= 高解析分析工具 =======================
function grid(P, cell) {
  const m = new Map();
  for (let i = 0; i < P.length / 3; i++) {
    const k = Math.floor(P[i * 3] / cell) + ',' + Math.floor(P[i * 3 + 1] / cell) + ',' + Math.floor(P[i * 3 + 2] / cell);
    let a = m.get(k); if (!a) m.set(k, a = []); a.push(i);
  }
  return { m, cell, near(x, y, z, r, fn) {
    const c = Math.ceil(r / cell), X = Math.floor(x / cell), Y = Math.floor(y / cell), Z = Math.floor(z / cell);
    for (let a = -c; a <= c; a++) for (let b = -c; b <= c; b++) for (let d = -c; d <= c; d++) { const L = m.get((X + a) + ',' + (Y + b) + ',' + (Z + d)); if (L) for (const j of L) fn(j); }
  } };
}
function hiRes(prim) {
  const P = Float32Array.from(prim.getAttribute('POSITION').getArray()), I = Uint32Array.from(prim.getIndices().getArray());
  const n = P.length / 3, N = new Float32Array(n * 3);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    for (const v of [a, b, c]) { N[v] += cx; N[v + 1] += cy; N[v + 2] += cz; }
  }
  for (let i = 0; i < n; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l; }
  // 頭部中心：最高 0.22 內最密集處（與執行期 headOfGeo 相同邏輯）
  let top = -1e9; for (let i = 0; i < n; i++) top = Math.max(top, P[i * 3 + 1]);
  const cand = []; for (let i = 0; i < n; i++) if (P[i * 3 + 1] > top - 0.22) cand.push(i);
  const sub = cand.filter((_, j) => j % Math.max(1, Math.floor(cand.length / 1500)) === 0);
  let best = sub[0], bc = -1;
  for (const i of sub) { let c = 0; for (const j of sub) { const dx = P[i * 3] - P[j * 3], dy = P[i * 3 + 1] - P[j * 3 + 1], dz = P[i * 3 + 2] - P[j * 3 + 2]; if (dx * dx + dy * dy + dz * dz < 0.01) c++; } if (c > bc) { bc = c; best = i; } }
  const head = [0, 0, 0]; let hn = 0;
  for (const i of cand) { const dx = P[i * 3] - P[best * 3], dy = P[i * 3 + 1] - P[best * 3 + 1], dz = P[i * 3 + 2] - P[best * 3 + 2]; if (dx * dx + dy * dy + dz * dz < 0.0144) { head[0] += P[i * 3]; head[1] += P[i * 3 + 1]; head[2] += P[i * 3 + 2]; hn++; } }
  head.forEach((_, k) => { head[k] /= hn; });
  // cavity：鄰域點在法線方向的平均偏移 / 半徑（正＝凹，負＝凸）。fine 0.008（五官）、coarse 0.035（身體曲線）
  const G = grid(P, 0.012);
  const cavAt = (i, r) => { let s = 0, c = 0; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
    G.near(x, y, z, r, (j) => { const dx = P[j * 3] - x, dy = P[j * 3 + 1] - y, dz = P[j * 3 + 2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 < r * r && d2 > 0) { const w = 1 - Math.sqrt(d2) / r; s += (dx * nx + dy * ny + dz * nz) * w; c += w; } });
    return c ? s / c / r : 0; };
  const fine = new Float32Array(n), coarse = new Float32Array(n);
  for (let i = 0; i < n; i++) { fine[i] = cavAt(i, 0.008); coarse[i] = cavAt(i, 0.035); }
  return { P, I, N, n, head, fine, coarse, G };
}
function enc(v, g) { return Math.max(0, Math.min(255, Math.round(128 + v * g))); }
// 減面頂點 → 最近高解析頂點的 cavity（2 通道 uint8：fine、coarse）
function transferCav(HI, pos) {
  const vc = pos.length / 3, out = new Uint8Array(vc * 2);
  for (let i = 0; i < vc; i++) {
    let bd = 1e9, bj = -1, r = 0.012;
    while (bj < 0 && r < 0.2) { HI.G.near(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], r, (j) => { const d = (HI.P[j * 3] - pos[i * 3]) ** 2 + (HI.P[j * 3 + 1] - pos[i * 3 + 1]) ** 2 + (HI.P[j * 3 + 2] - pos[i * 3 + 2]) ** 2; if (d < bd) { bd = d; bj = j; } }); r *= 2; }
    out[i * 2] = enc(HI.fine[bj], 300); out[i * 2 + 1] = enc(HI.coarse[bj], 300);
  }
  return out;
}
// 頭部子網格：頭部中心 0.17 內的三角形，簡化到約 HEAD_TRIS 面，保留 fine cavity
function headMesh(HI) {
  const HEAD_TRIS = 16000, H = HI.head, R2 = 0.17 * 0.17, P = HI.P, tri = [];
  for (let t = 0; t < HI.I.length; t += 3) {
    let cx = 0, cy = 0, cz = 0; for (let k = 0; k < 3; k++) { const v = HI.I[t + k] * 3; cx += P[v] / 3; cy += P[v + 1] / 3; cz += P[v + 2] / 3; }
    if ((cx - H[0]) ** 2 + (cy - H[1]) ** 2 + (cz - H[2]) ** 2 < R2) tri.push(HI.I[t], HI.I[t + 1], HI.I[t + 2]);
  }
  let idx = Uint32Array.from(tri);
  if (idx.length / 3 > HEAD_TRIS) idx = MeshoptSimplifier.simplify(idx, P, 3, HEAD_TRIS * 3, 0.002, ['LockBorder'])[0];
  const map = new Map(), vs = [];
  const out = new Uint16Array(idx.length);
  for (let i = 0; i < idx.length; i++) { let m = map.get(idx[i]); if (m == null) { m = vs.length; map.set(idx[i], m); vs.push(idx[i]); } out[i] = m; }
  if (vs.length > 65535) throw new Error('head too many verts');
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const v of vs) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[v * 3 + k]); mx[k] = Math.max(mx[k], P[v * 3 + k]); }
  const off = [0, 1, 2].map((k) => +((mn[k] + mx[k]) / 2).toPrecision(8)), sc = [0, 1, 2].map((k) => +((mx[k] - mn[k]) / 2 / 32767).toPrecision(8));
  const q = new Int16Array(vs.length * 3), cav = new Uint8Array(vs.length);
  vs.forEach((v, i) => { for (let k = 0; k < 3; k++) q[i * 3 + k] = Math.round((P[v * 3 + k] - off[k]) / sc[k]); cav[i] = enc(HI.fine[v], 300); });
  return { vc: vs.length, idx: out, q, sc, off, cav };
}
