import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

async function testDemo() {
  console.log('Testing Demo Modal & Video Integration...');
  const g = await launchGame(DESKTOP);
  const { page, errors } = g;

  try {
    // 1. 主選單有戰術訓練所按鈕 #mTrain，點擊開啟訓練所
    await page.waitForSelector('#menu:not([hidden])');
    const trainBtn = await page.$('#mTrain');
    assert.ok(trainBtn, '#mTrain button exists on main menu');
    assert.ok(await trainBtn.isVisible(), '#mTrain is visible');
    await page.click('#mTrain');
    await page.waitForSelector('#trainingModal:not([hidden])');

    // 2. 訓練所內有 #mDemo 按鈕，點擊開啟 #demoModal
    const demoBtn = await page.$('#mDemo');
    assert.ok(demoBtn, '#mDemo button exists in training modal');
    assert.ok(await demoBtn.isVisible(), '#mDemo is visible');
    await page.click('#mDemo');
    await page.waitForSelector('#demoModal:not([hidden])');
    assert.equal(await page.evaluate(() => document.querySelector('#demoModal').hidden), false, '#demoModal is visible');

    // 3. 檢查 video 元素
    const videoInfo = await page.evaluate(() => {
      const v = document.querySelector('#demoVideo');
      return {
        exists: !!v,
        src: v.getAttribute('src'),
        paused: v.paused,
        loop: v.loop,
        controls: v.controls,
      };
    });
    assert.ok(videoInfo.exists, '#demoVideo element exists');
    assert.equal(videoInfo.src, 'assets/demo.webm', 'video src points to assets/demo.webm');
    assert.equal(videoInfo.loop, true, 'video has loop enabled');
    assert.equal(videoInfo.controls, true, 'video has controls enabled');

    // 4. 點擊 #btnDemoClose 關閉
    await page.click('#btnDemoClose');
    await page.waitForFunction(() => document.querySelector('#demoModal').hidden);
    assert.equal(await page.evaluate(() => document.querySelector('#demoVideo').paused), true, 'video paused after close');

    // 5. 重新打開，測試 Esc 關閉
    await page.click('#mDemo');
    await page.waitForSelector('#demoModal:not([hidden])');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('#demoModal').hidden);
    assert.equal(await page.evaluate(() => document.querySelector('#demoVideo').paused), true, 'video paused after Esc');

    // 6. 重新打開，測試點擊背景關閉
    await page.click('#mDemo');
    await page.waitForSelector('#demoModal:not([hidden])');
    // 點擊彈窗左上角背景區塊（避開置中的 .demo-wrap）
    await page.mouse.click(10, 10);
    await page.waitForFunction(() => document.querySelector('#demoModal').hidden);

    // 7. 進入教學 1，點擊步驟 1 的 #tutDemoLink 連結
    await page.click('#mTut1');
    await page.waitForSelector('#cText:not([hidden])');
    const tutLink = await page.$('#tutDemoLink');
    assert.ok(tutLink, '#tutDemoLink exists in TUT1 step 1');
    await tutLink.click();
    await page.waitForSelector('#demoModal:not([hidden])');
    assert.equal(await page.evaluate(() => document.querySelector('#demoModal').hidden), false, 'demo opened from TUT1');
    await page.click('#btnDemoClose');
    await page.waitForFunction(() => document.querySelector('#demoModal').hidden);
    assert.equal(await page.evaluate(() => state.mode), 'tut', 'still in tutorial mode after closing demo');

    // 8. 驗證無任何 console 或 page error
    assert.equal(errors.length, 0, 'No errors during demo modal tests: ' + errors.join('; '));
    console.log('Demo tests passed cleanly!');
  } finally {
    await g.close();
  }
}

testDemo().catch((e) => {
  console.error(e);
  process.exit(1);
});
