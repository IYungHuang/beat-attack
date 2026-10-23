// W9a：本地雙人（init.p2）黃金向量。重構引擎成 N 人之前先擷取，證明雙人局逐位元不變。
// 雙方各用確定性 bot（拍目標牌、共鳴、定期施法）打完整首；記錄整個事件流的雜湊、各類事件數、每 16 步的分數軌跡與最終狀態。
// 重擷（只在規則有意改動時）：UPDATE_GOLDEN=1 node --test tests/two-player-golden.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js'); require('../src/chart.js'); require('../src/deal.js'); require('../src/judge.js'); require('../src/layers.js');
require('../src/engine/schedule.js');
require('../src/engine/match.js');
const BA = require('../src/engine/novaAi.js');
for (const id of ['full', 'night']) require(`../charts/${id}.js`);

const FIXTURE = new URL('./fixtures/match-golden-2p.json', import.meta.url);
const SCENARIOS = [
  { id: 'full-mix', chart: 'full', seed: 4242, l1: ['OVERDRIVE', 'FOG', 'LOCK'], l2: ['TIMESTOP', 'MIRROR', 'FAKE'], every: 4 },
  { id: 'night-steal', chart: 'night', seed: 99, l1: ['STEAL', 'REVERSE', 'CLEANSE'], l2: ['SKIM', 'DECOY', 'FOG'], every: 3 },
  // STEAL 與 ABSORB 真的命中：P1 偷、P2 吸收；P2 反過來 STEAL、P1 ABSORB（上面兩個情境裡 STEAL 被誘餌擋掉、ABSORB 沒被打到）
  { id: 'full-steal-absorb', chart: 'full', seed: 31, l1: ['STEAL', 'ABSORB', 'MIRROR'], l2: ['ABSORB', 'STEAL', 'FOG'], every: 5 },
];
const RT = [0.45, 0.70, 1.10, 2.10]; // 反應時間（秒），同 match-golden 的 bot

// 事件序列化：牌物件只留面值；其餘照原樣（數字、字串、布林）
const norm = (key, v) => {
  if (key === 'base' || key === 'dealPlan' || key === 'sec') return undefined;
  if (v && typeof v === 'object' && !Array.isArray(v) && 'num' in v && 'color' in v && 'sym' in v) return [v.num, v.color, v.sym, v.trap, v.fx, v.joker];
  return v;
};

function play(sc) {
  const chart = BA.charts[sc.chart];
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const deck = BA.buildDeck({ seed: sc.seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: sc.seed });
  env.deck = () => deck;
  const m = BA.createMatch({ env, loadout: sc.l1, init: { world: { dealPlan: plan }, p2: { loadout: sc.l2 } } });
  const S = env.step(), sides = m.sides, total = env.totalSteps;
  const events = [], trace = [], counts = {};
  const keep = (ev) => ev.forEach((e) => { events.push(JSON.stringify(e, norm)); counts[e.type] = (counts[e.type] || 0) + 1; });
  const acts = [], seen = [{}, {}];
  const TICKS = 8;
  let last = 0;
  for (let step = 0; step < total + 16; step++) {
    if (step < total) BA.scheduleRules({ world: m.world, me: sides[0], secOfBar: env.secOfBar, step, t: step * S, novaOn: false, push: (e) => m.enqueue(e) });
    if (step % 16 === 0 && step < total) {
      const bar = step >> 4;
      acts.push({ at: step * S + 0.3, fn: (t) => { for (const i of [0, 1]) if (m.isLinked(t)) keep(m.input(i, { type: 'harmony' }, t)); } });
      if (bar > 0 && bar % sc.every === 0) {
        const k = (bar / sc.every - 1) % 3;
        acts.push({ at: step * S, fn: (t) => { sides[0].energy = 100; sides[1].energy = 100; keep(m.input(0, { type: 'ability', i: k }, t)); keep(m.input(1, { type: 'ability', i: (k + 1) % 3 }, t)); } });
      }
    }
    for (let k = 0; k < TICKS; k++) {
      const now = step * S + (k * S) / TICKS;
      keep(m.advance(now));
      for (const i of [0, 1]) for (const id of BA.MATCH_TRACK_IDS) {
        const c = sides[i].tops[id];
        if (!m.world.tracks[id].active || !c || seen[i][id] === c) continue;
        seen[i][id] = c;
        if (m.isTarget(id) && !c.trap) { const code = BA.MATCH_TRACK_IDS.indexOf(id); acts.push({ at: c.t0 + RT[(c.step * 7 + code + i * 3) % 4], fn: (t) => { if (sides[i].tops[id] === c) keep(m.input(i, { type: 'slap', track: id }, t)); } }); }
      }
      acts.sort((a, b) => a.at - b.at);
      while (acts.length && acts[0].at <= now) { const a = acts.shift(); a.fn(Math.max(a.at, last)); last = Math.max(a.at, last); }
    }
    if (step % 16 === 0) trace.push(sides.map((s) => [s.score, s.combo, s.energy, s.layerMeter]));
  }
  const fin = sides.map((s) => ({ score: s.score, combo: s.combo, maxCombo: s.maxCombo, energy: s.energy, hits: s.hits, misses: s.misses, layerMeter: s.layerMeter, harmonies: s.harmonies }));
  const sha = (x) => crypto.createHash('sha1').update(x).digest('hex');
  return { id: sc.id, seed: sc.seed, eventCount: events.length, eventHash: sha(events.join('\n')), counts, trace, final: fin, snapshotHash: sha(JSON.stringify(m.snapshot(), norm)) };
}

test('雙人局黃金向量：事件流、軌跡、最終狀態與擷取時逐位元相同', () => {
  const got = SCENARIOS.map(play);
  if (process.env.UPDATE_GOLDEN) { fs.writeFileSync(FIXTURE, JSON.stringify(got, null, 1) + '\n'); return; }
  const want = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  assert.deepEqual(got.map((g) => g.id), want.map((w) => w.id));
  got.forEach((g, i) => {
    assert.deepEqual(g.final, want[i].final, `${g.id}: final`);
    assert.deepEqual(g.counts, want[i].counts, `${g.id}: event counts`);
    assert.deepEqual(g.trace, want[i].trace, `${g.id}: trace`);
    assert.equal(g.eventCount, want[i].eventCount, `${g.id}: event count`);
    assert.equal(g.eventHash, want[i].eventHash, `${g.id}: event stream hash`);
    assert.equal(g.snapshotHash, want[i].snapshotHash, `${g.id}: snapshot hash`);
  });
});

test('雙人局黃金向量的 bot 確定性：同一情境跑兩次結果相同，且確實發生了施法與計分', () => {
  const a = play(SCENARIOS[0]), b = play(SCENARIOS[0]);
  assert.deepEqual(a, b);
  assert.ok(a.counts.cast > 0, 'casts happened');
  assert.ok(a.final[0].score > 0 && a.final[1].score > 0, 'both sides scored');
});
