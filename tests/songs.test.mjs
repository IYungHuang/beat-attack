import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const BA = require('../src/chart.js');
require('../src/music.js');
const charts = {};
for (const id of ['full', 'night', 'overclock']) {
  const b = { ...BA, charts: {} };
  new Function('BA', read(`charts/${id}.js`))(b);
  charts[id] = b.charts[id];
}
const { full, night, overclock } = charts;
const ids = ['full', 'night', 'overclock'];

test('all three charts exist, ids match, and validate clean', () => {
  for (const id of ids) {
    assert.ok(charts[id], id);
    assert.equal(charts[id].id, id);
    assert.deepEqual(BA.validateChart(charts[id]), [], id);
  }
});

test('BPM, duration, difficulty, theme motif per song', () => {
  assert.equal(full.bpm, 120);
  assert.equal(night.bpm, 100);
  assert.equal(overclock.bpm, 140);
  assert.ok(Math.abs(BA.chartDuration(night) - 100) <= 5, String(BA.chartDuration(night)));
  assert.ok(Math.abs(BA.chartDuration(overclock) - 80) <= 5, String(BA.chartDuration(overclock)));
  assert.deepEqual([full, night, overclock].map((c) => c.meta.difficulty), [2, 1, 3]);
  assert.deepEqual([full, night, overclock].map((c) => c.meta.theme.motif), ['pulse', 'night', 'bolt']);
});

test('full meta values are as specified; titles all distinct', () => {
  assert.deepEqual(full.meta, { title: '霓虹心跳', difficulty: 2, theme: { primary: '#ff3d6e', secondary: '#37e8ff', motif: 'pulse' } });
  assert.equal(night.meta.title, '夜行');
  assert.equal(overclock.meta.title, '超頻');
  assert.equal(new Set(ids.map((i) => charts[i].meta.title)).size, 3);
});

test('new songs set meta.goal; full does not', () => {
  assert.equal(full.meta.goal, undefined);
  for (const c of [night, overclock]) {
    assert.ok(c.meta.goal.score > 0 && Number.isInteger(c.meta.goal.score));
    assert.ok(c.meta.goal.harmonies >= 0);
  }
});

test('chart density strictly increases with difficulty: night < full < overclock', () => {
  const d = (c) => BA.chartDensity(c);
  assert.ok(d(night) < d(full), `${d(night)} < ${d(full)}`);
  assert.ok(d(full) < d(overclock), `${d(full)} < ${d(overclock)}`);
});

test('kit, chord progression and BPM differ pairwise (full uses musicOf defaults)', () => {
  const m = Object.fromEntries(ids.map((i) => [i, BA.musicOf(charts[i])]));
  assert.equal(full.music, undefined);
  for (const [a, b] of [['full', 'night'], ['full', 'overclock'], ['night', 'overclock']]) {
    assert.notEqual(m[a].kit, m[b].kit, `kit ${a}/${b}`);
    assert.notDeepEqual(m[a].chords, m[b].chords, `chords ${a}/${b}`);
    assert.notDeepEqual(m[a].roots, m[b].roots, `roots ${a}/${b}`);
    assert.notEqual(charts[a].bpm, charts[b].bpm, `bpm ${a}/${b}`);
  }
  assert.equal(m.night.kit, 'syncopated');
  assert.equal(m.overclock.kit, 'fourfloor');
  for (const id of ['night', 'overclock']) {
    assert.ok(m[id].motif && m[id].motif.length > 0, id + ' motif');
    assert.ok(m[id].motif.every((i) => i < m[id].scale.length), id + ' motif in scale');
  }
});

test('section structure of the new songs differs from full', () => {
  const sig = (c) => c.sections.map((s) => s.key + s.bars).join(',');
  assert.notEqual(sig(night), sig(full));
  assert.notEqual(sig(overclock), sig(full));
  assert.notEqual(sig(night), sig(overclock));
});

test('full.js sections are untouched (equal to golden fixture)', () => {
  assert.deepEqual(full.sections, JSON.parse(read('tests/fixtures/full-song.json')));
});

test('meta.goal values are valid and match docs/design/balance-v0.4.md', () => {
  const doc = read('docs/design/balance-v0.4.md');
  const goalCell = (name) => {
    const row = doc.split('\n').find((l) => l.startsWith('| ' + name));
    assert.ok(row, 'doc row for ' + name);
    return row.split('|').map((c) => c.trim())[6];
  };
  for (const [c, name] of [[night, 'night'], [overclock, 'overclock']]) {
    const g = c.meta.goal;
    assert.ok(Number.isInteger(g.score) && g.score > 0);
    assert.ok(Number.isInteger(g.harmonies) && g.harmonies >= 1 && g.harmonies <= 3);
    assert.equal(goalCell(name), `${g.score}／${g.harmonies}`, name + ' doc goal');
  }
  assert.match(goalCell('full'), /2600／1/);
  assert.deepEqual(night.meta.goal, { score: 2200, harmonies: 1 });
  assert.deepEqual(overclock.meta.goal, { score: 2600, harmonies: 1 });
});

test('redline tournament chart exists, validates clean, and meets ★5 specs', () => {
  const b = { ...BA, charts: {} };
  new Function('BA', read('charts/redline.js'))(b);
  const redline = b.charts.redline;
  assert.ok(redline, 'redline exists');
  assert.equal(redline.id, 'redline');
  assert.deepEqual(BA.validateChart(redline), []);
  assert.equal(redline.bpm, 170);
  assert.equal(redline.meta.difficulty, 5);
  assert.equal(redline.meta.title, '紅線脈衝');
  assert.equal(redline.meta.theme.motif, 'bolt');
  assert.ok(Math.abs(BA.chartDuration(redline) - 164.3) <= 2, 'duration matches MP3（音樂約 164.3 秒結束，檔尾是靜音）: ' + BA.chartDuration(redline));
  assert.ok(BA.chartDensity(redline) > BA.chartDensity(tempest), 'redline density is higher than tempest (★4)');
});

test('all new charts (echo, goal, tempest, shells, equator, abyssal, neural) exist and validate clean', () => {
  const newIds = ['echo', 'goal', 'tempest', 'shells', 'equator', 'abyssal', 'neural'];
  for (const id of newIds) {
    const b = { ...BA, charts: {} };
    new Function('BA', read(`charts/${id}.js`))(b);
    const c = b.charts[id];
    assert.ok(c, id + ' exists');
    assert.equal(c.id, id);
    assert.deepEqual(BA.validateChart(c), [], id + ' validates clean');
    assert.ok(c.bpm >= 60 && c.bpm <= 200, id + ' bpm range');
    assert.ok(c.meta.difficulty >= 1 && c.meta.difficulty <= 5, id + ' difficulty 1-5');
    assert.ok(c.meta.title && c.meta.title.length > 0, id + ' title');
    assert.ok(['pulse', 'night', 'bolt'].includes(c.meta.theme.motif), id + ' motif');
    assert.ok(c.meta.goal && c.meta.goal.score > 0, id + ' goal');
    assert.ok(c.audio && fs.existsSync(new URL('../' + c.audio, import.meta.url)), id + ' audio file exists on disk');
  }
});


// ---- W2：tempest 照 mp3 重新對拍 ----
const loadChart = (id) => { const b = { ...BA, charts: {} }; new Function('BA', read(`charts/${id}.js`))(b); return b.charts[id]; };
const CFG = require('../src/config.js').CONFIG;
const tempest = loadChart('tempest');

test('tempest：校正後的 offset／目標鎖定，且通過驗證', () => {
  assert.deepEqual(BA.validateChart(tempest), []);
  assert.equal(tempest.bpm, 180);
  assert.equal(tempest.offset, 0.045);
  assert.deepEqual(tempest.meta.goal, { score: 3100, harmonies: 1 });
  assert.equal(tempest.sections.reduce((n, s) => n + s.bars, 0), 67);
});

test('tempest：至少 2 段攻防（hex）、2 段連線（link）；預覽落在副歌', () => {
  assert.ok(tempest.sections.filter((s) => s.hex).length >= 2);
  assert.ok(tempest.sections.filter((s) => s.link).length >= 2);
  let b = 0;
  const starts = {};
  tempest.sections.forEach((s) => { starts[s.key] = b; b += s.bars; });
  assert.equal(tempest.meta.preview.startBar, starts.DROP1);
});

test('tempest：normal 的同軌間隔下，planDeals 刪牌 ≤ 10%', () => {
  const n = CFG.nova.normal;
  const plan = BA.planDeals(tempest, { gapMs: n.laneGapMs, maxEmptyMs: n.maxEmptyMs, holdSteps: CFG.linkHoldSteps });
  const all = BA.planDeals(tempest, { holdSteps: CFG.linkHoldSteps });
  assert.ok(plan.list.length >= 0.9 * all.list.length, `${plan.list.length}/${all.list.length}`);
});

test('所有有 audio 的譜：頂層 offset／audio 與 meta 一致（遊戲讀頂層優先，兩處必須同步）', () => {
  const dir = new URL('../charts/', import.meta.url);
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.js') || f === 'manifest.js') continue;
    const c = loadChart(f.replace(/\.js$/, ''));
    if (!c || !(c.audio || (c.meta && c.meta.audio))) continue;
    n++;
    assert.equal(c.audio, c.meta && c.meta.audio, c.id + ' audio');
    assert.equal(c.offset, c.meta && c.meta.offset, c.id + ' offset');
  }
  assert.ok(n >= 8, 'mp3 曲數 ' + n);
});
