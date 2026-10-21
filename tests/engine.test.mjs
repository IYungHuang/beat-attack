// W6b 對局引擎（src/engine/match.js）Node smoke 測試：可在無 DOM 的環境載入、確定性、計分公式、事件順序。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js');
require('../src/chart.js');
require('../src/deal.js');
require('../src/judge.js');
require('../src/layers.js');
const BA = require('../src/engine/match.js');
require('../charts/full.js');
const chart = BA.charts.full;

// 最小版 scheduleStep：bar／section 事件＋計畫落點的 deal（與 index.html 的事件形狀相同，tr 只帶 id）。
function run(seed, { bars = 32, rt = 0.5, loadout = ['OVERDRIVE', 'FOG', 'ABSORB'] } = {}) {
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed });
  env.o = { deck: BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' }) };
  env.deck = () => env.o.deck;
  const m = BA.createMatch({ env, loadout });
  const all = [];
  m.on((e) => all.push(e));
  const STEP = env.step(), byStep = new Map();
  plan.list.forEach((c) => { if (!byStep.has(c.step)) byStep.set(c.step, []); byStep.get(c.step).push(c.id); });
  const acts = [];
  for (let step = 0; step < bars * 16; step++) {
    const t = step * STEP, bar = step >> 4;
    if ((step & 15) === 0) {
      m.enqueue({ t, type: 'bar', bar });
      const sec = env.secOfBar(bar);
      if (sec.start === bar) m.enqueue({ t, type: 'section', sec });
    }
    (byStep.get(step) || []).forEach((id) => m.enqueue({ t, type: 'deal', tr: { id }, step }));
    for (let k = 0; k < 4; k++) {
      const now = t + k * STEP / 4;
      env.t0 = 0;
      m.advance(now);
      for (const id of BA.MATCH_TRACK_IDS) {
        const c = m.sides[0].tops[id];
        if (c && !c.slapped && !c._q && m.isTarget(id)) { c._q = true; acts.push({ at: c.t0 + rt, id, c }); }
      }
      for (let i = acts.length - 1; i >= 0; i--) if (acts[i].at <= now) { const a = acts.splice(i, 1)[0]; if (m.sides[0].tops[a.id] === a.c) m.input(0, { type: 'slap', track: a.id }, now); }
    }
  }
  return { m, all };
}

test('W6b engine: loads without DOM and plays a match', () => {
  const { m, all } = run(4242);
  const s = m.sides[0];
  assert.ok(s.score > 0 && s.hits > 0, JSON.stringify({ score: s.score, hits: s.hits }));
  for (const ty of ['deal', 'feedback', 'score', 'section', 'layers', 'hud']) assert.ok(all.some((e) => e.type === ty), ty);
  assert.doesNotThrow(() => JSON.stringify(m.snapshot()));
});

test('W6b engine: deterministic per seed', () => {
  const a = run(4242).m.snapshot(), b = run(4242).m.snapshot(), c = run(4243).m.snapshot();
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.sides, c.sides);
});

test('W6b engine: judge grades and score formula (OVERDRIVE × FLOW)', () => {
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 1 });
  const m = BA.createMatch({ env, loadout: ['FLOW'] });
  m.world.tracks.A.active = true;
  const c = { num: 3, color: 'RED', sym: '●', trap: false, fx: null, slapped: false, t0: 0 };
  m.place(0, 'A', { num: 3, color: 'GOLD', sym: '▲' }, c);
  m.setup(0, { combo: 7 }); m.setup(0, { overUntil: 999 });
  const ev = m.input(0, { type: 'slap', track: 'A' }, 0.1);
  const pm = BA.CONFIG.judge.perfectMult;
  assert.equal(m.sides[0].score, Math.round((100 + 8 * 10) * (1.5 * 1.5) * pm));
  assert.deepEqual(ev.map((e) => e.type + (e.id ? ':' + e.id : '')),
    ['slapped', 'score', 'feedback:perfect', 'feedback:comboUp', 'hitFx', 'layers', 'hud', 'slapResult']);
  // 太晚 → late＝漏拍
  const c2 = { num: 3, color: 'RED', sym: '★', trap: false, fx: null, slapped: false, t0: 0 };
  m.place(0, 'A', c, c2);
  m.input(0, { type: 'slap', track: 'A' }, 100);
  assert.equal(m.sides[0].lates, 1);
  assert.equal(m.sides[0].combo, 0);
});

test('W6b engine: ABSORB blocks a mistake; LOCK blocks slaps', () => {
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 1 });
  const m = BA.createMatch({ env, loadout: [] });
  m.world.tracks.A.active = true;
  m.place(0, 'A', { num: 1, color: 'RED', sym: '●' }, { num: 5, color: 'GOLD', sym: '▲', slapped: false, t0: 0 });
  m.setup(0, { shield: true, energy: 40 });
  const ev = m.input(0, { type: 'slap', track: 'A' }, 0.1);
  assert.equal(m.sides[0].energy, 55);
  assert.ok(ev.some((e) => e.type === 'feedback' && e.id === 'castBlocked'));
  m.place(0, 'A', { num: 1, color: 'RED', sym: '●' }, { num: 1, color: 'GOLD', sym: '▲', slapped: false, t0: 0 });
  m.setup(0, { lock: { id: 'A', until: 9999 } });
  assert.deepEqual(m.input(0, { type: 'slap', track: 'A' }, 0.1).map((e) => e.type), ['locked']);
});

test('W6c 前置: discarded FORESIGHT card refunds its FAKE charge (no double decrement)', () => {
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const deck = BA.buildDeck({ seed: 5, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 5 });
  env.deck = () => deck;
  const m = BA.createMatch({ env, loadout: [] });
  m.world.tracks.A.active = true;
  const aSteps = plan.list.filter((c) => c.id === 'A' && c.step > 32).map((c) => c.step);
  const i1 = aSteps.findIndex((s, i) => i > 0 && deck.cardAt('A', s).fx !== 'ABL' && deck.cardAt('A', aSteps[i - 1]).fx !== 'ABL');
  const s1 = aSteps[i1], s0 = aSteps[i1 - 1];
  // 預知在 FAKE 生效時預取了 s1 的牌（扣 1 次偽訊號）
  m.setup(0, { fakeLeft: 1 });
  const pre = m.cardFor('you', 'A', null, s1);
  assert.equal(pre.overlay, 'FAKE');
  assert.equal(m.sides[0].fakeLeft, 0);
  m.sides[0].nexts.A = pre;
  // 預取牌的步與實際落下的牌不符（例如 TIMESTOP 略過後）：預取牌被丟棄，退回的偽訊號套在實際落下的牌上
  m.dealNow(0, 'A', s0, 0, 0);
  assert.equal(m.sides[0].tops.A.step, s0);
  assert.equal(m.sides[0].tops.A.overlay, 'FAKE');
  assert.equal(m.sides[0].fakeLeft, 0);
});

test('W6d: match.debug is gone; setup() only before the first advance()', () => {
  const m = BA.createMatch({ env: BA.matchEnvFromChart(chart, { seed: 1 }) });
  assert.equal(m.debug, undefined);
  m.setup(0, { energy: 70 });
  assert.equal(m.sides[0].energy, 70);
  m.advance(0);
  assert.throws(() => m.setup(0, { energy: 10 }));
});
