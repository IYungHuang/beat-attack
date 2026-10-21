import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const BA = require('../src/chart.js');
const CFG = require('../src/config.js').CONFIG;
const loadChart = (id) => { const b = { ...BA, charts: {} }; new Function('BA', read(`charts/${id}.js`))(b); return b.charts[id]; };
const redline = loadChart('redline');
const tempest = loadChart('tempest');

const keptCount = (c) => {
  const n = CFG.nova.normal;
  return BA.planDeals(c, { gapMs: n.laneGapMs, maxEmptyMs: n.maxEmptyMs, holdSteps: CFG.linkHoldSteps }).list.length;
};

// ---- W3：redline 照 mp3 重新對拍（★5） ----
test('redline：校正後的 offset／目標／小節數鎖定，且通過驗證', () => {
  assert.deepEqual(BA.validateChart(redline), []);
  assert.equal(redline.bpm, 170);
  assert.equal(redline.offset, 0.102);
  assert.equal(redline.meta.offset, 0.102);
  assert.equal(redline.audio, redline.meta.audio);
  assert.equal(redline.meta.difficulty, 5);
  assert.deepEqual(redline.meta.goal, { score: 3700, harmonies: 1 });
  assert.equal(redline.sections.reduce((n, s) => n + s.bars, 0), 82);
});

test('redline：至少 2 段攻防（hex）、2 段連線（link）；預覽落在第一個副歌', () => {
  assert.ok(redline.sections.filter((s) => s.hex).length >= 2);
  assert.ok(redline.sections.filter((s) => s.link).length >= 2);
  let b = 0;
  const starts = {};
  redline.sections.forEach((s) => { starts[s.key] = b; b += s.bars; });
  assert.equal(redline.meta.preview.startBar, starts.DROP1);
});

test('redline：normal 的同軌間隔下，planDeals 刪牌 ≤ 10%', () => {
  const n = CFG.nova.normal;
  const plan = BA.planDeals(redline, { gapMs: n.laneGapMs, maxEmptyMs: n.maxEmptyMs, holdSteps: CFG.linkHoldSteps });
  const all = BA.planDeals(redline, { holdSteps: CFG.linkHoldSteps });
  assert.ok(plan.list.length >= 0.9 * all.list.length, `${plan.list.length}/${all.list.length}`);
});

test('redline：★5 密度（normal 保留後）≥ 1.95 牌／秒，且明顯高於 tempest ★4', () => {
  const dur = 115.52; // mp3 長度（秒）
  const r = keptCount(redline) / dur;
  const t = keptCount(tempest) / 90.05;
  assert.ok(r >= 1.95, 'redline ' + r.toFixed(2));
  assert.ok(r >= t + 0.2, `redline ${r.toFixed(2)} vs tempest ${t.toFixed(2)}`);
});
