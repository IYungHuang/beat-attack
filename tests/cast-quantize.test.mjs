// W6e2 步驟 5–6：施法預告 1 拍＋量化到下一小節開頭（雙方）、控制效果上限＋16 步免疫。Node 測試（引擎＋novaAi，無 DOM）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/config.js');
['chart', 'deal', 'judge', 'layers'].forEach((m) => require(`../src/${m}.js`));
['match', 'schedule', 'novaAi'].forEach((m) => require(`../src/engine/${m}.js`));
require('../charts/full.js');
const chart = BA.charts.full;

function mk(seed, loadout = []) {
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const deck = BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed });
  env.deck = () => deck;
  const m = BA.createMatch({ env, loadout, init: { ai: { skill: 0.9, castChance: 1, delayMin: 0.1, delayMax: 0.2, harmChance: 0.5 }, nova: { on: true } } });
  const STEP = env.step();
  const log = [];
  let step = 0, cur = 0;
  m.on((e) => log.push({ e, step: Math.floor(cur / STEP + 1e-6) }));
  const go = (n, each) => {
    for (const end = step + n; step < end; step++) {
      const t = step * STEP;
      BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step, t, novaOn: true, push: (e) => env.q.push(e) });
      for (let k = 0; k < 4; k++) { cur = t + k * STEP / 4; m.advance(cur); if (each) each(step, k); }
    }
  };
  return { m, env, STEP, log, go, step: () => step, now: () => cur };
}

test('W6e2: NOVA 施法在第 4 拍決策、預告 ≥1 拍、在小節開頭生效', () => {
  for (const seed of [1, 2, 3]) {
    const { log, go } = mk(seed);
    go(48 * 16);
    const queued = log.filter((x) => x.e.type === 'castQueued' && x.e.side === 1);
    assert.ok(queued.length > 0, 'castChance 1 應該會施法');
    for (const { e, step } of queued) {
      assert.equal(e.at % 16, 0, '生效步在小節開頭');
      assert.equal(step % 16, 12, 'NOVA 在第 4 拍決策');
      assert.ok(e.at - step >= 4, '預告至少 1 拍');
      if (e.id === 'LOCK') assert.ok(BA.MATCH_TRACK_IDS.includes(e.lane), 'LOCK 預告目標軌');
    }
    for (const { e, step } of log.filter((x) => x.e.type === 'cast' && x.e.from === 1 && !x.e.reflected)) {
      assert.equal(step % 16, 0, `NOVA ${e.id} 在小節開頭結算`);
    }
  }
});

test('W6e2: 同一目標同時最多 1 個控制效果、結束後 16 步免疫', () => {
  for (const seed of [1, 2, 3, 4]) {
    const { m, log, go } = mk(seed);
    go(64 * 16);
    const hits = log.filter((x) => x.e.type === 'cast' && x.e.to === 0 && x.e.result === 'hit' && BA.CONFIG.controlFx.includes(x.e.id)).map((x) => x.step);
    for (let i = 1; i < hits.length; i++) assert.ok(hits[i] - hits[i - 1] >= 32, `seed ${seed}: 控制間隔 ${hits[i] - hits[i - 1]} 步（FOG/LOCK 16＋免疫 16）`);
    assert.ok(m.sides[0].immuneUntil >= 0);
  }
});

test('W6e2: 玩家施法排入下一小節；距小節頭 <1 拍再延一小節；排隊中不能再施；免疫中拒絕不扣能量', () => {
  const { m, log, go, step, now } = mk(5, ['FOG', 'LOCK']);
  go(16 * 4 + 2); // 第 4 小節第 2 步
  m.sides[0].energy = 100;
  m.input(0, { type: 'ability', i: 0 }, now());
  const q = log.filter((x) => x.e.type === 'castQueued' && x.e.side === 0).pop();
  assert.equal(q.e.at, 80);
  const e0 = m.sides[0].energy;
  m.input(0, { type: 'ability', i: 1 }, now());
  assert.equal(m.sides[0].energy, e0, '排隊中再施 → 拒絕、不扣能量');
  assert.ok(log.some((x) => x.e.type === 'ability' && x.e.ok === false && x.e.reason === 'queued'));
  go(80 - step() + 1);
  assert.ok(log.some((x) => x.e.type === 'cast' && x.e.from === 0 && x.e.id === 'FOG' && x.e.result === 'hit' && x.step === 80));
  // NOVA 受 FOG 中：LOCK 在排隊時就能預知被擋 → 拒絕不扣能量
  m.sides[0].energy = 100;
  m.input(0, { type: 'ability', i: 1 }, now());
  assert.equal(m.sides[0].energy, 100);
  assert.ok(log.some((x) => x.e.type === 'ability' && x.e.ok === false && x.e.reason === 'immune'));
  // 免疫結束後（80+16+16=112）可再施；距小節頭 <1 拍 → 延一小節
  go(112 + 14 - step()); // 最後推進到第 125 步
  m.input(0, { type: 'ability', i: 1 }, now());
  const q2 = log.filter((x) => x.e.type === 'castQueued' && x.e.side === 0).pop();
  assert.equal(q2.e.at, 144, '第 125 步施放 → 距下一小節只剩 3 步 → 再延一小節');
});
