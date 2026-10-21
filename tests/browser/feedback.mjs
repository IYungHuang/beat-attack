import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE } from './helpers.mjs';

const IDS = ['perfect', 'good', 'late', 'miss', 'wrong', 'trap', 'comboUp', 'comboDown', 'layerUp', 'layerDown',
  'harmony', 'castHit', 'castReceived', 'castBlocked'];

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const page = g.page;
  try {
    await page.evaluate(() => {
      startSong(BA.charts.practice, { kind: 'practice', loadout: [] });
      deal = () => {}; // no live gameplay events: only what the test fires
    });
    await page.waitForFunction(() => audio.ctx && audio.ctx.currentTime > songStart + 0.2, null, { timeout: 10000 });
    // --- perfect: pop + ring on the card frame
    const r1 = await page.evaluate(() => {
      const t = tracks[0];
      fireFeedback('perfect', t, { text: 'PERFECT +150' });
      return {
        pop: !!document.querySelector('.pop.perfect'),
        text: document.querySelector('.pop.perfect')?.textContent,
        ring: !!t.pileEl.querySelector('.ring-gold'),
        pe: getComputedStyle(document.querySelector('.pop.perfect')).pointerEvents,
      };
    });
    assert.equal(r1.pop, true, `${name}: .pop.perfect missing`);
    assert.equal(r1.text, 'PERFECT +150');
    assert.equal(r1.ring, true, 'ring-gold on card frame');
    assert.equal(r1.pe, 'none');

    // --- every event id: no throw with ctx=null, playing=false, and no track
    const errs = await page.evaluate((ids) => {
      const out = [];
      const saveCtx = audio.ctx, savePlaying = state.playing;
      for (const mode of ['ctxNull', 'notPlaying', 'noTrack', 'noArgs']) {
        audio.ctx = mode === 'ctxNull' ? null : saveCtx;
        state.playing = mode === 'notPlaying' ? false : savePlaying;
        for (const id of ids) {
          try {
            if (mode === 'noTrack') fireFeedback(id, undefined);
            else if (mode === 'noArgs') fireFeedback(id);
            else fireFeedback(id, tracks[1]);
          } catch (e) { out.push(`${mode}/${id}: ${e.message}`); }
        }
      }
      audio.ctx = saveCtx; state.playing = savePlaying;
      return out;
    }, IDS);
    assert.deepEqual(errs, [], `${name}: fireFeedback threw`);

    // --- castHit -> #match.sides[1].hurt ; the cast functions route through fireFeedback
    const hurt = await page.evaluate(() => {
      const rv = document.querySelector('#rival');
      rv.classList.remove('hurt');
      fireFeedback('castHit');
      const a = rv.classList.contains('hurt');
      rv.classList.remove('hurt');
      match.cast(0, 1, 'FOG', MATCH_ENV.now());
      return { direct: a, viaCast: rv.classList.contains('hurt'), pe: getComputedStyle(rv).pointerEvents };
    });
    assert.equal(hurt.direct, true, `${name}: #match.sides[1].hurt after castHit`);
    assert.equal(hurt.viaCast, true, `${name}: castOnRival should fire castHit`);
    assert.equal(hurt.pe, 'none');

    // --- shake: only wrong; REDUCED disables it
    const shake = await page.evaluate(() => {
      const vp = document.querySelector('#viewport');
      const out = {};
      REDUCED = false; vp.classList.remove('shake');
      fireFeedback('wrong', tracks[0]); out.wrong = vp.classList.contains('shake');
      vp.classList.remove('shake');
      fireFeedback('perfect', tracks[0]); out.perfect = vp.classList.contains('shake');
      REDUCED = true; vp.classList.remove('shake');
      fireFeedback('wrong', tracks[0]); out.reduced = vp.classList.contains('shake');
      const pop = [...document.querySelectorAll('.pop.wrong')].pop();
      out.stillPop = pop.classList.contains('still');
      out.hurtReduced = (() => { const rv = document.querySelector('#rival'); rv.classList.remove('hurt'); fireFeedback('castHit'); return rv.classList.contains('hurt') && rv.classList.contains('calm'); })();
      REDUCED = false;
      return out;
    });
    assert.equal(shake.wrong, true, `${name}: wrong shakes (not reduced)`);
    assert.equal(shake.perfect, false);
    assert.equal(shake.reduced, false, `${name}: REDUCED must not add shake`);
    assert.equal(shake.stillPop, true, `${name}: REDUCED pops use the static fade`);
    assert.equal(shake.hurtReduced, true, `${name}: REDUCED castHit = colour flash only (.hurt.calm)`);

    // --- 拍牌／落牌結果（W6d：經 __J 擺牌＋input）route through fireFeedback (pop classes)
    const routed = await page.evaluate(() => {
      document.querySelector('#pops').innerHTML = '';
      state.mode = 'match'; state.playing = true;
      const t = tracks[0];
      __J.hit(t.id, 'perfect'); const perfect = !!document.querySelector('.pop.perfect');
      __J.hit(t.id, 'good'); const good = !!document.querySelector('.pop.good');
      __J.wrong(t.id); const wrong = !!document.querySelector('.pop.wrong');
      match.sides[0].combo = match.sides[0].layerMeter = 3; __J.miss(t.id); const missPop = !!document.querySelector('.pop.miss');
      match.sides[0].combo = match.sides[0].layerMeter = 3; __J.late(t.id); const late = !!document.querySelector('.pop.late');
      __J.trap(t.id); const trap = !!document.querySelector('.pop.trap');
      return { perfect, good, wrong, miss: missPop, late, trap };
    });
    for (const [k, v] of Object.entries(routed)) assert.equal(v, true, `${name}: ${k} pop via game function`);

    // --- layer pips + layerUp/layerDown stingers
    const pips = await page.evaluate(async () => {
      const calls = [];
      const orig = sfx; sfx = (type) => { calls.push(type); };
      const out = {};
      match.sides[0].combo = match.sides[0].layerMeter = 0; syncLayers(); calls.length = 0;
      syncLayers(); out.zeroDown = calls.includes('layerDown'); // nothing on -> nothing to emit
      out.count = document.querySelectorAll('#pips .pip').length;
      match.sides[0].combo = match.sides[0].layerMeter = 8; syncLayers();
      out.exp8 = BA.layerLevel(8, BA.CONFIG.layers.thresholds);
      out.on8 = document.querySelectorAll('#pips .pip.on').length;
      out.up = calls.includes('layerUp');
      calls.length = 0;
      match.sides[0].combo = match.sides[0].layerMeter = 0; syncLayers();
      out.on0 = document.querySelectorAll('#pips .pip.on').length;
      out.afterglow = document.querySelectorAll('#pips .pip.afterglow').length;
      out.down = calls.filter((c) => c === 'layerDown').length;
      out.pe = getComputedStyle(document.querySelector('#pips')).pointerEvents;
      sfx = orig;
      return out;
    });
    assert.equal(pips.zeroDown, false, `${name}: layerDown at 0 layers emits nothing`);
    assert.equal(pips.count, 5);
    assert.equal(pips.on8, pips.exp8);
    assert.ok(pips.exp8 > 0);
    assert.equal(pips.up, true);
    assert.equal(pips.on0, 0);
    assert.ok(pips.afterglow >= 1, `${name}: pips leave an afterglow on layerDown`);
    assert.equal(pips.down, 1, `${name}: exactly one layerDown stinger per failure`);

    // --- a missed target at combo 0 still gives the miss feedback (pop + ring), but no comboDown
    const m0 = await page.evaluate(() => {
      const t = tracks.find((x) => match.world.tracks[x.id].active) || tracks[0];
      document.querySelectorAll('.pop').forEach((e) => e.remove());
      t.ringEl && (t.ringEl.className = 'ring');
      const calls = [];
      const orig = fireFeedback;
      fireFeedback = (id, ...rest) => { calls.push(id); return orig(id, ...rest); };
      match.sides[0].combo = match.sides[0].layerMeter = 0;
      __J.miss(t.id);
      const noCombo = { calls: calls.slice(), pop: !!document.querySelector('.pop.miss'), ring: !!t.pileEl.querySelector('.ring.go') };
      calls.length = 0;
      match.sides[0].combo = 5; match.sides[0].layerMeter = 0; // 層數 0：只驗 miss＋comboDown
      __J.miss(t.id);
      const withCombo = { calls: calls.slice() };
      fireFeedback = orig;
      return { noCombo, withCombo };
    });
    assert.deepEqual(m0.noCombo.calls, ['miss'], `${name}: combo 0 miss fires miss only`);
    assert.equal(m0.noCombo.pop, true, `${name}: .pop.miss at combo 0`);
    assert.equal(m0.noCombo.ring, true, `${name}: miss ring at combo 0`);
    assert.deepEqual(m0.withCombo.calls, ['miss', 'comboDown'], `${name}: combo>0 miss fires miss + comboDown`);

    assert.equal(g.errors.length, 0, `${name}: page errors:\n${g.errors.join('\n')}`);
    console.log(`PASS feedback ${name} ${viewport.width}x${viewport.height}`);
  } finally {
    await g.close();
  }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
