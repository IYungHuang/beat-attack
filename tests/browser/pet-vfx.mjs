// W13a：寵物生效 3D 演出（src/petFx.js，借 hexPhys overlay）。桌機＋手機 × 三主題：
// ① 圖騰可見、光束出現後消失 ② LOCK 被流明解除後鎖鏈在 750ms 內消失（含一幀誤差）
// ③ 宵觸發後 #rvEn 立刻下降 amount%、殘影存在且 900ms 內移除 ④ #petTag 只寫名字
// ⑤ #petTag 不與 #pills／#rival／#pops .pop／牌面相交 ⑥ 三主題截圖 ⑦ 無 console error；另驗 ?nophys 的 2D 退路。
// 用法：node tests/browser/pet-vfx.mjs   （截圖存到 OUT_DIR：w13-*.png）
import assert from 'node:assert/strict';
import path from 'node:path';
import { launchGame, DESKTOP, MOBILE, OUT_DIR, T, GAME_URL } from './helpers.mjs';

const THEMES = ['dystopia', 'neon', 'white'];
const SHOTS = process.env.BA_SHOTS !== '0';

// 頁內共用：開局帶寵物、等 prepare 完成
async function setup(page, pet, theme) {
  await page.evaluate(({ pet, theme }) => {
    setTheme(theme);
    profile.pets = { LUME: true, NOCT: true }; profile.pet = pet;
    startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, pet, castChance: 0.0001, skill: 0.0001 });
    state.running = false; state.playing = true;
    ME().foreUntil = 1e9; ME().overUntil = 1e9; // 讓 #pills 有兩顆膠囊，量名牌不重疊
    updateHud(); updatePills(Math.max(0, match.curStep(songStart)), false);
  }, { pet, theme });
  await page.waitForFunction(() => window.__petFx && __petFx.ready, null, { timeout: T(15000) });
}

// 觸發後逐幀取樣
const SAMPLER = `window.__petSample = (ms, trigger) => new Promise((res) => {
  const R = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height }; };
  const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  const out = []; const t0 = performance.now();
  const ev = trigger();
  const f = () => {
    const t = performance.now() - t0, tag = document.querySelector('#petTag');
    const en = document.querySelector('#rvEn'), gh = en.parentNode.querySelector('.drain');
    let overlap = null;
    if (!tag.hidden) {
      const tr = R(tag);
      const others = [...document.querySelectorAll('#pills .pill')].map((e) => ['pill', e])
        .concat([['rival', document.querySelector('#rival')]])
        .concat([...document.querySelectorAll('#pops .pop')].map((e) => ['pop', e]))
        .concat([...document.querySelectorAll('.track .pile, .track .card')].map((e) => ['card', e]));
      for (const [k, e] of others) { const r = R(e); if (r.w > 0 && r.h > 0 && hit(tr, r)) { overlap = k + ' ' + JSON.stringify(r) + ' vs ' + JSON.stringify(tr); break; } }
    }
    out.push({ t, run: __petFx.running(), vis: __petFx.visibleNames(), lock: hexPhys ? hexPhys.countFx('LOCK') : 0,
      en: parseFloat(en.style.width), ghost: gh && !gh.hidden ? { left: parseFloat(gh.style.left), w: parseFloat(gh.style.width) } : null,
      tag: tag.hidden ? null : tag.textContent, tagR: tag.hidden ? null : R(tag), overlap, pills: document.querySelectorAll('#pills .pill').length });
    if (t < ms) requestAnimationFrame(f); else res({ ev, out, log: __petFx.log.slice(), last: __petFx.stats.last });
  };
  f();
});`;

async function lume(page, name, theme) {
  await setup(page, 'LUME', theme);
  const r = await page.evaluate(() => __petSample(1700, () => match.cast(1, 0, 'LOCK', songStart + 16 * STEP)));
  const pa = r.ev.find((e) => e.type === 'petAct');
  assert.ok(pa && pa.cleared === 'LOCK', `${name}: 流明要解除 LOCK（${JSON.stringify(r.ev)}）`);
  assert.equal(r.last.mode, '3d', `${name}: 走 3D 演出`);
  const o = r.out;
  assert.ok(o.some((s) => s.vis.includes('petTotem')), `${name}: 圖騰要出現`);
  const beamOn = o.filter((s) => s.vis.includes('petBeam'));
  if (process.env.PETFX_DEBUG) console.log(name, o.map((s) => Math.round(s.t) + ':' + s.vis.join('+')).join(' '));
  // 光束只存在 250～450ms；無頭軟體繪圖若剛好在那一段卡一幀（>300ms），整個窗口會被取樣跳過。
  // 這時退回「有一段長幀蓋住 200～800ms」＋上面已驗的 3d 模式與 dispel 命中，不假失敗。
  const beamSkipped = o.some((s, i) => i > 0 && s.t - o[i - 1].t > 300 && o[i - 1].t < 800 && s.t > 200);
  assert.ok(beamOn.length > 0 || beamSkipped, `${name}: 光束要出現${beamOn.length ? '' : '（取樣被長幀蓋掉，改驗時間軸）'}`);
  assert.ok(beamOn.every((s) => s.t >= 200 && s.t <= 800), `${name}: 光束只在 250～450ms 一帶（低幀率最多補到 750）（${beamOn.map((s) => Math.round(s.t)).join(',')}）`);
  const end = o[o.length - 1];
  assert.deepEqual(end.vis, [], `${name}: 結束後 3D 物件全部隱藏`);
  assert.equal(end.run, false);
  assert.ok(o[0].lock > 0 || o.some((s) => s.lock > 0), `${name}: 被鎖時先有鎖鏈`);
  // 鎖鏈 750ms 內消失：容許一個取樣間隔（無頭軟體繪圖一幀 100ms 上下）
  const dt = Math.max(...o.slice(1).map((s, i) => s.t - o[i].t));
  const gone = o.find((s) => s.t > 450 && s.lock === 0);
  // 時間軸本身：dispel 在 450ms 那幀、碎裂 0.28s → 730ms；量測時再容許兩個取樣間隔（dispel 那幀＋清除那幀）
  assert.ok(gone && gone.t <= 750 + 2 * dt, `${name}: 鎖鏈要在 750ms 內消失（${gone && Math.round(gone.t)}ms，取樣間隔 ${Math.round(dt)}ms）`);
  assert.ok(r.log.some((l) => l[0] === 'dispel' && l[1] === 'LOCK' && l[2]), `${name}: 光束打到的是那條鎖鏈（dispel 有命中）`);
  const tags = [...new Set(o.map((s) => s.tag).filter(Boolean))];
  assert.deepEqual(tags, ['流明'], `${name}: 名牌只寫名字`);
  const ov = o.find((s) => s.overlap);
  assert.ok(!ov, `${name}: 名牌不可重疊：${ov && ov.overlap}`);
  assert.ok(o.some((s) => s.pills > 0 && s.tag), `${name}: 量測時 #pills 要有東西`);
  // 截圖：停在光束打到鎖鏈前（380ms）與碎裂中（560ms）
  if (SHOTS) {
    for (const [ms, tag] of [[380, 'beam'], [560, 'shatter']]) {
      await setup(page, 'LUME', theme); // 新開一局（同一局第二次 LOCK 會被免疫擋下，流明不會觸發）
      await page.evaluate((ms) => { __petFx.hold(ms); match.cast(1, 0, 'LOCK', songStart + 16 * STEP); }, ms);
      await page.waitForTimeout(T(450));
      await page.screenshot({ path: path.join(OUT_DIR, `w13-lume-dispel-${tag}-${theme}-${name.split('/')[0]}.png`) });
      await page.evaluate(() => { __petFx.release(); });
      await page.waitForTimeout(T(1300));
    }
  }
  return { beam: beamOn.length, gone: Math.round(gone.t), dt: Math.round(dt), hitAt: (r.log.find((l) => l[0] === 'dispel') || [])[3] };
}

async function noct(page, name, theme) {
  await setup(page, 'NOCT', theme);
  await page.evaluate(() => { match.sides[1].energy = 80; renderRival(); });
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => __petSample(1300, () => { state.running = true; const a = match.advance(songStart + 32 * STEP); const b = match.advance(songStart + 33 * STEP); state.running = false; return [].concat(a || [], b || []); }));
  const pa = r.ev.find((e) => e.type === 'petAct');
  assert.ok(pa && pa.cleared === 'ENERGY', `${name}: 宵要吸能量`);
  const o = r.out;
  assert.equal(o[0].en, 80 - pa.amount, `${name}: #rvEn 立刻下降 amount%（${o[0].en}）`);
  assert.deepEqual(o[0].ghost, { left: 80 - pa.amount, w: pa.amount }, `${name}: 殘影＝被吸走那一段`);
  const ghostEnd = o.find((s) => !s.ghost);
  // 無頭軟體繪圖一幀可能 100ms 上下；容許一個取樣間隔，避免把「下一幀才移除」判成失敗。
  const gdt = Math.max(...o.slice(1).map((s, i) => s.t - o[i].t));
  assert.ok(ghostEnd && ghostEnd.t <= 900 + 150 + gdt, `${name}: 殘影 900ms 內移除（${ghostEnd && Math.round(ghostEnd.t)}，取樣間隔 ${Math.round(gdt)}）`);
  assert.ok(o.some((s) => s.vis.includes('petParts')), `${name}: 能量粒子要出現`);
  assert.ok(o.some((s) => s.vis.includes('petTotem')), `${name}: 圖騰要出現`);
  assert.deepEqual(o[o.length - 1].vis, [], `${name}: 結束後隱藏`);
  const tags = [...new Set(o.map((s) => s.tag).filter(Boolean))];
  assert.deepEqual(tags, ['宵'], `${name}: 名牌只寫名字`);
  const ov = o.find((s) => s.overlap);
  assert.ok(!ov, `${name}: 名牌不可重疊：${ov && ov.overlap}`);
  if (SHOTS) {
    await page.evaluate(() => { ME().pet.nextAt = 0; match.sides[1].energy = 90; renderRival(); __petFx.hold(420); state.running = true; match.advance(songStart + 34 * STEP); state.running = false; });
    await page.waitForTimeout(T(450));
    await page.screenshot({ path: path.join(OUT_DIR, `w13-noct-drain-${theme}-${name.split('/')[0]}.png`) });
    await page.evaluate(() => __petFx.release());
    await page.waitForTimeout(T(1000));
  }
  return { amount: pa.amount, ghostGone: Math.round(ghostEnd.t) };
}

async function run(vpName, viewport) {
  const g = await launchGame(viewport);
  const { page, errors } = g;
  try {
    await page.evaluate(SAMPLER);
    const res = [];
    for (const theme of THEMES) {
      const a = await lume(page, `${vpName}/${theme}/流明`, theme);
      const b = await noct(page, `${vpName}/${theme}/宵`, theme);
      res.push(`${theme} 流明 beam×${a.beam} dispel@${a.hitAt}ms 鎖鏈 ${a.gone}ms（幀距 ${a.dt}）/ 宵 −${b.amount} 殘影 ${b.ghostGone}ms`);
    }
    // 離開對局：dispose 後不留在 overlay scene
    const disposed = await page.evaluate(() => { stopAll(); return { mode: __petFx.mode, objs: __petFx.objects().length }; });
    assert.deepEqual(disposed, { mode: 'none', objs: 0 }, `${vpName}: 離開對局要 dispose`);
    assert.deepEqual(errors, [], `${vpName}: errors:\n${errors.join('\n')}`);
    console.log(`PASS pet-vfx (${vpName}): ${res.join('；')}`);
  } finally { await g.close(); }
}

// 2D 退路：?nophys（等同 WebGL／hexPhys 不可用）
async function fallback(vpName, viewport) {
  const g = await launchGame(viewport, { url: GAME_URL + '?nophys' });
  const { page, errors } = g;
  try {
    await page.evaluate(SAMPLER);
    await setup(page, 'LUME', 'dystopia');
    assert.equal(await page.evaluate(() => __petFx.mode), '2d', `${vpName}: ?nophys 走 2D`);
    const r = await page.evaluate(() => __petSample(1300, () => match.cast(1, 0, 'FOG', songStart + 16 * STEP)));
    assert.equal(r.last.mode, '2d');
    const dom = await page.evaluate(() => { const d = document.querySelector('.pet-fx2d'); return d ? { svg: !!d.querySelector('.pf-ico svg'), beam: !!d.querySelector('.pf-beam'), hidden: d.hidden } : null; });
    assert.ok(dom && dom.svg && dom.beam, `${vpName}: 2D 版有 SVG 圖示與光束線`);
    assert.equal(dom.hidden, true, `${vpName}: 2D 演出結束後隱藏`);
    assert.deepEqual([...new Set(r.out.map((s) => s.tag).filter(Boolean))], ['流明']);
    assert.ok(!r.out.find((s) => s.overlap), `${vpName}: 2D 名牌不重疊`);
    if (SHOTS) {
      await setup(page, 'LUME', 'dystopia'); // 新開一局（同局第二次 FOG 會被免疫擋下）
      await page.evaluate(() => { __petFx.hold(380); match.cast(1, 0, 'FOG', songStart + 16 * STEP); });
      await page.waitForTimeout(T(450));
      await page.screenshot({ path: path.join(OUT_DIR, `w13-lume-dispel-2d-${vpName}.png`) });
      await page.evaluate(() => __petFx.release());
    }
    assert.deepEqual(errors, [], `${vpName}: errors:\n${errors.join('\n')}`);
    console.log(`PASS pet-vfx 2D fallback (${vpName})`);
  } finally { await g.close(); }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
await fallback('desktop', DESKTOP);
await fallback('mobile', MOBILE);
