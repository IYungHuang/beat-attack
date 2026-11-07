// W33 語言切換：設定頁換語言即時更新、存進存檔、不影響規則版本；這一小塊沒有漏翻、不爆版。
// 用法：node tests/browser/i18n.mjs（BA_OUT_DIR 指定截圖資料夾）
import assert from 'node:assert/strict';
import path from 'node:path';
import { launchGame, DESKTOP, MOBILE, GAME_URL, OUT_DIR, T } from './helpers.mjs';

const CJK = /[㐀-鿿]/;
const TITLES = { 'zh-TW': '系統設定', 'zh-CN': '系统设置', en: 'Settings', fr: 'Paramètres' };
const url = GAME_URL + '?i18n=1';

// 已接上翻譯的範圍：標題、分頁列、語言頁（語言自己的名稱不翻）
const sliceText = (p) => p.evaluate(() => {
  const parts = [$('#stgTitle'), $('.settings-nav'), $('#paneLang'), $('#creditsBtn')].map((el) => {
    const c = el.cloneNode(true);
    c.querySelectorAll('[data-lang]').forEach((b) => b.remove());
    return c.textContent;
  });
  parts.push($('#stgClose').getAttribute('aria-label'), $('#mLang').getAttribute('aria-label'));
  return parts.join(' ');
});
// 文字超出自己的框、或框超出對話框
const overflow = (p) => p.evaluate(() => {
  const box = $('.settings-dialog').getBoundingClientRect();
  return [...document.querySelectorAll('#stgTitle, .stg-tab:not([hidden]), #paneLang h3, #paneLang p, #mLang button')].filter((el) => {
    const r = el.getBoundingClientRect();
    return el.offsetParent && (el.scrollWidth > el.clientWidth + 1 || r.left < box.left - 1 || r.right > box.right + 1);
  }).map((el) => `${el.id || el.dataset.lang || el.dataset.tab || el.tagName}: ${el.textContent.trim()}`);
});
async function openLangTab(p) {
  await p.click('#btnOpenSettings');
  await p.click('#tabLang');
  await p.waitForTimeout(T(150));
}

// 沒帶網址參數：玩家看不到語言頁
{
  const g = await launchGame(DESKTOP);
  try {
    await g.page.evaluate(() => { quickUnlockAll(); toMenu(); });
    await g.page.click('#btnOpenSettings');
    assert.equal(await g.page.isVisible('#tabLang'), false, 'language tab stays hidden');
    assert.equal(await g.page.isVisible('#tabData'), true, 'other tabs still show');
    assert.equal(await g.page.evaluate(() => BA.i18n.lang()), 'zh-TW', 'old and new saves default to Traditional Chinese');
    assert.equal(await g.page.evaluate(() => document.documentElement.lang), 'zh-TW');
    assert.equal(await g.page.evaluate(() => 'lang' in profile), false, 'no field until the player chooses');
  } finally { await g.browser.close(); }
}

for (const [name, vp] of [['desktop', DESKTOP], ['mobile', MOBILE]]) {
  const g = await launchGame(vp, { url });
  const p = g.page, errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  try {
    await p.evaluate(() => { quickUnlockAll(); toMenu(); });
    const hash = await p.evaluate(() => BA.cfgHash());
    await openLangTab(p);
    for (const lang of ['zh-TW', 'zh-CN', 'en', 'fr']) {
      await p.click(`#mLang [data-lang="${lang}"]`);
      await p.waitForTimeout(T(300));
      assert.equal(await p.evaluate(() => document.documentElement.lang), lang);
      assert.ok((await p.innerText('#stgTitle')).includes(TITLES[lang]), `${lang} title updates at once`);
      assert.equal(await p.getAttribute(`#mLang [data-lang="${lang}"]`, 'aria-pressed'), 'true');
      assert.equal(await p.isVisible('#langDraft'), lang !== 'zh-TW', `${lang} review note`);
      if (lang === 'en' || lang === 'fr') {
        const text = await sliceText(p);
        assert.equal(CJK.test(text), false, `${lang} leftover Chinese: ${text.match(CJK)}`);
      }
      assert.deepEqual(await overflow(p), [], `${name} ${lang} overflow`);
      assert.equal(await p.evaluate(() => BA.cfgHash()), hash, 'language never touches the rules version');
      await p.evaluate(() => document.fonts.ready);
      await p.screenshot({ path: path.join(OUT_DIR, `i18n-${name}-${lang}.png`) });
    }
    const bodyFont = () => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--f-body'));
    assert.ok((await bodyFont()).trim().startsWith('system-ui'), 'French text does not use the CJK apostrophe');
    await p.click('#mLang [data-lang="zh-TW"]');
    assert.ok((await bodyFont()).includes('Noto Sans TC'), 'Traditional Chinese keeps its font');
    await p.click('#mLang [data-lang="zh-CN"]');
    assert.ok((await bodyFont()).includes('Noto Sans SC'), 'Simplified Chinese font');
    assert.equal(await p.locator('link[href*="Noto+Sans+SC"]').count(), 1, 'font loads once');

    // 存進存檔，重新載入還在，也不會被判成竄改
    await p.click('#mLang [data-lang="fr"]');
    await p.reload();
    await p.waitForTimeout(T(300));
    assert.equal(await p.evaluate(() => BA.i18n.lang()), 'fr', 'language survives reload');
    assert.equal(await p.evaluate(() => profile.tampered), false, 'save check still passes');

    // 回到一般網址：畫面繁中（這時沒有分頁可切回），選擇仍留在存檔
    await p.goto(GAME_URL);
    await p.waitForTimeout(T(300));
    assert.equal(await p.evaluate(() => BA.i18n.lang()), 'zh-TW', 'plain URL stays Traditional Chinese');
    assert.ok((await p.textContent('#stgTitle')).includes('系統設定'));
    assert.ok(await p.evaluate(() => Object.values(localStorage).some((v) => v.includes('"lang":"fr"'))), 'choice stays saved'); // 這個網址沒走測試用的改寫，讀不到 profile

    // 其他主題也不爆版
    await p.goto(url);
    await p.waitForTimeout(T(300));
    await p.evaluate(() => { quickUnlockAll(); toMenu(); });
    for (const theme of ['neon', 'white']) {
      await p.evaluate((x) => setTheme(x), theme);
      if (!(await p.isVisible('#paneLang'))) await openLangTab(p);
      await p.waitForTimeout(T(200));
      assert.deepEqual(await overflow(p), [], `${name} fr ${theme} overflow`);
      await p.screenshot({ path: path.join(OUT_DIR, `i18n-${name}-fr-${theme}.png`) });
    }
    assert.deepEqual(errors, []);
    console.log(`  ${name} ok`);
  } finally { await g.browser.close(); }
}
console.log('i18n: ok');
