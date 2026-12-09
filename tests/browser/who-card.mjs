// 交代玩家扮演誰：每個存檔位第一次進據點，桌上出現自己的人事卡＋阿哲的信，按「報到」收走（設計 docs/superpowers/specs/2026-12-09-who-card-design.md）
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const L = 'beat-attack-proto-v03';
const seed = (roster) => async (page) => page.addInitScript((roster) => {
  if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1');
  localStorage.clear(); localStorage.setItem('ba.players', JSON.stringify(roster));
}, roster);
const vis = (page, sel) => page.evaluate((sel) => { const el = document.querySelector(sel); return !!el && !el.hidden && el.getClientRects().length > 0; }, sel);

{
  const g = await launchGame(DESKTOP, { beforeGoto: seed({ v: 1, players: [{ id: 'p1', name: '<b>阿明</b>', createdAt: 1 }], last: { player: 'p1', slot: 1 }, cardHintsMigrated: true }) });
  const { page } = g;
  try {
    // 測試環境沒有開場：不會自己跳出來擋住其他測試
    await page.waitForTimeout(T(800));
    assert.equal(await vis(page, '#whoCard'), false, 'not shown by itself in tests');
    // 「誰在值班」開著時不出現
    await page.evaluate(() => { openPlayerPick(); whoCardMaybe(); });
    assert.equal(await vis(page, '#whoCard'), false, 'waits for the picker');
    await page.evaluate(() => closePlayerPick()); // 關掉後才出現
    await page.waitForSelector('#whoCard', { state: 'visible', timeout: T(3000) });
    const t = await page.textContent('#whoCard');
    for (const s of ['<b>阿明</b>', '夜班新人', '北港地下據點', '阿哲', '照片待補']) assert.ok(t.includes(s), 'card text has ' + s);
    assert.equal(await page.evaluate(() => document.querySelector('#whoCard b b')), null, 'name escaped');
    await page.click('#whoCardOk');
    await page.waitForSelector('#whoCard', { state: 'hidden', timeout: T(3000) });
    assert.equal(await page.evaluate(() => profile.toldWho), true, 'toldWho set');
    assert.equal(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).toldWho, L), true, 'toldWho saved');
    await page.evaluate(() => whoCardMaybe());
    await page.waitForTimeout(T(400));
    assert.equal(await vis(page, '#whoCard'), false, 'only once per slot');
  } finally { await g.close(); }
}
// 開場關掉後自己出現；手機橫放按得到「報到」，Enter 也能報到
{
  const g = await launchGame({ width: 844, height: 390 }, { cosmos: true });
  const { page } = g;
  try {
    await page.waitForFunction(() => document.querySelector('#cosmos') && ['gate', 'idle', 'hold'].includes(document.querySelector('#cosmos').dataset.phase), null, { timeout: T(20000) });
    await page.evaluate(() => cosmos.close());
    await page.waitForSelector('#whoCard', { state: 'visible', timeout: T(15000) });
    const box = await page.evaluate(() => { const r = document.querySelector('#whoCardOk').getBoundingClientRect(); return { b: r.bottom, r: r.right, h: innerHeight, w: innerWidth }; });
    assert.ok(box.b <= box.h && box.r <= box.w, 'OK button on screen ' + JSON.stringify(box));
    await page.keyboard.press('Enter');
    await page.waitForSelector('#whoCard', { state: 'hidden', timeout: T(3000) });
    assert.equal(await page.evaluate(() => profile.toldWho), true, 'Enter checks in');
  } finally { await g.close(); }
}
console.log('who-card: ok');
