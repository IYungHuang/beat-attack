// v0.7.1：實際排程（scheduleStep＋共鳴停牌＋休止／倍速／LINK 牌＋停牌後補發）下，每段最長空窗不超過
// maxEmptyMs（或譜面本身、靜態計畫也補不到的空檔），玩家與 NOVA 落點完全鏡像，且無例外（"TWIN" 回歸）。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
try {
  const res = await g.page.evaluate(() => {
    let rec = null, rrec = null;
    // W6d：玩家落牌直接呼叫 match.dealNow 並在此記錄（同舊 window.deal 包裝）
    const dealP = (tr, st) => { match.dealNow(0, tr.id, st, undefined, MATCH_ENV.now()); rec && rec.push(tr.id + ':' + st); };
    const out = [];
    for (const id of songList().map((c) => c.id)) for (const lvl of ['easy', 'normal', 'hard', 'hell']) {
      profile.loadout = ['FOG']; profile.novaLevel = lvl; startMatch(id); state.running = false;
      if (typeof stopTrackAudio === 'function') stopTrackAudio();
      newDealer(1234); match.sides[1].ai.skill = 0; match.sides[1].ai.castChance = 0;
      // 停牌補發在引擎內部呼叫 deal，改由 heldRelease 事件記錄
      match.on((e) => { if (e.type === 'heldRelease' && rec) rec.push(e.track + ':' + e.step); });
      // W6c：NOVA 落牌在引擎內部（novaAi.js），改由 aiDeal 事件記錄（Q-C11）
      match.on((e) => { if (e.type === 'aiDeal' && rrec) rrec.push(e.track + ':' + e.step); });
      let errs = 0; const t0 = audio.ctx.currentTime + 1000; let wasL = false; const dealt = []; const rd = []; rec = dealt; rrec = rd;
      for (let st = 0; st < TOTAL_STEPS; st++) {
        const L = isLinkedAt(st); if (L && !wasL) match.world.holdUntil = st + BA.CONFIG.linkHoldSteps; wasL = L;
        try { match.releaseHeld(st, MATCH_ENV.now()); } catch (e) { errs++; }
        match.queue().length = 0; scheduleStep(st, t0);
        for (const e of match.queue()) {
          const held = st < match.world.holdUntil;
          try {
            if (e.type === 'section') match.feed({ type: 'section', sec: e.sec }, MATCH_ENV.now());
            else if (e.type === 'deal') { if (!held) { dealP(e.tr, e.step); match.world.lastDealtStep = e.step; match.world.heldDeal = null; } else if (match.world.dealPlan) match.world.heldDeal = { tr: e.tr, step: e.step }; }
            else if (e.type === 'rdeal' && !held) match.dealNow(1, e.id, e.step, undefined, MATCH_ENV.now());
          } catch (err) { errs++; }
        }
      }
      match.queue().length = 0; match.sides[1].pending.length = 0;
      const plan = match.world.dealPlan, E = plan.maxEmptySteps;
      const win = (steps) => { const s = [...steps].sort((a, b) => a - b), r = []; let a = 0;
        for (const sec of song) { const b = a + sec.bars * 16;
          if (Object.values(sec.deal || {}).some((q) => q.some((x) => x.length))) {
            let prev = a, mx = 0; for (const t of s) { if (t < a) { prev = Math.max(prev, t); continue; } if (t >= b) break; mx = Math.max(mx, t - Math.max(prev, a)); prev = t; }
            r.push({ label: sec.label, mx: Math.max(mx, b - Math.max(prev, a)) }); }
          a = b; } return r; };
      const live = win(dealt.map((d) => +d.split(':')[1])), stat = win(plan.list.map((x) => x.step));
      out.push({ id, lvl, errs, n: dealt.length, mirror: JSON.stringify(dealt) === JSON.stringify(rd), E, stepSec: STEP,
        bad: live.map((w, i) => ({ ...w, lim: Math.max(E, stat[i].mx) })).filter((w) => w.mx > w.lim), live });
    }
    return out;
  });
  assert.ok(res.length >= 44, `songs×levels ${res.length}`);
  for (const r of res) {
    assert.equal(r.errs, 0, `${r.id} ${r.lvl}: ${r.errs} errors while dealing`);
    assert.ok(r.n > 50, `${r.id} ${r.lvl}: only ${r.n} cards`);
    assert.ok(r.mirror, `${r.id} ${r.lvl}: player/NOVA deals differ`);
    assert.deepEqual(r.bad, [], `${r.id} ${r.lvl}: ${r.bad.map((w) => `${w.label} ${(w.mx * r.stepSec).toFixed(2)}s`).join(', ')}`);
    if (r.id === 'abyssal' || r.id === 'neural') for (const i of [2, 4]) assert.ok(r.live[i].mx <= r.E, `${r.id} ${r.lvl} section ${i + 1}: ${(r.live[i].mx * r.stepSec).toFixed(2)}s`);
  }
  assert.deepEqual(g.errors, []);
  console.log(`gaps: OK (${res.length} song×level runs)`);
} finally { await g.close(); }
