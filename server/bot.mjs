// W9b：機器人座位。策略沿用 tools/sim-2p.mjs（看到目標牌依機率拍、反應時間常態分布）；
// 另加 tests/two-player-golden.test.mjs 式的施法排程（固定小節、輪流用三張卡）與共鳴。
// 亂數由 (種子, 座位) 衍生，所以同一局可重現。機器人只看自己座位的牌（和真人一樣），輸入帶歌曲時間，經 sim.feed 進場。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/engine/novaAi.js');
import { GRID } from './sim.mjs';

function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = (r) => { let u = 0; while (u === 0) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };

/** opts: { p＝拍中機率, castEvery＝每幾小節施法一次（0＝不施法）, feed(seat, t, act)＝送輸入，預設 sim.feed } */
export function createBot(sim, seat, seed, { p = 0.8, castEvery = 4, feed } = {}) {
  const rng = mulberry((seed * 2 + 1 + 1000003 * seat) >>> 0);
  const send = feed || ((s, t, a) => sim.feed(s, t, a));
  const loadout = sim.sides[seat].loadout;
  const barSec = sim.stepSec * 16;
  let lastBar = -1, harmBar = -1, casts = 0;
  const sent = [];
  const out = (t, a) => { const tt = Math.max(t, sim.time + GRID * 2); sent.push({ seat, t: tt, a }); send(seat, tt, a); };
  return {
    sent,
    /** 每次 runTo 之後呼叫：events＝這段的事件。 */
    think(events) {
      for (const e of events) {
        if (e.type !== 'deal' || e.side !== seat) continue;
        const S = sim.sides[seat];
        if (sim.match.cardIsTarget(S.tops[e.track], S.prevs[e.track]) && !S.tops[e.track].trap && rng() < p) {
          out(e.at + Math.max(0.15, 0.55 + 0.18 * gauss(rng)), { type: 'slap', track: e.track });
        }
      }
      const t = sim.time, bar = Math.floor(t / barSec);
      if (bar !== lastBar) {
        lastBar = bar;
        if (castEvery && bar > 0 && bar % castEvery === seat % castEvery) {
          const k = casts++ % 3, id = loadout[k];
          if (id && sim.sides[seat].energy >= BA.CONFIG.abil[id].cost) out(t + GRID * 2, { type: 'ability', i: k });
        }
      }
      if (bar !== harmBar && t - bar * barSec >= 0.3) {
        harmBar = bar;
        if (sim.match.isLinked(t)) out(t + GRID * 2, { type: 'harmony' });
      }
    },
  };
}
