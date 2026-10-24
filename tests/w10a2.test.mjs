// W10a2：jokerTrap 清理、鬼牌必要性共用、NOVA／playerAi 拍鬼牌（鏡像、不追分）、layerRaise、TIMESTOP 結束獎勵。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/config.js');
['chart', 'deal', 'judge', 'layers', 'music'].forEach((m) => require(`../src/${m}.js`));
['match', 'schedule', 'novaAi', 'playerAi'].forEach((m) => require(`../src/engine/${m}.js`));
require('../charts/full.js');
const C = BA.charts.full, STEP = 60 / C.bpm / 4;

const card = (num, color = 'RED', extra = {}) => ({ num, color, sym: '●', trap: false, fx: null, slapped: false, t0: 0, joker: false, ...extra });
const joker = (extra = {}) => ({ num: 0, color: 'JOKER', sym: '★', trap: false, fx: null, slapped: false, t0: 0, joker: true, ...extra });

function play({ seed = 11, loadout = [], uses = {}, p = 1, skill, preScore = 0, onStep } = {}) {
  const env = BA.matchEnvFromChart(C, { seed, mode: 'song', kind: 'match' });
  const nv = BA.novaProfile('normal');
  const plan = BA.planDeals(C, { gapMs: nv.laneGapMs, maxEmptyMs: nv.maxEmptyMs, holdSteps: BA.CONFIG.linkHoldSteps });
  const deck = BA.buildDeck({ seed, chart: C, slots: plan.list, dropChance: BA.CONFIG.dropChance, ablPicker: (r) => (r(), 'FOG') });
  env.deck = () => deck;
  const m = BA.createMatch({ env, cfg: BA.CONFIG, loadout, fast: false, init: { nova: { on: true }, ai: { skill: skill == null ? nv.skill : skill, castChance: 0, harmChance: nv.harmChance, delayMin: nv.delayMin, delayMax: nv.delayMax } } });
  m.world.dealPlan = plan; m.world.laneGapSteps = Math.ceil(nv.laneGapMs / 1000 / STEP - 1e-9);
  let s = seed; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const youJ = []; const inp = m.input;
  m.input = function (side, act, now) {
    if (side === 0 && act.type === 'slap') { const c = m.sides[0].tops[act.track]; if (c && c.joker && !c.slapped) youJ.push(BA.jokerNeeded(m.harmonyInfo(m.sides[0]))); }
    return inp.apply(this, arguments);
  };
  const pl = BA.createPlayerAi(m, { p, rtMu: 0.4, rtSd: 0.05, stepSec: STEP }, R);
  const ev = [];
  m.on((e) => { ev.push({ ...e, card: undefined, st: m.curStep() }); });
  const N = m.sides[1], nn = () => { let t = N.cast ? N.cast.t : Infinity; for (const q of N.pending) if (q.t < t) t = q.t; return t; };
  const novaJ = []; const seen = new Set();
  const scanN = () => { for (const q of N.pending) if (q.card && q.card.joker && !seen.has(q)) { seen.add(q); novaJ.push(q.act); } };
  m.sides[0].score = preScore; N.score = preScore ? 0 : 0;
  for (let st = 0; st < env.totalSteps + 16; st++) {
    const t = st * STEP;
    if (st < env.totalSteps) BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step: st, t, novaOn: true, push: (e) => m.enqueue(e) });
    if (uses[st] !== undefined) { m.sides[0].energy = 100; m.input(0, { type: 'ability', i: uses[st] }, t); }
    if (onStep) onStep(m, st);
    m.advance(t); scanN(); pl.run(t);
    for (;;) { const nt = Math.min(pl.next(), nn()); if (!(nt < t + STEP)) break; m.advance(nt); scanN(); pl.run(nt); }
  }
  return { m, ev, novaJ, youJ };
}

test('jokerTrap：死欄位已移除', () => {
  for (const f of ['src/engine/match.js', 'src/engine/novaAi.js', 'src/engine/playerAi.js', 'index.html']) {
    assert.ok(!readFileSync(new URL('../' + f, import.meta.url), 'utf8').includes('jokerTrap'), f);
  }
});

test('jokerNeeded：缺口才成立；牌面已成立／無解都不成立', () => {
  assert.equal(BA.jokerNeeded({ kind: 'sum', blank: 'bad' }), true);
  assert.equal(BA.jokerNeeded({ kind: 'same', blank: 'bad' }), true);
  assert.equal(BA.jokerNeeded({ kind: 'sum', blank: 'sum' }), false);
  assert.equal(BA.jokerNeeded({ kind: 'bad', blank: 'bad' }), false);
  assert.equal(BA.jokerNeeded(null), false);
});

function mkN() {
  const env = BA.matchEnvFromChart(C, { songStart: 0, seed: 3 });
  const m = BA.createMatch({ env, loadout: [], init: { nova: { on: true }, ai: { skill: 1, castChance: 0, delayMin: 0.1, delayMax: 0.1, harmChance: 0 } } });
  ['A', 'S', 'D'].forEach((id) => { m.world.tracks[id].active = true; });
  return m;
}

test('NOVA 拍缺口鬼牌：+100 基礎＋連擊項，與一般命中同規則', () => {
  const m = mkN(), N = m.sides[1];
  const j = joker();
  N.tops.A = card(2); N.tops.S = card(3, 'CYAN'); N.tops.D = j;
  m.input(1, { type: 'slap', p: { t: 1.1, t0: 1, id: 'D', card: j, act: 'hit' } }, 1.1);
  assert.deepEqual([N.score, N.combo, N.hits], [110, 1, 1]);
  assert.equal(j.slapped, true);
});

test('NOVA 拍非缺口鬼牌：−150、連擊歸零（結算當下重算）', () => {
  const m = mkN(), N = m.sides[1];
  N.score = 500; N.combo = 4;
  const j = joker();
  N.tops.A = card(2); N.tops.S = card(8, 'CYAN'); N.tops.D = j; // 2+8 已經 Σ10，鬼牌不是缺口
  m.input(1, { type: 'slap', p: { t: 1.1, t0: 1, id: 'D', card: j, act: 'hit' } }, 1.1);
  assert.deepEqual([N.score, N.combo], [350, 0]);
});

test('NOVA／playerAi 都會拍鬼牌；skill=0 的 NOVA 不會拍中（只會偶爾誤拍）', () => {
  let hi = 0, you = 0, youNeed = 0;
  for (let seed = 11; seed < 19; seed++) {
    const r = play({ seed, skill: 1 });
    hi += r.novaJ.filter((a) => a === 'hit').length;
    you += r.youJ.length; youNeed += r.youJ.filter(Boolean).length;
    const z = play({ seed, skill: 0 });
    assert.equal(z.novaJ.filter((a) => a === 'hit').length, 0, 'skill 0 never hits jokers');
  }
  assert.ok(hi > 0, `NOVA joker hits ${hi}`);
  assert.ok(you > 0 && youNeed > 0, `player AI joker slaps ${you} (needed ${youNeed})`);
});

test('不追分：比分差不影響 NOVA 拍鬼牌決策', () => {
  const a = play({ seed: 13, skill: 0.8 }), b = play({ seed: 13, skill: 0.8, preScore: 50000 });
  assert.deepEqual(a.novaJ, b.novaJ);
});

test('layerRaise：升 1 層；0 層→1 層；最高層不變', () => {
  const thr = BA.CONFIG.layers.thresholds;
  assert.equal(BA.layerLevel(BA.layerRaise(0, thr, 1), thr), 1);
  assert.equal(BA.layerLevel(BA.layerRaise(thr[1], thr, 1), thr), 3);
  assert.equal(BA.layerRaise(thr[1] + 1, thr, 1), thr[2]);
  const top = thr[thr.length - 1] + 5;
  assert.equal(BA.layerRaise(top, thr, 1), top);
});

test('TIMESTOP 結束：凍結結束那一步回升 1 層，只觸發一次', () => {
  const st0 = 200; let before = null;
  const r = play({ loadout: ['TIMESTOP'], uses: { [st0]: 0 }, p: 0, onStep: (m, st) => { if (st === st0 + 15) before = BA.layerLevel(m.sides[0].layerMeter, BA.CONFIG.layers.thresholds); } });
  const ends = r.ev.filter((e) => e.type === 'timestopEnd');
  assert.equal(ends.length, 1);
  assert.ok(ends[0].st >= st0 + 16 && ends[0].st <= st0 + 17, `at ${ends[0].st}`);
  assert.equal(ends[0].reward, 'layer');
  assert.equal(ends[0].level, before + 1);
  assert.equal(r.m.sides[0].stopReward, false);
});

test('TIMESTOP 結束：已在最高層改 +10 能量', () => {
  const st0 = 200, thr = BA.CONFIG.layers.thresholds; let en = null;
  const r = play({ loadout: ['TIMESTOP'], uses: { [st0]: 0 }, p: 0, onStep: (m, st) => { if (st === st0 + 1) m.sides[0].layerMeter = thr[thr.length - 1] + 3; if (st === st0 + 15) en = m.sides[0].energy; } });
  const e = r.ev.find((x) => x.type === 'timestopEnd');
  assert.equal(e.reward, 'energy');
  assert.equal(BA.CONFIG.abil.TIMESTOP.endEnergy, 10);
  assert.equal(BA.CONFIG.abil.TIMESTOP.cost, 25);
  assert.ok(en !== null);
});

require('../src/reward.js');
const RAR = { a: 'C', b: 'R', c: 'L', d: 'R', h: 'R' };
const ctx = (o = {}) => ({ owned: {}, loadout: [], rar: (id) => RAR[id], isHex: (id) => id === 'h', maxHex: 2, ...o });
test('recommendPick：未擁有 > 稀有度 > 補空格（hex 上限）> 順序', () => {
  assert.equal(BA.recommendPick(['a', 'b', 'c'], ctx()), 'c');
  assert.equal(BA.recommendPick(['a', 'c'], ctx({ owned: { c: 1 } })), 'a', 'unowned beats higher rarity');
  assert.equal(BA.recommendPick(['h', 'b'], ctx({ loadout: ['x'] })), 'h', 'tie → order (both fill)');
  assert.equal(BA.recommendPick(['h', 'b'], ctx({ loadout: ['h1', 'h2'], isHex: (id) => id.startsWith('h') })), 'b', 'hex cap blocks fill');
  assert.equal(BA.recommendPick(['b', 'd'], ctx()), 'b', 'tie → first');
  assert.equal(BA.recommendPick([], ctx()), null);
});
test('recommendPick：自動選 N 輪會清空佇列、每輪 grant 一次（模擬）', () => {
  const owned = {}; const q = ['goal', 'goal', 'goal']; const grants = [];
  const pools = [['a', 'b', 'c'], ['a', 'c', 'd'], ['c', 'b', 'a']];
  while (q.length) { q.shift(); const id = BA.recommendPick(pools[grants.length], ctx({ owned })); owned[id] = (owned[id] || 0) + 1; grants.push(id); }
  assert.deepEqual(grants, ['c', 'd', 'b']);
  assert.equal(q.length, 0);
});

// ---- W10d 步驟 4：TIMESTOP 費用 25、每場最多 3 次、凍結期間 NOVA 不得分 ----
function mkT(init) {
  const env = BA.matchEnvFromChart(C, { songStart: 0, seed: 3 });
  const m = BA.createMatch({ env, loadout: ['TIMESTOP'], init: init || { nova: { on: true }, ai: { skill: 1, castChance: 0, delayMin: 0.1, delayMax: 0.1, harmChance: 0 } } });
  ['A', 'S', 'D'].forEach((id) => { m.world.tracks[id].active = true; });
  return m;
}

test('TIMESTOP：凍結期間 NOVA 不得分，連擊、能量、命中照算', () => {
  assert.deepEqual([BA.CONFIG.abil.TIMESTOP.cost, BA.CONFIG.abil.TIMESTOP.maxUses], [25, 3]);
  const m = mkT(), P = m.sides[0], N = m.sides[1];
  P.energy = 100;
  assert.equal(m.input(0, { type: 'ability', i: 0 }, 0.1).find((e) => e.type === 'ability').ok, true);
  assert.equal(P.stopUntil, 16);
  const c = card(1, 'RED', { fx: 'RES', t0: 1 });
  N.tops.A = c;
  const ev = m.input(1, { type: 'slap', p: { t: 1.1, t0: 1, id: 'A', card: c, act: 'hit' } }, 1.1);
  assert.equal(ev.find((e) => e.type === 'score').delta, 0);
  assert.deepEqual([N.score, N.combo, N.hits], [0, 1, 1]);
  assert.equal(N.energy, 40 + N.rules.energyGain.res); // fx RES 的能量較高
  // 凍結結束後照常得分
  const c2 = card(2, 'CYAN', { fx: 'RES', t0: 2 });
  N.tops.A = c2;
  m.input(1, { type: 'slap', p: { t: 2.1, t0: 2, id: 'A', card: c2, act: 'hit' } }, 2.1);
  assert.ok(N.score > 0);
  assert.equal(N.combo, 2);
});

test('TIMESTOP：凍結期間 NOVA 共鳴次數照算但不加分', () => {
  const m = mkT(), P = m.sides[0], N = m.sides[1];
  P.energy = 100;
  m.input(0, { type: 'ability', i: 0 }, 0.1);
  N.tops.A = card(1); N.tops.S = card(2, 'CYAN'); N.tops.D = card(7, 'BLUE');
  const snap = [N.tops.A, N.tops.S, N.tops.D];
  m.input(1, { type: 'harmony', p: { snap } }, 0.5);
  assert.deepEqual([N.score, N.harmonies], [0, 1]);
});

test('TIMESTOP：每場最多 3 次，第 4 次拒絕且不扣能量；新局歸零', () => {
  const m = mkT(), P = m.sides[0];
  P.energy = 100;
  const bar = 16 * STEP; // 每次都等上一段凍結結束再放（凍結中再放會被拒絕，見下一個測試）
  for (let k = 0; k < 3; k++) assert.equal(m.input(0, { type: 'ability', i: 0 }, 0.1 + k * (bar + 0.2)).find((e) => e.type === 'ability').ok, true);
  assert.equal(P.stopUses, 3);
  const until = P.stopUntil;
  P.energy = 100;
  const ev = m.input(0, { type: 'ability', i: 0 }, 0.1 + 3 * (bar + 0.2));
  const ab = ev.find((e) => e.type === 'ability');
  assert.equal(ab.ok, false);
  assert.equal(ab.reason, 'limit');
  assert.equal(P.energy, 100);
  assert.equal(P.stopUntil, until, '第 4 次不應改變凍結時間');
  assert.equal(mkT().sides[0].stopUses, 0);
});

test('TIMESTOP：凍結中再放會被拒絕（active），不扣能量、不計次、不改凍結時間', () => {
  const m = mkT(), P = m.sides[0];
  P.energy = 100;
  assert.equal(m.input(0, { type: 'ability', i: 0 }, 0.1).find((e) => e.type === 'ability').ok, true);
  const until = P.stopUntil, en = P.energy;
  const ab = m.input(0, { type: 'ability', i: 0 }, 0.5).find((e) => e.type === 'ability');
  assert.deepEqual([ab.ok, ab.reason], [false, 'active']);
  assert.deepEqual([P.energy, P.stopUses, P.stopUntil], [en, 1, until]);
  // 凍結結束後可以再放
  assert.equal(m.input(0, { type: 'ability', i: 0 }, 16 * STEP + 0.2).find((e) => e.type === 'ability').ok, true);
  assert.equal(P.stopUses, 2);
});

test('BA.abilUses／abilSpent：只有設定 maxUses 的卡會計次與擋下', () => {
  const m = mkT(), P = m.sides[0];
  assert.deepEqual([BA.abilUses(P, 'TIMESTOP'), BA.abilSpent(P, 'TIMESTOP')], [0, false]);
  P.stopUses = BA.CONFIG.abil.TIMESTOP.maxUses;
  assert.deepEqual([BA.abilUses(P, 'TIMESTOP'), BA.abilSpent(P, 'TIMESTOP')], [3, true]);
  assert.deepEqual([BA.abilUses(P, 'FOG'), BA.abilSpent(P, 'FOG')], [0, false]);
  assert.equal(BA.abilSpent(P, 'NOPE'), false);
});

test('TIMESTOP：雙人局只凍結自己，不擋對手得分', () => {
  const env = BA.matchEnvFromChart(C, { songStart: 0, seed: 3 });
  const m = BA.createMatch({ env, loadout: ['TIMESTOP'], init: { p2: { loadout: [] } } });
  ['A', 'S', 'D'].forEach((id) => { m.world.tracks[id].active = true; });
  const P1 = m.sides[0], P2 = m.sides[1];
  P1.energy = 100;
  m.input(0, { type: 'ability', i: 0 }, 0.1);
  assert.equal(P1.stopUntil, 16);
  const c = card(1, 'RED', { fx: 'RES', t0: 1 });
  P2.tops.A = c;
  m.input(1, { type: 'slap', track: 'A' }, 1.1);
  assert.ok(P2.score > 0);
});
