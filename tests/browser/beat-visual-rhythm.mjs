// 視覺節拍器（無聲也能抓拍）：節奏模式下，每條開著的軌道有一個 .rb-tick 每拍閃一圈（只動 opacity），
// 心電圖筆頭的判定線每拍亮一下（src/ecg.js）。用法：node tests/browser/beat-visual-rhythm.mjs
import assert from 'node:assert/strict';
import { launchGame, GAME_URL, DESKTOP, T } from './helpers.mjs';

const g = await launchGame(process.env.VP ? { width: +process.env.VP.split('x')[0], height: +process.env.VP.split('x')[1] } : DESKTOP, { url: GAME_URL + '?flick=0&scene=off', rhythm: true });
const { page, errors } = g;
try {
  await page.waitForFunction(() => typeof startMatch === 'function', null, { timeout: T(20000) });
  await page.evaluate(() => { LATENCY.ms = 150; LATENCY.auto = false; profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE']; startMatch('full'); });
  await page.waitForFunction(() => curStep() >= 8, null, { timeout: T(15000) });
  const tk = await page.evaluate(() => new Promise((res) => {
    const lanes = tracks.filter((t) => !t.el.classList.contains('off'));
    const seen = new Set(); const end = clockNow() + 2.2;
    const f = () => {
      lanes.forEach((t, i) => { const el = t.pileEl.querySelector(':scope > .rb-tick'); if (el && el.getAnimations().length) seen.add(i); });
      if (clockNow() < end) { requestAnimationFrame(f); return; }
      const props = new Set();
      lanes.forEach((t) => t.pileEl.querySelectorAll(':scope > .rb-tick').forEach((el) => el.getAnimations().forEach((a) => a.effect.getKeyframes().forEach((k) => Object.keys(k).forEach((p) => props.add(p))))));
      res({ n: lanes.length, counts: lanes.map((t) => t.pileEl.querySelectorAll(':scope > .rb-tick').length), flashed: seen.size, props: [...props] });
    };
    f();
  }));
  assert.ok(tk.n >= 3, '至少 3 條軌道 ' + JSON.stringify(tk));
  assert.ok(tk.counts.every((c) => c === 1), '每條軌道一個 rb-tick ' + JSON.stringify(tk));
  assert.equal(tk.flashed, tk.n, '每條軌道的 rb-tick 都閃過 ' + JSON.stringify(tk));
  assert.ok(tk.props.every((p) => ['offset', 'easing', 'composite', 'computedOffset', 'opacity'].includes(p)), '只動 opacity ' + JSON.stringify(tk.props));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  assert.deepEqual(errors, [], '無頁面錯誤');
  console.log('PASS beat-visual-rhythm ' + JSON.stringify(tk));
} finally { await g.close(); }
