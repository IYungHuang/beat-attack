// 拍過的牌留下記號（製作人 2026-11-02 選 A）：拍中＝牌沉下、變淡、右上角綠勾；拍錯／陷阱＝灰階、右上角紅叉；
// 太慢（LATE）＝沉下、灰勾。數字要讀得清楚（透明度不低於 0.7）。成為殘影（prev）後記號消失。
// 用法：node tests/browser/slapped-mark.mjs（建議 BA_GPU=1）
import assert from 'node:assert/strict';
import { launchGame, GAME_URL, DESKTOP, T } from './helpers.mjs';

const g = await launchGame(DESKTOP, { url: GAME_URL + '?flick=0&scene=off' });
const { page, errors } = g;
try {
  await page.waitForFunction(() => typeof startMatch === 'function', null, { timeout: T(20000) });
  await page.evaluate(() => new Promise((res) => {
    profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE'];
    profile.novaLevel = 'easy';
    startMatch('full');
    Object.assign(match.sides[1].ai, { castChance: 0, harmChance: 0 });
    const f = () => { if (curStep() < 16) { requestAnimationFrame(f); return; } res(); }; f();
  }));
  // 找一張剛出現、還沒拍的牌：want＝'target' 拍中、'wrong' 拍錯（非目標、非陷阱、非鬼牌）
  const pick = (want) => page.waitForFunction((want) => {
    const t = tracks.find((x) => {
      const c = TW(x).active && ME().tops[x.id];
      if (!c || c.slapped || c.joker || c.banned || c.trap || !x.topEl) return false;
      const age = clockNow() - c.t0;
      return age > 0.3 && age < 0.55 && (want === 'target' ? match.isTarget(x.id) : !match.isTarget(x.id));
    });
    return t ? { id: t.id, key: t.key } : null;
  }, want, { timeout: T(30000), polling: 30 }).then((h) => h.jsonValue());
  const look = (id) => page.evaluate((id) => {
    const t = tracks.find((x) => x.id === id), el = t.topEl, face = el.querySelector('.face');
    const mk = getComputedStyle(el, '::after');
    return { cls: el.className, op: +getComputedStyle(face).opacity, tf: getComputedStyle(face).transform, filter: getComputedStyle(face).filter, mark: mk.content, markBg: mk.backgroundColor, markDisp: mk.display };
  }, id);

  const hit = await pick('target');
  const before = await look(hit.id);
  assert.ok(before.mark === 'none' || before.mark === 'normal' || before.mark === '""' || before.markDisp === 'none', '拍之前沒有記號 ' + JSON.stringify(before));
  await page.keyboard.press(hit.key);
  await page.waitForTimeout(700); // 彈跳動畫（0.4 秒）結束、沉下去的過渡跑完
  const h = await look(hit.id);
  assert.ok(/\bsm-hit\b/.test(h.cls), '拍中 → sm-hit ' + h.cls);
  assert.equal(h.mark, '"✓"', '拍中 → 右上角綠勾');
  assert.ok(h.op >= 0.7 && h.op < 0.95, `拍中 → 變淡但讀得清楚（opacity ${h.op}）`);
  assert.notEqual(h.tf, 'none', '拍中 → 沉下去（transform）');

  const bad = await pick('wrong');
  await page.keyboard.press(bad.key);
  await page.waitForTimeout(500);
  const b = await look(bad.id);
  assert.ok(/\bsm-bad\b/.test(b.cls), '拍錯 → sm-bad ' + b.cls);
  assert.equal(b.mark, '"✕"', '拍錯 → 右上角紅叉');
  assert.ok(/grayscale/.test(b.filter), '拍錯 → 灰階 ' + b.filter);
  assert.ok(b.op >= 0.7, `拍錯 → 數字仍讀得清楚（opacity ${b.op}）`);

  // 變成殘影後記號消失（等那一軌發下一張）
  await page.waitForFunction((id) => { const t = tracks.find((x) => x.id === id); const p = t.pileEl.querySelector('.card.prev.sm-hit, .card.prev.sm-bad'); return !!p; }, hit.id, { timeout: T(15000), polling: 50 }).catch(() => {});
  const prevMark = await page.evaluate(() => [...document.querySelectorAll('.card.prev')].map((el) => getComputedStyle(el, '::after').content).filter((c) => c === '"✓"' || c === '"✕"'));
  assert.deepEqual(prevMark, [], '殘影不留記號');
  assert.deepEqual(errors, [], '無頁面錯誤');
  console.log('PASS slapped-mark');
} finally { await g.close(); }
