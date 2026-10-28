#!/usr/bin/env node
// W15（Q-T5）：產生 src/songHints.js——每首曲子的參考玩家（sim-suite --ref）easy／normal 實測勝率，與「新手推薦」曲單。
// 新手推薦依實測勝率，不依星級：取 easy、normal 勝率平均最高的 NEWBIE_N 首（同分依曲單順序）。
//   node tools/song-hints.mjs                 # 2000 場、預設種子，覆寫 src/songHints.js
//   node tools/song-hints.mjs --runs 500 --check   # 只印結果、不寫檔
// 何時重跑：改譜面、改 NOVA 參數、改參考玩家之後（W15c 校正後要重跑並提交）。數字是模擬估計【推測】。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const BA = require(path.join(root, 'src/config.js'));
require(path.join(root, 'src/songHints.js'));

const args = process.argv.slice(2);
const argVal = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const RUNS = Number(argVal('--runs', 2000)), SEED = Number(argVal('--seed', 20261018));
const j = JSON.parse(execFileSync('node', [path.join(root, 'tools/sim-suite.mjs'), '--json', '--runs', String(RUNS), '--seed', String(SEED)], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 24 }));
if (j.songs.some((s) => s.err)) { console.error(j.songs.filter((s) => s.err)); process.exit(1); }
const ref = Object.fromEntries(j.songs.map((s) => [s.id, { easy: s.win.ref.easy, normal: s.win.ref.normal }]));
const hints = { generated: 'tools/song-hints.mjs', runs: RUNS, seed: SEED, player: 'ref', n: BA.SONG_NEWBIE_N, ref };
hints.newbie = BA.pickNewbieSongs(ref, j.songs.map((s) => s.id));
const block = '// <generated>\n  BA.songHints = ' + JSON.stringify(hints, null, 2).replace(/\n/g, '\n  ') + ';\n  ';
console.log(JSON.stringify({ newbie: hints.newbie, ref }, null, 1));
if (!args.includes('--check')) {
  const p = path.join(root, 'src/songHints.js'), cur = fs.readFileSync(p, 'utf8');
  const a = cur.indexOf('// <generated>'), b = cur.indexOf('// </generated>');
  if (a < 0 || b < a) { console.error('src/songHints.js 找不到 <generated> 區塊'); process.exit(1); }
  fs.writeFileSync(p, cur.slice(0, a) + block + cur.slice(b));
  console.log('wrote src/songHints.js');
}
