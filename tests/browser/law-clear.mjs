// 規則字不擋牌：每種版型、2～4 軌，每張牌的上緣都要在規則字下面（遠方版型 DRIFT 曾在矮視窗擋住中間牌後面那張）。
// 用法：node tests/browser/law-clear.mjs（BA_OUT_DIR 指定時輸出截圖）
import assert from 'node:assert/strict';
import { launchGame, T } from './helpers.mjs';

const OUT = process.env.BA_OUT_DIR;
for (const vp of [{ width: 1280, height: 720 }, { width: 1280, height: 800 }, { width: 1728, height: 1000 }]) {
  const g = await launchGame(vp);
  const { page, errors } = g;
  try {
    await page.waitForSelector('#menu:not([hidden])');
    await page.evaluate(() => { profile.tut1 = true; profile.tut2 = true; profile.starter = true; profile.latencyPrompted = true; save(); startSong(BA.charts.goal, { kind: 'versus', loadout: [] }); });
    await page.waitForFunction(() => /主歌/.test($('#secName').textContent), null, { timeout: T(25000) }); // 離下個段落最遠，量測時不會被真的段落蓋掉
    for (const name of Object.keys(await page.evaluate(() => Object.fromEntries(Object.keys(LAYOUTS).map((k) => [k, 1]))))) {
      for (const n of [2, 3, 4]) {
        const ok = await page.evaluate(([name, n]) => {
          if (!LAYOUTS[name][n]) return false;
          // 量版型本身：每軌放兩張牌的位置用現有牌，只改軌道數與版型
          tracks.forEach((t, i) => { TW(t).active = i < n; });
          renderSection({ ...BA.charts.goal.sections[0], layout: name }, false);
          return true;
        }, [name, n]);
        if (!ok) continue;
        await page.waitForTimeout(T(1500)); // 過場 1 秒＋鏡頭
        const r = await page.evaluate(() => {
          const law = $('#lawBox').getBoundingClientRect();
          return tracks.filter((t) => TW(t).active).flatMap((t) => [...t.el.querySelectorAll('.card')].map((c) => {
            const b = c.getBoundingClientRect();
            return { id: t.id, top: Math.round(b.top), hit: b.width > 0 && b.left < law.right && b.right > law.left && b.top < law.bottom, law: Math.round(law.bottom) };
          }));
        });
        assert.deepEqual(r.filter((x) => x.hit), [], `${vp.width}x${vp.height} ${name} ${n} 軌：牌被規則字擋住`);
        if (OUT && name === 'DRIFT' && n === 3 && vp.height === 720) await page.screenshot({ path: `${OUT}/law-clear-drift.png` });
      }
      await page.evaluate(() => { /* 量測期間段落可能前進，不影響版型 */ });
    }
    assert.deepEqual(errors, [], errors.join('\n'));
  } finally { await g.close(); }
}
console.log('PASS law-clear: 各版型、2～4 軌、三種視窗，牌都不被規則字擋住');
