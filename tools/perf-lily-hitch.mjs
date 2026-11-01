// W19b：真實百合事件中的卡頓幀（DPR 2）。用法：BA_GPU=1 node tools/perf-lily-hitch.mjs [秒數=40]
// Q：網址參數（預設 ?scene=serene&sceneKind=lily；靜默用 ?scene=serene&sceneKind=hush）。120Hz 實機更新率：BA_HEADED=1 TH=12（會開視窗）；UNCAP=1 解除幀率上限（只看分布，長任務多半是顯示卡塞車，不是程式）。
// 每一個 > ${TH} ms 的幀印出：時間、百合第幾拍、那一幀前後發生的 resize／長任務。
import { launchGame, GAME_URL, T } from '../tests/browser/helpers.mjs';

const secs = +(process.argv[2] || 40), TH = +(process.env.TH || 20); // TH：卡頓門檻 ms（120Hz 用 BA_HEADED=1 TH=12）
const g = await launchGame({ width: 1512, height: 758 }, { url: GAME_URL + (process.env.Q || '?scene=serene&sceneKind=lily'), contextOptions: { deviceScaleFactor: 2 }, scenes: true, ...(process.env.UNCAP ? { chromiumArgs: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] } : {}) });
const p = g.page;
try {
  await p.waitForFunction(() => typeof startMatch === 'function', null, { timeout: T(30000) });
  await p.evaluate(() => { setTheme('white'); profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE']; });
  await p.waitForFunction(() => bgWhite && bgWhite.isReady(), null, { timeout: T(60000), polling: 300 });
  await p.waitForTimeout(T(3000));
  const r = await p.evaluate((secs) => new Promise((res) => {
    const log = [], mark = (k) => log.push([performance.now(), k]);
    const oR = window.resize; window.resize = function () { mark('resize'); return oR.apply(this, arguments); };
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) log.push([e.startTime, `長任務 ${Math.round(e.duration)}ms`]); }).observe({ type: 'longtask' }); } catch (e) { /* 略 */ }
    const ro = new ResizeObserver(() => mark('viewport 改尺寸')); ro.observe($('#viewport'));
    for (const id of ['.energy']) { const el = document.querySelector(id); if (el) { new ResizeObserver(() => mark('能量條改尺寸')).observe(el); break; } }
    window.__slapper = setInterval(() => { for (const t of tracks) { const c = SD(t).tops[t.id]; if (TW(t).active && c && !c.slapped && match.cardIsTarget(c, SD(t).prevs[t.id])) slap(t); } }, 150);
    startMatch('full');
    match.on((e) => { if (/^scene|energyCap|hush/.test(e.type)) mark(e.type + (e.kind ? ':' + e.kind : '')); });
    const fr = []; let last = 0; const t0 = performance.now();
    const f = (t) => {
      if (last) { const lb = sereneLily ? (sceneStepNow() - sereneLily.start) / 4 : null; fr.push([t, t - last, lb, !!(match.hushAt && match.hushAt(curStep())), !!document.querySelector('#hushVeil.pre')]); }
      last = t;
      if (t - t0 < secs * 1000) requestAnimationFrame(f); else res({ fr, log });
    };
    requestAnimationFrame(f);
  }), secs);
  const pct = (a) => { if (!a.length) return "（沒有）"; const d = a.map(([, x]) => x).sort((x, y) => x - y); const q = (k) => d[Math.min(d.length - 1, Math.floor(d.length * k))].toFixed(1); return `n=${d.length} 中位 ${q(0.5)} p95 ${q(0.95)} p99 ${q(0.99)} 最大 ${d[d.length - 1].toFixed(1)} ms`; };
  console.log('靜默預告', pct(r.fr.filter((f) => f[4])), '｜靜默中', r.fr.some((f) => f[3]) ? pct(r.fr.filter((f) => f[3])) : '（沒有）', '｜其他', pct(r.fr.filter((f) => !f[3] && !f[4] && f[2] == null)));
  const ph = (lo, hi) => r.fr.filter(([, , lb]) => lb != null && lb >= lo && lb < hi);
  console.log('百合以外', pct(r.fr.filter(([, , lb]) => lb == null)));
  console.log('長出 0-4 拍', pct(ph(-9, 4)));
  console.log('展示 4-8 拍', pct(ph(4, 8)));
  console.log('飛向 8-10.5 拍', pct(ph(8, 99)));
  const bad = r.fr.filter(([, d]) => d > TH);
  const dur = r.fr.map(([, d]) => d).sort((a, b) => a - b);
  const lilyFr = r.fr.filter(([, , lb]) => lb != null);
  console.log(`幀 ${r.fr.length}、中位 ${dur[dur.length >> 1].toFixed(1)} ms、> ${TH} ms ${bad.length}；百合期間幀 ${lilyFr.length}、其中 > ${TH} ms ${lilyFr.filter(([, d]) => d > TH).length}`);
  const t0 = r.fr[0][0];
  for (const [t, d, lb, inH, pre] of bad) {
    const near = r.log.filter(([lt]) => lt > t - d - 30 && lt <= t + 2).map(([lt, k]) => `${k}@${Math.round(lt - t0)}`);
    console.log(`  ${Math.round(t - t0)}ms  ${d.toFixed(1)}ms  百合拍 ${lb == null ? '-' : lb.toFixed(2)}${inH ? ' 靜默中' : pre ? ' 預告' : ''}  ${near.join('，')}`);
  }
  const ev = r.log.filter(([, k]) => /scene|改尺寸|resize/.test(k)).map(([lt, k]) => `${k}@${Math.round(lt - t0)}`);
  console.log('事件：', ev.join('，'));
  if (g.errors.length) console.log('頁面錯誤', g.errors);
} finally { await g.close(); }
