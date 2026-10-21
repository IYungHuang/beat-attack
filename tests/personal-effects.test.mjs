// W6e1 個人化效果：OVERDRIVE／DOUBLE 不加牌、DOUBLE 計分型、TIMESTOP 只凍結自己、FORCELINK／LINK 個人連線、REST 全局（排程觸發）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/config.js');
['chart', 'deal', 'judge', 'layers', 'music'].forEach((m) => require(`../src/${m}.js`));
['match', 'schedule', 'novaAi', 'playerAi'].forEach((m) => require(`../src/engine/${m}.js`));
require('../charts/full.js');
const C = BA.charts.full, STEP = 60 / C.bpm / 4;

// 整局：NOVA 開、玩家 AI（p＝1）、uses＝{ 步: 卡組索引 }
function play({ seed = 11, loadout = [], uses = {}, p = 1 } = {}) {
  const env = BA.matchEnvFromChart(C, { seed, mode: 'song', kind: 'match' });
  const nv = BA.novaProfile('normal');
  const plan = BA.planDeals(C, { gapMs: nv.laneGapMs, maxEmptyMs: nv.maxEmptyMs, holdSteps: BA.CONFIG.linkHoldSteps });
  const deck = BA.buildDeck({ seed, chart: C, slots: plan.list, dropChance: BA.CONFIG.dropChance, ablPicker: (r) => (r(), 'FOG') });
  env.deck = () => deck;
  const m = BA.createMatch({ env, cfg: BA.CONFIG, loadout, fast: false, init: { nova: { on: true }, ai: { skill: nv.skill, castChance: 0, harmChance: nv.harmChance, delayMin: nv.delayMin, delayMax: nv.delayMax } } });
  m.world.dealPlan = plan; m.world.laneGapSteps = Math.ceil(nv.laneGapMs / 1000 / STEP - 1e-9);
  let s = seed; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pl = BA.createPlayerAi(m, { p, rtMu: 0.4, rtSd: 0.05, stepSec: STEP }, R);
  const ev = []; const holds = [];
  m.on((e) => { ev.push({ ...e, card: undefined, st: m.curStep() }); });
  const N = m.sides[1], nn = () => { let t = N.cast ? N.cast.t : Infinity; for (const q of N.pending) if (q.t < t) t = q.t; return t; };
  let lastHold = 0;
  for (let st = 0; st < env.totalSteps + 16; st++) {
    const t = st * STEP;
    if (st < env.totalSteps) BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step: st, t, novaOn: true, push: (e) => env.q.push(e) });
    if (uses[st] !== undefined) { m.sides[0].energy = 100; m.input(0, { type: 'ability', i: uses[st] }, t); }
    m.advance(t); pl.run(t);
    for (;;) { const nt = Math.min(pl.next(), nn()); if (!(nt < t + STEP)) break; m.advance(nt); pl.run(nt); }
    if (m.world.holdUntil !== lastHold) { holds.push(st); lastHold = m.world.holdUntil; }
  }
  return { m, ev, holds, deck, env };
}
const count = (ev, f) => ev.filter(f).length;
const base = play();

test('OVERDRIVE：不加牌、16 步內 ×1.5', () => {
  const r = play({ loadout: ['OVERDRIVE'], uses: { 160: 0 } });
  assert.equal(count(r.ev, (e) => e.type === 'deal'), count(base.ev, (e) => e.type === 'deal'), 'same number of deals');
  assert.equal(r.m.sides[0].overUntil, 160 + BA.CONFIG.abil.OVERDRIVE.steps);
  assert.ok(r.m.sides[0].score > base.m.sides[0].score, 'scores more');
});

test('DOUBLE：拿到的人該軌下一小節拍中 ×2，其他不加倍；雙方各自生效', () => {
  let r = null, dbl = [];
  for (let seed = 11; seed < 40 && !dbl.length; seed++) { r = play({ seed }); dbl = r.ev.filter((e) => e.type === 'feedback' && e.dbl); }
  assert.ok(dbl.length > 0, 'some doubled hits');
  const fx = r.ev.filter((e) => e.type === 'fx' && e.fx === 'DOUBLE');
  for (const e of dbl) assert.ok(fx.some((f) => f.track === e.track && f.bar === (e.st >> 4)), `doubled hit ${e.track}@${e.st} matches a DOUBLE bar`);
  const normal = r.ev.filter((e) => e.type === 'feedback' && (e.id === 'perfect' || e.id === 'good') && !e.dbl);
  for (const e of normal) assert.ok(!fx.some((f) => f.track === e.track && f.bar === (e.st >> 4)), 'hits in a DOUBLE bar on that track are doubled');
  const last = fx[fx.length - 1];
  assert.ok(r.m.sides[1].doubleBar[last.track] >= last.bar, 'NOVA got the same DOUBLE (mirrored deck)');
});

test('TIMESTOP：只凍結自己 16 步，落點略過、NOVA 照常', () => {
  const st0 = 200;
  const r = play({ loadout: ['TIMESTOP'], uses: { [st0]: 0 } });
  const inWin = (e) => e.step >= st0 && e.step < st0 + 16;
  assert.equal(count(r.ev, (e) => e.type === 'deal' && inWin(e)), 0, 'no player deals while frozen');
  const skips = count(r.ev, (e) => e.type === 'skip');
  assert.ok(skips > 0 && skips === r.m.sides[0].skipped, `skips ${skips}`);
  assert.equal(count(r.ev, (e) => e.type === 'aiDeal'), count(base.ev, (e) => e.type === 'aiDeal'), 'NOVA deal count unchanged');
  assert.equal(skips, count(base.ev, (e) => e.type === 'deal' && inWin(e)), 'skipped = the planned deals in the window');
});

test('FORCELINK：只開自己的連線，不觸發全局停牌', () => {
  const r = play({ loadout: ['FORCELINK'], uses: { 100: 0 } });
  assert.ok(r.m.sides[0].linkUntil >= 132);
  assert.equal(r.m.sides[1].linkUntil, base.m.sides[1].linkUntil, 'NOVA not linked by my FORCELINK');
  assert.deepEqual(r.holds, base.holds, 'global holds only at chart link edges (same as without FORCELINK)');
  for (const st of base.holds) {
    const b = st >> 4, sec = r.env.secOfBar(b);
    assert.ok(sec.link && (b - sec.start) % 2 === 1, `hold at ${st} is a chart link bar`);
  }
});

test('LINK 牌：拿到的每個人各自連線', () => {
  const fx = base.ev.filter((e) => e.type === 'fx' && e.fx === 'LINK');
  if (!fx.length) return;
  const f = fx[fx.length - 1], until = ((f.step >> 4) + 2) * 16;
  assert.ok(base.m.sides[0].linkUntil >= until && base.m.sides[1].linkUntil >= until);
});

test('REST：玩家凍結時仍全局生效（排程觸發）', () => {
  const env = BA.matchEnvFromChart(C, { seed: 3, mode: 'song', kind: 'match' });
  const plan = BA.planDeals(C, { holdSteps: BA.CONFIG.linkHoldSteps });
  const deck = BA.buildDeck({ seed: 3, chart: C, slots: plan.list, dropChance: 0, ablPicker: (r) => (r(), 'FOG') });
  env.deck = () => deck;
  const rest = plan.list.find((c) => deck.cardAt(c.id, c.step).fx === 'REST');
  assert.ok(rest, 'deck has a REST card');
  const m = BA.createMatch({ env, cfg: BA.CONFIG, loadout: [] });
  m.setup(0, { stopUntil: 99999 });
  m.feed({ type: 'deal', tr: { id: rest.id }, step: rest.step }, rest.step * STEP);
  assert.equal(m.world.tracks[rest.id].restBar, (rest.step >> 4) + 1);
  assert.equal(m.sides[0].skipped, 1);
});
