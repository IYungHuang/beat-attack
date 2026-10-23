// 首頁介面風格快捷：顯示目前風格、選單切換觸發粒子轉場、C 鍵循環、與設定面板同步並保存、鍵盤操作、對局中隱藏、手機版不溢出
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE, OUT_DIR, T } from './helpers.mjs';

const shots = process.env.SWITCH_SHOTS === '1';
const g = await launchGame(DESKTOP);
const { page, errors } = g;
const st = () => page.evaluate(() => ({
  theme: profile.theme, html: document.documentElement.dataset.theme,
  name: document.getElementById('homeThemeName').textContent,
  label: document.getElementById('btnHomeTheme').getAttribute('aria-label'),
  expanded: document.getElementById('btnHomeTheme').getAttribute('aria-expanded'),
  open: !document.getElementById('homeThemeMenu').hidden,
  checked: [...document.querySelectorAll('#homeThemeMenu [aria-checked="true"]')].map((b) => b.dataset.theme),
  pressed: [...document.querySelectorAll('#mTheme [aria-pressed="true"]')].map((b) => b.dataset.theme),
  saved: JSON.parse(localStorage.getItem('beat-attack-proto-v03') || '{}').theme,
  fx: themeFx ? themeFx._stats() : null,
}));
const NAMES = { dystopia: '躁動', neon: '霓虹', white: '靜謐' };
const synced = (s, t) => {
  assert.equal(s.theme, t); assert.equal(s.html, t); assert.equal(s.name, NAMES[t]);
  assert.match(s.label, /介面風格/); assert.deepEqual(s.checked, [t]); assert.deepEqual(s.pressed, [t]); assert.equal(s.saved, t);
};
const idle = () => page.waitForFunction(() => !themeFx || !themeFx.active(), null, { timeout: T(20000) });
try {
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('#btnHomeTheme', { state: 'visible' });
  synced(await st(), 'dystopia');
  // 不與設定按鈕重疊
  const [a, b] = await page.evaluate(() => ['#btnHomeTheme', '#btnOpenSettings'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }));
  assert.ok(a.r <= b.l, 'theme button left of settings button');
  if (shots) await page.screenshot({ path: `${OUT_DIR}/switch-01.png` });
  // 滑鼠：打開選單 → 選霓虹 → 粒子轉場
  await page.click('#btnHomeTheme');
  let s = await st(); assert.equal(s.open, true); assert.equal(s.expanded, 'true');
  const runs0 = s.fx ? s.fx.runs : 0;
  await page.click('#homeThemeMenu [data-theme="neon"]');
  s = await st(); assert.equal(s.open, false); synced(s, 'neon');
  assert.ok(s.fx && s.fx.active && s.fx.runs === runs0 + 1, 'menu triggers particle transition ' + JSON.stringify(s.fx));
  await idle();
  await page.click('#btnHomeTheme');
  if (shots) await page.screenshot({ path: `${OUT_DIR}/switch-02.png` });
  // 點選單外關閉
  await page.mouse.click(640, 700); assert.equal((await st()).open, false);
  // C 鍵循環：neon → white，Shift+C 反向
  await page.keyboard.press('c'); synced(await st(), 'white');
  await page.waitForFunction(() => bgWhite && bgWhite.isReady(), null, { timeout: T(60000) }); await idle();
  await page.click('#btnHomeTheme');
  if (shots) await page.screenshot({ path: `${OUT_DIR}/switch-03.png` });
  await page.keyboard.press('Escape');
  s = await st(); assert.equal(s.open, false); assert.equal(await page.evaluate(() => document.getElementById('settingsModal').hidden), true, 'Esc closes menu, not opens settings');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'btnHomeTheme');
  await page.keyboard.press('Shift+C'); synced(await st(), 'neon');
  // 鍵盤：Enter 開選單、方向鍵移動、Enter 選擇
  await page.focus('#btnHomeTheme'); await page.keyboard.press('Enter');
  assert.equal((await st()).open, true);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.theme), 'neon', 'focus on current');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter');
  s = await st(); synced(s, 'dystopia'); assert.equal(s.open, false);
  assert.equal(await page.evaluate(() => document.getElementById('songSelect').hidden), true, 'Enter in menu did not start match');
  // 連點：最後一次生效
  await page.evaluate(() => { for (const t of ['neon', 'white', 'neon', 'white', 'dystopia']) { document.getElementById('btnHomeTheme').click(); document.querySelector(`#homeThemeMenu [data-theme="${t}"]`).click(); } });
  await idle(); synced(await st(), 'dystopia');
  // 設定面板改 → 首頁按鈕同步
  await page.click('#btnOpenSettings'); await page.click('.stg-tab[data-tab="theme"]');
  await page.click('#mTheme [data-theme="white"]'); await page.click('#stgClose');
  synced(await st(), 'white');
  // 設定開啟時 C 不作用
  await page.click('#btnOpenSettings'); await page.keyboard.press('c'); synced(await st(), 'white'); await page.keyboard.press('Escape');
  // 重新載入保存
  await idle(); await page.reload(); await page.waitForSelector('#btnHomeTheme', { state: 'visible' }); synced(await st(), 'white');
  // 對局中隱藏，C 不作用
  await page.evaluate(() => { document.getElementById('btnHomeTheme').click(); hideScreens(); });
  assert.equal(await page.isVisible('#btnHomeTheme'), false, 'hidden in game'); assert.equal((await st()).open, false);
  await page.keyboard.press('c'); assert.equal((await st()).theme, 'white');
  const errs = errors.filter((e) => !/GL Driver|WebGL|GPU stall/.test(e));
  assert.deepEqual(errs, [], 'no page errors');
} finally { await g.close(); }
// 手機：按鈕可見、不溢出、選單在畫面內
const m = await launchGame(MOBILE);
try {
  await m.page.waitForSelector('#btnHomeTheme', { state: 'visible' });
  await m.page.click('#btnHomeTheme');
  const r = await m.page.evaluate(() => ['#btnHomeTheme', '#btnOpenSettings', '#homeThemeMenu'].map((q) => { const x = document.querySelector(q).getBoundingClientRect(); return { l: x.left, r: x.right, h: x.height }; }));
  for (const x of r) assert.ok(x.l >= 0 && x.r <= 390, 'inside viewport ' + JSON.stringify(x));
  assert.ok(r[0].h >= 28, 'tap target');
  assert.ok(r[0].r <= r[1].l, 'no overlap on mobile');
} finally { await m.close(); }
console.log('home-theme: ok');
