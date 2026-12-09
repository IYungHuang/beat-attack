// 「完成教學 1·2 解鎖」紙膠帶：案牆掀開前不出現（試玩回報：首頁還沒掀開就浮在空中），掀開後貼在鎖住的牌組／黑市上。
// 第二段：3D 海報牆（http 才會啟動，桌面版就是 http）按「掀開案牆」後海報從卷軸飛出約 1 秒，膠帶要等那張海報落定才出現。
import assert from 'node:assert/strict';
import path from 'node:path';
import http from 'node:http';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const seen = (page) => page.evaluate(() => [...document.querySelectorAll('.home-deck .lock-tag')].filter((el) => { const c = getComputedStyle(el); return c.display !== 'none' && c.visibility !== 'hidden'; }).length);

{
  const g = await launchGame(DESKTOP);
  const { page } = g;
  try {
    await page.evaluate(() => { profile.tut1 = false; profile.tut2 = false; renderMenu(); setDeck(false); });
    await page.waitForTimeout(T(300));
    assert.equal(await page.evaluate(() => document.querySelectorAll('.home-deck > .sub-btn:disabled .lock-tag').length), 2, 'two locked items');
    assert.equal(await seen(page), 0, 'no tape before the wall is opened');
    await page.evaluate(() => setDeck(true));
    await page.waitForTimeout(T(300));
    if (await page.evaluate(() => deckIsOpen())) assert.equal(await seen(page), 2, 'tape on locked items once opened');
  } finally { await g.close(); }
}

const root = fileURLToPath(new URL('../..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname.replace(/^\/$/, '/index.html')));
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
{
  const g = await launchGame(DESKTOP, { url: `http://127.0.0.1:${server.address().port}/index.html` });
  const { page } = g;
  try {
    await page.evaluate(() => { profile.tut1 = false; profile.tut2 = false; setTheme('dystopia'); renderMenu(); syncPosterWall(); });
    await page.waitForTimeout(T(1500));
    if (await page.evaluate(() => document.querySelector('#menu').classList.contains('wall-gl'))) {
      await page.click('#btnMenuHub'); // 收合
      await page.waitForFunction(() => document.querySelector('#menu').classList.contains('menu-stowed'), null, { timeout: T(5000) });
      await page.waitForTimeout(T(800));
      await page.click('#btnMenuHub'); // 掀開
      await page.waitForTimeout(T(80));
      assert.equal(await seen(page), 0, 'no tape while posters are still flying out of the scroll');
      await page.waitForFunction(() => [...document.querySelectorAll('.home-deck .lock-tag')].filter((el) => getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none').length === 2, null, { timeout: T(6000) });
    } else console.log('lock-tag: no 3D wall in this browser, unroll check skipped');
  } finally { await g.close(); server.close(); }
}
console.log('lock-tag: ok');
