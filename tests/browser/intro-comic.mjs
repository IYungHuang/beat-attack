// 地球篇開場演出（#introComic）：首次點進地球後播放、跳過記住 profile.seenComic 並接人事卡；設定頁重看顯示「關閉」且不重觸發人事卡
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const L = 'beat-attack-proto-v03';
const vis = (page, sel) => page.evaluate((sel) => {
  const el = document.querySelector(sel);
  return !!el && !el.hidden && el.getClientRects().length > 0;
}, sel);

// 1. 首次觸發、跳過記住 seenComic、接人事卡（含 844×390 手機橫放不裁切）
{
  const g = await launchGame({ width: 844, height: 390 });
  const { page } = g;
  try {
    await page.waitForTimeout(T(600));
    assert.equal(await vis(page, '#introComic'), false, 'not shown by itself in tests');

    await page.evaluate(() => openIntroComic({ replay: false, onDone: () => whoCardMaybe() }));
    await page.waitForSelector('#introComic #icSkip', { state: 'visible', timeout: T(5000) });

    const text = await page.textContent('#introComic');
    assert.ok(text.includes('月亮不必祈禱'), 'poem rendered via i18n');
    assert.ok(text.includes('阿哲'), 'mug name rendered via i18n');
    assert.ok(text.includes('跳過'), 'skip button label on first run');

    const box = await page.evaluate(() => {
      const r = document.querySelector('#icSkip').getBoundingClientRect();
      return { t: r.top, b: r.bottom, l: r.left, r: r.right, w: innerWidth, h: innerHeight };
    });
    assert.ok(box.t >= 0 && box.l >= 0 && box.b <= box.h && box.r <= box.w, 'skip button on screen ' + JSON.stringify(box));

    await page.click('#icSkip');
    await page.waitForSelector('#introComic', { state: 'hidden', timeout: T(3000) });
    assert.equal(await page.evaluate(() => profile.seenComic), true, 'seenComic set');
    assert.equal(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).seenComic, L), true, 'seenComic saved');

    await page.waitForSelector('#whoCard', { state: 'visible', timeout: T(3000) });
    await page.click('#whoCardOk');
    await page.waitForSelector('#whoCard', { state: 'hidden', timeout: T(3000) });
  } finally { await g.close(); }
}

// 2. 重看模式（設定頁按鈕）：顯示「關閉」、Escape 可關、不觸發人事卡
{
  const g = await launchGame(DESKTOP);
  const { page } = g;
  try {
    await page.evaluate(() => { profile.seenComic = true; profile.toldWho = true; save(); });
    await page.evaluate(() => openIntroComic({ replay: true }));
    await page.waitForSelector('#introComic #icSkip', { state: 'visible', timeout: T(5000) });
    const btnText = await page.textContent('#icSkip');
    assert.ok(btnText.includes('關閉'), 'close label in replay mode: ' + btnText);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#introComic', { state: 'hidden', timeout: T(3000) });
    await page.waitForTimeout(T(300));
    assert.equal(await vis(page, '#whoCard'), false, 'replay does not re-trigger whoCard');
  } finally { await g.close(); }
}

console.log('intro-comic: ok');
