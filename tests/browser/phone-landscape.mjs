// W43 手機只做橫放：觸控手機橫放時版面寬度設成約 1340（高度約 620），沿用電腦版排法；直拿時蓋「請把手機橫過來」。
// 桌面頁在矮視窗下物件不互相壓（任務單、練手）；電腦（非觸控）不受影響。
import assert from 'node:assert/strict';
import { launchGame } from './helpers.mjs';

const phone = { deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;

// 橫放：版面約 1340×620，沒有請橫放
{
  const g = await launchGame({ width: 844, height: 390 }, { contextOptions: phone });
  const { page } = g;
  try {
    const v = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, cls: document.documentElement.className, hint: getComputedStyle($('#rotateHint')).display }));
    assert.ok(v.w >= 1180 && v.w <= 1400 && v.h >= 560, 'landscape phone lays out like a short desktop ' + JSON.stringify(v));
    assert.equal(v.hint, 'none', 'no rotate hint in landscape');
    assert.ok(/\bphone\b/.test(v.cls) && !/phone-portrait/.test(v.cls));

    // 任務單：桌上物件不互相壓
    await page.evaluate(() => {
      profile.tut1 = profile.tut2 = profile.starter = profile.latencyPrompted = true; profile.wins = 4;
      const all = Object.keys(BA.CONFIG.abil).filter((k) => !BA.CONFIG.abil[k].hex).slice(0, 10);
      profile.owned = Object.fromEntries(all.map((k) => [k, 1])); profile.loadout = all.slice(0, 2); profile.lastSong = 'night'; save(); setTheme('dystopia'); openBuild();
    });
    await page.waitForTimeout(400);
    const R = await page.evaluate(() => Object.fromEntries(['#cardDetail', '#ownedTiles', '#btnStart', '#bBack', '#bTalents', '#petBadge', '.goal-box'].map((q) => { const r = $(q).getBoundingClientRect(); return [q, { left: r.left, right: r.right, top: r.top, bottom: r.bottom }]; })));
    const pairs = [['#btnStart', '#cardDetail'], ['#bTalents', '#cardDetail'], ['#bTalents', '#bBack'], ['#petBadge', '#ownedTiles'], ['#petBadge', '.goal-box'], ['#btnStart', '#bBack']];
    for (const [a, b] of pairs) assert.equal(hit(R[a], R[b]), false, `${a} overlaps ${b}`);
    for (const q of Object.keys(R)) assert.ok(R[q].bottom <= 621 + 2 && R[q].top >= -2, q + ' on screen');
    assert.deepEqual(g.errors, [], 'no errors');
  } finally { await g.close(); }
}

// 直拿：請把手機橫過來
{
  const g = await launchGame({ width: 390, height: 844 }, { contextOptions: phone });
  try {
    const v = await g.page.evaluate(() => ({ w: innerWidth, hint: getComputedStyle($('#rotateHint')).display, text: $('#rotateHint p').textContent }));
    assert.deepEqual(v, { w: 390, hint: 'flex', text: '請把手機橫過來' }, 'portrait phone asks to rotate');
  } finally { await g.close(); }
}

// 電腦（非觸控）：照舊
{
  const g = await launchGame({ width: 1280, height: 800 });
  try {
    const v = await g.page.evaluate(() => ({ w: innerWidth, hint: getComputedStyle($('#rotateHint')).display, phone: document.documentElement.classList.contains('phone') }));
    assert.deepEqual(v, { w: 1280, hint: 'none', phone: false }, 'desktop untouched');
  } finally { await g.close(); }
}
console.log('PASS phone-landscape');
