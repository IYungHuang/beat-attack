// W19：錄一段 Chrome trace（DPR 2、對局中），印出各執行緒工作耗時與 > 8 ms 的單一工作（含其中的 JS 函式）。
// 用法：BA_GPU=1 node tools/perf-trace.mjs [theme=dystopia] [秒數=10] [網址參數=?scene=off]
// UNCAP=1：解除幀率上限（看顯示卡塞車時誰在等）。成因調查用（docs/construction/w19-guidance.md）；不是測試，沒有門檻。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launchGame, GAME_URL } from '../tests/browser/helpers.mjs';

const [theme = 'dystopia', secs = '10', q = '?scene=off'] = process.argv.slice(2);
const out = path.join(os.tmpdir(), `ba-trace-${Date.now()}.json`);
const g = await launchGame({ width: 1512, height: 758 }, { url: GAME_URL + q, contextOptions: { deviceScaleFactor: 2 }, scenes: /scene=(neon|dystopia|serene)/.test(q), ...(process.env.UNCAP ? { chromiumArgs: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] } : {}) });
const p = g.page;
await p.waitForFunction(() => typeof startMatch === 'function', null, { timeout: 30000 });
await p.evaluate((t) => { setTheme(t); profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE']; }, theme);
if (theme === 'white') await p.waitForFunction(() => bgWhite && bgWhite.isReady(), null, { timeout: 60000, polling: 300 });
await p.waitForTimeout(800);
const browser = p.context().browser();
await p.evaluate((castAll) => { startMatch('full'); const N = match.sides[1]; if (castAll && N && N.ai) N.ai.castChance = 1; window.__slapper = setInterval(() => { for (const t of tracks) { const c = SD(t).tops[t.id]; if (TW(t).active && c && !c.slapped && match.cardIsTarget(c, SD(t).prevs[t.id])) slap(t); } }, 150); }, !!process.env.CAST);
if (process.env.DELAY) await p.waitForTimeout(+process.env.DELAY * 1000); // DELAY：開局後等幾秒才開始錄（只錄某一段，避免 trace 太大）
await browser.startTracing(p, { path: out, categories: process.env.UNCAP ? ['devtools.timeline', 'toplevel', 'v8.execute'] : ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.stack', 'toplevel', 'gpu', 'viz', 'cc', 'blink', 'v8'] });
await p.waitForTimeout(+secs * 1000);
await browser.stopTracing();
await g.close();

const d = JSON.parse(fs.readFileSync(out, 'utf8')), ev = d.traceEvents || d;
const names = new Map(); for (const e of ev) if (e.ph === 'M' && e.name === 'thread_name') names.set(e.pid + ':' + e.tid, e.args.name);
let t0 = Infinity; for (const e of ev) if (e.ts > 0 && e.ts < t0) t0 = e.ts;
const byTh = new Map(); for (const e of ev) if (e.ph === 'X' && e.dur != null) { const k = e.pid + ':' + e.tid; if (!byTh.has(k)) byTh.set(k, []); byTh.get(k).push(e); }
for (const [k, L] of byTh) {
  const th = names.get(k); if (!['CrRendererMain', 'CrGpuMain', 'Compositor', 'VizCompositorThread'].includes(th)) continue;
  const tot = L.filter((e) => e.name === 'ThreadControllerImpl::RunTask').reduce((a, e) => a + e.dur, 0) / 1000;
  const long = L.filter((e) => e.name === 'ThreadControllerImpl::RunTask' && e.dur > 8000).sort((a, b) => b.dur - a.dur);
  console.log(`== ${th}：忙碌 ${(tot / +secs / 10).toFixed(1)}%，> 8 ms 的工作 ${long.length} 個`);
  for (const t of long.slice(0, 10)) {
    const inner = L.filter((c) => c !== t && c.ts >= t.ts && c.ts + c.dur <= t.ts + t.dur);
    const fns = inner.filter((c) => c.name === 'FunctionCall').map((c) => { const a = (c.args && c.args.data) || {}; return `${a.functionName || '?'}@${(a.url || '').split('/').pop().split('?')[0]}:${a.lineNumber}(${(c.dur / 1000).toFixed(1)})`; });
    const top = Object.entries(inner.reduce((m, c) => { m[c.name] = (m[c.name] || 0) + c.dur / 1000; return m; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n, v]) => `${n.slice(0, 36)} ${v.toFixed(1)}`);
    console.log(`  @${((t.ts - t0) / 1e6).toFixed(2)}s ${(t.dur / 1000).toFixed(1)} ms | ${top.join(' | ')}${fns.length ? '\n      ' + fns.slice(0, 4).join('  ') : ''}`);
  }
}
fs.unlinkSync(out);
