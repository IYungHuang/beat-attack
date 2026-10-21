// 干擾卡物理演出：擷圖（/workspace/rp-*.png，1280×800）、影片（/workspace/rp-hex.webm）與 fps 估計（headless＝軟體算繪，只當估計）。
//   node tools/hex-physics-capture.mjs [--out=/workspace]
import fs from 'node:fs';
import { launchGame, DESKTOP } from '../tests/browser/helpers.mjs';
const OUT = (process.argv.find((a) => a.startsWith('--out=')) || '--out=/workspace').slice(6);
const vdir = '/tmp/rp-video';
fs.rmSync(vdir, { recursive: true, force: true });
const g = await launchGame(DESKTOP, { contextOptions: { recordVideo: { dir: vdir, size: DESKTOP } } });
const p = g.page;
await p.waitForFunction(() => window.__hexPhys && __hexPhys.ready, null, { timeout: 30000 });
const fps = (ms) => p.evaluate((ms) => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(+(n * 1000 / (performance.now() - t0)).toFixed(1)); }; requestAnimationFrame(f); }), ms);
await p.evaluate(() => { profile.loadout = ['STEAL', 'LOCK', 'FOG']; startMatch('full'); });
await p.waitForTimeout(1200);
const shots = [
  ['steal', () => match.castOn(0, 'STEAL'), 380], ['steal-out', () => match.debug.castOut(undefined, 'STEAL'), 420],
  ['lock', () => match.castOn(0, 'LOCK'), 700], ['lock-out', () => match.debug.castOut(undefined, 'LOCK'), 700],
  ['fog', () => match.castOn(0, 'FOG'), 500], ['fog-wind', null, 1300],
  ['fake', () => match.castOn(0, 'FAKE'), 500], ['fake-collapse', null, 700],
  ['mirror', () => { match.debug.set(0, { mirror: true }); match.castOn(0, 'FAKE'); }, 330],
  ['absorb', () => { match.debug.set(0, { shield: true }); match.castOn(0, 'FOG'); }, 400],
];
for (const [name, fn, wait] of shots) {
  if (fn) await p.evaluate(fn);
  await p.waitForTimeout(wait);
  await p.screenshot({ path: `${OUT}/rp-${name}.png` });
}
await p.waitForTimeout(4500); // 等鎖鏈斷裂
await p.screenshot({ path: `${OUT}/rp-lock-shatter.png` });
for (const th of ['neon', 'white']) { // 主題配色
  await p.evaluate((t) => { setTheme(t); match.castOn(0, 'FAKE'); match.debug.castOut(undefined, 'STEAL'); match.castOn(0, 'FOG'); }, th);
  await p.waitForTimeout(450);
  await p.screenshot({ path: `${OUT}/rp-theme-${th}.png` });
  await p.waitForTimeout(1500);
}
await p.evaluate(() => setTheme('dystopia'));
await p.evaluate(() => __hexPhys.clear());
await p.waitForTimeout(800);
// fps：同一局、同一畫面，物理關 vs 每 300 ms 施放一次（輪替四張卡）
const idle = await fps(3000);
await p.evaluate(() => { window.__barrage = setInterval(() => { const ids = ['FOG', 'FAKE', 'LOCK', 'STEAL']; match.castOn(0, ids[(window.__bi = (window.__bi || 0) + 1) % 4]); }, 300); });
await p.waitForTimeout(1500);
const busy = await fps(3000);
const st = await p.evaluate(() => { clearInterval(window.__barrage); return JSON.parse(JSON.stringify(__hexPhys.stats)); });
const res = { idleFps: idle, barrageFps: busy, activeAtEnd: st.active, peak: st.peak, avgStepMs: +(st.stepMsTotal / st.steps).toFixed(3), loadMs: st.loadMs, initMs: st.initMs };
console.log(JSON.stringify(res));
fs.writeFileSync('/tmp/rp-fps.json', JSON.stringify(res));
const video = p.video();
await g.close();
fs.copyFileSync(await video.path(), `${OUT}/rp-hex.webm`);
console.log('wrote', `${OUT}/rp-hex.webm`);
