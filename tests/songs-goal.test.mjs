import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const BA = require('../src/chart.js');
const CFG = require('../src/config.js').CONFIG;
const loadChart = (id) => { const b = { ...BA, charts: {} }; new Function('BA', read(`charts/${id}.js`))(b); return b.charts[id]; };
const goal = loadChart('goal');

// ---- W3：goal 照 mp3 重新對拍；2026-11-07 換全長版（2:45、102 小節）----
test('goal：校正後的 offset／bpm／目標鎖定，且通過驗證', () => {
  assert.deepEqual(BA.validateChart(goal), []);
  assert.equal(goal.bpm, 150);
  assert.equal(goal.offset, 0.414);
  assert.equal(goal.meta.offset, 0.414);
  assert.equal(goal.audio, 'assets/music/goal.mp3');
  assert.equal(goal.meta.difficulty, 4);
  assert.deepEqual(goal.meta.goal, { score: 5800, harmonies: 1 });
  assert.equal(goal.sections.reduce((n, s) => n + s.bars, 0), 102);
});

test('goal：至少 2 段攻防（hex）、2 段連線（link）；預覽落在第一個副歌', () => {
  assert.ok(goal.sections.filter((s) => s.hex).length >= 2);
  assert.ok(goal.sections.filter((s) => s.link).length >= 2);
  let b = 0;
  const starts = {};
  goal.sections.forEach((s) => { starts[s.key] = b; b += s.bars; });
  assert.equal(goal.meta.preview.startBar, starts.CHORUS1);
});

test('goal：normal 的同軌間隔下，planDeals 刪牌 ≤ 10%，密度落在 ★4 帶（1.70–1.90 牌／秒）', () => {
  const n = CFG.nova.normal;
  const plan = BA.planDeals(goal, { gapMs: n.laneGapMs, maxEmptyMs: n.maxEmptyMs, holdSteps: CFG.linkHoldSteps });
  const all = BA.planDeals(goal, { holdSteps: CFG.linkHoldSteps });
  assert.ok(plan.list.length >= 0.9 * all.list.length, `${plan.list.length}/${all.list.length}`);
  const perSec = plan.list.length / 165.08;
  assert.ok(perSec >= 1.70 && perSec <= 1.90, `牌／秒 ${perSec.toFixed(3)}`);
});
