// SPIKE (throwaway, not for merge): measure backing-track sync. Takes ~3 minutes (plays the whole track in real time).
// Skips if spike-audio/brisk.js is absent. SPIKE_SCREENSHOT=<png path> saves a desktop screenshot mid-run.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchGame, DESKTOP } from './helpers.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
if (!fs.existsSync(path.join(root, 'spike-audio/brisk.js'))) {
  console.log('SKIP spike-backing: spike-audio/brisk.js missing (run: node tools/spike/make-audio-js.mjs)');
  process.exit(0);
}

const g = await launchGame(DESKTOP, {
  beforeGoto: (page) => page.addInitScript(() => {
    // record every AudioBufferSourceNode.start() call and its 'ended' time on the audio clock
    window.__starts = [];
    const orig = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when, off, dur) {
      if (this.buffer && this.buffer.duration > 60) { // the backing track only
        const rec = { when, off, ctxNow: this.context.currentTime, ended: null, dur: this.buffer.duration };
        window.__starts.push(rec);
        this.addEventListener('ended', () => { rec.ended = this.context.currentTime; });
      }
      return orig.call(this, when, off, dur);
    };
  }),
});
const { page } = g;
const num = (x) => +x.toFixed(4);
const R = {};
try {
  await page.evaluate(() => {
    window.__steps = [];
    const orig = scheduleStep;
    scheduleStep = function (step, t) { window.__steps.push([step, t]); return orig(step, t); };
  });
  const t0wall = Date.now();
  await page.evaluate(() => startSong(BA.charts.spike, { kind: 'spike', loadout: [], rival: false }));
  await page.waitForFunction(() => state.running && window.__starts.length === 1);
  R.setup = await page.evaluate(() => ({ songStart, STEP, offset: BA.charts.spike.audio.offset, bpm: BA.charts.spike.bpm, sr: audio.ctx.sampleRate, start: window.__starts[0], decode: backing.decodeMs, bars: BA.charts.spike.sections.reduce((s, x) => s + x.bars, 0), tone: toneMode() }));
  const { songStart, STEP, offset } = R.setup;
  R.setup.lateStart = R.setup.start.ctxNow < songStart; // start() was issued before songStart
  const fileTimeAtSongStart = R.setup.start.off + (songStart - R.setup.start.when);
  R.fileTimeErrMs = (fileTimeAtSongStart - offset) * 1000;
  assert.ok(Math.abs(R.fileTimeErrMs) <= 1, `file time at songStart ${fileTimeAtSongStart} vs offset ${offset}`);

  // actual-output tap: AudioWorklet on the backing gain; capture 8192 samples at a known frame, then locate them in the
  // decoded file by normalized cross-correlation (+-250 ms). Gives the real played file position vs the expected one.
  await page.evaluate(async () => {
    const src = `class T extends AudioWorkletProcessor { constructor(){super();this.on=false;this.buf=new Float32Array(8192);this.n=0;this.f0=0;this.port.onmessage=()=>{this.on=true;this.n=0;};}
      process(inp,out){ const x=inp[0]&&inp[0][0]; if(this.on&&x){ if(this.n===0)this.f0=currentFrame; for(let i=0;i<x.length&&this.n<8192;i++)this.buf[this.n++]=x[i]; if(this.n>=8192){this.on=false;this.port.postMessage({f0:this.f0,data:this.buf.slice()});} } return true; } }
      registerProcessor('tap', T);`;
    await audio.ctx.audioWorklet.addModule('data:text/javascript;base64,' + btoa(src));
    const node = new AudioWorkletNode(audio.ctx, 'tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    const z = audio.ctx.createGain(); z.gain.value = 0; node.connect(z); z.connect(audio.ctx.destination);
    backing.gain.connect(node);
    window.__tap = node;
    window.__ref = (await backing.cache.brisk).getChannelData(0);
    window.__capture = () => new Promise((res) => {
      node.port.onmessage = (e) => {
        const { f0, data } = e.data, sr = audio.ctx.sampleRate, ref = window.__ref, info = backing.info;
        const expected = Math.round(((f0 / sr) - info.when + info.fileOff) * sr); // file sample index at frame f0
        let best = -2, bestS = 0, nx = 0;
        for (let i = 0; i < data.length; i++) nx += data[i] * data[i];
        const maxS = Math.round(0.25 * sr);
        for (let s = -maxS; s <= maxS; s += 1) {
          let dot = 0, nr = 0; const b = expected + s;
          if (b < 0 || b + data.length > ref.length) continue;
          for (let i = 0; i < data.length; i += 1) { dot += data[i] * ref[b + i]; nr += ref[b + i] * ref[b + i]; }
          const c = dot / Math.sqrt(nx * nr + 1e-20);
          if (c > best) { best = c; bestS = s; }
        }
        res({ atCtxTime: f0 / sr, sinceSongStartS: f0 / sr - songStart, errMs: bestS / sr * 1000, corr: best, rms: Math.sqrt(nx / data.length) });
      };
      node.port.postMessage('go');
    });
  });
  const waitCtx = (t) => page.waitForFunction((t) => audio.ctx.currentTime >= t, t, { timeout: 200000, polling: 100 });
  const shotPath = process.env.SPIKE_SCREENSHOT;

  await waitCtx(songStart + 6);
  if (shotPath) await page.screenshot({ path: shotPath });
  R.capA = await page.evaluate(() => window.__capture());

  // 8 bars of step times
  await waitCtx(songStart + 8 * STEP * 16 + 0.5);
  // pause: suspend / resume
  const before = await page.evaluate(() => ({ ctx: audio.ctx.currentTime, n: window.__steps.length }));
  const sus = await page.evaluate(async () => { await audio.ctx.suspend(); const a = audio.ctx.currentTime; return { a, n: window.__steps.length, st: audio.ctx.state }; });
  await page.waitForTimeout(1500);
  const mid = await page.evaluate(() => ({ b: audio.ctx.currentTime, n: window.__steps.length, st: audio.ctx.state, ended: window.__starts[0].ended }));
  await page.evaluate(() => audio.ctx.resume());
  R.pause = { frozenDriftMs: (mid.b - sus.a) * 1000, ctxAdvancedDuringSuspendMs: (mid.b - before.ctx) * 1000, stepsDuringSuspend: mid.n - sus.n, state: mid.st, endedDuringSuspend: mid.ended };
  assert.equal(mid.st, 'suspended');
  assert.ok(Math.abs(R.pause.frozenDriftMs) < 1, 'ctx clock frozen while suspended');
  assert.equal(R.pause.stepsDuringSuspend, 0, 'no steps scheduled while suspended');
  assert.equal(mid.ended, null);
  await waitCtx(sus.a + 3.5);
  R.capB = await page.evaluate(() => window.__capture());

  // long-run capture late in the track
  await waitCtx(songStart + 148);
  R.capC = await page.evaluate(() => window.__capture());

  // wait for the source to end
  await page.waitForFunction(() => window.__starts[0].ended !== null, null, { timeout: 60000, polling: 200 });
  const st = await page.evaluate(() => ({ s: window.__starts[0], songStart, steps: window.__steps, state: { playing: state.playing } }));
  const expectedEnd = songStart + (st.s.dur - offset);
  R.endErrMs = (st.s.ended - expectedEnd) * 1000;
  R.wallS = (Date.now() - t0wall) / 1000;

  // step times (same clock): every step == songStart + n*STEP within 1e-6, incl. across the suspend
  let maxStepErr = 0; const seen = new Set();
  for (const [step, t] of st.steps) { maxStepErr = Math.max(maxStepErr, Math.abs(t - (songStart + step * STEP))); seen.add(step); }
  R.steps = { count: st.steps.length, unique: seen.size, maxErrSec: maxStepErr, step0First8Bars: st.steps.filter(([s]) => s % 16 === 0 && s < 128).map(([s, t]) => num(t - songStart - (s / 16) * 16 * STEP)) };

  console.log(JSON.stringify(R, null, 1));
  assert.ok(maxStepErr < 1e-6, 'step times == songStart + n*STEP');
  assert.equal(seen.size, st.steps.length, 'no step scheduled twice');
  assert.equal(R.steps.step0First8Bars.length, 8);
  assert.ok(Math.abs(R.endErrMs) <= 50, `source end ${R.endErrMs} ms vs expected`);
  for (const k of ['capA', 'capB', 'capC']) {
    assert.ok(R[k].corr > 0.9, `${k}: correlation ${R[k].corr} (match found)`);
    assert.ok(Math.abs(R[k].errMs) <= 1, `${k}: played file position off by ${R[k].errMs} ms`);
  }
  assert.deepEqual(g.errors, [], 'page errors:\n' + g.errors.join('\n'));
  console.log('PASS spike-backing');
} finally {
  await g.close();
}
