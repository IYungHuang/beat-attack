// Full flow: tutorial 1 -> tutorial 2 -> build -> song select -> match (night, full run) ->
// results -> shop; then full and overclock each start from the picker and run ~20 s.
// Real flow end to end (no flags set programmatically). An in-page bot slaps targets and drives
// the scripted tutorial steps (it probes each step's pure `expect` fn to find the required input).
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE, clickHomeCard } from './helpers.mjs';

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
      for (const t of tracks) if (match.world.tracks[t.id].active && match.sides[0].tops[t.id] && !match.sides[0].tops[t.id].slapped && match.cardIsTarget(SD(t).tops[t.id], SD(t).prevs[t.id])) slap(t);
      if (state.kind === 'match') {
        const now = audio.ctx.currentTime;
        B.samples++; B.ctxMin = Math.min(B.ctxMin, now); B.ctxMax = Math.max(B.ctxMax, now);
        for (const g of audio.layerGains) B.maxGain = Math.max(B.maxGain, g.gain.value);
        B.maxCombo = Math.max(B.maxCombo, match.sides[0].combo);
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
        // W24：節奏模式的教學步——踩拍步在拍擊點拍；長按步在拍擊點拍、到放開點放開
        for (const id of ['A', 'S', 'D']) {
          const beat = s.expect({ type: 'rhythm', kind: 'onbeat', id }) === true || s.expect({ type: 'rhythm', kind: 'fever', id }) === true, hold = s.expect({ type: 'rhythm', kind: 'hold', id }) === true;
          if (!beat && !hold) continue;
          const c = match.sides[0].tops[id]; if (!c || !Number.isFinite(c.t0)) return;
          B.acted = key; B.actedAt = performance.now();
          const B4 = 4 * STEP, at = c.t0 + B4, t = trackById(id);
          const iv = setInterval(() => { if (inputNow() >= at) { clearInterval(iv); slap(t); if (hold) { const iv2 = setInterval(() => { if (inputNow() >= at + 2 * B4) { clearInterval(iv2); releaseSide(0, t); } }, 4); } } }, 4);
          return;
        }
        if (s.expect({ type: 'flick', side: 0 }) === true) { // W24 甩牌步：拍中甩牌，扇形出現後按推薦方向
          const id = ['A', 'S', 'D'].find((k) => match.sides[0].tops[k] && match.sides[0].tops[k].flick != null);
          if (!id) return;
          B.acted = key; B.actedAt = performance.now();
          const t = trackById(id), dir = match.sides[0].tops[id].flick; slap(t);
          setTimeout(() => { const L = flickLanes(), keys = L.length >= 4 ? ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'] : ['ArrowLeft', 'ArrowUp', 'ArrowRight']; window.dispatchEvent(new KeyboardEvent('keydown', { key: keys[L.indexOf(dir)], bubbles: true })); }, 300);
          return;
        }
        for (const id of ['A', 'S', 'D']) {
          if (s.expect({ type: 'slap', id, res: 'hit' }) === true) { B.acted = key; B.actedAt = performance.now(); slap(trackById(id)); return; }
        }
        if (s.expect({ type: 'harmony', ok: true }) === true) { B.acted = key; B.actedAt = performance.now(); harmony(); return; }
        for (const id of ['FOG', 'FAKE', 'ABSORB']) {
          if (s.expect({ type: 'ability', id }) === true) { B.acted = key; B.actedAt = performance.now(); useAbility(match.sides[0].loadout.indexOf(id)); return; }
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

// Song select: open from the main menu, move with ← / → until the wanted card is selected, confirm.
// Returns the title shown on the build screen. The starting index is the last song picked (or the first).
const SONG_ORDER = ['full', 'night', 'overclock', 'redline', 'echo', 'goal', 'tempest', 'shells', 'equator', 'abyssal', 'neural', 'kiminokoe', 'haneul', 'yaiba', 'revenger', 'energetic'];
const SONG_TITLE = { full: '霓虹心跳', night: '夜行', overclock: '超頻', redline: '紅線脈衝', echo: '君の残響', goal: 'キミとゴールイン！', tempest: '暴風堡壘', shells: '貝殻ポケット', equator: '赤道脈動', abyssal: '深淵虛空', neural: '神經虛空' };
async function pickSong(page, id) {
  await page.click('#mMatch');
  await page.waitForSelector('#songSelect:not([hidden])');
  await page.waitForFunction((n) => document.querySelectorAll('#songSelect .song-card').length === n, SONG_ORDER.length);
  const selId = () => page.evaluate(() => document.querySelector('#songSelect .song-card[aria-selected="true"]').dataset.id);
  for (let i = 0; i < SONG_ORDER.length && (await selId()) !== id; i++) {
    const d = SONG_ORDER.indexOf(id) > SONG_ORDER.indexOf(await selId()) ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.press(d);
  }
  assert.equal(await selId(), id, 'song-select card selected: ' + id);
  await page.click('#ssConfirm');
  await page.waitForSelector('#build:not([hidden])');
  const title = await page.textContent('#buildSong');
  assert.ok(title.includes(SONG_TITLE[id]), 'build title shows ' + SONG_TITLE[id] + ': ' + title);
  return title;
}

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const page = g.page;
  try {
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.evaluate(BOT);

    // ---- tutorial 1 (scripted steps + live practice) ----
    await page.click('#mTrain');
    await page.click('#mTut1');
    await waitFor(page, resultsUp('tut1'), 'tutorial 1 results');
    assert.equal(await page.evaluate(() => profile.tut1), true, 'tut1 flag set by real flow');
    await page.click('#rCta .btn-main');                       // 前往教學 2
    // ---- tutorial 2 ----
    await waitFor(page, resultsUp('tut2'), 'tutorial 2 results');
    // W15（Q-T9＋Q-T10）：教學勝利不計勝場，流明要 2 場真正的 PvE 勝利 → 教學結束時絕不揭示。
    // 揭示視窗只在結算頁／主選單閒置時跳出；若玩家（bot）在 700ms 內就按了領取，揭示會延後到回主選單，絕不蓋住選卡或商店。
    const petGetUp = () => page.evaluate(() => !document.querySelector('#petGet').hidden && document.querySelector('#petGet').dataset.pet);
    let petSeen = 0;
    const dismissPetGet = async (where) => {
      assert.equal(await petGetUp(), 'LUME', `LUME reveal ${where}`);
      assert.ok(await page.evaluate(() => !!(profile.pets && profile.pets.LUME)), 'LUME owned when revealed');
      await page.click('#petGetLater');
      await page.waitForSelector('#petGet', { state: 'hidden' });
      petSeen++;
    };
    if (await petGetUp()) await dismissPetGet('on tut2 results');
    await page.click('#rCta .btn-main');                       // 領取目標獎勵 (bot picks the card)
    await waitFor(page, () => !document.querySelector('#shop').hidden, 'shop after goal pick', 15000);
    assert.equal(await petGetUp(), false, 'pet reveal never covers the shop');
    await page.click('#buyBasic');                              // 教學送 150 金幣
    await waitFor(page, () => profile.tut2 === true, 'tut2 flag after pack pick', 15000);
    assert.equal(await page.evaluate(() => profile.tut1 && profile.tut2), true);
    assert.equal(await petGetUp(), false, 'pet reveal never covers the pack pick');
    // W24：第一次完成教學 → 選難度（預設簡單，直接確定）→ 延遲校正（略過）→ 主選單
    await waitFor(page, () => !document.querySelector('#onboardModal').hidden, 'level pick after tutorial', 5000);
    assert.equal(await page.evaluate(() => document.querySelector('#obLevels [aria-pressed="true"]').dataset.level), 'easy', 'level pick defaults to easy');
    await page.click('#obNext');
    await page.click('#obCta .btn-ghost');
    await waitFor(page, () => document.querySelector('#onboardModal').hidden && !document.querySelector('#menu').hidden, 'menu after onboarding', 5000);

    // ---- build ----
    // W15 Q-T10：不論 bot 在教學贏或輸，勝場都還是 0、也不揭示流明
    const tutWins = await page.evaluate(() => profile.wins || 0);
    assert.equal(tutWins, 0, 'tutorial wins do not count (Q-T10)');
    await page.waitForTimeout(900);
    assert.equal(petSeen + (await petGetUp() ? 1 : 0), 0, 'no LUME reveal after the tutorial');
    console.log(`  tutorial wins=${tutWins}, LUME reveal not due`);
    await page.evaluate(() => setTheme('neon')); // 一般牌牆；地球任務單在 build-earth.mjs 測
    await clickHomeCard(page, '#mBuild');
    await page.waitForSelector('#ownedTiles .tile');
    await page.click('#ownedTiles .tile');
    assert.ok(await page.evaluate(() => profile.loadout.length >= 1), 'loadout chosen');
    assert.equal(await page.evaluate(() => profile.novaLevel), 'easy', 'new save defaults to easy (W15 Q-T6)');
    await page.evaluate(() => toMenu());

    // ---- song select -> build (night) -> match vs NOVA easy（新存檔預設） ----
    await page.click('#mMatch');
    await page.waitForSelector('#songSelect:not([hidden])');
    assert.equal(await page.locator('#songSelect .song-card').count(), SONG_ORDER.length, 'all song cards');
    const ssInfo = await page.evaluate(() => ({ sel: document.querySelector('#songSelect .song-card[aria-selected="true"]').dataset.id,
      ids: [...document.querySelectorAll('#songSelect .song-card')].map((c) => c.dataset.id),
      badges: [...document.querySelectorAll('#songSelect .sc-newbie')].map((b) => b.closest('.song-card').dataset.id), newbie: BA.songHints.newbie }));
    assert.equal(ssInfo.sel, ssInfo.newbie[0], 'first newbie recommendation selected by default (W15 Q-T5)');
    assert.deepEqual(ssInfo.badges.slice().sort(), ssInfo.newbie.slice().sort(), '新手推薦 badges on the recommended songs');
    { const d = ssInfo.ids.indexOf('night') - ssInfo.ids.indexOf(ssInfo.sel);   // 用方向鍵走到 night
      for (let i = 0; i < Math.abs(d); i++) await page.keyboard.press(d > 0 ? 'ArrowRight' : 'ArrowLeft'); }
    assert.equal(await page.evaluate(() => document.querySelector('#songSelect .song-card[aria-selected="true"]').dataset.id), 'night');
    await page.click('#ssConfirm');
    await page.waitForSelector('#build:not([hidden])');
    assert.ok((await page.textContent('#buildSong')).includes('夜行'), 'build title shows 夜行');
    await page.click('#btnStart');
    const rs = await page.evaluate(() => ({ kind: state.kind, skill: match.sides[1].ai.skill, exp: BA.novaProfile('easy').skill, on: match.sides[1].on, chartId: state.chartId }));
    assert.equal(rs.kind, 'match');
    assert.equal(rs.chartId, 'night', 'state.chartId is the selected song');
    assert.equal(rs.on, true);
    assert.equal(rs.skill, rs.exp, 'NOVA easy honoured');
    await waitFor(page, resultsUp('match'), 'match results', 240000);

    const out = await page.evaluate(() => ({
      p: match.sides[0].perfects, g: match.sides[0].goods, l: match.sides[0].lates, bot: window.__bot,
      rP: document.querySelector('#rPerfect').textContent, rG: document.querySelector('#rGood').textContent, rL: document.querySelector('#rLate').textContent,
      maxCombo: match.sides[0].maxCombo, score: match.sides[0].score, best: profile.bestScores && profile.bestScores.night,
    }));
    assert.ok(out.p + out.g + out.l > 0, 'judged hits');
    assert.ok(out.bot.maxCombo >= 4, 'bot combo reached ' + out.bot.maxCombo);
    assert.ok(out.bot.maxGain > 0.05, 'a layer gain > 0.05 (max ' + out.bot.maxGain + ')');
    assert.ok(out.bot.ctxMax - out.bot.ctxMin > 60, 'audio clock advanced during match');
    for (const v of [out.rP, out.rG, out.rL]) assert.ok(v !== '' && /^\d+$/.test(v), 'result count shown: ' + v);
    assert.equal(+out.rP, out.p); assert.equal(+out.rG, out.g); assert.equal(+out.rL, out.l);
    assert.ok(out.bot.frameAvg != null, 'frame interval measured');
    assert.equal(typeof out.best, 'number', 'profile.bestScores.night is a number');

    // ---- results -> claim goals (pick modal handled by bot) -> menu -> shop ----
    // 若教學沒拿到第二勝，這場勝利才會揭示流明：出現就關掉（且必須是在結算頁／主選單，不在選卡中）
    const lateReveal = async (where, ms = 100) => {
      await page.waitForTimeout(ms);                             // 結算後的揭示計時是 700ms
      if (!(await petGetUp())) return;
      assert.ok(await page.evaluate(() => document.querySelector('#pickModal').hidden && (!document.querySelector('#results').hidden || !document.querySelector('#menu').hidden)), `reveal only when idle (${where})`);
      await dismissPetGet(where);
    };
    const claim = await page.$('#rCta .btn-main');
    await lateReveal('match results', 900);
    if (claim && /領取/.test(await claim.textContent())) {
      await claim.click();
      await waitFor(page, () => !document.querySelector('#results').hidden && document.querySelector('#pickModal').hidden, 'claim done', 15000);
      await lateReveal('after claim');
    }
    await page.evaluate(() => toMenu());
    await lateReveal('menu after match');
    assert.equal(petSeen, (await page.evaluate(() => profile.wins || 0)) >= 2 ? 1 : 0, 'LUME revealed exactly once iff wins >= 2');
    await clickHomeCard(page, '#mShop');
    assert.equal(await page.evaluate(() => !document.querySelector('#shop').hidden), true, 'shop open');
    await page.click('#sBack');

    // ---- full and overclock: picker -> build -> start -> ~20 s of play, then stop ----
    for (const id of ['full', 'overclock']) {
      await pickSong(page, id);
      await page.click('#btnStart');
      await waitFor(page, () => state.kind === 'match' && state.running && state.playing, 'match running for ' + id, 15000);
      assert.equal(await page.evaluate(() => state.chartId), id, 'state.chartId equals the selection (' + id + ')');
      await page.waitForTimeout(20000);
      assert.equal(await page.evaluate(() => state.chartId), id);
      assert.deepEqual(g.errors, [], 'page errors during ' + id);
      await page.evaluate(() => toMenu());
    }

    assert.deepEqual(g.errors, [], 'page errors');
    console.log(`ok full-flow ${name}: P/G/L=${out.p}/${out.g}/${out.l} maxCombo=${out.maxCombo} (bot ${out.bot.maxCombo}) maxLayerGain=${out.bot.maxGain.toFixed(3)} score=${out.score} night-best=${out.best}`);
    console.log(`resumes after auto-pause: ${out.bot.resumes}`);
    console.log(`PERF ${name} ${viewport.width}x${viewport.height}: avg rAF interval ${out.bot.frameAvg.toFixed(2)} ms over ${out.bot.frames.length} frames (10 s)`);
  } finally { await g.close(); }
}

// sequential: the rAF measurement is meaningless if two browsers compete for CPU
await run('desktop', DESKTOP);
if (process.env.FULL_FLOW_MOBILE !== '0') await run('mobile', MOBILE);
console.log('ok full-flow');
