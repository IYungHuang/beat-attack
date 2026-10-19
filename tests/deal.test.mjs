// v0.6 公平發牌（src/deal.js）：鏡像牌堆＋法則保底。以真實譜面落點驅動發牌器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js');
require('../src/chart.js');
const BA = require('../src/deal.js');
for (const id of ['practice', 'night', 'full', 'overclock']) require(`../charts/${id}.js`);
const CHARTS = ['practice', 'night', 'full', 'overclock'].map((id) => BA.charts[id]);

// 依譜面落點逐張發牌（與 index.html scheduleStep 相同順序：同一步內 A→S→D→F）。
function play(chart, seed, { sides = ['you'], fakeAt = null } = {}) {
  const d = BA.createDealer({ seed, ablPicker: () => 'FOG' });
  const idx = { you: {}, nova: {} };
  const tops = { you: {}, nova: {} };
  const out = [];
  let bar = 0, n = 0;
  for (const sec of chart.sections) {
    d.setRule(sec.law, bar * 16);
    for (let bi = 0; bi < sec.bars; bi++, bar++) {
      const linked = !!sec.link && bi % 2 === 1;
      for (let st = 0; st < 16; st++) {
        for (const tr of ['A', 'S', 'D', 'F']) {
          if (!sec.tracks.includes(tr) || !sec.deal || !sec.deal[tr]) continue;
          if (!sec.deal[tr][bi % sec.deal[tr].length].includes(st)) continue;
          const step = bar * 16 + st;
          const fake = fakeAt !== null && n >= fakeAt && n < fakeAt + 3;
          const ctx = { step, linked, activeIds: [...sec.tracks], specials: !!sec.specials, drop: false, dropChance: 0, fakeActive: fake };
          const row = { tr, step, law: sec.law };
          for (const side of sides) {
            const k = idx[side][tr] || 0;
            const base = d.card(tr, k, ctx);
            idx[side][tr] = k + 1;
            const v = d.view(base, tops[side][tr] || null, side, tr, k, fake && side === 'nova');
            tops[side][tr] = v;
            row[side] = v;
          }
          out.push(row);
          n++;
        }
      }
    }
  }
  return { d, out };
}
const strip = (c) => ({ num: c.num, color: c.color, sym: c.sym, trap: c.trap, fx: c.fx || null });

test('mulberry32 / parseSeed basics', () => {
  const a = BA.mulberry32(42), b = BA.mulberry32(42);
  for (let i = 0; i < 100; i++) { const x = a(); assert.equal(x, b()); assert.ok(x >= 0 && x < 1); }
  assert.equal(BA.parseSeed('123'), 123);
  assert.equal(BA.parseSeed(7), 7);
  assert.equal(BA.parseSeed(''), null);
  assert.equal(BA.parseSeed('abc'), null);
  assert.equal(BA.parseSeed('-1'), null);
  assert.equal(BA.parseSeed(null), null);
});

test('deal tunables come from BA.CONFIG.deal', () => {
  const d = BA.createDealer({ seed: 1 });
  for (const [k, v] of Object.entries(BA.CONFIG.deal)) assert.equal(d.cfg[k], v, k);
  assert.equal(BA.CONFIG.deal.pityDeals, 7);
  assert.equal(BA.CONFIG.deal.openDeals, 4);
  assert.equal(BA.CONFIG.deal.ruleRate, 0.06);
  assert.equal(BA.CONFIG.deal.lookalikeShare, 0.2);
  assert.equal(BA.CONFIG.deal.trapGap, 5);
  assert.equal(BA.CONFIG.deal.floorSteps, 24);
});

test('same seed => same sequence; different seed => different', () => {
  for (const ch of CHARTS) {
    const a = play(ch, 12345).out.map((r) => strip(r.you));
    const b = play(ch, 12345).out.map((r) => strip(r.you));
    const c = play(ch, 54321).out.map((r) => strip(r.you));
    assert.deepEqual(a, b, ch.id);
    assert.notDeepEqual(a, c, ch.id);
  }
});

test('separate rng streams are independent of the deck stream', () => {
  const a = BA.createDealer({ seed: 9 }), b = BA.createDealer({ seed: 9 });
  for (let i = 0; i < 50; i++) { b.rng.behave(); b.rng.cosmetic(); } // 消耗行為／表演亂數不影響牌堆
  a.setRule('SEVEN', 0); b.setRule('SEVEN', 0);
  for (let k = 0; k < 40; k++) assert.deepEqual(strip(a.card('A', k, { step: k * 2 })), strip(b.card('A', k, { step: k * 2 })));
  const c = BA.createDealer({ seed: 9 });
  assert.notEqual(c.rng.deck(), c.rng.behave());
});

test('dealing path never calls Math.random', () => {
  const orig = Math.random;
  Math.random = () => { throw new Error('Math.random used in deal path'); };
  try { for (const ch of CHARTS) play(ch, 77, { sides: ['you', 'nova'], fakeAt: 20 }); } finally { Math.random = orig; }
});

test('player and NOVA streams match card for card (no overlays)', () => {
  for (const ch of CHARTS) for (const seed of [1, 2, 3, 99, 2026]) {
    const { out } = play(ch, seed, { sides: ['you', 'nova'] });
    for (const r of out) {
      assert.deepEqual(strip(r.you), strip(r.nova), `${ch.id} seed ${seed} ${r.tr}@${r.step}`);
      assert.equal(r.you.base, r.nova.base, 'same shared base object');
    }
  }
});

test('FAKE overlay changes only the victim view and never mutates the shared deck', () => {
  const clean = play(BA.charts.full, 5, { sides: ['you', 'nova'] }).out;
  const faked = play(BA.charts.full, 5, { sides: ['you', 'nova'], fakeAt: 30 }).out;
  // 覆蓋前完全相同
  for (let i = 0; i < 30; i++) assert.deepEqual(strip(faked[i].nova), strip(clean[i].nova));
  for (let i = 30; i < 33; i++) {
    const r = faked[i];
    assert.equal(r.nova.trap, true, 'victim sees a trap');
    assert.equal(r.nova.overlay, 'FAKE');
    assert.deepEqual(strip(r.you), strip(r.you.base), 'other side sees the base card');
    assert.equal(r.nova.base, r.you.base, 'both views share one base');
  }
  // 基礎牌本身沒有被覆蓋改動
  for (const r of faked) assert.equal(r.you.base.overlay, undefined);
  const d = BA.createDealer({ seed: 3 }); d.setRule('SEVEN', 0);
  const base = d.card('A', 0, { step: 0 });
  const snap = JSON.stringify(base);
  const v1 = d.view(base, null, 'nova', 'A', 0, true), v2 = d.view(base, null, 'nova', 'A', 0, true);
  assert.equal(JSON.stringify(base), snap);
  assert.deepEqual(strip(v1), strip(v2), 'overlay is deterministic per (seed, side, track, k)');
});

// 依 dealer.log 統計每個法則窗口
function windows(d) {
  const ws = new Map();
  for (const e of d.log) { if (!ws.has(e.win)) ws.set(e.win, { law: e.law, rows: [] }); ws.get(e.win).rows.push(e); }
  return [...ws.values()];
}
function prevBaseOf(d, e) { return e.k > 0 ? d.log.find((x) => x.trackId === e.trackId && x.k === e.k - 1).card : null; }

test('guarantees over many seeds: dry streak <= 7, first target <= 4, no lookalike before first target, trap cap', () => {
  const cfg = BA.CONFIG.deal;
  for (const ch of CHARTS) for (let seed = 1; seed <= 400; seed++) {
    const { d } = play(ch, seed * 7919);
    for (const w of windows(d)) {
      let dry = 0, first = -1;
      w.rows.forEach((e, i) => {
        if (e.ruleHit) { if (first < 0) first = i; dry = 0; } else dry++;
        // 雙生法則（law=null）在軌道第一張（沒有殘影）時無法強制，只檢查有殘影之後
        if (w.law || e.k > 0) assert.ok(dry <= cfg.pityDeals, `${ch.id} seed ${seed} ${w.law} dry ${dry}`);
        if (w.law && first < 0 && e.card.trap) assert.equal(BA.LAWS[w.law].test(e.card, prevBaseOf(d, e)), false, 'lookalike before first real target');
      });
      if (w.law && w.rows.length >= cfg.openDeals) assert.ok(first >= 0 && first < cfg.openDeals, `${ch.id} seed ${seed} ${w.law} first target at ${first}`);
    }
    let since = 1e9; const lastTrap = {};
    for (const e of d.log) {
      if (e.card.trap) {
        assert.ok(since >= cfg.trapGap - 1, `${ch.id} seed ${seed}: traps ${since} apart`);
        assert.notEqual(lastTrap[e.trackId], true, 'two traps in a row on one track');
        since = 0;
      } else since++;
      lastTrap[e.trackId] = e.card.trap;
    }
  }
});

test('rates within tolerance over 10k seeds (full chart)', () => {
  let deals = 0, lawDeals = 0, ruleHits = 0, traps = 0, look = 0, targets = 0, res = 0;
  const ch = BA.charts.full;
  for (let seed = 1; seed <= 10000; seed++) {
    const { d } = play(ch, seed);
    for (const e of d.log) {
      deals++;
      if (e.card.trap) { traps++; if (e.card.look === 'rule') look++; }
      if (e.card.fx === 'RES') res++;
      if (e.law) { lawDeals++; if (e.ruleHit) ruleHits++; }
      const p = prevBaseOf(d, e);
      if (!e.card.trap && (e.card.fx === 'RES' || (p && (e.card.num === p.num || e.card.sym === p.sym)) || (e.law && BA.LAWS[e.law].test(e.card, p)))) targets++;
    }
  }
  const rule = ruleHits / lawDeals, trap = traps / deals, tgt = targets / deals;
  // 模擬估計：法則目標約 17%（v0.5 約 13%）、陷阱約 5%（上限 20%）、任一目標約 35%
  assert.ok(rule > 0.15 && rule < 0.21, `rule target rate ${rule}`);
  assert.ok(trap > 0.03 && trap <= 0.2 && trap < 0.08, `trap rate ${trap}`);
  assert.ok(look / traps > 0.08 && look / traps < 0.25, `lookalike share ${look / traps}`);
  assert.ok(tgt > 0.28 && tgt < 0.45, `any-target rate ${tgt}`);
  assert.ok(res / deals > 0.04 && res / deals < 0.07, `RES rate ${res / deals}`);
});
