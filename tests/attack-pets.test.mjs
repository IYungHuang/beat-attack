// W16c：攻擊型寵物（REND／SCORCH）與同型疊加的引擎規則。只測規則，不測 UI。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../src/config.js');
require('../src/chart.js');
require('../src/deal.js');
require('../src/judge.js');
require('../src/layers.js');
require('../src/pets.js');
require('../src/progression.js');
const BA = require('../src/engine/match.js');
require('../src/engine/novaAi.js');
require('../charts/full.js');
const chart = BA.charts.full;
const STEP = 60 / chart.bpm / 4;

function make({ pets = null, novaOn = true, p2 = false } = {}) {
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 7 });
  env.deck = () => BA.buildDeck({ seed: 7, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  const init = p2 ? { side: { loadout: [] }, p2: { loadout: [] } } : { side: { loadout: [] }, nova: { on: novaOn }, ai: { skill: 1, castChance: 1, delayMin: 0.1, delayMax: 0.1, harmChance: 1 } };
  if (pets) {
    if (pets.length === 1) init.side.pet = pets[0];
    else init.side.pets = pets;
  }
  return BA.createMatch({ env, init });
}
const at = (st) => st * STEP;
const eventsOf = (m) => { const a = []; m.on((e) => a.push(e)); return a; };
const petsOf = (m) => (m.sides[0].pets && m.sides[0].pets.length ? m.sides[0].pets : [m.sides[0].pet]);

// ---- REND（裂爪）----
test('REND：每 48 步設定一次延遲，4 次用完；只改 NOVA 的參數', () => {
  const m = make({ pets: ['REND'] });
  m.sides[1].energy = 100;
  const ev = eventsOf(m);
  for (const s of [47, 48, 96, 144, 192, 240]) m.advance(at(s));
  const acts = ev.filter((e) => e.type === 'petAct');
  assert.equal(acts.length, 4);
  assert.deepEqual(acts.map((a) => a.cleared), ['DELAY', 'DELAY', 'DELAY', 'DELAY']);
  assert.deepEqual(acts.map((a) => a.amount), [0.25, 0.25, 0.25, 0.25]);
  assert.equal(m.sides[1].delayBonus, 0.25);
  assert.equal(petsOf(m)[0].uses, 4);
  assert.equal(m.sides[1].energy, 100, '延遲不扣 NOVA 能量');
  assert.equal(m.sides[0].score, 0);
  assert.equal(m.sides[1].score, 0);
});

test('REND：NOVA 下一張牌延遲 0.25 秒，消費一次即歸零', () => {
  const a = make({ pets: ['REND'] }), b = make();
  a.sides[1].delayBonus = 0.25;
  const tracks = ['A', 'S', 'D'];
  for (let i = 0; i < 40 && a.sides[1].delayBonus; i++) {
    a.ai.onDeal(tracks[i % 3], i, i * 0.1);
    b.ai.onDeal(tracks[i % 3], i, i * 0.1);
  }
  assert.equal(a.sides[1].delayBonus, 0, '出手後歸零');
  assert.equal(a.sides[1].pending.length, b.sides[1].pending.length, '出手次數相同');
  const diffs = a.sides[1].pending.map((p, i) => p.t - b.sides[1].pending[i].t);
  assert.equal(diffs.filter((d) => Math.abs(d - 0.25) < 1e-9).length, 1, '只有一張牌被延遲 0.25 秒');
  assert.ok(diffs.every((d) => Math.abs(d) < 1e-9 || Math.abs(d - 0.25) < 1e-9), '其餘牌不受影響');
});

test('REND Lv2／Lv3：延遲 +0.05／+0.10 秒', () => {
  for (const [level, amount] of [[2, 0.3], [3, 0.35]]) {
    const m = make({ pets: [{ id: 'REND', level }] });
    m.advance(at(48));
    assert.equal(m.sides[1].delayBonus, amount, `Lv${level}`);
    assert.equal(petsOf(m)[0].level, level);
  }
});

test('REND：沒出手就不消費（delayBonus 保留）', () => {
  const m = make({ pets: ['REND'] });
  m.advance(at(48));
  assert.equal(m.sides[1].delayBonus, 0.25);
  m.advance(at(60));
  assert.equal(m.sides[1].delayBonus, 0.25);
});

// ---- SCORCH（灼痕）----
test('SCORCH：每 64 步讓下一次施法多耗 12 能量，3 次用完', () => {
  const m = make({ pets: ['SCORCH'] });
  m.sides[1].energy = 100;
  const ev = eventsOf(m);
  for (const s of [63, 64, 128, 192, 256]) m.advance(at(s));
  const acts = ev.filter((e) => e.type === 'petAct');
  assert.equal(acts.length, 3);
  assert.deepEqual(acts.map((a) => a.cleared), ['CASTCOST', 'CASTCOST', 'CASTCOST']);
  assert.deepEqual(acts.map((a) => a.amount), [12, 12, 12]);
  assert.equal(petsOf(m)[0].uses, 3);
  assert.equal(m.sides[1].energy, 100, '設定時不扣能量');
});

test('SCORCH：下一次施法扣 cost + 12，消費一次即歸零', () => {
  const m = make({ pets: ['SCORCH'] });
  m.sides[1].energy = 100;
  m.advance(at(64));
  assert.equal(m.sides[1].castCostBonus, 12);
  m.input(1, { type: 'queueCast', id: 'FOG', t: 0, at: 64 }, 0);
  assert.equal(m.sides[1].energy, 100 - 25 - 12);
  assert.equal(m.sides[1].castCostBonus, 0);
  assert.equal(m.sides[1].cast && m.sides[1].cast.id, 'FOG');
});

test('SCORCH Lv2／Lv3：額外消耗 14／16', () => {
  for (const [level, amount] of [[2, 14], [3, 16]]) {
    const m = make({ pets: [{ id: 'SCORCH', level }] });
    m.sides[1].energy = 100;
    m.advance(at(64));
    assert.equal(m.sides[1].castCostBonus, amount, `Lv${level}`);
  }
});

test('SCORCH：NOVA 沒能量時不扣次數，等下一個間隔', () => {
  const m = make({ pets: ['SCORCH'] });
  m.sides[1].energy = 0;
  const ev = eventsOf(m);
  m.advance(at(64));
  assert.equal(petsOf(m)[0].uses, 0);
  assert.equal(petsOf(m)[0].nextAt, 128);
  m.sides[1].energy = 50;
  m.advance(at(128));
  assert.equal(petsOf(m)[0].uses, 1);
  assert.equal(m.sides[1].castCostBonus, 12);
  assert.equal(ev.filter((e) => e.type === 'petAct').length, 1);
});

// ---- 疊加與共鳴 ----
test('同為攻（NOCT＋REND）：各自 ×0.75，觸發時 NOVA 額外 −4 能量', () => {
  const m = make({ pets: ['NOCT', 'REND'] });
  m.sides[1].energy = 100;
  const ev = eventsOf(m);
  m.advance(at(32));
  let act = ev.filter((e) => e.type === 'petAct');
  assert.equal(act.length, 1);
  assert.equal(act[0].id, 'NOCT');
  assert.equal(act[0].amount, 12, '16 × 0.75');
  assert.equal(m.sides[1].energy, 100 - 12 - 4, '吸取＋共鳴');
  m.advance(at(48));
  act = ev.filter((e) => e.type === 'petAct');
  assert.equal(act.length, 2);
  assert.equal(act[1].id, 'REND');
  assert.equal(act[1].amount, 0.19, '0.25 × 0.75 取到小數第二位');
  assert.equal(m.sides[1].energy, 100 - 12 - 4 - 4, 'REND 只共鳴 −4，不扣延遲能量');
});

test('一守一攻（LUME＋REND）：各自 100%，沒有共鳴', () => {
  const m = make({ pets: ['LUME', 'REND'] });
  m.sides[1].energy = 100;
  const ev = eventsOf(m);
  m.advance(at(48));
  const act = ev.filter((e) => e.type === 'petAct');
  assert.equal(act.length, 1);
  assert.equal(act[0].amount, 0.25);
  assert.equal(m.sides[1].energy, 100, '沒有共鳴');
  m.cast(1, 0, 'FOG', at(49));
  assert.equal(m.sides[0].fogUntil, 0, '流明照常解除');
  assert.equal(petsOf(m)[0].uses, 1);
});

test('同為攻（SCORCH＋REND）：額外消耗 ×0.75 取整、延遲 ×0.75', () => {
  const m = make({ pets: ['SCORCH', 'REND'] });
  m.sides[1].energy = 100;
  m.advance(at(48));
  assert.equal(m.sides[1].delayBonus, 0.19);
  assert.equal(m.sides[1].energy, 96, 'REND 共鳴 −4');
  m.advance(at(64));
  assert.equal(m.sides[1].castCostBonus, 9, '12 × 0.75');
  assert.equal(m.sides[1].energy, 92, 'SCORCH 共鳴 −4');
});

// ---- 模式限制與重現 ----
test('雙人局不觸發攻擊型寵物', () => {
  const m = make({ pets: ['REND', 'SCORCH'], p2: true });
  const ev = eventsOf(m);
  m.advance(at(64));
  assert.equal(m.sides[1].delayBonus, undefined);
  assert.equal(m.sides[1].castCostBonus, undefined);
  assert.equal(ev.some((e) => e.type === 'petAct'), false);
});

test('同一個 init 可重現：兩隻攻擊型只由規則推進改變', () => {
  const a = make({ pets: ['REND', 'SCORCH'] }), b = make({ pets: ['REND', 'SCORCH'] });
  [48, 64, 96, 128].forEach((s) => { a.advance(at(s)); b.advance(at(s)); });
  assert.deepEqual(a.snapshot().sides[0].pets, b.snapshot().sides[0].pets);
  assert.equal(a.sides[1].delayBonus, b.sides[1].delayBonus);
  assert.equal(a.sides[1].castCostBonus, b.sides[1].castCostBonus);
});
