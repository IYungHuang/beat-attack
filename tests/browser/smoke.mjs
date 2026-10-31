import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE } from './helpers.mjs';

async function run(name, viewport) {
  const g = await launchGame(viewport);
  try {
    // index.html 的 CSS 沒有被多餘的 } 吃掉規則（W18a 曾讓雙人局縮小地板的規則消失）
    const sels = await g.page.evaluate(() => [...document.styleSheets].flatMap((ss) => { try { return [...ss.cssRules].map((r) => r.selectorText || ''); } catch (e) { return []; } }));
    assert.ok(sels.some((s) => s.includes('body.two-p .floor')), `${name}: 找不到 body.two-p .floor 規則`);
    await g.page.evaluate(() => {
      startSong(BA.charts.practice, { kind: 'practice', loadout: [] });
      window.__slapper = setInterval(() => {
        for (const t of tracks) if (match.cardIsTarget(SD(t).tops[t.id], SD(t).prevs[t.id])) slap(t);
      }, 100);
    });
    await g.page.waitForFunction(() => state.running === false, null, { timeout: 40000, polling: 200 });
    const hits = await g.page.evaluate(() => { clearInterval(window.__slapper); return match.sides[0].hits; });
    assert.equal(g.errors.length, 0, `${name}: page errors:\n${g.errors.join('\n')}`);
    assert.ok(hits > 0, `${name}: expected hits > 0, got ${hits}`);
    console.log(`PASS ${name} ${viewport.width}x${viewport.height} hits=${hits}`);
  } finally {
    await g.close();
  }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
