// W25b 霓虹街景的車流與行人：只在霓虹主選單出現、會動；對局與其他主題沒有；手機只留車。
// 用法：node tests/browser/street-life.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE, T, GAME_URL } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page, errors } = g;
const st = () => page.evaluate(() => bg3d._life.stats());
try {
  await page.evaluate(() => { setTheme('neon'); toMenu(); });
  await page.waitForFunction(() => bg3d._center().street && bg3d._life.stats().visible, null, { timeout: T(20000) });
  await page.waitForFunction(() => bg3d._life.stats().dark > 0 && bg3d._life.stats().glow > 0, null, { timeout: T(10000) });
  const a = await st();
  assert.ok(a.cars >= 6 && a.people >= 30, `車與人的數量：${a.cars}／${a.people}`);
  assert.ok(a.umbrellas > 0 && a.umbrellas < a.people, `有人撐發光傘：${a.umbrellas}`);
  await page.waitForTimeout(T(1000));
  const b = await st();
  assert.ok(b.carZ.some((z, i) => z !== a.carZ[i]), '車在動');
  assert.ok(b.peopleZ.some((z, i) => z !== a.peopleZ[i]), '人在動');

  // 鏡頭要和算街景時同一個位置，即時的人車才對得上背景（否則腳會浮到招牌上）；晃動只轉視角
  await page.evaluate(() => bg3d.updateParallax(2.2, 5));
  await page.waitForTimeout(T(1200));
  const cam = await page.evaluate(() => bg3d._center().cam);
  assert.deepEqual(cam, [0, 15, 120], `街景模式鏡頭位置固定：${cam}`);
  // 對局中沒有
  await page.evaluate(() => { profile.loadout = ['FOG']; startMatch('full'); });
  await page.waitForFunction(() => document.body.classList.contains('in-game') && state.mode === 'song', null, { timeout: T(5000) });
  await page.waitForTimeout(T(800));
  assert.equal((await st()).visible, false, '對局沒有車流行人');
  await page.evaluate(() => { stopAll(); toMenu(); });
  await page.waitForFunction(() => bg3d._life.stats().visible, null, { timeout: T(5000) });

  // 其他主題沒有
  await page.evaluate(() => setTheme('dystopia'));
  await page.waitForTimeout(T(300));
  assert.equal((await st()).visible, false, '躁動主題沒有');
  await page.evaluate(() => setTheme('neon'));
  await page.waitForFunction(() => bg3d._life.stats().visible, null, { timeout: T(5000) });
  assert.deepEqual(errors, [], `page errors:\n${errors.join('\n')}`);
} finally { await g.close(); }

// 舊背景模式沒有（街道對不上）
const o = await launchGame(DESKTOP, { url: GAME_URL + '?neon1982=0' });
try {
  await o.page.evaluate(() => { setTheme('neon'); toMenu(); });
  await o.page.waitForTimeout(T(1500));
  assert.equal(await o.page.evaluate(() => bg3d._life.stats().visible), false, '舊背景模式沒有');
} finally { await o.close(); }

// 手機：只留車燈
const m = await launchGame(MOBILE);
try {
  await m.page.evaluate(() => { setTheme('neon'); toMenu(); });
  await m.page.waitForFunction(() => bg3d._center().street && bg3d._life.stats().visible, null, { timeout: T(20000) });
  const s = await m.page.evaluate(() => bg3d._life.stats());
  assert.equal(s.people, 0, '手機沒有行人'); assert.ok(s.cars > 0 && s.cars <= 6, `手機車輛較少：${s.cars}`);
  assert.deepEqual(m.errors, [], `mobile errors:\n${m.errors.join('\n')}`);
} finally { await m.close(); }
console.log('PASS street-life: 霓虹主選單有車流與行人且會動；對局、其他主題、舊背景沒有；手機只留車');
