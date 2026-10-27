// W11：流明（解除型寵物）的引擎規則。只測規則，不測 UI。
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
require('../charts/full.js');
const chart = BA.charts.full;
const STEP = 60 / chart.bpm / 4;

function make({ pet = null, novaOn = true, p2 = false } = {}) {
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 7 });
  env.deck = () => BA.buildDeck({ seed: 7, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  const init = p2 ? { side: { loadout: [] }, p2: { loadout: [] } } : { side: { loadout: [] }, nova: { on: novaOn } };
  if (pet) init.side.pet = pet;
  return BA.createMatch({ env, init });
}
const at = (st) => st * STEP;
const eventsOf = (m) => { const a = []; m.on((e) => a.push(e)); return a; };

test('沒裝備寵物：NOVA 的 FOG 照常生效，狀態沒有 pet 欄位', () => {
  const m = make();
  const ev = eventsOf(m);
  m.cast(1, 0, 'FOG', 0);
  const S = m.sides[0];
  assert.equal(S.fogUntil, 16);
  assert.equal('pet' in S, false);
  assert.equal(ev.some((e) => e.type === 'petAct'), false);
  assert.equal('pet' in m.snapshot().sides[0], false); // 既有 golden 的狀態快照不變
});

test('流明解除 FOG：清效果、計次、進入 32 步冷卻、不改免疫時間', () => {
  const m = make({ pet: 'LUME' });
  const ev = eventsOf(m);
  m.cast(1, 0, 'FOG', 0);
  const S = m.sides[0];
  assert.equal(S.fogUntil, 0);
  assert.deepEqual(S.pet, { id: 'LUME', cdUntil: 32, uses: 1 });
  assert.equal(S.immuneUntil, 32); // applyControl 原本的 16 步效果＋16 步免疫；流明不另外給免疫
  const pet = ev.find((e) => e.type === 'petAct');
  assert.deepEqual(pet, { type: 'petAct', side: 0, id: 'LUME', cleared: 'FOG', uses: 1, left: 0 });
  const iCast = ev.findIndex((e) => e.type === 'cast');
  const iPet = ev.findIndex((e) => e.type === 'petAct');
  const iHud = ev.findIndex((e) => e.type === 'hud');
  assert.ok(iCast >= 0 && iCast < iPet && iPet < iHud, `event order ${ev.map((e) => e.type).join(',')}`);
});

test('冷卻中不觸發；次數用完後不再觸發（每場 1 次）', () => {
  const m = make({ pet: 'LUME' });
  m.sides[0].pet = { id: 'LUME', cdUntil: 32, uses: 0 }; // 模擬冷卻中（還沒用掉次數）
  m.cast(1, 0, 'FOG', at(0)); // 冷卻中（0 < 32）：照常生效，不扣次數
  assert.equal(m.sides[0].pet.uses, 0);
  assert.equal(m.sides[0].fogUntil, 16);
  m.cast(1, 0, 'FOG', at(32)); // 冷卻結束（第一次的免疫也到 32）：唯一 1 次用掉
  assert.equal(m.sides[0].pet.uses, 1);
  assert.deepEqual(m.sides[0].pet, { id: 'LUME', cdUntil: 64, uses: 1 });
  assert.equal(m.sides[0].fogUntil, 0);
  m.cast(1, 0, 'FOG', at(64)); // 次數用完：照常生效
  assert.equal(m.sides[0].pet.uses, 1);
  assert.equal(m.sides[0].fogUntil, 80);
});

test('LOCK：兩條軌一起解除', () => {
  const m = make({ pet: 'LUME' });
  m.sides[1].levels = { LOCK: 3 };
  m.sides[1].branches = { LOCK: 'lanes' };
  m.world.tracks.A.active = true; m.world.tracks.S.active = true; m.world.tracks.D.active = true;
  m.cast(1, 0, 'LOCK', 0, 'A');
  assert.equal(m.sides[0].lock, null);
  assert.equal(m.sides[0].pet.uses, 1);
});

test('REVERSE：清掉反轉，免疫時間保持原本規則', () => {
  const m = make({ pet: 'LUME' });
  m.cast(1, 0, 'REVERSE', 0);
  assert.equal(m.sides[0].reverseUntil, 0);
  assert.equal(m.sides[0].immuneUntil, 32);
  assert.equal(m.sides[0].pet.uses, 1);
});

test('FAKE：清掉假牌，且不補控制免疫', () => {
  const m = make({ pet: 'LUME' });
  const ev = eventsOf(m);
  m.cast(1, 0, 'FAKE', 0);
  assert.equal(m.sides[0].fakeLeft, 0);
  assert.equal(m.sides[0].immuneUntil, 0);
  assert.equal(ev.find((e) => e.type === 'petAct').cleared, 'FAKE');
  assert.equal(m.sides[0].pet.uses, 1);
});

test('SKIM／STEAL 不觸發流明', () => {
  for (const id of ['SKIM', 'STEAL']) {
    const m = make({ pet: 'LUME' });
    const ev = eventsOf(m);
    m.cast(1, 0, id, 0);
    assert.equal(m.sides[0].pet.uses, 0, id);
    assert.equal(ev.some((e) => e.type === 'petAct'), false, id);
  }
});

test('控制剩 ≤ 4 步就不浪費次數（FAKE 例外：只看還有沒有假牌）', () => {
  const m = make({ pet: 'LUME' });
  m.sides[0].growth = { talent: { controlResistPct: 0.75 } }; // FOG 16 → 4 步
  m.cast(1, 0, 'FOG', 0);
  assert.equal(m.sides[0].fogUntil, 4);
  assert.equal(m.sides[0].pet.uses, 0);
  assert.equal(m.sides[0].pet.cdUntil, 0);
  // FAKE 不受 4 步限制（fakeLeft 是張數）；等 FOG 的免疫（到第 20 步）結束再放
  m.cast(1, 0, 'FAKE', at(20));
  assert.equal(m.sides[0].fakeLeft, 0);
  assert.equal(m.sides[0].pet.uses, 1);
});

test('雙人局（沒有 NOVA）不觸發', () => {
  const m = make({ pet: 'LUME', p2: true });
  const ev = eventsOf(m);
  m.cast(1, 0, 'FOG', 0);
  assert.equal(m.sides[0].pet.uses, 0);
  assert.equal(m.sides[0].fogUntil, 16);
  assert.equal(ev.some((e) => e.type === 'petAct'), false);
});

test('同一個 init 可重現：寵物狀態只由規則推進改變', () => {
  const a = make({ pet: 'LUME' }), b = make({ pet: 'LUME' });
  a.cast(1, 0, 'FOG', 0); b.cast(1, 0, 'FOG', 0);
  assert.deepEqual(a.snapshot().sides[0].pet, b.snapshot().sides[0].pet);
});
