// W18b 躁動場景畫面（駭客小丑牌、FORBIDDEN 印章；規則在引擎 sceneAct，這裡驗畫面吃到事件）。
// 做法同 scene-hummer.mjs：開局後凍結規則推進（state.running = false），直接開 4 軌、擺好頂牌，再經引擎佇列送出 sceneAct。
// 建議以 BA_GPU=1 執行；預設無頭軟體繪圖一幀常 0.5～1.5 秒，只能驗證邏輯。BA_ONLY=hack,ban 可只跑指定段落。
import assert from 'node:assert/strict';
import path from 'node:path';
import { launchGame, GAME_URL, DESKTOP, OUT_DIR, T } from './helpers.mjs';

const shot = (page, name) => page.screenshot({ path: path.join(OUT_DIR, name) });
const URL0 = GAME_URL + '?scene=dystopia';
const frames = (page, n) => page.evaluate((n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

async function setup(page, { pve = false, n = 4 } = {}) {
  await page.waitForFunction(() => window.__sceneCarSettled === true, null, { timeout: T(20000) });
  await page.evaluate(({ n }) => {
    startSong(BA.charts.practice, { kind: 'match', loadout: [], rival: true, castChance: 0.0001, skill: 0.0001 });
    state.running = false; state.playing = true; updateHud();
    tracks.forEach((t, i) => { match.world.tracks[t.id].active = i < n; });
    applyLayout();
    window.__BAR = Math.max(4, Math.ceil(curStep() / 16) + 10);
    window.__sfx = [];
    const os = sfx; sfx = (k, ...a) => { window.__sfx.push(k); return os(k, ...a); };
    window.__ev = [];
    match.on((e) => { if (['sceneGo', 'sceneHack', 'sceneBan', 'bannedSlap'].includes(e.type)) window.__ev.push({ type: e.type, side: e.side, track: e.track, kind: e.kind, sides: e.sides, hits: e.hits }); });
    const hud = () => { if (!state.running && state.playing) { const st = curStep(); stageFrame(0, st); if (pveSplit()) stageFrame(1, st); if (sceneShow) sceneBarRender(st); } requestAnimationFrame(hud); };
    requestAnimationFrame(hud);
  }, { n });
  await page.waitForTimeout(T(1500)); // 軌道 transform 有 1s 過場
  await page.evaluate(({ pve }) => {
    const BAR = window.__BAR;
    const C = (num, color, sym, step) => ({ num, color, sym, trap: false, fx: null, slapped: false, joker: false, step });
    for (const sd of (pve ? [0, 1] : [0])) {
      ['A', 'S', 'D', 'F'].forEach((id, i) => {
        match.place(sd, id, C(1 + i, 'CYAN', '★', BAR * 16 - 32), C(5 + i, 'RED', '●', BAR * 16 - 16));
        const t = trackOf(sd, id); if (t) renderDeal(t, { instant: true });
      });
    }
  }, { pve });
}
const act = (page, kind) => page.evaluate((kind) => {
  const Q = match.queue(); Q.length = 0;
  match.enqueue({ t: -1, type: 'sceneAct', bar: window.__BAR, kind });
  state.running = true;
  try { match.advance(clockNow()); } finally { state.running = false; }
}, kind);
const go = (page, kind) => page.evaluate((kind) => {
  match.queue().length = 0;
  match.enqueue({ t: -1, type: 'sceneSweep', bar: window.__BAR, tracks: [], kind, route: null });
  state.running = true;
  try { match.advance(clockNow()); } finally { state.running = false; }
}, kind);
const sfxLog = (page) => page.evaluate(() => window.__sfx.slice());
const events = (page, type) => page.evaluate((type) => window.__ev.filter((e) => e.type === type), type);
const hackedIds = (page, sd = 0) => page.evaluate((sd) => stageTracks(sd).filter((t) => t.topEl && t.topEl.classList.contains('hacked')).map((t) => t.id), sd);
const bannedIds = (page, sd = 0) => page.evaluate((sd) => stageTracks(sd).filter((t) => t.topEl && t.topEl.classList.contains('banned') && t.topEl.querySelector('canvas.stamp')).map((t) => t.id), sd);

async function runHack() {
  const g = await launchGame(DESKTOP, { url: URL0 });
  const { page, errors } = g;
  try {
    await setup(page);
    await go(page, 'hack');
    assert.ok((await sfxLog(page)).includes('hackKeys'), 'hack: 開演有鍵盤敲擊聲');
    assert.equal(await page.evaluate(() => $('#sceneBar').hidden), true, 'hack: 不預告，沒有場景列');
    assert.deepEqual(await hackedIds(page), [], 'hack: 規則生效前牌還是原樣');
    await act(page, 'hack');
    await frames(page, 3);
    const e = (await events(page, 'sceneHack'))[0];
    assert.ok(e && e.track, 'hack: 收到 sceneHack 且有目標');
    assert.deepEqual(await hackedIds(page), [e.track], 'hack: 只有被駭的那軌有 .hacked');
    const info = await page.evaluate((id) => { const el = trackOf(0, id).topEl; return { src: el.querySelector('.hacker-img').getAttribute('src'), joker: el.classList.contains('joker'), fx: el.classList.contains('hack-fx'), badge: el.querySelector('.jokerbadge').textContent }; }, e.track);
    assert.ok(info.src.endsWith('hacker-mask.png') && info.joker && info.fx && info.badge.includes('駭客'), `hack: 牌面（${JSON.stringify(info)}）`);
    const sf = await sfxLog(page); assert.ok(sf.includes('hackClick') && sf.includes('hackGlitch'), 'hack: 點擊與故障音效');
    assert.ok((await page.evaluate(() => $('#sceneLanes').textContent)).includes('駭客入侵'), 'hack: 場景列顯示結果');
    await shot(page, 'dystopia-hack.png');
    // 沒有可改的牌：ACCESS DENIED
    await page.evaluate(() => { ['A', 'S', 'D', 'F'].forEach((id) => { const c = match.sides[0].tops[id]; c.trap = true; c.joker = false; c.hacked = false; delete c.hacked; }); });
    await act(page, 'hack');
    await frames(page, 3);
    assert.ok((await page.evaluate(() => $('#sceneLanes').textContent)).includes('ACCESS DENIED'), 'hack: 沒有目標顯示 ACCESS DENIED');
    assert.deepEqual(errors, [], 'hack: 無頁面錯誤');
  } finally { await g.close(); }
}

async function runBan() {
  const g = await launchGame(DESKTOP, { url: URL0 });
  const { page, errors } = g;
  try {
    await setup(page);
    await act(page, 'hack');
    const hk = (await events(page, 'sceneHack'))[0].track;
    await go(page, 'police');
    assert.ok((await sfxLog(page)).includes('copFall'), 'ban: 警帽下墜音效');
    await act(page, 'police');
    await frames(page, 3);
    const e = (await events(page, 'sceneBan'))[0];
    assert.deepEqual(e.hits[0], [hk], 'ban: 有小丑牌 → 只蓋那張');
    assert.deepEqual(await bannedIds(page), [hk], 'ban: 那張牌疊了印章 canvas');
    const sf = await sfxLog(page); assert.ok(sf.includes('copThud') && sf.includes('stampHit'), 'ban: 落地與蓋章音效');
    await frames(page, 3);
    assert.ok((await page.evaluate(() => $('#sceneLanes').textContent)).includes('查禁 1 張'), 'ban: 場景列顯示結果');
    await shot(page, 'dystopia-ban.png');
    // 拍到失效牌：分數不變、播 bannedTap
    const before = await page.evaluate(() => [match.sides[0].score, match.sides[0].combo]);
    const n0 = (await sfxLog(page)).length;
    await page.evaluate((id) => { match.input(0, { type: 'slap', track: id }, clockNow()); }, hk);
    assert.deepEqual(await page.evaluate(() => [match.sides[0].score, match.sides[0].combo]), before, 'bannedSlap: 分數連擊不變');
    assert.ok((await sfxLog(page)).slice(n0).includes('bannedTap'), 'bannedSlap: 播 bannedTap');
    assert.equal((await events(page, 'bannedSlap')).length, 1, 'bannedSlap: 引擎發 bannedSlap');
    assert.deepEqual(errors, [], 'ban: 無頁面錯誤');
  } finally { await g.close(); }
}

async function runReduced() {
  const g = await launchGame(DESKTOP, { url: URL0, beforeGoto: (page) => page.emulateMedia({ reducedMotion: 'reduce' }) });
  const { page, errors } = g;
  try {
    await setup(page);
    await act(page, 'hack');
    const hk = (await events(page, 'sceneHack'))[0].track;
    await act(page, 'police');
    const r = await page.evaluate((id) => { const el = trackOf(0, id).topEl; return { hacked: el.classList.contains('hacked'), fx: el.classList.contains('hack-fx'), stamp: !!el.querySelector('canvas.stamp'), drop: !!el.querySelector('canvas.stamp.drop') }; }, hk);
    assert.deepEqual(r, { hacked: true, fx: false, stamp: true, drop: false }, `reduced: 牌面照換、無動畫（${JSON.stringify(r)}）`);
    assert.ok((await sfxLog(page)).includes('stampHit'), 'reduced: 音效照播');
    assert.deepEqual(errors, [], 'reduced: 無頁面錯誤');
  } finally { await g.close(); }
}

async function runPve() {
  const g = await launchGame(DESKTOP, { url: URL0 + '&split=pve' });
  const { page, errors } = g;
  try {
    await setup(page, { pve: true });
    const split = await page.evaluate(() => pveSplit());
    await act(page, 'hack');
    const e = (await events(page, 'sceneHack'))[0];
    assert.deepEqual(e.sides, [0, 1], 'pve: 雙方同一軌被駭');
    assert.deepEqual(await hackedIds(page, 0), [e.track], 'pve: 玩家側');
    if (split) assert.deepEqual(await hackedIds(page, 1), [e.track], 'pve: NOVA 軌同步');
    await act(page, 'police');
    if (split) assert.deepEqual(await bannedIds(page, 1), [e.track], 'pve: NOVA 軌同步蓋章');
    assert.deepEqual(errors, [], 'pve: 無頁面錯誤');
  } finally { await g.close(); }
}

async function runNeonUnchanged() {
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?scene=neon' });
  const { page, errors } = g;
  try {
    await setup(page);
    const meta = await page.evaluate(() => ({ scene: match.world.sceneFx && match.world.sceneFx.scene, kinds: match.world.sceneFx && match.world.sceneFx.kinds }));
    assert.equal(meta.scene, 'neon'); assert.ok(meta.kinds.every((k) => k === 'car' || k === 'smoke'));
    assert.equal(await page.evaluate(() => document.querySelectorAll('.card.hacked, .card.banned, canvas.stamp').length), 0, 'neon: 沒有 .hacked／印章元素');
    assert.deepEqual(errors, [], 'neon: 無頁面錯誤');
  } finally { await g.close(); }
}

async function runMeta() { // 網址決定場景與種類
  const g = await launchGame(DESKTOP, { url: URL0 + '&sceneKind=police' });
  const { page, errors } = g;
  try {
    await setup(page);
    // practice 曲很短，可能放不滿 3 次；用 full 驗網址帶來的種類
    const meta = await page.evaluate(() => ({ cur: match.world.sceneFx, force: sceneForce('dystopia'), neon: sceneForce('neon'), full: BA.sceneFxMeta(BA.charts.full, 1, sceneForce('dystopia'), 'dystopia') }));
    assert.equal(meta.cur.scene, 'dystopia'); assert.ok(meta.cur.kinds.every((k) => k === 'police'));
    assert.deepEqual(meta.force, { kind: 'police' }); assert.equal(meta.neon, null, 'meta: 網址的 police 不適用於霓虹');
    assert.ok(meta.full.kinds.length >= 3 && meta.full.kinds.every((k) => k === 'police'));
    assert.deepEqual(errors, [], 'meta: 無頁面錯誤');
  } finally { await g.close(); }
}

const RUNS = { hack: runHack, ban: runBan, reduced: runReduced, pve: runPve, neonUnchanged: runNeonUnchanged, meta: runMeta };
const only = (process.env.BA_ONLY || '').split(',').filter(Boolean);
for (const [k, f] of Object.entries(RUNS)) {
  if (only.length && !only.includes(k)) continue;
  await f();
  console.log(`${k} OK`);
}
console.log('scene-dystopia：' + (only.length ? only.join(',') : '全部') + ' 通過；截圖在 ' + OUT_DIR);
