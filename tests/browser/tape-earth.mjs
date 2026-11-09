// W40 地球「監視帶」（回放頁）：桌上的監視螢幕顯示螢幕字（案號、曲名、原場分數）、錄影帶標籤寫案號與曲名；
// Enter＝把帶子放進去播（對局畫面蓋錄影帶質感 body.vhs-play）、回選單就拿掉；Esc＝收工；其他主題照舊顯示原本的資訊框。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page } = g;
try {
  const open = (theme) => page.evaluate((theme) => {
    profile.tut1 = profile.tut2 = profile.starter = profile.latencyPrompted = true; save(); setTheme(theme);
    openReplay({ v: 1, chart: 'night', seed: 4821, kind: 'match', loadout: Object.keys(ABIL).slice(0, 2), inputs: [], novaOn: true, nova: 'easy', cfg: BA.cfgHash(), result: { score: 2310, maxCombo: 48, nova: 1980 } });
  }, theme);

  await open('dystopia'); await page.waitForTimeout(200);
  const no = await page.evaluate(() => String(songList().findIndex((c) => c.id === 'night') + 1).padStart(3, '0'));
  const earth = await page.evaluate(() => ({
    osd: $('#rpOsd').innerText.replace(/\s+/g, ' '), osdShown: getComputedStyle($('#rpOsd')).display !== 'none', infoShown: getComputedStyle($('#rpInfo')).display !== 'none',
    tape: $('#rpTape').innerText.replace(/\s+/g, ' ').trim(), tags: ['#rpPlay', '#rpFileLbl', '#rpBack'].map((q) => $(q).dataset.tag).join('|'),
  }));
  assert.ok(earth.osd.includes('CAM 01') && earth.osd.includes('案 ' + no) && earth.osd.includes('夜行') && earth.osd.includes('SCORE 2310'), 'osd ' + earth.osd);
  assert.deepEqual({ ...earth, osd: undefined }, { osd: undefined, osdShown: true, infoShown: false, tape: `案 ${no} 夜行`, tags: '播放|換一卷|收工' }, 'earth tape desk');

  // Enter：放進去播 → 錄影帶質感；回選單拿掉
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => state.playing && document.body.classList.contains('vhs-play'), null, { timeout: 5000 });
  assert.equal(await page.evaluate(() => getComputedStyle($('#vhsOsd')).display), 'block', 'vhs overlay on during playback');
  await page.evaluate(() => toMenu());
  assert.equal(await page.evaluate(() => document.body.classList.contains('vhs-play')), false, 'vhs overlay off after leaving');

  // Esc：收工
  await open('dystopia'); await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => !$('#menu').hidden && $('#replayView').hidden), true, 'Esc back to menu');

  // 霓虹：原本的資訊框，沒有螢幕字與錄影帶
  await open('neon'); await page.waitForTimeout(100);
  const neon = await page.evaluate(() => ({ info: getComputedStyle($('#rpInfo')).display !== 'none', osd: getComputedStyle($('#rpOsd')).display, play: $('#rpPlay').innerText.trim() }));
  assert.deepEqual(neon, { info: true, osd: 'none', play: '播放' }, 'neon untouched');

  assert.deepEqual(g.errors, [], 'no errors');
  console.log('PASS tape-earth');
} finally { await g.close(); }
