// 起音分析工具：用 ffmpeg 解碼 mp3，量測拍點網格對齊度、最佳 offset／bpm、小節相位、BPM 漂移，
// 並算出各頻段（low／mid／high／full）在每個 16 分音符位置的起音強度，供照歌寫譜與驗收。
//
// 用法：
//   node tools/audio-onsets.mjs <id|音檔路徑> [--bpm 180] [--offset 0.067] [--gap normal|easy|<ms>]
//                               [--json out.json] [--clicks out.wav] [--metro] [--suggest [--min-pct 60] [--grid 2] [--link-quiet] [--downbeat-bonus 0.8] [--beat-bonus 0.4] [--card-cost 0.5]]
//   <id>＝charts/<id>.js 的譜面（bpm／offset／audio 預設取自譜面）；給音檔路徑時必須帶 --bpm。
//   --offset  覆寫譜面的 offset（試算用）；offset＝mp3 第幾秒對應譜面第 0 步，負值合法（W1 起支援）。
//   --gap     同軌最短間隔，預設 normal（取 BA.CONFIG.nova）；也可直接給毫秒。
//   --min-pct --suggest 時，強度低於該頻段此百分位的位置不列入候選（預設 0＝全部可選）。
//   --grid    --suggest 只考慮 step % grid === 0 的落點（預設 2；1＝全部 16 分步）。
//   --beat-bonus  --suggest 時正拍（step%4==0）的加分（預設 0.4，與 --downbeat-bonus 疊加）；同軌間隔 < 16 步（低 BPM）時一小節可放多張。
//   --downbeat-bonus  --suggest 時小節頭（第 0、8 步）的加分（預設 0.8，強度單位）；--card-cost 每放一張牌的成本（預設 0.5，避免湊數）。
//   --suggest 改用動態規劃（每軌、全曲一次），目標 Σ(強度 + 小節頭加分 − 每張成本)，不再往小節尾漂；DP 後若空窗超過上限會補牌。
//   另外每次都會印：BPM 掃描（60–200 自相關前 3 名，最高峰不在譜面 bpm ±3% 內或最佳強度比 < 2 就警告）、
//   時域起音 offset（疊合差分能量，與通量最佳 offset 差 > 15 ms 就警告）、任一窗口最大漂移（>25 ms 才建議改 bpm）。
//   --link-quiet  --suggest 的 link 段奇數小節（共鳴窗口）整小節不放牌，偶數小節首軌放第 0 步、F 放 4–10 步（仍套 min-pct）、其餘軌放 12–14 步（這些小節不套 min-pct，保證空窗上限）。
//   --json    輸出每步強度、段落與保留／被刪的牌；--suggest 輸出可貼進譜面的 deal 草稿；
//   --clicks  把 mp3 與「保留下來的牌」各軌不同音高的 click 混成 wav（--metro 另加每拍節拍器）供試聽。
//
// 分析移植自 docs/reviews/2026-10-20/sims/onset/analyze.py，並修正：offset 搜尋範圍改為 [-beat/2, +beat/2)、
// 加小節相位候選、加 BPM 漂移表、落牌統計改用 BA.planDeals 保留後的牌與各軌對應頻段。
// 純函式（fft、bandFlux、gridScore、bestOffset…）皆有 export，供 tests/onsets.test.mjs 直接呼叫。
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const SR = 22050, N = 1024, HOP = 256;
export const BANDS = { low: [0, 200], mid: [200, 2000], high: [2000, Infinity], full: [0, Infinity] };
// 各軌對應的頻段：A＝大鼓／貝斯、S／F＝旋律、D＝琶音／高頻。
export const TRACK_BAND = { A: 'low', S: 'mid', D: 'high', F: 'mid' };
// 通量時間補償（秒）：以窗口中心計時，通量峰值幀的中心比起音本身早約 10–13 ms（合成 click／大鼓／噪音實測 -10～-13 ms，hop 256 約 ±6 ms 量化），故 FLUX_LAG 為負。
export const FLUX_LAG = -0.012;

// ---------------------------------------------------------------- FFT（radix-2，原地）
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < h; k++) {
        const a = i + k, b = a + h;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

// 每幀的幅度頻譜（N/2+1 個頻格）。回傳 Float32Array[]。
export function spectra(x, sr = SR) {
  const win = new Float64Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  const nf = Math.max(0, Math.floor((x.length - N) / HOP) + 1);
  const re = new Float64Array(N), im = new Float64Array(N), out = [];
  for (let f = 0; f < nf; f++) {
    for (let i = 0; i < N; i++) { re[i] = x[f * HOP + i] * win[i]; im[i] = 0; }
    fft(re, im);
    const m = new Float32Array(N / 2 + 1);
    for (let k = 0; k <= N / 2; k++) m[k] = Math.hypot(re[k], im[k]);
    out.push(m);
  }
  return out;
}

// 頻段內 log 壓縮的頻譜通量 → 減 16 幀移動平均 → 截 0 → 除以標準差。
export function bandFlux(spec, lo, hi, sr = SR) {
  const bins = [];
  for (let k = 0; k <= N / 2; k++) { const f = k * sr / N; if (f >= lo && f < hi) bins.push(k); }
  const nf = spec.length, d = new Float64Array(nf);
  for (let f = 1; f < nf; f++) {
    let s = 0;
    for (const k of bins) { const dv = Math.log1p(10 * spec[f][k]) - Math.log1p(10 * spec[f - 1][k]); if (dv > 0) s += dv; }
    d[f] = s;
  }
  // 移動平均（np.convolve 'same'，窗 16，邊緣補 0）
  const ma = new Float64Array(nf), half = 8;
  let acc = 0;
  for (let i = 0; i < Math.min(nf, half); i++) acc += d[i];
  for (let i = 0; i < nf; i++) {
    if (i + half < nf) acc += d[i + half];
    if (i - half - 1 >= 0) acc -= d[i - half - 1];
    ma[i] = acc / 16;
  }
  const e = new Float64Array(nf);
  let mean = 0;
  for (let i = 0; i < nf; i++) { e[i] = Math.max(0, d[i] - ma[i]); mean += e[i]; }
  mean /= nf || 1;
  let v = 0;
  for (let i = 0; i < nf; i++) v += (e[i] - mean) ** 2;
  const sd = Math.sqrt(v / (nf || 1)) + 1e-9;
  for (let i = 0; i < nf; i++) e[i] /= sd;
  return e;
}

// 四個頻段的包絡（索引＝幀）。
export function analyzeBands(x, sr = SR) {
  const sp = spectra(x, sr), env = {};
  for (const [k, [lo, hi]] of Object.entries(BANDS)) env[k] = bandFlux(sp, lo, hi, sr);
  return env;
}

// 幀 → 時間：以窗口中心計，再扣 FLUX_LAG。
const frameTime = (i, sr = SR) => (i * HOP + N / 2) / sr - FLUX_LAG;
// 時間 t 附近 ±35 ms 內的最大值。
export function envAt(env, t, sr = SR, rad) {
  const c = Math.round((t + FLUX_LAG) * sr / HOP - N / 2 / HOP), r = rad !== undefined ? rad : Math.round(0.035 * sr / HOP);
  const a = Math.max(0, c - r), b = Math.min(env.length, c + r + 1);
  let m = 0;
  for (let i = a; i < b; i++) if (env[i] > m) m = env[i];
  return b > a ? m : 0;
}
export const envDuration = (env, sr = SR) => frameTime(env.length - 1, sr);

// 每個 16 分步（時間 offset + k×STEP）的強度，k=0..steps-1；超出音檔範圍的步為 0。
export function stepStrengths(env, bpm, offset, steps) {
  const st = 60 / bpm / 4, out = new Float64Array(steps);
  for (let k = 0; k < steps; k++) { const t = offset + k * st; out[k] = t < 0 ? 0 : envAt(env, t); }
  return out;
}

// 拍點強度比：正拍（s%4==0）平均 ÷ 其他步平均。
export function gridScore(env, bpm, offset, steps) {
  const st = 60 / bpm / 4, tEnd = envDuration(env) - 0.1;
  let a = 0, na = 0, b = 0, nb = 0;
  for (let k = 0; k < steps; k++) {
    const t = offset + k * st;
    if (t < 0 || t >= tEnd) continue;
    const v = envAt(env, t);
    if (k % 4 === 0) { a += v; na++; } else { b += v; nb++; }
  }
  if (!na || !nb) return 0;
  return (a / na) / (b / nb + 1e-9);
}

// 在 [-beat/2, +beat/2) 內以 stepSec 掃 offset，回傳 { score, offset }。
// ±35 ms 的取樣窗使最佳值是一段平台（乾淨的 click 尤其明顯）：取「分數 ≥ 最高 97%」且包含最高點的連續區間的中點。
export function bestOffset(env, bpm, steps, stepSec = 0.002, from, to) {
  const beat = 60 / bpm;
  const lo = from === undefined ? -beat / 2 : from, hi = to === undefined ? beat / 2 : to;
  const offs = [], sc = [];
  for (let o = lo; o < hi - 1e-9; o += stepSec) { offs.push(o); sc.push(gridScore(env, bpm, o, steps)); }
  let bi = 0;
  for (let i = 1; i < sc.length; i++) if (sc[i] > sc[bi]) bi = i;
  const thr = sc[bi] * 0.97;
  let a = bi, b = bi;
  while (a > 0 && sc[a - 1] >= thr) a--;
  while (b < sc.length - 1 && sc[b + 1] >= thr) b++;
  // 平台內再用窄窗（±1 幀）的正拍總和精修；總和相同時取平台中點。
  const st = 60 / bpm / 4;
  let pick = (a + b) >> 1, pv = -1;
  for (let i = a; i <= b; i++) {
    let sum = 0;
    for (let k = 0; k < steps; k += 4) { const t = offs[i] + k * st; if (t >= 0) sum += envAt(env, t, SR, 1); }
    if (sum > pv * 1.0001) { pv = sum; pick = i; }
  }
  return { score: sc[bi], offset: Math.round(offs[pick] * 1e4) / 1e4 };
}

// 全曲最佳 bpm（現行 bpm ±3%，步長 bpmStep）；每個 bpm 都重掃 offset。
export function bestBpmOffset(env, bpm, steps, bpmStep = 0.05, offStep = 0.004) {
  const rs = [];
  for (let b = bpm * 0.97; b <= bpm * 1.03 + 1e-9; b += bpmStep) {
    const r = bestOffset(env, b, steps, offStep);
    rs.push({ score: r.score, bpm: Math.round(b * 100) / 100, offset: r.offset });
  }
  // 分數差在 0.1% 內視為同分（乾淨的合成音訊會整片平坦），取最接近現行 bpm 者。
  const top = Math.max(...rs.map((r) => r.score));
  const best = rs.filter((r) => r.score >= top * 0.999).reduce((a, b) => (Math.abs(b.bpm - bpm) < Math.abs(a.bpm - bpm) ? b : a));
  // 細修：在最佳 bpm 上以 2 ms 重掃 offset
  const r = bestOffset(env, best.bpm, steps, 0.002);
  return { score: r.score, bpm: best.bpm, offset: r.offset };
}

// 小節相位：把「小節第 1 拍」假設在 offset + j×beat（j=0..3），算 low 頻段「小節頭步」平均 ÷ 其他正拍平均。
export function barPhase(low, bpm, offset, steps) {
  const v = stepStrengths(low, bpm, offset, steps), beat = 60 / bpm, out = [];
  for (let j = 0; j < 4; j++) {
    let a = 0, na = 0, b = 0, nb = 0;
    for (let k = 0; k < steps; k++) {
      if (k % 4 !== 0) continue;
      if (((k - 4 * j) % 16 + 16) % 16 === 0) { a += v[k]; na++; } else { b += v[k]; nb++; }
    }
    out.push({ j, offset: Math.round((offset + j * beat) * 1e4) / 1e4, ratio: na && nb ? (a / na) / (b / nb + 1e-9) : 0 });
  }
  return out;
}

// BPM 漂移：每 winBars 小節在給定 bpm 下找局部最佳 offset（全局最佳 ±range 內），回傳各窗口相對 base 的偏差（秒）。
export function driftTable(env, bpm, offset, steps, winBars = 8, range = 0.06, stepSec = 0.002) {
  const winSteps = winBars * 16, st = 60 / bpm / 4, rows = [];
  for (let a = 0; a + winSteps <= steps + 8; a += winSteps) {
    const n = Math.min(winSteps, steps - a);
    if (n < winSteps / 2) break;
    const t0 = offset + a * st;
    const r = bestOffset(env, bpm, n, stepSec, t0 - range, t0 + range);
    rows.push({ startBar: a / 16, offsetDev: Math.round((r.offset - t0) * 1e4) / 1e4, score: r.score });
  }
  return rows;
}

// 漂移趨勢：高信心窗口（score ≥ minScore）的 offsetDev 對窗口起點時間做 score 加權最小平方線性回歸。
// rows：[{ t（窗口起點，秒）, dev（秒）, score }]。回傳 { n, slope（秒/秒）, trendMs（斜率×涵蓋時間，ms）, spreadMs（回歸殘差最大絕對值，ms）, maxDevMs（相對首個高信心窗口）, ok }。
// n < 2（或時間無變化）時 ok=false：高信心窗口不足，無法判斷。
export function driftTrend(rows, minScore = 2) {
  const r = rows.filter((d) => d.score >= minScore);
  if (r.length < 2) return { n: r.length, ok: false, slope: 0, trendMs: 0, spreadMs: 0, maxDevMs: 0 };
  let sw = 0, sx = 0, sy = 0;
  for (const d of r) { sw += d.score; sx += d.score * d.t; sy += d.score * d.dev; }
  const mx = sx / sw, my = sy / sw;
  let sxx = 0, sxy = 0;
  for (const d of r) { sxx += d.score * (d.t - mx) ** 2; sxy += d.score * (d.t - mx) * (d.dev - my); }
  if (!(sxx > 0)) return { n: r.length, ok: false, slope: 0, trendMs: 0, spreadMs: 0, maxDevMs: 0 };
  const slope = sxy / sxx, icpt = my - slope * mx;
  const span = r[r.length - 1].t - r[0].t;
  const spread = r.reduce((m, d) => Math.max(m, Math.abs(d.dev - (icpt + slope * d.t))), 0);
  const maxDev = r.reduce((m, d) => Math.max(m, Math.abs(d.dev - r[0].dev)), 0);
  return { n: r.length, ok: true, slope, trendMs: slope * span * 1000, spreadMs: spread * 1000, maxDevMs: maxDev * 1000 };
}

// 百分位（0–100），線性內插。
export function percentile(arr, p) {
  const s = Array.from(arr).sort((a, b) => a - b);
  if (!s.length) return 0;
  const i = (s.length - 1) * p / 100, lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}

// 動態規劃草稿：每軌（依 A→S→D→F）對全曲所有候選位置（x % grid === 0）逐一做 DP，狀態＝上一張牌的絕對步，
// 一小節可放多張（低 BPM 曲 gapSteps < 16 時需要；gapSteps ≥ 16 自然退化為每小節最多一張，link-quiet 小節固定一張）；限制：距上一張 ≥ gapSteps（跨段）、link 段 bi 為奇數的小節（段內第 2、4…小節）前 holdSteps 步不放、
// 同小節不同軌不同步（前面的軌已佔用的步排除）。目標 Σ(強度 + downbeatBonus×[x%8===0] − cardCost)。
// 舊的逐小節貪婪法只看當下最強，曲速快（gapSteps 接近 16）時某軌挑了第 x 步，下一小節最早只能挑 x−1，落點會單調往小節尾漂。
// strengths：{ low, mid, high }（每步強度）；minStrength 可為數字或 { low, mid, high }，低於者不列入候選。
// linkQuiet：link 段 bi 為奇數的小節整小節留白；bi 為偶數的小節首軌放第 0 步、F 放 4–10 步、其餘軌放 12–14 步
// （候選範圍受限、放牌加大額獎勵使之幾乎必放，以守住空窗上限；非 F 軌不套 minStrength）。
// opts：{ downbeatBonus=0.8, beatBonus=0.4（x%4===0 的正拍加分，小節頭 x%8===0 兩者疊加）, cardCost=0.5, maxEmptySteps=0 }；maxEmptySteps>0 時 DP 後補牌，使各段內所有軌合併的空窗不超過上限。
// 回傳 sections 的 deal 草稿 [{ key, deal:{A:[[..]],...} }]。
export function suggestDeals(sections, strengths, gapSteps, holdSteps = 4, minStrength = 0, grid = 2, linkQuiet = false, opts = {}) {
  const { downbeatBonus = 0.8, beatBonus = 0.4, cardCost = 0.5, maxEmptySteps = 0 } = opts;
  const FORCE = 1000, NEG = -1e9;
  const bars = [];
  let base = 0;
  sections.forEach((s, si) => { for (let bi = 0; bi < s.bars; bi++) bars.push({ si, bi, s, abs: base + bi * 16 }); base += s.bars * 16; });
  const taken = bars.map(() => new Set());
  const picks = {};
  for (const tr of 'ASDF') {
    const band = TRACK_BAND[tr], env = strengths[band];
    const cands = bars.map((B, g) => {
      const { s, bi } = B;
      if (s.tracks.indexOf(tr) < 0) return null;
      const quiet = linkQuiet && s.link;
      if (quiet && bi % 2 === 1) return [];
      const early = tr === s.tracks[0] ? [0, 0] : tr === 'F' ? [4, 10] : [12, 14];
      const xLo = quiet ? early[0] : 0, xHi = quiet ? early[1] : 15;
      const minV = quiet && tr !== 'F' ? 0 : typeof minStrength === 'object' ? minStrength[band] : minStrength;
      const list = [];
      for (let x = xLo; x <= xHi; x += grid) {
        if (s.link && bi % 2 === 1 && x < holdSteps) continue;
        if (taken[g].has(x)) continue;
        const v = env[B.abs + x] || 0;
        if (v < minV) continue;
        list.push([x, v + (x % 8 === 0 ? downbeatBonus : 0) + (x % 4 === 0 ? beatBonus : 0) - cardCost + (quiet ? FORCE : 0)]);
      }
      return list;
    });
    // 該軌所有候選位置依時間排成序列，逐一做 DP：best[i] ＝ 以第 i 個候選為最後一張的最大總分，
    // 前驅需距離 ≥ gapSteps（序列遞增，用前綴最大值指標 O(n) 完成）。gap ≥ 16 時一小節最多一張。
    const items = [];
    cands.forEach((c, g) => { if (c) for (const [x, w] of c) items.push({ g, x, abs: bars[g].abs + x, w }); });
    const n = items.length, best = new Array(n).fill(0), from = new Array(n).fill(-1);
    let ptr = 0, pm = 0, pmIdx = -1, bi = -1, bv = 0;
    for (let i = 0; i < n; i++) {
      while (ptr < i && items[ptr].abs <= items[i].abs - gapSteps) { if (best[ptr] > pm + 1e-12) { pm = best[ptr]; pmIdx = ptr; } ptr++; }
      best[i] = items[i].w + pm; from[i] = pmIdx;
      if (best[i] > bv + 1e-12) { bv = best[i]; bi = i; }
    }
    const pk = bars.map(() => []);
    for (let i = bi; i >= 0; i = from[i]) pk[items[i].g].push(items[i]);
    // link-quiet 小節只留一張（F 的 4–10 步候選在低 gap 時可能不只一張）
    pk.forEach((arr, g) => { if (arr.length > 1 && linkQuiet && bars[g].s.link) { arr.sort((u, v) => v.w - u.w); arr.length = 1; } });
    picks[tr] = pk.map((arr) => arr.map((it) => it.x).sort((u, v) => u - v));
    picks[tr].forEach((xs, g) => xs.forEach((x) => taken[g].add(x)));
  }
  // 空窗補牌：各段（有牌者）內所有軌合併後，相鄰牌（段首從前一張算起）間隔 > maxEmptySteps 時，
  // 在空窗中點附近挑強度最高、不違反同軌間隔與同步的位置補一張。
  if (maxEmptySteps > 0) {
    const secRange = []; let b0 = 0;
    sections.forEach((s) => { secRange.push([b0, b0 + s.bars * 16]); b0 += s.bars * 16; });
    const absOf = (g, x) => bars[g].abs + x;
    for (let guard = 0; guard < 5000; guard++) {
      const all = [];
      for (const tr of 'ASDF') picks[tr].forEach((xs, g) => xs.forEach((x) => all.push(absOf(g, x))));
      all.sort((u, v) => u - v);
      let worst = null;
      for (const [a, b] of secRange) {
        if (!all.some((t) => t >= a && t < b)) continue;
        let p = a;
        const before = all.filter((t) => t < a);
        if (before.length) p = Math.max(p, before[before.length - 1]);
        for (const t of all.filter((u) => u >= a && u < b).concat([b])) { if (t - p > maxEmptySteps && (!worst || t - p > worst.len)) worst = { lo: p, hi: t, len: t - p }; p = t; }
      }
      if (!worst) break;
      const mid = (worst.lo + worst.hi) / 2;
      let bestC = null, bestS = -Infinity;
      for (let g = 0; g < bars.length; g++) {
        const B = bars[g];
        if (B.abs + 15 <= worst.lo || B.abs >= worst.hi) continue;
        // link-quiet 共鳴小節（bi 為奇數）：中段不得換牌，空窗跨到這裡時只能在第 holdSteps 到 holdSteps+2 步補，且該小節最多 1 張
        const reso = linkQuiet && B.s.link && B.bi % 2 === 1;
        if (reso && 'ASDF'.split('').some((t) => picks[t] && picks[t][g].length)) continue;
        for (const tr of B.s.tracks) {
          if (!picks[tr]) continue;
          for (let x = 0; x < 16; x += grid) {
            if (reso && (x < holdSteps || x > holdSteps + 2)) continue;
            const a = B.abs + x;
            if (a <= worst.lo || a >= worst.hi) continue;
            if (B.s.link && B.bi % 2 === 1 && x < holdSteps) continue;
            if (taken[g].has(x)) continue;
            let ok = true;
            picks[tr].forEach((ys, h) => ys.forEach((y) => { if (Math.abs(absOf(h, y) - a) < gapSteps) ok = false; }));
            if (!ok) continue;
            const sc = (strengths[TRACK_BAND[tr]][a] || 0) + (x % 8 === 0 ? downbeatBonus : 0) + (x % 4 === 0 ? beatBonus : 0) - Math.abs(a - mid) * 0.05;
            if (sc > bestS) { bestS = sc; bestC = [tr, g, x]; }
          }
        }
      }
      if (!bestC) break;   // 補不了：留給人工（planDeals 執行時也會再補）
      picks[bestC[0]][bestC[1]].push(bestC[2]); picks[bestC[0]][bestC[1]].sort((u, v) => u - v); taken[bestC[1]].add(bestC[2]);
    }
  }
  const out = sections.map((s) => ({ key: s.key, deal: Object.fromEntries([...s.tracks].map((tr) => [tr, []])) }));
  bars.forEach((B, g) => { for (const tr of B.s.tracks) { out[B.si].deal[tr].push(picks[tr][g].slice()); } });
  return out;
}

// 以 BA.planDeals 的結果統計各軌落點：{ kept:[[tr,step,strength]], dropped:[...], perTrack:{A:{n,pct}}, overall }。
export function dealStats(chart, plan, strengths, pctile = 60) {
  const longGaps = [], E = plan.maxEmptySteps;
  const thr = {};
  for (const b of ['low', 'mid', 'high']) thr[b] = percentile(strengths[b], pctile);
  const kept = [], dropped = [], linkRanges = [];
  let a = 0;
  for (const s of chart.sections) {
    if (s.link) linkRanges.push([a, a + s.bars * 16]);
    const deal = s.deal || {};
    for (let bi = 0; bi < s.bars; bi++) for (let x = 0; x < 16; x++) for (const tr of 'ASDF') {
      if (s.tracks.indexOf(tr) < 0 || !deal[tr] || !deal[tr].length) continue;
      if ((deal[tr][bi % deal[tr].length] || []).indexOf(x) < 0) continue;
      const step = a + bi * 16 + x, v = strengths[TRACK_BAND[tr]][step] || 0;
      const rec = [tr, step, Math.round(v * 100) / 100];
      (plan.keep.has(tr + ':' + step) ? kept : dropped).push(rec);
    }
    a += s.bars * 16;
  }
  // 各段（原本有落牌者）內「所有軌都沒有牌」的最長步數（保留後的牌；段首從前一張算起）
  let maxGap = 0, aa = 0;
  const ks = kept.map((k) => k[1]).sort((u, v) => u - v);
  for (const s of chart.sections) {
    const bb = aa + s.bars * 16;
    if (Object.keys(s.deal || {}).some((t) => s.tracks.indexOf(t) >= 0 && s.deal[t].some((q) => q.length))) {
      let prev = aa;
      for (const t of ks) { if (t < aa) { prev = Math.max(prev, t); continue; } if (t >= bb) break; maxGap = Math.max(maxGap, t - prev); if (E && t - prev > E) longGaps.push([prev, t]); prev = t; }
      maxGap = Math.max(maxGap, bb - prev); if (E && bb - prev > E) longGaps.push([prev, bb]);
    }
    aa = bb;
  }
  const perTrack = {};
  let hit = 0;
  for (const [tr, step, v] of kept) {
    const t = perTrack[tr] || (perTrack[tr] = { n: 0, hit: 0 });
    t.n++;
    if (v >= thr[TRACK_BAND[tr]]) { t.hit++; hit++; }
  }
  for (const t of Object.values(perTrack)) t.pct = Math.round(t.hit / t.n * 100);
  // 非連線段（link 段以外）保留牌的落點：正拍＝step%4===0、小節頭＝第 0、8 步；dist＝16 步分布
  const nl = kept.filter((k) => !linkRanges.some(([u, v]) => k[1] >= u && k[1] < v));
  const dist = new Array(16).fill(0);
  for (const k of nl) dist[k[1] % 16]++;
  const nBeat = nl.filter((k) => k[1] % 4 === 0).length, nDown = nl.filter((k) => k[1] % 8 === 0).length;
  const nonLink = { n: nl.length, dist, beatPct: nl.length ? Math.round(nBeat / nl.length * 1000) / 10 : 0, downPct: nl.length ? Math.round(nDown / nl.length * 1000) / 10 : 0 };
  const total = kept.length + dropped.length;
  return { nonLink, kept, dropped, perTrack, overall: kept.length ? Math.round(hit / kept.length * 100) : 0, maxGap, longGaps, dropPct: total ? Math.round(dropped.length / total * 1000) / 10 : 0, thr };
}

// 大範圍 BPM 掃描：包絡（去平均）自相關，掃 lo–hi BPM（每 0.5），回傳前 3 個互相相距 > 3% 的峰值。
// 每個候選標示與譜面 bpm 的倍數關係（≈ 譜面、2 倍、1/2、3/2、2/3、4/3、3/4）。
const REL = [[1, '≈ 譜面'], [2, '2 倍'], [0.5, '1/2'], [1.5, '3/2'], [2 / 3, '2/3'], [4 / 3, '4/3'], [0.75, '3/4']];
export function relLabel(c, bpm) {
  const r = c / bpm;
  for (const [k, name] of REL) if (Math.abs(r / k - 1) <= 0.03) return name;
  return '';
}
export function bpmScan(env, lo = 60, hi = 200, stepBpm = 0.5) {
  const fr = SR / HOP, n = env.length;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += env[i];
  mean /= n;
  const e = new Float64Array(n);
  for (let i = 0; i < n; i++) e[i] = env[i] - mean;
  const pts = [];
  for (let b = lo; b <= hi + 1e-9; b += stepBpm) {
    const lag = fr * 60 / b, l0 = Math.floor(lag), f = lag - l0;
    let s = 0, m = 0;
    for (let i = 0; i + l0 + 1 < n; i++) { s += e[i] * (e[i + l0] * (1 - f) + e[i + l0 + 1] * f); m++; }
    pts.push([b, m ? s / m : 0]);
  }
  const peaks = pts.filter((p, i) => i > 0 && i < pts.length - 1 && p[1] >= pts[i - 1][1] && p[1] > pts[i + 1][1]).sort((a, b) => b[1] - a[1]);
  const top = [];
  for (const p of peaks) if (top.every((q) => Math.abs(p[0] / q.bpm - 1) > 0.03)) top.push({ bpm: p[0], value: p[1] });
  return top.slice(0, 3);
}
// 檢查譜面 bpm：最高峰不在 ±3% 內，或譜面 bpm 下最佳拍點強度比 < 2，就 warn。
export function bpmCheck(env, bpm, ratio) {
  const top = bpmScan(env);
  const reasons = [];
  // 最高峰剛好是譜面 bpm 的 2 倍或 1/2（四四拍的小節／半拍週期自相關常更高）不算錯，只標示，由強度比判斷
  const harmonic = top.length && (relLabel(top[0].bpm, bpm) === '2 倍' || relLabel(top[0].bpm, bpm) === '1/2');
  if (!top.length || (Math.abs(top[0].bpm / bpm - 1) > 0.03 && !harmonic)) reasons.push(`自相關最高峰 ${top.length ? top[0].bpm : '無'} BPM 不在譜面 ${bpm} 的 ±3% 內`);
  if (ratio < 2) reasons.push(`譜面 bpm 下最佳拍點強度比 ${ratio.toFixed(2)} < 2`);
  return { top: top.map((t) => ({ ...t, rel: relLabel(t.bpm, bpm) })), warn: reasons.length > 0, reasons };
}

// 時域起音：在 offset（通量最佳）附近，以拍長為週期疊合 x 的一階差分能量（2 ms 級的格），
// 取峰值上升到 50% 的時刻當作時域起音。winScores（driftTable 每 8 小節的 score，由 offset 起算）低於 minScore 的窗口不計入（氛圍段）。
// 回傳 { offset（時域起音，秒，與 offset 同一座標）, devMs（相對傳入 offset，ms）, peakMs, samples }。
export function foldOnset(x, bpm, offset, winScores = null, minScore = 2, search = 0.1) {
  const P = 60 / bpm, nb = Math.round(P / 0.002), winSec = 8 * 16 * P / 4;
  const fold = new Float64Array(nb), cnt = new Float64Array(nb);
  let used = 0;
  for (let i = 1; i < x.length; i++) {
    const t = i / SR - offset;
    if (t < 0) continue;
    if (winScores) { const w = Math.floor(t / winSec); if (w >= winScores.length || winScores[w] < minScore) continue; }
    const ph = Math.min(nb - 1, Math.floor(((t % P) / P) * nb)), d = x[i] - x[i - 1];
    fold[ph] += d * d; cnt[ph]++; used++;
  }
  const v = new Float64Array(nb);
  for (let i = 0; i < nb; i++) v[i] = cnt[i] ? fold[i] / cnt[i] : 0;
  const sm = new Float64Array(nb);
  for (let i = 0; i < nb; i++) sm[i] = (v[(i + nb - 1) % nb] + v[i] + v[(i + 1) % nb]) / 3;
  const at = (k) => sm[((k % nb) + nb) % nb];
  const binMs = P / nb * 1000, rng = Math.min(search * 1000, P * 250);
  let pk = 0, pv = -1;
  for (let k = Math.ceil(-rng / binMs); k <= Math.floor(rng / binMs); k++) if (at(k) > pv) { pv = at(k); pk = k; }
  // 門檻＝底部 + 50%×(峰值 − 底部)：持續性高頻內容會墊高底部，直接取峰值 50% 會在平台上退得太遠
  let lo = Infinity;
  for (let i = 0; i < nb; i++) lo = Math.min(lo, sm[i]);
  const th = lo + (pv - lo) * 0.5;
  let k = pk;
  while (k > pk - nb / 4 && at(k - 1) >= th) k--;
  const a = at(k - 1), b = at(k);
  const frac = b > a ? (th - a) / (b - a) : 0;   // 在 k−1 與 k 之間內插越過 50% 的位置
  const devMs = (k - 1 + Math.max(0, Math.min(1, frac)) + 0.5) * binMs;
  return { offset: offset + devMs / 1000, devMs, peakMs: pk * binMs, samples: used };
}

// ---------------------------------------------------------------- I/O
export function haveFfmpeg() {
  const r = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  return !r.error && r.status === 0;
}
// ffmpeg 解碼成單聲道 22.05 kHz，回傳 Float32Array（-1..1）。
export function decodeMono(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 's16le', '-'], { maxBuffer: 1 << 28 });
  if (r.error || r.status !== 0) throw new Error('ffmpeg 解碼失敗：' + (r.error ? r.error.message : String(r.stderr)));
  const b = r.stdout, n = b.length >> 1, x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = b.readInt16LE(i * 2) / 32768;
  return x;
}

function loadChart(id) {
  const BA = require('../src/config.js');
  require('../src/chart.js');
  require(`../charts/${id}.js`);
  const c = BA.charts[id];
  if (!c) throw new Error(`charts/${id}.js 沒有定義 BA.charts[${JSON.stringify(id)}]`);
  return { BA, chart: c };
}

// click 音軌：各軌不同音高的短脈衝，混成單聲道 44.1k 16-bit wav 的 Buffer。
const CLICK_HZ = { A: 220, S: 880, D: 1760, F: 1320, M: 3000 };
export function clickWav(events, seconds, sr = 44100) {
  const n = Math.ceil(seconds * sr), pcm = new Float32Array(n);
  for (const [tr, t] of events) {
    const s0 = Math.round(t * sr), len = Math.round(sr * (tr === 'A' ? 0.08 : 0.03)), f = CLICK_HZ[tr], g = tr === 'M' ? 0.25 : 0.7;
    for (let i = 0; i < len && s0 + i >= 0 && s0 + i < n; i++) pcm[s0 + i] += Math.sin(2 * Math.PI * f * i / sr) * Math.exp(-i / (sr * (tr === 'A' ? 0.02 : 0.006))) * g;
  }
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(pcm[i] * 32767))), 44 + i * 2);
  return buf;
}

const fmt = (x, d = 3) => (x >= 0 ? '+' : '') + x.toFixed(d);
const r2 = (v) => Math.round(v * 100) / 100;

function main() {
  const args = process.argv.slice(2);
  const flags = ['--suggest', '--metro', '--link-quiet'];
  const argVal = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const target = (() => { for (let i = 0; i < args.length; i++) { if (flags.includes(args[i])) continue; if (args[i].startsWith('--')) { i++; continue; } return args[i]; } return null; })();
  if (!target) { console.error('用法：node tools/audio-onsets.mjs <id|音檔> [--bpm n] [--offset s] [--gap normal|easy|ms] [--json f] [--clicks f.wav] [--metro] [--suggest]'); process.exit(1); }
  if (!haveFfmpeg()) { console.error('找不到 ffmpeg：請先安裝（例如 apt install ffmpeg／brew install ffmpeg）。'); process.exit(2); }

  const isFile = /\.(mp3|wav|ogg|m4a|flac)$/i.test(target);
  let BA, chart = null, audio;
  if (isFile) { BA = require('../src/config.js'); require('../src/chart.js'); audio = path.resolve(target); }
  else { ({ BA, chart } = loadChart(target)); audio = path.resolve(ROOT, chart.audio || (chart.meta && chart.meta.audio)); }
  const bpm = Number(argVal('--bpm', chart ? chart.bpm : NaN));
  if (!(bpm > 0)) { console.error('音檔路徑模式需要 --bpm'); process.exit(1); }
  const curOff = Number(argVal('--offset', chart ? (chart.offset !== undefined ? chart.offset : (chart.meta && chart.meta.offset) || 0) : 0));
  const minPct = Number(argVal('--min-pct', 0));
  const gapArg = argVal('--gap', 'normal');
  const lvl = BA.CONFIG.nova[gapArg];
  // --gap 給毫秒數時沒有對應的難度設定：空窗上限比照 CONFIG.nova 的比例（normal 1750/1250 = 1.4）
  const gapMs = lvl ? lvl.laneGapMs : Number(gapArg), maxEmptyMs = lvl ? lvl.maxEmptyMs : gapMs * 1.4;
  if (!(gapMs > 0)) { console.error('--gap 必須是 easy／normal／hard／hell 或毫秒數'); process.exit(1); }

  const x = decodeMono(audio), dur = x.length / SR;
  const env = analyzeBands(x), STEP = 60 / bpm / 4;
  const totalBars = chart ? chart.sections.reduce((n, s) => n + s.bars, 0) : Math.floor((dur - curOff) / (STEP * 16));
  const steps = totalBars * 16;
  const out = [];
  out.push(`${target}  音檔 ${path.relative(ROOT, audio)}  長 ${dur.toFixed(2)}s  現行 bpm ${bpm} offset ${curOff.toFixed(3)}  譜面 ${totalBars} 小節（${(totalBars * STEP * 16).toFixed(2)}s）`);

  // 現行與最佳
  const g0 = gridScore(env.full, bpm, curOff, steps);
  const bestAt = bestOffset(env.full, bpm, steps);
  const bestAll = bestBpmOffset(env.full, bpm, steps);
  out.push(`拍點強度比  現行 ${g0.toFixed(2)} | 固定 bpm ${bpm} 最佳 offset ${fmt(bestAt.offset)} 比 ${bestAt.score.toFixed(2)} | 全域最佳 bpm ${bestAll.bpm} offset ${fmt(bestAll.offset)} 比 ${bestAll.score.toFixed(2)}`);

  // 小節相位
  const ph = barPhase(env.low, bpm, bestAt.offset, steps);
  const top = ph.reduce((a, b) => (b.ratio > a.ratio ? b : a));
  out.push('小節相位（小節第 1 拍在 offset + j×beat；low 頻段小節頭 ÷ 其他正拍；四四拍大鼓時差距很小，最後以耳朵確認）：');
  for (const p of ph) out.push(`  j=${p.j}  offset ${fmt(p.offset)}  比 ${p.ratio.toFixed(2)}${p === top ? '  <- 最高' : ''}`);

  // 漂移
  const dr = driftTable(env.full, bpm, bestAt.offset, steps);
  const base = dr.length ? dr[0].offsetDev : 0;
  const rel = dr.map((d) => ({ ...d, rel: d.offsetDev - base }));
  const driftMs = rel.length ? Math.round((rel[rel.length - 1].rel) * 1000) : 0;
  out.push(`BPM 漂移（每 8 小節的局部最佳 offset 相對首窗，ms；score < 2 的低信心窗口標 *）：` + rel.map((d) => `${d.startBar + 1}:${Math.round(d.rel * 1000)}${d.score < 2 ? '*' : ''}`).join('  '));
  const dt = driftTrend(rel.map((d) => ({ t: d.startBar * 16 * STEP, dev: d.rel, score: d.score })));
  const skipped = rel.filter((d) => d.score < 2).map((d) => d.startBar + 1);
  if (!dt.ok) out.push(`  首尾偏差 ${driftMs} ms；高信心窗口不足（${dt.n} 個，需 ≥ 2），無法判斷漂移`);
  else {
    const sl = dt.slope;
    out.push(`  首尾偏差 ${driftMs} ms；趨勢漂移 ${Math.round(dt.trendMs)} ms（score 加權線性回歸斜率×高信心窗口涵蓋時間，${dt.n} 個窗口；門檻 25 ms）` + (Math.abs(dt.trendMs) > 25 ? `  -> 建議改 bpm ${(bpm / (1 + sl)).toFixed(2)}（量到的全域最佳 ${bestAll.bpm}）` : '  -> 維持現行 bpm'));
    out.push(`  參考：任一窗口最大偏差 ${Math.round(dt.maxDevMs)} ms、對趨勢線的散布 ±${Math.round(dt.spreadMs)} ms（排除低信心窗口${skipped.length ? '：第 ' + skipped.join('、') + ' 小節起' : '：無'}）` + (dt.spreadMs > 40 ? '  !! 散布 > 40 ms：局部對不齊，請耳朵確認' : ''));
  }

  // 大範圍 BPM 掃描
  const chk = bpmCheck(env.full, bpm, bestAt.score);
  out.push('BPM 掃描（60–200，包絡自相關前 3 名）：' + chk.top.map((t) => `${t.bpm}${t.rel ? '（' + t.rel + '）' : ''}`).join('、'));
  if (chk.warn) out.push('  !! 警告：譜面 bpm 可能不對：' + chk.reasons.join('；') + '。請以耳朵確認，並比較各候選 bpm 的拍點強度比（見上方「全域最佳 bpm」）。');

  // 時域起音（以非低信心窗口疊合）與通量最佳 offset 比較
  const fo = foldOnset(x, bpm, bestAt.offset, dr.map((d) => d.score));
  const foDev = Math.round(fo.devMs);
  out.push(`起音時刻：通量最佳 offset ${fmt(bestAt.offset)}｜時域起音 offset ${fmt(fo.offset)}（疊合差分能量，上升到峰值 50%；差 ${foDev >= 0 ? '+' : ''}${foDev} ms）` + (Math.abs(foDev) > 15 ? '  !! 差 > 15 ms：建議以時域起音為準，並請耳朵確認（sidechain pad 的拍前回彈會讓通量提早）' : '  -> 一致'));

  // 各步強度（以 --offset 或現行為準）
  const strengths = {};
  for (const b of ['low', 'mid', 'high', 'full']) strengths[b] = stepStrengths(env[b], bpm, curOff, steps);
  let stats = null, plan = null;
  if (chart) {
    plan = BA.planDeals(chart, { gapMs, maxEmptyMs, holdSteps: BA.CONFIG.linkHoldSteps });
    stats = dealStats(chart, plan, strengths);
    const tr = Object.entries(stats.perTrack).map(([k, v]) => `${k} ${v.pct}%（${v.n} 張）`).join('、');
    out.push(`落牌（gap ${gapMs} ms＝${plan.gapSteps} 步；保留 ${stats.kept.length}、被刪 ${stats.dropped.length}＝${stats.dropPct}%；最長空窗 ${stats.maxGap} 步＝${(stats.maxGap * STEP).toFixed(2)}s，上限 ${plan.maxEmptySteps} 步）落在強起音（各頻段第 60 百分位以上）：${tr}｜整體 ${stats.overall}%`);
    if (stats.longGaps.length) out.push('  空窗超限（第 n 小節第 s 步 -> 第 n 小節第 s 步）：' + stats.longGaps.map(([a, b]) => `${Math.floor(a / 16) + 1}:${a % 16}->${Math.floor(b / 16) + 1}:${b % 16}`).join('  '));
    const nlp = stats.nonLink;
    out.push(`  非連線段 ${nlp.n} 張：正拍（step%4==0）${nlp.beatPct}%、小節頭（第 0／8 步）${nlp.downPct}%；16 步分布 ${nlp.dist.join(' ')}`);
    out.push(`  目標分數估計 ≈ 保留牌數 × 20 ＝ ${stats.kept.length * 20}`);
  }

  // 段落能量（每小節 low／full 總和）供切段落
  const barSum = (b) => { const a = []; for (let i = 0; i < totalBars; i++) { let s = 0; for (let k = 0; k < 16; k++) s += strengths[b][i * 16 + k]; a.push(r2(s)); } return a; };
  const lowBar = barSum('low'), fullBar = barSum('full');
  out.push('每小節強度總和（low）：' + lowBar.join(' '));
  out.push('每小節強度總和（full）：' + fullBar.join(' '));

  let suggestion = null;
  if (args.includes('--suggest')) {
    if (!chart) { console.error('--suggest 需要譜面 id'); process.exit(1); }
    suggestion = suggestDeals(chart.sections, strengths, plan.gapSteps, BA.CONFIG.linkHoldSteps, { low: percentile(strengths.low, minPct), mid: percentile(strengths.mid, minPct), high: percentile(strengths.high, minPct) }, Number(argVal('--grid', 2)), args.includes('--link-quiet'), { downbeatBonus: Number(argVal('--downbeat-bonus', 0.8)), beatBonus: Number(argVal('--beat-bonus', 0.4)), cardCost: Number(argVal('--card-cost', 0.5)), maxEmptySteps: plan.maxEmptySteps });
    out.push('\n--suggest（草稿，請依樂句修）：');
    for (const s of suggestion) {
      out.push(`// ${s.key}`);
      out.push(Object.entries(s.deal).map(([tr, bars]) => `"${tr}": ${JSON.stringify(bars)}`).join(',\n'));
    }
  }
  console.log(out.join('\n'));

  const jsonOut = argVal('--json', null);
  if (jsonOut) {
    let b = 0;
    const o = {
      bpm, offset: curOff, step: STEP, bars: totalBars,
      bands: Object.fromEntries(['low', 'mid', 'high', 'full'].map((k) => [k, Array.from(strengths[k], r2)])),
      sections: chart ? chart.sections.map((s) => { const r = [s.key, b, s.bars]; b += s.bars; return r; }) : [],
      deals: stats ? { kept: stats.kept, dropped: stats.dropped } : { kept: [], dropped: [] },
      best: { fixedBpm: bestAt, global: bestAll }, barPhase: ph, drift: rel,
    };
    if (suggestion) o.suggest = suggestion;
    fs.writeFileSync(jsonOut, JSON.stringify(o));
    console.log('wrote', jsonOut);
  }

  const clicksOut = argVal('--clicks', null);
  if (clicksOut) {
    if (!stats) { console.error('--clicks 需要譜面 id'); process.exit(1); }
    const ev = stats.kept.map(([tr, step]) => [tr, curOff + step * STEP]);
    if (args.includes('--metro')) for (let k = 0; k < steps; k += 4) ev.push(['M', curOff + k * STEP]);
    const tmp = clicksOut + '.clicks.tmp.wav';
    fs.writeFileSync(tmp, clickWav(ev.filter((e) => e[1] >= 0), dur));
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', audio, '-i', tmp, '-filter_complex', '[0:a]aformat=sample_rates=44100:channel_layouts=stereo[a];[1:a]aformat=sample_rates=44100:channel_layouts=stereo[b];[a][b]amix=inputs=2:duration=first:normalize=0', clicksOut], { encoding: 'utf8' });
    fs.rmSync(tmp, { force: true });
    if (r.status !== 0) { console.error('ffmpeg 混音失敗：' + r.stderr); process.exit(2); }
    console.log('wrote', clicksOut);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
