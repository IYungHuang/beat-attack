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
const TAU_END = 3.45;           // 與 src/sceneFx.js 的 TAU_END 相同（runChoreo 會核對）
const shot = (page, name) => page.screenshot({ path: path.join(OUT_DIR, name) });

// 3D 車的模型是動態載入：等載入結束（成功、失敗或不需要）才開始，避免演出中途從 2D 換成 3D、或 null 斷言空過
const settled = (page) => page.waitForFunction(() => window.__sceneCarSettled === true, null, { timeout: T(20000) });

// 開局、凍結規則、開 n 軌、擺頂牌、裝 tau 控制與撞牌紀錄
async function setup(page, { pve = false, n = 4 } = {}) {
  await settled(page);
  await page.evaluate(({ BAR, n }) => {
    startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, castChance: 0.0001, skill: 0.0001 });
    state.running = false; state.playing = true; updateHud();
    tracks.forEach((t, i) => { match.world.tracks[t.id].active = i < n; });
    applyLayout();
    window.__AT = BAR * 16;
    window.__tau = -2.5;
    sceneStepNow = () => window.__AT + window.__tau / STEP; // 動畫時鐘：tau 由測試控制
    window.__launched = [];
    const orig = sceneLaunchCard;
    sceneLaunchCard = (sd, id) => { const t = trackOf(sd === 1 ? 1 : 0, id); window.__launched.push({ sd, id, el: t && t.topEl, tau: window.__tau }); orig(sd, id); };
  }, { BAR, n });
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

// C5：在每條目標軌各自的撞擊瞬間（車中心地板 x 第一次 ≥ 該軌 x − 4；第二軌約 tau 0.30），
// 車身投影外框要蓋過該牌堆：上緣 ≤ 牌堆底緣 − 4，且 x 範圍和牌堆重疊。tau 從 from 以 0.01 前進（每步 2 幀），會觸發撞擊。
// shotAt：經過這個 tau 時截圖。回傳各軌的量測。
async function c5Hits(page, label, { from = -0.1, to = 0.7, shotAt = null, shotName = null } = {}) {
  const pending = new Set(TARGETS), out = [];
  let shot0 = false;
  for (let tau = from; pending.size && tau <= to + 1e-9; tau = Math.round((tau + 0.01) * 100) / 100) {
    await setTau(page, tau, 2);
    if (shotAt !== null && !shot0 && tau >= shotAt) { shot0 = true; await shot(page, shotName); }
    const r = await page.evaluate((ids) => {
      const car = sceneFx.lastCar(), c3 = window.__sceneCar3d; if (!car || !c3) return null;
      const st = sceneFloorState(0), vr = viewport.getBoundingClientRect(), box = c3.carBox(st);
      return { carX: car.x, box, lanes: ids.map((id) => {
        const t = trackOf(0, id), m = new DOMMatrix(getComputedStyle(t.el).transform), p = t.pileEl.getBoundingClientRect();
        return { id, x: m.m41, bottom: p.bottom - vr.top, left: p.left - vr.left, right: p.right - vr.left };
      }) };
    }, [...pending]);
    if (!r) continue;
    for (const l of r.lanes) {
      if (r.carX < l.x - 4) continue;
      pending.delete(l.id);
      const b = r.box;
      console.log(`${label} C5 ${l.id} @tau ${tau.toFixed(2)}: carTop ${b.top.toFixed(1)} vs pileBottom ${l.bottom.toFixed(1)}；car x ${b.left.toFixed(0)}..${b.right.toFixed(0)} vs pile x ${l.left.toFixed(0)}..${l.right.toFixed(0)}`);
      assert.ok(b.top <= l.bottom - 4, `${label}: C5 ${l.id} 車頂 ${b.top.toFixed(1)} 未碰到牌堆底 ${l.bottom.toFixed(1)}（tau ${tau}）`);
      assert.ok(b.left < l.right && b.right > l.left, `${label}: C5 ${l.id} 車 x ${b.left.toFixed(0)}..${b.right.toFixed(0)} 和牌堆 ${l.left.toFixed(0)}..${l.right.toFixed(0)} 不重疊（tau ${tau}）`);
      out.push({ id: l.id, tau, box: b, pile: l });
    }
  }
  assert.equal(pending.size, 0, `${label}: 車沒有經過 ${[...pending].join(',')}`);
  return out;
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


// ---------------- 1／2／3／5：單人主流程 ----------------
async function runMain() {
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?scene=neon&sceneKind=car' });
  const { page, errors } = g;
  try {
    await setup(page);
    await hookGo(page);
    await engine(page, { type: 'scenePreview', bar: BAR, tracks: TARGETS, kind: 'car' });
    const t0 = await page.evaluate(() => window.__tau);
    await waitTex(page);
    await engine(page, { type: 'sceneSweep', bar: BAR, tracks: TARGETS, kind: 'car' });
    const swept = await sweptOf(page);
    console.log('swept', JSON.stringify(swept));
    assert.deepEqual((swept[0] || []).slice().sort(), TARGETS.slice().sort(), '引擎撞掉玩家兩條目標軌');
    // 預告：以真實秒數推進（煙、胎痕、光帶），定格在 -1.0
    await drive(page, -1.0);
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
    // 2：每條目標軌各自的撞擊瞬間（C5）；經過 0.12 時截圖
    await drive(page, -0.1);
    const hits = await c5Hits(page, '單人', { shotAt: 0.12, shotName: 'scene-car-impact.png' });
    assert.ok(hits[1].tau > 0.15 && hits[1].tau < 0.45, `第二軌撞擊約在 tau 0.30（實得 ${hits[1].tau}）`);
    await drive(page, 1.0);
    await page.waitForTimeout(T(1500)); // 飛牌動畫 1.25s
    // 3：swept 內的軌頂牌被移除；非目標軌不動
    const L = await checkLaunched(page, TARGETS);
    assert.deepEqual(L.ids, TARGETS.slice().sort(), '3: 只有 swept 內的軌被撞飛');
    assert.ok(L.connected.every((c) => !c), '3: 被撞的頂牌元素已移除');
    assert.ok(L.tops.every(Boolean), '3: 被撞軌 topEl 清空');
    assert.ok(L.others.every(Boolean), '3: 非目標軌頂牌不變');
    assert.deepEqual(errors, [], '頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 4／6：預告中改視窗大小、演出中 sceneReset ----------------
async function runResize() {
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?scene=neon&sceneKind=car' });
  const { page, errors } = g;
  try {
    await setup(page);
    await engine(page, { type: 'scenePreview', bar: BAR, tracks: TARGETS, kind: 'car' });
    await waitTex(page);
    await setTau(page, -1.5);
    await page.setViewportSize({ width: 1100, height: 760 });
    await page.waitForTimeout(T(600));
    const vw = await page.evaluate(() => sceneFloorState(0).vw);
    assert.ok(Math.abs(vw - 1100) < 40, `4: 視窗寬已改（${vw}）`);
    await c5Hits(page, '1100×760');
    const cvw = await page.evaluate(() => parseFloat(document.getElementById('sceneCar3d').style.width));
    assert.ok(Math.abs(cvw - vw) < 1, `4: 3D canvas 跟著 viewport 改大小（${cvw} vs ${vw}）`);
    // 6：演出中 sceneReset
    await setTau(page, 0.1, 3);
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
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?scene=neon&sceneKind=car&split=pve' });
  const { page, errors } = g;
  try {
    await setup(page, { pve: true });
    assert.ok(await page.evaluate(() => pveSplit()), 'pve-split 版面');
    await hookGo(page);
    await engine(page, { type: 'scenePreview', bar: BAR, tracks: TARGETS, kind: 'car' });
    await waitTex(page);
    await engine(page, { type: 'sceneSweep', bar: BAR, tracks: TARGETS, kind: 'car' });
    const swept = await sweptOf(page);
    assert.deepEqual((swept[1] || []).slice().sort(), TARGETS.slice().sort(), 'pve：引擎撞掉 NOVA 兩條目標軌');
    await drive(page, -0.1);
    await c5Hits(page, 'pve', { shotAt: 0.2, shotName: 'scene-car-split.png' });
    await drive(page, TAU_END + 0.6, 2);
    await page.waitForTimeout(T(1500));
    const nova = await page.evaluate(() => window.__launched.filter((x) => x.sd === 1).map((x) => ({ id: x.id, tau: x.tau, gone: !(x.el && x.el.isConnected) })));
    console.log('pve NOVA 撞飛時刻', JSON.stringify(nova.map((x) => [x.id, +x.tau.toFixed(2)])));
    // 原本約 tau 0.52／0.56（車往右出畫面時經過 NOVA 牌堆的畫面 x）；新路線往遠處去，NOVA 側改以時間補觸發，不能拖到演出結束
    assert.ok(nova.every((x) => x.tau < 0.9), 'pve：NOVA 側撞飛時刻在 tau 0.9 前（不是演出結束的保險結算）');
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
    url: GAME_URL + '?scene=neon&sceneKind=car',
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
    await settled(page);
    assert.equal(await page.evaluate(() => window.__sceneCar3d), null, '7: 沒有 WebGL → __sceneCar3d === null');
    assert.ok(await page.evaluate(() => !!(BA.carModels && BA.carModels.PREDATOR)), '7: 模型有載入（null 是因為 WebGL，不是因為還沒載完）');
    await setup(page);
    await hookGo(page);
    await engine(page, { type: 'scenePreview', bar: BAR, tracks: TARGETS, kind: 'car' });
    await drive(page, -1.0);
    await frames(page, 2);
    const ink = await page.evaluate(() => { const c = document.getElementById('sceneFxCv'), g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; });
    assert.ok(ink > 2000, `7: 2D 車有畫出來（${ink} 像素）`);
    await engine(page, { type: 'sceneSweep', bar: BAR, tracks: TARGETS, kind: 'car' });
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
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?scene=neon&sceneKind=car', contextOptions: { reducedMotion: 'reduce' } });
  const { page, errors } = g;
  try {
    await settled(page);
    assert.equal(await page.evaluate(() => window.__sceneCar3d), null, '8: reduced → __sceneCar3d === null');
    await setup(page);
    await engine(page, { type: 'scenePreview', bar: BAR, tracks: TARGETS, kind: 'car' });
    await engine(page, { type: 'sceneSweep', bar: BAR, tracks: TARGETS, kind: 'car' });
    const L = await checkLaunched(page, TARGETS);
    assert.deepEqual(L.ids, TARGETS.slice().sort(), '8: 被撞的軌照樣處理');
    assert.ok(L.connected.every((c) => !c), '8: 牌直接消失');
    assert.deepEqual(errors, [], '8: 無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 9：設定面板的素材授權標註（CC BY 4.0） ----------------
async function runCredits() {
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?scene=neon&sceneKind=car' });
  const { page, errors } = g;
  try {
    await page.evaluate(() => openSettings());
    assert.equal(await page.locator('#creditsPanel').isVisible(), false, '9: 面板預設收合');
    await page.locator('#creditsBtn').click();
    assert.equal(await page.locator('#creditsPanel').isVisible(), true, '9: 點按鈕後 #creditsPanel 可見');
    const txt = await page.locator('#creditsPanel').textContent();
    for (const k of ['Midnight Predator', 'Shadow Warden', 'Crystal Blossom', 'Police Cap', 'Clockwork Coronary', 'Silent Screen', '駭客面具', '靜謐背景人形', '作者：gavin', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/', 'Meshy AI']) {
      assert.ok(txt.includes(k), '9: 標註含 ' + k + '（實得：' + txt.trim() + '）');
    }
    assert.ok(!txt.includes('署名待'), '9: 不再出現署名佔位字串');
    assert.ok(!(await page.locator('body').textContent()).includes('署名待製作人提供'), '9: 頁面任何地方都沒有佔位字串');
    for (const th of ['dystopia', 'neon', 'white']) {
      await page.evaluate((th) => { document.documentElement.dataset.theme = th; document.body.dataset.theme = th; }, th);
      const c = await page.evaluate(() => { const e = document.querySelector('#creditsPanel'); const cs = getComputedStyle(e); return { color: cs.color, op: cs.opacity }; });
      assert.notEqual(c.op, '0', '9: ' + th + ' 可讀');
    }
    await shot(page, 'scene-car-credits.png');
    assert.deepEqual(errors, [], '9: 無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 10／11：預告中軌道位置改變（3→4 軌、REVERSE）→ 車長、路徑重算，C5 仍成立，被撞的牌各飛一次 ----------------
async function runLayoutChange(kind) {
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?scene=neon&sceneKind=car' });
  const { page, errors } = g;
  try {
    await setup(page, { n: kind === '3to4' ? 3 : 4 });
    await hookGo(page);
    await engine(page, { type: 'scenePreview', bar: BAR, tracks: TARGETS, kind: 'car' });
    await waitTex(page);
    await engine(page, { type: 'sceneSweep', bar: BAR, tracks: TARGETS, kind: 'car' });
    await drive(page, -1.5);
    await page.evaluate((kind) => {
      if (kind === '3to4') match.world.tracks.F.active = true;
      else match.sides[0].reverseUntil = 1e9; // 玩家被 REVERSE：軌道左右顛倒
      applyLayout();
    }, kind);
    await page.waitForTimeout(T(1500)); // 1s 過場（tau 凍結）
    const order = await page.evaluate(() => activeTracks().map((t) => t.id + ':' + Math.round(new DOMMatrix(getComputedStyle(t.el).transform).m41)).join(' '));
    console.log(`${kind}: 軌道 ${order}`);
    await drive(page, -0.1);
    await c5Hits(page, kind);
    await drive(page, TAU_END + 0.6, 2);
    await page.waitForTimeout(T(1500));
    const L = await checkLaunched(page, TARGETS);
    assert.deepEqual(L.ids, TARGETS.slice().sort(), `${kind}: 被撞的牌各飛一次（實得 ${L.ids.join(',')}）`);
    assert.ok(L.connected.every((c) => !c), `${kind}: 被撞的頂牌元素已移除`);
    assert.equal(await page.evaluate(() => sceneFx.running()), false, `${kind}: 演出結束`);
    assert.deepEqual(errors, [], `${kind}: 無頁面錯誤`);
  } finally { await g.close(); }
}

// ---------------- 12：遊戲內「減少動態」（profile，不是系統設定）→ 不畫車、不震動、牌直接消失 ----------------
async function runProfileReduced() {
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?scene=neon&sceneKind=car' });
  const { page, errors } = g;
  try {
    await setup(page);
    assert.ok(await page.evaluate(() => !!window.__sceneCar3d), '12: 3D 車已建立（系統沒開減少動態）');
    await page.evaluate(() => {
      window.__anim = [];
      const a = Element.prototype.animate;
      Element.prototype.animate = function (...x) { window.__anim.push(this.id || this.className); return a.apply(this, x); };
    });
    await engine(page, { type: 'scenePreview', bar: BAR, tracks: TARGETS, kind: 'car' });
    await waitTex(page);
    await drive(page, -1.0);
    const d0 = await page.evaluate(() => window.__sceneCar3d.stats.drawn);
    assert.ok(d0 > 0, '12: 開減少動態前有畫車');
    // 演出中途在設定裡開「減少動態」
    await page.evaluate(() => { profile.reducedMotion = true; document.body.classList.add('reduced-motion'); });
    await frames(page, 2);
    const d1 = await page.evaluate(() => window.__sceneCar3d.stats.drawn);
    await drive(page, -0.5);
    const d2 = await page.evaluate(() => ({ drawn: window.__sceneCar3d.stats.drawn, running: sceneFx.running(), car: sceneFx.lastCar() }));
    assert.equal(d2.drawn, d1, '12: 開減少動態後不再畫車');
    assert.equal(d2.running, false, '12: 演出已收掉');
    // 撞擊：牌直接消失、沒有震動、沒有飛牌動畫
    await engine(page, { type: 'sceneSweep', bar: BAR, tracks: TARGETS, kind: 'car' });
    const L = await checkLaunched(page, TARGETS);
    assert.deepEqual(L.ids, TARGETS.slice().sort(), '12: 被撞的軌照樣處理');
    assert.ok(L.connected.every((c) => !c), '12: 牌直接消失');
    await drive(page, 0.5);
    const an = await page.evaluate(() => window.__anim);
    assert.deepEqual(an.filter((x) => /^(camera|camera2|sceneCar3d|sceneFxCv)$/.test(x) || /card/.test(x)), [], `12: 沒有震動或飛牌動畫（${an.join(',')}）`);
    // 開著減少動態再來一次預告：完全不畫
    await page.evaluate(() => { window.__tau = -2.5; });
    await engine(page, { type: 'scenePreview', bar: BAR, tracks: TARGETS, kind: 'car' });
    await drive(page, -1.0);
    assert.equal(await page.evaluate(() => window.__sceneCar3d.stats.drawn), d1, '12: 減少動態時的新預告不畫車');
    assert.deepEqual(errors, [], '12: 無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 13：沒有 ?scene=neon → 不載模型、不建 WebGL ----------------
async function runNoScene() {
  const g = await launchGame(DESKTOP, {
    beforeGoto: (page) => page.addInitScript(() => {
      window.__glCalls = [];
      const gc = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...a) { if (this.id === 'sceneCar3d') window.__glCalls.push(type); return gc.call(this, type, ...a); };
    }),
  });
  const { page, errors } = g;
  try {
    await settled(page);
    await page.waitForTimeout(T(1000));
    const r = await page.evaluate(() => ({ car: window.__sceneCar3d, gl: window.__glCalls, models: typeof (BA.carModels), tag: !!document.querySelector('script[src*="car-predator"]'), cls: document.body.classList.contains('scene-car') }));
    assert.equal(r.car, null, '13: __sceneCar3d === null');
    assert.deepEqual(r.gl, [], '13: #sceneCar3d 沒有取 WebGL context');
    assert.equal(r.models, 'undefined', '13: 沒有載入 car-predator.js（BA.carModels 不存在）');
    assert.equal(r.tag, false, '13: 沒有 car-predator.js 的 <script>');
    assert.equal(r.cls, false, '13: body 沒有 scene-car');
    assert.deepEqual(errors, [], '13: 無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 效能：同一段（預告開始 → 撞擊後 1 秒，真實秒數），有場景 vs 沒有場景，1280×800 ----------------
const stats = (iv) => {
  const a = iv.slice(1).sort((x, y) => x - y), n = a.length, avg = a.reduce((x, y) => x + y, 0) / n;
  return { n, avg: +avg.toFixed(2), p95: +a[Math.floor(n * 0.95)].toFixed(1), max: +a[n - 1].toFixed(1), over25: a.filter((x) => x > 25).length };
};
async function runPerf(scene) {
  const g = await launchGame(DESKTOP, { url: GAME_URL + (scene ? '?scene=neon&sceneKind=car' : '') });
  const { page, errors } = g;
  try {
    await setup(page);
    if (scene) {
      await engine(page, { type: 'scenePreview', bar: BAR, tracks: TARGETS, kind: 'car' });
      await waitTex(page);
      await engine(page, { type: 'sceneSweep', bar: BAR, tracks: TARGETS, kind: 'car' });
    }
    await page.evaluate(() => { // 主執行緒每幀花在跑車（sceneFx.draw，含 3D render 送出）的時間
      window.__drawMs = []; const d = sceneFx.draw;
      sceneFx.draw = function () { const t0 = performance.now(); try { return d.apply(this, arguments); } finally { window.__drawMs.push(performance.now() - t0); } };
    });
    await frames(page, 10);
    const r = stats(await drive(page, 1.0));
    const dm = await page.evaluate(() => { const a = window.__drawMs.slice().sort((x, y) => x - y); return { avg: a.reduce((x, y) => x + y, 0) / a.length, p95: a[Math.floor(a.length * 0.95)] }; });
    r.drawAvg = +dm.avg.toFixed(2); r.drawP95 = +dm.p95.toFixed(2);
    console.log(`幀時間（${scene ? '有' : '沒有'}場景，預告 → 撞擊後 1 秒）：平均 ${r.avg}ms、p95 ${r.p95}ms、最大 ${r.max}ms、>25ms ${r.over25} 幀／${r.n} 幀；sceneFx.draw 平均 ${r.drawAvg}ms、p95 ${r.drawP95}ms ${process.env.BA_GPU ? '（BA_GPU=1 實機 GPU）' : '（無頭軟體繪圖，不代表實機）'}`);
    assert.deepEqual(errors, [], '效能：無頁面錯誤');
    return r;
  } finally { await g.close(); }
}

// ---------------- 14：動作調整（製作人回饋 2026-10-30）：預告遠處駛來由小變大、撞後開往遠處甩尾離場、牌堆遮擋 ----------------
const area = (b) => (b ? Math.max(0, b.right - b.left) * Math.max(0, b.bottom - b.top) : 0);
const overlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
// 遮擋板：每塊的投影外框 vs 該軌 .pile 的畫面外框；回傳 { ids, worst }
async function occluderCheck(page) {
  return page.evaluate(() => {
    const st = sceneFloorState(0), vr = viewport.getBoundingClientRect(), occ = window.__sceneCar3d._debug.occluders(st);
    const want = activeTracks().filter((t) => t.topEl || t.pileEl.querySelector('.card.prev:not(.flying)')).map((t) => t.id).sort();
    let worst = 0;
    const rows = occ.map((o) => {
      const p = trackOf(0, o.id).pileEl.getBoundingClientRect(), r = { left: p.left - vr.left, top: p.top - vr.top, right: p.right - vr.left, bottom: p.bottom - vr.top };
      const d = Math.max(Math.abs(o.box.left - r.left), Math.abs(o.box.top - r.top), Math.abs(o.box.right - r.right), Math.abs(o.box.bottom - r.bottom));
      worst = Math.max(worst, d);
      return { id: o.id, d: +d.toFixed(2) };
    });
    return { ids: occ.map((o) => o.id).sort(), want, worst, rows };
  });
}
async function runChoreo() {
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?scene=neon&sceneKind=car' });
  const { page, errors } = g;
  try {
    await setup(page);
    await hookGo(page);
    await engine(page, { type: 'scenePreview', bar: BAR, tracks: TARGETS, kind: 'car' });
    await waitTex(page);
    await engine(page, { type: 'sceneSweep', bar: BAR, tracks: TARGETS, kind: 'car' });
    const tl = await page.evaluate(() => sceneFx.timeline());
    console.log('timeline', JSON.stringify(tl));
    assert.ok(Math.abs(tl.tauEnd - TAU_END) < 1e-9, `測試的 TAU_END ${TAU_END} 與 sceneFx ${tl.tauEnd} 一致`);
    // 5：遮擋板＝玩家側有牌的作用中軌道，投影外框貼合 .pile
    await setTau(page, tl.tauStart + 0.02, 3);
    const o1 = await occluderCheck(page);
    console.log('遮擋板（預告）', JSON.stringify(o1));
    assert.deepEqual(o1.ids, o1.want, '5: 遮擋板數量／軌道＝有牌的作用中軌道');
    assert.equal(o1.ids.length, 4, '5: 4 軌都有牌');
    assert.ok(o1.worst <= 4, `5: 遮擋板投影與牌堆外框誤差 ${o1.worst.toFixed(2)} ≤ 4px`);
    // 1：由小變大（預告 5 個取樣點）
    const T0 = tl.tauStart, pts = [0, 1, 2, 3, 4].map((k) => T0 + 0.1 + k * (-0.5 - T0 - 0.1) / 4);
    const areas = [];
    for (const [k, tau] of pts.entries()) {
      await setTau(page, tau, 3);
      if (k === 0) await shot(page, 'choreo-1-pre-start.png');
      if (k === 2) await shot(page, 'choreo-2-pre-mid.png');
      const r = await page.evaluate(() => { const c = sceneFx.lastCar(); return { box: window.__sceneCar3d.carBox(sceneFloorState(0)), alpha: c && c.alpha, z: c && c.z }; });
      assert.ok(r.box, `1: tau ${tau.toFixed(2)} 有車身外框（carRoot 可見）`);
      areas.push(area(r.box));
      console.log(`預告 tau ${tau.toFixed(2)}：z ${r.z.toFixed(0)}、alpha ${r.alpha.toFixed(2)}、面積 ${areas[k].toFixed(0)}`);
    }
    for (let k = 1; k < areas.length; k++) assert.ok(areas[k] >= 0.8 * Math.max(...areas.slice(0, k)), `1: 預告面積大致遞增（第 ${k} 點 ${areas[k].toFixed(0)}）`);
    // 撞擊（C5 照舊）；撞擊面積取第一軌的瞬間
    await setTau(page, -0.1, 2);
    const hits = await c5Hits(page, '動作調整', { shotAt: 0.12, shotName: 'choreo-3-impact.png' });
    const aHit = area(hits[0].box);
    console.log(`1: 預告開頭面積 ${areas[0].toFixed(0)} ／撞擊 ${aHit.toFixed(0)} = ${(areas[0] / aHit * 100).toFixed(1)}%`);
    assert.ok(areas[0] <= 0.15 * aHit, `1: 預告開頭車身面積 ≤ 撞擊時的 15%（${(areas[0] / aHit * 100).toFixed(1)}%）`);
    // 5：被撞飛的軌遮擋板消失
    await setTau(page, 0.4, 3);
    await page.waitForTimeout(T(500)); // 撞擊震動（WAAPI ≤ 320ms，同時套在 #camera 與 3D canvas 上）結束後再比對位置
    const o2 = await occluderCheck(page);
    console.log('遮擋板（撞後）', JSON.stringify(o2));
    assert.deepEqual(o2.ids, OTHERS.slice().sort(), '5: 撞飛後只剩非目標軌的遮擋板');
    assert.deepEqual(o2.ids, o2.want, '5: 遮擋板＝有牌的軌');
    assert.ok(o2.worst <= 4, `5: 撞後遮擋板投影與牌堆外框誤差 ${o2.worst.toFixed(2)} ≤ 4px`);
    // 2／3／4：撞後路線、甩尾、離場（每 0.02 前進）
    // 撞後車速只減不增（製作人：撞擊之後慢下來），所以離開牌堆前方的時間放寬到 tau 1.4（原 0.8）
    const POST_CLEAR = 1.4;
    let turn = 0, prevAng = null, nPost = 0;
    const shots = { 0.9: 'choreo-4-post-slow.png', 1.7: 'choreo-4b-post-far.png', 2.5: 'choreo-5-donut.png', 3.2: 'choreo-6-leave.png' };
    const mid = Math.round((tl.donut[0] + tl.donut[1]) / 2 * 50) / 50; // 甩尾中點（取到 0.02 格點）
    let visChecked = false;
    const taus = []; for (let t = 0.42; t < TAU_END - 1e-9; t = Math.round((t + 0.02) * 100) / 100) taus.push(t);
    taus.push(TAU_END); // 一定要取到演出結束那一刻（檢查 4）
    let exitChecked = false;
    for (const tau of taus) {
      await setTau(page, tau, 1);
      const r = await page.evaluate(() => {
        const c = sceneFx.lastCar(), st = sceneFloorState(0), vr = viewport.getBoundingClientRect();
        const piles = activeTracks().map((t) => { const p = t.pileEl.getBoundingClientRect(); return { id: t.id, z: new DOMMatrix(getComputedStyle(t.el).transform).m43, left: p.left - vr.left, top: p.top - vr.top, right: p.right - vr.left, bottom: p.bottom - vr.top }; });
        return { car: c && { x: c.x, z: c.z, ang: c.ang, alpha: c.alpha }, box: window.__sceneCar3d.carBox(st), piles, vw: st.vw, vh: st.vh };
      });
      if (shots[tau]) await shot(page, shots[tau]);
      if (Math.abs(tau - 0.6) < 1e-6) {
        // 補牌：被撞的兩軌重新發牌（實際對局中甩尾前通常已補牌），之後甩尾也要看得到
        await page.evaluate(({ BAR }) => {
          const C = (num) => ({ num, color: 'GOLD', sym: '▲', trap: false, fx: null, slapped: false, joker: false, step: BAR * 16 });
          ['S', 'D'].forEach((id, i) => { match.place(0, id, C(9), C(2 + i)); renderDeal(trackOf(0, id), { instant: true }); });
        }, { BAR });
      }
      if (Math.abs(tau - mid) < 1e-6) {
        // 6：甩尾中點，補牌後車身外框被有牌牌堆蓋住 ≤ 15%、在畫面內 ≥ 80%
        const v = await page.evaluate(() => {
          const st = sceneFloorState(0), vr = viewport.getBoundingClientRect(), b = window.__sceneCar3d.carBox(st), A = (b.right - b.left) * (b.bottom - b.top);
          let ov = 0;
          activeTracks().filter((t) => t.topEl).forEach((t) => { const p = t.pileEl.getBoundingClientRect(); const w = Math.min(b.right, p.right - vr.left) - Math.max(b.left, p.left - vr.left), h = Math.min(b.bottom, p.bottom - vr.top) - Math.max(b.top, p.top - vr.top); if (w > 0 && h > 0) ov += w * h; });
          const iv = Math.max(0, Math.min(b.right, st.vw) - Math.max(b.left, 0)) * Math.max(0, Math.min(b.bottom, st.vh) - Math.max(b.top, 0));
          return { cover: ov / A, inView: iv / A, n: activeTracks().filter((t) => t.topEl).length, box: [b.left, b.top, b.right, b.bottom].map(Math.round) };
        });
        console.log(`6: 甩尾中點 tau ${mid}（補牌後 ${v.n} 堆有牌）：被牌蓋住 ${(v.cover * 100).toFixed(1)}%、在畫面內 ${(v.inView * 100).toFixed(1)}%、外框 ${v.box.join(',')}`);
        assert.equal(v.n, 4, '6: 補牌後 4 堆都有牌');
        assert.ok(v.cover <= 0.15, `6: 補牌後甩尾被牌蓋住 ${(v.cover * 100).toFixed(1)}% ≤ 15%`);
        assert.ok(v.inView >= 0.8, `6: 甩尾在畫面內 ${(v.inView * 100).toFixed(1)}% ≥ 80%`);
        await shot(page, 'choreo-9-donut-refill.png');
        visChecked = true;
      }
      if (!r.car) continue;
      if (tau >= tl.donut[0] - 0.2 - 1e-9 && tau <= tl.donut[1] + 0.05 + 1e-9) {
        if (prevAng !== null) { let d = r.car.ang - prevAng; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; turn += d; }
        prevAng = r.car.ang;
      }
      if (tau >= POST_CLEAR - 1e-9 && Math.abs(tau * 10 - Math.round(tau * 10)) < 1e-6) {
        nPost++;
        const zf = Math.min(...r.piles.map((p) => p.z));
        const hit = r.box && r.car.alpha > 0.02 ? r.piles.filter((p) => overlap(r.box, p)).map((p) => p.id) : [];
        assert.ok(r.car.z < zf - 300 || hit.length === 0, `2: tau ${tau.toFixed(1)} 車 z ${r.car.z.toFixed(0)} 不在最遠軌 ${zf} − 300 之後，且車身蓋到牌堆 ${hit.join(',')}`);
      }
      if (Math.abs(tau - TAU_END) < 1e-6) {
        const b = r.box, out = !b || b.right <= 0 || b.left >= r.vw || b.bottom <= 0 || b.top >= r.vh;
        console.log(`4: tau ${tau}：alpha ${r.car.alpha.toFixed(3)}、外框 ${b ? [b.left, b.top, b.right, b.bottom].map(Math.round).join(',') : 'null'}`);
        assert.ok(out || r.car.alpha <= 0.02, '4: 演出結束時車已離開畫面或淡出');
        exitChecked = true;
      }
    }
    console.log(`3: 甩尾期間車頭累積轉角 ${(turn * 180 / Math.PI).toFixed(0)}°`);
    assert.ok(nPost >= 15, `2: 撞後取樣數 ${nPost}`);
    assert.ok(exitChecked, '4: 有在 TAU_END 取樣');
    assert.ok(visChecked, '6: 有在甩尾中點檢查');
    assert.ok(Math.abs(turn) >= 2 * Math.PI, `3: 挑釁甩尾車頭累積轉 ≥ 360°（實得 ${(turn * 180 / Math.PI).toFixed(0)}°）`);
    await setTau(page, TAU_END + 0.2, 3);
    assert.equal(await page.evaluate(() => sceneFx.running()), false, '演出結束');
    assert.deepEqual(errors, [], '動作調整：無頁面錯誤');
  } finally { await g.close(); }
}

// ---------------- 15：撞後路線凍結：撞擊後軌道版面改變（3→4 軌），車位置不跳 ----------------
async function runFreeze() {
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?scene=neon&sceneKind=car' });
  const { page, errors } = g;
  try {
    await setup(page, { n: 3 });
    await hookGo(page);
    await engine(page, { type: 'scenePreview', bar: BAR, tracks: TARGETS, kind: 'car' });
    await waitTex(page);
    await engine(page, { type: 'sceneSweep', bar: BAR, tracks: TARGETS, kind: 'car' });
    const pos = async () => page.evaluate(() => { const c = sceneFx.lastCar(); return c && [c.x, c.z]; });
    const steps = [];
    let prev = null;
    const walk = async (from, to) => {
      for (let tau = from; tau <= to + 1e-9; tau = Math.round((tau + 0.02) * 100) / 100) {
        await setTau(page, tau, 1);
        const p = await pos();
        if (p && prev) steps.push({ tau, d: Math.hypot(p[0] - prev[0], p[1] - prev[1]) });
        prev = p;
      }
    };
    await walk(0.5, 1.0);
    const normal = Math.max(...steps.map((x) => x.d));
    await page.evaluate(() => { match.world.tracks.F.active = true; applyLayout(); });
    await page.waitForTimeout(T(1500)); // 1s 過場（tau 凍結）
    const n0 = steps.length;
    await walk(1.02, 1.3);
    const after = steps.slice(n0), worst = after.reduce((a, x) => (x.d > a.d ? x : a), { d: 0 });
    console.log(`凍結：撞後每步 ${normal.toFixed(1)}px；改版面後最大一步 ${worst.d.toFixed(1)}px（tau ${worst.tau}）`);
    assert.ok(worst.d <= 1.5 * normal, `撞後改版面車位置跳動 ${worst.d.toFixed(1)}px > 1.5 × ${normal.toFixed(1)}`);
    assert.deepEqual(errors, [], '凍結：無頁面錯誤');
  } finally { await g.close(); }
}

const RUNS = { choreo: runChoreo, freeze: runFreeze, main: runMain, resize: runResize, pve: runPve, nogl: runNoGL, reduced: runReduced, credits: runCredits,
  layout: () => runLayoutChange('3to4'), reverse: () => runLayoutChange('reverse'), profileReduced: runProfileReduced, noscene: runNoScene,
  perf: async () => { await runPerf(false); await runPerf(true); } };
const only = (process.env.BA_ONLY || '').split(',').filter(Boolean);
for (const [k, f] of Object.entries(RUNS)) {
  if (only.length && !only.includes(k)) continue;
  await f();
  console.log(`${k} OK`);
}
console.log('scene-car：' + (only.length ? only.join(',') : '全部') + ' 通過；截圖在 ' + OUT_DIR);
