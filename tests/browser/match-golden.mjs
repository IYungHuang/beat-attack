// 對局黃金向量（W6a）：同種子＋同輸入腳本 → 分數軌跡逐位元相同。
//   node tests/browser/match-golden.mjs --capture   -> (重)寫 tests/fixtures/match-golden-<曲>.json
//   node tests/browser/match-golden.mjs             -> 比對 fixture（失敗時印出第一個差異）
// W6b／W6c 搬家必須維持一致；W6e 有意改規則時才重擷（PR 要附差異說明）。只用 full、night、overclock（W3 不改這三首）。
//
// 作法：在「一次同步的 page.evaluate」內跑完整首，rAF 與 scheduler 都不會插隊；時間全部走虛擬時鐘 clockOverride，
// 規則推進直接呼叫 match.advance(now)（5 ms 細分；W6b 起 bot 經 match.input 出手）。確定性 bot 只依牌面與排程時刻出手，不看真實時間。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchGame, DESKTOP } from './helpers.mjs';

const FIX_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const fixtureOf = (id) => path.join(FIX_DIR, `match-golden-${id}.json`);
// [fixture 名稱, 曲目, 種子, 情境]。前三個是 W6a 的原始向量（預設卡組 OVERDRIVE／FOG／ABSORB、normal、第 8／24／40 小節用卡），不得重擷。
// 多卡組情境（W6c 前補，W6b 後的 main 擷取）：涵蓋 MIRROR、LOCK、STEAL、FORESIGHT、TIMESTOP、FORCELINK、FAKE，
// 每 4 小節依序嘗試用卡（能量不足自然失敗），NOVA 用 hard／hell 讓施法確實發生；額外記錄雙方施法與用卡次數。
const SONGS = [['full', 'full', 4242], ['night', 'night', 4242], ['overclock', 'overclock', 4242],
  ['deck-tempo', 'full', 4242, { loadout: ['FORESIGHT', 'TIMESTOP', 'FORCELINK'], lvl: 'hell', every: 4 }],
  ['deck-counter', 'overclock', 4242, { loadout: ['MIRROR', 'LOCK', 'STEAL'], lvl: 'hell', every: 4 }],
  ['deck-fake', 'full', 777, { loadout: ['FAKE', 'MIRROR', 'FORESIGHT'], lvl: 'hard', every: 4 }],
  ['deck-mix', 'overclock', 99, { loadout: ['STEAL', 'FORCELINK', 'LOCK'], lvl: 'hell', every: 4 }]];
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);

// 在頁面內執行（字串化送進去）：回傳 { trace, final }。
const RUN = (chartId, seed, sc) => {
  profile.loadout = sc ? sc.loadout.slice() : ['OVERDRIVE', 'FOG', 'ABSORB']; profile.novaLevel = sc ? sc.lvl : 'normal';
  startMatch(chartId);
  newDealer(seed); // 以固定種子重建牌堆；NOVA 決策亂數同樣由此種子衍生
  if (typeof stopTrackAudio === 'function') stopTrackAudio();
  const TICK = 0.005, RT = [0.45, 0.70, 1.10, 2.10];
  const t0 = 1000;
  songStart = t0; stepIdx = TOTAL_STEPS; endQueued = true; // 背景 scheduler 不再排程
  events.length = 0;
  state.running = true; state.playing = true;
  const seen = {}, acts = [], trace = [];
  let last = '', trapN = 0;
  // 玩家讀 match.sides[0]／match.world；NOVA 讀 rival（W6c 起是 match.sides[1] 的檢視）。
  const S = match.sides[0], W = match.world;
  const extra = { casts: [], abilities: [] }; // 只有多卡組情境寫進 fixture
  // 逐事件（Q-B6）：玩家每次計分變動 ['s', 步, 細分, delta] 與每次拍牌／共鳴結果 ['r', 步, 細分, res, grade]
  const perEvent = [], at = { step: -1, k: 0 };
  match.on((e) => {
    if (e.type === 'score' && e.side === 0) perEvent.push(['s', at.step, at.k, e.delta]);
    else if (e.type === 'slapResult') perEvent.push(['r', at.step, at.k, e.res, e.grade || null]);
    else if (e.type === 'harmonyResult') perEvent.push(['r', at.step, at.k, e.ok ? 'harmony' : 'harmony-fail', null]);
  });
  const nv = (x) => (x === 1 ? 'nova' : x); // Q-C7：cast 事件改 side 索引，fixture 仍記 'nova'
  if (sc) match.on((e) => {
    if (e.type === 'cast') extra.casts.push([match.curStep(clockOverride), nv(e.from), nv(e.to), e.id, e.result]);
    else if (e.type === 'ability' && e.ok) extra.abilities.push([match.curStep(clockOverride), e.id]);
  });
  const vec = () => [S.score, S.combo, S.energy, S.hits, S.misses, rival.score, rival.combo, rival.energy,
    BA.layerLevel(S.combo, BA.CONFIG.layers.thresholds)];
  const watch = () => {
    for (const id of BA.MATCH_TRACK_IDS) {
      const c = S.tops[id];
      if (!W.tracks[id].active || !c || seen[id] === c) continue;
      seen[id] = c;
      const code = TRACK_CODE[id];
      const go = () => { if (S.tops[id] === c && state.playing && W.tracks[id].active) match.input(0, { type: 'slap', track: id }, clockOverride); };
      if (c.trap) { if (++trapN % 5 === 0) acts.push({ at: c.t0 + 0.5, fn: go }); }
      else if (match.isTarget(id)) acts.push({ at: c.t0 + RT[(c.step * 7 + code) % 4], fn: go });
    }
  };
  try {
    const last_step = TOTAL_STEPS + 16; // 收尾 2 秒，讓 NOVA 的延遲動作與施法跑完
    for (let step = 0; step < last_step; step++) {
      const base = t0 + step * STEP;
      if (step < TOTAL_STEPS) scheduleStep(step, base);
      if (step < TOTAL_STEPS && step % 16 === 0) {
        const bar = step >> 4;
        acts.push({ at: base + 0.3, fn: () => { if (match.isLinked(clockOverride) && state.playing) match.input(0, { type: 'harmony' }, clockOverride); } });
        const ai = sc ? (bar > 0 && bar % sc.every === 0 ? (bar / sc.every - 1) % 3 : -1) : [8, 24, 40].indexOf(bar);
        if (ai >= 0) acts.push({ at: base, fn: () => { if (state.playing) match.input(0, { type: 'ability', i: ai }, clockOverride); } });
      }
      for (let k = 0; k * TICK < STEP - 1e-9; k++) {
        const now = base + k * TICK;
        at.step = step; at.k = k;
        clockOverride = now;
        match.advance(now);
        watch();
        for (;;) { // 到點的動作依 (時間, 加入順序) 執行
          let bi = -1;
          for (let i = 0; i < acts.length; i++) if (acts[i].at <= now && (bi < 0 || acts[i].at < acts[bi].at)) bi = i;
          if (bi < 0) break;
          acts.splice(bi, 1)[0].fn();
        }
        const v = vec(), key = v.join(',');
        if (key !== last) { last = key; trace.push([step, k, ...v]); }
      }
    }
  } finally { clockOverride = null; state.running = false; state.playing = false; events.length = 0; rival.pending.length = 0; }
  // 牌堆摘要：整副牌的 FNV-1a 雜湊（牌堆變動會被抓到）
  let h = 2166136261;
  for (const e of deck.log) { const s = `${e.trackId}${e.step}${e.card.num}${e.card.color}${e.card.sym}${e.card.trap ? 1 : 0}${e.card.fx || ''}`; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; }
  const final = { seed: deck.seed, deckSize: deck.size, deckHash: h, score: S.score, combo: S.combo, maxCombo: S.maxCombo, energy: S.energy,
    hits: S.hits, misses: S.misses, wrongs: S.wrongs, traps: S.traps, harmonies: S.harmonies, perfects: S.perfects, goods: S.goods, lates: S.lates,
    runDrops: S.runDrops.slice(), rival: { score: rival.score, combo: rival.combo, energy: rival.energy, hits: rival.hits, lates: rival.lates } };
  if (sc) final.extra = extra;
  return { trace, final, events: perEvent };
};

function firstDiff(a, b, p = '$') {
  if (typeof a !== typeof b || Array.isArray(a) !== Array.isArray(b) || (a === null) !== (b === null)) return `${p}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`;
  if (a && typeof a === 'object') {
    const keys = Array.isArray(a) ? [...Array(Math.max(a.length, b.length)).keys()] : [...new Set([...Object.keys(a), ...Object.keys(b)])];
    for (const k of keys) { const d = firstDiff(a[k], b[k], `${p}[${k}]`); if (d) return d; }
    return null;
  }
  return a === b ? null : `${p}: expected ${JSON.stringify(a)} but got ${JSON.stringify(b)}`;
}

const capture = process.argv.includes('--capture');
const g = await launchGame(DESKTOP);
try {
  await g.page.evaluate(`window.__RUN = ${RUN.toString()}`);
  for (const [id, chartId, seed, sc] of SONGS) {
    if (ONLY.length && !ONLY.includes(id)) continue;
    const run = (s) => g.page.evaluate(([i, s2, o]) => __RUN(i, s2, o), [chartId, s, sc || null]);
    const a = await run(seed);
    // 自我檢查：同頁面再跑一次結果相同（確定性）；換種子結果不同
    const b = await run(seed);
    assert.equal(firstDiff(a, b), null, `${id}: two runs in one page must be identical`);
    const c = await run(seed + 1);
    assert.notDeepEqual(c.trace, a.trace, `${id}: different seed must change the trajectory`);
    assert.ok(a.trace.length > 60, `${id}: trace too short (${a.trace.length})`);
    assert.equal(a.events.filter((e) => e[0] === 's').reduce((x, e) => x + e[3], 0), a.final.score, `${id}: per-event deltas must sum to final score`);
    assert.ok(a.final.hits >= 10 && a.final.rival.score > 0 && a.final.score > 0, `${id}: bot/NOVA barely played ${JSON.stringify(a.final)}`);
    if (sc) { // 情境要真的用到卡、NOVA 要真的施法
      const used = new Set(a.final.extra.abilities.map((x) => x[1]));
      for (const k of sc.loadout) assert.ok(used.has(k), `${id}: ability ${k} never fired`);
      assert.ok(a.final.extra.casts.some((x) => x[1] === 'nova'), `${id}: NOVA never cast`);
    }
    const got = JSON.parse(JSON.stringify(sc ? { id, chart: chartId, seed, scenario: sc, ...a } : { id, seed, ...a })); // 與 fixture 同一種 JSON 往返
    if (capture) {
      fs.writeFileSync(fixtureOf(id), JSON.stringify(got) + '\n');
      console.log(`captured ${id}: ${a.trace.length} trace rows, score ${a.final.score} vs NOVA ${a.final.rival.score}`);
    } else {
      const want = JSON.parse(fs.readFileSync(fixtureOf(id), 'utf8'));
      const d = firstDiff(want, got);
      assert.equal(d, null, `${id}: match golden mismatch — first diff ${d}`);
      console.log(`golden OK ${id}: ${a.trace.length} trace rows, score ${a.final.score} vs NOVA ${a.final.rival.score}`);
    }
  }
  assert.deepEqual(g.errors, [], 'page errors: ' + g.errors.join('\n'));
  console.log(capture ? 'PASS match-golden (captured)' : 'PASS match-golden');
} finally { await g.close(); }
