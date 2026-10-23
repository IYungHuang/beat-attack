// 首頁主題切換粒子轉場：所有主題組合都能完成、最終狀態正確、連續快速切換、減少動態時只淡出、無頁面錯誤
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page, errors } = g;
const state = () => page.evaluate(() => ({
  theme: profile.theme, html: document.documentElement.dataset.theme,
  css: document.getElementById('themeCss').disabled, wcss: document.getElementById('themeWhiteCss').disabled,
  bg3d: getComputedStyle(document.getElementById('bg3d')).display, white: getComputedStyle(document.getElementById('bgWhite')).display,
  fx: themeFx ? themeFx._stats() : null, fxShown: getComputedStyle(document.getElementById('themeFx')).display,
}));
const expect = (s, t) => {
  assert.equal(s.theme, t); assert.equal(s.html, t);
  assert.equal(s.css, t !== 'dystopia', 'dystopia css only in dystopia'); assert.equal(s.wcss, t !== 'white', 'white css only in white');
  if (t === 'white') { assert.equal(s.bg3d, 'none', 'city paused in white'); assert.notEqual(s.white, 'none'); } else { assert.notEqual(s.bg3d, 'none'); assert.equal(s.white, 'none'); }
};
try {
  await page.evaluate(() => { localStorage.clear(); }); await page.reload();
  // 初次載入不觸發轉場
  assert.equal(await page.evaluate(() => (themeFx ? themeFx._stats().runs : 0)), 0, 'no transition on initial load');
  // 先進入白色並等模型載好（之後的白色快照才有畫面）
  await page.evaluate(() => switchTheme('white'));
  await page.waitForFunction(() => bgWhite && bgWhite.isReady(), null, { timeout: T(60000) });
  await page.waitForFunction(() => !themeFx.active(), null, { timeout: T(15000) });
  const pairs = [['white', 'neon'], ['neon', 'dystopia'], ['dystopia', 'white'], ['white', 'dystopia'], ['dystopia', 'neon'], ['neon', 'white']];
  for (const [from, to] of pairs) {
    expect(await state(), from);
    const runs0 = (await state()).fx.runs;
    // 主題屬性改變的「當下」覆蓋層必須已顯示、已鋪滿舊畫面（溶解進度 0）→ 新場景不會先閃出來
    const atFlip = await page.evaluate((t) => new Promise((res) => {
      const mo = new MutationObserver(() => { mo.disconnect(); res({ fx: themeFx._stats(), shown: getComputedStyle(document.getElementById('themeFx')).display }); });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      switchTheme(t);
    }), to);
    assert.ok(atFlip.fx.active && atFlip.fx.p === 0 && atFlip.shown !== 'none', `${from}→${to} old frame covers screen before new theme: ` + JSON.stringify(atFlip));
    const mid = await state();
    assert.ok(mid.fx.active && mid.fx.runs === runs0 + 1 && mid.fx.n >= 60000, `${from}→${to} fine particle transition started: ` + JSON.stringify(mid.fx));
    assert.ok(mid.fx.size <= 4.5 && mid.fx.size >= 2, 'small DPR-aware soft points: ' + mid.fx.size);
    assert.ok(mid.fx.texW >= 1200, 'old frame captured at full resolution (no mosaic): ' + mid.fx.texW);
    assert.notEqual(mid.fxShown, 'none');
    expect(mid, to); // 主題狀態立即生效（轉場只是覆蓋層）
    await page.waitForFunction(() => !themeFx.active(), null, { timeout: T(15000) });
    const end = await state();
    expect(end, to); assert.equal(end.fxShown, 'none', 'overlay hidden after transition');
    console.log(`  ${from}→${to} ok`);
  }
  // 溶解進度：開頭停留全覆蓋 → 單調推進 → 結束
  await page.evaluate(() => { themeFx._manual(true); switchTheme('dystopia'); });
  const prog = await page.evaluate(() => { const o = []; for (let i = 0; i < 12; i++) { themeFx._advance(1 / 60, 10); o.push(themeFx._stats().p); } return o; });
  assert.ok(prog.every((v, i) => i === 0 || v >= prog[i - 1]) && prog[prog.length - 1] > 1, 'dissolve progresses monotonically: ' + prog);
  await page.evaluate(() => { themeFx._advance(1 / 60, 30); themeFx._manual(false); });
  await page.waitForFunction(() => !themeFx.active(), null, { timeout: T(15000) });
  // 連續快速切換：最後一個生效，轉場正常結束
  await page.evaluate(() => { switchTheme('neon'); switchTheme('dystopia'); switchTheme('white'); switchTheme('neon'); });
  await page.waitForFunction(() => !themeFx.active(), null, { timeout: T(15000) });
  expect(await state(), 'neon');
  // 透過設定面板按鈕
  await page.click('#btnOpenSettings'); await page.click('.stg-tab[data-tab="theme"]');
  await page.click('#mTheme [data-theme="dystopia"]');
  assert.equal((await state()).fx.active, true, 'settings button triggers transition');
  await page.waitForFunction(() => !themeFx.active(), null, { timeout: T(15000) });
  expect(await state(), 'dystopia');
  await page.click('#stgClose');
  // 減少動態：只淡出（無粒子）
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => switchTheme('neon'));
  const rm = await state();
  assert.ok(rm.fx.active && rm.fx.reduced && rm.fx.n === 0, 'reduced motion = simple crossfade: ' + JSON.stringify(rm.fx));
  await page.waitForFunction(() => !themeFx.active(), null, { timeout: T(5000) });
  expect(await state(), 'neon');
  const errs = errors.filter((e) => !/GL Driver|WebGL|GPU stall/.test(e));
  assert.deepEqual(errs, [], 'no page errors');
  console.log('theme-transition: ok');
} finally { await g.close(); }
