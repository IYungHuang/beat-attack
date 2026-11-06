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

// ---- W3：redline 照 mp3 重新對拍（★5）；W7：改用 167 秒完整版（前 64 小節和舊版同一段音樂） ----
test('redline：校正後的 offset／目標／小節數鎖定，且通過驗證', () => {
  assert.deepEqual(BA.validateChart(redline), []);
  assert.equal(redline.bpm, 170);
  assert.equal(redline.offset, 0.561);
  assert.equal(redline.meta.offset, 0.561);
  assert.equal(redline.audio, redline.meta.audio);
  assert.equal(redline.meta.difficulty, 5);
  assert.deepEqual(redline.meta.goal, { score: 5200, harmonies: 1 });
  assert.equal(redline.sections.reduce((n, s) => n + s.bars, 0), 116);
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

test('redline：★5 密度（normal 保留後）≥ 1.95 牌／秒，且不低於 tempest ★4', () => {
  const dur = 166.87; // mp3 長度（秒）
  const r = keptCount(redline) / dur;
  const t = keptCount(tempest) / 90.05;
  assert.ok(r >= 1.95, 'redline ' + r.toFixed(2));
  assert.ok(r >= t, `redline ${r.toFixed(2)} vs tempest ${t.toFixed(2)}`);
});

test('redline：分軌和混音都在，底層鼓與低音、疊層其他與人聲', () => {
  assert.deepEqual(redline.stems.base.map((u) => u.split('/').pop()), ['drums.mp3', 'bass.mp3']);
  assert.deepEqual(redline.stems.layers.map((u) => u.split('/').pop()), ['other.mp3', 'vocals.mp3']);
  for (const u of [...redline.stems.base, ...redline.stems.layers, redline.audio]) assert.ok(fs.existsSync(new URL('../' + u, import.meta.url)), u);
});

test('分軌曲目：redline、echo、shells、goal、tempest 都用漸進曲線；echo、shells、tempest 的譜面與 offset 沒動（goal 2026-11-07 換全長版）', () => {
  const echo = loadChart('echo'), shells = loadChart('shells'), goal = loadChart('goal');
  for (const c of [redline, echo, shells, goal, tempest]) {
    assert.deepEqual(BA.validateChart(c), []);
    assert.deepEqual(c.stems.curves, ['backing', 'vocal'], c.id);
    for (const u of [...c.stems.base, ...c.stems.layers]) assert.ok(fs.existsSync(new URL('../' + u, import.meta.url)), u);
  }
  assert.equal(echo.offset, 0.027);
  assert.equal(echo.sections.reduce((n, s) => n + s.bars, 0), 132);
  assert.equal(shells.offset, 0.027);
  assert.equal(shells.sections.reduce((n, s) => n + s.bars, 0), 68);
  assert.equal(goal.offset, 0.414);
  assert.equal(goal.sections.reduce((n, s) => n + s.bars, 0), 102);
  assert.equal(tempest.offset, 0.045);
  assert.equal(tempest.sections.reduce((n, s) => n + s.bars, 0), 67);
});

test('新曲 kiminokoe（君の声が呼ぶ方へ）：全曲 136 小節、★3、180 BPM 半速感，分軌與混音都在，已登錄', () => {
  const k = loadChart('kiminokoe');
  assert.deepEqual(BA.validateChart(k), []);
  assert.equal(k.bpm, 180); assert.equal(k.feel, 2); assert.equal(k.offset, 0.009); assert.equal(k.meta.offset, 0.009);
  assert.equal(k.meta.title, '君の声が呼ぶ方へ'); assert.equal(k.meta.difficulty, 3);
  assert.equal(k.sections.reduce((n, s) => n + s.bars, 0), 136);
  assert.deepEqual(k.stems.curves, ['backing', 'vocal']);
  for (const u of [...k.stems.base, ...k.stems.layers, k.audio]) assert.ok(fs.existsSync(new URL('../' + u, import.meta.url)), u);
  assert.ok(read('charts/manifest.js').includes("'kiminokoe.js'"));
});

test('新曲 haneul（하늘 너머 너에게）：135 小節（不超過 180.9 秒的音檔）、★2、正常速度感、全程三軌以內', () => {
  const h = loadChart('haneul');
  assert.deepEqual(BA.validateChart(h), []);
  assert.equal(h.bpm, 180); assert.equal(h.feel, undefined); assert.equal(h.offset, 0.141); assert.equal(h.meta.offset, 0.141);
  assert.equal(h.meta.title, '하늘 너머 너에게'); assert.equal(h.meta.difficulty, 2);
  assert.equal(h.sections.reduce((n, s) => n + s.bars, 0), 135);
  assert.ok(BA.chartDuration(h) < 180.9, '譜面不超過音檔長度');
  assert.ok(h.sections.every((s) => !s.tracks.includes('F')), '沒有第四軌');
  assert.deepEqual(h.stems.curves, ['backing', 'vocal']);
  for (const u of [...h.stems.base, ...h.stems.layers, h.audio]) assert.ok(fs.existsSync(new URL('../' + u, import.meta.url)), u);
  assert.ok(read('charts/manifest.js').includes("'haneul.js'"));
});

test('新曲 yaiba（刃の誓い）：112 小節、★4、172 BPM 半速感，分軌與混音都在，已登錄', () => {
  const y = loadChart('yaiba');
  assert.deepEqual(BA.validateChart(y), []);
  assert.equal(y.bpm, 172); assert.equal(y.feel, 2); assert.equal(y.offset, 0.028); assert.equal(y.meta.offset, 0.028);
  assert.equal(y.meta.title, '刃の誓い'); assert.equal(y.meta.difficulty, 4);
  assert.equal(y.sections.reduce((n, s) => n + s.bars, 0), 112);
  assert.deepEqual(y.stems.curves, ['backing', 'vocal']);
  for (const u of [...y.stems.base, ...y.stems.layers, y.audio]) assert.ok(fs.existsSync(new URL('../' + u, import.meta.url)), u);
  assert.ok(read('charts/manifest.js').includes("'yaiba.js'"));
});

test('新曲 revenger（致可愛的復仇者）：88 小節、★1、120 BPM，混音用原曲，分軌都在，已登錄', () => {
  const r = loadChart('revenger');
  assert.deepEqual(BA.validateChart(r), []);
  assert.equal(r.bpm, 120); assert.equal(r.offset, 0.982); assert.equal(r.meta.offset, 0.982);
  assert.equal(r.meta.title, '致可愛的復仇者'); assert.equal(r.meta.difficulty, 1);
  assert.equal(r.sections.reduce((n, s) => n + s.bars, 0), 88);
  assert.deepEqual(r.stems.curves, ['backing', 'vocal']);
  for (const u of [...r.stems.base, ...r.stems.layers, r.audio]) assert.ok(fs.existsSync(new URL('../' + u, import.meta.url)), u);
  assert.ok(read('charts/manifest.js').includes("'revenger.js'"));
});

test('新曲 energetic（Energetic Rhythm Version）：120 小節、★3、164 BPM 半速感，混音用原曲，分軌都在，已登錄', () => {
  const e = loadChart('energetic');
  assert.deepEqual(BA.validateChart(e), []);
  assert.equal(e.bpm, 164); assert.equal(e.feel, 2); assert.equal(e.offset, 0.033); assert.equal(e.meta.difficulty, 3);
  assert.equal(e.sections.reduce((n, s) => n + s.bars, 0), 120);
  assert.deepEqual(e.stems.curves, ['backing', 'vocal']);
  for (const u of [...e.stems.base, ...e.stems.layers, e.audio]) assert.ok(fs.existsSync(new URL('../' + u, import.meta.url)), u);
  assert.ok(read('charts/manifest.js').includes("'energetic.js'"));
});

test('有音檔的曲目都用原曲封面，檔案都在', () => {
  for (const id of ['redline', 'echo', 'goal', 'tempest', 'shells', 'equator', 'abyssal', 'neural', 'kiminokoe', 'haneul', 'yaiba', 'revenger', 'energetic']) {
    const c = loadChart(id);
    assert.equal(c.meta.cover, `assets/art/covers/${id}.webp`);
    assert.ok(fs.existsSync(new URL('../' + c.meta.cover, import.meta.url)), c.meta.cover);
  }
});
