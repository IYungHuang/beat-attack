// W37 地球（躁動）結算：接單的那張任務單回到桌上。
// 抬頭案號＋曲名、目標打勾、帶上場的牌夾在 Q／W／E、等級章＋勝負章（勝＝結案、負＝退件）；
// 按鈕是桌上物件與膠帶標籤（卡帶機＝再來一單、信封＝領報酬、檔案盒＝收工）；Enter＝主要按鈕、Esc＝收工；其他主題不變。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE, T } from './helpers.mjs';

const play = async (page, theme, win) => {
  await page.evaluate((theme) => { profile.tut1 = true; profile.tut2 = true; profile.starter = true; profile.latencyPrompted = true; profile.lastSong = 'night';
    profile.owned = { FOG: 1, ABSORB: 1, OVERDRIVE: 1 }; profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE']; save(); setTheme(theme); startMatch(); }, theme);
  await page.waitForFunction(() => state.running, null, { timeout: T(15000) });
  await page.waitForTimeout(T(800));
  await page.evaluate((win) => { const me = ME(); if (win) { me.score = 99999; me.harmonies = 9; me.hits = 100; } else { me.score = 10; NV().score = 5000; me.hits = 5; me.misses = 40; } finish(); }, win);
  await page.waitForSelector('#results', { state: 'visible' });
  await page.waitForTimeout(T(300));
};
const sheet = (page) => page.evaluate(() => ({
  shown: getComputedStyle($('#rSheet')).display !== 'none',
  head: $('#rSheet .goal-head').innerText.replace(/\s+/g, ' ').trim(),
  ticks: [...document.querySelectorAll('#rSheetGoals li')].map((li) => (li.classList.contains('ok') ? 1 : 0)).join(''),
  cards: document.querySelectorAll('#rSheetCards .acard').length,
  grade: $('#rSheetGrade').textContent, verdict: $('#rSheetVerdict').textContent,
  tags: [...document.querySelectorAll('#rCta button')].map((b) => b.dataset.tag || '').join('|'),
}));

for (const [label, vp] of [['desktop', DESKTOP], ['mobile', MOBILE]]) {
  const g = await launchGame(vp);
  const { page } = g;
  try {
    // 贏：結案、三項全勾、有報酬可領
    await play(page, 'dystopia', true);
    let s = await sheet(page);
    const nightNo = await page.evaluate(() => String(songList().findIndex((c) => c.id === 'night') + 1).padStart(3, '0'));
    assert.ok(s.shown && s.head.includes('案 ' + nightNo) && s.head.includes('夜行'), label + ' sheet head ' + JSON.stringify(s));
    assert.deepEqual({ ticks: s.ticks, cards: s.cards, verdict: s.verdict }, { ticks: '111', cards: 3, verdict: '結案' }, label + ' win sheet');
    assert.ok(s.tags.startsWith('領報酬|再來一單') && s.tags.endsWith('收工'), label + ' desk tags ' + s.tags);
    // 舊的對戰結算卡片在桌上看不到；按鈕文字照舊（給其他主題與輔助技術）
    assert.equal(await page.isVisible('#rVs'), false, label + ' old vs hidden');
    assert.equal(await page.evaluate(() => $('#rCta [data-act="again"]').textContent), '再戰一次');

    if (label === 'desktop') {
      // 不捲動就看得到卡帶機與檔案盒（盒子故意出畫面一部分，看得到大半就算）
      const inView = await page.evaluate(() => ['again', 'menu', 'claim'].every((a) => { const r = $(`#rCta [data-act="${a}"]`).getBoundingClientRect(); return r.top >= 0 && r.top + r.height * .6 <= innerHeight && r.left < innerWidth; }));
      assert.equal(inView, true, 'desk objects on screen');
      // Enter＝主要按鈕（先領報酬）
      await page.waitForTimeout(T(800)); // 搭檔揭示（如果有）會在結算 0.7 秒後出現
      await page.evaluate(() => { if (!$('#petGet').hidden) $('#petGetLater').click(); });
      await page.keyboard.press('Enter');
      await page.waitForSelector('#pickModal', { state: 'visible', timeout: T(4000) });
      await page.evaluate(() => { while (rewardQueue.length) rewardQueue.shift(); finishClaim(); });
    }
    // Esc 收工回主選單
    await page.evaluate(() => { if (!$('#petGet').hidden) $('#petGetLater').click(); });
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => !$('#menu').hidden && $('#results').hidden), true, label + ' Esc back to menu');

    // 輸：退件、沒有報酬可領
    await play(page, 'dystopia', false);
    s = await sheet(page);
    assert.equal(s.verdict, '退件', label + ' lose stamp');
    assert.ok(!s.tags.includes('領報酬'), label + ' nothing to claim');

    // 其他主題：沒有任務單，舊結算照常
    await play(page, 'neon', true);
    s = await sheet(page);
    assert.equal(s.shown, false, label + ' neon: no sheet');
    assert.equal(await page.isVisible('#rVs'), true, label + ' neon: vs visible');

    assert.deepEqual(g.errors, [], label + ' no errors');
    console.log('PASS results-earth ' + label);
  } finally { await g.close(); }
}
