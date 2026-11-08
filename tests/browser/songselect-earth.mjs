// W35 地球（躁動）選曲：掛繩上的舊案。每首歌是一張檔案頁＋照片，用曬衣夾夾在下垂的繩子上。
// 只是外觀：選取、鍵盤、拖曳、確認都沿用 songselect.mjs 測過的輪播，這裡只測掛繩版的幾何與地球用語。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE } from './helpers.mjs';

const SETUP = () => {
  profile.tut1 = true; profile.tut2 = true; profile.starter = true; profile.latencyPrompted = true;
  profile.owned = { FOG: 1 }; profile.loadout = ['FOG'];
  profile.bestScores = { full: 4820 }; profile.lastSong = 'full'; profile.novaLevel = 'normal';
  save(); setTheme('dystopia'); renderMenu();
};
const settle = (page) => page.waitForFunction(() => !ssRaf, null, { timeout: 5000 });

for (const [label, vp] of [['desktop', DESKTOP], ['mobile', MOBILE]]) {
  const g = await launchGame(vp);
  const { page } = g;
  try {
    await page.evaluate(SETUP);
    await page.evaluate(() => openSongSelect()); await settle(page);

    // 地球用語：標題、確認、返回換字；按鍵說明藏起來
    const words = await page.evaluate(() => ({
      title: $('#songSelect .title .w-earth').offsetParent !== null, def: $('#songSelect .title .w-def').offsetParent !== null,
      ok: $('#ssConfirm').innerText.trim(), back: $('#ssBack').innerText.trim(), hint: $('#songSelect .hint').offsetParent !== null,
    }));
    assert.deepEqual(words, { title: true, def: false, ok: '接這單', back: '收工', hint: false }, label + ' earth words');

    // 每張可見的卡片都掛在繩上：卡片頂端（旋轉前）落在繩子的拋物線上
    const geo = await page.evaluate(() => {
      const st = $('#ssStage'), sr = st.getBoundingClientRect(), cs = getComputedStyle(st);
      const top = parseFloat(cs.getPropertyValue('--rope-top')), sag = parseFloat(cs.getPropertyValue('--sag')) + (parseFloat(st.style.getPropertyValue('--rope-wob')) || 0);
      const ropeY = (x) => { const u = (x - sr.left - sr.width / 2) / (sr.width / 2); return sr.top + top + sag * (1 - u * u); };
      return [...document.querySelectorAll('.song-card')].filter((c) => getComputedStyle(c).visibility !== 'hidden' && +getComputedStyle(c).opacity > 0.05).map((c) => {
        const m = new DOMMatrix(getComputedStyle(c).transform), x = sr.left + sr.width / 2 + m.e, y = c.offsetTop + sr.top + m.f; // 頂端中點（transform-origin）
        return { id: c.dataset.id, x: Math.round(x), dy: Math.round(y - ropeY(x)), in: x > sr.left && x < sr.right, has3d: !m.is2D };
      }).filter((p) => p.in);
    });
    assert.ok(geo.length >= 1, label + ' some cards on the rope');
    for (const p of geo) {
      assert.ok(p.dy <= 0 && p.dy >= -16, `${label} ${p.id} hangs on the rope (top ${p.dy}px from rope)`);
      assert.equal(p.has3d, false, `${label} ${p.id} flat, no 3D tilt`);
    }

    // 結案章只蓋在打過的單上；曬衣夾在每張卡片上
    const marks = await page.evaluate(() => ({
      stamped: [...document.querySelectorAll('.song-card')].filter((c) => c.querySelector('.sc-stamp')).map((c) => c.dataset.id),
      stampShown: getComputedStyle(document.querySelector('#sc-full .sc-stamp')).display !== 'none',
      pin: getComputedStyle(document.querySelector('#sc-full'), '::after').backgroundImage.includes('svg'),
      spare: [...document.querySelectorAll('#ssList .ss-pin')].filter((p) => getComputedStyle(p).display !== 'none' && !p.classList.contains('far')).length > 0,
      objects: ['#ssConfirm', '#ssListen', '#ssMute', '#ssBack'].map((q) => getComputedStyle($(q), '::before').backgroundImage.includes('earth-desk')).join(),
      tags: ['#ssConfirm', '#ssListen', '#ssMute'].map((q) => getComputedStyle($(q), '::after').content).join('|'), // 紙膠帶標籤：看得懂每樣東西做什麼
    }));
    assert.deepEqual(marks, { stamped: ['full'], stampShown: true, pin: true, spare: true, objects: 'true,true,true,true', tags: label === 'desktop' ? '"接單  ⏎"|"聽整首  L"|"試聽 開  M"' : '"接單"|"聽整首"|"試聽 開"' }, label + ' stamp + pins + desk objects');

    // 換一首：選取移動，繩子上的位置跟著換
    await page.click('#ssNext'); await settle(page);
    assert.equal(await page.evaluate(() => document.querySelector('.song-card[aria-selected="true"]').dataset.id), 'night');
    const center = await page.evaluate(() => { const st = $('#ssStage').getBoundingClientRect(), c = document.querySelector('.song-card[aria-selected="true"]'); return Math.round(new DOMMatrix(getComputedStyle(c).transform).e); });
    assert.equal(center, 0, label + ' selected card centred');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, label + ' no page overflow');

    // 單擺：換歌時夾著的紙因慣性盪起來，之後衰減；平常有微風，不會完全靜止
    const swing = await page.evaluate(async () => {
      const sw = () => Math.abs(parseFloat(document.querySelector('.song-card[aria-selected="true"]').style.getPropertyValue('--sw')) || 0);
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      ssMove(1); let peak = 0;
      for (let k = 0; k < 40; k++) { peak = Math.max(peak, sw()); await wait(20); }
      await wait(3500); let late = 0, moving = 0, prev = null;
      for (let k = 0; k < 40; k++) { const v = parseFloat(document.querySelector('.song-card[aria-selected="true"]').style.getPropertyValue('--sw')) || 0; late = Math.max(late, Math.abs(v)); if (prev !== null && v !== prev) moving++; prev = v; await wait(25); }
      return { peak, late, moving, rope: $('#ssStage').style.getPropertyValue('--rope-wob') !== '' };
    });
    assert.ok(swing.peak > 3, `${label} pages swing when the rope moves (peak ${swing.peak.toFixed(1)}°)`);
    assert.ok(swing.late < swing.peak / 2, `${label} swing dies down (late ${swing.late.toFixed(1)}° vs peak ${swing.peak.toFixed(1)}°)`);
    assert.ok(swing.moving > 10 && swing.rope, `${label} breeze keeps it alive`);
    await page.evaluate(() => ssMove(-1)); await settle(page);

    // 其他主題不受影響：沒有繩子、沒有章
    await page.evaluate(() => { setTheme('neon'); openSongSelect(); }); await settle(page);
    const neon = await page.evaluate(() => ({ pins: getComputedStyle(document.querySelector('.ss-pin')).display, rope: getComputedStyle($('#ssStage'), '::before').backgroundImage, stamp: getComputedStyle(document.querySelector('#sc-full .sc-stamp')).display, ok: $('#ssConfirm').innerText.trim() }));
    assert.deepEqual(neon, { pins: 'none', rope: 'none', stamp: 'none', ok: '選這首' }, label + ' neon untouched');

    assert.deepEqual(g.errors, [], label + ' no errors');
    console.log('PASS earth ' + label);
  } finally { await g.close(); }
}

// 減少動態：不跑擺動
{
  const g = await launchGame(DESKTOP, { beforeGoto: (p) => p.emulateMedia({ reducedMotion: 'reduce' }) });
  try {
    await g.page.evaluate(SETUP);
    await g.page.evaluate(() => openSongSelect()); await g.page.waitForTimeout(600);
    await g.page.evaluate(() => ssMove(1)); await g.page.waitForTimeout(600);
    assert.equal(await g.page.evaluate(() => [ssSwing.raf, document.querySelector('.song-card').style.getPropertyValue('--sw')].join('|')), '0|', 'reduced: no swing');
    assert.deepEqual(g.errors, []);
    console.log('PASS earth reduced');
  } finally { await g.close(); }
}
