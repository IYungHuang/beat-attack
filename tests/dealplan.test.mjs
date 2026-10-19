// v0.7.1 落牌計畫：同軌間隔從「實際保留」的牌起算、停牌不佔位、每段最長空窗有上限；未知法則被 validateChart 擋下。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const BA = require('../src/chart.js');
require('../src/config.js');
const CFG = (globalThis.BA || BA).CONFIG || BA.CONFIG;
const load = (file) => { const b = { ...BA, charts: {} }; new Function('BA', read(file))(b); return b.charts; };
const charts = {};
for (const f of fs.readdirSync(new URL('../charts/', import.meta.url))) if (f.endsWith('.js') && f !== 'manifest.js') Object.assign(charts, load('charts/' + f));
const LEVELS = ['easy', 'normal', 'hard', 'hell'];
const HOLD = (CFG && CFG.linkHoldSteps) || 4;

// 每段（原本有落點者）內「所有軌都沒有牌」的最長步數
function maxEmpty(chart, steps) {
  const sorted = [...steps].sort((a, b) => a - b), out = [];
  let a = 0;
  for (const s of chart.sections) {
    const b = a + s.bars * 16;
    const has = Object.keys(s.deal || {}).some((k) => s.tracks.includes(k) && s.deal[k].some((q) => q.length));
    if (has) {
      let prev = a, mx = 0;
      for (const t of sorted) { if (t < a) { prev = Math.max(prev, t); continue; } if (t >= b) break; mx = Math.max(mx, t - Math.max(prev, a)); prev = t; }
      mx = Math.max(mx, b - Math.max(prev, a));
      out.push({ label: s.label || s.key, mx });
    }
    a = b;
  }
  return out;
}
// 下限：保留所有非停牌落點時的空窗（譜面本身的空檔，計畫無牌可補）
function allCands(chart) {
  const st = []; let a = 0;
  for (const s of chart.sections) {
    for (let bi = 0; bi < s.bars; bi++) for (const id of 'ASDF') {
      if (!s.tracks.includes(id) || !s.deal || !s.deal[id] || !s.deal[id].length) continue;
      for (const x of s.deal[id][bi % s.deal[id].length] || []) if (!(s.link && bi % 2 === 1 && x < HOLD)) st.push(a + bi * 16 + x);
    }
    a += s.bars * 16;
  }
  return st;
}

test('all charts validate (law must be null or a known law)', () => {
  assert.ok(Object.keys(charts).length >= 12, Object.keys(charts).join(','));
  for (const [id, c] of Object.entries(charts)) assert.deepEqual(BA.validateChart(c), [], id);
});

test('validateChart rejects unknown law (e.g. "TWIN")', () => {
  const c = { id: 't', bpm: 120, sections: [{ key: 'X', bars: 2, tracks: 'AS', drums: 'verse', law: 'TWIN', deal: { A: [[0, 8]] } }] };
  assert.ok(BA.validateChart(c).some((e) => /TWIN/.test(e)), BA.validateChart(c).join('\n'));
});

test('planDeals: max empty window per section <= maxEmptyMs (or the chart-inherent gap) for every song x level', () => {
  for (const [id, c] of Object.entries(charts)) for (const lv of LEVELS) {
    const n = CFG.nova[lv];
    const plan = BA.planDeals(c, { gapMs: n.laneGapMs, maxEmptyMs: n.maxEmptyMs, holdSteps: HOLD });
    const got = maxEmpty(c, plan.list.map((x) => x.step)), floor = maxEmpty(c, allCands(c));
    got.forEach((g, i) => assert.ok(g.mx <= Math.max(plan.maxEmptySteps, floor[i].mx),
      `${id} ${lv} ${g.label}: ${(g.mx * plan.stepSec).toFixed(2)}s > ${n.maxEmptyMs}ms (inherent ${(floor[i].mx * plan.stepSec).toFixed(2)}s)`));
  }
});

test('planDeals: abyssal/neural sections 3 and 5 are dealt (regression: law "TWIN" dealt nothing)', () => {
  for (const id of ['abyssal', 'neural']) {
    const c = charts[id], plan = BA.planDeals(c, { gapMs: 1250, maxEmptyMs: 1750, holdSteps: HOLD });
    const got = maxEmpty(c, plan.list.map((x) => x.step));
    for (const i of [2, 4]) assert.ok(got[i].mx * plan.stepSec <= 1.75, `${id} section ${i + 1} ${got[i].mx * plan.stepSec}s`);
  }
});

test('planDeals: lane gap measured from kept cards; held steps do not consume the gap', () => {
  // 每 4 步一張、gap 6 步：從保留的牌起算 → 0,8,16,...（若從被丟掉的 4 起算會變成 0,12,...）
  const c = { id: 't', bpm: 120, sections: [{ key: 'X', bars: 2, tracks: 'A', drums: 'verse', deal: { A: [[0, 4, 8, 12]] } }] };
  const STEP = 60 / 120 / 4, plan = BA.planDeals(c, { gapMs: 6 * STEP * 1000, holdSteps: 0 });
  assert.deepEqual(plan.list.map((x) => x.step), [0, 8, 16, 24]);
  // link 段奇數小節開頭被停牌：該落點不佔位，下一個落點可以馬上保留
  const l = { id: 't', bpm: 120, sections: [{ key: 'X', bars: 2, tracks: 'A', drums: 'verse', link: true, deal: { A: [[12], [0, 6]] } }] };
  const p2 = BA.planDeals(l, { gapMs: 6 * STEP * 1000, holdSteps: 4 });
  assert.deepEqual(p2.list.map((x) => x.step), [12, 22]);
});

test('planDeals: repair adds cards back into long gaps, spaced toward the middle', () => {
  const c = { id: 't', bpm: 120, sections: [{ key: 'X', bars: 4, tracks: 'AS', drums: 'verse', deal: { A: [[0, 2, 4, 6, 8, 10, 12, 14]], S: [[1, 3, 5, 7, 9, 11, 13, 15]] } }] };
  const STEP = 60 / 120 / 4, plan = BA.planDeals(c, { gapMs: 40 * STEP * 1000, maxEmptyMs: 10 * STEP * 1000 });
  const mx = maxEmpty(c, plan.list.map((x) => x.step))[0].mx;
  assert.ok(mx <= 10, `max empty ${mx} steps`);
});
