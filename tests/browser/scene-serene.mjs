// W18c 靜謐場景畫面（賜牌、水晶百合的場景列／牌面光暈／能量條延長／合成音效；規則在引擎 sceneAct，這裡驗畫面吃到事件）。
// 做法同 scene-dystopia.mjs：開局後凍結規則推進（state.running = false），直接擺好頂牌，再經引擎佇列送出事件。
// 建議以 BA_GPU=1 執行；預設無頭軟體繪圖一幀常 0.5～1.5 秒，只能驗證邏輯。BA_ONLY=card,lily 可只跑指定段落。
// 3D 人形／光束（Task 6）與百合粒子（Task 7）另有各自的段落，不在這裡。
import assert from 'node:assert/strict';
import path from 'node:path';
import { launchGame, GAME_URL, DESKTOP, OUT_DIR, T } from './helpers.mjs';

const shot = (page, name) => page.screenshot({ path: path.join(OUT_DIR, name) });
const urlOf = (kind) => GAME_URL + '?scene=serene' + (kind ? '&sceneKind=' + kind : '');
const frames = (page, n) => page.evaluate((n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

async function setup(page) {
  await page.waitForFunction(() => window.__sceneCarSettled === true, null, { timeout: T(20000) });
  await page.evaluate(() => {
    startSong(BA.charts.practice, { kind: 'match', loadout: [], rival: true, castChance: 0.0001, skill: 0.0001 });
    state.running = false; state.playing = true; updateHud();
    tracks.forEach((t) => { match.world.tracks[t.id].active = true; });
    applyLayout();
    match.world.law = 'SEVEN';
    window.__BAR = Math.max(4, Math.ceil(curStep() / 16) + 10);
    window.__sfx = [];
    const os = sfx; sfx = (k, ...a) => { window.__sfx.push(k); return os(k, ...a); };
    window.__ev = [];
    match.on((e) => { if (['sceneBless', 'sceneLily', 'energyCap', 'scenePreview'].includes(e.type)) window.__ev.push({ type: e.type, side: e.side, kind: e.kind, lanes: e.lanes, fizzled: e.fizzled, gain: e.gain, ext: e.ext, cap: e.cap, until: e.until, tracks: e.tracks }); });
    const hud = () => { if (!state.running && state.playing) { const st = curStep(); stageFrame(0, st); if (sceneShow) sceneBarRender(st); sereneAimFrame(st); sereneLilyFrame(st); sereneGlFrame(st); updateHud(); } requestAnimationFrame(hud); };
    requestAnimationFrame(hud);
  });
  await page.waitForTimeout(T(1500)); // 軌道 transform 有 1s 過場
  await page.evaluate(() => {
    const BAR = window.__BAR;
    const C = (num, color, sym, step) => ({ num, color, sym, trap: false, fx: null, slapped: false, joker: false, step });
    for (const sd of [0, 1]) {
      ['A', 'S', 'D', 'F'].forEach((id, i) => {
        match.place(sd, id, C(1 + i, 'CYAN', '★', BAR * 16 - 32), C(5 + i, 'RED', '●', BAR * 16 - 16));
        const t = trackOf(sd, id); if (t && sd === 0) renderDeal(t, { instant: true });
      });
    }
    renderRival();
  });
}
const drive = (page, ev) => page.evaluate((ev) => {
  match.queue().length = 0;
  match.enqueue({ t: -1, bar: window.__BAR, ...ev });
  state.running = true;
  try { match.advance(clockNow()); } finally { state.running = false; }
}, ev);
const sfxLog = (page) => page.evaluate(() => window.__sfx.slice());
const events = (page, type) => page.evaluate((type) => window.__ev.filter((e) => e.type === type), type);
const blessedIds = (page, sd = 0) => page.evaluate((sd) => stageTracks(sd).filter((t) => t.topEl && t.topEl.classList.contains('blessed')).map((t) => t.id), sd);

async function runCard({ reduced = false } = {}) {
  const tag = reduced ? 'cardReduced' : 'card';
  const g = await launchGame(DESKTOP, { url: urlOf('card'), ...(reduced ? { beforeGoto: (page) => page.emulateMedia({ reducedMotion: 'reduce' }) } : {}) });
  const { page, errors } = g;
  try {
    await setup(page);
    const lane = await page.evaluate(() => BA.sceneBlessLane(match.world.sceneFx.seed, window.__BAR, ['A', 'S', 'D', 'F']));
    await drive(page, { type: 'scenePreview', tracks: [lane], kind: 'card', route: null });
    await frames(page, 3);
    assert.equal(await page.evaluate(() => $('#sceneBar').hidden), false, `${tag}: 預告時場景列可見`);
    assert.match(await page.evaluate(() => $('#sceneKind').textContent), /賜福・牌/, `${tag}: 場景列文字`);
    assert.deepEqual(await page.evaluate(() => stageTracks(0).filter((t) => t.el.classList.contains('bless-aim')).map((t) => t.id)), [lane], `${tag}: 預告軌有柔光 class`);
    assert.equal((await sfxLog(page)).includes('blessHum'), !reduced, `${tag}: 預告環境音（減少動態不播）`);
    const fxPx = () => page.evaluate(() => { const c = $('#sereneFx'); if (!c || !c.width) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 2) n++; return n; });
    await frames(page, 4);
    if (reduced) { assert.equal(await page.evaluate(() => sereneFx), null, `${tag}: 減少動態不建光束圖層`); assert.equal(await page.evaluate(() => sereneGl), null, `${tag}: 減少動態不建 WebGL 疊層`); }
    else {
      // W18c-2：推到預告第 2.5 拍（光柱變寬中），檢查疊層可見、draw call 上限、落點＝預告軌頂牌中心
      const r = await page.evaluate(() => { const st = sereneAim.from + 10; sereneAimFrame(st); sereneGlFrame(st); const t = trackOf(0, sereneAim.ids[0]), q = t.topEl.getBoundingClientRect(), v = $('#viewport').getBoundingClientRect(); return { now: sereneAimPts(), id: sereneAim.ids[0], stats: sereneGl._stats(), pts: sereneAim.pts, cx: q.left + q.width / 2 - v.left, cy: q.top + q.height / 2 - v.top }; });
      assert.ok(r.stats.visible, `${tag}: 預告中段 WebGL 疊層可見`);
      assert.ok(r.stats.drawCalls >= 3 && r.stats.drawCalls <= 6, `${tag}: draw call ${r.stats.drawCalls}（暗場＋光柱＋光塵，≤ 6）`);
      assert.ok(Math.abs(r.pts.to.x - r.cx) <= 4 && Math.abs(r.pts.to.y - r.cy) <= 4, `${tag}: 光柱落點在頂牌中心（${JSON.stringify(r.pts.to)} vs ${r.cx},${r.cy}；現在 ${JSON.stringify(r.now)} ${r.id}）`);
      assert.ok(r.pts.from.y < r.pts.to.y, `${tag}: 光從上方來`);
      if (process.env.BA_GPU) await shot(page, 'serene-card-beam.png');
    }
    await drive(page, { type: 'sceneSweep', tracks: [], kind: 'card', route: null });
    assert.deepEqual(await blessedIds(page), [], `${tag}: 規則生效前牌還是原樣`);
    await drive(page, { type: 'sceneAct', kind: 'card' });
    await frames(page, 3);
    const e = (await events(page, 'sceneBless'))[0];
    assert.ok(e && e.lanes && e.lanes[0], `${tag}: 收到 sceneBless 且玩家側有目標`);
    assert.deepEqual(await blessedIds(page), [e.lanes[0]], `${tag}: 只有被賜福的那軌有 .blessed`);
    assert.equal(await page.evaluate((id) => !!trackOf(0, id).topEl.querySelector('.blessmark'), e.lanes[0]), true, `${tag}: 牌面有 ✦ 標記（不只靠顏色）`);
    assert.equal(await page.evaluate(() => stageTracks(0).some((t) => t.el.classList.contains('bless-aim')), `${tag}: 降臨後預告光收掉`), false);
    assert.equal(await page.evaluate(() => document.querySelectorAll('#rvTops .chip.blessed').length), 1, `${tag}: NOVA 小面板同步`);
    assert.ok((await sfxLog(page)).includes('blessChime'), `${tag}: 降臨音效`);
    assert.match(await page.evaluate(() => $('#sceneLanes').textContent), /賜福/, `${tag}: 場景列顯示結果`);
    // 拍中：額外能量 + 音效
    const d = await page.evaluate((id) => { const P = match.sides[0], before = P.energy; match.input(0, { type: 'slap', track: id }, clockNow()); return P.energy - before; }, e.lanes[0]);
    assert.ok(d >= BA_CARD_ENERGY, `${tag}: 拍中多得能量（+${d}）`);
    assert.ok((await sfxLog(page)).includes('blessTake'), `${tag}: 拍中音效`);
    if (!reduced) {
      await frames(page, 6);
      const ls = await page.evaluate(() => sereneGl._stats());
      assert.ok(ls.card && (ls.visible || !process.env.BA_GPU), `${tag}: 降臨後 WebGL 疊層在畫匯聚粒子與星芒（${JSON.stringify(ls)}；軟體繪圖一幀可能超過演出長度，只在 BA_GPU=1 檢查可見）`);
      assert.ok(await page.evaluate((id) => trackOf(0, id).topEl.classList.contains('bless-land'), e.lanes[0]), `${tag}: 降臨的牌翻面`);
      await shot(page, 'serene-card.png');
    }
    assert.deepEqual(errors, [], `${tag}: 無頁面錯誤`);
  } finally { await g.close(); }
}
const BA_CARD_ENERGY = 15;

async function runFizzle() {
  const g = await launchGame(DESKTOP, { url: urlOf('card') });
  const { page, errors } = g;
  try {
    await setup(page);
    await page.evaluate(() => { match.world.law = null; });
    await drive(page, { type: 'scenePreview', tracks: ['S'], kind: 'card', route: null });
    await drive(page, { type: 'sceneAct', kind: 'card' });
    await frames(page, 3);
    const gl = await page.evaluate(() => { if (!sereneGl) return null; const b = curStep() / 4; sereneGl.frame(b + 3); return sereneGl._stats(); });
    if (gl) assert.ok(!gl.card && !gl.visible, `fizzle: 光柱在 2 拍內收掉，不會一直亮著（${JSON.stringify(gl)}）`);
    assert.deepEqual(await blessedIds(page), [], 'fizzle: 沒有任何牌被賜福');
    assert.ok((await sfxLog(page)).includes('blessFizzle'), 'fizzle: 落空音效');
    assert.match(await page.evaluate(() => $('#sceneLanes').textContent || ''), /光散了|^$/, 'fizzle: 沒有失敗橫幅（最多一句柔和的話）');
    assert.deepEqual(errors, [], 'fizzle: 無頁面錯誤');
  } finally { await g.close(); }
}

async function runLily({ gl = true } = {}) {
  const tag = gl ? 'lily' : 'lilyFallback';
  const g = await launchGame(DESKTOP, { url: urlOf('lily') + (gl ? '' : '&noGl=1') });
  const { page, errors } = g;
  try {
    await setup(page);
    await drive(page, { type: 'scenePreview', tracks: [], kind: 'lily', route: null });
    await frames(page, 3);
    assert.match(await page.evaluate(() => $('#sceneKind').textContent), /賜福・百合/, 'lily: 場景列文字');
    // 百合演出：開演 → 長出 → 展示 → 碎裂（用改寫 start 的方式把時間軸推到指定秒數；凍結規則時 curStep 不動）
    await page.waitForFunction(() => !!(BA.propModels && BA.propModels.LILY) && !!sereneLilyTex && !!sereneCloud, null, { timeout: T(20000) });
    await drive(page, { type: 'sceneSweep', tracks: [], kind: 'lily', route: null });
    assert.equal(await page.evaluate(() => !!sereneLily), true, 'lily: 開演後百合進行中');
    assert.equal(await page.evaluate(() => sereneLily.gl), gl, `${tag}: ${gl ? '由 WebGL 疊層畫' : '退回 2D'}`);
    assert.ok((await sfxLog(page)).includes('lilyGrow'), 'lily: 長出音效');
    const fxPx = () => page.evaluate(() => { const c = $('#sereneFx'); if (!c || !c.width) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++; return n; });
    // 以拍推進：把 start 改成「現在 − 拍數 × 4 步」（凍結規則時 curStep 不動）
    const at = async (b, name) => { await page.evaluate((b) => { sereneLily.start = curStep() - b * 4; if (sereneGl && sereneLily.gl) sereneGl.cue(Object.assign({ phase: 'lily', beat0: sereneLily.start / 4 }, sereneLily.pts)); }, b); await frames(page, 3); if (name && process.env.BA_GPU) await shot(page, name); return gl ? page.evaluate(() => sereneGl._stats()) : fxPx(); };
    if (gl) {
      const s2 = await at(2, 'serene-lily-grow.png'), s6 = await at(6, 'serene-lily-show.png');
      assert.ok(s2.visible && s2.lily && s2.pts > 0, `${tag}: 長出中 WebGL 疊層在畫（${JSON.stringify(s2)}）`);
      assert.ok(s6.visible && s6.drawCalls <= 6, `${tag}: 展示中 draw call ≤ 6（${s6.drawCalls}）`);
      assert.equal((await sfxLog(page)).includes('lilyShatter'), false, `${tag}: 第 8 拍前不碎裂`);
      const s9 = await at(9, 'serene-lily-pour.png');
      assert.ok(s9.visible, `${tag}: 注入中仍可見`);
    } else {
      const start = await at(0.2), grow = await at(2), show = await at(6), shat = await at(9.8);
      console.log(`  百合像素（2D 備援）：剛開始 ${start}、長出中 ${grow}、展示 ${show}、碎裂尾聲 ${shat}`);
      assert.ok(grow > 0 && show > start && shat < show, `${tag}: 2D 備援時間軸（${start}/${grow}/${show}/${shat}）`);
    }
    assert.ok((await sfxLog(page)).includes('lilyShatter'), `${tag}: 碎裂音效`);
    await at(6);
    const w0 = await page.evaluate(() => { match.sides[0].energy = 100; updateHud(); return document.querySelector('#enFill').closest('.energy').getBoundingClientRect().width; });
    await drive(page, { type: 'sceneAct', kind: 'lily' });
    await frames(page, 3);
    const e = (await events(page, 'sceneLily'))[0];
    assert.ok(e && e.gain[0] === 20 && e.ext[0] === 20, `lily: 能量滿時整筆變延長（${JSON.stringify(e)}）`);
    assert.ok((await sfxLog(page)).includes('lilyPour'), 'lily: 注入音效');
    await page.waitForTimeout(T(500));
    const w1 = await page.evaluate(() => document.querySelector('#enFill').closest('.energy').getBoundingClientRect().width);
    assert.ok(Math.abs(w1 / w0 - 1.2) < 0.03, `lily: 能量條變長為 1.2 倍（${w0} → ${w1}）`);
    assert.equal(await page.evaluate(() => match.sides[0].energy), 120, 'lily: 能量 120');
    assert.match(await page.evaluate(() => $('#sceneLanes').textContent), /延長/, 'lily: 場景列顯示延長');
    if (process.env.BA_GPU) await shot(page, 'serene-lily-bar.png');
    // 到期：把 until 拉到現在，讓引擎在下一次 advance 收回
    await page.evaluate(() => { match.sides[0].energyCapBonus.until = curStep(); state.running = true; try { match.advance(clockNow()); } finally { state.running = false; } });
    await frames(page, 3);
    await page.waitForTimeout(T(500));
    const w2 = await page.evaluate(() => document.querySelector('#enFill').closest('.energy').getBoundingClientRect().width);
    assert.ok(Math.abs(w2 / w0 - 1) < 0.03, `lily: 到期縮回原長（${w0} → ${w2}）`);
    assert.equal(await page.evaluate(() => match.sides[0].energy), 100, 'lily: 能量夾回 100');
    assert.deepEqual(errors, [], 'lily: 無頁面錯誤');
  } finally { await g.close(); }
}

// 靜謐主題：背景人形對 bless(cue) 的反應（需要 BA_GPU=1 才有意義；軟體繪圖下模型載入與幀時間不穩）
async function runWhite() {
  const g = await launchGame(DESKTOP, { url: urlOf('card') });
  const { page, errors } = g;
  try {
    await setup(page);
    await page.evaluate(() => setTheme('white'));
    await page.waitForFunction(() => typeof bgWhite !== 'undefined' && bgWhite && bgWhite.isReady(), null, { timeout: T(40000) });
    const lane = await page.evaluate(() => BA.sceneBlessLane(match.world.sceneFx.seed, window.__BAR, ['A', 'S', 'D', 'F']));
    await drive(page, { type: 'scenePreview', tracks: [lane], kind: 'card', route: null });
    await page.evaluate(() => { document.body.classList.add('in-game'); });
    await page.waitForFunction(() => bgWhite._stats().phase === 'hold', null, { timeout: T(40000), polling: 200 }); // 等人形組裝完成
    await page.waitForTimeout(T(2500)); // 預告期間：停在 HOLD、轉頭
    const st = await page.evaluate(() => bgWhite._stats());
    console.log(`  white：人形 phase=${st.phase} 轉頭 yaw=${st.headYaw} 目標=${JSON.stringify(st.headTarget)}`);
    assert.equal(st.phase, 'hold', 'white: 預告期間人形停在 HOLD（不進入拆解）');
    assert.ok(Math.abs(st.headYaw) > 0.02 || Math.abs(st.headTarget[0]) > 0.02, `white: 人形轉頭（yaw ${st.headYaw}、目標 ${st.headTarget[0]}）`);
    const ey = await page.evaluate(() => ({ eye: bgWhite.eyeScreen(), from: sereneAimPts().from }));
    assert.ok(ey.eye && Math.abs(ey.eye.x - ey.from.x) <= 8 && Math.abs(ey.eye.y - ey.from.y) <= 8, `white: 光柱從人形眼睛射出（${JSON.stringify(ey)}）`);
    await page.evaluate(() => { const st = sereneAim.from + 10; sereneAimFrame(st); sereneGlFrame(st); });
    await shot(page, 'serene-white-preview.png');
    assert.deepEqual(errors, [], 'white: 無頁面錯誤');
  } finally { await g.close(); }
}

// W18c-2 效能：以牆鐘時間推進演出（拍數 = 已過秒數 / 每拍秒數），量整段幀間隔。
// 門檻（只在 BA_GPU=1 檢查；軟體繪圖不代表實機）：平均 ≤ 17.5 ms、> 25 ms 的幀 ≤ 2%、最大 ≤ 50 ms（含第一拍）。
async function measure(page, ms) {
  await page.evaluate(() => { window.__iv = []; let last = performance.now(); const f = () => { const n = performance.now(); window.__iv.push(n - last); last = n; window.__ivId = requestAnimationFrame(f); }; window.__ivId = requestAnimationFrame(f); });
  await page.waitForTimeout(T(ms));
  return page.evaluate(() => { cancelAnimationFrame(window.__ivId); const a = window.__iv.slice(2), n = a.length, avg = a.reduce((x, y) => x + y, 0) / n; return { n, avg: +avg.toFixed(2), over25: a.filter((v) => v > 25).length, max: +Math.max(...a).toFixed(1), level: sereneGl ? sereneGl._stats().level : -1 }; });
}
function perfAssert(tag, r) {
  console.log(`  ${tag} 幀時間：平均 ${r.avg}ms、最大 ${r.max}ms、>25ms ${r.over25}／${r.n} 幀、降級 ${r.level} ${process.env.BA_GPU ? '（BA_GPU=1 實機 GPU）' : '（無頭軟體繪圖，不代表實機）'}`);
  if (process.env.BA_GPU) { assert.ok(r.avg <= 17.5, `${tag}: 平均 ${r.avg} ms`); assert.ok(r.over25 <= Math.ceil(r.n * 0.02), `${tag}: >25 ms 的幀 ${r.over25}`); assert.ok(r.max <= 50, `${tag}: 最大 ${r.max} ms`); }
}
async function runLilyPerf() {
  const g = await launchGame(DESKTOP, { url: urlOf('lily') });
  const { page, errors } = g;
  try {
    await setup(page);
    await page.waitForFunction(() => !!sereneCloud, null, { timeout: T(20000) });
    await page.evaluate(() => {
      match.queue().length = 0; match.enqueue({ t: -1, type: 'sceneSweep', bar: window.__BAR, tracks: [], kind: 'lily', route: null }); state.running = true; try { match.advance(clockNow()); } finally { state.running = false; }
      const t0 = performance.now(); const h = () => { if (sereneLily) { sereneLily.start = curStep() - (performance.now() - t0) / 1000 / STEP; if (sereneLily.gl) sereneGl.cue(Object.assign({ phase: 'lily', beat0: sereneLily.start / 4 }, sereneLily.pts)); } requestAnimationFrame(h); }; requestAnimationFrame(h);
    });
    const r = await measure(page, 10 * 4 * 0.125 * 1000 + 300); // 10 拍（practice 120 BPM）
    perfAssert('lilyPerf', r);
    assert.deepEqual(errors, [], 'lilyPerf: 無頁面錯誤');
  } finally { await g.close(); }
}
async function runCardPerf() {
  const g = await launchGame(DESKTOP, { url: urlOf('card') });
  const { page, errors } = g;
  try {
    await setup(page);
    const lane = await page.evaluate(() => BA.sceneBlessLane(match.world.sceneFx.seed, window.__BAR, ['A', 'S', 'D', 'F']));
    await drive(page, { type: 'scenePreview', tracks: [lane], kind: 'card', route: null });
    await page.evaluate(() => { // 預告 4 拍 → 降臨 → 收尾 2 拍，以牆鐘推進
      const t0 = performance.now(), from = sereneAim.from; let landed = false;
      const h = () => { const b = (performance.now() - t0) / 1000 / (STEP * 4); const st = from + b * 4;
        if (sereneAim) { sereneAim.from = from; sereneAim.to = from + 16; sereneGl.cue({ phase: 'aim', from: sereneAim.pts.from, to: sereneAim.pts.to, beat0: (curStep() - b * 4) / 4 }); }
        if (b >= 4 && !landed) { landed = true; match.queue().length = 0; match.enqueue({ t: -1, bar: window.__BAR, type: 'sceneAct', kind: 'card' }); state.running = true; try { match.advance(clockNow()); } finally { state.running = false; } }
        if (b < 7) requestAnimationFrame(h); }; requestAnimationFrame(h);
    });
    const r = await measure(page, 6 * 4 * 0.125 * 1000);
    perfAssert('cardPerf', r);
    assert.deepEqual(errors, [], 'cardPerf: 無頁面錯誤');
  } finally { await g.close(); }
}
// Review Focus 3：演出中改視窗大小，光柱落點仍在頂牌中心、疊層大小跟著變
async function runResize() {
  const g = await launchGame(DESKTOP, { url: urlOf('card') });
  const { page, errors } = g;
  try {
    await setup(page);
    await drive(page, { type: 'scenePreview', tracks: ['S'], kind: 'card', route: null });
    await frames(page, 3);
    await page.setViewportSize({ width: 1000, height: 700 });
    await page.waitForTimeout(T(1600));
    const r = await page.evaluate(() => { const st = sereneAim.from + 10; sereneAimFrame(st); sereneGlFrame(st); const t = trackOf(0, 'S'), q = t.topEl.getBoundingClientRect(), v = $('#viewport').getBoundingClientRect(), c = $('#sereneGl'); return { to: sereneAim.pts.to, cx: q.left + q.width / 2 - v.left, cy: q.top + q.height / 2 - v.top, cw: parseFloat(c.style.width), vw: v.width }; });
    assert.ok(Math.abs(r.to.x - r.cx) <= 4 && Math.abs(r.to.y - r.cy) <= 4, `resize: 落點跟著頂牌（${JSON.stringify(r)}）`);
    assert.ok(Math.abs(r.cw - r.vw) <= 1, `resize: 疊層寬度跟著視窗（${r.cw} vs ${r.vw}）`);
    assert.deepEqual(errors, [], 'resize: 無頁面錯誤');
  } finally { await g.close(); }
}
// Review Focus 2：演出中暫停，暗場不蓋在暫停選單上
async function runPause() {
  const g = await launchGame(DESKTOP, { url: urlOf('lily') });
  const { page, errors } = g;
  try {
    await setup(page);
    await page.waitForFunction(() => !!sereneCloud, null, { timeout: T(20000) });
    await drive(page, { type: 'sceneSweep', tracks: [], kind: 'lily', route: null });
    await page.evaluate(() => { sereneLily.start = curStep() - 8; sereneGl.cue(Object.assign({ phase: 'lily', beat0: sereneLily.start / 4 }, sereneLily.pts)); sereneGlFrame(curStep()); });
    assert.equal(await page.evaluate(() => sereneGl._stats().visible), true, 'pause: 暫停前可見');
    await page.evaluate(() => { state.mode = 'match'; pauseGame(); });
    assert.equal(await page.evaluate(() => sereneGl._stats().visible), false, 'pause: 暫停後疊層隱藏');
    await frames(page, 3);
    assert.equal(await page.evaluate(() => { sereneGlFrame(curStep()); return sereneGl._stats().visible; }), false, 'pause: 暫停中主迴圈照跑也不重畫');
    await page.evaluate(() => sceneReset());
    assert.equal(await page.evaluate(() => sereneGl.busy()), false, 'pause: 新對局清掉演出');
    assert.deepEqual(errors, [], 'pause: 無頁面錯誤');
  } finally { await g.close(); }
}
// Review Focus 5：賜牌預告後下一小節接著百合；Review Focus 1：快歌（200 BPM）百合仍是 10 拍
async function runBackToBack() {
  const g = await launchGame(DESKTOP, { url: urlOf('card') });
  const { page, errors } = g;
  try {
    await setup(page);
    await page.waitForFunction(() => !!sereneCloud, null, { timeout: T(20000) });
    await drive(page, { type: 'scenePreview', tracks: ['D'], kind: 'card', route: null });
    await drive(page, { type: 'sceneAct', kind: 'card' });
    await drive(page, { type: 'scenePreview', tracks: [], kind: 'lily', route: null });
    await drive(page, { type: 'sceneSweep', tracks: [], kind: 'lily', route: null });
    await frames(page, 3);
    const st = await page.evaluate(() => sereneGl._stats());
    assert.ok(st.lily, `backToBack: 百合接在賜牌之後（${JSON.stringify(st)}）`);
    assert.equal(await page.evaluate(() => stageTracks(0).some((t) => t.el.classList.contains('bless-aim'))), false, 'backToBack: 賜牌預告已收');
    assert.equal(await page.evaluate(() => BA.sceneFxMeta({ ...BA.charts.practice, bpm: 200 }, 1, null, 'serene').lilySteps), 40, 'fastBpm: 200 BPM 仍是 40 步（10 拍）');
    assert.deepEqual(errors, [], 'backToBack: 無頁面錯誤');
  } finally { await g.close(); }
}
// 減少動態：百合靜態淡入淡出（不堆疊、不旋轉、不碎裂），不播長出／碎裂音效
async function runLilyReduced() {
  const g = await launchGame(DESKTOP, { url: urlOf('lily'), beforeGoto: (page) => page.emulateMedia({ reducedMotion: 'reduce' }) });
  const { page, errors } = g;
  try {
    await setup(page);
    await page.waitForFunction(() => !!(BA.propModels && BA.propModels.LILY) && !!sereneLilyTex, null, { timeout: T(20000) });
    await drive(page, { type: 'sceneSweep', tracks: [], kind: 'lily', route: null });
    await page.evaluate(() => { sereneLily.start = curStep() - 3 / STEP; }); await frames(page, 3);
    const n = await page.evaluate(() => { const c = $('#sereneFx'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) k++; return k; });
    assert.ok(n > 0, 'lilyReduced: 展示時畫出靜態百合');
    const sf = await sfxLog(page);
    assert.ok(!sf.includes('lilyGrow') && !sf.includes('lilyShatter'), `lilyReduced: 不播長出／碎裂音效（${sf.join(',')}）`);
    assert.deepEqual(errors, [], 'lilyReduced: 無頁面錯誤');
  } finally { await g.close(); }
}
// 不是 ?scene=serene 時不載入百合模型（約 740 KB）
async function runNoLoad() {
  const g = await launchGame(DESKTOP, { url: GAME_URL });
  const { page, errors } = g;
  try {
    await page.waitForTimeout(T(1500));
    assert.equal(await page.evaluate(() => !!(BA.propModels && BA.propModels.LILY)), false, 'noLoad: 沒有場景旗標時不載入百合模型');
    assert.equal(await page.evaluate(() => document.querySelectorAll('script[src*="prop-lily"]').length), 0, 'noLoad: 沒有 script 標籤');
    assert.deepEqual(errors, [], 'noLoad: 無頁面錯誤');
  } finally { await g.close(); }
}

// W18c-2 WebGL 賜福疊層：開局建立、閒置時隱藏；?noGl=1 強制失敗時退回 2D
async function runGlBoot() {
  const g = await launchGame(DESKTOP, { url: urlOf('card') });
  const { page, errors } = g;
  try {
    await setup(page);
    await page.evaluate(() => sereneGlEnsure());
    const st = await page.evaluate(() => sereneGl && sereneGl._stats());
    assert.ok(st, 'glBoot: 建立 WebGL 疊層');
    assert.equal(st.visible, false, 'glBoot: 沒有演出時隱藏');
    assert.equal(await page.evaluate(() => getComputedStyle($('#sereneGl')).zIndex), '4', 'glBoot: 疊層在牌上面');
    assert.deepEqual(errors, [], 'glBoot: 無頁面錯誤');
  } finally { await g.close(); }
}
async function runGlFallback() {
  const g = await launchGame(DESKTOP, { url: urlOf('card') + '&noGl=1' });
  const { page, errors } = g;
  try {
    await setup(page);
    assert.equal(await page.evaluate(() => sereneGlEnsure()), null, 'glFallback: 強制失敗回 null');
    assert.ok(await page.evaluate(() => !!sereneFxEnsure()), 'glFallback: 2D 圖層仍可建立');
    assert.deepEqual(errors, [], 'glFallback: 無頁面錯誤');
  } finally { await g.close(); }
}

// W18c-2 神聖音效對齊節奏格（八分音符＝2 步；賜牌降臨在第 6 步，也在格上）：降臨鐘聲與百合碎裂的起音誤差 ≤ 5 ms
async function runSfxBeat() {
  const g = await launchGame(DESKTOP, { url: urlOf('lily') });
  const { page, errors } = g;
  try {
    await setup(page);
    const r = await page.evaluate(() => {
      const out = {}; let cur = null; const ot = tone;
      tone = (type, f, t, ...a) => { if (cur && out[cur] == null) out[cur] = t; return ot(type, f, t, ...a); };
      for (const k of ['blessChime', 'lilyShatter']) { cur = k; sfx(k); cur = null; }
      tone = ot;
      const grid = STEP * 2, off = (t) => { const x = (t - songStart) / grid; return Math.abs(x - Math.round(x)) * grid * 1000; };
      return { chime: off(out.blessChime), shat: off(out.lilyShatter), verb: !!sereneVerb() };
    });
    console.log(`  起音離格：鐘聲 ${r.chime.toFixed(2)} ms、碎裂 ${r.shat.toFixed(2)} ms`);
    assert.ok(r.chime <= 5 && r.shat <= 5, `sfxBeat: 起音對齊節奏格（${JSON.stringify(r)}）`);
    assert.ok(r.verb, 'sfxBeat: 混響建立');
    assert.deepEqual(errors, [], 'sfxBeat: 無頁面錯誤');
  } finally { await g.close(); }
}

// 降級護欄：演出中連續 30 幀 > 20 ms → 點數減半、DPR 1（此局只降不升）；沒有演出時不計
async function runDegrade() {
  const g = await launchGame(DESKTOP, { url: urlOf('lily') });
  const { page, errors } = g;
  try {
    await setup(page);
    await page.waitForFunction(() => !!sereneCloud, null, { timeout: T(20000) });
    await page.evaluate(() => sereneGlEnsure());
    const idle = await page.evaluate(() => { for (let i = 0; i < 40; i++) sereneGlPerf(30); return sereneGl._stats().level; });
    assert.equal(idle, 0, 'degrade: 沒有演出時不計');
    await drive(page, { type: 'sceneSweep', tracks: [], kind: 'lily', route: null });
    const r = await page.evaluate(() => { sereneSlow = 0; for (let i = 0; i < 29; i++) sereneGlPerf(25); const a = sereneGl._stats().level; sereneGlPerf(10); for (let i = 0; i < 29; i++) sereneGlPerf(25); const b = sereneGl._stats().level; sereneGlPerf(25); const c = sereneGl._stats(); return { a, b, c }; });
    assert.equal(r.a, 0, 'degrade: 29 幀不降'); assert.equal(r.b, 0, 'degrade: 中間有一幀正常就重算');
    assert.equal(r.c.level, 1, 'degrade: 連續 30 幀降級'); assert.equal(r.c.pts, 6000, `degrade: 點數減半（${r.c.pts}）`);
    assert.deepEqual(errors, [], 'degrade: 無頁面錯誤');
  } finally { await g.close(); }
}

const RUNS = { degrade: runDegrade, sfxBeat: runSfxBeat, cardPerf: runCardPerf, resize: runResize, pause: runPause, backToBack: runBackToBack, glBoot: runGlBoot, glFallback: runGlFallback, lilyFallback: () => runLily({ gl: false }), card: () => runCard(), cardReduced: () => runCard({ reduced: true }), fizzle: runFizzle, lily: () => runLily(), lilyPerf: runLilyPerf, lilyReduced: runLilyReduced, noLoad: runNoLoad, ...(process.env.BA_GPU ? { white: runWhite } : {}) };
const only = (process.env.BA_ONLY || '').split(',').filter(Boolean);
for (const [k, f] of Object.entries(RUNS)) {
  if (only.length && !only.includes(k)) continue;
  await f();
  console.log(`${k} OK`);
}
console.log('scene-serene：' + (only.length ? only.join(',') : '全部') + ' 通過；截圖在 ' + OUT_DIR);
