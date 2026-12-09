// 本機玩家＋三個存檔位＋存檔看得見（docs/superpowers/specs/2026-12-09-players-and-save-slots-design.md）
// 用法：node tests/browser/save-slots.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const L = 'beat-attack-proto-v03';
const seedOnce = (data) => async (page) => page.addInitScript((data) => {
  if (localStorage.getItem('__seeded')) return;
  localStorage.clear();
  for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v);
  localStorage.setItem('__seeded', '1');
}, data);

// ---- 第一段：接上目前這一格（Task 2）----
{
  const g = await launchGame(DESKTOP, { beforeGoto: seedOnce({ [L]: JSON.stringify({ coins: 777, theme: 'white', tut1: true, tut2: true, starter: true }), 'ba.cardHints': '{"SKIM":1}' }) });
  const { page } = g;
  try {
    let r = await page.evaluate(() => ({ coins: profile.coins, theme: document.documentElement.dataset.theme, roster: JSON.parse(localStorage.getItem('ba.players') || 'null'), pick: !!document.querySelector('#playerPick:not([hidden])') }));
    assert.equal(r.coins, 777, '1 old save loaded');
    assert.equal(r.theme, 'white', '1 theme from old save before paint');
    assert.ok(r.roster && r.roster.last.player === 'p1' && r.roster.last.slot === 1, '1 roster created ' + JSON.stringify(r.roster));
    assert.equal(r.pick, false, '1 no picker for one player one slot');

    r = await page.evaluate(() => ({ hint: profile.cardHints && profile.cardHints.SKIM }));
    assert.equal(r.hint, 1, '1 card hints migrated into slot');
    const popped = await page.evaluate(() => { let n = 0; const o = popAbility; window.popAbility = (...a) => { n++; return o(...a); }; cardHint('SKIM'); cardHint('DECOY'); window.popAbility = o; return n; });
    assert.equal(popped, 1, '1 SKIM already seen, DECOY new');
    assert.equal(await page.evaluate((L) => JSON.parse(localStorage.getItem(L)).cardHints.DECOY, L), 1, '1 card hint saved in slot');

    await page.evaluate(() => save());
    assert.equal(typeof (await page.evaluate((L) => JSON.parse(localStorage.getItem(L)).savedAt, L)), 'number', '1 savedAt written');

    // 換到 p1 第 2 格
    await page.evaluate((L) => {
      const r = JSON.parse(localStorage.getItem('ba.players')); r.last = { player: 'p1', slot: 2 }; localStorage.setItem('ba.players', JSON.stringify(r));
      localStorage.setItem(L + ':p1:2', JSON.stringify({ coins: 5, theme: 'neon' }));
    }, L);
    await page.reload();
    r = await page.evaluate((L) => ({ coins: profile.coins, theme: document.documentElement.dataset.theme, old: JSON.parse(localStorage.getItem(L)).coins }), L);
    assert.deepEqual(r, { coins: 5, theme: 'neon', old: 777 }, '1 slot 2 loaded, slot 1 untouched');
  } finally { await g.close(); }
}
console.log('save-slots: ok');
