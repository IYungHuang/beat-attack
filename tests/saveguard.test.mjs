// B6：存檔完整性檢查（src/saveguard.js）。v1 與 W10b computeChecksum 逐位元相容；v2 判定；R1～R8 的單元層回歸。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const SG = require('../src/saveguard.js');

const clone = (o) => JSON.parse(JSON.stringify(o));
const PLAYER = { coins: 540, wins: 9, loadoutSlots: 4, owned: { PURGE: 2, FLIP: 1, DECOY: 3 }, cardLevels: { PURGE: 2, FLIP: 3 }, cardBranches: { FLIP: 'a' },
  pets: { LUME: true, NOCT: true }, petBond: { LUME: 7 }, petSeen: { LUME: 2 }, talents: { rhythm: 2, hex: 0, guard: 0 }, talentResets: 1,
  theme: 'neon', bestScores: { tempest: 1234 }, pet: 'LUME' };
const v2 = (p) => Object.assign(clone(p), SG.sign(p));
const v1 = (p) => Object.assign(clone(p), { _ck: SG.v1Checksum(p) });

test('v1：與 W10b index.html computeChecksum 逐位元相同（origin/main 50159bb 算出的固定值）', () => {
  assert.equal(SG.v1Checksum({}), '5afa20c1');
  assert.equal(SG.v1Checksum({ coins: 0, wins: 0, owned: {} }), '5afa20c1');
  assert.equal(SG.v1Checksum({ coins: 540, wins: 9, loadoutSlots: 4, owned: { PURGE: 2, FLIP: 1, DECOY: 3 }, cardLevels: { PURGE: 2, FLIP: 3 }, cardBranches: { FLIP: 'a' } }), '4807dc03');
  assert.equal(SG.v1Checksum({ coins: 12345, wins: 1, owned: { B: 1, A: 2 }, cardLevels: { B: 1, A: 2 } }), '3f572f41');
});

test('不誤判：空、未簽章（含有勝場）、v1 正確（含 W12／W13 新欄位）、v2 正確', () => {
  assert.deepEqual(SG.verifySave(null), { status: 'empty', tampered: false });
  assert.deepEqual(SG.verifySave({ coins: 10, owned: {} }), { status: 'unsigned', tampered: false });
  // R4：沒有 _ck 但有勝場／等級＝Q-S2 靜默簽，不懲罰
  assert.deepEqual(SG.verifySave({ coins: 10, wins: 5, owned: {}, cardLevels: { PURGE: 2 } }), { status: 'unsigned', tampered: false });
  // v1 只看 v1 欄位：W12 pets／petBond、W13 petSeen 不影響
  const old = v1(PLAYER);
  assert.deepEqual(SG.verifySave(old), { status: 'migrate', tampered: false });
  old.petSeen = { LUME: 3 }; old.petBond = { LUME: 99 }; delete old.pets;
  assert.deepEqual(SG.verifySave(old), { status: 'migrate', tampered: false });
  assert.deepEqual(SG.verifySave(Object.assign(v1(PLAYER), { _ckv: 1 })), { status: 'migrate', tampered: false });
  assert.deepEqual(SG.verifySave(v2(PLAYER)), { status: 'ok', tampered: false });
});

test('R1／R6b：v2 簽章後改任一覆蓋欄位＝篡改', () => {
  const muts = {
    coins: (p) => { p.coins = 999999; }, wins: (p) => { p.wins = 99; }, owned: (p) => { p.owned.PURGE = 9; },
    cardLevels: (p) => { p.cardLevels.FLIP = 1; }, cardBranches: (p) => { p.cardBranches.FLIP = 'b'; },
    petBond: (p) => { p.petBond.LUME = 99; }, petQuest: (p) => { p.petQuest = { LUME: { mats: 24, step: 1, ult: false } }; },
    pets: (p) => { p.pets.NOCT = false; }, talents: (p) => { p.talents.hex = 5; }, talentResets: (p) => { p.talentResets = 0; },
    _tf: (p) => { p._tf = 0; }, coinsAsString: (p) => { p.coins = '540'; },
  };
  assert.deepEqual(SG.V2_FIELDS, ['coins', 'wins', 'owned', 'cardLevels', 'cardBranches', 'petBond', 'petQuest', 'pets', 'talents', 'talentResets', '_tf']);
  for (const [k, f] of Object.entries(muts)) {
    const base = k === '_tf' ? SG.toSaved(Object.assign(clone(PLAYER), { tampered: true })) : v2(PLAYER);
    const p = clone(base); f(p);
    assert.equal(SG.verifySave(p).status, 'tampered', k);
    assert.equal(SG.verifySave(p).tampered, true, k);
  }
  // v1 存檔被改＝篡改
  const old = v1(PLAYER); old.coins = 999999;
  assert.equal(SG.verifySave(old).status, 'tampered');
});

test('R7：petSeen、設定、最高分、裝備中寵物、loadout 不在 v2 覆蓋範圍', () => {
  for (const f of [(p) => { p.petSeen.LUME = 3; }, (p) => { p.theme = 'white'; }, (p) => { p.bestScores.tempest = 1; }, (p) => { p.pet = 'NOCT'; }, (p) => { p.loadout = ['PURGE']; }]) {
    const p = v2(PLAYER); f(p);
    assert.deepEqual(SG.verifySave(p), { status: 'ok', tampered: false });
  }
});

test('R8：v2 不含 loadoutSlots（讀檔時重算）；v1 存檔少了它仍是被改過', () => {
  const p = v2(PLAYER); delete p.loadoutSlots;
  assert.equal(SG.verifySave(p).status, 'ok');
  p.loadoutSlots = 3; assert.equal(SG.verifySave(p).status, 'ok');
  const o = v1(PLAYER); delete o.loadoutSlots; // 簽章時是 4，判定以 3 計
  assert.equal(SG.verifySave(o).status, 'tampered');
});

test('穩定序列化：key 順序打亂、缺欄位＝空值都不影響', () => {
  const p = v2(PLAYER);
  const shuffled = {};
  Object.keys(p).reverse().forEach((k) => { const v = p[k]; shuffled[k] = (v && typeof v === 'object') ? Object.fromEntries(Object.entries(v).reverse()) : v; });
  assert.equal(SG.verifySave(shuffled).status, 'ok');
  const a = { coins: 5, owned: {} }; const b = { coins: 5, owned: {}, petBond: {}, petQuest: {}, talentResets: 0, _tf: 0, wins: 0 };
  assert.equal(SG.v2Checksum(a), SG.v2Checksum(b));
  assert.notEqual(SG.v2Checksum(a), SG.v1Checksum(a));
});

test('R2′／Q-S1／Q-S8：篡改標記 _tf 黏著，存檔洗不掉；刪掉 _tf 也會被抓', () => {
  const bad = v2(PLAYER); bad.coins = 999999;
  const v = SG.verifySave(bad);
  assert.equal(v.tampered, true);
  const saved = SG.toSaved(Object.assign(clone(bad), { tampered: v.tampered }));
  assert.equal(saved._tf, 1); assert.equal(saved._ckv, 2); assert.equal('tampered' in saved, false);
  assert.deepEqual(SG.verifySave(saved), { status: 'ok', tampered: true }, '重新簽章後仍是篡改');
  const again = SG.toSaved(Object.assign(clone(saved), { tampered: true }));
  assert.deepEqual(SG.verifySave(again), { status: 'ok', tampered: true });
  const washed = clone(saved); delete washed._tf;
  assert.deepEqual(SG.verifySave(washed), { status: 'tampered', tampered: true });
});

test('R6a：存檔裡的 tampered 欄位一律忽略，toSaved 不寫出', () => {
  const p = v2(Object.assign(clone(PLAYER), { tampered: true }));
  assert.deepEqual(SG.verifySave(p), { status: 'ok', tampered: false });
  const s = SG.toSaved(Object.assign(clone(PLAYER), { tampered: false }));
  assert.equal('tampered' in s, false); assert.equal('_tf' in s, false);
});

test('R5（已知漏洞，Q-S2 接受）：沒有 _ck、也沒有 _tf 的存檔一律放行', () => {
  assert.deepEqual(SG.verifySave({ coins: 999999, wins: 0, owned: {} }), { status: 'unsigned', tampered: false });
  // 但未簽章卻帶 _tf 的仍算篡改中
  assert.deepEqual(SG.verifySave({ coins: 1, owned: {}, _tf: 1 }), { status: 'unsigned', tampered: true });
});

test('Q-S5：_ckv 比程式新＝unknown（不判）；格式錯誤的 _ckv＝篡改', () => {
  assert.deepEqual(SG.verifySave(Object.assign(clone(PLAYER), { _ck: 'abc', _ckv: 3 })), { status: 'unknown', tampered: false });
  assert.equal(SG.verifySave(Object.assign(clone(PLAYER), { _ck: 'abc', _ckv: 'x' })).status, 'tampered');
  assert.equal(SG.verifySave(Object.assign(clone(PLAYER), { _ck: 'abc', _ckv: 2.5 })).status, 'tampered');
});
