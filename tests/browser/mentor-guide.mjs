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
    // 原生 modal dialog 在 top layer：卡片要掛進 dialog 才看得到、× 才點得到
    const stack4 = await page.evaluate(() => {
      const host = document.getElementById('mentorCall');
      const b = host.querySelector('.mc-close');
      const r = b.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { parent: host.parentElement.id, closeTop: top && top.className, dialogOpen: !!document.querySelector('#storyPropDialog[open]') };
    });
    assert.equal(stack4.parent, 'storyPropDialog', 'card mounts inside the open modal');
    assert.equal(stack4.closeTop, 'mc-close', 'close button is hit-testable above the backdrop');
    assert.equal(stack4.dialogOpen, true, 'papers dialog still open');
    await page.click('#mentorCall .mc-close');
    await page.waitForSelector('#mentorCall', { state: 'hidden', timeout: T(3000) });
    assert.equal(await page.evaluate(() => document.getElementById('mentorCall').parentElement === document.body), true, 'card returns to body after close');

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
    const stack5 = await page.evaluate(() => {
      const host = document.getElementById('mentorCall');
      const b = host.querySelector('.mc-close');
      const r = b.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { parent: host.parentElement.id, closeTop: top && top.className, dialogOpen: !!document.querySelector('#storyPropDialog[open]') };
    });
    assert.equal(stack5.parent, 'storyPropDialog', 'prep card mounts inside the open modal');
    assert.equal(stack5.closeTop, 'mc-close', 'prep close button is hit-testable above the backdrop');
    assert.equal(stack5.dialogOpen, true, 'prep dialog still open');
    await page.click('#mentorCall .mc-close');
    await page.waitForSelector('#mentorCall', { state: 'hidden', timeout: T(3000) });
    assert.equal(await page.evaluate(() => document.getElementById('mentorCall').parentElement === document.body), true, 'prep card returns to body after close');
    const seen = await page.evaluate(() => profile.mentorSeen);
    assert.deepEqual(seen, { desk: 1, compared: 1, prep: 1 }, 'node order recorded');
  } finally { await g.close(); }
}

// 6. #2 練手語音（真實 startTutorial(1) 路徑）：hideScreens() 之後才播，且桌機靠右下不擋教學面板
{
  const g = await launchGame(DESKTOP);
  const { page } = g;
  try {
    await page.evaluate(() => { profile.mentorSeen = {}; save(); startTutorial(1); });
    await page.waitForSelector('#mentorCall', { state: 'visible', timeout: T(3000) });
    assert.ok((await page.textContent('#mentorCall')).includes('離線沙盒'), 'train line via startTutorial(1)');
    const layout = await page.evaluate(() => {
      const host = document.getElementById('mentorCall');
      const r = host.querySelector('.mc-card').getBoundingClientRect();
      return { isRight: host.classList.contains('is-right'), l: r.left, r: r.right, w: innerWidth, seen: profile.mentorSeen.train };
    });
    assert.equal(layout.isRight, true, 'train card docks right on desktop');
    assert.ok(layout.l > layout.w * 0.5 && layout.r <= layout.w, 'card positioned on right half ' + JSON.stringify(layout));
    assert.equal(layout.seen, 1, 'train marked seen');
    await page.click('#mentorCall .mc-close');
    await page.waitForSelector('#mentorCall', { state: 'hidden', timeout: T(3000) });
  } finally { await g.close(); }
}

// 7. #6 結算語音與首次自動存檔便條（#saveTold）互斥：通話中不顯示便條，通話結束後才出現
{
  const g = await launchGame(DESKTOP);
  const { page } = g;
  try {
    await page.evaluate(() => {
      profile.toldSave = false;
      profile.mentorSeen = {};
      save();
      show('#results');
      mentorShow('pass');
    });
    await page.waitForSelector('#mentorCall', { state: 'visible', timeout: T(3000) });
    assert.ok((await page.textContent('#mentorCall')).includes('開戶底檔'), 'pass line shown');
    await page.waitForTimeout(T(950));
    assert.equal(await vis(page, '#saveTold'), false, 'saveTold stays hidden while mentorCall is open');

    await page.click('#mentorCall .mc-close');
    await page.waitForSelector('#mentorCall', { state: 'hidden', timeout: T(3000) });
    await page.waitForSelector('#saveTold', { state: 'visible', timeout: T(3000) });
    assert.equal(await vis(page, '#saveTold'), true, 'saveTold appears after mentorCall dismisses');
  } finally { await g.close(); }
}

// 8. Day 2–6：15 個節點四語文案齊全、Day 4 結算起全面交由林微（耳機）接手
{
  const g = await launchGame(DESKTOP);
  const { page } = g;
  try {
    const check = await page.evaluate(() => {
      const ids = [
        'd2_desk', 'd2_pass', 'd2_evade',
        'd3_desk', 'd3_pass', 'd3_evade',
        'd4_desk', 'd4_pass', 'd4_evade',
        'd5_desk', 'd5_pass', 'd5_evade',
        'd6_desk', 'd6_pass', 'd6_evade',
      ];
      const langs = ['zh-TW', 'zh-CN', 'en', 'fr'];
      const missing = [];
      const speakers = {};
      for (const id of ids) {
        const node = BA.mentorGuide.NODES[id];
        if (!node) { missing.push('node:' + id); continue; }
        speakers[id] = node.speaker;
        for (const lang of langs) {
          BA.i18n.setLang(lang);
          const v = BA.t(node.key);
          if (!v || v === node.key) missing.push(`${lang}:${node.key}`);
        }
      }
      BA.i18n.setLang('zh-TW');
      return { missing, speakers };
    });
    assert.deepEqual(check.missing, [], 'all 15 Day 2-6 nodes translated in 4 languages');
    assert.equal(check.speakers.d4_desk, 'azhe', 'Day 4 desk is still Azhe');
    for (const id of ['d4_pass', 'd4_evade', 'd5_desk', 'd5_pass', 'd5_evade', 'd6_desk', 'd6_pass', 'd6_evade']) {
      assert.equal(check.speakers[id], 'linwei', `${id} handed off to Lin Wei after Day 4`);
    }
  } finally { await g.close(); }
}

// 9. Day 2–6 開桌簡報、下班／完結不誤播、清晨承接彈窗關閉觸發、戴森環／月球篇不誤播
{
  const g = await launchGame(DESKTOP);
  const { page } = g;
  try {
    // Day 2 正常開桌 → 播 d2_desk（阿哲）
    await page.evaluate(() => {
      profile.mentorSeen = {};
      profile.story = { ...BA.story.normalize(null, 'earth'), day: 2, phase: 'duty' };
      save();
      openStoryDesk({ faction: 'earth' });
    });
    await page.waitForSelector('#mentorCall', { state: 'visible', timeout: T(3000) });
    const d2Txt = await page.textContent('#mentorCall');
    assert.ok(d2Txt.includes('阿哲') && d2Txt.includes('L.C.'), 'Day 2 desk Azhe line');
    await page.click('#mentorCall .mc-close');
    await page.waitForSelector('#mentorCall', { state: 'hidden', timeout: T(3000) });

    // Day 5 下班空檔（offduty）不播 d5_desk
    await page.evaluate(() => {
      profile.story = { ...BA.story.normalize(null, 'earth'), day: 5, phase: 'offduty' };
      save();
      openStoryDesk({ faction: 'earth' });
    });
    await page.waitForTimeout(T(350));
    assert.equal(await vis(page, '#mentorCall'), false, 'offduty does not trigger desk call');

    // Day 5 清晨承接彈窗關閉（點 #storyStartNextDay）→ 才播 d5_desk（林微）
    await page.evaluate(() => {
      const st5 = { ...BA.story.normalize(null, 'earth'), day: 5, phase: 'duty' };
      profile.story = st5;
      save();
      openStoryDesk({
        faction: 'earth',
        afterResult: { outcome: 'S', meta: { day: 4 }, res: { ok: true, state: st5, nextDay: 5, outcome: 'S', hook: '測試承接' } },
      });
    });
    await page.waitForSelector('#storyStartNextDay', { state: 'visible', timeout: T(3000) });
    assert.equal(await vis(page, '#mentorCall'), false, 'd5_desk waits while morning hook modal is open');
    await page.click('#storyStartNextDay');
    await page.waitForSelector('#mentorCall', { state: 'visible', timeout: T(3000) });
    const d5Txt = await page.textContent('#mentorCall');
    assert.ok(d5Txt.includes('林微') && d5Txt.includes('M-FRAG-04'), 'Day 5 desk Lin Wei line after morning hook');
    await page.click('#mentorCall .mc-close');
    await page.waitForSelector('#mentorCall', { state: 'hidden', timeout: T(3000) });

    // 戴森環／月球篇開桌不誤播地球引導通話
    await page.evaluate(() => {
      profile.mentorSeen = {};
      profile.storyFactions = {
        ring: { ...BA.story.normalize(null, 'ring'), day: 2, phase: 'duty' },
        moon: { ...BA.story.normalize(null, 'moon'), day: 2, phase: 'duty' },
      };
      save();
      openStoryDesk({ faction: 'ring' });
    });
    await page.waitForTimeout(T(350));
    assert.equal(await vis(page, '#mentorCall'), false, 'ring desk never plays earth mentor call');
    await page.evaluate(() => openStoryDesk({ faction: 'moon' }));
    await page.waitForTimeout(T(350));
    assert.equal(await vis(page, '#mentorCall'), false, 'moon desk never plays earth mentor call');
  } finally { await g.close(); }
}

console.log('mentor-guide: ok');
