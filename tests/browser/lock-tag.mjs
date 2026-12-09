// 「完成教學 1·2 解鎖」紙膠帶：案牆掀開前不出現（試玩回報：首頁還沒掀開就浮在空中），掀開後貼在鎖住的牌組／黑市上。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page } = g;
const shown = () => page.evaluate(() => [...document.querySelectorAll('.home-deck .lock-tag')].filter((el) => getComputedStyle(el).display !== 'none').length);
try {
  await page.evaluate(() => { profile.tut1 = false; profile.tut2 = false; renderMenu(); setDeck(false); });
  await page.waitForTimeout(T(300));
  assert.equal(await page.evaluate(() => document.querySelectorAll('.home-deck > .sub-btn:disabled .lock-tag').length), 2, 'two locked items');
  assert.equal(await shown(), 0, 'no tape before the wall is opened');
  await page.evaluate(() => setDeck(true));
  await page.waitForTimeout(T(300));
  if (await page.evaluate(() => deckIsOpen())) assert.equal(await shown(), 2, 'tape on locked items once opened');
  console.log('lock-tag: ok');
} finally { await g.close(); }
