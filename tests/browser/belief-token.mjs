// W39 信念網：詳情頁的「信物插座」。沒登記信物檔＝照舊顯示圖騰、不去抓檔案；登記了（這裡用小方塊 GLB 代替）＝舞台換成信物、
// 顯示這一層的信念句；地球的奧義墨色＝信念顏色、其他主題照舊；搭檔出手時噴一個剪影（減少動態不噴）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launchGame, DESKTOP } from './helpers.mjs';

const cube = 'data:model/gltf-binary;base64,' + fs.readFileSync(new URL('../fixtures/belief-token-cube.glb', import.meta.url)).toString('base64');
const g = await launchGame(DESKTOP);
const { page } = g;
try {
  await page.evaluate(() => {
    profile.tut1 = profile.tut2 = profile.starter = profile.latencyPrompted = true; profile.wins = 12;
    profile.pets = { LUME: true, NOCT: true, REND: false, SCORCH: false }; profile.petsEquipped = ['LUME']; save(); setTheme('dystopia');
  });

  // 沒登記：圖騰照舊，信念句照樣有
  await page.evaluate(() => openPetDetail('LUME')); await page.waitForTimeout(600);
  let s = await page.evaluate(() => ({ token: $('#pdStage').classList.contains('is-token'), belief: $('#pdBelief').textContent, shown: !$('#pdBelief').hidden }));
  assert.deepEqual(s, { token: false, belief: '信念：還會有明天', shown: true }, 'no token registered → totem stays');

  // 登記了：換成信物
  await page.evaluate((cube) => { BA.BELIEF_TOKENS.earth = { lume: [1, 2, 3] }; BA.belief.tokenUrl = () => cube; closePetDetail(); openPetDetail('LUME'); }, cube);
  await page.waitForFunction(() => $('#pdStage').classList.contains('is-token'), null, { timeout: 5000 });
  s = await page.evaluate(() => ({ view: !!($('#pdStage').__petArt && $('#pdStage').__petArt.isToken), canvas: !!$('#pdStage .bt-canvas') }));
  assert.deepEqual(s, { view: true, canvas: true }, 'token stage mounted');
  await page.evaluate(() => petDetailSelect(1)); // 換層不出錯
  await page.evaluate(() => closePetDetail());
  assert.equal(await page.evaluate(() => !!document.querySelector('.bt-canvas')), false, 'token canvas released');

  // 奧義墨色：地球＝信念色；霓虹照舊
  const ink = await page.evaluate(() => { const st = ULT_STAGE(); ultSetArt(st, 'SANCT'); const a = st.style.getPropertyValue('--ult-ink'); setTheme('neon'); ultSetArt(st, 'SANCT'); const b = st.style.getPropertyValue('--ult-ink'); setTheme('dystopia'); return { a, b }; });
  assert.ok(ink.a.startsWith('linear-gradient') && ink.b === '', 'ult ink follows belief color only on earth');

  // 噴漆剪影：地球的玩家出手才噴；對手不噴；減少動態不噴；其他主題不噴
  const spray = await page.evaluate(() => {
    const n = () => document.querySelectorAll('.belief-spray').length;
    beliefSpray({ side: 0, id: 'SCORCH' }); const a = n();
    beliefSpray({ side: 1, id: 'SCORCH' }); const b = n();
    profile.reducedMotion = true; beliefSpray({ side: 0, id: 'SCORCH' }); const c = n(); profile.reducedMotion = false;
    setTheme('neon'); beliefSpray({ side: 0, id: 'SCORCH' }); const d = n(); setTheme('dystopia');
    return [a, b, c, d];
  });
  assert.deepEqual(spray, [1, 1, 1, 1], 'spray only for earth player, not reduced motion');

  assert.deepEqual(g.errors, [], 'no errors');
  console.log('PASS belief-token');
} finally { await g.close(); }
