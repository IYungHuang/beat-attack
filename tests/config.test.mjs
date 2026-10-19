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
