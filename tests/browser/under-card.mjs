// W7a UX：NEXT 預知小卡與戰鬥飄字都在牌面下方，不浮在牌的上方／不蓋牌面。
// 用法：node tests/browser/under-card.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const near = (a, b, eps = 1.5) => a >= b - eps;

const g = await launchGame(DESKTOP);
const { page, errors } = g;
try {
  await page.evaluate(() => {
    startSong(BA.charts.practice, { kind: 'practice', loadout: [] });
    state.running = false; state.playing = false;
    ['A', 'S', 'D'].forEach((id) => { match.world.tracks[id].active = true; });
    const card = { num: 3, color: 'CYAN', sym: '●', trap: false, fx: null, joker: false };
    const next = { num: 7, color: 'GOLD', sym: '★', trap: false, fx: null, joker: false };
    activeTracks().forEach((t) => {
      t.pileEl.querySelectorAll('.card').forEach((e) => e.remove());
      const el = cardEl(card);
      el.classList.add('top');
      t.pileEl.appendChild(el);
      t.topEl = el;
      ME().nexts[t.id] = next;
    });
    ME().foreUntil = 1e9;
  });

  for (const layout of ['SPREAD', 'STAGGER', 'DRIFT']) {
    await page.evaluate((name) => {
      applyLayout(name);
      activeTracks().forEach((t) => { t.el.classList.remove('pop-active'); renderGhost(t); });
    }, layout);
    await page.waitForTimeout(1250); // 等軌道 1s 的 3D 位移結束

    const geom = await page.evaluate(() => {
      const dock = document.querySelector('#dock').getBoundingClientRect();
      const ribbon = document.querySelector('#lawBox').getBoundingClientRect(), hr = document.querySelector('#btnHarmony').getBoundingClientRect();
      const vr = document.querySelector('#viewport').getBoundingClientRect();
      return { dockTop: dock.top, ribbon: { top: ribbon.top, bottom: ribbon.bottom, left: ribbon.left, right: ribbon.right }, heart: { top: hr.top + hr.height * 0.08, left: hr.left, right: hr.right }, vp: { w: vr.width, h: vr.height }, tracks: activeTracks().map((t) => {
        const c = t.topEl.getBoundingClientRect();
        const gh = t.ghostEl.getBoundingClientRect();
        const lb = t.el.querySelector('.tlabel').getBoundingClientRect();
        return { id: t.id, card: { top: c.top, bottom: c.bottom, left: c.left, right: c.right }, ghost: { top: gh.top, bottom: gh.bottom, left: gh.left, right: gh.right }, label: { top: lb.top, bottom: lb.bottom, left: lb.left, right: lb.right } };
      }) };
    });

    for (const t of geom.tracks) {
      assert.ok(near(t.ghost.top, t.card.bottom), `${layout}/${t.id}: NEXT 必須在牌面下方（card.bottom=${t.card.bottom}, ghost.top=${t.ghost.top}）`);
      assert.ok(t.ghost.bottom <= geom.dockTop + 2, `${layout}/${t.id}: NEXT 不可壓到 dock（ghost.bottom=${t.ghost.bottom}, dock=${geom.dockTop}）`);
      assert.ok(t.label.bottom <= geom.dockTop + 2, `${layout}/${t.id}: 軌道標頭不可壓到 dock`);
      assert.ok(t.label.top >= geom.ribbon.bottom - 2 || t.label.right <= geom.ribbon.left || t.label.left >= geom.ribbon.right, // W26c：法則在桌面上方
        `${layout}/${t.id}: 軌道標頭不可被法則提示蓋住`);
      assert.ok(t.card.top >= geom.ribbon.bottom - 2 || t.card.right <= geom.ribbon.left || t.card.left >= geom.ribbon.right, `${layout}/${t.id}: 牌不可被桌上的法則蓋住`);
      assert.ok(t.card.bottom <= geom.heart.top + 2 || t.card.right <= geom.heart.left || t.card.left >= geom.heart.right, `${layout}/${t.id}: 牌不可被聖心蓋住（card.bottom=${t.card.bottom}, heart.top=${geom.heart.top}）`);
      assert.ok(t.label.right <= t.ghost.left + 2 || t.ghost.right <= t.label.left + 2,
        `${layout}/${t.id}: 軌道標頭與 NEXT 不可水平重疊`);
      assert.ok(t.ghost.right <= geom.vp.w + 2, `${layout}/${t.id}: NEXT 超出畫面右緣`);
    }

    // 戰鬥飄字：同軌文字在牌面下方，且暫時讓 NEXT／軌道標頭退場。
    const pop = await page.evaluate(() => {
      document.querySelector('#pops').innerHTML = '';
      const t = activeTracks()[0];
      const c = t.topEl.getBoundingClientRect();
      popAt(t, 'PERFECT +150', 'good');
      const el = document.querySelector('#pops .pop');
      const p = el.getBoundingClientRect();
      return {
        id: t.id,
        cardBottom: c.bottom,
        pop: { top: p.top, bottom: p.bottom },
        cls: el.className,
        active: t.el.classList.contains('pop-active'),
        labelOpacity: getComputedStyle(t.el.querySelector('.tlabel')).opacity,
        ghostOpacity: getComputedStyle(t.ghostEl).opacity,
      };
    });
    assert.equal(pop.active, true, `${layout}: 飄字應標記 pop-active`);
    assert.ok(pop.cls.split(/\s+/).includes('below'), `${layout}: 牌軌飄字要使用 below 動畫`);
    assert.ok(near(pop.pop.top, pop.cardBottom), `${layout}: 飄字必須在牌面下方（card.bottom=${pop.cardBottom}, pop.top=${pop.pop.top}）`);
    assert.equal(pop.labelOpacity, '0', `${layout}: 飄字時軌道標頭讓位`);
    assert.equal(pop.ghostOpacity, '0', `${layout}: 飄字時 NEXT 讓位`);

    // 功能卡（能力卡）卡名：不在牌面上方；全域文字也落在所有牌面下緣外。
    const ability = await page.evaluate(() => {
      document.querySelector('#pops').innerHTML = '';
      activeTracks().forEach((t) => { t.el.classList.remove('pop-active'); t._popTimer && clearTimeout(t._popTimer); });
      const maxBottom = Math.max(...activeTracks().filter((t) => t.topEl).map((t) => t.topEl.getBoundingClientRect().bottom));
      onMatchEvent({ type: 'ability', id: 'FORESIGHT', ok: true });
      const el = document.querySelector('#pops .pop');
      const p = el.getBoundingClientRect();
      return {
        maxBottom,
        pop: { top: p.top },
        cls: el.className,
        activeAll: activeTracks().filter((t) => t.el.classList.contains('pop-active')).length,
        labelOpacity: getComputedStyle(activeTracks()[0].el.querySelector('.tlabel')).opacity,
        ghostOpacity: getComputedStyle(activeTracks()[0].ghostEl).opacity,
      };
    });
    assert.ok(ability.cls.split(/\s+/).includes('below'), `${layout}: 功能卡飄字要使用 below 動畫`);
    assert.ok(near(ability.pop.top, ability.maxBottom), `${layout}: 功能卡飄字必須在所有牌面下方（card.maxBottom=${ability.maxBottom}, pop.top=${ability.pop.top}）`);
    assert.equal(ability.activeAll, geom.tracks.length, `${layout}: 功能卡飄字時所有軌道都讓位`);
    assert.equal(ability.labelOpacity, '0', `${layout}: 功能卡飄字時軌道標頭讓位`);
    assert.equal(ability.ghostOpacity, '0', `${layout}: 功能卡飄字時 NEXT 讓位`);
    await page.waitForTimeout(950);
    await page.evaluate(() => {
      document.querySelector('#pops').innerHTML = '';
      activeTracks().forEach((t) => { t.el.classList.remove('pop-active'); t._popTimer && clearTimeout(t._popTimer); });
    });
  }
  // 非功能卡的全域提示（例如共鳴 Σ）仍維持在牌面上方，不被這次改動影響。
  const generic = await page.evaluate(() => {
    document.querySelector('#pops').innerHTML = '';
    activeTracks().forEach((t) => { t.el.classList.remove('pop-active'); t._popTimer && clearTimeout(t._popTimer); });
    const minTop = Math.min(...activeTracks().filter((t) => t.topEl).map((t) => t.topEl.getBoundingClientRect().top));
    popAt(null, '跨軌共鳴 Σ20', 'gold');
    const el = document.querySelector('#pops .pop');
    return { minTop, top: el.getBoundingClientRect().top, cls: el.className };
  });
  assert.ok(!generic.cls.split(/\s+/).includes('below'), '一般全域提示仍使用上方動畫');
  assert.ok(generic.top < generic.minTop, `一般全域提示仍應在牌面上方（card.minTop=${generic.minTop}, pop.top=${generic.top}）`);
  assert.deepEqual(errors, [], `page errors:\n${errors.join('\n')}`);
  console.log('PASS under-card: NEXT + battle/ability popups below card in SPREAD/STAGGER/DRIFT');
} finally {
  await g.close();
}
