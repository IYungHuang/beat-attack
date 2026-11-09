// W11：流明的構築頁裝備／卸下、PvE HUD 晶片、petAct 名牌（W13a 起改 #petTag）、雙人隱藏、手機不重疊。
// 用法：node tests/browser/pet-ui.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE, T } from './helpers.mjs';

const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
const R = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const { page, errors } = g;
  try {
    // ---- 構築頁：流明可見、裝備寫入存檔 ----
    const box = await page.evaluate(() => {
      profile.pet = null; profile.pets = { LUME: true };
      profile.owned = { FORESIGHT: 1 }; profile.loadout = ['FORESIGHT']; profile.starter = true;
      renderBuild();
      show('#build');
      const b = document.querySelector('#petBox');
      return {
        hidden: b.hidden,
        name: document.querySelector('#petName').textContent,
        desc: document.querySelector('#petDesc').textContent,
        note: document.querySelector('#petNote').textContent,
        btn: document.querySelector('#petEquip').textContent,
        icon: document.querySelector('#petIcon').innerHTML,
      };
    });
    assert.equal(box.hidden, false, `${name}: 構築頁要顯示搭檔區塊`);
    assert.equal(box.name, '流明');
    assert.match(box.desc, /每場最多 1 次/);
    assert.match(box.desc, /不解除竊分與竊取/);
    assert.match(box.note, /只在對 NOVA 時生效/);
    assert.equal(box.btn, '裝備');
    assert.match(box.icon, /<svg /);

    if (await page.isVisible('#petBadge')) await page.click('#petBadge'); // W37c 地球電腦版：搭檔平常收成桌上的拍立得，點了才攤開資料
    await page.click('#petEquip');
    const equipped = await page.evaluate(() => ({
      pet: profile.pet,
      btn: document.querySelector('#petEquip').textContent,
      pressed: document.querySelector('#petEquip').getAttribute('aria-pressed'),
      saved: JSON.parse(localStorage.getItem(SAVE_KEY)).pet,
    }));
    assert.equal(equipped.pet, 'LUME');
    assert.equal(equipped.btn, '卸下');
    assert.equal(equipped.pressed, 'true');
    assert.equal(equipped.saved, 'LUME');

    // 裝備後圖示待機呼吸（CSS 動畫，無素材）
    const idle = await page.evaluate(() => {
      const cs = getComputedStyle(document.querySelector('#petIcon'));
      return { name: cs.animationName, dur: cs.animationDuration, equipped: document.querySelector('#petBox').classList.contains('equipped') };
    });
    assert.equal(idle.equipped, true, `${name}: 裝備後搭檔區塊標記 equipped`);
    assert.match(idle.name, /petIdle/, `${name}: 裝備後圖示要有待機呼吸`);
    assert.notEqual(idle.dur, '0s', `${name}: 待機動畫要有時長`);

    // 重整後仍在（存檔正規化）
    await page.reload();
    const reloaded = await page.evaluate(() => ({ pet: profile.pet, owned: profile.pets.LUME }));
    assert.equal(reloaded.pet, 'LUME', `${name}: 重整後仍裝備流明`);
    assert.equal(reloaded.owned, true);

    // ---- PvE HUD：1/1、可用；NOVA 放 FOG 時自動解除並飄字 ----
    const hud0 = await page.evaluate(() => {
      startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, pet: profile.pet });
      state.running = false; state.playing = true;
      updateHud();
      const chip = document.querySelector('#petChip');
      return {
        hidden: chip.hidden,
        uses: document.querySelector('#petChipUses').textContent,
        name: document.querySelector('#petChipName').textContent,
        ready: chip.classList.contains('ready'),
        cooling: chip.classList.contains('cooling'),
        pet: ME().pet && ME().pet.id,
      };
    });
    assert.equal(hud0.hidden, false, `${name}: PvE 要顯示搭檔晶片`);
    assert.equal(hud0.uses, '1/1');
    assert.equal(hud0.name, '流明');
    assert.equal(hud0.pet, 'LUME');
    assert.equal(hud0.ready, true);
    assert.equal(hud0.cooling, false);

    // W13a：飄字與 .pet-burst 光暈已移除；戰鬥中只在 #petTag 寫名字，晶片 .act＋金環保留（由 petFx 依時間軸觸發）
    const acted = await page.evaluate(() => {
      document.querySelector('#pops').innerHTML = '';
      // 無頭環境的背景計時器會被節流到 ~1s，金環（120ms）與名牌（450ms）很容易和 700ms／900ms 的移除計時器
      // 賽跑。改成在 cast 前就掛 MutationObserver，狀態一變就在同一個 microtask 取樣。
      const chip = document.querySelector('#petChip');
      const tag = document.querySelector('#petTag');
      let tagSeen = false;
      window.__petObs = {
        ring: new Promise((resolve) => {
          const read = () => getComputedStyle(chip, '::after').animationName;
          if (chip.classList.contains('act')) return resolve(read());
          const mo = new MutationObserver(() => {
            if (!chip.classList.contains('act')) return;
            mo.disconnect();
            resolve(read());
          });
          mo.observe(chip, { attributes: true, attributeFilter: ['class'] });
          setTimeout(() => { mo.disconnect(); resolve(read()); }, 6000);
        }),
        tagShown: new Promise((resolve) => {
          const read = () => ({ text: tag.textContent, role: tag.getAttribute('role'), live: tag.getAttribute('aria-live') });
          if (!tag.hidden) { tagSeen = true; return resolve(read()); }
          const mo = new MutationObserver(() => {
            if (tag.hidden) return;
            tagSeen = true;
            mo.disconnect();
            resolve(read());
          });
          mo.observe(tag, { attributes: true, attributeFilter: ['hidden'] });
          setTimeout(() => { mo.disconnect(); resolve(read()); }, 6000);
        }),
        tagHidden: new Promise((resolve) => {
          const mo = new MutationObserver(() => {
            if (!tagSeen || !tag.hidden) return;
            mo.disconnect();
            resolve(true);
          });
          mo.observe(tag, { attributes: true, attributeFilter: ['hidden'] });
          setTimeout(() => { mo.disconnect(); resolve(tag.hidden); }, 6000);
        }),
      };
      const ev = match.cast(1, 0, 'FOG', songStart + 16 * STEP);
      return {
        pet: ev.find((e) => e.type === 'petAct'),
        fog: ME().fogUntil,
        uses: ME().pet.uses,
        cd: ME().pet.cdUntil,
        step: match.curStep(songStart + 16 * STEP),
        chipUses: document.querySelector('#petChipUses').textContent,
        cooling: chip.classList.contains('cooling'),
        spent: chip.classList.contains('spent'),
        pop: [...document.querySelectorAll('#pops .pop')].map((p) => p.textContent),
        bursts: document.querySelectorAll('.pet-burst').length,
        noBurstFn: typeof window.petBurst === 'undefined',
      };
    });
    assert.deepEqual(acted.pet, { type: 'petAct', side: 0, id: 'LUME', cleared: 'FOG', uses: 1, left: 0 });
    assert.equal(acted.fog, 0, `${name}: FOG 被解除`);
    assert.equal(acted.uses, 1);
    assert.equal(acted.cd, acted.step + 32, `${name}: 冷卻從觸發步數起算 32 步`);
    assert.equal(acted.chipUses, '0/1');
    assert.equal(acted.cooling, false, `${name}: 次數用完後不再顯示冷卻`);
    assert.equal(acted.spent, true, `${name}: 次數用完後晶片變灰`);
    assert.ok(!acted.pop.some((t) => t.includes('流明')), `${name}: 不再有寵物飄字（NOVA 施放的「霧化」浮字不算；${acted.pop.join('｜')}）`);
    assert.equal(acted.bursts, 0, `${name}: 不再建立 .pet-burst`);
    assert.equal(acted.noBurstFn, true, `${name}: petBurst() 已移除`);
    // 晶片閃一次＋金環（時間軸 120ms），名牌在命中（450ms）出現、只寫名字
    const ring = await page.evaluate(() => window.__petObs.ring);
    assert.match(ring, /petRing/, `${name}: 觸發時晶片外擴金環`);
    const tag = await page.evaluate(() => window.__petObs.tagShown);
    assert.deepEqual(tag, { text: '流明', role: 'status', live: 'polite' }, `${name}: #petTag 只寫名字`);
    assert.equal(await page.evaluate(() => window.__petObs.tagHidden), true, `${name}: 名牌淡出後隱藏`);

    // 減少動態：不播金環、待機圖示靜止
    const reduced = await page.evaluate(() => {
      document.body.classList.add('reduced-motion');
      const chip = document.querySelector('#petChip');
      chip.classList.add('act');
      const out = {
        ring: getComputedStyle(chip, '::after').display,
        idle: getComputedStyle(document.querySelector('#petIcon')).animationName,
      };
      chip.classList.remove('act');
      document.body.classList.remove('reduced-motion');
      return out;
    });
    assert.equal(reduced.ring, 'none', `${name}: 減少動態不播金環`);
    assert.equal(reduced.idle, 'none', `${name}: 減少動態待機圖示靜止`);

    // ---- 雙人局：不顯示、也不帶寵物 ----
    const twoP = await page.evaluate(() => {
      startSong(BA.charts.practice, { kind: 'pvp', loadout: ['FORESIGHT'], rival: false, twoP: true, p2Loadout: ['FORESIGHT'] });
      state.running = false; state.playing = true; updateHud();
      return { hidden: document.querySelector('#petChip').hidden, pet: ME().pet || null, two: twoP() };
    });
    assert.equal(twoP.two, true);
    assert.equal(twoP.pet, null, `${name}: 雙人局不帶寵物`);
    assert.equal(twoP.hidden, true, `${name}: 雙人局隱藏晶片`);

    // ---- 手機：晶片不壓到分數／連擊／牌軌／能力列；名稱可省略 ----
    if (name === 'mobile') {
      const layout = await page.evaluate(() => {
        startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, pet: 'LUME' });
        state.running = false; state.playing = true; updateHud();
        const chip = document.querySelector('#petChip');
        return {
          hidden: chip.hidden,
          nameDisplay: getComputedStyle(document.querySelector('#petChipName')).display,
          chip: (() => { const r = chip.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; })(),
          score: (() => { const r = document.querySelector('#score').getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; })(),
          combo: (() => { const r = document.querySelector('#combo').getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; })(),
          tracks: activeTracks().filter((t) => t.topEl).map((t) => { const r = t.topEl.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }),
          dock: (() => { const r = document.querySelector('#dock').getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; })(),
        };
      });
      assert.equal(layout.hidden, false);
      assert.equal(layout.nameDisplay, 'none', 'mobile: 名稱可省略');
      assert.ok(!hit(layout.chip, layout.score), 'mobile: 晶片不可蓋到分數');
      assert.ok(!hit(layout.chip, layout.combo), 'mobile: 晶片不可蓋到連擊');
      assert.ok(!hit(layout.chip, layout.dock), 'mobile: 晶片不可蓋到能力列');
      layout.tracks.forEach((t, i) => assert.ok(!hit(layout.chip, t), `mobile: 晶片不可蓋到牌面 ${i}`));
    }

    assert.deepEqual(errors, [], `${name}: page errors:\n${errors.join('\n')}`);
    console.log(`PASS pet-ui (${name}): build equip/save, HUD 1/1, petAct cleanse, 0/1, two-P hidden, idle/ring/#petTag${name === 'mobile' ? ', mobile no-overlap' : ''}`);
  } finally {
    await g.close();
  }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
