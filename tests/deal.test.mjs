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

// 開局一次產生整副牌（BA.buildDeck）：落點全集＝planDeals(chart, {holdSteps}).list（與 index.html startSong 相同）。
const HOLD = BA.CONFIG.linkHoldSteps;
const slotsOf = (chart) => BA.planDeals(chart, { holdSteps: HOLD }).list;
function deckOf(chart, seed, extra = {}) {
  return BA.buildDeck({ seed, chart, slots: slotsOf(chart), ablPicker: () => 'FOG', ...extra });
}
// 依計畫落點逐張走一遍（與 scheduleStep 相同順序）；每張牌取 view。fakeAt：第 n 張起連續 3 張對 nova 套偽訊號覆蓋。
function play(chart, seed, { sides = ['you'], fakeAt = null } = {}) {
  const deck = deckOf(chart, seed);
  const tops = { you: {}, nova: {} };
  const out = [];
  slotsOf(chart).forEach((sl, n) => {
    const fake = fakeAt !== null && n >= fakeAt && n < fakeAt + 3;
    const row = { tr: sl.id, step: sl.step };
    for (const side of sides) {
      const base = deck.cardAt(sl.id, sl.step);
      const v = deck.view(base, tops[side][sl.id] || null, side, sl.id, sl.step, fake && side === 'nova');
      tops[side][sl.id] = v;
      row[side] = v;
    }
    out.push(row);
  });
  return { deck, out };
}
const strip = (c) => ({ num: c.num, color: c.color, sym: c.sym, trap: c.trap, fx: c.fx || null, joker: !!c.joker });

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
  const d = deckOf(BA.charts.full, 1);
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

test('W7a: 鬼牌注入、不是法則目標、PAIR10 不生成、view 保留鬼牌且不吃偽訊號', () => {
  let total = 0, jokers = 0, pairJoker = 0;
  for (const ch of CHARTS) for (const seed of [1, 2, 3, 4, 5]) {
    const d = deckOf(ch, seed);
    for (const e of d.log) {
      total++;
      if (!e.card.joker) continue;
      jokers++;
      assert.equal(e.ruleHit, false, '鬼牌不是法則目標');
      if (e.law === 'PAIR10') pairJoker++;
    }
  }
  assert.ok(jokers > 0, '應該有鬼牌');
  assert.equal(pairJoker, 0, 'PAIR10 段不生成鬼牌（保留法則保底）');
  const rate = jokers / total;
  assert.ok(rate > 0.01 && rate < 0.12, `鬼牌實際比例 ${rate}`);

  const d = deckOf(CHARTS[0], 7);
  const j = d.log.find((e) => e.card.joker);
  assert.ok(j, 'seed 7 應有鬼牌');
  const v = d.view(j.card, null, 'nova', j.trackId, j.step, true);
  assert.equal(v.joker, true);
  assert.equal(v.trap, false);
  assert.equal(j.card.trap, false, 'view 不應改到共用底牌');
});

test('W7a: 鬼牌殘影不會把哨兵 0 傳給雙生／陷阱／偽訊號正常牌', () => {
  let fakeChecked = 0;
  for (const ch of CHARTS) for (let seed = 1; seed <= 120; seed++) {
    const d = deckOf(ch, seed);
    for (const e of d.log) {
      if (e.card.joker) continue;
      assert.ok(e.card.num >= 1 && e.card.num <= 9,
        `${ch.id} seed ${seed} ${e.trackId}@${e.step}: non-joker num=${e.card.num} why=${e.card.why}`);
    }
    const j = d.log.find((e) => e.card.joker);
    if (!j) continue;
    const jv = d.view(j.card, null, 'nova', j.trackId, j.step, false);
    const nb = d.log.find((e) => e.trackId === j.trackId && e.step > j.step && !e.card.joker && e.card.fx !== 'ABL');
    if (!nb) continue;
    for (let i = 0; i < 20; i++) {
      const v = d.view(nb.card, jv, 'nova', j.trackId, nb.step, true);
      assert.ok(v.joker || v.num !== 0, `${ch.id} seed ${seed}: fake view copied joker 0`);
      fakeChecked++;
    }
  }
  assert.ok(fakeChecked > 0, '應該測到鬼牌殘影後的偽訊號覆蓋');
});

test('event rng: same (seed, kind, a, b) => same stream; any key change => different; independent of call order', () => {
  const take = (r) => Array.from({ length: 8 }, r);
  assert.deepEqual(take(BA.eventRng(9, 'nova-deal', 1, 40)), take(BA.eventRng(9, 'nova-deal', 1, 40)));
  const base = take(BA.eventRng(9, 'nova-deal', 1, 40));
  for (const other of [BA.eventRng(10, 'nova-deal', 1, 40), BA.eventRng(9, 'nova-cast', 1, 40), BA.eventRng(9, 'nova-deal', 2, 40), BA.eventRng(9, 'nova-deal', 1, 41)]) {
    assert.notDeepEqual(take(other), base);
  }
  const first = BA.eventRng(9, 'lock', 2, 7)();
  for (let i = 0; i < 50; i++) BA.eventRng(9, 'fx-swap', i, i)(); // 其他事件的亂數不影響這個事件
  assert.equal(BA.eventRng(9, 'lock', 2, 7)(), first);
  for (const x of take(BA.eventRng(1, 'x', 0, 0))) assert.ok(x >= 0 && x < 1);
});

test('buildDeck: same seed => identical cardAt everywhere; deck is built once (no lazy state)', () => {
  for (const ch of CHARTS) {
    const a = deckOf(ch, 777), b = deckOf(ch, 777), c = deckOf(ch, 778);
    let diff = 0;
    for (const sl of slotsOf(ch)) {
      assert.deepEqual(a.cardAt(sl.id, sl.step), b.cardAt(sl.id, sl.step), `${ch.id} ${sl.id}@${sl.step}`);
      if (JSON.stringify(strip(a.cardAt(sl.id, sl.step))) !== JSON.stringify(strip(c.cardAt(sl.id, sl.step)))) diff++;
    }
    assert.ok(diff > 20, `${ch.id}: different seed => different deck (${diff})`);
    assert.equal(a.size, slotsOf(ch).length);
    assert.equal(a.cardAt('A', -5), null, 'not a slot => null');
  }
});

test('W6e1: deck no longer exports extraAt (no off-plan deals)', () => {
  assert.equal(deckOf(BA.charts.full, 31).extraAt, undefined);
});

test('nextSlotAfter: next planned step on the track, null at the end', () => {
  const ch = BA.charts.full;
  const d = deckOf(ch, 1), slots = slotsOf(ch);
  const A = slots.filter((s) => s.id === 'A').map((s) => s.step);
  assert.equal(d.nextSlotAfter('A', -1), A[0]);
  assert.equal(d.nextSlotAfter('A', A[0]), A[1]);
  assert.equal(d.nextSlotAfter('A', A[0] + 1), A[1] > A[0] + 1 ? A[1] : A[2]);
  assert.equal(d.nextSlotAfter('A', A[A.length - 1]), null);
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

test('FAKE overlay changes only the victim view and never mutates (or shifts) the shared deck', () => {
  const clean = play(BA.charts.full, 5, { sides: ['you', 'nova'] });
  const faked = play(BA.charts.full, 5, { sides: ['you', 'nova'], fakeAt: 30 });
  // 偽訊號只是 view：整副基礎牌（含後面的牌）與無干擾時完全相同
  assert.deepEqual(faked.out.map((r) => strip(r.you.base)), clean.out.map((r) => strip(r.you.base)), 'whole deck identical');
  for (let i = 0; i < 30; i++) assert.deepEqual(strip(faked.out[i].nova), strip(clean.out[i].nova));
  for (let i = 30; i < 33; i++) {
    const r = faked.out[i];
    assert.equal(r.nova.trap, true, 'victim sees a trap');
    assert.equal(r.nova.overlay, 'FAKE');
    assert.deepEqual(strip(r.you), strip(r.you.base), 'other side sees the base card');
    assert.equal(r.nova.base, r.you.base, 'both views share one base');
  }
  for (const r of faked.out) assert.equal(r.you.base.overlay, undefined);
  const d = deckOf(BA.charts.full, 3);
  const sl = slotsOf(BA.charts.full)[0];
  const base = d.cardAt(sl.id, sl.step);
  const snap = JSON.stringify(base);
  const v1 = d.view(base, null, 'nova', sl.id, sl.step, true), v2 = d.view(base, null, 'nova', sl.id, sl.step, true);
  assert.equal(JSON.stringify(base), snap);
  assert.deepEqual(strip(v1), strip(v2), 'overlay is deterministic per (seed, side, track, step)');
  assert.equal(v1.step, sl.step);
  // 以 step 為鍵：另一個 step 的覆蓋可以不同，但仍然確定
  const v3 = d.view(base, null, 'nova', sl.id, sl.step + 1, true), v4 = d.view(base, null, 'nova', sl.id, sl.step + 1, true);
  assert.deepEqual(strip(v3), strip(v4));
});

// 依 deck.log（產生順序＝計畫落點順序）統計每個法則窗口
function windows(d) {
  const ws = new Map();
  for (const e of d.log) { if (!ws.has(e.win)) ws.set(e.win, { law: e.law, rows: [] }); ws.get(e.win).rows.push(e); }
  return [...ws.values()];
}
function prevBaseOf(d, e) { return e.k > 0 ? d.log.find((x) => x.trackId === e.trackId && x.k === e.k - 1).card : null; }

test('guarantees over many seeds: dry streak <= 7, first target <= 4, no lookalike before first target, trap cap', () => {
  const cfg = BA.CONFIG.deal;
  for (const ch of CHARTS) for (let seed = 1; seed <= 400; seed++) {
    const { deck: d } = play(ch, seed * 7919);
    for (const w of windows(d)) {
      let dry = 0, first = -1, eligible = 0;
      w.rows.forEach((e) => {
        // 雙生／PAIR10 的目標需要可判定的殘影；軌道第一張與「殘影是鬼牌」都不列入保底窗口。
        // 其他法則第一張就能命中。（W7a：鬼牌讓 RNG 位移後，這些既有邊界會出現在窗口前 4 張內。）
        const needsPrev = !w.law || w.law === 'PAIR10';
        const prev = prevBaseOf(d, e);
        if (needsPrev && e.card.fx !== 'ABL' && (!prev || prev.joker)) return;
        if (e.ruleHit || e.card.fx === 'ABL') { if (first < 0) first = eligible; dry = 0; } // 掉落的能力卡本身就是目標牌（dropAt 保證掉一張，不走保底）
        else dry++;
        if (w.law || e.k > 0) assert.ok(dry <= cfg.pityDeals, `${ch.id} seed ${seed} ${w.law} dry ${dry}`);
        if (w.law && first < 0 && e.card.trap) assert.equal(BA.LAWS[w.law].test(e.card, prevBaseOf(d, e)), false, 'lookalike before first real target');
        eligible++;
      });
      if (w.law && eligible >= cfg.openDeals) assert.ok(first >= 0 && first < cfg.openDeals, `${ch.id} seed ${seed} ${w.law} first target at ${first}`);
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
    const { deck: d } = play(ch, seed);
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
