// W9a：引擎支援 3～4 個人類 side（init.humans）。兩人局（init.p2）逐位元不變由 two-player-golden.test.mjs 守住。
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
const L = (...ids) => ({ loadout: ids });

// seats＝座位 1 起的人類 side 設定；l1＝座位 0 的卡組
function mk({ l1 = ['TIMESTOP', 'MIRROR', 'FOG'], seats = [L('ABSORB', 'MIRROR', 'FOG'), L('FOG', 'SKIM', 'STEAL')], seed = 7 } = {}) {
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const deck = BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed });
  env.deck = () => deck;
  const m = BA.createMatch({ env, loadout: l1, init: { world: { dealPlan: plan }, humans: seats } });
  const S = env.step();
  const at = (st) => st * S + S / 2;
  let next = 0;
  const run = (upTo) => {
    const ev = [];
    for (; next <= upTo; next++) {
      BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step: next, t: next * S, novaOn: false, push: (e) => m.enqueue(e) });
      ev.push(...m.advance(at(next)));
    }
    return ev;
  };
  return { m, sides: m.sides, at, run, plan, env, seed };
}
const castRes = (ev) => ev.filter((e) => e.type === 'cast').map((e) => [e.from, e.to, e.id, e.result]);
const activeIds = (m) => BA.MATCH_TRACK_IDS.filter((id) => m.world.tracks[id].active);

test('init.humans：3 個人類 side、沒有 NOVA 控制器', () => {
  const { m, sides } = mk();
  assert.equal(sides.length, 3);
  assert.ok(sides.every((s) => s.kind === 'human'));
  assert.ok(sides.slice(1).every((s) => s.on));
  assert.equal(m.twoPlayer, true);
  assert.equal(m.humans, 3);
  assert.equal(m.ai, null);
  assert.deepEqual(sides[2].loadout, ['FOG', 'SKIM', 'STEAL']);
});

test('init.humans 4 人；init.p2 與 init.humans:[p2] 等價', () => {
  const four = mk({ seats: [L('FOG'), L('FOG'), L('FOG')] });
  assert.equal(four.sides.length, 4); assert.equal(four.m.humans, 4);
  const a = mk({ seats: [L('ABSORB', 'MIRROR', 'FOG')] });
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const deck = BA.buildDeck({ seed: 7, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 7 }); env.deck = () => deck;
  const b = BA.createMatch({ env, loadout: ['TIMESTOP', 'MIRROR', 'FOG'], init: { world: { dealPlan: plan }, p2: L('ABSORB', 'MIRROR', 'FOG') } });
  assert.deepEqual(JSON.parse(JSON.stringify(a.sides)), JSON.parse(JSON.stringify(b.sides)));
  assert.equal(a.m.humans, 2); assert.equal(b.humans, 2);
});

test('鏡像牌堆：同一步每個人類 side 收到同一張基礎牌', () => {
  const { m, sides, run } = mk({ seats: [L('FOG'), L('FOG'), L('FOG')] });
  const ev = run(16 * 8);
  const per = [0, 1, 2, 3].map((i) => ev.filter((e) => e.type === 'deal' && e.side === i).map((e) => e.track + ':' + e.step));
  assert.ok(per[0].length > 10);
  for (let i = 1; i < 4; i++) assert.deepEqual(per[i], per[0], `side ${i} deals`);
  for (const id of activeIds(m)) for (let i = 1; i < 4; i++) assert.equal(sides[i].tops[id].base, sides[0].tops[id].base, `track ${id} side ${i}`);
});

test('各自計分：第 3 席拍中只加第 3 席的分數，事件標 side 2', () => {
  const { m, sides, run } = mk();
  run(16 * 8);
  const id = activeIds(m).find((k) => m.cardIsTarget(sides[2].tops[k], sides[2].prevs[k]) && !sides[2].tops[k].slapped);
  assert.ok(id, 'side 2 has a target card');
  const ev = m.input(2, { type: 'slap', track: id }, sides[2].tops[id].t0 + 0.2);
  assert.equal(ev.find((e) => e.type === 'slapResult').side, 2);
  assert.ok(sides[2].score > 0 && sides[2].combo === 1);
  assert.equal(sides[0].score + sides[1].score, 0);
  assert.equal(sides[0].tops[id].slapped, false);
});

test('targetOf：兩個 side＝對面；三個以上＝分數最高的對手（不打自己）', () => {
  const two = mk({ seats: [L('FOG')] });
  assert.equal(two.m.targetOf(0), 1); assert.equal(two.m.targetOf(1), 0);
  const { m, sides } = mk({ seats: [L('FOG'), L('FOG'), L('FOG')] });
  sides[2].score = 500; sides[1].score = 300;
  assert.deepEqual([0, 1, 2, 3].map((i) => m.targetOf(i)), [2, 2, 1, 2], '第 3 席領先：別人都打它；它自己打第 2 名');
  sides[0].score = 900;
  assert.deepEqual([0, 1, 2, 3].map((i) => m.targetOf(i)), [2, 0, 0, 0], '第 1 席領先');
});

test('Q-K1 同分：由種子決定的隨機，可重播；不同步數會分散到各個同分對手', () => {
  const a = mk({ seats: [L('FOG'), L('FOG'), L('FOG')] }), b = mk({ seats: [L('FOG'), L('FOG'), L('FOG')] });
  const picks = (x, from) => { const out = []; for (let st = 0; st < 200; st += 4) { x.run(st); out.push(x.m.targetOf(from, undefined, x.at(st))); } return out; };
  assert.deepEqual(picks(a, 0), picks(b, 0), '同一種子、同一步數：結果相同');
  const set = new Set(picks(mk({ seats: [L('FOG'), L('FOG'), L('FOG')] }), 0));
  assert.deepEqual([...set].sort(), [1, 2, 3], '三個同分對手都有機會被選到');
  const other = mk({ seats: [L('FOG'), L('FOG'), L('FOG')], seed: 8 });
  assert.notDeepEqual(picks(other, 0), picks(mk({ seats: [L('FOG'), L('FOG'), L('FOG')] }), 0), '不同種子：序列不同');
  const x = mk({ seats: [L('FOG'), L('FOG'), L('FOG')] });
  for (let st = 0; st < 100; st += 4) { x.run(st); assert.notEqual(x.m.targetOf(2, undefined, x.at(st)), 2); }
});

test('Q-K8 領先者被控制後，控制卡改打沒被擋住的最高分對手；全部被擋住才拒絕且不扣能量', () => {
  const { m, sides, run, at } = mk({ l1: ['FOG'], seats: [L('FOG'), L('FOG')] });
  run(16 * 2 + 2);
  sides[3 - 1].score = 900; sides[1].score = 600; sides[2].score = 900; // 第 3 席領先
  m.cast(1, 2, 'FOG', at(16 * 2 + 2)); // 第 2 席先霧化領先者
  assert.ok(sides[2].fogUntil > 16 * 2);
  assert.equal(m.targetOf(0), 2, '沒帶卡 id：只看名次，仍是領先者');
  assert.equal(m.targetOf(0, 'FOG'), 1, '帶控制卡：跳過被擋住的領先者，打第 2 名');
  sides[0].energy = 80;
  const q = m.input(0, { type: 'ability', i: 0 }, at(16 * 2 + 3)).find((e) => e.type === 'castQueued');
  assert.equal(q.to, 1);
  // 全部被擋住：第 2 席也被控制 → 拒絕、不扣能量
  sides[0].castQ = null; sides[0].energy = 80;
  m.cast(2, 1, 'FOG', at(16 * 2 + 4));
  const ev = m.input(0, { type: 'ability', i: 0 }, at(16 * 2 + 5));
  assert.deepEqual(ev.filter((e) => e.type === 'ability').map((e) => [e.ok, e.reason]), [[false, 'immune']]);
  assert.equal(sides[0].energy, 80);
});

test('Q-K4 STEAL 每個目標每場限 1 次（三個以上）：用過的目標被跳過，全部用過就拒絕', () => {
  const { m, sides, at } = mk({ l1: ['STEAL'], seats: [L('STEAL'), L('FOG')] });
  sides[2].score = 900; sides[1].score = 500;
  assert.equal(m.targetOf(0, 'STEAL'), 2);
  sides.forEach((x) => { x.energy = 80; });
  assert.deepEqual(castRes(m.cast(0, 2, 'STEAL', at(16))), [[0, 2, 'STEAL', 'hit']]);
  assert.equal(m.targetOf(0, 'STEAL'), 1, '第 3 席已被偷過：改打第 2 席');
  assert.equal(m.targetOf(1, 'STEAL'), 0, '另一個人打 STEAL 也不能再偷第 3 席');
  assert.deepEqual(castRes(m.cast(1, 2, 'STEAL', at(17))), [[1, 2, 'STEAL', 'resisted']], '排隊後才發現已被偷過：抵抗、退一半能量');
  assert.equal(sides[1].energy, 80 + Math.floor(A.STEAL.cost / 2));
  m.cast(0, 1, 'STEAL', at(18));
  sides[0].energy = 80;
  const ev = m.input(0, { type: 'ability', i: 0 }, at(19));
  assert.deepEqual(ev.filter((e) => e.type === 'ability').map((e) => [e.ok, e.reason]), [[false, 'stealUsed']]);
  assert.equal(sides[0].energy, 80, '不扣能量');
  assert.equal(m.targetOf(0), 2, '不帶卡 id：只看名次');
});

test('兩個 side 時 STEAL 不受每場限 1 次的影響（兩人局規則不變）', () => {
  const { m, sides, at } = mk({ seats: [L('STEAL')] });
  sides[0].energy = 0; sides[1].energy = 100;
  m.cast(0, 1, 'STEAL', at(16)); m.cast(0, 1, 'STEAL', at(17));
  assert.equal(sides[0].energy, 50); assert.equal(m.world.stolen, undefined);
});

test('施法在排隊當下決定目標；之後名次變了也照排隊時的目標結算', () => {
  const { m, sides, run, at } = mk({ l1: ['FOG'], seats: [L('FOG'), L('FOG')] });
  run(16 * 2 + 2);
  sides[2].score = 800; sides[1].score = 100; sides[0].energy = 80;
  const q = m.input(0, { type: 'ability', i: 0 }, at(16 * 2 + 2)).find((e) => e.type === 'castQueued');
  assert.deepEqual([q.from, q.to, q.id], [0, 2, 'FOG']);
  assert.equal(sides[0].castQ.to, 2);
  sides[1].score = 5000; // 排隊後第 2 席超車
  const ev = run(16 * 3);
  assert.deepEqual(castRes(ev), [[0, 2, 'FOG', 'hit']]);
  assert.ok(sides[2].fogUntil > 16 * 3); assert.equal(sides[1].fogUntil, 0); assert.equal(sides[3] && sides[3].fogUntil, undefined);
});

test('控制免疫是每個目標各自的：被霧化的第 3 席擋掉第 2 席的控制，第 4 席不受影響', () => {
  const { m, sides, at } = mk({ seats: [L('FOG'), L('FOG'), L('FOG')] });
  const st = 16 * 3;
  m.cast(0, 2, 'FOG', at(st));
  assert.ok(sides[2].fogUntil > st);
  const r = castRes(m.cast(1, 2, 'FOG', at(st + 1)));
  assert.deepEqual(r, [[1, 2, 'FOG', 'resisted']], '目標受控中：第二個控制被抵抗');
  assert.equal(castRes(m.cast(1, 3, 'FOG', at(st + 2)))[0][3], 'hit', '另一個目標不受影響');
  assert.ok(sides[3].fogUntil > st);
});

test('反制各自待命：第 3 席的 MIRROR 把第 1 席的干擾反彈回第 1 席，第 2 席沒事', () => {
  const { m, sides, at } = mk({ seats: [L('FOG'), L('MIRROR')] });
  sides[2].energy = 60;
  m.input(2, { type: 'ability', i: 0 }, at(5));
  assert.equal(sides[2].mirror, true); assert.equal(sides[0].mirror, false); assert.equal(sides[1].mirror, false);
  assert.deepEqual(castRes(m.cast(0, 2, 'FOG', at(16 * 3))), [[0, 2, 'FOG', 'reflected'], [2, 0, 'FOG', 'hit']]);
  assert.ok(sides[0].fogUntil > 16 * 3); assert.equal(sides[1].fogUntil, 0);
});

test('STEAL：能量從目標轉給施放者，第三方不變', () => {
  const { m, sides, at } = mk({ seats: [L('FOG'), L('FOG')] });
  sides[0].energy = 10; sides[1].energy = 50; sides[2].energy = 70;
  m.cast(0, 2, 'STEAL', at(16));
  assert.deepEqual(sides.map((s) => s.energy), [35, 50, 45]);
});

test('SKIM：目標得分的 30% 轉給施放竊分的那一方，不是「對面」', () => {
  const { m, sides, run, at } = mk({ seats: [L('FOG'), L('FOG')] });
  run(16 * 8);
  m.cast(1, 2, 'SKIM', at(16 * 8)); // 第 2 席對第 3 席
  assert.deepEqual(sides[2].skim && Object.keys(sides[2].skim).sort(), ['by', 'until']);
  const id = activeIds(m).find((k) => m.cardIsTarget(sides[2].tops[k], sides[2].prevs[k]) && !sides[2].tops[k].slapped);
  assert.ok(id);
  const ev = m.input(2, { type: 'slap', track: id }, sides[2].tops[id].t0 + 0.2);
  const sk = ev.find((e) => e.type === 'skim');
  assert.deepEqual([sk.from, sk.to], [2, 1]);
  assert.ok(sides[1].score > 0, 'skimmer got points'); assert.equal(sides[0].score, 0, 'bystander untouched');
});

test('兩個 side 時竊分不多存欄位（狀態與舊版相同）', () => {
  const { m, sides, at } = mk({ seats: [L('SKIM')] });
  m.cast(0, 1, 'SKIM', at(16));
  assert.deepEqual(Object.keys(sides[1].skim), ['until']);
});

test('TIMESTOP 只凍結施放者：第 1 席略過，其餘三席照常收牌', () => {
  const { m, sides, run, at } = mk({ seats: [L('FOG'), L('FOG'), L('FOG')] });
  run(16 * 4);
  sides[0].energy = 60;
  m.input(0, { type: 'ability', i: 0 }, at(16 * 4 + 1));
  const stop = sides[0].stopUntil;
  const ev = run(stop - 1);
  const skip0 = ev.filter((e) => e.type === 'skip' && e.side === 0).length;
  assert.ok(skip0 > 0);
  for (let i = 1; i < 4; i++) {
    assert.equal(ev.filter((e) => e.type === 'skip' && e.side === i).length, 0);
    assert.equal(ev.filter((e) => e.type === 'deal' && e.side === i).length, skip0, `side ${i} got every skipped card`);
  }
  assert.equal(ev.filter((e) => e.type === 'deal' && e.side === 0).length, 0);
});

test('各席的偽訊號亂數鍵不同：FAKE 只污染目標那一席的牌', () => {
  const { m, sides, run, at } = mk({ seats: [L('FOG'), L('FOG'), L('FOG')] });
  run(16 * 2);
  m.cast(0, 3, 'FAKE', at(16 * 2 + 1));
  assert.equal(sides[3].fakeLeft, 3);
  const ev = run(16 * 6);
  const fake = (i) => ev.filter((e) => e.type === 'deal' && e.side === i && e.card && e.card.overlay === 'FAKE').length;
  assert.ok(fake(3) > 0 && fake(3) <= 3, 'target saw fake cards');
  assert.equal(fake(0) + fake(1) + fake(2), 0, 'others saw none');
  assert.equal(sides[3].fakeLeft, 0);
});

test('各席的個人連線邊緣：只有第 3 席 FORCELINK 時，只有它發出 link 事件', () => {
  const { m, sides, run, at } = mk({ l1: ['FOG'], seats: [L('FOG'), L('FORCELINK')] });
  run(16 * 2 + 2); // 還在譜面非 link 段
  sides[2].energy = 60;
  m.input(2, { type: 'ability', i: 0 }, at(16 * 2 + 2));
  const ev = run(16 * 2 + 6);
  const links = ev.filter((e) => e.type === 'link' && e.on);
  assert.deepEqual(links.map((e) => e.side), [2]);
  assert.equal(sides[2].linkedVis, true); assert.equal(sides[1].linkedVis, false);
});

test('排隊中的施法在曲尾退回能量：每個人類 side 各自處理', () => {
  const { m, sides, at } = mk({ l1: ['FOG'], seats: [L('FOG'), L('FOG')] });
  for (const i of [0, 1, 2]) { sides[i].energy = 60; m.input(i, { type: 'ability', i: 0 }, at(16 * 2 + 2)); assert.ok(sides[i].castQ, `side ${i} queued`); }
  m.feed({ type: 'end', t: 0 }, at(16 * 2 + 3));
  for (const i of [0, 1, 2]) { assert.equal(sides[i].castQ, null); assert.equal(sides[i].energy, 60); }
});

test('座位上限：init.humans 超過 3 個（共 5 個 side）直接丟錯，不會默默少算偽訊號', () => {
  assert.throws(() => mk({ seats: [L('FOG'), L('FOG'), L('FOG'), L('FOG')] }), /最多 3 個/);
});
