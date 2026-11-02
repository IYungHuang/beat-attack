// W20 甩牌（FLICK）：發牌加箭頭、甩牌窗口、干擾對手、NOVA 甩牌、法則切換拿掉箭頭、回放碼、亂數隔離。
// 設計：docs/design/flick-card-design.md。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const f of ['config', 'chart', 'deal', 'judge', 'layers', 'scene', 'pets', 'flick']) require(`../src/${f}.js`);
const BA = require('../src/engine/match.js');
require('../src/engine/novaAi.js');
require('../src/engine/schedule.js');
require('../src/replay.js');
const manifest = fs.readFileSync(path.join(root, 'charts/manifest.js'), 'utf8');
for (const f of [...manifest.matchAll(/'([^']+\.js)'/g)].map((m) => m[1])) require(path.join(root, 'charts', f));

const chart = BA.charts.full;
const FL = (o = {}) => ({ ...BA.flickInit('hard'), ...o });
const mkCard = (o = {}) => ({ num: 7, color: 'RED', sym: '●', trap: false, fx: null, joker: false, slapped: false, t0: 0, step: 0, ...o });
const of = (events, type) => events.filter((e) => e.type === type);

// 單點測試用：四軌全開、法則 SEVEN（7 是目標）
function mk({ seed = 7, flick = FL(), ai = {} } = {}) {
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed });
  const plan = BA.planDeals(chart, { gapMs: 800, maxEmptyMs: 1250, holdSteps: BA.CONFIG.linkHoldSteps });
  const dk = BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  env.deck = () => dk;
  const m = BA.createMatch({ env, loadout: [], init: { ...(flick ? { world: { flick } } : {}), nova: { on: true },
    ai: { skill: 0, castChance: 0, harmChance: 0, delayMin: 9, delayMax: 9, ...ai } } });
  ['A', 'S', 'D', 'F'].forEach((id) => { m.world.tracks[id].active = true; });
  m.world.law = 'SEVEN';
  const events = [];
  m.on((e) => events.push(e));
  const S = env.step();
  return { m, env, events, at: (step) => step * S, P: m.sides[0], N: m.sides[1] };
}
// 在 step 擺一張剛出現 ms 毫秒、帶箭頭 dir 的目標牌並拍下
function slapFlick(t, track, step, dir, ms = 30) {
  const now = t.at(step);
  t.m.place(0, track, null, mkCard({ t0: now - ms / 1000, step, flick: dir }));
  t.m.input(0, { type: 'slap', track }, now);
  return now;
}

// 整首跑完：player＝'idle'（不出手）｜'slap'（目標牌出現 0.3 秒後拍）｜'flick'（拍後 0.1 秒甩對）
function runFull({ seed = 11, flick = null, player = 'idle', ai = {} } = {}) {
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed, mode: 'song', kind: 'match' });
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const dk = BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  env.deck = () => dk;
  const nova = BA.CONFIG.nova.hard;
  const m = BA.createMatch({ env, loadout: [], init: { ...(flick ? { world: { flick } } : {}), nova: { on: true },
    ai: { skill: nova.skill, castChance: nova.castChance, harmChance: nova.harmChance, delayMin: nova.delayMin, delayMax: nova.delayMax, ...ai } } });
  const events = [], todo = [];
  m.on((e) => {
    events.push(e);
    if (player === 'idle') return;
    if (e.type === 'deal' && e.side === 0 && m.isTarget(e.track)) todo.push({ t: e.at + 0.3, act: { type: 'slap', track: e.track } });
    if (e.type === 'flickOpen' && e.side === 0 && player === 'flick') todo.push({ t: m.world.__t + 0.1, act: { type: 'flick', dir: e.dir } });
  });
  const STEP = env.step();
  for (let step = 0; step < env.totalSteps + 16; step++) {
    const t = step * STEP;
    if (step < env.totalSteps) BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step, t, novaOn: true, push: (e) => m.enqueue(e) });
    m.advance(t);
    todo.sort((a, b) => a.t - b.t);
    while (todo.length && todo[0].t < t + STEP) { const x = todo.shift(); m.world.__t = x.t; m.input(0, x.act, x.t); delete m.world.__t; }
  }
  return { m, events };
}

test('flick-off：沒傳 world.flick → 狀態快照沒有任何甩牌欄位', () => {
  const { m } = runFull({ player: 'slap' });
  const snap = JSON.stringify(m.snapshot());
  for (const k of ['"flick"', 'flickPrev', 'flickCover', 'flickWins']) assert.ok(!snap.includes(k), k);
});

test('flick-rng-isolation：甩牌開著但玩家不甩、NOVA 甩對率 0 → NOVA 的出手與共鳴擲骰序列和不開時完全相同', () => {
  const seq = (r) => r.events.filter((e) => e.type === 'aiAct' || e.type === 'aiHarmRoll' || e.type === 'castQueued').map((e) => JSON.stringify(e));
  const off = runFull({ player: 'slap' });
  const on = runFull({ player: 'slap', flick: FL({ rate: 1, novaOk: 0 }) });
  assert.ok(of(on.events, 'flickOpen').length > 5, '應該有甩牌');
  assert.deepEqual(seq(on), seq(off));
  assert.equal(on.m.sides[0].score, off.m.sides[0].score);
});

test('flick-mark：rate 1 → 每張目標牌都有推薦方向（0～3），非目標牌沒有；同一軌連續兩張不同方向；同種子同結果', () => {
  const r1 = runFull({ flick: FL({ rate: 1, novaOk: 0 }) });
  const deals = of(r1.events, 'deal').filter((e) => e.side === 0);
  let marked = 0;
  for (const e of deals) {
    if (e.card.flick != null) { marked++; assert.ok([0, 1, 2, 3].includes(e.card.flick)); assert.ok(!e.card.trap && !e.card.joker && !e.card.banned); }
  }
  assert.ok(marked > 20, `marked=${marked}`);
  const last = {};
  for (const e of deals) if (e.card.flick != null) { if (last[e.track] != null) assert.notEqual(e.card.flick, last[e.track], e.track); last[e.track] = e.card.flick; }
  const r2 = runFull({ flick: FL({ rate: 1, novaOk: 0 }) });
  assert.deepEqual(of(r2.events, 'deal').filter((e) => e.side === 0).map((e) => e.card.flick), deals.map((e) => e.card.flick));
  const r0 = runFull({ flick: FL({ rate: 0 }) });
  assert.equal(of(r0.events, 'deal').filter((e) => e.card.flick != null).length, 0);
});

test('flick-rate：rate 0.3 → 帶箭頭的牌約是 rate 1 時的三成', () => {
  let all = 0, fl = 0;
  for (const seed of [1, 2, 3, 4]) {
    const cnt = (r) => of(r.events, 'deal').filter((x) => x.side === 0 && x.card.flick != null).length;
    all += cnt(runFull({ seed, flick: FL({ rate: 1, novaOk: 0 }) }));
    fl += cnt(runFull({ seed, flick: FL({ rate: 0.3, novaOk: 0 }) }));
  }
  assert.ok(fl > all * 0.2 && fl < all * 0.4, `rate0.3=${fl} rate1=${all}`);
});

test('flick-nova-rate：NOVA 的牌用 novaRate（製作人 2026-11-02：玩家 50%、NOVA 維持原機率）；沒有 novaRate 的舊參數兩邊都用 rate', () => {
  // NOVA 的牌沒有 deal 事件帶牌面：看 NOVA 拍中甩牌後甩出來的次數（novaOk 1＝拍中就甩）
  const novaFlicks = (r) => of(r.events, 'flickCover').filter((x) => x.from === 1).length;
  const marks = (r) => of(r.events, 'deal').filter((x) => x.side === 0 && x.card.flick != null).map((x) => x.card.flick);
  const both = runFull({ flick: FL({ rate: 1, novaRate: undefined, novaOk: 1 }) });
  const split = runFull({ flick: FL({ rate: 1, novaRate: 0, novaOk: 1 }) });
  assert.ok(novaFlicks(both) > 5, `NOVA 沒有 novaRate → 跟著 rate（${novaFlicks(both)}）`);
  assert.equal(novaFlicks(split), 0, 'novaRate 0 → NOVA 的牌不出甩牌');
  assert.deepEqual(marks(split), marks(both), '玩家這邊不受 novaRate 影響');
});

test('flick-window：拍中甩牌後窗口內甩向任一份 → 蓋住對手那一軌；照推薦那一份蓋 coverBestMs，別份蓋 coverMs', () => {
  const t = mk();
  const now = slapFlick(t, 'A', 100, 3);
  assert.equal(of(t.events, 'flickOpen').length, 1);
  t.m.input(0, { type: 'flick', dir: 3 }, now + 0.1);
  const f = of(t.events, 'flick')[0];
  assert.equal(f.best, true); assert.equal(f.to, 1); assert.equal(f.dir, 3);
  assert.deepEqual(t.N.flickCover.F, { ms: FL().coverBestMs, until: null }, '牌背停在 F 軌等下一張');
  const cv = of(t.events, 'flickCover')[0];
  assert.equal(cv.track, 'F'); assert.equal(cv.side, 1); assert.equal(cv.from, 0);
  const t2 = mk();
  const n2 = slapFlick(t2, 'A', 100, 3);
  t2.m.input(0, { type: 'flick', dir: 1 }, n2 + 0.1); // 自己選 S 軌
  assert.equal(of(t2.events, 'flick')[0].best, false);
  assert.deepEqual(t2.N.flickCover.S, { ms: FL().coverMs, until: null });
  assert.equal(t2.N.flickCover.F, undefined);
});

test('flick-window-late：窗口過了才甩、第二次甩、或選到沒開的軌 → 沒有效果', () => {
  const t = mk();
  const now = slapFlick(t, 'A', 100, 1);
  t.m.input(0, { type: 'flick', dir: 1 }, now + FL().winMs / 1000 + 0.05);
  assert.equal(of(t.events, 'flick').length, 0);
  assert.equal(t.N.flickCover, undefined);
  const t2 = mk();
  const n2 = slapFlick(t2, 'A', 100, 1);
  t2.m.input(0, { type: 'flick', dir: 2 }, n2 + 0.05);
  t2.m.input(0, { type: 'flick', dir: 1 }, n2 + 0.1);
  assert.equal(of(t2.events, 'flick').length, 1);
  assert.deepEqual(Object.keys(t2.N.flickCover), ['D']);
  const t3 = mk();
  t3.m.world.tracks.F.active = false;
  const n3 = slapFlick(t3, 'A', 100, 1);
  t3.m.input(0, { type: 'flick', dir: 3 }, n3 + 0.05); // F 沒開：不算，窗口還在
  t3.m.input(0, { type: 'flick', dir: 0 }, n3 + 0.1);
  assert.deepEqual(of(t3.events, 'flick').map((e) => e.dir), [0]);
});

test('flick-no-window：拍錯、太晚、沒箭頭的牌都不開窗口；甩牌不改連擊與得分', () => {
  const t = mk();
  const now = t.at(100);
  t.m.place(0, 'A', null, mkCard({ t0: now - 3, step: 100, flick: 0 })); // 太晚
  t.m.input(0, { type: 'slap', track: 'A' }, now);
  t.m.place(0, 'S', null, mkCard({ num: 3, t0: now - 0.03, step: 100, flick: 0 })); // 不是目標
  t.m.input(0, { type: 'slap', track: 'S' }, now);
  assert.equal(of(t.events, 'flickOpen').length, 0);
  const a = mk(), b = mk({ flick: null });
  const na = slapFlick(a, 'A', 100, 2); slapFlick(b, 'A', 100, 2);
  a.m.input(0, { type: 'flick', dir: 2 }, na + 0.1);
  assert.equal(a.P.score, b.P.score); assert.equal(a.P.combo, b.P.combo);
});

test('flick-nova-cover：玩家甩中 NOVA 的軌 → 牌背停著，下一張（隔再久）發到底下：命中門檻 ×novaHit（0＝拍不到），蓋 ms 後掀開、再下一張恢復', () => {
  const t = mk({ ai: { skill: 1, delayMin: 0.2, delayMax: 0.2 }, flick: FL({ novaHit: 0 }) });
  // 找 NOVA 在 A 軌、法則 SEVEN 下是目標牌的計畫落點（不靠運氣）
  const steps = [];
  for (let s = 104; s < 4000 && steps.length < 2; s++) {
    const c = t.m.cardFor('nova', 'A', null, s);
    if (c && c.step === s && t.m.cardIsTarget(c, null)) steps.push(s);
  }
  assert.equal(steps.length, 2);
  const now = slapFlick(t, 'S', 100, 0);
  t.m.input(0, { type: 'flick', dir: 0 }, now + 0.05); // ← ＝ NOVA 的 A 軌（推薦份）
  assert.equal(t.N.flickCover.A.until, null);
  const pendingFor = (step, at) => {
    t.m.place(1, 'A', null, null);
    t.m.dealNow(1, 'A', step, at, at);
    const c = t.N.tops.A;
    assert.ok(t.m.cardIsTarget(c, t.N.prevs.A));
    return t.N.pending.some((p) => p.card === c);
  };
  const at0 = now + 5; // 隔 5 秒才發下一張：照樣被蓋
  assert.equal(pendingFor(steps[0], at0), false, '下一張發到牌背底下：skill 1 × novaHit 0 → 拍不到');
  assert.ok(Math.abs(t.N.flickCover.A.until - (at0 + FL().coverBestMs / 1000)) < 1e-9, '從下一張發下起算蓋 coverBestMs');
  assert.ok(of(t.events, 'flickCoverNext').some((e) => e.side === 1 && e.track === 'A'));
  assert.equal(pendingFor(steps[1], t.N.flickCover.A.until + 0.01), true, '掀開後：skill 1 一定拍');
});

test('flick-wait-target：牌背等到那一軌發下「該拍的牌」才蓋（製作人 2026-11-02 選 A）；不該拍的牌發下時繼續飄著', () => {
  const t = mk({ ai: { skill: 1, delayMin: 0.2, delayMax: 0.2 }, flick: FL({ novaHit: 0 }) });
  let non = null, tgt = null;
  for (let s = 104; s < 4000 && (non == null || tgt == null); s++) {
    const c = t.m.cardFor('nova', 'A', null, s);
    if (!c || c.step !== s) continue;
    if (t.m.cardIsTarget(c, null)) { if (non != null && tgt == null) tgt = s; } else if (non == null && !c.trap && !c.joker) non = s;
  }
  assert.ok(non != null && tgt != null && tgt > non);
  const now = slapFlick(t, 'S', 100, 0);
  t.m.input(0, { type: 'flick', dir: 0 }, now + 0.05);
  t.m.place(1, 'A', null, null);
  t.m.dealNow(1, 'A', non, now + 1, now + 1);
  assert.ok(!t.m.cardIsTarget(t.N.tops.A, t.N.prevs.A));
  assert.equal(t.N.flickCover.A.until, null, '不該拍的牌：牌背繼續飄著');
  assert.equal(of(t.events, 'flickCoverNext').filter((e) => e.side === 1).length, 0);
  t.m.place(1, 'A', null, null);
  t.m.dealNow(1, 'A', tgt, now + 2, now + 2);
  if (t.m.cardIsTarget(t.N.tops.A, t.N.prevs.A)) {
    assert.ok(Math.abs(t.N.flickCover.A.until - (now + 2 + FL().coverBestMs / 1000)) < 1e-9, '該拍的牌：蓋下去');
    assert.ok(of(t.events, 'flickCoverNext').some((e) => e.side === 1 && e.track === 'A'));
    assert.ok(!t.N.pending.some((p) => p.card === t.N.tops.A), 'novaHit 0：被蓋住拍不到');
  }
});

test('flick-wait-target-human：NOVA 甩到玩家那一軌，也等玩家那一軌出現該拍的牌才蓋', () => {
  const t = mk({ ai: { skill: 1, delayMin: 0.2, delayMax: 0.2 }, flick: FL({ novaOk: 1, rate: 1 }) });
  const now = t.at(100);
  t.m.place(1, 'A', null, mkCard({ step: 100, flick: 3, t0: now }));
  t.N.pending.push({ t: now + 0.2, t0: now, id: 'A', card: t.N.tops.A, act: 'hit' });
  t.m.aiTick(now + 0.25);
  assert.equal(t.P.flickCover.F.until, null);
  t.m.place(0, 'F', null, mkCard({ num: 3, step: 104, t0: t.at(104) })); // 3 不是 SEVEN 的目標
  let non = null;
  for (let s = 104; s < 4000; s++) { const c = t.m.cardFor('nova', 'F', null, s); if (c && c.step === s && !t.m.cardIsTarget(c, null) && !c.trap && !c.joker) { non = s; break; } }
  t.m.place(0, 'F', null, null);
  t.m.dealNow(0, 'F', non, t.at(non), t.at(non));
  assert.equal(t.P.flickCover.F.until, null, '玩家的牌不該拍：牌背繼續飄著');
});

test('flick-hover：牌背飄著時不影響那一軌現在的牌（NOVA 已排好的拍牌照留）；蓋下去的那張沒拍到 → flickFoil', () => {
  const t = mk({ flick: FL({ novaHit: 0 }) });
  const now = t.at(100);
  const c = mkCard({ step: 100, t0: now });
  t.m.place(1, 'D', null, c);
  t.N.pending.push({ t: now + 0.5, t0: now, id: 'D', card: c, act: 'hit' });
  const n = slapFlick(t, 'A', 100, 2); t.m.input(0, { type: 'flick', dir: 2 }, n + 0.05);
  assert.equal(t.N.pending.filter((p) => p.id === 'D').length, 1, '飄著：現在那張照拍');
  assert.equal(of(t.events, 'flickCancel').length, 0);
  // 下一張 D 軌目標牌發下 → 蓋下去，novaHit 0 → 沒拍到 → flickFoil
  t.N.ai = { ...t.N.ai, skill: 1 };
  let st = 104; for (; st < 4000; st++) { const cc = t.m.cardFor('nova', 'D', null, st); if (cc && cc.step === st && t.m.cardIsTarget(cc, null)) break; }
  t.m.place(1, 'D', null, null);
  t.m.dealNow(1, 'D', st, n + 1, n + 1);
  assert.ok(of(t.events, 'flickFoil').some((e) => e.track === 'D'));
});

test('flick-cover-human：NOVA 甩 → 照推薦那一份，牌背停在玩家那一軌，下一張發到底下再蓋 coverBestMs', () => {
  const t = mk({ ai: { skill: 1, delayMin: 0.2, delayMax: 0.2 }, flick: FL({ novaOk: 1, rate: 1 }) });
  const now = t.at(100);
  const c = mkCard({ step: 100, flick: 3, t0: now });
  t.m.place(1, 'A', null, c);
  t.N.pending.push({ t: now + 0.2, t0: now, id: 'A', card: c, act: 'hit' });
  t.m.aiTick(now + 0.25);
  const f = of(t.events, 'flick').find((e) => e.side === 1);
  assert.equal(f.best, true); assert.equal(f.dir, 3); assert.ok(f.delayMs >= 120 && f.delayMs < 300);
  const cv = of(t.events, 'flickCover').find((e) => e.side === 0);
  assert.equal(cv.track, 'F'); assert.equal(cv.from, 1); assert.equal(cv.ms, FL().coverBestMs, 'NOVA 照推薦甩＝蓋 coverBestMs');
  assert.equal(t.P.flickCover.F.until, null, '牌背停著等下一張');
  let st = 104; for (; st < 4000; st++) { const cc = t.m.cardFor('nova', 'F', null, st); if (cc && cc.step === st && t.m.cardIsTarget(cc, null)) break; } // 玩家那一軌下一張「該拍的牌」
  t.m.dealNow(0, 'F', st, t.at(st), t.at(st));
  const nx = of(t.events, 'flickCoverNext').find((e) => e.side === 0);
  assert.ok(nx && Math.abs(nx.until - (t.at(st) + FL().coverBestMs / 1000)) < 1e-9, '玩家那一軌發下該拍的牌，從那一刻蓋 coverBestMs');
});

test('flick-no-stack：同一軌已有干擾、或被鎖軌／霧化中 → flickBlocked，不疊加；不給奧義計量、不觸發控制免疫', () => {
  const t = mk();
  let now = slapFlick(t, 'A', 100, 1); t.m.input(0, { type: 'flick', dir: 1 }, now + 0.1);
  now = slapFlick(t, 'S', 104, 1); t.m.input(0, { type: 'flick', dir: 1 }, now + 0.1);
  assert.equal(of(t.events, 'flickBlocked').length, 1);
  const t2 = mk();
  t2.N.lock = { id: 'D', until: 999 };
  const n2 = slapFlick(t2, 'A', 100, 2); t2.m.input(0, { type: 'flick', dir: 2 }, n2 + 0.1);
  assert.equal(of(t2.events, 'flickBlocked').length, 1);
  assert.equal(t2.N.flickCover, undefined);
  const t3 = mk();
  t3.N.fogUntil = 999;
  const n3 = slapFlick(t3, 'A', 100, 2); t3.m.input(0, { type: 'flick', dir: 2 }, n3 + 0.1);
  assert.equal(of(t3.events, 'flickBlocked').length, 1);
  const t4 = mk();
  const im = t4.N.immuneUntil;
  const n4 = slapFlick(t4, 'A', 100, 2); t4.m.input(0, { type: 'flick', dir: 2 }, n4 + 0.1);
  assert.equal(t4.N.immuneUntil, im);
  assert.equal(of(t4.events, 'ultGauge').length, 0);
});

test('flick-void-law：法則換掉、牌不再是目標 → 箭頭拿掉並發 flickVoid；仍是目標的保留', () => {
  const t = mk();
  t.m.place(0, 'A', null, mkCard({ num: 7, flick: 1 }));
  t.m.place(0, 'S', null, mkCard({ num: 7, color: 'BLUE', flick: 2 }));
  const sec = { ...t.env.secOfBar(0), law: 'SEVEN', tracks: ['A', 'S', 'D', 'F'] };
  const other = Object.keys(BA.LAWS).find((k) => k !== 'SEVEN' && !BA.LAWS[k].test(mkCard({ num: 7 }), null));
  assert.ok(other, '找得到 7 不符合的法則');
  t.m.feed({ type: 'section', sec: { ...sec, law: other } }, 0);
  assert.equal(t.P.tops.A.flick, undefined);
  assert.ok(of(t.events, 'flickVoid').some((e) => e.side === 0 && e.track === 'A'));
});

test('flick-tut-hush：教學模式不出甩牌', () => {
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 3, mode: 'tut' });
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const dk = BA.buildDeck({ seed: 3, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  env.deck = () => dk;
  const m = BA.createMatch({ env, loadout: [], init: { world: { flick: FL({ rate: 1 }) }, nova: { on: false } } });
  ['A', 'S', 'D', 'F'].forEach((id) => { m.world.tracks[id].active = true; });
  m.world.law = 'SEVEN';
  const ev = [];
  m.on((e) => ev.push(e));
  for (let s = 0; s < 64; s += 4) m.dealNow(0, 'A', s, s * env.step(), s * env.step());
  assert.equal(of(ev, 'deal').filter((e) => e.card.flick != null).length, 0);
});

test('flick-init：玩家不分難度 50%；NOVA 的牌維持 25／35／45／45（製作人 2026-11-02），沒有難度用普通', () => {
  for (const lv of ['easy', 'normal', 'hard', 'hell', undefined]) assert.equal(BA.flickInit(lv).rate, 0.5, String(lv));
  assert.equal(BA.flickInit('easy').novaRate, 0.25);
  assert.equal(BA.flickInit('normal').novaRate, 0.35);
  assert.equal(BA.flickInit('hard').novaRate, 0.45);
  assert.equal(BA.flickInit('hell').novaRate, 0.45);
  assert.equal(BA.flickInit(undefined).novaRate, 0.35);
  assert.deepEqual(['easy', 'normal', 'hard', 'hell'].map((lv) => BA.flickInit(lv).novaOk), [0.2, 0.28, 0.35, 0.4], 'NOVA 拍中後甩的機率減半（牌背改等該拍的牌後調弱，製作人 2026-11-02）');
  assert.equal(BA.flickInit('normal').winMs, 875, '拍中才出扇形，選方向 0.7 秒再加 25%＝0.875 秒（製作人 2026-11-02）');
});

test('flick-replay：動作碼來回不變，不會被當成拍牌', () => {
  for (let d = 0; d < 4; d++) {
    const code = BA.replayCode({ type: 'flick', dir: d });
    assert.deepEqual(BA.replayAct(code), { type: 'flick', dir: d });
  }
  assert.deepEqual(BA.replayAct('A'), { type: 'slap', track: 'A' });
});

test('flick-void-hack：牌被駭成小丑牌 → 箭頭拿掉並發 flickVoid（畫面才熄得掉地板箭頭）', () => {
  const t = mk();
  ['S', 'D', 'F'].forEach((id) => t.m.place(0, id, null, null));
  t.m.place(0, 'A', null, mkCard({ num: 7, flick: 2 }));
  t.m.feed({ type: 'sceneAct', kind: 'hack', bar: 10 }, t.at(160));
  assert.equal(t.P.tops.A.joker, true);
  assert.equal(t.P.tops.A.flick, undefined);
  assert.ok(of(t.events, 'flickVoid').some((e) => e.side === 0 && e.track === 'A'));
});

test('flick-active-dirs：只開三軌時，箭頭只指向有開的軌（甩過去才有牌可蓋）', () => {
  const r = runFull({ flick: FL({ rate: 1, novaOk: 0 }) });
  const deals = of(r.events, 'deal').filter((e) => e.side === 0 && e.card.flick != null);
  assert.ok(deals.length > 20);
  // 依事件順序重建當下有開的軌：section 事件帶 sec.tracks
  let on = null, bad = 0, checked = 0;
  for (const e of r.events) {
    if (e.type === 'section') on = e.sec.tracks;
    else if (e.type === 'deal' && e.side === 0 && e.card.flick != null && on) { checked++; if (!on.includes(['A', 'S', 'D', 'F'][e.card.flick])) bad++; }
  }
  assert.ok(checked > 20); assert.equal(bad, 0);
});

test('flick-lanes：方向鍵／向量對到扇形（四份 ← ↓ ↑ →；三份 ← ↑ →，↓ 也算中間）', () => {
  assert.deepEqual([0, 1, 2, 3].map((k) => BA.flickLaneOfKey(k, [0, 1, 2, 3])), [0, 1, 2, 3]);
  assert.deepEqual([0, 1, 2, 3].map((k) => BA.flickLaneOfKey(k, [0, 1, 2])), [0, 1, 1, 2]);
  assert.deepEqual([0, 1, 2, 3].map((k) => BA.flickLaneOfKey(k, [1, 2, 3])), [1, 2, 2, 3]);
  const L4 = [0, 1, 2, 3];
  assert.equal(BA.flickLaneOfVec(-1, 0, L4), 0); assert.equal(BA.flickLaneOfVec(1, 0, L4), 3);
  assert.equal(BA.flickLaneOfVec(-0.3, -1, L4), 1); assert.equal(BA.flickLaneOfVec(0.3, -1, L4), 2);
  assert.equal(BA.flickLaneOfVec(0, -1, [0, 1, 2]), 1);
  assert.equal(BA.flickLaneOfVec(-0.5, 1, L4), 0, '往下推只看左右');
});

test('flick-windows：連續兩張甩牌，第一個輸入給先拍中的那張（推薦依那張判斷），第二個給後一張', () => {
  const t = mk();
  const n1 = slapFlick(t, 'A', 100, 2);
  slapFlick(t, 'S', 101, 0);
  t.m.input(0, { type: 'flick', dir: 2 }, n1 + 0.12);
  t.m.input(0, { type: 'flick', dir: 0 }, n1 + 0.2);
  const fl = of(t.events, 'flick');
  assert.deepEqual(fl.map((e) => [e.track, e.dir, e.best]), [['A', 2, true], ['S', 0, true]]);
});

test('flick-cover-prune：牌背等待中、那一軌在換段時被關掉 → 直接掀開（flickCoverEnd）', () => {
  const t = mk();
  const n = slapFlick(t, 'A', 100, 3);
  t.m.input(0, { type: 'flick', dir: 3 }, n + 0.1);
  assert.equal(t.N.flickCover.F.until, null);
  t.m.feed({ type: 'section', sec: { ...t.env.secOfBar(0), law: 'SEVEN', tracks: ['A', 'S', 'D'] } }, n + 1);
  assert.equal(t.N.flickCover.F, undefined);
  assert.ok(of(t.events, 'flickCoverEnd').some((e) => e.side === 1 && e.track === 'F'));
});
