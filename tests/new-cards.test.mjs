// W10a：新卡 淨化／誘餌／反轉／竊分 規則（docs/construction/w10a-guidance.md 互動表，逐格）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js'); require('../src/chart.js'); require('../src/deal.js'); require('../src/judge.js'); require('../src/layers.js');
require('../src/engine/match.js');
require('../src/progression.js'); // W10d 步驟 3：BA.cardEffect（LOCK Lv3 lanes 分支）
const BA = require('../src/engine/novaAi.js');
require('../charts/full.js');
const chart = BA.charts.full;
const A = BA.CONFIG.abil;

function mk(loadout = ['CLEANSE', 'DECOY', 'REVERSE']) {
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const deck = BA.buildDeck({ seed: 7, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 7 });
  env.deck = () => deck;
  const m = BA.createMatch({ env, loadout, init: { ai: { skill: 1, castChance: 1, delayMin: 0.1, delayMax: 0.1, harmChance: 1 }, nova: { on: true } } });
  const S = env.step();
  const at = (st) => st * S + S / 2; // 第 st 步中間的時刻
  return { m, env, P: m.sides[0], N: m.sides[1], at };
}
const use = (m, i, t) => m.input(0, { type: 'ability', i }, t);
const abEv = (ev) => ev.filter((e) => e.type === 'ability')[0];
const castRes = (ev) => ev.filter((e) => e.type === 'cast').map((e) => [e.from, e.to, e.id, e.result]);

test('CLEANSE：沒有控制效果＝拒絕 nothing、不扣能量', () => {
  const { m, P, at } = mk();
  P.energy = 50;
  const e = abEv(use(m, 0, at(10)));
  assert.equal(e.ok, false); assert.equal(e.reason, 'nothing'); assert.equal(P.energy, 50);
});
for (const id of ['FOG', 'LOCK', 'FAKE', 'REVERSE']) {
  test(`CLEANSE 清除 ${id}，之後 16 步免疫（同一控制再來＝抵抗）`, () => {
    const { m, P, at } = mk();
    P.energy = 50;
    assert.deepEqual(castRes(m.cast(1, 0, id, at(10))), [[1, 0, id, 'hit']]);
    const ev = use(m, 0, at(12));
    assert.equal(abEv(ev).ok, true); assert.equal(P.energy, 50 - A.CLEANSE.cost);
    assert.deepEqual(ev.find((e) => e.type === 'cleansed').cleared, [id]);
    assert.equal(P.fogUntil, 0); assert.equal(P.lock, null); assert.equal(P.fakeLeft, 0); assert.equal(P.reverseUntil, 0);
    assert.equal(P.immuneUntil, 12 + 16);
    assert.equal(castRes(m.cast(1, 0, 'FOG', at(20)))[0][3], 'resisted');
    assert.equal(castRes(m.cast(1, 0, 'FOG', at(29)))[0][3], 'hit');
  });
}
test('CLEANSE 不清竊分、不退 STEAL', () => {
  const { m, P, at } = mk();
  P.energy = 60;
  m.cast(1, 0, 'SKIM', at(10)); m.cast(1, 0, 'FOG', at(10));
  use(m, 0, at(11));
  assert.ok(P.skim && P.skim.until === 26, 'skim stays');
});

test('DECOY：吃掉下一次干擾（含 STEAL／SKIM）；施法者不退能量；無免疫', () => {
  for (const id of ['FOG', 'LOCK', 'FAKE', 'REVERSE', 'STEAL', 'SKIM']) {
    const { m, P, N, at } = mk();
    P.energy = 50; N.energy = 80;
    use(m, 1, at(5));
    assert.equal(P.decoy, true); assert.equal(P.energy, 50 - A.DECOY.cost);
    const nE = N.energy;
    assert.deepEqual(castRes(m.cast(1, 0, id, at(10))), [[1, 0, id, 'decoyed']]);
    assert.equal(P.decoy, false); assert.equal(N.energy, nE); assert.equal(P.energy, 35);
    assert.equal(P.immuneUntil, 0); assert.equal(P.fogUntil, 0); assert.equal(P.skim, null);
    assert.equal(castRes(m.cast(1, 0, id, at(11)))[0][3], 'hit', id + ' second cast lands');
  }
});
test('DECOY 不擋自己拍錯（ABSORB 會）', () => {
  const { m, P, at } = mk(['DECOY', 'ABSORB']);
  P.energy = 50; P.score = 1000;
  use(m, 0, at(5));
  m.place(0, 'A', { num: 1, color: 'r', sym: 'a', trap: false, fx: null }, { num: 5, color: 'g', sym: 'b', trap: false, fx: null, slapped: false });
  m.world.tracks.A.active = true;
  m.input(0, { type: 'slap', track: 'A' }, at(6));
  assert.equal(P.decoy, true); assert.ok(P.score < 1000);
});
test('反制待命一次只能一張：ABSORB／MIRROR／DECOY 互斥，拒絕 armed、不扣能量', () => {
  const { m, P, at } = mk(['ABSORB', 'MIRROR', 'DECOY']);
  P.energy = 100;
  use(m, 2, at(5));
  for (const i of [0, 1, 2]) { const e = abEv(use(m, i, at(6))); assert.equal(e.reason, 'armed'); }
  assert.equal(P.energy, 100 - A.DECOY.cost);
});

test('REVERSE：控制效果——玩家 16 步 reverseUntil、之後免疫；受控中再施＝抵抗退一半', () => {
  const { m, P, N, at } = mk();
  assert.ok(BA.CONFIG.controlFx.includes('REVERSE'));
  m.cast(1, 0, 'REVERSE', at(16));
  assert.equal(P.reverseUntil, 32); assert.equal(P.immuneUntil, 48);
  N.energy = 0;
  assert.equal(castRes(m.cast(1, 0, 'FOG', at(20)))[0][3], 'resisted');
  assert.equal(N.energy, Math.floor(A.FOG.cost / 2));
  m.cast(0, 1, 'REVERSE', at(16));
  assert.equal(N.reverseUntil, 32);
});
test('REVERSE 被 MIRROR 反射回 NOVA', () => {
  const { m, P, N, at } = mk(['MIRROR']);
  P.energy = 50; use(m, 0, at(2));
  assert.deepEqual(castRes(m.cast(1, 0, 'REVERSE', at(16))), [[1, 0, 'REVERSE', 'reflected'], [0, 1, 'REVERSE', 'hit']]);
  assert.equal(P.reverseUntil, 0); assert.equal(N.reverseUntil, 32);
});

test('SKIM：1 小節內，對手得分 30% 轉給施法者；不給連擊／能量', () => {
  const { m, P, N, at } = mk();
  m.cast(1, 0, 'SKIM', at(16));
  assert.equal(P.skim.until, 32);
  const c = { num: 1, color: 'r', sym: 'a', trap: false, fx: null, slapped: false };
  m.world.tracks.A.active = true;
  m.place(0, 'A', c, { ...c });
  const nCombo = N.combo, nEn = N.energy;
  const ev = m.input(0, { type: 'slap', track: 'A' }, at(17));
  const sk = ev.find((e) => e.type === 'skim');
  assert.ok(sk && sk.from === 0 && sk.to === 1 && sk.n > 0);
  const gained = ev.find((e) => e.type === 'score' && e.side === 0 && e.delta > 0).delta;
  assert.equal(sk.n, Math.round(gained * 0.3));
  assert.equal(N.score, sk.n); assert.equal(P.score, gained - sk.n);
  assert.equal(N.combo, nCombo); assert.equal(N.energy, nEn);
  // 過期後不抽
  m.place(0, 'A', c, { ...c });
  assert.equal(m.input(0, { type: 'slap', track: 'A' }, at(33)).some((e) => e.type === 'skim'), false);
});
test('SKIM：同一目標同時只能 1 個（重疊＝抵抗退一半）；不是控制（可與 FOG 並存）', () => {
  const { m, P, N, at } = mk();
  m.cast(1, 0, 'SKIM', at(16));
  N.energy = 0;
  assert.equal(castRes(m.cast(1, 0, 'SKIM', at(20)))[0][3], 'resisted');
  assert.equal(N.energy, Math.floor(A.SKIM.cost / 2));
  assert.equal(castRes(m.cast(1, 0, 'FOG', at(20)))[0][3], 'hit');
});
test('SKIM 玩家 → NOVA：NOVA 得分被抽給玩家', () => {
  const { m, P, N, at } = mk();
  m.cast(0, 1, 'SKIM', at(16));
  const c = { num: 1, color: 'r', sym: 'a', trap: false, fx: null, slapped: false };
  N.tops.A = c;
  m.input(1, { type: 'slap', p: { t: at(17), t0: at(17) - 0.1, id: 'A', card: c, act: 'hit' } }, at(17));
  assert.ok(P.score > 0); assert.equal(P.score + N.score, 100 + 10);
});
test('NOVA 反轉期間：命中率 ×0.75（同一亂數流，只乘機率）', () => {
  assert.deepEqual([A.REVERSE.novaHit, A.REVERSE.novaWrong, A.REVERSE.novaHarm], [0.75, 0.1, 0.7]);
});
test('SKIM 被 MIRROR 反射：竊分落在施法者身上', () => {
  const { m, P, N, at } = mk(['MIRROR']);
  P.energy = 50; use(m, 0, at(2));
  assert.deepEqual(castRes(m.cast(1, 0, 'SKIM', at(16))), [[1, 0, 'SKIM', 'reflected'], [0, 1, 'SKIM', 'hit']]);
  assert.equal(P.skim, null); assert.equal(N.skim.until, 32);
});
test('NOVA 卡池：同一 nova-cast 流只出 FOG／FAKE／LOCK／REVERSE／STEAL／SKIM，不出防禦卡', () => {
  const src = require('node:fs').readFileSync(new URL('../src/engine/novaAi.js', import.meta.url), 'utf8');
  assert.match(src, /'STEAL' : 'SKIM'/);
  assert.match(src, /\['FOG', 'FAKE', 'LOCK', 'REVERSE'\]/);
  assert.doesNotMatch(src, /'DECOY'|'CLEANSE'/);
});

test('W10d／W17 FOG：NOVA 被霧化時命中＝skill × 0.70、共鳴 × 0.7、陷阱 0.5 不變', () => {
  assert.deepEqual([A.FOG.novaHit, A.FOG.novaHarm], [0.70, 0.7]);
  const { m, env, N } = mk();
  const plain = (o = {}) => Object.assign({ num: 1, color: 'r', sym: 'a', trap: false, fx: null, joker: false }, o);
  let cur = plain({ fx: 'RES' });
  // 固定牌堆：只回一張牌，讓 onDeal 每次都走同一條判定；亂數仍由 nova-deal 流決定。
  env.deck = () => ({ cardAt: () => Object.assign({}, cur), nextSlotAfter: () => 0, view: (b) => Object.assign({}, b) });
  const count = (n, fn) => {
    let c = 0;
    for (let i = 0; i < n; i++) { const before = N.pending.length; fn(i); if (N.pending.length > before) c++; }
    return c / n;
  };
  N.ai.skill = 0.6;
  N.fogUntil = 1e9;
  const fogHit = count(10000, (i) => m.ai.onDeal('A', i, 0));
  N.fogUntil = 0;
  const clearHit = count(10000, (i) => m.ai.onDeal('A', i, 0));
  assert.ok(Math.abs(clearHit - 0.6) < 0.02, `無霧命中 ${clearHit} ≈ skill 0.6`);
  assert.ok(Math.abs(fogHit - 0.42) < 0.02, `霧化命中 ${fogHit} ≈ 0.6 × 0.70`);

  cur = plain({ trap: true });
  N.fogUntil = 1e9;
  const fogTrap = count(10000, (i) => m.ai.onDeal('A', i, 0));
  assert.ok(Math.abs(fogTrap - 0.5) < 0.02, `霧化陷阱 ${fogTrap} ≈ 0.5（不變）`);

  // 共鳴：三條啟用軌同色，連線中每張牌都擲一次；霧化後 harmChance 1 × 0.7。
  N.ai.skill = 0;
  N.linkUntil = 1e9;
  ['A', 'S', 'D'].forEach((id) => { m.world.tracks[id].active = true; });
  const same = plain({ num: 2, color: 'b', sym: 'z' });
  N.tops.S = Object.assign({}, same); N.tops.D = Object.assign({}, same);
  cur = same;
  const fogHarm = count(10000, (i) => { N.harmKey = null; m.ai.onDeal('A', i, 0); });
  N.fogUntil = 0;
  const clearHarm = count(10000, (i) => { N.harmKey = null; m.ai.onDeal('A', i, 0); });
  assert.ok(Math.abs(clearHarm - 1) < 0.01, `無霧共鳴 ${clearHarm} ≈ 1`);
  assert.ok(Math.abs(fogHarm - 0.7) < 0.02, `霧化共鳴 ${fogHarm} ≈ 0.7`);
});

// ---- W10d 步驟 3：LOCK Lv3「鎖 2 軌」（Q-N5）----
const lockCard = () => ({ num: 1, color: 'r', sym: 'a', trap: false, fx: null, joker: false, slapped: false });
function lockTracks(m, ids = ['A', 'S', 'D']) { ids.forEach((id) => { m.world.tracks[id].active = true; }); }

test('LOCK Lv3（lanes）：玩家鎖 NOVA 2 軌，id2 取下一條啟用軌', () => {
  const { m, P, N, at } = mk();
  lockTracks(m);
  P.levels = { LOCK: 3 }; P.branches = { LOCK: 'lanes' };
  assert.deepEqual(castRes(m.cast(0, 1, 'LOCK', at(16), 'A')), [[0, 1, 'LOCK', 'hit']]);
  assert.deepEqual(N.lock, { id: 'A', id2: 'S', until: 32 });
});

test('LOCK Lv3：NOVA 鎖玩家 2 軌，兩軌都不能拍；CLEANSE 一次解兩軌', () => {
  const { m, P, N, at } = mk();
  lockTracks(m);
  N.levels = { LOCK: 3 }; N.branches = { LOCK: 'lanes' };
  m.cast(1, 0, 'LOCK', at(16), 'A');
  assert.deepEqual(P.lock, { id: 'A', id2: 'S', until: 32 });
  for (const id of ['A', 'S']) {
    P.tops[id] = lockCard();
    const ev = m.input(0, { type: 'slap', track: id }, at(17));
    assert.ok(ev.some((e) => e.type === 'locked' && e.track === id), `${id} 軌應被鎖`);
    assert.equal(P.tops[id].slapped, false);
  }
  P.energy = 50;
  const ev = use(m, 0, at(18));
  assert.deepEqual(ev.find((e) => e.type === 'cleansed').cleared, ['LOCK']);
  assert.equal(P.lock, null);
});

test('LOCK Lv3：NOVA 兩條被鎖的軌都不拍，第三條照常拍', () => {
  const { m, env, P, N, at } = mk();
  lockTracks(m);
  P.levels = { LOCK: 3 }; P.branches = { LOCK: 'lanes' };
  m.cast(0, 1, 'LOCK', at(16), 'A');
  assert.deepEqual(N.lock, { id: 'A', id2: 'S', until: 32 });
  const c = lockCard(); c.fx = 'RES'; // 一定是目標牌
  env.deck = () => ({ cardAt: () => Object.assign({}, c), nextSlotAfter: () => 0, view: (b) => Object.assign({}, b) });
  N.ai.skill = 1; N.fogUntil = 0;
  const n0 = N.pending.length;
  m.ai.onDeal('A', 17, 0);
  m.ai.onDeal('S', 18, 0);
  assert.equal(N.pending.length, n0, '被鎖的兩軌不應排拍牌');
  m.ai.onDeal('D', 19, 0);
  assert.equal(N.pending.length, n0 + 1, '未鎖的軌照常拍');
});

test('LOCK Lv3：只剩 1 條啟用軌時 id2 = null', () => {
  const { m, P, N, at } = mk();
  lockTracks(m, ['A']);
  P.levels = { LOCK: 3 }; P.branches = { LOCK: 'lanes' };
  m.cast(0, 1, 'LOCK', at(16), 'A');
  assert.equal(N.lock.id, 'A');
  assert.equal(N.lock.id2, null);
});

test('LOCK Lv1／Lv2／Lv3-duration：維持單軌形狀，狀態逐位元不變', () => {
  for (const [lv, branch, until] of [[1, null, 32], [2, null, 36], [3, null, 40], [3, 'duration', 40]]) {
    const { m, P, N, at } = mk();
    lockTracks(m);
    P.levels = { LOCK: lv }; if (branch) P.branches = { LOCK: branch };
    m.cast(0, 1, 'LOCK', at(16), 'A');
    assert.deepEqual(N.lock, { id: 'A', until }, `Lv${lv}${branch ? '/' + branch : ''}`);
    assert.equal('id2' in N.lock, false);
  }
});

test('LOCK Lv3 雙副本：相同 lane 與等級 → 兩份引擎推出相同 id2', () => {
  const setup = () => {
    const g = mk();
    lockTracks(g.m);
    g.P.levels = { LOCK: 3 }; g.P.branches = { LOCK: 'lanes' };
    g.m.cast(0, 1, 'LOCK', g.at(16), 'S');
    return g.N.lock;
  };
  const a = setup(), b = setup();
  assert.deepEqual(a, { id: 'S', id2: 'D', until: 32 });
  assert.deepEqual(a, b);
});

// ---- W16a 六張新卡 ----
const put = (m, side, id, num, sym, t0) => {
  const c = { num, color: 'r', sym, trap: false, fx: null, slapped: false };
  if (t0 !== undefined) c.t0 = t0;
  m.place(side, id, { ...c }, c);
  return c;
};

test('EMBER：16 步內下一張卡費用減半（最低 8），用掉即失效', () => {
  const { m, P, at } = mk(['EMBER', 'OVERDRIVE']);
  P.energy = 100;
  use(m, 0, at(4));
  assert.equal(P.emberUntil, 20);
  assert.equal(P.energy, 85);
  use(m, 1, at(5)); // OVERDRIVE 30 → 15
  assert.equal(P.energy, 70);
  assert.equal(P.emberUntil, 0);
  use(m, 1, at(25)); // 過了 16 步：原價
  assert.equal(P.energy, 40);
});

test('EMBER：施放被拒絕時不消耗減免', () => {
  const { m, P, at } = mk(['EMBER', 'FINALE']);
  P.energy = 15;
  use(m, 0, at(4));
  assert.equal(P.energy, 0);
  const e = abEv(use(m, 1, at(5))); // FINALE 45 → 23，能量不足
  assert.equal(e.ok, false); assert.equal(e.reason, 'energy');
  assert.equal(P.emberUntil, 20);
});

test('CHARGE：16 步內 PERFECT 額外 +3 能量，GOOD 不給', () => {
  const { m, P, at } = mk(['CHARGE']);
  P.energy = 60;
  use(m, 0, at(4));
  assert.equal(P.chargeUntil, 20);
  assert.equal(P.energy, 40);
  m.world.tracks.A.active = true;
  put(m, 0, 'A', 1, 'a', at(5) - 0.1); // 100 ms → PERFECT
  m.input(0, { type: 'slap', track: 'A' }, at(5));
  assert.equal(P.energy, 40 + 8 + 3);
  assert.equal(P.chargeN, 1);
  put(m, 0, 'A', 2, 'b', at(6) - 1.5); // 1500 ms → GOOD
  m.input(0, { type: 'slap', track: 'A' }, at(6));
  assert.equal(P.energy, 51 + 8);
  assert.equal(P.chargeN, 1);
});

test('WARD：32 步內控制被擋下（warded），不給免疫、不擋竊分', () => {
  const { m, P, at } = mk(['WARD']);
  P.energy = 50;
  use(m, 0, at(4));
  assert.equal(P.wardUntil, 36);
  assert.deepEqual(castRes(m.cast(1, 0, 'FOG', at(10))), [[1, 0, 'FOG', 'warded']]);
  assert.equal(P.fogUntil, 0);
  assert.equal(P.immuneUntil, 0);
  assert.equal(castRes(m.cast(1, 0, 'NOISE', at(11)))[0][3], 'warded');
  assert.equal(castRes(m.cast(1, 0, 'SKIM', at(12)))[0][3], 'hit');
  assert.equal(castRes(m.cast(1, 0, 'FOG', at(36)))[0][3], 'hit');
});

test('NOISE：控制效果——遮一軌圖騰 16 步、之後 16 步免疫；CLEANSE 可解', () => {
  const { m, P, at } = mk(['CLEANSE']);
  assert.ok(BA.CONFIG.controlFx.includes('NOISE'));
  m.world.tracks.A.active = true;
  assert.deepEqual(castRes(m.cast(1, 0, 'NOISE', at(16))), [[1, 0, 'NOISE', 'hit']]);
  assert.equal(P.noise.until, 32);
  assert.ok(['A', 'S', 'D', 'F'].includes(P.noise.id));
  assert.equal(P.immuneUntil, 48);
  P.energy = 50;
  const ev = use(m, 0, at(20));
  assert.deepEqual(ev.find((e) => e.type === 'cleansed').cleared, ['NOISE']);
  assert.equal(P.noise, null);
});

test('NOISE 只遮顯示：view 的 maskSym 不改 sym／num，且不是整軌全遮', () => {
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const deck = BA.buildDeck({ seed: 7, chart, slots: plan.list, dropChance: 0 });
  let masked = 0, n = 0;
  for (const s of plan.list.filter((x) => x.id === 'A')) {
    const b = deck.cardAt('A', s.step);
    const v = deck.view(b, null, 'you', 'A', s.step, false, true);
    assert.equal(v.sym, b.sym);
    assert.equal(v.num, b.num);
    n++;
    if (v.maskSym) { masked++; assert.notEqual(v.maskSym, b.sym); assert.equal(v.overlay, 'NOISE'); }
  }
  assert.ok(masked > 0 && masked < n, `masked ${masked}/${n}`);
});

test('GAMBLE：16 步內 PERFECT ×1.3、GOOD ×0.5', () => {
  const { m, P, at } = mk(['GAMBLE']);
  P.energy = 50;
  use(m, 0, at(4));
  assert.equal(P.gambleUntil, 20);
  m.world.tracks.A.active = true;
  put(m, 0, 'A', 1, 'a', at(5) - 0.1);
  m.input(0, { type: 'slap', track: 'A' }, at(5));
  assert.equal(P.score, Math.round(110 * 1.5 * 1.3));
  put(m, 0, 'A', 2, 'b', at(6) - 1.5);
  m.input(0, { type: 'slap', track: 'A' }, at(6));
  assert.equal(P.score, 215 + Math.round(120 * 1 * 0.5));
});

test('FINALE：共鳴 ×1.5、寬限 900 ms、每 2 次返還 20 能量', () => {
  const { m, P, at } = mk(['FINALE', 'FORCELINK']);
  P.energy = 100;
  use(m, 1, at(2)); // FORCELINK 30
  use(m, 0, at(4)); // FINALE 45
  assert.equal(P.finaleUntil, 36);
  assert.equal(P.energy, 25);
  assert.equal(BA.CONFIG.abil.FINALE.graceMs, 900);
  m.world.tracks.A.active = true; m.world.tracks.S.active = true; m.world.tracks.D.active = true; m.world.tracks.F.active = false;
  const card = (n, s) => ({ num: n, color: 'r', sym: s, trap: false, fx: null, slapped: false });
  P.tops.A = card(1, 'a'); P.tops.S = card(3, 'b'); P.tops.D = card(6, 'c');
  const ev = m.input(0, { type: 'harmony' }, at(5));
  assert.ok(ev.some((e) => e.type === 'harmonyResult' && e.ok));
  assert.equal(P.score, Math.round((500 + 10) * 1.5));
  assert.equal(P.finaleHits, 1);
  assert.equal(P.energy, 25 + 18);
  P.harmonyClaimed = false;
  m.input(0, { type: 'harmony' }, at(6));
  assert.equal(P.finaleHits, 0);
  assert.equal(P.energy, 25 + 18 + 18 + 20);
});
