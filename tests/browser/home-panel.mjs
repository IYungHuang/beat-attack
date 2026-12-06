// 首頁操作面板：主卡精簡（預備曲目 + DEPLOY 同列、無條紋塊）、機能牌組疊放 ↔ 扇形
// 涵蓋 hover／點擊展開、hover intent 收合、外部點擊、Esc（不誤開設定）、鍵盤 Tab／方向鍵／Enter、
// 熱鍵 B/S/T 直達、觸控兩段式點擊、窄螢幕三張並排、減少動態、三種主題、與主卡／底部列／主題按鈕不重疊
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE, T } from './helpers.mjs';

const rect = (page, q) => page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; }, q);
const isOpen = (page) => page.evaluate(() => document.getElementById('homeDeck').classList.contains('is-open'));
const rot = (page, q) => page.evaluate((q) => { const m = new DOMMatrix(getComputedStyle(document.querySelector(q)).transform); return Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI); }, q);
const overlap = (a, b) => !(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t);
const fresh = async (page, unlock = false) => {
  // 面板的版面與文字以霓虹為準；躁動是海報牆，由 earth-wall 測
  await page.evaluate(() => setTheme('neon'));
  await page.evaluate((u) => { localStorage.clear(); if (u) quickUnlockAll(); if (!$('#trainingModal').hidden) closeTraining(); if (!$('#settingsModal').hidden) closeSettings(); toMenu(); }, unlock);
  await page.waitForSelector('#homeDeck', { state: 'visible' });
  await page.mouse.move(900, 120); await page.waitForTimeout(500);
};
const settle = (page) => page.waitForFunction(() => [...document.querySelectorAll('#homeDeck > .sub-btn')].every((c) => !c.getAnimations().some((a) => a.transitionProperty === 'transform')), null, { timeout: 10000 });
const center = async (page, q) => { const r = await rect(page, q); return [r.l + r.w / 2, r.t + r.h / 2]; };

async function desktopSuite(vp) {
  const g = await launchGame(vp);
  const { page, errors } = g;
  try {
    await fresh(page);
    // 主卡：預備曲目與 DEPLOY 同列、條紋塊移除；面板寬 360-420px、靠左
    assert.equal(await page.$('.hero-stripes'), null, 'striped placeholder removed');
    const sub = await rect(page, '#mHeroTrack'), tag = await rect(page, '#mMatch .tag-live');
    assert.ok(Math.abs((sub.t + sub.b) / 2 - (tag.t + tag.b) / 2) < 8, 'track + DEPLOY on one row');
    const hero = await rect(page, '#mMatch');
    assert.ok(hero.w >= 340 && hero.w <= 430 && hero.l < 60, `panel ${hero.w}px left-aligned`);
    // 疊放：最上層 = 訓練所且徽章可見
    assert.equal(await isOpen(page), false);
    const z = await page.evaluate(() => ['mBuild', 'mShop', 'mTrain'].map((i) => +getComputedStyle(document.getElementById(i)).zIndex));
    assert.ok(z[2] > z[1] && z[1] > z[0], 'train card on top');
    assert.ok(await page.isVisible('#mTrainBadge'));
    assert.equal(await page.textContent('#mTrainBadge'), '新兵特訓');
    assert.equal(await page.isDisabled('#mBuild'), true, 'locked state kept');

    // hover → 扇形 −12/0/+12
    await page.mouse.move(...await center(page, '#mTrain')); await settle(page);
    await page.waitForTimeout(650);
    assert.equal(await isOpen(page), true, 'hover opens');
    await page.mouse.move(...await center(page, '#mTrain')); await page.waitForTimeout(400); await settle(page);
    assert.deepEqual([await rot(page, '#mBuild'), await rot(page, '#mShop'), await rot(page, '#mTrain')].map((r) => Math.round(r / 2) * 2), [-12, 0, 12]);
    assert.equal(await page.evaluate(() => document.getElementById('mTrain').classList.contains('is-hot')), true, 'hovered card hot');
    // 不與主卡文字、底部列、主題按鈕重疊
    const bar = await rect(page, '.menu-bot-hud'), tb = await rect(page, '#btnHomeTheme'), heroR = await rect(page, '#mMatch');
    for (const id of ['#mBuild', '#mShop', '#mTrain']) {
      const r = await rect(page, id);
      assert.ok(!overlap(r, bar), `${id} clear of bottom bar`); assert.ok(!overlap(r, tb), `${id} clear of theme btn`);
      assert.ok(r.t >= heroR.b - 2, `${id} below hero card (${r.t} vs ${heroR.b})`);
      assert.ok(r.l >= 0 && r.r <= vp.width, `${id} on screen`);
    }
    // 離開 → 0.4s 內仍展開，之後收合
    // 剛收合時按 Esc 不該開設定（程式有 450 ms 寬限）。Playwright 的每次呼叫在慢環境要數十～數百毫秒，
    // 收合後才去按 Esc 會超過寬限，所以先在頁面內裝觀察器，deck 一收合就在同一個工作內送出 Esc。
    await page.evaluate(() => { window.__escProbe = new Promise((res) => {
      const el = document.getElementById('homeDeck');
      const mo = new MutationObserver(() => { if (!el.classList.contains('is-open')) { mo.disconnect(); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })); res(true); } });
      mo.observe(el, { attributes: true, attributeFilter: ['class'] });
    }); });
    await page.mouse.move(900, 120);
    await page.waitForTimeout(200); assert.equal(await isOpen(page), true, 'hover intent keeps open');
    // 收合計時器是 setTimeout，慢環境會被長任務延後；不用固定時間斷言，改等到收合（逾時才算失敗）
    await page.waitForFunction(() => !document.getElementById('homeDeck').classList.contains('is-open'), null, { timeout: T(10000) });
    await page.evaluate(() => window.__escProbe);
    assert.equal(await page.isHidden('#settingsModal'), true, 'Esc during collapse does not open settings');
    await settle(page); await page.waitForTimeout(500);

    // 點擊（鍵盤無 hover）：hover 開啟後外部點擊收合
    await page.mouse.move(...await center(page, '#mTrain'));
    await page.waitForFunction(() => document.getElementById('homeDeck').classList.contains('is-open'), null, { timeout: T(4000) });
    await settle(page);
    assert.equal(await isOpen(page), true);
    await page.mouse.click(900, 600);
    assert.equal(await isOpen(page), false, 'outside click collapses');
    await settle(page); await page.waitForTimeout(500);
    // 展開狀態按 Esc：收合且不開設定
    await page.mouse.move(...await center(page, '#mTrain'));
    await page.waitForFunction(() => document.getElementById('homeDeck').classList.contains('is-open'), null, { timeout: T(4000) });
    await settle(page);
    await page.keyboard.press('Escape');
    assert.equal(await isOpen(page), false); assert.equal(await page.isHidden('#settingsModal'), true, 'Esc closes deck not settings');
    // 牌組關著時 Esc 仍開設定（前提「牌組已閒置」＝收合計時與 450 ms 寬限都過了；等到條件成立，不用固定時間）
    await page.mouse.move(900, 120);
    await page.waitForFunction(() => !deckOwnsEsc(), null, { timeout: T(10000) });
    await page.keyboard.press('Escape');
    assert.equal(await page.isHidden('#settingsModal'), false, 'Esc opens settings when deck idle');
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);

    // 點擊進入：展開後點訓練所 → 訓練所彈窗
    await page.mouse.move(...await center(page, '#mTrain'));
    await page.waitForFunction(() => document.getElementById('homeDeck').classList.contains('is-open'), null, { timeout: T(4000) });
    await settle(page);
    await page.mouse.click(...await center(page, '#mTrain'));
    assert.equal(await page.isHidden('#trainingModal'), false, 'click enters training');
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);

    // 鍵盤：解鎖後 Tab 進入自動展開、方向鍵移動、Enter 啟動
    await fresh(page, true);
    // 主卡之後依序是本地雙人、區網多人、每日挑戰（W8／W9b／W10c3 加入），從最後一個模式按鈕 Tab 進牌組
    await page.focus('#mDaily'); await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'mBuild');
    assert.equal(await isOpen(page), true, 'Tab into deck expands');
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'mShop');
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'mBuild', 'arrows wrap');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'mTrain');
    await page.keyboard.press('Escape');
    assert.equal(await isOpen(page), false); assert.equal(await page.isHidden('#settingsModal'), true);
    await page.focus('#mShop'); await page.keyboard.press('Enter');
    assert.equal(await page.isHidden('#shop'), false, 'Enter on card opens shop (not match)');
    assert.equal(await page.isHidden('#songSelect'), true);

    // 熱鍵直達（牌組未展開）
    for (const [k, sel] of [['b', '#build'], ['s', '#shop'], ['t', '#trainingModal']]) {
      await fresh(page, true);
      await page.keyboard.press(k);
      assert.equal(await page.isHidden(sel), false, `hotkey ${k} -> ${sel}`);
      assert.equal(await isOpen(page), false);
    }

    // 從卡片離開首頁就放掉焦點：不靠瀏覽器下一幀才清。否則馬上回首頁時，焦點留在牌組裡，滑鼠移開也不收合
    await fresh(page, true);
    assert.equal(await page.evaluate(() => { const c = document.getElementById('mShop'); c.focus(); c.click(); const left = !document.getElementById('homeDeck').contains(document.activeElement); toMenu(); return left && !document.getElementById('homeDeck').contains(document.activeElement); }), true, 'focus does not stay in the deck after leaving the menu');

    // 三種主題：展開／收合皆正常、hover 卡片邊框為主題色
    for (const t of ['neon', 'dystopia', 'white']) {
      await fresh(page, true);
      await page.evaluate((t) => setTheme(t), t);
      await page.waitForTimeout(T(200)); // 換主題後版面要先套用，才算得準位置
      await page.mouse.move(...await center(page, '#mTrain'));
      await page.waitForFunction(() => document.getElementById('homeDeck').classList.contains('is-open'), null, { timeout: T(4000) }); // 先確實展開，才算下一張的位置
      await page.waitForTimeout(400); await settle(page);
      await page.mouse.move(...await center(page, '#mShop')); await page.waitForTimeout(450); await settle(page);
      const s = await page.evaluate(() => { const c = getComputedStyle(document.getElementById('mShop')); return { hot: document.getElementById('mShop').classList.contains('is-hot'), bc: c.borderTopColor, sh: c.boxShadow, other: +getComputedStyle(document.getElementById('mBuild')).opacity }; });
      assert.ok(s.hot, `${t} shop hot`); assert.ok(s.other < 1, `${t} others dimmed`);
      if (t === 'white') assert.ok(!/0px 0px \d+px/.test(s.sh.replace(/rgba?\([^)]*\)/g, '')), 'white: no glow');
      await page.mouse.move(900, 120);
      await page.waitForFunction(() => !document.getElementById('homeDeck').classList.contains('is-open'), null, { timeout: T(15000) }).catch(() => {});
      assert.equal(await isOpen(page), false, `${t} collapses`);
    }
    assert.deepEqual(errors, []);
  } finally { await g.close(); }
}

await desktopSuite(DESKTOP);
await desktopSuite({ width: 1920, height: 1080 });

// 觸控：第一下展開、第二下進入
{
  const g = await launchGame({ width: 1024, height: 768 }, { contextOptions: { hasTouch: true, isMobile: false } });
  const { page, errors } = g;
  try {
    await fresh(page, true);
    await page.tap('#mTrain');
    assert.equal(await isOpen(page), true, 'first tap expands');
    assert.equal(await page.isHidden('#trainingModal'), true, 'first tap does not enter');
    await page.waitForTimeout(500);
    await page.tap('#mShop');
    assert.equal(await page.isHidden('#shop'), false, 'second tap enters');
    assert.deepEqual(errors, []);
  } finally { await g.close(); }
}

// 窄螢幕（很窄的電腦視窗）：不做扇形，三張並排
// W43 起觸控手機直拿會蓋「請把手機橫過來」、橫放則沿用電腦版（見 phone-landscape.mjs），所以這裡用非觸控的窄視窗測窄版排法
{
  const g = await launchGame(MOBILE);
  const { page, errors } = g;
  try {
    await fresh(page, true);
    const rs = await Promise.all(['#mBuild', '#mShop', '#mTrain'].map((q) => rect(page, q)));
    assert.ok(Math.abs(rs[0].t - rs[2].t) < 2 && rs[0].r <= rs[1].l + 1 && rs[1].r <= rs[2].l + 1, 'side by side');
    assert.ok(rs[2].r <= MOBILE.width, 'fits width');
    assert.equal(await rot(page, '#mTrain'), 0);
    assert.ok(await page.isVisible('#mTrainBadge'));
    await page.click('#mTrain');
    assert.equal(await isOpen(page), false, 'no fan on narrow screens');
    assert.equal(await page.isHidden('#trainingModal'), false, 'single click enters on narrow screens');
    assert.deepEqual(errors, []);
  } finally { await g.close(); }
}

// 減少動態：不旋轉，改淡入
{
  const g = await launchGame(DESKTOP, { contextOptions: { reducedMotion: 'reduce' } });
  const { page, errors } = g;
  try {
    await fresh(page, true);
    await page.mouse.move(...await center(page, '#mTrain'));
    await page.waitForFunction(() => document.getElementById('homeDeck').classList.contains('is-open'), null, { timeout: T(4000) });
    await settle(page);
    assert.equal(await isOpen(page), true);
    assert.deepEqual([await rot(page, '#mBuild'), await rot(page, '#mShop'), await rot(page, '#mTrain')], [0, 0, 0], 'no rotation');
    const an = await page.evaluate(() => getComputedStyle(document.getElementById('mShop')).animationName);
    assert.match(an, /deck-fade/);
    const tp = await page.evaluate(() => getComputedStyle(document.getElementById('mShop')).transitionProperty);
    assert.ok(!/transform/.test(tp), 'no transform transition: ' + tp);
    assert.deepEqual(errors, []);
  } finally { await g.close(); }
}
console.log('home-panel: ok');
