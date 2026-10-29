// W8：本地雙人（A 型）——準備畫面（按鍵測試、準備）、開局、鏡像發牌、P1／P2 鍵位、互放干擾卡、
// 左右／上下分割、手把、雙人結算不寫存檔、回到單人局後一切照舊。截圖：/tmp/w8-*.png（或 W8_SHOT_DIR）。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const SHOT = process.env.W8_SHOT_DIR || '/tmp';
const g = await launchGame(DESKTOP);
const page = g.page;
const wait = (ms) => page.waitForTimeout(ms);
try {
  // ---- 選單入口 → 準備畫面 ----
  await page.evaluate(() => { profile.tut1 = true; profile.tut2 = true; profile.starter = true; renderMenu(); });
  await page.waitForSelector('#m2P', { state: 'visible' });
  const saveBefore = await page.evaluate(() => localStorage.getItem('beat-attack-proto-v03'));
  await page.click('#m2P');
  await page.waitForSelector('#twoP', { state: 'visible' });
  const caps = await page.evaluate(() => ({ p1: document.querySelectorAll('#tpP1 .k').length, p2: document.querySelectorAll('#tpP2 .k').length, songs: document.querySelectorAll('#tpSong option').length }));
  assert.equal(caps.p1, 8, 'P1 key caps: 4 tracks + harmony + 3 abilities');
  assert.equal(caps.p2, 8, 'P2 key caps');
  assert.ok(caps.songs > 0, 'song list');

  // 按鍵測試：同時按住兩邊的鍵 → 兩邊的鍵帽都亮；放開就暗
  await page.keyboard.down('KeyA'); await page.keyboard.down('KeyJ'); await page.keyboard.down('KeyS');
  const lit = await page.evaluate(() => [...document.querySelectorAll('#twoP .k.on')].map((k) => k.dataset.code).sort());
  assert.deepEqual(lit, ['KeyA', 'KeyJ', 'KeyS']);
  await page.keyboard.up('KeyA'); await page.keyboard.up('KeyJ'); await page.keyboard.up('KeyS');
  assert.equal(await page.evaluate(() => document.querySelectorAll('#twoP .k.on').length), 0);

  // 分割方向：預設左右；切上下再切回，存在 localStorage（裝置設定）
  await page.click('#twoP .tp-split [data-split="tb"]');
  assert.equal(await page.evaluate(() => [state.split, localStorage.getItem('ba.split2p')].join()), 'tb,tb');
  await page.click('#twoP .tp-split [data-split="lr"]');
  assert.equal(await page.evaluate(() => state.split), 'lr');
  await page.screenshot({ path: `${SHOT}/w8-setup.png` });

  // ---- 雙方準備（P1 Space、P2 Enter）→ 開局 ----
  await page.keyboard.press('Space');
  assert.equal(await page.evaluate(() => state.running), false, 'one player ready is not enough');
  assert.equal(await page.evaluate(() => document.querySelector('#tpP1').classList.contains('ready')), true);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => state.running && state.kind === 'pvp');
  const boot = await page.evaluate(() => ({
    twoP: match.twoPlayer, k1: match.sides[1].kind, ai: match.ai, cls: document.body.className,
    half2: !document.getElementById('half2').hidden, rival: getComputedStyle(document.getElementById('rival')).display,
    l1: match.sides[0].loadout, l2: match.sides[1].loadout, lv1: Object.keys(match.sides[0].levels || {}).length, growth: match.sides[0].growth || null,
  }));
  assert.equal(boot.twoP, true); assert.equal(boot.k1, 'human'); assert.equal(boot.ai, null);
  assert.match(boot.cls, /two-p/); assert.match(boot.cls, /split-lr/);
  assert.equal(boot.half2, true); assert.equal(boot.rival, 'none', 'no NOVA panel in 2P');
  assert.deepEqual(boot.l2, ['FORESIGHT', 'ABSORB', 'FOG'], 'P2 uses STARTERS');
  assert.equal(boot.lv1, 0, 'no card levels in 2P'); assert.equal(boot.growth, null, 'no PvE growth in 2P');

  // ---- 鏡像發牌：兩方牌桌都有牌，基礎牌相同 ----
  await page.waitForFunction(() => tracks2.some((t) => t.topEl) && tracks.some((t) => t.topEl), null, { timeout: 15000 });
  const mirror = await page.evaluate(() => activeTracks(0).filter((t) => match.sides[0].tops[t.id] && match.sides[1].tops[t.id])
    .map((t) => match.sides[0].tops[t.id].base === match.sides[1].tops[t.id].base));
  assert.ok(mirror.length > 0 && mirror.every(Boolean), 'same base cards on both tables');
  const geo = await page.evaluate(() => {
    const vr = viewport.getBoundingClientRect(), mid = vr.left + vr.width / 2;
    const xs = (trs) => trs.filter((t) => t.topEl).map((t) => { const r = t.el.getBoundingClientRect(); return r.left + r.width / 2; });
    return { p1: xs(activeTracks(0)), p2: xs(activeTracks(1)), mid };
  });
  assert.ok(geo.p1.every((x) => x < geo.mid), `P1 table on the left half: ${geo.p1} < ${geo.mid}`);
  assert.ok(geo.p2.every((x) => x > geo.mid), `P2 table on the right half: ${geo.p2} > ${geo.mid}`);
  await page.screenshot({ path: `${SHOT}/w8-lr.png` });

  // ---- P2 鍵位只動 P2 的牌 ----
  const slapTest = await page.evaluate(async () => {
    const id = activeTracks(1).find((t) => match.sides[1].tops[t.id] && !match.sides[1].tops[t.id].slapped && match.sides[0].tops[t.id] && !match.sides[0].tops[t.id].slapped);
    if (!id) return null;
    const code = Object.entries(BA.input.KEYS_2P).find(([, a]) => a.pid === 1 && a.type === 'slap' && a.track === id.id)[0];
    return { id: id.id, code };
  });
  assert.ok(slapTest, 'a fresh card on both tables');
  await page.keyboard.press(slapTest.code);
  const after = await page.evaluate((id) => ({ p2: match.sides[1].tops[id].slapped, p1: match.sides[0].tops[id].slapped, cls: trackOf(1, id).topEl.classList.contains('slapped') }), slapTest.id);
  assert.equal(after.p2, true, 'P2 card slapped'); assert.equal(after.p1, false, 'P1 card untouched'); assert.equal(after.cls, true, 'P2 card rendered slapped');

  // ---- 能力鍵：P1 E＝霧化（排到下一小節）、P2 O＝霧化；HUD 反映能量 ----
  await page.evaluate(() => { match.sides[0].energy = 100; match.sides[1].energy = 100; updateHud(); });
  await page.keyboard.press('KeyE');
  const q1 = await page.evaluate(() => match.sides[0].castQ && [match.sides[0].castQ.id, match.sides[0].energy]);
  assert.deepEqual(q1, ['FOG', 100 - 25]);
  await page.waitForFunction(() => !match.sides[0].castQ, null, { timeout: 10000 });
  const fog = await page.evaluate(() => ({ p2: curStep() < match.sides[1].fogUntil, p1: curStep() < match.sides[0].fogUntil, cam2: camera2.classList.contains('fogged'), pills2: document.getElementById('pills2').textContent }));
  assert.equal(fog.p2, true, 'FOG landed on P2'); assert.equal(fog.p1, false);
  await wait(100);
  assert.equal(await page.evaluate(() => camera2.classList.contains('fogged')), true, 'P2 camera fogged');
  assert.match(await page.evaluate(() => document.getElementById('pills2').textContent), /霧化/);
  const hud2 = await page.evaluate(() => ({ score: +document.getElementById('p2Score').textContent, s: match.sides[1].score, abil: document.querySelectorAll('#dock2 .abil').length }));
  assert.equal(hud2.score, hud2.s, 'P2 HUD shows P2 score'); assert.equal(hud2.abil, 3);

  // ---- 對稱 HUD（左右分割）：兩條操作列等寬、各在中線一側；數值列 P1 在左、P2 在右 ----
  const sym = await page.evaluate(() => {
    const R = (s) => document.querySelector(s).getBoundingClientRect(), mid = viewport.getBoundingClientRect().left + viewport.getBoundingClientRect().width / 2;
    return { d1: R('#dock'), d2: R('#dock2'), h1: R('#hud .hud-l'), h2: R('#hudP2'), mid, keys: [...document.querySelectorAll('#dock2 .abil kbd')].map((k) => k.textContent) };
  });
  assert.ok(Math.abs(sym.d1.width - sym.d2.width) <= 2, `docks same width: ${sym.d1.width} vs ${sym.d2.width}`);
  assert.ok(sym.d1.right <= sym.mid + 1 && sym.d2.left >= sym.mid - 1, 'P1 dock left of midline, P2 dock right');
  assert.equal(Math.round(sym.d1.top), Math.round(sym.d2.top), 'docks on the same row');
  assert.ok(sym.h1.right < sym.mid && sym.h2.left > sym.mid, 'P1 stats left, P2 stats right');
  assert.deepEqual(sym.keys, ['U', 'I', 'O'], 'P2 dock shows P2 keys');

  // ---- 各自的疊層燈；法則橫條一條、置中在操作列上方；雜訊類渲染關閉 ----
  const lay = await page.evaluate(() => {
    const th = BA.CONFIG.layers.thresholds;
    match.sides[0].layerMeter = 0; match.sides[1].layerMeter = th[th.length - 1]; syncLayers();
    const rb = document.getElementById('lawRibbon').getBoundingClientRect(), d = document.getElementById('dock').getBoundingClientRect(), vr = viewport.getBoundingClientRect();
    return { p1: document.querySelectorAll('#pips .pip.on').length, p2: document.querySelectorAll('#pips2 .pip.on').length,
      ribX: rb.left + rb.width / 2, mid: vr.left + vr.width / 2, ribBelowDock: rb.bottom <= d.top,
      grain: getComputedStyle(document.body, '::before').display, scan: getComputedStyle(document.body, '::after').display,
      calm: bg3d && bg3d._glitch ? bg3d._glitch.state().calm : 'no-bg3d' };
  });
  assert.equal(lay.p1, 0, 'P1 pips show P1 layers'); assert.equal(lay.p2, 5, 'P2 pips show P2 layers');
  assert.ok(Math.abs(lay.ribX - lay.mid) <= 2 && lay.ribBelowDock, 'law ribbon centered above the docks');
  assert.equal(lay.grain, 'none'); assert.equal(lay.scan, 'none');
  if (lay.calm !== 'no-bg3d') assert.equal(lay.calm, true, '10 s full-screen glitch off in 2P');
  await page.evaluate(() => { match.sides[0].layerMeter = 0; match.sides[1].layerMeter = 0; syncLayers(); });
  // P2 的時停結束：光效閃 P2 自己的層燈，不閃 P1 的
  const ts = await page.evaluate(() => { twoPEvent({ type: 'timestopEnd', side: 1 }, 1); return { p2: document.getElementById('pips2').classList.contains('ts-end'), p1: document.getElementById('pips').classList.contains('ts-end') }; });
  assert.deepEqual(ts, { p2: true, p1: false }, 'P2 timestop end flashes P2 pips only');

  // ---- 觸控：點 P2 的能力卡＝P2 施放（不動 P1） ----
  const tap = await page.evaluate(async () => {
    const i = match.sides[1].loadout.indexOf('FOG');
    match.sides[0].energy = 100; match.sides[1].energy = 100; match.sides[0].castQ = null;
    const e1 = match.sides[0].energy;
    document.getElementById(`p2ab${i}`).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    return { q2: match.sides[1].castQ && match.sides[1].castQ.id, q1: match.sides[0].castQ, e1: match.sides[0].energy === e1 };
  });
  assert.equal(tap.q2, 'FOG', 'tapping P2 card queues P2 cast'); assert.equal(tap.q1, null); assert.equal(tap.e1, true);
  await page.waitForFunction(() => !match.sides[1].castQ, null, { timeout: 10000 });

  // ---- 手把：一支手把＝P1（單一手把時依序分配） ----
  const padOk = await page.evaluate(async (limitMs) => {
    const id = activeTracks(0).find((t) => match.sides[0].tops[t.id] && !match.sides[0].tops[t.id].slapped);
    if (!id) return 'no card';
    const btn = { A: 2, S: 0, D: 1, F: 3 }[id.id];
    const mk = () => ({ buttons: Array.from({ length: 17 }, (_, b) => ({ pressed: b === btn, value: b === btn ? 1 : 0 })) });
    // 拍牌計數（不含漏拍：漏拍會在發牌時自己增加）。手把只該增加 P1 的，P2 的不能動。
    const cnt = (S) => S.hits + S.wrongs + S.traps + S.lates;
    const c1 = cnt(match.sides[0]), c2 = cnt(match.sides[1]);
    navigator.getGamepads = () => [mk()];
    // 手把由 25 ms 的計時器輪詢；低幀率環境不保證 80 ms 內輪到，改成等到 P1 的計數增加（有逾時）
    const t0 = performance.now();
    while (cnt(match.sides[0]) === c1 && performance.now() - t0 < limitMs) await new Promise((r) => setTimeout(r, 20));
    navigator.getGamepads = () => [];
    const d1 = cnt(match.sides[0]) - c1, d2 = cnt(match.sides[1]) - c2;
    return d1 === 1 && d2 === 0 ? 'ok' : `P1 +${d1}, P2 +${d2}`;
  }, T(5000));
  assert.equal(padOk, 'ok', 'gamepad face button slaps P1 track');

  // ---- 上下分割：P1 在上、P2 在下 ----
  await page.evaluate(() => { state.split = 'tb'; setTwoPMode(false); setTwoPMode(true); applyLayout(); });
  await wait(200);
  const tb = await page.evaluate(() => {
    const vr = viewport.getBoundingClientRect(), mid = vr.top + vr.height / 2;
    const ys = (trs) => trs.filter((t) => t.topEl).map((t) => { const r = t.topEl.getBoundingClientRect(); return r.top + r.height / 2; });
    return { p1: ys(activeTracks(0)), p2: ys(activeTracks(1)), mid, cls: document.body.className };
  });
  assert.match(tb.cls, /split-tb/);
  assert.ok(tb.p1.every((y) => y < tb.mid), `P1 on top: ${tb.p1} < ${tb.mid}`);
  assert.ok(tb.p2.every((y) => y > tb.mid), `P2 at bottom: ${tb.p2} > ${tb.mid}`);
  // 上下分割：P1 操作列在中線上方（不蓋 P1 的牌）、P2 數值列在中線下方、P2 操作列在最下方
  const tbBars = await page.evaluate(async () => {
    // HUD 高度變動後的中線由 ResizeObserver 更新；切分割時 #viewport 還有 1～2px 的版面位移，固定等 2 幀會量到位移一半（間歇失敗），
    // 所以等 #viewport 的上緣與高度連續 5 幀不變（最多 3 秒）。
    let last = '', same = 0;
    for (let i = 0; i < 180 && same < 5; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      const r0 = viewport.getBoundingClientRect(), key = `${r0.top}|${r0.height}|${document.querySelector('#dock').offsetHeight}`;
      same = key === last ? same + 1 : 0; last = key;
    }
    const vr = viewport.getBoundingClientRect(), mid = vr.top + vr.height / 2, R = (s) => document.querySelector(s).getBoundingClientRect();
    const p1Bottom = Math.max(...activeTracks(0).filter((t) => t.topEl).map((t) => t.topEl.getBoundingClientRect().bottom));
    return { mid, d1: R('#dock'), h2: R('#hudP2'), d2: R('#dock2'), p1Bottom };
  });
  assert.ok(Math.abs(tbBars.d1.bottom - tbBars.mid) <= 2, `P1 dock ends at midline: ${tbBars.d1.bottom} vs ${tbBars.mid}`);
  assert.ok(Math.abs(tbBars.h2.top - tbBars.mid) <= 2, `P2 stats start at midline: ${tbBars.h2.top} vs ${tbBars.mid}`);
  assert.ok(tbBars.p1Bottom <= tbBars.d1.top, `P1 cards above P1 dock: ${tbBars.p1Bottom} <= ${tbBars.d1.top}`);
  assert.ok(tbBars.d2.top >= tbBars.mid, 'P2 dock in bottom half');
  await page.screenshot({ path: `${SHOT}/w8-tb.png` });
  await page.evaluate(() => { state.split = 'lr'; try { localStorage.setItem('ba.split2p', 'lr'); } catch (_) {} });

  // ---- 雙人結算：勝負／平手規則、不發獎勵、不寫存檔 ----
  const before = await page.evaluate(() => ({ coins: profile.coins, wins: profile.wins || 0 }));
  await page.evaluate(() => { match.sides[0].score = 1000; match.sides[1].score = 1000; match.sides[0].maxCombo = 3; match.sides[1].maxCombo = 9; finish(); });
  await page.waitForSelector('#result2p', { state: 'visible' });
  const res = await page.evaluate(() => ({ verdict: document.querySelector('#r2Vs .verdict').textContent, note: document.getElementById('r2Note').textContent, coins: profile.coins, wins: profile.wins || 0 }));
  assert.equal(res.verdict, 'P2 勝利', 'tie on score → max combo decides');
  assert.match(res.note, /依最大連擊判定/);
  assert.equal(res.coins, before.coins); assert.equal(res.wins, before.wins);
  assert.equal(await page.evaluate(() => localStorage.getItem('beat-attack-proto-v03')), saveBefore, 'save untouched by the whole 2P flow');
  await page.screenshot({ path: `${SHOT}/w8-result.png` });
  await page.evaluate(() => { match.sides[0].maxCombo = 9; match.sides[0].harmonies = 2; match.sides[1].harmonies = 2; finish(); });
  assert.equal(await page.evaluate(() => document.querySelector('#r2Vs .verdict').textContent), '平手', 'score, max combo, harmonies all equal → draw');
  await page.evaluate(() => { match.sides[0].harmonies = 3; finish(); });
  assert.equal(await page.evaluate(() => document.querySelector('#r2Vs .verdict').textContent), 'P1 勝利', 'then harmonies decide');

  // ---- 回主選單 → 單人局一切照舊 ----
  await page.click('#r2Menu');
  const back = await page.evaluate(() => ({ cls: document.body.className, half2: document.getElementById('half2').hidden }));
  assert.doesNotMatch(back.cls, /two-p/); assert.equal(back.half2, true);
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.body, '::before').display), 'none', 'grain overlay back in solo (dystopia)');
  assert.notEqual(await page.evaluate(() => (bg3d && bg3d._glitch ? bg3d._glitch.state().calm : 'no-bg3d')), true, '10 s glitch back in solo');
  const solo = await page.evaluate(() => { profile.loadout = ['FOG', 'ABSORB', 'FORESIGHT']; startMatch(); return { twoP: match.twoPlayer, k1: match.sides[1].kind, on: match.sides[1].on, rival: document.getElementById('rival').hidden, half2: document.getElementById('half2').hidden }; });
  assert.deepEqual(solo, { twoP: false, k1: 'ai', on: true, rival: false, half2: true });
  await wait(1500);
  assert.equal(await page.evaluate(() => tracks2.every((t) => !t.topEl)), true, 'P2 table stays empty in solo');

  assert.deepEqual(g.errors, [], 'no page errors');
  console.log('PASS two-player (W8 local 2P)');
} finally {
  await g.close();
}
