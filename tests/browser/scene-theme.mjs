// W18d 場景事件綁主題：一般對戰 NOVA（startMatch）與每日挑戰（startDaily）依 profile.theme 帶入場景；
// 設定可關；網址 ?scene= 優先（含 off）；訓練、本地雙人、直接呼叫 startSong 不開。BA_ONLY=a,b 只跑指定段落。
import assert from 'node:assert/strict';
import { launchGame, GAME_URL, DESKTOP, T } from './helpers.mjs';

async function open(q = '', beforeGoto) {
  const g = await launchGame(DESKTOP, { url: GAME_URL + q, beforeGoto, scenes: true });
  await g.page.waitForFunction(() => typeof startMatch === 'function' && typeof BA !== 'undefined' && !!BA.sceneForTheme, null, { timeout: T(20000) });
  return g;
}
const sceneOf = (page, how) => page.evaluate((how) => {
  if (typeof stopAll === 'function') stopAll();
  if (!profile.loadout.length) profile.loadout = ['FOG']; // 新存檔沒有卡組時 startMatch 不開局
  if (how === 'daily') startDaily();
  else if (how === 'tut2') startSong(BA.charts.practice, { kind: 'tut2', loadout: ['FOG'], rival: true, skill: 0.5, castChance: 0.5 });
  else if (how === 'direct') startSong(BA.charts.practice, { kind: 'match', loadout: [], rival: true, skill: 0.5, castChance: 0.0001 });
  else startMatch();
  const sf = match.world.sceneFx; return sf ? sf.scene : null;
}, how);

async function runTheme() {
  const g = await open();
  const { page, errors } = g;
  try {
    for (const [th, sc] of [['white', 'serene'], ['neon', 'neon'], ['dystopia', 'dystopia']]) {
      await page.evaluate((th) => { setTheme(th); delete profile.sceneEvents; }, th);
      assert.equal(await sceneOf(page), sc, `theme: ${th} 主題的一般對戰帶入 ${sc}`);
    }
    await page.evaluate(() => setTheme('white'));
    assert.equal(await sceneOf(page, 'daily'), 'serene', 'theme: 每日挑戰也依主題帶入');
    assert.equal(await sceneOf(page, 'tut2'), null, 'theme: 訓練不開');
    assert.equal(await sceneOf(page, 'direct'), null, 'theme: 直接呼叫 startSong（測試、其他模式）不開');
    await page.evaluate(() => { profile.sceneEvents = false; });
    assert.equal(await sceneOf(page), null, 'theme: 設定關掉就不開');
    await page.evaluate(() => { profile.sceneEvents = true; stopAll(); startMatch(); setTheme('neon'); });
    assert.equal(await page.evaluate(() => match.world.sceneFx.scene), 'serene', 'theme: 開局後換主題不影響這一局');
    assert.deepEqual(errors, [], 'theme: 無頁面錯誤');
  } finally { await g.close(); }
}
// 舊存檔沒有 sceneEvents 欄位 → 開
async function runOldSave() {
  const g = await open('', (page) => page.addInitScript(() => { try { localStorage.clear(); } catch (e) { /* 略 */ } }));
  const { page, errors } = g;
  try {
    assert.equal(await page.evaluate(() => 'sceneEvents' in profile), false, 'oldSave: 新存檔沒有欄位');
    assert.ok(await sceneOf(page), 'oldSave: 沒有欄位視為開');
    assert.deepEqual(errors, [], 'oldSave: 無頁面錯誤');
  } finally { await g.close(); }
}
// 網址優先：?scene=neon 蓋過白色主題；?scene=off 強制不開
async function runUrl() {
  for (const [q, want] of [['?scene=neon', 'neon'], ['?scene=off', null]]) {
    const g = await open(q);
    const { page, errors } = g;
    try {
      await page.evaluate(() => setTheme('white'));
      assert.equal(await sceneOf(page), want, `url: ${q} → ${want}`);
      assert.deepEqual(errors, [], `url ${q}: 無頁面錯誤`);
    } finally { await g.close(); }
  }
}

// 設定面板「場景事件」開關：新存檔顯示開；點一下關、存檔、重新整理仍為關、下一局不開；再點回開
async function runToggle() {
  const g = await open('', (page) => page.addInitScript(() => { if (!sessionStorage.getItem('__t')) { sessionStorage.setItem('__t', '1'); try { localStorage.clear(); } catch (e) { /* 略 */ } } }));
  const { page, errors } = g;
  try {
    const st = () => page.evaluate(() => { updateSettingsUI(); const b = $('#mSceneEvents'); return b ? { pressed: b.getAttribute('aria-pressed'), text: b.querySelector('span').textContent } : null; });
    assert.deepEqual(await st(), { pressed: 'true', text: '開' }, 'toggle: 新存檔顯示開');
    await page.evaluate(() => $('#mSceneEvents').click());
    assert.equal(await page.evaluate(() => profile.sceneEvents), false, 'toggle: 點一下關');
    assert.deepEqual(await st(), { pressed: 'false', text: '關' }, 'toggle: 按鈕顯示關');
    await page.reload();
    await page.waitForFunction(() => typeof startMatch === 'function', null, { timeout: T(20000) });
    assert.equal(await page.evaluate(() => profile.sceneEvents), false, 'toggle: 重新整理後仍為關（有存檔）');
    assert.equal(await sceneOf(page), null, 'toggle: 關掉時下一局不開');
    await page.evaluate(() => $('#mSceneEvents').click());
    assert.equal(await page.evaluate(() => profile.sceneEvents), true, 'toggle: 再點回開');
    assert.deepEqual(errors, [], 'toggle: 無頁面錯誤');
  } finally { await g.close(); }
}

// 模型依目前場景載入：新存檔（躁動）只載躁動道具；換到靜謐補載百合、換到霓虹補載兩台車；關掉開關＋重新整理就都不載
const loaded = (page) => page.evaluate(() => ['car-predator', 'car-warden', 'prop-monitor', 'prop-cap', 'prop-lily'].filter((k) => document.querySelector(`script[src*="${k}"]`)));
async function runAssets() {
  const g = await open('', (page) => page.addInitScript(() => { if (!sessionStorage.getItem('__a')) { sessionStorage.setItem('__a', '1'); try { localStorage.clear(); } catch (e) { /* 略 */ } } }));
  const { page, errors } = g;
  try {
    await page.waitForTimeout(T(800));
    const a0 = await loaded(page);
    assert.ok(a0.includes('prop-monitor') && !a0.includes('prop-lily') && !a0.includes('car-predator'), `assets: 躁動主題只載躁動道具（${a0}）`);
    await page.evaluate(() => setTheme('white'));
    await page.waitForTimeout(T(300));
    assert.ok((await loaded(page)).includes('prop-lily'), 'assets: 換到靜謐補載百合');
    await page.evaluate(() => setTheme('neon'));
    await page.waitForFunction(() => !!document.querySelector('script[src*="car-predator"]'), null, { timeout: T(5000) });
    await page.evaluate(() => { profile.sceneEvents = false; save(); });
    await page.reload();
    await page.waitForFunction(() => typeof startMatch === 'function', null, { timeout: T(20000) });
    await page.waitForTimeout(T(800));
    assert.deepEqual(await loaded(page), [], 'assets: 關掉開關後重新整理不載任何場景模型');
    assert.deepEqual(errors, [], 'assets: 無頁面錯誤');
  } finally { await g.close(); }
}
// 模型被擋掉（載入失敗）時開一般對戰：無頁面錯誤、引擎照常排場景
async function runBlocked() {
  const g = await open('', (page) => page.route(/assets\/models\/(car|prop)-[a-z]+\.js/, (r) => r.abort()));
  const { page, errors } = g;
  try {
    await page.evaluate(() => setTheme('white'));
    await page.waitForTimeout(T(500));
    assert.equal(await sceneOf(page), 'serene', 'blocked: 照常排場景');
    const bad = errors.filter((e) => !/net::ERR_FAILED|Failed to load resource/.test(e)); assert.deepEqual(bad, [], 'blocked: 除了載入失敗本身之外無頁面錯誤：' + bad.join(' | '));
  } finally { await g.close(); }
}

const RUNS = { assets: runAssets, blocked: runBlocked, toggle: runToggle, theme: runTheme, oldSave: runOldSave, url: runUrl };
const only = (process.env.BA_ONLY || '').split(',').filter(Boolean);
for (const [k, f] of Object.entries(RUNS)) {
  if (only.length && !only.includes(k)) continue;
  await f();
  console.log(`${k} OK`);
}
console.log('scene-theme：' + (only.length ? only.join(',') : '全部') + ' 通過');
