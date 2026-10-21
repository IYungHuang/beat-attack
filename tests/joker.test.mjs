// W7a：鬼牌（共鳴萬用）、3 軌 Σ10／4 軌 Σ10/20、Tier 1 拍鬼牌、和聲計算機。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/config.js');
require('../src/chart.js');
require('../src/deal.js');
require('../src/judge.js');
require('../src/layers.js');
require('../src/engine/match.js');
require('../charts/full.js');
const chart = BA.charts.full;

const card = (num, color = 'RED', extra = {}) => ({ num, color, sym: '●', trap: false, fx: null, slapped: false, t0: 0, joker: false, ...extra });
const joker = (extra = {}) => ({ num: 0, color: 'JOKER', sym: '★', trap: false, fx: null, slapped: false, t0: 0, joker: true, ...extra });
const IDS = ['A', 'S', 'D', 'F'];

function mk(n = 3, loadout = []) {
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 3 });
  const m = BA.createMatch({ env, loadout, init: { nova: { on: false } } });
  IDS.slice(0, n).forEach((id) => { m.world.tracks[id].active = true; });
  m.sides[0].linkUntil = 1e9;
  return m;
}
function board(m, cards) {
  const ids = IDS.slice(0, cards.length);
  ids.forEach((id, i) => m.place(0, id, i ? cards[i - 1] : null, cards[i]));
  return ids;
}

test('3 軌：Σ10 成立；Σ20 不成立（只有 3 軌）', () => {
  const m = mk(3);
  board(m, [card(2), card(3), card(5)]);
  let info = m.harmonyInfo();
  assert.equal(info.kind, 'sum');
  assert.equal(info.target, 10);
  assert.equal(info.sum, 10);

  board(m, [card(9), card(9, 'CYAN'), card(2, 'GOLD')]);
  info = m.harmonyInfo();
  assert.equal(info.kind, 'bad');
});

test('4 軌：Σ10 與 Σ20 都成立；標籤優先 20', () => {
  const m = mk(4);
  board(m, [card(1), card(2), card(3), card(4)]);
  let info = m.harmonyInfo();
  assert.equal(info.kind, 'sum');
  assert.equal(info.target, 10);

  board(m, [card(5), card(5), card(5), card(5)]);
  info = m.harmonyInfo();
  assert.equal(info.kind, 'sum');
  assert.equal(info.target, 20);
});

test('同色：保留；鬼牌可以補顏色', () => {
  const m = mk(3);
  board(m, [card(9, 'RED'), card(9, 'RED'), joker()]);
  const info = m.harmonyInfo();
  assert.equal(info.kind, 'same');
  assert.equal(info.jokers, 1);
  assert.equal(info.blank, 'bad'); // 鬼牌當無色時，同色不成立
});

test('鬼牌 Σ：3 軌補 10、4 軌補 20；補不到就 bad', () => {
  const m = mk(3);
  board(m, [card(2), card(3), joker()]);
  let info = m.harmonyInfo();
  assert.equal(info.kind, 'sum');
  assert.equal(info.target, 10);
  assert.equal(info.jokers, 1);
  assert.equal(info.blank, 'bad');

  board(m, [card(9), card(9, 'CYAN'), joker()]);
  info = m.harmonyInfo();
  assert.equal(info.kind, 'bad');

  const m4 = mk(4);
  board(m4, [card(5), card(5), card(5), joker()]);
  info = m4.harmonyInfo();
  assert.equal(info.kind, 'sum');
  assert.equal(info.target, 20);
  assert.equal(info.blank, 'bad');

  board(m4, [card(9, 'RED'), card(9, 'CYAN'), card(9, 'GOLD'), joker()]);
  info = m4.harmonyInfo();
  assert.equal(info.kind, 'bad'); // 27 + ★ 補不到 10/20，且非同色
});

test('Tier 1：鬼牌是必要缺口 → 命中；否則 −150', () => {
  const m = mk(3);
  const ids = board(m, [card(2, 'RED'), card(3, 'CYAN'), joker()]);
  m.sides[0].score = 1000;
  m.input(0, { type: 'slap', track: ids[2] }, 0.1);
  assert.equal(m.sides[0].wrongs, 0);
  assert.equal(m.sides[0].combo, 1);
  assert.ok(m.sides[0].score > 1000);

  const m2 = mk(4);
  const ids2 = board(m2, [card(9), card(9), card(2), joker()]);
  m2.sides[0].score = 1000;
  m2.input(0, { type: 'slap', track: ids2[3] }, 0.1); // 非鬼牌已經 Σ20，鬼牌不是必要
  assert.equal(m2.sides[0].wrongs, 1);
  assert.equal(m2.sides[0].score, 850);

  const m3 = mk(3);
  const ids3 = board(m3, [card(9), card(9, 'CYAN'), joker()]);
  m3.sides[0].score = 1000;
  m3.input(0, { type: 'slap', track: ids3[2] }, 0.1); // 10 補不到
  assert.equal(m3.sides[0].wrongs, 1);
  assert.equal(m3.sides[0].score, 850);
});

test('鬼牌被拍掉後不能再拿來補共鳴', () => {
  const m = mk(3);
  const ids = board(m, [card(2, 'RED'), card(3, 'CYAN'), joker()]);
  m.input(0, { type: 'slap', track: ids[2] }, 0.1);
  assert.equal(m.sides[0].wrongs, 0);
  m.input(0, { type: 'harmony' }, 0.2);
  assert.equal(m.sides[0].harmonies, 0); // 2+3 沒有鬼牌，不是 Σ10
});

test('和聲計算機：共鳴 +10%', () => {
  const plain = mk(3);
  board(plain, [card(2), card(3), card(5)]);
  plain.input(0, { type: 'harmony' }, 0.1);
  assert.equal(plain.sides[0].harmonies, 1);
  const base = plain.sides[0].score;

  const calc = mk(3, ['HARMONYCALC']);
  board(calc, [card(2), card(3), card(5)]);
  calc.input(0, { type: 'harmony' }, 0.1);
  assert.equal(calc.sides[0].harmonies, 1);
  assert.equal(calc.sides[0].score - base, 50); // 550 對 500（combo +10 相同）
});

test('harmonyEval：wild=false 把鬼牌當 0／無色', () => {
  const m = mk(4);
  const tops = [card(9), card(9), card(2), joker()];
  assert.equal(m.harmonyEval(tops, 4, true), 'same'); // 非鬼牌全同色；Σ 因鬼牌至少 1 點，不會剛好 20
  assert.equal(m.harmonyEval(tops, 4, false), 'sum'); // 鬼牌當 0：9+9+2+0 = 20
  assert.equal(m.harmonyEval([card(2), card(3), joker()], 3, true), 'sum');
  assert.equal(m.harmonyEval([card(2), card(3), joker()], 3, false), 'bad');
});

// ---- W10a × W7a 互動（合併後） ----
test('反轉：玩家被反轉時，鬼牌 Σ 判定不變（activeIds 依軌道順序，不依 slot）且拍缺口鬼牌仍命中', () => {
  const m = mk(3);
  const ids = board(m, [card(2, 'RED'), card(3, 'CYAN'), joker()]);
  m.sides[0].reverseUntil = 1e9;
  assert.equal(m.harmonyInfo().kind, 'sum');
  m.input(0, { type: 'slap', track: ids[2] }, 0.1);
  assert.equal(m.sides[0].wrongs, 0);
  assert.equal(m.sides[0].combo, 1);
});

test('淨化：被反轉中拍錯鬼牌仍 −150；淨化清除 REVERSE 不影響鬼牌萬用', () => {
  const m = mk(3, ['CLEANSE']);
  const ids = board(m, [card(9), card(9, 'CYAN'), joker()]);
  m.sides[0].score = 1000; m.sides[0].energy = 100; m.sides[0].reverseUntil = 1e9;
  m.input(0, { type: 'slap', track: ids[2] }, 0.1);
  assert.equal(m.sides[0].score, 850);
  const ev = m.input(0, { type: 'ability', i: 0 }, 0.2);
  assert.ok(ev.some((e) => e.type === 'cleansed' && e.cleared.includes('REVERSE')));
  assert.equal(m.sides[0].reverseUntil, 0);
  board(m, [card(2, 'RED'), card(3, 'CYAN'), joker()]);
  assert.equal(m.harmonyInfo().kind, 'sum');
});

test('NOVA 反轉期間的誤拍不包含鬼牌（novaWrong 加成也排除鬼牌）', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../src/engine/novaAi.js', import.meta.url), 'utf8');
  assert.match(src, /!target && !c\.trap && !c\.joker && r\(\) < 0\.04 \+ \(rev \? RV\.novaWrong : 0\)/);
});
