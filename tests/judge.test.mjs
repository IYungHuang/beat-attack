import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js');
const BA = require('../src/judge.js');

test('judgeReaction boundaries follow BA.CONFIG.judge', () => {
  const { perfectMs, goodMs } = BA.CONFIG.judge;
  assert.equal(BA.judgeReaction(0), 'perfect');
  assert.equal(BA.judgeReaction(perfectMs), 'perfect');
  assert.equal(BA.judgeReaction(perfectMs + 1), 'good');
  assert.equal(BA.judgeReaction(goodMs), 'good');
  assert.equal(BA.judgeReaction(goodMs + 1), 'late');
});

test('judge windows are the v0.7 human-reaction values (960 / 1920 ms)', () => {
  assert.equal(BA.CONFIG.judge.perfectMs, 960);
  assert.equal(BA.CONFIG.judge.goodMs, 1920);
});

test('judgeReaction non-finite input is good', () => {
  assert.equal(BA.judgeReaction(NaN), 'good');
  assert.equal(BA.judgeReaction(undefined), 'good');
  assert.equal(BA.judgeReaction(Infinity), 'good');
});
