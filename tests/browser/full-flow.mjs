// Full flow: tutorial 1 -> tutorial 2 -> build -> match vs NOVA normal -> results -> shop.
// Real flow end to end (no flags set programmatically). An in-page bot slaps targets and drives
// the scripted tutorial steps (it probes each step's pure `expect` fn to find the required input).
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE } from './helpers.mjs';

const BOT = () => {
  window.__bot = { acted: '', actedAt: 0, maxGain: 0, maxCombo: 0, samples: 0, ctxMin: Infinity, ctxMax: 0,
    frames: null, frameAvg: null, matchT0: null, pickClicks: 0, resumes: 0 };
  const B = window.__bot;
  const q = (s) => document.querySelector(s);
  const visible = (s) => { const e = q(s); return e && !e.hidden; };
  let rafOn = false;
  setInterval(() => {
    // pick modal (starter / goal / pack): take the first tile
    if (visible('#pickModal')) { const b = q('#pkTiles button'); if (b) { B.pickClicks++; b.click(); } return; }
    // headless Chromium can report document.hidden, which makes the game auto-pause (visibilitychange); resume and count it
    if (visible('#pause')) { B.resumes++; q('#btnResume').click(); return; }
    // live song bot (tutorial live practice and the match)
    if (state.mode === 'song' && state.running && state.playing) {
      for (const t of tracks) if (t.active && t.top && !t.top.slapped && isTarget(t)) slap(t);
      if (state.kind === 'match') {
        const now = audio.ctx.currentTime;
        B.samples++; B.ctxMin = Math.min(B.ctxMin, now); B.ctxMax = Math.max(B.ctxMax, now);
        for (const g of audio.layerGains) B.maxGain = Math.max(B.maxGain, g.gain.value);
        B.maxCombo = Math.max(B.maxCombo, state.combo);
        if (B.matchT0 == null) B.matchT0 = now;
        if (!rafOn && now - B.matchT0 > 5) {   // 10 s of rAF intervals, starting 5 s into the match
          rafOn = true; B.frames = [];
          let last = performance.now(), t0 = last;
          const loop = (ts) => { B.frames.push(ts - last); last = ts; if (ts - t0 < 10000) requestAnimationFrame(loop); else B.frameAvg = B.frames.slice(1).reduce((a, b) => a + b, 0) / (B.frames.length - 1); };
          requestAnimationFrame(loop);
        }
      }
      return;
    }
    // scripted tutorial steps
    if (state.mode === 'tut' && tut.active && !tut.busy) {
      const s = tut.steps[tut.i];
      if (s.wait) return;
      const key = tut.id + ':' + tut.i;
      if (B.acted === key && performance.now() - B.actedAt < 3000) return;
      if (s.expect) {
        for (const id of ['A', 'S', 'D']) {
          if (s.expect({ type: 'slap', id, res: 'hit' }) === true) { B.acted = key; B.actedAt = performance.now(); slap(trackById(id)); return; }
        }
        if (s.expect({ type: 'harmony', ok: true }) === true) { B.acted = key; B.actedAt = performance.now(); harmony(); return; }
        for (const id of ['FOG', 'FAKE', 'ABSORB']) {
          if (s.expect({ type: 'ability', id }) === true) { B.acted = key; B.actedAt = performance.now(); useAbility(state.loadout.indexOf(id)); return; }
        }
      } else if (!q('#cNext').hidden) { B.acted = key; B.actedAt = performance.now(); q('#cNext').click(); }
    }
  }, 30);
};

async function waitFor(page, fn, what, timeout = 180000) {
  try { await page.waitForFunction(fn, null, { timeout, polling: 200 }); }
  catch (e) { const st = await page.evaluate(() => ({ mode: state.mode, kind: state.kind, running: state.running, playing: state.playing, paused: !document.querySelector('#pause').hidden, hidden: document.hidden, ctx: audio.ctx && [audio.ctx.state, audio.ctx.currentTime], step: tut.i, tutId: tut.id, bot: window.__bot })); throw new Error(`timeout waiting for ${what}: ${JSON.stringify(st)}`); }
}
const resultsUp = (kind) => `(() => { const r = document.querySelector('#results'); return r && !r.hidden && state.kind === '${kind}'; })()`;

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const page = g.page;
  try {
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.evaluate(BOT);

    // ---- tutorial 1 (scripted steps + live practice) ----
    await page.click('#mTut1');
    await waitFor(page, resultsUp('tut1'), 'tutorial 1 results');
    assert.equal(await page.evaluate(() => profile.tut1), true, 'tut1 flag set by real flow');
    await page.click('#rCta .btn-main');                       // 前往教學 2
    // ---- tutorial 2 ----
    await waitFor(page, resultsUp('tut2'), 'tutorial 2 results');
    await page.click('#rCta .btn-main');                       // 領取目標獎勵 (bot picks the card)
    await waitFor(page, () => !document.querySelector('#shop').hidden, 'shop after goal pick', 15000);
    await page.click('#buyBasic');                              // 教學送 150 金幣
    await waitFor(page, () => profile.tut2 === true, 'tut2 flag after pack pick', 15000);
    assert.equal(await page.evaluate(() => profile.tut1 && profile.tut2), true);

    // ---- build ----
    await page.click('#sBack');
    await page.click('#mBuild');
    await page.waitForSelector('#ownedTiles .tile');
    await page.click('#ownedTiles .tile');
    assert.ok(await page.evaluate(() => profile.loadout.length >= 1), 'loadout chosen');
    assert.equal(await page.evaluate(() => profile.novaLevel), 'normal');

    // ---- match vs NOVA normal ----
    await page.click('#btnStart');
    const rs = await page.evaluate(() => ({ kind: state.kind, skill: rival.skill, exp: BA.novaProfile('normal').skill, on: rival.on }));
    assert.equal(rs.kind, 'match');
    assert.equal(rs.on, true);
    assert.equal(rs.skill, rs.exp, 'NOVA normal honoured');
    await waitFor(page, resultsUp('match'), 'match results', 240000);

    const out = await page.evaluate(() => ({
      p: state.perfects, g: state.goods, l: state.lates, bot: window.__bot,
      rP: document.querySelector('#rPerfect').textContent, rG: document.querySelector('#rGood').textContent, rL: document.querySelector('#rLate').textContent,
      maxCombo: state.maxCombo, score: state.score,
    }));
    assert.ok(out.p + out.g + out.l > 0, 'judged hits');
    assert.ok(out.bot.maxCombo >= 4, 'bot combo reached ' + out.bot.maxCombo);
    assert.ok(out.bot.maxGain > 0.05, 'a layer gain > 0.05 (max ' + out.bot.maxGain + ')');
    assert.ok(out.bot.ctxMax - out.bot.ctxMin > 60, 'audio clock advanced during match');
    for (const v of [out.rP, out.rG, out.rL]) assert.ok(v !== '' && /^\d+$/.test(v), 'result count shown: ' + v);
    assert.equal(+out.rP, out.p); assert.equal(+out.rG, out.g); assert.equal(+out.rL, out.l);
    assert.ok(out.bot.frameAvg != null, 'frame interval measured');

    // ---- results -> claim goals (pick modal handled by bot) -> menu -> shop ----
    const claim = await page.$('#rCta .btn-main');
    if (claim && /領取/.test(await claim.textContent())) {
      await claim.click();
      await waitFor(page, () => !document.querySelector('#results').hidden && document.querySelector('#pickModal').hidden, 'claim done', 15000);
    }
    await page.evaluate(() => toMenu());
    await page.click('#mShop');
    assert.equal(await page.evaluate(() => !document.querySelector('#shop').hidden), true, 'shop open');

    assert.deepEqual(g.errors, [], 'page errors');
    console.log(`ok full-flow ${name}: P/G/L=${out.p}/${out.g}/${out.l} maxCombo=${out.maxCombo} (bot ${out.bot.maxCombo}) maxLayerGain=${out.bot.maxGain.toFixed(3)} score=${out.score}`);
    console.log(`resumes after auto-pause: ${out.bot.resumes}`);
    console.log(`PERF ${name} ${viewport.width}x${viewport.height}: avg rAF interval ${out.bot.frameAvg.toFixed(2)} ms over ${out.bot.frames.length} frames (10 s)`);
  } finally { await g.close(); }
}

// sequential: the rAF measurement is meaningless if two browsers compete for CPU
await run('desktop', DESKTOP);
await run('mobile', MOBILE);
console.log('ok full-flow');
