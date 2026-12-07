// W48 戴森環・工程控制室互動原型 Day 1–4 E2E 驗證
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const launchOpts = { headless: true };
if (process.env.PW_CHROMIUM) launchOpts.executablePath = process.env.PW_CHROMIUM;
const url = pathToFileURL(path.resolve('prototypes/ring-control-prototype.html')).href;

async function assertAllImgsOk(page, tag) {
  await page.waitForFunction(() => [...document.querySelectorAll('img')].filter((i) => i.offsetParent !== null).every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 5000 });
}

async function closeModal(page) {
  await page.click('#btnRingClose');
  await page.waitForFunction(() => !document.getElementById('ringDialog').open);
}

async function run() {
  const browser = await chromium.launch(launchOpts);
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  try {
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('#ringStage');
    await assertAllImgsOk(page, 'ring-desk-d1');
    assert.match(await page.getAttribute('#imgObjD', 'src'), /whiskey-coil\.webp/);

    const dayKeys = [
      [1, 'seg19', 'C', true],
      [2, 'tariff2', 'B', true],
      [3, 'lock3', 'B', true],
      [4, 'gate4', 'C', true],
    ];
    for (const [d, key, tactic, doObjD] of dayKeys) {
      if (d === 3) {
        await assertAllImgsOk(page, 'ring-desk-d3');
        assert.match(await page.getAttribute('#imgObjD', 'src'), /oracle-seal\.webp/);
      }
      await page.click('#modDocA');
      await page.locator(`.ledger-row[data-side="L"][data-key="${key}"]`).first().click();
      await page.locator(`.ledger-row[data-side="R"][data-key="${key}"]`).first().click();
      await page.waitForSelector('#goRouteBoard');
      await page.click('#goRouteBoard');
      await page.click('#nodeL');
      await page.click('#nodeR');
      await page.click(`.tactic-card[data-tid="${tactic}"]`);
      await closeModal(page);

      if (doObjD) {
        await page.click('#modObjD');
        await page.click('#btnRingObjD');
        await page.waitForSelector('#ringObjDMsg .quote-box');
        await closeModal(page);
      }

      if (d === 4) {
        await page.click('#modCrt');
        await page.evaluate(() => {
          const sl = document.getElementById('ringGateSlider');
          sl.value = '30';
          sl.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await page.waitForFunction(() => window.__BA_RING_STATE().flags['orbital-gate-synced-d4'] === true);
        await closeModal(page);
      }

      await page.click('#modStrike');
      const forceBtn = page.locator('#ringForceStrike');
      if (await forceBtn.count()) await forceBtn.click();
      await page.click(`.outcome-btn[data-out="${d === 3 ? 'C' : 'S'}"]`);
      if (d < 4) {
        await page.click('#ringStartNextDay');
        await page.waitForFunction((nxt) => window.__BA_RING_STATE().day === nxt, d + 1);
      } else {
        await page.waitForSelector('#ringFinaleSummary');
      }
    }

    const end = await page.evaluate(() => window.__BA_RING_STATE());
    assert.equal(end.completed, true);
    assert.ok(end.memories.includes('ring-eclipse'));
    assert.equal(end.beliefStates.LUME, 'linked', 'Day 3 斷線應於 Day 4 會見神職重連');
    assert.ok(end.deck.includes('TIMESTOP') && end.deck.includes('MIRROR') && end.deck.includes('REVERSE'));
    await closeModal(page);

    await page.click('#modDeck');
    await page.waitForSelector('.deck-grid .card-item');
    assert.equal(await page.locator('.deck-grid .card-item').count(), 6);
    await assertAllImgsOk(page, 'ring-deck-6');
    await closeModal(page);

    assert.deepEqual(errors, [], `不應產生錯誤:\n${errors.join('\n')}`);
    console.log('PASS ring-story-prototype Day 1-4 E2E + 6 Neon Cards');
  } finally {
    await browser.close();
  }
}

run();
