// W19 Retina／120Hz 效能量測（製作人機器：M1 Pro、120Hz、DPR 2、約 1512×758；每幀預算 8.3 ms）。
// 60Hz、DPR 1 的測試量不到這個問題，所以這裡一律 DPR 2。門檻全部【推測】，只在 BA_GPU=1 斷言（軟體繪圖不代表實機）。
//   throughput：解除幀率上限（--disable-frame-rate-limit --disable-gpu-vsync），對局中每秒最多畫幾幀；目標 ≥ 300（霓虹 250）
//   hitches：60Hz，模擬玩家拍牌＋NOVA 頻繁施法 30 秒；開局後、第一次施法、第一次拍中各自的最大幀 ≤ 50 ms
//   bgScale：對局中 3D 背景用 1 倍解析度（canvas 寬＝CSS 寬），回選單恢復原畫質
// BA_ONLY=throughput,hitches,bgScale 可只跑指定段落。
import assert from 'node:assert/strict';
import { launchGame, GAME_URL, T } from './helpers.mjs';

const VIEW = { width: 1512, height: 758 }, GPU = !!process.env.BA_GPU;
const THEMES = ['dystopia', 'neon', 'white'];

async function openGame({ uncapped = false, url = '?scene=off' } = {}) {
  const g = await launchGame(VIEW, { url: GAME_URL + url, contextOptions: { deviceScaleFactor: 2 }, ...(uncapped ? { chromiumArgs: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] } : {}) });
  await g.page.waitForFunction(() => typeof startMatch === 'function', null, { timeout: T(30000) });
  return g;
}
async function setTheme(page, th) {
  await page.evaluate((t) => { setTheme(t); profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE']; }, th);
  if (th === 'white') await page.waitForFunction(() => bgWhite && bgWhite.isReady(), null, { timeout: T(60000), polling: 300 });
}

async function runThroughput() {
  const out = {};
  for (const th of THEMES) {
    const g = await openGame({ uncapped: true });
    try {
      await setTheme(g.page, th);
      await g.page.evaluate(() => startMatch('full'));
      await g.page.waitForTimeout(T(3000));
      out[th] = await g.page.evaluate(() => new Promise((res) => { const w = []; let n = 0, t0 = performance.now(); const f = (t) => { n++; if (t - t0 >= 3000) { w.push(n / ((t - t0) / 1000)); n = 0; t0 = t; } if (w.length < 3) requestAnimationFrame(f); else res(Math.round(w.sort((x, y) => x - y)[1])); }; requestAnimationFrame(f); })); // 三段 3 秒取中位數（單段雜訊大）
      assert.deepEqual(g.errors, [], `throughput ${th}: 無頁面錯誤`);
    } finally { await g.close(); }
  }
  console.log(`  吞吐量（DPR 2、對局中、每秒最多幾幀）：${THEMES.map((t) => `${t} ${out[t]}`).join('、')}${GPU ? '' : '（無頭軟體繪圖，不代表實機）'}`);
  // 霓虹有後製發光（對局中已改一半解析度）；整個關掉可到約 350 fps，但地平線與城市的光暈會變暗【待製作人】，暫定 250
  const MIN = { dystopia: 300, neon: 250, white: 300 };
  if (GPU) for (const th of THEMES) assert.ok(out[th] >= MIN[th], `throughput ${th}: ${out[th]} fps（目標 ≥ ${MIN[th]}）`);
}

async function runHitches() {
  const g = await openGame();
  const { page } = g;
  try {
    await setTheme(page, 'dystopia');
    await page.waitForTimeout(T(1000));
    const r = await page.evaluate(() => new Promise((res) => {
      const iv = [], marks = {};
      // 一般對戰入口，NOVA 施法機率拉高（確保 30 秒內會施法）
      startMatch('full');
      const N = match.sides[1]; if (N && N.ai) N.ai.castChance = 1;
      match.on((e) => { const k = e.type === 'cast' ? 'cast' : e.type === 'slapped' && e.side === 0 ? 'slap' : null; if (k && marks[k] == null) marks[k] = performance.now(); });
      const slapper = setInterval(() => { for (const t of tracks) { const c = SD(t).tops[t.id]; if (TW(t).active && c && !c.slapped && match.cardIsTarget(c, SD(t).prevs[t.id])) slap(t); } }, 150);
      let last = performance.now(); const t0 = last;
      const f = (n) => { iv.push([n, n - last]); last = n; if (n - t0 < 30000) requestAnimationFrame(f); else {
        clearInterval(slapper);
        const win = (a, b) => Math.max(0, ...iv.filter((x) => x[0] >= a && x[0] <= b).map((x) => x[1]));
        const after = iv.filter((x) => x[0] > t0 + 500).map((x) => x[1]);
        res({ start: Math.round(win(t0, t0 + 3000)), cast: marks.cast ? Math.round(win(marks.cast, marks.cast + 1500)) : null, slap: marks.slap ? Math.round(win(marks.slap, marks.slap + 1000)) : null, max: Math.round(Math.max(...after)), over25: after.filter((v) => v > 25).length, frames: after.length });
      } };
      requestAnimationFrame(f);
    }));
    console.log(`  單幀卡頓（60Hz、DPR 2）：開局 3 秒 ${r.start} ms、第一次施法 ${r.cast} ms、第一次拍中 ${r.slap} ms、整段最大 ${r.max} ms、>25 ms ${r.over25}／${r.frames} 幀`);
    assert.ok(r.cast != null, 'hitches: 30 秒內 NOVA 有施法');
    if (GPU) {
      for (const k of ['start', 'cast', 'slap']) assert.ok(r[k] <= 50, `hitches: ${k} 最大幀 ${r[k]} ms（≤ 50）`);
      assert.ok(r.over25 <= Math.ceil(r.frames * 0.01), `hitches: >25 ms 的幀 ${r.over25}（≤ 1%）`);
    }
    assert.deepEqual(g.errors, [], 'hitches: 無頁面錯誤');
  } finally { await g.close(); }
}

async function runBgScale() {
  const g = await openGame();
  const { page } = g;
  try {
    const size = (id) => page.evaluate((id) => { const c = document.getElementById(id); return { w: c.width, cw: Math.round(c.getBoundingClientRect().width) }; }, id);
    for (const [th, id] of [['dystopia', 'bg3d'], ['white', 'bgWhite']]) {
      await setTheme(page, th);
      for (let i = 0; i < 3; i++) { // Review Focus 1：進出對局三次
        await page.evaluate(() => startMatch('full'));
        await page.waitForTimeout(T(400));
        const s1 = await size(id);
        assert.ok(Math.abs(s1.w - s1.cw) <= 2, `bgScale ${th}#${i}: 對局中背景 1 倍解析度（canvas ${s1.w} vs CSS ${s1.cw}）`);
        await page.evaluate(() => { stopAll(); toMenu(); });
        await page.waitForTimeout(T(400));
        const s2 = await size(id);
        assert.ok(s2.w >= s2.cw * 1.4, `bgScale ${th}#${i}: 回選單恢復原畫質（canvas ${s2.w} vs CSS ${s2.cw}）`);
      }
    }
    // Review Focus 2：對局中改視窗大小
    await setTheme(page, 'dystopia');
    await page.evaluate(() => startMatch('full'));
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(T(600));
    const s3 = await size('bg3d');
    assert.ok(Math.abs(s3.w - s3.cw) <= 2, `bgScale: resize 後仍是 1 倍（canvas ${s3.w} vs CSS ${s3.cw}）`);
    assert.deepEqual(g.errors, [], 'bgScale: 無頁面錯誤');
  } finally { await g.close(); }
}

// 對局中 #viewport 大小要穩定：大小一變就觸發 resize() 重建所有畫布（顯示卡每次 12～18 ms）。
// 成因：#lawNext（下一段法則）出現時多佔一行，標題列 97↔116 px。開局後 12 秒內不得再變。
async function runViewportStable() {
  const g = await openGame();
  const { page } = g;
  try {
    await setTheme(page, 'dystopia');
    const r = await page.evaluate(() => new Promise((res) => {
      startMatch('full');
      setTimeout(() => { const log = []; new ResizeObserver(() => { const v = viewport.getBoundingClientRect(); log.push(Math.round(v.height * 10) / 10); }).observe(viewport); setTimeout(() => res(log), 12000); }, 800);
    }));
    assert.ok(r.length <= 1, `viewportStable: 開局後 12 秒內 #viewport 改變 ${Math.max(0, r.length - 1)} 次（${r.join(' → ')}）`);
    assert.deepEqual(g.errors, [], 'viewportStable: 無頁面錯誤');
  } finally { await g.close(); }
}

// 第一次施法：hexPhysics 的特效材質第一次畫才編譯、上傳（實測沒預熱 33～167 ms，預熱後 17 ms）。
// 進對局前（選單閒置時）就要預熱好；強制 NOVA 施一次 FOG，之後 1.5 秒內最大幀 ≤ 25 ms（BA_GPU=1）。
async function runCastWarm() {
  const g = await openGame();
  const { page } = g;
  try {
    await setTheme(page, 'dystopia');
    await page.waitForFunction(() => hexPhys && hexPhys.ready && hexPhys.stats.prewarmMs != null, null, { timeout: T(20000), polling: 200 });
    await page.evaluate(() => startMatch('full'));
    await page.waitForTimeout(T(1500));
    const max = await page.evaluate(() => new Promise((res) => { const iv = []; let last = performance.now(); const t0 = last; match.cast(1, 0, 'FOG', clockNow()); const f = (n) => { iv.push(n - last); last = n; if (n - t0 < 1500) requestAnimationFrame(f); else res(Math.round(Math.max(...iv))); }; requestAnimationFrame(f); }));
    console.log(`  第一次施法後最大幀 ${max} ms`);
    if (GPU) assert.ok(max <= 25, `castWarm: 第一次施法最大幀 ${max} ms（≤ 25）`);
    assert.deepEqual(g.errors, [], 'castWarm: 無頁面錯誤');
  } finally { await g.close(); }
}

// 每幀不得讀 #viewport 版面（drawFx 每幀 getBoundingClientRect：同一幀稍早改過樣式就會強制排版，開局第一幀 9.7 ms）
async function runFrameReads() {
  const g = await openGame();
  const { page } = g;
  try {
    await setTheme(page, 'dystopia');
    await page.evaluate(() => startMatch('full'));
    await page.waitForTimeout(T(1500));
    const n = await page.evaluate(() => new Promise((res) => { let c = 0; const o = viewport.getBoundingClientRect.bind(viewport); viewport.getBoundingClientRect = () => { c++; return o(); }; let k = 0; const f = () => { if (++k < 120) requestAnimationFrame(f); else { delete viewport.getBoundingClientRect; res(c); } }; requestAnimationFrame(f); }));
    assert.ok(n <= 12, `frameReads: 120 幀內讀 #viewport 版面 ${n} 次（≤ 12，不應每幀讀）`);
    assert.deepEqual(g.errors, [], 'frameReads: 無頁面錯誤');
  } finally { await g.close(); }
}

// 靜謐主題開局：背景人形對局中第一次畫才編譯（實測開局第一幀 288 ms、之後 3 秒連續掉幀）。選單閒置時要預熱好；開局 3 秒內最大幀 ≤ 50 ms（BA_GPU=1）
async function runWhiteStart() {
  const g = await openGame();
  const { page } = g;
  try {
    await setTheme(page, 'white');
    await page.waitForFunction(() => bgWhite._warm && bgWhite._warm().done, null, { timeout: T(20000), polling: 200 });
    const p0 = await page.evaluate(() => bgWhite._warm().programs);
    const r = await page.evaluate(() => new Promise((res) => { const iv = []; let last = performance.now(); const t0 = last; startMatch('full'); const f = (n) => { iv.push(n - last); last = n; if (n - t0 < 3000) requestAnimationFrame(f); else res({ max: Math.round(Math.max(...iv.slice(1))), over25: iv.filter((v) => v > 25).length, programs: bgWhite._warm().programs }); }; requestAnimationFrame(f); }));
    assert.equal(r.programs, p0, `whiteStart: 進對局後背景沒有再編譯新的繪圖程式（${p0} → ${r.programs}）`);
    console.log(`  靜謐開局 3 秒：最大幀 ${r.max} ms、>25 ms ${r.over25} 幀`);
    if (GPU) assert.ok(r.max <= 50 && r.over25 <= 3, `whiteStart: 最大 ${r.max} ms、>25 ms ${r.over25} 幀`);
    assert.deepEqual(g.errors, [], 'whiteStart: 無頁面錯誤');
  } finally { await g.close(); }
}

// 躁動／霓虹背景：對局中相機圖層看得到的物件第一次畫才編譯（實測 programs 9→14、首幀 renderFrame 48 ms）。選單閒置時要預熱好
async function runBgWarm() {
  for (const th of ['dystopia', 'neon']) {
    const g = await openGame();
    const { page } = g;
    try {
      await setTheme(page, th);
      await page.waitForFunction((t) => bg3d && bg3d._info().warm === t + '/high', th, { timeout: T(20000), polling: 200 });
      const p0 = await page.evaluate(() => bg3d._info().programs);
      await page.evaluate(() => startMatch('full'));
      await page.waitForTimeout(T(1500));
      const p1 = await page.evaluate(() => bg3d._info().programs);
      assert.equal(p1, p0, `bgWarm ${th}: 進對局後背景沒有再編譯新的繪圖程式（${p0} → ${p1}）`);
      assert.deepEqual(g.errors, [], `bgWarm ${th}: 無頁面錯誤`);
    } finally { await g.close(); }
  }
}

// ?perf=1：實機驗收用的幀時間面板（製作人在 120Hz Chrome 上看）。沒有參數時不建立、不掛 rAF
async function runPerfHud() {
  const g = await openGame({ url: '?scene=off&perf=1' });
  const { page } = g;
  try {
    await page.waitForTimeout(T(1500));
    const a = await page.evaluate(() => { const el = document.getElementById('perfHud'); return el ? { text: el.textContent, json: typeof perfHudJson === 'function' ? perfHudJson() : null } : null; });
    assert.ok(a, 'perfHud: ?perf=1 時有面板');
    assert.match(a.text, /Hz/, `perfHud: 顯示更新率（${a.text}）`);
    assert.ok(a.json && a.json.hz > 0 && a.json.frames > 10, `perfHud: 一行 JSON 有數字（${JSON.stringify(a.json)}）`);
    assert.deepEqual(g.errors, [], 'perfHud: 無頁面錯誤');
  } finally { await g.close(); }
  const g2 = await openGame();
  try {
    assert.equal(await g2.page.evaluate(() => !!document.getElementById('perfHud')), false, 'perfHud: 沒有參數時不建立');
  } finally { await g2.close(); }
}

const RUNS = { perfHud: runPerfHud, bgWarm: runBgWarm, whiteStart: runWhiteStart, frameReads: runFrameReads, castWarm: runCastWarm, viewportStable: runViewportStable, bgScale: runBgScale, throughput: runThroughput, hitches: runHitches };
const only = (process.env.BA_ONLY || '').split(',').filter(Boolean);
for (const [k, f] of Object.entries(RUNS)) {
  if (only.length && !only.includes(k)) continue;
  await f();
  console.log(`${k} OK`);
}
console.log('perf-retina：' + (only.length ? only.join(',') : '全部') + ' 通過');
