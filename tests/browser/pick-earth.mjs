// W38 地球「新人報到」：三選一的每張牌＝一份應徵者人事卡攤在桌上；已經有的人寫「舊識」；點了照常立刻收進卡庫，畫面另外複製一份蓋「錄用」收走。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page } = g;
try {
  const open = (theme) => page.evaluate((theme) => {
    profile.tut1 = profile.tut2 = profile.starter = profile.latencyPrompted = true;
    const ids = Object.keys(BA.CONFIG.abil).filter((k) => !BA.CONFIG.abil[k].hex).slice(0, 3);
    profile.owned = { [ids[0]]: 2 }; save(); setTheme(theme);
    openPick('目標達成 · 3 選 1', '來源 2', ids, () => {}, { recommend: ids[1] });
    return ids;
  }, theme);

  const ids = await open('dystopia');
  await page.waitForTimeout(200);
  const earth = await page.evaluate((ids) => ({
    head: $('#pkHead').textContent, headShown: getComputedStyle($('#pkHead')).display !== 'none', titleShown: getComputedStyle($('#pkTitle')).display !== 'none',
    names: [...document.querySelectorAll('#pkTiles .tile .pk-nm')].map((n) => n.textContent),
    pcShown: getComputedStyle(document.querySelector('#pkTiles .tile .pk-pc')).display !== 'none',
    old: document.querySelector(`#pkTiles .tile[data-id="${ids[0]}"] .cnt`).textContent,
    rec: !!document.querySelector(`#pkTiles .tile[data-id="${ids[1]}"] .rec-badge`),
  }), ids);
  assert.deepEqual(earth, {
    head: '新人報到 · 3 選 1', headShown: true, titleShown: false,
    names: await page.evaluate((ids) => ids.map((id) => ABIL[id].name), ids), pcShown: true, old: '舊識 ×2 · 可作升級材料', rec: true,
  }, 'earth personnel cards');

  await page.click(`#pkTiles .tile[data-id="${ids[2]}"]`);
  const after = await page.evaluate((id) => ({ owned: profile.owned[id], closed: $('#pickModal').hidden, fx: !!document.querySelector('.pk-fx .pk-stamp') }), ids[2]);
  assert.deepEqual(after, { owned: 1, closed: true, fx: true }, 'pick takes effect at once; stamp copy plays');
  await page.waitForTimeout(1300);
  assert.equal(await page.evaluate(() => !!document.querySelector('.pk-fx')), false, 'stamp copy cleans up');

  // 其他主題：還是原本的大牌，沒有人事卡
  await open('neon'); await page.waitForTimeout(200);
  const neon = await page.evaluate(() => ({ pc: getComputedStyle(document.querySelector('#pkTiles .tile .pk-pc')).display, head: getComputedStyle($('#pkHead')).display, title: getComputedStyle($('#pkTitle')).display !== 'none' }));
  assert.deepEqual(neon, { pc: 'none', head: 'none', title: true }, 'neon untouched');

  assert.deepEqual(g.errors, [], 'no errors');
  console.log('PASS pick-earth');
} finally { await g.close(); }
