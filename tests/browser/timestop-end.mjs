// W10a2 §5：實際對局中 TIMESTOP 結束的「時停」能力飄字——牌面上有牌時，飄字頂端 ≥ 所有牌面底端，且不與任何牌或 dock 重疊。
// 用法：node tests/browser/timestop-end.mjs [--shot=/workspace/h-timestop-end.png]
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const shot = (process.argv.find((a) => a.startsWith('--shot=')) || '').slice(7);
const g = await launchGame(DESKTOP);
const { page, errors } = g;
try {
  await page.evaluate(() => {
    profile.loadout = ['TIMESTOP']; profile.novaLevel = 'normal';
    startMatch('full');
    window.__ts = null;
    match.on((e) => {
      if (e.type !== 'timestopEnd') return;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const R = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; };
        const pops = [...document.querySelectorAll('#pops .pop')].filter((p) => p.textContent.includes(ABIL.TIMESTOP.name));
        const cards = activeTracks().filter((t) => t.topEl && t.topEl.isConnected).map((t) => R(t.topEl));
        window.__ts = { e, playing: state.playing, running: state.running, lanes: activeTracks().length, pop: pops.length ? R(pops[pops.length - 1]) : null, cls: pops.length ? pops[pops.length - 1].className : '', cards, dock: R(document.querySelector('#dock')) };
      }));
    });
  });
  // 等到 3 軌以上都有牌，再施放時停
  await page.waitForFunction(() => state.playing && activeTracks().length >= 3 && activeTracks().filter((t) => t.topEl).length >= 3 && curStep() > 40, null, { timeout: 60000 });
  await page.evaluate(() => { ME().energy = 100; match.input(0, { type: 'ability', i: 0 }, MATCH_ENV.now()); });
  await page.waitForFunction(() => window.__ts, null, { timeout: 30000 });
  if (shot) await page.screenshot({ path: shot });
  const ts = await page.evaluate(() => window.__ts);
  assert.ok(ts.playing && ts.running, 'real gameplay, not paused');
  assert.ok(ts.lanes >= 3 && ts.cards.length >= 3, `lanes ${ts.lanes}, cards ${ts.cards.length}`);
  assert.ok(ts.pop, 'timestop pop exists');
  assert.ok(/\bbelow\b/.test(ts.cls), `pop below class: ${ts.cls}`);
  const maxBottom = Math.max(...ts.cards.map((c) => c.bottom));
  assert.ok(ts.pop.top >= maxBottom - 0.5, `pop.top ${ts.pop.top} ≥ max card bottom ${maxBottom}`);
  const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  ts.cards.forEach((c, i) => assert.ok(!hit(ts.pop, c), `pop overlaps card ${i}`));
  assert.ok(!hit(ts.pop, ts.dock), `pop overlaps dock (pop.bottom ${ts.pop.bottom}, dock.top ${ts.dock.top})`);
  assert.deepEqual(errors, [], `page errors:\n${errors.join('\n')}`);
  console.log(`PASS timestop-end: reward=${ts.e.reward} pop.top=${ts.pop.top.toFixed(1)} ≥ cardBottom=${maxBottom.toFixed(1)}, no card/dock overlap (${ts.cards.length} cards)`);
} finally {
  await g.close();
}
