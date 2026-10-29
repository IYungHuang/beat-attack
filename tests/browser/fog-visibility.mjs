// W17：霧化要真的遮住資訊。驗 CSS 契約（數字／圖騰的濾鏡、霧層、低畫質、?nophys、雙人各自套用），
// 可辨識度本身由製作人看截圖驗收（自動測試無法判斷「看不看得出來」）。
// 用法：node tests/browser/fog-visibility.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE, GAME_URL } from './helpers.mjs';

const START = () => {
  localStorage.clear();
  profile = freshProfile();
  profile.starter = true; profile.tut1 = true; profile.tut2 = true;
  Object.keys(ABIL).forEach((id) => { profile.owned[id] = 1; });
  profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE'];
  save();
  startMatch('echo');
};

async function waitFog(page, side = 0) {
  await page.waitForFunction(() => !!(typeof match !== 'undefined' && match && match.sides && match.sides[0] && audio.ctx));
  await page.evaluate(async (s) => {
    while (!(audio.ctx && state.running && audio.ctx.currentTime > songStart + 0.8)) await new Promise((r) => setTimeout(r, 20));
    match.sides[s].fogUntil = match.curStep() + 400;
  }, side);
  await page.waitForFunction((s) => {
    const cam = document.querySelector(s ? '#camera2' : '#camera');
    return cam.classList.contains('fogged') && !!cam.querySelector('.card .big');
  }, side);
}

async function styles(page, sel = '#camera') {
  return page.evaluate((s) => {
    const cam = document.querySelector(s);
    const big = cam.querySelector('.card .big');
    const sym = cam.querySelector('.card .sym');
    const pile = cam.querySelector('.track .pile');
    return {
      fogged: cam.classList.contains('fogged'),
      big: big ? getComputedStyle(big).filter : null,
      sym: sym ? getComputedStyle(sym).filter : null,
      layer: pile ? getComputedStyle(pile, '::before').content : null,
      low: document.body.classList.contains('low-q'),
    };
  }, sel);
}

const blurPx = (f) => (f === 'none' ? 0 : Number((/blur\(([\d.]+)px\)/.exec(f) || [])[1]));
const brightness = (f) => Number((/brightness\(([\d.]+)\)/.exec(f) || [])[1]);

async function desktop() {
  const g = await launchGame(DESKTOP);
  const { page, errors } = g;
  try {
    await page.evaluate(START);
    await waitFog(page);
    const st = await styles(page);
    assert.equal(st.fogged, true, '桌機：霧化時 #camera 應有 .fogged');
    assert.ok(blurPx(st.big) >= 12, `桌機：中央數字模糊不足（${st.big}）`);
    assert.ok(blurPx(st.sym) >= 12, `桌機：圖騰模糊不足（${st.sym}）`);
    assert.ok(brightness(st.big) <= 0.6, `桌機：數字亮度未壓低（${st.big}）`);
    assert.notEqual(st.layer, 'none', '桌機：高畫質應有靜態霧層');

    // 低畫質：只留模糊，不加霧層
    await page.evaluate(() => { setGraphicsQuality('low'); });
    await page.waitForTimeout(200);
    const lo = await styles(page);
    assert.equal(lo.low, true, '低畫質：body 應有 .low-q');
    assert.ok(blurPx(lo.big) >= 12, '低畫質：仍要保留模糊');
    assert.equal(lo.layer, 'none', '低畫質：不應有霧層');
    await page.evaluate(() => { setGraphicsQuality('high'); });

    // 解除後恢復清晰
    await page.evaluate(() => { ME().fogUntil = 0; });
    await page.waitForFunction(() => !document.querySelector('#camera').classList.contains('fogged'));
    const clear = await styles(page);
    assert.equal(blurPx(clear.big), 0, `解除後數字應恢復清晰（${clear.big}）`);
    assert.equal(errors.length, 0, `桌機 console 錯誤：${errors.join(' | ')}`);
    console.log('ok fog desktop');
  } finally {
    await g.close();
  }
}

async function mobile() {
  const g = await launchGame(MOBILE);
  const { page, errors } = g;
  try {
    await page.evaluate(START);
    await waitFog(page);
    const st = await styles(page);
    assert.ok(blurPx(st.big) >= 12, `手機：中央數字模糊不足（${st.big}）`);
    assert.notEqual(st.layer, 'none', '手機：高畫質應有霧層');
    assert.equal(errors.length, 0, `手機 console 錯誤：${errors.join(' | ')}`);
    console.log('ok fog mobile');
  } finally {
    await g.close();
  }
}

async function nophys() {
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?nophys' });
  const { page, errors } = g;
  try {
    await page.evaluate(START);
    await waitFog(page);
    const st = await styles(page);
    assert.ok(blurPx(st.big) >= 12, `?nophys：中央數字模糊不足（${st.big}）`);
    assert.notEqual(st.layer, 'none', '?nophys：霧化不應依賴物理碎片');
    assert.equal(errors.length, 0, `?nophys console 錯誤：${errors.join(' | ')}`);
    console.log('ok fog nophys');
  } finally {
    await g.close();
  }
}

async function twoPlayer() {
  const g = await launchGame(DESKTOP);
  const { page, errors } = g;
  try {
    await page.evaluate(() => { localStorage.clear(); profile = freshProfile(); save(); start2P('echo'); });
    await page.waitForFunction(() => typeof match !== 'undefined' && !!match && !!match.sides[1] && !!audio.ctx);
    await page.evaluate(async () => {
      while (!(audio.ctx && state.running && audio.ctx.currentTime > songStart + 0.8)) await new Promise((r) => setTimeout(r, 20));
      match.sides[0].fogUntil = match.curStep() + 400; // 只霧 P1
    });
    await page.waitForFunction(() => {
      const a = document.querySelector('#camera'), b = document.querySelector('#camera2');
      return a.classList.contains('fogged') && !!a.querySelector('.card .big') && !!b.querySelector('.card .big');
    });
    const a = await styles(page, '#camera'), b = await styles(page, '#camera2');
    assert.equal(a.fogged, true, '雙人：P1 被霧化');
    assert.equal(b.fogged, false, '雙人：P2 不應被霧化');
    assert.ok(blurPx(a.big) >= 12, '雙人：P1 數字要模糊');
    assert.equal(blurPx(b.big), 0, `雙人：P2 數字應清晰（${b.big}）`);
    await page.evaluate(() => { match.sides[0].fogUntil = 0; match.sides[1].fogUntil = match.curStep() + 400; });
    await page.waitForFunction(() => document.querySelector('#camera2').classList.contains('fogged'));
    assert.equal(await page.evaluate(() => document.querySelector('#camera').classList.contains('fogged')), false, '雙人：換 P2 霧化後 P1 要恢復');
    assert.equal(errors.length, 0, `雙人 console 錯誤：${errors.join(' | ')}`);
    console.log('ok fog 2p');
  } finally {
    await g.close();
  }
}

await desktop();
await mobile();
await nophys();
await twoPlayer();
console.log('PASS fog-visibility');
