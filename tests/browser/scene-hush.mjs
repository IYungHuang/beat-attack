// W18e 靜謐・靜默的畫面與音樂（規則由 tests/scene-hush.test.mjs 守住）。
// 真的開一局（?scene=serene&sceneKind=hush），把第一個靜默改排到幾小節後，照真實時間跑過預告 → 靜默 → 結束。
// 段落：slap（拍了：波紋、灰色碎片、能量 −10、沒有獎勵；結束時冷霜碎成冰晶）、held（忍住：閃金、能量 +20；結束時融冰）、reduced（減少動態：沒有波紋與碎片）、menu（回選單拆掉濾波器）。
// lag（音訊延遲 250 ms：冷霜一出現就拍＝靜默龜裂；冷霜一退就拍＝不再扣能量）。
// BA_ONLY=slap,held 只跑指定段落。建議 BA_GPU=1。
import assert from 'node:assert/strict';
import { launchGame, GAME_URL, DESKTOP, T } from './helpers.mjs';

async function open() {
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?scene=serene&sceneKind=hush', scenes: true });
  await g.page.waitForFunction(() => typeof startMatch === 'function', null, { timeout: T(20000) });
  return g;
}
// 開局後把靜默改排在 lead 小節之後（只留一個），回傳那個小節
async function startWithHush(page, { reduced = false } = {}) {
  return page.evaluate((reduced) => new Promise((res) => {
    profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE']; profile.reducedMotion = reduced;
    startMatch('full');
    const N = match.sides[1]; if (N && N.ai) { N.ai.skill = 0; N.ai.castChance = 0; N.ai.harmChance = 0; } // NOVA 不出手，畫面只看玩家
    const f = () => {
      const st = curStep();
      if (st < 0) { requestAnimationFrame(f); return; }
      const B = (st >> 4) + 3, SF = match.world.sceneFx;
      SF.bars = [B]; SF.kinds = ['hush']; SF.routes = [null];
      res({ B, H: SF.hushSteps, step: STEP });
    };
    f();
  }), reduced);
}
const waitClass = (page, c, on = true, ms = 12000) => page.waitForFunction(([c, on]) => $('#hushVeil').classList.contains(c.replace('hush-', '')) === on, [c, on], { timeout: T(ms), polling: 50 }); // 狀態 class 掛在 #hushVeil（pre／on／end）
const freq = (page) => page.evaluate(() => (audio.musicLp ? Math.round(audio.musicLp.frequency.value) : null));

async function runSlap() {
  const g = await open(); const { page, errors } = g;
  try {
    const { B, H } = await startWithHush(page);
    assert.ok(await freq(page) >= 19000, 'slap: 有靜默的局建了濾波器，平時 20 kHz');
    assert.ok(await page.waitForFunction(() => hushPaint.w > 0, null, { timeout: T(3000) }).then(() => true), 'slap: 冷霜開局時就畫好');
    await waitClass(page, 'hush-pre');
    assert.match(await page.evaluate(() => $('#sceneKind').textContent), /靜默/, 'slap: 場景列名稱');
    assert.ok(await page.evaluate(() => $('#hushFrost').classList.contains('pre') && getComputedStyle($('#hushFrost')).visibility === 'visible'), 'slap: 預告時冷霜出現');
    await waitClass(page, 'hush-on');
    await page.waitForTimeout(T(300));
    assert.ok(await freq(page) < 1000, `slap: 靜默中音樂悶住（${await freq(page)} Hz）`);
    assert.ok(await page.evaluate(() => audio.trackLp && audio.trackLp.frequency.value < 1000), 'slap: 音檔濾波器也悶住');
    assert.ok(await page.evaluate(() => !audio.trackGain || audio.trackGain.numberOfOutputs === 1), 'slap: 音檔照樣有輸出');
    const k0 = await page.evaluate(() => parseFloat(tracks.find((t) => TW(t).active).el.style.getPropertyValue('--hush-k')));
    assert.ok(k0 > 0 && k0 <= 1, `slap: 光條比例 ${k0}`);
    const r = await page.evaluate(() => { match.sides[0].energy = 60; updateHud(); const t = tracks.find((x) => TW(x).active); const sc = match.sides[0].score; slap(t); return { e: match.sides[0].energy, sc0: sc, sc1: match.sides[0].score, ring: !!t.el.querySelector('.hush-ring') }; });
    assert.equal(r.e, 50, 'slap: 能量 −10'); // 之後還會再拍一下（−10） assert.equal(r.sc1, r.sc0, 'slap: 不得分'); assert.ok(r.ring, 'slap: 波紋');
    const px = () => page.evaluate(() => { const c = $('#hushCrack'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 40) n++; return n; });
    const p1 = await px();
    assert.ok(p1 > 50 && await page.evaluate(() => hushPaint.cracks) === 1, `slap: 龜裂（${p1} 點）`);
    await page.evaluate(() => slap(tracks.find((x) => TW(x).active)));
    const p2 = await px();
    assert.ok(p2 > p1 && await page.evaluate(() => hushPaint.cracks) === 2, `slap: 再拍裂更多（${p1} → ${p2}）`);
    const sc = await page.evaluate(() => match.sides[0].score);
    await page.evaluate(() => harmony());
    assert.equal(await page.evaluate(() => hushPaint.cracks), 3, 'slap: 按共鳴也龜裂');
    assert.equal(await page.evaluate(() => match.sides[0].score), sc, 'slap: 共鳴不得分');
    await page.waitForTimeout(T(60));
    assert.ok(await page.evaluate(() => document.querySelectorAll('.grey-dot').length > 0), 'slap: 能量條掉灰色碎片');
    assert.ok(await page.evaluate(() => !!document.querySelector('.ebar .drain.hush.go')), 'slap: 能量條灰色殘影');
    await page.waitForTimeout(T(800));
    const k1 = await page.evaluate(() => parseFloat(tracks.find((t) => TW(t).active).el.style.getPropertyValue('--hush-k')));
    assert.ok(k1 < k0, `slap: 光條隨時間縮短（${k0} → ${k1}）`);
    await waitClass(page, 'hush-on', false, (H * 0.125 + 4) * 1000);
    const sh = await page.evaluate(() => ({ n: document.querySelectorAll('#hushShards .shard').length, run: document.querySelectorAll('#hushShards').length && $('#hushShards').getAnimations({ subtree: true }).length, frost: getComputedStyle($('#hushFrost')).opacity, melt: document.querySelectorAll('.melt-drop').length }));
    assert.ok(sh.n >= 20 && sh.run >= 20, `slap: 結束時冷霜碎成冰晶（${sh.n} 片、${sh.run} 個動畫）`);
    assert.equal(sh.frost, '0', 'slap: 碎開的同時整張冷霜收起');
    assert.equal(sh.melt, 0, 'slap: 拍過不融冰');
    assert.equal(await page.evaluate(() => $('.energy').classList.contains('en-gold')), false, 'slap: 拍過沒有閃金');
    await page.waitForTimeout(T(1400)); // 碎冰演完（1.3 秒）才清
    assert.equal(await page.evaluate(() => hushPaint.cracks), 0, 'slap: 結束後龜裂清掉');
    assert.equal(await page.evaluate(() => $('#hushShards').getAnimations({ subtree: true }).length), 0, 'slap: 碎冰演完收掉');
    assert.equal(await page.evaluate(() => getComputedStyle($('#hushFrost')).visibility), 'hidden', 'slap: 結束後冷霜收起');
    await page.waitForTimeout(T(400));
    assert.ok(await freq(page) > 15000, `slap: 結束後音樂恢復（${await freq(page)} Hz）`);
    assert.deepEqual(errors, [], 'slap: 無頁面錯誤');
    console.log(`  slap OK（靜默小節 ${B}，${H} 步）`);
  } finally { await g.close(); }
}

async function runHeld() {
  const g = await open(); const { page, errors } = g;
  try {
    await startWithHush(page);
    await waitClass(page, 'hush-on');
    await page.evaluate(() => { match.sides[0].energy = 50; updateHud(); window.__gold = false; new MutationObserver(() => { if ($('.energy').classList.contains('en-gold')) window.__gold = true; }).observe($('.energy'), { attributes: true }); });
    await waitClass(page, 'hush-on', false, 12000);
    await page.waitForTimeout(T(50));
    const m = await page.evaluate(() => ({ melt: $('#hushFrost').classList.contains('melt'), drops: document.querySelectorAll('.melt-drop').length, shards: $('#hushShards') ? $('#hushShards').getAnimations({ subtree: true }).length : 0 }));
    assert.ok(m.melt && m.drops >= 6, `held: 忍住＝融冰（水珠 ${m.drops}）`);
    assert.equal(m.shards, 0, 'held: 忍住不碎冰');
    await page.waitForTimeout(T(1600));
    assert.equal(await page.evaluate(() => getComputedStyle($('#hushFrost')).visibility), 'hidden', 'held: 融完收起');
    assert.equal(await page.evaluate(() => document.querySelectorAll('.melt-drop').length), 0, 'held: 水珠清掉');
    assert.equal(await page.evaluate(() => window.__gold), true, 'held: 忍住閃金');
    assert.equal(await page.evaluate(() => match.sides[0].energy), 70, 'held: 能量 +20');
    assert.deepEqual(errors, [], 'held: 無頁面錯誤');
    console.log('  held OK');
  } finally { await g.close(); }
}

async function runReduced() {
  const g = await open(); const { page, errors } = g;
  try {
    await startWithHush(page, { reduced: true });
    await waitClass(page, 'hush-on');
    const r = await page.evaluate(() => { const t = tracks.find((x) => TW(x).active); slap(t); return { ring: !!t.el.querySelector('.hush-ring') }; });
    await page.waitForTimeout(T(60));
    assert.equal(r.ring, false, 'reduced: 沒有波紋');
    assert.equal(await page.evaluate(() => document.querySelectorAll('.grey-dot').length), 0, 'reduced: 沒有碎片');
    await waitClass(page, 'hush-on', false, 12000);
    await page.waitForTimeout(T(50));
    assert.equal(await page.evaluate(() => ($('#hushShards') ? $('#hushShards').getAnimations({ subtree: true }).length : 0) + document.querySelectorAll('.melt-drop').length), 0, 'reduced: 結束時不碎冰、不融冰（照舊淡出）');
    assert.deepEqual(errors, [], 'reduced: 無頁面錯誤');
    console.log('  reduced OK');
  } finally { await g.close(); }
}

async function runMenu() {
  const g = await open(); const { page, errors } = g;
  try {
    await startWithHush(page);
    await waitClass(page, 'hush-pre');
    await page.evaluate(() => toMenu());
    const r = await page.evaluate(() => ({ lp: audio.musicLp, cls: ['pre', 'on', 'end'].some((c) => $('#hushVeil').classList.contains(c)) || tracks.some((t) => t.el.classList.contains('hush-on')) }));
    assert.equal(r.lp, null, 'menu: 濾波器拆掉'); assert.equal(await page.evaluate(() => audio.trackLp), null, 'menu: 音檔濾波器拆掉'); assert.equal(r.cls, false, 'menu: 畫面清掉');
    await page.evaluate(() => { const u = new URL(location.href); history.replaceState(null, '', u.pathname + '?scene=off'); startMatch('full'); });
    assert.equal(await page.evaluate(() => audio.musicLp), null, 'menu: 沒有靜默的局不建濾波器');
    assert.deepEqual(errors, [], 'menu: 無頁面錯誤');
    console.log('  menu OK');
  } finally { await g.close(); }
}

async function runLag() { // 判定時間扣掉音訊延遲；畫面的靜默開始／結束要跟判定同一個時間點，否則開頭拍了不龜裂、結束後拍了還扣能量
  const g = await open(); const { page, errors } = g;
  try {
    await page.evaluate(() => { LATENCY.ms = 250; });
    await startWithHush(page);
    const edge = (on) => page.evaluate((on) => new Promise((res) => { // 畫面切換的同一幀就拍
      const f = () => {
        if ($('#hushVeil').classList.contains('on') !== on) { requestAnimationFrame(f); return; }
        match.sides[0].energy = 60; updateHud(); const sc = match.sides[0].score, c0 = hushPaint.cracks;
        slap(tracks.find((x) => TW(x).active));
        res({ e: match.sides[0].energy, sc0: sc, sc1: match.sides[0].score, c0, c1: hushPaint.cracks });
      };
      requestAnimationFrame(f);
    }), on);
    const a = await edge(true);
    assert.equal(a.c1, a.c0 + 1, `lag: 冷霜一出現就拍＝龜裂（${a.c0} → ${a.c1}）`);
    assert.equal(a.e, 50, 'lag: 冷霜一出現就拍＝扣能量'); assert.equal(a.sc1, a.sc0, 'lag: 不得分');
    const b = await edge(false);
    assert.ok(b.e >= 60, `lag: 冷霜退了才拍＝不再扣能量（${b.e}）`);
    assert.deepEqual(errors, [], 'lag: 無頁面錯誤');
    console.log('  lag OK');
  } finally { await g.close(); }
}

const RUNS = { slap: runSlap, held: runHeld, reduced: runReduced, menu: runMenu, lag: runLag };
const only = process.env.BA_ONLY ? process.env.BA_ONLY.split(',') : Object.keys(RUNS);
for (const k of only) await RUNS[k]();
console.log('PASS scene-hush');
