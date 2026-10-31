// W18b 躁動場景畫面（駭客小丑牌、FORBIDDEN 印章；規則在引擎 sceneAct，這裡驗畫面吃到事件）。
// 做法同 scene-hummer.mjs：開局後凍結規則推進（state.running = false），直接開 4 軌、擺好頂牌，再經引擎佇列送出 sceneAct。
// 建議以 BA_GPU=1 執行；預設無頭軟體繪圖一幀常 0.5～1.5 秒，只能驗證邏輯。BA_ONLY=hack,ban 可只跑指定段落。
// Task 5（3D 道具）：props（螢幕、游標、警帽）、noWebGL／modelFail（退回：沒有道具、牌面照換）、hackThenBan（駭客後 0.3 秒內蓋章）、perf（門檻）。
// Task 8（§9.2 感染）：infect（被駭軌新牌是駭客牌面、游標點擊、螢幕到警察蓋章才關；單人與 split=pve）；perf 延長涵蓋一整組（含 3 張感染牌）。
// 需要 BA_GPU=1 的段落：印章顏色（ban、stampThemes、hackThenBan 的 stampInk：軟體繪圖下截圖時機對不上，Task 4 起的 ban 段落就是如此）、
// perf 門檻（只在 BA_GPU=1 檢查）、hackThenBan 的時間門檻。props 段落用 clockOverride 推進時間，軟體繪圖也能跑。
import assert from 'node:assert/strict';
import path from 'node:path';
import { launchGame, GAME_URL, DESKTOP, OUT_DIR, T } from './helpers.mjs';

const shot = (page, name) => page.screenshot({ path: path.join(OUT_DIR, name) });
const URL0 = GAME_URL + '?scene=dystopia';
const frames = (page, n) => page.evaluate((n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

async function setup(page, { pve = false, n = 4 } = {}) {
  await page.waitForFunction(() => window.__sceneCarSettled === true && window.__scenePropsSettled === true, null, { timeout: T(20000) });
  await page.evaluate(({ n }) => {
    startSong(BA.charts.practice, { kind: 'match', loadout: [], rival: true, castChance: 0.0001, skill: 0.0001 });
    state.running = false; state.playing = true; updateHud();
    tracks.forEach((t, i) => { match.world.tracks[t.id].active = i < n; });
    applyLayout();
    window.__BAR = Math.max(4, Math.ceil(curStep() / 16) + 10);
    window.__sfx = [];
    const os = sfx; sfx = (k, ...a) => { window.__sfx.push(k); return os(k, ...a); };
    window.__ev = [];
    match.on((e) => { if (['sceneGo', 'sceneHack', 'sceneBan', 'bannedSlap'].includes(e.type)) window.__ev.push({ type: e.type, side: e.side, track: e.track, kind: e.kind, sides: e.sides, hits: e.hits, misfire: e.misfire }); });
    const hud = () => { if (!state.running && state.playing) { const st = curStep(); stageFrame(0, st); if (pveSplit()) stageFrame(1, st); if (sceneShow) sceneBarRender(st); } requestAnimationFrame(hud); };
    requestAnimationFrame(hud);
  }, { n });
  await page.waitForTimeout(T(1500)); // 軌道 transform 有 1s 過場
  await page.evaluate(({ pve }) => {
    const BAR = window.__BAR;
    const C = (num, color, sym, step) => ({ num, color, sym, trap: false, fx: null, slapped: false, joker: false, step });
    for (const sd of [0, 1]) { // NOVA 側也擺牌：沒有分割畫面時由 #rival 小面板（renderRival）顯示
      ['A', 'S', 'D', 'F'].forEach((id, i) => {
        match.place(sd, id, C(1 + i, 'CYAN', '★', BAR * 16 - 32), C(5 + i, 'RED', '●', BAR * 16 - 16));
        const t = trackOf(sd, id); if (t && (sd === 0 || pve)) renderDeal(t, { instant: true });
      });
    }
    renderRival();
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
const barHidden = (page) => page.evaluate(() => $('#sceneBar').hidden);
// NOVA 小面板（#rival，非分割畫面）的 chip：依 activeTracks 順序
const chips = (page) => page.evaluate(() => [...document.querySelectorAll('#rvTops .chip')].map((el, i) => ({ id: activeTracks()[i].id, hacked: el.classList.contains('hacked'), banned: el.classList.contains('banned') && !!el.querySelector('.chip-ban'), img: (el.querySelector('img') || { getAttribute: () => '' }).getAttribute('src') || '', label: el.querySelector('i').textContent })));
// 印章顏色（製作人裁決：要像樣本 A 的鮮紅重墨）：同一個區域截兩張（印章隱藏／顯示），變化大的像素＝印章的墨，取那些像素在畫面上的實際顏色。
// 只看 clip 裡的畫面，所以 .face／主題／濾鏡／混色模式造成的染色都會被量到。
async function stampInk(page, sd, id, { keepAnim = false } = {}) {
  const r = await page.evaluate(({ sd, id, keepAnim }) => {
    const el = trackOf(sd, id).topEl, cv = el.querySelector('canvas.stamp');
    if (!keepAnim) el.querySelector('.face').style.animation = 'none'; // 停掉撕裂動畫（clip-path／位移），兩張截圖才對得上
    const q = cv.getBoundingClientRect();
    return { x: Math.floor(q.x), y: Math.floor(q.y), width: Math.ceil(q.width), height: Math.ceil(q.height) };
  }, { sd, id, keepAnim });
  const vis = (v) => page.evaluate(({ sd, id, v }) => { trackOf(sd, id).topEl.querySelector('canvas.stamp').style.visibility = v; }, { sd, id, v });
  await vis('hidden'); await frames(page, 2);
  const off = (await page.screenshot({ clip: r })).toString('base64');
  await vis('visible'); await frames(page, 2);
  const on = (await page.screenshot({ clip: r })).toString('base64');
  return page.evaluate(async ({ off, on }) => {
    const px = async (b64) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
    const A = await px(off), B = await px(on), W = (await (async () => { const im = new Image(); im.src = 'data:image/png;base64,' + on; await im.decode(); return im.width; })());
    const N = A.length / 4, chg = new Uint8Array(N);
    for (let p = 0; p < N; p++) { const i = p * 4; chg[p] = Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 90 ? 1 : 0; }
    // 只取墨的「內部」像素（自己和上下左右都有明顯變化）：斑駁的洞與字形邊緣會和底色混，不算；內部像素才看得出墨本身的顏色與濃度
    const ink = [];
    for (let p = 0; p < N; p++) {
      if (!chg[p] || !chg[p - 1] || !chg[p + 1] || !chg[p - W] || !chg[p + W]) continue;
      const i = p * 4; ink.push([B[i], B[i + 1], B[i + 2]]);
    }
    const red = ink.filter(([r, g, b]) => r > 150 && g < 90 && b < 90).length;
    const med = [0, 1, 2].map((k) => ink.map((p) => p[k]).sort((x, y) => x - y)[ink.length >> 1]);
    return { n: ink.length, redFrac: +(red / Math.max(1, ink.length)).toFixed(3), median: med };
  }, { off, on });
}
const assertRed = (ink, what) => {
  assert.ok(ink.n > 150, `${what}：印章的墨像素太少（${ink.n}）`);
  assert.ok(ink.redFrac >= 0.9 && ink.median[0] > 150 && ink.median[1] < 90 && ink.median[2] < 90, `${what}：印章不是鮮紅（${JSON.stringify(ink)}）`);
};
const bannedIds = (page, sd = 0) => page.evaluate((sd) => stageTracks(sd).filter((t) => t.topEl && t.topEl.classList.contains('banned') && t.topEl.querySelector('canvas.stamp')).map((t) => t.id), sd);

async function runHack() {
  const g = await launchGame(DESKTOP, { url: URL0 });
  const { page, errors } = g;
  try {
    await setup(page);
    await go(page, 'hack');
    assert.ok((await sfxLog(page)).includes('hackKeys'), 'hack: 開演有鍵盤敲擊聲');
    assert.equal(await barHidden(page), true, 'hack: 不預告，沒有場景列');
    assert.deepEqual(await hackedIds(page), [], 'hack: 規則生效前牌還是原樣');
    await act(page, 'hack');
    await frames(page, 3);
    const e = (await events(page, 'sceneHack'))[0];
    assert.ok(e && e.track, 'hack: 收到 sceneHack 且有目標');
    assert.deepEqual(await hackedIds(page), [e.track], 'hack: 只有被駭的那軌有 .hacked');
    const info = await page.evaluate((id) => { const el = trackOf(0, id).topEl; return { src: el.querySelector('.hacker-img').getAttribute('src'), joker: el.classList.contains('joker'), fx: el.classList.contains('hack-fx'), badge: el.querySelector('.jokerbadge').textContent }; }, e.track);
    assert.ok(info.src.endsWith('hacker-mask.png') && info.joker && info.fx && info.badge.includes('駭客'), `hack: 牌面（${JSON.stringify(info)}）`);
    const sf = await sfxLog(page); assert.ok(sf.includes('hackClick') && sf.includes('hackGlitch'), 'hack: 點擊與故障音效');
    assert.equal(await barHidden(page), true, 'hack: 製作人裁決——躁動事件不顯示場景列（生效後也沒有）');
    const ch = (await chips(page)).find((c) => c.id === e.track);
    assert.ok(e.sides.includes(1) && ch.hacked && ch.img.endsWith('hacker-mask.png') && ch.label === '駭客', `hack: NOVA 小面板同步顯示駭客牌（${JSON.stringify(ch)}）`);
    await shot(page, 'dystopia-hack.png');
    // 沒有可改的牌：ACCESS DENIED
    await page.evaluate(() => { ['A', 'S', 'D', 'F'].forEach((id) => { const c = match.sides[0].tops[id]; c.trap = true; c.joker = false; c.hacked = false; delete c.hacked; }); });
    await act(page, 'hack');
    await frames(page, 3);
    assert.equal(await barHidden(page), true, 'hack: 沒有目標也不顯示場景列');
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
    assert.equal(await barHidden(page), true, 'ban: 製作人裁決——躁動事件不顯示場景列');
    const ch = (await chips(page)).find((c) => c.id === hk);
    assert.ok(e.hits[1] && e.hits[1].includes(hk) && ch.banned && ch.hacked, `ban: NOVA 小面板同步顯示 FORBIDDEN（${JSON.stringify(ch)}）`);
    // 重繪（逾期落牌補畫、renderDeal）不會讓印章消失：印章由 cardEl 依 c.banned／banSeed 畫
    await page.evaluate((id) => renderDeal(trackOf(0, id), { instant: true }), hk);
    assert.deepEqual(await bannedIds(page), [hk], 'ban: 重繪後印章還在');
    await page.waitForTimeout(300); // 印章落下動畫 160 ms
    const inkH = await stampInk(page, 0, hk);
    console.log(`  印章顏色（駭客牌）：墨的內部 ${inkH.n} px、紅色比例 ${inkH.redFrac}、中位數 rgb(${inkH.median})`);
    assertRed(inkH, 'ban: 駭客牌上的印章');
    await shot(page, 'dystopia-ban.png');
    // 拍到失效牌：分數不變、播 bannedTap
    const before = await page.evaluate(() => [match.sides[0].score, match.sides[0].combo]);
    const n0 = (await sfxLog(page)).length;
    await page.evaluate((id) => { match.input(0, { type: 'slap', track: id }, clockNow()); }, hk);
    assert.deepEqual(await page.evaluate(() => [match.sides[0].score, match.sides[0].combo]), before, 'bannedSlap: 分數連擊不變');
    assert.ok((await sfxLog(page)).slice(n0).includes('bannedTap'), 'bannedSlap: 播 bannedTap');
    assert.equal((await events(page, 'bannedSlap')).length, 1, 'bannedSlap: 引擎發 bannedSlap');
    assert.equal(await page.evaluate((id) => trackOf(0, id).topEl.classList.contains('banned-tap'), hk), true, 'bannedSlap: 有抖動回饋');
    // 誤傷：桌上沒有鬼牌時蓋一張普通牌（policeMisfire 暫時設 1，確定走誤傷）
    await page.evaluate(() => {
      const BAR = window.__BAR + 1, C = (num, color, sym) => ({ num, color, sym, trap: false, fx: null, slapped: false, joker: false, step: BAR * 16 - 16 });
      for (const sd of [0, 1]) ['A', 'S', 'D', 'F'].forEach((id, i) => { match.place(sd, id, null, C(5 + i, 'RED', '●')); const t = trackOf(sd, id); if (t && sd === 0) renderDeal(t, { instant: true }); });
      window.__BAR = BAR; window.__mis = BA.SCENE_CFG.policeMisfire; BA.SCENE_CFG.policeMisfire = 1;
    });
    try { await act(page, 'police'); } finally { await page.evaluate(() => { BA.SCENE_CFG.policeMisfire = window.__mis; }); }
    const e2 = (await events(page, 'sceneBan'))[1];
    assert.ok(e2.misfire && e2.hits[0].length === 1, `ban: 誤傷一張普通牌（${JSON.stringify(e2)}）`);
    assert.deepEqual(await bannedIds(page), e2.hits[0], 'ban: 普通牌疊了印章');
    await page.waitForTimeout(300);
    const inkN = await stampInk(page, 0, e2.hits[0][0]);
    console.log(`  印章顏色（普通牌）：墨的內部 ${inkN.n} px、紅色比例 ${inkN.redFrac}、中位數 rgb(${inkN.median})`);
    assertRed(inkN, 'ban: 普通牌上的印章');
    assert.equal(await barHidden(page), true, 'ban: 誤傷也不顯示場景列');
    await shot(page, 'dystopia-ban-normal.png');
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
    await page.evaluate((id) => { match.input(0, { type: 'slap', track: id }, clockNow()); }, hk);
    assert.equal(await page.evaluate((id) => trackOf(0, id).topEl.classList.contains('banned-tap'), hk), false, 'reduced: 拍失效牌不加抖動');
    assert.deepEqual(errors, [], 'reduced: 無頁面錯誤');
  } finally { await g.close(); }
}

async function runReducedSetting() { // 遊戲內「減少動態」（profile.reducedMotion，系統沒開）：同樣全部不加動畫（sceneReduced）
  const g = await launchGame(DESKTOP, { url: URL0 });
  const { page, errors } = g;
  try {
    await setup(page);
    await page.evaluate(() => { profile.reducedMotion = true; });
    assert.equal(await page.evaluate(() => sceneReduced() && !document.body.classList.contains('reduced-motion') && !matchMedia('(prefers-reduced-motion: reduce)').matches), true, 'reducedSetting: 前提——只有遊戲內設定');
    await act(page, 'hack');
    const hk = (await events(page, 'sceneHack'))[0].track;
    // Task 8：感染的新牌只換牌面，不加入場動畫、游標不點
    const si = await dealInfected(page, 0, hk, (await page.evaluate(() => window.__BAR)) * 16 + 7, await page.evaluate(() => match.world.sceneInfect.untilStep));
    if (si !== null) {
      await frames(page, 2);
      const f = await page.evaluate((id) => { const el = trackOf(0, id).topEl, P = window.__sceneProps; return { hacked: el.classList.contains('hacked'), fx: el.classList.contains('hack-fx'), cursor: P ? P.stats.cursor : null, monitor: P ? P.stats.monitor : false }; }, hk);
      assert.deepEqual(f, { hacked: true, fx: false, cursor: null, monitor: false }, `reducedSetting: 感染牌只換牌面（${JSON.stringify(f)}）`);
    }
    console.log(`  reducedSetting：感染落點 ${si}`);
    await act(page, 'police');
    await page.evaluate((id) => { match.input(0, { type: 'slap', track: id }, clockNow()); }, hk);
    const r = await page.evaluate((id) => { const el = trackOf(0, id).topEl; return { fx: el.classList.contains('hack-fx'), drop: !!el.querySelector('canvas.stamp.drop'), tap: el.classList.contains('banned-tap'), stamp: !!el.querySelector('canvas.stamp') }; }, hk);
    assert.deepEqual(r, { fx: false, drop: false, tap: false, stamp: true }, `reducedSetting: ${JSON.stringify(r)}`);
    assert.deepEqual(errors, [], 'reducedSetting: 無頁面錯誤');
  } finally { await g.close(); }
}

async function runPve() {
  const g = await launchGame(DESKTOP, { url: URL0 + '&split=pve' });
  const { page, errors } = g;
  try {
    await setup(page, { pve: true });
    assert.equal(await page.evaluate(() => pveSplit()), true, 'pve: 分割畫面有開（否則 NOVA 軌的斷言沒有意義）');
    await act(page, 'hack');
    const e = (await events(page, 'sceneHack'))[0];
    assert.deepEqual(e.sides, [0, 1], 'pve: 雙方同一軌被駭');
    assert.deepEqual(await hackedIds(page, 0), [e.track], 'pve: 玩家側');
    assert.deepEqual(await hackedIds(page, 1), [e.track], 'pve: NOVA 軌同步');
    await act(page, 'police');
    assert.deepEqual(await bannedIds(page, 1), [e.track], 'pve: NOVA 軌同步蓋章');
    assert.equal(await barHidden(page), true, 'pve: 不顯示場景列');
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
    // 霓虹的預告場景列不變：送一個 scenePreview，場景列出現並顯示軌道
    await page.evaluate(() => { match.queue().length = 0; match.enqueue({ t: -1, type: 'scenePreview', bar: window.__BAR, tracks: ['A', 'S'], kind: 'car', route: null }); state.running = true; try { match.advance(clockNow()); } finally { state.running = false; } });
    await frames(page, 3);
    const bar = await page.evaluate(() => ({ hidden: $('#sceneBar').hidden, lanes: $('#sceneLanes').textContent }));
    assert.deepEqual(bar, { hidden: false, lanes: 'A・S 軌' }, `neon: 預告場景列照舊（${JSON.stringify(bar)}）`);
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

// 印章顏色在另外兩個介面主題（霓虹、靜謐）也要是鮮紅（主題 CSS 不能染色）；預設主題（躁動）在 ban 段落量
async function runStampThemes() {
  for (const theme of ['neon', 'white']) {
    const g = await launchGame(DESKTOP, { url: URL0, beforeGoto: (page) => page.addInitScript((th) => { try { localStorage.setItem('beat-attack-proto-v03', JSON.stringify({ theme: th })); } catch (_) { /* 無 storage */ } }, theme) });
    const { page, errors } = g;
    try {
      await setup(page);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), theme, `stampThemes: 主題是 ${theme}`);
      await act(page, 'hack');
      const hk = (await events(page, 'sceneHack'))[0].track;
      await act(page, 'police');
      await page.waitForTimeout(300);
      const inkH = await stampInk(page, 0, hk);
      await page.evaluate(() => {
        const BAR = window.__BAR + 1, C = (num) => ({ num, color: 'RED', sym: '●', trap: false, fx: null, slapped: false, joker: false, step: BAR * 16 - 16 });
        for (const sd of [0, 1]) ['A', 'S', 'D', 'F'].forEach((id, i) => { match.place(sd, id, null, C(5 + i)); if (sd === 0) renderDeal(trackOf(0, id), { instant: true }); });
        window.__BAR = BAR; window.__mis = BA.SCENE_CFG.policeMisfire; BA.SCENE_CFG.policeMisfire = 1;
      });
      try { await act(page, 'police'); } finally { await page.evaluate(() => { BA.SCENE_CFG.policeMisfire = window.__mis; }); }
      const e2 = (await events(page, 'sceneBan'))[1];
      await page.waitForTimeout(300);
      const inkN = await stampInk(page, 0, e2.hits[0][0]);
      console.log(`  印章顏色（${theme}）：駭客牌 紅色比例 ${inkH.redFrac}、中位數 rgb(${inkH.median})；普通牌 紅色比例 ${inkN.redFrac}、中位數 rgb(${inkN.median})`);
      assertRed(inkH, `stampThemes ${theme}: 駭客牌`); assertRed(inkN, `stampThemes ${theme}: 普通牌`);
      await shot(page, `dystopia-ban-${theme}.png`);
      assert.deepEqual(errors, [], `stampThemes ${theme}: 無頁面錯誤`);
    } finally { await g.close(); }
  }
}

// 幀時間（Task 5 門檻，BA_GPU=1 時才檢查）：開演 → 駭客生效（第 6 步）→ 道具收掉 → 開演 → 警察生效（第 8 步）→ 警帽淡出，含整段 3D 道具。
// 事件間隔照 practice 曲的步長（120 BPM，一步 0.125 秒）。門檻：平均 ≤ 16.8 ms、>25 ms 的幀 ≤ 1。
async function runPerf() {
  const out = [];
  for (const pve of [false, true]) {
    const g = await launchGame(DESKTOP, { url: URL0 + (pve ? '&split=pve' : '') });
    const { page, errors } = g;
    try {
      await setup(page, { pve });
      const props = await page.evaluate(() => !!window.__sceneProps);
      const S = await page.evaluate(() => STEP * 1000);
      await page.evaluate(() => { window.__iv = []; let last = performance.now(); const f = () => { const n = performance.now(); window.__iv.push(n - last); last = n; if (window.__iv.length < 100000) window.__ivId = requestAnimationFrame(f); }; window.__ivId = requestAnimationFrame(f); });
      // Task 8：涵蓋一整組——駭客生效後感染期間（螢幕常駐）落 3 張感染牌（雙方，各隔 1 秒），再警察開演、蓋章
      await page.evaluate(() => { // 駭客固定打在感染窗口內計畫落點最多的一軌（同 infect 段）
        const B = window.__BAR * 16, n = (id) => { let k = 0; for (let st = deck.nextSlotAfter(id, B + 6); st !== null && st < B + 40; st = deck.nextSlotAfter(id, st)) k++; return k; };
        const best = ['A', 'S', 'D', 'F'].sort((a, b) => n(b) - n(a))[0];
        [0, 1].forEach((sd) => ['A', 'S', 'D', 'F'].forEach((id) => { if (id !== best) match.sides[sd].tops[id].slapped = true; }));
      });
      await go(page, 'hack'); await page.waitForTimeout(6 * S); await act(page, 'hack'); await page.waitForTimeout(800);
      let nInf = 0;
      for (let k = 0; k < 3; k++) {
        nInf += await page.evaluate(() => {
          const I = match.world.sceneInfect; if (!I) return 0;
          for (let st = window.__BAR * 16 + 7 + (window.__infSt || 0); st < I.untilStep; st++) {
            let ev = [];
            try { for (const sd of [0, 1]) ev = ev.concat(match.dealNow(sd, I.track, st, clockNow(), clockNow()) || []); } catch (e) { return 0; } // 該軌之後沒有計畫落點
            flushDeals();
            if (ev.some((e) => e.infected)) { window.__infSt = st - window.__BAR * 16 - 7 + 1; return 1; }
          }
          return 0;
        });
        await page.waitForTimeout(1000);
      }
      await go(page, 'police'); await page.waitForTimeout(8 * S); await act(page, 'police'); await page.waitForTimeout(2200);
      if (process.env.BA_GPU) assert.ok(nInf >= 2, `perf: 感染牌至少落 2 張（${nInf}）`);
      const r = await page.evaluate(() => { cancelAnimationFrame(window.__ivId); const a = window.__iv.slice(1).sort((x, y) => x - y), n = a.length; return { n, avg: +(a.reduce((x, y) => x + y, 0) / n).toFixed(2), p95: +a[Math.floor(n * 0.95)].toFixed(1), max: +a[n - 1].toFixed(1), over25: a.filter((x) => x > 25).length }; });
      const line = `幀時間（${pve ? 'split=pve' : '單人'}，${props ? '有 3D 道具' : '沒有 3D 道具'}，駭客＋感染 ${nInf} 張＋警察 約 ${((6 + 8) * S / 1000 + 6.0).toFixed(1)} 秒）：平均 ${r.avg}ms、p95 ${r.p95}ms、最大 ${r.max}ms、>25ms ${r.over25} 幀／${r.n} 幀 ${process.env.BA_GPU ? '（BA_GPU=1 實機 GPU）' : '（無頭軟體繪圖，不代表實機）'}`;
      console.log('  ' + line); out.push(line);
      assert.deepEqual(errors, [], 'perf: 無頁面錯誤');
      if (process.env.BA_GPU) {
        assert.ok(props, 'perf: 實機 GPU 下 3D 道具要建立成功（否則量的不是道具）');
        assert.ok(r.avg <= 16.8 && r.over25 <= 1, `perf（${pve ? 'split=pve' : '單人'}）：平均 ${r.avg}ms（≤ 16.8）、>25ms ${r.over25} 幀（≤ 1）`);
      }
    } finally { await g.close(); }
  }
  return out;
}

// ---- Task 5：3D 道具 ----
const props = (page) => page.evaluate(() => { const P = window.__sceneProps; return P ? JSON.parse(JSON.stringify(P.stats)) : null; });
const cardCenter = (page, sd, id) => page.evaluate(({ sd, id }) => scenePropsRect(trackOf(sd, id).topEl), { sd, id });
const sfxCount = async (page, k) => (await sfxLog(page)).filter((x) => x === k).length;

async function runProps() {
  const g = await launchGame(DESKTOP, { url: URL0 });
  const { page, errors } = g;
  try {
    await setup(page);
    assert.ok(await page.evaluate(() => !!window.__sceneProps && window.__sceneProps.stats.ready), 'props: 3D 道具建立並預熱完成（需要 WebGL）');
    const S = await page.evaluate(() => STEP);
    // 道具的動畫只看音訊時鐘：這段用 clockOverride 手動推進時間（adv），斷言與畫面幀率無關（預設無頭軟體繪圖也能跑）
    await page.evaluate(() => { clockOverride = clockNow(); });
    const adv = async (sec) => { await page.evaluate((sec) => { clockOverride += sec; }, sec); await frames(page, 2); };
    // 駭客：開演 → 螢幕從左下淡入、游標從螢幕中心移到牌桌上方
    await go(page, 'hack');
    await adv(6 * S);
    let st = await props(page);
    assert.ok(st.monitor && st.screen === 'code', `props: 螢幕出現、跑程式碼（${JSON.stringify(st)}）`);
    assert.ok(st.cursor && !st.cursor.down, `props: 游標出現（${JSON.stringify(st.cursor)}）`);
    const lay = await page.evaluate(() => { const L = window.__sceneProps._debug.monLayout(), vr = viewport.getBoundingClientRect(); return { x: L.x, floor: L.floor, capFloor: L.capFloor, w: vr.width, h: vr.height }; });
    assert.ok(lay.x < lay.w * 0.35 && lay.floor > lay.h * 0.9, `props: 螢幕在左下（${JSON.stringify(lay)}）`);
    await act(page, 'hack');
    const e = (await events(page, 'sceneHack'))[0];
    await adv(0.03); // 裁決 RW4：一幀內跳到目標＋按下（flick ≤ 17 ms；若回到 70 ms 這裡會抓到）
    const c = await cardCenter(page, 0, e.track);
    st = await props(page);
    // 容差 10 px：駭客牌的 hackIn 動畫會左右位移 ≤ 7 px，游標瞄的是生效那一刻的位置
    assert.ok(st.cursor && st.cursor.down && Math.hypot(st.cursor.x - c.x, st.cursor.y - c.y) < 10, `props: 游標點在被駭的牌（游標 ${JSON.stringify(st.cursor)}／牌 ${JSON.stringify(c)}）`);
    assert.equal(st.screen, 'ok', 'props: 螢幕顯示 > inject OK');
    await shot(page, 'dystopia-hack-cursor.png');
    await adv(1.4);
    st = await props(page);
    // Task 8（§9.2 感染）：駭客命中後螢幕不再點完就收，保持顯示、程式碼持續跑到警察蓋章（infect 段落驗完整流程）
    assert.ok(st.monitor && st.screen === 'code' && st.infect && !st.infect.released, `props: 感染期間螢幕保持顯示（${JSON.stringify(st)}）`);
    // 沒有目標：螢幕 ACCESS DENIED
    await page.evaluate(() => { [0, 1].forEach((sd) => ['A', 'S', 'D', 'F'].forEach((id) => { const c = match.sides[sd].tops[id]; if (c) c.trap = true; })); window.__BAR++; });
    await go(page, 'hack'); await adv(0.5); await act(page, 'hack'); await adv(0.03);
    st = await props(page);
    assert.equal(st.screen, 'denied', `props: 沒有可改的牌 → ACCESS DENIED（${JSON.stringify(st)}）`);
    await shot(page, 'dystopia-hack-denied.png');
    await adv(1.4);
    await page.evaluate(() => { [0, 1].forEach((sd) => ['A', 'S', 'D', 'F'].forEach((id) => { const c = match.sides[sd].tops[id]; if (c) c.trap = false; })); });
    // 警察：開演 → 警帽從左上掉下；第 8 步前落地（落地悶響只播一次，由道具播）
    const thud0 = await sfxCount(page, 'copThud');
    await go(page, 'police');
    await adv(0.15);
    st = await props(page);
    assert.ok(st.cap && !st.capLanded && st.capY < lay.capFloor - 100, `props: 警帽從上方掉下（${JSON.stringify(st)}）`);
    await adv(8 * S - 0.15 - 0.02);
    st = await props(page);
    assert.ok(st.cap && st.capLanded, `props: 第 8 步前已落地（${JSON.stringify(st)}）`);
    assert.equal(await sfxCount(page, 'copThud') - thud0, 1, 'props: 落地悶響在落地那一刻播一次');
    await adv(0.02);
    await act(page, 'police');
    await frames(page, 3);
    assert.equal(await sfxCount(page, 'copThud') - thud0, 1, 'props: 蓋章時不重播落地悶響');
    const hk = e.track;
    assert.deepEqual(await bannedIds(page), [hk], 'props: 印章照蓋在駭客牌上');
    await adv(0.7);
    await page.waitForTimeout(250); // 印章落下動畫（CSS，160 ms）
    await shot(page, 'dystopia-cap-landed.png');
    st = await props(page);
    assert.ok(st.cap && Math.abs(st.capY - lay.capFloor) < 1, `props: 停在螢幕的位置（${JSON.stringify(st)}）`);
    await adv(1.6);
    st = await props(page);
    assert.ok(!st.cap, 'props: 警帽淡出');
    // 蓋章比落地早到（直接送 sceneAct）：帽子立刻落地、悶響播一次
    const thud1 = await sfxCount(page, 'copThud');
    await page.evaluate(() => { window.__BAR++; });
    await go(page, 'police'); await act(page, 'police'); await frames(page, 3);
    st = await props(page);
    assert.ok(st.cap && st.capLanded, `props: 蓋章先到 → 帽子直接落地（${JSON.stringify(st)}）`);
    assert.equal(await sfxCount(page, 'copThud') - thud1, 1, 'props: 悶響只播一次');
    // 有被駭的牌但拿不到牌的位置（pt null）：照樣顯示 inject OK，游標點在懸停點附近（不是 ACCESS DENIED）
    await page.evaluate(() => sceneReset());
    await page.evaluate(() => { window.__sceneProps.show('hack', 0, {}); }); await adv(0.5);
    await page.evaluate(() => { window.__sceneProps.hack('A', NaN, null); }); await adv(0.03);
    st = await props(page);
    assert.ok(st.screen === 'ok' && st.cursor && st.cursor.down, `props: 有目標但沒有位置 → 仍是 inject OK（${JSON.stringify(st)}）`);
    // 晚到的事件：起點對齊事件本來的時刻，但最多往回補半段掉落（補畫時仍看得到帽子在掉，不會一出現就在地上）
    await page.evaluate(() => sceneReset());
    await page.evaluate(() => { window.__sceneProps.show('police', 0, { at: clockNow() - 10 }); }); await adv(0.01);
    st = await props(page);
    assert.ok(st.cap && !st.capLanded && st.capY > 0, `props: 晚 10 秒的事件從半空開始掉（${JSON.stringify(st)}）`);
    await page.evaluate(() => { window.__sceneProps.show('police', 0, { at: clockNow() - 0.1 }); }); await adv(0);
    const yLate = (await props(page)).capY;
    await page.evaluate(() => { window.__sceneProps.show('police', 0, { at: clockNow() }); }); await adv(0);
    const yNow = (await props(page)).capY;
    assert.ok(yLate > yNow, `props: 晚 0.1 秒的事件補上那 0.1 秒（${yNow} → ${yLate}）`);
    // 換曲（resetRun → sceneReset）／回主選單（stopAll）：清掉
    await page.evaluate(() => sceneReset());
    st = await props(page);
    assert.ok(!st.cap && !st.monitor, 'props: sceneReset 清掉道具');
    // 暫停：用真的音訊時鐘。先暫停 AudioContext 再開演，畫面停在起點；繼續後才往下掉
    await page.evaluate(() => { clockOverride = null; });
    await page.evaluate(() => audio.ctx.suspend());
    await page.evaluate(() => { window.__BAR++; }); await go(page, 'police'); await frames(page, 3);
    const y1 = (await props(page)).capY; await page.waitForTimeout(300); await frames(page, 2); const y2 = (await props(page)).capY;
    assert.ok(Number.isFinite(y1) && y1 === y2, `props: 暫停時警帽不動（${y1} → ${y2}）`);
    await page.evaluate(() => audio.ctx.resume()); await page.waitForTimeout(200); await frames(page, 2);
    const y3 = (await props(page)).capY;
    assert.ok(y3 > y1, `props: 繼續後往下掉（${y1} → ${y3}）`);
    await page.evaluate(() => stopAll()); await frames(page, 3);
    st = await props(page);
    assert.ok(!st.cap && !st.monitor, 'props: 回主選單（stopAll）清掉道具');
    assert.deepEqual(errors, [], 'props: 無頁面錯誤');
  } finally { await g.close(); }
}

// Task 8（§9.2）：感染期間螢幕常駐、每張新感染的牌游標一幀內點一下；別條軌不點；警察蓋章時螢幕淡出。
// 規則凍結（setup），落牌用 match.dealNow 走真的 deal()／NOVA onDeal（引擎判定感染），再 flushDeals 畫出來。
// 找一個「落下來會被感染」的步：從 from 起逐步試，看引擎事件有沒有 infected（同 Node 測試的 plain()）
const dealInfected = (page, sd, id, from, until) => page.evaluate(({ sd, id, from, until }) => {
  for (let st = from; st < until; st++) {
    let ev;
    try { ev = match.dealNow(sd, id, st, clockNow(), clockNow()) || []; } catch (e) { return null; } // 該軌之後沒有計畫落點
    flushDeals();
    if (ev.some((e) => (e.type === 'deal' || e.type === 'aiDeal') && e.infected)) return st;
  }
  return null;
}, { sd, id, from, until });
async function runInfect() {
  for (const pve of [false, true]) {
    const g = await launchGame(DESKTOP, { url: URL0 + (pve ? '&split=pve' : '') });
    const { page, errors } = g;
    const tag = pve ? 'infect(pve)' : 'infect';
    try {
      await setup(page, { pve });
      assert.ok(await page.evaluate(() => !!window.__sceneProps && window.__sceneProps.stats.ready), `${tag}: 3D 道具建立（需要 WebGL）`);
      const S = await page.evaluate(() => STEP);
      await page.evaluate(() => { clockOverride = clockNow(); });
      const adv = async (sec) => { await page.evaluate((sec) => { clockOverride += sec; }, sec); await frames(page, 2); };
      // 駭客目標是亂數：先挑感染窗口內計畫落點最多的一軌，其他軌頂牌標成已拍（不可駭），讓目標固定在這軌
      await page.evaluate(() => {
        const B = window.__BAR * 16, n = (id) => { let k = 0; for (let st = deck.nextSlotAfter(id, B + 6); st !== null && st < B + 40; st = deck.nextSlotAfter(id, st)) k++; return k; };
        const best = ['A', 'S', 'D', 'F'].sort((a, b) => n(b) - n(a))[0];
        [0, 1].forEach((sd) => ['A', 'S', 'D', 'F'].forEach((id) => { if (id !== best) match.sides[sd].tops[id].slapped = true; }));
      });
      await go(page, 'hack'); await adv(6 * S); await act(page, 'hack'); await adv(0.03);
      const e = (await events(page, 'sceneHack'))[0], hk = e.track;
      const until = await page.evaluate(() => match.world.sceneInfect && match.world.sceneInfect.untilStep);
      assert.ok(hk && until, `${tag}: 前提——駭客命中、引擎進入感染（${hk}／${until}）`);
      await adv(1.4);
      let st = await props(page);
      assert.ok(st.monitor && st.screen === 'code' && st.infect && st.infect.clicks === 0, `${tag}: 點完後螢幕保持顯示、程式碼持續跑（${JSON.stringify(st)}）`);
      // 玩家側新感染牌：駭客牌面＋入場動畫，游標一幀內點到
      const BAR = await page.evaluate(() => window.__BAR);
      const s1 = await dealInfected(page, 0, hk, BAR * 16 + 7, until);
      assert.ok(s1 !== null, `${tag}: 找得到會被感染的落點`);
      await adv(0.03);
      const face = await page.evaluate((id) => { const el = trackOf(0, id).topEl; return { hacked: el.classList.contains('hacked'), fx: el.classList.contains('hack-fx'), img: (el.querySelector('.hacker-img') || { getAttribute: () => '' }).getAttribute('src') }; }, hk);
      assert.ok(face.hacked && face.fx && face.img.endsWith('hacker-mask.png'), `${tag}: 新牌是駭客牌面（${JSON.stringify(face)}）`);
      let c = await cardCenter(page, 0, hk);
      st = await props(page);
      assert.ok(st.cursor && st.cursor.down && Math.hypot(st.cursor.x - c.x, st.cursor.y - c.y) < 10 && st.infect.clicks === 1, `${tag}: 游標點在新感染的牌（游標 ${JSON.stringify(st.cursor)}／牌 ${JSON.stringify(c)}／${JSON.stringify(st.infect)}）`);
      assert.equal(st.screen, 'ok', `${tag}: 點下時螢幕顯示 > inject OK`);
      if (!pve) { await page.waitForTimeout(650); await shot(page, 'dystopia-infect.png'); } // 等 hackIn（CSS，0.6 s）播完再截；道具的時間被 clockOverride 停住，游標仍是點下的那一幀
      const ch = (await chips(page)).find((x) => x.id === hk);
      if (!pve) assert.ok(ch && ch.hacked, `${tag}: NOVA 小面板的新牌也是駭客牌（${JSON.stringify(ch)}）`);
      else assert.deepEqual(await hackedIds(page, 1), [hk], `${tag}: NOVA 牌桌的新牌也是駭客牌`);
      // 重繪（逾期補畫）不重播入場動畫
      await page.evaluate((id) => renderDeal(trackOf(0, id), { instant: true }), hk);
      assert.equal(await page.evaluate((id) => trackOf(0, id).topEl.classList.contains('hack-fx'), hk), false, `${tag}: 重繪不再加 hack-fx`);
      // 別條軌落牌：不感染、不點
      const other = ['A', 'S', 'D', 'F'].find((id) => id !== hk);
      await page.evaluate(({ id, st }) => { match.dealNow(0, id, st, clockNow(), clockNow()); flushDeals(); }, { id: other, st: s1 + 1 });
      await adv(0.03);
      st = await props(page);
      assert.equal(st.infect.clicks, 1, `${tag}: 別條軌的新牌不點（${JSON.stringify(st.infect)}）`);
      assert.equal(await page.evaluate((id) => trackOf(0, id).topEl.classList.contains('hacked'), other), false, `${tag}: 別條軌不是駭客牌`);
      await adv(1.0);
      st = await props(page);
      assert.equal(st.screen, 'code', `${tag}: 點完一段時間後回到捲動的程式碼`);
      // 第二張（下一小節）：同一步雙方都感染 → 只點一次（玩家側）
      const s2 = await dealInfected(page, 0, hk, s1 + 1, until);
      assert.ok(s2 !== null, `${tag}: 找得到第二個會被感染的落點`);
      {
        await page.evaluate(({ id, st }) => { match.dealNow(1, id, st, clockNow(), clockNow()); flushDeals(); }, { id: hk, st: s2 });
        await adv(0.03);
        c = await cardCenter(page, 0, hk); st = await props(page);
        assert.ok(st.infect.clicks === 2 && st.cursor && Math.hypot(st.cursor.x - c.x, st.cursor.y - c.y) < 10, `${tag}: 第二張也點、同一步 NOVA 不重複點（${JSON.stringify(st)}）`);
      }
      // 只有 NOVA 感染（例如玩家在時停）：點 NOVA 那一張（分割畫面的牌／小面板的 chip）
      const s3 = await dealInfected(page, 1, hk, (s2 ?? s1) + 1, until);
      if (s3 !== null) {
        await adv(0.03);
        const tgt = await page.evaluate(({ pve, id }) => (pve ? scenePropsRect(trackOf(1, id).topEl) : scenePropsRect(document.querySelectorAll('#rvTops .chip')[activeTracks().findIndex((t) => t.id === id)])), { pve, id: hk });
        st = await props(page);
        assert.ok(st.cursor && Math.hypot(st.cursor.x - tgt.x, st.cursor.y - tgt.y) < 10, `${tag}: 只有 NOVA 感染時點 NOVA 的牌（游標 ${JSON.stringify(st.cursor)}／目標 ${JSON.stringify(tgt)}）`);
      }
      console.log(`  ${tag}：感染落點 玩家 ${s1}、雙方同步 ${s2}、只有 NOVA ${s3}（感染到 ${until} 步）`);
      // 警察開演：螢幕還在（警察 bar 的前 8 步仍在感染）；蓋章 → 螢幕淡出，警帽照常
      await go(page, 'police'); await adv(8 * S);
      st = await props(page);
      assert.ok(st.monitor && st.cap && st.infect && !st.infect.released, `${tag}: 警察開演到蓋章前螢幕還在（${JSON.stringify(st)}）`);
      await act(page, 'police'); await frames(page, 2);
      assert.equal(await page.evaluate(() => 'sceneInfect' in match.world), false, `${tag}: 前提——引擎結束感染`);
      await adv(0.5);
      st = await props(page);
      assert.ok(!st.monitor && st.cap, `${tag}: 蓋章後螢幕關閉、警帽還在（${JSON.stringify(st)}）`);
      assert.deepEqual(errors, [], `${tag}: 無頁面錯誤`);
    } finally { await g.close(); }
  }
}

// 退回：WebGL 不可用（只擋 #sceneProps3d 的 getContext，背景 3D 照常）／模型載不到 → 沒有 3D 道具、沒有錯誤，牌面、印章、音效照常
async function runFallback(name, beforeGoto) {
  const g = await launchGame(DESKTOP, { url: URL0, beforeGoto });
  const { page, errors } = g;
  try {
    await setup(page);
    assert.equal(await page.evaluate(() => window.__sceneProps), null, `${name}: 沒有 3D 道具`);
    await go(page, 'hack'); await act(page, 'hack');
    const hk = (await events(page, 'sceneHack'))[0].track;
    assert.deepEqual(await hackedIds(page), [hk], `${name}: 牌面照換成駭客牌`);
    await go(page, 'police'); await act(page, 'police');
    assert.deepEqual(await bannedIds(page), [hk], `${name}: 印章照蓋`);
    const sf = await sfxLog(page);
    assert.ok(sf.includes('hackClick') && sf.includes('copFall') && sf.filter((k) => k === 'copThud').length === 1 && sf.includes('stampHit'), `${name}: 音效照播（${sf.join(',')}）`);
    assert.deepEqual(errors, [], `${name}: 無頁面錯誤`);
  } finally { await g.close(); }
}
const runNoWebGL = () => runFallback('noWebGL', (page) => page.addInitScript(() => {
  const og = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...a) { return this.id === 'sceneProps3d' && /webgl/.test(type) ? null : og.call(this, type, ...a); };
}));
const runModelFail = () => runFallback('modelFail', (page) => page.route('**/assets/models/prop-*.js', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: '/* 模擬模型損壞：沒有 BA.propModels */' })));

// 減少動態：不建 3D 道具（牌面、音效照常由 reduced 段落驗）
async function runPropsReduced() {
  const g = await launchGame(DESKTOP, { url: URL0, beforeGoto: (page) => page.emulateMedia({ reducedMotion: 'reduce' }) });
  const { page, errors } = g;
  try {
    await setup(page);
    assert.equal(await page.evaluate(() => window.__sceneProps), null, 'propsReduced: 減少動態不建 3D 道具');
    await go(page, 'police'); await act(page, 'police');
    assert.equal((await sfxLog(page)).filter((k) => k === 'copThud').length, 1, 'propsReduced: 落地悶響照播一次');
    assert.deepEqual(errors, [], 'propsReduced: 無頁面錯誤');
  } finally { await g.close(); }
}

// Tasks 1–4 審查補測：駭客後 0.3 秒內蓋章（被換掉的舊元素的 hackIn hue-rotate 還在播的時段）→ 新元素不帶 hack-fx、印章仍是鮮紅
async function runHackThenBan() {
  const g = await launchGame(DESKTOP, { url: URL0 });
  const { page, errors } = g;
  try {
    await setup(page);
    await act(page, 'hack');
    const t0 = Date.now();
    const hk = (await events(page, 'sceneHack'))[0].track;
    assert.equal(await page.evaluate((id) => trackOf(0, id).topEl.classList.contains('hack-fx'), hk), true, 'hackThenBan: 前提——駭客牌在播 hack-fx');
    await page.waitForTimeout(80);
    await act(page, 'police');
    const dt = Date.now() - t0;
    // 時間門檻只在 BA_GPU=1 檢查（預設無頭軟體繪圖一幀 0.5～1.5 秒，page.evaluate 本身就會超過）；新元素沒有 hack-fx 這項不受影響
    if (process.env.BA_GPU) assert.ok(dt < 300, `hackThenBan: 蓋章在駭客後 ${dt} ms（< 300）`);
    const r = await page.evaluate((id) => { const el = trackOf(0, id).topEl; return { fx: el.classList.contains('hack-fx'), stamp: !!el.querySelector('canvas.stamp'), anim: getComputedStyle(el.querySelector('.face')).animationName }; }, hk);
    assert.deepEqual([r.fx, r.stamp], [false, true], `hackThenBan: 新元素沒有 hack-fx、有印章（${JSON.stringify(r)}）`);
    await page.waitForTimeout(180); // 印章落下動畫 160 ms
    const ink = await stampInk(page, 0, hk, { keepAnim: true });
    const dInk = Date.now() - t0;
    console.log(`  印章顏色（駭客後 ${dInk} ms 內量）：墨的內部 ${ink.n} px、紅色比例 ${ink.redFrac}、中位數 rgb(${ink.median})；face 動畫 ${r.anim}`);
    if (process.env.BA_GPU) assert.ok(dInk < 600, `hackThenBan: 量測在 hackIn（0.6 s）期間內（${dInk} ms）`);
    assertRed(ink, 'hackThenBan: 駭客後立刻蓋的印章');
    assert.deepEqual(errors, [], 'hackThenBan: 無頁面錯誤');
  } finally { await g.close(); }
}

const RUNS = { hack: runHack, ban: runBan, reduced: runReduced, reducedSetting: runReducedSetting, stampThemes: runStampThemes, pve: runPve, neonUnchanged: runNeonUnchanged, meta: runMeta,
  props: runProps, infect: runInfect, noWebGL: runNoWebGL, modelFail: runModelFail, propsReduced: runPropsReduced, hackThenBan: runHackThenBan, perf: runPerf };
const only = (process.env.BA_ONLY || '').split(',').filter(Boolean);
for (const [k, f] of Object.entries(RUNS)) {
  if (only.length && !only.includes(k)) continue;
  await f();
  console.log(`${k} OK`);
}
console.log('scene-dystopia：' + (only.length ? only.join(',') : '全部') + ' 通過；截圖在 ' + OUT_DIR);
