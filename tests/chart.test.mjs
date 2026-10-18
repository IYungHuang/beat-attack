import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const fx = (n) => JSON.parse(read('tests/fixtures/' + n));
const BA = require('../src/chart.js');
const load = (file) => { const b = { ...BA, charts: {} }; new Function('BA', read(file))(b); return b.charts; };
const full = fx('full-song.json'), practice = fx('practice-song.json');
const mk = (sections, bpm = 120) => ({ id: 't', bpm, sections });
const sec = (o = {}) => ({ key: 'X', bars: 2, tracks: 'ASD', drums: 'verse', deal: { A: [[0, 8]] }, ...o });

test('fixtures as charts validate clean', () => {
  assert.deepEqual(BA.validateChart({ id: 'full', bpm: 120, sections: full }), []);
  assert.deepEqual(BA.validateChart({ id: 'practice', bpm: 120, sections: practice }), []);
});

test('charts/full.js and charts/practice.js equal fixtures and validate', () => {
  const c = { ...load('charts/full.js'), ...load('charts/practice.js') };
  assert.deepEqual(c.full, { id: 'full', bpm: 120, sections: full });
  assert.deepEqual(c.practice, { id: 'practice', bpm: 120, sections: practice });
  for (const k of ['full', 'practice']) assert.deepEqual(BA.validateChart(c[k]), []);
});

test('invalid charts yield errors', () => {
  const bad = {
    bpm30: mk([sec()], 30),
    bpm201: mk([sec()], 201),
    step16: mk([sec({ deal: { A: [[16]] } })]),
    stepFrac: mk([sec({ deal: { A: [[1.5]] } })]),
    stepNeg: mk([sec({ deal: { A: [[-1]] } })]),
    tracksAX: mk([sec({ tracks: 'AX' })]),
    linkBars1: mk([sec({ link: true, bars: 1 })]),
    linkNone: mk([sec({ link: true, drums: 'none' })]),
    bars0: mk([sec({ bars: 0 })]),
    empty: mk([]),
  };
  for (const [k, c] of Object.entries(bad)) assert.ok(BA.validateChart(c).length >= 1, k);
  assert.deepEqual(BA.validateChart(mk([sec({ link: true, bars: 2 })])), []);
});

test('chartToJs round-trips', () => {
  for (const c of [{ id: 'full', bpm: 120, sections: full }, { id: 'practice', bpm: 120, sections: practice }]) {
    const b = { charts: {} };
    new Function('BA', BA.chartToJs(c))(b);
    assert.deepEqual(b.charts[c.id], c);
  }
});

test('SPIKE: optional audio field {id, offset}', () => {
  const ok = (audio) => BA.validateChart({ ...mk([sec()]), audio });
  assert.deepEqual(BA.validateChart(mk([sec()])), []);
  assert.deepEqual(ok({ id: 'brisk', offset: 0.55 }), []);
  assert.deepEqual(ok({ id: 'brisk', offset: -0.2 }), []);
  for (const bad of [{ id: '', offset: 0 }, { id: 'x' }, { id: 'x', offset: NaN }, { id: 'x', offset: Infinity }, { id: 'x', offset: '1' }, null, 'x']) assert.ok(ok(bad).length >= 1, JSON.stringify(bad));
});
