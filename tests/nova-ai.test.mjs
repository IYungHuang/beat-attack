// W6c：NOVA 是 sides[1]（src/engine/novaAi.js 控制器＋match.js 的 side.rules 結算）。Node smoke 測試。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js');
require('../src/chart.js');
require('../src/deal.js');
require('../src/judge.js');
require('../src/layers.js');
require('../src/engine/match.js');
const BA = require('../src/engine/novaAi.js');
require('../charts/full.js');
const chart = BA.charts.full;

function mk(seed = 7) {
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const deck = BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed });
  env.deck = () => deck;
  const m = BA.createMatch({ env, loadout: [], init: { ai: { skill: 1, castChance: 1, delayMin: 0.1, delayMax: 0.1, harmChance: 1 }, nova: { on: true } } });
  return { m, env, plan };
}
const card = (o) => Object.assign({ num: 1, color: 'r', sym: 'a', trap: false, fx: null, slapped: false }, o);

test('W6c: sides[1] is an AI side with centralized rules', () => {
  const { m } = mk();
  assert.equal(m.sides.length, 2);
  assert.equal(m.sides[1].kind, 'ai');
  assert.equal(m.sides[1].rules.judgeMult, false);
  assert.equal(m.sides[0].rules.judgeMult, true);
  assert.ok(m.ai, 'controller attached when novaAi.js is loaded');
  const off = BA.createMatch({ env: BA.matchEnvFromChart(chart, { seed: 1 }) });
  assert.equal(off.sides[1].on, false);
});

test('W6c: NOVA slap / RES / late / trap scoring via input(1, …)', () => {
  const { m } = mk();
  const N = m.sides[1];
  const c = card(); N.tops.A = c;
  m.input(1, { type: 'slap', p: { t: 1.1, t0: 1, id: 'A', card: c, act: 'hit' } }, 1.1);
  assert.deepEqual([N.score, N.combo, N.hits, N.energy], [110, 1, 1, 48]);
  assert.equal(c.flash, true);
  const r = card({ fx: 'RES' }); N.tops.S = r;
  m.input(1, { type: 'slap', p: { t: 1.2, t0: 1.1, id: 'S', card: r, act: 'hit' } }, 1.2);
  assert.deepEqual([N.score, N.combo, N.energy], [110 + 120, 2, 68]);
  const l = card(); N.tops.D = l;
  m.input(1, { type: 'slap', p: { t: 5, t0: 1, id: 'D', card: l, act: 'hit' } }, 5);
  assert.deepEqual([N.combo, N.lates, N.score], [0, 1, 230]);
  const tp = card({ trap: true }); N.tops.F = tp;
  m.input(1, { type: 'slap', p: { t: 6, t0: 5.9, id: 'F', card: tp, act: 'trap' } }, 6);
  assert.equal(N.score, 30);
});

test('W6c: NOVA harmony counts harmonies, not hits; stale snapshot scores nothing', () => {
  const { m } = mk();
  const N = m.sides[1];
  ['A', 'S', 'D'].forEach((id) => { m.world.tracks[id].active = true; N.tops[id] = card(); });
  const snap = ['A', 'S', 'D'].map((k) => N.tops[k]);
  m.input(1, { type: 'harmony', p: { snap } }, 1);
  assert.deepEqual([N.score, N.combo, N.hits, N.harmonies, N.energy], [510, 1, 0, 1, 58]);
  N.tops.A = card();
  m.input(1, { type: 'harmony', p: { snap } }, 2);
  assert.equal(N.harmonies, 1);
});

test('W6c: cast(from,to,id) — STEAL both ways, mirror reflects back to NOVA', () => {
  const { m } = mk();
  const [P, N] = m.sides;
  P.energy = 60; N.energy = 50;
  const ev = m.cast(1, 0, 'STEAL', 0);
  assert.deepEqual([P.energy, N.energy], [35, 75]);
  assert.deepEqual(ev.filter((e) => e.type === 'cast').map((e) => [e.from, e.to, e.result]), [[1, 0, 'hit']]);
  m.cast(0, 1, 'STEAL', 0);
  assert.deepEqual([P.energy, N.energy], [60, 50]);
  P.mirror = true;
  const ev2 = m.cast(1, 0, 'FOG', 0);
  assert.deepEqual(ev2.filter((e) => e.type === 'cast').map((e) => [e.from, e.to, e.result, !!e.reflected]), [[1, 0, 'reflected', false], [0, 1, 'hit', true]]);
  assert.equal(N.fogUntil, 16);
});

test('W16a: NOISE 的共鳴干擾是有效乘數，不是 NaN（回歸）', () => {
  const nh = BA.CONFIG.abil.NOISE.novaHarm;
  assert.equal(typeof nh, 'number');
  assert.ok(Number.isFinite(nh) && nh > 0 && nh < 1, `NOISE.novaHarm 應在 0–1：${nh}`);
  // 同一組種子／拍點，比較「沒有雜訊」與「有雜訊」的共鳴成功率；NaN 會讓後者變成 0。
  const rate = (noise) => {
    const { m } = mk(3);
    const N = m.sides[1];
    ['A', 'S', 'D'].forEach((id) => { m.world.tracks[id].active = true; });
    N.linkUntil = 1e9;
    if (noise) N.noise = { id: 'A', until: 1e9 };
    let ok = 0, n = 0;
    m.on((e) => { if (e.type === 'aiHarmRoll') { n++; if (e.ok) ok++; } });
    for (let i = 0; i < 200; i++) {
      // 每輪換新物件（和 10）；harmKey 比參照，才不會被去重
      N.tops = { A: card({ num: 1 }), S: card({ num: 3 }), D: card({ num: 6 }) };
      m.ai.onBeat(i * 0.5, i * 4 + 1); // 避開 step&15===12 的施法決策拍
    }
    assert.equal(n, 200);
    return ok / n;
  };
  assert.equal(rate(false), 1); // harmChance = 1、無干擾 → 必成功
  const got = rate(true);
  assert.ok(got > nh - 0.15 && got < nh + 0.15, `NOISE 共鳴成功率應接近 ${nh}：${got}`);
});

test('W6c: controller decisions are deterministic per (seed, track, step)', () => {
  const runOnce = () => {
    const { m, plan } = mk(11);
    m.world.tracks.A.active = true;
    const out = [];
    plan.list.filter((c) => c.id === 'A').slice(0, 40).forEach((c) => {
      m.dealNow(1, 'A', c.step, c.step * 0.1, 0);
      out.push(m.sides[1].pending.map((p) => p.act + ':' + p.t.toFixed(6)).join(','));
      m.sides[1].pending.length = 0;
    });
    return out;
  };
  assert.deepEqual(runOnce(), runOnce());
});
