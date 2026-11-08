import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page, errors } = g;

try {
  await page.evaluate(() => {
    profile.tut1 = true;
    profile.tut2 = true;
    profile.starter = true;
    profile.owned = { FOG: 1, SHIELD: 1 };
    profile.loadout = ['FOG', 'SHIELD'];
    profile.lastSong = 'full'; // W15 Q-T5：預設曲改成新手推薦；固定從第一張卡開始走到 redline
    save();
    setTheme('neon'); // 一般 3D 輪播與牌牆；地球的掛繩／任務單另有測試
    renderMenu();
  });

  // 1. Open song select
  await page.click('#mMatch');
  await page.waitForSelector('#songSelect:not([hidden])');

  // Verify redline is in list
  const songIds = await page.evaluate(() => [...document.querySelectorAll('#songSelect .song-card')].map((c) => c.dataset.id));
  assert.ok(songIds.includes('redline'), 'includes redline tournament chart');

  // Navigate to redline (index 3)
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('ArrowRight');
  }

  const redlineInfo = await page.evaluate(() => {
    const c = document.querySelector('#songSelect .song-card[aria-selected="true"]');
    return {
      id: c.dataset.id,
      title: c.querySelector('.sc-title').textContent.trim(),
      stars: c.querySelector('.sc-stars').textContent.trim(),
      duration: c.querySelector('.sc-dur').textContent.trim(),
      hasImg: !!c.querySelector('.sc-cover img'),
    };
  });

  assert.equal(redlineInfo.id, 'redline');
  assert.equal(redlineInfo.title, '紅線脈衝');
  assert.equal(redlineInfo.stars, '★★★★★', '5 stars difficulty');
  assert.ok(redlineInfo.duration.includes('2:44'), 'duration matches 163.8s: ' + redlineInfo.duration);
  assert.equal(redlineInfo.hasImg, true, '用原曲封面圖');

  // 2. Confirm selection -> Build screen
  await page.click('#ssConfirm');
  await page.waitForSelector('#build:not([hidden])');
  const buildTitle = await page.textContent('#buildSong');
  assert.ok(buildTitle.includes('紅線脈衝'), 'build shows 紅線脈衝');

  // 3. Start Match
  await page.click('#btnStart');
  await page.waitForTimeout(500);

  const matchState = await page.evaluate(() => ({
    running: state.running,
    playing: state.playing,
    chartId: state.chartId,
    bpm: BPM,
    stepTime: STEP,
    totalSteps: TOTAL_STEPS,
    rivalOn: match.sides[1].on,
    sections: song.length,
  }));

  assert.equal(matchState.running, true);
  assert.equal(matchState.playing, true);
  assert.equal(matchState.chartId, 'redline');
  assert.equal(matchState.bpm, 170, '170 BPM high speed');
  assert.equal(matchState.totalSteps, 116 * 16, '116 bars');
  assert.equal(matchState.sections, 13, '13 musical sections');
  assert.equal(matchState.rivalOn, true, 'NOVA active in tournament match');

  // Play for 1.5 seconds to ensure scheduler runs without crash
  await page.waitForTimeout(1500);

  const finalCheck = await page.evaluate(() => ({
    stepIdx,
    hits: match.sides[0].hits,
    misses: match.sides[0].misses,
    playing: state.playing,
  }));

  assert.ok(finalCheck.stepIdx > 5, 'steps scheduled and advancing: ' + finalCheck.stepIdx);
  assert.equal(finalCheck.playing, true);

  const errLogs = errors.filter((e) => !e.includes('Failed to load resource'));
  assert.deepEqual(errLogs, [], 'no runtime console or page errors');

  console.log('PASS redline tournament integration');
} finally {
  await g.close();
}
