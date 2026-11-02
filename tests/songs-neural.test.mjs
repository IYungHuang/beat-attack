import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const BA = require('../src/chart.js');
const CFG = require('../src/config.js').CONFIG;
const b = { ...BA, charts: {} };
new Function('BA', read('charts/neural.js'))(b);
const neural = b.charts.neural;

// ---- W3：neural 照 mp3 重新對拍 ----
test('neural：校正後的 offset／bpm／目標鎖定，且通過驗證', () => {
  assert.deepEqual(BA.validateChart(neural), []);
  assert.equal(neural.bpm, 144);
  assert.equal(neural.offset, -0.046);
  assert.equal(neural.meta.offset, -0.046);
  assert.equal(neural.audio, 'assets/music/neural.mp3');
  assert.equal(neural.meta.audio, neural.audio);
  assert.deepEqual(neural.meta.goal, { score: 3240, harmonies: 1 });
  assert.equal(neural.meta.difficulty, 4);
  assert.equal(neural.sections.reduce((n, s) => n + s.bars, 0), 54);
});

test('neural：至少 2 段攻防（hex）、2 段連線（link）；預覽落在副歌', () => {
  assert.ok(neural.sections.filter((s) => s.hex).length >= 2);
  assert.ok(neural.sections.filter((s) => s.link).length >= 2);
  let bar = 0;
  const starts = {};
  neural.sections.forEach((s) => { starts[s.key] = bar; bar += s.bars; });
  assert.equal(neural.meta.preview.startBar, starts.DROP1);
});

test('neural：normal 的同軌間隔下，planDeals 刪牌 ≤ 10%，且密度落在 ★4 帶（1.70–1.90 牌／秒）', () => {
  const n = CFG.nova.normal;
  const plan = BA.planDeals(neural, { gapMs: n.laneGapMs, maxEmptyMs: n.maxEmptyMs, holdSteps: CFG.linkHoldSteps });
  const all = BA.planDeals(neural, { holdSteps: CFG.linkHoldSteps });
  assert.ok(plan.list.length >= 0.9 * all.list.length, `${plan.list.length}/${all.list.length}`);
  const perSec = plan.list.length / BA.chartDuration(neural);
  assert.ok(perSec >= 1.7 && perSec <= 1.9, 'density ' + perSec.toFixed(3));
});

test('neural：link 段奇數小節的銜接牌固定在第 4 步（共鳴窗口最長）', () => {
  for (const s of neural.sections.filter((x) => x.link)) {
    for (const tr of s.tracks) s.deal[tr].forEach((steps, bi) => { if (bi % 2 === 1) steps.forEach((x) => assert.equal(x, 4, `${s.key} bar ${bi}`)); });
  }
});
