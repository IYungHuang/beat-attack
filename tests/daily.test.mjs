// W10c3：每日挑戰——同一天同一題、換日換題、卡組規則、台灣時間換日。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js'); require('../src/deal.js');
const BA = require('../src/daily.js');
const CHARTS = ['full', 'night', 'overclock', 'redline', 'echo', 'goal', 'tempest', 'shells', 'equator', 'abyssal', 'neural'];

test('同一天：種子、曲目、卡組都相同（確定性）', () => {
  assert.deepEqual(BA.dailyChallenge('2026-10-24', CHARTS), BA.dailyChallenge('2026-10-24', CHARTS));
});

test('換日：種子不同；連續 11 天曲目輪過每一首', () => {
  const days = Array.from({ length: 11 }, (_, i) => BA.dailyChallenge(new Date(Date.UTC(2026, 9, 24 + i)).toISOString().slice(0, 10), CHARTS));
  assert.equal(new Set(days.map((d) => d.seed)).size, 11);
  assert.equal(new Set(days.map((d) => d.chart)).size, CHARTS.length);
});

test('卡組：三張不重複、都是可主動使用的卡、干擾卡最多兩張（一年份）', () => {
  const abil = BA.CONFIG.abil;
  let sawTwoHex = false;
  for (let i = 0; i < 366; i++) {
    const d = BA.dailyChallenge(new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), CHARTS);
    assert.equal(d.loadout.length, 3);
    assert.equal(new Set(d.loadout).size, 3);
    assert.ok(d.loadout.every((id) => abil[id]), d.loadout.join());
    const hex = d.loadout.filter((id) => abil[id].hex).length;
    assert.ok(hex <= 2, d.date + ' ' + d.loadout.join());
    if (hex === 2) sawTwoHex = true;
    assert.equal(d.nova, 'normal');
  }
  assert.ok(sawTwoHex, '有時會抽到兩張干擾卡（上限有作用）');
});

test('台灣時間換日：UTC 15:59 還是當天，16:00 就是隔天', () => {
  assert.equal(BA.dailyDate(Date.UTC(2026, 9, 24, 15, 59)), '2026-10-24');
  assert.equal(BA.dailyDate(Date.UTC(2026, 9, 24, 16, 0)), '2026-10-25');
});

test('日期格式不對、沒有曲目時拒絕', () => {
  assert.throws(() => BA.dailyChallenge('2026/10/24', CHARTS));
  assert.throws(() => BA.dailyChallenge('2026-10-24', []));
});
