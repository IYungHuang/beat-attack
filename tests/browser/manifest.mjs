import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launchGame, DESKTOP } from './helpers.mjs';

const chartsUrl = (f) => new URL('../../charts/' + f, import.meta.url);
const js = (route, body) => route.fulfill({ status: 200, contentType: 'text/javascript', body });
const manifestWith = (files) => (page) => page.route('**/charts/manifest.js', (r) => js(r, 'BA.manifest = ' + JSON.stringify(files) + ';'));
const bad = (file) => (page) => page.route('**/charts/' + file, (r) => js(r, fs.readFileSync(chartsUrl(file), 'utf8').replace(/"bpm": \d+/, '"bpm": 30')));
const pageErrors = (g) => g.errors.filter((e) => e.startsWith('pageerror'));
const ids = (page) => page.evaluate(() => songList().map((c) => c.id));

async function run(name, opts, fn) {
  const g = await launchGame(DESKTOP, opts);
  try { await fn(g); console.log('PASS ' + name); } finally { await g.close(); }
}

await run('default list', {}, async (g) => {
  assert.deepEqual(await ids(g.page), ['full', 'night', 'overclock', 'redline', 'echo', 'goal', 'tempest', 'shells', 'equator', 'abyssal', 'neural', 'kiminokoe', 'haneul', 'yaiba', 'revenger', 'energetic']);
  assert.deepEqual(g.errors, []);
  assert.deepEqual(await g.page.evaluate(() => [profile.bestScores, profile.lastSong, FULL_CHART.id]), [{}, null, 'full']);
});

await run('missing file in manifest', { beforeGoto: manifestWith(['full.js', 'ghost.js', 'night.js', 'overclock.js', 'practice.js']) }, async (g) => {
  assert.deepEqual(await ids(g.page), ['full', 'night', 'overclock']);
  assert.deepEqual(pageErrors(g), []);
  const other = g.errors.filter((e) => !(e.startsWith('console.error') && e.includes('Failed to load resource')));
  assert.deepEqual(other, []);
  assert.equal(g.errors.filter((e) => e.includes('Failed to load resource')).length, 1);
});

await run('invalid chart skipped + console.error', { beforeGoto: async (p) => { await bad('night.js')(p); } }, async (g) => {
  assert.deepEqual(await ids(g.page), ['full', 'overclock', 'redline', 'echo', 'goal', 'tempest', 'shells', 'equator', 'abyssal', 'neural', 'kiminokoe', 'haneul', 'yaiba', 'revenger', 'energetic']);
  assert.ok(g.errors.some((e) => e.startsWith('console.error') && e.includes('bpm')));
  assert.deepEqual(pageErrors(g), []);
});

await run('chart.id differs from file name logs error', { beforeGoto: async (p) => {
  await manifestWith(['full.js', 'mism.js', 'practice.js'])(p);
  await p.route('**/charts/mism.js', (r) => js(r, fs.readFileSync(chartsUrl('night.js'), 'utf8').replace('BA.charts["night"]', 'BA.charts["mism"]')));
} }, async (g) => {
  assert.deepEqual(await ids(g.page), ['full', 'night']); // behaviour unchanged: listed by chart.id
  const mism = g.errors.filter((e) => e.startsWith('console.error') && e.includes('mism.js') && e.includes('night'));
  assert.ok(mism.length >= 1, 'mismatch error names file and chart id: ' + g.errors.join(' / '));
  assert.deepEqual(g.errors.filter((e) => !mism.includes(e)), []);
});

await run('practice not listed', {}, async (g) => {
  assert.ok(await g.page.evaluate(() => !!chartById('practice')));
  assert.ok(!(await ids(g.page)).includes('practice'));
});

await run('chart without meta not listed', { beforeGoto: async (p) => {
  await manifestWith(['full.js', 'nometa.js', 'practice.js'])(p);
  await p.route('**/charts/nometa.js', (r) => js(r, fs.readFileSync(chartsUrl('practice.js'), 'utf8').replace('"id": "practice"', '"id": "nometa"').replace('BA.charts["practice"]', 'BA.charts["nometa"]')));
} }, async (g) => {
  assert.deepEqual(await ids(g.page), ['full']);
  assert.deepEqual(pageErrors(g), []);
});

await run('all songs invalid', { beforeGoto: async (p) => { for (const f of ['full.js', 'night.js', 'overclock.js', 'redline.js', 'echo.js', 'goal.js', 'tempest.js', 'shells.js', 'equator.js', 'abyssal.js', 'neural.js', 'kiminokoe.js', 'haneul.js', 'yaiba.js', 'revenger.js', 'energetic.js']) await bad(f)(p); } }, async (g) => {
  assert.deepEqual(await ids(g.page), []);
  const r = await g.page.evaluate(() => {
    profile.loadout = ['FOG']; startMatch(); renderMenu(); renderGoalList();
    return { running: state.running, dis: $('#mMatch').disabled, note: $('#chartNote').hidden };
  });
  assert.deepEqual(r, { running: false, dis: true, note: false });
  assert.deepEqual(pageErrors(g), []);
});

await run('old save compatible', { beforeGoto: (p) => p.addInitScript(() => {
  localStorage.setItem('beat-attack-proto-v03', JSON.stringify({ coins: 5, owned: {}, loadout: [], starter: false, tut1: true, tut2: true, cbSafe: false, novaLevel: 'normal' }));
}) }, async (g) => {
  assert.deepEqual(await g.page.evaluate(() => [profile.coins, profile.bestScores, profile.lastSong]), [5, {}, null]);
  assert.deepEqual(pageErrors(g), []);
});

await run('bogus lastSong falls back; lastSong used', {}, async (g) => {
  const r = await g.page.evaluate(() => {
    profile.loadout = ['FOG'];
    profile.lastSong = 'nope'; startMatch(); const a = state.chartId; state.running = false;
    profile.lastSong = 'night'; startMatch(); const b = state.chartId; state.running = false;
    startMatch('overclock'); const c = [state.chartId, profile.lastSong]; state.running = false;
    return { a, b, c };
  });
  // W15 Q-T5：沒有（有效的）lastSong 時退回新手推薦第一首（BA.songHints.newbie[0]），不是 manifest 第一首
  assert.deepEqual(r, { a: await g.page.evaluate(() => BA.songHints.newbie[0]), b: 'night', c: ['overclock', 'overclock'] });
  assert.deepEqual(pageErrors(g), []);
});

await run('recordBest + goalFor', {}, async (g) => {
  const r = await g.page.evaluate(() => {
    const out = {};
    out.first = recordBest('full', 100); out.lower = recordBest('full', 50); out.keep = profile.bestScores.full;
    out.equal = recordBest('full', 100); out.higher = recordBest('full', 101); out.now = profile.bestScores.full;
    out.saved = JSON.parse(localStorage.getItem('beat-attack-proto-v03')).bestScores.full;
    out.gFull = goalFor(chartById('full')); out.cfg = BA.CONFIG.goal;
    out.gNight = goalFor(chartById('night')); out.nightMeta = chartById('night').meta.goal;
    out.gOver = goalFor({ ...chartById('full'), meta: { ...chartById('full').meta, goal: { score: 1234, harmonies: 7 } } });
    return out;
  });
  assert.deepEqual([r.first, r.lower, r.keep, r.equal, r.higher, r.now, r.saved], [true, false, 100, false, true, 101, 101]);
  assert.deepEqual(r.gFull, r.cfg);
  assert.deepEqual(r.gNight, r.nightMeta);
  assert.deepEqual(r.gOver, { score: 1234, harmonies: 7 });
});

await run('bestByLevel: per-difficulty records, legacy bestScores fallback', {}, async (g) => {
  const r = await g.page.evaluate(() => {
    const out = {};
    out.e = recordBest('full', 100, 'easy'); out.n = recordBest('full', 50, 'normal');
    out.n2 = recordBest('full', 40, 'normal'); out.legacy = recordBest('full', 100, 'easy');
    out.byLevel = JSON.parse(JSON.stringify(profile.bestByLevel.full)); out.overall = profile.bestScores.full;
    out.bestEasy = bestOf('full', 'easy'); out.bestHard = bestOf('full', 'hard');
    profile.bestByLevel = {}; profile.bestScores = { night: 4820 };
    out.fallNormal = bestOf('night', 'normal'); out.fallHard = bestOf('night', 'hard');
    out.twoArg = recordBest('night', 5000);
    profile.bestScores = { night: 4820 }; profile.bestByLevel = {};
    out.migE = recordBest('night', 100, 'easy'); out.migN = bestOf('night', 'normal'); out.migLow = recordBest('night', 4000, 'normal');
    return out;
  });
  assert.deepEqual([r.e, r.n, r.n2, r.legacy], [true, true, false, false]);
  assert.deepEqual(r.byLevel, { easy: 100, normal: 50 });
  assert.equal(r.overall, 100);
  assert.deepEqual([r.bestEasy, r.bestHard], [100, undefined]);
  assert.deepEqual([r.fallNormal, r.fallHard, r.twoArg], [4820, undefined, true]);
  assert.deepEqual([r.migE, r.migN, r.migLow], [true, 4820, false]);
  assert.deepEqual(pageErrors(g), []);
});

await run('finish records best, even when losing; goal labels per song', {}, async (g) => {
  const r = await g.page.evaluate(() => {
    profile.loadout = ['FOG']; profile.novaLevel = 'hard';
    startMatch('night'); state.running = false;
    match.sides[0].score = 777; match.sides[1].score = 99999; // lose
    finish();
    const a = { best: profile.bestScores.night, rec: !$('#rRecord').hidden, verdict: $('#rVs .verdict').className, goal0: $('#rGoals li').textContent };
    startMatch('night'); state.running = false;
    match.sides[0].score = 500; match.sides[1].score = 0;
    finish();
    const b = { best: profile.bestScores.night, rec: !$('#rRecord').hidden };
    profile.lastSong = 'night'; renderGoalList();
    const list = [...document.querySelectorAll('#goalList li')].map((e) => e.textContent);
    return { a, b, list, ng: chartById('night').meta.goal.score.toLocaleString('en-US') };
  });
  assert.equal(r.a.best, 777); assert.ok(r.a.rec); assert.ok(r.a.verdict.includes('lose'));
  assert.ok(r.a.goal0.includes(r.ng));
  assert.equal(r.b.best, 777); assert.equal(r.b.rec, false);
  assert.ok(r.list[0].includes(r.ng));
  assert.deepEqual(pageErrors(g), []);
});
