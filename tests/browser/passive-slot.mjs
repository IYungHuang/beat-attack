// W29 第四欄常駐牌：解鎖後第四欄只放常駐牌；對戰 NOVA 時它帶同一張弱化版，顯示在面板上；不會再出現 undefined。
// 用法：node tests/browser/passive-slot.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const SLOW = +(process.env.BA_SLOW || 1);
const g = await launchGame(DESKTOP);
const p = g.page;
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
const setup = (o) => p.evaluate((o) => {
  if (o.theme) setTheme(o.theme);
  ['CHARGE', 'OVERDRIVE', 'FOG', 'ABSORB', 'FLOW', 'HARMONYCALC'].forEach((id) => { profile.owned[id] = 1; });
  profile.wins = o.wins; profile.loadoutSlots = BA.loadoutSlots(profile); profile.loadout = o.loadout.slice(); profile.passive4 = o.passive4 || null;
  normalizeLoadout(); openBuild();
}, o);
const click = (id) => p.evaluate((id) => document.querySelector(`#ownedTiles .tile[data-id="${id}"]`).click(), id);
const state = () => p.evaluate(() => ({ loadout: profile.loadout.slice(), passive4: profile.passive4 || null, hint: $('#buildHint').textContent,
  slots: Object.fromEntries([...document.querySelectorAll('#ownedTiles .tile')].map((t) => [t.dataset.id, t.querySelector('.slot').textContent])) }));
try {
  // 霓虹卡牆單點流程：解鎖前滿三張就不能再加，常駐牌也一樣
  await setup({ theme: 'neon', wins: 0, loadout: ['CHARGE', 'OVERDRIVE', 'FOG'] });
  await p.evaluate(() => { ['ABSORB', 'FLOW', 'HARMONYCALC'].forEach((id) => { delete profile.owned[id]; }); ['ABSORB', 'FLOW'].forEach((id) => { profile.owned[id] = 1; }); profile.loadoutSlots = BA.loadoutSlots(profile); renderBuild(); });
  await click('FLOW');
  let s = await state();
  assert.equal(s.passive4, null, 'locked: no fourth slot');
  assert.deepEqual(s.loadout, ['CHARGE', 'OVERDRIVE', 'FOG']);

  // 解鎖後：主動牌仍然滿三張，常駐牌進第四欄
  await setup({ theme: 'neon', wins: 8, loadout: ['CHARGE', 'OVERDRIVE', 'FOG'] });
  await click('ABSORB');
  s = await state();
  assert.deepEqual(s.loadout, ['CHARGE', 'OVERDRIVE', 'FOG'], 'active card cannot take the fourth slot');
  assert.match(s.hint, /常駐/, 'hint explains the fourth slot');
  await click('FLOW');
  s = await state();
  assert.equal(s.passive4, 'FLOW');
  assert.equal(s.slots.FLOW, '常駐', 'labelled, not undefined');
  assert.deepEqual([s.slots.CHARGE, s.slots.OVERDRIVE, s.slots.FOG], ['Q', 'W', 'E']);
  assert.ok(!(await p.evaluate(() => $('#ownedTiles').textContent)).includes('undefined'));
  await click('HARMONYCALC');
  s = await state();
  assert.equal(s.passive4, 'FLOW', 'only one fourth-slot card');
  await click('FLOW');
  s = await state();
  assert.equal(s.passive4, null, 'click again removes it');

  // QWE 沒滿：常駐牌照舊放進 QWE，NOVA 不跟著帶
  await setup({ theme: 'neon', wins: 8, loadout: ['CHARGE', 'OVERDRIVE'] });
  await click('FLOW');
  s = await state();
  assert.deepEqual([s.loadout, s.passive4], [['CHARGE', 'OVERDRIVE', 'FLOW'], null]);

  // 舊存檔有四張：常駐牌搬到第四欄，主動牌丟掉；解鎖條件不符也清掉
  await setup({ theme: 'neon', wins: 8, loadout: ['CHARGE', 'OVERDRIVE', 'FOG', 'FLOW'] });
  s = await state();
  assert.deepEqual([s.loadout, s.passive4], [['CHARGE', 'OVERDRIVE', 'FOG'], 'FLOW']);
  await setup({ theme: 'neon', wins: 8, loadout: ['CHARGE', 'OVERDRIVE', 'FOG', 'ABSORB'] });
  s = await state();
  assert.deepEqual([s.loadout, s.passive4], [['CHARGE', 'OVERDRIVE', 'FOG'], null]);

  // 地球任務單（dystopia）：4 格 #loadSlots、標籤「常駐」、.det-clip 切換、點第 4 格放回
  await setup({ theme: 'dystopia', wins: 8, loadout: ['CHARGE', 'OVERDRIVE', 'FOG'] });
  let earth = await p.evaluate(() => [...document.querySelectorAll('#loadSlots .load-slot')].map((b) => ({ on: b.classList.contains('on'), key: b.querySelector('.key').textContent })));
  assert.equal(earth.length, 4, 'earth mission sheet renders 4 slots when unlocked');
  assert.deepEqual(earth.map((x) => x.key), ['Q', 'W', 'E', '常駐']);
  assert.equal(earth[3].on, false);
  assert.ok(!(await p.evaluate(() => $('#loadSlots').textContent)).includes('undefined'));
  await p.evaluate(() => { rosterPull('FLOW'); });
  assert.equal(await p.evaluate(() => $('#cardDetail .det-clip').textContent), '派他出勤');
  await p.evaluate(() => $('#cardDetail .det-clip').click());
  assert.equal(await p.evaluate(() => profile.passive4), 'FLOW');
  assert.equal(await p.evaluate(() => $('#cardDetail .det-clip').textContent), '撤回');
  assert.equal(await p.evaluate(() => document.querySelectorAll('#loadSlots .load-slot')[3].classList.contains('on')), true);
  await p.evaluate(() => document.querySelectorAll('#loadSlots .load-slot')[3].click());
  assert.equal(await p.evaluate(() => profile.passive4), null, 'clicking 4th load-slot removes passive4');

  // 對戰 NOVA：雙方都帶，面板與回放都記得
  await setup({ theme: 'neon', wins: 8, loadout: ['CHARGE', 'OVERDRIVE', 'FOG'], passive4: 'FLOW' });
  await p.evaluate(() => { profile.novaLevel = 'hard'; startMatch('full'); });
  await p.waitForFunction(() => document.body.classList.contains('in-game') && match.sides[1].on, null, { timeout: 15000 * SLOW });
  const m = await p.evaluate(() => ({ me: ME().loadout.slice(), ai: NV().ai.passive, rec: runInit.ai.passive }));
  assert.deepEqual(m.me, ['CHARGE', 'OVERDRIVE', 'FOG', 'FLOW'], 'player carries it');
  assert.equal(m.ai.id, 'FLOW', 'NOVA carries the same card');
  assert.equal(m.rec.id, 'FLOW', 'replay records it');
  await p.waitForFunction(() => $('#rvTags').textContent.includes('舞者'), null, { timeout: 5000 * SLOW });
  assert.equal(await p.evaluate(() => document.querySelectorAll('#dock .abil').length), 3, 'hand stays three cards');
  await p.waitForSelector('#arcanaPins .arc-pin[data-id="FLOW"].in', { timeout: 5000 * SLOW });

  // 沒帶第四欄：NOVA 沒有常駐，也不多欄位
  await setup({ theme: 'neon', wins: 8, loadout: ['CHARGE', 'OVERDRIVE', 'FOG'] });
  await p.evaluate(() => startMatch('full'));
  await p.waitForFunction(() => document.body.classList.contains('in-game') && match.sides[1].on && !!match.sides[1].ai, null, { timeout: 15000 * SLOW });
  assert.equal(await p.evaluate(() => 'passive' in NV().ai), false, 'no field when unused');

  assert.deepEqual(errors, [], 'no page errors');
  console.log('passive-slot OK');
} finally { await g.browser.close(); }
