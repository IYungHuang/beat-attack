// W6d：BA.scheduleRules（落點規則，遊戲與 sim 共用）
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
['config', 'chart', 'deal', 'judge', 'layers'].forEach((m) => require(`../src/${m}.js`));
require('../src/engine/match.js');
const BA = require('../src/engine/schedule.js');
require('../charts/full.js');
const chart = BA.charts.full;

function run(gapMs) {
  const env = BA.matchEnvFromChart(chart, { seed: 1 });
  const m = BA.createMatch({ env });
  if (gapMs) { m.world.dealPlan = BA.planDeals(chart, { gapMs, maxEmptyMs: 4000, holdSteps: 4 }); m.world.laneGapSteps = Math.ceil(gapMs / 1000 / env.step() - 1e-9); }
  const out = [];
  for (let st = 0; st < env.totalSteps; st++) BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step: st, t: st * env.step(), novaOn: true, push: (e) => out.push(e) });
  return { out, plan: m.world.dealPlan };
}

test('scheduleRules: event order per step is bar → section → beat → deal/rdeal pairs', () => {
  const { out } = run(0);
  assert.equal(out[0].type, 'bar'); assert.equal(out[1].type, 'section'); assert.equal(out[2].type, 'beat');
  for (let i = 0; i < out.length; i++) if (out[i].type === 'deal') { assert.equal(out[i + 1].type, 'rdeal'); assert.equal(out[i + 1].id, out[i].tr.id); }
});

test('scheduleRules: with a deal plan, chart deals are exactly the kept plan slots', () => {
  const { out, plan } = run(1250);
  const dealt = out.filter((e) => e.type === 'deal').map((e) => e.tr.id + ':' + e.step);
  assert.deepEqual(dealt, plan.list.map((c) => c.id + ':' + c.step).sort((a, b) => (+a.split(':')[1] - +b.split(':')[1]) || 'ASDF'.indexOf(a[0]) - 'ASDF'.indexOf(b[0])));
});
