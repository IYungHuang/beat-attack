#!/usr/bin/env node
// W10e：用參考玩家（sim-nova --ref）跑全部曲目，印出逐曲勝率與各難度的中位數。NOVA 校正一律看這張表（docs/construction/w10e-guidance.md §3）。
//   node tools/sim-suite.mjs                         # 全部曲目（charts/manifest.js，排除 practice），每曲 2000 場
//   node tools/sim-suite.mjs --runs 500              # 其餘參數原樣傳給 sim-nova（例如 --set hard.skill=0.43）
//   node tools/sim-suite.mjs --charts full,shells    # 只跑指定曲目
//   node tools/sim-suite.mjs --jobs 4                # 同時跑幾個 sim（預設 8）
//   node tools/sim-suite.mjs --profile all           # W15（Q-T11）：改跑新手三層玩家 casual／regular／pro（不加 --ref），每層一張逐曲表（只供報告，不是校正閘門）
//   node tools/sim-suite.mjs --json                  # 改印 JSON（{mode, players, songs:[{id, win:{玩家:{easy,…}}}]}；tools/song-hints.mjs 用）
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
const flag = (k) => { const i = args.indexOf(k); if (i < 0) return false; args.splice(i, 1); return true; };
const JOBS = Number(take('--jobs', 8));
const PROFILE = take('--profile', null);
const JSON_OUT = flag('--json');
const ids = (take('--charts', null) || BA.manifest.map((f) => f.replace(/\.js$/, '')).filter((id) => id !== 'practice').join(',')).split(',');
const pass = args;
const mode = PROFILE ? ['--profile', PROFILE] : ['--ref'];

// 勝率表的玩家列（排除後面分數表那種帶難度欄的列）。--ref 只有一列，鍵＝'ref'；--profile 依名稱。
const parse = (o) => {
  const win = {};
  for (const x of o.split('\n')) {
    if (!/^\| (\d|casual |regular |pro )/.test(x) || /\| (easy|normal|hard|hell) \|/.test(x)) continue;
    const name = PROFILE ? x.slice(2).split(' ')[0] : 'ref';
    if (win[name]) continue;
    const c = x.split('|').slice(2, 6).map((v) => parseFloat(v));
    win[name] = Object.fromEntries(LEVELS.map((l, i) => [l, c[i]]));
  }
  return win;
};
const run = (id) => new Promise((res) => execFile('node', [path.join(root, 'tools/sim-nova.mjs'), id, '--mirror', ...mode, ...pass], { cwd: root, maxBuffer: 1 << 24 }, (e, o) => {
  if (e) return res({ id, err: String(e).split('\n')[0] });
  res({ id, win: parse(o) });
}));

const out = []; let next = 0;
await Promise.all(Array.from({ length: JOBS }, async () => { while (next < ids.length) { const k = next++; out[k] = await run(ids[k]); } }));

const ok = out.filter((r) => !r.err);
const players = ok.length ? Object.keys(ok[0].win) : [];
if (JSON_OUT) {
  console.log(JSON.stringify({ mode: PROFILE ? 'profile' : 'ref', args: pass, players, songs: out }, null, 1));
  process.exit(out.some((r) => r.err) ? 1 : 0);
}
const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const f1 = (x) => x.toFixed(1);
for (const pl of players) {
  console.log(`${PROFILE ? pl + '（W15 三層玩家，【推測】）' : '參考玩家'} × ${ids.length} 首（勝率 %，${LEVELS.join('／')}）${pass.length ? '　參數：' + pass.join(' ') : ''}`);
  console.log(`| 曲目 | ${LEVELS.join(' | ')} |`);
  console.log(`| --- | ${LEVELS.map(() => '---').join(' | ')} |`);
  for (const r of out) console.log(`| ${r.id} | ${r.err ? r.err : LEVELS.map((l) => f1(r.win[pl][l])).join(' | ')} |`);
  const col = (l) => ok.map((r) => r.win[pl][l]);
  console.log(`| **中位數** | ${LEVELS.map((l) => f1(median(col(l)))).join(' | ')} |`);
  console.log(`| 最低 | ${LEVELS.map((l) => f1(Math.min(...col(l)))).join(' | ')} |`);
  console.log(`| 最高 | ${LEVELS.map((l) => f1(Math.max(...col(l)))).join(' | ')} |`);
  if (!PROFILE) {
    console.log(`| 目標（±${TOL}） | ${LEVELS.map((l) => TARGET[l]).join(' | ')} |`);
    const miss = LEVELS.filter((l) => Math.abs(median(col(l)) - TARGET[l]) > TOL);
    console.log(miss.length ? `超出目標：${miss.join('、')}` : '四個難度都在目標範圍內');
  }
  console.log('');
}
if (out.some((r) => r.err)) process.exit(1);
