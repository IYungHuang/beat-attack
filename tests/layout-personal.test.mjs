// W10a 步驟 2（Q-H1）：版面個人化。SWAP／SHIFT 只改收到牌的那一方（side.slots／side.shiftUntil），world 不再有全局版面。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/config.js');
['chart', 'deal', 'judge', 'layers'].forEach((m) => require(`../src/${m}.js`));
require('../src/engine/match.js');
require('../charts/full.js');
const chart = BA.charts.full;
const card = (fx) => ({ num: 1, color: 'RED', sym: '●', trap: false, fx, slapped: false });

test('world 沒有全局 slot／shift；雙方各有 slots', () => {
  const m = BA.createMatch({ env: BA.matchEnvFromChart(chart, { seed: 1 }) });
  assert.equal('shiftUntil' in m.world, false);
  assert.equal('slot' in m.world.tracks.A, false);
  assert.deepEqual(m.sides[0].slots, { A: 0, S: 1, D: 2, F: 3 });
  assert.deepEqual(m.sides[1].slots, { A: 0, S: 1, D: 2, F: 3 });
  assert.notEqual(m.sides[0].slots, m.sides[1].slots);
});

test('SWAP 只換玩家自己的版面，NOVA 不變', () => {
  const env = BA.matchEnvFromChart(chart, { seed: 1 });
  const m = BA.createMatch({ env });
  ['A', 'S', 'D'].forEach((id) => { m.world.tracks[id].active = true; });
  m.place(0, 'A', card(null), card('SWAP'));
  const deck = { cardAt: () => card('SWAP'), nextSlotAfter: () => 0, view: (b) => ({ ...b }) };
  env.deck = () => deck;
  m.dealNow(0, 'A', undefined, 0, 0);
  const P = m.sides[0].slots, N = m.sides[1].slots;
  assert.notDeepEqual(P, { A: 0, S: 1, D: 2, F: 3 }, 'player swapped');
  assert.deepEqual(N, { A: 0, S: 1, D: 2, F: 3 }, 'NOVA untouched');
  assert.deepEqual(Object.values(P).sort(), [0, 1, 2, 3]);
});
