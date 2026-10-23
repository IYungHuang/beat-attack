// W8：本地雙人（A 型鏡像競速）引擎規則——sides[1] 是人類（init.p2）時的發牌、輸入、施法與確定性。
// 單人局（NOVA）行為由 match-golden／既有測試守住；這裡只驗雙人局。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js'); require('../src/chart.js'); require('../src/deal.js'); require('../src/judge.js'); require('../src/layers.js');
require('../src/engine/schedule.js');
require('../src/engine/match.js');
const BA = require('../src/engine/novaAi.js');
require('../charts/full.js');
const chart = BA.charts.full;
const A = BA.CONFIG.abil;

function mk({ l1 = ['TIMESTOP', 'MIRROR', 'FOG'], l2 = ['ABSORB', 'MIRROR', 'FOG'], seed = 7 } = {}) {
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const deck = BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed });
  env.deck = () => deck;
  const m = BA.createMatch({ env, loadout: l1, init: { world: { dealPlan: plan }, p2: { loadout: l2 } } });
  const S = env.step();
  const at = (st) => st * S + S / 2;
  let next = 0;
  // 排程到第 upTo 步（含），每步推進一次（同 sim 的驅動方式）
  const run = (upTo) => {
    const ev = [];
    for (; next <= upTo; next++) {
      BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step: next, t: next * S, novaOn: false, push: (e) => m.enqueue(e) });
      ev.push(...m.advance(at(next)));
    }
    return ev;
  };
  return { m, P1: m.sides[0], P2: m.sides[1], at, run };
}
const castRes = (ev) => ev.filter((e) => e.type === 'cast').map((e) => [e.from, e.to, e.id, e.result]);
const activeIds = (m) => BA.MATCH_TRACK_IDS.filter((id) => m.world.tracks[id].active);

test('init.p2：sides[1] 是人類、沒有 NOVA 控制器', () => {
  const { m, P2 } = mk();
  assert.equal(m.twoPlayer, true);
  assert.equal(P2.kind, 'human');
  assert.equal(P2.on, true);
  assert.deepEqual(P2.loadout, ['ABSORB', 'MIRROR', 'FOG']);
  assert.equal(m.ai, null);
});

test('沒有 init.p2：sides[1] 仍是 NOVA（單人局不變）', () => {
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 7 });
  env.deck = () => BA.buildDeck({ seed: 7, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  const m = BA.createMatch({ env, loadout: [], init: { nova: { on: true } } });
  assert.equal(m.twoPlayer, false);
  assert.equal(m.sides[1].kind, 'ai');
  assert.ok(m.ai, 'NOVA controller exists');
});

test('鏡像牌堆：同一步兩方收到同一張牌（deal 事件各一份，side 0／1）', () => {
  const { m, P1, P2, run } = mk();
  const ev = run(16 * 8);
  const d0 = ev.filter((e) => e.type === 'deal' && e.side === 0).map((e) => e.track + ':' + e.step);
  const d1 = ev.filter((e) => e.type === 'deal' && e.side === 1).map((e) => e.track + ':' + e.step);
  assert.ok(d0.length > 10, 'some deals happened');
  assert.deepEqual(d1, d0);
  for (const id of activeIds(m)) assert.equal(P2.tops[id].base, P1.tops[id].base, `track ${id} same base card`);
});

test('各自計分：P2 拍中只加 P2 的分數與連擊，事件標 side 1', () => {
  const { m, P1, P2, run } = mk();
  run(16 * 8);
  const id = activeIds(m).find((k) => m.cardIsTarget(P2.tops[k], P2.prevs[k]) && !P2.tops[k].slapped);
  assert.ok(id, 'P2 has a target card');
  const t = P2.tops[id].t0 + 0.2;
  const ev = m.input(1, { type: 'slap', track: id }, t);
  assert.equal(ev.find((e) => e.type === 'slapResult').side, 1);
  assert.equal(ev.find((e) => e.type === 'slapResult').res, 'hit');
  assert.ok(P2.score > 0); assert.equal(P2.combo, 1);
  assert.equal(P1.score, 0); assert.equal(P1.combo, 0);
  assert.equal(P1.tops[id].slapped, false, 'P1 card untouched');
});

test('P1 → P2 FOG：排到下一小節開頭生效在 P2 身上', () => {
  const { m, P1, P2, run, at } = mk();
  run(16 * 2 + 2);
  P1.energy = 60;
  const q = m.input(0, { type: 'ability', i: 2 }, at(16 * 2 + 2));
  const cq = q.find((e) => e.type === 'castQueued');
  assert.deepEqual([cq.side, cq.from, cq.to, cq.id, cq.at], [0, 0, 1, 'FOG', 16 * 3]);
  assert.equal(P1.energy, 60 - A.FOG.cost);
  const ev = run(16 * 3);
  assert.deepEqual(castRes(ev), [[0, 1, 'FOG', 'hit']]);
  assert.ok(P2.fogUntil > 16 * 3);
  assert.equal(P1.fogUntil, 0);
});

test('P2 → P1：P1 的 MIRROR 反射回 P2', () => {
  const { m, P1, P2, run, at } = mk();
  run(16 * 2 + 2);
  P1.energy = 60; P2.energy = 60;
  m.input(0, { type: 'ability', i: 1 }, at(16 * 2 + 2)); // P1 MIRROR
  assert.equal(P1.mirror, true);
  m.input(1, { type: 'ability', i: 2 }, at(16 * 2 + 3)); // P2 FOG
  const ev = run(16 * 3);
  assert.deepEqual(castRes(ev), [[1, 0, 'FOG', 'reflected'], [0, 1, 'FOG', 'hit']]);
  assert.ok(P2.fogUntil > 16 * 3); assert.equal(P1.fogUntil, 0);
});

test('P2 的 ABSORB：吸收 +15 能量給 P2，不給 P1', () => {
  const { m, P1, P2, at } = mk();
  P1.energy = 40; P2.energy = 40;
  m.input(1, { type: 'ability', i: 0 }, at(5));
  assert.equal(P2.shield, true); assert.equal(P2.energy, 40 - A.ABSORB.cost);
  assert.deepEqual(castRes(m.cast(0, 1, 'LOCK', at(16))), [[0, 1, 'LOCK', 'absorbed']]);
  assert.equal(P2.energy, 40 - A.ABSORB.cost + 15);
  assert.equal(P1.energy, 40);
});

test('STEAL P2 → P1：能量轉給 P2', () => {
  const { m, P1, P2, at } = mk({ l2: ['STEAL', 'MIRROR', 'FOG'] });
  P1.energy = 50; P2.energy = 10;
  m.cast(1, 0, 'STEAL', at(16));
  assert.equal(P1.energy, 25); assert.equal(P2.energy, 35);
});

test('TIMESTOP 只凍結施放者：P1 略過、P2 照常收牌', () => {
  const { m, P1, P2, run, at } = mk();
  run(16 * 4);
  P1.energy = 60;
  m.input(0, { type: 'ability', i: 0 }, at(16 * 4 + 1));
  const stop = P1.stopUntil;
  assert.ok(stop > 16 * 4);
  const ev = run(stop - 1);
  const skip0 = ev.filter((e) => e.type === 'skip' && e.side === 0).length;
  const deal1 = ev.filter((e) => e.type === 'deal' && e.side === 1).length;
  assert.ok(skip0 > 0, 'P1 skipped deals');
  assert.equal(ev.filter((e) => e.type === 'skip' && e.side === 1).length, 0);
  assert.equal(ev.filter((e) => e.type === 'deal' && e.side === 0).length, 0);
  assert.equal(deal1, skip0, 'P2 got every card P1 skipped');
  assert.equal(P2.skipped, 0);
});

test('曲尾：兩方排隊中的施法都退回能量', () => {
  const { m, P1, P2, at } = mk();
  P1.energy = 60; P2.energy = 60;
  m.input(0, { type: 'ability', i: 2 }, at(16 * 2 + 2));
  m.input(1, { type: 'ability', i: 2 }, at(16 * 2 + 2));
  assert.ok(P1.castQ && P2.castQ);
  m.feed({ type: 'end', t: at(16 * 2 + 3) }, at(16 * 2 + 3));
  assert.equal(P1.energy, 60); assert.equal(P2.energy, 60);
  assert.equal(P1.castQ, null); assert.equal(P2.castQ, null);
});

test('確定性：同 seed 同輸入 → 兩局快照逐位元相同', () => {
  const play = () => {
    const { m, P1, P2, run, at } = mk({ seed: 11 });
    P1.energy = 80; P2.energy = 80;
    for (let bar = 1; bar < 12; bar++) {
      run(bar * 16 + 4);
      for (const [i, S] of [[0, P1], [1, P2]]) {
        const id = activeIds(m).find((k) => S.tops[k] && !S.tops[k].slapped);
        if (id) m.input(i, { type: 'slap', track: id }, at(bar * 16 + 5) + i * 0.01);
      }
      if (bar === 3) m.input(0, { type: 'ability', i: 2 }, at(bar * 16 + 6));
      if (bar === 5) m.input(1, { type: 'ability', i: 2 }, at(bar * 16 + 6));
    }
    run(12 * 16);
    return JSON.stringify(m.snapshot());
  };
  const a = play(), b = play();
  assert.equal(a, b);
  const s = JSON.parse(a);
  assert.ok(s.sides[0].score !== 0 || s.sides[1].score !== 0, 'something was scored');
});

test('P2 的偽訊號用自己的亂數鍵（p2），與 P1 的覆蓋層互不影響', () => {
  const { m, P1, P2, run, at } = mk();
  run(16 * 2);
  m.cast(0, 1, 'FAKE', at(16 * 2 + 1));
  assert.equal(P2.fakeLeft, 3); assert.equal(P1.fakeLeft, 0);
  const ev = run(16 * 6);
  const fakes1 = ev.filter((e) => e.type === 'deal' && e.side === 1 && e.card.overlay === 'FAKE').length;
  const fakes0 = ev.filter((e) => e.type === 'deal' && e.side === 0 && e.card.overlay === 'FAKE').length;
  assert.equal(fakes0, 0);
  assert.ok(fakes1 >= 1, 'P2 saw fake cards');
  assert.ok(ev.filter((e) => e.type === 'deal' && e.side === 1).every((e) => e.card.side === 'p2'));
});

// W8 審閱（#56）：動態共鳴停牌與 TIMESTOP 重疊時，被停牌吃掉的牌在停牌結束時補發；
// 單人規則下正在時停的一方這步是「略過」，補發時也不該拿到這張牌。
function mkHeld() {
  const plan = BA.planDeals(chart, { gapMs: 1250, maxEmptyMs: 1750, holdSteps: BA.CONFIG.linkHoldSteps });
  const deck = BA.buildDeck({ seed: 7, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 7 });
  env.deck = () => deck;
  const m = BA.createMatch({ env, loadout: [], init: { world: { dealPlan: plan }, p2: { loadout: [] } } });
  const S = env.step(), at = (st) => st * S + S / 2;
  for (let step = 0; step <= 16 * 4; step++) {
    BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step, t: step * S, novaOn: false, push: (e) => m.enqueue(e) });
    m.advance(at(step));
  }
  const slot = plan.list.find((x) => x.step > 16 * 4 + 4 && m.world.tracks[x.id].active);
  return { m, S, at, slot };
}

test('時停＋共鳴停牌重疊：補發時跳過正在時停的一方', () => {
  const { m, S, at, slot } = mkHeld();
  m.sides[0].stopUntil = slot.step + 1; // 只有 P1 在時停
  m.world.holdUntil = slot.step + 1;
  const ev = m.feed({ type: 'deal', tr: { id: slot.id }, step: slot.step, t: slot.step * S }, at(slot.step));
  assert.deepEqual(ev.filter((e) => e.type === 'skip').map((e) => e.side), [0]);
  assert.equal(ev.filter((e) => e.type === 'deal').length, 0, 'held: nobody gets it yet');
  assert.deepEqual(m.world.heldDeal.skip, [0]);
  m.world.lastDealtStep = -1000; // 讓「空窗超過 maxEmpty」成立，停牌結束時會補發
  const rel = m.releaseHeld(slot.step + 1, at(slot.step + 1));
  assert.deepEqual(rel.filter((e) => e.type === 'deal').map((e) => e.side), [1], 'only P2 gets the released card');
  assert.equal(m.sides[0].skipped, 1);
});

test('兩方都在時停時遇到共鳴停牌：這步算處理完，不留補發', () => {
  const { m, S, at, slot } = mkHeld();
  m.sides[0].stopUntil = m.sides[1].stopUntil = slot.step + 1;
  m.world.holdUntil = slot.step + 1;
  const ev = m.feed({ type: 'deal', tr: { id: slot.id }, step: slot.step, t: slot.step * S }, at(slot.step));
  assert.deepEqual(ev.filter((e) => e.type === 'skip').map((e) => e.side), [0, 1]);
  assert.equal(m.world.heldDeal, null);
  assert.equal(m.world.lastDealtStep, slot.step);
});
