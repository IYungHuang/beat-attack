// W15（Q-T5）：src/songHints.js 由 tools/song-hints.mjs 產生；曲目要與 manifest 一致，推薦曲依實測勝率。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/config.js');
require('../src/songHints.js');
require('../charts/manifest.js');
const ids = BA.manifest.map((f) => f.replace(/\.js$/, '')).filter((id) => id !== 'practice');
const H = BA.songHints;

test('songHints covers exactly the manifest songs (minus practice) — rerun tools/song-hints.mjs when songs change', () => {
  assert.ok(H, 'BA.songHints 未產生');
  assert.deepEqual(Object.keys(H.ref).sort(), [...ids].sort());
  for (const id of ids) for (const l of ['easy', 'normal']) assert.ok(H.ref[id][l] >= 0 && H.ref[id][l] <= 100, id + ' ' + l);
  assert.equal(H.player, 'ref');
  assert.ok(H.runs >= 2000, 'runs ' + H.runs);
});

test('newbie list = top-N by mean(easy, normal) of the stored rates (not by stars)', () => {
  assert.equal(H.newbie.length, BA.SONG_NEWBIE_N);
  assert.deepEqual(H.newbie, BA.pickNewbieSongs(H.ref, ids));
  const worst = Math.min(...H.newbie.map((id) => (H.ref[id].easy + H.ref[id].normal) / 2));
  for (const id of ids) if (!H.newbie.includes(id)) assert.ok((H.ref[id].easy + H.ref[id].normal) / 2 <= worst, id);
});

test('pickNewbieSongs: ties keep list order; n respected', () => {
  const ref = { a: { easy: 50, normal: 50 }, b: { easy: 60, normal: 40 }, c: { easy: 90, normal: 80 } };
  assert.deepEqual(BA.pickNewbieSongs(ref, ['a', 'b', 'c'], 2), ['c', 'a']);
  assert.deepEqual(BA.pickNewbieSongs(ref, ['b', 'a', 'c'], 2), ['c', 'b']);
  assert.deepEqual(BA.pickNewbieSongs(ref, ['x', 'c']), ['c'], 'unknown ids skipped');
});
