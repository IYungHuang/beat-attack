// 對局黃金向量（W6a）：同種子＋同輸入腳本 → 分數軌跡逐位元相同。
//   node tests/browser/match-golden.mjs --capture   -> (重)寫 tests/fixtures/match-golden-<曲>.json
//   node tests/browser/match-golden.mjs             -> 比對 fixture（失敗時印出第一個差異）
// W6b／W6c 搬家必須維持一致；W6e 有意改規則時才重擷（PR 要附差異說明）。只用 full、night、overclock（W3 不改這三首）。
//
// 作法：在「一次同步的 page.evaluate」內跑完整首，rAF 與 scheduler 都不會插隊；時間全部走虛擬時鐘 clockOverride，
// 規則推進直接呼叫 match.advance(now)（5 ms 細分；W6b 起 bot 經 match.input 出手）。確定性 bot 只依牌面與排程時刻出手，不看真實時間。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RUN } from './match-bot.mjs';
import { launchGame, DESKTOP } from './helpers.mjs';

const FIX_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const fixtureOf = (id) => path.join(FIX_DIR, `match-golden-${id}.json`);
// [fixture 名稱, 曲目, 種子, 情境]。前三個是 W6a 的原始向量（預設卡組 OVERDRIVE／FOG／ABSORB、normal、第 8／24／40 小節用卡），不得重擷。
// 多卡組情境（W6c 前補，W6b 後的 main 擷取）：涵蓋 MIRROR、LOCK、STEAL、FORESIGHT、TIMESTOP、FORCELINK、FAKE，
// 每 4 小節依序嘗試用卡（能量不足自然失敗），NOVA 用 hard／hell 讓施法確實發生；額外記錄雙方施法與用卡次數。
const SONGS = [['full', 'full', 4242], ['night', 'night', 4242], ['overclock', 'overclock', 4242],
  ['deck-tempo', 'full', 4242, { loadout: ['FORESIGHT', 'TIMESTOP', 'FORCELINK'], lvl: 'hell', every: 4 }],
  ['deck-counter', 'overclock', 4242, { loadout: ['MIRROR', 'LOCK', 'STEAL'], lvl: 'hell', every: 4 }],
  ['deck-fake', 'full', 777, { loadout: ['FAKE', 'MIRROR', 'FORESIGHT'], lvl: 'hard', every: 4 }],
  ['deck-mix', 'overclock', 99, { loadout: ['STEAL', 'FORCELINK', 'LOCK'], lvl: 'hell', every: 4 }],
  // W10a 新卡情境
  ['deck-cleanse', 'full', 4243, { loadout: ['CLEANSE', 'DECOY', 'REVERSE'], lvl: 'hell', every: 4 }],
  ['deck-skim', 'overclock', 4242, { loadout: ['SKIM', 'MIRROR', 'OVERDRIVE'], lvl: 'hard', every: 4 }],
  // W11 寵物情境：流明要在 NOVA 放控制時真的觸發
  ['deck-pet', 'full', 4244, { loadout: ['DECOY', 'REVERSE', 'OVERDRIVE'], lvl: 'hell', every: 4, pet: 'LUME' }],
  // W12 寵物情境：宵要真的吸到 NOVA 能量（不帶反制卡，讓 NOVA 照常施法）
  ['deck-noct', 'full', 4245, { loadout: ['FORESIGHT', 'OVERDRIVE', 'ABSORB'], lvl: 'hell', every: 4, pet: 'NOCT' }],
  // W14c 奧義情境：Lv3 流明，集滿就放曙光聖域（停發一小節、NOVA 干擾反彈）
  ['deck-ult', 'full', 4246, { loadout: ['FORESIGHT', 'OVERDRIVE', 'FOG'], lvl: 'hell', every: 4, pet: 'LUME', bond: { LUME: 9 }, ult: true }],
  ['deck-flick', 'full', 5150, { loadout: ['FOG', 'ABSORB', 'OVERDRIVE'], lvl: 'hard', every: 6, flick: true }], // W20 甩牌（困難 30%）
  ['deck-swap', 'tempest', 6060, { loadout: ['FOG', 'ABSORB', 'OVERDRIVE'], lvl: 'normal', every: 4, swap: true }], // 換位分級：★4 × 普通＝等級 1（只換相鄰、3 小節換回）
  ['deck-rhythm', 'full', 2323, { loadout: ['FOG', 'ABSORB', 'OVERDRIVE'], lvl: 'hard', every: 4, rhythm: true }]]; // W23 節奏模式（困難：NOVA 踩拍 50%、長按 65%）
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);


function firstDiff(a, b, p = '$') {
  if (typeof a !== typeof b || Array.isArray(a) !== Array.isArray(b) || (a === null) !== (b === null)) return `${p}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`;
  if (a && typeof a === 'object') {
    const keys = Array.isArray(a) ? [...Array(Math.max(a.length, b.length)).keys()] : [...new Set([...Object.keys(a), ...Object.keys(b)])];
    for (const k of keys) { const d = firstDiff(a[k], b[k], `${p}[${k}]`); if (d) return d; }
    return null;
  }
  return a === b ? null : `${p}: expected ${JSON.stringify(a)} but got ${JSON.stringify(b)}`;
}

const capture = process.argv.includes('--capture');
const g = await launchGame(DESKTOP);
try {
  await g.page.evaluate(`window.__RUN = ${RUN.toString()}`);
  for (const [id, chartId, seed, sc] of SONGS) {
    if (ONLY.length && !ONLY.includes(id)) continue;
    const run = (s) => g.page.evaluate(([i, s2, o]) => __RUN(i, s2, o), [chartId, s, sc || null]);
    const a = await run(seed);
    // 自我檢查：同頁面再跑一次結果相同（確定性）；換種子結果不同
    const b = await run(seed);
    assert.equal(firstDiff(a, b), null, `${id}: two runs in one page must be identical`);
    const c = await run(seed + 1);
    assert.notDeepEqual(c.trace, a.trace, `${id}: different seed must change the trajectory`);
    assert.ok(a.trace.length > 60, `${id}: trace too short (${a.trace.length})`);
    assert.equal(a.events.filter((e) => e[0] === 's').reduce((x, e) => x + e[3], 0), a.final.score, `${id}: per-event deltas must sum to final score`);
    assert.ok(a.final.hits >= 10 && a.final.rival.score > 0 && a.final.score > 0, `${id}: bot/NOVA barely played ${JSON.stringify(a.final)}`);
    if (sc) { // 情境要真的用到卡、NOVA 要真的施法
      const used = new Set(a.final.extra.abilities.map((x) => x[1]));
      for (const k of sc.loadout) assert.ok(used.has(k), `${id}: ability ${k} never fired`);
      assert.ok(a.final.extra.casts.some((x) => x[1] === 'nova'), `${id}: NOVA never cast`);
      if (id === 'deck-cleanse') assert.ok(a.final.extra.casts.some((x) => x[4] === 'decoyed'), `${id}: DECOY never ate a cast`); // W10a
      if (id === 'deck-skim') assert.ok(a.final.extra.casts.some((x) => x[3] === 'SKIM' && x[2] === 'nova' && x[4] === 'hit'), `${id}: SKIM never landed`);
      if (id === 'deck-pet') assert.ok(a.final.extra.pet.length > 0, `${id}: LUME never triggered`);
      if (id === 'deck-noct') assert.ok(a.final.extra.pet.length > 0, `${id}: NOCT never drained`);
      if (id === 'deck-flick') { const fl = a.final.extra.flick; assert.ok(fl.some((x) => x[1] === 'flick' && x[2] === 0 && x[5] === true) && fl.some((x) => x[1] === 'flick' && x[2] === 1) && fl.some((x) => x[1] === 'flickCover' && x[2] === 0) && fl.some((x) => x[1] === 'flickCover' && x[2] === 1), `${id}: 甩牌雙方都有出手、互相蓋牌`); }
      if (id === 'deck-rhythm') { const rh = a.final.extra.rhythm, k = (side, kind) => rh.some((x) => x[1] === side && x[2] === kind); assert.ok(k(0, 'onbeat') && k(0, 'off') && k(0, 'hold') && k(0, 'fever') && k(1, 'onbeat'), `${id}: 律動事件不齊 ${JSON.stringify(rh.slice(0, 20))}`); }
      if (id === 'deck-swap') { const sw = a.final.extra.swap; assert.ok(sw.some((x) => x[3] === 0) && sw.some((x) => x[3] === 1), `${id}: 沒有換位與換回 ${JSON.stringify(sw)}`); }
      if (id === 'deck-ult') assert.ok(a.final.extra.ult.some((u) => u[1] === 'ultLand'), `${id}: 奧義沒有落地`);
    }
    const got = JSON.parse(JSON.stringify(sc ? { id, chart: chartId, seed, scenario: sc, ...a } : { id, seed, ...a })); // 與 fixture 同一種 JSON 往返
    if (capture) {
      fs.writeFileSync(fixtureOf(id), JSON.stringify(got) + '\n');
      console.log(`captured ${id}: ${a.trace.length} trace rows, score ${a.final.score} vs NOVA ${a.final.rival.score}`);
    } else {
      const want = JSON.parse(fs.readFileSync(fixtureOf(id), 'utf8'));
      const d = firstDiff(want, got);
      assert.equal(d, null, `${id}: match golden mismatch — first diff ${d}`);
      console.log(`golden OK ${id}: ${a.trace.length} trace rows, score ${a.final.score} vs NOVA ${a.final.rival.score}`);
    }
  }
  assert.deepEqual(g.errors, [], 'page errors: ' + g.errors.join('\n'));
  console.log(capture ? 'PASS match-golden (captured)' : 'PASS match-golden');
} finally { await g.close(); }
