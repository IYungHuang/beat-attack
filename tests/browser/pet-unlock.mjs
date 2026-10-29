// W12：搭檔發現流程。新存檔沒有流明 → 第一勝只顯示進度 → 第二勝揭示 → 裝備／之後再說。
// 另外驗證舊存檔（沒有 pets 欄位）不會被剝奪流明。
// 用法：node tests/browser/pet-unlock.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE, seedProfile } from './helpers.mjs';

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const { page, errors } = g;
  try {
    // ---- 1. 新存檔：尚未擁有，構築頁只給提示 ----
    const fresh = await page.evaluate(() => {
      localStorage.clear();
      profile = freshProfile(); save();
      renderMenu(); renderBuild(); show('#build');
      const box = document.querySelector('#petBox');
      return {
        wins: profile.wins,
        owned: profile.pets.LUME,
        pet: profile.pet,
        name: document.querySelector('#petName').textContent,
        desc: document.querySelector('#petDesc').textContent,
        note: document.querySelector('#petNote').textContent,
        disabled: document.querySelector('#petEquip').disabled,
        locked: box.classList.contains('locked'),
        equipped: box.classList.contains('equipped'),
        modalHidden: document.querySelector('#petGet').hidden,
      };
    });
    assert.equal(fresh.wins, 0);
    assert.equal(fresh.owned, false, `${name}: 新存檔沒有流明`);
    assert.equal(fresh.pet, null);
    assert.equal(fresh.name, '？？？', `${name}: 未獲得前不顯示名字`);
    assert.match(fresh.desc, /再贏 2 場/);
    assert.match(fresh.note, /再贏 2 場（PvE 勝利）/);
    assert.equal(fresh.disabled, true, `${name}: 未擁有時不能裝備`);
    assert.equal(fresh.locked, true, `${name}: 未擁有時標記 locked`);
    assert.equal(fresh.equipped, false);
    assert.equal(fresh.modalHidden, true, `${name}: 開場不顯示揭示視窗`);

    // ---- 2. 第一勝：只更新進度，不揭示 ----
    const first = await page.evaluate(() => {
      startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, castChance: 0.0001 });
      ME().score = 5000; match.sides[1].score = 0;
      finish();
      renderBuild();
      return {
        wins: profile.wins,
        owned: profile.pets.LUME,
        note: document.querySelector('#petNote').textContent,
        desc: document.querySelector('#petDesc').textContent,
        modalHidden: document.querySelector('#petGet').hidden,
        results: !document.querySelector('#results').hidden,
      };
    });
    assert.equal(first.wins, 1);
    assert.equal(first.owned, false, `${name}: 第一勝不解鎖`);
    assert.equal(first.results, true, `${name}: 第一勝仍要顯示結算`);
    assert.match(first.note, /再贏 1 場/);
    assert.match(first.desc, /再贏 1 場/);
    await page.waitForTimeout(900);
    const firstModal = await page.evaluate(() => document.querySelector('#petGet').hidden);
    assert.equal(firstModal, true, `${name}: 第一勝等一段時間也不揭示`);

    // ---- 3. 第二勝：finish() 延遲揭示，擁有表與存檔同步 ----
    await page.evaluate(() => {
      startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, castChance: 0.0001 });
      ME().score = 5000; match.sides[1].score = 0;
      finish();
    });
    await page.waitForFunction(() => !document.querySelector('#petGet').hidden, null, { timeout: 5000 });
    const second = await page.evaluate(() => {
      const modal = document.querySelector('#petGet');
      return {
        wins: profile.wins,
        owned: profile.pets.LUME,
        saved: JSON.parse(localStorage.getItem(SAVE_KEY)).pets,
        hidden: modal.hidden,
        petId: modal.dataset.pet,
        title: document.querySelector('#petGetTitle').textContent,
        desc: document.querySelector('#petGetDesc').textContent,
        icon: document.querySelector('#petGetIcon').innerHTML,
        equipLabel: document.querySelector('#petGetEquip').textContent,
        laterLabel: document.querySelector('#petGetLater').textContent,
        results: !document.querySelector('#results').hidden,
      };
    });
    assert.equal(second.wins, 2);
    assert.equal(second.owned, true, `${name}: 第二勝解鎖流明`);
    assert.equal(second.saved.LUME, true, `${name}: 解鎖立刻存檔`);
    assert.equal(second.saved.NOCT, false, `${name}: 宵仍保持未解鎖`);
    assert.equal(second.hidden, false, `${name}: 第二勝要顯示揭示視窗`);
    assert.equal(second.petId, 'LUME');
    assert.match(second.title, /獲得搭檔/);
    assert.match(second.title, /流明/);
    assert.match(second.desc, /自動解除 1 個/);
    // W12d：揭示視窗改用 three.js canvas 登場（WebGL 不可用時才退回 SVG）
    assert.match(second.icon, /<(svg|canvas) /);
    assert.equal(second.equipLabel, '裝備並繼續');
    assert.equal(second.laterLabel, '之後再說');
    assert.equal(second.results, true, `${name}: 揭示時結算仍在下面`);

    // 揭示視窗在畫面上、不超出視窗
    const modalBox = await page.evaluate(() => {
      const card = document.querySelector('.pet-get-card');
      const r = card.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: innerWidth, h: innerHeight };
    });
    assert.ok(modalBox.left >= 0 && modalBox.right <= modalBox.w, `${name}: 揭示卡片不可超出左右`);
    assert.ok(modalBox.top >= 0 && modalBox.bottom <= modalBox.h, `${name}: 揭示卡片不可超出上下`);

    // ---- 4. 裝備並繼續 ----
    await page.click('#petGetEquip');
    const equipped = await page.evaluate(() => {
      renderBuild();
      return {
        hidden: document.querySelector('#petGet').hidden,
        pet: profile.pet,
        saved: JSON.parse(localStorage.getItem(SAVE_KEY)).pet,
        name: document.querySelector('#petName').textContent,
        btn: document.querySelector('#petEquip').textContent,
        pressed: document.querySelector('#petEquip').getAttribute('aria-pressed'),
        locked: document.querySelector('#petBox').classList.contains('locked'),
        equipped: document.querySelector('#petBox').classList.contains('equipped'),
        note: document.querySelector('#petNote').textContent,
      };
    });
    assert.equal(equipped.hidden, true, `${name}: 按裝備後關閉揭示`);
    assert.equal(equipped.pet, 'LUME');
    assert.equal(equipped.saved, 'LUME');
    assert.equal(equipped.name, '流明');
    assert.equal(equipped.btn, '卸下');
    assert.equal(equipped.pressed, 'true');
    assert.equal(equipped.locked, false);
    assert.equal(equipped.equipped, true);
    assert.match(equipped.note, /已裝備/);

    // ---- 5. 重整後不重複揭示 ----
    await page.reload();
    const reloaded = await page.evaluate(() => ({
      owned: profile.pets.LUME,
      pet: profile.pet,
      wins: profile.wins,
      modalHidden: document.querySelector('#petGet').hidden,
    }));
    assert.equal(reloaded.owned, true, `${name}: 重整後仍擁有`);
    assert.equal(reloaded.pet, 'LUME', `${name}: 重整後仍裝備`);
    assert.equal(reloaded.wins, 2);
    assert.equal(reloaded.modalHidden, true, `${name}: 重整後不重複揭示`);

    // ---- 6. 「之後再說」：已獲得但不裝備 ----
    const later = await page.evaluate(() => {
      profile.pets = { LUME: false };
      profile.pet = null;
      profile.petsEquipped = []; // W16c：權威欄位也要清掉
      save();
      renderPetBox();
      const def = checkPetUnlock();
      return {
        def: def && def.id,
        hidden: document.querySelector('#petGet').hidden,
        owned: profile.pets.LUME,
        pet: profile.pet,
      };
    });
    assert.equal(later.def, 'LUME');
    assert.equal(later.hidden, false);
    assert.equal(later.owned, true);
    assert.equal(later.pet, null);
    await page.click('#petGetLater');
    const laterDone = await page.evaluate(() => ({
      hidden: document.querySelector('#petGet').hidden,
      owned: profile.pets.LUME,
      pet: profile.pet,
      saved: JSON.parse(localStorage.getItem(SAVE_KEY)).pets,
      btn: document.querySelector('#petEquip').textContent,
    }));
    assert.equal(laterDone.hidden, true);
    assert.equal(laterDone.owned, true, `${name}: 之後再說仍算已獲得`);
    assert.equal(laterDone.pet, null, `${name}: 之後再說不自動裝備`);
    assert.equal(laterDone.saved.LUME, true);
    assert.equal(laterDone.btn, '裝備');

    // ---- 7. 舊存檔（沒有 pets）：視為已擁有，不重複發放 ----
    // B6 Q-S10：用 seedProfile 寫成 v1 簽章的舊存檔（升級前沒有 pets），走正常遷移，不會被判篡改
    const old = await page.evaluate(() => JSON.parse(JSON.stringify(profile)));
    delete old.pets;
    old.pet = null;
    old.wins = 4;
    await seedProfile(page, old, { version: 1 });
    await page.reload();
    const legacyLoaded = await page.evaluate(() => ({
      owned: profile.pets && profile.pets.LUME,
      pet: profile.pet,
      wins: profile.wins,
      modalHidden: document.querySelector('#petGet').hidden,
      name: (() => { renderBuild(); return document.querySelector('#petName').textContent; })(),
    }));
    assert.deepEqual(await page.evaluate(() => [profile.tampered, JSON.parse(localStorage.getItem(SAVE_KEY))._ckv]), [false, 2], `${name}: v1 舊存檔不判篡改，讀檔後改簽 v2`);
    assert.equal(legacyLoaded.owned, true, `${name}: 舊存檔視為已擁有流明`);
    assert.equal(legacyLoaded.pet, null);
    assert.equal(legacyLoaded.wins, 4);
    assert.equal(legacyLoaded.modalHidden, true, `${name}: 舊存檔不重複揭示`);
    assert.equal(legacyLoaded.name, '流明');

    // ---- 8. 回歸：揭示不可蓋住選卡視窗或進行中的對局（結算 700ms 內就離開時要延後） ----
    const base = { coins: 0, wins: 1, starter: true, tut1: true, tut2: true, owned: { FORESIGHT: 1 }, loadout: ['FORESIGHT'], pets: { LUME: false, NOCT: false }, pet: null };
    const winNow = 'startSong(BA.charts.practice, { kind: "match", loadout: ["FORESIGHT"], rival: true, castChance: 0.0001, skill: 0.0001 }); ME().score = 5000; match.sides[1].score = 0; finish();';
    const fastLeave = {
      claim: ["document.querySelector('#rCta .btn-main').click()", 'finishClaim()'],
      rematch: ['startSong(BA.charts.practice, { kind: "match", loadout: ["FORESIGHT"], rival: true, castChance: 0.0001, skill: 0.0001 })', 'toMenu()'],
    };
    for (const [label, [leave, back]] of Object.entries(fastLeave)) {
      await seedProfile(page, base);
      await page.reload();
      const r = await page.evaluate(async ({ winNow, leave, back }) => {
        const wait = (ms) => new Promise((res) => setTimeout(res, ms));
        const up = () => !document.querySelector('#petGet').hidden;
        eval(winNow); eval(leave);                   // 結算後立刻離開（早於 700ms 的揭示計時）
        await wait(1200);
        const during = { up: up(), pick: !document.querySelector('#pickModal').hidden, running: state.running, owned: profile.pets.LUME,
          saved: JSON.parse(localStorage.getItem(SAVE_KEY)).pets.LUME };
        eval(back);                                  // 回到結算頁／主選單 → 補上揭示
        await wait(100);
        return { during, after: up(), pet: document.querySelector('#petGet').dataset.pet };
      }, { winNow, leave, back });
      assert.equal(r.during.up, false, `${name}/${label}: 揭示不蓋住${label === 'claim' ? '選卡視窗' : '進行中的對局'}`);
      assert.equal(label === 'claim' ? r.during.pick : r.during.running, true, `${name}/${label}: 確實在選卡／對局中`);
      assert.equal(r.during.owned, true, `${name}/${label}: 延後揭示期間已擁有流明`);
      assert.equal(r.during.saved, true, `${name}/${label}: 延後揭示期間已存檔`);
      assert.equal(r.after, true, `${name}/${label}: 回到結算頁／主選單後補上揭示`);
      assert.equal(r.pet, 'LUME');
      await page.click('#petGetLater');
    }

    assert.deepEqual(errors, [], `${name}: page errors:\n${errors.join('\n')}`);
    console.log(`PASS pet-unlock (${name}): fresh locked, 1st win progress, 2nd win reveal, equip/save, reload, later, legacy grandfathered, deferred reveal (pick/match)`);
  } finally {
    await g.close();
  }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
