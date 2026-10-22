// W10a2 §1：法則提示呼吸脈動（純 CSS）；減少動態（系統設定與遊戲內設定）＝只動 opacity 的慢脈動；以中心縮放不漂移。
// 用法：node tests/browser/law-breathe.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page, errors } = g;
const anim = () => page.evaluate(() => {
  const cs = getComputedStyle(document.querySelector('#lawRibbon'));
  return { name: cs.animationName, dur: cs.animationDuration };
});
try {
  await page.evaluate(() => { startSong(BA.charts.practice, { kind: 'practice', loadout: [] }); state.running = false; state.playing = false; });
  let a = await anim();
  assert.match(a.name, /(^|,\s*)lawBreathe($|,)/, `normal: ${a.name}`);
  assert.match(a.dur, /2\.4s/, `normal duration ${a.dur}`);
  const kf = await page.evaluate(() => {
    const out = {};
    for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch { continue; }
      for (const r of rules) if (r.type === CSSRule.KEYFRAMES_RULE && /^lawBreathe/.test(r.name)) out[r.name] = r.cssText; }
    return out;
  });
  assert.ok(/scale\(1\.03\)/.test(kf.lawBreathe), 'normal keyframes scale 1.03');
  assert.ok(kf.lawBreatheSoft && !/transform/.test(kf.lawBreatheSoft) && !/box-shadow/.test(kf.lawBreatheSoft), 'soft keyframes opacity only');
  // 中心不漂移
  const cx = () => page.evaluate(() => { const r = document.querySelector('#lawRibbon').getBoundingClientRect(); return r.left + r.width / 2; });
  const c0 = await cx(); await page.waitForTimeout(1200); const c1 = await cx();
  assert.ok(Math.abs(c0 - c1) < 1, `center drift ${c0} → ${c1}`);
  // 遊戲內「減少動態」
  await page.evaluate(() => document.body.classList.add('reduced-motion'));
  a = await anim();
  assert.match(a.name, /lawBreatheSoft/, `body.reduced-motion: ${a.name}`); assert.match(a.dur, /4s/);
  await page.evaluate(() => document.body.classList.remove('reduced-motion'));
  // 系統 prefers-reduced-motion
  await page.emulateMedia({ reducedMotion: 'reduce' });
  a = await anim();
  assert.match(a.name, /lawBreatheSoft/, `media reduce: ${a.name}`); assert.match(a.dur, /4s/);
  assert.deepEqual(errors, [], `page errors:\n${errors.join('\n')}`);
  console.log('PASS law-breathe: 2.4s breathe; reduced-motion (media + body class) = 4s opacity-only; no drift');
} finally {
  await g.close();
}
