// 霓虹主題巨型全息廣告（src/holoAd.js）：只在 neon＋主選單啟用、姿態輪播與粒子轉場、轉頭、低畫質簡化、對局暫停、行動裝置停用
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launchGame, DESKTOP, MOBILE, T, GAME_URL } from './helpers.mjs';

// ?neon1982=0：這裡只測全息人像本身；街景模式與看板輪流出現另由 center-cycle.mjs 測
const g = await launchGame(DESKTOP, { url: GAME_URL + '?neon1982=0' });
const { page, errors } = g;
try {
  await page.evaluate(() => localStorage.clear()); await page.reload();
  assert.ok(await page.evaluate(() => !!(bg3d && bg3d._holo)), 'hologram created on desktop');
  // 預設 dystopia：不顯示，但閒置時已預取線稿（切到 neon 不必再等 400KB）
  await page.waitForFunction(() => bg3d._holo.stats().loaded, null, { timeout: T(15000) });
  let s = await page.evaluate(() => bg3d._holo.stats());
  assert.equal(s.visible, false, 'hidden outside neon theme');
  assert.equal(s.ready, false, 'no GPU build before neon');
  await page.evaluate(() => setTheme('neon'));
  // 軟體 GL（headless）切 neon 後第一幀會卡約 4 秒（建線稿＋編譯），3 秒內輪詢不到；與上下等待一致放寬
  await page.waitForFunction(() => bg3d._holo.isReady(), null, { timeout: T(15000) });
  s = await page.evaluate(() => bg3d._holo.stats());
  assert.ok(s.visible && s.appear < 0.9 && s.phase === 'in', 'fades in and assembles on first show: ' + JSON.stringify(s));
  await page.waitForTimeout(300);
  s = await page.evaluate(() => bg3d._holo.stats());
  assert.equal(s.visible, true, 'visible in neon home');
  assert.ok(s.width >= 2, 'wide screen-space lines: ' + s.width);
  assert.ok(s.nPts < s.segs * 0.5, 'particle pass subsampled: ' + s.nPts);
  assert.ok(s.segs > 8000, 'high tier draws full line set: ' + s.segs);
  assert.equal(await page.evaluate(() => Object.keys(BA.whiteLines).sort().join()), 'a,b,c', 'reuses the three white-theme line sets');
  // 飄動髮絲＋慢速自轉（約 48 秒一圈）
  assert.ok(s.strands >= 100, 'flowing hair strands built: ' + s.strands);
  const sp1 = await page.evaluate(() => bg3d._holo.stats().spin);
  await page.waitForTimeout(1500);
  const sp2 = await page.evaluate(() => bg3d._holo.stats().spin);
  const dSpin = ((sp2 - sp1) + Math.PI * 2) % (Math.PI * 2);
  assert.ok(dSpin > 0.02 && dSpin < 0.4, 'slow turntable rotation: ' + dSpin);
  // 姿態輪播：HOLD → OUT（拆解、粒子出現）→ IN（換姿態）
  await page.evaluate(() => bg3d._holo.force({ phase: 'hold', t: 999 }));
  // 動畫依幀數推進，固定等 1.5 秒在低幀率環境（約 7 fps）只走到 t≈0.2；改成等進度達標（逾時才算失敗）
  await page.waitForFunction(() => { const q = bg3d._holo.stats(); return q.phase === 'out' && q.dis > 0.05; }, null, { timeout: T(15000) });
  s = await page.evaluate(() => bg3d._holo.stats());
  assert.equal(s.phase, 'out', 'hold ends with disassembly');
  assert.ok(s.dis > 0.05 && s.pts, 'particles scatter during transition: ' + JSON.stringify(s));
  const poseBefore = s.pose;
  await page.evaluate(() => bg3d._holo.force({ t: 999 }));
  await page.waitForTimeout(300);
  s = await page.evaluate(() => bg3d._holo.stats());
  assert.equal(s.phase, 'in'); assert.notEqual(s.pose, poseBefore, 'next pose assembles');
  // 轉頭
  await page.evaluate(() => bg3d._holo.force({ phase: 'hold', t: 0, nextHead: 0, spin: 0 }));
  // 彈簧速度依實際幀率（軟體算繪下較慢）→ 最多等 5 秒，取期間最大轉角
  let yawMax = 0;
  for (let i = 0; i < 25 && yawMax <= 0.05; i++) { await page.waitForTimeout(200); yawMax = Math.max(yawMax, Math.abs((await page.evaluate(() => bg3d._holo.stats())).yaw)); }
  assert.ok(yawMax > 0.05, 'head turns toward camera: ' + yawMax);
  // 待機動作（無骨架、程序化）：各區域都有位移、腳底固定、手臂/頭動得比腳多、邊界連續、減少動態更弱
  await page.evaluate(() => bg3d._holo.force({ phase: 'hold', t: 0, nextHead: 99, glitchOff: true }));
  for (const pose of ['a', 'b', 'c']) {
    await page.evaluate((p) => bg3d._holo.force({ pose: p }), pose);
    const pr = await page.evaluate(() => [0, 4, 9, 13].map((t) => bg3d._holo.probe({ t, yaw: 0, feet: true })));
    const peak = (r) => Math.max(...pr.map((x) => x.mean[r] || 0));
    for (const r of ['head', 'arms', 'torso', 'legs']) assert.ok(pr[0].count[r] > 5, pose + ' region ' + r + ' populated: ' + JSON.stringify(pr[0].count));
    for (const r of ['head', 'arms', 'torso']) assert.ok(peak(r) > 0.004, pose + ' ' + r + ' moves: ' + peak(r));
    assert.ok(Math.max(...pr.map((x) => x.feet)) < 0.003, pose + ' feet stay planted');
    // 第 3 輪：髖部外緣改歸「腿」區（不再被手臂外展帶動），腿區含整個髖部重心擺動 → 頭部只要求不明顯小於腿
    assert.ok(peak('arms') > peak('legs') && peak('head') > peak('legs') * 0.85, pose + ' upper body moves more than legs');
    assert.ok(Math.max(...pr.map((x) => x.grad)) < 0.0025, pose + ' smooth blend at region boundaries (no tearing): ' + Math.max(...pr.map((x) => x.grad)));
    const red = await page.evaluate(() => bg3d._holo.probe({ t: 9, yaw: 0, mot: 0.3 }));
    assert.ok(red.mean.arms < pr[2].mean.arms * 0.5, pose + ' reduced motion is subtler');
  }
  // 待機時鐘在主選單持續推進（著色器 uMT）
  const m1 = await page.evaluate(() => bg3d._holo.stats().mt);
  await page.waitForTimeout(1200);
  const m2 = await page.evaluate(() => bg3d._holo.stats().mt);
  assert.ok(m2 - m1 > 0.15, 'idle motion clock advances in neon home');
  // 減少動態：幅度 0.3
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(300);
  assert.equal((await page.evaluate(() => bg3d._holo.stats())).mot, 0.3, 'reduced motion lowers idle amplitude');
  const rs1 = await page.evaluate(() => bg3d._holo.stats().spin);
  await page.waitForTimeout(1500);
  const rs2 = await page.evaluate(() => bg3d._holo.stats().spin);
  assert.ok(((rs2 - rs1) + Math.PI * 2) % (Math.PI * 2) < 0.12, 'reduced motion spins slower');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.waitForTimeout(200);
  // 低畫質：線條減半、無粒子
  await page.evaluate(() => setGraphicsQuality('low'));
  await page.waitForTimeout(300);
  const low = await page.evaluate(() => bg3d._holo.stats());
  assert.ok(low.low && low.segs < s.segs * 0.65, 'low tier halves lines: ' + low.segs);
  assert.ok(low.strands > 0 && low.strands < s.strands, 'low tier fewer hair strands');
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
  assert.equal(a.mt, b.mt, 'idle motion paused in game');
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
