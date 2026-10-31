// W18b 躁動場景事件（駭客／警察）：場景 meta（src/scene.js）、排程（schedule.js sceneAct）與引擎規則（match.js）。
// 設計：docs/design/w18b-dystopia-hacker-police-design.md；施工：docs/construction/w18b-dystopia-plan.md。
// 沒開場景時所有行為必須與以前逐位元相同（另有 tests/browser/match-golden.mjs 把關）。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const f of ['config', 'chart', 'deal', 'judge', 'layers', 'scene']) require(`../src/${f}.js`);
const BA = require('../src/engine/match.js');
require('../src/engine/novaAi.js');
require('../src/engine/schedule.js');
require('../src/engine/playerAi.js');
require('../src/replay.js');
const manifest = fs.readFileSync(path.join(root, 'charts/manifest.js'), 'utf8');
for (const f of [...manifest.matchAll(/'([^']+\.js)'/g)].map((m) => m[1])) require(path.join(root, 'charts', f));
const SONGS = Object.values(BA.charts).filter((c) => c.meta);
const seeds = (n) => Array.from({ length: n }, (_, i) => i + 1);

test('sceneFxMeta 躁動：scene、kinds 只有 hack／police、routes 全 null、bars 與霓虹相同', () => {
  for (const c of SONGS) for (const s of seeds(50)) {
    const m = BA.sceneFxMeta(c, s, null, 'dystopia');
    assert.equal(m.scene, 'dystopia');
    assert.ok(m.kinds.every((k) => k === 'hack' || k === 'police'), `${c.id}/${s}`);
    assert.ok(m.routes.every((r) => r === null));
    assert.deepEqual(m.bars, BA.sceneBars(c, s));
  }
});

test('霓虹 meta 不變：省略 scene＝neon，且與改動前量下來的結果相同', () => {
  for (const c of SONGS) for (const s of seeds(50)) {
    const m = BA.sceneFxMeta(c, s);
    assert.equal(m.scene, 'neon');
    assert.deepEqual(m, BA.sceneFxMeta(c, s, null, 'neon'));
    assert.deepEqual(BA.sceneKinds(c, s), BA.sceneKinds(c, s, 'neon'));
  }
  // 改動前（git stash）量下來的寫死值
  const base = {
    full1: [['smoke', 'smoke', 'smoke', 'car'], ['B', 'B', 'B', null]],
    full7: [['smoke', 'smoke', 'smoke', 'car'], ['B', 'B', 'B', null]],
    full4242: [['smoke', 'car', 'car', 'smoke'], ['B', null, null, 'B']],
    echo1: [['smoke', 'car', 'smoke', 'car'], ['B', null, 'B', null]],
    echo7: [['car', 'smoke', 'car', 'smoke'], [null, 'B', null, 'B']],
    echo4242: [['smoke', 'car', 'smoke', 'car'], ['B', null, 'B', null]],
  };
  for (const [k, [kinds, routes]] of Object.entries(base)) {
    const id = k.startsWith('full') ? 'full' : 'echo', seed = Number(k.slice(id.length));
    const m = BA.sceneFxMeta(BA.charts[id], seed);
    assert.deepEqual(m.kinds, kinds, k); assert.deepEqual(m.routes, routes, k);
  }
  assert.deepEqual(BA.SCENE_KINDS, BA.SCENES.neon.kinds);
  assert.equal(BA.SCENE_CFG.kindWeights, BA.SCENES.neon.weights);
});

test('躁動比例約一半', () => {
  let hack = 0, n = 0;
  for (const c of SONGS) for (const s of seeds(200)) for (const k of BA.sceneFxMeta(c, s, null, 'dystopia').kinds) { n++; if (k === 'hack') hack++; }
  assert.ok(hack / n > 0.4 && hack / n < 0.6, `hack 比例 ${(hack / n).toFixed(3)}`);
});

// ---- 引擎：照 tests/scene-fx.test.mjs 的作法推進（scheduleRules → enqueue → advance） ----
export function build(seed, chart, { sceneFx, nova = true, loadout = ['FOG'], side } = {}) {
  const plan = BA.planDeals(chart, { gapMs: 800, maxEmptyMs: 1250, holdSteps: BA.CONFIG.linkHoldSteps });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed, mode: 'song', kind: 'match' });
  const deck = BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  env.deck = () => deck;
  const m = BA.createMatch({ env, loadout, init: { ...(side ? { side } : {}), nova: { on: nova }, ai: { skill: 0.78, castChance: 0, harmChance: 0.5, delayMin: 0.25, delayMax: 0.65 } } });
  m.world.dealPlan = plan; m.world.laneGapSteps = 4;
  if (sceneFx) m.world.sceneFx = sceneFx;
  return { m, env };
}

test('scheduleRules 躁動：每個事件小節第 0 步一個 sceneSweep、actStep 一個 sceneAct、沒有 scenePreview', () => {
  const chart = BA.charts.full;
  for (const seed of [1, 7, 4242]) {
    const meta = BA.sceneFxMeta(chart, seed, null, 'dystopia');
    const { m, env } = build(seed, chart, { sceneFx: meta });
    const evs = [], STEP = env.step(), total = env.totalSteps;
    for (let step = 0; step < total; step++) {
      BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step, t: step * STEP, novaOn: true, push: (e) => evs.push({ ...e, step }) });
    }
    assert.equal(evs.filter((e) => e.type === 'scenePreview').length, 0);
    const sweeps = evs.filter((e) => e.type === 'sceneSweep'), acts = evs.filter((e) => e.type === 'sceneAct');
    assert.equal(sweeps.length, meta.bars.length); assert.equal(acts.length, meta.bars.length);
    meta.bars.forEach((bar, i) => {
      const kind = meta.kinds[i];
      assert.deepEqual(sweeps[i].tracks, []); assert.equal(sweeps[i].kind, kind); assert.equal(sweeps[i].step, bar * 16);
      assert.equal(acts[i].kind, kind); assert.equal(acts[i].bar, bar); assert.equal(acts[i].step, bar * 16 + BA.SCENE_CFG.actStep[kind]);
    });
  }
});

test('force：sceneFxMeta(…{ kind: police }, dystopia) 全是 police', () => {
  assert.ok(BA.sceneFxMeta(BA.charts.full, 5, { kind: 'police' }, 'dystopia').kinds.every((k) => k === 'police'));
});

// ================= Task 2：引擎規則（直接擺牌，送 sceneAct） =================
const chart = BA.charts.full;
const mkCard = (o = {}) => ({ num: 3, color: 'RED', sym: '●', trap: false, fx: null, joker: false, slapped: false, t0: 0, step: 0, ...o });
function mk({ seed = 7, nova = true, ids = ['A', 'S', 'D', 'F'] } = {}) {
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed });
  const m = BA.createMatch({ env, loadout: [], init: { nova: { on: nova }, ai: { skill: 0, castChance: 0, harmChance: 0, delayMin: 9, delayMax: 9 } } });
  ids.forEach((id) => { m.world.tracks[id].active = true; });
  const events = [];
  m.on((e) => events.push(e));
  const act = (kind, bar = 10) => { // 送 sceneAct 並讓引擎消化
    const st = bar * 16 + BA.SCENE_CFG.actStep[kind], t = st * env.step();
    m.enqueue({ t, type: 'sceneAct', bar, kind });
    m.advance(t);
  };
  return { m, env, events, act, P: m.sides[0], N: m.sides[1] };
}
const put = (m, si, id, o) => { const c = mkCard(o); m.place(si, id, null, c); return c; };
const last = (events, type) => events.filter((e) => e.type === type).pop();

test('hack：一張頂牌變 joker+hacked；陷阱／已是鬼牌／已拍的不選；同種子結果相同', () => {
  const runOnce = () => {
    const { m, act, events } = mk();
    [0, 1].forEach((si) => {
      put(m, si, 'A', { trap: true }); put(m, si, 'S', { joker: true, num: 0, color: 'JOKER', sym: '★' });
      put(m, si, 'D', { slapped: true }); put(m, si, 'F', { fx: 'RES' });
    });
    act('hack');
    return { m, e: last(events, 'sceneHack') };
  };
  const a = runOnce(), b = runOnce();
  assert.equal(a.e.track, 'F');
  assert.deepEqual(a.e, b.e);
  for (const si of [0, 1]) {
    const t = a.m.sides[si].tops;
    assert.equal(t.F.hacked, true); assert.equal(t.F.joker, true); assert.equal(t.F.fx, null);
    assert.ok(!('hacked' in t.A) && !('hacked' in t.D) && !('hacked' in t.S));
  }
  assert.deepEqual(a.e.sides, [0, 1]);
});

test('hack：雙方同一軌（頂牌相同時）', () => {
  for (let bar = 4; bar < 30; bar++) {
    const { m, act, events } = mk();
    ['A', 'S', 'D', 'F'].forEach((id) => { put(m, 0, id); put(m, 1, id); });
    act('hack', bar);
    const e = last(events, 'sceneHack');
    assert.deepEqual(e.sides, [0, 1]);
    for (const si of [0, 1]) assert.deepEqual(['A', 'S', 'D', 'F'].filter((id) => m.sides[si].tops[id].hacked), [e.track]);
  }
});

test('act-time-pick：生效前玩家拍掉唯一可改的牌、發新牌到另一軌 → 生效時選新牌，不撲空', () => {
  const { m, act, events, P, N } = mk({ ids: ['A', 'S'] });
  put(m, 0, 'A', { trap: true }); put(m, 1, 'A', { trap: true });
  const s = put(m, 0, 'S'); put(m, 1, 'S');
  s.slapped = true; // 玩家在動畫期間把 S 拍掉
  const d = mkCard({ num: 5 }); m.place(0, 'A', P.tops.A, d); m.place(1, 'A', N.tops.A, mkCard({ num: 5 })); // A 軌發了新牌
  act('hack');
  assert.equal(last(events, 'sceneHack').track, 'A');
  assert.equal(P.tops.A.hacked, true);
});

test('hack 沒有可改的牌：track === null，牌不變', () => {
  const { m, act, events, P } = mk();
  ['A', 'S', 'D', 'F'].forEach((id, i) => { put(m, 0, id, i % 2 ? { trap: true } : { joker: true }); put(m, 1, id, { trap: true }); });
  act('hack');
  const e = last(events, 'sceneHack');
  assert.equal(e.track, null); assert.deepEqual(e.sides, []);
  assert.ok(['A', 'S', 'D', 'F'].every((id) => !('hacked' in P.tops[id])));
});

test('police 有鬼牌：只蓋鬼牌、不誤傷，misfire === false', () => {
  const { m, act, events, P, N } = mk();
  const J = { joker: true, num: 0, color: 'JOKER', sym: '★' };
  [0, 1].forEach((si) => { put(m, si, 'A', J); put(m, si, 'S', { ...J, hacked: true }); put(m, si, 'D'); put(m, si, 'F'); });
  act('police');
  const e = last(events, 'sceneBan');
  assert.equal(e.misfire, false);
  assert.deepEqual(e.hits, { 0: ['A', 'S'], 1: ['A', 'S'] });
  for (const S of [P, N]) { assert.equal(S.tops.A.banned, true); assert.equal(S.tops.S.banned, true); assert.ok(!('banned' in S.tops.D) && !('banned' in S.tops.F)); }
});

test('slapped-joker-not-counted：唯一的鬼牌已拍 → 走誤傷路線（會誤傷／不會誤傷各驗一次）', () => {
  const outcomes = new Map();
  for (let bar = 3; bar < 80 && outcomes.size < 2; bar++) {
    const { m, act, events } = mk();
    [0, 1].forEach((si) => { put(m, si, 'A', { joker: true, num: 0, color: 'JOKER', sym: '★', slapped: true }); put(m, si, 'S'); put(m, si, 'D', { trap: true }); put(m, si, 'F'); });
    act('police', bar);
    const e = last(events, 'sceneBan');
    outcomes.set(e.misfire, { m, e });
  }
  assert.equal(outcomes.size, 2, '找不到兩種結果的種子');
  const yes = outcomes.get(true), no = outcomes.get(false);
  for (const si of [0, 1]) {
    const banned = Object.entries(yes.m.sides[si].tops).filter(([, c]) => c.banned).map(([id]) => id);
    assert.equal(banned.length, 1); assert.ok(['S', 'F'].includes(banned[0]));
    assert.ok(!yes.m.sides[si].tops.A.banned && !yes.m.sides[si].tops.D.banned);
  }
  assert.deepEqual(no.e.hits, {});
  assert.ok(Object.values(no.m.sides[0].tops).every((c) => !c.banned));
});

test('police 各側各自判斷：玩家側有鬼牌蓋鬼牌；NOVA 側鬼牌已拍走 → 走共用的誤傷結果', () => {
  const J = { joker: true, num: 0, color: 'JOKER', sym: '★' };
  const seen = new Set();
  for (let bar = 3; bar < 80 && seen.size < 2; bar++) {
    const { m, act, events, P, N } = mk();
    put(m, 0, 'A', J); put(m, 0, 'S'); put(m, 0, 'D'); put(m, 0, 'F');
    put(m, 1, 'A', { ...J, slapped: true }); put(m, 1, 'S'); put(m, 1, 'D'); put(m, 1, 'F');
    act('police', bar);
    const e = last(events, 'sceneBan');
    seen.add(e.misfire);
    assert.equal(P.tops.A.banned, true);
    assert.ok(['S', 'D', 'F'].every((id) => !P.tops[id].banned), '玩家側有鬼牌，不誤傷');
    assert.ok(!N.tops.A.banned);
    const nb = ['S', 'D', 'F'].filter((id) => N.tops[id].banned);
    assert.equal(nb.length, e.misfire ? 1 : 0);
  }
  assert.equal(seen.size, 2);
});

test('banned：拍了沒作用（分數、連擊、能量、misses、layerMeter 不變；不 slapped；發 bannedSlap）', () => {
  const { m, P } = mk();
  const c = put(m, 0, 'A', { banned: true });
  m.setup(0, { combo: 4, score: 500 });
  const snap = () => JSON.stringify([P.score, P.combo, P.energy, P.misses, P.layerMeter, P.hits]);
  const before = snap();
  const ev = m.input(0, { type: 'slap', track: 'A' }, 0.1);
  assert.equal(snap(), before);
  assert.ok(!c.slapped);
  assert.deepEqual(ev.map((e) => e.type), ['bannedSlap']);
  assert.equal(ev[0].track, 'A');
});

test('banned：不算目標（RES 牌被蓋章後，被新牌蓋過不算漏拍）', () => {
  const { m, P } = mk();
  const c = mkCard({ fx: 'RES' });
  assert.equal(m.cardIsTarget(c, null), true);
  c.banned = true;
  assert.equal(m.cardIsTarget(c, null), false);
  assert.equal(m.isBanned(c), true); assert.equal(m.isBanned(mkCard()), false);
  void P;
});

test('banned：該側頂牌有 banned → 共鳴 bad', () => {
  const { m, P } = mk();
  const mkTops = (nums) => ['A', 'S', 'D', 'F'].forEach((id, i) => put(m, 0, id, { num: nums[i], color: 'RED' }));
  mkTops([5, 5, 5, 5]);
  assert.equal(m.harmonyInfo(P).kind, 'sum'); // Σ=20
  P.tops.D.banned = true;
  assert.equal(m.harmonyInfo(P).kind, 'bad');
});

test('banned-prev：前一張 banned 且同點數 → 新牌不成雙生；PAIR10 同理', () => {
  const { m } = mk();
  const prev = mkCard({ num: 4, sym: '●' }), cur = mkCard({ num: 4, sym: '▲' });
  assert.equal(m.cardIsTarget(cur, prev), true);   // 同點數＝雙生
  prev.banned = true;
  assert.equal(m.cardIsTarget(cur, prev), false);
  m.world.law = 'PAIR10';
  const p2 = mkCard({ num: 6 }), c2 = mkCard({ num: 4 });
  assert.equal(m.cardIsTarget(c2, p2), true);
  p2.banned = true;
  assert.equal(m.cardIsTarget(c2, p2), false);
});

test('時停／NOVA off 跳過', () => {
  const { m, act, events, P, N } = mk();
  ['A', 'S', 'D', 'F'].forEach((id) => { put(m, 0, id); put(m, 1, id); });
  P.stopUntil = 10 * 16 + 100; // 玩家時停
  act('hack');
  assert.deepEqual(last(events, 'sceneHack').sides, [1]);
  assert.ok(['A', 'S', 'D', 'F'].every((id) => !('hacked' in P.tops[id])));
  void N;
  const off = mk({ nova: false });
  ['A', 'S', 'D', 'F'].forEach((id) => { put(off.m, 0, id); put(off.m, 1, id); });
  off.act('hack');
  assert.deepEqual(last(off.events, 'sceneHack').sides, [0]);
  assert.ok(['A', 'S', 'D', 'F'].every((id) => !('hacked' in off.m.sides[1].tops[id])));
});

test('不開場景不多欄位：跑完一首 snapshot 與牌物件沒有 hacked／banned 鍵', () => {
  const { m, env } = build(11, BA.charts.full, {});
  const STEP = env.step(), total = env.totalSteps;
  for (let step = 0; step < total + 16; step++) {
    const t = step * STEP;
    if (step < total) BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step, t, novaOn: true, push: (e) => m.enqueue(e) });
    m.advance(t);
    for (const S of m.sides) for (const c of Object.values(S.tops)) if (c) assert.ok(!('hacked' in c) && !('banned' in c));
  }
  const js = JSON.stringify(m.snapshot());
  assert.ok(!js.includes('hacked') && !js.includes('banned'));
});

// ================= Task 3：NOVA 與模擬玩家 =================
test('nova-banned-skip：NOVA 排好要拍的牌出手前被蓋章 → 分數連擊不變，aiAct res 為 banned', () => {
  const { m, events, N } = mk();
  const c = put(m, 1, 'A', { fx: 'RES' });
  m.setup(1, { combo: 3, score: 400 });
  N.pending.push({ t: 0.1, t0: 0, id: 'A', card: c, act: 'hit' });
  c.banned = true;
  m.aiTick(1);
  assert.equal(N.score, 400); assert.equal(N.combo, 3); assert.ok(!c.slapped);
  assert.deepEqual(events.filter((e) => e.type === 'aiAct').map((e) => [e.res, e.track]), [['banned', 'A']]);
  assert.equal(N.pending.length, 0);
});

test('NOVA 對駭客牌重新判定：缺口鬼牌在 JK 延遲內出手為 hit；同種子結果相同', () => {
  const runOnce = (bar) => {
    const { m, act, N } = mk({ ids: ['A', 'S', 'D'] });
    N.ai.skill = 1;
    [0, 1].forEach((si) => { put(m, si, 'A', { slapped: true, num: 3 }); put(m, si, 'S', { slapped: true, num: 3 }); put(m, si, 'D', { num: 5, step: bar * 16 - 3 }); });
    const old = { t: 0.1, t0: 0, id: 'D', card: N.tops.D, act: 'wrong' }; // 駭客前原本排好的決策要被取消
    N.pending.push(old);
    act('hack', bar);
    return { N, old };
  };
  let hits = 0;
  for (let bar = 3; bar < 60; bar++) {
    const a = runOnce(bar), b = runOnce(bar);
    assert.ok(!a.N.pending.includes(a.old));
    assert.equal(a.N.tops.D.hacked, true);
    assert.deepEqual(a.N.pending.map((p) => [p.act, p.id, +p.t.toFixed(9)]), b.N.pending.map((p) => [p.act, p.id, +p.t.toFixed(9)]));
    assert.ok(a.N.pending.length <= 1);
    if (a.N.pending.length) { assert.equal(a.N.pending[0].act, 'hit'); assert.ok(a.N.pending[0].t >= BA.CONFIG.jokerAi.extraDelay); hits++; }
  }
  assert.ok(hits > 10, `只有 ${hits} 次出手`);
});

test('playerAi 不拍 banned：躁動 police-only 整首，side 0 的 bannedSlap = 0（且守門確實擋過）', () => {
  let bans = 0, bannedSlaps = 0, skips = 0, banned = 0;
  for (const seed of [3, 4, 5, 6, 7, 8]) {
    const C = BA.charts.full;
    const { m, env } = build(seed, C, { sceneFx: BA.sceneFxMeta(C, seed, { kind: 'police' }, 'dystopia') });
    let s = 1; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const STEP = env.step();
    const pl = BA.createPlayerAi(m, { p: 1, rtMu: 0.4, rtSd: 0.05, stepSec: STEP }, R);
    m.on((e) => { if (e.type === 'sceneBan') { bans++; banned += Object.values(e.hits).flat().length; } if (e.type === 'bannedSlap' && e.side === 0) bannedSlaps++; });
    for (let st = 0; st < env.totalSteps + 16; st++) {
      const t = st * STEP;
      if (st < env.totalSteps) BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step: st, t, novaOn: true, push: (e) => m.enqueue(e) });
      m.advance(t); pl.run(t);
      for (;;) { const nt = pl.next(); if (!(nt < t + STEP)) break; m.advance(nt); pl.run(nt); }
    }
    skips += pl.stats.bannedSkips || 0;
  }
  assert.ok(bans >= 18, `sceneBan ${bans} 次`);
  assert.ok(banned > 0, '至少蓋到一張牌');
  assert.equal(bannedSlaps, 0);
  assert.ok(skips > 0, '守門沒有被觸發過，這個測試沒有鑑別力');
});
