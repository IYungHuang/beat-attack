import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const BA = require('../src/feedback.js');
require('../src/config.js');
require('../src/layers.js');

const EVENT_IDS = [
  'perfect', 'good', 'late', 'miss', 'wrong', 'trap',
  'comboUp', 'comboDown', 'layerUp', 'layerDown',
  'harmony', 'castHit', 'castReceived', 'castBlocked', 'timestopLimit', 'petAct',
];

test('FEEDBACK keys equal the 16 matrix event ids', () => {
  assert.deepEqual(Object.keys(BA.FEEDBACK).sort(), [...EVENT_IDS].sort());
});

test('every entry has sfx/cls/flash fields; failure events have a non-empty sfx', () => {
  for (const id of EVENT_IDS) {
    const e = BA.FEEDBACK[id];
    assert.equal(typeof e.sfx, 'string', id);
    assert.equal(typeof e.cls, 'string', id);
    assert.ok(e.flash === null || typeof e.flash === 'string', id);
  }
  for (const id of ['miss', 'wrong', 'trap', 'comboDown']) assert.ok(BA.FEEDBACK[id].sfx.length > 0, id);
});

test('only wrong shakes; shake is never set on success events', () => {
  for (const id of EVENT_IDS) assert.equal(!!BA.FEEDBACK[id].shake, id === 'wrong', id);
});

test('combo colour ladder has an explicit stop for each layer count 0..5', () => {
  assert.equal(BA.COMBO_COLORS.length, 6);
  assert.equal(BA.COMBO_COLORS[0], '#ffffff');
  assert.equal(new Set(BA.COMBO_COLORS).size, 6);
  assert.equal(BA.comboColor(0), BA.COMBO_COLORS[0]);
  assert.equal(BA.comboColor(32), BA.COMBO_COLORS[5]);
});

test('fade timings used by feedback come from CONFIG (upFade 0.25, downFade 0.2)', () => {
  assert.equal(BA.CONFIG.layers.upFade, 0.25);
  assert.equal(BA.CONFIG.layers.downFade, 0.2);
  const t = BA.pipTiming(0.5);
  assert.equal(t.upMs, 250);
  assert.equal(t.downMs, 200);
  assert.equal(t.staggerMs, 100); // 0.2 beat * 0.5 s
});

test('feedback events do not alter density or tempo (data has no density fields)', () => {
  for (const id of EVENT_IDS) assert.ok(!('density' in BA.FEEDBACK[id]) && !('bpm' in BA.FEEDBACK[id]), id);
});
