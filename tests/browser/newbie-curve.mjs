// W15b：新手難度曲線。新存檔預設 easy、舊存檔不動；教學勝利不計勝場（Q-T10）；選曲「新手推薦」＋預設曲（Q-T5）；
// easy 輕鬆連贏 3 場在結算建議改普通、不自動切換（Q-T6，W24 改由 BA.levelAdvice 判斷）；星級施法倍率預設 1（Q-T7）。
// 截圖：/workspace/w15-<畫面>-<主題>-<desktop|mobile>.png（BA_OUT_DIR 可改）。
// 用法：node tests/browser/newbie-curve.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { launchGame, DESKTOP, MOBILE, OUT_DIR } from './helpers.mjs';

const THEMES = ['dystopia', 'neon', 'white'];
const winMatch = (page, opts = {}) => page.evaluate((o) => {
  startSong(BA.charts.practice, { kind: 'match', novaLevel: 'easy', loadout: ['FORESIGHT'], rival: true, castChance: 0.0001, ...o });
  ME().score = 5000; match.sides[1].score = 0;
  finish();
  return { wins: profile.wins, hint: !document.querySelector('#rLevelHint').hidden, lvl: profile.novaLevel };
}, opts);
const base = () => ({ starter: true, tut1: true, tut2: true, owned: { FORESIGHT: 1 }, loadout: ['FORESIGHT'], pets: { LUME: true, NOCT: false } });

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const { page, errors } = g;
  try {
    // ---- Q-T6：新存檔 easy；舊存檔（沒有 novaLevel）normal；有 novaLevel 的照舊 ----
    const lv = await page.evaluate(() => {
      const r = {};
      localStorage.clear(); r.freshObj = freshProfile().novaLevel;
      r.fresh = adoptSavedProfile(null).novaLevel;
      r.old = adoptSavedProfile({ coins: 3, tut1: true }).novaLevel;
      r.keepEasy = adoptSavedProfile({ novaLevel: 'easy' }).novaLevel;
      r.keepHell = adoptSavedProfile({ novaLevel: 'hell' }).novaLevel;
      return r;
    });
    assert.deepEqual(lv, { freshObj: 'easy', fresh: 'easy', old: 'normal', keepEasy: 'easy', keepHell: 'hell' }, name + ': 預設難度');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    assert.equal(await page.evaluate(() => profile.novaLevel), 'easy', name + ': 全新瀏覽器 → easy');

    // ---- Q-T7：星級倍率預設 1，實際 NOVA castChance 與 novaProfile 相同 ----
    const cast = await page.evaluate(() => {
      Object.assign(profile, { starter: true, tut1: true, tut2: true, owned: { FORESIGHT: 1 }, loadout: ['FORESIGHT'] });
      startMatch('redline');
      const r = { ai: match.sides[1].ai.castChance, exp: BA.novaProfile('easy').castChance, star: BA.charts.redline.meta.difficulty };
      stopAll(); toMenu();
      return r;
    });
    assert.equal(cast.ai, cast.exp, name + ': ★' + cast.star + ' castChance ×1');

    // ---- Q-T10：教學打贏不計勝場；既有勝場不扣 ----
    const tut = await page.evaluate(() => {
      profile = Object.assign(freshProfile(), { wins: 1, pets: { LUME: false, NOCT: false } }); save();
      const one = (kind) => { startSong(BA.charts.practice, { kind, loadout: ['FOG', 'FAKE', 'ABSORB'], rival: kind !== 'tut1', castChance: 0.0001 }); ME().score = 5000; match.sides[1].score = 0; finish(); return profile.wins; };
      return { tut1: one('tut1'), tut2: one('tut2'), owned: profile.pets.LUME };
    });
    assert.deepEqual(tut, { tut1: 1, tut2: 1, owned: false }, name + ': 教學勝利不加勝場、舊的 1 勝保留、沒提早拿流明');
    await page.waitForTimeout(900);
    assert.equal(await page.evaluate(() => document.querySelector('#petGet').hidden), true, name + ': 教學後不揭示流明');

    // ---- Q-T5：新手推薦標籤＋預設曲（依 BA.songHints，不依星級） ----
    const ss = await page.evaluate((b) => {
      profile = Object.assign(freshProfile(), b); save();
      openSongSelect();
      const sel = document.querySelector('#songSelect .song-card[aria-selected="true"]').dataset.id;
      const badges = [...document.querySelectorAll('#songSelect .song-card .sc-newbie')].map((b) => b.closest('.song-card').dataset.id);
      return { sel, badges, newbie: BA.songHints.newbie, text: document.querySelector('.sc-newbie').textContent };
    }, base());
    assert.deepEqual(ss.badges.slice().sort(), ss.newbie.slice().sort(), name + ': 推薦標籤 = songHints.newbie');
    assert.equal(ss.sel, ss.newbie[0], name + ': 沒選過曲 → 預設第一首推薦');
    assert.equal(ss.text, '新手推薦');
    for (const t of THEMES) {
      await page.evaluate((t) => { setTheme(t); openSongSelect(); }, t);
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(OUT_DIR, `w15-songselect-${t}-${name}.png`) });
    }
    await page.evaluate(() => setTheme('dystopia'));
    const later = await page.evaluate(() => {
      stopAll(); profile.lastSong = 'night'; profile.wins = 3; save(); openSongSelect();
      return { sel: document.querySelector('#songSelect .song-card[aria-selected="true"]').dataset.id, badges: document.querySelectorAll('.sc-newbie').length };
    });
    assert.deepEqual(later, { sel: 'night', badges: 0 }, name + ': 選過的曲優先；3 勝後不再顯示推薦');
    await page.evaluate(() => { stopAll(); toMenu(); });

    // ---- Q-T6（W24 起 BA.levelAdvice）：easy 輕鬆連贏到第 3 場才建議；不自動切換；按「改為普通」才改 ----
    await page.evaluate((b) => { profile = Object.assign(freshProfile(), b); save(); }, base());
    let r = await winMatch(page); assert.deepEqual(r, { wins: 1, hint: false, lvl: 'easy' }, name + ': 1 勝無提示');
    r = await winMatch(page); assert.deepEqual(r, { wins: 2, hint: false, lvl: 'easy' }, name + ': 2 勝無提示');
    r = await winMatch(page); assert.deepEqual(r, { wins: 3, hint: true, lvl: 'easy' }, name + ': 3 勝提示、不自動切換');
    assert.match(await page.textContent('#rLevelHintText'), /連贏 3 場.*普通/);
    for (const t of THEMES) {
      await page.evaluate((t) => { setTheme(t); document.querySelector('#rLevelHint').scrollIntoView({ block: 'center' }); }, t);
      await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(OUT_DIR, `w15-normalhint-${t}-${name}.png`) });
    }
    await page.evaluate(() => setTheme('dystopia'));
    await page.click('#rLevelHintCta .btn-main');
    const after = await page.evaluate(() => ({ lvl: profile.novaLevel, saved: JSON.parse(localStorage.getItem(SAVE_KEY)).novaLevel, text: document.querySelector('#rLevelHintText').textContent, }));
    assert.deepEqual([after.lvl, after.saved], ['normal', 'normal'], name + ': 按了才改普通並存檔');
    assert.match(after.text, /已改為普通/);
    r = await winMatch(page, { novaLevel: 'normal' }); assert.equal(r.hint, false, name + ': 普通難度不再提示');

    // 「不用」：關掉、這個難度之後不再建議升級，難度不變
    await page.evaluate((b) => { profile = Object.assign(freshProfile(), b, { wins: 0 }); save(); }, base());
    await winMatch(page); await winMatch(page);
    r = await winMatch(page); assert.equal(r.hint, true);
    await page.click('#rLevelHintCta .btn-ghost');
    assert.equal(await page.evaluate(() => document.querySelector('#rLevelHint').hidden), true);
    r = await winMatch(page); assert.deepEqual(r, { wins: 4, hint: false, lvl: 'easy' }, name + ': 拒絕後不再建議、維持簡單');
    // 舊存檔（normal）贏再多也不提示
    await page.evaluate((b) => { profile = Object.assign(freshProfile(), b, { novaLevel: 'normal', wins: 5 }); save(); }, base());
    r = await winMatch(page, { novaLevel: 'normal' }); assert.equal(r.hint, false, name + ': normal 存檔不提示');

    assert.deepEqual(errors, [], name + ': no page errors');
    console.log(`  ${name}: ok (newbie=${ss.newbie.join(',')})`);
  } finally { await g.close(); }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
console.log('newbie-curve: all ok');
