// tools/audio-onsets.mjs：純函式（FFT、通量、拍點網格、小節相位、落牌草稿）＋ 用 click fixture 端到端驗證（需要 ffmpeg）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  fft, analyzeBands, gridScore, bestOffset, bestBpmOffset, barPhase, stepStrengths, percentile,
  suggestDeals, dealStats, decodeMono, haveFfmpeg, clickWav, SR, driftTrend, TRACK_BAND, bpmScan, bpmCheck, relLabel, foldOnset,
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

// ---- 動態規劃草稿（--suggest）
// 舊版逐小節貪婪法（W2 以前的 suggestDeals）：留作反例，證明這組資料上它會往小節尾漂。
function greedyReference(sections, strengths, gapSteps, holdSteps = 4, grid = 2) {
  const last = {}, out = [];
  let base = 0;
  for (const s of sections) {
    const deal = {};
    for (const tr of s.tracks) deal[tr] = [];
    for (let bi = 0; bi < s.bars; bi++) {
      const taken = new Set();
      for (const tr of s.tracks) {
        const env = strengths[TRACK_BAND[tr]];
        let pick = -1, pv = -1;
        for (let x = 0; x <= 15; x += grid) {
          const abs = base + bi * 16 + x;
          if (s.link && bi % 2 === 1 && x < holdSteps) continue;
          if (taken.has(x)) continue;
          if (last[tr] !== undefined && abs - last[tr] < gapSteps) continue;
          const v = env[abs] || 0;
          if (v > pv + 1e-9) { pv = v; pick = x; }
        }
        if (pick >= 0) { deal[tr].push([pick]); taken.add(pick); last[tr] = base + bi * 16 + pick; } else deal[tr].push([]);
      }
    }
    out.push({ key: s.key, deal });
    base += s.bars * 16;
  }
  return out;
}
const flatten = (sug, tr) => sug.flatMap((s) => s.deal[tr].flatMap((b) => b));

test('suggestDeals（DP）: 快曲速（gap 15）下不往小節尾漂；舊貪婪法在同資料上會漂', () => {
  // 每步強度相同、只有每小節第 0 步較強（2），但第 0 小節第 6 步有個更強的誘餌（3）。
  // 貪婪法第 0 小節選誘餌 6，之後每小節最早只能選 ≥ 5 的位置，永遠回不到第 0 步；DP 犧牲第 0 小節的 1 分換回之後每小節的第 0 步。
  const bars = 40, steps = bars * 16, env = new Float64Array(steps).fill(1);
  for (let i = 0; i < steps; i += 16) env[i] = 2;
  env[6] = 3;
  const strengths = { low: env, mid: env, high: env };
  const sections = [{ key: 'X', bars, tracks: 'AS' }];
  const dp = suggestDeals(sections, strengths, 15, 4, 0, 2);
  for (const tr of 'A') {
    const xs = flatten(dp, tr);
    assert.ok(xs.length >= bars / 2, `${tr} 張數 ${xs.length}`);
    assert.ok(xs.filter((x) => x % 8 === 0).length >= xs.length / 2, `${tr} 一半以上落在小節頭（第 0／8 步）：${xs}`);
    assert.ok(Math.max(...xs) <= 8, `${tr} 不應漂到小節尾：${xs}`);
  }
  assert.ok(flatten(dp, 'A').filter((x) => x === 0).length >= bars / 2);
  // 反例：同一份資料上貪婪法的 A 軌卡在第 6 步（以及更後面），小節頭不到一半
  const ax = flatten(greedyReference(sections, strengths, 15, 4, 2), 'A');
  assert.ok(ax.filter((x) => x % 8 === 0).length < ax.length / 2, `貪婪法 A 軌小節頭不到一半：${ax}`);
  assert.ok(ax.filter((x) => x >= 5).length >= ax.length - 1, `貪婪法 A 軌卡在第 5 步之後：${ax}`);
});

test('suggestDeals（DP）: 同軌間隔跨段、同小節不同軌不同步、link 停牌步、minStrength 候選', () => {
  const sections = [{ key: 'A', bars: 3, tracks: 'AS' }, { key: 'L', bars: 5, tracks: 'AS', link: true }];
  const steps = 8 * 16, env = new Float64Array(steps).map((_, i) => 1 + (i * 7) % 5);
  const sug = suggestDeals(sections, { low: env, mid: env, high: env }, 15, 4, 0, 1);
  const abs = { A: [], S: [] };
  let base = 0;
  sections.forEach((s, i) => { for (const tr of 'AS') sug[i].deal[tr].forEach((b, bi) => b.forEach((x) => abs[tr].push(base + bi * 16 + x))); base += s.bars * 16; });
  for (const tr of 'AS') for (let i = 1; i < abs[tr].length; i++) assert.ok(abs[tr][i] - abs[tr][i - 1] >= 15, `${tr} ${abs[tr][i - 1]}→${abs[tr][i]}`);
  sug.forEach((s, i) => s.deal.A.forEach((b, bi) => { if (b.length && s.deal.S[bi].length) assert.notEqual(b[0], s.deal.S[bi][0], `同步 ${i}:${bi}`); }));
  sug[1].deal.A.forEach((b, bi) => { if (bi % 2 === 1) assert.ok(b.every((x) => x >= 4)); });
  // minStrength 高於所有位置：候選為空，不放牌
  const none = suggestDeals(sections, { low: env, mid: env, high: env }, 15, 4, 99, 1);
  assert.equal(flatten(none, 'A').length + flatten(none, 'S').length, 0);
});

test('suggestDeals（DP）: downbeatBonus／cardCost 影響取捨；maxEmptySteps 補牌', () => {
  const bars = 8, steps = bars * 16, env = new Float64Array(steps).fill(1);
  for (let i = 0; i < steps; i++) if (i % 16 === 6) env[i] = 1.3;   // 第 6 步略強於小節頭
  const s1 = [{ key: 'X', bars, tracks: 'A' }], st = { low: env, mid: env, high: env };
  const noBonus = flatten(suggestDeals(s1, st, 16, 4, 0, 2, false, { beatBonus: 0, downbeatBonus: 0 }), 'A');
  const bonus = flatten(suggestDeals(s1, st, 16, 4, 0, 2, false, { beatBonus: 0, downbeatBonus: 0.5 }), 'A');
  assert.ok(noBonus.length && noBonus.every((x) => x === 6), `不加分選最強的第 6 步：${noBonus}`);
  assert.ok(bonus.length && bonus.every((x) => x === 0), `加分後選小節頭：${bonus}`);
  assert.equal(flatten(suggestDeals(s1, st, 16, 4, 0, 2, false, { beatBonus: 0, cardCost: 5 }), 'A').length, 0);
  // gap 16 步、強起音只在偶數小節頭，DP 每 2 小節放一張（空窗 32）；maxEmptySteps 24 時補牌，合併空窗 ≤ 24
  const s2 = [{ key: 'X', bars: 12, tracks: 'A' }], e2 = new Float64Array(12 * 16).fill(1);
  for (let i = 0; i < e2.length; i++) if (i % 32 <= 2) e2[i] = 3;   // 強起音只在偶數小節頭
  const sug = suggestDeals(s2, { low: e2, mid: e2, high: e2 }, 16, 4, 0, 2, false, { cardCost: 2, beatBonus: 0, maxEmptySteps: 24 });
  const all = [];
  for (const tr of 'A') sug[0].deal[tr].forEach((b, bi) => b.forEach((x) => all.push(bi * 16 + x)));
  all.sort((u, v) => u - v);
  let prev = 0, mx = 0;
  for (const t of all.concat([12 * 16])) { mx = Math.max(mx, t - prev); prev = t; }
  assert.ok(mx <= 24, `最長空窗 ${mx}`);
  const none = suggestDeals(s2, { low: e2, mid: e2, high: e2 }, 16, 4, 0, 2, false, { cardCost: 2, beatBonus: 0 });
  const n0 = []; for (const tr of 'A') none[0].deal[tr].forEach((b, bi) => b.forEach((x) => n0.push(bi * 16 + x)));
  assert.ok(all.length > n0.length, '補牌前較少');
});

test('dealStats: 非連線段的正拍、小節頭比例與 16 步分布', () => {
  const chart = { id: 't', bpm: 120, sections: [
    { key: 'N', bars: 2, tracks: 'AS', deal: { A: [[0], [8]], S: [[2], [4]] } },
    { key: 'L', bars: 1, tracks: 'AS', link: true, deal: { A: [[1]], S: [[3]] } },
  ] };
  const plan = BA.planDeals(chart, { gapMs: 0, maxEmptyMs: 0, holdSteps: 0 });
  const z = new Float64Array(48);
  const nl = dealStats(chart, plan, { low: z, mid: z, high: z }).nonLink;
  assert.equal(nl.n, 4);   // link 段的 2 張不計
  assert.equal(nl.beatPct, 75);   // 0、8、4 在正拍；2 不是
  assert.equal(nl.downPct, 50);   // 0、8
  assert.deepEqual(nl.dist, [1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]);
});

test('bpmScan／bpmCheck: 120 BPM click fixture 傳入 136 要警告，傳入 120 不警告', { skip: skipFfmpeg }, () => {
  const x = decodeMono(FIXTURE), env = analyzeBands(x).full, steps = 8 * 16;
  const top = bpmScan(env);
  assert.ok(top.length >= 1 && top.length <= 3);
  const bad = bpmCheck(env, 136, bestOffset(env, 136, steps).score);
  assert.equal(bad.warn, true, JSON.stringify(bad));
  assert.ok(bad.reasons.length >= 1);
  const good = bpmCheck(env, 120, bestOffset(env, 120, steps).score);
  assert.equal(good.warn, false, good.reasons.join(';'));
  assert.equal(relLabel(240, 120), '2 倍');
  assert.equal(relLabel(60, 120), '1/2');
  assert.equal(relLabel(180, 120), '3/2');
  assert.equal(relLabel(136, 120), '');
});

test('foldOnset: 合成脈衝的時域起音落在脈衝開始處，與假設的通量 offset 的差被量出', () => {
  // 120 BPM，每拍在 t0 + 0.5k 放一個 10 ms 的雜訊脈衝；t0 = 0.037
  const x = new Float32Array(10 * SR);
  let seed = 1; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
  const t0 = 0.037;
  for (let k = 0; k < 19; k++) for (let i = 0; i < 0.01 * SR; i++) x[Math.round((t0 + 0.5 * k) * SR) + i] = rnd() * 0.8;
  const r = foldOnset(x, 120, 0.0);   // 假設通量最佳 offset 為 0（比實際早 37 ms）
  assert.ok(Math.abs(r.offset - t0) <= 0.008, `時域起音 ${r.offset}`);
  assert.ok(Math.abs(r.devMs - 37) <= 8, `差 ${r.devMs} ms`);
});

test('driftTrend: 散布 ±20 ms 無趨勢不建議改 bpm；線性 30 ms 漂移會建議；窗口不足無法判斷', () => {
  // 8 小節一窗（120 BPM：每窗 16 s），10 個窗口
  const win = (i, dev, score = 5) => ({ t: i * 16, dev: dev / 1000, score });
  const noisy = Array.from({ length: 10 }, (_, i) => win(i, i % 2 ? 20 : -20));
  const a = driftTrend(noisy);
  assert.equal(a.ok, true);
  assert.ok(Math.abs(a.trendMs) <= 25, `無趨勢 ${a.trendMs}`);
  assert.ok(a.maxDevMs >= 40 - 1e-6 && a.spreadMs <= 40 + 1e-6);
  const lin = Array.from({ length: 10 }, (_, i) => win(i, (30 * i) / 9));
  const b = driftTrend(lin);
  assert.ok(Math.abs(b.trendMs - 30 * 9 * 16 / (9 * 16)) < 0.5 || Math.abs(b.trendMs - 30) < 0.5, `線性 ${b.trendMs}`);
  assert.ok(Math.abs(b.trendMs) > 25);
  assert.ok(b.spreadMs < 1e-6);
  // 低信心窗口不計入（即使偏差很大）
  const withLow = lin.concat([{ t: 200, dev: 0.5, score: 1 }]);
  assert.ok(Math.abs(driftTrend(withLow).trendMs - b.trendMs) < 1e-6);
  // 高信心窗口 < 2：無法判斷
  assert.equal(driftTrend([win(0, 0), { t: 16, dev: 0.1, score: 1 }]).ok, false);
  assert.equal(driftTrend([]).ok, false);
});

test('suggestDeals（DP 多張）: gap 10 一小節可放 2 張；gap ≥ 16 每小節最多 1 張；beatBonus 偏好正拍', () => {
  const bars = 6, steps = bars * 16, env = new Float64Array(steps).fill(1);
  for (let i = 0; i < steps; i += 4) env[i] = 2;   // 每個正拍較強
  const st = { low: env, mid: env, high: env }, sec = [{ key: 'X', bars, tracks: 'A' }];
  const g10 = suggestDeals(sec, st, 10, 4, 0, 2);
  const per = g10[0].deal.A;
  assert.ok(per.some((b) => b.length >= 2), `gap 10 應有小節放 2 張：${JSON.stringify(per)}`);
  const xs = g10[0].deal.A.flatMap((b, bi) => b.map((x) => bi * 16 + x));
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= 10, `${xs[i - 1]}→${xs[i]}`);
  assert.ok(xs.every((x) => x % 4 === 0), `都在正拍：${xs}`);
  for (const gap of [16, 20]) assert.ok(suggestDeals(sec, st, gap, 4, 0, 2)[0].deal.A.every((b) => b.length <= 1), `gap ${gap}`);
  // 同小節不同軌不同步仍成立（A、S 共用強度）
  const two = suggestDeals([{ key: 'X', bars, tracks: 'AS' }], st, 10, 4, 0, 2)[0].deal;
  two.A.forEach((b, bi) => b.forEach((x) => assert.ok(!two.S[bi].includes(x), `同步 ${bi}:${x}`)));
  // link-quiet 即使 gap 很小，每個放牌小節仍只有 1 張
  const q = suggestDeals([{ key: 'L', bars: 6, tracks: 'AF', link: true }], st, 4, 4, 0, 2, true)[0].deal;
  for (const tr of 'AF') q[tr].forEach((b, bi) => { if (bi % 2 === 1) assert.deepEqual(b, []); else assert.ok(b.length <= 1); });
});

test('suggestDeals（link-quiet 補空窗）: 低 BPM 時共鳴小節只在第 4–6 步補 1 張；高 BPM 整小節留白', () => {
  const bars = 6, steps = bars * 16, env = new Float64Array(steps).fill(1);
  for (let i = 0; i < steps; i++) if (i % 16 === 12) env[i] = 5;   // 最強在第 12 步：舊版補牌會補到這裡
  const st = { low: env, mid: env, high: env }, sec = [{ key: 'L', bars, tracks: 'AS', link: true }];
  // 120 BPM：gap 10、空窗上限 14
  const lo = suggestDeals(sec, st, 10, 4, 0, 2, true, { maxEmptySteps: 14 })[0].deal;
  let filled = 0;
  for (let bi = 1; bi < bars; bi += 2) {
    const cards = ['A', 'S'].flatMap((tr) => lo[tr][bi]);
    assert.ok(cards.length <= 1, `共鳴小節 ${bi} 最多 1 張：${cards}`);
    cards.forEach((x) => assert.ok(x >= 4 && x <= 6, `共鳴小節 ${bi} 補在第 4–6 步：${x}`));
    filled += cards.length;
  }
  assert.ok(filled >= 1, '低 BPM 應有補牌');
  // 180 BPM：gap 15、空窗上限 21；偶數小節的首軌第 0 步、S 第 12–14 步已守住上限，不補
  const hi = suggestDeals(sec, st, 15, 4, 0, 2, true, { maxEmptySteps: 21 })[0].deal;
  for (let bi = 1; bi < bars; bi += 2) for (const tr of 'AS') assert.deepEqual(hi[tr][bi], [], `${tr} 共鳴小節 ${bi}`);
});
