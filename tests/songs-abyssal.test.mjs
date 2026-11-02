// W3：abyssal 照 mp3 重新對拍後的鎖定（仿 songs.test.mjs 的 tempest 段落）。
// 音檔實測 120 BPM（舊譜寫 136，與音檔不符）；offset 原為 0.005（時域攻擊時間）；2026-11-02 製作人 A/B 節拍器試聽選工具平台值 -0.032（畫面對拍後 0.005 聽起來偏晚）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const BA = require('../src/chart.js');
const CFG = require('../src/config.js').CONFIG;
const b = { ...BA, charts: {} };
new Function('BA', read('charts/abyssal.js'))(b);
const abyssal = b.charts.abyssal;
const normal = () => { const n = CFG.nova.normal; return BA.planDeals(abyssal, { gapMs: n.laneGapMs, maxEmptyMs: n.maxEmptyMs, holdSteps: CFG.linkHoldSteps }); };

test('abyssal：bpm／offset／目標鎖定，總小節數對到音檔長度，且通過驗證', () => {
  assert.deepEqual(BA.validateChart(abyssal), []);
  assert.equal(abyssal.bpm, 120);
  assert.equal(abyssal.offset, -0.032);
  assert.equal(abyssal.meta.offset, -0.032);
  assert.equal(abyssal.audio, abyssal.meta.audio);
  assert.deepEqual(abyssal.meta.goal, { score: 2700, harmonies: 1 });
  assert.equal(abyssal.meta.difficulty, 3);
  assert.equal(abyssal.sections.reduce((n, s) => n + s.bars, 0), 45); // 90.0 s ≈ 音檔 90.01 s
});

test('abyssal：至少 2 段攻防（hex）、2 段連線（link）；預覽落在副歌開頭', () => {
  assert.ok(abyssal.sections.filter((s) => s.hex).length >= 2);
  assert.ok(abyssal.sections.filter((s) => s.link).length >= 2);
  let bar = 0;
  const starts = {};
  abyssal.sections.forEach((s) => { starts[s.key] = bar; bar += s.bars; });
  assert.equal(abyssal.meta.preview.startBar, starts.DROP1);
});

test('abyssal：normal 的同軌間隔下，planDeals 刪牌 ≤ 10%', () => {
  const plan = normal();
  const all = BA.planDeals(abyssal, { holdSteps: CFG.linkHoldSteps });
  assert.ok(plan.list.length >= 0.9 * all.list.length, `${plan.list.length}/${all.list.length}`);
});

test('abyssal：★3 密度帶 1.45–1.70 牌／秒（normal 保留後）', () => {
  const plan = normal();
  const dens = plan.list.length / BA.chartDuration(abyssal);
  assert.ok(dens >= 1.45 && dens <= 1.70, `density ${dens.toFixed(3)}`);
});
