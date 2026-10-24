// W10c5 天賦樹骨架：第一次打贏 NOVA 解鎖（結算出現入口）、介紹與推薦、依序點、構築畫面徽章、重置（第一次免費）。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const page = g.page;
try {
  await page.evaluate(() => { profile.tut1 = true; profile.tut2 = true; profile.starter = true; profile.wins = 0; profile.coins = 1000;
    profile.owned = { FOG: 1, ABSORB: 1, OVERDRIVE: 1 }; profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE']; save(); renderMenu(); });
  // 打一場並「贏」：結算前把分數設高
  await page.evaluate(() => { startMatch(); });
  await page.waitForFunction(() => state.running, null, { timeout: T(10000) });
  await page.waitForTimeout(T(1500));
  await page.evaluate(() => { ME().score = 99999; ME().wrongs = 6; ME().traps = 2; ME().hits = 10; finish(); });
  await page.waitForSelector('#results', { state: 'visible' });
  const btns = await page.evaluate(() => [...document.querySelectorAll('#rCta button')].map((b) => b.textContent));
  assert.ok(btns.includes('天賦樹已解鎖！'), JSON.stringify(btns));
  await page.click('#rCta >> text=天賦樹已解鎖！');
  await page.waitForSelector('#talents', { state: 'visible' });
  assert.equal(await page.isVisible('#tlIntro'), true, '第一次有介紹');
  assert.match(await page.textContent('#tlIntro'), /防禦流/, '拍錯多 → 推薦防禦流');
  assert.match(await page.textContent('#tlPoints'), /已用 0／1/);
  // 點防禦流第 1 個；點數用完後沒有按鈕
  await page.click('[data-learn="guard"]');
  assert.deepEqual(await page.evaluate(() => BA.talentNorm(profile.talents)), { rhythm: 0, hex: 0, guard: 1 });
  assert.equal(await page.$$eval('[data-learn]', (x) => x.length), 0, '點數用完');
  // 返回結算；再開不再出現介紹
  await page.click('#tlBack');
  await page.waitForSelector('#results', { state: 'visible' });
  await page.evaluate(() => openTalents());
  assert.equal(await page.isVisible('#tlIntro'), false);
  // 構築畫面：主修防禦流 → 吸收卡有徽章，霧化沒有；天賦樹入口出現
  await page.evaluate(() => openBuild());
  await page.waitForSelector('#build', { state: 'visible' });
  assert.equal(await page.isVisible('#bTalents'), true);
  const badges = await page.$$eval('#ownedTiles .tile', (ts) => ts.map((t) => [t.textContent.includes('防禦流加成'), t.innerHTML.includes('ABSORB') || t.textContent.includes('吸收')]));
  assert.ok(badges.some(([b, abs]) => b && abs), '吸收卡有徽章：' + JSON.stringify(badges));
  assert.equal(badges.filter(([b]) => b).length, 1, '只有對應的卡有徽章');
  // 重置：第一次免費（要按兩次確認），第二次要金幣
  await page.evaluate(() => openTalents(openBuild));
  const coins0 = await page.evaluate(() => profile.coins); // 剛才贏了一場，有拿到金幣
  await page.click('#tlReset'); await page.click('#tlReset');
  assert.deepEqual(await page.evaluate(() => [BA.talentSpent(profile.talents), profile.coins, profile.talentResets]), [0, coins0, 1]);
  await page.click('[data-learn="hex"]');
  await page.click('#tlReset'); await page.click('#tlReset');
  assert.deepEqual(await page.evaluate(() => [BA.talentSpent(profile.talents), profile.coins]), [0, coins0 - 200]);
  // 對戰時天賦進 growth.talent（全 0）；每日挑戰不帶
  await page.evaluate(() => { profile.talents = BA.talentLearn(profile, 'guard'); save(); });
  const g1 = await page.evaluate(() => { startMatch(); const x = ME().growth && ME().growth.talent; toMenu(); return x; });
  assert.ok(g1 && g1.wrongPenaltyPct === 0, '對戰帶天賦：' + JSON.stringify(g1));
  const g2 = await page.evaluate(() => { startDaily(); const x = ME().growth; toMenu(); return x; });
  assert.equal(g2, null, '每日挑戰不帶天賦');
  assert.deepEqual(g.errors, []);
  console.log('PASS talents');
} finally { await g.close(); }
