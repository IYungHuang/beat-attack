// W13a：寵物演出的主執行緒成本（§3.9）。真的開一局（音訊時鐘在跑、排程器 setInterval 25ms），
// 先量 2 秒「沒有寵物演出」的基準，再連續觸發 6 次宵＋（另開一局）1 次流明：
// ① petFx 自己的成本：觸發當下（engine emit 同步）< 8ms、每幀 update < 8ms（手機 < 16ms）
// ② 排程器補跑：觸發期間任何一次 scheduleAhead 都不得一次補 > 2 步（對照 deal-catchup.mjs）
// ③ renderer.info.programs／memory.textures 觸發前後不增加（沒有新 shader 編譯、沒有新貼圖上傳）；memory.geometries 只驗宵（流明那段的鎖鏈是 NOVA 施放本身建的）
// ④ long task（PerformanceObserver）：BA_STRICT_LT=1（實機 GPU）時要求 0 筆 > 50ms；
//    headless SwiftShader 下 compositor Commit／GPUTask 本身就常 55～150ms（沒有寵物時一樣，見基準），
//    所以預設改比對照：另開一局「沒有寵物」讓 NOVA 放同一張 LOCK（W10 鎖鏈本身的畫面負載），
//    觸發期間最大值 ≤ max(閒置基準, 對照, 50)＋60ms，且 ≤ 對照＋基準以外的絕對上限 200ms×min(BA_SLOW,2)。
// W14a：宵以 Lv2（弦月）、流明以 Lv3（曙光）跑，順便驗圖騰形態＝目前等級。
// 用法：node tests/browser/pet-vfx-perf.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE, T, SLOW } from './helpers.mjs';

const STRICT = process.env.BA_STRICT_LT === '1';
const LT_CAP = 200 * Math.min(SLOW, 2);

const PROBE = `window.__perf = (() => {
  const P = { lt: [], sch: [], win: [] };
  new PerformanceObserver((l) => l.getEntries().forEach((e) => P.lt.push([e.startTime, e.duration]))).observe({ type: 'longtask' });
  const orig = scheduleAhead;
  scheduleAhead = function () { const a = stepIdx; orig(); if (stepIdx > a) P.sch.push([performance.now(), stepIdx - a]); };
  P.inWin = (t) => P.win.some((w) => t >= w[0] - 5 && t < w[1]);
  P.gpu = () => { const L = hexPhys && hexPhys.layer(); const i = L && L.renderer.info; return i ? { programs: i.programs.length, textures: i.memory.textures, geometries: i.memory.geometries } : null; };
  return P;
})();`;

async function begin(page, pet) {
  await page.evaluate(async (pet) => {
    profile.pets = { LUME: true, NOCT: true }; profile.pet = pet; profile.loadout = ['FORESIGHT'];
    profile.petBond = { NOCT: 4, LUME: 8 }; // W14a：宵 Lv2（弦月：衛星環）、流明 Lv3（曙光：新模型）——形態不能讓觸發時編 shader
    startMatch('echo');
    while (!(audio.ctx && state.running && audio.ctx.currentTime > songStart + 1.0)) await new Promise((r) => setTimeout(r, 10));
  }, pet);
  if (pet) await page.waitForFunction(() => window.__petFx && __petFx.ready, null, { timeout: T(15000) });
  if (pet) assert.equal(await page.evaluate(() => __petFx.totemForm()), pet === 'NOCT' ? 2 : 3, `${pet}: 圖騰要用目前等級的形態`);
  await page.waitForTimeout(T(600));
}

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const { page, errors } = g;
  const budget = name === 'mobile' ? 16 : 8;
  try {
    await begin(page, 'NOCT');
    await page.evaluate(PROBE);
    const r = await page.evaluate(async () => {
      const P = __perf, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const b0 = performance.now(); await sleep(2000); const base = [b0, performance.now()];
      const gpu0 = P.gpu();
      const plays0 = __petFx.stats.plays;
      for (let i = 0; i < 6; i++) {
        NV().energy = 80; ME().pet.nextAt = 0; // 下一次 advance 就吸
        const a = performance.now();
        await sleep(1100);
        P.win.push([a, performance.now()]);
      }
      return { base, gpu0, gpu1: P.gpu(), plays: __petFx.stats.plays - plays0 };
    });
    // 對照：沒有寵物，NOVA 放同一張 LOCK（只有 W10 鎖鏈）
    await begin(page, null);
    await page.evaluate(PROBE.replace('window.__perf = ', 'window.__perf0 = '));
    await page.evaluate(async () => {
      const P = __perf0, a = performance.now();
      match.cast(1, 0, 'LOCK', MATCH_ENV.now());
      await new Promise((r) => setTimeout(r, 1300));
      P.win.push([a, performance.now()]);
    });
    // 流明：另開一局，NOVA 放 LOCK（流明 1 次）
    await begin(page, 'LUME');
    await page.evaluate(PROBE.replace('window.__perf = ', 'window.__perf2 = '));
    const r2 = await page.evaluate(async () => {
      const P = __perf2, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const gpu0 = P.gpu(), a = performance.now(), plays0 = __petFx.stats.plays;
      match.cast(1, 0, 'LOCK', MATCH_ENV.now());
      await sleep(1300);
      P.win.push([a, performance.now()]);
      return { gpu0, gpu1: P.gpu(), plays: __petFx.stats.plays - plays0, kind: __petFx.stats.last && __petFx.stats.last.kind };
    });
    const m = await page.evaluate(() => {
      const pick = (P, f) => P.lt.filter((x) => f(x[0])).map((x) => Math.round(x[1]));
      return {
        stats: __petFx.stats,
        lt1: pick(__perf, __perf.inWin), lt2: pick(__perf2, __perf2.inWin),
        sch1: __perf.sch.filter((x) => __perf.inWin(x[0])).map((x) => x[1]), sch2: __perf2.sch.filter((x) => __perf2.inWin(x[0])).map((x) => x[1]),
        _lt: __perf.lt, _sch: __perf.sch, ltCtrl: pick(__perf0, __perf0.inWin),
      };
    });
    const ltBase = m._lt.filter((x) => x[0] >= r.base[0] && x[0] < r.base[1]).map((x) => Math.round(x[1]));
    const schBase = m._sch.filter((x) => x[0] >= r.base[0] && x[0] < r.base[1]).map((x) => x[1]);
    const mx = (a) => (a.length ? Math.max(...a) : 0);
    const ltTrig = [...m.lt1, ...m.lt2];
    const ltCtrl = m.ltCtrl;
    const info = `基準 long task ${ltBase.length} 筆 max ${mx(ltBase)}ms／無寵物 LOCK 對照 ${ltCtrl.length} 筆 max ${mx(ltCtrl)}ms／宵 max ${mx(m.lt1)}ms／流明 max ${mx(m.lt2)}ms／觸發期間 ${ltTrig.length} 筆 max ${mx(ltTrig)}ms；補跑 max ${mx([...m.sch1, ...m.sch2])} 步（基準 ${mx(schBase)}）；play ${m.stats.playMaxMs.toFixed(1)}ms、每幀 ${m.stats.frameMaxMs.toFixed(1)}ms`;
    assert.equal(r.plays, 6, `${name}: 宵要觸發 6 次（${r.plays}）`);
    assert.equal(r2.plays, 1, `${name}: 流明要觸發 1 次`);
    assert.equal(r2.kind, 'dispel');
    assert.ok(m.stats.playMaxMs < budget, `${name}: 觸發當下 petFx.play ${m.stats.playMaxMs}ms ≥ ${budget}ms`);
    assert.ok(m.stats.frameMaxMs < budget, `${name}: petFx 每幀 ${m.stats.frameMaxMs}ms ≥ ${budget}ms`);
    assert.ok(mx([...m.sch1, ...m.sch2]) <= 2, `${name}: 觸發期間排程器補跑 > 2 步（${[...m.sch1, ...m.sch2]}）`);
    for (const [a, b, k] of [[r.gpu0, r.gpu1, '宵'], [r2.gpu0, r2.gpu1, '流明']]) {
      assert.ok(a && b, `${name}: 要有 hexPhys renderer`);
      assert.ok(b.programs <= a.programs, `${name}/${k}: programs ${a.programs}→${b.programs}（觸發時編了新 shader）`);
      assert.ok(b.textures <= a.textures, `${name}/${k}: textures ${a.textures}→${b.textures}`);
      // 流明那段的 LOCK 鎖鏈是 NOVA 的施放演出（W10 hexPhys，施放當下建幾何），不是寵物配置的，所以幾何只驗宵
      if (k === '宵') assert.ok(b.geometries <= a.geometries, `${name}/${k}: geometries ${a.geometries}→${b.geometries}`);
    }
    if (STRICT) assert.ok(mx(ltTrig) <= 50, `${name}: long task > 50ms：${ltTrig}`);
    else {
      assert.ok(mx(ltTrig) <= Math.max(mx(ltBase), mx(ltCtrl), 50) + 60, `${name}: 觸發期間 long task 比基準多太多（${info}）`);
      assert.ok(mx(ltTrig) <= LT_CAP, `${name}: long task > ${LT_CAP}ms（${info}）`);
    }
    assert.deepEqual(errors, [], `${name}: errors:\n${errors.join('\n')}`);
    console.log(`PASS pet-vfx-perf (${name}${STRICT ? ', strict' : ''}): ${info}；programs ${r.gpu0.programs}→${r2.gpu1.programs}`);
  } finally {
    await g.close();
  }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
