// 曲中提示（docs/superpowers/specs/2026-12-09-in-song-tips-design.md）：
// 沒做過教學也會提示教學教過的機制、NOVA 干擾第一次打到你時提示、同時多條依序顯示、圈出提示指的東西。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page } = g;
const tip = () => page.evaluate(() => ({ shown: !$('#mechTip').hidden, text: $('#mechTip').textContent, rings: [...document.querySelectorAll('.mech-ring')].map((el) => el.id || el.className) }));
const feed = (e) => page.evaluate((e) => mechHook(e), e);
try {
  // 新存檔：沒做過教學 1、2
  await page.evaluate(() => { profile.tut1 = false; profile.tut2 = false; profile.starter = true; profile.latencyPrompted = true; profile.lastSong = 'night';
    profile.owned = { FOG: 1, ABSORB: 1, OVERDRIVE: 1 }; profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE']; save(); startMatch(); });
  await page.waitForFunction(() => state.running, null, { timeout: T(15000) });
  // 暫停，免得真的牌和 NOVA 觸發其他提示；清掉開場已經碰到的
  await page.evaluate(() => { pauseGame(); $('#pause').hidden = true; profile.mechSeen = {}; mechTipReset(); });

  // 1. 電弧亮起 → 跨軌共鳴，圈出心臟
  await feed({ type: 'link', side: -1, on: true });
  let s = await tip();
  assert.ok(s.shown && s.text.includes('跨軌共鳴'), '1 harmony tip ' + JSON.stringify(s));
  assert.equal(await page.evaluate(() => $('#btnHarmony').classList.contains('mech-ring')), true, '1 heart ringed');

  // 2. 立刻 NOVA 放迷霧 → 排隊；3.7 秒後換成迷霧，圈 NOVA 面板
  await feed({ type: 'castQueued', from: 1, to: 0, id: 'FOG' });
  s = await tip();
  assert.ok(s.text.includes('跨軌共鳴'), '2 still harmony while queued ' + s.text);
  await page.waitForTimeout(3700);
  s = await tip();
  assert.ok(s.shown && s.text.includes('迷霧'), '2 fog tip after queue ' + JSON.stringify(s));
  assert.equal(await page.evaluate(() => $('#rival').classList.contains('mech-ring')), true, '2 rival ringed');
  assert.equal(await page.evaluate(() => $('#btnHarmony').classList.contains('mech-ring')), false, '2 heart ring removed');

  // 3. 同一事件再來一次 → 不再提示
  await page.evaluate(() => mechTipReset());
  await feed({ type: 'link', side: -1, on: true });
  assert.equal((await tip()).shown, false, '3 seen once only');

  // 4. 做過教學 1、2：教學教過的不提示；NOVA 干擾仍提示
  await page.evaluate(() => { profile.tut1 = true; profile.tut2 = true; profile.mechSeen = {}; mechTipReset(); });
  await feed({ type: 'link', side: -1, on: true });
  assert.equal((await tip()).shown, false, '4 taught mech silent after tutorial');
  await feed({ type: 'castQueued', from: 1, to: 0, id: 'FOG' });
  s = await tip();
  assert.ok(s.shown && s.text.includes('迷霧'), '4 nova hex still tips ' + JSON.stringify(s));

  // 5. 佇列還有東西時重設（一曲結束）→ 全清，之後不冒出來
  await page.evaluate(() => { profile.mechSeen = {}; mechTipReset(); });
  await feed({ type: 'castQueued', from: 1, to: 0, id: 'FAKE' });
  await feed({ type: 'castQueued', from: 1, to: 0, id: 'STEAL' });
  await page.evaluate(() => mechTipReset());
  s = await tip();
  assert.ok(!s.shown && s.rings.length === 0, '5 reset clears ' + JSON.stringify(s));
  await page.waitForTimeout(3700);
  assert.equal((await tip()).shown, false, '5 queued tip never surfaces');

  // 6. 線上：對手是真人，不出現「NOVA 放…」
  await page.evaluate(() => { profile.mechSeen = {}; online.on = true; });
  await feed({ type: 'castQueued', from: 1, to: 0, id: 'SKIM' });
  await page.evaluate(() => { online.on = false; });
  assert.equal((await tip()).shown, false, '6 no NOVA tip online');

  // 7. 要圈的東西不在畫面上：只顯示文字、不丟錯
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.evaluate(() => { profile.mechSeen = {}; mechTipReset(); $('#rival').hidden = true; });
  await feed({ type: 'castQueued', from: 1, to: 0, id: 'LOCK' });
  s = await tip();
  assert.ok(s.shown && s.text.includes('獄卒'), '7 text without anchor ' + JSON.stringify(s));
  assert.equal(s.text.split('NOVA').length - 1, 1, '7 NOVA said once, not 「NOVA 獄卒：NOVA 放獄卒」 ' + s.text);
  assert.deepEqual(errs, [], '7 no page errors');
  await page.evaluate(() => { $('#rival').hidden = false; });

  // 8. 排隊中的提示：還沒上畫面就不算看過；暫停時清掉，下一曲還會再提示
  await page.evaluate(() => { profile.tut1 = false; profile.tut2 = false; profile.mechSeen = {}; mechTipReset(); RUN_NEW.length = 0; state.playing = true; });
  await feed({ type: 'link', side: -1, on: true });
  await feed({ type: 'castQueued', from: 1, to: 0, id: 'FOG' });
  let q = await page.evaluate(() => ({ h: !!profile.mechSeen.harmony, fog: !!profile.mechSeen['nova-FOG'], run: RUN_NEW.slice() }));
  assert.deepEqual(q, { h: true, fog: false, run: ['harmony'] }, '8 queued tip not marked seen yet');
  await page.evaluate(() => { pauseGame(); });
  s = await tip();
  assert.ok(!s.shown && s.rings.length === 0, '8 pause clears tip ' + JSON.stringify(s));
  await page.waitForTimeout(3700);
  assert.equal((await tip()).shown, false, '8 queue does not drain behind pause');
  assert.equal(await page.evaluate(() => !!profile.mechSeen['nova-FOG']), false, '8 dropped tip comes back next song');
  await page.evaluate(() => { $('#pause').hidden = true; });

  // 9. 同一曲同一機制排了兩次只算一次
  await page.evaluate(() => { profile.mechSeen = {}; mechTipReset(); });
  await feed({ type: 'castQueued', from: 1, to: 0, id: 'LOCK' });
  await feed({ type: 'castQueued', from: 1, to: 0, id: 'FAKE' });
  await feed({ type: 'castQueued', from: 1, to: 0, id: 'FAKE' });
  assert.equal(await page.evaluate(() => MECH_TIP_Q.length), 1, '9 duplicate not queued twice');

  // 10. 排太久（> 4 秒才輪到）就丟掉、不算看過：第三條在第 7 秒才輪到
  await page.evaluate(() => { profile.mechSeen = {}; mechTipReset(); });
  await feed({ type: 'castQueued', from: 1, to: 0, id: 'LOCK' });
  await feed({ type: 'castQueued', from: 1, to: 0, id: 'FAKE' });
  await feed({ type: 'castQueued', from: 1, to: 0, id: 'STEAL' });
  await page.waitForTimeout(7300);
  q = await page.evaluate(() => ({ stealSeen: !!profile.mechSeen['nova-STEAL'], text: $('#mechTip').hidden ? '' : $('#mechTip').textContent }));
  assert.ok(!q.stealSeen && !q.text.includes('奪心'), '10 stale tip dropped ' + JSON.stringify(q));

  // 11. 一曲結束（結算）清掉提示
  await page.evaluate(() => { profile.mechSeen = {}; mechTipReset(); });
  await feed({ type: 'castQueued', from: 1, to: 0, id: 'SKIM' });
  await page.evaluate(() => finish());
  await page.waitForSelector('#results', { state: 'visible' });
  s = await tip();
  assert.ok(!s.shown && s.rings.length === 0, '11 results clears tip ' + JSON.stringify(s));
  console.log('in-song-tips: ok');
} finally {
  await g.close();
}
