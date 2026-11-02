import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const BA = require('../src/chart.js');
const CFG = require('../src/config.js').CONFIG;
const loadChart = (id) => { const b = { ...BA, charts: {} }; new Function('BA', read(`charts/${id}.js`))(b); return b.charts[id]; };
const equator = loadChart('equator');

test('equator：校正後的 offset／bpm／目標鎖定，且通過驗證', () => {
  assert.deepEqual(BA.validateChart(equator), []);
  assert.equal(equator.bpm, 125);
  assert.equal(equator.offset, 0.166);
  assert.equal(equator.meta.offset, 0.166);
  assert.deepEqual(equator.meta.goal, { score: 2700, harmonies: 1 });
  assert.equal(equator.sections.reduce((n, s) => n + s.bars, 0), 49);
});

test('equator：至少 2 段攻防（hex）、2 段連線（link）；預覽落在第一個副歌', () => {
  assert.ok(equator.sections.filter((s) => s.hex).length >= 2);
  assert.ok(equator.sections.filter((s) => s.link).length >= 2);
  let b = 0;
  const starts = {};
  equator.sections.forEach((s) => { starts[s.key] = b; b += s.bars; });
  assert.equal(equator.meta.preview.startBar, starts.DROP1);
});

test('equator：normal 的同軌間隔下，planDeals 刪牌 ≤ 10%，密度落在 ★3 帶（1.45–1.70 牌／秒）', () => {
  const n = CFG.nova.normal;
  const plan = BA.planDeals(equator, { gapMs: n.laneGapMs, maxEmptyMs: n.maxEmptyMs, holdSteps: CFG.linkHoldSteps });
  const all = BA.planDeals(equator, { holdSteps: CFG.linkHoldSteps });
  assert.ok(plan.list.length >= 0.9 * all.list.length, `${plan.list.length}/${all.list.length}`);
  const d = plan.list.length / BA.chartDuration(equator);
  assert.ok(d >= 1.45 && d <= 1.70, String(d));
});
