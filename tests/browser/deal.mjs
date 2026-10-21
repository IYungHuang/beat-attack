// v0.6 鏡像牌堆（src/deal.js 整合進 index.html）：固定種子 → 玩家與 NOVA 每一張牌相同；
// 偽訊號只改被干擾那一邊；鎖軌／霧化不改牌堆；結算畫面顯示種子；?seed= 網址參數。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launchGame, DESKTOP, GAME_URL } from './helpers.mjs';

// 在頁面內：以固定種子開一局（不跑即時時鐘），依譜面落點逐步發牌，記錄每一張的雙方牌面。
// casts：{ [dealIndex]: 'rival:FAKE' | 'player:FAKE' | 'self:FORCELINK' ... }，在第 n 張發牌前施放。
// self：玩家自己的能力（補滿能量後走 useAbility）。虛擬時鐘 clockOverride＝t0＋step×STEP，讓 curStep() 與排程步一致。
const RUN = (seed, casts = {}) => {
  profile.loadout = ['FOG']; profile.novaLevel = 'normal';
  startMatch(); state.running = false;
  newDealer(seed);
  match.sides[1].ai.skill = 0; match.sides[1].ai.castChance = 0; // 只看牌，不讓 NOVA 出手
  const strip = (c) => c && ({ num: c.num, color: c.color, sym: c.sym, trap: !!c.trap, fx: c.fx || null });
  const rows = [];
  let n = 0;
  const t0 = audio.ctx.currentTime;
  songStart = t0;
  try {
    for (let step = 0; step < TOTAL_STEPS; step++) {
      clockOverride = t0 + step * STEP;
      match.queue().length = 0;
      scheduleStep(step, t0);
      for (const e of match.queue()) {
        if (e.type === 'section') match.feed({ type: 'section', sec: e.sec }, MATCH_ENV.now());
        else if (e.type === 'deal') {
          if (casts[n]) {
            const [who, id] = casts[n].split(':');
            match.sides[0].shield = false; match.sides[0].mirror = false;
            if (who === 'self') { const keep = match.sides[0].loadout; match.sides[0].loadout = [id]; match.sides[0].energy = 100; useAbility(0); match.sides[0].loadout = keep; }
            else if (who === 'rival') match.cast(0, 1, id, MATCH_ENV.now()); else match.cast(1, 0, id, MATCH_ENV.now());
          }
          match.dealNow(0, e.tr.id, e.step, e.t, MATCH_ENV.now());
        } else if (e.type === 'rdeal') {
          match.dealNow(1, e.id, e.step, e.t, MATCH_ENV.now());
          const t = trackById(e.id);
          rows.push({ id: e.id, step: e.step, planned: !!deck.cardAt(e.id, e.step),
            you: strip(match.sides[0].tops[t.id]), nova: strip(match.sides[1].tops[e.id]), sameBase: !!match.sides[0].tops[t.id] && match.sides[0].tops[t.id].base === match.sides[1].tops[e.id].base,
            youOv: match.sides[0].tops[t.id].overlay || null, novaOv: match.sides[1].tops[e.id].overlay || null, base: strip(match.sides[0].tops[t.id].base) });
          n++;
        }
      }
    }
  } finally { clockOverride = null; }
  match.queue().length = 0;
  match.sides[1].pending.length = 0;
  return { seed: deck.seed, rows };
};

const g = await launchGame(DESKTOP);
const page = g.page;
try {
  await page.evaluate(`window.__RUN = ${RUN.toString()}`);

  // ---- 1. 固定種子：每一張牌雙方相同（同一個基礎牌物件）；同種子重跑結果相同 ----
  const a = await page.evaluate(() => __RUN(4242));
  assert.equal(a.seed, 4242);
  assert.ok(a.rows.length > 100, `deals ${a.rows.length}`); // v0.7：normal 同軌最短間隔 1.25s 後約 120 張（原 229）
  a.rows.forEach((r, i) => {
    assert.ok(r.sameBase, `deal ${i} (${r.id}) shares one base card`);
    assert.deepEqual(r.you, r.nova, `deal ${i} (${r.id}) player top == NOVA top`);
  });
  const fx = a.rows.filter((r) => r.you.fx);
  assert.ok(fx.some((r) => r.you.fx === 'RES'), 'RES cards reach both sides');
  const a2 = await page.evaluate(() => __RUN(4242));
  assert.deepEqual(a2.rows.map((r) => r.you), a.rows.map((r) => r.you), 'same seed => same deal sequence');
  const b = await page.evaluate(() => __RUN(4243));
  assert.notDeepEqual(b.rows.map((r) => r.you), a.rows.map((r) => r.you), 'different seed => different deck');

  // ---- 2. 偽訊號只改被干擾的一邊 ----
  const f = await page.evaluate(() => __RUN(4242, { 40: 'rival:FAKE', 80: 'player:FAKE' }));
  f.rows.forEach((r, i) => assert.ok(r.sameBase, `FAKE run deal ${i}: still one shared base`));
  const novaOv = f.rows.filter((r) => r.novaOv === 'FAKE'), youOv = f.rows.filter((r) => r.youOv === 'FAKE');
  assert.equal(novaOv.length, 3, 'NOVA got 3 overlaid cards');
  assert.equal(youOv.length, 3, 'player got 3 overlaid cards');
  for (const r of novaOv) { assert.equal(r.nova.trap, true); assert.equal(r.youOv, null); assert.deepEqual(r.you, r.base, 'player sees the base card'); }
  for (const r of youOv) { assert.equal(r.you.trap, true); assert.equal(r.novaOv, null); assert.deepEqual(r.nova, r.base, 'NOVA sees the base card'); }
  // 偽訊號只是 view：整場基礎牌（含覆蓋之後的每一張）與無干擾時完全相同
  assert.deepEqual(f.rows.map((r) => r.base), a.rows.map((r) => r.base), 'whole deck identical with FAKE cast on both sides');

  // ---- 3. 鎖軌／霧化不改牌堆 ----
  const l = await page.evaluate(() => __RUN(4242, { 30: 'rival:LOCK', 55: 'rival:FOG', 75: 'player:LOCK', 95: 'player:FOG' }));
  assert.deepEqual(l.rows.map((r) => r.base), a.rows.map((r) => r.base), 'LOCK/FOG leave the shared deck unchanged');
  l.rows.forEach((r, i) => assert.deepEqual(r.you, r.nova, `LOCK/FOG run deal ${i}: both sides identical`));

  // ---- 3b. 玩家自己的 FORCELINK／TIMESTOP／OVERDRIVE／FORESIGHT：所有計畫落點的基礎牌與無干擾時相同 ----
  // TIMESTOP 凍結自己（少落牌），所以以 (軌, 步) 對照計畫落點，不以順序對照。W6e1 起 OVERDRIVE 不加牌。
  const key = (r) => r.id + ':' + r.step;
  const baseOf = new Map(a.rows.filter((r) => r.planned).map((r) => [key(r), JSON.stringify(r.base)]));
  for (const [name, cs] of [['FORCELINK', { 30: 'self:FORCELINK' }], ['TIMESTOP', { 30: 'self:TIMESTOP' }], ['OVERDRIVE', { 30: 'self:OVERDRIVE' }], ['FORESIGHT', { 30: 'self:FORESIGHT' }],
    ['ALL', { 20: 'self:FORESIGHT', 40: 'self:FORCELINK', 60: 'self:OVERDRIVE', 80: 'self:TIMESTOP', 100: 'rival:FAKE', 110: 'player:LOCK' }]]) {
    const x = await page.evaluate(([sd, c]) => __RUN(sd, c), [4242, cs]);
    const planned = x.rows.filter((r) => r.planned);
    assert.ok(planned.length > 60, `${name}: planned deals ${planned.length}`);
    for (const r of planned) assert.equal(JSON.stringify(r.base), baseOf.get(key(r)), `${name}: planned card ${key(r)} identical to the undisturbed run`);
    x.rows.forEach((r, i) => { assert.ok(r.sameBase, `${name} deal ${i}: one shared base`); if (!r.novaOv && !r.youOv) assert.deepEqual(r.you, r.nova, `${name} deal ${i}: both sides identical`); });
    if (name === 'OVERDRIVE') assert.ok(x.rows.every((r) => r.planned), 'OVERDRIVE adds no deals (W6e1)');
    if (name === 'TIMESTOP') assert.equal(x.rows.length, a.rows.length, 'W6e1: TIMESTOP is personal; NOVA deal count unchanged');
  }

  // ---- 4. 結算畫面顯示種子 ----
  const seedText = await page.evaluate(() => { __RUN(777); finish(); return document.querySelector('#rSeed').textContent; });
  assert.ok(seedText.includes('#777') && seedText.includes('?seed=777'), `results seed: ${seedText}`);
  assert.equal(await page.evaluate(() => !document.querySelector('#results').hidden), true);

  // ---- 5. 預設每局新種子 ----
  const seeds = await page.evaluate(() => { const s = []; for (let i = 0; i < 3; i++) { profile.loadout = ['FOG']; startMatch(); state.running = false; s.push(deck.seed); } return s; });
  assert.equal(new Set(seeds).size, 3, `fresh seed per match: ${seeds}`);
  assert.equal(g.errors.length, 0, g.errors.join('\n'));
} finally { await g.close(); }

// ---- 6. ?seed= 網址參數 ----
const g2 = await launchGame(DESKTOP, {
  beforeGoto: async (page) => {
    await page.route(GAME_URL + '?seed=31337', (route) => {
      let html = fs.readFileSync(fileURLToPath(GAME_URL), 'utf8');
      html = html.replace("<script>\n(() => {\n'use strict';", "<script>\n'use strict';");
      html = html.replace('\n})();\n</script>', '\n</script>');
      route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    });
  },
});
try {
  await g2.page.goto(GAME_URL + '?seed=31337');
  const s = await g2.page.evaluate(() => { const out = []; for (let i = 0; i < 2; i++) { profile.loadout = ['FOG']; startMatch(); state.running = false; out.push(deck.seed); } return out; });
  assert.deepEqual(s, [31337, 31337], '?seed= pins the seed for every match');
  assert.equal(g2.errors.length, 0, g2.errors.join('\n'));
} finally { await g2.close(); }
console.log('PASS deal (mirrored seeded deck)');
