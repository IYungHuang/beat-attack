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
  assert.equal(st.models, 'a,b,c', 'all three figure models loaded');
  assert.ok(st.s.n >= 30000 && st.s.n <= 40000, 'desktop high tier draws 30–40k particles (lines carry the settled figure): ' + st.s.n);
  assert.equal(await page.evaluate(() => Object.keys(BA.whiteLines || {}).sort().join()), 'a,b,c', 'line sets for all three poses load');
  assert.ok(st.s.linePts > 30000, 'line sets have points: ' + st.s.linePts);
  // 低畫質與對局簡化：粒子數下降
  await page.evaluate(() => setGraphicsQuality('low'));
  const low = await page.evaluate(() => bgWhite._stats().n);
  assert.ok(low < st.s.n, 'low tier reduces particles');
  await page.evaluate(() => { setGraphicsQuality('high'); document.body.classList.add('in-game'); });
  await page.waitForTimeout(300);
  const ig = await page.evaluate(() => bgWhite._stats().n);
  assert.ok(ig < st.s.n * 0.5, 'in-game draws a light subset: ' + ig);
  await page.evaluate(() => document.body.classList.remove('in-game'));
  // 鏡頭庫與組裝模式序列（模擬 128 BPM、固定 1/30 秒步進）：三姿態、階段與鏡位類別嚴格對應、節奏放慢
  const seqr = await page.evaluate(() => {
    bgWhite._manual(true); const BAR = 240 / 128; let t = 0, next = BAR;
    const shots = [], modes = new Set(), poses = new Set(), bad = [], phases = []; let lastPh = null, phStart = 0;
    const durs = { in: [], out: [], hold: [], disp: [] };
    let lineHold = 9, lineDisp = 0; let seedMin = 9, seedMax = 0, heartMax = 0; const heartPh = new Set();
    for (let i = 0; i < 30 * 240; i++) {
      if (t >= next) { bgWhite.bar({ bpm: 128 }); next += BAR; }
      bgWhite._simulate(1 / 30); t += 1 / 30;
      const s = bgWhite._stats();
      if (shots[shots.length - 1] !== s.shot) shots.push(s.shot);
      if (s.seed && s.phase === 'in') { seedMin = Math.min(seedMin, s.grow); seedMax = Math.max(seedMax, s.grow); }
      if (s.phase === 'hold' && t - phStart > 0.5) lineHold = Math.min(lineHold, s.lines);
      if (s.phase === 'disp' && s.prog < 0.01) lineDisp = Math.max(lineDisp, s.lines);
      if (s.heart > 0.05) { heartPh.add(s.phase); heartMax = Math.max(heartMax, s.heart); }
      modes.add(s.mode); poses.add(s.pose);
      if (s.phase !== lastPh) { if (lastPh && phases.length > 1) durs[lastPh].push(t - phStart); lastPh = s.phase; phStart = t; phases.push(s.phase); }
      // 階段 → 鏡位類別（容許 3 秒轉場）
      if (t - phStart > 3) {
        if ((s.phase === 'in' || s.phase === 'out') && s.cat !== 'wide' && !(s.phase === 'in' && s.seed && s.cat === 'seed')) bad.push(s.phase + ':' + s.shot);
        if (s.cat === 'seed' && s.phase !== 'in') bad.push('seed:' + s.phase);
        if (s.phase === 'hold' && !['hold', 'face'].includes(s.cat)) bad.push('hold:' + s.shot);
        if (s.cat === 'face' && s.phase !== 'hold') bad.push('face-outside-hold:' + s.phase);
        if (s.cat === 'fly' && s.phase !== 'disp') bad.push('fly:' + s.phase);
      }
    }
    bgWhite._manual(false);
    const mn = (a) => a.length ? Math.min(...a) : 0;
    return { shots, modes: [...modes], poses: [...poses].sort(), bad: [...new Set(bad)], lib: bgWhite._shots.length, faces: bgWhite._faceShots.length, nm: bgWhite._modes.length,
      minIn: mn(durs.in), minOut: mn(durs.out), minHold: mn(durs.hold), faceSeen: shots.filter((x) => /^face/.test(x)).length,
      lineHold, lineDisp, seedMin, seedMax, heartMax, heartPh: [...heartPh] };
  });
  assert.ok(seqr.lib >= 15 && seqr.faces >= 6 && seqr.nm === 8, 'shot library (6 face angles) and 8 assembly modes');
  assert.deepEqual(seqr.poses, ['a', 'b', 'c'], 'three poses rotate: ' + seqr.poses);
  assert.deepEqual(seqr.bad, [], 'shots strictly tied to phases');
  assert.ok(seqr.minIn >= 5.5 && seqr.minOut >= 4.5 && seqr.minHold >= 4.4, 'slower pacing: ' + JSON.stringify(seqr));
  assert.ok(seqr.lineHold >= 1 && seqr.lineDisp === 0, 'lines revealed when settled (HOLD), absent while dispersed: ' + seqr.lineHold + '/' + seqr.lineDisp);
  assert.ok(seqr.seedMin < 0.15 && seqr.seedMax > 1.0, 'small-to-large growth from a seed with overshoot: ' + seqr.seedMin + '→' + seqr.seedMax);
  assert.ok(seqr.heartMax > 0.3 && seqr.heartPh.length === 1 && seqr.heartPh[0] === 'hold', 'heartbeat pulse only during HOLD: ' + seqr.heartPh);
  assert.ok(seqr.faceSeen >= 2, 'face close-ups during HOLD: ' + seqr.shots.join());
  assert.ok(new Set(seqr.shots).size >= 6 && seqr.modes.length >= 4, 'varied: ' + seqr.shots.join() + ' / ' + seqr.modes.join());
  console.log('sequence', JSON.stringify({ minIn: seqr.minIn.toFixed(1), minOut: seqr.minOut.toFixed(1), minHold: seqr.minHold.toFixed(1), shots: seqr.shots.length, modes: seqr.modes }));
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
