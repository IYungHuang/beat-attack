import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/music.js');

test('musicOf({}) equals a copy of DEFAULT_MUSIC (motif null)', () => {
  const m = BA.musicOf({});
  assert.deepEqual(m, { ...BA.DEFAULT_MUSIC, motif: null });
  assert.notEqual(m, BA.DEFAULT_MUSIC);
  assert.notEqual(m.chords, BA.DEFAULT_MUSIC.chords);
  assert.notEqual(m.chords[0], BA.DEFAULT_MUSIC.chords[0]);
});
test('DEFAULT_MUSIC is the v0.4 values', () => {
  assert.deepEqual(BA.DEFAULT_MUSIC, { chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], roots: [33, 29, 36, 31], scale: [69, 72, 74, 76, 79, 81, 84], kit: 'straight' });
});
test('partial music fills the rest with defaults', () => {
  const m = BA.musicOf({ music: { kit: 'fourfloor' } });
  assert.equal(m.kit, 'fourfloor');
  assert.deepEqual(m.chords, BA.DEFAULT_MUSIC.chords);
  assert.deepEqual(m.roots, BA.DEFAULT_MUSIC.roots);
  assert.deepEqual(m.scale, BA.DEFAULT_MUSIC.scale);
  assert.equal(m.motif, null);
});
test('motif is passed through', () => {
  assert.deepEqual(BA.musicOf({ music: { motif: [0, 2, 4] } }).motif, [0, 2, 4]);
});
test('mutating the result never touches DEFAULT_MUSIC', () => {
  const m = BA.musicOf({});
  m.chords[0][0] = 1; m.roots[0] = 1; m.scale[0] = 1; m.kit = 'x';
  assert.equal(BA.DEFAULT_MUSIC.chords[0][0], 57);
  assert.equal(BA.DEFAULT_MUSIC.roots[0], 33);
  assert.equal(BA.DEFAULT_MUSIC.scale[0], 69);
  assert.equal(BA.DEFAULT_MUSIC.kit, 'straight');
});
test('KITS', () => assert.deepEqual(BA.KITS, ['straight', 'syncopated', 'fourfloor']));
test('empty motif is treated as null', () => {
  assert.equal(BA.musicOf({ music: { motif: [] } }).motif, null);
});
