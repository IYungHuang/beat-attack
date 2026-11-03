// W24 Task 8：設定頁難度卡片、清理、教學後第一次流程、舊玩家延遲提示（設計 docs/design/w24-onboarding-settings.md §5、§7、§9）
// 用法：node tests/browser/settings-level.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T, GAME_URL } from './helpers.mjs';

// ---- 設定頁：四張卡（適合誰＋白話）、詳細可展開、每日固定普通；主題標籤；一鍵解鎖只在 ?dev ----
{
  const g = await launchGame(DESKTOP);
  const { page, errors } = g;
  try {
    await page.evaluate(() => openSettings('difficulty'));
    const st = await page.evaluate(() => ({
      cards: [...document.querySelectorAll('#mNova [data-level]')].map((b) => ({ lv: b.dataset.level, fit: b.querySelector('small').textContent, rows: b.querySelectorAll('.lv-rows li').length, text: b.textContent })),
      detailsOpen: $('#lvDetails').open, desc: $('#novaDescText').textContent, note: $('#paneDifficulty').textContent,
      themes: [...document.querySelectorAll('#mTheme [data-theme] b')].map((b) => b.textContent),
      unlock: [$('#btnQuickUnlockStg').hidden, getComputedStyle($('#btnQuickUnlockStg')).display],
    }));
    assert.equal(st.cards.length, 4);
    for (const c of st.cards) {
      assert.equal(c.fit, await page.evaluate((lv) => BA.levelCard(lv).fit, c.lv));
      assert.equal(c.rows, 4, `${c.lv} 四列白話`);
      assert.ok(!/延遲 0\.|命中率/.test(c.text), `${c.lv} 卡片沒有技術數字：${c.text}`);
    }
    assert.equal(st.detailsOpen, false, '詳細預設收起');
    await page.click('#lvDetails summary');
    assert.equal(await page.evaluate(() => $('#lvDetails').open), true, '詳細可展開');
    assert.match(st.desc, /命中率/); assert.ok(!/同軌落牌間隔/.test(st.desc));
    assert.match(st.note, /每日挑戰固定普通/);
    assert.deepEqual(st.themes, ['躁動', '霓虹', '靜謐'], '主題標籤去掉原型／原版');
    assert.equal(st.unlock[1], 'none', '沒有 ?dev 看不到一鍵解鎖');
    await page.evaluate(() => { profile.tut1 = false; closeSettings(); toMenu(); });
    assert.equal(await page.evaluate(() => !$('#btnSkipTut') || getComputedStyle($('#btnSkipTut')).display === 'none'), true, '主選單提示列也沒有一鍵解鎖');
    assert.deepEqual(errors, [], `page errors:\n${errors.join('\n')}`);
  } finally { await g.close(); }
}
{
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?dev=1' });
  const { page } = g;
  try {
    await page.evaluate(() => openSettings('data'));
    assert.notEqual(await page.evaluate(() => getComputedStyle($('#btnQuickUnlockStg')).display), 'none', '?dev=1 才看得到一鍵解鎖');
  } finally { await g.close(); }
}

// ---- 新存檔：教學 2 完成（商城選卡）→ 選難度（預設簡單）→ 延遲校正（可略過）→ 主選單 ----
{
  const g = await launchGame(DESKTOP);
  const { page, errors } = g;
  try {
    await page.evaluate(() => { localStorage.clear(); profile = freshProfile(); profile.tut1 = true; profile.coins = 150; save(); shopTutorial = true; openShop(''); });
    await page.click('#buyBasic');
    await page.click('#pkTiles button');
    await page.waitForFunction(() => !$('#onboardModal').hidden, null, { timeout: T(4000) });
    let st = await page.evaluate(() => ({ text: $('#obText').textContent, sel: [...document.querySelectorAll('#obLevels [data-level][aria-pressed="true"]')].map((b) => b.dataset.level), n: document.querySelectorAll('#obLevels [data-level]').length }));
    assert.match(st.text, /教學 2 完成/); assert.deepEqual(st.sel, ['easy'], '預設簡單'); assert.equal(st.n, 4);
    await page.click('#obLevels [data-level="normal"]');
    await page.click('#obNext');
    st = await page.evaluate(() => ({ lvl: profile.novaLevel, text: $('#obText').textContent, btns: [...document.querySelectorAll('#obCta button')].map((b) => b.textContent) }));
    assert.equal(st.lvl, 'normal', '選的難度存起來');
    assert.match(st.text, /藍牙耳機/); assert.deepEqual(st.btns, ['開始校正', '略過']);
    await page.click('#obCta button:last-child');
    await page.waitForFunction(() => $('#onboardModal').hidden && !$('#menu').hidden, null, { timeout: T(4000) });
    assert.deepEqual(await page.evaluate(() => [profile.tut2, profile.tutV2, profile.latencyPrompted]), [true, true, true]);
    // 選曲不再提示延遲（已經問過）
    await page.evaluate(() => openSongSelect());
    assert.equal(await page.evaluate(() => $('#ssLatency').hidden), true);
    // 再完成一次教學 2 不再跳流程
    await page.evaluate(() => { stopAll(); profile.coins = 150; shopTutorial = true; openShop(''); });
    await page.click('#buyBasic'); await page.click('#pkTiles button');
    await page.waitForTimeout(T(400));
    assert.equal(await page.evaluate(() => $('#onboardModal').hidden), true, '只有第一次');
    // 「開始校正」：打開設定的音訊頁
    await page.evaluate(() => { delete profile.levelPicked; profile.coins = 150; shopTutorial = true; openShop(''); });
    await page.click('#buyBasic'); await page.click('#pkTiles button');
    await page.waitForFunction(() => !$('#onboardModal').hidden, null, { timeout: T(4000) });
    await page.click('#obNext');
    await page.click('#obCta button:first-child');
    await page.waitForFunction(() => $('#onboardModal').hidden && !$('#settingsModal').hidden && $('#tabAudio').getAttribute('aria-selected') === 'true', null, { timeout: T(4000) });
    assert.deepEqual(errors, [], `page errors:\n${errors.join('\n')}`);
  } finally { await g.close(); }
}

// ---- 舊存檔（tut2 完成、沒有 latencyPrompted）：第一次開選曲提示一次延遲校正 ----
{
  const g = await launchGame(DESKTOP);
  const { page, errors } = g;
  try {
    await page.evaluate(() => { profile.tut1 = profile.tut2 = true; delete profile.latencyPrompted; save(); openSongSelect(); });
    assert.equal(await page.evaluate(() => !$('#ssLatency').hidden && /延遲校正/.test($('#ssLatency').textContent)), true, '舊玩家第一次選曲提示');
    assert.equal(await page.evaluate(() => profile.latencyPrompted), true);
    await page.evaluate(() => { stopAll(); openSongSelect(); });
    assert.equal(await page.evaluate(() => $('#ssLatency').hidden), true, '只提示一次');
    await page.evaluate(() => { profile.tut2 = false; delete profile.latencyPrompted; stopAll(); openSongSelect(); });
    assert.equal(await page.evaluate(() => $('#ssLatency').hidden), true, '沒完成教學的不提示（教學後流程會問）');
    assert.deepEqual(errors, [], `page errors:\n${errors.join('\n')}`);
  } finally { await g.close(); }
}
console.log('PASS settings-level: 難度卡片＋詳細＋每日普通、主題標籤、?dev 一鍵解鎖、教學後選難度→延遲校正、舊玩家選曲提示一次');
