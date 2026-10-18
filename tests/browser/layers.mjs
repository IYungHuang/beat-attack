import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const page = g.page;
// wait (in page) until the audio clock reaches t
const untilAudio = (t) => page.waitForFunction((tt) => audio.ctx.currentTime >= tt, t, { polling: 10, timeout: 5000 });
const gains = () => page.evaluate(() => audio.layerGains.map((n) => n.gain.value));

try {
  await page.evaluate(() => startSong(PRACTICE_SONG, { kind: 'practice', loadout: [] }));
  await page.waitForTimeout(500);

  // interface
  const iface = await page.evaluate(() => ({
    n: audio.layerGains.length,
    defs: LAYER_DEFS,
    allZero: audio.layerGains.every((n) => n.gain.value < 0.001),
  }));
  assert.equal(iface.n, 5);
  assert.deepEqual(iface.defs, ['shimmer', 'counter', 'strings', 'choir', 'sparkle']);
  assert.equal(iface.allZero, true, 'layers silent at song start');

  // --- layer up is quantized to the next beat ---
  const BEAT = await page.evaluate(() => STEP * 4);
  // move to early in a beat (phase 0.1–0.3) so the next beat is clearly in the future
  await page.waitForFunction(() => {
    const ph = ((audio.ctx.currentTime - songStart) / (STEP * 4)) % 1;
    return ph > 0.1 && ph < 0.3;
  }, null, { polling: 5, timeout: 5000 });
  const up = await page.evaluate(() => {
    state.combo = 14;
    syncLayers();
    const now = audio.ctx.currentTime;
    return { now, nextBeat: BA.nextBeatTime(now, songStart, STEP * 4) };
  });
  assert.ok(up.nextBeat - up.now > 0.15, 'next beat is in the future');
  await untilAudio(up.now + 0.08);
  let gv = await gains();
  assert.ok(gv.every((v) => v < 0.01), `before next beat layers must still be silent: ${gv}`);
  // after next beat + fade the first 3 layers are up, the top 2 stay silent
  await untilAudio(up.nextBeat + 0.4);
  gv = await gains();
  assert.ok(gv[0] > 0.05 && gv[1] > 0.05 && gv[2] > 0.05, `first 3 layers up: ${gv}`);
  assert.ok(gv[3] < 0.01 && gv[4] < 0.01, `top 2 layers silent: ${gv}`);

  // --- shield-absorbed mistake keeps combo -> keeps layers ---
  await page.evaluate(() => { state.shield = true; mistake(null, 'x', 100, false); });
  await page.waitForTimeout(400);
  gv = await gains();
  assert.equal(await page.evaluate(() => state.combo), 14);
  assert.ok(gv[0] > 0.05 && gv[2] > 0.05, `ABSORB keeps layers: ${gv}`);

  // --- failure: all layers fade out immediately, top layer first ---
  await page.evaluate(() => { state.combo = 40; syncLayers(); });
  await page.waitForTimeout(BEAT * 1000 + 400);
  gv = await gains();
  assert.ok(gv.every((v) => v > 0.05), `all 5 layers up at combo 40: ${gv}`);
  const t0 = await page.evaluate(() => { miss(null); return audio.ctx.currentTime; });
  // stagger = beat/5 = 0.1 s, fade 0.2 s: sparkle done at 0.2, shimmer starts at 0.4
  await untilAudio(t0 + 0.27);
  gv = await gains();
  assert.ok(gv[4] < 0.01, `sparkle (top) already out: ${gv}`);
  assert.ok(gv[0] > 0.5, `shimmer (bottom) not yet fading: ${gv}`);
  await untilAudio(t0 + BEAT + 0.2);
  gv = await gains();
  assert.ok(gv.every((v) => v < 0.01), `all layers out about one beat after failure: ${gv}`);

  // --- combo 14 -> 0 via state + syncLayers (brief Step 3) ---
  await page.evaluate(() => { state.combo = 14; syncLayers(); });
  await page.waitForTimeout(BEAT * 1000 + 400);
  await page.evaluate(() => { state.combo = 0; syncLayers(); });
  await page.waitForTimeout(500);
  gv = await gains();
  assert.ok(gv.every((v) => v < 0.01), `combo 0 -> all silent: ${gv}`);

  // --- layer scheduled up then failure before the beat: no blip ---
  await page.waitForFunction(() => {
    const ph = ((audio.ctx.currentTime - songStart) / (STEP * 4)) % 1;
    return ph > 0.1 && ph < 0.3;
  }, null, { polling: 5, timeout: 5000 });
  const peak = await page.evaluate(async () => {
    state.combo = 22; syncLayers();      // 4 layers pending for next beat
    miss(null);                          // fail before the beat arrives
    const end = audio.ctx.currentTime + STEP * 4 * 2;
    let max = 0;
    while (audio.ctx.currentTime < end) {
      audio.layerGains.forEach((n) => { max = Math.max(max, n.gain.value); });
      await new Promise((r) => setTimeout(r, 15));
    }
    return max;
  });
  assert.ok(peak < 0.01, `pending layer-up cancelled by failure must stay silent, peak=${peak}`);

  // --- robustness: ctx null / suspended / not playing must not throw ---
  const robust = await page.evaluate(async () => {
    const out = [];
    const tryIt = (name) => { try { syncLayers(); out.push(name + ':ok'); } catch (e) { out.push(name + ':' + e.message); } };
    state.playing = false; state.combo = 20; tryIt('notPlaying');
    state.playing = true;
    await audio.ctx.suspend(); state.combo = 30; tryIt('suspended');
    await audio.ctx.resume();
    const saved = audio.ctx; audio.ctx = null; state.combo = 8; tryIt('nullCtx');
    try { hit(null, 'x', 100, 0, 'good'); miss(null); mistake(null, 'x', 10, false); out.push('events:ok'); } catch (e) { out.push('events:' + e.message); }
    audio.ctx = saved;
    return out;
  });
  assert.deepEqual(robust, ['notPlaying:ok', 'suspended:ok', 'nullCtx:ok', 'events:ok']);

  // --- every step schedules all 5 layer voices (stem-like), even when silent ---
  const voices = await page.evaluate(() => {
    const counts = [0, 0, 0, 0, 0];
    const origTone = tone;
    tone = function (...a) {
      const d = a[7];
      const i = audio.layerGains.indexOf(d);
      if (i >= 0) counts[i]++;
      return origTone.apply(this, a);
    };
    state.combo = 0; syncLayers();
    const t = audio.ctx.currentTime + 0.05;
    const wasRunning = state.running; state.running = false;
    const savedEvents = events; events = [];
    for (let s = 0; s < 16; s++) scheduleStep(16 * 4 + s, t + s * STEP);
    events = savedEvents; state.running = wasRunning;
    tone = origTone;
    return counts;
  });
  assert.ok(voices.every((c) => c > 0), `each layer gets voices every bar regardless of gain: ${voices}`);

  // --- anti-goal: combo / layers never change drop density or the deal pattern ---
  const density = await page.evaluate(() => {
    const wasRunning = state.running; state.running = false;
    const savedEvents = events;
    const steps = Math.round(10 / STEP); // 10 s of song time
    const from = 16 * 2;
    const windowDeals = (combo) => {
      events = [];
      state.combo = combo; syncLayers();
      const t = audio.ctx.currentTime + 0.05;
      for (let k = 0; k < steps; k++) {
        if ((from + k) % 16 === 0) syncLayers();
        scheduleStep(from + k, t + k * STEP);
      }
      const deals = events.filter((e) => e.type === 'deal').map((e) => Math.round((e.t - t) / STEP) + ':' + e.tr.id);
      return deals;
    };
    const high = windowDeals(40);
    const low = windowDeals(0);
    events = savedEvents; state.running = wasRunning;
    return { high, low };
  });
  assert.ok(density.high.length > 0, 'window has deals');
  assert.equal(density.high.length, density.low.length, 'deal count independent of combo');
  assert.deepEqual(density.high, density.low, 'deal pattern independent of combo');

  // --- stop resets gains ---
  await page.evaluate(() => { state.combo = 14; syncLayers(); });
  await page.waitForTimeout(BEAT * 1000 + 400);
  await page.evaluate(() => stopAll());
  await page.waitForTimeout(100);
  gv = await gains();
  assert.ok(gv.every((v) => v < 0.01), `stopAll resets layer gains: ${gv}`);

  assert.equal(g.errors.length, 0, 'page errors:\n' + g.errors.join('\n'));
  console.log(`PASS layers deals/10s=${density.high.length}`);
} finally {
  await g.close();
}
