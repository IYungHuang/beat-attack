// W7 分軌疊層的純函式（src/layers.js）：只影響播放，不進引擎、回放、golden。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/layers.js');

test('stemUrls：底層在前、疊層在後', () => {
  assert.deepEqual(BA.stemUrls({ base: ['a', 'b'], layers: ['c'] }), ['a', 'b', 'c']);
});

test('stemsCapable：只有 http、記憶體夠、不是手機才播分軌', () => {
  const ok = { protocol: 'https:', deviceMemory: 8, mobile: false };
  assert.equal(BA.stemsCapable(ok), true);
  assert.equal(BA.stemsCapable({ ...ok, protocol: 'file:' }), false, 'file:// 無法 fetch');
  assert.equal(BA.stemsCapable({ ...ok, mobile: true }), false, '手機解碼多軌記憶體吃不消');
  assert.equal(BA.stemsCapable({ ...ok, deviceMemory: 2 }), false);
  assert.equal(BA.stemsCapable({ ...ok, deviceMemory: undefined }), true, '瀏覽器不提供記憶體資訊（Safari）時不擋桌機');
});

test('stemLengthsOk：各軌長度差超過 0.1 秒就算不對齊', () => {
  assert.equal(BA.stemLengthsOk([180, 180.05, 180.09]), true);
  assert.equal(BA.stemLengthsOk([180, 180.2]), false);
  assert.equal(BA.stemLengthsOk([180]), true);
  assert.equal(BA.stemLengthsOk([]), false);
});

test('stemMemoryMB：解碼後的記憶體估算', () => {
  // 3 分鐘 48 kHz 立體聲：48000 × 180 × 2 × 4 bytes
  assert.equal(Math.round(BA.stemMemoryMB([{ length: 48000 * 180, numberOfChannels: 2 }])), 66);
  assert.equal(BA.stemMemoryMB([]), 0);
});

// ---- 漸進疊層：每條疊層在 0～5 層各有音量與濾波 ----
require('../src/chart.js');

test('stemCurve：內建名稱與自訂陣列都能解析；不認得就是 null（開關式）', () => {
  assert.equal(BA.stemCurve(undefined), null);
  assert.equal(BA.stemCurve('沒有這條'), null);
  assert.equal(BA.stemCurve('vocal'), BA.STEM_CURVES.vocal);
  const mine = [[-6, 500], [-6, 500], [-6, 500], [-6, 500], [-6, 500], [0, 20000]];
  assert.equal(BA.stemCurve(mine), mine);
});

test('內建曲線：六個層級、由小到大，最高層完全打開', () => {
  for (const [name, c] of Object.entries(BA.STEM_CURVES)) {
    assert.equal(c.length, 6, name);
    for (let i = 1; i < 6; i++) {
      assert.ok(c[i][0] >= c[i - 1][0], `${name} 音量不倒退：層 ${i}`);
      assert.ok(c[i][1] >= c[i - 1][1], `${name} 濾波不倒退：層 ${i}`);
    }
    assert.deepEqual(c[5], [0, 20000], name);
  }
  assert.ok(BA.STEM_CURVES.vocal[0][0] <= -24, '還沒得分時人聲很小聲（製作人：-18 dB 仍太大聲）');
  assert.ok(BA.STEM_CURVES.backing[0][0] >= -4, '伴奏不能壓太低，否則整體變悶（中高頻都在伴奏裡）');
  for (const c of Object.values(BA.STEM_CURVES)) assert.ok(c.every((r) => r[1] === 20000), '內建曲線不濾波（製作人：悶聲很怪）');
  assert.ok(BA.STEM_CURVES.vocal[2][0] < 0, '人聲到第 2 層還沒全開（不是全有全無）');
});

test('stemLevelParams：分貝換成增益；層級超出範圍取最近；null 音量是靜音', () => {
  const c = [[-20, 500], [-6, 1000], [0, 2000], [0, 2000], [0, 2000], [0, 20000]];
  assert.deepEqual(BA.stemLevelParams(c, 0), { gain: 0.1, cutoff: 500 });
  assert.equal(BA.stemLevelParams(c, 2).gain, 1);
  assert.equal(BA.stemLevelParams(c, 9).cutoff, 20000);
  assert.equal(BA.stemLevelParams(c, -1).cutoff, 500);
  assert.equal(BA.stemLevelParams([[null, 500], ...c.slice(1)], 0).gain, 0);
});

test('validateChart：curves 要和 layers 一樣長、名稱認得、自訂陣列六列', () => {
  const ok = { id: 'x', bpm: 120, audio: 'm.mp3', sections: [{ key: 'A', bars: 1, tracks: 'A', drums: 'verse', deal: { A: [[0]] } }] };
  const with_ = (curves) => BA.validateChart({ ...ok, stems: { base: ['b'], layers: ['o', 'v'], curves } }).join('|');
  assert.equal(with_(['backing', 'vocal']), '');
  assert.equal(with_(undefined), '');
  assert.match(with_(['vocal']), /curves/);
  assert.match(with_(['backing', '沒有這條']), /curves/);
  assert.match(with_(['backing', [[0, 100]]]), /curves/);
  assert.equal(with_(['backing', [[-6, 500], [-6, 500], [-6, 500], [-6, 500], [-6, 500], [null, 20000]]]), '');
});
