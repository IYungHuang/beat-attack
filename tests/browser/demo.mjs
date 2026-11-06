import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

async function testDemo() {
  console.log('Testing Tactical Diagram Demo Modal Integration...');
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

    // 2. W24：訓練所內有機制圖鑑 #mCodex，圖鑑第一項是核心戰術圖解 #mDemo，點擊開啟 #demoModal
    await page.click('#mCodex');
    await page.waitForSelector('#codexModal:not([hidden])');
    const demoBtn = await page.$('#mDemo');
    assert.ok(demoBtn, '#mDemo button exists in codex');
    assert.ok(await demoBtn.isVisible(), '#mDemo is visible');
    await page.click('#mDemo');
    await page.waitForSelector('#demoModal:not([hidden])');
    assert.equal(await page.evaluate(() => document.querySelector('#demoModal').hidden), false, '#demoModal is visible');

    // 3. 檢查向量戰術圖解展示台與步驟導航
    const diagInfo = await page.evaluate(() => {
      const stage = document.querySelector('#demoDiagramStage');
      const tabs = document.querySelectorAll('.step-tab');
      const cards = document.querySelectorAll('.diag-card');
      return {
        stageExists: !!stage,
        tabsCount: tabs.length,
        cardCount: cards.length,
      };
    });
    assert.ok(diagInfo.stageExists, '#demoDiagramStage element exists');
    assert.equal(diagInfo.tabsCount, 6, '6 step tabs exist for tactical diagrams');
    assert.ok(diagInfo.cardCount > 0, 'vector cards rendered inside diagram stage');

    // 4. 走查 6 個步驟並驗證最後一步按鈕文字；圖解的判定秒數要跟 CONFIG.judge 一致，不得留舊的 300／600 ms
    const judgeSec = await page.evaluate(() => [BA.CONFIG.judge.perfectMs, BA.CONFIG.judge.goodMs].map((ms) => (ms / 1000).toFixed(2)));
    const demoText = () => page.evaluate(() => document.querySelector('#demoModal').textContent);
    for (let i = 0; i < 6; i++) {
      const text = await demoText();
      assert.doesNotMatch(text, /[36]00 ?ms/i, `step ${i + 1} has no stale 300/600 ms timing`);
      if (i === 2) for (const s of judgeSec) assert.ok(text.includes(s), `timing step shows ${s} seconds from CONFIG.judge`);
      if (i === 3) assert.doesNotMatch(text, /右上角 GROOVE|合成器電音/, 'combo step has no stale layout or synth-only wording');
      if (i < 5) {
        await page.click('#btnDemoNext');
        await page.waitForTimeout(50);
      }
    }
    const lastBtnText = await page.evaluate(() => document.querySelector('#btnDemoNext').textContent.trim());
    assert.equal(lastBtnText, '完成教學 · 開始對戰 🚀', 'final step button prompts completion');

    // 點擊最後一步的按鈕，彈窗應自動關閉
    await page.click('#btnDemoNext');
    await page.waitForFunction(() => document.querySelector('#demoModal').hidden);

    // 5. 重新打開，測試 Esc 關閉
    await page.click('#mDemo');
    await page.waitForSelector('#demoModal:not([hidden])');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('#demoModal').hidden);

    // 6. 重新打開，測試點擊背景關閉
    await page.click('#mDemo');
    await page.waitForSelector('#demoModal:not([hidden])');
    // 點擊彈窗左上角背景區塊（避開置中的 .demo-wrap）
    await page.mouse.click(10, 10);
    await page.waitForFunction(() => document.querySelector('#demoModal').hidden);

    // 7. Esc 關圖鑑回訓練所；進入教學 1，點擊步驟 1 的 #tutDemoLink 連結（W24：開機制圖鑑，教學中只看說明）
    await page.keyboard.press('Escape');
    await page.waitForSelector('#trainingModal:not([hidden])');
    assert.equal(await page.evaluate(() => $('#codexModal').hidden), true, 'Esc closes codex back to training');
    await page.click('#mTut1');
    await page.waitForSelector('#cText:not([hidden])');
    const tutLink = await page.$('#tutDemoLink');
    assert.ok(tutLink, '#tutDemoLink exists in TUT1 step 1');
    await tutLink.click();
    await page.waitForSelector('#codexModal:not([hidden])');
    assert.equal(await page.evaluate(() => document.querySelectorAll('#cxList [data-drill]').length), 0, 'no drills from inside a tutorial');
    await page.click('#mDemo');
    await page.waitForSelector('#demoModal:not([hidden])');
    assert.equal(await page.evaluate(() => document.querySelector('#demoModal').hidden), false, 'demo opened from TUT1');
    await page.click('#btnDemoClose');
    await page.waitForFunction(() => document.querySelector('#demoModal').hidden);
    await page.click('#cxClose');
    await page.waitForFunction(() => document.querySelector('#codexModal').hidden && document.querySelector('#trainingModal').hidden);
    assert.equal(await page.evaluate(() => state.mode), 'tut', 'still in tutorial mode after closing demo');

    // 8. 驗證無任何 console 或 page error
    assert.equal(errors.length, 0, 'No errors during demo modal tests: ' + errors.join('; '));
    console.log('Tactical diagram demo tests passed cleanly!');
  } finally {
    await g.close();
  }
}

testDemo().catch((e) => {
  console.error(e);
  process.exit(1);
});
