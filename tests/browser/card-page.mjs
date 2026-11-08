// W26b：卡片頁換大牌（卡庫牌牆＋右側說明、看大圖、三選一、商城）、牌名統一；手牌版面見 table-ui.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page, errors } = g;
const IDS = ['FORESIGHT', 'TIMESTOP', 'OVERDRIVE', 'FOG', 'LOCK', 'STEAL', 'CLEANSE', 'MIRROR', 'FLOW', 'CHARGE'];

// 牌名：ABIL 與大牌表一致（遊戲裡只有一個名字）
const mismatch = await page.evaluate(() => Object.keys(ABIL).filter((id) => ABIL[id].name !== BA.arcana.ART[id][2]));
assert.deepEqual(mismatch, [], '牌名與大牌表一致');

// 卡庫：牌牆
await page.evaluate((ids) => {
  profile.tut1 = profile.tut2 = profile.starter = true;
  ids.forEach((id) => grant(id));
  profile.loadout = ['FOG', 'OVERDRIVE', 'FLOW'];
  setTheme('neon'); // 一般牌牆（點選中的牌取消）；地球任務單在 build-earth.mjs 測
  openBuild();
}, IDS);
const wall = await page.evaluate(() => {
  const t = [...document.querySelectorAll('#ownedTiles .tile')];
  return { n: t.length, faces: t.filter((x) => /arcana(-earth)?\//.test(x.querySelector('.acard')?.style.backgroundImage || '')).length, sel: t.filter((x) => x.classList.contains('sel')).length, overflow: document.querySelector('#build').scrollWidth > innerWidth };
});
assert.equal(wall.faces, wall.n, '每張牌都有大牌插畫');
assert.ok(wall.n >= IDS.length);
assert.equal(wall.sel, 3, '上場三張有標示');
assert.equal(wall.overflow, false, '沒有水平捲動');

// 右側說明：停在牌上就換；點牌仍是選上場
await page.hover('#ownedTiles .tile[data-id="LOCK"]');
const det = await page.evaluate(() => $('#cardDetail').textContent);
assert.ok(det.includes('獄卒') && det.includes('鎖住對手'), '說明顯示停留那張：' + det.slice(0, 40));
await page.click('#ownedTiles .tile[data-id="FLOW"]');
assert.deepEqual(await page.evaluate(() => profile.loadout), ['FOG', 'OVERDRIVE'], '點選取消上場');
assert.ok((await page.evaluate(() => $('#cardDetail').textContent)).includes('舞者'), '點牌後說明停在該張');

// 升級按鈕在說明欄
await page.evaluate(() => { grant('MIRROR'); grant('MIRROR'); grant('MIRROR'); renderBuild(); });
await page.hover('#ownedTiles .tile[data-id="MIRROR"]');
assert.ok(await page.evaluate(() => BA.canUpgrade(profile, 'MIRROR')), '材料足夠');
await page.click('#cardDetail .upg');
await page.waitForTimeout(600);
assert.equal(await page.evaluate(() => BA.cardLevel(profile, 'MIRROR')), 2, '升級生效');

// 看大圖
await page.click('#cardDetail .acard');
assert.equal(await page.evaluate(() => !$('#cardZoom').hidden), true, '點說明欄大牌開大圖');
const zoomH = await page.evaluate(() => document.querySelector('#cardZoom .acard').getBoundingClientRect().height);
assert.ok(zoomH > 500, '大圖夠大：' + zoomH);
await page.keyboard.press('Escape');
assert.equal(await page.evaluate(() => $('#cardZoom').hidden), true, 'Esc 關閉');

// 三選一／五選一：說明不互相壓到
await page.evaluate(() => openPick('曲終', '選一張', ['STEAL', 'CLEANSE', 'FOG', 'LOCK', 'MIRROR'], () => {}));
const pick = await page.evaluate(() => [...document.querySelectorAll('#pkTiles .tile')].map((t) => {
  const c = t.querySelector('.cs').getBoundingClientRect(), n = t.querySelector('.cnt')?.getBoundingClientRect();
  return { face: !!t.querySelector('.acard'), hit: !!(n && n.top < c.bottom - 1 && n.bottom > c.top + 1) };
}));
assert.equal(pick.length, 5);
assert.ok(pick.every((p) => p.face && !p.hit), '都有大牌、文字不重疊');
await page.evaluate(() => { $('#pickModal').hidden = true; });

// 商城
await page.evaluate(() => openShop());
assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.pack-fan')].map((f) => f.querySelectorAll('.acard').length)), [3, 5], '牌包扇形');

// 功能牌區：單人
const dock = () => page.evaluate(() => {
  const r = (s) => document.querySelector(s).getBoundingClientRect();
  const cut = [...document.querySelectorAll('#dock .abil .nm, #dock2 .abil .nm')].filter((n) => n.scrollWidth > n.clientWidth + 1 && n.offsetParent).map((n) => n.textContent);
  return { h: r('#dock').height, bottom: r('#dock').bottom, vh: innerHeight, th: /arcana(-earth)?\//.test(document.querySelector('#ab0 .th')?.style.backgroundImage || ''), cost: document.querySelector('#ab0 .cost')?.textContent, cut };
});
await page.evaluate(() => { profile.loadout = ['CHARGE', 'OVERDRIVE', 'FLOW']; profile.pveSplit = false; startMatch('full'); });
await page.waitForTimeout(400);
let d = await dock();
assert.ok(d.h <= 130, '手牌區高度 ' + d.h);
assert.ok(d.bottom <= d.vh + 0.5, '沒有超出畫面');
assert.ok(d.th, '功能牌有大牌縮圖');
assert.ok(/\d/.test(d.cost), '費用還在：' + d.cost);
assert.deepEqual(d.cut, [], '牌名沒被切掉');

// 功能牌區：左右分割
await page.evaluate(() => { state.split = 'lr'; start2P('full'); match.sides[0].loadout = ['CHARGE', 'HARMONYCALC', 'GLITCHSIGHT']; match.sides[1].loadout = ['CHARGE', 'HARMONYCALC', 'GLITCHSIGHT']; renderDockAbilities(); });
await page.waitForTimeout(400);
d = await dock();
assert.ok(d.h <= 130, '左右分割手牌區高度 ' + d.h);
assert.deepEqual(d.cut, [], '左右分割牌名沒被切掉');

// 功能牌區：手機直向、橫向（單人）
for (const [w, h] of [[390, 844], [844, 390]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(() => { profile.loadout = ['CHARGE', 'HARMONYCALC', 'GLITCHSIGHT']; state.split = 'lr'; startMatch('full'); });
  await page.waitForTimeout(400);
  const m = await page.evaluate(() => [...document.querySelectorAll('#dock .abil')].map((b) => {
    const n = b.querySelector('.nm'), t = b.querySelector('.th').getBoundingClientRect();
    return { name: n.textContent, cut: n.scrollWidth > n.clientWidth + 1, h: b.getBoundingClientRect().height, th: t.height };
  }));
  assert.ok(m.every((x) => !x.cut), `${w}x${h} 牌名沒被切掉：` + JSON.stringify(m));
  assert.ok(m.every((x) => x.h >= 44 && x.th > 30), `${w}x${h} 手指按得到、縮圖有高度：` + JSON.stringify(m));
}

assert.deepEqual(errors, [], '沒有頁面錯誤');
await g.browser.close();
console.log('PASS card-page');
