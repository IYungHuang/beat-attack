// W26d：牌桌化修補。場景提示、機制提示不和法則、聖心疊在一起；靜謐主題看得清楚；窄視窗載入不誤判手機
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const hit = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
const rectOf = (page, s) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width }; }, s);

{
  const g = await launchGame(DESKTOP, { scenes: true, rhythm: true });
  const { page, errors } = g;
  await page.evaluate(() => { setTheme('neon'); profile.loadout = ['CHARGE', 'OVERDRIVE', 'FLOW']; profile.pveSplit = false; startMatch('full'); });
  await page.waitForTimeout(1500);
  for (const [name, setup] of [['單人', () => {}], ['牌桌檢視', () => { profile.pveSplit = true; startMatch('full'); }]]) {
    await page.evaluate(setup);
    await page.waitForTimeout(800);
    await page.evaluate(() => {
      $('#sceneBar').hidden = false; $('#sceneKind') && ($('#sceneKind').textContent = '悍馬來襲');
      $('#mechTip').textContent = '悍馬：煙霧會遮住牌，看準再拍，不要亂按'; $('#mechTip').hidden = false;
      $('#banner').classList.add('show');
    });
    await page.waitForTimeout(100);
    const law = await rectOf(page, '#lawBox'), bar = await rectOf(page, '#sceneBar'), tip = await rectOf(page, '#mechTip'), heart = await rectOf(page, '#btnHarmony'), sum = await rectOf(page, '#sumChip');
    assert.ok(bar.width > 0 && tip.width > 0, name + '：提示有顯示');
    assert.equal(hit(law, bar), false, `${name}：場景提示不壓法則 ${JSON.stringify([law, bar])}`);
    assert.equal(hit(tip, heart), false, `${name}：機制提示不被聖心蓋住 ${JSON.stringify([tip, heart])}`);
    assert.equal(hit(tip, sum), false, `${name}：機制提示不壓 Σ`);
    const cards = await page.evaluate(() => activeTracks(0).filter((t) => t.topEl).map((t) => { const r = t.topEl.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }));
    assert.ok(cards.every((c) => !hit(c, tip)), name + '：機制提示不壓牌');
    await page.evaluate(() => { $('#sceneBar').hidden = true; $('#mechTip').hidden = true; });
  }
  // 靜謐：字看得清楚，窄條不是灰色
  await page.evaluate(() => { profile.pveSplit = false; setTheme('white'); startMatch('full'); });
  // 法則顏色有 0.3 秒漸變；忙的機器上要等它走完，不用固定秒數
  await page.waitForFunction(() => { const m = getComputedStyle($('#lawText')).color.match(/[\d.]+/g).map(Number); return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255 < 0.4; }, null, { timeout: 8000 }).catch(() => {});
  const white = await page.evaluate(() => {
    const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255; };
    return { law: lum(getComputedStyle($('#lawText')).color), sub: lum(getComputedStyle($('#lawSub')).color), hud: lum(getComputedStyle($('#hud')).backgroundColor) };
  });
  assert.ok(white.law < 0.4 && white.sub < 0.5, '靜謐法則是深色字：' + JSON.stringify(white));
  assert.ok(white.hud > 0.7, '靜謐窄條是淺色：' + JSON.stringify(white));
  assert.deepEqual(errors, []);
  await g.browser.close();
}

// 桌機窄視窗載入：不能當成手機
{
  const g = await launchGame({ width: 640, height: 900 }, { scenes: true, contextOptions: { screen: { width: 1512, height: 982 } } });
  const { page } = g;
  await page.evaluate(() => { setTheme('neon'); toMenu(); });
  await page.setViewportSize({ width: 1270, height: 1000 });
  await page.waitForFunction(() => bg3d._center().street && bg3d._center().bustReady, null, { timeout: 20000 }).catch(() => {});
  const c = await page.evaluate(() => ({ holo: !!bg3d._holo, bust: bg3d._center().bustReady, head: bg3d._center().posterHasHead }));
  assert.deepEqual(c, { holo: true, bust: true, head: false }, '窄視窗載入後放大：女體、半身像都在');
  await g.browser.close();
}

// 真的手機：維持後備畫面
{
  const g = await launchGame({ width: 390, height: 844 }, { scenes: true });
  assert.equal(await g.page.evaluate(() => !!bg3d._holo), false, '手機不跑女體全息');
  await g.browser.close();
}
console.log('PASS table-polish');
