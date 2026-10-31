// W18a 悍馬燻煙：NOVA 與模擬玩家在煙裡比照霧化（沿用霧的係數、不連乘、不多擲亂數）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js');
require('../src/chart.js');
require('../src/deal.js');
require('../src/judge.js');
require('../src/layers.js');
require('../src/engine/match.js');
const BA = require('../src/engine/novaAi.js');
require('../src/engine/playerAi.js');

const C = (o) => Object.assign({ num: 1, color: 'r', sym: 'a', trap: false, joker: false, fx: null, slapped: false }, o);

function novaStub({ r, smoke, fog = false, card = C(), target = true, linked = false }) {
  let calls = 0; const evs = [];
  const S = { on: true, ai: { skill: 0.78, harmChance: 0.5, delayMin: 0.25, delayMax: 0.65 }, tops: {}, prevs: {}, pending: [], fogUntil: fog ? 999 : 0, doubleBar: {}, linkUntil: 0 };
  if (smoke) S.smoke = { ids: smoke, until: 999 };
  const x = { erng: () => () => { calls++; return r; }, cardFor: () => card, curStep: () => 10, isLinked: () => linked, now: () => 0,
    cardIsTarget: () => target, activeIds: () => ['A', 'S', 'D'], harmonyInfo: () => (linked ? { kind: 'sum' } : null), jokerNeeded: () => false, cfg: BA.CONFIG,
    emit: (e) => evs.push(e), trackCode: { A: 1, S: 2, D: 3, F: 4 }, recordTops() {}, mode: () => 'song', stepSec: () => 0.125 };
  const c = BA.createNovaController({ sides: [{}, S], input() {} }, x);
  return { c, S, evs, calls: () => calls };
}
function novaDeal(o) {
  const n = novaStub(o);
  n.c.onDeal(o.lane || 'A', 10, 0);
  return { act: n.S.pending[0] && n.S.pending[0].act, calls: n.calls(), evs: n.evs };
}

test('NOVA：煙裡的軌命中 × 0.70（r=0.6：沒煙 hit、有煙不出手）；別的軌不受影響', () => {
  assert.equal(novaDeal({ r: 0.6 }).act, 'hit');
  assert.equal(novaDeal({ r: 0.6, smoke: ['A'] }).act, undefined);
  assert.equal(novaDeal({ r: 0.6, smoke: ['S'] }).act, 'hit');
});
test('NOVA：霧＋煙不連乘（r=0.45：只有煙 hit、霧＋煙 hit；連乘 0.382 會 miss）', () => {
  assert.equal(novaDeal({ r: 0.45, smoke: ['A'] }).act, 'hit');
  assert.equal(novaDeal({ r: 0.45, smoke: ['A'], fog: true }).act, 'hit');
});
test('NOVA：煙裡陷阱率 0.5（r=0.3：有煙 trap、沒煙 0.18 不拍）', () => {
  const trap = C({ trap: true });
  assert.equal(novaDeal({ r: 0.3, card: trap, target: false, smoke: ['A'] }).act, 'trap');
  assert.equal(novaDeal({ r: 0.3, card: trap, target: false }).act, undefined);
});
test('NOVA：不多呼叫亂數（同結果時有煙／沒煙的 r() 次數相同）', () => {
  assert.equal(novaDeal({ r: 0.45 }).calls, novaDeal({ r: 0.45, smoke: ['A'] }).calls);
  assert.equal(novaDeal({ r: 0.9 }).calls, novaDeal({ r: 0.9, smoke: ['A'] }).calls);
});
test('NOVA 共鳴：任一軌在煙裡 × 0.7（rh=0.4：沒煙 ok、有煙 0.35 不 ok）；onDeal 與 onBeat 兩條路都一樣', () => {
  const okOf = (evs) => evs.filter((e) => e.type === 'aiHarmRoll').map((e) => e.ok);
  // onDeal 路
  assert.deepEqual(okOf(novaDeal({ r: 0.4, target: false, linked: true }).evs), [true]);
  assert.deepEqual(okOf(novaDeal({ r: 0.4, target: false, linked: true, smoke: ['S'] }).evs), [false]);
  // onBeat 路
  const beat = (smoke) => {
    const n = novaStub({ r: 0.4, target: false, linked: true, smoke });
    n.S.tops = { A: C(), S: C(), D: C() };
    n.c.onBeat(0, 4);
    return okOf(n.evs);
  };
  assert.deepEqual(beat(undefined), [true]);
  assert.deepEqual(beat(['S']), [false]);
});

function playerStub({ p, Rv, smoke, card = C(), target = true, pp = {}, loadout = [], energy = 0 }) {
  let handler; const inputs = [];
  const S = { tops: { A: card }, fogUntil: 0, reverseUntil: 0, lock: null, loadout, energy, combo: 0, fakeLeft: 0, foreUntil: 0, stopUntil: 0, overUntil: 0, harmonyClaimed: false };
  if (smoke) S.smoke = { ids: smoke, until: 999 };
  const m = { sides: [S, { on: true }], world: { tracks: { A: { active: true }, S: { active: false }, D: { active: false }, F: { active: false } } }, on(fn) { handler = fn; }, curStep: () => 10, isTarget: () => target,
    harmonyInfo: () => null, isLinked: () => false, input: (side, a) => inputs.push(a) };
  const pl = BA.createPlayerAi(m, Object.assign({ p, rtMu: 0.3, rtSd: 0.05, stepSec: 0.125 }, pp), () => Rv);
  return { pl, S, inputs, emit: (e) => handler(e) };
}
test('playerAi：煙裡命中 × 0.75（p=0.9、R=0.7：沒煙拍、有煙不拍）；陷阱 × 1.5（p=0.7、R=0.25：有煙拍、沒煙不拍）', () => {
  const slaps = (o) => { const s = playerStub(o); s.emit({ type: 'deal', side: 0, track: 'A', card: o.card || s.S.tops.A, at: 0 }); s.pl.run(10); return s.inputs.filter((a) => a.type === 'slap').length; };
  assert.equal(slaps({ p: 0.9, Rv: 0.7 }), 1);
  assert.equal(slaps({ p: 0.9, Rv: 0.7, smoke: ['A'] }), 0);
  const trap = C({ trap: true });
  assert.equal(slaps({ p: 0.7, Rv: 0.25, card: trap, target: false, smoke: ['A'] }), 1);
  assert.equal(slaps({ p: 0.7, Rv: 0.25, card: trap, target: false }), 0);
});
test('playerAi smart：只有煙時會放 CLEANSE；TIMESTOP 不因煙觸發', () => {
  const abils = (o) => { const s = playerStub(Object.assign({ p: 0.8, Rv: 0.5, pp: { cards: 'smart' }, energy: 100 }, o)); s.emit({ type: 'bar', at: 0 }); s.pl.run(10); return s.inputs.filter((a) => a.type === 'ability').map((a) => a.i); };
  assert.deepEqual(abils({ loadout: ['CLEANSE', 'TIMESTOP'], smoke: ['A'] }), [0]);
  assert.deepEqual(abils({ loadout: ['CLEANSE', 'TIMESTOP'] }), []);
  assert.deepEqual(abils({ loadout: ['TIMESTOP'], smoke: ['A'] }), []);
});
