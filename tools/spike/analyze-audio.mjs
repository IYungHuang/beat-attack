// SPIKE (throwaway, not for merge): tempo / beat-grid / drift / key / per-bar energy of an audio file.
// usage: node tools/spike/analyze-audio.mjs [file=spike-audio/brisk.mp3]
// Writes <file without ext>.analysis.json next to the audio (gitignored dir) for make-chart.mjs.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SR = 22050, N = 1024, HOP = 256, FR = HOP / SR; // frame period ~11.6 ms

export function decodeMono(file) {
  const r = spawnSync('/opt/homebrew/bin/ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error('ffmpeg failed: ' + r.stderr);
  const b = r.stdout;
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength - (b.byteLength % 4)));
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

// onset strength: positive log-magnitude spectral flux. returns {all, low} (low = < ~220 Hz, kick-ish)
function onsetEnv(x) {
  const frames = Math.floor((x.length - N) / HOP);
  const win = new Float32Array(N).map((_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
  const re = new Float64Array(N), im = new Float64Array(N);
  let prev = null;
  const all = new Float64Array(frames), low = new Float64Array(frames);
  const lowBin = Math.round(220 / (SR / N));
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < N; i++) { re[i] = x[f * HOP + i] * win[i]; im[i] = 0; }
    fft(re, im);
    const mag = new Float64Array(N / 2);
    for (let k = 0; k < N / 2; k++) mag[k] = Math.log1p(100 * Math.hypot(re[k], im[k]) / N * 8);
    if (prev) for (let k = 1; k < N / 2; k++) { const d = mag[k] - prev[k]; if (d > 0) { all[f] += d; if (k <= lowBin) low[f] += d; } }
    prev = mag;
  }
  // remove slow trend (local mean over ~0.5 s), clip negatives
  const w = Math.round(0.5 / FR);
  const detr = (a) => { const o = new Float64Array(a.length); let s = 0; const pre = new Float64Array(a.length + 1); for (let i = 0; i < a.length; i++) pre[i + 1] = pre[i] + a[i]; for (let i = 0; i < a.length; i++) { const lo = Math.max(0, i - w), hi = Math.min(a.length, i + w + 1); o[i] = Math.max(0, a[i] - (pre[hi] - pre[lo]) / (hi - lo)); } return o; };
  return { all: detr(all), low: detr(low) };
}

const at = (env, t) => { const p = t / FR; const i = Math.floor(p); if (i < 0 || i + 1 >= env.length) return 0; const fr = p - i; return env[i] * (1 - fr) + env[i + 1] * fr; };
// score of a beat grid (bpm, phase) over [t0,t1)
function gridScore(env, period, phase, t0 = 0, t1 = Infinity) {
  const end = Math.min(t1, env.length * FR);
  let s = 0, n = 0;
  let k = Math.ceil((t0 - phase) / period);
  for (let t = phase + k * period; t < end; t += period) { s += at(env, t); n++; }
  return n ? s / n : 0;
}

function chroma(x) {
  const NF = 4096, hop = 4096;
  const win = new Float32Array(NF).map((_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / NF));
  const re = new Float64Array(NF), im = new Float64Array(NF);
  const c = new Float64Array(12);
  const bin2pc = new Int8Array(NF / 2).fill(-1);
  for (let k = 0; k < NF / 2; k++) { const f = k * SR / NF; if (f >= 65 && f <= 2000) bin2pc[k] = ((Math.round(12 * Math.log2(f / 440) + 69) % 12) + 12) % 12; }
  for (let s = 0; s + NF <= x.length; s += hop) {
    for (let i = 0; i < NF; i++) { re[i] = x[s + i] * win[i]; im[i] = 0; }
    fft(re, im);
    const fr = new Float64Array(12);
    for (let k = 0; k < NF / 2; k++) if (bin2pc[k] >= 0) fr[bin2pc[k]] += Math.sqrt(Math.hypot(re[k], im[k])); // sqrt compression
    const sum = fr.reduce((a, b) => a + b, 0) || 1;
    for (let i = 0; i < 12; i++) c[i] += fr[i] / sum;
  }
  return c;
}
const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const corr = (a, b) => { const ma = a.reduce((s, v) => s + v, 0) / a.length, mb = b.reduce((s, v) => s + v, 0) / b.length; let n = 0, da = 0, db = 0; for (let i = 0; i < a.length; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; } return n / Math.sqrt(da * db); };
function estimateKey(c) {
  const out = [];
  for (let r = 0; r < 12; r++) {
    const rot = (p) => Array.from({ length: 12 }, (_, i) => p[(i - r + 12) % 12]);
    out.push({ tonic: r, mode: 'major', name: NAMES[r] + ' major', r: corr(Array.from(c), rot(MAJ)) });
    out.push({ tonic: r, mode: 'minor', name: NAMES[r] + ' minor', r: corr(Array.from(c), rot(MIN)) });
  }
  return out.sort((a, b) => b.r - a.r);
}

export function analyze(file) {
  const x = decodeMono(file);
  const dur = x.length / SR;
  const { all, low } = onsetEnv(x);
  // 1) global tempo/phase fit
  const fits = [];
  for (let bpm = 123; bpm <= 126.0001; bpm += 0.01) {
    const period = 60 / bpm;
    let best = { s: -1, phase: 0 };
    for (let ph = 0; ph < period; ph += 0.004) { const s = gridScore(all, period, ph); if (s > best.s) best = { s, phase: ph }; }
    fits.push({ bpm: +bpm.toFixed(2), s: best.s, phase: best.phase });
  }
  fits.sort((a, b) => b.s - a.s);
  const top = fits[0];
  const mean = fits.reduce((s, f) => s + f.s, 0) / fits.length;
  const sd = Math.sqrt(fits.reduce((s, f) => s + (f.s - mean) ** 2, 0) / fits.length);
  // refine phase finely
  const period = 60 / top.bpm;
  let phase = top.phase, bs = -1;
  for (let ph = top.phase - 0.008; ph <= top.phase + 0.008; ph += 0.0005) { const s = gridScore(all, period, ((ph % period) + period) % period); if (s > bs) { bs = s; phase = ((ph % period) + period) % period; } }
  // BPMs with score within 2% of the best (flatness of the optimum => tempo uncertainty)
  const near = fits.filter((f) => f.s >= top.s * 0.98).map((f) => f.bpm);
  // 2) which beat is the downbeat: low-band onset mean by beat index mod 4
  const nb = Math.floor((dur - phase) / period);
  const m4 = [0, 0, 0, 0], c4 = [0, 0, 0, 0];
  for (let k = 0; k < nb; k++) { m4[k % 4] += at(low, phase + k * period); c4[k % 4]++; }
  const m4n = m4.map((v, i) => v / c4[i]);
  const dbIdx = m4n.indexOf(Math.max(...m4n));
  const sortedM4 = [...m4n].sort((a, b) => b - a);
  const downbeatConfidence = sortedM4[0] / (sortedM4[1] || 1e-9); // ratio best/second
  const offset = phase + dbIdx * period; // first downbeat >= 0 (time of beat index dbIdx)
  // 3) drift: per 20 s window, best local phase shift (+-60 ms) with the global bpm
  const drift = [];
  for (let t0 = 0; t0 < dur - 5; t0 += 20) {
    const t1 = Math.min(dur, t0 + 20);
    let best = { s: -1, d: 0 }; const scores = [];
    for (let d = -0.06; d <= 0.0601; d += 0.002) { const s = gridScore(all, period, ((phase + d) % period + period) % period, t0, t1); scores.push(s); if (s > best.s) best = { s, d }; }
    const meanS = scores.reduce((a, b) => a + b, 0) / scores.length;
    drift.push({ t0, t1: +t1.toFixed(1), errMs: +(best.d * 1000).toFixed(0), peakiness: +(best.s / (meanS || 1e-9)).toFixed(2) });
  }
  // 4) key
  const ch = chroma(x);
  const keys = estimateKey(ch);
  // 5) per-bar RMS (bar from offset, 4 beats)
  const barLen = 4 * period;
  const bars = [];
  for (let t = offset; t < dur; t += barLen) {
    const a = Math.max(0, Math.round(t * SR)), b = Math.min(x.length, Math.round((t + barLen) * SR));
    let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i];
    bars.push(+Math.sqrt(s / Math.max(1, b - a)).toFixed(4));
  }
  return { file, duration: dur, bpm: top.bpm, bpmCandidatesNear: near, fitScore: top.s, fitZ: (top.s - mean) / sd, phase, offset, downbeatIndex: dbIdx, beatMod4: m4n, downbeatConfidence, drift, key: keys[0], keyRunnerUp: keys[1], keyThird: keys[2], chroma: Array.from(ch), barRms: bars, barLen };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const file = path.resolve(process.argv[2] || path.join(root, 'spike-audio/brisk.mp3'));
  const r = analyze(file);
  fs.writeFileSync(file.replace(/\.[^.]+$/, '') + '.analysis.json', JSON.stringify(r));
  console.log('file:', file, ' duration:', r.duration.toFixed(2), 's');
  console.log(`BPM (grid fit, 123-126 step 0.01): ${r.bpm}   [within 2% of best score: ${r.bpmCandidatesNear.join(', ')}]   fit z-score ${r.fitZ.toFixed(1)}`);
  console.log(`beat phase (first beat grid >=0): ${r.phase.toFixed(3)} s;  downbeat = beat idx ${r.downbeatIndex} of 4 (low-band onset mean/beat: ${r.beatMod4.map((v) => v.toFixed(3)).join(' ')}; best/second ${r.downbeatConfidence.toFixed(2)}x)`);
  console.log(`first downbeat offset: ${r.offset.toFixed(3)} s`);
  console.log('drift per 20 s window (ms error of local grid phase vs global; peakiness = sharpness of local optimum):');
  r.drift.forEach((d) => console.log(`  ${String(d.t0).padStart(3)}-${String(d.t1).padStart(5)} s : ${String(d.errMs).padStart(4)} ms   peakiness ${d.peakiness}`));
  const md = Math.max(...r.drift.map((d) => Math.abs(d.errMs)));
  console.log('max |drift| ms:', md, md >= 55 ? '(hit search bound +-60: grid may be lost / tempo not steady)' : '');
  console.log(`key: ${r.key.name} r=${r.key.r.toFixed(3)}; runner-up ${r.keyRunnerUp.name} r=${r.keyRunnerUp.r.toFixed(3)}; third ${r.keyThird.name} r=${r.keyThird.r.toFixed(3)}; margin ${(r.key.r - r.keyRunnerUp.r).toFixed(3)}`);
  console.log('chroma (C..B):', r.chroma.map((v) => v.toFixed(0)).join(' '));
  console.log(`per-bar RMS (${r.barRms.length} bars):`);
  console.log(r.barRms.map((v, i) => `${i + 1}:${v.toFixed(3)}`).join(' '));
}
