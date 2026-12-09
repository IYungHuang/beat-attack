// W24 新手引導的純邏輯（src/onboard.js；設計 docs/design/w24-onboarding-settings.md）
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/onboard.js');

test('機制表：每項都有名稱、一行提示（≤ 24 字）、說明；教學教過的標 taughtIn', () => {
  const ids = Object.keys(BA.MECHS);
  for (const id of ['swap', 'joker', 'law-STAR', 'law-PAIR10', 'law-THREE', 'judge', 'overflow', 'covered', 'scene-car', 'scene-hummer', 'scene-hack', 'scene-police', 'scene-lily', 'scene-hush', 'pet', 'ult']) assert.ok(ids.includes(id), id);
  for (const id of ids) {
    const m = BA.MECHS[id];
    assert.ok(m.name && m.tip && m.desc, id + ' 有名稱、提示、說明');
    assert.ok(m.tip.length <= 24, `${id} 提示 ≤ 24 字（${m.tip.length}）`);
  }
  for (const id of ['twin', 'onbeat', 'hold', 'law-SEVEN', 'trap', 'energy', 'harmony', 'ability', 'flick', 'fever']) assert.ok(BA.MECHS[id] && BA.MECHS[id].taughtIn, id + ' 教學已教');
});

test('mechFromEvent：曲中提示新來源（教學教過的機制、NOVA 干擾）', () => {
  const f = BA.mechFromEvent;
  assert.equal(f({ type: 'link', side: -1, on: true }, 0), 'harmony');
  assert.equal(f({ type: 'link', side: -1, on: false }, 0), null);
  assert.equal(f({ type: 'deal', side: 0, card: { trap: true } }, 0), 'trap');
  assert.equal(f({ type: 'deal', side: 0, card: { hold: true, flick: 0 } }, 0), 'hold', '長按優先於甩牌');
  assert.equal(f({ type: 'deal', side: 0, card: { flick: 0 } }, 0), 'flick', '方向 0（引擎存數字 0～3）也算');
  assert.equal(f({ type: 'deal', side: 0, card: { flick: 2 } }, 0), 'flick');
  assert.equal(f({ type: 'deal', side: 0, card: { fx: 'RES' } }, 0), 'energy');
  assert.equal(f({ type: 'deal', side: 1, card: { trap: true } }, 0), null);
  assert.equal(f({ type: 'deal', side: 0, card: { joker: true, trap: true } }, 0), 'joker', '鬼牌優先');
  assert.equal(f({ type: 'rhythm', side: 0, kind: 'off' }, 0), 'onbeat');
  assert.equal(f({ type: 'rhythm', side: 0, kind: 'fever' }, 0), 'fever');
  assert.equal(f({ type: 'rhythm', side: 1, kind: 'fever' }, 0), null);
  assert.equal(f({ type: 'castQueued', from: 1, to: 0, id: 'FOG' }, 0), 'nova-FOG');
  assert.equal(f({ type: 'castQueued', from: 0, to: 1, id: 'FOG' }, 0), null, '自己放的不算');
  assert.equal(f({ type: 'castQueued', from: 1, to: 0, id: 'CLEANSE' }, 0), null, '沒有提示的卡');
  for (const id of ['FOG', 'FAKE', 'LOCK', 'REVERSE', 'STEAL', 'SKIM']) {
    const m = BA.MECHS['nova-' + id];
    assert.ok(m && m.nova && m.name && m.tip && m.desc, 'nova-' + id);
    assert.ok(m.tip.length <= 24, `nova-${id} 提示 ≤ 24 字（${m.tip.length}）`);
  }
});

test('mechTipWanted：教學教過的只在沒做該教學時提示', () => {
  const w = BA.mechTipWanted;
  assert.equal(w('harmony', { tut1: true, tut2: false }), true);
  assert.equal(w('harmony', { tut1: true, tut2: true }), false);
  assert.equal(w('trap', { tut1: false }), true);
  assert.equal(w('trap', { tut1: true }), false);
  assert.equal(w('nova-FOG', { tut1: true, tut2: true }), true);
  assert.equal(w('swap', { tut1: true, tut2: true }), true);
  assert.equal(w('nope', {}), false);
});

test('mechFromEvent：引擎事件 → 第一次碰到的機制（只看自己這一方）', () => {
  const f = BA.mechFromEvent;
  assert.equal(f({ type: 'fx', side: 0, fx: 'SWAP' }, 0), 'swap');
  assert.equal(f({ type: 'fx', side: 0, fx: 'SWAP', back: true }, 0), null, '換回不算');
  assert.equal(f({ type: 'fx', side: 1, fx: 'SWAP' }, 0), null, '別人的換位不算');
  assert.equal(f({ type: 'deal', side: 0, card: { joker: true } }, 0), 'joker');
  assert.equal(f({ type: 'deal', side: 0, card: { joker: false } }, 0), null);
  assert.equal(f({ type: 'law', law: 'STAR' }, 0), 'law-STAR');
  assert.equal(f({ type: 'law', law: 'PAIR10' }, 0), 'law-PAIR10');
  assert.equal(f({ type: 'law', law: 'THREE' }, 0), 'law-THREE');
  assert.equal(f({ type: 'law', law: 'SEVEN' }, 0), null, '見 7 教學教過');
  assert.equal(f({ type: 'slapResult', side: 0, res: 'late' }, 0), 'judge');
  assert.equal(f({ type: 'slapResult', side: 0, res: 'hit' }, 0), null);
  assert.equal(f({ type: 'rhythm', side: 0, kind: 'holdFail', early: false }, 0), 'overflow');
  assert.equal(f({ type: 'rhythm', side: 0, kind: 'holdFail', early: true }, 0), null, '早放不算按太久');
  assert.equal(f({ type: 'flickCover', side: 0 }, 0), 'covered');
  assert.equal(f({ type: 'flickCover', side: 1 }, 0), null, '我蓋別人不算');
  for (const [k, id] of [['car', 'scene-car'], ['smoke', 'scene-hummer'], ['hack', 'scene-hack'], ['police', 'scene-police'], ['lily', 'scene-lily'], ['card', 'scene-lily'], ['hush', 'scene-hush']]) assert.equal(f({ type: 'sceneGo', side: -1, kind: k }, 0), id, k);
  assert.equal(f({ type: 'petAct', side: 0 }, 0), 'pet');
  assert.equal(f({ type: 'ultLand', side: 0 }, 0), 'ult');
  assert.equal(f({ type: 'score', side: 0 }, 0), null, '無關事件');
});

test('mechStruggle：同一機制這局出錯達門檻（3 次）就重提；這局重提過的不再提', () => {
  const f = BA.mechStruggle;
  assert.equal(BA.ONBOARD_CFG.struggleAt, 3);
  assert.deepEqual(f({ overflow: 3 }), ['overflow']);
  assert.deepEqual(f({ overflow: 2 }), []);
  assert.deepEqual(f({ overflow: 5, covered: 3, judge: 1 }), ['overflow', 'covered']);
  assert.deepEqual(f({ overflow: 4, re: { overflow: true } }), [], '重提過');
  assert.deepEqual(f({}), []);
});

test('levelHistNext：同一難度累計連輸／連贏、各曲輸的次數；換難度歸零', () => {
  const f = BA.levelHistNext;
  let h = f(null, { level: 'normal', chartId: 'x', win: false });
  assert.deepEqual(h, { level: 'normal', streakLoss: 1, streakWin: 0, songLoss: { x: 1 } });
  h = f(h, { level: 'normal', chartId: 'y', win: false });
  assert.deepEqual([h.streakLoss, h.songLoss], [2, { x: 1, y: 1 }]);
  h = f(h, { level: 'normal', chartId: 'x', win: true });
  assert.deepEqual([h.streakLoss, h.streakWin, h.songLoss.x], [0, 1, 1], '贏了連輸歸零，各曲紀錄保留');
  h = f({ ...h, declinedAt: 3 }, { level: 'hard', chartId: 'x', win: false });
  assert.deepEqual(h, { level: 'hard', streakLoss: 1, streakWin: 0, songLoss: { x: 1 } }, '換難度全部歸零（含拒絕紀錄）');
});

test('levelAdvice：只在一般對戰給建議；延遲優先、連輸降級（拒絕冷卻 3 場）、輕鬆連贏升級', () => {
  const f = BA.levelAdvice;
  const run = (o) => ({ kind: 'match', level: 'normal', chartId: 'x', win: false, score: 1000, novaScore: 1200, onBeat: 8, rhythmHits: 40, hits: 40, judged: 50, ...o });
  const hist = (o) => ({ level: 'normal', streakLoss: 0, streakWin: 0, songLoss: {}, ...o });
  // 不是一般對戰
  for (const kind of ['daily', 'tut1', 'tut2', 'twoP', 'online']) assert.equal(f(hist({ streakLoss: 5 }), run({ kind })), null, kind);
  // 降級
  assert.deepEqual(f(hist({ streakLoss: 3 }), run()), { action: 'down', to: 'easy' });
  assert.equal(f(hist({ streakLoss: 2 }), run()), null);
  assert.deepEqual(f(hist({ streakLoss: 1, songLoss: { x: 3 } }), run()), { action: 'down', to: 'easy' }, '同一首輸 3 次');
  assert.equal(f(hist({ streakLoss: 1, songLoss: { y: 3 } }), run()), null, '別首輸的不算');
  assert.deepEqual(f(hist({ level: 'hell', streakLoss: 3 }), run({ level: 'hell' })), { action: 'down', to: 'hard' });
  assert.equal(f(hist({ level: 'easy', streakLoss: 9 }), run({ level: 'easy' })), null, '已是簡單');
  // 拒絕冷卻：在第 3 場拒絕 → 第 4、5 場不問，第 6 場再問
  assert.equal(f(hist({ streakLoss: 4, declinedAt: 3 }), run()), null);
  assert.equal(f(hist({ streakLoss: 5, declinedAt: 3 }), run()), null);
  assert.deepEqual(f(hist({ streakLoss: 6, declinedAt: 3 }), run()), { action: 'down', to: 'easy' });
  // 延遲校正優先：踩拍率 < 10%、拍中率 ≥ 60%
  assert.deepEqual(f(hist({ streakLoss: 3 }), run({ onBeat: 3, rhythmHits: 40, hits: 40, judged: 50 })), { action: 'latency' });
  assert.deepEqual(f(hist({ streakLoss: 3 }), run({ onBeat: 3, rhythmHits: 40, hits: 20, judged: 50 })), { action: 'down', to: 'easy' }, '拍中率低是真的太難');
  assert.equal(f(hist(), run({ onBeat: 0, rhythmHits: 0, hits: 40, judged: 50 })), null, '沒有節奏模式資料');
  assert.equal(f(hist(), run({ onBeat: 4, rhythmHits: 40 })), null, '踩拍率 10% 不算低');
  // 升級：連贏 3 場且分數 ≥ NOVA 1.3 倍
  assert.deepEqual(f(hist({ streakWin: 3 }), run({ win: true, score: 1300, novaScore: 1000 })), { action: 'up', to: 'hard' });
  assert.equal(f(hist({ streakWin: 3 }), run({ win: true, score: 1290, novaScore: 1000 })), null, '贏得不輕鬆');
  assert.equal(f(hist({ streakWin: 2 }), run({ win: true, score: 2000, novaScore: 1000 })), null);
  assert.equal(f(hist({ level: 'hell', streakWin: 5 }), run({ level: 'hell', win: true, score: 2000, novaScore: 1000 })), null, '已是地獄');
  assert.equal(f(hist({ streakWin: 4, upDeclined: true }), run({ win: true, score: 2000, novaScore: 1000 })), null, '升級拒絕過：這個難度不再問');
});

test('levelCard：四級都有「適合誰」與 4 列白話（NOVA／干擾／換位／金幣）；技術數字只在 details', () => {
  require('../src/config.js'); require('../src/rhythm.js'); require('../src/flick.js');
  const fit = { easy: '第一次玩、還在熟悉規則', normal: '規則都懂、想要有來有往', hard: '踩拍穩定、能應付干擾', hell: '每拍都準、想挑戰極限' };
  for (const lv of ['easy', 'normal', 'hard', 'hell']) {
    const c = BA.levelCard(lv);
    assert.equal(c.fit, fit[lv]);
    assert.deepEqual(c.rows.map((r) => r[0]), ['NOVA', '干擾', '換位牌', '金幣']);
    for (const [, t] of c.rows) assert.ok(t && !/延遲 0\.|命中率|%|\d\.\d\ds/.test(t), `${lv} 白話：${t}`);
    assert.ok(/命中率/.test(c.details) && /延遲/.test(c.details), c.details);
    assert.ok(!/同軌落牌間隔/.test(BA.novaDescribe(lv)), '拿掉過時的同軌間隔');
  }
  assert.match(BA.levelCard('easy').rows[2][1], /不出/, '簡單不出換位牌');
  assert.match(BA.levelCard('hell').rows[3][1], /×1\.6/, '金幣倍率跟著設定');
  assert.notEqual(BA.levelCard('easy').rows[1][1], BA.levelCard('hell').rows[1][1], '干擾頻率有差');
});
