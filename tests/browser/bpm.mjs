import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

// Per-song BPM end to end: STEP = 60/bpm/4, scheduler advances by that STEP, TOTAL_STEPS is
// unchanged, progress head advances proportionally to the audio clock.
const g = await launchGame(DESKTOP);
const { page, errors } = g;
try {
  const base = await page.evaluate(() => { setSong(BA.charts.practice); return TOTAL_STEPS; });
  for (const bpm of [90, 140]) {
    const r = await page.evaluate(async (bpm) => {
      const chart = { ...BA.charts.practice, id: 'p' + bpm, bpm };
      startSong(chart, { kind: 'practice', loadout: [] });
      const step = STEP, total = TOTAL_STEPS, ss = songStart;
      // sample scheduler progression: nextT - songStart must equal stepIdx * STEP
      const samples = [];
      const nextStamps = [];
      const origSched = scheduleStep;
      const stamps = [];
      scheduleStep = (i, t) => { stamps.push([i, t]); return origSched(i, t); };
      while (stamps.length < 40) await new Promise((r) => setTimeout(r, 20));
      scheduleStep = origSched;
      const dts = stamps.slice(1).map((s, k) => (s[1] - stamps[k][1]) / (s[0] - stamps[k][0]));
      // progress head proportional to elapsed song time
      await new Promise((r) => setTimeout(r, 1500));
      const t = audio.ctx.currentTime;
      const prog = Math.max(0, Math.min(1, (t - songStart) / (TOTAL_STEPS * STEP)));
      const head = parseFloat($('#head').style.left);
      return { step, total, dts, prog, head, run: state.running, endsAt: songStart + TOTAL_STEPS * STEP };
    }, bpm);
    assert.ok(Math.abs(r.step - 60 / bpm / 4) < 1e-12, `STEP for ${bpm}`);
    assert.equal(r.total, base, 'TOTAL_STEPS unchanged');
    assert.ok(r.dts.every((d) => Math.abs(d - r.step) < 1e-6), `scheduler dt==STEP for ${bpm}: ${r.dts.slice(0, 5)}`);
    assert.ok(r.prog > 0 && r.prog < 1, 'song in progress');
    assert.ok(Math.abs(r.head - r.prog * 100) < 6, `head ${r.head}% ~ progress ${r.prog * 100}% (bpm ${bpm})`);
    // song finishes: wait until audio clock passes end and the game stops
    const fin = await page.evaluate(async () => {
      const lim = performance.now() + 60000;
      while (state.running && performance.now() < lim) await new Promise((r) => setTimeout(r, 100));
      return { running: state.running, step: STEP };
    });
    assert.equal(fin.running, false, `song finished at bpm ${bpm}`);
    console.log('PASS bpm', bpm);
  }
  assert.deepEqual(errors, [], 'no page errors');
} finally { await g.close(); }
