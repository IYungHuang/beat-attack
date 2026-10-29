// W18a 3D 跑車接進對局（docs/design/w18a-car-3d-design.md、計畫 Task 4）。
// 做法：開局後凍結規則推進（state.running = false），直接開 4 軌、擺好「已停留 ≥ 2 拍」的頂牌，
// 再經引擎佇列送出 scenePreview／sceneSweep（swept 由引擎決定）。動畫時間 tau 由 window.__tau 控制（改寫 sceneStepNow），
// 需要動態（煙、胎痕、幀時間）時以真實秒數推進 __tau，需要定格時固定 __tau。
// 建議以 BA_GPU=1 執行；預設無頭軟體繪圖一幀常 0.5～1.5 秒，只能驗證邏輯，不代表實機。
import assert from 'node:assert/strict';
import path from 'node:path';
import { launchGame, GAME_URL, DESKTOP, OUT_DIR, T } from './helpers.mjs';

const BAR = 6;                 // 撞擊小節（只用來算步數，與譜面無關）
const TARGETS = ['S', 'D'];    // 4 軌版面中間兩軌（gap 最大＝144）
const OTHERS = ['A', 'F'];
const shot = (page, name) => page.screenshot({ path: path.join(OUT_DIR, name) });

// 開局、凍結規則、開 4 軌、擺頂牌、裝 tau 控制與撞牌紀錄
async function setup(page, { pve = false } = {}) {
  await page.evaluate(({ BAR }) => {
    startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, castChance: 0.0001, skill: 0.0001 });
    state.running = false; state.playing = true; updateHud();
    tracks.slice(0, 4).forEach((t) => { match.world.tracks[t.id].active = true; });
    applyLayout();
    window.__AT = BAR * 16;
    window.__tau = -2.5;
    sceneStepNow = () => window.__AT + window.__tau / STEP; // 動畫時鐘：tau 由測試控制
    window.__launched = [];
    const orig = sceneLaunchCard;
    sceneLaunchCard = (sd, id) => { const t = trackOf(sd === 1 ? 1 : 0, id); window.__launched.push({ sd, id, el: t && t.topEl }); orig(sd, id); };
  }, { BAR });
  await page.waitForTimeout(T(1500)); // 軌道 transform 有 1s 過場
  await page.evaluate(({ BAR, pve }) => {
    const C = (num, color, sym, step) => ({ num, color, sym, trap: false, fx: null, slapped: false, joker: false, step });
    const sides = pve ? [0, 1] : [0];
    for (const sd of sides) {
      ['A', 'S', 'D', 'F'].forEach((id, i) => {
        match.place(sd, id, C(1 + i, 'CYAN', '★', BAR * 16 - 32), C(5 + i, 'RED', '●', BAR * 16 - 16)); // 停留 16 步 ≥ 2 拍
        const t = trackOf(sd, id); if (t) renderDeal(t, { instant: true });
      });
    }
  }, { BAR, pve });
}

// 經引擎佇列送出事件（只送這一個；規則推進其餘時間都凍結）
function engine(page, ev) {
  return page.evaluate((ev) => {
    const Q = match.queue(); Q.length = 0;
    match.enqueue(Object.assign({ t: -1 }, ev));
    state.running = true;
    try { match.advance(clockNow()); } finally { state.running = false; }
  }, ev);
}

const frames = (page, n) => page.evaluate((n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

// 以真實秒數把 tau 從目前值推進到 to；回傳這段的幀間隔（ms）
function drive(page, to, rate = 1) {
  return page.evaluate(({ to, rate }) => new Promise((res) => {
    const iv = []; let last = performance.now();
    const f = (now) => {
      iv.push(now - last); const d = (now - last) / 1000 * rate; last = now;
      window.__tau = Math.min(to, window.__tau + d);
      if (window.__tau >= to) res(iv); else requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }), { to, rate });
}

async function setTau(page, tau, n = 3) { await page.evaluate((tau) => { window.__tau = tau; }, tau); await frames(page, n); }

// C5：tau = 0 時車身上緣要碰到（蓋過）每個玩家側目標牌堆的底緣
function c5(page) {
  return page.evaluate((TARGETS) => {
    const st = sceneFloorState(0), car = window.__sceneCar3d, vr = viewport.getBoundingClientRect();
    const box = car.carBox(st);
    const piles = TARGETS.map((id) => { const r = trackOf(0, id).pileEl.getBoundingClientRect(); return { id, bottom: r.bottom - vr.top, left: r.left - vr.left, right: r.right - vr.left }; });
    return { box, piles, vw: st.vw, vh: st.vh };
  }, TARGETS);
}

function assertC5(r, label) {
  assert.ok(r.box, `${label}: tau=0 有車`);
  for (const p of r.piles) {
    console.log(`${label} C5 ${p.id}: carTop ${r.box.top.toFixed(1)} vs pileBottom ${p.bottom.toFixed(1)}（car x ${r.box.left.toFixed(0)}..${r.box.right.toFixed(0)}，pile x ${p.left.toFixed(0)}..${p.right.toFixed(0)}）`);
    assert.ok(r.box.top <= p.bottom - 4, `${label}: C5 ${p.id} 車頂 ${r.box.top.toFixed(1)} 未碰到牌堆底 ${p.bottom.toFixed(1)}`);
  }
}

const waitTex = (page) => page.waitForFunction(() => window.__sceneCar3d && window.__sceneCar3d.texReady(), null, { timeout: T(20000) });

function checkLaunched(page, swept0) {
  return page.evaluate(({ swept0, OTHERS }) => {
    const L = window.__launched.filter((x) => x.sd === 0);
    return { ids: L.map((x) => x.id).sort(), connected: L.map((x) => !!(x.el && x.el.isConnected)), tops: swept0.map((id) => trackOf(0, id).topEl === null),
      others: OTHERS.map((id) => { const t = trackOf(0, id); return !!t.topEl && t.topEl.isConnected && !t.topEl.classList.contains('flying'); }) };
  }, { swept0, OTHERS });
}

const sweptOf = (page) => page.evaluate(() => window.__goSwept);

async function hookGo(page) {
  await page.evaluate(() => { const o = sceneGo; sceneGo = (e) => { window.__goSwept = e.swept; o(e); }; });
}

const perf = [];

// ---------------- 1／2／3／5：單人主流程 ----------------
async function runMain() {
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?scene=neon' });
  const { page, errors } = g;
  try {
    await setup(page);
    await hookGo(page);
    await engine(page, { type: 'scenePreview', bar: BAR, tracks: TARGETS });
    const t0 = await page.evaluate(() => window.__tau);
    await waitTex(page);
    await engine(page, { type: 'sceneSweep', bar: BAR, tracks: TARGETS });
    const swept = await sweptOf(page);
    console.log('swept', JSON.stringify(swept));
    assert.deepEqual((swept[0] || []).slice().sort(), TARGETS.slice().sort(), '引擎撞掉玩家兩條目標軌');
    // 預告：以真實秒數推進（煙、胎痕、光帶），定格在 -1.0
    perf.push(...(await drive(page, -1.0)));
    await frames(page, 2);
    const pre = await page.evaluate(() => { const c = window.__sceneCar3d, st = sceneFloorState(0); return { drawn: c.stats.drawn, particles: c.stats.particles, box: c.carBox(st), vw: st.vw, vh: st.vh }; });
    console.log('tau=-1.0', JSON.stringify(pre), 'tau0', t0);
    assert.ok(pre.drawn > 0, '1: 預告期間有畫車');
    assert.ok(pre.box && pre.box.right > 0 && pre.box.left < pre.vw && pre.box.bottom > 0 && pre.box.top < pre.vh, '1: 車在畫面內');
    await shot(page, 'scene-car-pre.png');
    // 5：凍結時鐘 30 幀
    const fr = await page.evaluate(() => new Promise((res) => {
      const c = window.__sceneCar3d, st = sceneFloorState(0), b0 = c.carBox(st), d0 = c.stats.drawn; let k = 0, maxP = 0;
      const f = () => { maxP = Math.max(maxP, c.stats.particles); if (++k >= 30) res({ b0, b1: c.carBox(st), d0, d1: c.stats.drawn, maxP }); else requestAnimationFrame(f); };
      requestAnimationFrame(f);
    }));
    assert.deepEqual(fr.b1, fr.b0, '5: 凍結時車不動');
    assert.ok(fr.maxP <= 250, `5: 粒子 ${fr.maxP} ≤ 250`);
    // 2：tau = 0（C5）
    perf.push(...(await drive(page, 0)));
    await setTau(page, 0, 2);
    assertC5(await c5(page), '單人');
    // 撞擊後：推進到 0.12 截圖，再到 1.0
    perf.push(...(await drive(page, 0.12)));
    await frames(page, 1);
    await shot(page, 'scene-car-impact.png');
    perf.push(...(await drive(page, 1.0)));
    await page.waitForTimeout(T(1500)); // 飛牌動畫 1.25s
    // 3：swept 內的軌頂牌被移除；非目標軌不動
    const L = await checkLaunched(page, TARGETS);
    assert.deepEqual(L.ids, TARGETS.slice().sort(), '3: 只有 swept 內的軌被撞飛');
    assert.ok(L.connected.every((c) => !c), '3: 被撞的頂牌元素已移除');
    assert.ok(L.tops.every(Boolean), '3: 被撞軌 topEl 清空');
    assert.ok(L.others.every(Boolean), '3: 非目標軌頂牌不變');
    assert.deepEqual(errors, [], '頁面錯誤');
    const avg = perf.reduce((a, b) => a + b, 0) / perf.length;
    console.log(`幀時間：預告到撞擊後 1 秒，平均 ${avg.toFixed(2)}ms（${perf.length} 幀，最大 ${Math.max(...perf).toFixed(1)}ms）${process.env.BA_GPU ? '（BA_GPU=1 實機 GPU）' : '（無頭軟體繪圖，不代表實機）'}`);
  } finally { await g.close(); }
}

// ---------------- 4／6：預告中改視窗大小、演出中 sceneReset ----------------
async function runResize() {
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?scene=neon' });
  const { page, errors } = g;
  try {
    await setup(page);
    await engine(page, { type: 'scenePreview', bar: BAR, tracks: TARGETS });
    await waitTex(page);
    await setTau(page, -1.5);
    await page.setViewportSize({ width: 1100, height: 760 });
    await page.waitForTimeout(T(600));
    await setTau(page, 0, 3);
    const r = await c5(page);
    assert.ok(Math.abs(r.vw - 1100) < 40, `4: 視窗寬已改（${r.vw}）`);
    assertC5(r, '1100×760');
    const cvw = await page.evaluate(() => parseFloat(document.getElementById('sceneCar3d').style.width));
    assert.ok(Math.abs(cvw - r.vw) < 1, `4: 3D canvas 跟著 viewport 改大小（${cvw} vs ${r.vw}）`);
    // 6：演出中 sceneReset
    await page.evaluate(() => { window.__tau = 0.1; });
    await frames(page, 3);
    const rs = await page.evaluate(() => new Promise((res) => {
      sceneReset();
      const c = window.__sceneCar3d; requestAnimationFrame(() => { const d0 = c.stats.drawn; let k = 0; const f = () => (++k >= 5 ? res({ d0, d1: c.stats.drawn, p: c.stats.particles }) : requestAnimationFrame(f)); requestAnimationFrame(f); });
    }));
    assert.equal(rs.d1, rs.d0, '6: reset 後不再 render');
    assert.equal(rs.p, 0, '6: reset 後粒子歸零');
    assert.deepEqual(errors, [], '頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- split=pve：玩家側 C5、NOVA 側被撞的牌也飛走 ----------------
async function runPve() {
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?scene=neon&split=pve' });
  const { page, errors } = g;
  try {
    await setup(page, { pve: true });
    assert.ok(await page.evaluate(() => pveSplit()), 'pve-split 版面');
    await hookGo(page);
    await engine(page, { type: 'scenePreview', bar: BAR, tracks: TARGETS });
    await waitTex(page);
    await engine(page, { type: 'sceneSweep', bar: BAR, tracks: TARGETS });
    const swept = await sweptOf(page);
    assert.deepEqual((swept[1] || []).slice().sort(), TARGETS.slice().sort(), 'pve：引擎撞掉 NOVA 兩條目標軌');
    await drive(page, 0);
    await setTau(page, 0, 2);
    assertC5(await c5(page), 'pve');
    await drive(page, 0.2);
    await frames(page, 1);
    await shot(page, 'scene-car-split.png');
    await drive(page, 2.4, 2);
    await page.waitForTimeout(T(1500));
    const nova = await page.evaluate(() => window.__launched.filter((x) => x.sd === 1).map((x) => ({ id: x.id, gone: !(x.el && x.el.isConnected) })));
    assert.deepEqual(nova.map((x) => x.id).sort(), TARGETS.slice().sort(), 'pve：NOVA 側被撞的牌飛走');
    assert.ok(nova.every((x) => x.gone), 'pve：NOVA 側被撞的牌元素已移除');
    const p0 = await checkLaunched(page, TARGETS);
    assert.deepEqual(p0.ids, TARGETS.slice().sort(), 'pve：玩家側被撞的牌飛走');
    const alive = await page.evaluate(() => sceneFx.running());
    assert.equal(alive, false, 'pve：演出結束');
    assert.deepEqual(errors, [], '頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 7：只有 #sceneCar3d 拿不到 WebGL → 2D 版 ----------------
async function runNoGL() {
  const g = await launchGame(DESKTOP, {
    url: GAME_URL + '?scene=neon',
    beforeGoto: (page) => page.addInitScript(() => {
      const gc = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...a) {
        if (this.id === 'sceneCar3d' && /^(webgl|webgl2|experimental-webgl)$/.test(type)) return null;
        return gc.call(this, type, ...a);
      };
    }),
  });
  const { page, errors } = g;
  try {
    assert.equal(await page.evaluate(() => window.__sceneCar3d), null, '7: 沒有 WebGL → __sceneCar3d === null');
    await setup(page);
    await hookGo(page);
    await engine(page, { type: 'scenePreview', bar: BAR, tracks: TARGETS });
    await drive(page, -1.0);
    await frames(page, 2);
    const ink = await page.evaluate(() => { const c = document.getElementById('sceneFxCv'), g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; });
    assert.ok(ink > 2000, `7: 2D 車有畫出來（${ink} 像素）`);
    await engine(page, { type: 'sceneSweep', bar: BAR, tracks: TARGETS });
    await drive(page, 1.0);
    await page.waitForTimeout(T(1500));
    const L = await checkLaunched(page, TARGETS);
    assert.deepEqual(L.ids, TARGETS.slice().sort(), '7: 2D 版被撞的牌仍飛走');
    assert.ok(L.connected.every((c) => !c), '7: 被撞的頂牌元素已移除');
    assert.ok(L.others.every(Boolean), '7: 非目標軌頂牌不變');
    assert.deepEqual(errors, [], '7: 無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 8：減少動態 → 不建 3D、牌直接消失 ----------------
async function runReduced() {
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?scene=neon', contextOptions: { reducedMotion: 'reduce' } });
  const { page, errors } = g;
  try {
    assert.equal(await page.evaluate(() => window.__sceneCar3d), null, '8: reduced → __sceneCar3d === null');
    await setup(page);
    await engine(page, { type: 'scenePreview', bar: BAR, tracks: TARGETS });
    await engine(page, { type: 'sceneSweep', bar: BAR, tracks: TARGETS });
    const L = await checkLaunched(page, TARGETS);
    assert.deepEqual(L.ids, TARGETS.slice().sort(), '8: 被撞的軌照樣處理');
    assert.ok(L.connected.every((c) => !c), '8: 牌直接消失');
    assert.deepEqual(errors, [], '8: 無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 9：設定面板的素材授權標註（CC BY 4.0） ----------------
async function runCredits() {
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?scene=neon' });
  const { page, errors } = g;
  try {
    await page.evaluate(() => openSettings());
    assert.equal(await page.locator('#creditsPanel').isVisible(), false, '9: 面板預設收合');
    await page.locator('#creditsBtn').click();
    assert.equal(await page.locator('#creditsPanel').isVisible(), true, '9: 點按鈕後 #creditsPanel 可見');
    const txt = await page.locator('#creditsPanel').textContent();
    for (const k of ['Midnight Predator', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/', '<署名待製作人提供>', 'Meshy AI']) {
      assert.ok(txt.includes(k), '9: 標註含 ' + k + '（實得：' + txt.trim() + '）');
    }
    for (const th of ['dystopia', 'neon', 'white']) {
      await page.evaluate((th) => { document.documentElement.dataset.theme = th; document.body.dataset.theme = th; }, th);
      const c = await page.evaluate(() => { const e = document.querySelector('#creditsPanel'); const cs = getComputedStyle(e); return { color: cs.color, op: cs.opacity }; });
      assert.notEqual(c.op, '0', '9: ' + th + ' 可讀');
    }
    await shot(page, 'scene-car-credits.png');
    assert.deepEqual(errors, [], '9: 無頁面錯誤');
  } finally { await g.close(); }
}

if (process.env.BA_ONLY === 'credits') { await runCredits(); console.log('credits OK'); process.exit(0); }
await runMain();
await runResize();
await runPve();
await runNoGL();
await runReduced();
await runCredits();
console.log('scene-car：全部通過；截圖在 ' + OUT_DIR);
