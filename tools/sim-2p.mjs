// W8：本地雙人對稱性模擬（模擬估計）。兩個人類 side 用同一套簡單策略（看到目標牌依機率拍、反應時間常態分布），
// 亂數各自獨立；跑多個種子看勝率是否接近 50%，檢查引擎是否有先後手偏差（同一步兩方的處理順序固定為 P1 先）。
// W9a：--seats 3／4 可模擬 3～4 席（座位 0 先處理）。2 席的亂數與輸出與舊版逐位元相同。
// 用法：node tools/sim-2p.mjs [--songs full,night] [--seeds 60] [--p 0.8] [--seats 2]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js'); require('../src/chart.js'); require('../src/deal.js'); require('../src/judge.js'); require('../src/layers.js');
require('../src/engine/schedule.js');
require('../src/engine/match.js');
const BA = require('../src/engine/novaAi.js');

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const songs = arg('songs', 'full').split(',');
const SEEDS = +arg('seeds', 60), P = +arg('p', 0.8), SEATS = +arg('seats', 2);
for (const s of songs) require(`../charts/${s}.js`);

function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function play(chart, seed) {
  const np = BA.novaProfile('normal');
  const plan = BA.planDeals(chart, { gapMs: np.laneGapMs, maxEmptyMs: np.maxEmptyMs, holdSteps: BA.CONFIG.linkHoldSteps });
  const deck = BA.buildDeck({ seed, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed });
  env.deck = () => deck;
  const m = BA.createMatch({ env, loadout: ['FOG', 'ABSORB', 'FORESIGHT'], init: { world: { dealPlan: plan }, humans: Array.from({ length: SEATS - 1 }, () => ({ loadout: ['FOG', 'ABSORB', 'FORESIGHT'] })) }, fast: true });
  const S = env.step(), total = env.totalSteps;
  const rng = Array.from({ length: SEATS }, (_, i) => mulberry(i < 2 ? seed * 2 + 1 + i : seed * 2 + 1 + 1000003 * i));
  const acts = []; // { t, i, track }
  const gauss = (r) => { let u = 0; while (u === 0) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
  const onEv = (ev) => {
    for (const e of ev) {
      if (e.type !== 'deal') continue;
      const i = e.side, Sd = m.sides[i], r = rng[i];
      const target = m.cardIsTarget(Sd.tops[e.track], Sd.prevs[e.track]);
      if (target && r() < P) acts.push({ t: e.at + Math.max(0.15, 0.55 + 0.18 * gauss(r)), i, track: e.track, card: Sd.tops[e.track] });
    }
  };
  for (let step = 0; step <= total + 8; step++) {
    if (step < total) BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step, t: step * S, novaOn: false, push: (e) => m.enqueue(e) });
    if (step === total) m.enqueue({ t: total * S + 0.8, type: 'end' });
    const tEnd = (step + 1) * S;
    acts.sort((a, b) => a.t - b.t || a.i - b.i);
    while (acts.length && acts[0].t < tEnd) {
      const a = acts.shift();
      onEv(m.advance(a.t));
      if (m.sides[a.i].tops[a.track] === a.card && !a.card.slapped) onEv(m.input(a.i, { type: 'slap', track: a.track }, a.t));
    }
    onEv(m.advance(tEnd));
    if (m.world.ended) break;
  }
  if (process.env.SIM2P_DEBUG) console.log(seed, m.sides.map((x) => [x.score, x.hits, x.misses].join('/')).join('  '));
  return m.sides.map((x) => x.score);
}

for (const id of songs) {
  const chart = BA.charts[id];
  if (SEATS > 2) { // 3～4 席：各席勝場（同分第一名各算一場平手）、平均分數、名次分布
    const wins = Array(SEATS).fill(0), sum = Array(SEATS).fill(0), rank = Array.from({ length: SEATS }, () => Array(SEATS).fill(0));
    let ties = 0;
    for (let k = 0; k < SEEDS; k++) {
      const sc = play(chart, 1000 + k), top = Math.max(...sc), w = sc.filter((x) => x === top);
      if (w.length > 1) ties++; else wins[sc.indexOf(top)]++;
      sc.forEach((x, i) => { sum[i] += x; rank[i][sc.filter((y) => y > x).length]++; });
    }
    console.log(`${id}（${SEATS} 席，${SEEDS} 局，模擬估計）：第一名同分 ${ties} 局`);
    for (let i = 0; i < SEATS; i++) console.log(`  座位 ${i + 1}：勝 ${wins[i]}（${(100 * wins[i] / SEEDS).toFixed(1)}%）、平均分 ${(sum[i] / SEEDS).toFixed(0)}、名次分布 ${rank[i].join('／')}`);
    continue;
  }
  let w0 = 0, w1 = 0, d = 0, diff = 0;
  for (let k = 0; k < SEEDS; k++) {
    const [a, b] = play(chart, 1000 + k);
    if (a > b) w0++; else if (b > a) w1++; else d++;
    diff += a - b;
  }
  console.log(`${id}: P1 ${w0} / P2 ${w1} / 平手 ${d}（${SEEDS} 局，P1 勝率 ${(100 * w0 / SEEDS).toFixed(1)}%，平均分差 ${(diff / SEEDS).toFixed(0)}；模擬估計）`);
}
