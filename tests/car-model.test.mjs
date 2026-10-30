// W18a：跑車模型資產（assets/models/car-predator.js）預算與座標系。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function decodeInt16(b64) {
  const b = Buffer.from(b64, 'base64');
  return Array.from(new Int16Array(b.buffer, b.byteOffset, b.length / 2));
}

test('car-predator：預算與座標系', () => {
  require('../assets/models/car-predator.js');
  const M = globalThis.BA.carModels.PREDATOR;
  const bytes = fs.statSync(path.join(root, 'assets/models/car-predator.js')).size;
  assert.ok(bytes <= 1_000_000, `檔案 ${bytes} bytes`);
  assert.ok(M.tris >= 15000 && M.tris <= 25000, `三角面 ${M.tris}`);
  assert.ok(M.verts < 65536);
  assert.ok(Math.abs(M.size[0] - 1) < 0.01, '車長正規化為 1');
  assert.ok(M.size[1] > 0.15 && M.size[1] < 0.35, `車高比 ${M.size[1]}`);
  assert.ok(M.size[2] > M.size[1] && M.size[2] < 0.6, `車寬比 ${M.size[2]}`);
  const q = decodeInt16(M.pos);
  const unit = 0.5 * Math.max(...M.size) / 32767;
  const ys = q.filter((_, i) => i % 3 === 1).map((v) => v * unit);
  assert.ok(Math.abs(Math.min(...ys)) < 0.01, '底部貼 y=0');
  assert.match(M.tex, /^data:image\/jpeg;base64,/);
  assert.equal(Buffer.from(M.idx, 'base64').length / 2, M.tris * 3);
});

test('car-warden：預算與座標系', () => {
  require('../assets/models/car-warden.js');
  const M = globalThis.BA.carModels.WARDEN;
  const bytes = fs.statSync(path.join(root, 'assets/models/car-warden.js')).size;
  assert.ok(bytes <= 1_000_000, `檔案 ${bytes} bytes`);
  assert.ok(M.tris >= 15000 && M.tris <= 25000, `三角面 ${M.tris}`);
  assert.ok(M.verts < 65536);
  assert.ok(Math.abs(M.size[0] - 1) < 0.01, '車長正規化為 1');
  assert.ok(M.size[1] > 0.46 && M.size[1] < 0.56, `車高比 ${M.size[1]}`);  // 實測 0.511 ± 0.05
  assert.ok(M.size[2] > 0.64 && M.size[2] < 0.74, `車寬比 ${M.size[2]}`);  // 實測 0.690 ± 0.05
  const q = decodeInt16(M.pos);
  const unit = 0.5 * Math.max(...M.size) / 32767;
  const ys = q.filter((_, i) => i % 3 === 1).map((v) => v * unit);
  assert.ok(Math.abs(Math.min(...ys)) < 0.01, '底部貼 y=0');
  assert.match(M.tex, /^data:image\/jpeg;base64,/);
  assert.equal(Buffer.from(M.idx, 'base64').length / 2, M.tris * 3);
});

test('兩個模型同時載入互不覆蓋', () => {
  require('../assets/models/car-predator.js'); require('../assets/models/car-warden.js');
  assert.ok(globalThis.BA.carModels.PREDATOR && globalThis.BA.carModels.WARDEN);
});
