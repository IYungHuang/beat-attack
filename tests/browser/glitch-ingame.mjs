// 反烏托邦 glitch 後處理：對局中恢復（PM 要求），但不得再造成長任務。
// 檢查：預配置（主題切換即配置、觸發時不再配置）、預熱、對局中真的有畫出故障、每次觸發的主執行緒成本有上限、減少動態仍關閉。
// 用法：node tests/browser/glitch-ingame.mjs
import assert from 'node:assert/strict';
import { launchGame, SLOW } from './helpers.mjs';

const g = await launchGame({ width: 640, height: 400 });
const { page, errors } = g;
try {
  await page.evaluate(() => { localStorage.clear(); }); await page.reload();
  await page.evaluate(() => setTheme('dystopia'));
  await page.waitForTimeout(600);
  let s = await page.evaluate(() => bg3d._glitch.state());
  assert.ok(s.on && s.tex && s.tex[0] > 0 && s.warm, 'texture pre-allocated and warmed on theme switch: ' + JSON.stringify(s));

  const out = await page.evaluate(async () => {
    profile.loadout = ['FOG']; startMatch('echo');
    while (!(audio.ctx && state.running && audio.ctx.currentTime > songStart + 1.0)) await new Promise((r) => setTimeout(r, 10));
    const inGame = document.body.classList.contains('in-game');
    const raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await raf(); const allocs0 = bg3d._glitch.stats().allocs;
    // 同一幀強制無／有故障各讀回一次：對局中畫面必須真的被故障 pass 改變
    bg3d._glitch.force(0); await raf(); const a = bg3d.snapshot(); bg3d._glitch.force(1); await raf(); const b = bg3d.snapshot();
    let diff = 0; for (let i = 0; i < a.px.length; i += 4) if (Math.abs(a.px[i] - b.px[i]) + Math.abs(a.px[i + 1] - b.px[i + 1]) + Math.abs(a.px[i + 2] - b.px[i + 2]) > 30) diff++;
    bg3d._glitch.force(-1);
    // 觸發 3 次（各 450ms），量長任務與 frame gap
    const lt = []; const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) lt.push(e.duration); }); po.observe({ type: 'longtask' });
    const gG = [], gN = []; let last = performance.now(), on = false, seen = 0;
    const end = performance.now() + 4500;
    let k = 0; const trig = setInterval(() => { if (k++ < 3) bg3d._glitch.trigger(450); }, 1400);
    await new Promise((res) => { const f = (t) => { (on ? gG : gN).push(t - last); last = t; on = bg3d._glitch.state().intensity > 0.001; if (on) seen++; if (t < end) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    clearInterval(trig); po.disconnect();
    const avg = (x) => x.reduce((p, q) => p + q, 0) / Math.max(1, x.length);
    return { inGame, allocs0, diff: diff / (a.px.length / 4), seen, gAvg: avg(gG), nAvg: avg(gN), gMax: Math.max(0, ...gG), lt, stats: bg3d._glitch.stats() };
  });
  console.log(JSON.stringify({ ...out, lt: out.lt.map(Math.round) }));
  assert.ok(out.inGame, 'in a match');
  assert.ok(out.diff > 0.05, 'glitch visibly applied during the match (changed pixels ' + (out.diff * 100).toFixed(1) + '%)');
  assert.ok(out.seen >= 3, 'glitch frames rendered in game: ' + out.seen);
  assert.equal(out.stats.allocs, out.allocs0, 'no per-trigger texture allocation');
  assert.ok(out.stats.calls >= 3 && out.stats.maxMs < 25, 'bounded main-thread cost per glitch frame: ' + out.stats.maxMs.toFixed(2) + 'ms');
  // 慢機（SwiftShader）上整體偏慢，只要求故障幀不比一般幀多出 40ms 以上、且沒有 >150ms 的長任務
  assert.ok(out.gAvg < out.nAvg + 40, `glitch frames not much slower: ${out.gAvg.toFixed(1)} vs ${out.nAvg.toFixed(1)}ms`);
  const LT_MAX = 150 * Math.min(SLOW, 2); // 慢環境（BA_SLOW>1）放寬到 2 倍：軟體繪圖下正常長任務就會落在 100～155 ms，150 太貼邊；仍能抓到真正的卡頓
  assert.ok(out.lt.every((d) => d < LT_MAX), `no huge long task (>${LT_MAX} ms): ` + JSON.stringify(out.lt));
  // 減少動態：照舊不跑故障
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(200);
  s = await page.evaluate(() => bg3d._glitch.state());
  assert.equal(s.on, false, 'reduced motion: glitch off');
  assert.deepEqual(errors.filter((e) => !/GL Driver|WebGL|GPU stall/.test(e)), [], 'no page errors');
  console.log('glitch-ingame: ok');
} finally { await g.close(); }
