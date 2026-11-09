// W42 地球「練手」＝教學錄音帶：第一卷＝教學 1、第二卷＝教學 2、索引卡盒＝機制圖鑑、檔案盒收工；
// 聽完的那卷打勾（data-t1／data-t2）、第二卷沒解鎖時不能按；進度是桌上的鉛筆字；其他主題照舊。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page } = g;
try {
  const open = (theme, t1, t2) => page.evaluate(([theme, t1, t2]) => {
    profile.tut1 = t1; profile.tut2 = t2; profile.starter = true; profile.latencyPrompted = true; save(); setTheme(theme); toMenu(); openTraining();
  }, [theme, t1, t2]);

  await open('dystopia', false, false); await page.waitForTimeout(200);
  let s = await page.evaluate(() => ({ title: getComputedStyle($('#trainingModal .dialog-title-box')).display, tags: ['#mTut1', '#mTut2', '#mCodex', '#trClose'].map((q) => $(q).dataset.tag).join('|'),
    t1: $('#trainingModal').dataset.t1, locked: $('#mTut2').disabled, hint: $('#trHintText').textContent }));
  assert.deepEqual(s, { title: 'none', tags: '第一卷 · 操作|第二卷 · 構築|機制|收工', t1: '0', locked: true, hint: '先從第一卷聽起。' }, 'fresh player');

  await open('dystopia', true, false); await page.waitForTimeout(200);
  s = await page.evaluate(() => ({ t1: $('#trainingModal').dataset.t1, t2: $('#trainingModal').dataset.t2, locked: $('#mTut2').disabled, hint: $('#trHintText').textContent,
    tick: getComputedStyle($('#mTut1'), '::after').content.includes('✓') }));
  assert.deepEqual(s, { t1: '1', t2: '0', locked: false, hint: '接著聽第二卷：聽完就能派人、去黑市。', tick: true }, 'lesson 1 done');

  // 索引卡盒＝機制圖鑑；Esc 收工
  await page.click('#mCodex');
  assert.equal(await page.evaluate(() => !$('#codexModal').hidden), true, 'card box opens the codex');
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => $('#trainingModal').hidden), true, 'Esc closes the practice desk');

  // 霓虹：原本的對話框
  await open('neon', true, false); await page.waitForTimeout(200);
  s = await page.evaluate(() => ({ title: getComputedStyle($('#trainingModal .dialog-title-box')).display !== 'none', btn: $('#mTut2').textContent.trim(), hint: $('#trHintText').textContent }));
  assert.deepEqual(s, { title: true, btn: '開始特訓 2', hint: '特訓進度 1/2：請繼續完成【教學 2】，解鎖能力卡構築與黑市商城！' }, 'neon untouched');

  assert.deepEqual(g.errors, [], 'no errors');
  console.log('PASS practice-earth');
} finally { await g.close(); }
