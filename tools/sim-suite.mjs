#!/usr/bin/env node
// W10e：用參考玩家（sim-nova --ref）跑全部曲目，印出逐曲勝率與各難度的中位數。NOVA 校正一律看這張表（docs/construction/w10e-guidance.md §3）。
//   node tools/sim-suite.mjs                         # 全部曲目（charts/manifest.js，排除 practice），每曲 2000 場
//   node tools/sim-suite.mjs --runs 500              # 其餘參數原樣傳給 sim-nova（例如 --set hard.skill=0.43）
//   node tools/sim-suite.mjs --charts full,shells    # 只跑指定曲目
//   node tools/sim-suite.mjs --jobs 4                # 同時跑幾個 sim（預設 8）
import { execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const BA = require(path.join(root, 'src/config.js'));
require(path.join(root, 'charts/manifest.js'));

// 目標：參考玩家、全部曲目的中位數（製作人 2026-10-24 同意）；容許 ±TOL。
const TARGET = { easy: 80, normal: 50, hard: 25, hell: 10 }, TOL = 5;
const LEVELS = Object.keys(TARGET);

const args = process.argv.slice(2);
const take = (k, d) => { const i = args.indexOf(k); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const JOBS = Number(take('--jobs', 8));
const ids = (take('--charts', null) || BA.manifest.map((f) => f.replace(/\.js$/, '')).filter((id) => id !== 'practice').join(',')).split(',');
const pass = args;

const run = (id) => new Promise((res) => execFile('node', [path.join(root, 'tools/sim-nova.mjs'), id, '--mirror', '--ref', ...pass], { cwd: root, maxBuffer: 1 << 24 }, (e, o) => {
  if (e) return res({ id, err: String(e).split('\n')[0] });
  // 勝率表的第一個玩家列（--ref 只有一個玩家）
  const row = o.split('\n').find((x) => /^\| \d/.test(x) && !/\| (easy|normal|hard|hell) \|/.test(x));
  res({ id, win: row.split('|').slice(2, 6).map((c) => parseFloat(c)) });
}));

const out = []; let next = 0;
await Promise.all(Array.from({ length: JOBS }, async () => { while (next < ids.length) { const k = next++; out[k] = await run(ids[k]); } }));

const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
console.log(`參考玩家 × ${ids.length} 首（勝率 %，${LEVELS.join('／')}）${pass.length ? '　參數：' + pass.join(' ') : ''}`);
console.log(`| 曲目 | ${LEVELS.join(' | ')} |`);
console.log(`| --- | ${LEVELS.map(() => '---').join(' | ')} |`);
for (const r of out) console.log(`| ${r.id} | ${r.err ? r.err : r.win.map((x) => x.toFixed(1)).join(' | ')} |`);
const ok = out.filter((r) => !r.err);
const med = LEVELS.map((_, i) => median(ok.map((r) => r.win[i])));
console.log(`| **中位數** | ${med.map((x) => x.toFixed(1)).join(' | ')} |`);
console.log(`| 目標（±${TOL}） | ${LEVELS.map((l) => TARGET[l]).join(' | ')} |`);
const miss = LEVELS.filter((l, i) => Math.abs(med[i] - TARGET[l]) > TOL);
console.log(miss.length ? `超出目標：${miss.join('、')}` : '四個難度都在目標範圍內');
