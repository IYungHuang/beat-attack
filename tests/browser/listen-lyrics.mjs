// 聆聽模式捲動歌詞：有歌詞才分兩欄、依音檔秒數換句並置中、拖進度與暫停都跟上、切歌換內容、文字不當 HTML、各尺寸放得下。歌詞皆為示意文字。
// 用法：node tests/browser/listen-lyrics.mjs（BA_OUT_DIR 指定時輸出截圖）
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE, T } from './helpers.mjs';

const OUT = process.env.BA_OUT_DIR;
const SETUP = () => { profile.tut1 = true; profile.tut2 = true; profile.starter = true; profile.latencyPrompted = true; profile.loadout = ['FOG']; save(); };
const toSong = (page, id) => page.evaluate((id) => { openSongSelect(); ssIdx = songList().findIndex((c) => c.id === id); ssMeta(); ssPaint(false); }, id);
const pad = (n) => String(n).padStart(2, '0');
// 第 i 句在 10+4i 秒；第 13 句 62 秒帶翻譯；第 14 句是很長的一句；第 20 句是間奏；第 21 句測文字不被當 HTML
const LRC = Array.from({ length: 30 }, (_, i) => {
  const t = 10 + i * 4, tag = `[${pad(Math.floor(t / 60))}:${pad(t % 60)}.00]`;
  if (i === 13) return `${tag}示意歌詞第十三句\n${tag}示意翻譯第十三句`;
  if (i === 14) return `${tag}${'這是一句很長很長的示意歌詞'.repeat(5)}`;
  if (i === 20) return tag;
  if (i === 21) return `${tag}<img src=x onerror="window.__xss=1">`;
  return `${tag}示意歌詞第 ${i} 句`;
}).join('\n');
const LYR = (lrc) => { BA.lyrics.echo = lrc; };
const seek = (page, t) => page.evaluate((t) => { listen.el.currentTime = t; }, t);
const onText = (page, want) => page.waitForFunction((w) => { const on = document.querySelector('#lsLyricList .on'); return w === null ? !on : on && on.firstChild.textContent === w; }, want, { timeout: T(4000) });
// 正在唱的句子在歌詞區正中（等捲動動畫結束）
const centered = async (page, sel) => {
  await page.waitForFunction((sel) => {
    const box = $('#lsLyrics').getBoundingClientRect(), ln = document.querySelector(sel).getBoundingClientRect();
    return Math.abs((box.top + box.bottom) / 2 - (ln.top + ln.bottom) / 2) <= 3;
  }, sel, { timeout: T(3000) });
};

const g = await launchGame(DESKTOP);
const { page, errors } = g;
try {
  await page.waitForSelector('#menu:not([hidden])');
  await page.evaluate(SETUP);
  assert.deepEqual(await page.evaluate(() => BA.lyricsManifest.filter((id) => typeof BA.lyrics[id] !== 'string')), [], '清單裡的歌詞都有載入');

  // 沒有歌詞：維持單欄、封面原大小
  await toSong(page, 'redline');
  await page.click('#ssListen');
  await page.waitForFunction(() => listen.el && listen.el.currentTime > 0.1, null, { timeout: T(8000) });
  let r = await page.evaluate(() => ({ cls: $('#listen').classList.contains('has-lyrics'), hidden: $('#lsLyrics').hidden, cover: $('#lsCover').getBoundingClientRect().width, n: $('#lsLyricList').children.length }));
  assert.deepEqual(r, { cls: false, hidden: true, cover: 360, n: 0 });
  await page.keyboard.press('Escape');

  // 有歌詞：兩欄，第一句前沒有亮的句子，第一句在中間
  await page.evaluate(LYR, LRC);
  await toSong(page, 'echo');
  await page.click('#ssListen');
  await page.waitForFunction(() => listen.el && listen.el.currentTime > 0.1, null, { timeout: T(8000) });
  r = await page.evaluate(() => {
    const m = $('#lsMain').getBoundingClientRect(), l = $('#lsLyrics').getBoundingClientRect();
    return { cls: $('#listen').classList.contains('has-lyrics'), n: $('#lsLyricList').children.length, right: l.left >= m.right, top: l.top < m.bottom && l.bottom > m.top };
  });
  assert.deepEqual(r, { cls: true, n: 30, right: true, top: true }, '歌詞在封面右邊');
  await onText(page, null);
  await centered(page, '#lsLyricList .ln:first-child');

  // 依秒數換句並置中；翻譯只在當前句顯示
  await seek(page, 62.5);
  await onText(page, '示意歌詞第十三句');
  await centered(page, '#lsLyricList .on');
  r = await page.evaluate(() => [...document.querySelectorAll('#lsLyricList .tr')].map((t) => ({ text: t.textContent, seen: getComputedStyle(t).display !== 'none' })));
  assert.deepEqual(r, [{ text: '示意翻譯第十三句', seen: true }]);
  if (OUT) await page.screenshot({ path: `${OUT}/lyrics-desktop.png` });
  assert.equal(await page.evaluate(() => document.querySelectorAll('#lsLyricList .on').length), 1, '只亮一句');
  // 歌曲真的往前走也會換句
  await seek(page, 65.8);
  await page.waitForFunction(() => document.querySelector('#lsLyricList .on').textContent.startsWith('這是一句很長'), null, { timeout: T(4000) });
  await centered(page, '#lsLyricList .on');
  await page.evaluate(() => listen.el.pause());

  // 暫停時拖進度：往後、往回都跟上
  await seek(page, 34);
  await onText(page, '示意歌詞第 6 句');
  await seek(page, 94.5);
  await onText(page, '<img src=x onerror="window.__xss=1">');
  assert.equal(await page.evaluate(() => !document.querySelector('#lsLyricList img') && !window.__xss), true, '文字不當 HTML');
  await seek(page, 90.5);
  await onText(page, '♪'); // 間奏
  await seek(page, 2);
  await onText(page, null); // 回到第一句前
  await centered(page, '#lsLyricList .ln:first-child');

  // 切到沒歌詞的歌：回單欄；切回來從頭
  const order = await page.evaluate(() => songList().filter((c) => chartAudioOf(c).url).map((c) => c.id));
  assert.equal(order[order.indexOf('echo') - 1], 'redline');
  await page.click('#lsPrev');
  await page.waitForFunction(() => songList()[ssIdx].id === 'redline' && listen.el && listen.el.currentTime > 0.1, null, { timeout: T(8000) });
  r = await page.evaluate(() => ({ cls: $('#listen').classList.contains('has-lyrics'), hidden: $('#lsLyrics').hidden, cover: $('#lsCover').getBoundingClientRect().width }));
  assert.deepEqual(r, { cls: false, hidden: true, cover: 360 });
  await page.click('#lsNext');
  await page.waitForFunction(() => songList()[ssIdx].id === 'echo' && listen.el && listen.el.currentTime > 0.1, null, { timeout: T(8000) });
  await onText(page, null);
  assert.equal(await page.evaluate(() => $('#lsLyricList').children.length), 30);

  // 離開不再換句
  await page.keyboard.press('Escape');
  await page.waitForSelector('#songSelect:not([hidden])');
  assert.equal(await page.evaluate(() => listen.el), null);
  assert.deepEqual(errors, [], `page errors:\n${errors.join('\n')}`);
} finally { await g.close(); }

// 各種尺寸：長句與帶翻譯的句子都不讓版面爆掉，控制項不被歌詞蓋住
for (const [vp, name] of [[DESKTOP, null], [{ width: 1280, height: 720 }, null], [{ width: 768, height: 1024 }, 'lyrics-tablet'], [{ width: 760, height: 600 }, null], [MOBILE, 'lyrics-mobile'], [{ width: 375, height: 667 }, 'lyrics-small']]) {
  const m = await launchGame(vp);
  try {
    await m.page.waitForSelector('#menu:not([hidden])');
    await m.page.evaluate(SETUP);
    await m.page.evaluate(LYR, LRC);
    await toSong(m.page, 'echo');
    await m.page.evaluate(() => $('#ssListen').click());
    await m.page.waitForFunction(() => listen.el && listen.el.currentTime > 0.1, null, { timeout: T(8000) });
    for (const t of [62.5, 66.5]) {
      await seek(m.page, t);
      await m.page.waitForTimeout(T(500));
      const f = await m.page.evaluate(() => {
        const sec = $('#listen'), vw = innerWidth, vh = innerHeight, b = (q) => $(q).getBoundingClientRect();
        const lyr = b('#lsLyrics'), hit = (q) => { const x = b(q); return x.left < lyr.right && x.right > lyr.left && x.top < lyr.bottom && x.bottom > lyr.top; };
        const inside = (q) => { const x = b(q); return x.width > 0 && x.left >= 0 && x.right <= vw + 0.5 && x.top >= 0 && x.bottom <= vh + 0.5; };
        return { overH: sec.scrollWidth > sec.clientWidth + 1, overV: sec.scrollHeight > sec.clientHeight + 1,
          overlap: ['#lsCover', '#lsPlayer', '#lsPlay', '#lsPick', '#lsBack'].filter(hit), out: ['#lsCover', '#lsPlay', '#lsNext', '#lsSeek', '#lsPick', '#lsBack', '#lsLyrics'].filter((q) => !inside(q)), h: lyr.height, seek: b('#lsSeek').width };
      });
      const tag = `${vp.width}x${vp.height} @${t}`;
      assert.equal(f.overH, false, `${tag} 沒有橫向捲動`);
      assert.equal(f.overV, false, `${tag} 沒有直向捲動`);
      assert.deepEqual(f.overlap, [], `${tag} 歌詞沒蓋住控制項`);
      assert.deepEqual(f.out, [], `${tag} 都在畫面內`);
      assert.ok(f.h >= 150, `${tag} 歌詞區夠高：${f.h}`);
      assert.ok(f.seek >= 120, `${tag} 進度條夠長：${f.seek}`);
      if (OUT && name && t === 62.5) await m.page.screenshot({ path: `${OUT}/${name}.png` });
    }
    // 轉向／改視窗大小：當前句仍在正中
    await m.page.setViewportSize({ width: vp.width, height: vp.height - 40 });
    await centered(m.page, '#lsLyricList .on');
    assert.deepEqual(m.errors, [], `errors:\n${m.errors.join('\n')}`);
  } finally { await m.close(); }
}
console.log('PASS listen-lyrics: 有歌詞才兩欄、換句置中、拖進度與暫停跟上、翻譯、間奏、切歌、文字不當 HTML、各尺寸放得下');
