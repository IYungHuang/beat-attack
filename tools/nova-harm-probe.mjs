#!/usr/bin/env node
// W6c（Q-C10）瀏覽器探針：在真的遊戲頁面（引擎＋novaAi.js）裡用 match-golden 的確定性 bot 打整首，
// 比較 CONFIG.novaHarmBeat 關／開時 NOVA 的共鳴擲骰、成功次數與分數。sim（tools/sim-nova.mjs）在 W6d 前仍是規則複本，本探針是遊戲端的對照。
//   node tools/nova-harm-probe.mjs                         # 預設 full,night,overclock,shells,tempest,echo × 4 級 × 種子 1..6
//   node tools/nova-harm-probe.mjs --charts full --seeds 10
import { launchGame, DESKTOP } from '../tests/browser/helpers.mjs';
import { RUN } from '../tests/browser/match-bot.mjs';

const argVal = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const CHARTS = argVal('--charts', 'full,night,overclock,shells,tempest,echo').split(',');
const SEEDS = Number(argVal('--seeds', 6));
const LEVELS = ['easy', 'normal', 'hard', 'hell'];

const g = await launchGame(DESKTOP);
try {
  await g.page.evaluate(`window.__RUN = ${RUN.toString()}`);
  const rows = [];
  for (const chart of CHARTS) for (const lvl of LEVELS) {
    const cell = {};
    for (const on of [false, true]) {
      cell[on ? 'on' : 'off'] = await g.page.evaluate(([chart, lvl, on, n]) => {
        BA.CONFIG.novaHarmBeat = on;
        const acc = { rollDeal: 0, rollBeat: 0, okDeal: 0, okBeat: 0, nh: 0, nScore: 0, pScore: 0, win: 0 };
        for (let seed = 1; seed <= n; seed++) {
          window.__onMatch = (m) => m.on((e) => {
            if (e.type === 'aiHarmRoll') { acc[e.src === 'beat' ? 'rollBeat' : 'rollDeal']++; if (e.ok) acc[e.src === 'beat' ? 'okBeat' : 'okDeal']++; }
          });
          const r = __RUN(chart, seed, { loadout: ['OVERDRIVE', 'FOG', 'ABSORB'], lvl, every: 1e9 });
          acc.nh += r.final.rival.harmonies; acc.nScore += r.final.rival.score; acc.pScore += r.final.score;
          if (r.final.score > r.final.rival.score) acc.win++;
        }
        window.__onMatch = null; BA.CONFIG.novaHarmBeat = true;
        return acc;
      }, [chart, lvl, on, SEEDS]);
    }
    rows.push({ chart, lvl, ...cell });
    process.stderr.write('.');
  }
  const f = (x) => (x / SEEDS).toFixed(2);
  console.log(`\nnova-harm-probe: bot＝match-golden 確定性 bot（無施法），每格 ${SEEDS} 個種子；數字為每場平均（off → on）`);
  console.log('| 曲 | NOVA | 共鳴擲骰 落牌/每拍 | NOVA 共鳴成功 | NOVA 分數 | bot 分數 | bot 勝場 |');
  console.log('| --- | --- | --- | --- | --- | --- | --- |');
  for (const r of rows) console.log(`| ${r.chart} | ${r.lvl} | ${f(r.off.rollDeal)}/${f(r.off.rollBeat)} → ${f(r.on.rollDeal)}/${f(r.on.rollBeat)} | ${f(r.off.nh)} → ${f(r.on.nh)} | ${f(r.off.nScore)} → ${f(r.on.nScore)} | ${f(r.off.pScore)} → ${f(r.on.pScore)} | ${r.off.win} → ${r.on.win} / ${SEEDS} |`);
  if (g.errors.length) { console.error(g.errors.join('\n')); process.exitCode = 1; }
} finally { await g.close(); }
