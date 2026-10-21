import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const page = g.page;
// All gain readings are taken INSIDE the page, in the same task that reads audio.ctx.currentTime,
// so every sample carries the exact audio-clock time it was taken at. Expectations are computed
// from that captured time (not from wall-clock waits), so Playwright round-trip latency can't
// shift a reading into the wrong ramp phase.
const sampleAt = (t) => page.evaluate((tt) => __sampleAt(tt), t);
const fmt = (s) => `now=${s.now.toFixed(3)} gains=[${s.g.map((v) => v.toFixed(3)).join(', ')}]`;
const TOL = 0.15; // gain tolerance (~30 ms at the steepest ramp slope) for render-quantum lag

try {
  await page.evaluate(() => {
    window.__sampleAt = async (t) => {
      while (audio.ctx.currentTime < t) await new Promise((r) => setTimeout(r, 3));
      return { now: audio.ctx.currentTime, g: audio.layerGains.map((n) => n.gain.value) };
    };
    // wait in-page until early in a beat (phase 0.1–0.3), then run fn in the same task
    window.__earlyInBeat = async (fn) => {
      for (;;) {
        const ph = ((audio.ctx.currentTime - songStart) / (STEP * 4)) % 1;
        if (audio.ctx.currentTime > songStart && ph > 0.1 && ph < 0.3) return fn();
        await new Promise((r) => setTimeout(r, 3));
      }
    };
    startSong(BA.charts.practice, { kind: 'practice', loadout: [] });
    // Isolate layer timing from live gameplay: an unslapped target card would otherwise cause a miss
    // at a random moment and reset combo mid-check. Music/scheduler/onBar keep running.
    // W6b：deal 在引擎內部由排程事件觸發，改為不讓 deal 事件進入佇列（效果同舊的 deal = () => {}）。
    match.filter((e) => e.type !== 'deal'); // W6f Q-G6：測試鉤子取代攔截 events.push
  });
  const cfg = await page.evaluate(() => ({ ...BA.CONFIG.layers, beat: STEP * 4, songStart }));
  const BEAT = cfg.beat;
  await sampleAt(cfg.songStart + 0.1);

  // interface
  const iface = await page.evaluate(() => ({
    n: audio.layerGains.length,
    defs: LAYER_DEFS,
    allZero: audio.layerGains.every((n) => n.gain.value < 0.001),
  }));
  assert.equal(iface.n, 5);
  assert.deepEqual(iface.defs, ['shimmer', 'counter', 'strings', 'choir', 'sparkle']);
  assert.equal(iface.allZero, true, 'layers silent at song start');

  // expected gain models (from captured audio time)
  const upExp = (dt) => (dt <= 0 ? 0 : dt >= cfg.upFade ? cfg.onGain : cfg.onGain * dt / cfg.upFade);
  const downExp = (rank, dt) => {
    const d = rank * BEAT * cfg.staggerBeats;
    if (dt <= d) return cfg.onGain;
    if (dt >= d + cfg.downFade) return 0;
    return cfg.onGain * (1 - (dt - d) / cfg.downFade);
  };
  const near = (s, exp, what) => {
    s.g.forEach((v, i) => assert.ok(Math.abs(v - exp[i]) <= TOL,
      `${what}: layer ${i} gain ${v.toFixed(3)} expected ${exp[i].toFixed(3)} (±${TOL}); ${fmt(s)}`));
  };

  // --- layer up is quantized to the next beat ---
  const up = await page.evaluate(() => __earlyInBeat(() => {
    match.sides[0].combo = match.sides[0].layerMeter = 6; // thresholds 2/4/6/9/13 -> exactly 3 layers
    syncLayers();
    const now = audio.ctx.currentTime;
    return { now, nextBeat: BA.nextBeatTime(now, songStart, STEP * 4) };
  }));
  assert.ok(up.nextBeat - up.now > 0.15, `next beat must be in the future: now=${up.now} nextBeat=${up.nextBeat}`);
  let s = await sampleAt(up.now + 0.1);
  assert.ok(s.now < up.nextBeat - 0.02, `pre-beat sample landed too late to be meaningful: ${fmt(s)} nextBeat=${up.nextBeat}`);
  assert.ok(s.g.every((v) => v < 0.01), `before next beat layers must still be silent: ${fmt(s)} nextBeat=${up.nextBeat}`);
  // mid-ramp sample: tracks the model at the captured time (proves ramp starts at the beat)
  s = await sampleAt(up.nextBeat + cfg.upFade / 2);
  near(s, [0, 1, 2, 3, 4].map((i) => (i < 3 ? upExp(s.now - up.nextBeat) : 0)), 'layer-up ramp');
  // after next beat + fade the first 3 layers are up, the top 2 stay silent
  s = await sampleAt(up.nextBeat + cfg.upFade + 0.1);
  assert.ok(s.g[0] > 0.05 && s.g[1] > 0.05 && s.g[2] > 0.05, `first 3 layers up: ${fmt(s)}`);
  assert.ok(s.g[3] < 0.01 && s.g[4] < 0.01, `top 2 layers silent: ${fmt(s)}`);

  // --- shield-absorbed mistake keeps combo -> keeps layers ---
  const tA = await page.evaluate(() => { match.sides[0].shield = true; __J.wrong('A'); return audio.ctx.currentTime; });
  s = await sampleAt(tA + 0.4);
  assert.equal(await page.evaluate(() => match.sides[0].combo), 6, 'ABSORB keeps combo');
  assert.ok(s.g[0] > 0.05 && s.g[2] > 0.05, `ABSORB keeps layers: ${fmt(s)}`);

  // --- failure (W6e2, D1): drop ONE layer (top first); the other four stay up ---
  const up5 = await page.evaluate(() => {
    match.sides[0].combo = match.sides[0].layerMeter = 40; syncLayers();
    const now = audio.ctx.currentTime;
    return { now, nextBeat: BA.nextBeatTime(now, songStart, STEP * 4) };
  });
  s = await sampleAt(up5.nextBeat + cfg.upFade + 0.1);
  assert.ok(s.g.every((v) => v > 0.05), `all 5 layers up at combo 40: ${fmt(s)}`);
  const t0 = await page.evaluate(() => { __J.miss('A'); return audio.ctx.currentTime; });
  assert.equal(await page.evaluate(() => [match.sides[0].combo, match.sides[0].layerMeter].join()), '0,9', 'miss: combo 0, meter -> 4-layer threshold 9');
  s = await sampleAt(t0 + cfg.downFade + 0.1);
  assert.ok(s.g[4] < 0.01, `top layer (sparkle) out after failure: ${fmt(s)}`);
  assert.ok(s.g.slice(0, 4).every((v) => v > 0.05), `lower four layers stay up: ${fmt(s)}`);
  // STEAL drops two layers
  const st2 = await page.evaluate(() => { NV().on = true; match.cast(1, 0, 'STEAL', MATCH_ENV.now()); NV().on = false; return [match.sides[0].layerMeter, BA.layerLevel(match.sides[0].layerMeter, BA.CONFIG.layers.thresholds)]; });
  assert.deepEqual(st2, [4, 2], 'STEAL: 4 layers -> 2 layers (meter 4)');

  // --- combo 6 -> 0 via state + syncLayers (brief Step 3) ---
  const up3 = await page.evaluate(() => {
    match.sides[0].combo = match.sides[0].layerMeter = 6; syncLayers();
    const now = audio.ctx.currentTime;
    return { now, nextBeat: BA.nextBeatTime(now, songStart, STEP * 4) };
  });
  s = await sampleAt(up3.nextBeat + cfg.upFade + 0.1);
  assert.ok(s.g[0] > 0.05 && s.g[2] > 0.05, `combo 6 -> 3 layers up (thresholds 2/4/6/9/13): ${fmt(s)}`);
  const t1 = await page.evaluate(() => { match.sides[0].combo = match.sides[0].layerMeter = 0; syncLayers(); return audio.ctx.currentTime; });
  s = await sampleAt(t1 + 0.5);
  assert.ok(s.g.every((v) => v < 0.01), `combo 0 -> all silent: ${fmt(s)}`);

  // --- layer scheduled up then failure before the beat: no blip ---
  const peak = await page.evaluate(() => __earlyInBeat(async () => {
    match.sides[0].combo = match.sides[0].layerMeter = 22; syncLayers();      // 5 layers pending for next beat
    __J.miss('A');                       // fail before the beat arrives (same task)
    const end = audio.ctx.currentTime + STEP * 4 * 2;
    let max = 0;
    while (audio.ctx.currentTime < end) {
      max = Math.max(max, audio.layerGains[4].gain.value); // W6e2：失誤只退 1 層 → 只有最上層（sparkle）的待升取消
      await new Promise((r) => setTimeout(r, 10));
    }
    return max;
  }));
  assert.ok(peak < 0.01, `pending top-layer up cancelled by failure must stay silent, peak=${peak}`);

  // --- robustness: ctx null / suspended / not playing must not throw ---
  const robust = await page.evaluate(async () => {
    const out = [];
    const tryIt = (name) => { try { syncLayers(); out.push(name + ':ok'); } catch (e) { out.push(name + ':' + e.message); } };
    state.playing = false; match.sides[0].combo = match.sides[0].layerMeter = 20; tryIt('notPlaying');
    state.playing = true;
    await audio.ctx.suspend(); match.sides[0].combo = match.sides[0].layerMeter = 30; tryIt('suspended');
    await audio.ctx.resume();
    const saved = audio.ctx; audio.ctx = null; match.sides[0].combo = match.sides[0].layerMeter = 8; tryIt('nullCtx');
    try { __J.hit('A', 'good'); __J.miss('A'); __J.wrong('A'); out.push('events:ok'); } catch (e) { out.push('events:' + e.message); }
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
    match.sides[0].combo = match.sides[0].layerMeter = 0; syncLayers();
    const t = audio.ctx.currentTime + 0.05;
    const wasRunning = state.running; state.running = false;
    const Q = match.queue(), savedEvents = Q.splice(0);
    for (let s = 0; s < 16; s++) scheduleStep(16 * 4 + s, t + s * STEP);
    Q.length = 0; Q.push(...savedEvents); state.running = wasRunning;
    tone = origTone;
    return counts;
  });
  assert.ok(voices.every((c) => c > 0), `each layer gets voices every bar regardless of gain: ${voices}`);

  // --- anti-goal: combo / layers never change drop density or the deal pattern ---
  const density = await page.evaluate(() => {
    const wasRunning = state.running; state.running = false;
    const Q = match.queue(), savedEvents = Q.splice(0);
    match.filter(null); // 這裡要看 deal 落點
    const steps = Math.round(10 / STEP); // 10 s of song time
    const from = 16 * 2;
    const windowDeals = (combo) => {
      Q.length = 0;
      match.sides[0].combo = match.sides[0].layerMeter = combo; syncLayers();
      const t = audio.ctx.currentTime + 0.05;
      for (let k = 0; k < steps; k++) {
        if ((from + k) % 16 === 0) syncLayers();
        scheduleStep(from + k, t + k * STEP);
      }
      const deals = Q.filter((e) => e.type === 'deal').map((e) => Math.round((e.t - t) / STEP) + ':' + e.tr.id);
      return deals;
    };
    const high = windowDeals(40);
    const low = windowDeals(0);
    Q.length = 0; Q.push(...savedEvents); match.filter((e) => e.type !== 'deal'); state.running = wasRunning;
    return { high, low };
  });
  assert.ok(density.high.length > 0, 'window has deals');
  assert.equal(density.high.length, density.low.length, 'deal count independent of combo');
  assert.deepEqual(density.high, density.low, 'deal pattern independent of combo');

  // --- stop resets gains ---
  const up4 = await page.evaluate(() => {
    match.sides[0].combo = match.sides[0].layerMeter = 14; syncLayers();
    const now = audio.ctx.currentTime;
    return { now, nextBeat: BA.nextBeatTime(now, songStart, STEP * 4) };
  });
  s = await sampleAt(up4.nextBeat + cfg.upFade + 0.1);
  assert.ok(s.g[0] > 0.05, `layers up before stop: ${fmt(s)}`);
  const tS = await page.evaluate(() => { stopAll(); return audio.ctx.currentTime; });
  s = await sampleAt(tS + 0.05);
  assert.ok(s.g.every((v) => v < 0.01), `stopAll resets layer gains: ${fmt(s)}`);

  assert.equal(g.errors.length, 0, 'page errors:\n' + g.errors.join('\n'));
  console.log(`PASS layers deals/10s=${density.high.length}`);
} finally {
  await g.close();
}
