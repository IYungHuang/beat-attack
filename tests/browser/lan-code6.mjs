// 伺服器抗濫用的客戶端面（2026-12）：正式環境設定下的 6 位數房號、不洩漏房間狀態的錯誤提示、伺服器主動斷線的原因文字。
// 用真的伺服器＋真瀏覽器；不打完整局（完整流程由 lan-mp.mjs 驗）。
//   1. 房號輸入欄位收得下 6 位數（之前寫死 maxlength=4）；機器人開房、瀏覽器輸入 6 位數房號加入成功
//   2. 輸入不存在的 6 位數房號 → 「沒有這個房號」
//   3. 房間開打後再加入 → 正式環境提示一樣是「沒有這個房號」（不洩漏「已經開打」）；區網預設（hideRoomState 關）才顯示「已經開打」
//   4. 連線數已滿被伺服器以 1013 關閉 → 畫面顯示「伺服器忙碌或連線數已滿」，不是籠統的「連線中斷」
import assert from 'node:assert/strict';
import { createServer } from '../../server/server.mjs';
import { createBotClient } from '../../server/botClient.mjs';
import { lobbyDefaults } from '../../server/guard.mjs';
import { launchGame, DESKTOP, T } from './helpers.mjs';

async function session(srvOpts, fn) {
  const srv = createServer({ runner: { tickMs: 10, dMs: 400, logDir: null }, ...srvOpts });
  const port = await srv.listen(0, '127.0.0.1');
  const g = await launchGame(DESKTOP, { url: `http://127.0.0.1:${port}/?practice`, chromiumArgs: ['--disable-features=LocalNetworkAccessChecks'] });
  const bots = [];
  try {
    await g.page.evaluate(() => { profile.tut1 = true; profile.tut2 = true; profile.starter = true; renderMenu(); });
    await g.page.waitForSelector('#mLan', { state: 'visible' });
    await g.page.click('#mLan');
    await g.page.waitForSelector('#lan', { state: 'visible' });
    await g.page.fill('#lanName', 'Browser');
    const mkBot = async (name = 'bot') => {
      const b = createBotClient({ url: `ws://127.0.0.1:${port}`, name, tickMs: 10, cfgHash: srv.lobby.cfgHash });
      bots.push(b); await b.hello(); return b;
    };
    await fn({ srv, page: g.page, mkBot, port });
    assert.deepEqual(g.errors.filter((e) => !/WebSocket|ERR_|Failed to load resource/.test(e)), [], 'no page errors');
  } finally { bots.forEach((b) => { try { b.close && b.close(); } catch (_) { /* 已關 */ } }); await g.close(); await srv.close(); }
}
const status = (page) => page.textContent('#lanStatus');
const waitStatus = (page, re, ms = T(6000)) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('#lanStatus').textContent), re.source, { timeout: ms });

// ---- 正式環境設定：6 位數房號、不洩漏狀態 ----
await session({ lobby: lobbyDefaults({ NODE_ENV: 'production' }) }, async ({ srv, page, mkBot }) => {
  assert.equal(await page.getAttribute('#lanCode', 'maxlength'), '8', '房號欄位放寬到 8 位');
  const host = await mkBot('host');
  const code = (await host.join()).code;
  assert.match(code, /^[1-9]\d{5}$/, `正式環境房號 6 位數：${code}`);

  await page.fill('#lanCode', code);
  assert.equal(await page.inputValue('#lanCode'), code, '6 位數沒有被欄位截斷');
  await page.click('#lanGo');
  await page.waitForSelector('#lanRoom', { state: 'visible', timeout: T(8000) });
  assert.equal(await page.evaluate(() => online.net.st.seat), 1, '以 6 位數房號加入成功（座位 1）');
  await page.waitForFunction(() => document.querySelectorAll('#lanSeats li').length >= 2, null, { timeout: T(5000) });

  // 2. 不存在的房號
  await page.evaluate(() => leaveOnline()); // 回到連線畫面
  await page.waitForSelector('#lanConn', { state: 'visible' }).catch(() => {});
  await page.evaluate(() => { document.querySelector('#lanConn').hidden = false; document.querySelector('#lanRoom').hidden = true; });
  await page.fill('#lanCode', '987654');
  await page.click('#lanGo');
  await waitStatus(page, /沒有這個房號/);

  // 3. 開打後再加入：正式環境不洩漏「已經開打」
  host.send({ type: 'setup', n: 2, chartId: 'practice' });
  host.send({ type: 'start' });
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(srv.lobby.rooms.get(code).state === 'lobby', false, '房間已離開大廳');
  await page.fill('#lanCode', code);
  await page.click('#lanGo');
  await waitStatus(page, /沒有這個房號/);
  assert.doesNotMatch(await status(page), /已經開打/, '正式環境不洩漏房間已開打');
  console.log('  production: 6-digit code join ok; missing/in-progress both → 沒有這個房號');
});

// ---- 區網預設：維持清楚的提示 ----
await session({}, async ({ srv, page, mkBot }) => {
  const host = await mkBot('host');
  const code = (await host.join()).code;
  assert.match(code, /^[1-9]\d{3}$/, `區網預設仍是 4 位數：${code}`);
  host.send({ type: 'setup', n: 2, chartId: 'practice' });
  host.send({ type: 'start' });
  await new Promise((r) => setTimeout(r, 300));
  await page.fill('#lanCode', code);
  await page.click('#lanGo');
  await waitStatus(page, /已經開打/);
  console.log('  LAN default: 4-digit code, in-progress message kept');
});

// ---- 連線數已滿：被 1013 關閉時的提示 ----
await session({ guard: { maxConn: 1 } }, async ({ srv, page, mkBot }) => {
  const taken = await mkBot('taker'); // 佔掉唯一的名額
  await page.click('#lanGo');
  await waitStatus(page, /伺服器忙碌或連線數已滿/);
  assert.equal(srv.connGuard.total, 1, '只有佔位的機器人');
  console.log('  1013 → 畫面提示「伺服器忙碌或連線數已滿」');
});

console.log('lan-code6: ok');
