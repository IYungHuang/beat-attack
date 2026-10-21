import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE } from './helpers.mjs';

async function run(name, viewport) {
  const g = await launchGame(viewport);
  try {
    await g.page.evaluate(() => {
      startSong(BA.charts.practice, { kind: 'practice', loadout: [] });
      window.__slapper = setInterval(() => {
        for (const t of tracks) if (isTarget(t)) slap(t);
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
