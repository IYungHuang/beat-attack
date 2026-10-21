// W6d：BA.createPlayerAi 透過 input(0, …) 出手；p=0 不出手，p=1 會拍目標。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/config.js');
['chart', 'deal', 'judge', 'layers', 'music'].forEach((m) => require(`../src/${m}.js`));
['match', 'schedule', 'novaAi', 'playerAi'].forEach((m) => require(`../src/engine/${m}.js`));
require('../charts/full.js');
function play(p) {
  const C = BA.charts.full, env = BA.matchEnvFromChart(C, { seed: 3, mode: 'song', kind: 'match' });
  const STEP = 60 / C.bpm / 4, plan = BA.planDeals(C, { holdSteps: BA.CONFIG.linkHoldSteps });
  const deck = BA.buildDeck({ seed: 3, chart: C, slots: plan.list, dropChance: BA.CONFIG.dropChance, ablPicker: (r) => (r(), 'FOG') });
  env.deck = () => deck;
  const m = BA.createMatch({ env, cfg: BA.CONFIG, loadout: [], fast: true, init: { nova: { on: false } } });
  let s = 1; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pl = BA.createPlayerAi(m, { p, rtMu: 0.4, rtSd: 0.05, stepSec: STEP }, R);
  for (let st = 0; st < env.totalSteps + 16; st++) {
    const t = st * STEP;
    if (st < env.totalSteps) BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step: st, t, novaOn: false, push: (e) => env.q.push(e) });
    m.advance(t); pl.run(t);
    for (;;) { const nt = pl.next(); if (!(nt < t + STEP)) break; m.advance(nt); pl.run(nt); }
  }
  return { S: m.sides[0], stats: pl.stats };
}
test('p=0：不出手、0 分', () => { const r = play(0); assert.equal(r.S.hits, 0); assert.ok(r.stats.targets > 0); });
test('p=1：拍中多數目標、得分', () => { const r = play(1); assert.ok(r.S.hits > r.stats.targets * 0.5, `${r.S.hits}/${r.stats.targets}`); assert.ok(r.S.score > 0); });
