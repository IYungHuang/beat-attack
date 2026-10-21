import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
try {
  await g.page.evaluate(() => {
    startSong(BA.charts.practice, { kind: 'practice', loadout: [] });
    // helper: put a fresh target card (twin of prev) on the first active track with t0 = now - ageSec
    window.__mk = (ageSec, withT0 = true) => {
      const t = tracks.find((x) => x.active);
      const prev = { num: 1, color: COLORS[0], sym: SYMS[0], trap: false, fx: null, slapped: true };
      const top = { num: 1, color: COLORS[0], sym: SYMS[0], trap: false, fx: null, slapped: false };
      if (withT0) top.t0 = audio.ctx.currentTime - ageSec;
      t.prev = prev; t.top = top;
      renderDeal(t);
      match.world.law = null;
      return t;
    };
  });
  // wait for the first section to activate tracks (songStart = now + 0.35 s; fixed 400 ms raced the audio clock)
  await g.page.waitForFunction(() => tracks.some((x) => x.active), null, { timeout: 5000 });

  const r = await g.page.evaluate(() => {
    const out = {};
    // perfect
    state.score = 0; state.combo = 3; state.perfects = 0; state.goods = 0; state.lates = 0; state.misses = 0;
    let t = __mk(0.2); slap(t);
    out.perfect = { perfects: state.perfects, goods: state.goods, score: state.score, combo: state.combo };
    // double slap scores once
    slap(t); slap(t);
    out.double = { perfects: state.perfects, score: state.score };
    // good
    state.score = 0; state.combo = 3;
    t = __mk((BA.CONFIG.judge.perfectMs + BA.CONFIG.judge.goodMs) / 2000); slap(t); // midway between Perfect and Good limits
    out.good = { perfects: state.perfects, goods: state.goods, score: state.score, combo: state.combo };
    // late
    state.score = 0; state.combo = 5; const m0 = state.misses;
    t = __mk(BA.CONFIG.judge.goodMs / 1000 + 0.3); slap(t); // clearly past the Good window
    out.late = { lates: state.lates, missesDelta: state.misses - m0, combo: state.combo, score: state.score, slapped: t.top.slapped };
    const m1 = state.misses; deal(t);
    out.lateDeal = { missesDelta: state.misses - m1 };
    // tutorial mode, no t0
    const savedMode = state.mode;
    state.mode = 'tut'; state.combo = 0;
    const gd0 = state.goods;
    t = __mk(0, false);
    slap(t);
    out.tut = { goodsDelta: state.goods - gd0, score: state.score, hits: state.hits, scoreFinite: Number.isFinite(state.score), combo: state.combo };
    state.mode = savedMode;
    return out;
  });

  const pts = (combo, mult) => Math.round((100 + Math.min(combo, 25) * 10) * mult);
  assert.equal(r.perfect.perfects, 1);
  assert.equal(r.perfect.goods, 0);
  assert.equal(r.perfect.combo, 4);
  assert.equal(r.perfect.score, pts(4, 1.5));
  assert.equal(r.double.perfects, 1, 'double slap must count once');
  assert.equal(r.double.score, pts(4, 1.5), 'double slap must score once');
  assert.equal(r.good.perfects, 1);
  assert.equal(r.good.goods, 1);
  assert.equal(r.good.score, pts(4, 1.0));
  assert.equal(r.late.lates, 1);
  assert.equal(r.late.missesDelta, 1);
  assert.equal(r.late.combo, 0);
  assert.equal(r.late.score, 0);
  assert.equal(r.late.slapped, true);
  assert.equal(r.lateDeal.missesDelta, 0, 'deal() must not double count late miss');
  assert.equal(r.tut.scoreFinite, true);
  assert.equal(r.tut.hits > 0, true);
  assert.equal(r.tut.goodsDelta, 1, 'tutorial card judged good');
  assert.equal(r.tut.combo, 1);

  // tutorial step condition: tutEvent receives res 'hit'
  const tutRes = await g.page.evaluate(() => {
    const seen = [];
    const orig = tutEvent;
    tutEvent = (e) => { seen.push(e); };
    const t = __mk(0, false);
    state.mode = 'tut';
    slap(t);
    tutEvent = orig;
    return seen.map((e) => e.res);
  });
  assert.deepEqual(tutRes, ['hit']);

  // dealt cards get t0 from audio clock
  const dealt = await g.page.evaluate(() => {
    const t = tracks.find((x) => x.active);
    state.mode = 'song';
    deal(t);
    return typeof t.top.t0 === 'number' && Number.isFinite(t.top.t0);
  });
  assert.equal(dealt, true, 'deal() sets c.t0');
  // CONFIG.goal / CONFIG.dupCoins are the single source for the match goals and dup-card coins
  const cfg = await g.page.evaluate(() => {
    BA.CONFIG.goal.score = 100; BA.CONFIG.goal.harmonies = 1; BA.CONFIG.dupCoins.C = 7;
    const labels = goalLabels();
    renderGoalList();
    const menuGoals = document.querySelector('#goalList').textContent;
    startSong(BA.charts.practice, { kind: 'match', loadout: [], rival: true });
    state.running = false; state.playing = false;
    state.score = 150; state.harmonies = 0;
    finish();
    const r1 = [...document.querySelectorAll('#rGoals li')].map((l) => [l.textContent, l.classList.contains('ok')]);
    state.score = 50; state.harmonies = 1;
    finish();
    const r2 = [...document.querySelectorAll('#rGoals li')].map((l) => [l.textContent, l.classList.contains('ok')]);
    const id = Object.keys(ABIL).find((k) => ABIL[k].rar === 'C');
    profile.owned[id] = 1; const c0 = profile.coins; const gr = grant(id);
    return { labels, menuGoals, r1, r2, dup: gr, coinDelta: profile.coins - c0 };
  });
  assert.deepEqual(cfg.labels, ['分數達 100', '跨軌共鳴 1 次']);
  assert.ok(cfg.menuGoals.includes('分數達 100') && cfg.menuGoals.includes('跨軌共鳴 1 次'));
  assert.deepEqual(cfg.r1.slice(0, 2), [['分數達 100', true], ['跨軌共鳴 1 次', false]]);
  assert.deepEqual(cfg.r2.slice(0, 2), [['分數達 100', false], ['跨軌共鳴 1 次', true]]);
  assert.equal(cfg.dup.coins, 7); assert.equal(cfg.coinDelta, 7);
  assert.equal(g.errors.length, 0, 'page errors:\n' + g.errors.join('\n'));
  console.log('PASS judge');
} finally {
  await g.close();
}
