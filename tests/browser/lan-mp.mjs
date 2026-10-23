// W9b 步驟 7：區網多人——真瀏覽器＋3 個機器人客戶端，經真的伺服器打完 practice。跑兩次：
//   host：瀏覽器開房（座位 0，房主）；guest：機器人開房，瀏覽器以房號加入（座位 1）。
// guest 那次是第一次真機試玩後補的：瀏覽器不在座位 0 時，畫面曾經讀座位 0 的狀態（SD() 寫死 sides[0]）。
// 注意：鏡像牌堆讓兩席的牌面通常相同，只有「只作用在我身上」的狀態（FAKE 偽訊號、霧化、鎖軌…）才會不同；
// 這支測試的機器人不帶 FAKE，所以把 SD() 改回舊寫法時它仍會通過（已實測）——它驗的是座位 1 的整條流程，不是那個錯。
// 驗證：大廳流程、cfgHash 在瀏覽器端與伺服器一致、對局用副本引擎、畫面上的牌＝自己座位的牌、迷你面板、不能暫停、
// 結算名次與伺服器一致、試玩回報、單人局之後照舊。
import assert from 'node:assert/strict';
import { createServer } from '../../server/server.mjs';
import { createBotClient } from '../../server/botClient.mjs';
import { launchGame, DESKTOP, T } from './helpers.mjs';

async function run(mode) {
  const srv = createServer({ runner: { tickMs: 10, dMs: 400, logDir: null } });
  const port = await srv.listen(0, '127.0.0.1');
  const g = await launchGame(DESKTOP, { url: `http://127.0.0.1:${port}/?practice`, chromiumArgs: ['--disable-features=LocalNetworkAccessChecks'] });
  const page = g.page;
  const bots = [];
  const mkBot = async (i) => {
    const b = createBotClient({ url: `ws://127.0.0.1:${port}`, name: 'bot' + i, tickMs: 10, cfgHash: srv.lobby.cfgHash, bot: { castEvery: 2 } });
    bots.push(b);
    await b.hello();
    return b;
  };
  try {
    await page.evaluate(() => { profile.tut1 = true; profile.tut2 = true; profile.starter = true; renderMenu(); });
    await page.waitForSelector('#mLan', { state: 'visible' });
    await page.click('#mLan');
    await page.waitForSelector('#lan', { state: 'visible' });
    assert.equal(await page.inputValue('#lanAddr'), `127.0.0.1:${port}`, '伺服器位址預設＝頁面來源');
    await page.fill('#lanName', 'Browser');

    let code, host = null;
    if (mode === 'host') {
      await page.click('#lanGo');
      await page.waitForSelector('#lanRoom', { state: 'visible', timeout: T(8000) });
      code = (await page.textContent('#lanRoomInfo')).match(/\d{4}/)[0];
      assert.equal(await page.isVisible('#lanHost'), true, '房主看得到開始設定');
      for (let i = 0; i < 3; i++) await (await mkBot(i)).join(code);
    } else {
      host = await mkBot(0);
      code = (await host.join()).code;
      await page.fill('#lanCode', code);
      await page.click('#lanGo');
      await page.waitForSelector('#lanRoom', { state: 'visible', timeout: T(8000) });
      assert.equal(await page.isVisible('#lanHost'), false, '非房主看不到開始設定');
      for (let i = 1; i < 3; i++) await (await mkBot(i)).join(code);
    }
    const mySeat = mode === 'host' ? 0 : 1;
    assert.equal(await page.evaluate(() => online.net.st.seat), mySeat, `${mode}: 座位`);
    assert.equal(await page.evaluate(() => BA.cfgHash()), srv.lobby.cfgHash, '瀏覽器與伺服器的規則版本戳相同');
    await page.waitForFunction(() => document.querySelectorAll('#lanSeats li').length === 4, null, { timeout: T(5000) });
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('#lanSeats li small')].map((s) => s.textContent).join()), '真人,真人,真人,真人');

    // 開始
    if (mode === 'host') {
      await page.selectOption('#lanSong', 'practice');
      await page.selectOption('#lanN', '4');
      await page.click('#lanStart');
    } else {
      host.send({ type: 'setup', n: 4, chartId: 'practice' });
      host.send({ type: 'start' });
    }
    await page.waitForFunction(() => online.on && state.running, null, { timeout: T(15000) });
    assert.equal(await page.evaluate(() => [online.seat, match.sides.length, twoP(), NV().on, ME() === match.sides[online.seat]].join()), `${mySeat},4,false,false,true`, '副本引擎 4 席、我＝伺服器分配的座位、不是本地雙人、沒有 NOVA');
    assert.equal(await page.evaluate(() => document.querySelector('#lanPanels').hidden), false);

    // 玩家自動拍目標牌（簡單策略），並在中途試圖暫停（應被忽略）；每次拍牌前比對畫面上的牌面＝自己座位的牌
    await page.evaluate(() => {
      window.__viewBad = 0; window.__viewChecked = 0;
      window.__auto = setInterval(() => {
        if (!state.playing) return;
        for (const t of tracks) {
          const id = t.id, c = ME().tops[id];
          if (c && t.topEl && !c.joker) {
            window.__viewChecked++;
            const face = t.topEl.querySelector('.big');
            if (face && face.textContent !== String(c.num)) window.__viewBad++;
          }
          if (c && !c.slapped && TW(t).active && match.cardIsTarget(c, ME().prevs[id]) && !c.trap && !window.__seen?.has(c)) {
            (window.__seen = window.__seen || new WeakSet()).add(c);
            setTimeout(() => { if (ME().tops[id] === c && !c.slapped) actFor(0, { type: 'slap', track: id }); }, 400 + Math.random() * 300); // 牌已換掉就不拍（否則會拍到下一張）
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
    const res = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#rlTable tr')].length, ranking: online.net ? online.net.st.ranking : null, stats: online.replica && online.replica.stats, view: [__viewChecked, __viewBad] }));
    assert.ok(res.view[0] > 50, '有比對到畫面上的牌：' + res.view[0]);
    assert.equal(res.view[1], 0, '畫面上的牌全部是自己座位的牌');
    assert.equal(res.rows, 5, '表頭＋4 席');
    const runner = srv.lobby.rooms.get(code).runner;
    assert.deepEqual(res.ranking, runner.sim.ranking(), '頁面收到的名次＝伺服器結算');
    const me = runner.sim.sides[mySeat];
    assert.ok(me.score > 0 && me.hits > 0, '伺服器端我的座位有計分：' + me.score);
    assert.ok(me.wrongs <= 1, '幾乎沒有拍錯（畫面與判定是同一個座位）：' + me.wrongs);
    console.log(`# ${mode}：瀏覽器副本統計`, JSON.stringify({ patches: res.stats.patches, mismatch: res.stats.patchMismatch, unexplained: res.stats.unexplained, castMismatch: res.stats.castMismatch, lateInputs: res.stats.lateInputs, hits: me.hits, wrongs: me.wrongs }));
    assert.equal(res.stats.unexplained, 0, '無法解釋的不一致為 0：' + JSON.stringify(res.stats.patchLog));
    assert.equal(res.stats.castMismatch, 0);

    // 試玩紀錄：瀏覽器與機器人都回報了對時與副本統計
    const others = [0, 1, 2, 3].filter((s) => s !== mySeat);
    for (let i = 0; i < 100 && !(runner.reports[mySeat] && runner.reports[mySeat].stats && others.every((s) => runner.reports[s])); i++) await page.waitForTimeout(50);
    const rep = runner.reports[mySeat];
    assert.ok(rep && typeof rep.rtt === 'number' && rep.samples >= 8, '瀏覽器回報對時：' + JSON.stringify(rep));
    assert.equal(typeof rep.stats.patches, 'number', '結算統計沒有被定期回報蓋掉');
    assert.match(rep.ua, /Chrome|Headless/i);
    assert.ok(others.every((s) => runner.reports[s] && runner.reports[s].samples >= 8), '機器人也回報');

    // 回主選單、再開單人局照舊
    await page.click('#rlBack');
    await page.waitForSelector('#menu', { state: 'visible' });
    assert.equal(await page.evaluate(() => [online.on, online.seat, match.sides.length, NV().on === false].join()), 'false,0,2,true', '回到單人引擎');
    assert.deepEqual(g.errors, [], '沒有頁面錯誤');
    console.log(`PASS lan-mp ${mode} (W9b browser seat ${mySeat} + 3 bots)`);
  } finally {
    bots.forEach((b) => b.close());
    await g.close();
    await srv.close();
  }
}

await run('host');
await run('guest');
