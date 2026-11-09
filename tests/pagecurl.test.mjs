// W37b 夾板翻頁的紙面捲曲：沒翻＝原位；翻完＝繞摺線（夾子下緣）翻到上方；夾住的那一排永遠不動；捲到一半有拱起。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { curlPoint } = createRequire(import.meta.url)('../src/pageCurl.js');

const W = 217.6, H = 277;
const near = (a, b, eps = 0.6) => Math.abs(a - b) <= eps;

test('t=0：紙平放在原位', () => {
  for (const [x, y] of [[0, 0], [W, H], [100, 150], [W, 10]]) {
    const [px, py, pz] = curlPoint(x, y, 0, W, H);
    assert.ok(near(px, x) && near(py, y) && near(pz, 0), `${x},${y} → ${px},${py},${pz}`);
  }
});

test('t=1：整張紙繞摺線翻到上方（y 變負、平躺）', () => {
  for (const [x, y] of [[0, H], [W, H], [120, 200], [30, 60]]) {
    const [px, py, pz] = curlPoint(x, y, 1, W, H);
    assert.ok(near(px, x, 1) && near(py, -y, 1.5) && pz < 1, `${x},${y} → ${px},${py},${pz}`);
  }
});

test('夾子下緣那一排（y=0）任何時候都不動', () => {
  for (let t = 0; t <= 1.0001; t += 0.1) for (const x of [0, W / 2, W]) {
    const [px, py, pz] = curlPoint(x, 0, t, W, H);
    assert.ok(near(px, x) && near(py, 0) && near(pz, 0), `t=${t.toFixed(1)} x=${x} → ${px},${py},${pz}`);
  }
});

test('捲到一半：右下角先翹起、比左下角高（從角落斜斜捲）', () => {
  const right = curlPoint(W, H, 0.3, W, H), left = curlPoint(0, H, 0.3, W, H);
  assert.ok(right[2] > 1, '右下角離開桌面');
  assert.ok(right[1] < left[1] || right[2] > left[2], '右下角比左下角翻得多');
});
