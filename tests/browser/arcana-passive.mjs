// 常駐牌翻牌：開局依序翻一次、按下再翻一次，都在牌後面，結束回到左上角固定。純畫面，規則由 match-golden 把關。
// 用法：node tests/browser/arcana-passive.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const SLOW = +(process.env.BA_SLOW || 1);
const g = await launchGame(DESKTOP);
const p = g.page;
const flips = () => p.evaluate(() => window.__flips);
const idle = () => p.waitForFunction(() => !document.querySelector('#arcanaBack .arc-reveal'), null, { timeout: 5000 * SLOW });
try {
  await p.evaluate(() => {
    window.__flips = []; const seen = new WeakSet();
    new MutationObserver(() => document.querySelectorAll('#arcanaBack .arc-reveal').forEach((e) => { if (seen.has(e)) return; seen.add(e); window.__flips.push(e.querySelector('.tt').textContent); })).observe(document.body, { subtree: true, childList: true });
    switchTheme('neon'); profile.loadout = ['FLOW', 'OVERDRIVE', 'HARMONYCALC']; profile.novaLevel = 'hard'; startMatch('full');
  });

  // 開局：兩張常駐牌各翻一次且不重疊，一般牌不翻
  await p.waitForFunction(() => window.__flips.length >= 2, null, { timeout: 15000 * SLOW });
  await idle();
  assert.deepEqual(await flips(), ['舞者', '調律師'], 'passives flip once in loadout order');
  const pinsIn = () => p.evaluate(() => [...document.querySelectorAll('#arcanaPins .arc-pin.in')].map((e) => e.dataset.id).sort());
  assert.deepEqual(await pinsIn(), ['FLOW', 'HARMONYCALC'], 'passive pins stay after the flip');

  // 按下：再翻一次；翻牌中連按不疊圖
  await p.evaluate(() => { useAbility(0); useAbility(0); useAbility(0); });
  await p.waitForSelector('#arcanaBack .arc-reveal', { timeout: 1000 * SLOW });
  assert.equal(await p.locator('#arcanaBack .arc-reveal').count(), 1, 'mashing does not stack flips');
  await idle();
  assert.deepEqual(await flips(), ['舞者', '調律師', '舞者'], 'pressing flips the passive again');
  assert.deepEqual(await pinsIn(), ['FLOW', 'HARMONYCALC'], 'pin stays after pressing');
  await p.evaluate(() => useAbility(0));
  await p.waitForSelector('#arcanaBack .arc-reveal', { timeout: 1000 * SLOW });
  await idle();
  assert.equal((await flips()).length, 4, 'can flip again once finished');

  // 翻牌中換局：舊的排程不能翻進新局
  await p.evaluate(() => { window.__flips = []; profile.loadout = ['GLITCHSIGHT', 'FLOW', 'OVERDRIVE']; startMatch('full'); });
  await p.waitForFunction(() => window.__flips.length >= 1, null, { timeout: 15000 * SLOW });
  await p.evaluate(() => { profile.loadout = ['OVERDRIVE', 'FOG', 'LOCK']; startMatch('full'); window.__flips = []; });
  await p.waitForTimeout(3000 * SLOW);
  assert.deepEqual(await flips(), [], 'a new match cancels flips queued by the old one');
  console.log('arcana-passive OK');
} finally { await g.browser.close(); }
