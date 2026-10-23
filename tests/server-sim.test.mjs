// W9b 步驟 2：伺服器模擬（server/sim.mjs）——輸入依時間戳排序、遲到丟棄，結果與呼叫節奏、到達順序無關。
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createSim, cleanAct, effectiveD, GRID } from '../server/sim.mjs';
import { createBot } from '../server/bot.mjs';

const LO = [['OVERDRIVE', 'FOG', 'LOCK'], ['TIMESTOP', 'MIRROR', 'FAKE'], ['STEAL', 'REVERSE', 'CLEANSE'], ['SKIM', 'DECOY', 'FOG']];
const sha = (x) => crypto.createHash('sha1').update(x).digest('hex');
const norm = (k, v) => (k === 'base' || k === 'dealPlan' || k === 'sec' ? undefined : v);
const digest = (sim) => sha(JSON.stringify(sim.match.snapshot()) + '|' + JSON.stringify(sim.ranking()) + '|' + sha(JSON.stringify(sim.events, norm)));

// 機器人打一整首（tickMs＝呼叫節奏），回傳 { sim, log }；log＝所有餵進去的輸入
function bots(n, { chartId = 'night', seed = 11, tickMs = 25, p = 0.8, castEvery = 3, upTo = Infinity } = {}) {
  const sim = createSim({ chartId, seed, loadouts: LO.slice(0, n) });
  const list = Array.from({ length: n }, (_, i) => createBot(sim, i, seed, { p, castEvery }));
  const end = Math.min(upTo, sim.totalSteps * sim.stepSec + 3);
  for (let T = 0; T <= end && !sim.ended; T += tickMs / 1000) {
    const ev = sim.runTo(T);
    list.forEach((b) => b.think(ev));
  }
  return { sim, log: list.flatMap((b) => b.sent) };
}
// 把同一份輸入餵進新模擬（可換節奏、換到達順序）
function replay(n, log, { chartId = 'night', seed = 11, tickMs = 25, shuffle = false } = {}) {
  const sim = createSim({ chartId, seed, loadouts: LO.slice(0, n) });
  const items = log.map((x, i) => ({ ...x, i }));
  if (shuffle) items.sort((a, b) => ((a.i * 2654435761) >>> 0) - ((b.i * 2654435761) >>> 0));
  // 到達順序打亂時，每筆在「歌曲時間 t 前 100 ms」才餵（不會遲到），其餘照節奏
  const byT = items.slice().sort((a, b) => a.t - b.t || a.i - b.i);
  let k = 0;
  const end = sim.totalSteps * sim.stepSec + 3;
  for (let T = 0; T <= end && !sim.ended; T += tickMs / 1000) {
    while (k < byT.length && byT[k].t - 0.1 <= T) { const x = byT[k++]; assert.equal(sim.feed(x.seat, x.t, x.a), 'ok'); }
    sim.runTo(T);
  }
  return sim;
}

test('cleanAct：只收三種動作，欄位要合法', () => {
  assert.deepEqual(cleanAct({ type: 'slap', track: 'A', junk: 1 }), { type: 'slap', track: 'A' });
  assert.deepEqual(cleanAct({ type: 'ability', i: 2 }), { type: 'ability', i: 2 });
  assert.deepEqual(cleanAct({ type: 'harmony' }), { type: 'harmony' });
  for (const bad of [null, 5, {}, { type: 'slap' }, { type: 'slap', track: 'Z' }, { type: 'ability', i: 3 }, { type: 'ability', i: 1.5 }, { type: 'ability', i: '1' }, { type: 'cast' }]) assert.equal(cleanAct(bad), null, JSON.stringify(bad));
});

test('effectiveD：依曲速限制上限（180 BPM 約 333 ms 提前量）', () => {
  assert.equal(effectiveD(120, 250), 250);
  assert.ok(effectiveD(180, 250) < 250 && effectiveD(180, 250) >= 50);
  assert.equal(effectiveD(180, 250), 4 * (60 / 180 / 4) * 1000 - 100);
  assert.equal(effectiveD(300, 250), 100);
  assert.equal(effectiveD(400, 250), 50, '下限');
});

test('feed：座位、時間、動作不合法回 bad；已推進過的時間回 late 並記錄', () => {
  const sim = createSim({ chartId: 'night', seed: 3, loadouts: LO.slice(0, 3) });
  sim.runTo(10);
  assert.equal(sim.feed(3, 11, { type: 'harmony' }), 'bad');
  assert.equal(sim.feed(-1, 11, { type: 'harmony' }), 'bad');
  assert.equal(sim.feed(0, NaN, { type: 'harmony' }), 'bad');
  assert.equal(sim.feed(0, 11, { type: 'nope' }), 'bad');
  assert.equal(sim.feed(0, 9.99, { type: 'harmony' }), 'late');
  assert.equal(sim.feed(0, 10, { type: 'harmony' }), 'late', '剛好等於已處理格點也算遲到');
  assert.equal(sim.feed(0, 10 + GRID, { type: 'harmony' }), 'ok');
  assert.equal(sim.stats.late.length, 2);
  assert.equal(sim.stats.rejected, 4);
});

test('節奏無關：1 ms／25 ms／一次跑完，同樣的輸入得到逐位元相同的結果（3 席）', () => {
  const { sim: a, log } = bots(3);
  assert.ok(a.ended, '打完整首');
  assert.ok(a.sides.every((s) => s.score > 0), '每席都有得分');
  assert.ok(a.events.some((e) => e.type === 'cast'), '真的發生過施法');
  const want = digest(a);
  for (const tickMs of [7, 100]) assert.equal(digest(replay(3, log, { tickMs })), want, `tick ${tickMs}`);
  assert.notEqual(digest(replay(3, log.slice(1))), want, '少一筆輸入結果就不同（檢查摘要不是空轉）');
  const once = createSim({ chartId: 'night', seed: 11, loadouts: LO.slice(0, 3) });
  log.forEach((x) => once.feed(x.seat, x.t, x.a));
  once.runTo(once.totalSteps * once.stepSec + 3);
  assert.equal(digest(once), want, '一次跑完');
});

test('到達順序無關：打亂餵入順序，結果相同（4 席）', () => {
  const { sim: a, log } = bots(4, { chartId: 'full', seed: 21 });
  assert.ok(a.ended);
  assert.equal(digest(replay(4, log, { chartId: 'full', seed: 21, shuffle: true })), digest(a));
});

test('同一時刻多筆輸入：依座位順序處理，與到達順序無關', () => {
  const mk = (order) => {
    const sim = createSim({ chartId: 'night', seed: 5, loadouts: LO.slice(0, 3) });
    sim.runTo(8);
    const t = 8.5;
    for (const seat of order) sim.feed(seat, t, { type: 'harmony' });
    sim.runTo(9);
    return digest(sim);
  };
  assert.equal(mk([0, 1, 2]), mk([2, 1, 0]));
});

test('遲到的輸入被丟棄，且不影響結果（與從沒送過相同）', () => {
  const { sim: base, log } = bots(3, { upTo: 40 });
  const mid = 20;
  const clean = createSim({ chartId: 'night', seed: 11, loadouts: LO.slice(0, 3) });
  const dirty = createSim({ chartId: 'night', seed: 11, loadouts: LO.slice(0, 3) });
  for (const x of log) { clean.feed(x.seat, x.t, x.a); dirty.feed(x.seat, x.t, x.a); }
  clean.runTo(mid); dirty.runTo(mid);
  // dirty 多收到一堆「過去時間」的輸入
  const track = 'A';
  for (let i = 0; i < 20; i++) assert.equal(dirty.feed(i % 3, 1 + i * 0.5, { type: 'slap', track }), 'late');
  clean.runTo(40); dirty.runTo(40);
  assert.equal(dirty.stats.late.length, 20);
  assert.equal(digest(dirty), digest(clean));
  assert.ok(base.time > 0);
});

test('邊界：小節邊界上的輸入、曲尾後的輸入、runTo 往回走都不出錯', () => {
  const sim = createSim({ chartId: 'night', seed: 9, loadouts: LO.slice(0, 2) });
  const bar = sim.stepSec * 16;
  for (let b = 1; b <= 4; b++) sim.feed(b % 2, bar * b, { type: 'harmony' });
  sim.runTo(bar * 5);
  const before = sim.time;
  sim.runTo(1); // 往回走＝不動
  assert.equal(sim.time, before);
  sim.runTo(sim.totalSteps * sim.stepSec + 5);
  assert.ok(sim.ended);
  assert.equal(sim.feed(0, 9999, { type: 'harmony' }), 'ok');
  assert.doesNotThrow(() => sim.runTo(10000));
});

test('名次（Q-K5）：總分 → 最大連擊 → 共鳴；全相同並列', () => {
  const sim = createSim({ chartId: 'night', seed: 1, loadouts: LO.slice(0, 4) });
  const s = sim.sides;
  Object.assign(s[0], { score: 100, maxCombo: 5, harmonies: 1 });
  Object.assign(s[1], { score: 100, maxCombo: 9, harmonies: 0 });
  Object.assign(s[2], { score: 100, maxCombo: 9, harmonies: 3 });
  Object.assign(s[3], { score: 50, maxCombo: 99, harmonies: 9 });
  assert.deepEqual(sim.ranking().map((r) => r.rank), [3, 2, 1, 4]);
  Object.assign(s[0], { score: 100, maxCombo: 9, harmonies: 3 });
  assert.deepEqual(sim.ranking().map((r) => r.rank), [1, 3, 1, 4]);
});

test('同種子同輸入：兩次完整對局相同；不同種子不同', () => {
  assert.equal(digest(bots(3).sim), digest(bots(3).sim));
  assert.notEqual(digest(bots(3, { seed: 12 }).sim), digest(bots(3).sim));
});
