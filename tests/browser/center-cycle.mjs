// W25 霓虹街景中央輪播：女體全息 ↔ 看板（無平面頭像）＋3D 半身像。半身像每次轉半圈就換回，下次出現接著轉；對局中兩者都不出現；手機固定舊看板。
// 用法：node tests/browser/center-cycle.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE, T } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page, errors } = g;
const c = () => page.evaluate(() => bg3d._center());
try {
  await page.evaluate(() => { setTheme('neon'); toMenu(); });
  await page.waitForFunction(() => bg3d._center().street && bg3d._center().bustReady && bg3d._holo.isReady(), null, { timeout: T(30000) });
  await page.waitForFunction(() => bg3d._center().holoVis, null, { timeout: T(10000) });
  let s = await c();
  assert.equal(s.mode, 'figure'); assert.equal(s.heroVis, false, '女體時看不到看板'); assert.equal(s.bustVis, false, '女體時看不到半身像');

  // 女體拆解完 → 換看板＋半身像
  await page.evaluate(() => bg3d._holo.force({ phase: 'hold', t: 999 }));
  await page.waitForFunction(() => bg3d._holo.stats().phase === 'out', null, { timeout: T(5000) });
  await page.evaluate(() => bg3d._holo.force({ t: 999 }));
  await page.waitForFunction(() => bg3d._center().mode === 'board', null, { timeout: T(5000) });
  await page.waitForFunction(() => bg3d._center().fade >= 1, null, { timeout: T(8000) });
  s = await c();
  assert.equal(s.holoVis, false, '看板時女體隱藏'); assert.equal(s.heroVis, true); assert.equal(s.bustVis, true);
  assert.equal(s.posterHasHead, false, '看板背景沒有平面頭像');
  assert.ok(Math.abs(s.heroX) < 20, `看板在中央：x=${s.heroX}`);
  assert.ok(Math.abs(s.bustX - s.heroX) < 12, `半身像在看板前：${s.bustX} vs ${s.heroX}`);
  assert.ok(s.bustZ > s.heroZ, '半身像在看板前方');
  const r1 = s.rot; await page.waitForTimeout(T(800)); s = await c();
  assert.ok(s.rot > r1, `半身像在轉：${r1} → ${s.rot}`);

  // 轉滿半圈才換回；下次出現接著轉（不回正面）
  assert.equal(s.show, s.period / 2, '每次顯示半圈的時間');
  await page.evaluate((p) => bg3d._centerSeek(p * 0.9), s.show);
  await page.waitForTimeout(T(300));
  assert.equal((await c()).mode, 'board', '還沒轉完半圈不換');
  await page.evaluate((p) => bg3d._centerSeek(p - 0.05), s.show);
  await page.waitForFunction(() => bg3d._center().mode === 'figure', null, { timeout: T(8000) });
  await page.waitForFunction(() => bg3d._center().holoVis && !bg3d._center().heroVis && !bg3d._center().bustVis, null, { timeout: T(8000) });
  assert.ok(Math.abs((await c()).rot - Math.PI) < 1e-3, '停在半圈');
  await page.evaluate(() => bg3d._holo.force({ phase: 'hold', t: 999 }));
  await page.waitForFunction(() => bg3d._holo.stats().phase === 'out', null, { timeout: T(5000) });
  await page.evaluate(() => bg3d._holo.force({ t: 999 }));
  await page.waitForFunction(() => bg3d._center().mode === 'board' && bg3d._center().bustVis, null, { timeout: T(5000) });
  s = await c();
  assert.ok(s.rot >= Math.PI - 1e-3 && s.rot < Math.PI + 1, `第二次接著轉：rot=${s.rot}`);
  await page.evaluate((p) => bg3d._centerSeek(p - 0.05), s.show);
  await page.waitForFunction(() => bg3d._center().mode === 'figure', null, { timeout: T(8000) });
  assert.ok(Math.abs((await c()).rot - Math.PI * 2) < 1e-3, '兩次合起來轉滿一圈');

  // 進對局：看板、半身像、女體都不出現；回選單恢復
  await page.evaluate(() => startMatch('full'));
  await page.waitForTimeout(T(1200));
  s = await c();
  assert.equal(s.bustVis, false, '對局沒有半身像'); assert.equal(s.heroVis, false, '對局沒有看板');
  await page.evaluate(() => { stopAll(); toMenu(); });

  // 離開街景（躁動）：看板回原位、畫回平面頭像
  await page.evaluate(() => setTheme('dystopia'));
  await page.waitForTimeout(T(300));
  s = await c();
  assert.equal(s.street, false); assert.equal(s.bustVis, false); assert.equal(s.posterHasHead, true, '其他主題的看板照舊有頭像');
  assert.deepEqual(errors, [], `page errors:\n${errors.join('\n')}`);
} finally { await g.close(); }

// 手機：沒有女體與 3D 模型，中央固定舊看板（含平面頭像）
const m = await launchGame(MOBILE);
try {
  await m.page.evaluate(() => { setTheme('neon'); toMenu(); });
  await m.page.waitForFunction(() => bg3d._center().street, null, { timeout: T(20000) });
  await m.page.waitForFunction(() => bg3d._center().fade >= 1, null, { timeout: T(8000) });
  const s = await m.page.evaluate(() => bg3d._center());
  assert.equal(s.mode, 'board'); assert.equal(s.heroVis, true); assert.equal(s.posterHasHead, true); assert.equal(s.bustReady, false);
  assert.deepEqual(m.errors, [], `mobile errors:\n${m.errors.join('\n')}`);
} finally { await m.close(); }
console.log('PASS center-cycle: 女體 ↔ 看板＋半身像輪播、轉半圈就換且下次接著轉、對局隱藏、其他主題與手機照舊');
