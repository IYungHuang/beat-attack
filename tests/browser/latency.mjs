// W6f：輸出延遲補償（只套輸入取時）＋延遲校正畫面（設定 > 音訊主控；localStorage ba.latencyMs，不進 profile）。
// 截圖到 <輸出資料夾>/f-*.png（F_SHOTS=0 關閉）。最後以純 file://（不經 helpers 路由改寫）確認校正模組載入、無錯誤。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, GAME_URL, launchOptions, OUT_DIR } from './helpers.mjs';
import { chromium } from 'playwright';
const SHOTS = process.env.F_SHOTS !== '0';
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${OUT_DIR}/f-${name}.png` }); };
const g = await launchGame(DESKTOP);
try {
  const p = g.page;
  // 1) 預設：0、鍵不存在、profile 沒有 latencyMs
  const d = await p.evaluate(() => ({ ms: LATENCY.ms, auto: LATENCY.auto, key: localStorage.getItem('ba.latencyMs'), prof: 'latencyMs' in profile }));
  assert.deepEqual(d, { ms: 0, auto: true, key: null, prof: false });

  // 2) 輸入取時：扣（自動延遲＋手動值）；虛擬時鐘下不補償
  const inp = await p.evaluate(async () => {
    profile.loadout = ['OVERDRIVE']; startMatch('full');
    while (!(audio.ctx && state.running && audio.ctx.currentTime > songStart + 1)) await new Promise((r) => setTimeout(r, 20));
    LATENCY.ms = 200; LATENCY.auto = false;
    const orig = match.input, seen = [];
    match.input = function (s, a, now) { seen.push(now); return orig.apply(this, arguments); };
    const c0 = clockNow(); harmony(); const c1 = clockNow();
    clockOverride = 123.456; harmony(); clockOverride = null;
    LATENCY.auto = true; const dev = BA.latency.deviceSec(audio.ctx); const c2 = clockNow(); harmony();
    match.input = orig; LATENCY.ms = 0;
    return { lag1: c0 - seen[0], lag1b: c1 - seen[0], virt: seen[1], lag3: c2 - seen[2], dev };
  });
  assert.ok(inp.lag1 > 0.19 && inp.lag1b < 0.26, `manual 200 ms subtracted: ${JSON.stringify(inp)}`);
  // W10c1 起單人局輸入時間量化到 1 ms（回放要逐位元重現），所以比較到 1 ms 內
  assert.ok(Math.abs(inp.virt - 123.456) < 0.0006, `clockOverride: no compensation (golden determinism): ${inp.virt}`);
  assert.ok(inp.lag3 > inp.dev + 0.19 && inp.lag3 < inp.dev + 0.26, `auto + manual: ${JSON.stringify(inp)}`);
  await p.evaluate(() => { state.running = false; state.playing = false; stopTrackAudio(); showMenu && showMenu(); }).catch(() => {});

  // 3) 校正畫面：真實節拍＋模擬玩家在每拍後 120 ms 按 Space（前 4 拍暖身）
  await p.evaluate(() => openSettings('audio'));
  await p.waitForSelector('#latStart:not([disabled])');
  await shot(p, 'latency-settings');
  await p.click('#latStart');
  const beats = await p.evaluate(() => latCal.beats.slice());
  // 真實鍵盤事件路徑：按下 Space 會被記為一次校正按鍵（這次按在第 0 拍之前，校正計算會丟掉）
  await p.keyboard.press('Space');
  assert.equal(await p.evaluate(() => latCal.presses.length), 1, 'real Space key reaches latPress');
  // 按下時刻用可控的時鐘：只覆寫頁面讀到的 audio.ctx.currentTime，節拍排程、Space 處理、校正計算、存檔都照舊。
  // 無頭環境（--disable-audio-output 的假輸出）的音訊時鐘推進很粗、頁面內等待又會被長任務拖慢，
  // 之前不管用 Playwright 按鍵或頁面內計時，每次的校正值都不一樣（−169～+220 ms）；這個測試要驗證的是校正計算。
  await p.evaluate(async (bs) => {
    const real = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(audio.ctx), 'currentTime');
    let fake = null;
    Object.defineProperty(audio.ctx, 'currentTime', { configurable: true, get() { return fake == null ? real.get.call(audio.ctx) : fake; } });
    for (const b of bs) {
      fake = b + 0.12;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
    }
    fake = bs[bs.length - 1] + 1.5; // 讓 UI 計時器判定校正結束
    await new Promise((r) => setTimeout(r, 200));
    delete audio.ctx.currentTime; // 還原成真實時鐘
  }, beats);
  await shot(p, 'latency-calibrating');
  await p.waitForFunction(() => !latCal.on, null, { timeout: 5000 });
  const r = await p.evaluate(() => ({ ms: LATENCY.ms, key: localStorage.getItem('ba.latencyMs'), msg: $('#latMsg').textContent, dev: BA.latency.deviceSec(audio.ctx) * 1000, prof: 'latencyMs' in profile, hits: document.querySelectorAll('#latBeats i.hit').length }));
  await shot(p, 'latency-done');
  const want = 120 - r.dev;
  assert.ok(Math.abs(r.ms - want) <= 25, `calibrated ${r.ms} ms ≈ ${want.toFixed(0)} (press +120 ms − device ${r.dev.toFixed(0)}): ${r.msg}`);
  assert.equal(r.key, String(r.ms)); assert.equal(r.prof, false, 'not stored in profile (Q-G8)');
  assert.match(r.msg, /完成/); assert.ok(r.hits >= 12);
  // 4) 重新載入仍保留；重設為 0
  await p.reload();
  assert.equal(await p.evaluate(() => LATENCY.ms), r.ms, 'persists across reload');
  await p.evaluate(() => openSettings('audio')); await p.click('#latReset');
  assert.equal(await p.evaluate(() => [LATENCY.ms, localStorage.getItem('ba.latencyMs')].join()), '0,0');
  assert.deepEqual(g.errors, [], g.errors.join('\n'));
  console.log(`  calibrated ${r.ms} ms (device ${r.dev.toFixed(1)} ms) — ${r.msg}`);
} finally { await g.close(); }

// 5) 純 file://
{
  const browser = await chromium.launch(launchOptions());
  try {
    const page = await (await browser.newContext({ viewport: DESKTOP })).newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(GAME_URL);
    await page.waitForTimeout(800);
    const ok = await page.evaluate(() => location.protocol === 'file:' && !!(window.BA && BA.latency) && !!document.querySelector('#latStart'));
    assert.ok(ok, 'file://: latency module + UI present');
    assert.deepEqual(errs, []);
  } finally { await browser.close(); }
}
console.log('PASS latency');
