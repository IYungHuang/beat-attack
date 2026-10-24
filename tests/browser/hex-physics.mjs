// 干擾卡物理演出（Rapier 原型）：
//  1. Rapier 延遲載入並初始化（印出載入／初始化毫秒）；
//  2. 每張 hex 卡（STEAL／LOCK／FOG／FAKE）雙向施放（玩家→NOVA、NOVA→玩家）＋ MIRROR 反射、ABSORB 吸收，都會生出剛體，最後全數回收；
//  3. 活躍剛體不超過上限 100；
//  4. 物理開著跑 match-golden 的多卡組情境，分數軌跡與 fixture 逐位元相同（物理只聽事件、不回寫規則）；
//  5. Rapier 載入失敗時遊戲照常（無物理）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// 與 match-golden 同一份驅動程式（W6c 起放在 match-bot.mjs）
import { RUN } from './match-bot.mjs';
const RUN_SRC = RUN.toString();
const ready = (p) => p.waitForFunction(() => window.__hexPhys && (__hexPhys.ready || __hexPhys.failed), null, { timeout: 30000 });
const stats = (p) => p.evaluate(() => JSON.parse(JSON.stringify(__hexPhys.stats)));

const g = await launchGame(DESKTOP);
try {
  const p = g.page;
  await ready(p);
  assert.equal(await p.evaluate(() => __hexPhys.failed), null);
  const s0 = await stats(p);
  console.log(`rapier load ${s0.loadMs} ms, load+init ${s0.initMs} ms`);
  await p.evaluate(() => { profile.loadout = ['STEAL', 'LOCK', 'FOG']; startMatch('full'); match.sides[1].ai.castChance = 0; }); // 逐案驗證期間 NOVA 不自行施法（否則它的施法會混進效果記錄，慢環境下尤其常發生）
  await p.waitForTimeout(300);
  const cases = [];
  for (const id of ['STEAL', 'LOCK', 'FOG', 'FAKE']) {
    cases.push([`${id} 玩家→NOVA`, id, `match.cast(0, 1, '${id}')`]);
    cases.push([`${id} NOVA→玩家`, id, `match.cast(1, 0, '${id}')`]);
  }
  cases.push(['MIRROR 反射', 'MIRROR', `match.sides[0].mirror = true; match.cast(1, 0, 'FOG')`]);
  cases.push(['ABSORB 吸收', 'ABSORB', `match.sides[0].shield = true; match.cast(1, 0, 'FAKE')`]);
  // W6c 事件格式（cast.from／to 為 side 索引）：效果必須落在正確的受害方；MIRROR 反射後的卡延遲落在 NOVA
  cases.push(['cast(0→1) FOG', 'FOG', `match.cast(0, 1, 'FOG')`]);
  cases.push(['cast(1→0) STEAL', 'STEAL', `match.cast(1, 0, 'STEAL')`]);
  // W10a 新卡
  for (const id of ['REVERSE', 'SKIM']) {
    cases.push([`${id} 玩家→NOVA`, id, `match.cast(0, 1, '${id}')`]);
    cases.push([`${id} NOVA→玩家`, id, `match.cast(1, 0, '${id}')`]);
  }
  cases.push(['DECOY 誘餌', 'DECOY', `match.sides[0].decoy = true; match.cast(1, 0, 'SKIM')`]);
  cases.push(['CLEANSE 淨化', 'CLEANSE', `__hexPhys.onEvent({ type: 'cleansed', side: 0, cleared: ['FOG'] })`]);
  cases.push(['SKIM 轉移', 'SKIM', `__hexPhys.clear(); __hexPhys.onEvent({ type: 'skim', from: 0, to: 1, n: 30 })`]);
  const CAP = { REVERSE: 24, SKIM: 12, DECOY: 11, CLEANSE: 20 };
  const WANT = { 'DECOY 誘餌': [['DECOY', 'player']], 'CLEANSE 淨化': [['CLEANSE', 'player']], 'SKIM 轉移': [['SKIM+', 'nova']], 'cast(0→1) FOG': [['FOG', 'nova']], 'cast(1→0) STEAL': [['STEAL', 'player']], 'MIRROR 反射': [['MIRROR', 'player']], 'ABSORB 吸收': [['ABSORB', 'player']] };
  for (const id of ['STEAL', 'LOCK', 'FOG', 'FAKE', 'REVERSE', 'SKIM']) { WANT[`${id} 玩家→NOVA`] = [[id, 'nova']]; WANT[`${id} NOVA→玩家`] = [[id, 'player']]; }
  for (const [name, id, js] of cases) {
    await p.evaluate(() => { __hexPhys.log.length = 0; });
    const before = (await stats(p)).effects[id] || 0;
    // W6e2：同一目標同時最多 1 個控制效果＋16 步免疫；這裡逐案驗剛體，先清掉前一案留下的控制／免疫
    await p.evaluate(() => match.sides.forEach((S) => { S.fogUntil = 0; S.lock = null; S.fakeLeft = 0; S.immuneUntil = 0; S.reverseUntil = 0; S.skim = null; S.decoy = false; }));
    await p.evaluate(js);
    // 有些演出延遲生成剛體（例如竊分鬼手 100 ms 後才出硬幣）；固定等 150 ms 在低幀率環境不夠，改成等到生成（逾時才算失敗）
    await p.waitForFunction(([i, b]) => (__hexPhys.stats.effects[i] || 0) > b, [id, before], { timeout: T(5000) }).catch(() => {});
    await p.waitForTimeout(150);
    const st = await stats(p);
    assert.ok((st.effects[id] || 0) > before, `${name}: no bodies spawned`);
    assert.ok(st.peak <= 100, `${name}: body cap exceeded (${st.peak})`);
    if (CAP[id]) assert.ok(st.effects[id] - before <= CAP[id], `${name}: ${st.effects[id] - before} bodies > ${CAP[id]}`);
    assert.deepEqual((await p.evaluate(() => __hexPhys.log.slice())).filter((x) => x[0] === WANT[name][0][0]), WANT[name], // 前案 MIRROR 延遲反射可能插入
      `${name}: effect played on the wrong side`);
    console.log(`  ${name}: +${st.effects[id] - before} bodies (active ${st.active})`);
  }
  await p.waitForTimeout(1200); // 讓前面 MIRROR 案例延遲落地的卡先播完
  await p.evaluate(() => { __hexPhys.log.length = 0; match.sides.forEach((S) => { S.fogUntil = 0; S.lock = null; S.fakeLeft = 0; S.immuneUntil = 0; S.reverseUntil = 0; S.skim = null; S.decoy = false; }); match.sides[0].mirror = true; match.cast(1, 0, 'LOCK'); });
  // W6e2：被抵抗的施法不生剛體
  assert.equal(await p.evaluate(() => { const n = __hexPhys.log.length; __hexPhys.onEvent({ type: 'cast', from: 1, to: 0, id: 'FOG', result: 'resisted' }); return __hexPhys.log.length - n; }), 0, 'resisted cast spawns nothing');
  await p.waitForFunction(() => __hexPhys.log.some((x) => x[0] === 'LOCK' && x[1] === 'nova'), null, { timeout: 4000 }).catch(() => {});
  // W6e2：NOVA 現在在小節開頭結算自己的施法，對局進行中可能插入一筆 NOVA→玩家；只驗本案的兩筆
  const mlog = await p.evaluate(() => __hexPhys.log.slice());
  assert.deepEqual(mlog[0], ['MIRROR', 'player'], 'MIRROR shield plays on player: ' + JSON.stringify(mlog));
  assert.ok(mlog.some((x) => x[0] === 'LOCK' && x[1] === 'nova'), 'MIRROR: reflected LOCK must land on NOVA: ' + JSON.stringify(mlog));
  // Q-D9：cast 事件只認數字 side；舊字串 'nova' 不再當成 NOVA（不會落在 NOVA）
  await p.waitForTimeout(400);
  const strTo = await p.evaluate(() => { __hexPhys.log.length = 0; __hexPhys.onEvent({ type: 'cast', from: 0, to: 'nova', id: 'FOG', result: 'hit' }); __hexPhys.onEvent({ type: 'cast', from: 0, to: 1, id: 'FOG', result: 'hit' }); return __hexPhys.log.slice(); });
  assert.ok(strTo.some((x) => x[1] === 'nova') && strTo.filter((x) => x[1] === 'nova').length === 1, 'only numeric to:1 lands on NOVA: ' + JSON.stringify(strTo));
  // 換軌（SWAP／SHIFT／REVERSE）會移動軌道：鎖鏈兩端要跟著被鎖的那一軌走（製作人 2026-10-24 回報鎖鏈留在原地）
  await p.waitForTimeout(400);
  const lk = await p.evaluate(() => {
    match.sides.forEach((S) => { S.lock = null; S.immuneUntil = 0; S.mirror = false; S.shield = false; S.decoy = false; });
    const ids = activeTracks().map((t) => t.id); window.__lkA = ids[0]; window.__lkB = ids[ids.length - 1];
    match.sides[0].lock = { id: __lkA, until: curStep() + 64 };
    __hexPhys.onEvent({ type: 'cast', from: 1, to: 0, id: 'LOCK', result: 'hit' });
    return [__lkA, __lkB];
  });
  await p.waitForFunction((id) => __hexPhys.lockAnchors().some((r) => r.lane === id), lk[0], { timeout: T(3000) });
  const lk0 = await p.evaluate((id) => __hexPhys.lockAnchors().find((r) => r.lane === id), lk[0]);
  assert.ok(Math.abs(lk0.mid - lk0.laneX) < 0.05, 'lock chain starts centred on its lane: ' + JSON.stringify(lk0));
  await p.evaluate(([a, b]) => setSlots({ [a]: ME().slots[b], [b]: ME().slots[a] }), lk);
  await p.waitForTimeout(500);
  const lk1 = await p.evaluate((id) => __hexPhys.lockAnchors().find((r) => r.lane === id), lk[0]);
  assert.ok(lk1, 'lock chain still alive after the swap');
  assert.ok(Math.abs(lk1.laneX - lk0.laneX) > 0.5, 'swap really moved the locked lane: ' + JSON.stringify([lk0, lk1]));
  assert.ok(Math.abs(lk1.mid - lk1.laneX) < 0.1, 'lock chain follows the locked lane after the swap: ' + JSON.stringify(lk1));
  await p.evaluate(([a, b]) => { setSlots({ [a]: ME().slots[b], [b]: ME().slots[a] }); match.sides[0].lock = null; }, lk);
  console.log(`  LOCK 跟隨換軌：${lk[0]} 軌中心 ${lk0.laneX.toFixed(2)} → ${lk1.laneX.toFixed(2)}，鎖鏈中點 ${lk1.mid.toFixed(2)}`);
  // W10a：竊分轉移是 'skim' 事件、淨化是 'cleansed' 事件；被抵抗的仍不生剛體
  assert.equal(await p.evaluate(() => { const n = __hexPhys.log.length; __hexPhys.onEvent({ type: 'cast', from: 1, to: 0, id: 'REVERSE', result: 'resisted' }); return __hexPhys.log.length - n; }), 0, 'resisted REVERSE spawns nothing');
  // 鎖鏈存續＝16 步，等它斷鏈並全部回收
  await p.waitForFunction(() => __hexPhys.stats.active === 0 && __hexPhys.stats.recycled === __hexPhys.stats.spawned, null, { timeout: 20000 });
  const s1 = await stats(p);
  console.log(`recycled all: spawned ${s1.spawned} = recycled ${s1.recycled}, peak ${s1.peak}, avg step ${(s1.stepMsTotal / s1.steps).toFixed(3)} ms`);
  // 洪水：連續 30 次施放，上限仍守住
  await p.evaluate(() => { for (let i = 0; i < 30; i++) match.cast(1, 0, ['FOG', 'FAKE', 'LOCK', 'STEAL'][i % 4]); });
  await p.waitForTimeout(400);
  assert.ok((await stats(p)).active <= 100, 'flood: cap exceeded');
  assert.ok((await stats(p)).peak <= 100, 'flood: peak cap exceeded');
  await p.evaluate(() => __hexPhys.clear());

  // 分數軌跡：物理開著跑 golden 情境，必須與 fixture 相同
  await p.evaluate(`window.__RUN = ${RUN_SRC}`);
  for (const [id, chart, seed, sc] of [['deck-counter', 'overclock', 4242, { loadout: ['MIRROR', 'LOCK', 'STEAL'], lvl: 'hell', every: 4 }],
    ['deck-fake', 'full', 777, { loadout: ['FAKE', 'MIRROR', 'FORESIGHT'], lvl: 'hard', every: 4 }]]) {
    const sp0 = (await stats(p)).spawned;
    const a = await p.evaluate(([c, s, o]) => __RUN(c, s, o), [chart, seed, sc]);
    const sp1 = (await stats(p)).spawned;
    const got = JSON.parse(JSON.stringify({ id, chart, seed, scenario: sc, ...a }));
    const want = JSON.parse(fs.readFileSync(path.join(HERE, `../fixtures/match-golden-${id}.json`), 'utf8'));
    assert.deepEqual(got, want, `${id}: score trajectory changed with physics on`);
    assert.ok(sp1 > sp0, `${id}: physics never spawned during the golden run`);
    console.log(`  golden ${id} with physics: identical (${sp1 - sp0} bodies spawned)`);
    await p.evaluate(() => __hexPhys.clear());
  }
  assert.deepEqual(g.errors, [], 'page errors: ' + g.errors.join('\n'));
} finally { await g.close(); }

// 純 file://（不經 helpers 的路由改寫）：Rapier（內嵌 WASM）必須初始化、無 fetch／CORS／WASM 錯誤，且演出生得出剛體
{
  const { chromium } = await import('playwright');
  const { GAME_URL, launchOptions } = await import('./helpers.mjs');
  const browser = await chromium.launch(launchOptions());
  try {
    const page = await (await browser.newContext({ viewport: DESKTOP })).newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' || /rapier|wasm|cors|fetch/i.test(m.text())) errs.push(m.type() + ': ' + m.text()); });
    assert.ok(GAME_URL.startsWith('file://'));
    await page.goto(GAME_URL);
    await page.waitForFunction(() => document.querySelector('#hexPhys') && window.RAPIER && true, null, { timeout: 30000 }).catch(() => {});
    // index.html 是 IIFE，__hexPhys 掛在 window 上
    await ready(page);
    const st = await page.evaluate(() => ({ ready: __hexPhys.ready, failed: __hexPhys.failed, initMs: __hexPhys.stats.initMs, proto: location.protocol }));
    assert.equal(st.proto, 'file:');
    assert.ok(st.ready, 'file://: rapier not ready: ' + st.failed);
    await page.evaluate(() => { __hexPhys.play('FAKE', false); __hexPhys.play('REVERSE', false); __hexPhys.onEvent({ type: 'cleansed', side: 0, cleared: [] }); __hexPhys.onEvent({ type: 'cast', from: 1, to: 0, id: 'FOG', result: 'decoyed' }); });
    await page.waitForTimeout(150);
    assert.ok(await page.evaluate(() => __hexPhys.stats.spawned > 0), 'file://: no bodies spawned');
    assert.deepEqual(errs, [], 'file:// console errors: ' + errs.join('\n'));
    console.log(`file:// direct: rapier ready in ${st.initMs} ms, bodies spawn, 0 console errors`);
  } finally { await browser.close(); }
}

// Rapier 載入失敗 → 無物理、遊戲照常
const f = await launchGame(DESKTOP, { beforeGoto: (page) => page.route(/rapier3d-compat\.min\.js$/, (r) => r.abort()) });
try {
  await ready(f.page);
  assert.ok(await f.page.evaluate(() => !__hexPhys.ready && !!__hexPhys.failed), 'fallback: expected failed state');
  await f.page.evaluate(() => { profile.loadout = ['STEAL', 'LOCK', 'FOG']; startMatch('full'); match.cast(1, 0, 'LOCK'); match.cast(0, 1, 'STEAL'); match.cast(1, 0, 'SKIM'); match.cast(0, 1, 'REVERSE'); match.sides[0].decoy = true; match.cast(1, 0, 'FOG'); });
  await f.page.waitForTimeout(300);
  assert.equal(await f.page.evaluate(() => __hexPhys.stats.spawned), 0);
  const errs = f.errors.filter((e) => !/rapier|ERR_FAILED|Failed to load resource/i.test(e));
  assert.deepEqual(errs, [], 'fallback page errors: ' + errs.join('\n'));
  console.log('fallback (rapier blocked): game runs, no physics');
} finally { await f.close(); }

// 延遲載入排隊測試：在 Rapier 完成初始化前施法，ready 後自動補播演出
{
  const q = await launchGame(DESKTOP, {
    beforeGoto: (page) => {
      page.addInitScript(() => {
        // 在 load 事件施法：Rapier 在 load 之後才 boot，此時一定還沒就緒；
        // 不能在腳本執行時就施法——頁面載入超過 2.5 秒時，排隊項目會被 drainPending 當成過期丟掉
        let fired = false;
        Object.defineProperty(window, '__hexPhys', {
          configurable: true,
          set(v) {
            window.___hexPhys = v;
            if (!fired) {
              fired = true;
              addEventListener('load', () => { window.__preReady = !v.ready; v.play('FOG', false); }, { once: true });
            }
          },
          get() { return window.___hexPhys; },
        });
      });
    },
  });
  try {
    await ready(q.page);
    assert.ok(await q.page.evaluate(() => window.__preReady), 'pending queue: cast must happen before rapier is ready');
    await q.page.waitForTimeout(200);
    const spawned = await q.page.evaluate(() => __hexPhys.stats.spawned);
    assert.ok(spawned > 0, 'pending queue: cast before ready should spawn bodies upon init');
    console.log(`pending queue: pre-ready cast successfully replayed (${spawned} bodies spawned)`);
  } finally { await q.close(); }
}
console.log('PASS hex-physics');
