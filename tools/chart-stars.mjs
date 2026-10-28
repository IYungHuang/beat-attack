#!/usr/bin/env node
// W15（Q-T3／Q-T4）：曲目星級計算（D14 密度帶）＋鐘形分佈提示。
//   node tools/chart-stars.mjs            # 全部曲目（charts/manifest.js，排除 practice）：dN、計算星級、手寫星級、離帶界多近
//   node tools/chart-stars.mjs --json     # 改印 JSON
// 星級只看 dN＝普通級稀疏後的落牌數 ÷ 曲長（秒）；帶界在 BA.CONFIG.starBands。手寫 meta.difficulty 與計算不同時，
// 要嘛改星級，要嘛在 meta.difficultyOverride 寫理由（tests/stars.test.mjs 守門）。分佈目標 10/20/35/25/10% 只當提示。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/config.js');
require('../src/chart.js'); require('../src/stars.js');
require('../charts/manifest.js');

const ids = BA.manifest.map((f) => f.replace(/\.js$/, '')).filter((id) => id !== 'practice');
for (const id of ids) require(`../charts/${id}.js`);
const rows = ids.map((id) => BA.chartStars(BA.charts[id])).sort((a, b) => a.dN - b.dN);
const counts = [0, 0, 0, 0, 0];
for (const r of rows) counts[(r.override ? r.hand : r.star) - 1]++;
const hint = BA.nextStarHint(counts);

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ bands: BA.CONFIG.starBands, target: BA.starTarget, rows, counts, next: hint }, null, 1));
} else {
  console.log(`星級密度帶（dN 下限 ★2..★5）：${BA.CONFIG.starBands.join(' / ')}`);
  console.log('| 曲目 | dN | 計算 ★ | 手寫 ★ | 離帶界 | 狀態 |');
  console.log('| --- | --- | --- | --- | --- | --- |');
  for (const r of rows) {
    const st = r.hand === r.star ? (r.margin < 0.03 ? '吻合（接近帶界）' : '吻合') : r.override ? `覆寫：${r.override}` : '**不符**';
    console.log(`| ${r.id} | ${r.dN.toFixed(3)} | ${r.star} | ${r.hand} | ${r.margin.toFixed(3)} | ${st} |`);
  }
  const n = rows.length;
  console.log('');
  console.log(`分佈（★1..★5）：${counts.join(' / ')}（${counts.map((c) => Math.round(100 * c / n) + '%').join(' / ')}）；目標 ${BA.starTarget.map((t) => t * 100 + '%').join(' / ')}`);
  console.log(`下一首建議：★${hint.star}（加入後與目標差最多的一級，缺 ${hint.deficit.toFixed(2)} 首）——只是提示，不擋合併`);
}
process.exit(rows.some((r) => !r.ok) ? 1 : 0);
