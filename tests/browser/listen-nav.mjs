// 聆聽模式上一首／下一首：按鈕與 ↑ ↓、頭尾循環、跳過合成曲、舊歌確實停、暫停中切歌也開始播、返回與選這首都跟著走、音檔壞掉仍可切走。
// 用法：node tests/browser/listen-nav.mjs（BA_OUT_DIR 指定時輸出截圖）
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE, T } from './helpers.mjs';

const OUT = process.env.BA_OUT_DIR;
const SETUP = () => { profile.tut1 = true; profile.tut2 = true; profile.starter = true; profile.latencyPrompted = true; profile.loadout = ['FOG']; save(); };
const toSong = (page, id) => page.evaluate((id) => { openSongSelect(); ssIdx = songList().findIndex((c) => c.id === id); ssMeta(); ssPaint(false); }, id);
const st = (page) => page.evaluate(() => ({
  id: songList()[ssIdx].id, src: listen.el ? listen.el.src : '', t: listen.el ? listen.el.currentTime : 0, paused: listen.el ? listen.el.paused : null,
  title: $('#lsTitle').textContent, pos: $('#lsPos').textContent, a: $('#listen').style.getPropertyValue('--ss-a'), cover: !!document.querySelector('#lsCover svg, #lsCover img'),
  live: window.__audios.filter((a) => !a.paused).length,
}));
// 目前這首確實在播（時間有在走），而且全頁只有一個音源在響
const playing = async (page, id) => {
  await page.waitForFunction((id) => songList()[ssIdx].id === id && listen.el && !listen.el.paused && listen.el.currentTime > 0.1, id, { timeout: T(8000) });
  const s = await st(page);
  assert.equal(s.live, 1, `${id}：只有一個音源在響，實際 ${s.live}`);
  assert.ok(s.src.endsWith(`assets/music/${id}.mp3`), s.src);
  return s;
};

const g = await launchGame(DESKTOP);
const { page, errors } = g;
try {
  await page.waitForSelector('#menu:not([hidden])');
  await page.evaluate(SETUP);
  // 記下每個建立的 Audio，才驗得到「舊歌有沒有停」
  await page.evaluate(() => { const A = window.Audio; window.__audios = []; window.Audio = function (u) { const a = new A(u); window.__audios.push(a); return a; }; });
  const order = await page.evaluate(() => songList().filter((c) => chartAudioOf(c).url).map((c) => c.id));
  assert.ok(order.length >= 2 && !order.some((id) => ['full', 'night', 'overclock'].includes(id)), order.join());
  const [first, second] = order, last = order[order.length - 1];

  await toSong(page, second);
  await page.click('#ssListen');
  let s = await playing(page, second);
  assert.equal(s.pos, `2 / ${order.length}`);
  // 先跑一段，換歌要從頭，不能沿用進度
  await page.evaluate(() => { listen.el.currentTime = 60; });
  const a0 = s.a, title0 = s.title;

  // 下一首按鈕：舊歌停、新歌從頭、畫面全換
  await page.click('#lsNext');
  s = await playing(page, order[2]);
  assert.ok(s.t < 10, `新歌從頭播：${s.t}`);
  assert.notEqual(s.title, title0, '歌名跟著換');
  assert.notEqual(s.a, a0, '主題色跟著換');
  assert.equal(s.cover, true, '有封面');
  assert.equal(s.pos, `3 / ${order.length}`);
  const dup = await page.evaluate(() => [...document.querySelectorAll('#lsCover [id]')].filter((n) => document.querySelectorAll(`[id="${n.id}"]`).length > 1).map((n) => n.id));
  assert.deepEqual(dup, [], '封面 id 沒有重複');
  if (OUT) await page.screenshot({ path: `${OUT}/listen-nav-desktop.png` });

  // 滑鼠點完按空白鍵是暫停，不是再切一首
  await page.keyboard.press('Space');
  await page.waitForFunction(() => listen.el.paused);
  assert.equal((await st(page)).id, order[2], '空白鍵沒有切歌');

  // 暫停中切歌：新歌也開始播
  await page.click('#lsPrev');
  s = await playing(page, second);
  assert.equal(await page.evaluate(() => $('#lsPlay').getAttribute('aria-label')), '暫停');

  // 鍵盤 ↑ ↓；← → 仍是前後 5 秒，不換歌
  await page.keyboard.press('ArrowDown');
  await playing(page, order[2]);
  await page.keyboard.press('ArrowUp');
  await playing(page, second);
  await page.keyboard.press('ArrowRight');
  assert.equal((await st(page)).id, second, '← → 不換歌');
  // 焦點在進度條上：↑ ↓ 換歌，不是移動進度條
  await page.focus('#lsSeek');
  await page.keyboard.press('ArrowDown');
  await playing(page, order[2]);
  await page.keyboard.press('ArrowUp');
  await playing(page, second);
  await page.evaluate(() => document.activeElement.blur());

  // 按住不放不會連跳
  await page.keyboard.down('ArrowDown');
  await page.keyboard.down('ArrowDown'); // 第二次帶 repeat
  await page.keyboard.up('ArrowDown');
  await playing(page, order[2]);
  await page.keyboard.press('ArrowUp');
  await playing(page, second);

  // 頭尾循環
  await page.keyboard.press('ArrowUp');
  s = await playing(page, first);
  assert.equal(s.pos, `1 / ${order.length}`);
  await page.click('#lsPrev');
  s = await playing(page, last);
  assert.equal(s.pos, `${order.length} / ${order.length}`, '第一首往上到最後一首');
  await page.click('#lsNext');
  await playing(page, first);

  // 連按：最後只留一首在響
  await page.evaluate(() => { for (let i = 0; i < 4; i++) $('#lsNext').click(); });
  await playing(page, order[4]);

  // 走完整一圈：不會落到合成曲
  const seen = [];
  for (let i = 0; i < order.length; i++) {
    await page.evaluate(() => $('#lsNext').click());
    seen.push(await page.evaluate(() => songList()[ssIdx].id));
  }
  assert.deepEqual([...seen].sort(), [...order].sort(), '一圈剛好走過所有有音檔的曲目');
  await playing(page, order[4]);

  // 返回選曲：停在正在聽的這首，試聽換成它，選單卡片也對
  await page.click('#lsNext');
  await playing(page, order[5]);
  await page.evaluate(() => { window.__last = listen.el; });
  await page.keyboard.press('Escape');
  await page.waitForSelector('#songSelect:not([hidden])');
  assert.equal(await page.evaluate(() => listen.el === null && window.__last.paused), true, '離開就停');
  const sel = await page.evaluate(() => ({ id: songList()[ssIdx].id, card: document.querySelector('.song-card[aria-selected="true"]').id, prev: preview.running }));
  assert.equal(sel.id, order[5]); assert.equal(sel.card, `sc-${order[5]}`); assert.equal(sel.prev, true, '試聽恢復');
  // 選曲的 ← → 接著從這首走，不是從進聆聽前那首
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => songList()[ssIdx].id), order[6]);

  // 選這首對戰：選的是切到的這首
  await page.keyboard.press('l');
  await playing(page, order[6]);
  await page.click('#lsNext');
  await playing(page, order[7]);
  await page.click('#lsPick');
  await page.waitForSelector('#build:not([hidden])');
  assert.equal(await page.evaluate(() => profile.lastSong), order[7]);
  assert.equal(await page.evaluate(() => listen.el), null);

  // 音檔壞掉：顯示訊息，仍可切走，切走後訊息消失
  await toSong(page, first);
  await page.evaluate((id) => { const c = songList().find((x) => x.id === id); c.meta.audio = 'assets/music/_missing.mp3'; c.audio = 'assets/music/_missing.mp3'; }, second);
  await page.click('#ssListen');
  await playing(page, first);
  await page.click('#lsNext');
  await page.waitForFunction(() => !$('#lsMsg').hidden, null, { timeout: T(5000) });
  assert.equal((await st(page)).id, second);
  await page.click('#lsNext');
  await playing(page, order[2]);
  assert.equal(await page.evaluate(() => $('#lsMsg').hidden), true, '切走訊息消失');

  // 聆聽關閉後按鍵不再換歌（選曲畫面的 ↑ ↓ 不該動到聆聽）
  await page.keyboard.press('Escape');
  await page.waitForSelector('#songSelect:not([hidden])');
  const before = await page.evaluate(() => ssIdx);
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => ssIdx), before);
  assert.deepEqual(errors.filter((e) => !/404|Failed to load|ERR_FILE_NOT_FOUND/.test(e)), [], `page errors:\n${errors.join('\n')}`);
} finally { await g.close(); }

// 手機：上下首都在畫面內、夠大好按、沒有橫向捲動
const m = await launchGame(MOBILE);
try {
  await m.page.waitForSelector('#menu:not([hidden])');
  await m.page.evaluate(SETUP);
  await toSong(m.page, 'redline');
  await m.page.evaluate(() => $('#ssListen').click());
  await m.page.waitForFunction(() => !$('#listen').hidden && listen.el, null, { timeout: T(8000) });
  const r = await m.page.evaluate(() => {
    const vw = innerWidth, sec = $('#listen'), box = (q) => { const b = $(q).getBoundingClientRect(); return { in: b.width > 0 && b.left >= 0 && b.right <= vw + 0.5, w: b.width, h: b.height }; };
    return { over: sec.scrollWidth > sec.clientWidth + 1, prev: box('#lsPrev'), next: box('#lsNext'), play: box('#lsPlay'), seek: box('#lsSeek') };
  });
  assert.equal(r.over, false, '手機沒有橫向捲動');
  for (const q of ['prev', 'next', 'play', 'seek']) assert.equal(r[q].in, true, `${q} 在畫面內`);
  assert.ok(r.prev.w >= 44 && r.next.h >= 44, '按鈕夠大');
  assert.ok(r.seek.w > 120, `進度條夠長：${r.seek.w}`);
  await m.page.click('#lsNext');
  await m.page.waitForFunction(() => songList()[ssIdx].id !== 'redline' && listen.el && !listen.el.paused && listen.el.currentTime > 0.1 && $('#lsPlay').getAttribute('aria-label') === '暫停', null, { timeout: T(8000) });
  if (OUT) await m.page.screenshot({ path: `${OUT}/listen-nav-mobile.png` });
  assert.deepEqual(m.errors, [], `mobile errors:\n${m.errors.join('\n')}`);
} finally { await m.close(); }
console.log('PASS listen-nav: 按鈕與 ↑ ↓、頭尾循環、跳過合成曲、舊歌停、暫停中切歌、返回與選這首跟著走、音檔壞掉可切走、手機版面');
