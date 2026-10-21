// W6e2 步驟 4：共鳴寬限 400ms（雙方）。組合剛被換掉、或連線剛結束 ≤ 寬限內按下，仍算前一組成立的共鳴。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/config.js');
['chart', 'deal', 'judge', 'layers'].forEach((m) => require(`../src/${m}.js`));
['match', 'novaAi'].forEach((m) => require(`../src/engine/${m}.js`));
require('../charts/full.js');
const chart = BA.charts.full;
const card = (num, color = 'RED') => ({ num, color, sym: '●', trap: false, fx: null, slapped: false, t0: 0 });
const IDS = ['A', 'S', 'D'];

function mk() {
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 3 });
  const m = BA.createMatch({ env, loadout: [], init: { nova: { on: true }, ai: { skill: 1, castChance: 0, harmChance: 1, delayMin: 0.1, delayMax: 0.1 } } });
  IDS.forEach((id) => { m.world.tracks[id].active = true; });
  return m;
}
// 與 deal() 相同：每次頂牌改變記一筆 { t, tops }
const COLS = ['RED', 'BLUE', 'GOLD'];
const deal = (S, t, nums) => { IDS.forEach((id, i) => { S.tops[id] = card(nums[i], COLS[i]); }); S.harmHist.push({ t, tops: IDS.map((id) => S.tops[id]) }); };

test('config: harmonyGraceMs = 400', () => assert.equal(BA.CONFIG.harmonyGraceMs, 400));

test('玩家：成立組合被換掉後 400ms 內按下仍成立，超過則失敗', () => {
  for (const [dt, ok] of [[0.3, true], [0.39, true], [0.5, false]]) {
    const m = mk(), P = m.sides[0];
    P.linkUntil = 1e9;
    deal(P, 1.0, [2, 3, 5]);        // 成立（和 10）
    deal(P, 2.0, [2, 3, 4]);        // 換掉 → 不成立
    m.input(0, { type: 'harmony' }, 2.0 + dt);
    assert.equal(P.harmonies, ok ? 1 : 0, `換牌後 ${dt}s 按下`);
  }
});

test('玩家：連線結束後 400ms 內按下仍可共鳴', () => {
  const m = mk(), P = m.sides[0];
  deal(P, 1.0, [1, 4, 5]);
  P.linkOffT = 2.0; // 連線剛結束（不在連線中）
  m.input(0, { type: 'harmony' }, 2.3);
  assert.equal(P.harmonies, 1);
  const m2 = mk(), P2 = m2.sides[0];
  deal(P2, 1.0, [1, 4, 5]);
  P2.linkOffT = 2.0;
  m2.input(0, { type: 'harmony' }, 2.6);
  assert.equal(P2.harmonies, 0, '超過寬限 → 未連線失誤');
});

test('NOVA：快照已被換掉但仍在寬限內 → 仍計共鳴（同一規則）', () => {
  const m = mk(), N = m.sides[1];
  deal(N, 1.0, [2, 3, 5]);
  const snap = IDS.map((k) => N.tops[k]);
  deal(N, 2.0, [2, 3, 4]);
  m.input(1, { type: 'harmony', p: { snap, t: 2.0 } }, 2.3);
  assert.equal(N.harmonies, 1);
  const m2 = mk(), N2 = m2.sides[1];
  deal(N2, 1.0, [2, 3, 5]);
  const snap2 = IDS.map((k) => N2.tops[k]);
  deal(N2, 2.0, [2, 3, 4]);
  m2.input(1, { type: 'harmony', p: { snap: snap2, t: 2.0 } }, 2.6);
  assert.equal(N2.harmonies, 0, '超過寬限不計');
});
