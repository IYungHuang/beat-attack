// 極白主題：人體模型最佳化與內嵌工具（開發用，不在執行期載入）
// 需求：在暫存資料夾 `npm i @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer`
// 用法：NODE_PATH=<that>/node_modules node tools/build-white-models.mjs <model-a.glb> <model-b.glb>
// 產出：assets/models/figure-{a,b}.glb（weld+simplify+quantize）與 assets/models/figure-{a,b}.js（file:// 可用的 base64 內嵌）
import { NodeIO } from '@gltf-transform/core';
import { KHRMeshQuantization } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../assets/models');
const RATIO = 0.3;
const io = new NodeIO().registerExtensions([KHRMeshQuantization]);
await MeshoptSimplifier.ready;

for (const [key, src] of [['a', process.argv[2]], ['b', process.argv[3]]]) {
  const doc = await io.read(src);
  await doc.transform(dedup(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: RATIO, error: 0.002 }), prune());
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
  const js = `/* 極白主題人體模型 ${key}（Meshy AI 生成，weld+simplify ${RATIO} 後 16-bit 量化）。由 tools/build-white-models.mjs 產生，勿手改。 */\n` +
    `(window.BA = window.BA || {}).whiteModels = BA.whiteModels || {};\n` +
    `BA.whiteModels.${key} = { verts: ${vc}, tris: ${id16.length / 3}, scale: ${JSON.stringify(sc.map((v) => +v.toPrecision(8)))}, offset: ${JSON.stringify(off.map((v) => +v.toPrecision(8)))},\n` +
    `  pos: '${b64(q)}',\n  idx: '${b64(id16)}' };\n`;
  fs.writeFileSync(path.join(OUT, `figure-${key}.js`), js);
  await doc.transform(quantize({ quantizePosition: 14 }));
  await io.write(path.join(OUT, `figure-${key}.glb`), doc);
  console.log(key, 'verts', vc, 'tris', id16.length / 3, 'js', js.length, 'glb', fs.statSync(path.join(OUT, `figure-${key}.glb`)).size);
}
