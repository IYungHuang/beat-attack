// 反烏托邦首頁：只剩巨大落日＋示波器地面線＋雜訊覆蓋（camera layer 1）；對局中與 neon 不受影響（neon 霧照舊）
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page, errors } = g;
try {
  await page.evaluate(() => { localStorage.clear(); }); await page.reload();
  await page.evaluate(() => setTheme('dystopia'));
  await page.waitForTimeout(800);
  let d = await page.evaluate(() => bg3d._dysto());
  assert.ok(d.on && d.sun && d.layer === 2 && d.rows >= 20, 'dystopia home renders only the sunset layer: ' + JSON.stringify(d));
  // 畫面中央上方（落日）為橘紅色、比四角亮
  const px = await page.evaluate(() => new Promise((res) => {
    const snap = bg3d.snapshot(); const at = (fx, fy) => { const x = Math.floor(fx * snap.w), y = Math.floor((1 - fy) * snap.h), i = (y * snap.w + x) * 4; return [snap.px[i], snap.px[i + 1], snap.px[i + 2]]; };
    res({ sun: at(0.5, 0.36), corner: at(0.04, 0.06) });
  }));
  assert.ok(px.sun[0] > 120 && px.sun[0] > px.sun[2] * 1.6, 'large orange sun in the centre: ' + JSON.stringify(px));
  assert.ok(px.sun[0] > px.corner[0] + 60, 'sun brighter than sky corner');
  // 對局中：回到原本城市（layer 0）
  await page.evaluate(() => document.body.classList.add('in-game'));
  await page.waitForTimeout(300);
  d = await page.evaluate(() => bg3d._dysto());
  assert.ok(!d.on && !d.sun && d.layer === 1, 'in-game uses the normal city scene: ' + JSON.stringify(d));
  await page.evaluate(() => document.body.classList.remove('in-game'));
  // neon：完全不受影響（Gavin 的霧：FogExp2 0.0019）
  await page.evaluate(() => setTheme('neon'));
  await page.waitForTimeout(300);
  d = await page.evaluate(() => bg3d._dysto());
  assert.ok(!d.on && !d.sun && d.layer === 1, 'neon unaffected: ' + JSON.stringify(d));
  assert.equal(d.fog, 0.0019, 'neon fog density unchanged');
  // 減少動態：仍顯示落日（雜訊靜止）
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => setTheme('dystopia'));
  await page.waitForTimeout(300);
  assert.equal((await page.evaluate(() => bg3d._dysto())).on, true);
  assert.deepEqual(errors.filter((e) => !/GL Driver|WebGL|GPU stall/.test(e)), [], 'no page errors');
  console.log('dystopia-home: ok');
} finally { await g.close(); }
