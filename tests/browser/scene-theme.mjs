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

const RUNS = { theme: runTheme, oldSave: runOldSave, url: runUrl };
const only = (process.env.BA_ONLY || '').split(',').filter(Boolean);
for (const [k, f] of Object.entries(RUNS)) {
  if (only.length && !only.includes(k)) continue;
  await f();
  console.log(`${k} OK`);
}
console.log('scene-theme：' + (only.length ? only.join(',') : '全部') + ' 通過');
