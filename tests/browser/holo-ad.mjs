// 霓虹主題巨型全息廣告（src/holoAd.js）：只在 neon＋主選單啟用、姿態輪播與粒子轉場、轉頭、低畫質簡化、對局暫停、行動裝置停用
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launchGame, DESKTOP, MOBILE } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page, errors } = g;
try {
  await page.evaluate(() => localStorage.clear()); await page.reload();
  assert.ok(await page.evaluate(() => !!(bg3d && bg3d._holo)), 'hologram created on desktop');
  // 預設 dystopia：不載入、不顯示
  await page.waitForTimeout(500);
  let s = await page.evaluate(() => bg3d._holo.stats());
  assert.equal(s.visible, false, 'hidden outside neon theme');
  await page.evaluate(() => setTheme('neon'));
  await page.waitForFunction(() => bg3d._holo.isReady(), null, { timeout: 30000 });
  await page.waitForTimeout(300);
  s = await page.evaluate(() => bg3d._holo.stats());
  assert.equal(s.visible, true, 'visible in neon home');
  assert.ok(s.segs > 8000, 'high tier draws full line set: ' + s.segs);
  assert.equal(await page.evaluate(() => Object.keys(BA.whiteLines).sort().join()), 'a,b,c', 'reuses the three white-theme line sets');
  // 姿態輪播：HOLD → OUT（拆解、粒子出現）→ IN（換姿態）
  await page.evaluate(() => bg3d._holo.force({ phase: 'hold', t: 999 }));
  await page.waitForTimeout(1500);
  s = await page.evaluate(() => bg3d._holo.stats());
  assert.equal(s.phase, 'out', 'hold ends with disassembly');
  assert.ok(s.dis > 0.05 && s.pts, 'particles scatter during transition: ' + JSON.stringify(s));
  const poseBefore = s.pose;
  await page.evaluate(() => bg3d._holo.force({ t: 999 }));
  await page.waitForTimeout(300);
  s = await page.evaluate(() => bg3d._holo.stats());
  assert.equal(s.phase, 'in'); assert.notEqual(s.pose, poseBefore, 'next pose assembles');
  // 轉頭
  await page.evaluate(() => bg3d._holo.force({ phase: 'hold', t: 0, nextHead: 0 }));
  await page.waitForTimeout(2000);
  s = await page.evaluate(() => bg3d._holo.stats());
  assert.ok(Math.abs(s.yaw) > 0.05, 'head turns toward camera: ' + s.yaw);
  // 低畫質：線條減半、無粒子
  await page.evaluate(() => setGraphicsQuality('low'));
  await page.waitForTimeout(300);
  const low = await page.evaluate(() => bg3d._holo.stats());
  assert.ok(low.low && low.segs < s.segs * 0.65, 'low tier halves lines: ' + low.segs);
  await page.evaluate(() => bg3d._holo.force({ phase: 'out', t: 1 }));
  await page.waitForTimeout(200);
  assert.equal((await page.evaluate(() => bg3d._holo.stats())).pts, false, 'no particle pass on low');
  await page.evaluate(() => setGraphicsQuality('high'));
  // 對局：隱藏且序列不推進
  await page.evaluate(() => document.body.classList.add('in-game'));
  await page.waitForTimeout(200);
  const a = await page.evaluate(() => bg3d._holo.stats());
  await page.waitForTimeout(600);
  const b = await page.evaluate(() => bg3d._holo.stats());
  assert.equal(b.visible, false, 'hidden in game');
  assert.equal(a.t, b.t, 'sequence paused in game');
  await page.evaluate(() => document.body.classList.remove('in-game'));
  await page.waitForTimeout(200);
  assert.equal((await page.evaluate(() => bg3d._holo.stats())).visible, true, 'back on home');
  // 切回 dystopia → 隱藏
  await page.evaluate(() => setTheme('dystopia'));
  await page.waitForTimeout(200);
  assert.equal((await page.evaluate(() => bg3d._holo.stats())).visible, false, 'hidden after leaving neon');
  // 畫面不得出現受版權保護的名稱
  const src = fs.readFileSync(new URL('../../src/holoAd.js', import.meta.url), 'utf8');
  assert.ok(!/\bJOI\b/i.test(src), 'no JOI text');
  assert.deepEqual(errors, [], 'no page errors');
} finally { await g.close(); }

// 行動裝置：不建立
const m = await launchGame(MOBILE);
try {
  assert.equal(await m.page.evaluate(() => bg3d ? bg3d._holo : 'none'), null, 'disabled on mobile');
  assert.deepEqual(m.errors, []);
} finally { await m.close(); }
console.log('holo-ad: ok');
