// tools/audio-onsets.mjs：純函式（FFT、通量、拍點網格、小節相位、落牌草稿）＋ 用 click fixture 端到端驗證（需要 ffmpeg）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  fft, analyzeBands, gridScore, bestOffset, bestBpmOffset, barPhase, stepStrengths, percentile,
  suggestDeals, dealStats, decodeMono, haveFfmpeg, clickWav, SR,
} from '../tools/audio-onsets.mjs';
const require = createRequire(import.meta.url);
const BA = require('../src/config.js');
require('../src/chart.js');

const skipFfmpeg = haveFfmpeg() ? false : 'ffmpeg not found';
const FIXTURE = fileURLToPath(new URL('./fixtures/click-120bpm.wav', import.meta.url));

test('fft: 單一頻率的弦波能量集中在對應頻格', () => {
  const n = 64, re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = Math.sin(2 * Math.PI * 5 * i / n);
  fft(re, im);
  const mag = Array.from(re, (v, k) => Math.hypot(v, im[k]));
  assert.ok(Math.abs(mag[5] - n / 2) < 1e-6, String(mag[5]));
  assert.ok(mag.every((m, k) => k === 5 || k === n - 5 || m < 1e-6));
});

test('percentile: 線性內插', () => {
  assert.equal(percentile([1, 2, 3, 4, 5], 50), 3);
  assert.equal(percentile([0, 10], 25), 2.5);
  assert.equal(percentile([], 50), 0);
});

test('合成的每拍脈衝：包絡、拍點強度比、最佳 offset 與 bpm', () => {
  // 100 BPM、每拍一聲短脈衝、起音在 t = 0.1 + k×0.6 s
  const bpm = 100, beat = 60 / bpm, t0 = 0.1, x = new Float32Array(Math.floor(SR * 20));
  for (let b = 0; t0 + b * beat < 19.5; b++) {
    const s0 = Math.round((t0 + b * beat) * SR);
    for (let i = 0; i < 400; i++) x[s0 + i] = Math.sin(2 * Math.PI * 1000 * i / SR) * Math.exp(-i / 80) * 0.8;
  }
  const env = analyzeBands(x).full;
  const steps = 32 * 4;
  const best = bestOffset(env, bpm, steps);
  assert.ok(Math.abs(best.offset - t0) < 0.015, `offset ${best.offset}`);
  assert.ok(best.score > 3, `score ${best.score}`);
  assert.ok(gridScore(env, bpm, t0, steps) > 3);
  assert.ok(gridScore(env, bpm, t0 + beat / 2, steps) < gridScore(env, bpm, t0, steps) / 3, '錯開半拍時強度比應明顯較低');
  const all = bestBpmOffset(env, bpm, steps);
  assert.ok(Math.abs(all.bpm - bpm) <= 0.1, `bpm ${all.bpm}`);
});

test('barPhase: 小節頭較強的 low 包絡 → j 對應的候選最高', () => {
  // 手造 low 包絡：每拍 1，第 2 拍（j=1）起算的小節頭為 3
  const bpm = 120, steps = 64, st = 60 / bpm / 4, env = new Float64Array(Math.ceil(SR / 256 * 12));
  for (let k = 0; k < steps; k += 4) {
    const f = Math.round((k * st + 0.012) * SR / 256 - 2);
    env[f] = ((k / 4) % 4 === 1) ? 3 : 1;
  }
  const ph = barPhase(env, bpm, 0, steps);
  assert.equal(ph.length, 4);
  const top = ph.reduce((a, b) => (b.ratio > a.ratio ? b : a));
  assert.equal(top.j, 1);
  assert.ok(Math.abs(top.offset - 60 / bpm) < 1e-9);
});

test('suggestDeals: 同軌間隔、link 停牌、quiet 模式的奇數小節', () => {
  const sections = [
    { key: 'A', bars: 4, tracks: 'AS' },
    { key: 'L', bars: 4, tracks: 'AS', link: true },
  ];
  const steps = 8 * 16, flat = new Float64Array(steps).fill(1);
  const strong = new Float64Array(steps).fill(1);
  for (let i = 0; i < steps; i += 3) strong[i] = 5;
  const sug = suggestDeals(sections, { low: strong, mid: flat, high: flat }, 15, 4, 0, 1);
  // 同軌間隔 ≥ 15 步
  for (const tr of 'AS') {
    const abs = [];
    let base = 0;
    sections.forEach((s, i) => { sug[i].deal[tr].forEach((b, bi) => b.forEach((x) => abs.push(base + bi * 16 + x))); base += s.bars * 16; });
    for (let i = 1; i < abs.length; i++) assert.ok(abs[i] - abs[i - 1] >= 15, `${tr} ${abs[i - 1]}→${abs[i]}`);
  }
  // link 段奇數小節 0–3 步不放牌
  for (const tr of 'AS') sug[1].deal[tr].forEach((b, bi) => { if (bi % 2 === 1) assert.ok(b.every((x) => x >= 4), `${tr} bar ${bi}`); });
  // quiet：奇數小節全空；偶數小節首軌在第 0 步、其餘在 12–14 步
  const q = suggestDeals(sections.slice(1), { low: strong, mid: flat, high: flat }, 15, 4, 0, 2, true);
  q[0].deal.A.forEach((b, bi) => { if (bi % 2 === 1) assert.deepEqual(b, []); else assert.deepEqual(b, [0]); });
  q[0].deal.S.forEach((b, bi) => { if (bi % 2 === 1) assert.deepEqual(b, []); else assert.ok(b[0] >= 12 && b[0] <= 14); });
});

test('dealStats: 以 planDeals 保留後的牌與各軌對應頻段統計', () => {
  const chart = { id: 't', bpm: 120, sections: [{ key: 'X', bars: 2, tracks: 'AS', deal: { A: [[0, 4]], S: [[0]] } }] };
  const plan = BA.planDeals(chart, { gapMs: 1250, maxEmptyMs: 0, holdSteps: 4 });
  const strengths = { low: new Float64Array(32), mid: new Float64Array(32), high: new Float64Array(32) };
  for (let i = 0; i < 32; i++) { strengths.low[i] = 0.1; strengths.mid[i] = 0.1; }
  strengths.low[0] = 9; strengths.low[16] = 9; strengths.mid[0] = 9; strengths.mid[16] = 9;
  const st = dealStats(chart, plan, strengths);
  // 120 BPM 一步 125 ms，間隔 1250 ms ＝ 10 步：A 的第 0、4 步只留第 0 步，下一小節的第 0 步（距 16 步）留下
  assert.deepEqual(st.kept.map((k) => k[0] + ':' + k[1]).sort(), ['A:0', 'A:16', 'S:0', 'S:16']);
  assert.deepEqual(st.dropped.map((k) => k[0] + ':' + k[1]).sort(), ['A:20', 'A:4']);
  assert.equal(st.perTrack.A.pct, 100);
});

test('clickWav: 單聲道 16-bit wav 標頭與長度', () => {
  const w = clickWav([['A', 0.5], ['S', 1]], 2, 44100);
  assert.equal(w.toString('ascii', 0, 4), 'RIFF');
  assert.equal(w.readUInt16LE(22), 1);
  assert.equal(w.readUInt32LE(40), 2 * 44100 * 2);
});

test('click fixture（120 BPM、offset 0、每拍一聲）：最佳 offset、bpm、拍點強度比', { skip: skipFfmpeg }, () => {
  const x = decodeMono(FIXTURE);
  const env = analyzeBands(x);
  const steps = 8 * 16;
  const best = bestOffset(env.full, 120, steps);
  assert.ok(Math.abs(best.offset) < 0.01, `offset ${best.offset}`);
  assert.ok(best.score > 3, `ratio ${best.score}`);
  const all = bestBpmOffset(env.full, 120, steps);
  assert.ok(Math.abs(all.bpm - 120) <= 0.1, `bpm ${all.bpm}`);
  assert.ok(stepStrengths(env.full, 120, best.offset, steps)[0] >= 0);
});
