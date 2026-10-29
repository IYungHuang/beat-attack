// B6：存檔完整性與篡改處置（Q-S1 方案 B）。R1～R8 的瀏覽器層回歸，桌機＋手機。
// 用法：PW_CHROMIUM=/usr/bin/google-chrome node tests/browser/save-guard.mjs
// 截圖：OUT_DIR/b6-mask-{desktop,mobile}.png（🎭 按鈕）、b6-tamper-info-{desktop,mobile}.png（點開的說明）
import assert from 'node:assert/strict';
import path from 'node:path';
import { launchGame, DESKTOP, MOBILE, OUT_DIR, seedProfile } from './helpers.mjs';

const BASE = { coins: 540, wins: 9, starter: true, tut1: true, tut2: true, owned: { FORESIGHT: 2, PURGE: 1 }, loadout: ['FORESIGHT'],
  cardLevels: { FORESIGHT: 2 }, cardBranches: {}, pets: { LUME: true, NOCT: false }, pet: 'LUME', petBond: { LUME: 2 }, petSeen: {} };
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem(SAVE_KEY)));
const state = (page) => page.evaluate(() => ({ tampered: profile.tampered, mask: !document.querySelector('#punish-mask').hidden,
  clown: !!document.querySelector('#punish-clown'), coins: profile.coins }));
// 直接改 localStorage、不重簽（R1 的手法）
const rawPatch = (page, patch) => page.evaluate((patch) => { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); Object.assign(s, patch); localStorage.setItem(SAVE_KEY, JSON.stringify(s)); }, patch);
// 走設定裡的「匯入存檔代碼」按鈕（prompt 貼上、alert 確認）
async function importJson(page, obj) {
  const handler = (d) => d.type() === 'prompt' ? d.accept(JSON.stringify(obj)) : d.accept();
  page.on('dialog', handler);
  await page.evaluate(() => document.querySelector('#btnImportSave').click());
  page.off('dialog', handler);
}

// W16c：REND（12 勝）解鎖後，wins 被改成 99 的存檔載入時會跳「獲得搭檔」視窗，蓋住首頁的 🎭；本測試不驗寵物揭示，先關掉它
const dismissPetGet = (page) => page.evaluate(() => { if (!document.querySelector('#petGet').hidden) document.querySelector('#petGetLater').click(); });

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const { page, errors } = g;
  try {
    await page.evaluate(() => localStorage.clear());
    await seedProfile(page, BASE);
    await page.reload();
    let s = await state(page);
    assert.deepEqual([s.tampered, s.mask], [false, false], `${name}: 正確 v2 存檔不判篡改`);

    // ---- R1：直接改 wins（不重簽）→ 篡改、🎭 出現、點開有說明 ----
    await rawPatch(page, { wins: 99 });
    await page.reload();
    s = await state(page);
    assert.deepEqual([s.tampered, s.mask], [true, true], `${name}: R1 改 wins → 篡改、首頁有 🎭`);
    assert.equal((await stored(page))._tf, 1, `${name}: 讀檔即寫入黏著標記 _tf`);
    assert.equal('tampered' in (await stored(page)), false, `${name}: 存檔不含 tampered 欄位`);
    await page.waitForTimeout(400);
    await dismissPetGet(page);
    await page.screenshot({ path: path.join(OUT_DIR, `b6-mask-${name}.png`) });
    await page.click('#punish-mask');
    const info = await page.evaluate(() => {
      const d = document.querySelector('#tamperInfo .tamper-dialog').getBoundingClientRect();
      return { hidden: document.querySelector('#tamperInfo').hidden, text: document.querySelector('#tamperBody').textContent,
        role: document.querySelector('#tamperInfo [role=dialog]').getAttribute('aria-modal'), focus: document.activeElement.id,
        inView: d.left >= 0 && d.top >= 0 && d.right <= innerWidth && d.bottom <= innerHeight,
        overflowX: document.documentElement.scrollWidth > innerWidth };
    });
    assert.equal(info.hidden, false, `${name}: 點 🎭 打開說明`);
    assert.match(info.text, /寵物材料/); assert.match(info.text, /目標任務進度/); assert.match(info.text, /排行榜/); assert.match(info.text, /重置存檔/);
    assert.doesNotMatch(info.text, /小丑|偷/, `${name}: 說明不提偷錢`);
    assert.equal(info.role, 'true'); assert.equal(info.focus, 'tamperOk');
    assert.equal(info.inView, true, `${name}: 說明完整在畫面內`); assert.equal(info.overflowX, false);
    await page.screenshot({ path: path.join(OUT_DIR, `b6-tamper-info-${name}.png`) });
    await page.keyboard.press('Escape');
    assert.deepEqual(await page.evaluate(() => [document.querySelector('#tamperInfo').hidden, document.querySelector('#settingsModal').hidden, document.activeElement.id]),
      [true, true, 'punish-mask'], `${name}: Esc 只關說明（不連帶開設定），焦點回 🎭`);
    await page.click('#punish-mask'); await page.click('#tamperOk');
    assert.equal(await page.evaluate(() => document.querySelector('#tamperInfo').hidden), true, `${name}: 「知道了」關閉`);

    // ---- R2：篡改中輸一場 → 沒有小丑、不偷錢；回首頁、下一場也沒有 ----
    const lost = await page.evaluate(async () => {
      startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, pet: 'LUME', castChance: 0.0001, skill: 0.0001 });
      ME().score = 0; match.sides[1].score = 5000;
      finish();
      const after = profile.coins;
      await new Promise((r) => setTimeout(r, 2500));
      return { after, later: profile.coins, saved: JSON.parse(localStorage.getItem(SAVE_KEY)).coins, clown: !!document.querySelector('#punish-clown'), api: Object.keys(BA.punish) };
    });
    assert.equal(lost.clown, false, `${name}: R2 結算沒有小丑`);
    assert.equal(lost.later, lost.after, `${name}: R2 結算後不偷錢`);
    assert.equal(lost.saved, lost.later, `${name}: R2 記憶體與存檔金幣一致`);
    assert.equal(lost.api.some((k) => /steal|clown/i.test(k)), false, `${name}: punish.js 已無偷錢／小丑 API`);
    await page.evaluate(() => toMenu());
    s = await state(page);
    assert.deepEqual([s.clown, s.mask, s.tampered], [false, true, true], `${name}: R2 回首頁沒有小丑、🎭 仍在`);
    const st = await stored(page);
    assert.equal(st._tf, 1); assert.equal('tampered' in st, false);
    // R2′：結算的 save() 不會把篡改洗白
    await page.reload();
    assert.equal((await state(page)).tampered, true, `${name}: R2′ 重新整理後仍為篡改（黏著）`);
    assert.equal(await page.evaluate(() => BA.punish.canEarnProgress(profile) || BA.punish.canUpload(profile)), false, `${name}: 不發材料／任務進度、不上傳`);

    // ---- R3：篡改中跑教學 2 → 沒有小丑（Q-S6 教學豁免；方案 B 本來就沒有對局／結算處罰） ----
    const tut = await page.evaluate(async () => {
      startTutorial(2); finish();
      await new Promise((r) => setTimeout(r, 300));
      const a = !!document.querySelector('#punish-clown'); toMenu();
      return a || !!document.querySelector('#punish-clown');
    });
    assert.equal(tut, false, `${name}: R3 教學 2 沒有小丑`);

    // ---- 重置存檔：唯一清除標記的方式（Q-S8） ----
    page.once('dialog', (d) => d.dismiss());
    await page.click('#punish-mask'); await page.click('#tamperReset');
    assert.equal((await state(page)).tampered, true, `${name}: 重置取消時不變`);
    page.once('dialog', (d) => d.accept());
    await Promise.all([page.waitForEvent('load'), page.click('#tamperReset')]);
    s = await state(page);
    const fresh = await stored(page); // 開頁時遊戲會立刻存一份新存檔
    assert.deepEqual([s.tampered, s.mask, s.coins, fresh && fresh.wins, fresh && '_tf' in fresh], [false, false, 0, 0, false], `${name}: 重置後清空、標記消失`);

    // ---- R4：沒有 _ck、有勝場 → 不判篡改，重開後改簽 v2（Q-S2） ----
    await seedProfile(page, BASE, { version: 'unsigned' });
    await page.reload();
    assert.equal((await state(page)).tampered, false, `${name}: R4 無 _ck＋勝場不判篡改`);
    assert.equal((await stored(page))._ckv, 2, `${name}: R4 讀檔後靜默改簽 v2`);
    await page.reload();
    assert.equal((await state(page)).tampered, false);

    // ---- v1 正確存檔 → 不判篡改、改簽 v2、欄位不變（Q-P46 遷移） ----
    const v1 = await seedProfile(page, { ...BASE, loadoutSlots: 3 }, { version: 1 });
    await page.reload();
    assert.equal((await state(page)).tampered, false, `${name}: v1 存檔不判篡改`);
    const mig = await stored(page);
    assert.equal(mig._ckv, 2);
    for (const k of ['coins', 'wins', 'owned', 'cardLevels', 'cardBranches', 'petBond', 'loadout']) assert.deepEqual(mig[k], v1[k], `${name}: 遷移後 ${k} 不變`);
    // R8：v2 不含 loadoutSlots（讀檔重算），刪掉它不會誤判
    await rawPatch(page, { loadoutSlots: undefined });
    await page.reload();
    assert.equal((await state(page)).tampered, false, `${name}: R8 v2 存檔少了 loadoutSlots 不誤判`);

    // ---- R5（已知漏洞，Q-S2 接受）：沒有 _ck、wins=0、金幣暴增 → 放行 ----
    await seedProfile(page, { ...BASE, wins: 0, coins: 999999 }, { version: 'unsigned' });
    await page.reload();
    s = await state(page);
    assert.deepEqual([s.tampered, s.coins], [false, 999999], `${name}: R5 未簽章一律放行（文件已記為已知漏洞）`);

    // ---- R7：改 petBond（v2 已覆蓋）→ 篡改；petSeen 是顯示用 → 不判 ----
    await seedProfile(page, BASE); await page.reload();
    await rawPatch(page, { petSeen: { LUME: 3 } }); await page.reload();
    assert.equal((await state(page)).tampered, false, `${name}: R7 petSeen 不在覆蓋範圍`);
    await rawPatch(page, { petBond: { LUME: 99 } }); await page.reload();
    assert.equal((await state(page)).tampered, true, `${name}: R7 改 petBond → 篡改`);

    // ---- R6b：匯入簽章錯誤的 JSON → 照樣匯入，但標記篡改；R6a：正確 JSON 帶 tampered:true → 不標記 ----
    await seedProfile(page, BASE); await page.reload();
    const good = await stored(page);
    await importJson(page, { ...good, coins: 77777 });
    s = await state(page);
    assert.deepEqual([s.coins, s.tampered, s.mask], [77777, true, true], `${name}: R6b 簽章錯誤 → 匯入但標記篡改`);
    assert.equal((await stored(page))._tf, 1);
    await importJson(page, { ...good, tampered: true });
    s = await state(page);
    assert.deepEqual([s.coins, s.tampered, s.mask], [540, false, false], `${name}: R6a 正確簽章忽略檔案裡的 tampered`);
    await importJson(page, { ...good, _tf: 1 });
    assert.equal((await state(page)).tampered, true, `${name}: 簽章對不上的 _tf 也算篡改（不能靠刪改洗掉）`);

    // ---- 匯出不含 tampered（篡改中帶 _tf） ----
    const exported = await page.evaluate(async () => {
      let text = null;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { text = t; return Promise.resolve(); } } });
      const al = window.alert; window.alert = () => {};
      document.querySelector('#btnExportSave').click();
      await new Promise((r) => setTimeout(r, 50)); window.alert = al;
      return JSON.parse(text);
    });
    assert.equal('tampered' in exported, false, `${name}: 匯出沒有 tampered`);
    assert.equal(exported._tf, 1); assert.equal(exported._ckv, 2);
    assert.equal(await page.evaluate((d) => BA.saveguard.verifySave(d).tampered, exported), true, `${name}: 匯出再匯入仍是篡改`);

    // ---- Q-S11：?dev 時 BA.dev.patchProfile 合法改欄位（不判篡改）；平常沒有 ----
    assert.equal(await page.evaluate(() => !!(BA.dev && BA.dev.patchProfile)), false, `${name}: 非 ?dev 沒有 patchProfile`);
    await seedProfile(page, BASE);
    await page.goto(page.url().split('?')[0] + '?dev').catch(() => {});
    if (!(await page.evaluate(() => !!(window.BA && BA.dev && BA.dev.patchProfile)))) throw new Error('?dev 沒有 BA.dev.patchProfile');
    const dev = await page.evaluate(() => BA.dev.patchProfile({ wins: 42, petBond: { LUME: 5 } }));
    assert.equal(dev.wins, 42);
    assert.equal(await page.evaluate((d) => BA.saveguard.verifySave(d).status, dev), 'ok', `${name}: patchProfile 寫出的存檔簽章正確`);

    assert.deepEqual(errors, [], `${name}: 無頁面錯誤`);
    console.log(`PASS save-guard (${name}): R1 🎭+說明, R2/R2′ 無小丑不偷錢＋黏著, R3 教學, 重置, R4, v1 遷移, R8, R5, R7, R6a/b 匯入, 匯出, ?dev patchProfile`);
  } finally { await g.close(); }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
