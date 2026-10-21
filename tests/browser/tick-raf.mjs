// W6f：規則推進移出 rAF。把 requestAnimationFrame 換成空函式後，排程事件仍被引擎消化、漏拍判定與 NOVA 出手照常。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';
const g = await launchGame(DESKTOP);
try {
  const p = g.page;
  const r = await p.evaluate(async () => {
    profile.novaLevel = 'hell'; profile.loadout = ['OVERDRIVE']; startMatch('full');
    while (!(audio.ctx && state.running && audio.ctx.currentTime > songStart + 3)) await new Promise((r) => setTimeout(r, 20));
    let dealt = 0, aiDealt = 0; match.on((e) => { if (e.type === 'deal') dealt++; else if (e.type === 'aiDeal') aiDealt++; });
    window.requestAnimationFrame = () => 0; // rAF 停止：畫面不再更新
    await new Promise((r) => setTimeout(r, 100));
    const a = { misses: ME().misses + ME().lates, nova: NV().hits + NV().lates, step: curStep(), stale: 0 };
    await new Promise((r) => setTimeout(r, 6000));
    const now = clockNow();
    const stale = match.queue().filter((e) => e.t < now - 0.1).length; // 25 ms scheduler 應已消化
    return { a, dealt, aiDealt, misses: ME().misses + ME().lates, nova: NV().hits + NV().lates, step: curStep(), stale };
  });
  assert.ok(r.step - r.a.step > 40, `time advanced ${r.step - r.a.step} steps`);
  assert.equal(r.stale, 0, 'no overdue events left in the engine queue');
  assert.ok(r.dealt >= 3, `deals consumed without rAF: ${r.dealt}`);
  assert.ok(r.aiDealt >= 3, `NOVA kept receiving cards without rAF: ${r.aiDealt}`); // 出手（hits）是機率性的，只記錄
  // 教學：tut 模式（state.running＝false）也由 tick() 推進
  const tut = await p.evaluate(() => { const src = tick.toString(); return /state\.mode === 'tut'/.test(src) && /tick\(\)/.test(scheduler.toString()); });
  assert.ok(tut, 'scheduler drives tick() in tutorial mode too');
  assert.equal(g.errors.length, 0, g.errors.join('\n'));
  console.log(`PASS tick-raf (${r.step - r.a.step} steps without rAF, deals ${r.dealt}, NOVA ${r.a.nova}→${r.nova})`);
} finally { await g.close(); }
