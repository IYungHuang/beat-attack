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
  const { meta, ...fullNoMeta } = c.full;
  assert.ok(meta, 'full has meta');
  assert.deepEqual(fullNoMeta, { id: 'full', bpm: 120, sections: full });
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

// ---- meta / music（v0.4 歌曲選擇）----
const okMeta = () => ({ title: 'Nova Run', difficulty: 3, theme: { primary: '#aabbcc', secondary: '#112233', motif: 'pulse' } });
const okMusic = () => ({
  chords: [[60, 64, 67], [62, 65, 69], [64, 67, 71], [65, 69, 72]],
  roots: [48, 50, 52, 53],
  scale: [60, 62, 64, 65, 67],
  kit: 'straight',
});
const withMM = (meta, music) => {
  const c = mk([sec()]);
  if (meta !== undefined) c.meta = meta;
  if (music !== undefined) c.music = music;
  return c;
};

test('legal meta and music validate clean (motif optional, cover optional)', () => {
  assert.deepEqual(BA.validateChart(withMM(okMeta(), okMusic())), []);
  const m = okMeta(); m.cover = 'cover.png'; m.goal = { score: 5000, harmonies: 0 };
  m.preview = { startBar: 10, bars: 8 };
  const mu = okMusic(); mu.motif = [0, 4, 2];
  assert.deepEqual(BA.validateChart(withMM(m, mu)), []);
});

test('charts without meta or music stay valid (practice, full)', () => {
  assert.deepEqual(BA.validateChart(withMM(undefined, undefined)), []);
  assert.deepEqual(BA.validateChart(withMM(okMeta(), undefined)), []);
  assert.deepEqual(BA.validateChart(withMM(undefined, okMusic())), []);
});

test('invalid meta fields yield errors', () => {
  const cases = {
    titleEmpty: { ...okMeta(), title: '' },
    diff0: { ...okMeta(), difficulty: 0 },
    diff6: { ...okMeta(), difficulty: 6 },
    diffFrac: { ...okMeta(), difficulty: 1.5 },
    primaryName: { ...okMeta(), theme: { ...okMeta().theme, primary: 'red' } },
    primaryShort: { ...okMeta(), theme: { ...okMeta().theme, primary: '#abc' } },
    secondaryBad: { ...okMeta(), theme: { ...okMeta().theme, secondary: '#GGGGGG' } },
    motifUnknown: { ...okMeta(), theme: { ...okMeta().theme, motif: 'x' } },
    goalScore0: { ...okMeta(), goal: { score: 0, harmonies: 1 } },
    goalHarmFrac: { ...okMeta(), goal: { score: 100, harmonies: 1.5 } },
    coverNotString: { ...okMeta(), cover: 5 },
    previewNotObj: { ...okMeta(), preview: 'bad' },
    previewStartNeg: { ...okMeta(), preview: { startBar: -1, bars: 8 } },
    previewBars0: { ...okMeta(), preview: { startBar: 0, bars: 0 } },
  };
  for (const [k, m] of Object.entries(cases)) assert.ok(BA.validateChart(withMM(m, undefined)).length >= 1, k);
});

test('invalid music fields yield errors', () => {
  const cases = {
    chordsLen3: { ...okMusic(), chords: okMusic().chords.slice(0, 3) },
    chordTwoNotes: { ...okMusic(), chords: [[60, 64], [62, 65, 69], [64, 67, 71], [65, 69, 72]] },
    pitch128: { ...okMusic(), chords: [[60, 64, 128], [62, 65, 69], [64, 67, 71], [65, 69, 72]] },
    pitchNeg: { ...okMusic(), roots: [-1, 50, 52, 53] },
    rootsLen3: { ...okMusic(), roots: [48, 50, 52] },
    scaleLen4: { ...okMusic(), scale: [60, 62, 64, 65] },
    kitX: { ...okMusic(), kit: 'x' },
    motifOutOfScale: { ...okMusic(), motif: [0, 5] },
    motifNegative: { ...okMusic(), motif: [-1] },
  };
  for (const [k, mu] of Object.entries(cases)) assert.ok(BA.validateChart(withMM(okMeta(), mu)).length >= 1, k);
});

test('chartDuration: sum(bars) * 4 * 60 / bpm', () => {
  assert.equal(BA.chartDuration({ id: 't', bpm: 120, sections: [sec({ bars: 8 })] }), 16);
  assert.equal(BA.chartDuration(mk([sec({ bars: 3 }), sec({ bars: 5 })], 120)), 16);
});

test('formatDuration: m:ss rounded to whole seconds', () => {
  assert.equal(BA.formatDuration(92), '1:32');
  assert.equal(BA.formatDuration(59.6), '1:00');
  assert.equal(BA.formatDuration(0), '0:00');
});

test('full.js and practice.js validate clean (full has meta, no music)', () => {
  const c = { ...load('charts/full.js'), ...load('charts/practice.js') };
  assert.deepEqual(BA.validateChart(c.full), []);
  assert.deepEqual(BA.validateChart(c.practice), []);
});

test('empty music.motif is rejected by validateChart', () => {
  const music = { chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], roots: [33, 29, 36, 31], scale: [69, 72, 74, 76, 79], kit: 'straight' };
  assert.deepEqual(BA.validateChart({ ...mk([sec()]), music: { ...music, motif: [0, 1] } }), []);
  const errs = BA.validateChart({ ...mk([sec()]), music: { ...music, motif: [] } });
  assert.ok(errs.some((m) => m.includes('music.motif')), errs.join('|'));
});

test('chartDensity = total deals per bar, bar patterns cycled over the section', () => {
  // 4 bars, A cycles [[0,8],[0]] -> 2+1+2+1 = 6; S [[4]] -> 4; 8 bars total in 2 sections
  const c = mk([sec({ bars: 4, deal: { A: [[0, 8], [0]], S: [[4]] } }), sec({ bars: 4, deal: {} })]);
  assert.equal(BA.chartDensity(c), 10 / 8);
  assert.equal(BA.chartDensity(mk([sec({ bars: 2, deal: { A: [[0, 1, 2]] } })])), 3);
  assert.equal(BA.chartDensity(mk([sec({ bars: 2, deal: { A: [] } })])), 0);
});

test('feel（體感拍速）：可缺省；1＝每拍、2＝半速曲每兩拍；其他值報錯（製作人 2026-11-02：半速曲地板光太快）', () => {
  assert.deepEqual(BA.validateChart({ ...mk([sec()]), feel: 2 }), []);
  assert.deepEqual(BA.validateChart({ ...mk([sec()]), feel: 1 }), []);
  assert.ok(BA.validateChart({ ...mk([sec()]), feel: 3 }).some((m) => /feel/.test(m)));
  const ch = load('charts/redline.js').redline;
  assert.equal(ch.feel, 2, 'redline 是半速曲（BPM 掃描最強 85＝170 的一半）');
  for (const id of ['goal', 'tempest', 'neural']) assert.equal(load(`charts/${id}.js`)[id].feel, 2, id);
});

// W7 分軌疊層：stems 是選填；有寫就要合法，且一定要留完整混音當退路
test('stems：合法的分軌通過；格式錯、沒有混音退路、疊層超過 5 條都擋下', () => {
  const base = JSON.parse(JSON.stringify(load('charts/tempest.js').tempest));
  const url = base.audio || base.meta.audio;
  assert.ok(url, 'tempest 有混音');
  assert.deepEqual(BA.validateChart({ ...base, stems: { base: ['a.mp3'], layers: ['b.mp3', 'c.mp3'] } }), [], '合法');
  assert.deepEqual(BA.validateChart({ ...base, stems: { base: ['a.mp3'], layers: [] } }), [], '疊層可以是空的');
  const errs = (stems, chart = base) => BA.validateChart({ ...chart, stems }).join('|');
  assert.match(errs({ layers: ['b.mp3'] }), /stems\.base/);
  assert.match(errs({ base: [], layers: ['b.mp3'] }), /stems\.base/);
  assert.match(errs({ base: ['a.mp3'] }), /stems\.layers/);
  assert.match(errs({ base: ['a.mp3'], layers: [''] }), /stems\.layers/);
  assert.match(errs({ base: [3], layers: [] }), /stems\.base/);
  assert.match(errs({ base: ['a.mp3'], layers: ['1', '2', '3', '4', '5', '6'] }), /最多 5/);
  const noMix = JSON.parse(JSON.stringify(base)); delete noMix.audio; if (noMix.meta) delete noMix.meta.audio;
  assert.match(errs({ base: ['a.mp3'], layers: [] }, noMix), /混音/);
});
