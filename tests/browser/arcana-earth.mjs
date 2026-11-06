// W28a 地球牌面：躁動主題有圖的牌換地球版，翻牌時壓暗（白字規則要讀得到），小牌與卡片頁維持原色；缺圖與其他主題維持共用大牌。
// 用法：node tests/browser/arcana-earth.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const SLOW = +(process.env.BA_SLOW || 1);
const start = (p, theme) => p.evaluate(async (th) => {
  switchTheme(th); profile.loadout = ['GAMBLE', 'FAKE', 'SKIM']; profile.novaLevel = 'hard'; startMatch('full');
  while (!(audio.ctx.currentTime > songStart + 6 && tracks.filter((t) => match.world.tracks[t.id].active).length >= 3)) await new Promise((r) => setTimeout(r, 20));
}, theme);
// 打第 slot 張牌，回傳翻牌的圖、是否壓暗、實際畫出來的背景；小牌出現後回傳小牌的圖
const reveal = async (p, slot) => {
  await p.evaluate((s) => { ME().energy = 100; useAbility(s); }, slot);
  await p.waitForSelector('#arcanaBack .arc-reveal', { timeout: 3000 * SLOW });
  const out = await p.evaluate(() => {
    const e = document.querySelector('#arcanaBack .arc-reveal');
    return { art: e.style.getPropertyValue('--art'), shift: e.style.getPropertyValue('--shift'), dim: e.classList.contains('earth'), bg: getComputedStyle(e, '::before').backgroundImage };
  });
  await p.waitForFunction(() => !document.querySelector('#arcanaBack .arc-reveal'), null, { timeout: 4000 * SLOW });
  return out;
};
const loads = (p, src) => p.evaluate((u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i.naturalWidth === 512 && i.naturalHeight === 768); i.onerror = () => r(false); i.src = u; }), src);

const g = await launchGame(DESKTOP);
const p = g.page;
try {
  await start(p, 'dystopia');
  const fake = await reveal(p, 1);
  assert.match(fake.art, /assets\/art\/arcana-earth\/fake\.webp/, 'dystopia uses earth art');
  assert.ok(fake.dim, 'earth reveal is dimmed');
  assert.match(fake.bg, /^linear-gradient/, 'dim overlay is painted above the art');
  assert.match(fake.bg, /arcana-earth\/fake\.webp/, 'art stays below the overlay');
  assert.equal(fake.shift, await p.evaluate(() => BA.arcana.EARTH.fake), 'earth card uses its own framing');
  for (const img of await p.evaluate(() => Object.keys(BA.arcana.EARTH))) assert.ok(await loads(p, `assets/art/arcana-earth/${img}.webp`), `${img} is a 512x768 crop`);

  // 缺圖的牌退回共用大牌，也不壓暗
  const over = await reveal(p, 0);
  assert.match(over.art, /assets\/art\/arcana\/gamble\.webp/, 'missing earth art falls back');
  assert.ok(!over.dim, 'fallback card is not dimmed');

  // 小牌與卡片頁用同一張圖但不壓暗
  await p.evaluate(() => { const S = ME(); S.fogUntil = 0; S.lock = null; S.fakeLeft = 0; S.reverseUntil = 0; S.noise = null; S.immuneUntil = 0; S.shield = S.mirror = S.decoy = false; match.cast(1, 0, 'SKIM'); });
  await p.waitForSelector('#arcanaPins .arc-pin.foe[data-id="SKIM"]', { timeout: 2000 * SLOW });
  const pin = await p.evaluate(() => { const e = document.querySelector('#arcanaPins .arc-pin.foe[data-id="SKIM"]'); return { art: e.style.getPropertyValue('--art'), dim: e.classList.contains('earth') }; });
  assert.match(pin.art, /arcana-earth\/skim\.webp/, 'pin uses earth art');
  assert.ok(!pin.dim, 'pin keeps full brightness');
  assert.match(await p.evaluate(() => arcanaUrl('FAKE')), /arcana-earth\/fake\.webp/, 'card page uses earth art');
  assert.match(await p.evaluate(() => arcanaUrl('GAMBLE')), /arcana\/gamble\.webp/, 'card page falls back');
} finally { await g.browser.close(); }

// 其他主題維持共用大牌
const g2 = await launchGame(DESKTOP);
try {
  await start(g2.page, 'neon');
  const neon = await reveal(g2.page, 1);
  assert.match(neon.art, /assets\/art\/arcana\/fake\.webp/, 'neon keeps shared art');
  assert.ok(!neon.dim, 'neon is not dimmed');
  assert.equal(neon.shift, '-17%', 'neon keeps its framing');
  assert.match(await g2.page.evaluate(() => arcanaUrl('FAKE')), /assets\/art\/arcana\/fake\.webp/, 'neon card page keeps shared art');
} finally { await g2.browser.close(); }
console.log('arcana-earth OK');
