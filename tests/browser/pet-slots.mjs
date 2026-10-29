// W16c：寵物 2 格（PvE 10 勝解鎖）與攻擊型寵物（REND／SCORCH）的瀏覽器接線。
// ① 舊存檔 pet → petsEquipped[0]；未達 10 勝第 2 格鎖住
// ② 10 勝後兩格都可裝備、寫入存檔並在重整後保留
// ③ PvE HUD 兩顆晶片；startSong 帶兩隻（side.pets）
// ④ REND／SCORCH 觸發 petAct、改 NOVA 參數、晶片次數下降
// ⑤ 雙人局不帶寵物、晶片隱藏
// 用法：node tests/browser/pet-slots.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE } from './helpers.mjs';

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const { page, errors } = g;
  try {
    // ---- ① 舊存檔遷移；未達 10 勝只有 1 格 ----
    const locked = await page.evaluate(() => {
      profile.wins = 4;
      profile.pet = 'LUME';
      profile.pets = { LUME: true, NOCT: true, REND: false, SCORCH: false };
      delete profile.petsEquipped; // 模擬 W16b 以前的存檔
      profile.owned = { FORESIGHT: 1 }; profile.loadout = ['FORESIGHT']; profile.starter = true;
      BA.normalizePets(profile);
      renderBuild(); show('#build');
      const slots = [...document.querySelectorAll('#petSlots .pet-slot')].map((b) => ({ cls: b.className, text: b.textContent, disabled: b.disabled }));
      return {
        equipped: BA.petEquippedList(profile),
        mirrored: profile.pet,
        slotsN: BA.petSlots(profile),
        slots,
      };
    });
    assert.deepEqual(locked.equipped, ['LUME'], `${name}: 舊存檔遷移成第一格`);
    assert.equal(locked.mirrored, 'LUME');
    assert.equal(locked.slotsN, 1);
    assert.equal(locked.slots.length, 2);
    assert.match(locked.slots[0].text, /流明 · 第 1 格/);
    assert.match(locked.slots[1].text, /PvE 10 勝解鎖/);
    assert.equal(locked.slots[1].disabled, true, `${name}: 未達 10 勝第 2 格不可點`);

    // ---- ② 10 勝：第 2 格解鎖、可裝備第二隻並寫入存檔 ----
    const two = await page.evaluate(() => {
      profile.wins = 12;
      profile.pets = { LUME: true, NOCT: true, REND: true, SCORCH: true };
      profile.petsEquipped = ['LUME'];
      renderBuild(); show('#build');
      // 點空格 → 開收藏頁
      document.querySelectorAll('#petSlots .pet-slot')[1].click();
      const dexOpen = !document.querySelector('#petDex').hidden;
      const r = BA.petEquipToggle(profile, 'NOCT');
      save();
      renderBuild(); show('#build');
      const slots = [...document.querySelectorAll('#petSlots .pet-slot')].map((b) => ({ cls: b.className, text: b.textContent, disabled: b.disabled }));
      return { dexOpen, list: r.list, saved: profile.petsEquipped.slice(), slotsN: BA.petSlots(profile), slots };
    });
    assert.equal(two.dexOpen, true, `${name}: 點空格開收藏頁`);
    assert.deepEqual(two.list, ['LUME', 'NOCT']);
    assert.deepEqual(two.saved, ['LUME', 'NOCT'], `${name}: 寫入存檔`);
    assert.equal(two.slotsN, 2);
    assert.match(two.slots[0].text, /流明 · 第 1 格/);
    assert.match(two.slots[1].text, /宵 · 第 2 格/);
    assert.equal(two.slots[1].disabled, false);

    // 重整後保留兩格
    await page.reload();
    const reloaded = await page.evaluate(() => ({ equipped: BA.petEquippedList(profile), mirrored: profile.pet }));
    assert.deepEqual(reloaded.equipped, ['LUME', 'NOCT'], `${name}: 重整後仍是兩格`);
    assert.equal(reloaded.mirrored, 'LUME', `${name}: 鏡像欄位＝第一格`);

    // ---- ③ PvE HUD 兩顆晶片；side.pets 帶兩隻 ----
    const hud = await page.evaluate(() => {
      profile.petsEquipped = ['LUME', 'NOCT'];
      startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, pets: BA.petEquippedList(profile) });
      state.running = false; state.playing = true; updateHud();
      const c1 = document.querySelector('#petChip'), c2 = document.querySelector('#petChip2');
      return {
        pets: ME().pets && ME().pets.map((p) => p.id),
        single: ME().pet || null,
        chips: document.querySelectorAll('#petChips .pet-chip').length,
        c1: { hidden: c1.hidden, name: document.querySelector('#petChipName').textContent, uses: document.querySelector('#petChipUses').textContent, ds: c1.dataset.pet },
        c2: { hidden: c2.hidden, name: document.querySelector('#petChip2Name').textContent, uses: document.querySelector('#petChip2Uses').textContent, ds: c2.dataset.pet },
      };
    });
    assert.deepEqual(hud.pets, ['LUME', 'NOCT'], `${name}: 兩隻都進對局`);
    assert.equal(hud.single, null, `${name}: 兩隻時不用單一 pet 欄位`);
    assert.equal(hud.chips, 2);
    assert.equal(hud.c1.hidden, false);
    assert.equal(hud.c1.ds, 'LUME');
    assert.equal(hud.c1.name, '流明');
    assert.equal(hud.c1.uses, '1/1');
    assert.equal(hud.c2.hidden, false, `${name}: 第 2 顆晶片要顯示`);
    assert.equal(hud.c2.ds, 'NOCT');
    assert.equal(hud.c2.name, '宵');
    assert.equal(hud.c2.uses, '6/6');

    // ---- ④ REND／SCORCH：觸發、改 NOVA 參數、晶片次數 ----
    const attack = await page.evaluate(() => {
      profile.petsEquipped = ['REND', 'SCORCH'];
      startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, pets: BA.petEquippedList(profile) });
      state.running = false; state.playing = true; updateHud();
      match.sides[1].energy = 100;
      const STEP = 60 / BA.charts.practice.bpm / 4;
      const ev = [];
      match.on((e) => ev.push(e));
      const acts = () => ev.filter((e) => e.type === 'petAct').map((e) => [e.id, e.cleared, e.amount]);
      // advance() 需要 env.running()；整段同步執行，rAF 不會插隊，跑完立刻關回去。
      state.running = true;
      match.advance(songStart + 48 * STEP + 0.001); // REND：每 48 步
      const afterRend = {
        acts: acts(),
        delay: match.sides[1].delayBonus,
        energy: match.sides[1].energy,
        c1: document.querySelector('#petChipUses').textContent,
        c2: document.querySelector('#petChip2Uses').textContent,
      };
      match.advance(songStart + 64 * STEP + 0.001); // SCORCH：每 64 步
      const afterScorch = {
        acts: acts(),
        cost: match.sides[1].castCostBonus,
        energy: match.sides[1].energy,
        c2: document.querySelector('#petChip2Uses').textContent,
      };
      state.running = false;
      return { pets: ME().pets.map((p) => p.id), afterRend, afterScorch };
    });
    assert.deepEqual(attack.pets, ['REND', 'SCORCH']);
    assert.deepEqual(attack.afterRend.acts, [['REND', 'DELAY', 0.19]], `${name}: REND 觸發（同為攻 ×0.75）`);
    assert.equal(attack.afterRend.delay, 0.19, `${name}: NOVA 下一張牌延遲 0.19 秒`);
    assert.equal(attack.afterRend.energy, 96, `${name}: REND 不扣能量，只共鳴 −4`);
    assert.equal(attack.afterRend.c1, '3/4', `${name}: REND 次數 4→3`);
    assert.equal(attack.afterRend.c2, '3/3');
    assert.deepEqual(attack.afterScorch.acts, [['REND', 'DELAY', 0.19], ['SCORCH', 'CASTCOST', 9]], `${name}: SCORCH 觸發（同為攻 ×0.75）`);
    assert.equal(attack.afterScorch.cost, 9, `${name}: NOVA 施法加耗 12×0.75`);
    assert.equal(attack.afterScorch.energy, 92, `${name}: SCORCH 共鳴再 −4`);
    assert.equal(attack.afterScorch.c2, '2/3', `${name}: SCORCH 次數 3→2`);

    // ---- ④b 圖鑑：同型共鳴段落（數字讀引擎常數） ----
    const res = await page.evaluate(() => {
      profile.pets = { LUME: true, NOCT: true, REND: true, SCORCH: true };
      profile.petsEquipped = ['REND', 'SCORCH'];
      renderPetDetail('REND', { entry: false });
      const rend = { text: document.querySelector('#pdResonance').textContent, rules: document.querySelector('#pdRules').textContent };
      renderPetDetail('LUME', { entry: false });
      return { rend, lume: document.querySelector('#pdResonance').textContent };
    });
    assert.match(res.rend.text, /0\.75/, `${name}: 圖鑑寫出同型 ×0.75`);
    assert.match(res.rend.text, /−4 NOVA 能量/, `${name}: 攻擊型共鳴 −4`);
    assert.match(res.rend.rules, /延遲/, `${name}: 攻擊型能力文字`);
    assert.match(res.lume, /返還 6 能量/, `${name}: 守型共鳴返還 6`);

    // ---- ⑤ 雙人局：不帶寵物、晶片隱藏 ----
    const twoP = await page.evaluate(() => {
      startSong(BA.charts.practice, { kind: 'pvp', loadout: ['FORESIGHT'], rival: false, twoP: true, p2Loadout: ['FORESIGHT'], pets: ['REND', 'SCORCH'] });
      state.running = false; state.playing = true; updateHud();
      return {
        two: twoP(),
        pets: ME().pets || null,
        single: ME().pet || null,
        hidden: [...document.querySelectorAll('#petChips .pet-chip')].map((c) => c.hidden),
      };
    });
    assert.equal(twoP.two, true);
    assert.equal(twoP.pets, null, `${name}: 雙人局不建立 pets`);
    assert.equal(twoP.single, null);
    assert.deepEqual(twoP.hidden, [true, true], `${name}: 雙人局兩顆晶片都隱藏`);

    assert.deepEqual(errors, [], `${name}: page errors:\n${errors.join('\n')}`);
    console.log(`PASS pet-slots (${name}): migration, slot lock/unlock, save+reload, HUD 2 chips, REND/SCORCH, two-P hidden`);
  } finally {
    await g.close();
  }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
