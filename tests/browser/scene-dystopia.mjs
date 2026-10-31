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
async function stampInk(page, sd, id) {
  const r = await page.evaluate(({ sd, id }) => {
    const el = trackOf(sd, id).topEl, cv = el.querySelector('canvas.stamp');
    el.querySelector('.face').style.animation = 'none'; // 停掉撕裂動畫（clip-path／位移），兩張截圖才對得上
    const q = cv.getBoundingClientRect();
    return { x: Math.floor(q.x), y: Math.floor(q.y), width: Math.ceil(q.width), height: Math.ceil(q.height) };
  }, { sd, id });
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

// 幀時間（量測，不設門檻；3D 道具在 Task 5 才加，門檻也在那時）：開演 → 駭客 → 警察蓋章後 1 秒的 rAF 間隔
async function runPerf() {
  for (const pve of [false, true]) {
    const g = await launchGame(DESKTOP, { url: URL0 + (pve ? '&split=pve' : '') });
    const { page, errors } = g;
    try {
      await setup(page, { pve });
      await page.evaluate(() => { window.__iv = []; let last = performance.now(); const f = () => { const n = performance.now(); window.__iv.push(n - last); last = n; if (window.__iv.length < 100000) window.__ivId = requestAnimationFrame(f); }; window.__ivId = requestAnimationFrame(f); });
      await go(page, 'hack'); await page.waitForTimeout(400); await act(page, 'hack'); await page.waitForTimeout(900);
      await go(page, 'police'); await page.waitForTimeout(500); await act(page, 'police'); await page.waitForTimeout(1000);
      const r = await page.evaluate(() => { cancelAnimationFrame(window.__ivId); const a = window.__iv.slice(1).sort((x, y) => x - y), n = a.length; return { n, avg: +(a.reduce((x, y) => x + y, 0) / n).toFixed(2), p95: +a[Math.floor(n * 0.95)].toFixed(1), max: +a[n - 1].toFixed(1), over25: a.filter((x) => x > 25).length }; });
      console.log(`  幀時間（${pve ? 'split=pve' : '單人'}，駭客＋警察 約 2.8 秒）：平均 ${r.avg}ms、p95 ${r.p95}ms、最大 ${r.max}ms、>25ms ${r.over25} 幀／${r.n} 幀 ${process.env.BA_GPU ? '（BA_GPU=1 實機 GPU）' : '（無頭軟體繪圖，不代表實機）'}`);
      assert.deepEqual(errors, [], 'perf: 無頁面錯誤');
    } finally { await g.close(); }
  }
}

const RUNS = { hack: runHack, ban: runBan, reduced: runReduced, reducedSetting: runReducedSetting, stampThemes: runStampThemes, pve: runPve, neonUnchanged: runNeonUnchanged, meta: runMeta, perf: runPerf };
const only = (process.env.BA_ONLY || '').split(',').filter(Boolean);
for (const [k, f] of Object.entries(RUNS)) {
  if (only.length && !only.includes(k)) continue;
  await f();
  console.log(`${k} OK`);
}
console.log('scene-dystopia：' + (only.length ? only.join(',') : '全部') + ' 通過；截圖在 ' + OUT_DIR);
