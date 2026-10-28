// B7①：開局／重開後的「前導被吃掉」回歸。startSong 把第 0 步錨在 ctx.currentTime + 0.35；
// 若之後主執行緒被卡住（實測：回主選單後馬上重開，選單重繪＋對局首幾幀在 SwiftShader 上合計約 300 ms；
// 4× CPU 節流時更久），第一次 scheduleAhead 跑到時第 0 步已經過去，一次補 3～4 步、牌一起跳、第 0 拍的判定窗被吃掉。
// 修正後：第 0 步還沒排之前發現前導不夠，就把整條時間軸（songStart／固定格點／影子世界／錄製 s0／音檔）往後平移。
// 驗：桌機＋手機，在開局後 0～500 ms 內「回主選單（直接／暫停→回主選單）／直接重開」，新局開出後同步卡 400 ms：
//   ① 新局第一次排程只排 1 步，第 0 步的排程時刻不在過去（≥ 排程當下 ctx.currentTime）
//   ② 開局後 1.2 s 內任何一次 scheduleAhead 不得一次補 > 2 步（第一次之後的卡頓是環境負載，容忍度同 pet-vfx-perf）
//   ③ 時間軸各處一致：固定格點 S0、錄製 s0、第 0 步時刻都等於新的 songStart；佇列沒有上一局殘留
// 用法：node tests/browser/restart-catchup.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE } from './helpers.mjs';

const PROBE = `window.__rc = (() => {
  const P = { pass: [], steps: [] };
  const oa = scheduleAhead;
  scheduleAhead = function () { const a = stepIdx; oa(); if (stepIdx > a) P.pass.push({ from: a, n: stepIdx - a, now: audio.ctx.currentTime }); };
  const os = scheduleStep;
  scheduleStep = function (step, t, audioOnly) { P.steps.push({ step, t, now: audio.ctx.currentTime }); return os.apply(this, arguments); };
  P.reset = () => { P.pass.length = 0; P.steps.length = 0; };
  return P;
})();`;

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const { page, errors } = g;
  try {
    await page.evaluate(PROBE);
    const res = await page.evaluate(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const block = (ms) => { const e = performance.now() + ms; while (performance.now() < e) {} };
      profile.pets = { LUME: true, NOCT: true }; profile.loadout = ['FORESIGHT'];
      const out = [];
      const plan = [['quit', 0], ['pausequit', 60], ['direct', 150], ['quit', 300], ['pausequit', 450], ['direct', 500]];
      for (let i = 0; i < plan.length; i++) {
        const [how, d] = plan[i];
        profile.pet = i % 2 ? 'NOCT' : null;
        startMatch('echo');
        await sleep(d);
        if (how === 'pausequit') { pauseGame(); document.querySelector('#btnQuit').click(); }
        else if (how === 'quit') toMenu();
        __rc.reset();
        startMatch('echo');
        block(400); // 模擬重開當下的主執行緒卡頓（選單→對局換頁的重繪）
        const s0 = songStart;
        await sleep(1200);
        const P = __rc;
        const first = P.pass[0] || null;
        const st0 = P.steps.find((x) => x.step === 0) || null;
        out.push({ how, d, pet: profile.pet, first: first && first.n, firstFrom: first && first.from, maxN: Math.max(0, ...P.pass.map((x) => x.n)),
          late0: st0 ? +(st0.now - st0.t).toFixed(3) : null, t0: st0 && st0.t, songStart, s0Changed: songStart !== s0,
          drvS0: soloDrv && soloDrv.at(0), recS0: recorder && recorder.done().s0, stale: match.queue().filter((e) => e.t < songStart - 0.5).length,
          running: state.running });
        toMenu(); await sleep(80);
      }
      return out;
    });
    if (process.env.BA_VERBOSE) for (const r of res) console.log(JSON.stringify(r));
    for (const r of res) {
      const tag = `${name} ${r.how}@${r.d}ms pet=${r.pet}`;
      assert.ok(r.running, `${tag}: 新局應在跑`);
      assert.equal(r.firstFrom, 0, `${tag}: 第一次排程應從第 0 步開始`);
      assert.equal(r.first, 1, `${tag}: 新局第一次排程一次補了 ${r.first} 步（應 1 步）`);
      assert.ok(r.late0 != null && r.late0 <= 0, `${tag}: 第 0 步排在過去 ${r.late0}s（判定窗被吃掉）`);
      // 第一次之後的補跑來自之後的主執行緒卡頓（SwiftShader 的 compositor 長任務），與重開無關；容忍度同 pet-vfx-perf（≤ 2）
      assert.ok(r.maxN <= 2, `${tag}: 開局 1.2 s 內排程器一次補 ${r.maxN} 步（應 ≤ 2）`);
      assert.equal(r.t0, r.songStart, `${tag}: 第 0 步時刻應等於 songStart`);
      assert.equal(r.drvS0, r.songStart, `${tag}: 固定格點 S0 應等於 songStart`);
      assert.equal(r.recS0, r.songStart, `${tag}: 錄製 s0 應等於 songStart`);
      assert.equal(r.stale, 0, `${tag}: 佇列不應有上一局殘留`);
    }
    assert.deepEqual(errors, [], `page errors:\n${errors.join('\n')}`);
    console.log(`PASS restart-catchup ${name}: ${res.map((r) => `${r.how}@${r.d}:${r.first}步/late${r.late0}`).join(' ')}`);
  } finally {
    await g.close();
  }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
