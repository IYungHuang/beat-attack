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

// Task 10（設計 §10，取代 §9.1 的固定成組）：群＝駭客（70% 在 +2 小節帶警察）或單獨警察；目標 E＝clamp(floor(候選數／6), 4, 8)
const targetE = (c) => { const D = BA.SCENE_CFG.dystopia; return Math.max(D.minEvents, Math.min(D.maxEvents, Math.floor(BA.sceneCandidates(c).length / D.perBars))); };
const groupsOf = (m) => { // 把 meta 切成群：[[i]]（單獨）或 [[i, i+1]]（配對）
  const g = [];
  for (let i = 0; i < m.bars.length; i++) { if (m.kinds[i] === 'hack' && m.paired[i]) { g.push([i, i + 1]); i++; } else g.push([i]); }
  return g;
};
test('sceneFxMeta 躁動群：配對警察在 +pairGap 且是候選、群間 ≥ minGap、事件數 ≤ E、paired 只在 hack 項、routes 全 null、JSON 往返不變', () => {
  const D = BA.SCENE_CFG.dystopia, gap = BA.SCENE_CFG.minGap;
  for (const c of SONGS) {
    const cand = BA.sceneCandidates(c), E = targetE(c);
    for (const s of seeds(100)) {
      const m = BA.sceneFxMeta(c, s, null, 'dystopia'), b = m.bars, tag = `${c.id}/${s} ${b} ${m.kinds}`;
      assert.equal(m.scene, 'dystopia');
      assert.ok(b.length >= 1 && b.length <= E, tag);
      assert.ok(b.every((x) => cand.includes(x)), `${tag} 不是候選`);
      assert.ok(m.routes.every((r) => r === null));
      assert.equal(m.paired.length, b.length);
      m.kinds.forEach((k, i) => {
        assert.ok(k === 'hack' || k === 'police', tag);
        if (k === 'hack') assert.equal(typeof m.paired[i], 'boolean', tag); else assert.equal(m.paired[i], null, tag);
        if (k === 'hack' && m.paired[i]) { assert.equal(m.kinds[i + 1], 'police', tag); assert.equal(b[i + 1] - b[i], D.pairGap, tag); }
      });
      const g = groupsOf(m);
      for (let k = 1; k < g.length; k++) assert.ok(b[g[k][0]] - b[g[k - 1].at(-1)] >= gap, `${tag} 群間`);
      assert.deepEqual(m.bars, BA.sceneBars(c, s, 'dystopia'));
      assert.deepEqual(m.kinds, BA.sceneKinds(c, s, 'dystopia'));
      assert.deepEqual(m, BA.sceneFxMeta(c, s, null, 'dystopia'), '同種子同結果');
      assert.deepEqual(JSON.parse(JSON.stringify(m)), m, 'JSON 往返不變（回放存檔）');
    }
  }
  // 候選太短：排不下就少於 E；沒有候選＝0 次
  const mkChart = (bars) => ({ sections: [{ bars, tracks: 'AS' }] });
  const short = BA.sceneFxMeta(mkChart(2 + 7 + 2), 1, null, 'dystopia'); // 候選 2..8：只放得下 1～2 群
  assert.ok(short.bars.length >= 1 && short.bars.length <= 3, `${short.bars}`);
  for (const sd of [1, 2, 3, 4, 5]) { // 結構不變量：全是候選、群間 ≥ minGap、配對警察在 +pairGap
    const sm = BA.sceneFxMeta(mkChart(2 + 7 + 2), sd, null, 'dystopia'), sg = groupsOf(sm);
    assert.ok(sm.bars.every((x) => [2, 3, 4, 5, 6, 7, 8].includes(x)), `${sm.bars}`);
    for (let k = 1; k < sg.length; k++) assert.ok(sm.bars[sg[k][0]] - sm.bars[sg[k - 1].at(-1)] >= gap, `${sm.bars} 群間`);
  }
  const s1 = BA.sceneFxMeta(mkChart(2 + 7 + 2), 1, null, 'dystopia'); // 釘住：種子 1 的確切排法（候選 2..8）
  assert.deepEqual([s1.bars, s1.kinds, s1.paired], [[2, 8], ['police', 'hack'], [null, false]]);
  assert.deepEqual(BA.sceneBars(mkChart(4), 1, 'dystopia'), []);
  // force.kind：paired 依強制後的 kinds 推定（全 hack＝全部沒配；全 police＝全 null）
  const fh = BA.sceneFxMeta(BA.charts.full, 3, { kind: 'hack' }, 'dystopia'), fp = BA.sceneFxMeta(BA.charts.full, 3, { kind: 'police' }, 'dystopia');
  assert.ok(fh.paired.every((p) => p === false)); assert.ok(fp.paired.every((p) => p === null));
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
    echo1: [['smoke', 'smoke', 'car', 'smoke'], ['B', 'B', null, 'B']], // 2026-11-02 echo 改 180 BPM／132 小節後重量
    echo7: [['car', 'car', 'car', 'car'], [null, null, null, null]],
    echo4242: [['smoke', 'car', 'car', 'car'], ['B', null, null, null]],
  };
  for (const [k, [kinds, routes]] of Object.entries(base)) {
    const id = k.startsWith('full') ? 'full' : 'echo', seed = Number(k.slice(id.length));
    const m = BA.sceneFxMeta(BA.charts[id], seed);
    assert.deepEqual(m.kinds, kinds, k); assert.deepEqual(m.routes, routes, k);
  }
  assert.deepEqual(BA.SCENE_KINDS, BA.SCENES.neon.kinds);
  assert.equal(BA.SCENE_CFG.kindWeights, BA.SCENES.neon.weights);
});

test('躁動次數依曲長 6～10：多數場排滿 E；長曲（redline、echo）到 10；駭客後跟警察為主，仍有沒配對的駭客與單獨警察', () => {
  let games = 0, full = 0, hacks = 0, pairedH = 0, soloP = 0;
  for (const c of SONGS) {
    const E = targetE(c);
    for (const s of seeds(200)) {
      const m = BA.sceneFxMeta(c, s, null, 'dystopia'); games++;
      if (m.bars.length === E) full++;
      assert.ok(m.bars.length >= Math.min(E, 3), `${c.id}/${s} 只有 ${m.bars.length} 次（E＝${E}）`);
      for (const g of groupsOf(m)) {
        if (m.kinds[g[0]] === 'hack') { hacks++; if (g.length === 2) pairedH++; } else soloP++;
      }
    }
  }
  assert.ok(full / games > 0.75, `排滿 E 的比例 ${(full / games).toFixed(3)}`);
  assert.equal(targetE(BA.charts.redline), 10); assert.equal(targetE(BA.charts.echo), 10);
  for (const id of ['redline', 'echo']) assert.ok(seeds(200).filter((s) => BA.sceneFxMeta(BA.charts[id], s, null, 'dystopia').bars.length === 10).length >= 195, id);
  assert.equal(targetE(BA.charts.full), 6);
  // 配對：pairChance 1，但「最後一群超過 E 不帶」與「X+2 不是候選」會打折（實測全曲 82%；overclock 候選斷成三段，只有 41%）
  const share = pairedH / hacks;
  assert.ok(share > 0.75 && share < 0.95, `配對比例 ${share.toFixed(3)}`);
  assert.ok(hacks - pairedH > 0 && soloP > 0, `沒配對駭客 ${hacks - pairedH}、單獨警察 ${soloP}`);
  // 新亂數鍵只有 'scene-group'：與舊的 'scene-pair' 結果無關（霓虹鍵也沒動，見下一個測試）
});

// ---- 引擎：照 tests/scene-fx.test.mjs 的作法推進（scheduleRules → enqueue → advance） ----
export function build(seed, chart, { sceneFx, nova = true, loadout = ['FOG'], side, jokerRate } = {}) {
  const plan = BA.planDeals(chart, { gapMs: 800, maxEmptyMs: 1250, holdSteps: BA.CONFIG.linkHoldSteps });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed, mode: 'song', kind: 'match' });
  const deck = BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG', ...(jokerRate != null ? { jokerRate } : {}) });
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
    // RW1（製作人裁決 2026-10-31）：sceneAct 排在同一步的 deal／rdeal 之後（作用在發完牌之後桌上的牌）
    let dealsAtAct = 0;
    for (const a of acts) {
      const ia = evs.indexOf(a), same = evs.filter((e) => e.step === a.step && (e.type === 'deal' || e.type === 'rdeal'));
      dealsAtAct += same.length;
      for (const d of same) assert.ok(evs.indexOf(d) < ia, `seed ${seed} step ${a.step}：${d.type} 應在 sceneAct 之前`);
    }
    if (seed === 1) assert.ok(dealsAtAct > 0, '沒有同一步落牌的例子，順序斷言沒有鑑別力');
  }
});

test('force：sceneFxMeta(…{ kind: police }, dystopia) 全是 police', () => {
  assert.ok(BA.sceneFxMeta(BA.charts.full, 5, { kind: 'police' }, 'dystopia').kinds.every((k) => k === 'police'));
});

// ================= Task 2：引擎規則（直接擺牌，送 sceneAct） =================
const chart = BA.charts.full;
const mkCard = (o = {}) => ({ num: 3, color: 'RED', sym: '●', trap: false, fx: null, joker: false, slapped: false, t0: 0, step: 0, ...o });
function mk({ seed = 7, nova = true, ids = ['A', 'S', 'D', 'F'], loadout = [], deck = false } = {}) {
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed });
  if (deck) { // 要走真的 deal()（dealNow）時才接牌堆
    const plan = BA.planDeals(chart, { gapMs: 800, maxEmptyMs: 1250, holdSteps: BA.CONFIG.linkHoldSteps });
    const dk = BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
    env.deck = () => dk;
  }
  const m = BA.createMatch({ env, loadout, init: { nova: { on: nova }, ai: { skill: 0, castChance: 0, harmChance: 0, delayMin: 9, delayMax: 9 } } });
  ids.forEach((id) => { m.world.tracks[id].active = true; });
  const events = [];
  m.on((e) => events.push(e));
  const act = (kind, bar = 10) => { // 送 sceneAct 並讓引擎消化
    const st = bar * 16 + BA.SCENE_CFG.actStep[kind], t = st * env.step();
    m.enqueue({ t, type: 'sceneAct', bar, kind });
    m.advance(t);
    return t;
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

// Review Focus 1：目標在 sceneAct 生效當下才選。每段都讓「生效當下雙方合計只剩一軌可改」，結果與亂數無關（跑多個 bar 驗證）。
test('act-time-pick：小節開頭只有 S 可改；生效前雙方的 S 都被拍掉、A 發了新牌 → 生效時選 A（任何 bar 都一樣）', () => {
  for (let bar = 3; bar < 40; bar++) {
    const { m, act, events, P, N } = mk({ ids: ['A', 'S'] });
    put(m, 0, 'A', { trap: true }); put(m, 1, 'A', { trap: true });
    const s0 = put(m, 0, 'S'), s1 = put(m, 1, 'S');
    s0.slapped = true; s1.slapped = true; // 雙方都在動畫期間把 S 拍掉
    const a0 = mkCard({ num: 5 }), a1 = mkCard({ num: 5 });
    m.place(0, 'A', P.tops.A, a0); m.place(1, 'A', N.tops.A, a1); // A 軌發了新牌（雙方）
    act('hack', bar);
    const e = last(events, 'sceneHack');
    assert.equal(e.track, 'A', `bar ${bar}`); assert.deepEqual(e.sides, [0, 1]);
    assert.equal(a0.hacked, true); assert.equal(a1.hacked, true);
    assert.ok(!('hacked' in s0) && !('hacked' in s1));
  }
});

test('act-time-pick：玩家側 S 被拍掉後又發了新牌 → 生效時改的是新牌（舊牌不動），NOVA 側同軌也改（任何 bar 都一樣）', () => {
  for (let bar = 3; bar < 40; bar++) {
    const { m, act, events, P, N } = mk({ ids: ['A', 'S'] });
    put(m, 0, 'A', { trap: true }); put(m, 1, 'A', { trap: true });
    const old = put(m, 0, 'S'); put(m, 1, 'S');
    old.slapped = true;
    const nw = mkCard({ num: 6 }); m.place(0, 'S', old, nw); // 玩家側 S 發了新牌
    act('hack', bar);
    const e = last(events, 'sceneHack');
    assert.equal(e.track, 'S', `bar ${bar}`); assert.deepEqual(e.sides, [0, 1]);
    assert.equal(P.tops.S, nw); assert.equal(nw.hacked, true); assert.ok(!('hacked' in old));
    assert.equal(N.tops.S.hacked, true);
  }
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

test('banned：不算目標（cardIsTarget；實際蓋牌另見下一個測試）', () => {
  const { m, P } = mk();
  const c = mkCard({ fx: 'RES' });
  assert.equal(m.cardIsTarget(c, null), true);
  c.banned = true;
  assert.equal(m.cardIsTarget(c, null), false);
  assert.equal(m.isBanned(c), true); assert.equal(m.isBanned(mkCard()), false);
  void P;
});

test('banned／hacked 被新牌蓋過：真的發下一張（deal）→ misses 與連擊不變（對照：沒蓋章的 RES 會記漏拍）', () => {
  const run = (o) => {
    const { m, P, env } = mk({ deck: true, ids: ['A', 'S', 'D', 'F'] });
    m.setup(0, { combo: 4 });
    put(m, 0, 'D', { fx: 'RES', ...o });
    const st = 10 * 16, t = st * env.step();
    m.dealNow(0, 'D', st, t, t);
    return { misses: P.misses, combo: P.combo };
  };
  assert.deepEqual(run({}), { misses: 1, combo: 0 }, '對照組：RES 沒拍就被蓋過＝漏拍');
  assert.deepEqual(run({ banned: true }), { misses: 0, combo: 4 });
  assert.deepEqual(run({ joker: true, hacked: true, num: 0, color: 'JOKER', sym: '★', fx: null }), { misses: 0, combo: 4 });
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
    const C = BA.charts.redline; // Task 10：full 只剩 4 次，換長曲（8 次）讓守門有機會觸發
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


// ================= 修正 1（Tasks 1–4 審查）=================
const tActOf = (env, kind, bar = 10) => (bar * 16 + BA.SCENE_CFG.actStep[kind]) * env.step();

test('C1 駭客牌的反應時間從駭客那一刻起算：原牌早就發下，駭客後 0.4 s 拍需要的駭客牌＝hit、連擊保留', () => {
  const { m, env, act, events, P } = mk({ ids: ['A', 'S', 'D'] });
  m.setup(0, { combo: 5 });
  [0, 1].forEach((si) => { put(m, si, 'A', { slapped: true, num: 3 }); put(m, si, 'S', { slapped: true, num: 3 }); put(m, si, 'D', { num: 5, t0: 0 }); });
  const t = act('hack');
  assert.equal(P.tops.D.hacked, true);
  assert.equal(P.tops.D.t0, t, 't0 重設為駭客當下');
  assert.ok(m.jokerNeeded(m.harmonyInfo(P)), '前提：這張駭客牌是缺口（需要）');
  const lm = P.layerMeter;
  m.input(0, { type: 'slap', track: 'D' }, t + 0.4);
  const r = last(events, 'slapResult');
  assert.equal(r.res, 'hit'); assert.notEqual(r.grade, 'late');
  assert.equal(P.combo, 6); assert.equal(P.misses, 0); assert.equal(P.lates, 0);
  assert.equal(P.layerMeter, lm + 1, '疊層：與一般命中相同（+1）');
});

test('C1 只有被駭的牌才重設 t0：桌上既有的鬼牌（沒被駭）t0 不變', () => {
  const { m, act, P } = mk({ ids: ['A', 'S'] });
  const j = put(m, 0, 'A', { joker: true, num: 0, color: 'JOKER', sym: '★', t0: 1.25 }); put(m, 0, 'S', { trap: true });
  put(m, 1, 'A', { trap: true }); put(m, 1, 'S', { trap: true });
  act('hack');
  assert.equal(j.t0, 1.25); assert.ok(!('hacked' in j)); void P;
});

// I2：模擬玩家在駭客前排好的出手，駭客後不能再打到那張牌（同 NOVA onHack 先取消）
function playerAiRig({ needJoker }) {
  const r = mk({ ids: ['A', 'S', 'D', 'F'] });
  const { m, env } = r;
  const extra = [];
  const fm = Object.assign({}, m, { on(fn) { extra.push(fn); return m.on(fn); } }); // 只為了能送一個「deal」事件給模擬玩家
  let s = 1; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pl = BA.createPlayerAi(fm, { p: 1, rtMu: 0.4, rtSd: 0.05, stepSec: env.step() }, R);
  // 雙方：A／S／F 已拍掉（不能被駭，只剩 D 可選）。三張不同色的 9（加任何鬼牌都湊不成 10／20 或同色）＝鬼牌不需要；needJoker 時改成同色 3／3／3
  const n = needJoker ? 3 : 9, cols = ['RED', 'CYAN', 'GOLD'];
  [0, 1].forEach((si) => ['A', 'S', 'F'].forEach((id, i) => put(m, si, id, { num: n, color: needJoker ? 'RED' : cols[i], slapped: true })));
  const tAct = tActOf(env, 'hack'), tDeal = tAct - 0.1;
  const c = put(m, 0, 'D', { fx: 'RES', t0: tDeal }); put(m, 1, 'D', { fx: 'RES', t0: tDeal });
  extra.forEach((fn) => fn({ type: 'deal', side: 0, track: 'D', step: 10 * 16, at: tDeal, card: c }));
  return { ...r, pl, c, tAct };
}
const drive = (m, pl, t0, t1) => { for (let t = t0; t <= t1; t += 0.01) { m.advance(t); pl.run(t); } };

test('I2 playerAi：駭客前排好的「目標牌命中」不會在駭客後打到不需要的駭客牌（不吃 jokerWrong）', () => {
  const { m, act, events, pl, c, tAct, P } = playerAiRig({ needJoker: false });
  assert.ok(pl.next() > tAct && pl.next() < tAct + 1, '前提：駭客前已排好一個出手，時刻在駭客之後');
  act('hack');
  assert.equal(c.hacked, true);
  assert.ok(!m.jokerNeeded(m.harmonyInfo(P)), '前提：駭客牌不需要');
  drive(m, pl, tAct, tAct + 1.5);
  assert.deepEqual(events.filter((e) => e.type === 'slapResult' && e.side === 0).map((e) => e.res), []);
  assert.equal(P.score, 0); assert.equal(c.slapped, false);
});

test('I2 playerAi：需要的駭客牌——舊的出手作廢、重判後照鬼牌規則出手（最多拍一次，結果是 hit）', () => {
  let hits = 0;
  for (let k = 0; k < 8; k++) {
    const { m, act, events, pl, tAct, P } = playerAiRig({ needJoker: true });
    act('hack');
    assert.ok(m.jokerNeeded(m.harmonyInfo(P)));
    drive(m, pl, tAct, tAct + 1.5);
    const res = events.filter((e) => e.type === 'slapResult' && e.side === 0).map((e) => e.res);
    assert.ok(res.length <= 1, `拍了 ${res.length} 次`);
    if (res.length) { assert.equal(res[0], 'hit'); hits++; }
    void k;
  }
  assert.ok(hits > 0);
});

// ---- I5 互動表（docs/construction/w18b-dystopia-guidance.md §二，每一格引用這裡的測試名稱）----
const J = { joker: true, num: 0, color: 'JOKER', sym: '★' };
// 只留 A 一軌可改：雙方 A 是普通牌，其他軌是陷阱（駭客必選 A；之後警察有鬼牌就蓋 A）
const onlyA = (m) => [0, 1].forEach((si) => ['A', 'S', 'D', 'F'].forEach((id) => put(m, si, id, id === 'A' ? {} : { trap: true })));

test('互動 反制／控制上限：駭客與警察不經 cast——反制待命不被消耗、不給控制免疫、不算受控、不扣能量', () => {
  for (const k of ['shield', 'mirror', 'decoy']) {
    const { m, act, events, P } = mk();
    m.setup(0, { [k]: true, energy: 50 });
    onlyA(m);
    act('hack'); act('police', 10);
    assert.equal(P.tops.A.hacked, true); assert.equal(P.tops.A.banned, true);
    assert.equal(P[k], true, `${k} 沒被消耗`);
    assert.equal(P.energy, 50); assert.equal(P.immuneUntil || 0, 0);
    assert.equal(P.fogUntil, 0); assert.equal(P.lock, null); assert.equal(P.fakeLeft, 0);
    assert.equal(events.filter((e) => e.type === 'cast' || e.type === 'castQueued').length, 0);
  }
});

test('互動 CLEANSE：不清 FORBIDDEN、不還原駭客牌（CLEANSE 照常清自己的控制）', () => {
  const { m, act, events, P } = mk({ loadout: ['CLEANSE'] });
  m.setup(0, { energy: 100, fogUntil: 100000 });
  onlyA(m);
  act('hack'); const t = act('police');
  const A = P.tops.A;
  assert.ok(A.hacked && A.joker && A.banned);
  m.input(0, { type: 'ability', i: 0 }, t + 0.1);
  const ce = last(events, 'cleansed');
  assert.ok(ce && ce.cleared.includes('FOG'), 'CLEANSE 有生效');
  assert.equal(P.tops.A, A); assert.ok(A.hacked && A.joker && A.banned && A.num === 0 && A.fx === null);
});

test('互動 LOCK：鎖住的軌可以被駭、被蓋章；拍鎖住的 banned 牌先發 locked（不發 bannedSlap）', () => {
  const { m, act, P } = mk();
  m.setup(0, { lock: { id: 'A', until: 100000 } });
  onlyA(m);
  act('hack'); const t = act('police');
  assert.ok(P.tops.A.hacked && P.tops.A.banned);
  const ev = m.input(0, { type: 'slap', track: 'A' }, t + 0.1);
  assert.deepEqual(ev.map((e) => e.type), ['locked']);
});

test('互動 FOG：NOVA 霧化中排好的出手打到 FORBIDDEN 也作廢（aiAct banned，不計分）', () => {
  const { m, events, N } = mk();
  const c = put(m, 1, 'A', { fx: 'RES', banned: true });
  m.setup(1, { fogUntil: 100000, combo: 2, score: 300 });
  N.pending.push({ t: 0.1, t0: 0, id: 'A', card: c, act: 'hit' });
  m.aiTick(1);
  assert.equal(N.score, 300); assert.equal(N.combo, 2); assert.ok(!c.slapped);
  assert.deepEqual(events.filter((e) => e.type === 'aiAct').map((e) => e.res), ['banned']);
});

test('互動 DOUBLE／OVERDRIVE：banned 牌在倍率下拍了照樣 0 分；駭客牌命中與一般鬼牌命中同分（倍率照舊）', () => {
  { // banned：OVERDRIVE＋DOUBLE 小節
    const { m, P } = mk();
    put(m, 0, 'A', { fx: 'RES', banned: true });
    m.setup(0, { overUntil: 100000, doubleBar: { A: 0 }, combo: 6, score: 1000 });
    const ev = m.input(0, { type: 'slap', track: 'A' }, 0.05);
    assert.deepEqual(ev.map((e) => e.type), ['bannedSlap']);
    assert.equal(P.score, 1000); assert.equal(P.combo, 6);
  }
  const gain = (hackIt) => { // OVERDRIVE 中拍一張需要的鬼牌（駭客牌 vs 一般鬼牌），反應時間相同
    const { m, env, act, P } = mk({ ids: ['A', 'S', 'D'] });
    m.setup(0, { overUntil: 100000, combo: 3 });
    const tAct = tActOf(env, 'hack');
    [0, 1].forEach((si) => { put(m, si, 'A', { slapped: true, num: 3 }); put(m, si, 'S', { slapped: true, num: 3 }); put(m, si, 'D', hackIt ? { num: 5 } : { ...J, t0: tAct }); });
    act('hack');
    assert.equal(!!P.tops.D.hacked, hackIt);
    m.input(0, { type: 'slap', track: 'D' }, tAct + 0.2);
    return P.score;
  };
  const a = gain(true), b = gain(false);
  assert.ok(a > 0); assert.equal(a, b);
});

test('互動 SKIM：banned 牌沒有分數可抽；駭客牌命中照常被抽成', () => {
  { const { m, events, P, N } = mk();
    put(m, 0, 'A', { fx: 'RES', banned: true });
    m.setup(0, { skim: { until: 100000 }, score: 500 }); m.setup(1, { score: 200 });
    m.input(0, { type: 'slap', track: 'A' }, 0.05);
    assert.equal(P.score, 500); assert.equal(N.score, 200); assert.equal(events.filter((e) => e.type === 'skim').length, 0); }
  { const { m, env, act, events, P } = mk({ ids: ['A', 'S', 'D'] });
    m.setup(0, { skim: { until: 100000 } });
    [0, 1].forEach((si) => { put(m, si, 'A', { slapped: true, num: 3 }); put(m, si, 'S', { slapped: true, num: 3 }); put(m, si, 'D', { num: 5 }); });
    const t = act('hack'); void env;
    m.input(0, { type: 'slap', track: 'D' }, t + 0.2);
    assert.equal(last(events, 'slapResult').res, 'hit');
    assert.ok(last(events, 'skim').n > 0); void P; }
});

test('互動 STEAL：沒有互動——STEAL 偷能量與連擊、不碰牌；駭客牌與 FORBIDDEN 旗標不變', () => {
  const { m, act, N } = mk();
  m.setup(1, { energy: 60, combo: 5 });
  onlyA(m);
  act('hack'); const t = act('police');
  const A = N.tops.A;
  assert.ok(A.hacked && A.banned);
  m.cast(0, 1, 'STEAL', t + 0.1);
  assert.ok(N.energy < 60); assert.equal(N.combo, 0);
  assert.equal(N.tops.A, A); assert.ok(A.hacked && A.banned && A.joker);
});

test('互動 REVERSE：banned 牌在反轉中拍了照樣沒作用；NOVA 反轉中對駭客牌的出手不多於平常（乘 REVERSE.novaHit）', () => {
  { const { m, P } = mk();
    put(m, 0, 'A', { banned: true }); m.setup(0, { reverseUntil: 100000, combo: 2 });
    assert.deepEqual(m.input(0, { type: 'slap', track: 'A' }, 0.05).map((e) => e.type), ['bannedSlap']);
    assert.equal(P.combo, 2); }
  const count = (rev) => {
    let n = 0;
    for (let bar = 3; bar < 80; bar++) {
      const { m, act, N } = mk({ ids: ['A', 'S', 'D'] });
      N.ai.skill = 1;
      if (rev) N.reverseUntil = 100000;
      [0, 1].forEach((si) => { put(m, si, 'A', { slapped: true, num: 3 }); put(m, si, 'S', { slapped: true, num: 3 }); put(m, si, 'D', { num: 5, step: bar * 16 - 3 }); });
      act('hack', bar);
      if (N.pending.some((p) => p.act === 'hit')) n++;
    }
    return n;
  };
  const a = count(false), b = count(true);
  assert.ok(b < a, `反轉中 ${b} 次、平常 ${a} 次`);
});

test('互動 FOG（駭客牌）：NOVA 霧化中對駭客牌的出手少於平常（乘 FOG.novaHit，同 onDeal 鬼牌規則）', () => {
  const count = (fog) => {
    let n = 0;
    for (let bar = 3; bar < 80; bar++) {
      const { m, act, N } = mk({ ids: ['A', 'S', 'D'] });
      N.ai.skill = 1;
      if (fog) N.fogUntil = 100000;
      [0, 1].forEach((si) => { put(m, si, 'A', { slapped: true, num: 3 }); put(m, si, 'S', { slapped: true, num: 3 }); put(m, si, 'D', { num: 5, step: bar * 16 - 3 }); });
      act('hack', bar);
      if (N.pending.some((p) => p.act === 'hit')) n++;
    }
    return n;
  };
  const a = count(false), b = count(true);
  assert.ok(b < a, `霧化中 ${b} 次、平常 ${a} 次`);
});

test('互動 TIMESTOP（警察）：時停中的一方不被蓋章，另一方照常', () => {
  const { m, act, P, N } = mk();
  [0, 1].forEach((si) => { put(m, si, 'A', J); put(m, si, 'S'); put(m, si, 'D'); put(m, si, 'F'); });
  P.stopUntil = 10 * 16 + 100;
  act('police');
  assert.ok(!P.tops.A.banned && ['S', 'D', 'F'].every((id) => !P.tops[id].banned), '玩家時停中，牌都沒被蓋');
  assert.equal(N.tops.A.banned, true);
});

test('互動 駭客牌不再是目標：RES／雙生／法則資格全部失效（cardIsTarget false）', () => {
  const { m, act, P } = mk();
  onlyA(m); P.tops.A.fx = 'RES';
  assert.equal(m.cardIsTarget(P.tops.A, null), true);
  act('hack');
  assert.equal(m.cardIsTarget(P.tops.A, null), false);
});

// Minor 8：NOVA 已排的共鳴快照裡有 banned → 作廢並發事件（畫面／量測看得到）
test('NOVA 共鳴快照有 banned：不計分，發 aiHarmVoid（res banned）', () => {
  const { m, events, N } = mk();
  const cs = ['A', 'S', 'D', 'F'].map((id) => put(m, 1, id, { num: 5 }));
  m.setup(1, { score: 100 });
  N.pending.push({ t: 0.1, act: 'harm', snap: cs });
  cs[2].banned = true;
  m.aiTick(1);
  assert.equal(N.score, 100);
  assert.deepEqual(events.filter((e) => e.type === 'aiHarmVoid').map((e) => [e.side, e.res]), [[1, 'banned']]);
  assert.equal(events.filter((e) => e.type === 'aiHarmony').length, 0);
});

// Minor 3：印章種子存在牌上（只在蓋章時設），畫面重繪時由 cardEl 依 banSeed 畫印章
test('banSeed：被蓋章的牌帶 banSeed＝bar×8＋軌序（雙方相同）；沒蓋章的牌沒有這個鍵', () => {
  const { m, act, P, N } = mk();
  [0, 1].forEach((si) => { put(m, si, 'A'); put(m, si, 'S', J); put(m, si, 'D', J); put(m, si, 'F'); });
  act('police', 12);
  for (const S of [P, N]) {
    assert.equal(S.tops.S.banSeed, 12 * 8 + 1); assert.equal(S.tops.D.banSeed, 12 * 8 + 2);
    assert.ok(!('banSeed' in S.tops.A) && !('banSeed' in S.tops.F));
  }
});

test('回放：meta 有躁動 sceneFx 就重建同一場；重播兩次結果相同', () => {
  const rep = { chart: 'full', seed: 5, s0: 0, kind: 'match', laneGapMs: 800, maxEmptyMs: 1250, dropChance: 0, loadout: ['FOG'], levels: {}, branches: {}, growth: null,
    novaOn: true, ai: { skill: 0.78, castChance: 0, harmChance: 0.5, delayMin: 0.25, delayMax: 0.65 }, inputs: [] };
  const sf = BA.sceneFxMeta(BA.charts.full, 5, null, 'dystopia');
  assert.equal(sf.scene, 'dystopia');
  assert.deepEqual(BA.buildSoloMatch({ ...rep, sceneFx: sf }).match.world.sceneFx, sf);
  const run = (r) => { const o = BA.replaySolo(r); return { sig: JSON.stringify([o.me, o.nova, o.events.length]), acts: o.events.filter((e) => e.type === 'sceneHack' || e.type === 'sceneBan').length }; };
  const a = run({ ...rep, sceneFx: sf }), b = run({ ...rep, sceneFx: sf });
  assert.deepEqual(a, b, '同一份回放重播兩次結果相同');
  assert.ok(a.acts > 0, '有駭客／警察事件');
});

// ================= Task 7（設計 §9）：小丑牌機率、感染 =================
test('sceneJokerRate：躁動回 SCENE_CFG.dystopia.jokerRate（0.1625），霓虹／沒有 meta 回 undefined', () => {
  assert.equal(BA.SCENE_CFG.dystopia.jokerRate, 0.1625);
  assert.equal(BA.sceneJokerRate(BA.sceneFxMeta(BA.charts.full, 1, null, 'dystopia')), 0.1625);
  assert.equal(BA.sceneJokerRate(BA.sceneFxMeta(BA.charts.full, 1)), undefined);
  assert.equal(BA.sceneJokerRate(null), undefined);
  assert.equal(BA.sceneJokerRate(undefined), undefined);
});

const deckOf = (c, seed, extra = {}) => {
  const plan = BA.planDeals(c, { gapMs: 800, maxEmptyMs: 1250, holdSteps: BA.CONFIG.linkHoldSteps });
  return { plan, dk: BA.buildDeck({ seed, chart: c, slots: plan.list, dropChance: BA.CONFIG.dropChance, ablPicker: () => 'FOG', ...extra }) };
};
const cardsOf = ({ plan, dk }) => plan.list.map((sl) => dk.cardAt(sl.id, sl.step));

test('jokerRate：省略／undefined／霓虹 meta 的牌堆與改動前逐張相同；躁動鬼牌比例（可抽鬼牌的牌裡）≈ 16.25%', () => {
  for (const c of SONGS) for (const s of [1, 7]) {
    const base = cardsOf(deckOf(c, s));
    assert.deepEqual(cardsOf(deckOf(c, s, { jokerRate: undefined })), base, `${c.id}/${s}`);
    assert.deepEqual(cardsOf(deckOf(c, s, { jokerRate: BA.sceneJokerRate(BA.sceneFxMeta(c, s)) })), base, `${c.id}/${s} neon`);
    assert.deepEqual(cardsOf(deckOf(c, s, { jokerRate: BA.CONFIG.deal.jokerRate })), base, `${c.id}/${s} 明寫預設值`);
  }
  // 可抽鬼牌的牌：不是掉落、不是法則保底（open／pity／floor）、不在 PAIR10 段（deal.js generate 的順序）
  const share = (jr) => {
    let n = 0, j = 0;
    for (const c of SONGS) for (const s of seeds(15)) {
      for (const e of deckOf(c, s, { jokerRate: jr }).dk.log) {
        if (['drop', 'open', 'pity', 'floor'].includes(e.card.why) || e.law === 'PAIR10') continue;
        n++; if (e.card.joker) j++;
      }
    }
    return j / n;
  };
  const d = share(BA.SCENE_CFG.dystopia.jokerRate), n = share(undefined);
  assert.ok(Math.abs(d - 0.1625) < 0.02, `躁動 ${(d * 100).toFixed(2)}%`);
  assert.ok(Math.abs(n - 0.0625) < 0.02, `預設 ${(n * 100).toFixed(2)}%`);
});

test('回放：躁動 meta 的 replay 牌堆＝jokerRate 16.25% 的牌堆；霓虹／無場景 replay 牌堆與預設相同', () => {
  const rep = { chart: 'full', seed: 9, s0: 0, kind: 'match', laneGapMs: 800, maxEmptyMs: 1250, dropChance: BA.CONFIG.dropChance, loadout: ['FOG'], levels: {}, branches: {}, growth: null,
    novaOn: true, ai: { skill: 0.78, castChance: 0, harmChance: 0.5, delayMin: 0.25, delayMax: 0.65 }, inputs: [] };
  const C = BA.charts.full;
  const plan = BA.planDeals(C, { gapMs: 800, maxEmptyMs: 1250, holdSteps: BA.CONFIG.linkHoldSteps });
  const mkDeck = (jr) => BA.buildDeck({ seed: 9, chart: C, slots: plan.list, dropChance: rep.dropChance, ablPicker: BA.dropPick, jokerRate: jr });
  const list = (dk) => plan.list.map((sl) => dk.cardAt(sl.id, sl.step));
  assert.deepEqual(list(BA.buildSoloMatch({ ...rep, sceneFx: BA.sceneFxMeta(C, 9, null, 'dystopia') }).deck), list(mkDeck(0.1625)));
  assert.deepEqual(list(BA.buildSoloMatch({ ...rep, sceneFx: BA.sceneFxMeta(C, 9) }).deck), list(mkDeck()));
  assert.deepEqual(list(BA.buildSoloMatch(rep).deck), list(mkDeck()));
  assert.notDeepEqual(list(mkDeck(0.1625)), list(mkDeck()));
});

// 感染：直接擺牌＋駭客，再用 dealNow 走真的 deal()／NOVA onDeal
const plain = (dk, id, from) => { // 該軌 from 之後第一個「基礎牌不是陷阱／鬼牌／掉落」的計畫落點
  for (let st = dk.nextSlotAfter(id, from); st !== null; st = dk.nextSlotAfter(id, st)) { const b = dk.cardAt(id, st); if (!b.trap && !b.joker && b.fx !== 'ABL') return st; }
  return null;
};
function infectSetup(o = {}) {
  const x = mk({ deck: true, ids: ['A', 'S'], ...o });
  if (o.sceneFx) x.m.world.sceneFx = o.sceneFx; // Task 10：給 meta 時依 paired 決定感染結束
  [0, 1].forEach((si) => { put(x.m, si, 'A'); put(x.m, si, 'S', { slapped: true }); });
  x.act('hack', 10); // 只有 A 可駭
  x.dk = x.env.deck();
  x.deal = (si, id, st) => { const t = st * x.env.step(); x.m.dealNow(si, id, st, t, t); return x.m.sides[si].tops[id]; };
  return x;
}

test('感染：駭客後被駭軌落下的新牌（雙方）都變駭客小丑牌，到同組警察 actStep 為止；別條軌不受影響；牌堆基礎牌不變', () => {
  const x = infectSetup(), { m, dk, events } = x;
  assert.deepEqual(m.world.sceneInfect, { track: 'A', untilStep: 12 * 16 + BA.SCENE_CFG.actStep.police }); // 沒有 meta＝bar＋pairGap
  const st = plain(dk, 'A', 10 * 16 + 6);
  assert.ok(st !== null && st < 12 * 16 + 8, `落點 ${st}`);
  for (const si of [0, 1]) {
    const c = x.deal(si, 'A', st);
    assert.ok(c.joker && c.hacked && c.num === 0 && c.color === 'JOKER' && c.sym === '★' && c.fx === null, `side ${si}`);
    assert.equal(c.t0, st * x.env.step(), 't0＝落牌時刻');
  }
  assert.equal(last(events, 'deal').infected, true);
  assert.equal(last(events, 'aiDeal').infected, true);
  assert.ok(!dk.cardAt('A', st).joker && !('hacked' in dk.cardAt('A', st)), '共用牌堆的基礎牌沒被改');
  const ss = plain(dk, 'S', 10 * 16 + 6);
  for (const si of [0, 1]) assert.ok(!('hacked' in x.deal(si, 'S', ss)), '別條軌不感染');
  assert.ok(!('infected' in last(events, 'deal')) && !('infected' in last(events, 'aiDeal')), '沒感染的事件沒有 infected 鍵');
});

test('感染邊界：剛好在 untilStep 落下的牌不感染；警察 sceneAct 後落下的牌不感染（sceneInfect 被刪掉）', () => {
  { const x = infectSetup(), until = x.m.world.sceneInfect.untilStep;
    for (const si of [0, 1]) assert.ok(!('hacked' in x.deal(si, 'A', until)), `side ${si}：step＝untilStep`);
    assert.ok(x.deal(0, 'A', until - 1).hacked, '對照：前一步會感染'); }
  { const x = infectSetup();
    x.act('police', 12);
    assert.ok(!('sceneInfect' in x.m.world));
    const st = plain(x.dk, 'A', 12 * 16 + 8);
    for (const si of [0, 1]) assert.ok(!('hacked' in x.deal(si, 'A', st)), `side ${si}`); }
});

test('感染：陷阱／鬼牌不感染（鬼牌保持鬼牌、不標 hacked）；時停側、沒開的 NOVA 跳過', () => {
  let x = null, trap = null, jok = null;
  for (let seed = 1; seed < 60 && (trap === null || jok === null); seed++) { // 找 A 軌同時有陷阱與鬼牌基礎牌的種子
    x = infectSetup({ seed }); trap = null; jok = null;
    for (let st = x.dk.nextSlotAfter('A', 0); st !== null && (trap === null || jok === null); st = x.dk.nextSlotAfter('A', st)) {
      const b = x.dk.cardAt('A', st);
      if (b.trap && trap === null) trap = st;
      if (b.joker && jok === null) jok = st;
    }
  }
  assert.ok(trap !== null && jok !== null);
  x.m.world.sceneInfect.untilStep = 1e9; // 拉長感染期，陷阱與鬼牌落點都在期內
  for (const si of [0, 1]) {
    const t = x.deal(si, 'A', trap); assert.ok(t.trap && !t.joker && !('hacked' in t), `side ${si} 陷阱`);
    const j = x.deal(si, 'A', jok); assert.ok(j.joker && !('hacked' in j), `side ${si} 鬼牌`);
  }
  // 時停：玩家側跳過，NOVA 照常
  const y = infectSetup(), st = plain(y.dk, 'A', 10 * 16 + 6);
  y.P.stopUntil = 1e9;
  assert.ok(!('hacked' in y.deal(0, 'A', st)));
  assert.ok(y.deal(1, 'A', st).hacked);
  // NOVA 沒開：不感染（玩家側照常）
  const z = infectSetup({ nova: false }), sz = plain(z.dk, 'A', 10 * 16 + 6);
  assert.ok(!('hacked' in z.deal(1, 'A', sz)));
  assert.ok(z.deal(0, 'A', sz).hacked);
});

test('感染：被駭軌的牌原本是 LINK／DOUBLE 等特效時雙方都不生效（NOVA 在判定前就套用）', () => {
  let x = null, st = null;
  for (let seed = 1; seed < 60 && st === null; seed++) {
    x = infectSetup({ seed });
    for (let s = x.dk.nextSlotAfter('A', 0); s !== null; s = x.dk.nextSlotAfter('A', s)) { const b = x.dk.cardAt('A', s); if (b.fx === 'LINK' || b.fx === 'DOUBLE') { st = s; break; } }
  }
  assert.ok(st !== null, '找不到 LINK／DOUBLE 落點');
  x.m.world.sceneInfect.untilStep = 1e9;
  const before = [x.P, x.N].map((S) => [S.linkUntil || 0, JSON.stringify(S.doubleBar)]);
  for (const si of [0, 1]) assert.equal(x.deal(si, 'A', st).fx, null);
  assert.deepEqual([x.P, x.N].map((S) => [S.linkUntil || 0, JSON.stringify(S.doubleBar)]), before);
});

test('NOVA 對感染牌照鬼牌規則判定：出手延遲含 jokerAi.extraDelay；需要時 hit、不需要時只會 wrong；同種子相同', () => {
  const runOnce = (bar) => {
    const x = mk({ deck: true, ids: ['A', 'S', 'D'], seed: bar });
    x.N.ai.skill = 1; x.N.ai.delayMin = 0.25; x.N.ai.delayMax = 0.65;
    [0, 1].forEach((si) => { put(x.m, si, 'A', { slapped: true, num: 3 }); put(x.m, si, 'S', { slapped: true, num: 3 }); put(x.m, si, 'D', { num: 5 }); });
    x.act('hack', bar);
    const dk = x.env.deck(), st = plain(dk, 'D', bar * 16 + 6);
    if (st === null || st >= (bar + 2) * 16 + 8) return null;
    const t = st * x.env.step();
    x.N.pending.length = 0;
    x.m.dealNow(1, 'D', st, t, t);
    const c = x.N.tops.D;
    assert.ok(c.hacked, `bar ${bar}`);
    return x.N.pending.filter((p) => p.card === c).map((p) => [p.act, +(p.t - t).toFixed(9)]);
  };
  let hits = 0, n = 0;
  for (let bar = 3; bar < 40; bar++) {
    const a = runOnce(bar);
    if (a === null) continue;
    n++;
    assert.deepEqual(a, runOnce(bar), `bar ${bar} 同種子`);
    assert.ok(a.length <= 1);
    for (const [act, dt] of a) { assert.ok(act === 'hit' || act === 'wrong'); assert.ok(dt >= 0.25 + BA.CONFIG.jokerAi.extraDelay - 1e-9, `延遲 ${dt}`); if (act === 'hit') hits++; }
  }
  assert.ok(n > 10 && hits > 0, `樣本 ${n}、hit ${hits}`);
});

test('感染整首（真 meta）：雙方都有感染牌、都在 [駭客 actStep, 感染結束) 內（配對＝同群警察、沒配＝+16 步）；playerAi 不拍 banned；回放兩次一致', () => {
  let infP = 0, infN = 0, bannedSlaps = 0, unpaired = 0;
  for (const seed of [3, 4, 5, 6, 7, 8]) {
    const C = BA.charts.full, meta = BA.sceneFxMeta(C, seed, null, 'dystopia');
    const { m, env } = build(seed, C, { sceneFx: meta, jokerRate: BA.sceneJokerRate(meta) }); // 真牌堆小丑牌率（16.25%）
    const wins = []; // Task 10：配對＝到同群警察 actStep；沒配對＝駭客 actStep＋soloInfectSteps
    meta.kinds.forEach((k, i) => { if (k !== 'hack') return; const a = meta.bars[i] * 16 + BA.SCENE_CFG.actStep.hack; wins.push([a, meta.paired[i] ? meta.bars[i + 1] * 16 + BA.SCENE_CFG.actStep.police : a + BA.SCENE_CFG.dystopia.soloInfectSteps]); });
    if (meta.kinds.some((k, i) => k === 'hack' && !meta.paired[i])) unpaired++;
    const inWin = (st) => wins.some(([a, b]) => st >= a && st < b);
    let s = 1; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const STEP = env.step();
    const pl = BA.createPlayerAi(m, { p: 1, rtMu: 0.4, rtSd: 0.05, stepSec: STEP }, R);
    m.on((e) => {
      if (e.type === 'deal' && e.infected) { infP++; assert.ok(inWin(e.step), `玩家 ${e.step}`); assert.ok(e.card.hacked && e.card.joker); }
      if (e.type === 'aiDeal' && e.infected) { infN++; assert.ok(inWin(e.step), `NOVA ${e.step}`); assert.ok(m.sides[1].tops[e.track].hacked); }
      if (e.type === 'bannedSlap' && e.side === 0) bannedSlaps++;
    });
    for (let st = 0; st < env.totalSteps + 16; st++) {
      const t = st * STEP;
      if (st < env.totalSteps) BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step: st, t, novaOn: true, push: (e) => m.enqueue(e) });
      m.advance(t); pl.run(t);
      for (;;) { const nt = pl.next(); if (!(nt < t + STEP)) break; m.advance(nt); pl.run(nt); }
    }
  }
  assert.ok(infP > 0 && infN > 0, `玩家感染 ${infP}、NOVA 感染 ${infN}`);
  assert.ok(unpaired > 0, '樣本裡沒有沒配對的駭客，+16 步的窗口沒有被驗到');
  assert.equal(bannedSlaps, 0);
  const rep = { chart: 'full', seed: 5, s0: 0, kind: 'match', laneGapMs: 800, maxEmptyMs: 1250, dropChance: BA.CONFIG.dropChance, loadout: ['FOG'], levels: {}, branches: {}, growth: null,
    novaOn: true, ai: { skill: 0.78, castChance: 0, harmChance: 0.5, delayMin: 0.25, delayMax: 0.65 }, inputs: [], sceneFx: BA.sceneFxMeta(BA.charts.full, 5, null, 'dystopia') };
  const run = () => { const o = BA.replaySolo(rep); return { sig: JSON.stringify([o.me, o.nova, o.events.length]), inf: o.events.filter((e) => (e.type === 'deal' || e.type === 'aiDeal') && e.infected).length }; };
  const a = run();
  assert.deepEqual(a, run());
  assert.ok(a.inf > 0, '回放裡有感染牌');
});

// ================= Task 10（設計 §10）：不固定配對的感染結束 =================
const dmeta = (bars, kinds, paired) => ({ scene: 'dystopia', bars, kinds, routes: bars.map(() => null), seed: 1, ...(paired ? { paired } : {}) });
test('感染 Task 10：沒配對的駭客 → 駭客生效後 16 步結束，之後落下的牌不感染（雙方）；警察沒來也一樣', () => {
  const x = infectSetup({ sceneFx: dmeta([10, 20], ['hack', 'police'], [false, null]) }); // 下一項是單獨警察（不是同群）
  const until = 10 * 16 + BA.SCENE_CFG.actStep.hack + BA.SCENE_CFG.dystopia.soloInfectSteps;
  assert.deepEqual(x.m.world.sceneInfect, { track: 'A', untilStep: until });
  for (const si of [0, 1]) assert.ok(!('hacked' in x.deal(si, 'A', until)), `side ${si}：step＝untilStep 不感染`);
  for (const si of [0, 1]) assert.ok(!('hacked' in x.deal(si, 'A', until + 5)), `side ${si}：之後不感染`);
  assert.ok(x.deal(0, 'A', until - 1).hacked, '對照：前一步會感染');
});
test('感染 Task 10：有配對 → 到同群警察 actStep 為止；舊 meta（沒有 paired）照 Task 7 推定', () => {
  const pol = (bar) => bar * 16 + BA.SCENE_CFG.actStep.police;
  assert.equal(infectSetup({ sceneFx: dmeta([10, 12], ['hack', 'police'], [true, null]) }).m.world.sceneInfect.untilStep, pol(12));
  // 舊 meta（沒有 paired）的結果釘成寫死的數字（bar 10 駭客：12*16+8＝200），之後動到舊分支會在這裡被抓到
  assert.equal(infectSetup({ sceneFx: dmeta([10, 12], ['hack', 'police']) }).m.world.sceneInfect.untilStep, 200, '舊 meta：下一項 police＝同組');
  assert.equal(infectSetup({ sceneFx: dmeta([10, 18], ['hack', 'hack']) }).m.world.sceneInfect.untilStep, 200, '舊 meta：下一項不是 police＝bar＋pairGap');
  assert.equal(pol(12), 200);
});
test('回放 Task 10：舊（Task 7 形狀、沒有 paired）的躁動 meta 照舊重播且兩次一致；新 meta 有沒配對駭客的一場也兩次一致', () => {
  const rep = { chart: 'full', seed: 5, s0: 0, kind: 'match', laneGapMs: 800, maxEmptyMs: 1250, dropChance: 0, loadout: ['FOG'], levels: {}, branches: {}, growth: null,
    novaOn: true, ai: { skill: 0.78, castChance: 0, harmChance: 0.5, delayMin: 0.25, delayMax: 0.65 }, inputs: [] };
  const run = (sf) => { const o = BA.replaySolo({ ...rep, sceneFx: sf }); return JSON.stringify([o.me, o.nova, o.events.filter((e) => e.type === 'sceneHack' || e.type === 'sceneBan' || e.infected).length]); };
  const old = dmeta([8, 10, 22, 24, 30, 32], ['hack', 'police', 'hack', 'police', 'hack', 'police']);
  assert.equal(run(old), run(old));
  // 釘住舊 meta 的重播簽名（Task 10 實測）：舊分支若改動，這個值會變
  assert.equal(run(old), '[{"score":0,"maxCombo":0,"hits":0,"misses":40,"harmonies":0},{"score":7130},18]');
  let seed = 1; while (BA.sceneFxMeta(BA.charts.full, seed, null, 'dystopia').paired.every((p) => p !== false)) seed++;
  const sf = BA.sceneFxMeta(BA.charts.full, seed, null, 'dystopia');
  assert.equal(run(sf), run(sf));
});
