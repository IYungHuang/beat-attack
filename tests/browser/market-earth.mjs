// W41 地球「黑市」＝掮客的桌子：兩份名單（薄 3 人／厚 5 人）＝兩種卡包、價錢夾在名單上、錢不夠蓋章；
// 現金＝薪水袋；點名單照常扣錢並進「新人報到」；Esc 收工；其他主題照舊。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page } = g;
try {
  const open = (theme, coins) => page.evaluate(([theme, coins]) => {
    profile.tut1 = profile.tut2 = profile.starter = profile.latencyPrompted = true; profile.coins = coins; save(); setTheme(theme); openShop();
  }, [theme, coins]);

  await open('dystopia', 160); await page.waitForTimeout(200);
  const earth = await page.evaluate(() => ({
    title: getComputedStyle($('#shop .wrap > .title')).display, tags: ['#buyBasic', '#buyAdv', '#sBack'].map((q) => $(q).dataset.tag).join('|'),
    coins: $('#sCoins').textContent, adv: $('#buyAdv').disabled, basic: $('#buyBasic').disabled,
    stamp: getComputedStyle($('#buyAdv').closest('.pack'), '::after').content.replace(/"/g, ''),
    hint: $('#shopHint').textContent,
  }));
  assert.deepEqual(earth, { title: 'none', tags: '薄名單 · 3 人|厚名單 · 5 人|收工', coins: '160', adv: true, basic: false, stamp: '錢不夠', hint: '' }, 'earth market desk');

  // 點薄名單：扣 100、進新人報到（3 份）
  await page.click('#buyBasic');
  const pick = await page.evaluate(() => ({ coins: profile.coins, open: !$('#pickModal').hidden, n: document.querySelectorAll('#pkTiles .tile').length, head: $('#pkHead').textContent }));
  assert.deepEqual(pick, { coins: 60, open: true, n: 3, head: '新人報到 · 3 選 1' }, 'buy thin list → recruit');
  await page.click('#pkTiles .tile');
  await page.waitForFunction(() => !$('#shop').hidden && !$('#shopNote').hidden, null, { timeout: 3000 });
  assert.equal(await page.evaluate(() => $('#shopHint').textContent), '錢不夠。先去接單，收工會領薪水。', 'earth broke hint');

  // Esc 收工
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => !$('#menu').hidden && $('#shop').hidden), true, 'Esc back to menu');

  // 霓虹：原本的卡包框
  await open('neon', 300); await page.waitForTimeout(200);
  const neon = await page.evaluate(() => ({ title: getComputedStyle($('#shop .wrap > .title')).display !== 'none', btn: $('#buyBasic').innerText.trim(), fan: getComputedStyle($('#shop .pack-fan')).display !== 'none' }));
  assert.deepEqual(neon, { title: true, btn: '購買並開啟', fan: true }, 'neon untouched');

  assert.deepEqual(g.errors, [], 'no errors');
  console.log('PASS market-earth');
} finally { await g.close(); }
