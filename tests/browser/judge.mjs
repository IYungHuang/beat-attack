import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
try {
  await g.page.evaluate(() => {
    startSong(BA.charts.practice, { kind: 'practice', loadout: [] });
    // helper: put a fresh target card (twin of prev) on the first active track with t0 = now - ageSec
    window.__mk = (ageSec, withT0 = true) => {
      const t = tracks.find((x) => match.world.tracks[x.id].active);
      const prev = { num: 1, color: COLORS[0], sym: SYMS[0], trap: false, fx: null, slapped: true };
      const top = { num: 1, color: COLORS[0], sym: SYMS[0], trap: false, fx: null, slapped: false };
      if (withT0) top.t0 = audio.ctx.currentTime - ageSec;
      match.place(0, t.id, prev, top);
      renderDeal(t);
      match.world.law = null;
      return t;
    };
  });
  // wait for the first section to activate tracks (songStart = now + 0.35 s; fixed 400 ms raced the audio clock)
  await g.page.waitForFunction(() => tracks.some((x) => match.world.tracks[x.id].active), null, { timeout: 5000 });

  const r = await g.page.evaluate(() => {
    const out = {};
    // perfect
    match.sides[0].score = 0; match.sides[0].combo = 3; match.sides[0].perfects = 0; match.sides[0].goods = 0; match.sides[0].lates = 0; match.sides[0].misses = 0;
    let t = __mk(0.2); slap(t);
    out.perfect = { perfects: match.sides[0].perfects, goods: match.sides[0].goods, score: match.sides[0].score, combo: match.sides[0].combo };
    // double slap scores once
    slap(t); slap(t);
    out.double = { perfects: match.sides[0].perfects, score: match.sides[0].score };
    // good
    match.sides[0].score = 0; match.sides[0].combo = 3;
    t = __mk((BA.CONFIG.judge.perfectMs + BA.CONFIG.judge.goodMs) / 2000); slap(t); // midway between Perfect and Good limits
    out.good = { perfects: match.sides[0].perfects, goods: match.sides[0].goods, score: match.sides[0].score, combo: match.sides[0].combo };
    // late
    match.sides[0].score = 0; match.sides[0].combo = 5; const m0 = match.sides[0].misses;
    t = __mk(BA.CONFIG.judge.goodMs / 1000 + 0.3); slap(t); // clearly past the Good window
    out.late = { lates: match.sides[0].lates, missesDelta: match.sides[0].misses - m0, combo: match.sides[0].combo, score: match.sides[0].score, slapped: match.sides[0].tops[t.id].slapped };
    const m1 = match.sides[0].misses; match.dealNow(0, t.id, undefined, undefined, MATCH_ENV.now());
    out.lateDeal = { missesDelta: match.sides[0].misses - m1 };
    // tutorial mode, no t0
    const savedMode = state.mode;
    state.mode = 'tut'; match.sides[0].combo = 0;
    const gd0 = match.sides[0].goods;
    t = __mk(0, false);
    slap(t);
    out.tut = { goodsDelta: match.sides[0].goods - gd0, score: match.sides[0].score, hits: match.sides[0].hits, scoreFinite: Number.isFinite(match.sides[0].score), combo: match.sides[0].combo };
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
    const t = tracks.find((x) => match.world.tracks[x.id].active);
    state.mode = 'song';
    match.dealNow(0, t.id, undefined, undefined, MATCH_ENV.now());
    return typeof match.sides[0].tops[t.id].t0 === 'number' && Number.isFinite(match.sides[0].tops[t.id].t0);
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
    match.sides[0].score = 150; match.sides[0].harmonies = 0;
    finish();
    const r1 = [...document.querySelectorAll('#rGoals li')].map((l) => [l.textContent, l.classList.contains('ok')]);
    match.sides[0].score = 50; match.sides[0].harmonies = 1;
    finish();
    const r2 = [...document.querySelectorAll('#rGoals li')].map((l) => [l.textContent, l.classList.contains('ok')]);
    const id = Object.keys(ABIL).find((k) => ABIL[k].rar === 'C');
    profile.owned[id] = 1; const c0 = profile.coins; const gr = grant(id);
    const grantDelta = profile.coins - c0;
    // W10b：重複卡保留作升級材料；升級時超出後續所需的才按 dupCoins 分解
    profile.owned[id] = 5; profile.cardLevels[id] = 1; const c1 = profile.coins;
    const up = BA.upgradeCard(profile, id, null, 'C');
    return { labels, menuGoals, r1, r2, dup: gr, grantDelta, up, upDelta: profile.coins - c1, left: profile.owned[id] };
  });
  assert.deepEqual(cfg.labels, ['分數達 100', '跨軌共鳴 1 次']);
  assert.ok(cfg.menuGoals.includes('分數達 100') && cfg.menuGoals.includes('跨軌共鳴 1 次'));
  assert.deepEqual(cfg.r1.slice(0, 2), [['分數達 100', true], ['跨軌共鳴 1 次', false]]);
  assert.deepEqual(cfg.r2.slice(0, 2), [['分數達 100', false], ['跨軌共鳴 1 次', true]]);
  assert.equal(cfg.dup.coins, 0); assert.equal(cfg.dup.count, 2); assert.equal(cfg.grantDelta, 0);
  assert.equal(cfg.up.decomposed, 1); assert.equal(cfg.upDelta, 7); assert.equal(cfg.left, 3);
  assert.equal(g.errors.length, 0, 'page errors:\n' + g.errors.join('\n'));
  console.log('PASS judge');
} finally {
  await g.close();
}
