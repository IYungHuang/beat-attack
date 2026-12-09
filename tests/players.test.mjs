// 本機玩家名冊與存檔位（src/players.js；設計 docs/superpowers/specs/2026-12-09-players-and-save-slots-design.md）
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const P = require('../src/players.js').players;

const mem = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
};
const L = 'beat-attack-proto-v03';

test('keyFor：p1 第 1 格沿用舊鍵', () => {
  assert.equal(P.keyFor('p1', 1), L);
  assert.equal(P.keyFor('p2', 3), L + ':p2:3');
  assert.equal(P.keyFor('p1', 2), L + ':p1:2');
});

test('loadRoster：沒有／壞掉／last 無效都修成 p1 第 1 格', () => {
  for (const s of [mem(), mem({ 'ba.players': '{oops' })]) {
    const r = P.loadRoster(s);
    assert.equal(r.players.length, 1);
    assert.deepEqual([r.players[0].id, r.players[0].name], ['p1', '玩家 1']);
    assert.deepEqual(r.last, { player: 'p1', slot: 1 });
  }
  const bad = mem({ 'ba.players': JSON.stringify({ v: 1, players: [{ id: 'p1', name: '阿明' }], last: { player: 'p9', slot: 2 } }) });
  assert.deepEqual(P.loadRoster(bad).last, { player: 'p1', slot: 1 });
  const badSlot = mem({ 'ba.players': JSON.stringify({ v: 1, players: [{ id: 'p1', name: '阿明' }], last: { player: 'p1', slot: 5 } }) });
  assert.deepEqual(P.loadRoster(badSlot).last, { player: 'p1', slot: 1 });
  assert.equal(P.loadRoster(badSlot).players[0].name, '阿明');
  assert.equal(bad.getItem('ba.players').includes('p9'), true, '讀取不寫回');
});

test('currentKey 跟著 last', () => {
  const s = mem({ 'ba.players': JSON.stringify({ v: 1, players: [{ id: 'p1', name: 'a' }, { id: 'p2', name: 'b' }], last: { player: 'p2', slot: 3 } }) });
  assert.equal(P.currentKey(s), L + ':p2:3');
  assert.equal(P.currentKey(mem()), L);
});

test('addPlayer：去空白、空名拋錯、最多 8 位', () => {
  let r = P.loadRoster(mem());
  const a = P.addPlayer(r, '  小華 ');
  assert.equal(a.id, 'p2');
  assert.equal(a.roster.players[1].name, '小華');
  assert.throws(() => P.addPlayer(a.roster, '   '));
  r = a.roster;
  for (let i = 0; i < 6; i++) r = P.addPlayer(r, 'x' + i).roster;
  assert.equal(r.players.length, 8);
  assert.throws(() => P.addPlayer(r, '第九位'));
  const withPin = P.addPlayer(P.loadRoster(mem()), '阿明', '1234');
  assert.ok(withPin.roster.players[1].pinHash && withPin.roster.players[1].pinHash !== '1234');
});

test('removePlayer：刪三格、last 移走、刪光留新 p1', () => {
  const s = mem({ [L + ':p2:1']: '{}', [L + ':p2:2']: '{}', [L + ':p2:3']: '{}', [L]: '{"coins":1}' });
  let r = P.addPlayer(P.loadRoster(s), '小華').roster;
  r.last = { player: 'p2', slot: 2 };
  r = P.removePlayer(s, r, 'p2');
  assert.equal(s.getItem(L + ':p2:1'), null);
  assert.equal(s.getItem(L + ':p2:3'), null);
  assert.deepEqual(r.players.map((p) => p.id), ['p1']);
  assert.deepEqual(r.last, { player: 'p1', slot: 1 });
  assert.equal(s.getItem(L), '{"coins":1}', '別人的存檔不動');
  r = P.removePlayer(s, r, 'p1');
  assert.equal(s.getItem(L), null);
  assert.deepEqual(r.players.map((p) => p.id), ['p1']);
  assert.deepEqual(r.last, { player: 'p1', slot: 1 });
});

test('removeSlot 只刪那一格', () => {
  const s = mem({ [L]: '{}', [L + ':p1:2']: '{}' });
  P.removeSlot(s, 'p1', 2);
  assert.equal(s.getItem(L + ':p1:2'), null);
  assert.equal(s.getItem(L), '{}');
});

test('slotSummary', () => {
  const s = mem({ [L]: JSON.stringify({ coins: 120, savedAt: 5, story: { day: 3 } }), [L + ':p1:2']: JSON.stringify({ coins: 7 }), [L + ':p1:3']: '{bad' });
  assert.deepEqual(P.slotSummary(s, 'p1', 1), { day: 3, coins: 120, savedAt: 5 });
  assert.deepEqual(P.slotSummary(s, 'p1', 2), { day: null, coins: 7, savedAt: null });
  assert.equal(P.slotSummary(s, 'p2', 1), null);
  assert.equal(P.slotSummary(s, 'p1', 3), null, '壞掉當空的');
});

test('shouldPick', () => {
  assert.equal(P.shouldPick(mem({ [L]: '{}' }), P.loadRoster(mem())), false);
  const two = mem({ [L]: '{}', [L + ':p1:3']: '{}' });
  assert.equal(P.shouldPick(two, P.loadRoster(two)), true);
  const s = mem();
  const r = P.addPlayer(P.loadRoster(s), 'b').roster;
  assert.equal(P.shouldPick(s, r), true);
});

test('密碼：雜湊、比對', () => {
  assert.notEqual(P.hashPin('1234'), '1234');
  assert.equal(P.hashPin('1234'), P.hashPin('1234'));
  assert.equal(P.checkPin({ id: 'p1' }, ''), true);
  const p = { id: 'p2', pinHash: P.hashPin('1234') };
  assert.equal(P.checkPin(p, '1234'), true);
  assert.equal(P.checkPin(p, '0000'), false);
});

test('migrateCardHints：舊的裝置紀錄併進 p1 第 1 格，只做一次', () => {
  const s = mem({ 'ba.cardHints': '{"SKIM":1}', [L]: '{"coins":1}' });
  const r = P.loadRoster(s);
  P.migrateCardHints(s, r);
  assert.deepEqual(JSON.parse(s.getItem(L)), { coins: 1, cardHints: { SKIM: 1 } });
  assert.equal(JSON.parse(s.getItem('ba.players')).cardHintsMigrated, true);
  s.setItem(L, '{"coins":2}');
  P.migrateCardHints(s, P.loadRoster(s));
  assert.deepEqual(JSON.parse(s.getItem(L)), { coins: 2 }, '第二次不再改');
  const none = mem();
  P.migrateCardHints(none, P.loadRoster(none));
  assert.equal(none.getItem(L), null, '沒有舊存檔不建立');
});

test('addPlayer：名冊壞掉後，新人員不會接手別人留下的存檔（跳過已有存檔的編號）', () => {
  const s = mem({ 'ba.players': '{broken', [L]: '{}', [L + ':p2:1']: '{"coins":50}', [L + ':p3:2']: '{}' });
  const r = P.loadRoster(s);
  assert.deepEqual(r.players.map((p) => p.id), ['p1']);
  const a = P.addPlayer(r, '新人', undefined, s);
  assert.equal(a.id, 'p4', 'p2、p3 有存檔，要跳過');
  assert.equal(P.filledSlots(s, a.id), 0);
  assert.equal(P.addPlayer(r, '沒給 store').id, 'p2', '不給 store 時照舊');
});

test('backupIfBroken：壞掉的名冊原文留一份，好的名冊與已有備份都不動', () => {
  const s = mem({ 'ba.players': '{oops' });
  assert.equal(P.backupIfBroken(s), true);
  assert.equal(s.getItem('ba.players.broken'), '{oops');
  s.setItem('ba.players', '[1,2');
  assert.equal(P.backupIfBroken(s), false, '已有備份不覆蓋');
  assert.equal(s.getItem('ba.players.broken'), '{oops');
  const good = mem({ 'ba.players': JSON.stringify({ v: 1, players: [{ id: 'p1', name: '阿明' }], last: { player: 'p1', slot: 1 } }) });
  assert.equal(P.backupIfBroken(good), false);
  assert.equal(good.getItem('ba.players.broken'), null);
  assert.equal(P.backupIfBroken(mem()), false, '沒有名冊不用備份');
});
