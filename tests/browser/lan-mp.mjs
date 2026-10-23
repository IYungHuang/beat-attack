// W9b 步驟 7：區網多人——真瀏覽器（座位 0，房主）＋3 個機器人客戶端，經真的伺服器打完 practice。
// 驗證：大廳流程、cfgHash 在瀏覽器端與伺服器一致、對局用副本引擎、迷你面板、不能暫停、結算名次與伺服器一致、單人局之後照舊。
import assert from 'node:assert/strict';
import { createServer } from '../../server/server.mjs';
import { createBotClient } from '../../server/botClient.mjs';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const srv = createServer({ runner: { tickMs: 10, dMs: 400, logDir: null } });
const port = await srv.listen(0, '127.0.0.1');
const g = await launchGame(DESKTOP, { url: `http://127.0.0.1:${port}/?practice`, chromiumArgs: ['--disable-features=LocalNetworkAccessChecks'] });
const page = g.page;
const bots = [];
try {
  await page.evaluate(() => { profile.tut1 = true; profile.tut2 = true; profile.starter = true; renderMenu(); });
  await page.waitForSelector('#mLan', { state: 'visible' });
  await page.click('#mLan');
  await page.waitForSelector('#lan', { state: 'visible' });
  assert.equal(await page.inputValue('#lanAddr'), `127.0.0.1:${port}`, '伺服器位址預設＝頁面來源');
  await page.fill('#lanName', 'Browser');
  await page.click('#lanGo');
  await page.waitForSelector('#lanRoom', { state: 'visible', timeout: T(8000) });
  const code = (await page.textContent('#lanRoomInfo')).match(/\d{4}/)[0];
  assert.equal(await page.evaluate(() => online.net.st.seat), 0, '房主＝座位 0');
  assert.equal(await page.evaluate(() => BA.cfgHash()), srv.lobby.cfgHash, '瀏覽器與伺服器的規則版本戳相同');
  assert.equal(await page.isVisible('#lanHost'), true);

  // 三個機器人加入
  for (let i = 0; i < 3; i++) {
    const b = createBotClient({ url: `ws://127.0.0.1:${port}`, name: 'bot' + i, tickMs: 10, cfgHash: srv.lobby.cfgHash, bot: { castEvery: 2 } });
    bots.push(b);
    await b.hello(); await b.join(code);
  }
  await page.waitForFunction(() => document.querySelectorAll('#lanSeats li').length === 4, null, { timeout: T(5000) });
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('#lanSeats li small')].map((s) => s.textContent).join()), '真人,真人,真人,真人');

  // 開始
  await page.selectOption('#lanSong', 'practice');
  await page.selectOption('#lanN', '4');
  await page.click('#lanStart');
  await page.waitForFunction(() => online.on && state.running, null, { timeout: T(15000) });
  assert.equal(await page.evaluate(() => [online.seat, match.sides.length, twoP(), NV().on].join()), '0,4,false,false', '副本引擎 4 席、不是本地雙人、沒有 NOVA');
  assert.equal(await page.evaluate(() => document.querySelector('#lanPanels').hidden), false);

  // 玩家自動拍目標牌（簡單策略），並在中途試圖暫停（應被忽略）
  await page.evaluate(() => {
    window.__auto = setInterval(() => {
      if (!state.playing) return;
      for (const t of tracks) {
        const id = t.id, c = ME().tops[id];
        if (c && !c.slapped && TW(t).active && match.cardIsTarget(c, ME().prevs[id]) && !c.trap && !window.__seen?.has(c)) {
          (window.__seen = window.__seen || new WeakSet()).add(c);
          setTimeout(() => actFor(0, { type: 'slap', track: id }), 400 + Math.random() * 300);
        }
      }
    }, 40);
  });
  await page.waitForTimeout(T(10000)); // 倒數 3 秒＋第一張目標牌約在歌曲第 4 秒
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => state.playing), true, '線上不能暫停');
  const mid = await page.evaluate(() => ({ score: ME().score, panels: document.querySelectorAll('#lanPanels .lp').length, other: [...document.querySelectorAll('#lanPanels .lp b')].map((b) => +b.textContent) }));
  assert.equal(mid.panels, 3, '三個對手的迷你面板');
  assert.ok(mid.score > 0, '自己有得分：' + mid.score);
  assert.ok(mid.other.some((v) => v > 0), '機器人有得分（來自伺服器補丁）：' + mid.other);

  // 等結算
  await page.waitForSelector('#resultLan', { state: 'visible', timeout: T(60000) });
  const res = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#rlTable tr')].length, ranking: online.net ? online.net.st.ranking : null, stats: online.replica && online.replica.stats }));
  assert.equal(res.rows, 5, '表頭＋4 席');
  const runner = srv.lobby.rooms.get(code).runner;
  assert.deepEqual(res.ranking, runner.sim.ranking(), '頁面收到的名次＝伺服器結算');
  const me = runner.sim.sides[0];
  assert.ok(me.score > 0 && me.hits > 0, '伺服器端座位 0 有計分：' + me.score);
  console.log('# 瀏覽器副本統計', JSON.stringify({ patches: res.stats.patches, mismatch: res.stats.patchMismatch, unexplained: res.stats.unexplained, castMismatch: res.stats.castMismatch, lateInputs: res.stats.lateInputs }));
  assert.equal(res.stats.unexplained, 0, '無法解釋的不一致為 0：' + JSON.stringify(res.stats.patchLog));
  assert.equal(res.stats.castMismatch, 0);

  // 試玩紀錄：瀏覽器與機器人都回報了對時與副本統計
  for (let i = 0; i < 100 && !(runner.reports[0] && bots.every((b, k) => runner.reports[k + 1])); i++) await page.waitForTimeout(50);
  assert.ok(runner.reports[0] && typeof runner.reports[0].rtt === 'number' && runner.reports[0].samples >= 8, '瀏覽器回報對時：' + JSON.stringify(runner.reports[0]));
  assert.equal(typeof runner.reports[0].stats.patches, 'number');
  assert.match(runner.reports[0].ua, /Chrome|Headless/i);
  assert.ok(bots.every((b, k) => runner.reports[k + 1] && runner.reports[k + 1].samples >= 8), '機器人也回報');
  console.log('# 試玩紀錄（瀏覽器）', JSON.stringify({ offset: runner.reports[0].offset, rtt: runner.reports[0].rtt, bound: runner.reports[0].bound }));

  // 回主選單、再開單人局照舊
  await page.click('#rlBack');
  await page.waitForSelector('#menu', { state: 'visible' });
  assert.equal(await page.evaluate(() => [online.on, online.seat, match.sides.length, NV().on === false].join()), 'false,0,2,true', '回到單人引擎');
  assert.deepEqual(g.errors, [], '沒有頁面錯誤');
  console.log('PASS lan-mp (W9b browser + 3 bots)');
} finally {
  bots.forEach((b) => b.close());
  await g.close();
  await srv.close();
}
