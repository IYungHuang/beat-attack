// Tests for Song Preview (B3): playback in song select, card switching, mute toggle, cleanup on exit.
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page } = g;

try {
  await page.evaluate(() => {
    profile.tut1 = true; profile.tut2 = true; profile.starter = true;
    profile.owned = { FOG: 1 }; profile.loadout = ['FOG'];
    profile.bestScores = { full: 5000 }; profile.lastSong = 'full';
    save(); renderMenu();
  });

  // 1. Open song select -> preview starts for initial song ('full')
  await page.click('#mMatch');
  await page.waitForSelector('#songSelect:not([hidden])');
  await page.waitForTimeout(200);

  const p1 = await page.evaluate(() => ({
    running: preview.running,
    chartId: preview.chartId,
    hasGain: !!preview.gainNode,
    gainVal: preview.gainNode ? preview.gainNode.gain.value : 0,
    audioRunning: audio.ctx && audio.ctx.state === 'running',
    mutePressed: document.querySelector('#ssMute').getAttribute('aria-pressed'),
  }));

  assert.equal(p1.running, true, 'preview is running');
  assert.equal(p1.chartId, 'full', 'preview plays full');
  assert.equal(p1.hasGain, true, 'preview gain node created');
  assert.ok(p1.gainVal > 0.05, 'preview gain is positive and audible');
  assert.equal(p1.audioRunning, true, 'AudioContext is running');
  assert.equal(p1.mutePressed, 'false', 'mute button not pressed initially');

  // 2. Switch song via ArrowRight -> switches preview to 'night'
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(200);

  const p2 = await page.evaluate(() => ({
    running: preview.running,
    chartId: preview.chartId,
    dest: audio.dest,
  }));
  assert.equal(p2.running, true, 'preview still running after switch');
  assert.equal(p2.chartId, 'night', 'preview switched to night');

  // 3. Toggle mute via #ssMute click
  await page.click('#ssMute');
  await page.waitForTimeout(150);

  const p3 = await page.evaluate(() => ({
    muted: profile.previewMute,
    pressed: document.querySelector('#ssMute').getAttribute('aria-pressed'),
    gainVal: preview.gainNode ? preview.gainNode.gain.value : 1,
  }));
  assert.equal(p3.muted, true, 'profile.previewMute is true');
  assert.equal(p3.pressed, 'true', '#ssMute aria-pressed is true');
  assert.ok(p3.gainVal < 0.02, 'gain lowered when muted: ' + p3.gainVal);

  // 4. Toggle mute via keyboard 'M'
  await page.keyboard.press('m');
  await page.waitForTimeout(150);

  const p4 = await page.evaluate(() => ({
    muted: profile.previewMute,
    pressed: document.querySelector('#ssMute').getAttribute('aria-pressed'),
    gainVal: preview.gainNode ? preview.gainNode.gain.value : 0,
  }));
  assert.equal(p4.muted, false, 'profile.previewMute restored to false');
  assert.equal(p4.pressed, 'false', '#ssMute aria-pressed is false');
  assert.ok(p4.gainVal > 0.1, 'gain restored when unmuted: ' + p4.gainVal);

  // 5. Exit song select with Escape -> preview stops cleanly
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  const p5 = await page.evaluate(() => ({
    menuVisible: !document.querySelector('#menu').hidden,
    ssHidden: document.querySelector('#songSelect').hidden,
    running: preview.running,
    timer: preview.timer,
    chartId: preview.chartId,
    dest: audio.dest,
  }));
  assert.equal(p5.menuVisible, true, 'returned to menu');
  assert.equal(p5.ssHidden, true, 'songSelect hidden');
  assert.equal(p5.running, false, 'preview stopped');
  assert.equal(p5.timer, null, 'preview timer cleared');
  assert.equal(p5.chartId, null, 'preview chartId cleared');
  assert.equal(p5.dest, null, 'audio.dest restored to null');

  // 6. Enter match through song select -> confirm stops preview and starts clean match
  await page.click('#mMatch');
  await page.waitForSelector('#songSelect:not([hidden])');
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => preview.running), true, 'preview restarted in songSelect');

  await page.click('#ssConfirm');
  await page.waitForSelector('#build:not([hidden])');
  assert.equal(await page.evaluate(() => preview.running), false, 'preview stopped upon confirmation');

  await page.click('#btnStart');
  await page.waitForTimeout(300);

  const p6 = await page.evaluate(() => ({
    stateRunning: state.running,
    previewRunning: preview.running,
    dest: audio.dest,
  }));
  assert.equal(p6.stateRunning, true, 'battle match is running');
  assert.equal(p6.previewRunning, false, 'preview remains stopped in battle');
  assert.equal(p6.dest, null, 'audio.dest remains null in battle');

  assert.deepEqual(g.errors, [], 'no page/console errors:\n' + g.errors.join('\n'));
  console.log('PASS preview');
} finally {
  await g.close();
}
