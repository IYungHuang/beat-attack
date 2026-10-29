import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const BA = require('../src/config.js');
const { CONFIG, novaProfile } = BA;
const LEVELS = ['easy', 'normal', 'hard', 'hell'];

test('layer thresholds: length 5, strictly increasing, positive', () => {
  const th = CONFIG.layers.thresholds;
  assert.equal(th.length, 5);
  assert.ok(th[0] > 0);
  for (let i = 1; i < th.length; i++) assert.ok(th[i] > th[i - 1], `thresholds[${i}] must exceed thresholds[${i - 1}]`);
});

test('judge windows: perfectMs < goodMs, perfectMult >= goodMult', () => {
  const j = CONFIG.judge;
  assert.ok(j.perfectMs > 0 && j.perfectMs < j.goodMs);
  assert.ok(j.perfectMult >= j.goodMult && j.goodMult > 0);
});

test('nova: skill and castChance increase easy<normal<hard<hell, delayMax decreases', () => {
  const profiles = LEVELS.map((l) => CONFIG.nova[l]);
  for (let i = 1; i < profiles.length; i++) {
    assert.ok(profiles[i].skill > profiles[i - 1].skill, `skill must increase for ${LEVELS[i]}`);
    assert.ok(profiles[i].castChance > profiles[i - 1].castChance, `castChance must increase for ${LEVELS[i]}`);
    assert.ok(profiles[i].delayMax < profiles[i - 1].delayMax, `delayMax must decrease for ${LEVELS[i]}`);
  }
  for (const p of profiles) {
    assert.ok(p.delayMin > 0 && p.delayMin < p.delayMax);
    assert.ok(p.skill > 0 && p.skill <= 1 && p.castChance >= 0 && p.castChance <= 1);
  }
});

test('v0.8: harmChance increases easy<normal<hard<hell and is within 0..1', () => {
  const h = LEVELS.map((l) => CONFIG.nova[l].harmChance);
  for (let i = 0; i < h.length; i++) assert.ok(h[i] > 0 && h[i] <= 1, LEVELS[i]);
  for (let i = 1; i < h.length; i++) assert.ok(h[i] > h[i - 1], 'harmChance must increase for ' + LEVELS[i]);
  assert.deepEqual(h, [0.15, 0.30, 0.40, 0.50]);
});

test('v0.8: D2 easy/normal skill and castChance (W6e1 Q9: normal.skill 0.47 → 0.45; W6e2 Q-F14: → 0.46; W10a×W7a → easy 0.40 normal 0.41; W10e 參考玩家 → easy 0.34 normal 0.36)', () => {
  assert.equal(CONFIG.nova.easy.skill, 0.34);
  assert.equal(CONFIG.nova.easy.castChance, 0.08);
  assert.equal(CONFIG.nova.normal.skill, 0.36);
});

test('v0.8: abil costs cover every ability card with positive integer cost; OVERDRIVE 30 / x1.5 / 16 steps', () => {
  const ids = ['FORESIGHT', 'FORCELINK', 'TIMESTOP', 'ABSORB', 'MIRROR', 'GLITCHSIGHT', 'FLOW', 'HARMONYCALC', 'OVERDRIVE', 'FOG', 'FAKE', 'LOCK', 'STEAL', 'CLEANSE', 'DECOY', 'REVERSE', 'SKIM',
    'EMBER', 'CHARGE', 'WARD', 'NOISE', 'GAMBLE', 'FINALE']; // W16a
  const passive = ['GLITCHSIGHT', 'FLOW', 'HARMONYCALC'];
  for (const k of Object.keys(CONFIG.abil)) {
    assert.ok(ids.includes(k) && !passive.includes(k), k);
    assert.ok(Number.isInteger(CONFIG.abil[k].cost) && CONFIG.abil[k].cost > 0, k);
  }
  for (const k of ids.filter((x) => !passive.includes(x))) assert.ok(CONFIG.abil[k], 'missing ' + k);
  assert.deepEqual(CONFIG.abil.OVERDRIVE, { cost: 30, mult: 1.5, steps: 16 });
  // W6b：干擾卡標記 hex、被動卡列表（引擎判斷用）
  assert.deepEqual(Object.keys(CONFIG.abil).filter((k) => CONFIG.abil[k].hex), ['FOG', 'FAKE', 'LOCK', 'STEAL', 'REVERSE', 'SKIM', 'NOISE']);
  // W16a 新卡參數
  assert.deepEqual([CONFIG.abil.EMBER.cost, CONFIG.abil.CHARGE.cost, CONFIG.abil.WARD.cost, CONFIG.abil.NOISE.cost, CONFIG.abil.GAMBLE.cost, CONFIG.abil.FINALE.cost], [15, 20, 25, 20, 10, 45]);
  assert.equal(CONFIG.abil.EMBER.minCost, 8);
  assert.equal(CONFIG.abil.CHARGE.energy, 3);
  assert.equal(CONFIG.abil.FINALE.graceMs, 900);
  assert.ok(CONFIG.controlFx.includes('NOISE'));
  // W10a（Q-H9）
  assert.deepEqual([CONFIG.abil.CLEANSE.cost, CONFIG.abil.DECOY.cost, CONFIG.abil.REVERSE.cost, CONFIG.abil.SKIM.cost], [20, 15, 30, 35]);
  assert.equal(CONFIG.abil.SKIM.pct, 0.3);
  // W10d 步驟 2（Q-N4）：LOCK 降價 35 → 30（仍鎖 1 軌 16 步）
  assert.equal(CONFIG.abil.LOCK.cost, 30);
  assert.deepEqual(CONFIG.abilPassive, passive);
});

test('v0.8: matchCoins formula', () => {
  assert.equal(BA.matchCoins(2600, 2600, 'normal', false), 160);
  assert.equal(BA.matchCoins(99999, 2600, 'hell', true), 412);
  assert.equal(BA.matchCoins(0, 2600, 'easy', false), 32);
  assert.equal(BA.matchCoins(-5, 2600, 'easy', false), 32);
  assert.equal(BA.matchCoins(1300, 2600, 'bogus', false), BA.matchCoins(1300, 2600, 'normal', false));
  assert.equal(BA.matchCoins(1300, 2600, 'normal', true), 100 + 60);
});

test('novaProfile returns the level profile and falls back to normal', () => {
  for (const l of LEVELS) assert.deepEqual(novaProfile(l), CONFIG.nova[l]);
  assert.deepEqual(novaProfile('bogus'), CONFIG.nova.normal);
  assert.deepEqual(novaProfile(undefined), CONFIG.nova.normal);
  assert.deepEqual(novaProfile('constructor'), CONFIG.nova.normal);
});

test('novaProfile returns a copy (callers cannot mutate config)', () => {
  const p = novaProfile('hard');
  p.skill = 0;
  assert.notEqual(CONFIG.nova.hard.skill, 0);
});

test('goal, linkHoldSteps and dupCoins present', () => {
  assert.deepEqual(CONFIG.goal, { score: 2600, harmonies: 1 });
  assert.equal(CONFIG.linkHoldSteps, 4);
  assert.deepEqual(CONFIG.dupCoins, { C: 30, R: 60, L: 120 });
});

test('UMD: attaches to globalThis.BA', () => {
  assert.equal(globalThis.BA && globalThis.BA.CONFIG, CONFIG);
  assert.equal(globalThis.BA.novaProfile, novaProfile);
});

test('layer engine tunables live in CONFIG.layers', () => {
  const L = CONFIG.layers;
  assert.equal(L.upFade, 0.25);
  assert.equal(L.downFade, 0.2);
  assert.equal(L.staggerBeats, 0.2);
  assert.equal(L.onGain, 1);
});

test('song.maxDifficulty is 5', () => {
  assert.equal(CONFIG.song.maxDifficulty, 5);
});

test('nova UI text derives from CONFIG.nova (labels never drift from real params)', () => {
  assert.deepEqual(BA.novaLevels, LEVELS);
  for (const l of LEVELS) {
    const p = CONFIG.nova[l];
    const d = `${p.delayMin.toFixed(2)}~${p.delayMax.toFixed(2)}s`;
    assert.equal(BA.novaDelayLabel(l), `延遲 ${d}`);
    const txt = BA.novaDescribe(l);
    assert.ok(txt.startsWith(BA.novaLevelMeta[l].name + '難度：'), txt);
    assert.ok(txt.includes(`命中率 ${Math.round(p.skill * 100)}%`), txt);
    assert.ok(txt.includes(`施法機率 ${Math.round(p.castChance * 100)}%`), txt);
    assert.ok(txt.includes(`反應延遲 ${d}`), txt);
  }
  assert.equal(BA.novaDelayLabel('easy'), '延遲 0.35~0.80s');
  assert.equal(BA.novaDescribe('bogus'), BA.novaDescribe('normal'));
  assert.equal(BA.novaLevelKey('constructor'), 'normal');
});

test('v0.7: laneGapMs per level (easy widest), NOVA delays inside the Good window, goals lowered', () => {
  const g = LEVELS.map((l) => CONFIG.nova[l].laneGapMs);
  assert.deepEqual(g, [1500, 1250, 1250, 1250]);
  for (const l of LEVELS) assert.ok(CONFIG.nova[l].delayMax * 1000 < CONFIG.judge.goodMs, l + ' delay < goodMs');
  assert.equal(novaProfile('easy').laneGapMs, 1500);
  assert.ok(BA.novaDescribe('easy').includes('同軌落牌間隔至少 1.50s'));
  assert.ok(BA.novaDescribe('hell').includes('同軌落牌間隔至少 1.25s'));
});

test('W15 Q-T7: per-star cast multiplier table defaults to 1 (balance unchanged)', () => {
  assert.deepEqual(CONFIG.novaCastMultByStar, { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 });
  for (let s = 1; s <= CONFIG.song.maxDifficulty; s++) {
    assert.equal(BA.novaCastMult(s), 1);
    for (const l of LEVELS) assert.deepEqual(novaProfile(l, s), novaProfile(l), l + ' ★' + s);
  }
  assert.equal(BA.novaCastMult(9), 1, 'missing star → 1');
  assert.equal(BA.novaCastMult(undefined), 1);
  const cfg = { novaCastMultByStar: { 1: 0.5, 2: -1, 3: NaN, 4: '2' } };
  assert.equal(BA.novaCastMult(1, cfg), 0.5);
  for (const s of [2, 3, 4, 5]) assert.equal(BA.novaCastMult(s, cfg), 1, 'invalid ★' + s + ' → 1');
  assert.deepEqual(CONFIG.starBands, [1.20, 1.45, 1.70, 1.95]);
});
