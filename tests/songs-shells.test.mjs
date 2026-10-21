import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const BA = require('../src/chart.js');
const CFG = require('../src/config.js').CONFIG;
const b = { ...BA, charts: {} };
new Function('BA', read('charts/shells.js'))(b);
const shells = b.charts.shells;

// ---- W3：shells 照 mp3 重新對拍（製作人以節拍器裁決 180 BPM）----
test('shells：校正後的 offset／bpm／目標鎖定，且通過驗證', () => {
  assert.deepEqual(BA.validateChart(shells), []);
  assert.equal(shells.bpm, 180);
  assert.equal(shells.offset, 0.027);
  assert.equal(shells.meta.offset, 0.027);
  assert.equal(shells.audio, 'assets/music/shells.mp3');
  assert.equal(shells.meta.audio, shells.audio);
  assert.deepEqual(shells.meta.goal, { score: 3800, harmonies: 1 });
  assert.equal(shells.meta.difficulty, 2);
  assert.equal(shells.sections.reduce((n, s) => n + s.bars, 0), 68);
});

test('shells：至少 2 段攻防（hex）、2 段連線（link）；預覽落在副歌', () => {
  assert.ok(shells.sections.filter((s) => s.hex).length >= 2);
  assert.ok(shells.sections.filter((s) => s.link).length >= 2);
  let bar = 0;
  const starts = {};
  shells.sections.forEach((s) => { starts[s.key] = bar; bar += s.bars; });
  assert.equal(shells.meta.preview.startBar, starts.CHORUS1);
});

test('shells：normal 的同軌間隔下，planDeals 刪牌 ≤ 10%，密度落在 ★2 帶（1.25–1.45 牌／秒），最長空窗在上限內', () => {
  const n = CFG.nova.normal;
  const plan = BA.planDeals(shells, { gapMs: n.laneGapMs, maxEmptyMs: n.maxEmptyMs, holdSteps: CFG.linkHoldSteps });
  const all = BA.planDeals(shells, { holdSteps: CFG.linkHoldSteps });
  assert.ok(plan.list.length >= 0.9 * all.list.length, `${plan.list.length}/${all.list.length}`);
  const perSec = plan.list.length / BA.chartDuration(shells);
  assert.ok(perSec >= 1.25 && perSec <= 1.45, 'density ' + perSec.toFixed(3));
  const steps = plan.list.map((c) => c.step).sort((a, c) => a - c);
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i] - steps[i - 1] <= plan.maxEmptySteps, `gap at step ${steps[i]}`);
});

test('shells：link 段的共鳴小節（段內第 2、4…小節）整小節留白', () => {
  for (const s of shells.sections.filter((x) => x.link)) {
    for (const tr of s.tracks) s.deal[tr].forEach((steps, bi) => { if (bi % 2 === 1) assert.deepEqual(steps, [], `${s.key} ${tr} bar ${bi}`); });
  }
});
