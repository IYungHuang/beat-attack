// W10c3：每日挑戰——入口、今天的題目、標準化配裝（不套用卡牌等級）、結算只記今日最佳、不發獎勵、最佳回放可看／分享。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const page = g.page;
try {
  await page.evaluate(() => { profile.tut1 = true; profile.tut2 = true; profile.starter = true; profile.coins = 500; profile.cardLevels = { FOG: 3, LOCK: 3, OVERDRIVE: 3, STEAL: 3 }; save(); renderMenu(); });
  await page.waitForSelector('#mDaily', { state: 'visible' });
  await page.click('#mDaily');
  await page.waitForSelector('#daily', { state: 'visible' });
  const d = await page.evaluate(() => todayDaily());
  const info = await page.textContent('#dlInfo');
  assert.ok(info.includes(d.date) && info.includes('#' + d.seed), info);
  assert.equal(await page.isVisible('#dlWatch'), false, '還沒有今日最佳');

  const play = async () => {
    await page.click('#dlStart');
    await page.waitForFunction(() => state.running && dailyRun, null, { timeout: T(10000) });
    const s = await page.evaluate(() => ({ loadout: ME().loadout, levels: JSON.stringify(ME().levels || {}), seed: deck.seed, growth: ME().growth || null }));
    assert.deepEqual(s.loadout, d.loadout, '卡組＝今天的題目');
    assert.equal(s.seed, d.seed, '牌堆種子＝今天的題目');
    assert.ok(!/3/.test(s.levels), '不套用卡牌等級：' + s.levels);
    assert.equal(s.growth, null, '不套用 PvE 成長');
    // 拍幾張目標牌再結束
    await page.waitForTimeout(T(4000));
    await page.evaluate(() => { for (const t of tracks) { const c = ME().tops[t.id]; if (c && TW(t).active && match.cardIsTarget(c, ME().prevs[t.id]) && !c.trap) slap(t); } });
    await page.waitForTimeout(T(300));
    return page.evaluate(() => { const sc = ME().score; finish(); return sc; });
  };
  const s1 = await play();
  await page.waitForSelector('#daily', { state: 'visible', timeout: T(5000) });
  const r1 = await page.evaluate(() => ({ daily: { date: profile.daily.date, tries: profile.daily.tries, best: profile.daily.best && profile.daily.best.score, hasReplay: !!(profile.daily.best && profile.daily.best.replay) }, coins: profile.coins, status: document.querySelector('#dlStatus').textContent }));
  assert.equal(r1.daily.date, d.date);
  assert.equal(r1.daily.tries, 1);
  assert.equal(r1.daily.best, s1);
  assert.ok(r1.daily.hasReplay, '存下今日最佳的回放');
  assert.match(r1.status, /今日新紀錄/);
  assert.equal(r1.coins, 500, '不發獎勵');
  assert.equal(await page.isVisible('#dlWatch'), true);
  // 第二次（分數較低或相同）：次數 +1，最佳不變
  const s2 = await page.evaluate(() => { startDaily(); return 0; });
  await page.waitForFunction(() => state.running && dailyRun, null, { timeout: T(10000) });
  await page.evaluate(() => finish());
  const r2 = await page.evaluate(() => ({ tries: profile.daily.tries, best: profile.daily.best.score }));
  assert.equal(r2.tries, 2);
  assert.equal(r2.best, Math.max(s1, s2));
  // 換日：題目換掉、紀錄清掉
  const next = await page.evaluate(() => { const d0 = BA.dailyDate(); profile.daily.date = '2000-01-01'; openDaily(); return { d0, rec: profile.daily }; });
  assert.equal(next.rec.date, next.d0); assert.equal(next.rec.tries, 0); assert.equal(next.rec.best, null);
  // 一般對戰仍套用卡牌等級（每日挑戰的標準化沒有外溢）
  const lv = await page.evaluate(() => { profile.loadout = ['FOG', 'LOCK', 'OVERDRIVE']; startMatch(); const l = JSON.stringify(ME().levels || {}); toMenu(); return l; });
  assert.match(lv, /3/, '一般對戰照常帶等級：' + lv);
  assert.deepEqual(g.errors, []);
  console.log('PASS daily');
} finally { await g.close(); }
