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
    await page.evaluate(() => save()); // 提示只記在記憶體，跟下一次正常存檔一起寫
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
// ---- 第二段：誰在值班（Task 3）----
{
  const pin = await (async () => { const m = await import('../../src/players.js'); return (m.default || m).players.hashPin('1234'); })();
  const roster = { v: 1, players: [{ id: 'p1', name: '阿明', createdAt: 1 }, { id: 'p2', name: '小華', createdAt: 2, pinHash: pin }], last: { player: 'p1', slot: 1 }, cardHintsMigrated: true };
  const g = await launchGame(DESKTOP, { beforeGoto: seedOnce({
    'ba.players': JSON.stringify(roster),
    [L]: JSON.stringify({ coins: 120, savedAt: Date.now() - 3600e3, story: { day: 3 }, tut1: true, tut2: true, starter: true }),
    [L + ':p1:2']: JSON.stringify({ coins: 300, savedAt: Date.now() - 86400e3 * 3, tut1: true, tut2: true, starter: true }),
  }) });
  const { page } = g;
  const vis = (sel) => page.evaluate((sel) => { const el = document.querySelector(sel); return !!el && !el.hidden && el.getClientRects().length > 0; }, sel);
  const rosterNow = () => page.evaluate(() => JSON.parse(localStorage.getItem('ba.players')));
  try {
    // 2 位玩家 → 開機跳選擇畫面，預選 p1 第 1 格；摘要寫出第 3 天、120
    await page.waitForSelector('#playerPick', { state: 'visible', timeout: T(10000) });
    let t = await page.textContent('#playerPick');
    assert.ok(t.includes('誰在值班') && t.includes('阿明') && t.includes('小華'), '2 picker lists players');
    // Tab 不會跑到後方的選單
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab');
      assert.ok(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('#playerPick')), `tab ${i} stays inside the pick screen`);
    }
    await page.focus('#playerPick .pp-slot.is-last .pp-open'); // Tab 走完後回到預設鍵，再按 Enter 繼續
    const s1 = await page.textContent('#playerPick .pp-slot[data-slot="1"]');
    assert.ok(s1.includes('第 3 天') && s1.includes('120'), '2 slot summary ' + s1);
    assert.ok(await page.evaluate(() => document.querySelector('#playerPick .pp-slot[data-slot="1"]').classList.contains('is-last')), '2 last slot marked');
    // Enter → 繼續上次那格，選擇畫面關閉
    await page.keyboard.press('Enter');
    await page.waitForSelector('#playerPick', { state: 'hidden' });
    assert.equal(await page.evaluate(() => profile.coins), 120, '2 continued p1/1');
    // 選完人員後第一次進據點：先報到（人事卡細節在 who-card.mjs）
    await page.waitForSelector('#whoCard', { state: 'visible', timeout: T(3000) });
    await page.click('#whoCardOk');
    await page.waitForSelector('#whoCard', { state: 'hidden', timeout: T(3000) });

    // 主選單按鈕可以再打開
    assert.ok(await vis('#btnPlayers'), '2 menu button');
    await page.click('#btnPlayers');
    await page.waitForSelector('#playerPick', { state: 'visible' });

    // 點小華 → 要密碼；0000 錯、1234 對
    await page.click('#playerPick .pp-player[data-id="p2"]');
    await page.waitForSelector('#ppPin', { state: 'visible' });
    await page.fill('#ppPin', '0000'); await page.click('#ppOk');
    assert.ok(await vis('#ppPinErr'), '2 wrong pin error');
    assert.equal((await rosterNow()).last.player, 'p1', '2 not switched on wrong pin');
    await page.fill('#ppPin', '1234'); await page.click('#ppOk');
    await page.waitForSelector('#ppPin', { state: 'hidden' });
    t = await page.textContent('#playerPick .pp-slots');
    assert.ok(t.includes('小華'), '2 shows p2 dossiers ' + t);
    assert.equal(await page.locator('#playerPick .pp-slot.is-empty').count(), 3, '2 p2 has three empty slots');

    // 開新卷宗（p2 第 1 格）→ 重新載入；沒有再跳選擇畫面、名冊 last 為 p2/1、新存檔
    await Promise.all([page.waitForEvent('load'), page.click('#playerPick .pp-slot[data-slot="1"] .pp-go')]);
    await page.waitForFunction(() => typeof profile === 'object');
    await page.waitForTimeout(T(600));
    assert.equal(await vis('#playerPick'), false, '2 no picker loop after switch');
    assert.deepEqual((await rosterNow()).last, { player: 'p2', slot: 1 }, '2 roster last p2/1');
    assert.equal(await page.evaluate(() => profile.coins), 0, '2 fresh save');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('ba.switched')), null, '2 switch flag cleared');
    // 新存檔位第一次進據點：出人事卡（who-card.mjs 測細節），先報到
    await page.waitForSelector('#whoCard', { state: 'visible', timeout: T(3000) });
    await page.click('#whoCardOk');
    await page.waitForSelector('#whoCard', { state: 'hidden', timeout: T(3000) });
    await page.evaluate(() => { profile.coins = 9; save(); });

    // 刪 p1 第 2 格（不是正在玩的）：確認寫「無法復原」
    await page.click('#btnPlayers');
    await page.waitForSelector('#playerPick', { state: 'visible' });
    await page.click('#playerPick .pp-player[data-id="p1"]'); // 阿明沒有密碼
    await page.click('#playerPick .pp-slot[data-slot="2"] .pp-burn');
    t = await page.textContent('#ppDialog');
    assert.ok(t.includes('無法復原') && t.includes('300'), '2 delete confirm text ' + t);
    await page.click('#ppOk');
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), L + ':p1:2'), null, '2 slot deleted');
    assert.ok(await page.evaluate(() => document.querySelector('#playerPick .pp-slot[data-slot="2"]').classList.contains('is-empty')), '2 slot now empty');

    // 刪正在玩的那格（p2/1）：留在選擇畫面、不能關掉、不會寫回那格
    await page.click('#playerPick .pp-player[data-id="p2"]'); // 小華就是正在玩的人：不用再問密碼
    assert.equal(await vis('#ppPin'), false, '2 no PIN for the current player');
    await page.click('#playerPick .pp-slot[data-slot="1"] .pp-burn');
    await page.click('#ppOk');
    assert.ok(await vis('#playerPick'), '2 picker stays after deleting current slot');
    await page.keyboard.press('Escape');
    assert.ok(await vis('#playerPick'), '2 cannot close without choosing');
    await page.evaluate(() => save());
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), L + ':p2:1'), null, '2 deleted current slot not written back');

    // 刪正在玩的玩家 p2：要輸入名字
    await page.click('#ppDelPlayer');
    await page.fill('#ppName', '小');
    assert.equal(await page.isDisabled('#ppOk'), true, '2 delete disabled until name typed');
    await page.fill('#ppName', '小華');
    await page.click('#ppOk');
    let r = await rosterNow();
    assert.deepEqual(r.players.map((p) => p.id), ['p1'], '2 p2 removed');
    assert.deepEqual(r.last, { player: 'p1', slot: 1 }, '2 last moved to p1/1');
    assert.ok(await vis('#playerPick'), '2 back on picker');

    // 新增人員（不設密碼）
    await page.click('#playerPick .pp-add');
    await page.fill('#ppNewName', '阿哲');
    await page.click('#ppOk');
    r = await rosterNow();
    assert.ok(r.players.some((p) => p.name === '阿哲' && !p.pinHash), '2 new player added');
  } finally { await g.close(); }
}
// 1 位 1 格：開機不跳
{
  const g = await launchGame(DESKTOP, { beforeGoto: seedOnce({ [L]: JSON.stringify({ coins: 1 }) }) });
  try {
    await g.page.waitForTimeout(T(800));
    assert.equal(await g.page.evaluate(() => { const el = document.querySelector('#playerPick'); return !!el && !el.hidden; }), false, '2 single player no picker');
  } finally { await g.close(); }
}
// ---- 第三段：💾 已存檔與第一次說明（Task 4）----
{
  const g = await launchGame(DESKTOP, { beforeGoto: seedOnce({ [L]: JSON.stringify({ coins: 5, tut1: true, tut2: true, starter: true, latencyPrompted: true }) }) });
  const { page } = g;
  const vis = (sel) => page.evaluate((sel) => { const el = document.querySelector(sel); return !!el && !el.hidden && el.getClientRects().length > 0; }, sel);
  const shows = () => page.evaluate(() => window.__badgeShows);
  try {
    await page.evaluate(() => {
      window.__badgeShows = 0;
      new MutationObserver(() => { const b = document.querySelector('#saveBadge'); if (b && !b.hidden && !b.dataset.counted) { b.dataset.counted = '1'; window.__badgeShows++; } if (b && b.hidden) delete b.dataset.counted; })
        .observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
    });
    // 主選單 save() → 顯示「已存檔」，1.5 秒後收掉（先等開機時自己存檔的節流時間過去）
    await page.waitForTimeout(T(3200));
    await page.evaluate(() => save());
    await page.waitForSelector('#saveBadge', { state: 'visible', timeout: T(2000) });
    assert.ok((await page.textContent('#saveBadge')).includes('已存檔'), '3 badge text');
    await page.waitForSelector('#saveBadge', { state: 'hidden', timeout: T(3000) });
    // 3 秒內連 save() 3 次 → 只出現 1 次
    await page.waitForTimeout(T(3200));
    const before = await shows();
    await page.evaluate(() => { save(); setTimeout(save, 400); setTimeout(save, 900); });
    await page.waitForTimeout(T(2600));
    assert.equal((await shows()) - before, 1, '3 throttled to one show');

    // 一曲中 save() → 不顯示；結算 → 顯示 1 次；新格第一次結算 → 說明便條
    await page.waitForTimeout(T(3200));
    await page.evaluate(() => { profile.lastSong = 'night'; profile.owned = { FOG: 1, ABSORB: 1, OVERDRIVE: 1 }; profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE']; startMatch(); });
    await page.waitForFunction(() => state.running, null, { timeout: T(15000) });
    const mid = await shows();
    await page.evaluate(() => save());
    await page.waitForTimeout(T(500));
    assert.equal(await vis('#saveBadge'), false, '3 no badge mid-song');
    assert.equal(await shows(), mid, '3 no badge count mid-song');
    await page.evaluate(() => { ME().score = 99999; ME().hits = 100; finish(); });
    await page.waitForSelector('#results', { state: 'visible' });
    await page.waitForTimeout(T(600));
    assert.equal((await shows()) - mid, 1, '3 one badge at results');
    await page.waitForSelector('#saveTold', { state: 'visible', timeout: T(3000) });
    const told = await page.textContent('#saveTold');
    assert.ok(told.includes('自動存檔') && told.includes('這台裝置'), '3 explainer text ' + told);
    await page.click('#saveToldOk');
    await page.waitForSelector('#saveTold', { state: 'hidden' });
    assert.equal(await page.evaluate(() => profile.toldSave), true, '3 toldSave set');
    assert.equal(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).toldSave, L), true, '3 toldSave saved');

    // 再打一曲 → 不再出現
    await page.evaluate(() => startMatch());
    await page.waitForFunction(() => state.running, null, { timeout: T(15000) });
    await page.evaluate(() => finish());
    await page.waitForSelector('#results', { state: 'visible' });
    await page.waitForTimeout(T(1500));
    assert.equal(await vis('#saveTold'), false, '3 explainer only once');

    // 一曲中第一次碰到卡牌提示：不寫存檔（一曲打一半離開，那一曲不會留下）；中途離開回主選單不閃 💾
    await page.waitForTimeout(T(3200));
    await page.evaluate(() => { delete profile.cardHints; save(); startMatch(); });
    await page.waitForFunction(() => state.running, null, { timeout: T(15000) });
    const quitShows = await shows();
    await page.evaluate(() => save()); // 一曲中存檔（例如第一次碰到機制）
    await page.evaluate(() => { state.running = false; state.playing = false; show('#menu'); });
    await page.waitForTimeout(T(600));
    assert.equal(await shows(), quitShows, '3 no badge after quitting mid-song');
  } finally { await g.close(); }
}
// 一曲中的卡牌提示不呼叫 save()
{
  const g = await launchGame(DESKTOP, { beforeGoto: seedOnce({ [L]: JSON.stringify({ coins: 5, tut1: true, tut2: true, starter: true, latencyPrompted: true }) }) });
  const { page } = g;
  try {
    await page.evaluate(() => { profile.lastSong = 'night'; profile.owned = { FOG: 1, ABSORB: 1, OVERDRIVE: 1 }; profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE']; startMatch(); });
    await page.waitForFunction(() => state.running, null, { timeout: T(15000) });
    const before = await page.evaluate((k) => localStorage.getItem(k), L);
    await page.waitForTimeout(T(50));
    await page.evaluate(() => cardHint('DECOY'));
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), L), before, '3 cardHint mid-song does not write the save');
    assert.equal(await page.evaluate(() => profile.cardHints.DECOY), 1, '3 hint remembered in memory');
  } finally { await g.close(); }
}
console.log('save-slots: ok');
