// W18e 靜謐・靜默（hush）：排程與 meta（Task 1）、規則（Task 2）、NOVA（Task 3）。
// 設計：docs/design/w18e-serene-silence-design.md；計畫：docs/construction/w18e-serene-silence-plan.md。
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
for (const f of [...manifest.matchAll(/'([^']+\.js)'/g)].map((m) => m[1])) require(path.join(root, 'charts', f));
const SONGS = Object.values(BA.charts).filter((c) => c.meta);
const seeds = (n) => Array.from({ length: n }, (_, i) => i + 1);
const totalBars = (c) => c.sections.reduce((a, s) => a + s.bars, 0);
const linkBar = (c, b) => { let x = 0; for (const sec of c.sections) { if (b < x + sec.bars) return sec.link === true; x += sec.bars; } return false; };
const songSec = (c) => totalBars(c) * 240 / c.bpm;

// ================= Task 1：排程與 meta =================
test('sceneHushSteps：bpm ≥ 160 → 3 小節，否則 2 小節', () => {
  assert.equal(BA.sceneHushSteps(100), 32);
  assert.equal(BA.sceneHushSteps(150), 32);
  assert.equal(BA.sceneHushSteps(159), 32);
  assert.equal(BA.sceneHushSteps(160), 48);
  assert.equal(BA.sceneHushSteps(170), 48);
  assert.equal(BA.sceneHushSteps(180), 48);
});

test('hush-count：每首 4～5 次事件；靜默 1 次，曲長 ≥ 150 秒 2 次（放不下第二個時 1 次，≤ 4%）；含靜默才有 hushSteps', () => {
  const C = BA.SCENE_CFG.serene; let short = 0, n = 0;
  for (const c of SONGS) for (const s of seeds(200)) {
    const m = BA.sceneFxMeta(c, s, null, 'serene');
    assert.ok(m.bars.length >= C.minCount && m.bars.length <= C.maxCount, `${c.id}/${s}: 總數 ${m.bars.length}`);
    const h = m.kinds.filter((k) => k === 'hush').length, want = songSec(c) >= C.longSec ? 2 : 1;
    assert.ok(h >= 1 && h <= want, `${c.id}/${s}: 靜默 ${h} 次（${Math.round(songSec(c))} 秒）`);
    if (h < want) short++; n++;
    assert.equal(m.hushSteps, BA.sceneHushSteps(c.bpm));
  }
  // 製作人 2026-11-04 從 2% 放寬到 4%：長曲變多後，只是多幾局少一次靜默，不值得為此縮短共鳴段
  assert.ok(short / n <= 0.04, `靜默次數不足 ${short}/${n}`);
});

test('hush-order：第一次不是靜默；靜默前一個不是百合；兩個靜默不相鄰', () => {
  for (const c of SONGS) for (const s of seeds(200)) {
    const k = BA.sceneFxMeta(c, s, null, 'serene').kinds;
    assert.notEqual(k[0], 'hush', `${c.id}/${s}: ${k}`);
    k.forEach((x, i) => {
      if (x !== 'hush') return;
      assert.notEqual(k[i - 1], 'lily', `${c.id}/${s}: ${k}`);
      assert.notEqual(k[i - 1], 'hush', `${c.id}/${s}: ${k}`);
    });
  }
});

test('hush-fits：靜默結束（獎勵）在曲子結束前，且不和下一個事件的預告重疊', () => {
  for (const c of SONGS) for (const s of seeds(200)) {
    const m = BA.sceneFxMeta(c, s, null, 'serene');
    m.bars.forEach((bar, i) => {
      if (m.kinds[i] !== 'hush') return;
      const end = bar * 16 + m.hushSteps;
      assert.ok(end < (totalBars(c) - BA.SCENE_CFG.margin) * 16, `${c.id}/${s}: 靜默結束步 ${end}`);
      if (i + 1 < m.bars.length) assert.ok(end <= (m.bars[i + 1] - 1) * 16, `${c.id}/${s}: 下一個事件的預告在靜默結束前開始`);
      for (let b = bar; b < bar + m.hushSteps / 16; b++) assert.ok(!linkBar(c, b), `${c.id}/${s}: 靜默第 ${b} 小節是共鳴段（Q-W18-8 不抵銷共鳴準備）`);
    });
  }
});

test('hush-mix：其餘事件賜牌與百合約各半', () => {
  let card = 0, n = 0;
  for (const c of SONGS) for (const s of seeds(200)) for (const k of BA.sceneFxMeta(c, s, null, 'serene').kinds) { if (k === 'hush') continue; n++; if (k === 'card') card++; }
  assert.ok(card / n > 0.4 && card / n < 0.65, `card 比例 ${(card / n).toFixed(3)}`);
});

test('hush-force：force.kind 為 hush 時全部是靜默、有 hushSteps；強制 card／lily 時沒有 hushSteps', () => {
  const m = BA.sceneFxMeta(BA.charts.full, 5, { kind: 'hush' }, 'serene');
  assert.ok(m.kinds.every((k) => k === 'hush'));
  assert.equal(m.hushSteps, 32);
  assert.ok(!('hushSteps' in BA.sceneFxMeta(BA.charts.full, 5, { kind: 'card' }, 'serene')));
});

test('hush-other-scenes：霓虹、躁動的 meta 沒有 hushSteps、種類不含 hush', () => {
  for (const c of SONGS.slice(0, 4)) for (const s of seeds(20)) for (const sc of ['neon', 'dystopia']) {
    const m = BA.sceneFxMeta(c, s, null, sc);
    assert.ok(!('hushSteps' in m));
    assert.ok(!m.kinds.includes('hush'));
  }
});

function build(seed, chart, sceneFx) {
  const plan = BA.planDeals(chart, { gapMs: 800, maxEmptyMs: 1250, holdSteps: BA.CONFIG.linkHoldSteps });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed, mode: 'song', kind: 'match' });
  const deck = BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  env.deck = () => deck;
  const m = BA.createMatch({ env, loadout: ['FOG'], init: { nova: { on: true }, ai: { skill: 0.78, castChance: 0, harmChance: 0.5, delayMin: 0.25, delayMax: 0.65 } } });
  m.world.dealPlan = plan; m.world.laneGapSteps = 4;
  m.world.sceneFx = sceneFx;
  return { m, env };
}

test('hush-schedule：前一小節預告（沒有軌）、小節開頭開演、結束步在發牌之後送 sceneAct', () => {
  for (const chart of [BA.charts.full, BA.charts.shells]) for (const seed of [1, 7, 4242]) {
    const meta = BA.sceneFxMeta(chart, seed, null, 'serene');
    const { m, env } = build(seed, chart, meta);
    const evs = [];
    for (let step = 0; step < env.totalSteps; step++) BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step, t: step * env.step(), novaOn: true, push: (e) => evs.push({ ...e, step }) });
    meta.bars.forEach((bar, i) => {
      if (meta.kinds[i] !== 'hush') return;
      const pre = evs.filter((e) => e.type === 'scenePreview' && e.bar === bar);
      assert.equal(pre.length, 1); assert.equal(pre[0].kind, 'hush'); assert.deepEqual(pre[0].tracks, []);
      assert.equal(pre[0].step, (bar - 1) * 16 + BA.SCENE_CFG.previewStep);
      const sw = evs.filter((e) => e.type === 'sceneSweep' && e.bar === bar);
      assert.equal(sw.length, 1); assert.equal(sw[0].kind, 'hush'); assert.equal(sw[0].step, bar * 16);
      const act = evs.filter((e) => e.type === 'sceneAct' && e.bar === bar);
      assert.equal(act.length, 1); assert.equal(act[0].kind, 'hush'); assert.equal(act[0].step, bar * 16 + meta.hushSteps);
      const k = evs.indexOf(act[0]);
      evs.forEach((e, j) => { if ((e.type === 'deal' || e.type === 'rdeal') && e.step === act[0].step) assert.ok(j < k); });
    });
  }
});

// ================= Task 2：規則（玩家） =================
const chart = BA.charts.full;
const mkCard = (o = {}) => ({ num: 3, color: 'RED', sym: '●', trap: false, fx: null, joker: false, slapped: false, t0: 0, step: 0, ...o });
const BAR = 10;
function mk({ seed = 7, nova = true, ai = {} } = {}) {
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed });
  const plan = BA.planDeals(chart, { gapMs: 800, maxEmptyMs: 1250, holdSteps: BA.CONFIG.linkHoldSteps });
  const dk = BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  env.deck = () => dk;
  const m = BA.createMatch({ env, loadout: [], init: { nova: { on: nova }, ai: { skill: 0, castChance: 0, harmChance: 0, delayMin: 9, delayMax: 9, ...ai } } });
  ['A', 'S', 'D', 'F'].forEach((id) => { m.world.tracks[id].active = true; });
  m.world.law = 'SEVEN';
  const meta = BA.sceneFxMeta(chart, seed, { kind: 'hush' }, 'serene');
  meta.bars = [BAR]; meta.kinds = ['hush']; meta.routes = [null];
  m.world.sceneFx = meta;
  const events = [];
  m.on((e) => events.push(e));
  const S = env.step(), H = meta.hushSteps;
  const at = (step) => step * S;
  const end = () => { const t = at(BAR * 16 + H); m.enqueue({ t, type: 'sceneAct', bar: BAR, kind: 'hush' }); m.advance(t); };
  return { m, env, events, at, end, H, P: m.sides[0], N: m.sides[1] };
}
const put = (m, si, id, o) => { const c = mkCard(o); m.place(si, id, null, c); return c; };
const of = (events, type) => events.filter((e) => e.type === type);

test('hush-slap：靜默中拍目標牌 → 不得分、連擊不變、牌沒被拍掉、能量 −10、發 hushSlap', () => {
  const { m, events, at, P } = mk({ nova: false });
  const c = put(m, 0, 'A', { num: 7 });
  P.energy = 50; P.combo = 3; const sc = P.score;
  m.input(0, { type: 'slap', track: 'A' }, at(BAR * 16 + 4));
  assert.equal(P.score, sc); assert.equal(P.combo, 3); assert.equal(c.slapped, false);
  assert.equal(P.energy, 50 - BA.SCENE_CFG.serene.hushCost);
  const e = of(events, 'hushSlap');
  assert.equal(e.length, 1); assert.equal(e[0].side, 0); assert.equal(e[0].track, 'A'); assert.equal(e[0].lost, 10); assert.equal(e[0].total, 10);
  assert.equal(of(events, 'slapResult').length, 0);
});

test('hush-cap：連拍 4 次總共只扣 30；第 4 次 lost 為 0；能量不低於 0', () => {
  const { m, events, at, P } = mk({ nova: false });
  put(m, 0, 'A'); P.energy = 50;
  for (let i = 0; i < 4; i++) m.input(0, { type: 'slap', track: 'A' }, at(BAR * 16 + 2 + i));
  assert.equal(P.energy, 20);
  assert.deepEqual(of(events, 'hushSlap').map((e) => e.lost), [10, 10, 10, 0]);
  const b = mk({ nova: false }); put(b.m, 0, 'A'); b.P.energy = 15;
  for (let i = 0; i < 3; i++) b.m.input(0, { type: 'slap', track: 'A' }, b.at(BAR * 16 + 2 + i));
  assert.equal(b.P.energy, 0);
});

test('hush-outside：靜默前、結束後拍牌照常判定', () => {
  for (const step of [BAR * 16 - 2, BAR * 16 + 32 + 1]) {
    const { m, events, at, P } = mk({ nova: false });
    const c = put(m, 0, 'A', { num: 7 }); c.t0 = at(step);
    m.input(0, { type: 'slap', track: 'A' }, at(step) + 0.05);
    assert.equal(c.slapped, true, `step ${step}`);
    assert.equal(of(events, 'hushSlap').length, 0);
    assert.ok(P.score > 0);
  }
});

test('hush-no-miss：靜默中目標牌被新牌蓋過 → 不算漏拍、連擊保留（對照：靜默外算漏拍）', () => {
  const run = (step) => {
    const { m, at, P } = mk({ nova: false });
    put(m, 0, 'A', { num: 7 }); P.combo = 4;
    m.dealNow(0, 'A', step, at(step), at(step));
    return [P.misses, P.combo];
  };
  assert.deepEqual(run(BAR * 16 - 4), [1, 0], '對照組');
  assert.deepEqual(run(BAR * 16 + 8), [0, 4]);
});

test('hush-reward：整段沒拍 → 結束 +20；滿了變延長，維持 hushSteps 步；拍過的一方沒有', () => {
  const { m, events, end, P, H } = mk({ nova: false });
  P.energy = 50; end();
  assert.equal(P.energy, 70);
  const e = of(events, 'sceneHush').pop();
  assert.deepEqual(e.held, [0]); assert.deepEqual(e.gain, { 0: 20 }); assert.deepEqual(e.ext, { 0: 0 });
  assert.ok(!('energyCapBonus' in P));

  const f = mk({ nova: false }); f.P.energy = 100; f.end();
  assert.equal(f.P.energy, 120);
  assert.deepEqual(f.P.energyCapBonus, { amt: 20, until: BAR * 16 + H + H });
  assert.equal(of(f.events, 'energyCap').pop().cap, 120);

  const s = mk({ nova: false }); put(s.m, 0, 'A'); s.P.energy = 50;
  s.m.input(0, { type: 'slap', track: 'A' }, s.at(BAR * 16 + 3));
  s.end();
  assert.equal(s.P.energy, 40);
  assert.deepEqual(of(s.events, 'sceneHush').pop().held, []);
});

test('hush-timestop：結束那一刻時停中的一方不拿獎勵', () => {
  const { end, P, H } = mk({ nova: false });
  P.energy = 50; P.stopUntil = BAR * 16 + H + 4;
  end();
  assert.equal(P.energy, 50);
});

test('hush-no-keys：沒有靜默的局，side 沒有 hushLost 鍵', () => {
  const { m, at, P } = mk({ nova: false });
  put(m, 0, 'A', { num: 7 });
  m.input(0, { type: 'slap', track: 'A' }, at(BAR * 16 - 3));
  assert.ok(!('hushLost' in P));
});

// ================= Task 3：NOVA =================
const novaSlap = (k, id, step) => { const c = k.N.tops[id]; k.m.input(1, { type: 'slap', p: { id, card: c, act: 'hit', t: k.at(step), t0: k.at(step) - 0.1 } }, k.at(step)); return c; };

test('hush-nova-slip：hushSlip 1 → NOVA 每次都忍不住（扣能量、不得分、牌沒拍掉、沒有獎勵）', () => {
  const k = mk({ ai: { hushSlip: 1 } });
  put(k.m, 1, 'A', { num: 7 }); k.N.energy = 50; const sc = k.N.score;
  const c = novaSlap(k, 'A', BAR * 16 + 4);
  assert.equal(k.N.energy, 40); assert.equal(k.N.score, sc); assert.equal(c.slapped, false);
  assert.equal(of(k.events, 'hushSlap').pop().side, 1);
  k.end();
  assert.ok(!of(k.events, 'sceneHush').pop().held.includes(1));
});

test('hush-nova-hold：hushSlip 0 → NOVA 的出手取消（沒有效果），結束拿到 +20', () => {
  const k = mk({ ai: { hushSlip: 0 } });
  put(k.m, 1, 'A', { num: 7 }); k.N.energy = 50; const sc = k.N.score;
  const c = novaSlap(k, 'A', BAR * 16 + 4);
  assert.equal(k.N.energy, 50); assert.equal(k.N.score, sc); assert.equal(c.slapped, false);
  assert.equal(of(k.events, 'hushSlap').length, 0);
  k.end();
  assert.equal(k.N.energy, 70);
  assert.ok(of(k.events, 'sceneHush').pop().held.includes(1));
});

test('hush-nova-rate：預設失手率 0.2（ai 沒有 hushSlip 時，舊回放）；同種子結果相同', () => {
  let slips = 0, n = 0;
  for (let seed = 1; seed <= 40; seed++) for (const id of ['A', 'S', 'D', 'F']) {
    const k = mk({ seed });
    put(k.m, 1, id, { num: 7, step: BAR * 16 + 2 }); k.N.energy = 50;
    novaSlap(k, id, BAR * 16 + 4); n++;
    if (k.N.energy < 50) slips++;
    const k2 = mk({ seed }); put(k2.m, 1, id, { num: 7, step: BAR * 16 + 2 }); k2.N.energy = 50; novaSlap(k2, id, BAR * 16 + 4);
    assert.equal(k2.N.energy, k.N.energy);
  }
  assert.ok(slips / n > 0.08 && slips / n < 0.35, `失手率 ${slips}/${n}`);
});

test('hush-nova-no-miss：NOVA 的目標牌在靜默中被蓋過不歸零連擊（對照：靜默外歸零）', () => {
  const run = (step) => { const k = mk(); put(k.m, 1, 'A', { num: 7 }); k.N.combo = 4; k.m.dealNow(1, 'A', step, k.at(step), k.at(step)); return k.N.combo; };
  assert.equal(run(BAR * 16 - 4), 0, '對照組');
  assert.equal(run(BAR * 16 + 8), 4);
});

test('novaProfile 帶 hushSlip：easy 0.35／normal 0.2／hard 0.1／hell 0.05', () => {
  assert.deepEqual(['easy', 'normal', 'hard', 'hell'].map((l) => BA.novaProfile(l).hushSlip), [0.35, 0.2, 0.1, 0.05]);
});

test('hush-old-replay：舊回放的靜謐 meta（沒有 hush、沒有 hushSteps）→ 任何一步都不是靜默，拍牌照常判定', () => {
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 3 });
  const m = BA.createMatch({ env, loadout: [], init: { nova: { on: false } } });
  ['A', 'S', 'D', 'F'].forEach((id) => { m.world.tracks[id].active = true; });
  m.world.law = 'SEVEN';
  m.world.sceneFx = { scene: 'serene', bars: [4, 10, 20], kinds: ['card', 'lily', 'card'], routes: [null, null, null], seed: 3, lilySteps: 40 };
  for (let st = 0; st < 400; st += 7) assert.equal(m.hushAt(st), null);
  const c = put(m, 0, 'A', { num: 7 }); c.t0 = 10 * 16 * env.step();
  m.input(0, { type: 'slap', track: 'A' }, c.t0 + 0.05);
  assert.equal(c.slapped, true);
  assert.ok(!('hushLost' in m.sides[0]));
});

// ================= W18e 追加：靜默中按共鳴（製作人 2026-11-01：共鳴也不得分，也會龜裂） =================
test('hush-harmony：靜默中按共鳴 → 不得分、不算失誤、能量 −10、發 hushSlap（track 為 null）、沒有獎勵', () => {
  const k = mk({ nova: false });
  ['A', 'S', 'D', 'F'].forEach((id) => put(k.m, 0, id, { num: 5, color: 'RED' }));
  k.P.energy = 50; k.P.combo = 3; const sc = k.P.score;
  k.m.input(0, { type: 'harmony' }, k.at(BAR * 16 + 4));
  assert.equal(k.P.score, sc); assert.equal(k.P.combo, 3); assert.equal(k.P.energy, 40);
  const e = of(k.events, 'hushSlap').pop();
  assert.equal(e.track, null); assert.equal(e.lost, 10);
  assert.equal(of(k.events, 'harmonyResult').length, 0);
  k.end();
  assert.ok(!of(k.events, 'sceneHush').pop().held.includes(0));
});

test('hush-harmony-cap：拍牌與共鳴共用每次上限 30', () => {
  const k = mk({ nova: false }); put(k.m, 0, 'A'); k.P.energy = 80;
  k.m.input(0, { type: 'slap', track: 'A' }, k.at(BAR * 16 + 2));
  k.m.input(0, { type: 'harmony' }, k.at(BAR * 16 + 3));
  k.m.input(0, { type: 'harmony' }, k.at(BAR * 16 + 4));
  k.m.input(0, { type: 'harmony' }, k.at(BAR * 16 + 5));
  assert.equal(k.P.energy, 50);
});

test('hush-nova-harmony：NOVA 在靜默中的共鳴同樣依 hushSlip（1＝扣能量不得分；0＝取消）', () => {
  for (const [slip, want] of [[1, 40], [0, 50]]) {
    const k = mk({ ai: { hushSlip: slip } });
    const tops = ['A', 'S', 'D', 'F'].map((id) => put(k.m, 1, id, { num: 5, color: 'RED' }));
    k.N.energy = 50; const sc = k.N.score;
    k.m.input(1, { type: 'harmony', p: { snap: tops, t: k.at(BAR * 16 + 4) } }, k.at(BAR * 16 + 4));
    assert.equal(k.N.energy, want, `slip ${slip}`); assert.equal(k.N.score, sc);
  }
});
