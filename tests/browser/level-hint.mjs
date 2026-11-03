// W24 Task 7：結算的難度建議（設計 docs/design/w24-onboarding-settings.md §8；規則 BA.levelAdvice）
// 連輸 3 場跳降級建議、按「不用」後第 4、5 場不跳、第 6 場再跳；改難度一鍵生效；踩拍率 < 10% 但拍中正常 → 建議延遲校正（打開設定的音訊頁）。
// 用法：node tests/browser/level-hint.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const g = await launchGame(DESKTOP, { rhythm: true });
const { page, errors } = g;
// 打一場（不真的打）：開局、設定分數與律動統計、結算；回傳建議框狀態
const play = (o) => page.evaluate(async (o) => {
  startSong(BA.charts.practice, { kind: 'match', loadout: [], rival: true, novaLevel: o.level, castChance: 0.0001, skill: 0.0001 });
  ME().score = o.me; NV().score = o.nova;
  if (o.rb) { Object.assign(rbStat(0), o.rb); ME().hits = o.hits; }
  finish();
  await new Promise((r) => setTimeout(r, 50));
  return { shown: !$('#rLevelHint').hidden, text: $('#rLevelHintText').textContent, btns: [...$('#rLevelHintCta').querySelectorAll('button')].map((b) => b.textContent) };
}, o);
const click = (txt) => page.evaluate((txt) => [...$('#rLevelHintCta').querySelectorAll('button')].find((b) => b.textContent.includes(txt)).click(), txt);
try {
  await page.evaluate(() => { profile.novaLevel = 'normal'; delete profile.levelHist; });
  const lose = { level: 'normal', me: 100, nova: 500 };
  assert.equal((await play(lose)).shown, false, '輸 1 場');
  assert.equal((await play(lose)).shown, false, '輸 2 場');
  let r = await play(lose);
  assert.equal(r.shown, true, '連輸 3 場跳降級建議');
  assert.match(r.text, /簡單/); assert.deepEqual(r.btns, ['改為簡單', '不用']);
  await click('不用');
  assert.equal(await page.evaluate(() => $('#rLevelHint').hidden), true);
  assert.equal((await play(lose)).shown, false, '拒絕後第 4 場不跳');
  assert.equal((await play(lose)).shown, false, '第 5 場不跳');
  r = await play(lose);
  assert.equal(r.shown, true, '第 6 場再跳');
  await click('改為簡單');
  assert.equal(await page.evaluate(() => profile.novaLevel), 'easy');
  assert.match(await page.textContent('#rLevelHintText'), /已改為簡單/);

  // 延遲優先：拍中正常但幾乎沒踩在拍上
  r = await play({ level: 'easy', me: 100, nova: 500, rb: { on: 2, off: 38 }, hits: 40 });
  assert.equal(r.shown, true); assert.match(r.text, /延遲/);
  await click('延遲校正');
  await page.waitForFunction(() => !$('#settingsModal').hidden && $('#tabAudio').getAttribute('aria-selected') === 'true', null, { timeout: T(3000) });
  await page.evaluate(() => closeSettings());

  // 換難度後歸零：簡單贏 3 場且輕鬆 → 建議升普通
  const win = { level: 'easy', me: 1500, nova: 1000 };
  await play(win); await play(win);
  r = await play(win);
  assert.equal(r.shown, true, '輕鬆連贏 3 場'); assert.match(r.text, /普通/);
  // 舊的「簡單贏 3 場改普通」提示不再單獨出現（normalHintSeen 不再使用）
  assert.equal(await page.evaluate(() => profile.normalHintSeen), undefined);
  assert.deepEqual(errors, [], `page errors:\n${errors.join('\n')}`);
  console.log('PASS level-hint: 連輸 3 場降級建議、拒絕冷卻 3 場、一鍵改難度、延遲校正優先、輕鬆連贏升級');
} finally {
  await g.close();
}
