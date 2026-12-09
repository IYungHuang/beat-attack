// W24 Task 4：第一次碰到的機制——對戰中一行提示（每台裝置一次）、結算「這局新發現」、示範與小練習回到同一個結算畫面。
// 用法：node tests/browser/mech-tips.mjs（設計 docs/design/w24-onboarding-settings.md §6）
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const g = await launchGame(DESKTOP, { rhythm: true });
const { page, errors } = g;
const tips = () => page.evaluate(() => window.__tips.slice());
// 對戰：引擎事件經 onMatchEvent 進來；這裡直接送換位、按太久的事件給 mechHook（不經畫面），看提示與紀錄
const startMatch = () => page.evaluate(() => {
  startSong(BA.charts.practice, { kind: 'match', loadout: [], rival: true, castChance: 0.0001, skill: 0.0001 });
  window.__tips = [];
});
const fire = () => page.evaluate(() => {
  mechHook({ type: 'fx', side: 0, fx: 'SWAP' });
  mechHook({ type: 'rhythm', side: 0, kind: 'holdFail', early: false, id: 'D' });
  mechHook({ type: 'fx', side: 0, fx: 'SWAP' }); // 同一局第二次：不再提示
  mechHook({ type: 'fx', side: 1, fx: 'SWAP' }); // 對手的：不算
  mechHook({ type: 'rhythm', side: 0, kind: 'onbeat', id: 'A' }); // 教學教過：不提示
});
try {
  await page.evaluate(() => {
    const orig = mechTipShow;
    // 攔一行提示（mechTipShow 是全域函式；mechHook 用名字呼叫），記下畫面上的文字
    // 曲中提示改成排隊顯示（排隊另由 in-song-tips.mjs 測）；這裡先清佇列，讓每條都立刻上畫面
    window.mechTipShow = (id, e) => { mechTipReset(); orig(id, e); window.__tips.push($('#mechTip').textContent); };
  });
  await startMatch();
  await fire();
  let t = await tips();
  assert.equal(t.length, 2, `兩個新機制各提示一次：${t}`);
  assert.match(t[0], /換位牌：⇄ 按鍵跟著軌道走/, '整句提示都在畫面上'); assert.match(t[1], /按太久/);
  assert.deepEqual(await page.evaluate(() => RUN_NEW.slice()), ['swap', 'overflow']);
  assert.deepEqual(await page.evaluate(() => Object.keys(profile.mechSeen).sort()), ['overflow', 'swap'], '寫進存檔');

  // 結算：這局新發現列出兩項，各有「看示範」「練習一下」
  const coins0 = await page.evaluate(() => { finish(); return profile.coins; });
  await page.waitForFunction(() => !$('#results').hidden, null, { timeout: T(5000) });
  let r = await page.evaluate(() => ({ hidden: $('#rNew').hidden, names: [...document.querySelectorAll('#rNewList .mech-item b')].map((b) => b.textContent), demo: document.querySelectorAll('#rNewList [data-demo]').length, drill: document.querySelectorAll('#rNewList [data-drill]').length }));
  assert.deepEqual(r, { hidden: false, names: ['換位牌', '按太久'], demo: 2, drill: 2 });

  // 練習一下（換位）：按鍵跟著軌道走，按 S 做對才過，按「回去」回到同一個結算；不重複結算、不多給金幣
  await page.click('#rNewList [data-drill="swap"]');
  await page.waitForFunction(() => tut.active && !$('#coach').hidden && $('#results').hidden, null, { timeout: T(5000) });
  assert.match(await page.textContent('#cStep'), /^練習 · 1 \/ 2/);
  await page.evaluate(() => slap(trackById('A'))); // 按錯軌
  await page.waitForFunction(() => /S/.test($('#cHint').textContent), null, { timeout: T(3000) });
  await page.waitForTimeout(T(1700));
  await page.evaluate(() => slap(trackById('S')));
  await page.waitForFunction(() => tut.i === 1, null, { timeout: T(4000) });
  assert.match(await page.textContent('#cText'), /做到了/);
  await page.click('#cNext');
  await page.waitForFunction(() => !$('#results').hidden && $('#coach').hidden && !tut.active, null, { timeout: T(4000) });
  r = await page.evaluate(() => ({ coins: profile.coins, names: [...document.querySelectorAll('#rNewList .mech-item b')].map((b) => b.textContent), slots: { A: ME().slots.A, S: ME().slots.S, D: ME().slots.D } }));
  assert.equal(r.coins, coins0, '回結算不重發金幣');
  assert.deepEqual(r.names, ['換位牌', '按太久'], '同一個結算畫面');
  assert.deepEqual(r.slots, { A: 0, S: 1, D: 2 }, '練習換的軌道已換回');

  // 看示範（按太久）：自動按住、到頂放開，做完自動重播；按「離開」回結算
  await page.click('#rNewList [data-demo="overflow"]');
  await page.waitForFunction(() => tut.active && tut.demo, null, { timeout: T(5000) });
  assert.match(await page.textContent('#cStep'), /^示範/);
  assert.match(await page.textContent('#cText'), /示範：按太久/);
  await page.waitForFunction(() => $('#coach').classList.contains('ok'), null, { timeout: T(8000) }); // 自動演完一次
  await page.waitForFunction(() => !$('#coach').classList.contains('ok'), null, { timeout: T(4000) }); // 重播
  assert.equal(await page.evaluate(() => tut.i), 0, '示範只有一步、重播');
  await page.click('#cExit');
  await page.waitForFunction(() => !$('#results').hidden && !tut.active, null, { timeout: T(4000) });

  // 下一局：已經看過，不再提示、不列入新發現
  await startMatch();
  await fire();
  t = await tips();
  assert.equal(t.length, 0, `看過的不再提示：${t}`);
  assert.deepEqual(await page.evaluate(() => RUN_NEW.slice()), []);
  await page.evaluate(() => finish());
  await page.waitForFunction(() => !$('#results').hidden, null, { timeout: T(5000) });
  assert.equal(await page.evaluate(() => $('#rNew').hidden), true, '沒有新發現就不顯示');

  // Task 5 看狀況重提：同一局按太久 3 次 → 再提示一次（即使看過）；第 4 次不再提；被蓋住後在那一軌拍錯 3 次同理
  await startMatch();
  await page.evaluate(() => { for (let i = 0; i < 4; i++) mechHook({ type: 'rhythm', side: 0, kind: 'holdFail', early: false, id: 'D' }); });
  t = await tips();
  assert.equal(t.length, 1, `按太久第 3 次重提一次：${t}`); assert.match(t[0], /按太久/);
  await page.evaluate(() => {
    mechHook({ type: 'flickCover', side: 0, track: 'A', ms: 1500 });
    for (let i = 0; i < 3; i++) mechHook({ type: 'slapResult', side: 0, track: 'A', res: 'wrong' });
    mechHook({ type: 'slapResult', side: 0, track: 'S', res: 'wrong' }); // 沒被蓋的軌不算
  });
  t = await tips();
  assert.equal(t.length, 3, `被蓋住：第一次提示＋拍錯 3 次重提：${t}`); assert.match(t[1], /被牌背蓋住/); assert.match(t[2], /被牌背蓋住/);
  await page.evaluate(() => finish());
  await page.waitForFunction(() => !$('#results').hidden, null, { timeout: T(5000) });
  r = await page.evaluate(() => [...document.querySelectorAll('#rNewList .mech-item b')].map((b) => b.textContent));
  assert.equal(r.length, 2, `${r}`);
  assert.ok(r.some((x) => /被牌背蓋住.*建議練習/.test(x)) && r.some((x) => /按太久.*建議練習/.test(x)), `重提的標「建議練習」：${r}`);

  // 看回放不算碰到（不提示、不寫 mechSeen）
  const pb = await page.evaluate(() => { startSong(BA.charts.practice, { kind: 'match', loadout: [], rival: true, castChance: 0.0001, skill: 0.0001 }); window.__tips = []; playback = {}; mechHook({ type: 'law', law: 'STAR' }); playback = null; stopAll(); return [window.__tips.length, !!(profile.mechSeen || {})['law-STAR']]; });
  assert.deepEqual(pb, [0, false], '回放中不提示');
  // 本地雙人、教學不提示
  const twoP = await page.evaluate(() => { const s = state.kind; const n = RUN_NEW.length; state.kind = 'tut1'; state.mode = 'song'; mechHook({ type: 'deal', side: 0, card: { joker: true } }); state.kind = s; return RUN_NEW.length - n + (profile.mechSeen.joker ? 1 : 0); });
  assert.equal(twoP, 0, '教學中不提示');
  // Task 6 機制圖鑑（特訓選單）：全部機制；教學教過＋碰過的有名稱、說明、兩個按鈕；沒碰過顯示？？？；核心戰術圖解保留
  await page.evaluate(() => { toMenu(); openTraining(); });
  await page.click('#mCodex');
  await page.waitForFunction(() => !$('#codexModal').hidden && $('#trainingModal').hidden, null, { timeout: T(3000) });
  const codex = () => page.evaluate(() => {
    const items = [...document.querySelectorAll('#codexModal .mech-item')];
    const by = (name) => items.find((it) => it.querySelector('b').textContent.startsWith(name));
    return { n: items.length, total: Object.keys(BA.MECHS).length + 1, unseen: items.filter((it) => it.classList.contains('unseen')).length,
      twin: by('雙生') ? by('雙生').querySelectorAll('button').length : -1, swap: by('換位牌') ? by('換位牌').querySelectorAll('button').length : -1,
      expectUnseen: Object.keys(BA.MECHS).filter((id) => !BA.MECHS[id].taughtIn && !(profile.mechSeen || {})[id]).length };
  });
  let cx = await codex();
  assert.equal(cx.n, cx.total, '全部機制＋核心戰術圖解');
  assert.equal(cx.twin, 2, '教學教過：示範＋練習'); assert.equal(cx.swap, 2, '碰過：示範＋練習');
  assert.equal(cx.unseen, cx.expectUnseen, '沒碰過的顯示？？？');
  await page.click('#mDemo');
  await page.waitForFunction(() => !$('#demoModal').hidden, null, { timeout: T(3000) });
  await page.evaluate(() => closeDemo());
  // 舊存檔沒有 mechSeen：不報錯，只有教學教過的解鎖
  await page.evaluate(() => { delete profile.mechSeen; renderCodex(); });
  cx = await codex();
  assert.equal(cx.unseen, cx.expectUnseen); assert.equal(cx.swap, -1, '換位牌變回？？？');
  // 從圖鑑練習雙生：做對 → 回去 → 回到圖鑑
  await page.click('#codexModal [data-drill="twin"]');
  await page.waitForFunction(() => tut.active && $('#codexModal').hidden, null, { timeout: T(5000) });
  await page.evaluate(() => slap(trackById('A')));
  await page.waitForFunction(() => tut.i === 1, null, { timeout: T(4000) });
  await page.click('#cNext');
  await page.waitForFunction(() => !$('#codexModal').hidden && !tut.active && !$('#menu').hidden, null, { timeout: T(4000) });
  // 「教學已更新」：舊玩家完成過舊教學、沒完成新教學才顯示
  const tag = await page.evaluate(() => { profile.tut1 = profile.tut2 = true; delete profile.tutV2; renderTrainingUI(); const a = !$('#tagTutNew').hidden; profile.tutV2 = true; renderTrainingUI(); return [a, !$('#tagTutNew').hidden]; });
  assert.deepEqual(tag, [true, false], '教學已更新標籤');

  assert.deepEqual(errors, [], `page errors:\n${errors.join('\n')}`);
  console.log('PASS mech-tips: 一行提示一次、結算新發現、練習回結算（不重發金幣、換回軌道）、示範自動重播、看過不再提示');
} finally {
  await g.close();
}
