// W12d：把 Blender 匯出的寵物網格（JSON）轉成執行期可用的 base64 內嵌 JS。
// 用法：node tools/build-pet-models.mjs <lume.json> <noct.json> [lume-f3.json noct-f3.json …]
// 產出：assets/models/pet-lume.js、assets/models/pet-noct.js（掛 BA.petModels）
// W14a：吃任意個 json；檔名 <id>[-f<N>].json → assets/models/pet-<id>[-f<N>].js、BA.petModels.<ID>[_F<N>]。
//       每檔上限 50 KB（超過就報錯退出）。
//
// 格式（與 assets/models/figure-*.js 同一套思路，但更小）：
//   BA.petModels.LUME = { verts, tris, off: [x,y,z], scale, size: [w,h,d], parts: [{ mat, pos, idx, verts, tris }] }
//   pos：int16 位置（LE），實際座標 = off[k] + q * scale
//   idx：uint16 三角索引（LE）
// 模型由 tools/pet-art.py 在 Blender 產生，勿手改輸出檔。
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'assets/models');

function quantize(model) {
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const p of model.parts) {
    for (let i = 0; i < p.pos.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        mn[k] = Math.min(mn[k], p.pos[i + k]);
        mx[k] = Math.max(mx[k], p.pos[i + k]);
      }
    }
  }
  const off = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
  const half = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) / 2 || 1;
  const scale = half / 32767;
  let verts = 0, tris = 0;
  const parts = model.parts.map((p) => {
    const n = p.pos.length / 3;
    if (n > 65535) throw new Error(`${model.name}: 單一 part 頂點超過 uint16（${n}）`);
    const pos = new Int16Array(n * 3);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        const q = Math.round((p.pos[i * 3 + k] - off[k]) / scale);
        pos[i * 3 + k] = Math.max(-32767, Math.min(32767, q));
      }
    }
    const idx = new Uint16Array(p.idx);
    verts += n; tris += p.tris;
    return {
      mat: p.mat,
      verts: n,
      tris: p.tris,
      pos: Buffer.from(pos.buffer, pos.byteOffset, pos.byteLength).toString('base64'),
      idx: Buffer.from(idx.buffer, idx.byteOffset, idx.byteLength).toString('base64'),
    };
  });
  const size = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]].map((v) => +v.toFixed(6));
  return { name: model.name, verts, tris, off: off.map((v) => +v.toFixed(6)), scale: +scale.toFixed(9), size, parts };
}

function emit(model, file) {
  const body = model.parts
    .map((p) => `    { mat: '${p.mat}', verts: ${p.verts}, tris: ${p.tris},\n      pos: '${p.pos}',\n      idx: '${p.idx}' },`)
    .join('\n');
  const js = `/* Beat Attack W12d — 搭檔 ${model.name} 的 3D 圖騰（由 tools/pet-art.py 建模、tools/build-pet-models.mjs 產出，勿手改）
 * ${model.verts} 頂點 / ${model.tris} 三角面；int16 位置 + uint16 索引，base64 內嵌（file:// 可載入）。
 * 座標 = off[k] + q * scale。材質與動畫在 src/petArt.js。 */
(window.BA = window.BA || {}).petModels = BA.petModels || {};
BA.petModels.${model.name} = { verts: ${model.verts}, tris: ${model.tris}, off: [${model.off.join(', ')}], scale: ${model.scale}, size: [${model.size.join(', ')}],
  parts: [
${body}
  ] };
`;
  fs.writeFileSync(path.join(OUT, file), js);
  return { file, bytes: Buffer.byteLength(js) };
}

const MAX_BYTES = 50 * 1024;
const srcs = process.argv.slice(2);
if (!srcs.length) {
  console.error('用法：node tools/build-pet-models.mjs <lume.json> <noct.json> [lume-f3.json noct-f3.json …]');
  process.exit(2);
}
for (const src of srcs) {
  const m = /^([a-z]+)(?:-f(\d))?\.json$/.exec(path.basename(src));
  if (!m) throw new Error(`${src}: 檔名要是 <id>.json 或 <id>-f<N>.json`);
  const name = m[1].toUpperCase() + (m[2] ? `_F${m[2]}` : '');
  const file = `pet-${m[1]}${m[2] ? `-f${m[2]}` : ''}.js`;
  const model = quantize(JSON.parse(fs.readFileSync(src, 'utf8')));
  if (model.name !== name) throw new Error(`${src}: 預期 ${name}，得到 ${model.name}`);
  const r = emit(model, file);
  console.log(`${r.file}: ${model.verts} verts / ${model.tris} tris, ${(r.bytes / 1024).toFixed(1)} KB`);
  if (r.bytes > MAX_BYTES) { console.error(`${r.file} 超過 50 KB`); process.exit(1); }
}
