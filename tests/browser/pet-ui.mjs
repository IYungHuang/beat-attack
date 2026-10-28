// W11：流明的構築頁裝備／卸下、PvE HUD 晶片、petAct 飄字、雙人隱藏、手機不重疊。
// 用法：node tests/browser/pet-ui.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE } from './helpers.mjs';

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

    const acted = await page.evaluate(() => {
      document.querySelector('#pops').innerHTML = '';
      const ev = match.cast(1, 0, 'FOG', songStart + 16 * STEP);
      const chip = document.querySelector('#petChip');
      return {
        pet: ev.find((e) => e.type === 'petAct'),
        fog: ME().fogUntil,
        uses: ME().pet.uses,
        cd: ME().pet.cdUntil,
        step: match.curStep(songStart + 16 * STEP),
        chipUses: document.querySelector('#petChipUses').textContent,
        cooling: chip.classList.contains('cooling'),
        spent: chip.classList.contains('spent'),
        act: chip.classList.contains('act'),
        ring: getComputedStyle(chip, '::after').animationName,
        popsDisplay: getComputedStyle(document.querySelector('#pops')).display,
        burstCount: document.querySelectorAll('#pops .pet-burst').length,
        burstSize: (() => { const b = document.querySelector('#pops .pet-burst'); return b ? { w: b.offsetWidth, h: b.offsetHeight } : null; })(),
        burst: (() => {
          const b = document.querySelector('#pops .pet-burst');
          if (!b) return null;
          const r = b.getBoundingClientRect(), vr = viewport.getBoundingClientRect();
          const dock = document.querySelector('#dock').getBoundingClientRect();
          const c = chip.getBoundingClientRect();
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: vr.width, vh: vr.height, dockTop: dock.top,
            chip: { left: c.left, right: c.right, top: c.top, bottom: c.bottom } };
        })(),
        pop: [...document.querySelectorAll('#pops .pop')].map((p) => p.textContent),
        popCls: [...document.querySelectorAll('#pops .pop')].map((p) => p.className),
      };
    });
    assert.deepEqual(acted.pet, { type: 'petAct', side: 0, id: 'LUME', cleared: 'FOG', uses: 1, left: 0 });
    assert.equal(acted.fog, 0, `${name}: FOG 被解除`);
    assert.equal(acted.uses, 1);
    assert.equal(acted.cd, acted.step + 32, `${name}: 冷卻從觸發步數起算 32 步`);
    assert.equal(acted.chipUses, '0/1');
    assert.equal(acted.cooling, false, `${name}: 次數用完後不再顯示冷卻`);
    assert.equal(acted.spent, true, `${name}: 次數用完後晶片變灰`);
    assert.equal(acted.act, true, `${name}: 觸發時晶片閃一次`);
    assert.ok(acted.pop.some((t) => t.includes('流明') && t.includes('霧化')), `${name}: 飄字要顯示流明解除霧化（${acted.pop.join('｜')}）`);
    assert.ok(acted.popCls.some((c) => c.includes('still') || c.includes('gold')), `${name}: 飄字用 gold 樣式`);
    assert.match(acted.ring, /petRing/, `${name}: 觸發時晶片外擴金環`);
    assert.equal(acted.burstCount, 1, `${name}: 觸發時建立一個牌面光暈`);
    assert.equal(acted.popsDisplay, 'block', `${name}: 牌面圖層要可見`);
    assert.deepEqual(acted.burstSize, { w: 220, h: 220 }, `${name}: 光暈要有實際尺寸`);
    assert.ok(acted.burst, `${name}: 找不到 .pet-burst`);
    assert.ok(acted.burst.left >= -0.5 && acted.burst.right <= acted.burst.vw + 0.5, `${name}: 光暈不可超出畫面左右`);
    assert.ok(acted.burst.bottom <= acted.burst.dockTop + 0.5, `${name}: 光暈不可蓋到能力列`);
    assert.ok(!hit(acted.burst, acted.burst.chip), `${name}: 光暈不可蓋到晶片`);

    // 光暈會自行移除；重複觸發時只留一個
    await page.waitForTimeout(800);
    const burstAfter = await page.evaluate(() => {
      const gone = document.querySelectorAll('#pops .pet-burst').length;
      petBurst(0); petBurst(0);
      return { gone, dedupe: document.querySelectorAll('#pops .pet-burst').length };
    });
    assert.equal(burstAfter.gone, 0, `${name}: 光暈要自行移除`);
    assert.equal(burstAfter.dedupe, 1, `${name}: 同時間只留一個光暈`);

    // 減少動態：不建立光暈、不播金環、待機圖示靜止
    const reduced = await page.evaluate(() => {
      document.body.classList.add('reduced-motion');
      document.querySelectorAll('#pops .pet-burst').forEach((o) => o.remove());
      petBurst(0);
      const chip = document.querySelector('#petChip');
      chip.classList.add('act');
      const out = {
        bursts: document.querySelectorAll('#pops .pet-burst').length,
        ring: getComputedStyle(chip, '::after').display,
        idle: getComputedStyle(document.querySelector('#petIcon')).animationName,
      };
      chip.classList.remove('act');
      document.body.classList.remove('reduced-motion');
      return out;
    });
    assert.equal(reduced.bursts, 0, `${name}: 減少動態不建立光暈`);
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
    console.log(`PASS pet-ui (${name}): build equip/save, HUD 1/1, petAct cleanse, 0/1, two-P hidden, idle/ring/burst${name === 'mobile' ? ', mobile no-overlap' : ''}`);
  } finally {
    await g.close();
  }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
