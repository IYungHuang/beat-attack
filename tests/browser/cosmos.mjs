// W30 開場遠鏡頭：開場蓋住首頁；選天體後拉近、馬賽克、切到該場景；首頁可回到遠景。純畫面。
// 用法：node tests/browser/cosmos.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

// 開場除了片名字標（#239 起：奇點下方片名、上方浮水印）不該有其他可見文字
const nonBrandText = () => {
  const out = [];
  const w = document.createTreeWalker(document.getElementById('cosmos'), NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const el = n.parentElement;
    if (!n.textContent.trim() || el.closest('.cosmos-brand-gate, .cosmos-brand-top') || !el.checkVisibility({ visibilityProperty: true })) continue;
    out.push(n.textContent.trim());
  }
  return out.join(' | ');
};

// 逐格檢查：開場出現之前，首頁不能露出來
const watchLeak = (page) => page.addInitScript(() => {
  window.__leak = [];
  const tick = () => {
    const menu = document.getElementById('menu'), c = document.getElementById('cosmos');
    if (menu && !(c && !c.hidden)) {
      const covered = document.documentElement.classList.contains('cosmos-boot') && getComputedStyle(menu).visibility === 'hidden';
      if (!covered) window.__leak.push(Math.round(performance.now()));
    }
    if (!(c && !c.hidden)) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
const g = await launchGame(DESKTOP, { cosmos: true, beforeGoto: watchLeak });
const p = g.page;
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
const phase = () => p.evaluate(() => $('#cosmos').dataset.phase);
const closed = () => p.waitForFunction(() => $('#cosmos').dataset.phase === 'closed', null, { timeout: T(20000) });
const idle = () => p.waitForFunction(() => $('#cosmos').dataset.phase === 'idle', null, { timeout: T(10000) });
const seen = () => p.evaluate(() => { window.__ph = []; new MutationObserver(() => window.__ph.push($('#cosmos').dataset.phase)).observe($('#cosmos'), { attributes: true, attributeFilter: ['data-phase'] }); });
try {
  await p.waitForFunction(() => document.querySelector('#cosmos') && !document.querySelector('#cosmos').hidden, null, { timeout: T(20000) });
  assert.deepEqual(await p.evaluate(() => window.__leak), [], 'home screen never shows before the opening');
  assert.equal(await p.evaluate(() => document.documentElement.classList.contains('cosmos-boot')), false, 'cover removed once the opening is up');
  // 第一次開場一定停在奇點：沒有文字、沒有音樂，等第一次操作
  await p.waitForFunction(() => document.querySelector('#cosmos') && $('#cosmos').dataset.phase === 'gate', null, { timeout: T(20000) });
  await p.waitForTimeout(T(1200));
  assert.equal(await phase(), 'gate', 'singularity waits');
  assert.equal(await p.evaluate(() => cosmos.music.playing()), false, 'silent before input');
  await p.keyboard.press('Escape');
  assert.equal(await phase(), 'gate', 'Esc does not skip the opening');
  await p.keyboard.press('x');
  await p.waitForFunction(() => $('#cosmos').dataset.phase === 'idle', null, { timeout: T(5000) });
  assert.equal(await p.evaluate(() => $('#cosmos').classList.contains('is-burst')), true, 'burst plays');
  await p.waitForFunction(() => !$('#cosmos').classList.contains('is-burst'), null, { timeout: T(8000) });
  assert.equal(await p.locator('#cosmos .cosmos-body').count(), 3, 'three bodies to pick');
  // 開場除了片名字標（#239 起的奇點片名、上方浮水印）沒有其他文字；放自己的音樂，首頁音樂不插進來
  assert.equal(await p.evaluate(nonBrandText), '', 'no text on the opening besides the title');
  assert.equal(await p.evaluate(() => $('#cosmos .cosmos-brand-top').innerText.replace(/\s+/g, ' ').trim()), 'UMBRA PULSE', 'watermark shows only the title (蝕脈 is a vector mark)');
  await p.waitForFunction(() => cosmos.music.playing(), null, { timeout: T(10000) });
  assert.equal(await p.evaluate(() => !!(menuBgm.audioEl && !menuBgm.audioEl.paused)), false, 'menu music stays off');
  // 開場的選單按鍵不能漏到首頁：C 不換主題，Esc 不關遠景也不開設定
  const before = await p.evaluate(() => profile.theme);
  await p.keyboard.press('c');
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => profile.theme), before);
  assert.equal(await phase(), 'idle', 'opening cannot be dismissed');
  assert.equal(await p.evaluate(() => $('#settingsModal').hidden), true);

  // 鍵盤選月球：完整走過拉近與揭開
  await seen();
  await p.waitForFunction(() => document.querySelector('.cosmos-body.is-sel'));
  const start = await p.evaluate(() => BA.cosmos.BODIES.findIndex((b) => b.theme === profile.theme));
  const steps = (2 - start + 3) % 3;
  for (let i = 0; i < steps; i++) await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Enter');
  await closed();
  // W34b：拉近後先停在最粗的馬賽克，等新場景的畫面非同步讀回（hold），再揭開
  assert.deepEqual(await p.evaluate(() => window.__ph), ['zoom', 'hold', 'reveal', 'closed'], 'zoom, hold, then reveal');
  assert.equal(await p.evaluate(() => profile.theme), 'white', 'moon cuts to the serene scene');
  // 陣營據點首頁：選單按鈕收在據點道具（#btnMenuHub）裡，點開才出現
  assert.ok(await p.locator('#btnMenuHub').isVisible(), 'home menu is usable after');
  assert.equal(await p.evaluate(() => cosmos.music.playing()), false, 'opening music is cut');
  await p.waitForFunction(() => menuBgm.audioEl || menuBgm.timer, null, { timeout: T(5000) });

  // 新存檔第一次進據點會先出人事卡（who-card.mjs 測它）：先報到
  await p.waitForSelector('#whoCard', { state: 'visible', timeout: T(5000) });
  await p.click('#whoCardOk');
  await p.waitForSelector('#whoCard', { state: 'hidden', timeout: T(3000) });
  // 首頁回到遠景，可以 Esc 取消，不換場景
  await p.click('#btnCosmos');
  await idle();
  await p.keyboard.press('Escape');
  assert.equal(await phase(), 'closed');
  assert.equal(await p.evaluate(() => profile.theme), 'white');

  // 滑鼠點地球；連點不會重複切
  await p.click('#btnCosmos');
  await idle();
  // 按鈕跟著漂移的天體走，Playwright 等不到靜止，直接發事件
  const earth = p.locator('.cosmos-body[data-body="earth"]');
  await earth.dispatchEvent('click');
  await earth.dispatchEvent('click');
  await closed();
  assert.equal(await p.evaluate(() => profile.theme), 'dystopia', 'earth cuts to the restless scene');

  // 點環
  await p.click('#btnCosmos');
  await idle();
  await p.locator('.cosmos-body[data-body="ring"]').dispatchEvent('click');
  await closed();
  assert.equal(await p.evaluate(() => profile.theme), 'neon', 'ring cuts to the neon scene');

  // 真的用滑鼠點環上的任何一段：環很長，不能只有一小塊點得到
  for (const k of [0.2, 0.5, 0.8]) {
    await p.evaluate(() => { setTheme('dystopia'); });
    await p.click('#btnCosmos');
    await idle();
    await p.waitForTimeout(T(1600));
    const pt = await p.evaluate((k) => cosmos.ringSample(k), k);
    assert.ok(pt, `ring is on screen at ${k}`);
    await p.mouse.move(pt.x, pt.y);
    await p.waitForFunction(() => document.querySelector('.cosmos-body[data-body="ring"]').classList.contains('is-sel'), null, { timeout: T(3000) });
    await p.mouse.down(); await p.mouse.up();
    await closed();
    assert.equal(await p.evaluate(() => profile.theme), 'neon', `clicking the ring arc at ${k} picks the ring`);
  }

  assert.deepEqual(errors, [], 'no page errors');
  console.log('cosmos OK');
} finally { await g.browser.close(); }

// 瀏覽器擋自動播放（一般使用者的情況）：奇點那一下解鎖音樂，也不算選天體
const g2 = await launchGame(DESKTOP, { cosmos: true, beforeGoto: (page) => page.addInitScript(() => {
  const real = HTMLMediaElement.prototype.play;
  let unlocked = false;
  addEventListener('pointerdown', () => { unlocked = true; }, true);
  addEventListener('keydown', () => { unlocked = true; }, true);
  HTMLMediaElement.prototype.play = function () { return unlocked ? real.call(this) : Promise.reject(new DOMException('blocked', 'NotAllowedError')); };
}) });
const q = g2.page;
const errors2 = [];
q.on('pageerror', (e) => errors2.push(e.message));
const dataset = () => q.evaluate(() => ({ phase: $('#cosmos').dataset.phase, music: $('#cosmos').dataset.music }));
try {
  await q.waitForFunction(() => document.querySelector('#cosmos') && $('#cosmos').dataset.phase === 'gate', null, { timeout: T(20000) });
  assert.equal(await q.evaluate(nonBrandText), '', 'gate has no text besides the title');
  await q.waitForTimeout(T(1500));
  assert.equal((await dataset()).phase, 'gate', 'gate waits for the first input');
  // 奇點那一下點在環上也只解鎖，不算選擇
  await q.mouse.click(1000, 600);
  await q.waitForFunction(() => $('#cosmos').dataset.phase === 'idle', null, { timeout: T(5000) });
  await q.waitForFunction(() => $('#cosmos').dataset.music === 'playing', null, { timeout: T(10000) });
  assert.equal((await dataset()).phase, 'idle', 'first click did not pick a body');
  assert.deepEqual(errors2, [], 'no page errors at the gate');
  console.log('cosmos gate OK');
} finally { await g2.browser.close(); }
