// W20 甩牌的畫面與操作（規則由 tests/flick.test.mjs 守住）。
// 真的開一局：每張目標牌都是甩牌（rate 1），拍中後按方向鍵 → 牌飛走、NOVA 那一軌記干擾；NOVA 甩中 → 玩家那一軌蓋殘影。
// 也檢查回放 meta 記下 flick、方向鍵在沒有甩牌的局不做事。建議 BA_GPU=1。
import assert from 'node:assert/strict';
import { launchGame, GAME_URL, DESKTOP, T } from './helpers.mjs';

async function open(query = '') {
  const g = await launchGame(DESKTOP, { url: GAME_URL + query });
  await g.page.waitForFunction(() => typeof startMatch === 'function', null, { timeout: T(20000) });
  return g;
}
// 開局：NOVA 難度 hard、全部目標牌都是甩牌；nova＝NOVA 參數覆寫
async function start(page, nova = {}) {
  await page.evaluate((nova) => new Promise((res) => {
    profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE'];
    profile.novaLevel = 'hard';
    window.__fl = [];
    startMatch('full');
    match.on((e) => { if (/^flick/.test(e.type)) window.__fl.push({ ...e }); });
    const N = match.sides[1]; Object.assign(N.ai, { castChance: 0, harmChance: 0 }, nova);
    const f = () => { if (curStep() < 2) { requestAnimationFrame(f); return; } res(); };
    f();
  }), nova);
}
const evs = (page, type) => page.evaluate((type) => window.__fl.filter((e) => e.type === type), type);

async function runFlick() {
  const g = await open('?flick=1'); const { page, errors } = g;
  try {
    await start(page, { skill: 0 });
    const meta = await page.evaluate(() => ({ w: match.world.flick, rec: recorder && recorder.meta.flick }));
    assert.equal(meta.w.rate, 1, 'flick: ?flick=1 → 每張目標牌都是甩牌');
    assert.deepEqual(meta.rec, meta.w, 'flick: 回放 meta 記下甩牌參數');
    // 等到玩家桌上出現一張帶箭頭、還沒拍的目標牌
    const tr = await page.waitForFunction(() => {
      const t = tracks.find((x) => TW(x).active && x.el.classList.contains('flick-on') && ME().tops[x.id] && !ME().tops[x.id].slapped && match.isTarget(x.id) && clockNow() - ME().tops[x.id].t0 > 0.35 && clockNow() - ME().tops[x.id].t0 < 0.6); // 入場動畫已結束、離 PERFECT 窗口還遠
      return t ? { id: t.id, key: t.key, dir: ME().tops[t.id].flick } : null;
    }, null, { timeout: T(20000), polling: 30 }).then((h) => h.jsonValue());
    const arrow = await page.evaluate((id) => { const tk = tracks.find((x) => x.id === id), m = tk.el.querySelector('.flickfloor'); if (!tk.el.classList.contains('flick-on')) return { w: 0, h: 0 }; const r = m.getBoundingClientRect(); return { w: r.width, h: r.height, rot: tk.el.style.getPropertyValue('--frot') }; }, tr.id);
    assert.ok(arrow.w > 18 && arrow.h > 14, `flick: 箭頭看得到（${arrow.w.toFixed(0)}×${arrow.h.toFixed(0)}）`);
    assert.equal(arrow.rot, ['90deg', '0deg', '180deg', '-90deg'][tr.dir], 'flick: 箭頭方向對');
    await page.keyboard.press(tr.key);
    assert.equal((await evs(page, 'flickOpen')).length, 1, 'flick: 拍中開窗口');
    await page.keyboard.press(['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'][tr.dir]);
    const f = await evs(page, 'flick');
    assert.equal(f.length, 1); assert.equal(f[0].ok, true, 'flick: 方向鍵甩對');
    assert.ok(await page.evaluate(() => !!document.querySelector('.card.flicked')), 'flick: 牌飛出去');
    assert.ok(await page.evaluate(() => !!document.querySelector('#rvTops .chip.fcover')), 'flick: NOVA 小面板那一軌蓋上牌背');
    const aim = await evs(page, 'flickCover');
    assert.equal(aim.length, 1); assert.equal(aim[0].side, 1); assert.equal(aim[0].track, ['A', 'S', 'D', 'F'][tr.dir], 'flick: 蓋住 NOVA 對應的那一軌');
    assert.ok(await page.evaluate(() => recorder.inputs.some((x) => ['<', 'v', '^', '>'].includes(x[1]))), 'flick: 回放記下甩牌輸入');
    assert.deepEqual(errors, [], 'flick: 無頁面錯誤');
    console.log('  flick OK');
  } finally { await g.close(); }
}

async function runGhost() {
  const g = await open('?flick=1'); const { page, errors } = g;
  try {
    await start(page, { skill: 1, delayMin: 0.15, delayMax: 0.2 });
    await page.evaluate(() => { match.world.flick.novaOk = 1; });
    await page.waitForFunction(() => window.__fl.some((e) => e.type === 'flickCover' && e.side === 0), null, { timeout: T(30000), polling: 20 });
    const gh = (await evs(page, 'flickCover')).find((e) => e.side === 0);
    const on = await page.evaluate((id) => !!tracks.find((x) => x.id === id).pileEl.querySelector('.flickback:not(.mine)'), gh.track);
    assert.ok(on, 'cover: NOVA 甩中 → 玩家那一軌被牌背蓋住');
    await page.waitForTimeout(T(1000));
    assert.equal(await page.evaluate((id) => !!tracks.find((x) => x.id === id).pileEl.querySelector('.flickback'), gh.track), false, 'cover: 時間到牌背掀走');
    assert.deepEqual(errors, [], 'cover: 無頁面錯誤');
    console.log('  cover OK');
  } finally { await g.close(); }
}

async function runOff() {
  const g = await open('?flick=0'); const { page, errors } = g;
  try {
    await start(page, { skill: 0 });
    assert.equal(await page.evaluate(() => match.world.flick), undefined, 'off: ?flick=0 → 不出甩牌');
    await page.keyboard.press('ArrowLeft');
    assert.equal((await evs(page, 'flick')).length, 0, 'off: 方向鍵沒作用');
    assert.deepEqual(errors, [], 'off: 無頁面錯誤');
    console.log('  off OK');
  } finally { await g.close(); }
}

const only = process.env.BA_ONLY;
for (const [name, fn] of [['flick', runFlick], ['cover', runGhost], ['off', runOff]]) if (!only || only === name) await fn();
console.log('PASS flick');
