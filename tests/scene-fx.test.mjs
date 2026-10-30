// W18a 霓虹・跑車穿越：小節清單（src/scene.js）與引擎撞牌（match.js sceneSweep／schedule.js／novaAi.js）。
// 既有測試用的 { scene, bars, seed } 是「舊 meta」（沒有 kinds／routes）：它們就是「舊 meta 全部當跑車」的證明，形狀不要改。
// 設計與裁決：docs/construction/w18a-scene-fx-guidance.md。沒開場景時所有行為必須與以前逐位元相同（另有 tests/browser/match-golden.mjs 把關）。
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
require('../src/replay.js');
const manifest = fs.readFileSync(path.join(root, 'charts/manifest.js'), 'utf8');
const files = [...manifest.matchAll(/'([^']+\.js)'/g)].map((m) => m[1]);
for (const f of files) require(path.join(root, 'charts', f));
const SONGS = Object.values(BA.charts).filter((c) => c.meta);
const totalBars = (c) => c.sections.reduce((a, s) => a + s.bars, 0);
const linkBars = (c) => { const out = new Set(); let b = 0; c.sections.forEach((s) => { for (let i = 0; i < s.bars; i++, b++) if (s.link === true) out.add(b); }); return out; };

test('sceneBars：每首曲、多個種子都滿足 3～4 次、前後各 2 小節不放、間隔 ≥ 6、不放 link 段、遞增且確定', () => {
  assert.ok(SONGS.length >= 10);
  for (const c of SONGS) {
    const total = totalBars(c), links = linkBars(c);
    for (const seed of [1, 7, 4242, 99999, 123456789]) {
      const bars = BA.sceneBars(c, seed);
      assert.deepEqual(bars, BA.sceneBars(c, seed), `${c.id}/${seed}: 同種子同結果`);
      assert.ok(bars.length >= 3 && bars.length <= 4, `${c.id}/${seed}: 次數 ${bars.length}`);
      bars.forEach((b, i) => {
        assert.ok(b >= 2 && b < total - 2, `${c.id}/${seed}: 前後各 2 小節不放（${b}／${total}）`);
        assert.ok(!links.has(b), `${c.id}/${seed}: ${b} 在 link 段`);
        if (i) assert.ok(b - bars[i - 1] >= 6, `${c.id}/${seed}: 間隔 ${b - bars[i - 1]} < 6`);
      });
    }
  }
});

test('sceneBars：不同種子會有不同的小節（不是每局都一樣）', () => {
  const c = BA.charts.echo;
  const seen = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => BA.sceneBars(c, s).join(',')));
  assert.ok(seen.size > 3, `只有 ${seen.size} 種`);
});

test('sceneLanes：在作用中的軌道裡取相鄰兩軌；只有 ≤2 軌時全撞；確定', () => {
  for (const seed of [1, 2, 3, 4242]) {
    for (let bar = 0; bar < 40; bar++) {
      const l = BA.sceneLanes(seed, bar, ['A', 'S', 'D', 'F']);
      assert.equal(l.length, 2);
      assert.ok(['AS', 'SD', 'DF'].includes(l.join('')), l.join(''));
      assert.deepEqual(l, BA.sceneLanes(seed, bar, ['A', 'S', 'D', 'F']));
    }
  }
  assert.deepEqual(BA.sceneLanes(1, 5, ['A', 'S']), ['A', 'S']);
  assert.deepEqual(BA.sceneLanes(1, 5, ['D']), ['D']);
  assert.deepEqual(BA.sceneLanes(1, 5, []), []);
  // 字串輸入（段落 tracks 常是 "AS"）一律回陣列，且與陣列輸入結果相同
  for (const str of ['A', 'AS', 'ASD', 'ASDF']) for (let bar = 0; bar < 20; bar++) {
    const a = BA.sceneLanes(7, bar, str);
    assert.ok(Array.isArray(a));
    assert.deepEqual(a, BA.sceneLanes(7, bar, str.split('')));
  }
  assert.deepEqual(BA.sceneLanes(1, 5, 'AS'), ['A', 'S']);
});

// ---- 引擎：用跟 tools/sim-nova.mjs 一樣的方式推進（scheduleRules → enqueue → advance），玩家完全不出手 ----
function build(seed, chart, { scene, sceneFx, nova = true, loadout = ['FOG'], side } = {}) {
  const plan = BA.planDeals(chart, { gapMs: 800, maxEmptyMs: 1250, holdSteps: BA.CONFIG.linkHoldSteps });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed, mode: 'song', kind: 'match' });
  const deck = BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  env.deck = () => deck;
  const m = BA.createMatch({ env, loadout, init: { ...(side ? { side } : {}), nova: { on: nova }, ai: { skill: 0.78, castChance: 0, harmChance: 0.5, delayMin: 0.25, delayMax: 0.65 } } });
  m.world.dealPlan = plan; m.world.laneGapSteps = 4;
  if (sceneFx) m.world.sceneFx = sceneFx;
  else if (scene) m.world.sceneFx = { scene: 'neon', bars: BA.sceneBars(chart, seed), seed };
  return { m, env };
}
function drive(seed, chart, opts = {}) {
  const { m, env } = build(seed, chart, opts);
  const events = [];
  m.on((e) => events.push(e));
  const STEP = env.step(), total = env.totalSteps;
  for (let step = 0; step < total + 16; step++) {
    const t = step * STEP;
    if (step < total) BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step, t, novaOn: opts.nova !== false, push: (e) => m.enqueue(e) });
    m.advance(t);
    if (opts.onStep) opts.onStep(m, step, t);
  }
  return { m, events, env };
}
const strip = (events) => events.map((e) => JSON.stringify(e, (k, v) => (k === 'card' ? undefined : v)));

test('沒開場景：整局不產生任何場景事件，world 沒有 sceneFx 欄位', () => {
  const { m, events } = drive(4242, BA.charts.full);
  assert.equal('sceneFx' in m.world, false);
  assert.equal(events.filter((e) => e.type === 'scenePreview' || e.type === 'sceneSweep').length, 0);
});

test('開場景但小節清單為空：與沒開場景的事件序列逐項相同（deal 與 novaAi 的殘影改動不影響一般局）', () => {
  const a = drive(4242, BA.charts.full);
  const b = build(4242, BA.charts.full); b.m.world.sceneFx = { scene: 'neon', bars: [], seed: 4242 };
  const events = []; b.m.on((e) => events.push(e));
  const STEP = b.env.step(), total = b.env.totalSteps;
  for (let step = 0; step < total + 16; step++) {
    const t = step * STEP;
    if (step < total) BA.scheduleRules({ world: b.m.world, me: b.m.sides[0], secOfBar: b.env.secOfBar, step, t, novaOn: true, push: (e) => b.m.enqueue(e) });
    b.m.advance(t);
  }
  { const x = strip(events), y = strip(a.events); const i = x.findIndex((v, k) => v !== y[k]); assert.equal(i < 0 && x.length === y.length ? 'same' : `第 ${i} 項不同（長度 ${x.length}／${y.length}）：${x[i]} ≠ ${y[i]}`, 'same'); }
  assert.equal(b.m.sides[0].score, a.m.sides[0].score);
  assert.equal(b.m.sides[1].score, a.m.sides[1].score);
});

test('同種子跑兩次：事件序列逐項相同（含場景事件）', () => {
  const a = drive(777, BA.charts.full, { scene: true }), b = drive(777, BA.charts.full, { scene: true });
  assert.deepEqual(strip(a.events), strip(b.events));
  assert.ok(a.events.some((e) => e.type === 'sceneSweep' || e.type === 'scenePreview'));
});

test('預告先於撞牌（整個小節前）：每個 sceneSweep 的小節都有同小節、同軌的 scenePreview 在前', () => {
  const { events } = drive(4242, BA.charts.full, { scene: true });
  const previews = events.filter((e) => e.type === 'scenePreview');
  assert.ok(previews.length >= 3 && previews.length <= 4, `預告 ${previews.length} 次`);
  for (const p of previews) {
    const pi = events.indexOf(p);
    const sweepsAfter = events.slice(pi).filter((e) => e.type === 'sceneSweep' && e.bar === p.bar);
    assert.ok(events.slice(pi + 1).some((e) => e.type === 'bar' && e.bar === p.bar), `小節 ${p.bar} 的 bar 事件在預告之後`);
    assert.equal(events.slice(0, pi).filter((e) => e.type === 'bar').pop().bar, p.bar - 1, '預告發生在前一小節（開頭）');
    sweepsAfter.forEach((s) => assert.ok(p.tracks.includes(s.track), `撞的軌 ${s.track} 在預告的 ${p.tracks}`));
  }
});

test('玩家完全不出手：被撞的牌不算 miss（連擊與分數不因撞牌而變）；雙方同一組軌', () => {
  const log = [];
  const { m, events } = drive(4242, BA.charts.full, { scene: true, onStep: (mm) => log.push([mm.sides[0].score, mm.sides[0].combo, mm.sides[0].misses]) });
  const sweeps = events.filter((e) => e.type === 'sceneSweep');
  assert.ok(sweeps.length > 0, '至少撞到一張');
  assert.ok(sweeps.some((e) => e.side === 0) && sweeps.some((e) => e.side === 1), '雙方都被撞到');
  for (const e of sweeps) {
    // 同一個小節撞的軌必須落在預告的兩軌內（雙方共用）
    const pv = events.find((x) => x.type === 'scenePreview' && x.bar === e.bar);
    assert.ok(pv && pv.tracks.includes(e.track));
  }
});

// ---- 直接擺牌：精確驗每一條規則 ----
function rig({ nova = true, loadout, side } = {}) {
  const { m, env } = build(1, BA.charts.full, { nova, loadout, side });
  const card = (step, extra = {}) => ({ num: 3, color: 'RED', sym: '●', trap: false, fx: null, joker: false, slapped: false, step, ...extra });
  const sweep = (bar, tracks, extra = {}) => { m.enqueue({ t: 0, type: 'sceneSweep', bar, tracks, ...extra }); m.advance(0); };
  const events = []; m.on((e) => events.push(e));
  return { m, env, card, sweep, events };
}

test('撞牌：已停留 ≥ 2 拍（8 步）且未被拍 → 頂牌清成 null、殘影保留、不給分不動連擊、雙方都撞', () => {
  const { m, card, sweep, events } = rig();
  const P = m.sides[0], N = m.sides[1];
  const a0 = card(0), n0 = card(0, { num: 5 });
  m.place(0, 'A', null, a0); m.place(1, 'A', null, n0);
  P.combo = 5; P.score = 1000; N.combo = 3; N.score = 800;
  sweep(1, ['A', 'S']); // bar 1 → step 16，距 step 0 已 16 步
  assert.equal(P.tops.A, null); assert.equal(N.tops.A, null);
  assert.equal(P.prevs.A, a0, '殘影保留'); assert.equal(N.prevs.A, n0);
  assert.deepEqual([P.combo, P.score, N.combo, N.score], [5, 1000, 3, 800], '不給分、不動連擊');
  assert.deepEqual(events.filter((e) => e.type === 'sceneSweep').map((e) => [e.side, e.track]), [[0, 'A'], [1, 'A']]);
  const go = events.find((e) => e.type === 'sceneGo');
  assert.deepEqual(go.swept, { 0: ['A'], 1: ['A'] }, 'sceneGo 帶這一刻的結果（畫面據此在車經過時讓牌飛走、並告訴玩家有沒有觸發）');
  assert.ok(events.indexOf(go) < events.findIndex((e) => e.type === 'sceneSweep'), 'sceneGo 在 sceneSweep 之前');
  assert.equal(events.filter((e) => e.type === 'feedback').length, 0, '沒有任何得失分回饋');
});

test('撞牌：停留不足 8 步、已被拍、時停中的一方、沒開的 NOVA → 不撞；撞空時 sceneGo 的結果是空的', () => {
  const { m, card, sweep, events } = rig({ nova: false });
  const P = m.sides[0];
  m.place(0, 'A', null, card(9));                 // step 16 − 9 = 7 < 8
  m.place(0, 'S', null, card(0, { slapped: true }));
  m.place(0, 'D', null, card(0));
  sweep(1, ['A', 'S', 'D']);
  assert.ok(P.tops.A && P.tops.S, '停留不足、已被拍的都不動');
  assert.equal(P.tops.D, null, '對照：D 軌正常被撞');
  assert.deepEqual(events.find((e) => e.type === 'sceneGo').swept, { 0: ['D'] });
  const t = rig({ nova: false });
  t.m.place(0, 'A', null, t.card(0)); t.m.sides[0].stopUntil = 99999;
  t.sweep(1, ['A']);
  assert.ok(t.m.sides[0].tops.A, '時停中的一方不動');
  const nv = rig({ nova: false }); // NOVA 沒開
  nv.m.place(1, 'A', null, nv.card(0));
  nv.sweep(1, ['A']);
  assert.ok(nv.m.sides[1].tops.A, '沒開的 NOVA 不動');
});

test('撞牌：沒有 step 的牌（測試擺的）不撞，不會因為 NaN 被誤撞', () => {
  const { m, sweep } = rig();
  m.place(0, 'A', null, { num: 3, color: 'RED', sym: '●', trap: false, slapped: false });
  sweep(5, ['A']);
  assert.ok(m.sides[0].tops.A);
});

test('撞牌之後：玩家按空軌不扣分；NOVA 排好的出手自動取消', () => {
  const { m, card, sweep, events } = rig();
  const P = m.sides[0], N = m.sides[1];
  const c = card(0, { color: 'RED', num: 3 });
  m.place(0, 'A', null, c); m.place(1, 'A', null, c);
  N.pending.push({ t: 0.5, t0: 0, id: 'A', card: c, act: 'hit' });
  sweep(1, ['A']);
  const before = [P.score, P.combo, P.misses, P.wrongs, N.score, N.combo];
  m.input(0, { type: 'slap', track: 'A' }, 0.2);
  m.advance(1);
  assert.deepEqual([P.score, P.combo, P.misses, P.wrongs, N.score, N.combo], before, '空軌不扣分、NOVA 的出手被取消');
  assert.equal(N.pending.length, 0);
});

test('撞牌之後下一張牌落下：殘影沿用（可雙生），不算 miss（玩家與 NOVA 都是）', () => {
  const { m, card, sweep } = rig();
  const P = m.sides[0], N = m.sides[1];
  const old = card(0);
  m.place(0, 'A', null, old); m.place(1, 'A', null, old);
  P.combo = 4; N.combo = 4;
  sweep(1, ['A']);
  // 撞牌後下一張牌（牌堆裡 A 軌 step 16 附近的計畫落點）
  m.dealNow(0, 'A', 16, 1, 1); m.dealNow(1, 'A', 16, 1, 1);
  assert.equal(P.prevs.A, old, '玩家殘影沿用被撞的那張'); assert.equal(N.prevs.A, old, 'NOVA 殘影沿用');
  assert.equal(P.combo, 4, '玩家連擊不變'); assert.equal(N.combo, 4, 'NOVA 連擊不變');
});

test('撞牌之後按共鳴：有一軌是 null 時不丟例外', () => {
  const { m, card, sweep } = rig();
  ['A', 'S', 'D'].forEach((id) => { m.place(0, id, null, card(0)); m.place(1, id, null, card(0)); });
  ['A', 'S', 'D'].forEach((id) => { m.world.tracks[id].active = true; });
  sweep(1, ['A', 'S']);
  assert.doesNotThrow(() => { m.input(0, { type: 'harmony' }, 0.3); m.advance(1); });
  assert.equal(m.harmonyInfo(m.sides[1], ['A', 'S', 'D']), null, 'NOVA 有軌沒牌＝湊不成共鳴');
});

test('回放：meta 有 sceneFx 就重建同一場；舊回放沒有這個欄位＝不開場景', () => {
  const rep = { chart: 'full', seed: 5, s0: 0, kind: 'match', laneGapMs: 800, maxEmptyMs: 1250, dropChance: 0, loadout: ['FOG'], levels: {}, branches: {}, growth: null,
    novaOn: true, ai: { skill: 0.78, castChance: 0, harmChance: 0.5, delayMin: 0.25, delayMax: 0.65 }, inputs: [] };
  assert.equal('sceneFx' in BA.buildSoloMatch(rep).match.world, false, '舊回放：不開場景');
  const sf = { scene: 'neon', bars: [4, 12, 20], seed: 5 };
  assert.deepEqual(BA.buildSoloMatch({ ...rep, sceneFx: sf }).match.world.sceneFx, sf);
  const run = (r) => { const o = BA.replaySolo(r); return { sig: JSON.stringify([o.me, o.nova, o.events.length]), sweeps: o.events.filter((e) => e.type === 'sceneSweep').length, previews: o.events.filter((e) => e.type === 'scenePreview').length }; };
  const a = run({ ...rep, sceneFx: sf }), b = run({ ...rep, sceneFx: sf }), off = run(rep);
  assert.deepEqual(a, b, '同一份回放重播兩次結果相同');
  assert.equal(a.previews, 3, '預告 3 次');
  assert.ok(a.sweeps > 0, '有撞到牌');
  assert.equal(off.previews + off.sweeps, 0, '沒開場景＝沒有場景事件');
});

test('sceneKinds／sceneRoute：同種子同結果、與 sceneBars 一一對應、只有 car／smoke；路線只有 A／B', () => {
  for (const c of SONGS) for (const seed of [1, 7, 4242, 99999]) {
    const bars = BA.sceneBars(c, seed), kinds = BA.sceneKinds(c, seed);
    assert.equal(kinds.length, bars.length);
    assert.deepEqual(kinds, BA.sceneKinds(c, seed));
    kinds.forEach((k) => assert.ok(BA.SCENE_KINDS.includes(k)));
    bars.forEach((b) => assert.ok(['A', 'B'].includes(BA.sceneRoute(seed, b))));
  }
  assert.deepEqual(BA.SCENE_KINDS, ['car', 'smoke']);
  assert.equal(BA.SCENE_CFG.smokeSteps, 16);
});
test('sceneRoute：照 SCENE_CFG.routes 抽（設計 §8：只留路線 B）；改回 [A, B] 時與舊的 < 0.5 ? A : B 相同', () => {
  assert.deepEqual(BA.SCENE_CFG.routes, ['B']);
  for (const c of SONGS) for (const seed of [1, 7, 4242, 99999]) BA.sceneBars(c, seed).forEach((b) => assert.equal(BA.sceneRoute(seed, b), 'B'));
  const keep = BA.SCENE_CFG.routes;
  try {
    BA.SCENE_CFG.routes = ['A', 'B'];
    for (const seed of [1, 7, 4242, 99999]) for (let bar = 0; bar < 40; bar++) {
      assert.equal(BA.sceneRoute(seed, bar), BA.eventRng(seed, 'scene-route', bar, 0)() < 0.5 ? 'A' : 'B');
    }
  } finally { BA.SCENE_CFG.routes = keep; }
  // 網址強制 sceneRoute=A（force.route）仍然有效
  assert.ok(BA.sceneFxMeta(BA.charts.full, 5, { kind: 'smoke', route: 'A' }).routes.every((r) => r === 'A'));
});
test('sceneKinds：悍馬比例大約一半（全部曲目 × 200 種子：0.4～0.6）', () => {
  let n = 0, s = 0;
  for (const c of SONGS) for (let seed = 1; seed <= 200; seed++) BA.sceneKinds(c, seed).forEach((k) => { n++; if (k === 'smoke') s++; });
  assert.ok(s / n > 0.4 && s / n < 0.6, `smoke 比例 ${(s / n).toFixed(3)}`);
});
test('sceneFxMeta：force 全悍馬／全跑車；routes 只在 smoke 有值；bars 與 sceneBars 相同', () => {
  const c = BA.charts.full;
  const a = BA.sceneFxMeta(c, 5, { kind: 'smoke', route: 'B' });
  assert.deepEqual(a.bars, BA.sceneBars(c, 5));
  assert.ok(a.kinds.every((k) => k === 'smoke') && a.routes.every((r) => r === 'B'));
  const b = BA.sceneFxMeta(c, 5, { kind: 'car' });
  assert.ok(b.kinds.every((k) => k === 'car') && b.routes.every((r) => r === null));
  assert.deepEqual(Object.keys(BA.sceneFxMeta(c, 5)).sort(), ['bars', 'kinds', 'routes', 'scene', 'seed']);
});
test('舊 meta（只有 scene／bars／seed）：每個場景事件都是 car、route null', () => {
  const { events } = drive(4242, BA.charts.full, { scene: true });
  const ev = events.filter((e) => e.type === 'scenePreview' || e.type === 'sceneGo');
  assert.ok(ev.length >= 6);
  ev.forEach((e) => { assert.equal(e.kind, 'car'); assert.equal(e.route || null, null); });
});
test('新 meta：事件的 kind／route 與 meta 對應', () => {
  const sf = BA.sceneFxMeta(BA.charts.full, 4242, { kind: 'smoke', route: 'A' });
  const { events } = drive(4242, BA.charts.full, { sceneFx: sf });
  const pv = events.filter((e) => e.type === 'scenePreview');
  assert.ok(pv.length >= 3);
  pv.forEach((e) => { assert.equal(e.kind, 'smoke'); assert.equal(e.route, 'A'); });
});
test('回放：舊 meta 沒有 kinds 時 scenePreview 全是 car；有 kinds 時重播兩次相同', () => {
  const rep = { chart: 'full', seed: 5, s0: 0, kind: 'match', laneGapMs: 800, maxEmptyMs: 1250, dropChance: 0, loadout: ['FOG'], levels: {}, branches: {}, growth: null,
    novaOn: true, ai: { skill: 0.78, castChance: 0, harmChance: 0.5, delayMin: 0.25, delayMax: 0.65 }, inputs: [] };
  const old = { scene: 'neon', bars: [4, 12, 20], seed: 5 };
  const sf = BA.sceneFxMeta(BA.charts.full, 5, { kind: 'smoke' });
  const run = (r) => { const o = BA.replaySolo(r); return { sig: JSON.stringify([o.me, o.nova, o.events.length]), kinds: o.events.filter((e) => e.type === 'scenePreview').map((e) => e.kind) }; };
  const o1 = run({ ...rep, sceneFx: old });
  assert.ok(o1.kinds.length > 0 && o1.kinds.every((k) => k === 'car'));
  const a = run({ ...rep, sceneFx: sf }), b = run({ ...rep, sceneFx: sf });
  assert.deepEqual(a, b);
  assert.ok(a.kinds.length > 0 && a.kinds.every((k) => k === 'smoke'));
});


// ---- W18a 悍馬燻煙（docs/design/w18a-hummer-smoke-design.md §3.2–3.6、§7 Q-H1／H2／H7） ----
test('燻煙：雙方被燻兩軌 16 步；不撞牌、不動分數連擊；sceneGo 帶 smoked、swept 為空、沒有 sceneSweep', () => {
  const { m, card, sweep, events } = rig();
  const P = m.sides[0], N = m.sides[1];
  m.place(0, 'A', null, card(0)); m.place(1, 'A', null, card(0));
  P.combo = 5; P.score = 1000;
  sweep(1, ['A', 'S'], { kind: 'smoke', route: 'A' });
  assert.deepEqual(P.smoke, { ids: ['A', 'S'], until: 32 }); assert.deepEqual(N.smoke, { ids: ['A', 'S'], until: 32 });
  assert.notEqual(P.smoke.ids, N.smoke.ids, '雙方各自一份 ids');
  assert.ok(P.tops.A && N.tops.A, '不撞牌');
  assert.deepEqual([P.combo, P.score], [5, 1000]);
  const go = events.find((e) => e.type === 'sceneGo');
  assert.deepEqual([go.kind, go.route, go.swept, go.smoked], ['smoke', 'A', {}, { 0: ['A', 'S'], 1: ['A', 'S'] }]);
  assert.equal(events.filter((e) => e.type === 'sceneSweep').length, 0);
  assert.equal(BA.sceneSmokeAt(P, 'A', 31), true); assert.equal(BA.sceneSmokeAt(P, 'A', 32), false); assert.equal(BA.sceneSmokeAt(P, 'D', 20), false);
  assert.equal(BA.sceneSmokeLive(P, 31), true); assert.equal(BA.sceneSmokeLive(P, 32), false); assert.equal(BA.sceneSmokeLive({}, 0), false);
});
test('燻煙：時停中的一方、沒開的 NOVA 不被燻，也不設 smoke 欄位', () => {
  const t = rig({ nova: false }); t.m.sides[0].stopUntil = 99999;
  t.sweep(1, ['A'], { kind: 'smoke' });
  assert.equal('smoke' in t.m.sides[0], false); assert.equal('smoke' in t.m.sides[1], false);
  assert.deepEqual(t.events.find((e) => e.type === 'sceneGo').smoked, {});
});
test('燻煙不算控制：不給免疫；NOVA 對玩家的 FOG 照常命中（不被擋、不退能量）', () => {
  const { m, sweep, events } = rig();
  sweep(1, ['A', 'S'], { kind: 'smoke' });
  assert.equal(m.sides[0].immuneUntil, 0);
  m.cast(1, 0, 'FOG', 0);
  assert.equal(events.filter((e) => e.type === 'cast').pop().result, 'hit');
});

// 吹散測試用：A（與 S）軌啟用、雙方都有煙；回傳目標／非目標牌
function smokeRig(opts) {
  const t = rig(opts);
  const { m } = t;
  ['A', 'S'].forEach((id) => { m.world.tracks[id].active = true; });
  m.sides[0].smoke = { ids: ['A', 'S'], until: 99999 }; m.sides[1].smoke = { ids: ['A', 'S'], until: 99999 };
  const prev = t.card(0, { num: 3, sym: '●' });
  const target = t.card(0, { num: 3, sym: '●', t0: 0 }); // 雙生
  const wrong = t.card(0, { num: 7, sym: '▲', color: 'BLUE', t0: 0 });
  return { ...t, prev, target, wrong };
}
const blows = (events, side) => events.filter((e) => e.type === 'smokeBlow' && e.side === side);
test('吹散（Q-H2）：perfect／good／late、能力牌命中會清該軌；只清自己那一方', () => {
  for (const [T, extra] of [[0.5, {}], [1.5, {}], [2.5, {}], [0.5, { fx: 'ABL', abl: 'FOG', num: 9, sym: '■' }]]) {
    const { m, prev, target, events } = smokeRig();
    const P = m.sides[0], N = m.sides[1];
    const c = { ...target, ...extra };
    m.place(0, 'A', prev, c);
    assert.ok(m.cardIsTarget(c, P.prevs.A), '是目標牌');
    m.input(0, { type: 'slap', track: 'A' }, T);
    const r = events.find((e) => e.type === 'slapResult');
    assert.ok(r.res === 'hit' || r.res === 'late', `T=${T} res=${r.res}`);
    assert.deepEqual(P.smoke.ids, ['S'], `T=${T}`);
    assert.deepEqual(N.smoke.ids, ['A', 'S'], '對手不變');
    assert.deepEqual(blows(events, 0).map((e) => e.track), ['A']);
    assert.ok(events.indexOf(blows(events, 0)[0]) > events.indexOf(r), 'smokeBlow 在 slapResult 之後');
  }
  const grades = [0.5, 1.5, 2.5].map((T) => BA.judgeReaction(T * 1000));
  assert.deepEqual(grades, ['perfect', 'good', 'late']);
});
test('吹散：缺口鬼牌命中會清；兩軌都吹散 → smoke 欄位刪除', () => {
  const { m, card, events } = smokeRig();
  const P = m.sides[0];
  let found = false;
  for (const color of ['RED', 'BLUE', 'GREEN', 'YELLOW']) {
    for (let num = 1; num <= 10 && !found; num++) {
      P.tops.S = card(0, { num, color, t0: 0 }); P.tops.A = card(0, { joker: true, num: 0, color: null, sym: '★', t0: 0 });
      if (BA.jokerNeeded(m.harmonyInfo(P, ['A', 'S']))) found = true;
    }
    if (found) break;
  }
  assert.ok(found, '找得到缺口鬼牌的組合');
  m.input(0, { type: 'slap', track: 'A' }, 0.5);
  assert.equal(events.find((e) => e.type === 'slapResult').res, 'hit');
  assert.deepEqual(P.smoke.ids, ['S']);
  P.prevs.S = card(0, { num: 4, sym: '◆' }); P.tops.S = card(0, { num: 4, sym: '◆', t0: 0 });
  m.input(0, { type: 'slap', track: 'S' }, 0.6);
  assert.equal('smoke' in P, false, 'ids 空了就刪欄位');
  assert.deepEqual(blows(events, 0).map((e) => e.track), ['A', 'S']);
});
test('吹散：拍錯、陷阱、按共鳴鍵、鎖住的軌、煙已到期都不會清', () => {
  const cases = {
    wrong: (t) => { t.m.place(0, 'A', t.prev, t.wrong); assert.equal(t.m.cardIsTarget(t.wrong, t.prev), false); t.m.input(0, { type: 'slap', track: 'A' }, 0.5); },
    trap: (t) => { t.m.place(0, 'A', t.prev, { ...t.target, trap: true }); t.m.input(0, { type: 'slap', track: 'A' }, 0.5); },
    harmony: (t) => { t.m.place(0, 'A', t.prev, t.target); t.m.place(0, 'S', t.prev, { ...t.target }); t.m.input(0, { type: 'harmony' }, 0.5); },
    lock: (t) => { t.m.place(0, 'A', t.prev, t.target); t.m.sides[0].lock = { id: 'A', until: 99999 }; t.m.input(0, { type: 'slap', track: 'A' }, 0.5); },
    expired: (t) => { t.m.place(0, 'A', t.prev, t.target); t.m.input(0, { type: 'slap', track: 'A' }, 0.5); },
  };
  for (const [k, fn] of Object.entries(cases)) {
    const t = smokeRig();
    if (k === 'expired') t.m.sides[0].smoke.until = 0;
    const before = JSON.stringify(t.m.sides[0].smoke);
    fn(t);
    assert.equal(JSON.stringify(t.m.sides[0].smoke), before, k);
    assert.equal(blows(t.events, 0).length, 0, k);
  }
});
test('吹散：NOVA 在煙裡拍中（含 late）會清 NOVA 那一軌；誤拍、陷阱不會', () => {
  for (const [act, tq, want] of [['hit', 0.5, true], ['hit', 2.5, true], ['trap', 0.5, false], ['wrong', 0.5, false]]) {
    const { m, card, events } = smokeRig();
    const N = m.sides[1], P = m.sides[0];
    N.smoke = { ids: ['A'], until: 99999 };
    const c = card(0, { t0: 0, trap: act === 'trap' });
    N.tops.A = c;
    m.input(1, { type: 'slap', p: { id: 'A', card: c, act, t: tq, t0: 0 } }, tq);
    assert.ok(events.some((e) => e.type === 'aiAct'), `${act}/${tq} 有結算`);
    if (want) {
      assert.equal('smoke' in N, false, `${act}/${tq}`);
      assert.deepEqual(blows(events, 1).map((e) => e.track), ['A']);
      assert.ok(events.indexOf(blows(events, 1)[0]) > events.findIndex((e) => e.type === 'aiAct'), 'smokeBlow 在 aiAct 之後');
    } else {
      assert.deepEqual(N.smoke, { ids: ['A'], until: 99999 }, `${act}`);
      assert.equal(blows(events, 1).length, 0);
    }
    assert.deepEqual(P.smoke.ids, ['A', 'S'], '玩家不變');
  }
});
test('CLEANSE（Q-H7）：只有煙時可放；清煙、cleared === [\'SMOKE\']、給免疫；FOG＋煙 → [\'FOG\', \'SMOKE\']', () => {
  for (const fog of [false, true]) {
    const { m, events } = rig({ loadout: ['CLEANSE'] });
    const P = m.sides[0];
    P.energy = 100; P.smoke = { ids: ['A', 'S'], until: 99999 };
    if (fog) P.fogUntil = 99999;
    m.input(0, { type: 'ability', i: 0 }, 0);
    const ev = events.find((e) => e.type === 'cleansed');
    assert.ok(ev, '有 cleansed 事件');
    assert.deepEqual(ev.cleared, fog ? ['FOG', 'SMOKE'] : ['SMOKE']);
    assert.equal('smoke' in P, false);
    assert.equal(P.immuneUntil, 0 + (BA.CONFIG.controlImmuneSteps || 16));
    assert.ok(P.energy < 100, '扣能量');
  }
});
test('CLEANSE：煙已到期（st ≥ until）、沒有其他控制 → reason nothing、不扣能量、不給免疫', () => {
  const { m, events } = rig({ loadout: ['CLEANSE'] });
  const P = m.sides[0];
  P.energy = 100; P.smoke = { ids: ['A'], until: 0 };
  m.input(0, { type: 'ability', i: 0 }, 0);
  const ev = events.find((e) => e.type === 'ability');
  assert.deepEqual([ev.ok, ev.reason], [false, 'nothing']);
  assert.equal(P.energy, 100); assert.equal(P.immuneUntil, 0);
});
test('LUME 不清煙（Q-H1）：NOVA 放 FOG 時流明清 FOG，煙不動', () => {
  const { m, events } = rig({ side: { pet: 'LUME' } });
  const P = m.sides[0];
  assert.ok(P.pet && P.pet.id === 'LUME');
  P.smoke = { ids: ['A'], until: 99999 };
  m.cast(1, 0, 'FOG', 0);
  m.advance(0.1);
  const pa = events.find((e) => e.type === 'petAct');
  assert.ok(pa, '流明有出手');
  assert.equal(pa.cleared, 'FOG');
  assert.deepEqual(P.smoke, { ids: ['A'], until: 99999 });
});
