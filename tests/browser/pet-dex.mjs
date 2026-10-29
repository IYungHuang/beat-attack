// W12：搭檔收藏頁、第二隻「宵」的裝備切換與 HUD／吸能量回饋。
// 用法：node tests/browser/pet-dex.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE, T } from './helpers.mjs';

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const { page, errors } = g;
  try {
    // ---- 收藏頁：兩張卡、流明已裝備 ----
    const dex = await page.evaluate(() => {
      localStorage.clear();
      profile = freshProfile(); save();
      profile.starter = true; profile.tut1 = true; profile.tut2 = true;
      profile.owned = { FORESIGHT: 1 }; profile.loadout = ['FORESIGHT'];
      profile.wins = 6; profile.pets = { LUME: true, NOCT: true }; profile.pet = 'LUME';
      save();
      renderBuild(); show('#build');
      document.querySelector('#petDexBtn').click();
      const cards = [...document.querySelectorAll('#petDexGrid .pet-dex-card')].map((c) => ({
        pet: c.dataset.pet,
        cls: c.className,
        name: c.querySelector('.pet-dex-name').textContent,
        role: c.querySelector('.pet-dex-role').textContent,
        desc: c.querySelector('.pet-dex-desc').textContent,
        meta: c.querySelector('.pet-dex-meta').textContent,
        btn: c.querySelector('.cta button').textContent,
        disabled: c.querySelector('.cta button').disabled,
        pressed: c.querySelector('.cta button').getAttribute('aria-pressed'),
        // W12d：已擁有者由 petArt 換成 three.js canvas（WebGL 不可用時才是 .pet-dex-icon 的 SVG）
        icon: c.querySelector('.pet-dex-art').innerHTML,
      }));
      return { hidden: document.querySelector('#petDex').hidden, cards, pet: profile.pet };
    });
    assert.equal(dex.hidden, false, `${name}: 收藏頁要打開`);
    assert.equal(dex.cards.length, 4, `${name}: 四隻寵物（W16c）`);
    assert.deepEqual(dex.cards.map((c) => c.pet), ['LUME', 'NOCT', 'REND', 'SCORCH']);
    assert.equal(dex.cards[0].name, '流明');
    assert.equal(dex.cards[0].role, '解除');
    assert.match(dex.cards[0].desc, /自動解除 1 個/);
    assert.match(dex.cards[0].meta, /已裝備/);
    assert.equal(dex.cards[0].btn, '卸下');
    assert.equal(dex.cards[0].pressed, 'true');
    assert.equal(dex.cards[0].disabled, false);
    assert.match(dex.cards[0].icon, /<(svg|canvas) /);
    assert.equal(dex.cards[1].name, '宵');
    assert.equal(dex.cards[1].role, '干擾');
    assert.match(dex.cards[1].desc, /吸走 NOVA 16 點能量/);
    assert.match(dex.cards[1].meta, /尚未裝備/);
    assert.equal(dex.cards[1].btn, '裝備');
    assert.equal(dex.cards[1].pressed, 'false');
    assert.equal(dex.cards[1].disabled, false);

    // 卡片不超出畫面
    const layout = await page.evaluate(() => {
      const grid = document.querySelector('#petDexGrid');
      const r = grid.getBoundingClientRect();
      return { left: r.left, right: r.right, w: innerWidth, cols: getComputedStyle(grid).gridTemplateColumns.split(' ').length, doc: document.documentElement.scrollWidth };
    });
    assert.ok(layout.left >= 0 && layout.right <= layout.w + 0.5, `${name}: 收藏頁不可左右溢出`);
    assert.ok(layout.doc <= layout.w + 1, `${name}: 頁面不可橫向捲動`);
    if (name === 'desktop') assert.equal(layout.cols, 2, 'desktop: 兩欄');
    else assert.equal(layout.cols, 1, 'mobile: 一欄');

    // ---- 切換裝備：一次只能一隻 ----
    await page.evaluate(() => document.querySelector('#petDexGrid .pet-dex-card[data-pet="NOCT"] .cta button').click());
    const switched = await page.evaluate(() => ({
      pet: profile.pet,
      saved: JSON.parse(localStorage.getItem(SAVE_KEY)).pet,
      cards: [...document.querySelectorAll('#petDexGrid .pet-dex-card')].map((c) => ({ pet: c.dataset.pet, equipped: c.classList.contains('equipped'), btn: c.querySelector('.cta button').textContent })),
      boxName: document.querySelector('#petName').textContent,
      boxBtn: document.querySelector('#petEquip').textContent,
    }));
    assert.equal(switched.pet, 'NOCT');
    assert.equal(switched.saved, 'NOCT');
    assert.deepEqual(switched.cards.map((c) => c.equipped), [false, true, false, false]);
    assert.deepEqual(switched.cards.map((c) => c.btn), ['裝備', '卸下', '裝備', '裝備']);
    assert.equal(switched.boxName, '宵', `${name}: 構築頁同步換成宵`);
    assert.equal(switched.boxBtn, '卸下');

    // ---- 回構築 ----
    await page.click('#petDexBack');
    const back = await page.evaluate(() => ({
      build: !document.querySelector('#build').hidden,
      dex: document.querySelector('#petDex').hidden,
      boxName: document.querySelector('#petName').textContent,
      note: document.querySelector('#petNote').textContent,
    }));
    assert.equal(back.build, true);
    assert.equal(back.dex, true);
    assert.equal(back.boxName, '宵');
    assert.match(back.note, /已裝備/);

    // ---- 鎖定狀態：未擁有只給提示 ----
    const locked = await page.evaluate(() => {
      profile.pets = { LUME: true, NOCT: false };
      profile.pet = null;
      profile.wins = 3;
      save();
      renderBuild(); renderPetDex(); show('#petDex');
      const c = document.querySelector('#petDexGrid .pet-dex-card[data-pet="NOCT"]');
      return {
        name: c.querySelector('.pet-dex-name').textContent,
        desc: c.querySelector('.pet-dex-desc').textContent,
        meta: c.querySelector('.pet-dex-meta').textContent,
        btn: c.querySelector('.cta button').textContent,
        disabled: c.querySelector('.cta button').disabled,
        locked: c.classList.contains('locked'),
        boxName: document.querySelector('#petName').textContent,
      };
    });
    assert.equal(locked.name, '？？？');
    assert.match(locked.desc, /再贏 3 場/);
    assert.match(locked.meta, /第 6 場/);
    assert.equal(locked.btn, '裝備');
    assert.equal(locked.disabled, true);
    assert.equal(locked.locked, true);
    assert.equal(locked.boxName, '流明', `${name}: 未擁有宵時構築頁回到流明`);

    // ---- HUD：宵 6/6，第 32 步吸能量並飄字 ----
    const hud = await page.evaluate(() => {
      profile.pets = { LUME: true, NOCT: true };
      profile.pet = 'NOCT';
      save();
      startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, pet: 'NOCT', castChance: 0.0001, skill: 0.0001 });
      state.running = true; state.playing = true;
      document.querySelector('#pops').innerHTML = '';
      match.sides[1].energy = 40;
      updateHud();
      const chip0 = document.querySelector('#petChip');
      const before = {
        hidden: chip0.hidden,
        uses: document.querySelector('#petChipUses').textContent,
        name: document.querySelector('#petChipName').textContent,
        icon: document.querySelector('#petChipIcon').innerHTML,
        ready: chip0.classList.contains('ready'),
      };
      match.advance(songStart + 32 * STEP);
      const evs = [];
      match.advance(songStart + 33 * STEP);
      return {
        before,
        after: {
          uses: document.querySelector('#petChipUses').textContent,
          energy: match.sides[1].energy,
          petUses: ME().pet.uses,
          nextAt: ME().pet.nextAt,
          pops: [...document.querySelectorAll('#pops .pop')].map((p) => p.textContent),
        },
      };
    });
    assert.equal(hud.before.hidden, false, `${name}: 宵也要顯示晶片`);
    assert.equal(hud.before.uses, '6/6');
    assert.equal(hud.before.name, '宵');
    assert.match(hud.before.icon, /<svg /);
    assert.equal(hud.before.ready, false, `${name}: 開局 2 小節內尚未可用`);
    assert.equal(hud.after.uses, '5/6', `${name}: 吸一次後剩 5 次`);
    assert.equal(hud.after.energy, 24, `${name}: NOVA 少 16 能量`);
    assert.equal(hud.after.petUses, 1);
    assert.ok(hud.after.nextAt >= 64 && hud.after.nextAt <= 65, `${name}: 下一次間隔約 32 步（${hud.after.nextAt}）`);
    // W13a：戰鬥中文字只寫名字——不再飄「宵 吸取 16 能量」，改成 #petTag「宵」（在吸取命中時出現）
    assert.ok(!hud.after.pops.some((t) => t.includes('吸取')), `${name}: 不再飄動作文字（${hud.after.pops.join('｜')}）`);
    await page.waitForFunction(() => { const t = document.querySelector('#petTag'); return t && !t.hidden && t.textContent === '宵'; }, null, { timeout: T(3000) });

    // 宵不解除控制
    const noCleanse = await page.evaluate(() => {
      document.querySelector('#pops').innerHTML = '';
      const ev = match.cast(1, 0, 'FOG', songStart + 40 * STEP);
      return { fog: ME().fogUntil, uses: ME().pet.uses, petActs: ev.filter((e) => e.type === 'petAct').length };
    });
    assert.ok(noCleanse.fog > 0, `${name}: 宵不解除霧化`);
    assert.equal(noCleanse.uses, 1, `${name}: 宵不因控制而消耗次數`);
    assert.equal(noCleanse.petActs, 0);

    assert.deepEqual(errors, [], `${name}: page errors:\n${errors.join('\n')}`);
    console.log(`PASS pet-dex (${name}): four cards, equip switch, locked state, NOCT 6/6, drain 16, no cleanse${name === 'mobile' ? ', one column' : ''}`);
  } finally {
    await g.close();
  }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
