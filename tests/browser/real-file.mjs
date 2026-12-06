import { launchOptions } from './helpers.mjs';
// Loads the REAL index.html (IIFE intact, no stripped copy) with an old-format save, and drives it through real UI clicks.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { GAME_URL } from './helpers.mjs';

const browser = await chromium.launch(launchOptions());
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
  // old-format save: no cbSafe / novaLevel
  await page.addInitScript(() => {
    window.__BA_TEST_NO_COSMOS = true;
    try {
      if (!localStorage.getItem('__seeded')) {
        localStorage.setItem('beat-attack-proto-v03', JSON.stringify({ coins: 40, owned: { FOG: 1 }, loadout: ['FOG'], starter: true, tut1: true, tut2: true }));
        localStorage.setItem('__seeded', '1');
      }
    } catch (e) { /* ignore */ }
  });
  await page.goto(GAME_URL);
  await page.waitForSelector('#btnOpenSettings');
  assert.equal(await page.evaluate(() => typeof window.state), 'undefined', 'real file: internals not reachable (IIFE intact)');

  await page.click('#btnOpenSettings');
  const pressed = () => page.evaluate(() => [...document.querySelectorAll('#mNova [data-level]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.level));
  assert.deepEqual(await pressed(), ['normal'], 'old save defaults NOVA to normal');
  await page.click('#mNova [data-level="hard"]');
  assert.deepEqual(await pressed(), ['hard']);
  await page.click('.stg-tab[data-tab="a11y"]');
  await page.click('#mColorblind');
  assert.equal(await page.evaluate(() => document.body.classList.contains('cb')), true);
  await page.click('#mColorblind');
  assert.equal(await page.evaluate(() => document.body.classList.contains('cb')), false);
  await page.click('.stg-tab[data-tab="difficulty"]');
  await page.click('#mNova [data-level="easy"]');
  await page.click('#stgClose');

  // start a match through the real UI: menu -> match -> song select -> build screen -> start
  await page.click('#mMatch');
  await page.click('#ssConfirm');
  const start = page.locator('#btnStart');
  await start.waitFor({ state: 'visible', timeout: 5000 });
  if (await start.isDisabled()) throw new Error('btnStart disabled (loadout/chart missing)');
  await start.click();
  await page.waitForFunction(() => document.body.classList.contains('in-game'), null, { timeout: 15000 });
  const keys = ['a', 's', 'd', 'f', 'q', 'w', 'e', 'Space', 'j', 'k', 'l'];
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < 10000) {
    await page.keyboard.press(keys[i++ % keys.length]);
    await page.waitForTimeout(250);
  }
  assert.equal(await start.isVisible(), false, 'match started (build screen hidden)');
  const hud = await page.evaluate(() => !!document.querySelector('#combo'));
  assert.equal(hud, true);
  assert.deepEqual(errors, [], 'page/console errors:\n' + errors.join('\n'));
  console.log('PASS real-file');
} finally {
  await browser.close();
}
