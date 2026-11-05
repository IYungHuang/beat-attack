// W26a 大牌演出：真實對局裡的翻牌、飛行、常駐牌、紅框小牌（只驗畫面行為，規則由 match-golden 把關）。
// 用法：node tests/browser/arcana-match.mjs（BA_OUT_DIR 指定截圖資料夾）
import assert from 'node:assert/strict';
import path from 'node:path';
import { launchGame, DESKTOP, OUT_DIR } from './helpers.mjs';

const SLOW = +(process.env.BA_SLOW || 1);
const shot = (p, name) => p.screenshot({ path: path.join(OUT_DIR, `arc-${name}.png`) });
const go = (p, loadout) => p.evaluate(async (lo) => {
  profile.loadout = lo; profile.novaLevel = 'hard'; startMatch('full');
  while (!(audio.ctx.currentTime > songStart + 6 && tracks.filter((t) => match.world.tracks[t.id].active).length >= 3)) await new Promise((r) => setTimeout(r, 20));
}, loadout);
const pins = (p, sel) => p.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.dataset.id + ':' + e.className.replace('arc-pin', '').trim()), sel);
const g = await launchGame(DESKTOP);
const p = g.page;
try {
  // 常駐牌開場就在左上角，且不壓牌
  await go(p, ['FLOW', 'OVERDRIVE', 'FOG']);
  await p.waitForFunction(() => document.querySelectorAll('#arcanaPins .arc-pin[data-id="FLOW"].in').length === 1);
  const noOverlap = () => p.evaluate(() => {
    const cs = tracks.filter((t) => TW(t).active).map((t) => t.el.getBoundingClientRect());
    return [...document.querySelectorAll('#arcanaPins .arc-pin')].every((e) => { const a = e.getBoundingClientRect(); return !cs.some((c) => a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top); });
  });
  assert.ok(await noOverlap(), 'passive pin must not cover cards');

  // 一般牌：翻出 → 飛到第二排 → 約 2 秒後消失
  await p.evaluate(() => { ME().energy = 100; useAbility(1); });
  await p.waitForSelector('#arcanaBack .arc-reveal', { timeout: 1000 * SLOW });
  await shot(p, 'own-reveal');
  await p.waitForSelector('#arcanaPins .arc-pin[data-id="OVERDRIVE"].in', { timeout: 2500 * SLOW });
  assert.ok(await noOverlap(), 'own pin must not cover cards');
  await shot(p, 'own-pin');
  await p.waitForFunction(() => !document.querySelector('#arcanaPins .arc-pin[data-id="OVERDRIVE"]'), null, { timeout: 4000 * SLOW });

  // 我打 NOVA：飛向 NOVA，不留小牌
  await p.evaluate(() => { ME().energy = 100; useAbility(2); });
  await p.waitForSelector('#arcanaBack .arc-reveal', { timeout: 1000 * SLOW });
  await p.waitForFunction(() => !document.querySelector('#arcanaBack .arc-reveal'), null, { timeout: 2500 * SLOW });
  assert.deepEqual(await pins(p, '#arcanaPins .arc-pin.foe[data-id="FOG"]'), [], 'no red pin on attacker');

  // NOVA 打我：紅框小牌，生效亮起，淨化（狀態歸零）後收掉 → 停留時間跟著引擎狀態
  await p.evaluate(() => { const S = ME(); S.fogUntil = 0; S.lock = null; S.fakeLeft = 0; S.reverseUntil = 0; S.noise = null; S.immuneUntil = 0; S.shield = S.mirror = S.decoy = false; match.cast(1, 0, 'FOG'); S.fogUntil = curStep() + 64; });
  await p.waitForSelector('#arcanaPins .arc-pin.foe.in.lit[data-id="FOG"]', { timeout: 2000 * SLOW });
  await shot(p, 'foe-pin');
  await p.waitForTimeout(800 * SLOW);
  assert.equal((await pins(p, '#arcanaPins .arc-pin.foe.lit[data-id="FOG"]')).length, 1, 'stays while effect is active');
  await p.evaluate(() => { ME().fogUntil = 0; });
  await p.waitForFunction(() => !document.querySelector('#arcanaPins .arc-pin[data-id="FOG"]'), null, { timeout: 1500 * SLOW });

  // 被擋下：小牌不亮直接消失
  await p.evaluate(() => { const S = ME(); S.mirror = false; S.shield = true; S.immuneUntil = 0; });
  const res = await p.evaluate(() => new Promise((r) => { match.cast(1, 0, 'FAKE'); setTimeout(() => r(document.querySelectorAll('#arcanaPins .arc-pin.lit[data-id="FAKE"]').length), 100); }));
  assert.equal(res, 0, 'blocked cast does not light a pin');
  console.log('arcana-match OK');
} finally { await g.browser.close(); }
