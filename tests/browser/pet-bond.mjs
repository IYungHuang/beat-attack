// W12c：羈絆等級。勝利 +1、升級門檻、構築／收藏顯示、等級真的帶進對局效果。
// 用法：node tests/browser/pet-bond.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE, seedProfile } from './helpers.mjs';

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const { page, errors } = g;
  try {
    // ---- 1. 構築頁與收藏頁顯示 Lv 與羈絆進度 ----
    const shown = await page.evaluate(() => {
      localStorage.clear();
      profile = freshProfile(); save();
      profile.starter = true; profile.tut1 = true; profile.tut2 = true;
      profile.owned = { FORESIGHT: 1 }; profile.loadout = ['FORESIGHT'];
      profile.wins = 10; profile.pets = { LUME: true, NOCT: true };
      profile.pet = 'LUME'; profile.petBond = { LUME: 2, NOCT: 8 };
      save();
      renderBuild(); show('#build');
      const build = document.querySelector('#petLv').textContent;
      document.querySelector('#petDexBtn').click();
      const cards = [...document.querySelectorAll('#petDexGrid .pet-dex-card')].map((c) => ({
        pet: c.dataset.pet,
        lv: c.querySelector('.pet-dex-lv').textContent,
        perk: c.querySelector('.pet-dex-perk') && c.querySelector('.pet-dex-perk').textContent,
      }));
      return { build, cards };
    });
    assert.equal(shown.build, 'Lv1 · 2/3', `${name}: 構築頁顯示 Lv1 與進度`);
    assert.equal(shown.cards[0].lv, 'Lv1 微光 · 2/3');
    assert.match(shown.cards[0].perk, /Lv2 解除時回復 4 能量/);
    assert.match(shown.cards[0].perk, /Lv3 解除時回復 8 能量/);
    assert.equal(shown.cards[1].lv, 'Lv3 蝕月 · 8/8', `${name}: Lv3 顯示滿`);
    assert.match(shown.cards[1].perk, /Lv2 吸取量 \+1/);
    assert.match(shown.cards[1].perk, /Lv3 吸取量 \+2/);

    // 卡片不溢出（多了一行等級與天賦說明）
    const layout = await page.evaluate(() => {
      const grid = document.querySelector('#petDexGrid');
      const r = grid.getBoundingClientRect();
      return { left: r.left, right: r.right, w: innerWidth, doc: document.documentElement.scrollWidth };
    });
    assert.ok(layout.left >= 0 && layout.right <= layout.w + 0.5, `${name}: 收藏頁不可左右溢出`);
    assert.ok(layout.doc <= layout.w + 1, `${name}: 頁面不可橫向捲動`);

    // ---- 2. 勝利 +1，剛好升 Lv2：結算顯示升級，存檔同步 ----
    const win = await page.evaluate(() => {
      profile.pet = 'LUME'; profile.petBond = { LUME: 2, NOCT: 0 }; save();
      startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, pet: 'LUME', castChance: 0.0001, skill: 0.0001 });
      ME().score = 5000; match.sides[1].score = 0;
      finish();
      return {
        bond: profile.petBond.LUME,
        saved: JSON.parse(localStorage.getItem(SAVE_KEY)).petBond,
        rHidden: document.querySelector('#rPet').hidden,
        rText: document.querySelector('#rPet').textContent,
        wins: profile.wins,
      };
    });
    assert.equal(win.bond, 3, `${name}: 勝利 +1`);
    assert.deepEqual(win.saved, { LUME: 3, NOCT: 0 }, `${name}: 羈絆立刻存檔`);
    assert.equal(win.rHidden, false, `${name}: 結算要顯示羈絆`);
    assert.match(win.rText, /流明 的羈絆提升到 Lv2！/);
    assert.match(win.rText, /解除時回復 4 能量/);

    // ---- 3. 輸局不增加羈絆，結算不顯示 ----
    const lose = await page.evaluate(() => {
      profile.petBond = { LUME: 3, NOCT: 0 }; save();
      startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, pet: 'LUME', castChance: 0.0001, skill: 0.0001 });
      ME().score = 0; match.sides[1].score = 5000;
      finish();
      return { bond: profile.petBond.LUME, rHidden: document.querySelector('#rPet').hidden };
    });
    assert.equal(lose.bond, 3, `${name}: 輸局不加羈絆`);
    assert.equal(lose.rHidden, true, `${name}: 輸局不顯示羈絆`);

    // ---- 4. 等級真的帶進對局：流明 Lv3 解除時回 8 能量 ----
    const lume = await page.evaluate(() => {
      profile.pet = 'LUME'; profile.petBond = { LUME: 8, NOCT: 0 }; save();
      startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, pet: 'LUME', castChance: 0.0001, skill: 0.0001 });
      state.running = true;
      ME().energy = 40;
      const ev = match.cast(1, 0, 'FOG', songStart);
      return {
        level: ME().pet.level,
        energy: ME().energy,
        fog: ME().fogUntil,
        refund: (ev.find((e) => e.type === 'petAct') || {}).refund,
      };
    });
    assert.equal(lume.level, 3, `${name}: 對局帶入 Lv3`);
    assert.equal(lume.fog, 0, `${name}: 仍然解除霧化`);
    assert.equal(lume.energy, 48, `${name}: Lv3 回復 8 能量`);
    assert.equal(lume.refund, 8);

    // ---- 5. 宵 Lv3：每次吸 18 能量 ----
    const noct = await page.evaluate(() => {
      profile.pet = 'NOCT'; profile.petBond = { LUME: 0, NOCT: 8 }; save();
      startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, pet: 'NOCT', castChance: 0.0001, skill: 0.0001 });
      state.running = true;
      match.sides[1].energy = 100;
      match.advance(songStart + 32 * STEP);
      match.advance(songStart + 33 * STEP);
      return { level: ME().pet.level, energy: match.sides[1].energy, uses: ME().pet.uses };
    });
    assert.equal(noct.level, 3, `${name}: 宵帶入 Lv3`);
    assert.equal(noct.energy, 82, `${name}: Lv3 每次吸 18`);
    assert.equal(noct.uses, 1);

    // ---- 6. 舊存檔沒有 petBond：視為 0，不報錯 ----
    // B6 Q-S10：用 seedProfile 寫成 v1 簽章的舊存檔（升級前沒有 petBond），走正常遷移，不會被判篡改
    const old = await page.evaluate(() => JSON.parse(JSON.stringify(profile)));
    delete old.petBond; old.pet = 'LUME'; old.wins = 10;
    await seedProfile(page, old, { version: 1 });
    await page.reload();
    const loaded = await page.evaluate(() => ({
      bond: BA.petBond(profile, 'LUME'),
      level: BA.petLevel(profile, 'LUME'),
      petBond: profile.petBond,
      build: (() => { renderBuild(); return document.querySelector('#petLv').textContent; })(),
    }));
    assert.equal(loaded.bond, 0, `${name}: 舊存檔羈絆從 0 開始`);
    assert.deepEqual(await page.evaluate(() => [profile.tampered, JSON.parse(localStorage.getItem(SAVE_KEY))._ckv]), [false, 2], `${name}: v1 舊存檔不判篡改，讀檔後改簽 v2`);
    assert.equal(loaded.level, 1);
    assert.equal(loaded.build, 'Lv1 · 0/3');
    assert.deepEqual(loaded.petBond, {}, `${name}: 舊存檔不追溯`);

    assert.deepEqual(errors, [], `${name}: page errors:\n${errors.join('\n')}`);
    console.log(`PASS pet-bond (${name}): Lv display, win +1 & level-up, loss no gain, Lv3 cleanse refund, Lv3 drain 18, legacy 0`);
  } finally {
    await g.close();
  }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
