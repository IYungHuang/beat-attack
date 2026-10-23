// W9b 步驟 2：伺服器端對局模擬。純邏輯、沒有計時器與網路——呼叫端給時間（歌曲秒），所以測試與回放可以逐位元重現。
//
// 確定性：引擎只在固定格點（GRID 秒）與輸入時間戳上被推進，所以結果只取決於「種子、譜面、輸入（時間戳＋座位＋到達順序）」，
// 與呼叫 runTo 的頻率、輸入何時到達無關。輸入依 (時間戳, 座位, 到達序) 排序後餵入。
// 已經推進過的時間不能補塞輸入：t <= 已處理格點 的輸入視為太晚，丟棄並計數（w9b-guidance §2.2）。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js'); require('../src/chart.js'); require('../src/deal.js'); require('../src/judge.js'); require('../src/layers.js');
require('../src/engine/schedule.js');
require('../src/engine/match.js');
require('../src/engine/online.js');
const BA = require('../src/engine/novaAi.js');
require('../charts/manifest.js');
for (const f of BA.manifest) require(`../charts/${f}`);

export const GRID = 0.01;
const ACT_TYPES = new Set(['slap', 'harmony', 'ability']);

/** 驗證輸入動作的形狀；回傳乾淨的動作物件或 null。 */
export function cleanAct(a) {
  if (!a || typeof a !== 'object' || !ACT_TYPES.has(a.type)) return null;
  if (a.type === 'slap') return BA.MATCH_TRACK_IDS.includes(a.track) ? { type: 'slap', track: a.track } : null;
  if (a.type === 'ability') return Number.isInteger(a.i) && a.i >= 0 && a.i < 3 ? { type: 'ability', i: a.i } : null;
  return { type: 'harmony' };
}

/** 模擬落後緩衝的上限：施法至少 4 步後才生效，緩衝＋單程延遲不能吃掉它（Q-L2）。 */
export function effectiveD(bpm, dMs, { oneWayMs = 100, floorMs = 50 } = {}) {
  const lead = 4 * (60 / bpm / 4) * 1000;
  return Math.max(floorMs, Math.min(dMs, lead - oneWayMs));
}

export function createSim({ chartId, seed, loadouts }) {
  const chart = BA.charts[chartId];
  if (!chart) throw new Error('createSim: unknown chart ' + chartId);
  if (!Array.isArray(loadouts) || loadouts.length < 2 || loadouts.length > 4) throw new Error('createSim: 需要 2～4 個座位');
  const { plan, deck } = BA.onlineDeal(chart, seed);
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed });
  env.deck = () => deck;
  const m = BA.createMatch({ env, loadout: loadouts[0], init: { world: { dealPlan: plan }, humans: loadouts.slice(1).map((l) => ({ loadout: l })) } });
  const S = env.step(), total = env.totalSteps;
  let gridIdx = -1;          // 已處理的最後格點（-1＝尚未開始）
  let nextStep = 0, seq = 0;
  const pending = [];        // { t, seat, a, seq }
  const stats = { late: [], applied: 0, rejected: 0 };
  const events = [];

  const processTo = (g, t) => { // 把所有 ≤ t 的譜面步排進佇列，再推進引擎到 g
    while (nextStep <= total && nextStep * S <= t) {
      if (nextStep < total) BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step: nextStep, t: nextStep * S, novaOn: false, push: (e) => m.enqueue(e) });
      if (nextStep === total) m.enqueue({ t: total * S + 0.8, type: 'end' });
      nextStep++;
    }
    return m.advance(g);
  };

  return {
    match: m, sides: m.sides, stats, events, plan, deck, chart, stepSec: S, totalSteps: total,
    get time() { return gridIdx * GRID; },
    get ended() { return !!m.world.ended; },
    /** 收一筆輸入。回傳 'ok'｜'late'｜'bad'。 */
    feed(seat, t, a) {
      const act = cleanAct(a);
      if (!act || !Number.isInteger(seat) || seat < 0 || seat >= m.sides.length || typeof t !== 'number' || !isFinite(t)) { stats.rejected++; return 'bad'; }
      if (t <= gridIdx * GRID + 1e-9) { stats.late.push({ seat, t, act, simTime: gridIdx * GRID }); return 'late'; }
      pending.push({ t, seat, a: act, seq: seq++ });
      return 'ok';
    },
    /** 推進到歌曲時間 T（秒）；回傳這段產生的事件。 */
    runTo(T) {
      const out = [];
      const target = Math.floor(T / GRID + 1e-9);
      if (target <= gridIdx) return out;
      pending.sort((x, y) => x.t - y.t || x.seat - y.seat || x.seq - y.seq);
      for (let g = gridIdx + 1; g <= target && !m.world.ended; g++) {
        const gt = g * GRID;
        while (pending.length && pending[0].t <= gt + 1e-9) {
          const p = pending.shift();
          out.push(...processTo(g - 1 >= 0 ? (g - 1) * GRID : 0, p.t));
          out.push(...m.input(p.seat, p.a, p.t));
          stats.applied++;
        }
        out.push(...processTo(gt, gt));
        gridIdx = g;
      }
      events.push(...out);
      return out;
    },
    /** 名次（Q-K5）：總分 → 最大連擊 → 共鳴次數，全部相同並列。回傳 [{ seat, rank, score, maxCombo, harmonies }]（座位順序）。 */
    ranking() {
      const keys = ['score', 'maxCombo', 'harmonies'];
      const rows = m.sides.map((s, seat) => ({ seat, score: s.score, maxCombo: s.maxCombo, harmonies: s.harmonies }));
      const cmp = (a, b) => { for (const k of keys) if (a[k] !== b[k]) return b[k] - a[k]; return 0; };
      const sorted = rows.slice().sort(cmp);
      rows.forEach((r) => { r.rank = 1 + sorted.filter((o) => cmp(o, r) < 0).length; });
      return rows;
    },
  };
}
