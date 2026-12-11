// 地球 Day 1 引導通話（#mentorCall）：非阻斷浮卡、每個節點只播一次、四語文案、橫屏手機上方精簡
// 台詞與配音規格：docs/design/day1-mentor-guide-script.md
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const L = 'beat-attack-proto-v03';
const vis = (page, sel) => page.evaluate((sel) => {
  const el = document.querySelector(sel);
  return !!el && !el.hidden && el.getClientRects().length > 0;
}, sel);

// 1. 模組直接觸發：卡片出現、可關、寫入 profile.mentorSeen 與存檔；四語文案都在
{
  const g = await launchGame(DESKTOP);
  const { page } = g;
  try {
    assert.equal(await vis(page, '#mentorCall'), false, 'hidden at start');

    const i18n = await page.evaluate(() => {
      const out = {};
      ['zh-TW', 'zh-CN', 'en', 'fr'].forEach((lang) => {
        BA.i18n.setLang(lang);
        out[lang] = BA.t('mentor.01.line');
      });
      BA.i18n.setLang('zh-TW');
      return out;
    });
    assert.ok(i18n['zh-TW'].includes('券商案子'), 'zh-TW line');
    assert.ok(i18n['zh-CN'].includes('券商案子'), 'zh-CN line');
    assert.ok(i18n.en.includes('sandbox'), 'en line');
    assert.ok(i18n.fr.includes('bac à sable'), 'fr line');

    await page.evaluate(() => mentorShow('menu'));
    await page.waitForSelector('#mentorCall', { state: 'visible', timeout: T(3000) });
    const txt = await page.textContent('#mentorCall');
    assert.ok(txt.includes('阿哲'), 'speaker name via i18n');
    assert.ok(txt.includes('券商案子'), 'line via i18n');
    // 非阻斷：沒有 modal 語意，背景元素仍可互動
    assert.equal(await page.evaluate(() => document.querySelector('#mentorCall').getAttribute('aria-modal')), null);
    assert.equal(await page.evaluate(() => document.querySelector('#mentorCall').style.pointerEvents), '');

    await page.click('#mentorCall .mc-close');
    await page.waitForSelector('#mentorCall', { state: 'hidden', timeout: T(3000) });
    assert.equal(await page.evaluate(() => profile.mentorSeen.menu), 1, 'seen in memory');
    assert.equal(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).mentorSeen.menu, L), 1, 'seen saved');
  } finally { await g.close(); }
}

// 2. 不重播：同一節點第二次不顯示；不同節點可接力
{
  const g = await launchGame(DESKTOP);
  const { page } = g;
  try {
    await page.evaluate(() => mentorShow('menu'));
    await page.waitForSelector('#mentorCall', { state: 'visible', timeout: T(3000) });
    await page.click('#mentorCall .mc-close');
    await page.waitForSelector('#mentorCall', { state: 'hidden', timeout: T(3000) });

    await page.evaluate(() => mentorShow('menu'));
    await page.waitForTimeout(T(300));
    assert.equal(await vis(page, '#mentorCall'), false, 'menu does not replay');

    await page.evaluate(() => mentorShow('train'));
    await page.waitForSelector('#mentorCall', { state: 'visible', timeout: T(3000) });
    assert.ok((await page.textContent('#mentorCall')).includes('離線沙盒'), 'train line');
  } finally { await g.close(); }
}

// 3. 橫屏手機（844×390）：卡片收在上方、不超出畫面
{
  const g = await launchGame({ width: 844, height: 390 });
  const { page } = g;
  try {
    await page.evaluate(() => mentorShow('desk'));
    await page.waitForSelector('#mentorCall', { state: 'visible', timeout: T(3000) });
    const box = await page.evaluate(() => {
      const r = document.querySelector('#mentorCall .mc-card').getBoundingClientRect();
      return { t: r.top, l: r.left, r: r.right, b: r.bottom, w: innerWidth, h: innerHeight };
    });
    assert.ok(box.t >= 0 && box.l >= 0 && box.r <= box.w && box.b <= box.h, 'inside viewport ' + JSON.stringify(box));
    assert.ok(box.t < box.h * 0.5, 'docked to the top on landscape phones ' + JSON.stringify(box));
  } finally { await g.close(); }
}

// 4. 觸發點：報到人事卡關掉後，主選單播 #1；首次坐 Day 1 辦案桌播 #3
{
  const g = await launchGame(DESKTOP);
  const { page } = g;
  try {
    await page.evaluate(() => { profile.toldWho = false; profile.seenComic = true; profile.mentorSeen = {}; save(); whoCardMaybe(); });
    await page.waitForSelector('#whoCard', { state: 'visible', timeout: T(3000) });
    await page.click('#whoCardOk');
    await page.waitForSelector('#mentorCall', { state: 'visible', timeout: T(4000) });
    assert.ok((await page.textContent('#mentorCall')).includes('名字入檔了'), 'menu line after check-in');

    await page.click('#mentorCall .mc-close');
    await page.evaluate(() => openStoryDesk({ faction: 'earth' }));
    await page.waitForSelector('#mentorCall', { state: 'visible', timeout: T(3000) });
    assert.ok((await page.textContent('#mentorCall')).includes('只夠做三件事'), 'desk line');
  } finally { await g.close(); }
}

// 5. Day 1 流程：比對吻合播 #4、卷宗整備播 #5
{
  const g = await launchGame(DESKTOP);
  const { page } = g;
  try {
    await page.evaluate(() => { profile.mentorSeen = {}; save(); openStoryDesk({ faction: 'earth' }); });
    await page.waitForTimeout(T(400));
    await page.evaluate(() => mentorStop());

    await page.click('#storyHsDocA');
    await page.waitForTimeout(T(250));
    await page.click('.ledger-row[data-side="L"][data-key="hx09"]');
    await page.click('.ledger-row[data-side="R"][data-key="hx09"]');
    await page.waitForSelector('#mentorCall', { state: 'visible', timeout: T(3000) });
    assert.ok((await page.textContent('#mentorCall')).includes('抓到進場時間'), 'compared line');
    await page.evaluate(() => mentorStop());

    await page.click('#storyGoCorkFlow');
    await page.waitForTimeout(T(300));
    await page.click('#storyPinCardL');
    await page.click('#storyPinCardR');
    await page.waitForTimeout(T(250));
    await page.click('.tactic-card[data-tid="A"]');
    await page.waitForTimeout(T(250));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(T(300));
    await page.click('#storyHsStrike');
    await page.waitForSelector('#storyForceStrike', { state: 'visible', timeout: T(3000) });
    await page.click('#storyForceStrike');
    await page.waitForSelector('#mentorCall', { state: 'visible', timeout: T(3000) });
    assert.ok((await page.textContent('#mentorCall')).includes('跳板接通了'), 'prep line');
    const seen = await page.evaluate(() => profile.mentorSeen);
    assert.deepEqual(seen, { desk: 1, compared: 1, prep: 1 }, 'node order recorded');
  } finally { await g.close(); }
}

console.log('mentor-guide: ok');
