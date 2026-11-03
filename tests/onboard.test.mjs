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
