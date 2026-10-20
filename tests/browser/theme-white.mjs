// 極白主題（white，原型）：切換、持久化、場景切換（城市暫停／粒子人形啟用）、對局簡化、切回
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page, errors } = g;
try {
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.click('#btnOpenSettings');
  await page.click('.stg-tab[data-tab="theme"]');
  await page.click('#mTheme [data-theme="white"]');
  assert.equal(await page.getAttribute('#mTheme [data-theme="white"]', 'aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => [profile.theme, document.documentElement.dataset.theme, document.getElementById('themeCss').disabled, document.getElementById('themeWhiteCss').disabled].join()), 'white,white,true,false');
  await page.click('#stgClose');
  await page.waitForFunction(() => bgWhite && bgWhite.isReady(), null, { timeout: 60000 });
  const st = await page.evaluate(() => ({ s: bgWhite._stats(), bg3d: getComputedStyle(document.getElementById('bg3d')).display, w: getComputedStyle(document.getElementById('bgWhite')).display, models: Object.keys(BA.whiteModels || {}).sort().join() }));
  assert.equal(st.bg3d, 'none', 'city canvas hidden in white theme');
  assert.notEqual(st.w, 'none', 'white canvas shown');
  assert.equal(st.models, 'a,b', 'both figure models loaded');
  assert.ok(st.s.n >= 10000, 'desktop high tier draws tens of thousands of particles: ' + st.s.n);
  // 低畫質與對局簡化：粒子數下降
  await page.evaluate(() => setGraphicsQuality('low'));
  const low = await page.evaluate(() => bgWhite._stats().n);
  assert.ok(low < st.s.n, 'low tier reduces particles');
  await page.evaluate(() => { setGraphicsQuality('high'); document.body.classList.add('in-game'); });
  await page.waitForTimeout(300);
  const ig = await page.evaluate(() => bgWhite._stats().n);
  assert.ok(ig < st.s.n * 0.5, 'in-game draws a light subset: ' + ig);
  await page.evaluate(() => document.body.classList.remove('in-game'));
  // 鏡頭庫與組裝模式序列：以小節推進（模擬 128 BPM），應出現多種鏡位、不連續重複、模式輪替
  const seqr = await page.evaluate(() => {
    bgWhite._manual(true); const shots = [], modes = new Set(), phases = new Set();
    for (let b = 0; b < 40; b++) { bgWhite.bar({ bpm: 128 }); for (let i = 0; i < 8; i++) bgWhite._advance(1 / 30, 7); const s = bgWhite._stats(); if (shots[shots.length - 1] !== s.shot) shots.push(s.shot); modes.add(s.mode); phases.add(s.phase); }
    bgWhite._manual(false); return { shots, modes: [...modes], phases: [...phases], lib: bgWhite._shots.length, nm: bgWhite._modes.length };
  });
  assert.ok(seqr.lib >= 9 && seqr.nm === 8, 'shot library and 8 assembly modes');
  assert.ok(new Set(seqr.shots).size >= 5, 'varied shots: ' + seqr.shots.join());
  assert.ok(seqr.modes.length >= 3, 'assembly modes cycle: ' + seqr.modes.join());
  assert.deepEqual(seqr.phases.sort(), ['disp', 'hold', 'in', 'out'], 'all assembly phases visited');
  // 讀取色：深墨文字
  const ink = await page.evaluate(() => getComputedStyle(document.querySelector('.hero-title')).color);
  assert.equal(ink, 'rgb(35, 39, 46)', 'dark ink text on white');
  // 重新整理後保留
  await page.reload();
  assert.equal(await page.evaluate(() => [profile.theme, document.getElementById('themeWhiteCss').disabled, document.getElementById('themeCss').disabled].join()), 'white,false,true', 'white persists after reload');
  await page.waitForFunction(() => bgWhite && bgWhite.isReady(), null, { timeout: 60000 });
  // 切回反烏托邦：城市場景恢復，白色場景停用
  await page.click('#btnOpenSettings');
  await page.click('.stg-tab[data-tab="theme"]');
  await page.click('#mTheme [data-theme="dystopia"]');
  await page.click('#stgClose');
  assert.equal(await page.evaluate(() => [getComputedStyle(document.getElementById('bg3d')).display !== 'none', getComputedStyle(document.getElementById('bgWhite')).display, document.getElementById('themeWhiteCss').disabled, document.getElementById('themeCss').disabled].join()), 'true,none,true,false');
  const errs = errors.filter((e) => !/GL Driver|WebGL|GPU stall/.test(e));
  assert.deepEqual(errs, [], 'no page errors');
  console.log('theme-white: ok', JSON.stringify({ high: st.s.n, low, inGame: ig }));
} finally { await g.close(); }
