// 量測 dystopia 背景 glitch 的主執行緒成本：long task（>50ms）、最大 frame gap、排程補牌（instant renderDeal）次數。
// 用法：node tools/glitch-perf.mjs [game|menu] [秒數=32] [repoRoot=本 repo]   環境變數 DPR=2 模擬 Retina
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const mode = process.argv[2] || 'game', secs = +(process.argv[3] || 32);
const root = path.resolve(process.argv[4] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const { launchGame, DESKTOP } = await import(pathToFileURL(path.join(root, 'tests/browser/helpers.mjs')).href);
const dpr = +(process.env.DPR || 2);
const vw = process.env.VW ? { width: +process.env.VW, height: Math.round(+process.env.VW * 0.625) } : DESKTOP;
const g = await launchGame(vw, { contextOptions: { deviceScaleFactor: dpr } });
const { page } = g;
try {
  await page.evaluate(() => { localStorage.clear(); }); await page.reload();
  await page.evaluate(() => setTheme('dystopia'));
  await page.waitForTimeout(1500);
  const out = await page.evaluate(async ({ mode, secs }) => {
    if (mode === 'game') {
      profile.loadout = ['FOG']; startMatch('echo');
      while (!(audio.ctx && state.running && audio.ctx.currentTime > songStart + 1.0)) await new Promise((r) => setTimeout(r, 10));
    }
    const lt = []; const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) lt.push({ t: e.startTime, d: e.duration }); });
    po.observe({ type: 'longtask', buffered: false });
    let catchup = 0, deals = 0; const old = typeof renderDeal === 'function' ? renderDeal : null;
    if (old) renderDeal = function (t, o) { deals++; if (o && o.instant) catchup++; return old(t, o); };
    const gaps = []; const glitchFrames = []; const gG = [], gN = []; let wasG = false; let last = performance.now(), maxGap = 0, frames = 0, gFrames = 0;
    const t0 = performance.now(), end = t0 + secs * 1000;
    await new Promise((res) => { const f = (now) => { const gp = now - last; last = now; frames++; if (gp > maxGap) maxGap = gp; gaps.push(gp);
      (wasG ? gG : gN).push(gp); const s = bg3d._glitch.state(); wasG = s.intensity > 0.001; if (wasG) { gFrames++; glitchFrames.push(now); }
      if (now < end && (mode !== 'game' || state.running)) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    po.disconnect(); if (old) renderDeal = old;
    const el = performance.now() - t0;
    // 把 long task 歸因到 glitch：開始時間落在 glitch 幀 ±60ms 內
    const near = (t) => glitchFrames.some((x) => Math.abs(x - t) < 120);
    const avg = (a) => a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : null;
    gaps.sort((a, b) => a - b);
    return { elapsedS: +(el / 1000).toFixed(1), frames, fps: +(frames / el * 1000).toFixed(1), p50: +gaps[gaps.length >> 1].toFixed(1), p95: +gaps[Math.floor(gaps.length * 0.95)].toFixed(1), maxGap: +maxGap.toFixed(1),
      glitchFrames: gFrames, longTasks: lt.length, longMax: +Math.max(0, ...lt.map((x) => x.d)).toFixed(0), longGlitch: lt.filter((x) => near(x.t)).length, longGlitchMax: +Math.max(0, ...lt.filter((x) => near(x.t)).map((x) => x.d)).toFixed(0), deals, catchup, gapGlitchAvg: avg(gG), gapNormAvg: avg(gN), gapGlitchMax: +Math.max(0, ...gG).toFixed(1) };
  }, { mode, secs });
  console.log(JSON.stringify({ root: path.basename(root), mode, dpr, ...out }));
} finally { await g.close(); }
