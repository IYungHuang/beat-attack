// W24 教學（設計 docs/design/w24-onboarding-settings.md）：教學改用節奏模式（慢速譜）。
// 用法：node tests/browser/tutorial-rhythm.mjs（建議 BA_GPU=1）
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const g = await launchGame(DESKTOP, { rhythm: true });
const { page, errors } = g;
try {
  await page.waitForFunction(() => typeof startTutorial === 'function', null, { timeout: T(20000) });
  await page.evaluate(() => {
    LATENCY.ms = 0; LATENCY.auto = false;
    window.__tutEv = [];
    const f = window.tutEvent; window.tutEvent = function (e) { window.__tutEv.push(e); return f(e); };
    startTutorial(1);
  });
  await sleep(T(800));
  // 1. 節奏模式＋慢速譜
  const env = await page.evaluate(() => ({ rhythm: !!match.world.rhythm, bpm: Math.round(60 / (STEP * 4)), want: BA.ONBOARD_CFG && BA.ONBOARD_CFG.tutBpm }));
  assert.equal(env.rhythm, true, '教學開節奏模式');
  assert.equal(env.bpm, env.want, `教學慢速譜 ${env.bpm} BPM`);
  // 2. 放一張雙生牌：有拍擊點光環；在拍擊點拍 → 教學收到 ON BEAT
  await page.evaluate(() => { place('A', K(4, 'CYAN', '●'), K(4, 'RED', '★')); });
  await sleep(T(150));
  assert.ok(await page.evaluate(() => !!trackById('A').topEl.querySelector('.rb-ring')), '教學放的牌有拍擊點光環');
  await page.evaluate(() => new Promise((res) => {
    const c = ME().tops.A, at = c.t0 + 4 * STEP;
    const iv = setInterval(() => { if (inputNow() >= at) { clearInterval(iv); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', bubbles: true })); setTimeout(() => { window.dispatchEvent(new KeyboardEvent('keyup', { key: 'a', code: 'KeyA', bubbles: true })); res(); }, 60); } }, 2);
  }));
  await sleep(T(200));
  const ev = await page.evaluate(() => window.__tutEv.filter((e) => e.type === 'rhythm').map((e) => e.kind));
  assert.ok(ev.includes('onbeat'), `教學收到律動事件 ${JSON.stringify(ev)}`);
  // 3. 法則標籤不壓在教學文字上
  const ov = await page.evaluate(() => {
    const a = $('#lawRibbon'), b = $('#coach'); if (!a || !b || b.hidden) return false;
    const cs = getComputedStyle(a); if (cs.display === 'none' || +cs.opacity < 0.05) return false;
    const r = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    return r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom;
  });
  assert.equal(ov, false, '法則標籤不壓在教學文字上');
  // 4. 離開教學 → 正式對戰：拍長是正式譜的、教學已結束
  await page.click('#cExit');
  await sleep(T(500));
  await page.evaluate(() => { profile.tut1 = true; profile.tut2 = true; profile.starter = true; profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE']; startMatch('full'); });
  await sleep(T(800));
  const after = await page.evaluate(() => ({ bpm: Math.round(60 / (STEP * 4)), want: BA.charts.full.bpm, tut: tut.active, mode: state.mode }));
  assert.equal(after.bpm, after.want, '正式對戰用正式譜的拍長');
  assert.equal(after.tut, false, '教學已結束');
  assert.deepEqual(errors, [], '無頁面錯誤');
  console.log('PASS tutorial-rhythm');
} finally { await g.close(); }
