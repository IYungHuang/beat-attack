// 換位牌分級（製作人 2026-11-03）：等級＝NOVA 難度與曲子星級取較簡單的（C）。
// 0＝不出換位牌；1＝只和相鄰的軌交換；2＝任何一軌。等級 1、2 換位維持 3 小節後在小節第一拍自動換回。
// NOVA 的反轉（REVERSE）不受影響。world.swapTier 沒給（舊回放、既有 golden、線上）＝舊規則：任何一軌、永久。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/config.js');
['chart', 'deal', 'judge', 'layers'].forEach((m) => require(`../src/${m}.js`));
require('../src/engine/match.js');
require('../charts/full.js');
const chart = BA.charts.full;
const card = (fx) => ({ num: 1, color: 'RED', sym: '●', trap: false, fx, slapped: false });
const HOME = { A: 0, S: 1, D: 2, F: 3 };

// 三軌開著、A 軌收到換位牌；回傳 match 與「在第 step 步發牌」的函式
function mk(swapTier, tracks = ['A', 'S', 'D']) {
  const env = BA.matchEnvFromChart(chart, { seed: 1 });
  const m = BA.createMatch({ env, init: swapTier === undefined ? {} : { world: { swapTier } } });
  tracks.forEach((id) => { m.world.tracks[id].active = true; });
  const deck = { cardAt: () => card('SWAP'), nextSlotAfter: () => 0, view: (b) => ({ ...b }) };
  env.deck = () => deck;
  const S = env.step();
  const deal = (id, step) => { m.place(0, id, card(null), null); m.dealNow(0, id, step, step * S, step * S); };
  const bar = (b) => { m.enqueue({ t: b * 16 * S, type: 'bar', bar: b }); m.advance(b * 16 * S); };
  return { m, deal, bar, P: () => m.sides[0].slots };
}

test('swapTier：NOVA 難度與星級取較簡單的；沒有 NOVA 難度只看星級', () => {
  const t = BA.swapTier;
  assert.equal(t('easy', 5), 0); assert.equal(t('normal', 5), 1); assert.equal(t('hard', 5), 2); assert.equal(t('hell', 5), 2);
  assert.equal(t('hell', 1), 0); assert.equal(t('hell', 2), 0); assert.equal(t('hell', 3), 1); assert.equal(t('hell', 4), 2);
  assert.equal(t('normal', 3), 1); assert.equal(t('hard', 3), 1);
  assert.equal(t(null, 2), 0); assert.equal(t(null, 3), 1); assert.equal(t(undefined, 5), 2);
});

test('等級 0 的牌堆不產生換位牌（改抽連線／視角），其他牌不受影響', () => {
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  for (const seed of [1, 2, 3, 4, 5]) {
    const a = BA.buildDeck({ seed, chart, slots: plan.list }), b = BA.buildDeck({ seed, chart, slots: plan.list, noSwap: true });
    const fa = plan.list.map((s) => a.cardAt(s.id, s.step)), fb = plan.list.map((s) => b.cardAt(s.id, s.step));
    assert.equal(fb.filter((c) => c.fx === 'SWAP').length, 0, `seed ${seed}`);
    fa.forEach((c, i) => {
      const d = fb[i];
      assert.equal(d.num, c.num); assert.equal(d.color, c.color); assert.equal(d.trap, c.trap); // 抽籤次數不變：數字、顏色、陷阱完全相同
      if (c.fx === 'SWAP') assert.ok(['LINK', 'SHIFT'].includes(d.fx), d.fx); else assert.equal(d.fx, c.fx);
    });
  }
  const any = [1, 2, 3, 4, 5].some((seed) => { const a = BA.buildDeck({ seed, chart, slots: plan.list }); return plan.list.some((s) => a.cardAt(s.id, s.step).fx === 'SWAP'); });
  assert.ok(any, '對照組（沒有 noSwap）真的有換位牌');
});

test('等級 1：只和相鄰的軌交換', () => {
  for (let step = 64; step < 64 + 16 * 12; step += 16) {
    const t = mk(1);
    t.deal('A', step); // A 在最左（0），相鄰只有 S（1）
    assert.deepEqual(t.P(), { ...HOME, A: 1, S: 0 }, `step ${step}`);
    const u = mk(1);
    u.deal('S', step); // S 在中間，相鄰是 A 或 D
    const p = u.P();
    assert.equal(p.S === 0 ? p.A : p.D, 1, `step ${step} ${JSON.stringify(p)}`);
  }
});

test('等級 1、2：換位維持 3 小節，在滿 3 小節後的小節第一拍換回並發 fx', () => {
  for (const tier of [1, 2]) {
    const t = mk(tier);
    t.deal('A', 10 * 16 + 8); // 第 10 小節中段換位 → 第 ceil((168+48)/16)=14 小節第一拍換回
    const swapped = { ...t.P() };
    assert.notDeepEqual(swapped, HOME);
    for (let b = 11; b <= 13; b++) { t.bar(b); assert.deepEqual(t.P(), swapped, `tier ${tier} bar ${b} 還沒換回`); }
    const evs = []; t.m.on((e) => { if (e.type === 'fx' && e.fx === 'SWAP') evs.push(e); });
    t.bar(14);
    assert.deepEqual(t.P(), HOME, `tier ${tier} 第 14 小節換回`);
    assert.equal(evs.length, 1); assert.equal(evs[0].back, true);
    t.bar(15); assert.deepEqual(t.P(), HOME);
  }
});

test('換位還沒換回又來一張：先換回前一次再換新的，最後仍只有一組換位、3 小節後全部歸位', () => {
  const t = mk(2);
  t.deal('A', 160);
  t.deal('D', 176);
  const p = t.P();
  assert.deepEqual(Object.values(p).sort(), [0, 1, 2, 3]);
  const moved = Object.keys(HOME).filter((k) => p[k] !== HOME[k]);
  assert.equal(moved.length, 2, '只有一組換位 ' + JSON.stringify(p));
  assert.ok(moved.includes('D'));
  for (let b = 11; b <= 16; b++) t.bar(b);
  assert.deepEqual(t.P(), HOME);
});

test('沒有 swapTier（舊回放、既有 golden、線上）：舊規則，換位永久', () => {
  const t = mk(undefined);
  t.deal('A', 160);
  const p = { ...t.P() };
  assert.notDeepEqual(p, HOME);
  for (let b = 11; b <= 20; b++) t.bar(b);
  assert.deepEqual(t.P(), p, '不會自動換回');
  assert.equal(JSON.stringify(t.m.snapshot()).includes('swapBack'), false, '快照不多欄位');
});
