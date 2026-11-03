// W23 節奏模式（設計 docs/design/w23-rhythm-mode.md）：預設開局就是節奏模式；用真的鍵盤事件（keydown／keyup）在拍擊點拍、
// 長按牌按滿兩拍放開；律動分進總分、NOVA 也踩拍；結算的回放在頁面內與 Node 重播逐位元相同（含放開輸入）。
// 用法：node tests/browser/rhythm-mode.mjs（建議 BA_GPU=1）
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { launchGame, DESKTOP, T } from './helpers.mjs';
const require = createRequire(import.meta.url);
['config', 'chart', 'deal', 'judge', 'layers', 'scene', 'pets', 'flick', 'rhythm'].forEach((m) => require(`../../src/${m}.js`));
require('../../src/engine/schedule.js'); require('../../src/engine/match.js'); require('../../src/engine/novaAi.js');
require('../../src/timesync.js'); require('../../src/net.js'); require('../../src/replay.js');
require('../../charts/manifest.js');
const BA = globalThis.BA;
for (const f of BA.manifest) require(`../../charts/${f}`);

const g = await launchGame(DESKTOP, { rhythm: true, url: undefined });
const { page, errors } = g;
try {
  await page.waitForFunction(() => typeof startSong === 'function', null, { timeout: T(20000) });
  await page.evaluate(() => {
    profile.tut1 = true; profile.tut2 = true; profile.starter = true;
    LATENCY.ms = 0; LATENCY.auto = false;
    const np = BA.novaProfile('hard');
    // 固定種子、NOVA 命中率拉高、不施法：練習曲短，牌堆與干擾不能靠運氣（踩拍率仍是困難 50%）
    startSong(PRACTICE_CHART, { kind: 'match', loadout: ['OVERDRIVE', 'FOG', 'LOCK'], rival: true, novaLevel: 'hard', skill: 0.9, castChance: 0, seed: 4242,
      harmChance: np.harmChance, delayMin: np.delayMin, delayMax: np.delayMax, laneGapMs: np.laneGapMs, maxEmptyMs: np.maxEmptyMs });
    window.__ev = []; match.on((e) => { if (e.type === 'rhythm') __ev.push({ side: e.side, kind: e.kind, pts: e.pts }); });
    window.__plan = []; window.__seen = new WeakSet();
    const key = (type, k) => window.dispatchEvent(new KeyboardEvent(type, { key: k, code: 'Key' + k.toUpperCase(), bubbles: true }));
    window.__auto = setInterval(() => {
      if (!state.playing) return;
      for (const t of tracks) {
        const c = ME().tops[t.id];
        if (!c || __seen.has(c) || !TW(t).active) continue;
        __seen.add(c);
        if (!match.cardIsTarget(c, ME().prevs[t.id]) || c.trap) continue;
        const B = 4 * STEP, hit = c.t0 + B;
        __plan.push({ k: t.key, at: hit, type: 'keydown' }, { k: t.key, at: c.hold ? hit + 2 * B : hit + 0.06, type: 'keyup' });
      }
      const now = inputNow();
      for (const p of __plan) if (!p.done && now >= p.at) { p.done = true; key(p.type, p.k); }
    }, 4);
  });
  const meta = await page.evaluate(() => ({ w: match.world.rhythm, rec: recorder && recorder.meta.rhythm, gap: match.world.laneGapSteps }));
  assert.ok(meta.w && meta.w.every === 2, '預設開局就是節奏模式（每兩拍）');
  assert.deepEqual(meta.rec, meta.w, '回放 meta 記下節奏模式參數');
  assert.equal(meta.gap, 0, '不套同軌最短間隔');
  await page.waitForFunction(() => !state.running && lastReplay, null, { timeout: T(90000) });
  const res = await page.evaluate(() => { clearInterval(__auto); const r = BA.replaySolo(lastReplay); return { rep: lastReplay, ev: __ev, again: { ...r.me, nova: r.nova && r.nova.score } }; });
  const mine = res.ev.filter((e) => e.side === 0), nova = res.ev.filter((e) => e.side === 1);
  const on = mine.filter((e) => e.kind === 'onbeat').length;
  console.log('# 玩家', JSON.stringify(mine.reduce((a, e) => ({ ...a, [e.kind]: (a[e.kind] || 0) + 1 }), {})), 'NOVA', JSON.stringify(nova.reduce((a, e) => ({ ...a, [e.kind]: (a[e.kind] || 0) + 1 }), {})));
  assert.ok(on >= 5, `踩在拍點上的拍牌算 ON BEAT（${on}）`);
  assert.ok(mine.filter((e) => e.kind === 'off').length <= on / 3, '準時拍幾乎都算 ON BEAT');
  assert.ok(nova.some((e) => e.kind === 'onbeat'), 'NOVA 也踩拍');
  const holds = res.rep.inputs.filter((x) => /^[asdf]$/.test(x[1]));
  if (mine.some((e) => e.kind === 'hold' || e.kind === 'holdFail')) assert.ok(mine.some((e) => e.kind === 'hold') && holds.length > 0, '長按：按滿兩拍放開＝HOLD，放開有記進回放');
  const rhythmPts = mine.filter((e) => e.pts).reduce((s, e) => s + e.pts, 0);
  assert.ok(rhythmPts > 0 && res.rep.result.score > rhythmPts, '律動分算進總分');
  const want = { score: res.rep.result.score, maxCombo: res.rep.result.maxCombo, hits: res.rep.result.hits, nova: res.rep.result.nova };
  const pick = (r) => ({ score: r.score, maxCombo: r.maxCombo, hits: r.hits, nova: r.nova });
  assert.deepEqual(pick(res.again), want, '頁面內重播＝本場');
  const node = BA.replaySolo(JSON.parse(JSON.stringify(res.rep)));
  assert.deepEqual(pick({ ...node.me, nova: node.nova && node.nova.score }), want, 'Node 重播＝本場');
  assert.deepEqual(errors, [], '無頁面錯誤');
  console.log(`PASS rhythm-mode（ON BEAT ${on}、長按放開 ${holds.length}、律動分 ${rhythmPts}／總分 ${want.score}、NOVA ${want.nova}）`);
} finally { await g.close(); }
