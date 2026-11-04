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

// ---- 音樂水位：簡單、普通難度的音樂看最近表現（只影響聲音與層燈，不進引擎） ----
const W = () => BA.MUSIC_WATER;

test('musicWaterOn：有分軌的簡單、普通才用；困難、地獄、線上、沒分軌維持原本的計量', () => {
  const on = (o) => BA.musicWaterOn({ stems: true, online: false, nova: 'normal', ...o });
  assert.equal(on({}), true);
  assert.equal(on({ nova: 'easy' }), true);
  assert.equal(on({ nova: null }), true, '本地雙人沒有 NOVA 難度');
  assert.equal(on({ nova: 'hard' }), false);
  assert.equal(on({ nova: 'hell' }), false);
  assert.equal(on({ online: true }), false);
  assert.equal(on({ stems: false }), false);
});

test('musicWaterStep：命中上升、失誤只扣一半、不低於 0、隨時間淡去', () => {
  assert.equal(BA.musicWaterStep(0, 0, 1, 0), 1);
  assert.equal(BA.musicWaterStep(2, 0, 0, 1), 1.5);
  assert.equal(BA.musicWaterStep(0.2, 0, 0, 3), 0);
  const half = BA.musicWaterStep(8, W().tau * Math.LN2, 0, 0);
  assert.ok(Math.abs(half - 4) < 1e-9, `過一個半衰期剩一半：${half}`);
});

test('musicWaterLevel：到門檻升層；略低於門檻不掉（避免來回跳），明顯低於才掉', () => {
  const [a, b] = W().thresholds;
  assert.equal(BA.musicWaterLevel(0, 0), 0);
  assert.equal(BA.musicWaterLevel(a, 0), 1);
  assert.equal(BA.musicWaterLevel(b, 0), 2, '一次可升多層');
  assert.equal(BA.musicWaterLevel(a - 0.1, 1), 1, '略低於門檻不掉');
  assert.equal(BA.musicWaterLevel(a - W().hysteresis - 0.01, 1), 0);
  assert.equal(BA.musicWaterLevel(99, 3), 5);
});

test('一般程度：打中兩次失誤一次的節奏，幾十秒內人聲能開到第 3 層以上', () => {
  let v = 0, lv = 0, best = 0;
  for (let t = 0; t < 40; t += 2) { v = BA.musicWaterStep(v, 2, 1, 0.5); lv = BA.musicWaterLevel(v, lv); best = Math.max(best, lv); }
  assert.ok(best >= 3, `最高第 ${best} 層`);
});

test('musicWaterFill：目前層到下一層的進度，最高層是滿的', () => {
  const [a, b] = W().thresholds;
  assert.equal(BA.musicWaterFill(a, 1), 0);
  assert.equal(BA.musicWaterFill((a + b) / 2, 1), 50);
  assert.equal(BA.musicWaterFill(99, 5), 100);
  assert.equal(BA.musicWaterFill(a - 0.1, 1), 0, '遲滯區間不出現負值');
});
