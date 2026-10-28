// W13a：減少動態（contextOptions.reducedMotion = 'reduce'）下的寵物演出。桌機＋手機：
// 沒有圖騰／光束／粒子物件被設為 visible、沒有 2D 圖示；晶片只有色閃（.act，金環 display:none）；
// #petTag 靜態（.still，無 animation）只寫名字；宵：#rvEn 立刻跳到新值（.jump → transition none）、不畫殘影。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE, T } from './helpers.mjs';

async function setup(page, pet) {
  await page.evaluate((pet) => {
    profile.pets = { LUME: true, NOCT: true }; profile.pet = pet;
    startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, pet, castChance: 0.0001, skill: 0.0001 });
    state.running = false; state.playing = true; updateHud();
  }, pet);
  await page.waitForFunction(() => window.__petFx && __petFx.ready, null, { timeout: T(15000) });
}

async function run(name, viewport) {
  const g = await launchGame(viewport, { contextOptions: { reducedMotion: 'reduce' } });
  const { page, errors } = g;
  try {
    assert.equal(await page.evaluate(() => isReducedMotion()), true, `${name}: 系統減少動態要被偵測到`);
    // 流明
    await setup(page, 'LUME');
    const lume = await page.evaluate(() => new Promise((res) => {
      const vis = new Set();
      match.cast(1, 0, 'LOCK', songStart + 16 * STEP);
      const chip = document.querySelector('#petChip'), tag = document.querySelector('#petTag');
      const first = { act: chip.classList.contains('act'), ring: getComputedStyle(chip, '::after').display, tag: tag.hidden ? null : tag.textContent,
        still: tag.classList.contains('still'), anim: getComputedStyle(tag).animationName, last: __petFx.stats.last };
      const t0 = performance.now();
      const loop = () => {
        __petFx.visibleNames().forEach((n) => vis.add(n));
        const d = document.querySelector('.pet-fx2d');
        if (d && !d.hidden) vis.add('2d');
        if (performance.now() - t0 < 1300) requestAnimationFrame(loop); else res({ first, vis: [...vis], running: __petFx.running() });
      };
      requestAnimationFrame(loop);
    }));
    assert.equal(lume.first.last.mode, 'reduced', `${name}: stats.last.mode`);
    assert.equal(lume.first.act, true, `${name}: 晶片色閃`);
    assert.equal(lume.first.ring, 'none', `${name}: 不播金環`);
    assert.equal(lume.first.tag, '流明', `${name}: 名牌立即顯示名字`);
    assert.equal(lume.first.still, true, `${name}: 名牌 .still`);
    assert.equal(lume.first.anim, 'none', `${name}: 名牌沒有動畫`);
    assert.deepEqual(lume.vis, [], `${name}: 沒有任何演出物件可見（${lume.vis}）`);
    assert.equal(lume.running, false);
    // 宵
    await setup(page, 'NOCT');
    const noct = await page.evaluate(() => {
      state.running = true;
      NV().energy = 80; renderRival(true);
      const en = document.querySelector('#rvEn');
      match.advance(songStart + 32 * STEP); match.advance(songStart + 33 * STEP);
      state.running = false;
      const act = __petFx.stats.last;
      return { mode: act && act.mode, kind: act && act.kind, w: parseFloat(en.style.width), energy: NV().energy, jump: en.parentNode.classList.contains('jump'),
        tr: getComputedStyle(en).transitionDuration, ghost: (() => { const g = en.parentNode.querySelector('.drain'); return g ? !g.hidden : false; })(),
        tag: document.querySelector('#petTag').textContent };
    });
    assert.equal(noct.kind, 'drain', `${name}: 宵觸發`);
    assert.equal(noct.mode, 'reduced');
    assert.ok(Math.abs(noct.w - noct.energy) < 0.01, `${name}: #rvEn 立刻是新值（${noct.w} vs ${noct.energy}）`);
    assert.ok(noct.energy < 80, `${name}: 能量被吸`);
    assert.equal(noct.jump, true, `${name}: 能量條 .jump`);
    assert.match(noct.tr, /^0s(, 0s)*$/, `${name}: 能量條無 transition（${noct.tr}）`);
    assert.equal(noct.ghost, false, `${name}: 不畫殘影`);
    assert.equal(noct.tag, '宵');
    assert.deepEqual(errors, [], `${name}: errors:\n${errors.join('\n')}`);
    console.log(`PASS pet-vfx-reduced (${name}): 流明/宵 只色閃＋靜態名牌、能量直接跳、無物件無殘影`);
  } finally {
    await g.close();
  }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
