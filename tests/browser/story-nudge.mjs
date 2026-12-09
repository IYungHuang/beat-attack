// 故事出擊前的「阿哲便條」新手引導（docs/superpowers/specs/2026-12-09-story-tutorial-nudge-design.md）
// 驗證：沒做過教學 1 → 展開行動先出紙條；去練手 → 教學 1；離開教學／教學結束都回辦案桌；
//       做完教學 1 不再攔；「直接上」同一次不再攔；從主選單進教學 1 的結果頁維持原樣。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const fresh = (page) => page.evaluate(() => {
  localStorage.clear();
  profile = freshProfile();
  profile.lastSong = 'practice';
  save();
  window.__BA_STORY_CHART = 'practice';
  window.__BA_STORY_SEED = 777;
});

// Day 1：雙單比對 → 紅線 → 路線 C，然後打開任務卷宗並按「展開行動」
const toLaunch = async (page, { setup = true } = {}) => {
  if (setup) {
    await page.click('#storyHsDocA');
    await page.waitForSelector('#storyPropDialog[open]');
    await page.click('.ledger-row[data-side="L"][data-key="hx09"]');
    await page.click('.ledger-row[data-side="R"][data-key="hx09"]');
    await page.waitForSelector('#storyGoCorkFlow');
    await page.click('#storyGoCorkFlow');
    await page.click('#storyPinCardL');
    await page.click('#storyPinCardR');
    await page.waitForSelector('.tactic-card[data-tid="C"]');
    await page.click('.tactic-card[data-tid="C"]');
    await page.click('#storyBtnPutBack');
    // 籌備 3 選 2（與 story-bridge 相同），之後卷宗才有「展開行動」
    await page.evaluate(() => {
      let st = storyStateOf('earth');
      st = BA.story.performPrep(st, 'radio').state;
      st = BA.story.performPrep(st, 'objD').state;
      profile.story = st;
      save();
    });
  }
  await page.click('#storyHsStrike');
  await page.waitForSelector('#storyLaunchMatch');
  await page.click('#storyLaunchMatch');
};

const openDesk = async (page) => {
  await page.click('#mStory');
  await page.waitForSelector('#storyDesk:not([hidden])', { timeout: T(5000) });
};

const g = await launchGame(DESKTOP);
const { page } = g;
try {
  // 1) 新存檔：展開行動 → 紙條，不開打
  await fresh(page);
  await openDesk(page);
  await toLaunch(page);
  await page.waitForSelector('#storyNudge', { timeout: T(3000) });
  assert.equal(await page.evaluate(() => state.running), false, '紙條出現時不該開打');

  // 2) 去練手 → 教學 1
  await page.click('#storyNudgeGo');
  await page.waitForFunction(() => tut.active && state.kind === 'tut1', null, { timeout: T(8000) });

  // 3) 離開教學 → 回辦案桌
  await page.click('#cExit');
  await page.waitForSelector('#storyDesk:not([hidden])', { timeout: T(5000) });
  assert.equal(await page.evaluate(() => $('#menu').hidden), true, '離開教學應回辦案桌而非主選單');

  // 3b) 暫停（Esc）→「退出」也回辦案桌
  await toLaunch(page, { setup: false });
  await page.waitForSelector('#storyNudge');
  await page.click('#storyNudgeGo');
  await page.waitForFunction(() => tut.active && state.kind === 'tut1', null, { timeout: T(8000) });
  await page.evaluate(() => pauseGame());
  await page.click('#btnQuit');
  await page.waitForSelector('#storyDesk:not([hidden])', { timeout: T(5000) });
  assert.equal(await page.evaluate(() => $('#menu').hidden), true, '暫停退出也應回辦案桌');

  // 4) 再去練手並打完教學 1 → 結果頁「回辦案桌」是主要按鈕
  await toLaunch(page, { setup: false });
  await page.waitForSelector('#storyNudge');
  await page.click('#storyNudgeGo');
  await page.waitForFunction(() => tut.active && state.kind === 'tut1', null, { timeout: T(8000) });
  await page.evaluate(() => finish());
  await page.waitForSelector('#rCta [data-act="desk"]', { timeout: T(5000) });
  assert.equal(await page.evaluate(() => $('#rCta [data-act="desk"]').classList.contains('btn-main')), true);
  assert.equal(await page.evaluate(() => profile.tut1), true);
  await page.click('#rCta [data-act="desk"]');
  await page.waitForSelector('#storyDesk:not([hidden])', { timeout: T(5000) });

  // 5) 做完教學 1：直接開打
  await toLaunch(page, { setup: false });
  await page.waitForFunction(() => state.running === true, null, { timeout: T(8000) });
  assert.equal(await page.evaluate(() => !!document.querySelector('#storyNudge')), false);
  await page.evaluate(() => { stopAll(); toMenu(); });

  // 6) 新存檔、「直接上」→ 開打；同一次再按不再攔
  await page.reload();
  await page.waitForFunction(() => typeof profile !== 'undefined' && !!(window.BA && BA.storyUi), null, { timeout: T(8000) });
  await fresh(page);
  await openDesk(page);
  await toLaunch(page);
  await page.waitForSelector('#storyNudge');
  await page.click('#storyNudgeSkip');
  await page.waitForFunction(() => state.running === true, null, { timeout: T(8000) });
  await page.evaluate(() => { stopAll(); toMenu(); });
  await openDesk(page);
  await toLaunch(page, { setup: false });
  await page.waitForFunction(() => state.running === true, null, { timeout: T(8000) });
  assert.equal(await page.evaluate(() => !!document.querySelector('#storyNudge')), false, '直接上之後同一次不再攔');
  await page.evaluate(() => { stopAll(); toMenu(); });

  // 7) 從主選單進教學 1：結果頁維持「前往教學 2」，沒有「回辦案桌」
  await page.evaluate(() => startTutorial(1));
  await page.waitForFunction(() => tut.active && state.kind === 'tut1', null, { timeout: T(8000) });
  await page.evaluate(() => finish());
  await page.waitForSelector('#rCta [data-act="next"]', { timeout: T(5000) });
  assert.equal(await page.evaluate(() => !!$('#rCta [data-act="desk"]')), false);

  console.log('story-nudge: ok');
} finally {
  await g.browser.close();
}
