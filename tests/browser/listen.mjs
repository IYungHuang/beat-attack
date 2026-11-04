// 聆聽模式：從選曲畫面聽完整混音，可暫停、拖進度、接著選這首；離開就停；合成曲沒有音檔不能聽；試聽靜音不影響聆聽。
// 用法：node tests/browser/listen.mjs（BA_OUT_DIR 指定時輸出截圖）
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE, T } from './helpers.mjs';

const OUT = process.env.BA_OUT_DIR;
const SETUP = () => { profile.tut1 = true; profile.tut2 = true; profile.starter = true; profile.latencyPrompted = true; profile.loadout = ['FOG']; save(); };
const toSong = (page, id) => page.evaluate((id) => { openSongSelect(); ssIdx = songList().findIndex((c) => c.id === id); ssMeta(); ssPaint(false); }, id);
const st = (page) => page.evaluate(() => ({
  shown: !$('#listen').hidden, on: !!listen.el, paused: listen.el ? listen.el.paused : null, t: listen.el ? listen.el.currentTime : 0, dur: listen.el ? listen.el.duration : 0, vol: listen.el ? listen.el.volume : 0,
  src: listen.el ? listen.el.src : '', title: $('#lsTitle').textContent, btn: $('#lsPlay').getAttribute('aria-label'), seek: +$('#lsSeek').value, now: $('#lsNow').textContent, total: $('#lsTotal').textContent, cover: !!document.querySelector('#lsCover svg, #lsCover img'),
}));

const g = await launchGame(DESKTOP);
const { page, errors } = g;
try {
  await page.waitForSelector('#menu:not([hidden])');
  await page.evaluate(SETUP);
  await toSong(page, 'redline');
  assert.equal(await page.evaluate(() => $('#ssListen').disabled), false, '有音檔的曲目可以聽');

  // 開啟：放完整混音，從頭開始，試聽停掉
  await page.click('#ssListen');
  await page.waitForFunction(() => !$('#listen').hidden && listen.el && listen.el.currentTime > 0.2, null, { timeout: T(8000) });
  let s = await st(page);
  assert.ok(s.src.endsWith('assets/music/redline.mp3'), s.src);
  assert.equal(s.title, '紅線脈衝'); assert.equal(s.cover, true, '有封面');
  // 封面的漸層 id 不能和選曲那張重複，否則會指到隱藏的那張而變全黑
  const dup = await page.evaluate(() => [...document.querySelectorAll('#lsCover [id]')].filter((n) => document.querySelectorAll(`[id="${n.id}"]`).length > 1).map((n) => n.id));
  assert.deepEqual(dup, [], '封面 id 沒有重複');
  // 三個主題的文字都要看得到（白色主題曾經深字疊深底）
  const pale = await page.evaluate(() => { const out = {}; for (const th of ['neon', 'white', 'dystopia']) { setTheme(th); out[th] = ['#lsTitle', '#lsBack', '#listen .title'].map((q) => getComputedStyle($(q).nodeType ? $(q) : document.querySelector(q)).color); } setTheme('dystopia'); return out; });
  for (const [th, cs] of Object.entries(pale)) assert.ok(cs.every((c) => { const m = c.match(/[\d.]+/g).map(Number); return (m[0] + m[1] + m[2]) / 3 > 150; }), `${th} 文字夠亮：${cs}`);
  assert.equal(s.paused, false); assert.equal(s.vol, 0.85, '和對局同音量');
  assert.ok(s.t < 5, `從頭開始：${s.t}`);
  assert.ok(Math.abs(s.dur - 166.87) < 0.5, `完整長度：${s.dur}`);
  assert.equal(s.total, BA_FMT(s.dur));
  assert.equal(await page.evaluate(() => preview.running || !!preview.audioEl), false, '試聽停掉');
  assert.equal(await page.evaluate(() => $('#songSelect').hidden), true);
  if (OUT) await page.screenshot({ path: `${OUT}/listen-desktop.png` });

  // 暫停／繼續
  await page.click('#lsPlay');
  await page.waitForFunction(() => listen.el.paused);
  s = await st(page); assert.equal(s.btn, '播放');
  const t0 = s.t; await page.waitForTimeout(T(300)); s = await st(page);
  assert.ok(Math.abs(s.t - t0) < 0.01, '暫停時不走');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => !listen.el.paused);
  assert.equal((await st(page)).btn, '暫停');

  // 拖進度條：跳到後段，時間跟著變
  await page.evaluate(() => { const r = $('#lsSeek'); r.value = 100; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForFunction(() => listen.el.currentTime >= 100, null, { timeout: T(4000) });
  s = await st(page); assert.ok(s.t >= 100 && s.t < 110, `跳到 100 秒：${s.t}`); assert.match(s.now, /^1:4\d$/);

  // 方向鍵快轉、倒轉
  await page.keyboard.press('ArrowLeft');
  s = await st(page); assert.ok(s.t < 100 && s.t >= 94, `倒轉 5 秒：${s.t}`);
  await page.keyboard.press('ArrowRight');
  s = await st(page); assert.ok(s.t >= 99, `快轉 5 秒：${s.t}`);

  // 放完：停在暫停狀態，再按從頭放
  await page.evaluate(() => { listen.el.currentTime = listen.el.duration - 0.2; });
  await page.waitForFunction(() => listen.el.ended, null, { timeout: T(5000) });
  await page.waitForFunction(() => $('#lsPlay').getAttribute('aria-label') === '播放', null, { timeout: T(2000) });
  await page.click('#lsPlay');
  await page.waitForFunction(() => !listen.el.paused && listen.el.currentTime < 5, null, { timeout: T(4000) });

  // Esc 回選曲：音樂停、選的還是同一首、試聽恢復
  await page.keyboard.press('Escape');
  await page.waitForSelector('#songSelect:not([hidden])');
  s = await st(page); assert.equal(s.on, false, '離開就停');
  assert.equal(await page.evaluate(() => songList()[ssIdx].id), 'redline');
  assert.equal(await page.evaluate(() => preview.running), true, '試聽恢復');

  // 試聽靜音不影響聆聽；L 鍵開啟
  await page.evaluate(() => setPreviewMute(true));
  await page.keyboard.press('l');
  await page.waitForFunction(() => !$('#listen').hidden && listen.el && listen.el.currentTime > 0.1, null, { timeout: T(8000) });
  assert.equal((await st(page)).vol, 0.85, '靜音只管試聽');
  await page.evaluate(() => setPreviewMute(false));

  // 選這首：進構築、音樂停、記住曲目
  await page.click('#lsPick');
  await page.waitForSelector('#build:not([hidden])');
  assert.equal((await st(page)).on, false);
  assert.equal(await page.evaluate(() => profile.lastSong), 'redline');

  // 合成曲沒有音檔：按鈕停用，L 鍵也沒反應
  await toSong(page, 'full');
  assert.equal(await page.evaluate(() => $('#ssListen').disabled), true, '合成曲不能聽');
  await page.keyboard.press('l');
  await page.waitForTimeout(T(200));
  assert.equal((await st(page)).shown, false);
  await toSong(page, 'echo');
  assert.equal(await page.evaluate(() => $('#ssListen').disabled), false, '切回有音檔的曲目');

  // 聆聽中被帶離（回主選單）也要停
  await page.click('#ssListen');
  await page.waitForFunction(() => listen.el && listen.el.currentTime > 0.1, null, { timeout: T(8000) });
  await page.evaluate(() => toMenu());
  assert.equal((await st(page)).on, false, '回主選單就停');

  // 音檔壞掉：顯示訊息，不丟錯
  await toSong(page, 'echo');
  await page.evaluate(() => { songList()[ssIdx].meta.audio = 'assets/music/_missing.mp3'; songList()[ssIdx].audio = 'assets/music/_missing.mp3'; });
  await page.click('#ssListen');
  await page.waitForFunction(() => !$('#lsMsg').hidden, null, { timeout: T(5000) });
  assert.deepEqual(errors.filter((e) => !/404|Failed to load|ERR_FILE_NOT_FOUND/.test(e)), [], `page errors:\n${errors.join('\n')}`);
} finally { await g.close(); }

// 手機：沒有橫向捲動，控制項都在畫面內
const m = await launchGame(MOBILE);
try {
  await m.page.waitForSelector('#menu:not([hidden])');
  await m.page.evaluate(SETUP);
  await toSong(m.page, 'redline');
  await m.page.evaluate(() => $('#ssListen').click());
  await m.page.waitForFunction(() => !$('#listen').hidden && listen.el, null, { timeout: T(8000) });
  const r = await m.page.evaluate(() => {
    const vw = innerWidth, sec = $('#listen'), ok = (s) => { const b = $(s).getBoundingClientRect(); return b.width > 0 && b.left >= 0 && b.right <= vw + 0.5; };
    return { over: sec.scrollWidth > sec.clientWidth + 1, ctrl: ['#lsPlay', '#lsSeek', '#lsPick', '#lsBack'].map(ok) };
  });
  assert.equal(r.over, false, '手機沒有橫向捲動'); assert.deepEqual(r.ctrl, [true, true, true, true]);
  if (OUT) await m.page.screenshot({ path: `${OUT}/listen-mobile.png` });
  assert.deepEqual(m.errors, [], `mobile errors:\n${m.errors.join('\n')}`);
} finally { await m.close(); }
console.log('PASS listen: 聽完整混音、暫停、拖進度、快轉、放完重播、回選曲、選這首、合成曲停用、音檔壞掉有訊息、手機版面');

function BA_FMT(sec) { const s = Math.round(sec); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
