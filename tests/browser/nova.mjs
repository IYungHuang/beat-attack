import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const page = g.page;
try {
  // ---- difficulty levels -> rival params ----
  const lv = await page.evaluate(() => {
    const out = {};
    profile.loadout = ['FOG'];
    for (const l of ['easy', 'normal', 'hard', 'hell', 'bogus', undefined]) {
      profile.novaLevel = l;
      startMatch();
      out[String(l)] = { skill: match.sides[1].ai.skill, castChance: match.sides[1].ai.castChance, on: match.sides[1].on };
      state.running = false;
    }
    return out;
  });
  const exp = await page.evaluate(() => ({ easy: BA.novaProfile('easy'), normal: BA.novaProfile('normal'), hard: BA.novaProfile('hard'), hell: BA.novaProfile('hell') }));
  for (const [k, e] of [['easy', 'easy'], ['normal', 'normal'], ['hard', 'hard'], ['hell', 'hell'], ['bogus', 'normal'], ['undefined', 'normal']]) {
    assert.equal(lv[k].skill, exp[e].skill, `${k} skill`);
    assert.equal(lv[k].castChance, exp[e].castChance, `${k} castChance`);
    assert.equal(lv[k].on, true);
  }
  assert.ok(exp.easy.skill < exp.normal.skill && exp.normal.skill < exp.hard.skill && exp.hard.skill < exp.hell.skill);

  // ---- pending-hit delay within [delayMin, delayMax] ----
  const dl = await page.evaluate(() => {
    const res = {};
    for (const l of ['easy', 'hell']) {
      profile.novaLevel = l; profile.loadout = ['FOG']; startMatch(); state.running = false;
      match.sides[1].ai.skill = 1; // always attempt
      const P = BA.novaProfile(l);
      let min = 9, max = 0, n = 0;
      for (let i = 0; i < 300; i++) {
        match.sides[1].pending.length = 0;
        const now = audio.ctx.currentTime;
        match.dealNow(1, 'A', i * 4, now, MATCH_ENV.now()); // 決策與延遲由 (seed, 軌, 步) 衍生：每次用不同的步取樣
        for (const p of match.sides[1].pending) if (p.act) { const d = p.t - now; if (p.id) { min = Math.min(min, d); max = Math.max(max, d); n++; } }
      }
      res[l] = { min, max, n, P };
    }
    return res;
  });
  for (const l of ['easy', 'hell']) {
    const r = dl[l];
    assert.ok(r.n > 20, l + ' samples');
    assert.ok(r.min >= r.P.delayMin - 0.05 && r.max <= r.P.delayMax + 0.05, `${l} delay in range ${r.min}..${r.max}`);
  }

  // ---- v0.6: NOVA behaviour comes from the seeded behave stream (same seed => same decisions); no Math.random in the deal path ----
  const beh = await page.evaluate(() => {
    const run = (seed) => {
      profile.novaLevel = 'normal'; profile.loadout = ['FOG']; startMatch(); state.running = false;
      newDealer(seed); match.sides[1].ai.skill = 0.75;
      const out = [];
      const real = Math.random;
      Math.random = () => { calls++; return real(); };
      try { for (let i = 0; i < 200; i++) {
        match.sides[1].pending.length = 0;
        match.dealNow(1, 'A', i * 4, undefined, MATCH_ENV.now());
        const c = match.sides[1].tops.A;
        out.push([c.num, c.sym, c.trap, ...match.sides[1].pending.map((p) => p.act + ':' + (p.t0 !== undefined ? (p.t - p.t0).toFixed(6) : ''))].join('|'));
      } } finally { Math.random = real; }
      match.sides[1].pending.length = 0;
      return out;
    };
    let calls = 0;
    const a = run(99), b = run(99), c = run(100);
    return { same: JSON.stringify(a) === JSON.stringify(b), diff: JSON.stringify(a) !== JSON.stringify(c), calls };
  });
  assert.equal(beh.same, true, 'same seed => identical NOVA cards and decisions');
  assert.equal(beh.diff, true, 'different seed => different NOVA run');
  assert.equal(beh.calls, 0, `rivalDeal path made ${beh.calls} Math.random calls`);

  // ---- NOVA late rule: reaction > judge.goodMs scores nothing and resets combo (same window as the player) ----
  const lt = await page.evaluate(() => {
    profile.novaLevel = 'normal'; profile.loadout = ['FOG']; startMatch(); state.running = false;
    const G = BA.CONFIG.judge.goodMs / 1000;
    const mk = (id) => { const c = { num: 1, color: COLORS[0], sym: SYMS[0], trap: false, fx: null, slapped: false }; match.sides[1].tops[id] = c; return c; };
    const now = audio.ctx.currentTime;
    const out = {};
    // late: scheduled reaction just past the Good window
    match.sides[1].pending.length = 0; match.sides[1].score = 0; match.sides[1].combo = 5; match.sides[1].hits = 0; match.sides[1].lates = 0;
    let c = mk('A');
    match.sides[1].pending.push({ t: now - 0.001, t0: now - 0.001 - (G + 0.05), id: 'A', card: c, act: 'hit' });
    match.aiTick(MATCH_ENV.now());
    out.late = { score: match.sides[1].score, combo: match.sides[1].combo, hits: match.sides[1].hits, lates: match.sides[1].lates, slapped: c.slapped };
    // in-window: same path still scores
    match.sides[1].pending.length = 0; match.sides[1].score = 0; match.sides[1].combo = 0;
    c = mk('A');
    match.sides[1].pending.push({ t: now - 0.001, t0: now - 0.001 - (G - 0.05), id: 'A', card: c, act: 'hit' });
    match.aiTick(MATCH_ENV.now());
    out.ok = { score: match.sides[1].score, combo: match.sides[1].combo, hits: match.sides[1].hits };
    return out;
  });
  assert.deepEqual(lt.late, { score: 0, combo: 0, hits: 0, lates: 1, slapped: true }, 'NOVA late slap: no score, combo reset');
  assert.equal(lt.ok.hits, 1, 'NOVA in-window slap scores');
  assert.equal(lt.ok.combo, 1);
  assert.equal(lt.ok.score, 110);

  // ---- old save without novaLevel loads as normal; selector persists ----
  await page.evaluate(() => localStorage.setItem(SAVE_KEY, JSON.stringify({ coins: 7, owned: {}, loadout: [], starter: false, tut1: true, tut2: false })));
  await page.reload();
  assert.equal(await page.evaluate(() => profile.novaLevel === 'normal' && profile.coins === 7), true, 'old save => normal');
  await page.click('#btnOpenSettings');
  assert.equal(await page.evaluate(() => document.querySelector('#mNova [data-level="normal"]').getAttribute('aria-pressed')), 'true');
  await page.click('#mNova [data-level="hell"]');
  assert.equal(await page.evaluate(() => profile.novaLevel + JSON.parse(localStorage.getItem(SAVE_KEY)).novaLevel), 'hellhell', 'click persists');
  await page.click('#stgClose');
  await page.reload();
  await page.click('#btnOpenSettings');
  assert.equal(await page.evaluate(() => document.querySelector('#mNova [data-level="hell"]').getAttribute('aria-pressed')), 'true', 'restored');
  await page.click('#stgClose');

  // ---- Settings UI: each difficulty click updates highlight + profile text + button labels, and the next match uses it ----
  for (const saved of ['easy', 'hard']) {
    // stale saved level: opening Settings must reflect it (not the HTML default)
    await page.evaluate((l) => { const p = JSON.parse(localStorage.getItem(SAVE_KEY)); p.novaLevel = l; localStorage.setItem(SAVE_KEY, JSON.stringify(p)); }, saved);
    await page.reload();
    await page.click('#btnOpenSettings');
    const open = await page.evaluate(() => ({ desc: $('#novaDescText').textContent,
      sel: [...document.querySelectorAll('#mNova [data-level]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.level) }));
    assert.deepEqual(open.sel, [saved], `open with saved ${saved}: highlight`);
    assert.equal(open.desc, await page.evaluate((l) => BA.levelCard(l).details, saved), `open with saved ${saved}: profile text（W24：收在「詳細」）`);
    for (const l of ['easy', 'normal', 'hard', 'hell']) {
      await page.click(`#mNova [data-level="${l}"]`);
      const ui = await page.evaluate((lvl) => {
        const P = BA.novaProfile(lvl);
        const btns = [...document.querySelectorAll('#mNova [data-level]')];
        const r = {
          desc: $('#novaDescText').textContent,
          sel: btns.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.level),
          bg: getComputedStyle(document.querySelector(`#mNova [data-level="${lvl}"]`)).backgroundColor,
          bgOff: btns.filter((b) => b.dataset.level !== lvl).map((b) => getComputedStyle(b).backgroundColor),
          labels: btns.map((b) => [b.dataset.level, b.querySelector('small').textContent]),
          saved: JSON.parse(localStorage.getItem(SAVE_KEY)).novaLevel, P,
        };
        // next match must use the selection
        profile.loadout = ['FOG']; closeSettings(); startMatch();
        r.used = { skill: match.sides[1].ai.skill, castChance: match.sides[1].ai.castChance, delayMin: match.sides[1].ai.delayMin, delayMax: match.sides[1].ai.delayMax, lvl: state.novaLevel };
        state.running = false; toMenu(); openSettings('difficulty');
        return r;
      }, l);
      assert.deepEqual(ui.sel, [l], `${l}: exactly one highlighted`);
      assert.ok(!ui.bgOff.includes(ui.bg), `${l}: highlighted button looks different (${ui.bg})`);
      const pct = (x) => Math.round(x * 100) + '%';
      const d = `${ui.P.delayMin.toFixed(2)}~${ui.P.delayMax.toFixed(2)}s`;
      assert.ok(ui.desc.includes(`命中率 ${pct(ui.P.skill)}`) && ui.desc.includes(`施法機率 ${pct(ui.P.castChance)}`) && ui.desc.includes(`反應延遲 ${d}`), `${l}: profile text ${ui.desc}`);
      assert.ok(ui.desc.startsWith({ easy: '簡單', normal: '普通', hard: '困難', hell: '地獄' }[l] + '難度'), `${l}: profile name ${ui.desc}`);
      for (const [k, txt] of ui.labels) assert.equal(txt, await page.evaluate((x) => BA.levelCard(x).fit, k), `${k} button label（W24：適合誰）`);
      assert.equal(ui.saved, l, `${l}: persisted`);
      assert.deepEqual(ui.used, { skill: ui.P.skill, castChance: ui.P.castChance, delayMin: ui.P.delayMin, delayMax: ui.P.delayMax, lvl: l }, `${l}: next match params`);
    }
    await page.click('#stgClose');
  }
  assert.equal(await page.evaluate(() => document.querySelector('#mNova [data-level="easy"] small').textContent), '第一次玩、還在熟悉規則');

  // ---- rdeal follows the player's per-lane step set ----
  const sched = await page.evaluate(() => {
    profile.loadout = ['FOG']; profile.novaLevel = 'normal'; startMatch();
    state.running = false;
    match.world.laneGapSteps = 0; // raw pattern behaviour; the v0.7 lane-gap cap is tested separately below
    // find a bar where lane A deals something
    let bar = -1, base = null;
    for (let b = 0; b < 46; b++) {
      const sec = secOfBar(b);
      if (!sec.tracks.includes('A') || !sec.deal.A) continue;
      const pat = sec.deal.A[(b - sec.start) % sec.deal.A.length];
      if (pat.length >= 1 && pat.length <= 2 && Math.max(...pat) + 4 < 16) { bar = b; base = pat; break; }
    }
    const run = (setup) => {
      for (const t of Object.values(match.world.tracks)) { t.restBar = -1; t.lastDealStep = -1; }
      for (const k in match.sides[0].doubleBar) match.sides[0].doubleBar[k] = -1;
      match.sides[0].stopUntil = 0; match.sides[0].overUntil = 0;
      setup(bar);
      match.queue().length = 0;
      const t0 = audio.ctx.currentTime;
      for (let s = 0; s < 16; s++) scheduleStep(bar * 16 + s, t0 + s * 0.01);
      const pick = (type) => match.queue().filter((e) => e.type === type && (e.id || e.tr.id) === 'A').map((e) => Math.round((e.t - t0) / 0.01));
      return { deal: pick('deal'), rdeal: pick('rdeal') };
    };
    const A = () => match.world.tracks.A;
    return {
      base, bar,
      plain: run(() => {}),
      stop: run((b) => { match.sides[0].stopUntil = b * 16 + 16; }),
      rest: run((b) => { A().restBar = b; }),
      dbl: run((b) => { match.sides[0].doubleBar.A = b; }),
      over: run((b) => { match.sides[0].overUntil = b * 16 + 16; }),
      overEarly: run((b) => { match.sides[0].overUntil = b * 16 + 1; }),
    };
  });
  const eq = (c, m) => assert.deepEqual(sched[c].rdeal, sched[c].deal, `${m}: rdeal steps == deal steps`);
  assert.deepEqual(sched.plain.deal, sched.base, 'plain deal = base pattern');
  eq('plain', 'plain');
  // W6e1：TIMESTOP 是個人凍結（引擎 consume 略過玩家落牌），排程照常；NOVA 照常收牌
  assert.deepEqual(sched.stop.deal, sched.base, 'stop: schedule unchanged (player skip happens in the engine)');
  eq('stop', 'stop');
  assert.deepEqual(sched.rest.deal, [], 'rest: no player deal');
  assert.deepEqual(sched.rest.rdeal, [], 'rest: NOVA none');
  assert.deepEqual(sched.dbl.deal, sched.base, 'W6e1: double adds no deals (scoring only)');
  eq('dbl', 'double');
  assert.deepEqual(sched.over.deal, sched.base, 'W6e1: overdrive adds no deals');
  eq('over', 'overdrive');
  eq('overEarly', 'overdrive partial');
  // ---- v0.7 same-lane min gap: per difficulty, applied at schedule time to both deal and rdeal (mirrored deck) ----
  const gapRes = await page.evaluate(() => {
    const out = {};
    for (const lvl of ['easy', 'hell']) {
      profile.loadout = ['FOG']; profile.novaLevel = lvl; startMatch('full'); state.running = false;
      const P = BA.novaProfile(lvl);
      const gs = match.world.laneGapSteps, want = Math.ceil(P.laneGapMs / 1000 / STEP - 1e-9);
      // v0.7.1：實際計畫另有空窗補牌（maxEmptyMs，可能短於 gap，見 tests/browser/gaps.mjs）；這裡只驗間隔規則本身
      const fullPlan = match.world.dealPlan;
      match.world.dealPlan = BA.planDeals(BA.charts.full, { gapMs: P.laneGapMs, holdSteps: BA.CONFIG.linkHoldSteps });
      const repaired = fullPlan.list.length - match.world.dealPlan.list.length;
      for (const t of Object.values(match.world.tracks)) { t.lastDealStep = -1; t.restBar = -1; }
      for (const k in match.sides[0].doubleBar) match.sides[0].doubleBar[k] = -1;
      match.queue().length = 0;
      const dblBar = 20; match.sides[0].doubleBar.A = dblBar; // one 倍速 bar on lane A
      const t0 = audio.ctx.currentTime + 1000;
      const raw = {}; let rawN = 0;
      for (let st = 0; st < TOTAL_STEPS; st++) scheduleStep(st, t0 + st * 0.0001);
      const deals = {}, rdeals = {};
      for (const e of match.queue()) {
        if (e.type === 'deal') (deals[e.tr.id] = deals[e.tr.id] || []).push(e.step);
        if (e.type === 'rdeal') (rdeals[e.id] = rdeals[e.id] || []).push(e.step);
      }
      match.queue().length = 0;
      let minGap = 1e9, minGapDbl = 1e9, n = 0;
      for (const id in deals) {
        const a = deals[id]; n += a.length;
        for (let i = 1; i < a.length; i++) {
          const g = a[i] - a[i - 1];
          if ((a[i] >> 4) === dblBar && id === 'A') minGapDbl = Math.min(minGapDbl, g); else minGap = Math.min(minGap, g);
        }
      }
      out[lvl] = { gs, want, minGap, minGapDbl, n, repaired, same: JSON.stringify(deals) === JSON.stringify(rdeals) };
    }
    return out;
  });
  for (const lvl of ['easy', 'hell']) {
    const r = gapRes[lvl];
    assert.equal(r.gs, r.want, `${lvl}: laneGapSteps from CONFIG`);
    assert.ok(r.minGap >= r.gs, `${lvl}: same-lane gap ${r.minGap} >= ${r.gs} steps`);
    assert.ok(r.minGapDbl >= Math.ceil(r.gs / 2), `${lvl}: 倍速 bar gap ${r.minGapDbl} >= half`);
    assert.ok(r.n > 60, `${lvl}: still deals cards (${r.n})`);
    assert.ok(r.repaired >= 0, `${lvl}: empty-window repair only adds cards (${r.repaired})`);
    assert.equal(r.same, true, `${lvl}: NOVA gets exactly the same deal steps`);
  }
  assert.ok(gapRes.easy.n <= gapRes.hell.n, 'easy deals no more cards than hell');

  // ---- reset progress re-syncs colour-blind + NOVA settings with the fresh profile
  const rs = await page.evaluate(() => {
    document.querySelector('#mColorblind').click();
    document.querySelector('#mNova [data-level="hard"]').click();
    const before = { cb: document.body.classList.contains('cb'), btn: document.querySelector('#mColorblind span').textContent, lvl: profile.novaLevel };
    document.querySelector('#mReset').click(); document.querySelector('#mReset').click();
    const sel = [...document.querySelectorAll('#mNova [data-level]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.level);
    profile.loadout = ['FOG']; startMatch(); const skill = match.sides[1].ai.skill; state.running = false;
    return { before, cb: document.body.classList.contains('cb'), btn: document.querySelector('#mColorblind span').textContent,
      pressed: document.querySelector('#mColorblind').getAttribute('aria-pressed'), sel, skill, lvl: profile.novaLevel };
  });
  assert.deepEqual(rs.before, { cb: true, btn: '開', lvl: 'hard' });
  assert.equal(rs.cb, false, 'body.cb removed on reset');
  assert.equal(rs.btn, '關'); assert.equal(rs.pressed, 'false');
  // W15 Q-T6：重置＝全新存檔 → 預設 easy
  assert.deepEqual(rs.sel, ['easy']);
  assert.equal(rs.skill, exp.easy.skill, 'next match uses easy skill (fresh save after reset)');

  assert.equal(g.errors.length, 0, g.errors.join('\n'));
  console.log('nova ok');
} finally { await g.close(); }
