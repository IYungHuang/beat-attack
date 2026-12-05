// W29 第四欄常駐牌：玩家帶常駐牌進第四欄時，NOVA 帶同一張的弱化版（side.ai.passive）。沒帶時計分與舊版逐位元相同。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js');
require('../src/chart.js');
require('../src/deal.js');
require('../src/judge.js');
require('../src/layers.js');
require('../src/progression.js');
require('../src/engine/match.js');
const BA = require('../src/engine/novaAi.js');
require('../charts/full.js');
const chart = BA.charts.full;

function mk(passive) {
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const deck = BA.buildDeck({ seed: 7, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 7 });
  env.deck = () => deck;
  const ai = { skill: 1, castChance: 1, delayMin: 0.1, delayMax: 0.1, harmChance: 1, ...(passive ? { passive: BA.novaPassive(passive) } : {}) };
  return BA.createMatch({ env, loadout: [], init: { ai, nova: { on: true } } });
}
const slap = (m, combo) => {
  const N = m.sides[1], c = { num: 1, color: 'r', sym: 'a', trap: false, fx: null, slapped: false };
  N.combo = combo; N.score = 0; N.energy = 40; N.tops.A = c;
  m.input(1, { type: 'slap', p: { t: 1.1, t0: 1, id: 'A', card: c, act: 'hit' } }, 1.1);
  return [N.score, N.energy];
};

test('W29: table only covers passive cards', () => {
  assert.equal(BA.novaPassive('FOG'), null);
  for (const id of BA.CONFIG.abilPassive) assert.equal(BA.novaPassive(id).id, id);
});
test('W29: NOVA without a passive scores as before', () => {
  assert.deepEqual(slap(mk(), 7), [180, 48]);
});
test('W29: FLOW is weaker for NOVA and starts at combo 8', () => {
  const P = BA.novaPassive('FLOW');
  assert.ok(P.score > 1 && P.score < 1.5, 'weaker than the player version');
  assert.deepEqual(slap(mk('FLOW'), 6), [170, 48], 'below the threshold nothing changes');
  assert.deepEqual(slap(mk('FLOW'), 7), [Math.round(180 * P.score), 40 + Math.round(8 * P.energy)]);
});
test('W29: HARMONYCALC raises only harmony score', () => {
  assert.deepEqual(slap(mk('HARMONYCALC'), 7), [180, 48], 'card score unchanged');
  const harm = (m) => {
    const N = m.sides[1];
    ['A', 'S', 'D'].forEach((id) => { m.world.tracks[id].active = true; N.tops[id] = { num: 1, color: 'r', sym: 'a', trap: false, fx: null, slapped: false }; });
    m.input(1, { type: 'harmony', p: { snap: ['A', 'S', 'D'].map((k) => N.tops[k]) } }, 1);
    return N.score;
  };
  assert.equal(harm(mk()), 510);
  assert.equal(harm(mk('HARMONYCALC')), Math.round(510 * BA.novaPassive('HARMONYCALC').harm));
});
test('W29: GLITCHSIGHT lowers the trap chance', () => {
  assert.ok(BA.novaPassive('GLITCHSIGHT').trap < 0.18);
});
