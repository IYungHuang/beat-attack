// W46 地球篇 Day 1–4 桌面查案互動原型（prototypes/earth-desktop-prototype.html）端對端瀏覽器測試
// 驗證：file:// 直開、Day 1→4 單一真相源 BA.story 驅動、B 級殘頁動態遮罩＋CRT 補齊、
//       卡牌解鎖便利貼與卡圖載入、Day 4 路線 B＋C 信念斷線與阻擋、環／月球陣營解鎖、零控制台錯誤。
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { DESKTOP, launchOptions } from './helpers.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PROTO_URL = pathToFileURL(path.join(root, 'prototypes/earth-desktop-prototype.html')).href;

async function assertAllLoadedImgsOk(page, label) {
  await page.waitForFunction(() => {
    const imgs = [...document.querySelectorAll('img')].filter((el) => el.offsetParent !== null);
    return imgs.every((img) => img.complete);
  }, { timeout: 3000 });
  const bad = await page.evaluate(() => {
    const imgs = [...document.querySelectorAll('img')].filter((el) => el.offsetParent !== null);
    return imgs.filter((img) => !img.complete || img.naturalWidth <= 0).map((img) => img.getAttribute('src'));
  });
  assert.deepEqual(bad, [], `${label}: 圖片載入失敗: ${bad.join(', ')}`);
}

async function closeDialog(page) {
  const btn = page.locator('#btnPutBack');
  if (await btn.isVisible()) await btn.click();
  await page.waitForFunction(() => !document.getElementById('propDialog').open);
}

async function doCompare(page, key) {
  await page.click('#hsDocA');
  await page.waitForSelector(`.ledger-row[data-side="L"][data-key="${key}"]`);
  await page.locator(`.ledger-row[data-side="L"][data-key="${key}"]`).first().click();
  await page.locator(`.ledger-row[data-side="R"][data-key="${key}"]`).first().click();
  await page.waitForSelector('#paperLeft .stamp-match');
}

async function doCorkAndTactic(page, tacticId) {
  const flowBtn = page.locator('#goCorkFlow');
  if (await flowBtn.isVisible()) {
    await flowBtn.click();
  } else {
    await page.click('#hsCork');
  }
  await page.waitForSelector('#pinCardL');
  await page.click('#pinCardL');
  await page.click('#pinCardR');
  await page.waitForSelector(`#tacticWrap .tactic-card[data-tid="${tacticId}"]`);
  await page.click(`#tacticWrap .tactic-card[data-tid="${tacticId}"]`);
  await closeDialog(page);
}

async function tuneRadio(page, freqStr) {
  await page.click('#hsRadio');
  await page.waitForSelector('#freqSlider');
  await page.evaluate((val) => {
    const sl = document.getElementById('freqSlider');
    sl.value = val;
    sl.dispatchEvent(new Event('input', { bubbles: true }));
  }, freqStr);
  await page.waitForSelector('#radioMsg .paper-quote');
  await closeDialog(page);
}

async function run() {
  const browser = await chromium.launch(launchOptions());
  const context = await browser.newContext({ viewport: DESKTOP });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });

  try {
    await page.goto(PROTO_URL);
    await page.waitForSelector('#hsStrike');
    await assertAllLoadedImgsOk(page, 'initial-desk');

    const init = await page.evaluate(() => ({
      hasStory: !!(window.BA && BA.story && BA.MISSIONS && BA.MISSIONS.earth),
      st: window.__BA_PROTO_STATE(),
    }));
    assert.equal(init.hasStory, true, '原型必須載入 BA.story 與 BA.MISSIONS.earth');
    assert.equal(init.st.day, 1);
    assert.equal(init.st.power, 3);
    assert.deepEqual(init.st.unlockedFactions, ['earth']);

    // ---- 情境 1：Day 1 → Day 4 完整通關（含 Day 2 B 級遮罩＋CRT 補齊＋人物交付 3 張牌）----
    // Day 1：比對 hx09 → 紅線＋路線 A → 短波 87.4 → 老周便條 8F-3A-9C → 出擊檢查參數轉譯 → 結算 S
    await doCompare(page, 'hx09');
    await doCorkAndTactic(page, 'A');
    await tuneRadio(page, '87.4');

    await page.click('#hsObjD');
    await page.waitForSelector('[data-ok="true"]');
    await page.click('[data-ok="true"]');
    await page.waitForSelector('#objDMsg .paper-quote-light');
    await closeDialog(page);

    await page.click('#hsStrike');
    await page.waitForSelector('#paramStrip');
    const stripD1 = await page.textContent('#paramStrip');
    assert.match(stripD1, /起手能量：60/);
    assert.match(stripD1, /鐵壁首擊免疫/);
    await page.click('.outcome-btn[data-out="S"]');
    await page.waitForSelector('#startNextDay');
    await page.click('#startNextDay');
    await page.waitForFunction(() => window.__BA_PROTO_STATE().day === 2);

    // Day 2：比對 addr44b → 紅線＋路線 C → 短波 91.2（解鎖 DECOY 並檢查牌盒卡圖）→ 接見小滿 → 結算 B（故意留殘頁測試 Day 3 遮罩）
    await doCompare(page, 'addr44b');
    await doCorkAndTactic(page, 'C');
    await tuneRadio(page, '91.2');

    await page.click('#hsDeck');
    await page.waitForSelector('.deck-grid .card-item');
    await assertAllLoadedImgsOk(page, 'deck-d2');
    const deckTextD2 = await page.textContent('#propStage');
    assert.match(deckTextD2, /12 毫秒/);
    await closeDialog(page);

    await page.click('#hsObjD');
    await page.waitForSelector('#btnObjDAction');
    await page.click('#btnObjDAction');
    await page.waitForSelector('#objDMsg .paper-quote-light');
    await closeDialog(page);

    await page.click('#hsStrike');
    await page.waitForSelector('.outcome-btn[data-out="B"]');
    await page.click('.outcome-btn[data-out="B"]');
    await page.waitForSelector('#startNextDay');
    await page.click('#startNextDay');
    await page.waitForFunction(() => window.__BA_PROTO_STATE().day === 3);

    // Day 3 即使昨晚 B 級仍回復滿 3 顆燈泡
    assert.equal(await page.locator('#bulbGroup .bulb.on').count(), 3, 'Day 3 必須恢復完整 3 格夜班時段');
    await assertAllLoadedImgsOk(page, 'desk-d3');

    // Day 3 先看紙本 A：應顯示 Day 2 B 級遮罩 ██████ 與小滿抄單標記
    await page.click('#hsDocA');
    await page.waitForSelector('#paperLeft');
    const d3PaperBefore = await page.textContent('#paperLeft');
    assert.match(d3PaperBefore, /██████/, 'Day 2 B 級殘頁應遮罩 Day 3 部分批次編碼');
    assert.match(d3PaperBefore, /小滿抄單/, '曾接見小滿應顯示港口抄單註記');
    await page.locator('.ledger-row[data-side="L"][data-key="seg42"]').first().click();
    await page.locator('.ledger-row[data-side="R"][data-key="seg42"]').first().click();
    await page.waitForSelector('#paperLeft .stamp-match');
    await doCorkAndTactic(page, 'C');

    // Day 3 行動 ② 黑市老電工解鎖 OVERDRIVE
    await page.click('#hsObjD');
    await page.waitForSelector('#btnObjDAction');
    await page.click('#btnObjDAction');
    await page.waitForSelector('#objDMsg .sticky-note');
    await closeDialog(page);

    // Day 3 行動 ③ CRT 42 天軌道日照示波器 → 補齊遮罩編碼（重開紙本確認 SEG-20／SEG-21 出現）
    await page.click('#hsCrt');
    await page.waitForSelector('#crtLagSlider');
    await page.evaluate(() => {
      const sl = document.getElementById('crtLagSlider');
      sl.value = '42';
      sl.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForFunction(() => window.__BA_PROTO_STATE().flags['seg-containers-unmasked'] === true);
    await closeDialog(page);

    await page.click('#hsDocA');
    await page.waitForSelector('#paperLeft');
    const d3PaperAfter = await page.textContent('#paperLeft');
    assert.doesNotMatch(d3PaperAfter, /██████/);
    assert.match(d3PaperAfter, /SEG-20/);
    assert.match(d3PaperAfter, /SEG-21/);
    await closeDialog(page);

    // Day 3 結算 S → 老周交付 SKIM
    await page.click('#hsStrike');
    await page.waitForSelector('.outcome-btn[data-out="S"]');
    await page.click('.outcome-btn[data-out="S"]');
    await page.waitForSelector('#startNextDay');
    const d3ModalText = await page.textContent('#propStage');
    assert.match(d3ModalText, /SKIM/);
    await page.click('#startNextDay');
    await page.waitForFunction(() => window.__BA_PROTO_STATE().day === 4);

    // Day 4：暮色桌景啟動、比對 rtt256 → 路線 C → 短波 102.8 → 行動 ② 保護阿哲 → 確認 flowMult +45% → 結算 S
    assert.equal(await page.evaluate(() => document.getElementById('deskStage').classList.contains('day4-dusk')), true);
    await assertAllLoadedImgsOk(page, 'desk-d4');

    await doCompare(page, 'rtt256');
    await doCorkAndTactic(page, 'C');
    await tuneRadio(page, '102.8');

    await page.click('#hsObjD');
    await page.waitForSelector('#btnObjDAction');
    await page.click('#btnObjDAction');
    await page.waitForSelector('#objDMsg .paper-quote-light');
    await closeDialog(page);

    await page.click('#hsStrike');
    await page.waitForSelector('#paramStrip');
    const stripD4 = await page.textContent('#paramStrip');
    assert.match(stripD4, /起手能量：60/);
    assert.match(stripD4, /高連擊倍率 \+45%/);
    await page.click('.outcome-btn[data-out="S"]');
    await page.waitForSelector('#startNextDay');
    const d4HookText = await page.textContent('#propStage');
    assert.match(d4HookText, /戴森環/);
    assert.match(d4HookText, /月球/);
    await page.click('#startNextDay');
    await page.waitForFunction(() => window.__BA_PROTO_STATE().day === 5);

    // Day 5：階段四「公開」— 比對 pubsplit → 路線 C → 小滿解鎖 EMBER → 結算 S 進 Day 6
    await assertAllLoadedImgsOk(page, 'desk-d5');
    await doCompare(page, 'pubsplit');
    await doCorkAndTactic(page, 'C');
    await page.click('#hsObjD');
    await page.waitForSelector('#btnObjDAction');
    await page.click('#btnObjDAction');
    await page.waitForSelector('#objDMsg .sticky-note');
    await closeDialog(page);

    await page.click('#hsStrike');
    await page.waitForSelector('#forceStrike');
    await page.click('#forceStrike');
    await page.waitForSelector('.outcome-btn[data-out="S"]');
    await page.click('.outcome-btn[data-out="S"]');
    await page.waitForSelector('#startNextDay');
    await page.click('#startNextDay');
    await page.waitForFunction(() => window.__BA_PROTO_STATE().day === 6);

    // Day 6：階段五「貢船」地表攔截 — 比對 trnd6 → 路線 C → 短波 82.6 → 小滿解鎖 CLEANSE → 結算 S 終章
    await assertAllLoadedImgsOk(page, 'desk-d6');
    await doCompare(page, 'trnd6');
    await doCorkAndTactic(page, 'C');
    await tuneRadio(page, '82.6');
    await page.click('#hsObjD');
    await page.waitForSelector('#btnObjDAction');
    await page.click('#btnObjDAction');
    await page.waitForSelector('#objDMsg .sticky-note');
    await closeDialog(page);

    await page.click('#hsStrike');
    await page.waitForSelector('#paramStrip');
    await page.click('.outcome-btn[data-out="S"]');
    await page.waitForSelector('#act1Summary');

    const s1End = await page.evaluate(() => window.__BA_PROTO_STATE());
    assert.equal(s1End.completed, true);
    assert.equal(s1End.power, 0);
    assert.equal(s1End.flags['azhe-safe-d4'], true);
    assert.deepEqual(s1End.unlockedFactions, ['earth', 'ring', 'moon']);
    assert.ok(s1End.memories.includes('that-night'));
    assert.ok(s1End.memories.includes('tribute-dawn'));
    assert.ok(s1End.deck.includes('DECOY') && s1End.deck.includes('OVERDRIVE') && s1End.deck.includes('SKIM') && s1End.deck.includes('EMBER') && s1End.deck.includes('CLEANSE'));

    const summaryText = await page.textContent('#act1Summary');
    assert.match(summaryText, /北港黎明/);
    assert.match(summaryText, /戴森環/);
    assert.match(summaryText, /月球/);

    await closeDialog(page);
    await page.click('#hsDeck');
    await page.waitForSelector('.deck-grid .card-item');
    await assertAllLoadedImgsOk(page, 'deck-complete-8cards');
    await closeDialog(page);

    // ---- 情境 2：重開後打到 Day 4 走「路線 B ＋ 搞砸 C」（未保護阿哲）驗證信念斷線，再進 Day 5 重連 ----
    await page.click('#btnReset');
    await page.waitForFunction(() => window.__BA_PROTO_STATE().day === 1 && !window.__BA_PROTO_STATE().completed);

    for (const [d, key] of [[1, 'hx09'], [2, 'addr44b'], [3, 'seg42']]) {
      await doCompare(page, key);
      await closeDialog(page);
      await page.click('#hsStrike');
      await page.waitForSelector('#forceStrike');
      await page.click('#forceStrike');
      await page.waitForSelector('.outcome-btn[data-out="S"]');
      await page.click('.outcome-btn[data-out="S"]');
      await page.waitForSelector('#startNextDay');
      await page.click('#startNextDay');
      await page.waitForFunction((nxt) => window.__BA_PROTO_STATE().day === nxt, d + 1);
    }

    await doCompare(page, 'rtt256');
    await doCorkAndTactic(page, 'B');
    await page.click('#hsStrike');
    await page.waitForSelector('#forceStrike');
    await page.click('#forceStrike');
    await page.waitForSelector('.outcome-btn[data-out="C"]');
    await page.click('.outcome-btn[data-out="C"]');
    await page.waitForSelector('#startNextDay');
    await page.click('#startNextDay');
    await page.waitForFunction(() => window.__BA_PROTO_STATE().day === 5);

    const s2D5 = await page.evaluate(() => window.__BA_PROTO_STATE());
    assert.equal(s2D5.alert, 'high');
    assert.ok(s2D5.clues.includes('public-hash-d4'), 'Day 4 路線 B 即使搞砸也應留下公網鐵證');
    assert.equal(s2D5.beliefStates.LUME, 'broken');
    assert.equal(s2D5.beliefs.includes('LUME'), false, '斷線信念不得留於出戰列表');
    assert.deepEqual(s2D5.unlockedFactions, ['earth', 'ring', 'moon']);
    assert.match(await page.textContent('#tapeAlert'), /外界警戒：高/);

    // 打開筆記本確認紅筆劃線斷線態與不可重選保護
    await page.click('#hsNotebook');
    await page.waitForSelector('#nbBeliefWrap .belief-chip.broken[data-bid="LUME"]');
    await page.click('#nbBeliefWrap .belief-chip.broken[data-bid="LUME"]');
    const fb = await page.textContent('#beliefFeedback');
    assert.match(fb, /斷線/);
    assert.equal(await page.evaluate(() => window.__BA_PROTO_STATE().beliefs.includes('LUME')), false);
    await closeDialog(page);

    // Day 5 objD 會見小滿後重連 LUME，再快速走完 Day 5 & Day 6 進終章結算
    await page.click('#hsObjD');
    await page.waitForSelector('#btnObjDAction');
    await page.click('#btnObjDAction');
    await page.waitForSelector('#objDMsg .sticky-note');
    await closeDialog(page);
    assert.equal(await page.evaluate(() => window.__BA_PROTO_STATE().beliefStates.LUME), 'linked');

    for (const [d, key] of [[5, 'pubsplit'], [6, 'trnd6']]) {
      await doCompare(page, key);
      await closeDialog(page);
      await page.click('#hsStrike');
      await page.waitForSelector('#forceStrike');
      await page.click('#forceStrike');
      await page.waitForSelector('.outcome-btn[data-out="C"]');
      await page.click('.outcome-btn[data-out="C"]');
      if (d === 5) {
        await page.waitForSelector('#startNextDay');
        await page.click('#startNextDay');
        await page.waitForFunction(() => window.__BA_PROTO_STATE().day === 6);
      } else {
        await page.waitForSelector('#act1Summary');
      }
    }

    await page.click('#openNbAfterD4');
    const nbText = await page.textContent('#propStage');
    assert.match(nbText, /那天晚上/);
    assert.match(nbText, /北港黎明/);
    assert.match(nbText, /戴森環/);
    await closeDialog(page);

    // 結案狀態下點遍桌面全部物件，不應出現任何錯誤
    for (const sel of ['#hsDocA', '#hsCork', '#hsRadio', '#hsCrt', '#hsObjD', '#hsDeck', '#hsStrike']) {
      await page.click(sel);
      await page.waitForFunction(() => document.getElementById('propDialog').open);
      await closeDialog(page);
    }

    assert.deepEqual(errors, [], `不應產生任何 pageerror 或 console.error:\n${errors.join('\n')}`);
    console.log('PASS earth-story-prototype Day 1-4 E2E + Belief Break + Deck Assets');
  } finally {
    await browser.close();
  }
}

run();
