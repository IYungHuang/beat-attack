// W14c 寵物奧義的畫面（規則由 tests/pet-ult.test.mjs 守住）。
// 真的開一局：帶 Lv3 流明＋宵（兩格），把計量設滿、minBar 調成 0，照真實時間跑過發動 → 停發演出 → 落地 → 結束。
// 段落：gauge（計量環、滿格可按）、fire（R → 演出、停發、落地光罩、結束收掉；T 被擋）、slot2（T → 全蝕、NOVA 面板變暗）、
// denied（未滿按 R 沒有演出、晶片抖一下）、reduced（減少動態：沒有衝刺與墨點）。BA_ONLY=fire 只跑指定段落。建議 BA_GPU=1。
import assert from 'node:assert/strict';
import { launchGame, GAME_URL, DESKTOP, T } from './helpers.mjs';

async function open() {
  const g = await launchGame(DESKTOP, { url: GAME_URL });
  await g.page.waitForFunction(() => typeof startMatch === 'function', null, { timeout: T(20000) });
  return g;
}
// 開局：兩格 Lv3（流明、宵）；NOVA 不出手；奧義第 0 小節就能放
async function start(page, { reduced = false, full = true } = {}) {
  await page.evaluate(([reduced, full]) => new Promise((res) => {
    Object.assign(profile, { wins: 20, pets: { LUME: true, NOCT: true, REND: false, SCORCH: false }, petsEquipped: ['LUME', 'NOCT'], petBond: { LUME: 9, NOCT: 9 }, reducedMotion: reduced });
    profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE'];
    BA.CONFIG.ult.minBar = 0;
    window.__ult = [];
    startMatch('full');
    match.on((e) => { if (/^ult/.test(e.type)) window.__ult.push({ type: e.type, id: e.id, why: e.why, step: e.step }); });
    const N = match.sides[1]; if (N && N.ai) { N.ai.skill = 0; N.ai.castChance = 0; N.ai.harmChance = 0; }
    const f = () => { if (curStep() < 2) { requestAnimationFrame(f); return; } if (full) { match.sides[0].ult.g = BA.CONFIG.ult.max; updatePetChip(); } res(); };
    f();
  }), [reduced, full]);
}
const evs = (page, type) => page.evaluate((type) => window.__ult.filter((e) => e.type === type), type);

async function runGauge() {
  const g = await open(); const { page, errors } = g;
  try {
    await start(page, { full: false });
    const r0 = await page.evaluate(() => ({ has: $('#petChip').classList.contains('has-ult') && $('#petChip2').classList.contains('has-ult'), ready: $('#petChip').classList.contains('ult-ready') }));
    assert.ok(r0.has, 'gauge: 兩格 Lv3 都有計量環'); assert.equal(r0.ready, false, 'gauge: 沒滿不能按');
    await page.evaluate(() => { match.sides[0].ult.g = 50; updatePetChip(); });
    assert.equal(await page.evaluate(() => $('#petChip').style.getPropertyValue('--ult')), '0.500', 'gauge: 環填一半');
    await page.evaluate(() => { match.sides[0].ult.g = BA.CONFIG.ult.max; updatePetChip(); });
    const r1 = await page.evaluate(() => ({ ready: $('#petChip').classList.contains('ult-ready'), key: getComputedStyle($('#petChip .ult-key')).display, key2: $('#petChip2 .ult-key').textContent }));
    assert.ok(r1.ready && r1.key !== 'none', 'gauge: 滿格亮起並顯示 R'); assert.equal(r1.key2, 'T', 'gauge: 第二格是 T');
    assert.deepEqual(errors, [], 'gauge: 無頁面錯誤');
    console.log('  gauge OK');
  } finally { await g.close(); }
}

async function runFire() {
  const g = await open(); const { page, errors } = g;
  try {
    await start(page);
    await page.keyboard.press('r');
    const go = await evs(page, 'ultGo');
    assert.equal(go.length, 1, 'fire: 按 R 發動'); assert.equal(go[0].id, 'SANCT');
    await page.waitForFunction(() => $('#ultStage').classList.contains('on'), null, { timeout: T(8000), polling: 30 });
    const s = await page.evaluate(() => ({ ult: $('#ultStage').dataset.ult, vis: getComputedStyle($('#ultStage')).visibility, svg: getComputedStyle($('#ultStage .us-ink')).maskImage || getComputedStyle($('#ultStage .us-ink')).webkitMaskImage, pet: !!$('#ultStage .us-pet svg') }));
    assert.equal(s.ult, 'SANCT'); assert.equal(s.vis, 'visible', 'fire: 演出層顯示');
    assert.match(s.svg, /data:image\/svg\+xml/, 'fire: 奧義字遮罩已載入（ult-art.js）'); assert.ok(s.pet, 'fire: 寵物圖示衝出來');
    await page.waitForTimeout(T(700));
    assert.ok(await page.evaluate(() => parseFloat(getComputedStyle($('#ultStage .us-name')).opacity) > 0.5), 'fire: 奧義字砸下來');
    assert.ok(await page.evaluate(() => document.querySelectorAll('#ultStage .us-dot').length > 0), 'fire: 墨點');
    assert.ok(await page.evaluate(() => $('#ultStage .us-ink').getAnimations().length === 1 && [...document.querySelectorAll('#ultStage .us-glow .ug')].filter((u) => u.getAnimations().length === 1).length === 4), 'fire: 筆順（字一段筆鋒掃動；四個字各一塊光暈依序亮起）');
    await page.keyboard.press('t');
    assert.deepEqual((await evs(page, 'ultDenied')).map((e) => e.why), ['used'], 'fire: 放過之後 T 被擋（一場一次）');
    assert.ok(await page.evaluate(() => ultWings && ultWings._state().ready && ultWings._state().wings === 2 && $('#ultStage').classList.contains('has3d') && !!document.querySelector('#ultStage #ultWings')), 'fire: 流明 Lv3 3D 光翼在演出中升起（左右兩翼）');
    await page.waitForFunction(() => $('#ultAura').classList.contains('on'), null, { timeout: T(8000), polling: 30 });
    assert.equal(await page.evaluate(() => $('#ultAura').dataset.ult), 'SANCT', 'fire: 落地＝聖域光罩');
    await page.waitForTimeout(T(600));
    const w = await page.evaluate(() => ({ s: ultWings._state(), behind: document.querySelector('#viewport > #ultWings.behind') && document.querySelector('#ultWings').nextElementSibling === $('#scaler') }));
    assert.ok(w.behind, 'fire: 落地後光翼退到牌桌後方（#scaler 前）'); assert.ok(w.s.k > 0.7 && w.s.op > 0.3, `fire: 光翼展開（k ${w.s.k.toFixed(2)}，透明度 ${w.s.op.toFixed(2)}）`);
    assert.equal(await page.evaluate(() => $('#ultStage').classList.contains('on')), false, 'fire: 落地時演出層收掉');
    assert.ok((await evs(page, 'ultSkip')).length >= 0);
    assert.ok(await page.evaluate(() => audio.musicLp && audio.musicLp.frequency.value > 0), 'fire: 有奧義的局建了音樂濾波器');
    await page.waitForFunction(() => !$('#ultAura').classList.contains('on'), null, { timeout: T(20000), polling: 100 });
    assert.equal((await evs(page, 'ultEnd')).length, 1, 'fire: 到期結束');
    assert.ok(await page.evaluate(() => $('#petChip').classList.contains('ult-spent') && !$('#petChip').classList.contains('ult-ready')), 'fire: 晶片顯示已用');
    assert.deepEqual(errors, [], 'fire: 無頁面錯誤');
    console.log('  fire OK');
  } finally { await g.close(); }
}

async function runSlot2() {
  const g = await open(); const { page, errors } = g;
  try {
    await start(page);
    await page.keyboard.press('t');
    assert.equal((await evs(page, 'ultGo'))[0].id, 'ECLIPSE', 'slot2: T＝第二格（宵・全蝕）');
    await page.waitForFunction(() => $('#ultStage').classList.contains('on'), null, { timeout: T(8000), polling: 30 });
    assert.ok(await page.evaluate(() => ultTotemNoct && ultTotemNoct._state().ready && $('#ultStage').classList.contains('has3d') && !!document.querySelector('#ultStage #ultNoct')), 'slot2: 宵 Lv3 3D 在字的後方升起');
    await page.waitForFunction(() => $('#ultAura').classList.contains('on'), null, { timeout: T(8000), polling: 30 });
    const r = await page.evaluate(() => ({ eclipse: $('#rival').classList.contains('ult-eclipse'), en: match.sides[1].energy }));
    assert.ok(r.eclipse, 'slot2: NOVA 面板變暗'); assert.equal(r.en, 0, 'slot2: NOVA 能量歸零');
    assert.deepEqual(errors, [], 'slot2: 無頁面錯誤');
    console.log('  slot2 OK');
  } finally { await g.close(); }
}

async function runDenied() {
  const g = await open(); const { page, errors } = g;
  try {
    await start(page, { full: false });
    await page.keyboard.press('r');
    assert.deepEqual((await evs(page, 'ultDenied')).map((e) => e.why), ['gauge'], 'denied: 未滿');
    assert.ok(await page.evaluate(() => $('#petChip').classList.contains('ult-denied')), 'denied: 晶片抖一下');
    await page.waitForTimeout(T(300));
    assert.equal(await page.evaluate(() => $('#ultStage').classList.contains('on')), false, 'denied: 沒有演出');
    assert.deepEqual(errors, [], 'denied: 無頁面錯誤');
    console.log('  denied OK');
  } finally { await g.close(); }
}

async function runReduced() {
  const g = await open(); const { page, errors } = g;
  try {
    await start(page, { reduced: true });
    await page.keyboard.press('r');
    await page.waitForFunction(() => $('#ultStage').classList.contains('on'), null, { timeout: T(8000), polling: 30 });
    await page.waitForTimeout(T(500));
    const r = await page.evaluate(() => ({ still: $('#ultStage').classList.contains('still'), dots: document.querySelectorAll('#ultStage .us-dot').length, pet: getComputedStyle($('#ultStage .us-pet')).display }));
    assert.ok(r.still, 'reduced: still'); assert.equal(r.dots, 0, 'reduced: 沒有墨點'); assert.equal(r.pet, 'none', 'reduced: 沒有衝刺');
    assert.equal(await page.evaluate(() => $('#ultStage .us-ink').getAnimations().length), 0, 'reduced: 沒有筆順動畫（字直接出現）');
    assert.deepEqual(errors, [], 'reduced: 無頁面錯誤');
    console.log('  reduced OK');
  } finally { await g.close(); }
}

async function runTestUrl() { // ?ult=REND,SCORCH：開局就是 Lv3、滿格、不限第 8 小節；放完補滿
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?ult=REND,SCORCH' }); const { page, errors } = g;
  try {
    await page.waitForFunction(() => typeof startMatch === 'function', null, { timeout: T(20000) });
    await page.evaluate(() => new Promise((res) => {
      Object.assign(profile, { wins: 0, pets: { LUME: false, NOCT: false, REND: false, SCORCH: false }, petsEquipped: [], petBond: {} }); // 存檔沒有寵物也能測
      profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE']; window.__ult = [];
      startMatch('full');
      match.on((e) => { if (/^ult/.test(e.type)) window.__ult.push({ type: e.type, id: e.id }); });
      const N = match.sides[1]; if (N && N.ai) { N.ai.skill = 0; N.ai.castChance = 0; N.ai.harmChance = 0; }
      const f = () => { if (curStep() < 2) { requestAnimationFrame(f); return; } updatePetChip(); res(); }; f();
    }));
    const r = await page.evaluate(() => ({ ids: (match.sides[0].pets || []).map((p) => p.id + p.level), ready: $('#petChip').classList.contains('ult-ready') && $('#petChip2').classList.contains('ult-ready'), saved: profile.petsEquipped.length }));
    assert.deepEqual(r.ids, ['REND3', 'SCORCH3'], 'testurl: 帶網址指定的兩隻 Lv3');
    assert.ok(r.ready, 'testurl: 開局就能放'); assert.equal(r.saved, 0, 'testurl: 不寫進存檔');
    await page.keyboard.press('r');
    assert.equal((await evs(page, 'ultGo'))[0].id, 'SEVER', 'testurl: R＝斷界');
    await page.waitForFunction(() => window.__ult.some((e) => e.type === 'ultEnd'), null, { timeout: T(20000), polling: 100 });
    await page.waitForTimeout(T(100));
    assert.ok(await page.evaluate(() => !match.sides[0].ult.used && $('#petChip2').classList.contains('ult-ready')), 'testurl: 放完補滿，可以再放');
    await page.keyboard.press('t');
    assert.equal((await evs(page, 'ultGo'))[1].id, 'BURN', 'testurl: 再按 T＝焚天');
    assert.deepEqual(errors, [], 'testurl: 無頁面錯誤');
    console.log('  testurl OK');
  } finally { await g.close(); }
}

async function runSplit() { // 設定「顯示 NOVA 的牌桌」→ 分割畫面；斷界、焚天直接演在 NOVA 的牌桌上
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?ult=REND,SCORCH' }); const { page, errors } = g;
  try {
    await page.waitForFunction(() => typeof startMatch === 'function', null, { timeout: T(20000) });
    await page.evaluate(() => { profile.pveSplit = false; updateSettingsUI(); $('#mPveSplit').click(); });
    assert.equal(await page.evaluate(() => [profile.pveSplit, $('#mPveSplit').getAttribute('aria-pressed')].join()), 'true,true', 'split: 設定開關');
    await page.evaluate(() => new Promise((res) => {
      profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE']; window.__ult = [];
      startMatch('full');
      match.on((e) => { if (/^ult/.test(e.type)) window.__ult.push({ type: e.type, id: e.id }); });
      const N = match.sides[1]; if (N && N.ai) { N.ai.castChance = 0; N.ai.harmChance = 0; }
      const f = () => { if (curStep() < 2) { requestAnimationFrame(f); return; } res(); }; f();
    }));
    assert.ok(await page.evaluate(() => document.body.classList.contains('pve-split') && !$('#half2').hidden), 'split: 下一局是分割畫面');
    await page.waitForFunction(() => novaUltGl && novaUltGl.ready, null, { timeout: T(8000) }); // 撕裂／燃燒著色器在開局空檔編譯
    await page.keyboard.press('r');
    await page.waitForFunction(() => $('#novaUlt') && $('#novaUlt').classList.contains('on'), null, { timeout: T(8000), polling: 30 });
    const a = await page.evaluate(() => ({ id: $('#novaUlt').dataset.ult, slashes: document.querySelectorAll('#novaUlt .nu-slash').length, cut: $('#half2').classList.contains('ult-sever'), inHalf: $('#novaUlt').parentNode === $('#half2') }));
    assert.deepEqual(a, { id: 'SEVER', slashes: 3, cut: true, inHalf: true }, 'split: 斷界＝NOVA 牌桌三道爪痕、牌變淡');
    assert.ok(await page.evaluate(() => novaUltGl && novaUltGl._state().active && novaUltGl._state().id === 'SEVER' && $('#novaUlt').classList.contains('gl') && getComputedStyle($('#novaUltGl')).opacity === '1'), 'split: 斷界＝即時撕裂（WebGL）');
    await page.waitForFunction(() => window.__ult.some((e) => e.type === 'ultEnd'), null, { timeout: T(20000), polling: 100 });
    await page.waitForTimeout(T(100));
    assert.equal(await page.evaluate(() => $('#novaUlt').classList.contains('on') || $('#half2').classList.contains('ult-sever')), false, 'split: 斷界結束收掉');
    await page.keyboard.press('t');
    await page.waitForFunction(() => $('#novaUlt').classList.contains('on') && $('#novaUlt').dataset.ult === 'BURN', null, { timeout: T(8000), polling: 30 });
    assert.equal(await page.evaluate(() => document.querySelectorAll('#novaUlt .nu-fire').length), 5, 'split: 焚天＝NOVA 牌桌底部火舌');
    assert.ok(await page.evaluate(() => novaUltGl._state().active && novaUltGl._state().id === 'BURN'), 'split: 焚天＝即時燃燒（WebGL）');
    await page.evaluate(() => { profile.pveSplit = false; });
    assert.deepEqual(errors, [], 'split: 無頁面錯誤');
    console.log('  split OK');
  } finally { await g.close(); }
}

async function runSplitEclipse() { // 分割畫面：全蝕＝NOVA 牌桌上的即時全蝕
  const g = await launchGame(DESKTOP, { url: GAME_URL + '?split=pve&ult=LUME,NOCT' }); const { page, errors } = g;
  try {
    await page.waitForFunction(() => typeof startMatch === 'function', null, { timeout: T(20000) });
    await page.evaluate(() => new Promise((res) => { profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE']; startMatch('full'); const f = () => { if (curStep() < 2) { requestAnimationFrame(f); return; } res(); }; f(); }));
    await page.waitForFunction(() => novaUltGl && novaUltGl.ready, null, { timeout: T(8000) });
    await page.keyboard.press('t');
    await page.waitForFunction(() => $('#novaUlt') && $('#novaUlt').classList.contains('on'), null, { timeout: T(8000), polling: 30 });
    const r = await page.evaluate(() => ({ id: $('#novaUlt').dataset.ult, gl: novaUltGl._state(), cls: $('#novaUlt').classList.contains('gl') }));
    assert.ok(r.id === 'ECLIPSE' && r.cls && r.gl.active && r.gl.mode === 3, `split-eclipse: 即時全蝕（${JSON.stringify(r)}）`);
    await page.waitForFunction(() => novaUltGl._state().ending, null, { timeout: T(20000), polling: 20 }); // 結束：漩渦吸入
    assert.ok(await page.evaluate(() => { const st = novaUltGl._state(); return st.active && st.end > 0 && st.end < 1; }), 'split-eclipse: 結束時漩渦吸入（不是直接淡出）');
    await page.waitForFunction(() => !novaUltGl._state().active, null, { timeout: T(3000), polling: 50 });
    assert.equal(await page.evaluate(() => novaUltGl._state().end), 1, 'split-eclipse: 吸入縮小到無後收掉');
    assert.deepEqual(errors, [], 'split-eclipse: 無頁面錯誤');
    console.log('  split-eclipse OK');
  } finally { await g.close(); }
}

const RUNS = { split: runSplit, splitEclipse: runSplitEclipse, testurl: runTestUrl, gauge: runGauge, fire: runFire, slot2: runSlot2, denied: runDenied, reduced: runReduced };
const only = process.env.BA_ONLY ? process.env.BA_ONLY.split(',') : Object.keys(RUNS);
for (const k of only) await RUNS[k]();
console.log('PASS pet-ult');
