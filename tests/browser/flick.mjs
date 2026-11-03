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
    match.on((e) => { if (/^flick/.test(e.type) || e.type === 'slapResult' || e.type === 'deal' || e.type === 'law') window.__fl.push({ type: e.type, side: e.side, track: e.track, dir: e.dir, best: e.best, res: e.res, grade: e.grade, from: e.from, until: e.until, t: clockNow() }); });
    const N = match.sides[1]; Object.assign(N.ai, { castChance: 0, harmChance: 0 }, nova);
    const f = () => { if (curStep() < 16) { requestAnimationFrame(f); return; } res(); }; // 避開開場第一段法則的邊界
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
    // 等到玩家桌上出現一張還沒拍的甩牌目標牌
    const tr = await page.waitForFunction(() => {
      const t = tracks.find((x) => TW(x).active && ME().tops[x.id] && ME().tops[x.id].flick != null && !ME().tops[x.id].slapped && match.isTarget(x.id) && clockNow() - ME().tops[x.id].t0 > 0.35 && clockNow() - ME().tops[x.id].t0 < 0.6); // 入場動畫已結束、離 PERFECT 窗口還遠
      if (!t) return null;
      const L = flickLanes(), best = ME().tops[t.id].flick, k = L.indexOf(best), keys = L.length >= 4 ? ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'] : ['ArrowLeft', 'ArrowUp', 'ArrowRight'];
      return { id: t.id, key: t.key, dir: best, n: L.length, arrowKey: keys[k] };
    }, null, { timeout: T(20000), polling: 30 }).then((h) => h.jsonValue());
    // 製作人 2026-11-02：拍之前看不出是甩牌（扇形不亮，免得變成「按這張」的提示）
    assert.equal(await page.evaluate(() => tracks.some((x) => x.el.classList.contains('flick-on'))), false, 'flick: 拍之前扇形不出現');
    await page.keyboard.press(tr.key);
    assert.ok((await evs(page, 'flickOpen')).some((e) => e.track === tr.id), 'flick: 拍中開窗口 ' + JSON.stringify({ tr, last: await page.evaluate((id) => window.__fl.filter((e) => e.track === id || e.type === 'law').slice(-6), tr.id) }));
    const fan = await page.evaluate((id) => { const tk = tracks.find((x) => x.id === id), m = tk.el.querySelector('.flickfloor .fh-fan'), r = m.getBoundingClientRect(); return { on: tk.el.classList.contains('flick-on'), w: r.width, h: r.height, parts: m.querySelectorAll('svg > path').length, best: [...m.querySelectorAll('path.best')].map((p) => +p.dataset.lane) }; }, tr.id);
    assert.ok(fan.on, 'flick: 拍中後扇形冒出來');
    assert.ok(fan.w > 40 && fan.h > 10, `flick: 扇形看得到（${fan.w.toFixed(0)}×${fan.h.toFixed(0)}）`);
    assert.equal(fan.parts, tr.n, 'flick: 扇形份數＝對手開著的軌數');
    assert.deepEqual(fan.best, [tr.dir], 'flick: 推薦那一份金色');
    await page.keyboard.press(tr.arrowKey);
    const f = (await evs(page, 'flick')).filter((e) => e.side === 0);
    assert.equal(f.length, 1); assert.equal(f[0].best, true, 'flick: 方向鍵選到推薦那一份');
    assert.ok(await page.evaluate(() => !!document.querySelector('.card.flicked')), 'flick: 牌飛出去');
    assert.ok(await page.evaluate(() => !!document.querySelector('#rvTops .chip.fhover, #rvTops .chip.fcover')), 'flick: NOVA 小面板那一格上方飄著牌背');
    const aim = (await evs(page, 'flickCover')).filter((e) => e.from === 0);
    assert.equal(aim.length, 1); assert.equal(aim[0].side, 1); assert.equal(aim[0].track, ['A', 'S', 'D', 'F'][tr.dir], 'flick: 蓋住 NOVA 對應的那一軌');
    assert.ok(await page.evaluate(() => recorder.inputs.some((x) => ['<', 'v', '^', '>'].includes(x[1]))), 'flick: 回放記下甩牌輸入');
    assert.deepEqual(errors, [], 'flick: 無頁面錯誤');
    console.log('  flick OK');
  } finally { await g.close(); }
}

// 甩牌窗口內同一軌又發了下一張（節奏模式同軌只隔兩拍）：飛走的必須是拍中的那張，新的頂牌留著、之後拍它不出錯
async function runNextCard() {
  const g = await open('?flick=1'); const { page, errors } = g;
  try {
    await start(page, { skill: 0 });
    const tr = await page.waitForFunction(() => {
      const t = tracks.find((x) => TW(x).active && ME().tops[x.id] && ME().tops[x.id].flick != null && !ME().tops[x.id].slapped && match.isTarget(x.id) && clockNow() - ME().tops[x.id].t0 > 0.35 && clockNow() - ME().tops[x.id].t0 < 0.6);
      if (!t) return null;
      const L = flickLanes(), k = L.indexOf(ME().tops[t.id].flick), keys = L.length >= 4 ? ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'] : ['ArrowLeft', 'ArrowUp', 'ArrowRight'];
      return { id: t.id, key: t.key, arrowKey: keys[k] };
    }, null, { timeout: T(20000), polling: 30 }).then((h) => h.jsonValue());
    await page.keyboard.press(tr.key);
    assert.ok((await evs(page, 'flickOpen')).some((e) => e.track === tr.id), 'next: 拍中開窗口');
    await page.evaluate((id) => {
      const tk = tracks.find((x) => x.id === id);
      window.__old = tk.topEl;
      match.dealNow(0, id, curStep(), clockNow(), clockNow()); flushDeals();
      window.__new = tk.topEl;
    }, tr.id);
    assert.ok(await page.evaluate(() => !!window.__new && window.__new !== window.__old), 'next: 窗口內同軌發下一張');
    await page.keyboard.press(tr.arrowKey);
    const st = await page.evaluate((id) => { const tk = tracks.find((x) => x.id === id); return { oldFlicked: __old.classList.contains('flicked'), newFlying: __new.classList.contains('flying'), topIsNew: tk.topEl === __new }; }, tr.id);
    assert.deepEqual(st, { oldFlicked: true, newFlying: false, topIsNew: true }, 'next: 飛走的是拍中的那張，新頂牌留著');
    await page.keyboard.press(tr.key);
    assert.deepEqual(errors, [], 'next: 之後拍新的頂牌無頁面錯誤');
    console.log('  next OK');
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
    await page.evaluate((id) => { window.__fb = tracks.find((x) => x.id === id)._fb; }, gh.track);
    // 牌背停著，等那一軌下一張發到底下（flickCoverNext）才計時；時間到這一張牌背要掀走
    const nx = await page.waitForFunction((id) => window.__fl.find((e) => e.type === 'flickCoverNext' && e.side === 0 && e.track === id), gh.track, { timeout: T(30000), polling: 20 }).then((h) => h.jsonValue());
    assert.ok(await page.evaluate(() => window.__fb.isConnected), 'cover: 下一張發下時牌背還壓著');
    await page.waitForFunction((u) => clockNow() > u + 0.3, nx.until, { timeout: T(10000), polling: 30 });
    assert.equal(await page.evaluate(() => window.__fb.isConnected), false, 'cover: 下一張蓋滿時間後牌背掀走');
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
for (const [name, fn] of [['flick', runFlick], ['next', runNextCard], ['cover', runGhost], ['off', runOff]]) if (!only || only === name) await fn();
console.log('PASS flick');
