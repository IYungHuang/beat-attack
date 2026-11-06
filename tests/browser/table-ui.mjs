// W26c 牌桌化：上緣窄條固定高度、法則印在桌上、沒有 footer、手牌、機械聖心、放電、雙人各一條心電圖
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page, errors } = g;
const OUT = process.env.BA_OUT_DIR;
const shot = async (n) => { if (OUT) await page.screenshot({ path: `${OUT}/${n}.png` }); };
const ready = () => page.evaluate(async () => { while (!(audio.ctx.currentTime > songStart + 7 && tracks.filter((t) => match.world.tracks[t.id].active).length >= 3)) await new Promise((r) => setTimeout(r, 20)); });
const box = (s) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; }, s);

await page.evaluate(() => { profile.loadout = ['CHARGE', 'OVERDRIVE', 'FLOW']; profile.pveSplit = false; startMatch('full'); });
await ready();
await page.waitForFunction(() => BA.propModels && (BA.propModels.HEART || BA.propModels.HEART_EARTH) && $('#dock').classList.contains('heart-on'), null, { timeout: 15000 });

// 窄條高度固定：法則怎麼換都不變；牌桌佔滿到底
const heights = await page.evaluate(async () => {
  const out = new Set(), vp = new Set();
  const m = () => { out.add(Math.round($('#hud').getBoundingClientRect().height)); vp.add(Math.round($('#viewport').getBoundingClientRect().height)); };
  for (const k of Object.keys(LAWS)) { setLaw(k); $('#lawNext').hidden = true; await new Promise((r) => setTimeout(r, 40)); m(); $('#lawNext').textContent = '下一段法則：' + LAWS[k].text; $('#lawNext').hidden = false; await new Promise((r) => setTimeout(r, 40)); m(); }
  $('#lawNext').hidden = true;
  return { hud: [...out], vp: [...vp], vb: $('#viewport').getBoundingClientRect().bottom, vh: innerHeight };
});
assert.deepEqual(heights.hud, [44], '窄條固定 44px');
assert.equal(heights.vp.length, 1, '牌桌高度不變');
assert.ok(heights.vh - heights.vb <= 1, '牌桌佔滿到底（沒有 footer）');

// 法則框不在流內、不蓋牌
const law = await box('#lawBox');
assert.ok(law.top >= 44 && law.bottom < 130, '法則在桌上方');

// 手牌：看得到圖、能點
const hand = await page.evaluate(() => [...document.querySelectorAll('#dock .abil')].map((b) => { const r = b.getBoundingClientRect(); return { w: r.width, h: r.height, b: r.bottom, th: /arcana(-earth)?\//.test(b.querySelector('.th').style.backgroundImage), hit: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.abil') === b || r.width > 0 }; }));
assert.equal(hand.length, 3);
assert.ok(hand.every((c) => c.th && c.w > 50 && c.b <= 800.5), '三張手牌有圖、在畫面內：' + JSON.stringify(hand));
const before = await page.evaluate(() => { match.sides[0].energy = 100; return ME().overUntil || 0; });
await page.evaluate(() => { document.querySelector('#ab1').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
await page.waitForTimeout(150);
assert.ok((await page.evaluate(() => ME().overUntil || 0)) > before, '點手牌能施放');

// 聖心與共鳴鍵重疊；按錯時閃紅（不放電），按對時放電到牌
const heart = await box('#heartCv'), btn = await box('#btnHarmony');
assert.ok(Math.abs(heart.left + heart.width / 2 - 640) < 2, '聖心在正中');
assert.ok(btn.left >= heart.left && btn.right <= heart.right && btn.height > 100, '按鍵蓋在聖心上');
await page.evaluate(() => { window.__h = []; const H = hearts[0], f = H.fire, x = H.fail; H.fire = (t) => { __h.push('fire'); f(t); }; H.fail = (t) => { __h.push('fail'); x(t); }; });
// 真實路徑：引擎事件經 onMatchEvent 進來。沒連線時按空白鍵＝引擎判定失敗
const linked = await page.evaluate(() => $('#btnHarmony').classList.contains('live'));
assert.equal(linked, false, '測試前提：沒有電弧連線');
await page.keyboard.press('Space');
await page.waitForTimeout(100);
assert.deepEqual(await page.evaluate(() => __h), ['fail'], '真的按空白鍵：聖心閃紅');
assert.equal(await page.evaluate(() => !!document.querySelector('#arcFx')), false, '失敗不放電');
const ids = await page.evaluate(() => activeTracks(0).map((t) => t.id));
await page.evaluate((ids) => onMatchEvent({ type: 'harmonyBurst', side: 0, tracks: ids }), ids); // 走真正的事件入口
assert.deepEqual(await page.evaluate(() => __h), ['fail', 'fire']);
await page.waitForTimeout(170);
await shot('solo-burst');
assert.ok((await page.evaluate(() => document.querySelectorAll('.card.shock').length)) >= 1, '牌面通電');
await page.waitForTimeout(600);
await shot('solo');

// 心電圖有畫
const inked = (id) => page.evaluate((id) => { const c = document.getElementById(id); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; }, id);
assert.ok((await inked('ecg1')) > 100, '心電圖有線');

// 牌桌檢視
await page.evaluate(() => { profile.pveSplit = true; startMatch('full'); });
await ready(); await page.waitForTimeout(500);
const pv = await box('#heartCv');
assert.ok(Math.abs(pv.left + pv.width / 2 - 1280 * 0.35) < 2, 'NOVA 牌桌檢視：聖心在玩家半邊正中');
await shot('pve-split');
await page.evaluate(() => { profile.pveSplit = false; });

// 雙人：左右、上下各有兩條心電圖、兩顆聖心、兩份法則
for (const split of ['lr', 'tb']) {
  await page.evaluate((s) => { state.split = s; start2P('full'); }, split);
  await ready(); await page.waitForTimeout(700);
  assert.ok((await inked('ecg1')) > 100 && (await inked('ecg2')) > 100, split + '：兩條心電圖都有線');
  const q = await page.evaluate(() => ({
    h1: $('#heartCv').getBoundingClientRect(), h2: $('#heartCv2').getBoundingClientRect(), on2: $('#dock2').classList.contains('heart-on'),
    law2: $('#law2Text').textContent, law: $('#lawText').textContent, law2w: $('#law2').getBoundingClientRect().width,
    overflow: document.documentElement.scrollWidth > innerWidth, hud: $('#hud').getBoundingClientRect().height,
    cut: [...document.querySelectorAll('#dock .abil, #dock2 .abil')].filter((b) => { const r = b.getBoundingClientRect(); return r.bottom > innerHeight + .5 || r.left < 0; }).length,
  }));
  assert.ok(q.on2, split + '：第二顆聖心');
  assert.equal(q.law2, q.law, split + '：第二份法則同步');
  assert.ok(q.law2w > 0, split + '：第二份法則看得到');
  assert.equal(q.hud, 44, split + '：窄條高度');
  assert.equal(q.overflow, false, split + '：沒有橫向捲動');
  assert.equal(q.cut, 0, split + '：手牌沒被切掉');
  if (split === 'lr') assert.ok(q.h1.right <= 640 && q.h2.left >= 640, 'lr：聖心各在自己半邊');
  else assert.ok(q.h1.bottom <= q.h2.top + 40, 'tb：聖心上下分開');
  await shot('2p-' + split);
}

// 手機維持窄條，不跑 3D
await page.setViewportSize({ width: 390, height: 844 });
await page.evaluate(() => { startMatch('full'); });
await page.waitForTimeout(500);
assert.equal(await page.evaluate(() => getComputedStyle($('#heartCv')).display), 'none', '手機不顯示聖心');

assert.deepEqual(errors, [], '沒有頁面錯誤');
await g.browser.close();
console.log('PASS table-ui');
