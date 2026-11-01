// W14c 寵物奧義：資料（Task 1）、計量（Task 2）、發動／停發／效果（Task 3）、回放（Task 4）。
// 設計：docs/design/w14c-pet-ult-design.md；計畫：docs/construction/w14c-pet-ult-plan.md。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const f of ['config', 'chart', 'deal', 'judge', 'layers', 'scene', 'pets']) require(`../src/${f}.js`);
const BA = require('../src/engine/match.js');
require('../src/engine/novaAi.js');
require('../src/engine/schedule.js');
require('../src/replay.js');
const manifest = fs.readFileSync(path.join(root, 'charts/manifest.js'), 'utf8');
for (const f of [...manifest.matchAll(/'([^']+\.js)'/g)].map((m) => m[1])) require(path.join(root, 'charts', f));

// ================= Task 1：資料與設定 =================
test('ult-data：四隻寵物各有奧義（id、名字、持續步數）', () => {
  const want = { LUME: ['SANCT', '曙光聖域', 64], NOCT: ['ECLIPSE', '全蝕', 32], REND: ['SEVER', '斷界', 16], SCORCH: ['BURN', '焚天', 32] };
  for (const [id, [u, name, steps]] of Object.entries(want)) {
    const d = BA.petById(id);
    assert.equal(d.ult.id, u, id); assert.equal(d.ult.name, name, id); assert.equal(d.ult.steps, steps, id);
  }
  const C = BA.CONFIG.ult;
  assert.equal(C.max, 100); assert.ok(C.perfect > C.good && C.good > 0 && C.hitBy > C.perfect);
  assert.equal(C.minBar, 8); assert.equal(C.endGuardBars, 2); assert.equal(C.pauseSteps, 16);
});

// ================= Task 2：計量 =================
const chart = BA.charts.full;
const mkCard = (o = {}) => ({ num: 7, color: 'RED', sym: '●', trap: false, fx: null, joker: false, slapped: false, t0: 0, step: 0, ...o });
function mk({ seed = 7, nova = true, pets = [{ id: 'LUME', level: 3 }], ai = {}, side = {} } = {}) {
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed });
  const plan = BA.planDeals(chart, { gapMs: 800, maxEmptyMs: 1250, holdSteps: BA.CONFIG.linkHoldSteps });
  const dk = BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  env.deck = () => dk;
  const s0 = { ...side };
  if (pets.length === 1) s0.pet = pets[0]; else if (pets.length > 1) s0.pets = pets;
  const m = BA.createMatch({ env, loadout: [], init: { side: s0, nova: { on: nova }, ai: { skill: 0, castChance: 0, harmChance: 0, delayMin: 9, delayMax: 9, ...ai } } });
  ['A', 'S', 'D', 'F'].forEach((id) => { m.world.tracks[id].active = true; });
  m.world.law = 'SEVEN';
  const events = [];
  m.on((e) => events.push(e));
  const S = env.step();
  return { m, env, events, at: (step) => step * S, P: m.sides[0], N: m.sides[1] };
}
const put = (m, si, id, o) => { const c = mkCard(o); m.place(si, id, null, c); return c; };
const of = (events, type) => events.filter((e) => e.type === type);
const C = BA.CONFIG.ult;
// 在 step 拍一張剛出現 ms 毫秒的目標牌
function slapAt(t, track, step, ms) { const now = t.at(step); put(t.m, 0, track, { t0: now - ms / 1000, step }); return t.m.input(0, { type: 'slap', track }, now); }

test('ult-gauge-absent：沒寵物、Lv1／Lv2 寵物、雙人局 → 沒有 ult 欄位（快照不變）', () => {
  for (const pets of [[], [{ id: 'LUME', level: 1 }], [{ id: 'NOCT', level: 2 }], ['REND']]) {
    const { m } = mk({ pets });
    assert.equal(m.snapshot().sides[0].ult, undefined, JSON.stringify(pets));
  }
});

test('ult-gauge-init：任一隻 Lv3 → side.ult = { g: 0, used: false }（兩格也只有一條）', () => {
  assert.deepEqual(mk().P.ult, { g: 0, used: false });
  assert.deepEqual(mk({ pets: [{ id: 'REND', level: 2 }, { id: 'SCORCH', level: 3 }] }).P.ult, { g: 0, used: false });
});

test('ult-gauge-hit：PERFECT +perfect、GOOD +good、late 不加；發 ultGauge；沒開 NOVA 不累積', () => {
  const t0 = mk({ nova: false });
  slapAt(t0, 'A', 100, 30);
  assert.equal(t0.P.ult.g, 0);
  const t = mk();
  slapAt(t, 'A', 100, 30);
  assert.equal(t.P.ult.g, C.perfect);
  slapAt(t, 'S', 110, (BA.CONFIG.judge.perfectMs + BA.CONFIG.judge.goodMs) / 2);
  assert.equal(t.P.ult.g, C.perfect + C.good);
  slapAt(t, 'D', 120, BA.CONFIG.judge.goodMs + 200);
  assert.equal(t.P.ult.g, C.perfect + C.good);
  const ev = of(t.events, 'ultGauge');
  assert.equal(ev.length, 2); assert.equal(ev[1].side, 0); assert.equal(ev[1].g, C.perfect + C.good); assert.equal(ev[1].full, false);
});

test('ult-gauge-hitBy：NOVA 干擾命中 +hitBy；被吸收擋下不加；STEAL／SKIM 命中也加', () => {
  const t = mk();
  t.m.cast(1, 0, 'FOG', t.at(100));
  assert.equal(t.P.ult.g, C.hitBy);
  t.P.shield = true;
  t.m.cast(1, 0, 'LOCK', t.at(200));
  assert.equal(t.P.ult.g, C.hitBy);
  t.m.cast(1, 0, 'STEAL', t.at(300));
  t.m.cast(1, 0, 'SKIM', t.at(400));
  assert.equal(t.P.ult.g, C.hitBy * 3);
});

test('ult-gauge-cap：最多 max，滿了 full=true 只發一次', () => {
  const t = mk();
  for (let i = 0; i < 12; i++) t.m.cast(1, 0, 'STEAL', t.at(100 + i * 40));
  assert.equal(t.P.ult.g, C.max);
  const full = of(t.events, 'ultGauge').filter((e) => e.full);
  assert.equal(full.length, 1);
});

// ================= Task 3：發動、停發、四種效果 =================
const B8 = C.minBar * 16;
function ready(t) { t.P.ult.g = C.max; return t; }
const fire = (t, step, slot = 0) => t.m.input(0, { type: 'ult', slot }, t.at(step));
const tick = (t, step) => t.m.advance(t.at(step));

test('ult-denied：未滿、第 8 小節前、剩不到 2 小節、空格、Lv3 以外的格 → ultDenied，狀態不變', () => {
  let t = mk(); fire(t, B8 + 4);
  assert.deepEqual(of(t.events, 'ultDenied').map((e) => e.why), ['gauge']); assert.equal(t.P.ult.used, false);
  t = ready(mk()); fire(t, B8 - 1);
  assert.deepEqual(of(t.events, 'ultDenied').map((e) => e.why), ['early']);
  t = ready(mk()); fire(t, t.env.totalSteps - 16);
  assert.deepEqual(of(t.events, 'ultDenied').map((e) => e.why), ['late']);
  t = ready(mk()); fire(t, B8 + 4, 1);
  assert.deepEqual(of(t.events, 'ultDenied').map((e) => e.why), ['slot']);
  t = ready(mk({ pets: [{ id: 'REND', level: 2 }, { id: 'SCORCH', level: 3 }] })); fire(t, B8 + 4, 0);
  assert.deepEqual(of(t.events, 'ultDenied').map((e) => e.why), ['slot']);
  assert.equal(t.m.world.ultPause, undefined);
});

test('ult-fire：按下 → ultGo（下一小節開頭停發一小節），兩格都用掉', () => {
  const t = ready(mk({ pets: [{ id: 'LUME', level: 3 }, { id: 'NOCT', level: 3 }] }));
  fire(t, B8 + 5, 1);
  const go = of(t.events, 'ultGo');
  assert.equal(go.length, 1);
  assert.deepEqual({ ...go[0] }, { type: 'ultGo', side: 0, slot: 1, id: 'ECLIPSE', from: B8 + 16, land: B8 + 32 });
  assert.deepEqual(t.m.world.ultPause, { from: B8 + 16, to: B8 + 32 });
  assert.equal(t.P.ult.used, true);
  fire(t, B8 + 6, 0);
  assert.deepEqual(of(t.events, 'ultDenied').map((e) => e.why), ['used']);
  t.m.cast(1, 0, 'FOG', t.at(B8 + 7));
  assert.equal(of(t.events, 'ultGauge').length, 0, '放過之後不再累積');
});

test('ult-pause：停發開始時清掉雙方桌上的牌（不算漏拍、不動分數連擊）；停發中不發牌；之後第一張新牌也不斷連擊', () => {
  const t = ready(mk());
  fire(t, B8 + 2);
  const pc = put(t.m, 0, 'A', { num: 7, step: B8 }), nc = put(t.m, 1, 'A', { num: 7, step: B8 });
  t.P.combo = 5; t.N.combo = 4; const ps = t.P.score, ns = t.N.score;
  const from = B8 + 16, land = B8 + 32, dk0 = t.env.deck();
  tick(t, from);
  assert.equal(t.P.tops.A, null); assert.equal(t.N.tops.A, null);
  assert.equal(t.P.prevs.A, pc, '殘影保留'); assert.equal(t.N.prevs.A, nc);
  const sw = of(t.events, 'ultSweep');
  assert.equal(sw.length, 1); assert.deepEqual(sw[0].swept, { 0: ['A'], 1: ['A'] });
  // NOVA 原本排好要拍那張牌：牌被清掉後無效
  t.m.input(1, { type: 'slap', p: { id: 'A', card: nc, act: 'hit', t: t.at(from + 2), t0: t.at(B8) } }, t.at(from + 2));
  assert.equal(t.N.score, ns, '停發中 NOVA 不得分');
  // 停發中按共鳴：沒有效果（不扣分）
  t.m.input(0, { type: 'harmony' }, t.at(from + 3));
  assert.equal(t.P.score, ps);
  let fed = 0;
  for (let st = from; st < land; st++) {
    if (!dk0.cardAt('A', st)) continue;
    fed++;
    t.m.feed({ type: 'deal', tr: 'A', step: st, t: t.at(st) }, t.at(st));
    t.m.feed({ type: 'rdeal', id: 'A', step: st, t: t.at(st) }, t.at(st));
  }
  assert.ok(fed > 0, '這一小節 A 軌有落點');
  assert.equal(t.P.tops.A, null); assert.equal(t.N.tops.A, null);
  assert.ok(of(t.events, 'ultSkip').length >= 1);
  let st2 = land; while (!dk0.cardAt('A', st2)) st2++;
  tick(t, st2);
  t.m.feed({ type: 'deal', tr: 'A', step: st2, t: t.at(st2) }, t.at(st2));
  t.m.feed({ type: 'rdeal', id: 'A', step: st2, t: t.at(st2) }, t.at(st2));
  assert.ok(t.P.tops.A, '停發結束後恢復發牌');
  assert.equal(t.P.combo, 5, '玩家連擊沒斷'); assert.equal(t.N.combo, 4, 'NOVA 連擊沒斷');
  assert.equal(t.P.score, ps); assert.equal(t.N.score, ns);
});

test('ult-sanct：按下時解除自己身上的控制；落地後 NOVA 的干擾全部反彈（STEAL 反彈→玩家拿能量），到期結束', () => {
  const t = ready(mk());
  t.P.fogUntil = B8 + 40;
  fire(t, B8 + 2);
  assert.equal(t.P.fogUntil, 0);
  const land = B8 + 32;
  tick(t, land);
  const L = of(t.events, 'ultLand');
  assert.equal(L.length, 1); assert.equal(L[0].id, 'SANCT'); assert.equal(L[0].until, land + 64);
  t.N.immuneUntil = 0;
  t.m.cast(1, 0, 'LOCK', t.at(land + 2));
  assert.equal(t.P.lock, null, '玩家沒被鎖');
  assert.ok(t.N.lock && t.N.lock.until > land + 2, 'NOVA 被自己的鎖軌鎖住');
  t.N.energy = 60; const pe = t.P.energy;
  t.m.cast(1, 0, 'STEAL', t.at(land + 6));
  assert.ok(t.P.energy > pe, '反彈的竊取讓玩家拿到能量');
  assert.ok(of(t.events, 'cast').some((e) => e.result === 'sanct'));
  tick(t, land + 64);
  assert.equal(of(t.events, 'ultEnd').length, 1);
  const n0 = of(t.events, 'cast').length;
  t.m.cast(1, 0, 'FOG', t.at(land + 70));
  assert.equal(of(t.events, 'cast').slice(n0)[0].result, 'hit', '結束後恢復正常（之後流明照常可能解除）');
});

test('ult-eclipse：落地時 NOVA 能量歸零、排隊施法取消；期間拍中不回能量但照常得分；到期恢復', () => {
  const t = ready(mk({ pets: [{ id: 'NOCT', level: 3 }] }));
  fire(t, B8 + 2);
  const land = B8 + 32;
  t.N.energy = 80; t.N.cast = { id: 'FOG', t: t.at(land + 8), at: land + 8, lane: null };
  tick(t, land);
  assert.equal(t.N.energy, 0); assert.equal(t.N.cast, null);
  const c = put(t.m, 1, 'S', { num: 7, t0: t.at(land + 2) });
  const sc = t.N.score;
  t.m.input(1, { type: 'slap', p: { id: 'S', card: c, act: 'hit', t: t.at(land + 3), t0: t.at(land + 2) } }, t.at(land + 3));
  assert.equal(t.N.energy, 0); assert.ok(t.N.score > sc);
  tick(t, land + 32);
  const c2 = put(t.m, 1, 'D', { num: 7, t0: t.at(land + 33) });
  t.m.input(1, { type: 'slap', p: { id: 'D', card: c2, act: 'hit', t: t.at(land + 34), t0: t.at(land + 33) } }, t.at(land + 34));
  assert.ok(t.N.energy > 0, '全蝕結束後恢復回能量');
});

test('ult-sever：期間 NOVA 拍牌／共鳴無效（不標 slapped、不得分）；被蓋掉的目標牌不斷 NOVA 連擊', () => {
  const t = ready(mk({ pets: [{ id: 'REND', level: 3 }] }));
  fire(t, B8 + 2);
  const land = B8 + 32;
  tick(t, land);
  const c = put(t.m, 1, 'A', { num: 7, t0: t.at(land + 1) });
  const sc = t.N.score; t.N.combo = 6;
  t.m.input(1, { type: 'slap', p: { id: 'A', card: c, act: 'hit', t: t.at(land + 2), t0: t.at(land + 1) } }, t.at(land + 2));
  assert.equal(c.slapped, false); assert.equal(t.N.score, sc);
  t.m.feed({ type: 'rdeal', id: 'A', step: land + 8, t: t.at(land + 8) }, t.at(land + 8));
  assert.equal(t.N.combo, 6);
  tick(t, land + 16);
  assert.equal(of(t.events, 'ultEnd').length, 1);
});

test('ult-burn：期間 NOVA 拍中不得分、連擊照加', () => {
  const t = ready(mk({ pets: [{ id: 'SCORCH', level: 3 }] }));
  fire(t, B8 + 2);
  const land = B8 + 32;
  tick(t, land);
  const c = put(t.m, 1, 'A', { num: 7, t0: t.at(land + 1) });
  const sc = t.N.score, cb = t.N.combo;
  t.m.input(1, { type: 'slap', p: { id: 'A', card: c, act: 'hit', t: t.at(land + 2), t0: t.at(land + 1) } }, t.at(land + 2));
  assert.equal(t.N.score, sc); assert.equal(t.N.combo, cb + 1);
});

// ================= Task 4：回放 =================
test('ult-replay：U＝第 1 格、V＝第 2 格；舊碼不變', () => {
  assert.equal(BA.replayCode({ type: 'ult', slot: 0 }), 'U');
  assert.equal(BA.replayCode({ type: 'ult', slot: 1 }), 'V');
  assert.deepEqual(BA.replayAct('U'), { type: 'ult', slot: 0 });
  assert.deepEqual(BA.replayAct('V'), { type: 'ult', slot: 1 });
  assert.deepEqual(BA.replayAct('H'), { type: 'harmony' });
  assert.deepEqual(BA.replayAct('2'), { type: 'ability', i: 2 });
  assert.deepEqual(BA.replayAct('A'), { type: 'slap', track: 'A' });
  assert.equal(BA.replayCode({ type: 'slap', track: 'F' }), 'F');
});

// ================= 光翼姿態（src/ultWings.js 的純函式） =================
test('ult-wing-pose：收起時只有本體翼、不轉；全展開時一層比一層轉得開、光羽淡入', () => {
  require('../src/ultWings.js');
  const c = BA.ultWingPose(0), o = BA.ultWingPose(1);
  assert.equal(c.length, 5);
  c.forEach((p, j) => { assert.equal(p[0], 0); assert.equal(p[1], 1); assert.equal(p[2], j === 0 ? 1 : 0); });
  for (let j = 1; j < o.length; j++) { assert.ok(o[j][0] > o[j - 1][0], `第 ${j} 層轉得更開`); assert.ok(o[j][2] > 0 && o[j][2] < 1); }
  assert.ok(o[o.length - 1][0] > 1.3 && o[o.length - 1][0] < 1.8, '最外層約 80～100°');
});
