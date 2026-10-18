import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js');
const BA = require('../src/judge.js');

test('judgeReaction boundaries', () => {
  assert.equal(BA.judgeReaction(0), 'perfect');
  assert.equal(BA.judgeReaction(300), 'perfect');
  assert.equal(BA.judgeReaction(301), 'good');
  assert.equal(BA.judgeReaction(600), 'good');
  assert.equal(BA.judgeReaction(601), 'late');
});

test('judgeReaction non-finite input is good', () => {
  assert.equal(BA.judgeReaction(NaN), 'good');
  assert.equal(BA.judgeReaction(undefined), 'good');
  assert.equal(BA.judgeReaction(Infinity), 'good');
});
