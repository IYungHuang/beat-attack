// W31 地球海報牆：躁動主題的首頁是海報，用語換成地球的說法，解釋文字與假狀態列拿掉。其他主題維持原樣。純畫面。
// 用法：node tests/browser/earth-wall.mjs（BA_OUT_DIR 指定截圖資料夾）
import assert from 'node:assert/strict';
import path from 'node:path';
import http from 'node:http';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launchGame, DESKTOP, OUT_DIR, T } from './helpers.mjs';

const WORDS = { mStory: '線索', mMatch: '翻舊單', m2P: '單挑', mLan: '串線', mDaily: '今日單', mBuild: '牌組', mShop: '黑市', mTrain: '練手', btnOpenReplay: '監視帶' };
const BANNED = /TACTICAL|DEPLOY|戰術|機庫|出擊|新兵|特訓|NET:|SYNC:|NODE:|主線|VERSUS|接單/;
const g = await launchGame(DESKTOP);
const p = g.page;
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
const menuText = () => p.evaluate(() => $('#menu').innerText);
try {
  await p.evaluate(() => { quickUnlockAll(); toMenu(); setTheme('dystopia'); });
  await p.waitForTimeout(T(500));
  await p.screenshot({ path: path.join(OUT_DIR, 'earth-wall.png') });

  const text = await menuText();
  for (const [id, word] of Object.entries(WORDS)) {
    assert.ok((await p.locator(`#${id}`).innerText()).includes(word), `${id} says ${word}`);
  }
  assert.equal(BANNED.test(text), false, `old wording left: ${text.match(BANNED)}`);
  assert.equal(await p.isVisible('.menu-bot-hud'), false, 'status bar and shortcut bar are gone');

  // 每張海報都在畫面內、點得到；彼此重疊時至少中心是自己
  for (const id of ['mStory', 'mMatch', 'm2P', 'mLan', 'mDaily']) {
    const r = await p.evaluate((id) => {
      const b = document.getElementById(id), q = b.getBoundingClientRect(), hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      return { l: q.left, t: q.top, r: q.right, b: q.bottom, mine: b.contains(hit) };
    }, id);
    assert.ok(r.l >= 0 && r.t >= 0 && r.r <= DESKTOP.width && r.b <= DESKTOP.height, `${id} on screen ${JSON.stringify(r)}`);
    assert.ok(r.mine, `${id} is clickable at its center`);
  }

  // 右上角的按鈕不能被海報牆蓋住
  for (const id of ['btnCosmos', 'btnHomeTheme', 'btnOpenReplay', 'btnOpenSettings']) {
    assert.ok(await p.evaluate((id) => { const b = document.getElementById(id), q = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)); }, id), `${id} is clickable`);
  }

  // 小海報展開後，每張的中央都點得到
  await p.mouse.move(150, 720);
  await p.waitForFunction(() => $('#homeDeck').classList.contains('is-open'), null, { timeout: T(10000) });
  await p.waitForTimeout(T(700));
  for (const id of ['mBuild', 'mShop', 'mTrain']) {
    assert.ok(await p.evaluate((id) => { const b = document.getElementById(id), q = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)); }, id), `${id} center is reachable`);
  }
  await p.mouse.move(900, 120);
  await p.waitForFunction(() => !$('#homeDeck').classList.contains('is-open'), null, { timeout: T(10000) });

  // 線索是最大張；點了進入地下室查案桌面，按退回可回海報牆
  const area = (id) => p.evaluate((id) => { const q = document.getElementById(id); return q.offsetWidth * q.offsetHeight; }, id);
  for (const id of ['mMatch', 'm2P', 'mLan', 'mDaily']) assert.ok((await area('mStory')) > (await area(id)), `mStory is bigger than ${id}`);
  await p.click('#mStory');
  await p.waitForSelector('#storyDesk:not([hidden])', { timeout: T(5000) });
  await p.click('#storyDeskBack');
  await p.waitForSelector('#menu:not([hidden])', { timeout: T(5000) });

  // 按鍵與流程不變
  await p.click('#mMatch');
  await p.waitForSelector('#songSelect:not([hidden])', { timeout: T(5000) });
  await p.evaluate(() => toMenu());

  // 其他主題維持原用語
  await p.evaluate(() => setTheme('neon'));
  await p.waitForTimeout(T(300));
  assert.ok((await p.locator('#mMatch').innerText()).includes('對戰 NOVA'), 'neon keeps its wording');
  assert.equal(await p.isVisible('#mStory'), false, 'neon has no story poster yet');
  assert.equal((await p.locator('#mMatch').innerText()).includes('翻舊單'), false);
  assert.ok(await p.isVisible('.menu-bot-hud'), 'neon keeps its bars');
  assert.equal(await p.evaluate(() => posterWall), null, 'file:// keeps the static posters');
  assert.deepEqual(errors, [], 'no page errors');
  console.log('earth-wall OK');
} finally { await g.browser.close(); }

// 3D 紙：file:// 不能把圖片傳進 WebGL，要用真的網址測
const root = fileURLToPath(new URL('../..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname.replace(/^\/$/, '/index.html')));
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const h = await launchGame(DESKTOP, { url: `http://127.0.0.1:${server.address().port}/index.html` });
const q = h.page;
const pageErrors = [];
q.on('pageerror', (e) => pageErrors.push(e.message));
// 排在場景的 rAF 之後讀畫布：海報中央到下方的一塊
const sample = () => q.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => {
  const c = document.querySelector('.poster-wall'), gl = c.getContext('webgl2'), r = document.getElementById('mMatch').getBoundingClientRect(), d = c.width / c.clientWidth;
  const w = Math.round(r.width * d * .6), hh = Math.round(r.height * d * .3), x = Math.round((r.left + r.width * .2) * d), y = Math.round((innerHeight - r.bottom + r.height * .1) * d);
  const px = new Uint8Array(w * hh * 4); gl.readPixels(x, y, w, hh, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let opaque = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 200) opaque++;
  res({ opaque: opaque / (w * hh), hash: px.reduce((a, v, i) => (i % 97 ? a : (a * 31 + v) % 1000003), 7) });
}))));
try {
  await q.evaluate(() => { quickUnlockAll(); toMenu(); setTheme('dystopia'); });
  await q.waitForFunction(() => $('#menu').classList.contains('wall-gl') && posterWall && posterWall.running(), null, { timeout: T(8000) });
  await q.waitForTimeout(T(1500));
  const a = await sample();
  assert.ok(a.opaque > .9, `paper is drawn (${a.opaque})`);
  await q.waitForTimeout(T(1200));
  const b = await sample();
  assert.notEqual(a.hash, b.hash, 'paper moves');
  assert.ok(await q.evaluate(() => !$('#mMatch').disabled && $('#mMatch').innerText.includes('翻舊單')), 'word stays in the DOM');

  await q.evaluate(() => setTheme('neon'));
  assert.equal(await q.evaluate(() => posterWall.running()), false, 'no paper outside the earth home');
  assert.equal(await q.evaluate(() => $('#menu').classList.contains('wall-gl')), false);
  await q.evaluate(() => { setTheme('dystopia'); show('#build'); });
  assert.equal(await q.evaluate(() => posterWall.running()), false, 'paper stops when leaving the home screen');
  await q.evaluate(() => toMenu());
  assert.equal(await q.evaluate(() => posterWall.running()), true, 'paper resumes on return');
  assert.deepEqual(pageErrors, [], 'no page errors');
  console.log('earth-wall paper OK');
} finally { await h.browser.close(); server.close(); }
