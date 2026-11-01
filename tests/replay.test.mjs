// W10c1：單人局回放（src/replay.js）——卡表與 index.html 同步、固定格點重播的確定性、竄改偵測、規則版本檢查。
// 真瀏覽器錄製 → 頁面內／Node 重播一致，見 tests/browser/replay.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js'); require('../src/chart.js'); require('../src/deal.js'); require('../src/judge.js'); require('../src/layers.js');
require('../src/engine/schedule.js'); require('../src/engine/match.js'); require('../src/engine/novaAi.js');
require('../src/timesync.js'); require('../src/net.js'); require('../src/replay.js');
require('../charts/full.js'); require('../charts/night.js');
const BA = globalThis.BA;

test('掉落卡表與 index.html 的 ABIL（順序、稀有度）一致、權重與 WEIGHTS.drop 一致', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const block = html.slice(html.indexOf('const ABIL = {'), html.indexOf('};', html.indexOf('const ABIL = {')));
  const rows = [...block.matchAll(/^\s{2}([A-Z]+):\s*\{[^\n]*?rar: '([CRL])'/gm)].map((m) => [m[1], m[2]]);
  assert.deepEqual(BA.ABIL_RARITY, rows);
  const w = html.match(/drop:\s*\{ C: (\d+), R: (\d+), L: (\d+) \}/);
  assert.deepEqual(BA.DROP_WEIGHTS, { C: +w[1], R: +w[2], L: +w[3] });
});

// 用固定格點推進「錄」一場（bot 看牌拍牌、定期用卡，輸入時刻與推進節奏刻意不對齊），回傳回放
function record({ chart = 'night', seed = 11, nova = 'hard', cadence = () => 0.025, s0 = 3.217, pet = null, ult = false } = {}) {
  const np = BA.novaProfile(nova);
  const rep = { v: 1, cfg: BA.cfgHash(), chart, seed, kind: 'match', s0, laneGapMs: np.laneGapMs, maxEmptyMs: np.maxEmptyMs, dropChance: BA.CONFIG.dropChance,
    loadout: ['OVERDRIVE', 'FOG', 'LOCK'], levels: {}, branches: {}, growth: null, novaOn: true,
    ai: { skill: np.skill, castChance: np.castChance, harmChance: np.harmChance, delayMin: np.delayMin, delayMax: np.delayMax }, nova, energy: 100, inputs: [] };
  if (pet) rep.pet = pet; // W11：只有帶寵物的回放才有這個欄位
  const b = BA.buildSoloMatch(rep), m = b.match, d = b.driver, S = b.env.step();
  const end = s0 + b.env.totalSteps * S + 3;
  let a = seed >>> 0; const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const seen = new Set(), plan = [];
  for (let now = s0; now < end && !m.world.ended; now += cadence()) {
    d.advanceTo(now);
    const me = m.sides[0];
    for (const id of BA.MATCH_TRACK_IDS) { const c = me.tops[id]; if (c && !seen.has(c) && m.world.tracks[id].active) { seen.add(c); if (m.cardIsTarget(c, me.prevs[id]) && !c.trap) plan.push([now + 0.4 + rnd() * 0.5, id]); } }
    if (rnd() < 0.004) plan.push([now + 0.05, String(Math.floor(rnd() * 3))]);
    if (ult && me.ult && !me.ult.used && me.ult.g >= BA.CONFIG.ult.max && !plan.some((p) => p[1] === 'U')) plan.push([now + 0.03, 'U']); // W14c：集滿就放
    plan.sort((x, y) => x[0] - y[0]);
    while (plan.length && plan[0][0] <= now) {
      const [, code] = plan.shift();
      const ms = d.ms(now - 0.012); // 模擬輸入延遲補償：時間戳比當下早一點
      rep.inputs.push([ms, code, d.grid]);
      m.input(0, BA.replayAct(code), d.at(ms));
    }
  }
  d.advanceTo(end);
  rep.result = { score: m.sides[0].score, maxCombo: m.sides[0].maxCombo, hits: m.sides[0].hits, nova: m.sides[1].score };
  return rep;
}
const pick = (r) => ({ score: r.me.score, maxCombo: r.me.maxCombo, hits: r.me.hits, nova: r.nova.score });

test('錄製與重播逐位元一致（含 NOVA、施法、不同推進節奏錄製）', () => {
  for (const [chart, seed, cadence] of [['night', 11, () => 0.025], ['full', 4242, () => 1 / 60], ['night', 777, (() => { let x = 1; return () => { x = (x * 48271) % 2147483647; return 0.005 + (x / 2147483647) * 0.035; }; })()]]) {
    const rep = record({ chart, seed, cadence });
    assert.ok(rep.inputs.length > 30, `${chart}/${seed}: 有輸入 ${rep.inputs.length}`);
    const r = BA.replaySolo(JSON.parse(JSON.stringify(rep)));
    assert.deepEqual(pick(r), rep.result, `${chart}/${seed}`);
    assert.ok(r.events.some((e) => e.type === 'castQueued'), '有施法');
  }
});

test('W11：帶流明的回放會重建同一隻寵物，解除事件與錄製時一致', () => {
  const rep = record({ seed: 31, pet: 'LUME' });
  assert.equal(rep.pet, 'LUME');
  const r = BA.replaySolo(JSON.parse(JSON.stringify(rep)));
  assert.deepEqual(pick(r), rep.result);
  const acts = r.events.filter((e) => e.type === 'petAct');
  assert.ok(acts.length > 0, 'LUME 要在回放中觸發');
  assert.equal(r.match.sides[0].pet.id, 'LUME');
  assert.deepEqual(r.match.sides[0].pet.uses, acts.length); // 每次解除都計次
  // 沒有 pet 欄位的舊回放：不建立 side.pet，也不會出現 petAct
  const old = JSON.parse(JSON.stringify(rep)); delete old.pet;
  const r2 = BA.replaySolo(old);
  assert.equal('pet' in r2.match.sides[0], false);
  assert.equal(r2.events.some((e) => e.type === 'petAct'), false);
});

test('W12c：帶等級的寵物回放會保留等級與升級效果', () => {
  const rep = record({ seed: 31, pet: { id: 'LUME', level: 3 } });
  assert.deepEqual(rep.pet, { id: 'LUME', level: 3 });
  const r = BA.replaySolo(JSON.parse(JSON.stringify(rep)));
  assert.deepEqual(pick(r), rep.result);
  assert.equal(r.match.sides[0].pet.id, 'LUME');
  assert.equal(r.match.sides[0].pet.level, 3);
  const acts = r.events.filter((e) => e.type === 'petAct');
  assert.ok(acts.length > 0, 'LUME 要在回放中觸發');
  assert.ok(acts.every((e) => e.refund === 8), 'Lv3 每次解除回 8 能量');
});

test('竄改一筆輸入（時間或動作），重播結果就不同', () => {
  const rep = record({ seed: 21 });
  const hit = rep.inputs.findIndex((x) => /^[ASDF]$/.test(x[1]));
  const t2 = JSON.parse(JSON.stringify(rep)); t2.inputs[hit][1] = t2.inputs[hit][1] === 'A' ? 'S' : 'A';
  const t3 = JSON.parse(JSON.stringify(rep)); t3.inputs.splice(hit, 1);
  assert.notDeepEqual(pick(BA.replaySolo(t2)), rep.result);
  assert.notDeepEqual(pick(BA.replaySolo(t3)), rep.result);
});

test('規則版本不同就拒絕重播', () => {
  const rep = record({ seed: 5 });
  rep.cfg = 'deadbeef';
  assert.throws(() => BA.replaySolo(rep), /規則版本不同/);
});

test('動作碼往返', () => {
  for (const a of [{ type: 'slap', track: 'D' }, { type: 'harmony' }, { type: 'ability', i: 2 }]) assert.deepEqual(BA.replayAct(BA.replayCode(a)), a);
});

test('W14c：帶 Lv3 寵物、放了奧義的局，錄製與重播逐位元一致（碼 U）', () => {
  for (const [pet, seed] of [[{ id: 'LUME', level: 3 }, 21], [{ id: 'NOCT', level: 3 }, 22]]) {
    const rep = record({ chart: 'full', seed, nova: 'hell', pet, ult: true });
    assert.ok(rep.inputs.some((x) => x[1] === 'U'), `${pet.id}: 有放奧義`);
    const r = BA.replaySolo(JSON.parse(JSON.stringify(rep)));
    assert.deepEqual(pick(r), rep.result, pet.id);
    assert.ok(r.events.some((e) => e.type === 'ultLand'), `${pet.id}: 重播時奧義也落地`);
  }
});
