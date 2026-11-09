// W36 地球（躁動）出發前準備：俯視桌面上的任務單。
// 目標寫在任務單上；帶上場的牌夾在任務單下緣的 Q／W／E；開工＝卡帶機、收工＝檔案盒；Enter 開工、Esc 收工。
// W37b 能力牌＝名冊上的人：點一行先放出人事卡，再點一次（或「派他出勤」）才夾上；已派的人在名冊上蓋「已派」。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE } from './helpers.mjs';

const SETUP = (theme) => {
  profile.tut1 = true; profile.tut2 = true; profile.starter = true; profile.latencyPrompted = true;
  const ids = Object.keys(BA.CONFIG.abil).filter((k) => !BA.CONFIG.abil[k].hex).slice(0, 5);
  profile.owned = Object.fromEntries(ids.map((k) => [k, 1])); profile.loadout = ids.slice(0, 2); profile.lastSong = 'night';
  save(); setTheme(theme); openBuild();
  return ids;
};
const state = (page) => page.evaluate(() => ({
  slots: [...document.querySelectorAll('#loadSlots .load-slot')].map((b) => (b.classList.contains('on') ? b.querySelector('.key').textContent : '-')).join(''),
  onDesk: [...document.querySelectorAll('#ownedTiles .tile:not(.sel)')].filter((t) => getComputedStyle(t).display !== 'none').map((t) => t.dataset.id),
  loadout: profile.loadout.slice(),
}));

for (const [label, vp] of [['desktop', DESKTOP], ['mobile', MOBILE]]) {
  const g = await launchGame(vp);
  const { page } = g;
  try {
    const ids = await page.evaluate(SETUP, 'dystopia');
    await page.waitForTimeout(300);

    // 任務單：抬頭有案號與曲名；地球用語；舊的解釋文字與標題藏起來
    const sheet = await page.evaluate(() => ({
      head: $('#goalHead').innerText.replace(/\s+/g, ' ').trim(), title: getComputedStyle($('#build .wrap > .title')).display, lead: getComputedStyle($('#build .lead')).display,
      goals: document.querySelectorAll('#goalList li').length, start: $('#btnStart').innerText.trim(), back: $('#bBack').innerText.trim(),
      tags: ['#btnStart', '#bBack'].map((q) => getComputedStyle($(q), '::after').content.replace(/"/g, '').split(' ')[0]).join('|'),
    }));
    const nightNo = await page.evaluate(() => String(songList().findIndex((c) => c.id === 'night') + 1).padStart(3, '0'));
    assert.ok(sheet.head.includes('案 ' + nightNo) && sheet.head.includes('夜行'), label + ' sheet head ' + sheet.head);
    assert.deepEqual({ ...sheet, head: undefined }, { head: undefined, title: 'none', lead: 'none', goals: 3, start: '開工', back: '收工', tags: '開工|收工' }, label + ' sheet + words');

    // 帶上場的兩張夾在 Q、W，桌上只剩其餘的牌
    let s = await state(page);
    assert.equal(s.slots, 'QW-', label + ' two pinned');
    assert.deepEqual(s.onDesk, ids.slice(2), label + ' pinned cards leave the desk');

    // 點名冊的一行：先放出人事卡（還沒派）；再點一次：夾到 E；再點 Q 位置的牌：放回名冊，後面的往前補
    await page.click(`#ownedTiles .tile[data-id="${ids[2]}"]`);
    assert.equal((await state(page)).slots, 'QW-', label + ' first click only opens the personnel card');
    assert.equal(await page.evaluate(() => $('#cardDetail .det-nm').textContent), await page.evaluate((id) => ABIL[id].name, ids[2]), label + ' personnel card shows that person');
    await page.click(`#ownedTiles .tile[data-id="${ids[2]}"]`);
    s = await state(page);
    assert.equal(s.slots, 'QWE', label + ' third pinned');
    assert.deepEqual(s.loadout, ids.slice(0, 3));
    await page.click('#loadSlots .load-slot:nth-child(1)');
    s = await state(page);
    assert.deepEqual(s.loadout, [ids[1], ids[2]], label + ' click a pinned card to put it back');
    assert.ok(s.onDesk.includes(ids[0]), label + ' card back on the desk');
    assert.equal(await page.evaluate(() => document.querySelector('#loadSlots .load-slot:nth-child(3)').disabled), true, label + ' empty slot not clickable');

    // 桌上物件都在畫面內（矮視窗也看得到開工／收工）
    const inView = await page.evaluate(() => ['#btnStart', '#bBack'].every((q) => { const r = $(q).getBoundingClientRect(); return r.top >= 0 && r.top + r.height * .6 <= innerHeight; })); // 卡帶機故意貼著畫面底、電線延伸出去，看得到大半就算
    assert.equal(inView, true, label + ' desk objects on screen');

    // 人事卡上的「派他出勤」＝派；已派的人按鈕變「撤回」
    await page.click(`#ownedTiles .tile[data-id="${ids[3]}"]`);
    assert.equal(await page.textContent('#cardDetail .det-clip'), '派他出勤');
    await page.click('#cardDetail .det-clip');
    assert.ok((await state(page)).loadout.includes(ids[3]), label + ' assign from the personnel card');
    assert.equal(await page.textContent('#cardDetail .det-clip'), '撤回');
    await page.click('#cardDetail .det-clip');
    assert.ok(!(await state(page)).loadout.includes(ids[3]), label + ' withdraw from the personnel card');

    if (label === 'desktop') {
      // 人很多：名冊一頁 7 人、不捲動；←→ 翻頁
      await page.evaluate(() => { const all = Object.keys(BA.CONFIG.abil).filter((k) => !BA.CONFIG.abil[k].hex).slice(0, 16); profile.owned = Object.fromEntries(all.map((k) => [k, 1])); profile.loadout = []; openBuild(); });
      const vis = () => page.evaluate(() => [...document.querySelectorAll('#ownedTiles > .tile')].filter((t) => getComputedStyle(t).display !== 'none').map((t) => t.dataset.id));
      const p1 = await vis();
      assert.equal(p1.length, 7, 'one roster page = 7 people');
      const n = await page.evaluate(() => ownedIds().length);
      assert.equal(await page.evaluate(() => $('#rosterPage .rp-no').textContent), `1 / ${Math.ceil(n / 7)}`);
      const fits = await page.evaluate(() => { const r = $('#ownedTiles').getBoundingClientRect(); return r.bottom <= innerHeight && document.scrollingElement.scrollHeight <= innerHeight + 1; });
      assert.equal(fits, true, 'roster fits without scrolling');
      await page.keyboard.press('ArrowRight');
      const p2 = await vis();
      assert.ok(p2.length >= 1 && !p2.includes(p1[0]), 'ArrowRight turns the page');
      await page.evaluate((ids) => { profile.owned = Object.fromEntries(ids.map((k) => [k, 1])); profile.loadout = ids.slice(0, 2); openBuild(); }, ids);
    }

    // 天賦樹＝桌上的舊筆記本「心得」：沒點數時不在桌上；有點數時出現在畫面內，點了打開天賦頁
    assert.equal(await page.isVisible('#bTalents'), false, label + ' no notebook without talent points');
    await page.evaluate(() => { profile.wins = 4; openBuild(); }); await page.waitForTimeout(200);
    const nb = await page.evaluate(() => { const b = $('#bTalents'), r = b.getBoundingClientRect(); return { tag: getComputedStyle(b, '::after').content.replace(/"/g, ''), img: getComputedStyle(b, '::before').backgroundImage.includes('notebook-top'), inView: r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth }; });
    assert.deepEqual(nb, { tag: '心得', img: true, inView: true }, label + ' notebook on the desk');
    await page.click('#bTalents');
    await page.waitForSelector('#talents', { state: 'visible' });
    await page.evaluate(() => { profile.wins = 0; openBuild(); }); await page.waitForTimeout(200);

    // W37c 搭檔＝左下的小拍立得：點了在人事卡的位置攤開搭檔資料；再點名冊的人就換回人事卡
    if (label === 'desktop') {
      const vis = () => page.evaluate(() => ({ pet: getComputedStyle($('#petBox')).display !== 'none', card: getComputedStyle($('#cardDetail')).display !== 'none' }));
      assert.deepEqual(await vis(), { pet: false, card: true }, 'partner folded away by default');
      await page.click('#petBadge');
      assert.deepEqual(await vis(), { pet: true, card: false }, 'badge opens partner details');
      await page.click(`#ownedTiles .tile[data-id="${ids[2]}"]`);
      assert.deepEqual(await vis(), { pet: false, card: true }, 'roster row brings the personnel card back');
    }

    // Esc 收工回首頁；再進來按 Enter 開工
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => !$('#menu').hidden && $('#build').hidden), true, label + ' Esc back to menu');
    await page.evaluate(() => openBuild()); await page.waitForTimeout(200);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => state.chartId === 'night', null, { timeout: 5000 });
    await page.evaluate(() => { state.running = false; state.playing = false; toMenu(); });

    // 舊存檔的 loadout 留著已移除的牌 id：任務單照樣打開，只夾現有的牌
    await page.evaluate((ids) => { profile.loadout = ['GONE_OLD_CARD', ids[0]]; openBuild(); }, ids);
    assert.equal((await state(page)).slots, 'Q--', label + ' stale card id skipped');

    // 實際流程：翻舊單蓋章 → 任務單
    await page.evaluate(() => { profile.lastSong = 'night'; save(); openSongSelect(); });
    await page.waitForTimeout(400);
    await page.click('#ssConfirm');
    await page.waitForFunction(() => !$('#build').hidden, null, { timeout: 4000 });

    // 其他主題：沒有任務單夾位，舊標題照常顯示
    await page.evaluate(SETUP, 'neon'); await page.waitForTimeout(200);
    await page.evaluate(() => { profile.wins = 4; openBuild(); }); await page.waitForTimeout(200);
    const neon = await page.evaluate(() => ({ slots: getComputedStyle($('#loadSlots')).display, title: getComputedStyle($('#build .wrap > .title')).display !== 'none', start: $('#btnStart').innerText.trim(), talents: $('#bTalents').innerText.trim() }));
    assert.deepEqual(neon, { slots: 'none', title: true, start: '開始對戰 NOVA', talents: '天賦樹' }, label + ' neon untouched');

    assert.deepEqual(g.errors, [], label + ' no errors');
    console.log('PASS build-earth ' + label);
  } finally { await g.close(); }
}
