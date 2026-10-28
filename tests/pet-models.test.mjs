// W14a：寵物模型檔（assets/models/pet-*.js）大小、三角面、索引範圍；Lv1 檔與 W12d 逐位元相同。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import vm from 'node:vm';

const DIR = new URL('../assets/models/', import.meta.url);
const FILES = { LUME: 'pet-lume.js', NOCT: 'pet-noct.js', LUME_F3: 'pet-lume-f3.js', NOCT_F3: 'pet-noct-f3.js' };
// W12d 產出的 Lv1 檔（W14a 用 Blender 5.2.3 重跑 pet-art.py 也得到同一份）
const LV1 = { lume: '9d1ca8a1f4607be4', noct: '0b6fd334a62711c4' };

function load(file) {
  const ctx = { window: {}, BA: undefined };
  ctx.window.BA = {};
  ctx.BA = ctx.window.BA;
  vm.runInNewContext(fs.readFileSync(new URL(file, DIR), 'utf8'), ctx);
  return ctx.window.BA.petModels;
}

function decode(b64, Ctor) {
  const buf = Buffer.from(b64, 'base64');
  return new Ctor(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

test('四個模型檔都 ≤ 50 KB、掛到對應的 BA.petModels 名稱', () => {
  for (const [id, file] of Object.entries(FILES)) {
    const bytes = fs.statSync(new URL(file, DIR)).size;
    assert.ok(bytes <= 50 * 1024, `${file} ${bytes} bytes`);
    const models = load(file);
    assert.ok(models[id], `${file} 要定義 BA.petModels.${id}`);
  }
});

test('Lv3 輪廓約 3k 三角面，索引不越界，材質種類合法', () => {
  for (const [id, file] of Object.entries(FILES)) {
    const m = load(file)[id];
    if (id.endsWith('_F3')) assert.ok(m.tris >= 2400 && m.tris <= 3600, `${id} tris ${m.tris}`);
    let tris = 0;
    for (const p of m.parts) {
      assert.ok(['core', 'frame', 'shard', 'void'].includes(p.mat), `${id} 材質 ${p.mat}`);
      const pos = decode(p.pos, Int16Array), idx = decode(p.idx, Uint16Array);
      assert.equal(pos.length, p.verts * 3);
      assert.equal(idx.length, p.tris * 3);
      assert.ok(Math.max(...idx) < p.verts, `${id}/${p.mat} 索引越界`);
      tris += p.tris;
    }
    assert.equal(tris, m.tris);
  }
  assert.ok(load(FILES.NOCT_F3).NOCT_F3.parts.some((p) => p.mat === 'void'), '蝕月要有黑核 void 材質');
});

test('Lv1 模型檔沒有被 W14a 改動', () => {
  const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(new URL(f, DIR))).digest('hex').slice(0, 16);
  assert.deepEqual({ lume: sha('pet-lume.js'), noct: sha('pet-noct.js') }, LV1);
});
