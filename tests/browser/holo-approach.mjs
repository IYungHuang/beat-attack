// W25c 霓虹街景中央全息由遠而近：女體與半身像一次比一次近，最近時半身像盯著玩家、撕裂後回到最遠；對局回來接著走；減少動態不移動。
// 用法：node tests/browser/holo-approach.mjs（BA_OUT_DIR 指定時輸出每個階段的截圖）
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const OUT = process.env.BA_OUT_DIR;
const g = await launchGame(DESKTOP);
const { page, errors } = g;
const c = () => page.evaluate(() => bg3d._center());
const shot = async (name) => { if (OUT) await page.screenshot({ path: `${OUT}/approach-${name}.png` }); };
// 女體拆解完 → 換手到半身像
const toBust = async () => {
  await page.evaluate(() => bg3d._holo.force({ phase: 'hold', t: 999 }));
  await page.waitForFunction(() => bg3d._holo.stats().phase === 'out', null, { timeout: T(5000) });
  await page.evaluate(() => bg3d._holo.force({ t: 999 }));
  await page.waitForFunction(() => bg3d._center().mode === 'board', null, { timeout: T(5000) });
};
// 半身像結束 → 換手到女體
const toFigure = async () => {
  const show = (await c()).show;
  await page.evaluate((p) => bg3d._centerSeek(p + 1.45), show);
  await page.waitForFunction(() => bg3d._center().mode === 'figure', null, { timeout: T(8000) });
  await page.waitForFunction(() => bg3d._center().holoVis, null, { timeout: T(8000) });
};
const near = (a, lo, hi, what) => assert.ok(a >= lo && a <= hi, `${what}：${a} 不在 ${lo}～${hi}`);
// 讓女體組裝完再拍
const settleFigure = async () => { await page.evaluate(() => bg3d._holo.force({ phase: 'hold', t: 1 })); await page.waitForTimeout(T(1200)); };
const settleBust = async () => { await page.evaluate(() => bg3d._centerSeek(5)); await page.waitForTimeout(T(600)); };

try {
  await page.evaluate(() => { setTheme('neon'); toMenu(); });
  await page.waitForFunction(() => bg3d._center().street && bg3d._center().bustReady && bg3d._holo.isReady(), null, { timeout: T(30000) });
  await page.waitForFunction(() => bg3d._center().holoVis, null, { timeout: T(10000) });

  // 第 1 次：女體在最遠，而且一直往前
  let s = await c();
  assert.equal(s.step, 0); near(s.dist, 620 * 0.88, 620, '第一次女體距離');
  assert.equal(s.figZ, 120 - s.dist, '女體真的在那個位置');
  await page.waitForTimeout(T(1000));
  const s2 = await c(); assert.ok(s2.dist < s.dist, `出現期間緩慢前進：${s.dist} → ${s2.dist}`);
  await settleFigure(); await shot('1-figure');

  // 第 2 次：半身像，看板留在原地
  await toBust(); s = await c();
  assert.equal(s.step, 1); near(s.dist, 510 * 0.88, 510, '第一次半身像距離');
  assert.equal(s.bustZ, 120 - s.dist); assert.equal(s.heroZ, -430, '看板不跟著靠近');
  await settleBust(); await shot('2-bust');

  // 第 3～5 次：一路靠近
  await toFigure(); s = await c(); assert.equal(s.step, 2); near(s.dist, 420 * 0.88, 420, '第二次女體');
  await settleFigure(); await shot('3-figure');
  await toBust(); s = await c(); assert.equal(s.step, 3); near(s.dist, 300 * 0.88, 300, '第二次半身像');
  assert.equal(s.heroZ, -430, '看板仍在原地');
  await settleBust(); await shot('4-bust');
  s = await c(); assert.ok(s.bustY < 20, `靠近時半身像往下移：${s.bustY}`);
  await toFigure(); s = await c(); assert.equal(s.step, 4); near(s.dist, 230 * 0.88, 230, '第三次女體');
  await settleFigure(); await shot('5-figure');

  // 第 6 次：最近，不再轉半圈，盯著玩家
  await toBust(); s = await c();
  assert.equal(s.step, 5); assert.equal(s.staring, true); near(s.dist, 130 * 0.88, 130, '最近的半身像');
  const at = (t) => page.evaluate((t) => { bg3d._centerSeek(t); return bg3d._center(); }, t);
  const S = s.show;
  await settleBust(); await shot('6-bust-start');
  let q = await at(S - 0.05);
  assert.ok(Math.abs(q.rot - Math.PI * Math.round(q.rot / Math.PI)) < 1e-3 && Math.round(q.rot / Math.PI) % 2 === 0, `結束前正面朝前：${q.rot}`);
  assert.ok(q.glow > 0.5, `鏡頭眼亮到最強：${q.glow}`);
  const q0 = await at(6); assert.ok(q0.glow < q.glow, '之後才慢慢亮');
  await at(S - 0.3); await page.waitForTimeout(T(100)); await shot('6-bust-eye');
  q = await at(S + 0.6); assert.equal(q.tear, 1, '撕裂比平常久'); assert.ok(q.scan < 1.2 && q.scan > 0, `掃描同時退去：${q.scan}`);
  await page.waitForTimeout(T(30)); await shot('6-bust-tear');

  // 回到最遠，下一輪
  await toFigure(); s = await c();
  assert.equal(s.step, 0); assert.equal(s.round, 1); near(s.dist, 620 * 0.88, 620, '回到最遠');
  assert.equal(s.staring, false);
  const rotStart = Math.round(s.rot / Math.PI);
  assert.equal(rotStart % 2, 0, '第二輪從正面接著轉');

  // 半身像出現到一半進對局：回來接著演，距離不變
  await toBust(); await toFigure(); await toBust(); s = await c(); assert.equal(s.step, 3);
  await page.evaluate(() => { profile.loadout = ['FOG']; startMatch('full'); });
  await page.waitForFunction(() => document.body.classList.contains('in-game') && state.mode === 'song', null, { timeout: T(5000) });
  await page.waitForTimeout(T(500));
  s = await c(); assert.equal(s.bustVis, false, '對局沒有半身像');
  await page.evaluate(() => { stopAll(); toMenu(); });
  await page.waitForFunction(() => bg3d._center().street && bg3d._center().bustVis, null, { timeout: T(8000) });
  s = await c(); assert.equal(s.step, 3, '回來接著演'); near(s.dist, 300 * 0.88, 300, '距離接著走');
  // 半身像出現到一半換主題：回來輪到下一次女體
  await page.evaluate(() => setTheme('dystopia'));
  await page.waitForTimeout(T(200));
  await page.evaluate(() => setTheme('neon'));
  await page.waitForFunction(() => bg3d._center().street && bg3d._center().holoVis, null, { timeout: T(8000) });
  s = await c(); assert.equal(s.step, 4, '換回來輪到女體'); near(s.dist, 230 * 0.88, 230, '距離接著走');

  // 減少動態：固定在改版前的距離
  await page.evaluate(() => document.body.classList.add('reduced-motion'));
  await page.waitForTimeout(T(300));
  s = await c(); assert.equal(s.dist, 320); assert.equal(s.figZ, -200);
  await toBust(); await settleBust(); s = await c();
  assert.equal(s.dist, 510); assert.equal(s.bustZ, -390); assert.ok(Math.abs(s.bustY - 38) <= 1.01, `半身像原位：${s.bustY}`);
  await page.evaluate(() => document.body.classList.remove('reduced-motion'));

  // 離開街景：女體回原位
  await page.evaluate(() => setTheme('dystopia'));
  await page.waitForTimeout(T(300));
  s = await c(); assert.equal(s.street, false); assert.equal(s.bustVis, false);
  assert.deepEqual(errors, [], `page errors:\n${errors.join('\n')}`);
} finally { await g.close(); }
console.log('PASS holo-approach: 女體與半身像一次比一次近、看板留在原地、最近時盯著玩家再撕裂回到最遠、對局回來接著走、減少動態不移動');
