// W10c1：真瀏覽器打一場單人局（自動拍牌、真時鐘、不固定的幀率），結算時產生的回放在頁面內與 Node 重播，結果逐位元相同。
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { launchGame, DESKTOP, T } from './helpers.mjs';
const require = createRequire(import.meta.url);
require('../../src/config.js'); require('../../src/chart.js'); require('../../src/deal.js'); require('../../src/judge.js'); require('../../src/layers.js');
require('../../src/engine/schedule.js'); require('../../src/engine/match.js'); require('../../src/engine/novaAi.js');
require('../../src/timesync.js'); require('../../src/net.js'); require('../../src/replay.js');
require('../../charts/manifest.js');
const BA = globalThis.BA;
for (const f of BA.manifest) require(`../../charts/${f}`);

const g = await launchGame(DESKTOP);
const page = g.page;
try {
  await page.evaluate(() => { profile.tut1 = true; profile.tut2 = true; profile.starter = true; renderMenu(); });
  // practice 譜面（24 秒）對 NOVA 普通，帶會施法的卡組；自動拍牌＋每 4 秒用一次卡
  await page.evaluate(() => {
    const np = BA.novaProfile('hard');
    startSong(PRACTICE_CHART, { kind: 'match', loadout: ['OVERDRIVE', 'FOG', 'LOCK'], rival: true, novaLevel: 'hard', skill: np.skill, castChance: np.castChance, harmChance: np.harmChance, delayMin: np.delayMin, delayMax: np.delayMax, laneGapMs: np.laneGapMs, maxEmptyMs: np.maxEmptyMs, energy: 100 });
    window.__seen = new WeakSet();
    window.__auto = setInterval(() => {
      if (!state.playing) return;
      for (const t of tracks) {
        const id = t.id, c = ME().tops[id];
        if (c && !__seen.has(c) && TW(t).active) { __seen.add(c); if (match.cardIsTarget(c, ME().prevs[id]) && !c.trap) setTimeout(() => { if (ME().tops[id] === c) slap(t); }, 350 + Math.random() * 450); }
      }
    }, 30);
    window.__abil = setInterval(() => { if (state.playing) useAbility(Math.floor(Math.random() * 3)); }, 4000);
  });
  await page.waitForFunction(() => !state.running && lastReplay, null, { timeout: T(60000) });
  const res = await page.evaluate(() => { clearInterval(__auto); clearInterval(__abil); const r = BA.replaySolo(lastReplay); return { rep: lastReplay, again: { ...r.me, nova: r.nova && r.nova.score } }; });
  const rep = res.rep;
  assert.ok(rep.inputs.length > 10, '有記錄到輸入：' + rep.inputs.length);
  assert.ok(rep.inputs.some((x) => /^[0-2]$/.test(x[1])), '有用卡');
  assert.ok(rep.result.score > 0, '有得分');
  const want = { score: rep.result.score, maxCombo: rep.result.maxCombo, hits: rep.result.hits, nova: rep.result.nova };
  const pick = (r) => ({ score: r.score, maxCombo: r.maxCombo, hits: r.hits, nova: r.nova });
  assert.deepEqual(pick(res.again), want, '頁面內重播＝本場');
  const node = BA.replaySolo(JSON.parse(JSON.stringify(rep)));
  assert.deepEqual(pick({ ...node.me, nova: node.nova && node.nova.score }), want, 'Node 重播＝本場（同一份 JSON）');
  const casts = node.events.filter((e) => e.type === 'castQueued').length;
  console.log('# 本場', JSON.stringify(want), '輸入', rep.inputs.length, '施法', casts, '回放大小', JSON.stringify(rep).length, 'bytes');
  console.log('PASS replay (browser record → page/Node replay identical)');

  // W10c2：分享網址往返——編碼成 #r= 網址，重新載入頁面直接開回放畫面，播放到結束，結果與原場相同
  const code = await page.evaluate(() => BA.replayEncode(lastReplay));
  assert.match(code, /^r1\./);
  console.log('# 回放網址長度', code.length);
  const nodeBack = await BA.replayDecode(code);
  assert.deepEqual(nodeBack, JSON.parse(JSON.stringify(rep)), 'Node 解得回同一份回放');
  const base = page.url().split('#')[0];
  await page.goto(base + '#r=' + code);
  await page.waitForSelector('#replayView', { state: 'visible', timeout: T(10000) });
  assert.match(await page.textContent('#rpInfo'), new RegExp('原場分數：' + rep.result.score));
  await page.click('#rpPlay');
  await page.waitForFunction(() => state.running && playback, null, { timeout: T(10000) });
  // 觀看中不能操作：按鍵與點擊都不進引擎
  const before = await page.evaluate(() => match.sides[0].hits + match.sides[0].wrongs + match.sides[0].misses * 0);
  await page.evaluate(() => { for (const t of tracks) slap(t); harmony(); useAbility(0); });
  assert.equal(await page.evaluate(() => match.sides[0].hits + match.sides[0].wrongs + match.sides[0].misses * 0), before, '觀看中輸入被忽略');
  await page.waitForSelector('#replayView', { state: 'visible', timeout: T(60000) });
  const status = await page.textContent('#rpStatus');
  assert.match(status, /與原場完全相同/, status);
  // 設定 → 存檔管理「▶ 開啟回放檔」：選 .bareplay 檔直接進回放畫面
  await page.goto(base);
  await page.waitForSelector('#btnOpenSettings', { state: 'visible', timeout: T(10000) });
  await page.click('#btnOpenSettings');
  await page.click('#tabData');
  await page.waitForSelector('#btnOpenReplay', { state: 'visible', timeout: T(10000) });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: T(10000) }), page.click('#btnOpenReplay')]);
  await chooser.setFiles({ name: `beat-attack-${rep.chart}-${rep.seed}.bareplay`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(rep)) });
  await page.waitForSelector('#replayView', { state: 'visible', timeout: T(10000) });
  assert.match(await page.textContent('#rpInfo'), new RegExp('原場分數：' + rep.result.score));
  assert.equal(await page.isVisible('#rpPlay'), true, '回放檔可以播放');
  // 壞掉的回放碼：顯示錯誤，不炸
  await page.goto(base + '#r=r1.notavalidcode');
  await page.waitForSelector('#replayView', { state: 'visible', timeout: T(10000) });
  assert.match(await page.textContent('#rpStatus'), /無法開啟回放/);
  assert.deepEqual(g.errors, []);
  console.log('PASS replay share (#r= URL round trip, playback identical)');
} finally { await g.close(); }
