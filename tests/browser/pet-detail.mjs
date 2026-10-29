// W14d：搭檔展示／詳情頁（#petDetail）。桌機＋手機＋減少動態：
// ① 從收藏頁點名字／3D 進入；整頁只有 1 個 petArt view／1 個 canvas（收藏卡片 3D 先釋放）
// ② Q-P52：每次進入自動播一次進化 1→2→…→目前等級；動畫中標題跟著換、能力／數值藏起來；播完 sel＝目前等級
// ③ 切階段／換主題不重播；回收藏再進來會重播；點舞台（pointerdown）／Esc 跳過；動畫中按裝備有效；點節點＝跳過＋切階
// ④ 重播按鈕；拖曳旋轉；←／→ 切節點
// ⑤ 效能：動畫前後 renderer.info.programs 不變（沒有換形當下編 shader）；long task 寬鬆檢查
// ⑥ 未達成階剪影＋條件文字＋「？？？」；未擁有：名字「？？？」、只有 Lv1、條件＝勝場；數值表＝資料
// ⑦ 減少動態：直接最終形態、不自轉、重播＝色閃；手機不溢出；無 console 錯誤
// ⑧ 截圖：/workspace/w14d-<theme>-<desktop|mobile>.png、w14d-locked-*.png、w14d-unowned-*.png、w14d-reduced-*.png
// 用法：node tests/browser/pet-detail.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { launchGame, DESKTOP, MOBILE, OUT_DIR, T } from './helpers.mjs';

const THEMES = ['dystopia', 'white', 'neon'];

async function setup(page, extra = {}) {
  await page.evaluate((extra) => {
    localStorage.clear(); profile = freshProfile();
    Object.assign(profile, { starter: true, tut1: true, tut2: true, owned: { FORESIGHT: 1 }, loadout: ['FORESIGHT'], wins: 6,
      pets: { LUME: true, NOCT: true }, pet: 'LUME', petBond: { LUME: 9, NOCT: 4 } }, extra);
    save(); setTheme('dystopia'); renderBuild(); show('#build'); document.querySelector('#petDexBtn').click();
  }, extra);
  await page.waitForFunction(() => !document.querySelector('#petDex').hidden);
}
const enter = (page, id, how = 'name') => page.evaluate(({ id, how }) => {
  document.querySelector(`#petDexGrid .pet-dex-card[data-pet="${id}"] ${how === 'name' ? 'button.pet-dex-name' : '.pet-dex-art'}`).click();
}, { id, how });
const back = (page) => page.click('#petDetailBack');
// 記錄 view.form 的變化直到動畫結束（或逾時）。start 在開始記錄後立刻執行（點進詳情／重播）：
// 慢機器上 Lv1 只維持 550ms，先開始記錄才不會漏掉第一段。
const watch = (page, ms, start) => page.evaluate(({ ms, start }) => new Promise((res) => {
  const seq = [], titles = [], t0 = performance.now(); let p0 = null, lateHidden = false;
  const loop = () => {
    const v = petDetail.view, f = v && v.form;
    if (f && seq[seq.length - 1] !== f) seq.push(f);
    const t = document.querySelector('#pdForm').textContent;
    if (titles[titles.length - 1] !== t) titles.push(t);
    if (petDetail.playing && getComputedStyle(document.querySelector('.pd-late')).opacity === '0') lateHidden = true;
    if (v && v.prepped && p0 === null) p0 = v.renderer.info.programs.length;
    const el = performance.now() - t0;
    if ((!petDetail.playing && el > 50) || el > ms) {
      res({ seq, titles, lateHidden, ms: Math.round(el), playing: petDetail.playing, p0, p1: v && v.renderer.info.programs.length, form: v && v.form, sel: petDetail.sel });
    } else requestAnimationFrame(loop);
  };
  if (start) {
    if (start.kind === 'enter') document.querySelector(`#petDexGrid .pet-dex-card[data-pet="${start.id}"] ${start.how === 'name' ? 'button.pet-dex-name' : '.pet-dex-art'}`).click();
    else document.querySelector(start.sel).click();
  }
  requestAnimationFrame(loop);
}), { ms, start: start || null });
const state = (page) => page.evaluate(() => {
  const v = petDetail.view;
  return { playing: petDetail.playing, form: v && v.form, sel: petDetail.sel, views: BA.petArt._views().length,
    canv: document.querySelectorAll('canvas').length, detailCanv: document.querySelectorAll('#petDetail canvas').length,
    dexCanv: document.querySelectorAll('#petDexGrid canvas').length, title: document.querySelector('#pdForm').textContent,
    pressed: [...document.querySelectorAll('.pd-node')].map((n) => n.getAttribute('aria-pressed') === 'true'),
    detail: !document.querySelector('#petDetail').hidden, dex: !document.querySelector('#petDex').hidden };
});
const noOverflow = async (page, tag) => {
  const o = await page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const bad = [...document.querySelectorAll('#petDetail *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > W + 1 || r.left < -1); }).map((e) => e.className || e.tagName).slice(0, 5);
    return { sw: document.documentElement.scrollWidth, W, bad };
  });
  assert.ok(o.sw <= o.W + 1, `${tag}: 橫向溢出 ${o.sw}>${o.W}`);
  assert.deepEqual(o.bad, [], `${tag}: 元素超出畫面`);
};
const shot = (page, f) => page.screenshot({ path: path.join(OUT_DIR, f) });
const holdYaw = (page) => page.evaluate(() => { const v = petDetail.view; if (v) { v.spin = 0; v.yaw = -0.5; v.vel = 0; } });

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const { page, errors } = g;
  try {
    await page.evaluate(() => {
      window.__lt = [];
      new PerformanceObserver((l) => l.getEntries().forEach((e) => __lt.push(Math.round(e.duration)))).observe({ type: 'longtask' });
    });
    await setup(page);
    // ---- ① ② 進入＋自動播放（流明 Lv3） ----
    await page.evaluate(() => { __lt.length = 0; });
    const wP = watch(page, T(6000), { kind: 'enter', id: 'LUME', how: 'name' });
    let s = await state(page);
    assert.equal(s.detail, true, `${name}: 詳情頁要顯示`);
    assert.equal(s.playing, true, `${name}: 進入要自動播放`);
    assert.equal(s.views, 1, `${name}: 只剩 1 個 petArt view`);
    assert.equal(s.detailCanv, 1, `${name}: 詳情頁 1 個 canvas`);
    assert.equal(s.dexCanv, 0, `${name}: 收藏卡片 3D 要先釋放`);
    let w = await wP;
    assert.equal(w.playing, false, `${name}: 動畫要結束（${w.ms}ms）`);
    assert.deepEqual(w.seq, [1, 2, 3], `${name}: 形態序列`);
    assert.ok(w.titles.some((t) => t.startsWith('Lv1・微光')) && w.titles.some((t) => t.startsWith('Lv2・流明環')) && w.titles.at(-1).startsWith('Lv3・曙光'), `${name}: 標題 ${w.titles}`);
    assert.equal(w.lateHidden, true, `${name}: 動畫中能力／數值要藏起來`);
    assert.equal(w.sel, 3, `${name}: 播完選目前等級`);
    assert.ok(w.p0 > 0 && w.p1 === w.p0, `${name}: programs ${w.p0}→${w.p1}（換形當下不可編 shader）`);
    assert.ok(w.ms > 1500 && w.ms < T(4000), `${name}: 動畫長度 ${w.ms}ms`);
    const autoplayMs = w.ms;
    await page.waitForFunction(() => document.querySelectorAll('.pd-node img').length === 3, null, { timeout: T(5000) });
    const lt = await page.evaluate(() => __lt.slice());
    // 無頭＋軟體繪圖偶爾會在換形那一幀卡一次（shader 已預熱，但軟體光柵化仍可能到 ~800ms）。
    // 允許最多一次超過門檻的卡頓；出現兩次以上或超過 1.2s 才算真的 jank。
    const heavy = lt.filter((d) => d >= T(400));
    assert.ok(heavy.length <= 1 && heavy.every((d) => d < T(1200)), `${name}: long task ${lt}`);
    s = await state(page);
    assert.deepEqual(s.pressed, [false, false, true], `${name}: 節點 Lv3 選中`);
    const txt = await page.evaluate(() => ({ rules: document.querySelector('#pdRules').textContent, lore: document.querySelector('#pdLore').textContent,
      stats: [...document.querySelectorAll('#pdStats tbody tr')].map((r) => [...r.children].map((c) => c.textContent)), bond: document.querySelector('#pdBond').textContent,
      rows: [1, 2, 3].map((l) => BA.petStatRows('LUME', l)), info: BA.petStageInfo('LUME', 3),
      chip: document.querySelector('#pdChip').textContent, equip: document.querySelector('#pdEquip').textContent }));
    assert.equal(txt.rules, txt.info.rules, `${name}: 能力文字＝資料`);
    assert.equal(txt.lore, `「${txt.info.lore}」`, `${name}: 風味文`);
    txt.rows[0].forEach((r, i) => {
      assert.equal(txt.stats[i][0], r.label, `${name}: 數值列名`);
      [0, 1, 2].forEach((l) => assert.equal(txt.stats[i][l + 1], `${txt.rows[l][i].value}${txt.rows[l][i].unit ? ' ' + txt.rows[l][i].unit : ''}`, `${name}: 數值 ${r.label} Lv${l + 1}`));
    });
    assert.match(txt.bond, /9 · 已滿級/, `${name}: 羈絆`);
    assert.equal(txt.chip, '裝備中 ✓'); assert.equal(txt.equip, '卸下');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.pd-late')).opacity === '1', null, { timeout: T(2000) });
    if (viewport === MOBILE) await noOverflow(page, `${name}/LUME`);
    // 版面：桌機兩欄（舞台左、文字右），手機單欄（舞台 → 進化鏈 → 文字）
    const lay = await page.evaluate(() => {
      const r = (q) => document.querySelector(q).getBoundingClientRect();
      return { stage: r('#pdStage'), info: r('.pd-info'), chain: r('#pdChain') };
    });
    if (viewport === DESKTOP) assert.ok(lay.info.left >= lay.stage.right - 1, `${name}: 桌機兩欄`);
    else assert.ok(lay.chain.top >= lay.stage.bottom - 1 && lay.info.top >= lay.chain.bottom - 1, `${name}: 手機順序 舞台→鏈→文字`);
    // 三主題截圖（換主題＝重繪、不重播）
    for (const th of THEMES) {
      await page.evaluate((t) => setTheme(t), th);
      s = await state(page);
      assert.equal(s.playing, false, `${name}/${th}: 換主題不可重播`);
      assert.equal(s.form, 3, `${name}/${th}: 換主題保留選中階`);
      assert.equal(s.views, 1, `${name}/${th}: 換主題後仍 1 個 view`);
      await page.waitForFunction(() => document.querySelectorAll('.pd-node img').length === 3, null, { timeout: T(5000) });
      await holdYaw(page); await page.waitForTimeout(300);
      await shot(page, `w14d-${th}-${name}.png`);
    }
    await page.evaluate(() => setTheme('dystopia'));
    // ---- ③ 切階段不重播 ----
    await page.click('.pd-node[data-form="1"]');
    s = await state(page);
    assert.equal(s.playing, false); assert.equal(s.form, 1, `${name}: 點 Lv1 節點`); assert.match(s.title, /^Lv1・微光/);
    // ←／→
    await page.focus('.pd-node[data-form="1"]'); await page.keyboard.press('ArrowRight');
    s = await state(page); assert.equal(s.form, 2, `${name}: → 切到 Lv2`); assert.equal(s.playing, false);
    await page.keyboard.press('ArrowLeft'); s = await state(page); assert.equal(s.form, 1, `${name}: ← 回 Lv1`);
    // 拖曳旋轉
    await page.waitForTimeout(100);
    const box = await page.locator('#pdStage canvas').boundingBox();
    const y0 = await page.evaluate(() => petDetail.view.yaw);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2, { steps: 5 }); await page.mouse.up();
    const y1 = await page.evaluate(() => petDetail.view.yaw);
    assert.ok(Math.abs(y1 - y0) > 0.2, `${name}: 拖曳要轉 yaw ${y0}→${y1}`);
    // 回收藏→再進：重播；點舞台跳過
    await back(page);
    s = await state(page);
    assert.equal(s.dex, true); assert.equal(s.detailCanv, 0, `${name}: 離開釋放舞台`);
    await page.waitForFunction(() => document.querySelectorAll('#petDexGrid canvas').length >= 1, null, { timeout: T(5000) });
    await enter(page, 'LUME', 'art');
    s = await state(page); assert.equal(s.playing, true, `${name}: 再進來要重播`);
    await page.waitForTimeout(300);
    const b2 = await page.locator('#pdStage canvas').boundingBox();
    await page.mouse.click(b2.x + b2.width / 2, b2.y + b2.height / 2);
    s = await state(page);
    assert.equal(s.playing, false, `${name}: 點舞台跳過`); assert.equal(s.form, 3); assert.match(s.title, /^Lv3・曙光/);
    // Esc 跳過（留在詳情頁）
    await back(page); await enter(page, 'LUME');
    await page.waitForTimeout(200);
    await page.keyboard.press('Escape');
    s = await state(page);
    assert.equal(s.playing, false, `${name}: Esc 跳過`); assert.equal(s.form, 3); assert.equal(s.detail, true, `${name}: Esc 只跳過不離開`);
    // 動畫中按裝備有效（不必等動畫）
    await back(page); await enter(page, 'LUME');
    await page.waitForTimeout(200);
    await page.click('#pdEquip');
    let eq = await page.evaluate(() => ({ pet: profile.pet, saved: JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => localStorage.getItem(k).includes('"petBond"')))).pet, txt: document.querySelector('#pdEquip').textContent, chip: document.querySelector('#pdChip').textContent }));
    assert.equal(eq.pet, null, `${name}: 動畫中卸下`); assert.equal(eq.saved, null); assert.equal(eq.txt, '裝備'); assert.equal(eq.chip, '已擁有');
    await page.click('#pdEquip');
    eq = await page.evaluate(() => profile.pet); assert.equal(eq, 'LUME', `${name}: 再裝備`);
    // 動畫中焦點在裝備鈕按 Enter：跳過＋卸下（不吃掉按鈕）
    await back(page); await enter(page, 'LUME');
    await page.waitForTimeout(200);
    await page.focus('#pdEquip'); await page.keyboard.press('Enter');
    s = await state(page); eq = await page.evaluate(() => profile.pet);
    assert.equal(s.playing, false, `${name}: Enter 跳過`); assert.equal(eq, null, `${name}: Enter 仍觸發裝備鈕`);
    await page.click('#pdEquip');
    // 動畫中點節點＝跳過＋切階
    await back(page); await enter(page, 'LUME');
    await page.waitForTimeout(200);
    await page.click('.pd-node[data-form="2"]');
    s = await state(page);
    assert.equal(s.playing, false); assert.equal(s.form, 2, `${name}: 動畫中點節點`); assert.deepEqual(s.pressed, [false, true, false]);
    // ④ 重播按鈕
    const wReplay = watch(page, T(6000), { kind: 'click', sel: '#pdReplay' });
    s = await state(page); assert.equal(s.playing, true, `${name}: 重播`);
    w = await wReplay;
    assert.deepEqual(w.seq, [1, 2, 3], `${name}: 重播序列`); assert.equal(w.playing, false); assert.equal(w.sel, 3);
    assert.ok(w.p1 === w.p0, `${name}: 重播 programs ${w.p0}→${w.p1}`);
    // ⑥ 宵 Lv2：自動播 1→2；Lv3 未達成＝剪影＋條件
    await back(page);
    w = await watch(page, T(6000), { kind: 'enter', id: 'NOCT' });
    assert.deepEqual(w.seq, [1, 2], `${name}: 宵 Lv2 序列`);
    await page.click('.pd-node[data-form="3"]');
    const lk = await page.evaluate(() => ({ sil: document.querySelector('#pdStage').classList.contains('is-silhouette'), lock: document.querySelector('.pd-lock') && document.querySelector('.pd-lock').textContent,
      lore: document.querySelector('#pdLore').textContent, rules: document.querySelector('#pdRules').textContent, title: document.querySelector('#pdForm').textContent,
      col3: [...document.querySelectorAll('#pdStats tbody tr')].map((r) => r.children[3].textContent), locked: document.querySelector('.pd-node[data-form="3"]').classList.contains('is-locked'),
      bond: document.querySelector('#pdBond').textContent }));
    assert.equal(lk.sil, true, `${name}: 未達成剪影`); assert.equal(lk.lock, '羈絆 8 解鎖（目前 4）');
    assert.equal(lk.lore, '？？？'); assert.equal(lk.rules, '？？？'); assert.match(lk.title, /^Lv3・蝕月未解鎖/);
    assert.ok(lk.col3.every((c) => c === '？'), `${name}: 未達成數值「？」`); assert.equal(lk.locked, true);
    assert.match(lk.bond, /4 \/ 8 · 再 4 場升 Lv3/);
    await holdYaw(page); await page.waitForTimeout(300);
    await shot(page, `w14d-locked-${name}.png`);
    // 未擁有（宵、勝場 3）
    await back(page);
    await page.evaluate(() => { profile.pets = { LUME: true }; profile.wins = 3; save(); renderPetDex(); });
    await enter(page, 'NOCT');
    s = await state(page);
    assert.equal(s.playing, false, `${name}: 未擁有不播`); assert.equal(s.form, 1);
    const un = await page.evaluate(() => ({ name: document.querySelector('#pdName').textContent, lock: document.querySelector('.pd-lock') && document.querySelector('.pd-lock').textContent,
      q: [...document.querySelectorAll('.pd-node')].map((n) => !!n.querySelector('.pd-q')), replay: document.querySelector('#pdReplay').hidden, equip: document.querySelector('#pdEquip').disabled,
      chip: document.querySelector('#pdChip').textContent, sil: document.querySelector('#pdStage').classList.contains('is-silhouette') }));
    assert.equal(un.name, '？？？'); assert.equal(un.lock, '對 NOVA 勝利 6 場（目前 3）'); assert.deepEqual(un.q, [false, true, true]);
    assert.equal(un.replay, true, `${name}: 未擁有沒有重播`); assert.equal(un.equip, true, `${name}: 未擁有不能裝備`); assert.equal(un.chip, '尚未擁有'); assert.equal(un.sil, true);
    await page.focus('.pd-node[data-form="1"]'); await page.keyboard.press('ArrowRight');
    s = await state(page); assert.equal(s.form, 1, `${name}: 未擁有只有 Lv1`);
    await page.click('.pd-node[data-form="3"]'); s = await state(page); assert.equal(s.form, 1);
    if (viewport === MOBILE) await noOverflow(page, `${name}/unowned`);
    await holdYaw(page); await page.waitForTimeout(300);
    await shot(page, `w14d-unowned-${name}.png`);
    await back(page);
    s = await state(page); assert.equal(s.dex, true);
    // 設定裡的「減少動態」也要生效（profile.reducedMotion）
    await page.evaluate(() => { profile.pets = { LUME: true, NOCT: true }; profile.wins = 6; profile.reducedMotion = true; save(); renderPetDex(); });
    await enter(page, 'LUME');
    s = await state(page); assert.equal(s.playing, false, `${name}: profile.reducedMotion 不播`); assert.equal(s.form, 3);
    await back(page);
    await page.evaluate(() => { profile.reducedMotion = false; save(); });
    assert.deepEqual(errors, [], `${name}: console 錯誤`);
    console.log(`PASS pet-detail (${name}): 進入自動播 1→2→3（${autoplayMs}ms）、1 view/1 canvas、programs ${w.p0} 不變、long task ${lt.length ? Math.max(...lt) + 'ms' : '無'}、換階／換主題不重播、再進重播、點舞台／Esc 跳過、動畫中裝備、重播、拖曳、←→、剪影＋條件、未擁有、三主題截圖`);
  } finally { await g.close(); }
}

async function runReduced(name, viewport) {
  const g = await launchGame(viewport, { contextOptions: { reducedMotion: 'reduce' } });
  const { page, errors } = g;
  try {
    await setup(page);
    await enter(page, 'LUME');
    let s = await state(page);
    assert.equal(s.playing, false, `${name}/reduced: 不自動播`); assert.equal(s.form, 3, `${name}/reduced: 直接最終形態`); assert.match(s.title, /^Lv3・曙光/);
    assert.equal(s.views, 1);
    const r = await page.evaluate(() => new Promise((res) => {
      const v = petDetail.view, a = v.group.rotation.y, late = getComputedStyle(document.querySelector('.pd-late')).opacity;
      setTimeout(() => res({ a, b: v.group.rotation.y, spin: v.spin, late }), 600);
    }));
    assert.equal(r.spin, 0, `${name}/reduced: 不自轉`); assert.ok(Math.abs(r.b - r.a) < 1e-6, `${name}/reduced: 靜止 ${r.a}→${r.b}`);
    assert.equal(r.late, '1', `${name}/reduced: 能力直接顯示`);
    await page.click('#pdReplay');
    const rp = await page.evaluate(() => ({ playing: petDetail.playing, form: petDetail.view.form, rm: document.querySelector('#pdStage').classList.contains('pd-rm') }));
    assert.equal(rp.playing, false, `${name}/reduced: 重播不播動畫`); assert.equal(rp.form, 3); assert.equal(rp.rm, true, `${name}/reduced: 重播＝色閃`);
    await page.click('.pd-node[data-form="1"]');
    s = await state(page); assert.equal(s.form, 1, `${name}/reduced: 切階直接換`);
    await page.click('.pd-node[data-form="3"]');
    if (viewport === MOBILE) await noOverflow(page, `${name}/reduced`);
    await page.waitForTimeout(400);
    await shot(page, `w14d-reduced-${name}.png`);
    assert.deepEqual(errors, [], `${name}/reduced: console 錯誤`);
    console.log(`PASS pet-detail reduced (${name}): 直接 Lv3、不自轉、重播＝色閃、切階直接換`);
  } finally { await g.close(); }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
await runReduced('desktop', DESKTOP);
await runReduced('mobile', MOBILE);
