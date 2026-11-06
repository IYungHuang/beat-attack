// W28b 地球心臟：躁動主題用修補過的肉心，其他主題維持機械聖心；換主題後下一幀就換模型，放電與失誤不出錯。純畫面。
// 用法：node tests/browser/heart-earth.mjs（BA_OUT_DIR 指定截圖資料夾）
import assert from 'node:assert/strict';
import path from 'node:path';
import { launchGame, DESKTOP, OUT_DIR } from './helpers.mjs';

const SLOW = +(process.env.BA_SLOW || 1);
const g = await launchGame(DESKTOP);
const p = g.page;
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
const modelIs = (name) => p.waitForFunction((n) => BA.propModels && BA.propModels[n] && hearts[0] && hearts[0].model() === BA.propModels[n], name, { timeout: 15000 * SLOW });
// 截共鳴鍵範圍：兩個模型畫出來要不一樣
const paints = async (name) => {
  const clip = await p.evaluate(() => { const r = $('#heartCv').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
  await p.waitForTimeout(300 * SLOW);
  return p.screenshot({ path: path.join(OUT_DIR, `heart-${name}.png`), clip });
};
try {
  await p.evaluate(() => { switchTheme('dystopia'); profile.loadout = ['CHARGE', 'OVERDRIVE', 'FOG']; profile.pveSplit = false; startMatch('full'); });
  await modelIs('HEART_EARTH');
  const earthShot = await paints('earth');
  assert.ok(await p.evaluate(() => $('#dock').classList.contains('heart-on')), 'heart replaces the 2D key art');

  const earth = await p.evaluate(() => { const M = BA.propModels.HEART_EARTH; return { emit: !!M.emit, nrm: !!M.nrmTex, tris: M.tris, yaw0: M.yaw0, tilt: M.tilt }; });
  assert.deepEqual(earth, { emit: true, nrm: true, tris: 14000, yaw0: -0.332, tilt: -0.122 }, 'earth model carries its own textures and framing');

  // 放電與失誤
  await p.evaluate(() => { const t = audio.ctx.currentTime - songStart; hearts[0].fire(t); });
  await p.waitForTimeout(200 * SLOW);
  await p.evaluate(() => { const t = audio.ctx.currentTime - songStart; hearts[0].fail(t); });
  await p.waitForTimeout(200 * SLOW);

  // 換主題：同一個畫布換模型，機械聖心載入後才切換
  await p.evaluate(() => switchTheme('neon'));
  await modelIs('HEART');
  assert.ok(!earthShot.equals(await paints('neon')), 'the two hearts draw differently');
  await p.evaluate(() => switchTheme('white'));
  await modelIs('HEART');
  await p.evaluate(() => switchTheme('dystopia'));
  await modelIs('HEART_EARTH');

  // 2D 備援：躁動用地球版，其他主題用聖心
  const fallback = (theme) => p.evaluate((th) => { switchTheme(th); $('#dock').classList.remove('heart-on'); const b = getComputedStyle($('#btnHarmony')).backgroundImage; $('#dock').classList.add('heart-on'); return b; }, theme);
  assert.match(await fallback('dystopia'), /heart-earth\.webp/, 'dystopia fallback art');
  assert.match(await fallback('neon'), /art\/heart\.webp/, 'neon fallback art');

  assert.deepEqual(errors, [], 'no page errors');
  console.log('heart-earth OK');
} finally { await g.browser.close(); }
