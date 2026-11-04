import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launchGame, DESKTOP, MOBILE } from './helpers.mjs';

// Both built-in charts forced invalid (bpm 30): the game must not crash; menu shows a message
// and the start/tutorial/match buttons are disabled; startSong refuses a bad chart directly.
const bad = (file) => (page) => page.route('**/charts/' + file, (route) => route.fulfill({
  status: 200, contentType: 'text/javascript',
  body: fs.readFileSync(new URL('../../charts/' + file, import.meta.url), 'utf8').replace(/"bpm": \d+/, '"bpm": 30'),
}));
for (const vp of [DESKTOP, MOBILE]) {
  const g = await launchGame(vp, { beforeGoto: async (p) => { for (const f of ['full.js', 'night.js', 'overclock.js', 'redline.js', 'echo.js', 'goal.js', 'tempest.js', 'shells.js', 'equator.js', 'abyssal.js', 'neural.js', 'kiminokoe.js', 'haneul.js', 'yaiba.js', 'revenger.js', 'energetic.js', 'practice.js']) await bad(f)(p); } });
  const { page, errors } = g;
  try {
    await page.evaluate(() => { renderMenu(); toMenu(); });
    const r = await page.evaluate(() => ({
      chart: [FULL_CHART, PRACTICE_CHART, songList().length],
      noteHidden: $('#chartNote').hidden,
      dis: ['#mTut1', '#mTut2', '#mMatch'].map((q) => $(q).disabled),
      menuShown: getComputedStyle($('#menu')).display !== 'none',
    }));
    assert.deepEqual(r.chart, [null, null, 0]);
    assert.equal(r.noteHidden, false, 'message visible');
    assert.deepEqual(r.dis, [true, true, true]);
    assert.ok(r.menuShown, 'menu renders');
    // direct calls with no/invalid chart refuse without starting
    const s = await page.evaluate(() => {
      startSong(null, { kind: 'practice', loadout: [] });
      startTutorial(1);
      return { running: state.running, mode: state.mode };
    });
    assert.equal(s.running, false);
    const msgs = errors.filter((e) => e.startsWith('console.error'));
    assert.ok(msgs.some((m) => m.includes('bpm')), 'validation error logged');
    const unexpected = errors.filter((e) => e.startsWith('pageerror'));
    assert.deepEqual(unexpected, [], 'no page errors');
    console.log('PASS nochart', vp.width + 'x' + vp.height);
  } finally { await g.close(); }
}

// full invalid, practice + new songs valid: FULL_CHART is null, songs still playable, tutorials unaffected
{
  const g = await launchGame(DESKTOP, { beforeGoto: bad('full.js') });
  try {
    const r = await g.page.evaluate(() => ({ f: FULL_CHART, p: PRACTICE_CHART.id, songs: songList().map((c) => c.id), note: $('#chartNote').hidden }));
    assert.deepEqual(r, { f: null, p: 'practice', songs: ['night', 'overclock', 'redline', 'echo', 'goal', 'tempest', 'shells', 'equator', 'abyssal', 'neural', 'kiminokoe', 'haneul', 'yaiba', 'revenger', 'energetic'], note: true });
    // startSong refuses an invalid chart passed directly
    const ref = await g.page.evaluate(() => {
      const before = BPM;
      const c = { ...BA.charts.practice, bpm: 30 };
      startSong(c, { kind: 'practice', loadout: [] });
      return { running: state.running, same: BPM === before };
    });
    assert.deepEqual(ref, { running: false, same: true });
    assert.equal(g.errors.filter((e) => e.startsWith('pageerror')).length, 0);
    console.log('PASS fallback + startSong refuses bad chart');
  } finally { await g.close(); }
}
