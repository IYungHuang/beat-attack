import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE } from './helpers.mjs';

const SHOTS = process.env.SCREENSHOT_DIR || path.join(os.tmpdir(), 'beat-attack-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const COLORS = ['RED', 'CYAN', 'GOLD'];

for (const [name, vp] of [['desktop', DESKTOP], ['mobile', MOBILE]]) {
  const g = await launchGame(vp);
  const page = g.page;
  try {
    // mount three cards in a visible row
    await page.evaluate((colors) => {
      const row = document.createElement('div');
      row.id = 'cbrow';
      row.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;display:flex;gap:8px;padding:8px;background:#000';
      for (const c of colors) {
        const el = cardEl(K(5, c, '★'));
        el.style.cssText = 'position:relative;width:110px;height:150px;flex:none';
        row.appendChild(el);
      }
      document.body.appendChild(row);
    }, COLORS);
    const bg = () => page.evaluate(() => [...document.querySelectorAll('#cbrow .face')].map((f) => getComputedStyle(f).backgroundImage));

    const before = await bg();
    await page.screenshot({ path: `${SHOTS}/cb-off-${name}.png` });
    assert.equal(await page.evaluate(() => { setColorblind(true); return document.body.classList.contains('cb') && profile.cbSafe === true; }), true, 'on sets body.cb + profile.cbSafe');
    const on = await bg();
    await page.screenshot({ path: `${SHOTS}/cb-on-${name}.png` });
    on.forEach((v, i) => { assert.notEqual(v, 'none'); assert.notEqual(v, before[i], COLORS[i] + ' changes when on'); });
    assert.equal(new Set(on).size, 3, 'three patterns pairwise different');
    assert.match(on[0], /repeating-linear-gradient/, 'RED stripes');
    assert.match(on[1], /radial-gradient/, 'CYAN dots');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem(SAVE_KEY)).cbSafe), true, 'persisted');

    assert.equal(await page.evaluate(() => { setColorblind(false); return !document.body.classList.contains('cb') && profile.cbSafe === false; }), true);
    assert.deepEqual(await bg(), before, 'off restores original backgrounds');

    // old save lacking cbSafe: loads clean, defaults false
    await page.evaluate(() => localStorage.setItem(SAVE_KEY, JSON.stringify({ coins: 7, owned: {}, loadout: [], starter: false, tut1: true, tut2: false })));
    await page.reload();
    assert.equal(await page.evaluate(() => profile.cbSafe === false && profile.coins === 7 && !document.body.classList.contains('cb')), true, 'old save => cbSafe false');
    // saved cbSafe true applies on startup, menu toggle works
    await page.evaluate(() => { setColorblind(true); });
    await page.reload();
    assert.equal(await page.evaluate(() => document.body.classList.contains('cb')), true, 'startup applies cbSafe');
    await page.click('#btnOpenSettings');
    await page.click('.stg-tab[data-tab="a11y"]');
    assert.equal(await page.evaluate(() => document.querySelector('#mColorblind').getAttribute('aria-pressed')), 'true');
    await page.click('#mColorblind');
    assert.equal(await page.evaluate(() => profile.cbSafe), false, 'menu toggle turns off');
    await page.click('#stgClose');
    assert.equal(g.errors.length, 0, g.errors.join('\n'));
    console.log(`colorblind ${name} ok`);
  } finally { await g.close(); }
}
