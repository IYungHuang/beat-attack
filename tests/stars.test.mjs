// W15（Q-T3／Q-T4）：曲目星級＝D14 密度帶（只看 dN）；手寫 meta.difficulty 必須吻合，除非寫了 meta.difficultyOverride。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const BA = require('../src/config.js');
require('../src/chart.js'); require('../src/stars.js');
require('../charts/manifest.js');
const ids = BA.manifest.map((f) => f.replace(/\.js$/, '')).filter((id) => id !== 'practice');
for (const id of ids) require(`../charts/${id}.js`);

test('starFromDensity follows D14 bands (lower bound inclusive)', () => {
  const cases = [[0, 1], [1.19, 1], [1.2, 2], [1.449, 2], [1.45, 3], [1.699, 3], [1.7, 4], [1.949, 4], [1.95, 5], [3, 5]];
  for (const [d, s] of cases) assert.equal(BA.starFromDensity(d), s, 'dN ' + d);
  assert.equal(BA.starFromDensity(1.3, { starBands: [1, 2, 3, 4] }), 2, 'bands come from cfg');
});

test('every song: hand-set ★ equals computed ★ (or carries a written override)', () => {
  for (const id of ids) {
    const r = BA.chartStars(BA.charts[id]);
    assert.ok(r.ok, `${id}: dN ${r.dN.toFixed(3)} → ★${r.star}，手寫 ★${r.hand}；改星級或寫 meta.difficultyOverride`);
    assert.equal(r.override, null, id + ' 目前不該有覆寫');
  }
});

test('override: mismatch passes only with a non-empty reason; validateChart checks the field', () => {
  const c = JSON.parse(JSON.stringify(BA.charts.night));
  c.meta.difficulty = 3;
  assert.equal(BA.chartStars(c).ok, false);
  c.meta.difficultyOverride = '刻意偏難：長段無休息';
  const r = BA.chartStars(c);
  assert.equal(r.ok, true); assert.equal(r.star, 1); assert.equal(r.hand, 3);
  assert.deepEqual(BA.validateChart(c), []);
  c.meta.difficultyOverride = '  ';
  assert.equal(BA.chartStars(c).ok, false);
  assert.ok(BA.validateChart(c).some((e) => e.includes('difficultyOverride')));
});

test('density matches the W15 §2 table (regression)', () => {
  const dN = Object.fromEntries(ids.map((id) => [id, +BA.chartDensity(BA.charts[id]).dN.toFixed(2)]));
  assert.deepEqual(dN, { full: 1.27, night: 1.09, overclock: 1.64, shells: 1.3, tempest: 1.75, echo: 1.59, abyssal: 1.5, neural: 1.8, equator: 1.51, goal: 1.73, redline: 2.22, kiminokoe: 1.61, haneul: 1.26, yaiba: 1.81, revenger: 1.12, energetic: 1.61 });
});

test('nextStarHint: picks the star with the largest deficit vs the bell target', () => {
  assert.deepEqual(BA.nextStarHint([1, 2, 4, 3, 1]).star, 2); // 12 首：★2 缺 0.4
  assert.equal(BA.nextStarHint([0, 0, 0, 0, 0]).star, 3);
  assert.equal(BA.nextStarHint([1, 2, 1, 3, 1]).star, 3);
  assert.equal(BA.nextStarHint([0, 2, 4, 3, 1]).star, 1);
  // 同分取離 ★3 近：★1 與 ★5 同缺時不會選到兩端以外
  const h = BA.nextStarHint([0, 0, 0, 0, 0], [0.5, 0, 0, 0, 0.5]);
  assert.equal(h.star, 1, 'tie between ★1/★5 → equal distance to ★3 → keep first (lower)');
});

test('tools/chart-stars.mjs runs, exits 0 and prints the hint', () => {
  const o = execFileSync('node', [new URL('../tools/chart-stars.mjs', import.meta.url).pathname], { encoding: 'utf8' });
  assert.match(o, /下一首建議：★5/);
  const j = JSON.parse(execFileSync('node', [new URL('../tools/chart-stars.mjs', import.meta.url).pathname, '--json'], { encoding: 'utf8' }));
  assert.deepEqual(j.counts, [2, 3, 6, 4, 1]);
  assert.equal(j.rows.length, ids.length);
});
