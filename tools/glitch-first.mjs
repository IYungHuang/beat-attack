import path from 'node:path'; import { pathToFileURL } from 'node:url';
const root = process.argv[2]; const { launchGame, DESKTOP } = await import(pathToFileURL(path.join(root, 'tests/browser/helpers.mjs')).href);
const g = await launchGame(DESKTOP, { contextOptions: { deviceScaleFactor: +(process.env.DPR||1) } }); const { page } = g;
await page.evaluate(() => { localStorage.clear(); }); await page.reload();
await page.evaluate(() => setTheme('dystopia')); await page.waitForTimeout(1500);
const r = await page.evaluate(async () => {
  const fr = (n) => new Promise((res) => { const gs = []; let l = performance.now(), k = 0; const f = (t) => { gs.push(t - l); l = t; if (++k < n) requestAnimationFrame(f); else res(gs); }; requestAnimationFrame(f); });
  const base = await fr(10); bg3d._glitch.force(1); const first = await fr(3); bg3d._glitch.force(-1); await fr(10); bg3d._glitch.force(1); const second = await fr(3); bg3d._glitch.force(-1);
  const m = (a) => +(a.reduce((x, y) => x + y) / a.length).toFixed(1);
  return { base: m(base.slice(2)), first: first.map((x) => +x.toFixed(1)), second: second.map((x) => +x.toFixed(1)), stats: bg3d._glitch.stats ? bg3d._glitch.stats() : null };
});
console.log(path.basename(root), JSON.stringify(r)); await g.close();
