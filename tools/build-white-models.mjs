// 靜謐主題：人體模型最佳化與內嵌工具（開發用，不在執行期載入）
// 需求：在暫存資料夾 `npm i @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer`
// 用法：NODE_PATH=<that>/node_modules node tools/build-white-models.mjs <model-a.glb> <model-b.glb> <model-c.glb>
// 產出：assets/models/figure-{a,b,c}.glb（weld+simplify+quantize）、figure-{a,b,c}.js（減面網格，file:// 可用的 base64 內嵌，執行期做遮擋／柔光殼）
//       與 figure-{a,b,c}-lines.js（由減面前原始網格切出的線稿：水平環切、斜向環切、縱向流線、頭部細環切、臉部凹處等值線）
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
  const lines = buildLines(HI, key);
  fs.writeFileSync(path.join(OUT, `figure-${key}-lines.js`), linesJs(key, lines));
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
  const js = `/* 靜謐主題人體模型 ${key}（AI 生成：A/B Meshy、C Tripo；weld+simplify →約 ${TARGET_TRIS} 面後 16-bit 量化）。由 tools/build-white-models.mjs 產生，勿手改。 */\n` +
    `(window.BA = window.BA || {}).whiteModels = BA.whiteModels || {};\n` +
    `BA.whiteModels.${key} = { verts: ${vc}, tris: ${id16.length / 3}, scale: ${JSON.stringify(sc.map((v) => +v.toPrecision(8)))}, offset: ${JSON.stringify(off.map((v) => +v.toPrecision(8)))},\n` +
    `  pos: '${b64(q)}',\n  idx: '${b64(id16)}' };\n`;
  fs.writeFileSync(path.join(OUT, `figure-${key}.js`), js);
  await doc.transform(quantize({ quantizePosition: 14 }));
  await io.write(path.join(OUT, `figure-${key}.glb`), doc);
  console.log(key, 'lines', lines.count, 'points', lines.points, 'kinds', JSON.stringify(lines.kinds), 'lines.js', fs.statSync(path.join(OUT, `figure-${key}-lines.js`)).size);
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

// ======================= 線稿抽取 =======================
// 對頂點純量 S（例如 dot(P, n)）在等距 levels 取等值線；tri 可限定三角形子集。回傳 [{pts:[x,y,z,...], nor:[...], closed}]
function isoLines(HI, S, levels, triOk) {
  const { P, I, N } = HI, nv = HI.n, byLevel = new Map();
  for (let t = 0; t < I.length; t += 3) {
    if (triOk && !triOk(t)) continue;
    const a = I[t], b = I[t + 1], c = I[t + 2], sa = S[a], sb = S[b], sc = S[c];
    const lo = Math.min(sa, sb, sc), hi = Math.max(sa, sb, sc);
    for (const L of levels(lo, hi)) {
      const e = [];
      for (const [u, v, su, sv] of [[a, b, sa, sb], [b, c, sb, sc], [c, a, sc, sa]]) if ((su - L) * (sv - L) < 0) e.push(u < v ? u * nv + v : v * nv + u, u, v, (L - su) / (sv - su));
      if (e.length !== 8) continue;
      let m = byLevel.get(L); if (!m) byLevel.set(L, m = { segs: [], pt: new Map() });
      for (let k = 0; k < 8; k += 4) if (!m.pt.has(e[k])) { const u = e[k + 1], v = e[k + 2], f = u < v ? (e[k + 1] === u ? e[k + 3] : 1 - e[k + 3]) : e[k + 3];
        const uu = e[k + 1], vv = e[k + 2], tt = e[k + 3];
        m.pt.set(e[k], [P[uu * 3] + (P[vv * 3] - P[uu * 3]) * tt, P[uu * 3 + 1] + (P[vv * 3 + 1] - P[uu * 3 + 1]) * tt, P[uu * 3 + 2] + (P[vv * 3 + 2] - P[uu * 3 + 2]) * tt,
          N[uu * 3] + (N[vv * 3] - N[uu * 3]) * tt, N[uu * 3 + 1] + (N[vv * 3 + 1] - N[uu * 3 + 1]) * tt, N[uu * 3 + 2] + (N[vv * 3 + 2] - N[uu * 3 + 2]) * tt]); void f; }
      m.segs.push(e[0], e[4]);
    }
  }
  const out = [];
  for (const m of byLevel.values()) {
    const adj = new Map(), S2 = m.segs, used = new Uint8Array(S2.length / 2);
    for (let i = 0; i < S2.length / 2; i++) for (const k of [S2[i * 2], S2[i * 2 + 1]]) { let l = adj.get(k); if (!l) adj.set(k, l = []); l.push(i); }
    for (let i = 0; i < used.length; i++) {
      if (used[i]) continue;
      used[i] = 1; const chain = [S2[i * 2], S2[i * 2 + 1]];
      const grow = (front) => { for (;;) { const end = front ? chain[0] : chain[chain.length - 1]; const l = adj.get(end) || []; const j = l.find((q) => !used[q]); if (j == null) return; used[j] = 1; const nx = S2[j * 2] === end ? S2[j * 2 + 1] : S2[j * 2]; if (front) chain.unshift(nx); else chain.push(nx); } };
      grow(false); grow(true);
      const closed = chain.length > 3 && chain[0] === chain[chain.length - 1];
      if (closed) chain.pop();
      out.push({ p: chain.map((k) => m.pt.get(k)), closed });
    }
  }
  return out;
}
function dist3(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
function arcLen(c) { let l = 0; for (let i = 1; i < c.p.length; i++) l += dist3(c.p[i - 1], c.p[i]); if (c.closed) l += dist3(c.p[c.p.length - 1], c.p[0]); return l; }
// 先依弧長重取樣（去掉切片產生的不均勻短邊），再 Chaikin 兩次讓線條圓滑，最後以 spacing 重取樣
function resample(c, step) {
  const P = c.closed ? c.p.concat([c.p[0]]) : c.p, cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + dist3(P[i - 1], P[i]));
  const L = cum[cum.length - 1], n = Math.max(c.closed ? 4 : 2, Math.round(L / step)), out = [];
  let j = 0;
  for (let k = 0; k < (c.closed ? n : n + 1); k++) {
    const s = (k / n) * L; while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const f = (s - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]);
    out.push(P[j].map((v, q) => v + (P[j + 1][q] - v) * f));
  }
  return { p: out, closed: c.closed };
}
function chaikin(c) {
  const P = c.p, n = P.length, out = [];
  if (n < 3) return c;
  const mix = (a, b, f) => a.map((v, q) => v + (b[q] - v) * f);
  if (!c.closed) out.push(P[0]);
  for (let i = 0; i < (c.closed ? n : n - 1); i++) { const a = P[i], b = P[(i + 1) % n]; out.push(mix(a, b, 0.25), mix(a, b, 0.75)); }
  if (!c.closed) out.push(P[n - 1]);
  return { p: out, closed: c.closed };
}
function smoothRes(c, step) { let d = resample(c, step * 0.5); d = chaikin(chaikin(d)); return resample(d, step); }

function buildLines(HI, key) {
  const { P, n } = HI, H = HI.head;
  const proj = (nx, ny, nz) => { const s = new Float32Array(n); for (let i = 0; i < n; i++) s[i] = P[i * 3] * nx + P[i * 3 + 1] * ny + P[i * 3 + 2] * nz; return s; };
  const lv = (h, off) => (lo, hi) => { const r = []; for (let k = Math.ceil((lo - off) / h); k * h + off <= hi; k++) r.push(+(k * h + off).toFixed(6)); return r; };
  const nearHead = (t, r) => { let cx = 0, cy = 0, cz = 0; for (let k = 0; k < 3; k++) { const v = HI.I[t + k] * 3; cx += P[v]; cy += P[v + 1]; cz += P[v + 2]; } return (cx / 3 - H[0]) ** 2 + (cy / 3 - H[1]) ** 2 + (cz / 3 - H[2]) ** 2 < r * r; };
  const sets = [];
  const add = (kind, chains, step, minLen) => { for (const c of chains) { if (c.p.length < 3 || arcLen(c) < minLen) continue; sets.push({ kind, c: smoothRes(c, step) }); } };
  // 頭髮區（與執行期 hairOf 相同規則）
  const hairV = new Float32Array(n); for (let i = 0; i < n; i++) hairV[i] = hairOfB(H, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
  const triHair = (t) => hairV[HI.I[t]] + hairV[HI.I[t + 1]] + hairV[HI.I[t + 2]] > 0;
  // 0 稀疏水平環（間距 5.5cm，執行期再淡化；不畫在頭髮與頭部）
  add(0, isoLines(HI, proj(0, 1, 0), lv(0.055, 0.012), (t) => !nearHead(t, 0.15) && !triHair(t)), 0.012, 0.05);
  // 2 表面流線：沿最小主曲率方向（四肢／軀幹長軸：肩→腰→臀→踝、手臂、頸→鎖骨），均勻但不規則地播種
  const F = flowField(HI, 0.028);
  streamlines(HI, F, { dsep: 0.03, step: 0.006, minLen: 0.12, maxLines: 260, seedRnd: 7,
    ok: (i) => hairV[i] === 0 && Math.hypot(P[i * 3] - H[0], P[i * 3 + 1] - H[1], P[i * 3 + 2] - H[2]) > 0.12 }).forEach((c) => add(2, [c], 0.012, 0.14));
  // 3 頭部細環（間距 1.7cm，臉的起伏；不畫在頭髮上）
  add(3, isoLines(HI, proj(0, 1, 0), lv(0.017, 0.002), (t) => nearHead(t, 0.15) && !triHair(t)), 0.005, 0.025);
  // 4 五官：凹處等值線兩層（眼瞼、唇縫、鼻翼、下顎下）＋凸脊（眉骨、鼻樑、顴骨）＋髮際線（頭髮區邊界）
  for (const th of [0.09, 0.14]) add(4, isoLines(HI, HI.fine.map((v) => v - th), () => [0], (t) => nearHead(t, 0.12) && !triHair(t)), 0.004, 0.018);
  add(4, isoLines(HI, HI.fine.map((v) => -v - 0.1), () => [0], (t) => nearHead(t, 0.12) && !triHair(t)), 0.004, 0.025);
  add(4, isoLines(HI, hairV.map((v) => (v > 0 ? 1 : 0) - 0.5), () => [0], (t) => nearHead(t, 0.16)), 0.005, 0.04);
  // 5 髮絲：頭髮區沿髮流（最小曲率方向、偏向下垂）的細密流線
  const FH = flowField(HI, 0.012, [0, -1, 0], 0.5);
  streamlines(HI, FH, { dsep: 0.012, step: 0.004, minLen: 0.05, maxLines: 170, seedRnd: 11, ok: (i) => hairV[i] > 0 }).forEach((c) => add(5, [c], 0.006, 0.05));
  const kinds = [0, 0, 0, 0, 0, 0]; let points = 0; sets.forEach((s) => { kinds[s.kind]++; points += s.c.p.length + (s.c.closed ? 1 : 0); });
  return { sets, count: sets.length, points, kinds, head: H };
}
function linesJs(key, L) {
  const tot = L.points, pos = new Int16Array(tot * 3), nor = new Int8Array(tot * 3), meta = new Uint16Array(L.sets.length);
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  L.sets.forEach(({ c }) => c.p.forEach((q) => { for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], q[k]); mx[k] = Math.max(mx[k], q[k]); } }));
  const off = [0, 1, 2].map((k) => +((mn[k] + mx[k]) / 2).toPrecision(8)), sc = [0, 1, 2].map((k) => +((mx[k] - mn[k]) / 2 / 32767).toPrecision(8));
  let j = 0; const kinds = new Uint8Array(L.sets.length);
  L.sets.forEach(({ c, kind }, li) => {
    const pts = c.closed ? c.p.concat([c.p[0]]) : c.p; // 封閉環：首點重複於尾
    meta[li] = pts.length; kinds[li] = kind | (c.closed ? 8 : 0);
    for (const q of pts) { for (let k = 0; k < 3; k++) pos[j * 3 + k] = Math.round((q[k] - off[k]) / sc[k]); const l = Math.hypot(q[3], q[4], q[5]) || 1; for (let k = 0; k < 3; k++) nor[j * 3 + k] = Math.round(q[3 + k] / l * 127); j++; }
  });
  const b64 = (ta) => Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength).toString('base64');
  return `/* 靜謐主題線稿 ${key}：由原始網格切片／等值線產生（kind 0 稀疏水平環、2 表面流線（最小主曲率）、3 頭部細環、4 五官／髮際線、5 髮絲；bit3＝封閉）。由 tools/build-white-models.mjs 產生，勿手改。 */\n` +
    `(window.BA = window.BA || {}).whiteLines = BA.whiteLines || {};\n` +
    `BA.whiteLines.${key} = { lines: ${L.sets.length}, points: ${tot}, head: ${JSON.stringify(L.head.map((v) => +v.toFixed(4)))}, scale: ${JSON.stringify(sc)}, offset: ${JSON.stringify(off)},\n` +
    `  len: '${b64(meta)}',\n  kind: '${b64(kinds)}',\n  pos: '${b64(pos)}',\n  nor: '${b64(nor)}' };\n`;
}

// 與執行期 bgWhite.js hairOf 相同
function hairOfB(H, x, y, z) {
  const dx = (x - H[0]) / 0.105, dy = (y - H[1]) / 0.13, dz = (z - H[2]) / 0.115;
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d < 1.08) return 0;
  if (y > H[1] - 0.13 && d < 2.6) return Math.min(1, 0.2 + (d - 1.08) / 1.4);
  const rh = Math.hypot(x - H[0], (z - H[2]) * 0.8);
  if (y < H[1] && y > H[1] - 0.5 && z < H[2] - 0.06 && rh < 0.17) return Math.min(1, 0.25 + (H[1] - y) / 0.55);
  return 0;
}
// 方向場：鄰域法線在切平面上的共變異 → 最小變化方向＝最小主曲率方向（圓柱的長軸）；等向區混入 bias 方向的切平面投影
function flowField(HI, r, bias = [0, 1, 0], biasMin = 0) {
  const { P, N, n, G } = HI, D = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
    let ax = Math.abs(nx) < 0.9 ? 1 : 0, ay = ax ? 0 : 1; // 切平面基底
    let t1 = [ay * nz - 0 * ny, 0 * nx - ax * nz, ax * ny - ay * nx]; let l = Math.hypot(...t1) || 1; t1 = t1.map((v) => v / l);
    const t2 = [ny * t1[2] - nz * t1[1], nz * t1[0] - nx * t1[2], nx * t1[1] - ny * t1[0]];
    let a = 0, b = 0, c = 0;
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    G.near(x, y, z, r, (j) => { const d2 = (P[j * 3] - x) ** 2 + (P[j * 3 + 1] - y) ** 2 + (P[j * 3 + 2] - z) ** 2; if (d2 > r * r) return;
      const q1 = N[j * 3] * t1[0] + N[j * 3 + 1] * t1[1] + N[j * 3 + 2] * t1[2], q2 = N[j * 3] * t2[0] + N[j * 3 + 1] * t2[1] + N[j * 3 + 2] * t2[2]; a += q1 * q1; b += q1 * q2; c += q2 * q2; });
    // 2x2 [[a,b],[b,c]] 的大特徵向量＝法線變化最大方向；取其垂直方向
    const th = 0.5 * Math.atan2(2 * b, a - c), ex = Math.cos(th), ey = Math.sin(th);
    const disc = Math.sqrt(((a - c) / 2) ** 2 + b * b), tr = (a + c) / 2, aniso = tr > 1e-9 ? Math.min(1, disc / tr) : 0;
    let d = [-ey * t1[0] + ex * t2[0], -ey * t1[1] + ex * t2[1], -ey * t1[2] + ex * t2[2]];
    const bd = bias[0] * nx + bias[1] * ny + bias[2] * nz, bp = [bias[0] - nx * bd, bias[1] - ny * bd, bias[2] - nz * bd];
    if (d[0] * bp[0] + d[1] * bp[1] + d[2] * bp[2] < 0) d = d.map((v) => -v);
    const w = Math.max(biasMin, 1 - aniso * 1.6);
    for (let k = 0; k < 3; k++) D[i * 3 + k] = d[k] * (1 - w) + bp[k] * w;
    l = Math.hypot(D[i * 3], D[i * 3 + 1], D[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) D[i * 3 + k] /= l;
  }
  return D;
}
// Jobard–Lefer 式等距流線：亂序播種、雙向積分、投影回表面、離其他線太近即停止
function streamlines(HI, D, o) {
  const { P, N, n, G } = HI, out = [], cell = o.dsep;
  const acc = new Map(), key = (x, y, z) => Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell);
  const tooClose = (p, dmin) => { const X = Math.floor(p[0] / cell), Y = Math.floor(p[1] / cell), Z = Math.floor(p[2] / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const L = acc.get((X + a) + ',' + (Y + b) + ',' + (Z + c)); if (L) for (const q of L) if (dist3(p, q) < dmin) return true; } return false; };
  const nearest = (p) => { let bd = 1e9, bj = -1; G.near(p[0], p[1], p[2], 0.02, (j) => { const d = (P[j * 3] - p[0]) ** 2 + (P[j * 3 + 1] - p[1]) ** 2 + (P[j * 3 + 2] - p[2]) ** 2; if (d < bd) { bd = d; bj = j; } }); return bd < 0.0004 ? bj : -1; };
  let seed = o.seedRnd * 9973 + 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const order = []; for (let i = 0; i < n; i += 3) if (o.ok(i)) order.push(i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (const s0 of order) {
    if (out.length >= o.maxLines) break;
    const p0 = [P[s0 * 3], P[s0 * 3 + 1], P[s0 * 3 + 2]];
    if (tooClose(p0, o.dsep)) continue;
    const trace = (sgn) => {
      const pts = []; let p = p0.slice(), prev = null, len = 0;
      for (let it = 0; it < 600; it++) {
        const v = nearest(p); if (v < 0 || !o.ok(v)) break;
        let d = [D[v * 3], D[v * 3 + 1], D[v * 3 + 2]];
        if (prev ? d[0] * prev[0] + d[1] * prev[1] + d[2] * prev[2] < 0 : sgn < 0) d = d.map((x) => -x);
        if (prev) { d = d.map((x, k) => x * 0.6 + prev[k] * 0.4); const l = Math.hypot(...d) || 1; d = d.map((x) => x / l); }
        const q = p.map((x, k) => x + d[k] * o.step);
        const nv = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]], off = (q[0] - P[v * 3]) * nv[0] + (q[1] - P[v * 3 + 1]) * nv[1] + (q[2] - P[v * 3 + 2]) * nv[2];
        for (let k = 0; k < 3; k++) q[k] -= nv[k] * off;
        if (it > 2 && tooClose(q, o.dsep * 0.5)) break;
        pts.push([...q, ...nv]); prev = d; p = q; len += o.step;
        if (len > 1.6) break;
      }
      return pts;
    };
    const fw = trace(1), bw = trace(-1);
    const pts = bw.reverse().concat([[...p0, N[s0 * 3], N[s0 * 3 + 1], N[s0 * 3 + 2]]], fw);
    if (pts.length * o.step < o.minLen) continue;
    for (const q of pts) { const k = key(q[0], q[1], q[2]); let L = acc.get(k); if (!L) acc.set(k, L = []); L.push(q); }
    out.push({ p: pts, closed: false });
  }
  return out;
}
