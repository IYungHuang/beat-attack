import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

// W15 起新存檔的選曲畫面預設開在「新手推薦」那首，不是第 0 張；本測試的拖曳／滾輪假設從第 0 張開始，所以先指定上次選的曲目＝第一首
const SETUP = () => { profile.tut1 = true; profile.tut2 = true; profile.starter = true; profile.lastSong = songList()[0].id; save(); renderMenu(); };

const g = await launchGame(DESKTOP);
const { page } = g;
try {
  await page.evaluate(() => localStorage.clear()); await page.reload();

  // ---- 主題切換 ----
  assert.equal(await page.evaluate(() => profile.theme), 'dystopia', 'default theme');
  assert.equal(await page.evaluate(() => document.getElementById('themeCss').disabled), false);
  const cyanD = await page.evaluate(() => BA.art.symbolSvg('★', 'CYAN'));
  await page.click('#btnOpenSettings');
  await page.click('.stg-tab[data-tab="theme"]');
  await page.click('#mTheme [data-theme="neon"]');
  assert.equal(await page.evaluate(() => document.getElementById('themeCss').disabled), true, 'theme.css off in neon');
  const cyanN = await page.evaluate(() => BA.art.symbolSvg('★', 'CYAN'));
  assert.notEqual(cyanD, cyanN, 'art switches to neon palette');
  assert.ok(cyanN.includes('#37e8ff') && !cyanD.includes('#37e8ff'));
  assert.equal(await page.getAttribute('#mTheme [data-theme="neon"]', 'aria-pressed'), 'true');
  await page.click('#stgClose');
  await page.reload();
  assert.equal(await page.evaluate(() => [profile.theme, document.getElementById('themeCss').disabled, BA.artTheme].join()), 'neon,true,neon', 'neon persists after reload');
  await page.click('#btnOpenSettings');
  await page.click('.stg-tab[data-tab="theme"]');
  await page.click('#mTheme [data-theme="dystopia"]');
  assert.equal(await page.evaluate(() => document.getElementById('themeCss').disabled), false);
  await page.click('#stgClose');

  // ---- 選曲：不截切、拖曳阻尼、滾輪 ----
  await page.evaluate(SETUP); await page.click('#mMatch'); await page.waitForSelector('#songSelect:not([hidden])');
  await page.waitForTimeout(500);
  const clipped = await page.evaluate(() => [...document.querySelectorAll('#songSelect .song-card')].filter((c) => {
    if (parseFloat(getComputedStyle(c).opacity) < 0.05) return false;
    const r = c.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth;
  }).length);
  assert.equal(clipped, 0, 'no visible card clipped by viewport');
  const stageOverflow = await page.evaluate(() => getComputedStyle(document.querySelector('#ssStage')).overflow);
  assert.equal(stageOverflow, 'visible', 'stage does not clip cards');

  const box = await page.locator('#ssStage').boundingBox();
  const y = box.y + box.height / 2, x = box.x + box.width / 2;
  // 小幅拖曳：位置為小數（跟手），放開後回彈／吸附到整數
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 50, y, { steps: 5 });
  const mid = await page.evaluate(() => ssPos);
  await page.waitForTimeout(150); await page.mouse.up();
  await page.waitForFunction(() => Math.abs(ssPos) < 0.06);
  assert.equal(await page.evaluate(() => ssIdx), 0, 'small drag snaps back to index 0');
  assert.ok(await page.evaluate(() => Math.abs(ssPos) < 0.06), 'small drag settles near 0');

  // 邊界橡皮筋：第一張再往右拖，位置只移動一小部分並回彈
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 400, y, { steps: 8 });
  const rb = await page.evaluate(() => ssPos);
  await page.mouse.up();
  await page.waitForFunction(() => Math.abs(ssPos) < 0.005);
  assert.equal(await page.evaluate(() => [ssIdx, Math.abs(ssPos) < 0.005 ? 0 : ssPos].join()), '0,0', 'edge bounce returns');

  // 滾輪：一次前進一張，位置為阻尼過渡（非瞬跳）；冷卻內多次滾動不連跳
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, 120);
  const sel1 = await page.evaluate(() => [ssIdx, ssPos]);
  assert.equal(sel1[0], 1, 'wheel advances one card');
  await page.waitForFunction(() => Math.abs(ssPos - 1) < 0.02);
  assert.equal(await page.evaluate(() => ssIdx), 1, 'wheel settles on index 1');
  assert.ok(await page.evaluate(() => Math.abs(ssPos - 1) < 0.02), 'settles on integer');
  await page.mouse.wheel(0, -120); await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => ssIdx), 0, 'wheel up goes back');

  assert.deepEqual(g.errors, []);
  console.log('PASS theme + gesture');
} finally { await g.close(); }
