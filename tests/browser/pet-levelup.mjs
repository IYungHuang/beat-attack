// W13b：升級演出（docs/construction/w13-guidance.md §4）。桌機＋手機＋減少動態。
// ① 預設存檔（流明 bond 2）勝利 → 3：結算頁升級卡出現、3D 已掛、Lv 最終為 2、perk 正確、#rCta 300ms 內可點、版面不溢出、動畫 ≤ 1.6s
// ② petSeen 記下升級前等級、不進 checksum（不會被判篡改）
// ③ 構築頁只有「新」徽章；第一次開收藏頁播 600ms 短版＋「新」，再開一次不播、徽章消失
// ④ 離開結算頁 petArt._views 為空（WebGL 釋放）；一般 +1 是一行字＋進度條
// ⑤ 減少動態：沒有 intro、沒有翻牌／光環，只有一次色閃；直接顯示新形態（不變身）
// ⑥ W14a 變身：舊形態→白光包覆＋脈衝→新形態轉一圈定格（≤1.6s），「Lv2・流明環」
// 截圖：OUT_DIR/w13-levelup-{theme}-{desktop|mobile}.png（BA_SHOTS=0 關閉）
// 用法：node tests/browser/pet-levelup.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { launchGame, DESKTOP, MOBILE, OUT_DIR, T } from './helpers.mjs';

const THEMES = ['dystopia', 'neon', 'white'];
const SHOTS = process.env.BA_SHOTS !== '0';

// 預設存檔＋流明 bond 2，打一場（practice）直接結算勝利
async function winOnce(page, { theme = 'dystopia', bond = 2, fresh = true } = {}) {
  return page.evaluate(({ theme, bond, fresh }) => {
    if (fresh) {
      localStorage.clear();
      profile = freshProfile();
      profile.starter = true; profile.tut1 = true; profile.tut2 = true;
      profile.owned = { FORESIGHT: 1 }; profile.loadout = ['FORESIGHT'];
      profile.wins = 3; profile.pets = { LUME: true, NOCT: false }; profile.pet = 'LUME';
    }
    profile.petBond = { LUME: bond };
    setTheme(theme); save();
    startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, pet: 'LUME', castChance: 0.0001, skill: 0.0001 });
    ME().score = 5000; match.sides[1].score = 0;
    window.__lvT0 = performance.now();
    finish();
    // W14a：變身取樣（每幀記形態／縮放／白光），2 秒
    window.__morphS = [];
    const v = BA.petArt._views().find((x) => x.el.closest('#rPet'));
    if (v) (function tick() { const t = performance.now() - window.__lvT0; window.__morphS.push({ t, f: v.form, ud: v.group.userData.form, s: v.group.scale.x / v.fit, fl: v.flash && v.flash.visible ? v.flash.material.opacity : 0, ry: v.group.rotation.y }); if (t < 2000) requestAnimationFrame(tick); })();
    return true;
  }, { theme, bond, fresh });
}

const READ = () => {
  const box = document.querySelector('#rPet');
  const anims = box.getAnimations({ subtree: true }).map((a) => {
    const t = a.effect.getTiming();
    return { name: a.animationName, end: (t.delay || 0) + (Number(t.duration) || 0) };
  });
  const v = BA.petArt._views().filter((v) => v.el.closest('#rPet'));
  return {
    hidden: box.hidden, plv: box.classList.contains('plv'), rm: box.classList.contains('plv-rm'), pet: box.dataset.pet,
    text: box.textContent, from: box.querySelector('.plv-from')?.textContent, to: box.querySelector('.plv-new')?.textContent,
    perk: box.querySelector('.plv-perk')?.textContent, form: box.querySelector('.plv-form')?.textContent, vform: v[0] ? v[0].form : null, morph: v[0] ? !!v[0].morph : null, hasFlash: v[0] ? !!v[0].flash : null, canvas: !!box.querySelector('.plv-art canvas'), svg: !!box.querySelector('.plv-art svg'),
    views: v.length, intro: v[0] ? v[0].intro : null, introMs: v[0] ? v[0].introMs : null, size: v[0] ? v[0].size : null,
    anims, bar: box.querySelector('.plv-bar i')?.style.width || null,
    seen: profile.petSeen, savedSeen: JSON.parse(localStorage.getItem(SAVE_KEY)).petSeen, tampered: isSaveTampered(profile),
  };
};

async function ctaWithin(page, ms) {
  // #rCta 的第一顆按鈕：結算後 ms 內（頁內計時，不含 Playwright 的穩定等待）可見、沒有被升級卡蓋住、沒有 disabled／pointer-events:none。
  // （headless 下 Playwright trial click 光是捲動＋等穩定就要 ~1.7s，沒有升級卡時一樣，所以不用它量 300ms）
  return page.evaluate((ms) => new Promise((res) => {
    const check = () => {
      const b = document.querySelector('#rCta button');
      if (!b) return null;
      b.scrollIntoView({ block: 'center' });
      const r = b.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const cs = getComputedStyle(b);
      const ok = (top === b || b.contains(top)) && !b.disabled && cs.pointerEvents !== 'none' && cs.visibility === 'visible' && r.width > 0;
      return { ok, dt: performance.now() - window.__lvT0, covered: !(top === b || b.contains(top)) };
    };
    const t = () => { const c = check(); if (c && c.ok) return res(c); if (performance.now() - window.__lvT0 > ms) return res(c || { ok: false, covered: true, dt: -1 }); requestAnimationFrame(t); };
    t();
  }), ms);
}

async function layout(page) {
  return page.evaluate(() => {
    const r = document.querySelector('#rPet').getBoundingClientRect();
    const sw = document.documentElement.scrollWidth;
    // 卡片內部：文字不可超出卡片
    const kids = [...document.querySelectorAll('#rPet .plv-art, #rPet .plv-body, #rPet .plv-title, #rPet .plv-lv, #rPet .plv-form, #rPet .plv-perk')].map((e) => e.getBoundingClientRect());
    const inside = kids.every((k) => k.left >= r.left - 0.5 && k.right <= r.right + 0.5);
    return { left: r.left, right: r.right, w: innerWidth, sw, inside };
  });
}

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const { page, errors } = g;
  try {
    // ---- ① 升級卡 ----
    await winOnce(page);
    const cta = await ctaWithin(page, T(300));
    assert.equal(cta.ok, true, `${name}: #rCta 300ms 內不可點 ${JSON.stringify(cta)}`);
    const a = await page.evaluate(READ);
    assert.equal(a.hidden, false); assert.equal(a.plv, true, `${name}: 要是升級卡`); assert.equal(a.pet, 'LUME');
    assert.match(a.text, /流明 的羈絆提升到 Lv2！/); assert.match(a.text, /解除時回復 4 能量/);
    assert.equal(a.from, '1'); assert.equal(a.to, '2', `${name}: Lv 數字最終為 2`); assert.equal(a.perk, '解除時回復 4 能量');
    assert.equal(a.canvas, true, `${name}: 3D 要掛上`); assert.equal(a.views, 1);
    assert.equal(a.intro, true); assert.equal(a.introMs, 400); assert.equal(a.size, 150);
    const end = Math.max(a.introMs, ...a.anims.map((x) => x.end));
    assert.ok(end <= 1600, `${name}: 升級演出 ${end}ms > 1.6s`);
    assert.ok(a.anims.some((x) => x.name === 'plvRing') && a.anims.some((x) => x.name === 'plvIn') && a.anims.some((x) => x.name === 'plvFade'), `${name}: 光環／翻牌／淡入 ${JSON.stringify(a.anims)}`);
    // ② 存檔
    assert.deepEqual(a.seen, { LUME: 1 }); assert.deepEqual(a.savedSeen, { LUME: 1 });
    assert.equal(a.tampered, false, `${name}: petSeen 不可讓存檔被判篡改`);
    const ck = await page.evaluate(() => { const c = computeChecksum(profile); profile.petSeen.LUME = 3; const d = computeChecksum(profile); profile.petSeen.LUME = 1; return c === d; });
    assert.equal(ck, true, `${name}: petSeen 不列入 checksum`);
    assert.equal(a.form, 'Lv2・流明環', `${name}: 形態名文字`);
    assert.ok(a.anims.some((x) => x.name === 'plvFade' && x.end >= 1000), `${name}: perk 延到 1.0s 之後`);
    await page.waitForTimeout(T(1300));
    // W14a：變身——前段是舊形態（Lv1）、中段白光＋脈衝、1.6s 內換成 Lv2 定格
    const ms = await page.evaluate(() => window.__morphS);
    const early = ms.filter((x) => x.t < 500), late = ms.filter((x) => x.t > 1600);
    if (early.length) assert.ok(early.every((x) => x.f === 1), `${name}: 換形前要是舊形態 ${JSON.stringify(early.slice(0, 3))}`);
    const sw = ms.find((x) => x.f === 2);
    assert.ok(sw && sw.t <= 1600, `${name}: 1.6s 內要換成新形態 ${sw && sw.t}`);
    assert.ok(late.length && late.every((x) => x.f === 2 && x.ud === 2 && Math.abs(x.s - 1) < 0.02 && x.fl === 0), `${name}: 1.6s 後定格在 Lv2 ${JSON.stringify(late.slice(0, 2))}`);
    // 白光只維持約 300ms；無頭＋軟體繪圖在換形當下可能卡一個 ~1s 的 long task（編譯 shader），
    // 整個白光窗口都沒有畫面。這時退回檢查變身設定（有白光物件＋真的變身），不要假失敗。
    const flashSeen = ms.some((x) => x.fl > 0.3);
    const gapCovered = ms.some((x, i) => i > 0 && x.t - ms[i - 1].t > 500 && ms[i - 1].t < 700 && x.t > 400);
    assert.ok(flashSeen || (gapCovered && a.morph && a.hasFlash), `${name}: 要有白光包覆（${flashSeen ? 'sampled' : 'long task 蓋掉取樣，改驗 morph 設定'}）`);
    const after = await page.evaluate(READ);
    assert.equal(after.vform, 2); assert.equal(after.morph, true); assert.equal(after.hasFlash, true);
    const lay = await layout(page);
    assert.ok(lay.left >= -0.5 && lay.right <= lay.w + 0.5 && lay.sw <= lay.w + 1, `${name}: 升級卡溢出 ${JSON.stringify(lay)}`);
    assert.ok(lay.inside, `${name}: 卡片內文字溢出`);
    // 截圖（三主題；動畫結束後的定格）
    for (const th of THEMES) {
      if (th !== 'dystopia') { await page.evaluate(() => show('#menu')); await winOnce(page, { theme: th }); await page.waitForTimeout(T(1300)); }
      const l2 = await layout(page);
      assert.ok(l2.right <= l2.w + 0.5 && l2.sw <= l2.w + 1 && l2.inside, `${name}/${th}: 溢出`);
      if (SHOTS) {
        await page.evaluate(() => document.querySelector('#rPet').scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: path.join(OUT_DIR, `w13-levelup-${th}-${name}.png`) });
      }
    }
    // ④ 離開結算頁就釋放
    await page.evaluate(() => show('#menu'));
    assert.equal(await page.evaluate(() => BA.petArt._views().filter((v) => v.el.closest('#rPet')).length), 0, `${name}: 離開結算頁 WebGL 要釋放`);
    // 天賦樹→回結算：重新掛上（不播 intro）
    await winOnce(page, { theme: 'dystopia' });
    await page.evaluate(() => { show('#talents'); });
    assert.equal(await page.evaluate(() => BA.petArt._views().filter((v) => v.el.closest('#rPet')).length), 0);
    await page.evaluate(() => show('#results'));
    await page.waitForFunction(() => BA.petArt._views().filter((v) => v.el.closest('#rPet')).length === 1, null, { timeout: T(2000) });
    assert.equal(await page.evaluate(() => BA.petArt._views().filter((v) => v.el.closest('#rPet'))[0].intro), false);
    await page.evaluate(() => show('#menu'));

    // ③ 構築頁徽章／收藏頁短版（winOnce 最後一次：bond 2→3、petSeen 1）
    const b1 = await page.evaluate(() => { renderBuild(); show('#build'); const n = document.querySelector('#petNew'); return { badge: !!n && !n.hidden && n.textContent, anim: n ? n.getAnimations().length : -1 }; });
    assert.equal(b1.badge, '新', `${name}: 構築頁要有「新」`); assert.equal(b1.anim, 0, '構築頁不播動畫');
    await page.click('#petDexBtn');
    const d1 = await page.evaluate(() => {
      const c = document.querySelector('#petDexGrid .pet-dex-card[data-pet="LUME"]');
      const an = [...c.querySelectorAll('.pet-dex-lv'), c.querySelector('.pet-dex-art')].flatMap((e) => e.getAnimations({ subtree: false }).concat(e.getAnimations({ pseudoElement: '::before' }) || []));
      const all = document.getAnimations().filter((x) => x.effect && x.effect.target && c.contains(x.effect.target)).map((x) => [x.animationName, x.effect.getTiming().duration]);
      return { replay: c.classList.contains('replay'), badge: c.querySelector('.pet-new')?.textContent, all, seen: { ...profile.petSeen } };
    });
    assert.equal(d1.replay, true, `${name}: 第一次開收藏要補播`); assert.equal(d1.badge, '新');
    assert.ok(d1.all.some(([n, d]) => n === 'dexLvPop' && d === 600), `${name}: 600ms 短版 ${JSON.stringify(d1.all)}`);
    assert.deepEqual(d1.seen, { LUME: 2 }, '看過就記成目前等級');
    if (SHOTS) await page.screenshot({ path: path.join(OUT_DIR, `w13-levelup-dex-${name}.png`) });
    // 收藏頁內裝備／卸下重繪：保留徽章但不再播
    await page.click('#petDexGrid .pet-dex-card[data-pet="LUME"] .cta button');
    const d1b = await page.evaluate(() => { const c = document.querySelector('#petDexGrid .pet-dex-card[data-pet="LUME"]'); return { replay: c.classList.contains('replay'), badge: !!c.querySelector('.pet-new') }; });
    assert.deepEqual(d1b, { replay: false, badge: true });
    const d2 = await page.evaluate(() => {
      show('#build'); const n = document.querySelector('#petNew');
      document.querySelector('#petDexBtn').click();
      const c = document.querySelector('#petDexGrid .pet-dex-card[data-pet="LUME"]');
      return { build: !!n && !n.hidden, replay: c.classList.contains('replay'), badge: !!c.querySelector('.pet-new') };
    });
    assert.deepEqual(d2, { build: false, replay: false, badge: false }, `${name}: 第二次開收藏不播、沒有「新」`);
    await page.evaluate(() => show('#menu'));

    // ④ 一般 +1：一行字＋進度條（bond 3 → 4，Lv2 · 4/8）
    await winOnce(page, { bond: 3 });
    const n = await page.evaluate(READ);
    assert.equal(n.plv, false); assert.match(n.text, /流明 羈絆 \+1（Lv2 · 4\/8）/); assert.equal(n.bar, '50%');
    assert.equal(n.views, 0, '一般 +1 不掛 3D');
    await page.evaluate(() => show('#menu'));
    assert.deepEqual(errors, [], `${name}: errors:\n${errors.join('\n')}`);
    console.log(`PASS pet-levelup (${name}): 升級卡 ≤${end}ms、變身 Lv1→Lv2 @${sw.t | 0}ms＋白光、#rCta ${Math.round(cta.dt)}ms 可點、新徽章／短版一次、views 釋放、+1 進度條`);
  } finally {
    await g.close();
  }
}

async function runReduced(name, viewport) {
  const g = await launchGame(viewport, { contextOptions: { reducedMotion: 'reduce' } });
  const { page, errors } = g;
  try {
    await winOnce(page);
    const cta = await ctaWithin(page, T(300));
    assert.equal(cta.ok, true);
    const a = await page.evaluate(READ);
    assert.equal(a.plv, true); assert.equal(a.rm, true, `${name}: 減少動態 class`);
    assert.equal(a.to, '2'); assert.equal(a.perk, '解除時回復 4 能量');
    if (a.views) {
      assert.equal(a.intro, false, `${name}: 減少動態不播 intro`);
      assert.equal(a.vform, 2, `${name}: 減少動態直接顯示新形態`);
      assert.equal(a.morph, false, `${name}: 減少動態不變身`); assert.equal(a.hasFlash, false);
    }
    assert.equal(a.form, 'Lv2・流明環');
    const names = a.anims.map((x) => x.name);
    assert.deepEqual(names, ['plvFlash'], `${name}: 只有一次色閃 ${JSON.stringify(a.anims)}`);
    const vis = await page.evaluate(() => ({ old: getComputedStyle(document.querySelector('#rPet .plv-old')).display, newOp: getComputedStyle(document.querySelector('#rPet .plv-new')).opacity, perkOp: getComputedStyle(document.querySelector('#rPet .plv-perk')).opacity, formOp: getComputedStyle(document.querySelector('#rPet .plv-form')).opacity }));
    assert.deepEqual(vis, { old: 'none', newOp: '1', perkOp: '1', formOp: '1' }, '直接最終狀態');
    await page.evaluate(() => { show('#menu'); renderBuild(); show('#build'); document.querySelector('#petDexBtn').click(); });
    const d = await page.evaluate(() => { const c = document.querySelector('#petDexGrid .pet-dex-card[data-pet="LUME"]'); return { badge: !!c.querySelector('.pet-new'), anims: document.getAnimations().filter((x) => x.effect && c.contains(x.effect.target)).map((x) => x.animationName) }; });
    assert.equal(d.badge, true); assert.ok(!d.anims.includes('dexLvPop') && !d.anims.includes('plvRing'), `${name}: 減少動態收藏不播 ${d.anims}`);
    await page.evaluate(() => show('#menu'));
    assert.equal(await page.evaluate(() => BA.petArt._views().filter((v) => v.el.closest('#rPet')).length), 0);
    assert.deepEqual(errors, [], `${name}: errors:\n${errors.join('\n')}`);
    console.log(`PASS pet-levelup reduced (${name}): 無 intro／翻牌／變身，直接 Lv2，只有色閃`);
  } finally {
    await g.close();
  }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
await runReduced('desktop', DESKTOP);
await runReduced('mobile', MOBILE);
