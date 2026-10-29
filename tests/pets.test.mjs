// W11：寵物資料與存檔正規化（src/pets.js）。規則在 tests/pet.test.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const BA = require('../src/pets.js');

test('第一隻寵物是流明（解除型），數值符合 w11-guidance', () => {
  const list = BA.petList();
  assert.equal(list.length, 4);
  const p = list[0];
  assert.equal(p.id, 'LUME');
  assert.equal(p.name, '流明');
  assert.equal(p.role, 'cleanse');
  assert.deepEqual(p.clears, ['FOG', 'LOCK', 'REVERSE', 'FAKE']); // 優先序
  assert.equal(p.uses, 1); // 模擬校正：2 次 → +7.3 pp（normal），1 次 → +2.4 pp
  assert.equal(p.cooldown, 32);
  assert.equal(p.minSteps, 4);
  assert.equal(p.pveOnly, true);
  assert.equal(p.unlockWins, 2); // W12：第二場 PvE 勝利後獲得
});

test('第二隻寵物是宵（干擾型），數值符合 w12-guidance 初稿', () => {
  const p = BA.petById('NOCT');
  assert.equal(p.name, '宵');
  assert.equal(p.role, 'drain');
  assert.equal(p.drain, 16);
  assert.equal(p.interval, 32);
  assert.equal(p.firstAt, 32);
  assert.equal(p.uses, 6);
  assert.equal(p.pveOnly, true);
  assert.equal(p.unlockWins, 6);
  assert.equal(BA.PET_ROLE_LABEL.drain, '干擾');
});

test('petById 只認得已定義的 id', () => {
  assert.equal(BA.petById('LUME').name, '流明');
  assert.equal(BA.petById('NOPE'), null);
  assert.equal(BA.petById(''), null);
  assert.equal(BA.petById(null), null);
});

test('擁有與裝備：必須擁有才能裝備', () => {
  assert.equal(BA.petOwned({ pets: { LUME: true } }, 'LUME'), true);
  assert.equal(BA.petOwned({ pets: {} }, 'LUME'), false);
  assert.equal(BA.petOwned(null, 'LUME'), false);
  assert.equal(BA.petEquipped({ pet: 'LUME', pets: { LUME: true } }), 'LUME');
  assert.equal(BA.petEquipped({ pet: 'LUME', pets: {} }), null);
  assert.equal(BA.petEquipped({ pet: null, pets: { LUME: true } }), null);
});

// ---- W16c：兩格裝備 ----
test('W16c 兩格：PvE 10 勝解鎖第 2 格', () => {
  assert.equal(BA.petSlots({ wins: 9 }), 1);
  assert.equal(BA.petSlots({ wins: 10 }), 2);
  assert.equal(BA.petSlots(null), 1);
  assert.equal(BA.PET_SLOT2_WINS, 10);
});

test('W16c 舊存檔遷移：profile.pet → petsEquipped[0]', () => {
  const p = { wins: 3, pet: 'LUME', pets: { LUME: true, NOCT: true } };
  BA.normalizePets(p);
  assert.deepEqual(p.petsEquipped, ['LUME']);
  assert.equal(p.pet, 'LUME');
  // 10 勝後舊存檔仍只保留第一格
  const q = { wins: 12, pet: 'NOCT', pets: { LUME: true, NOCT: true } };
  BA.normalizePets(q);
  assert.deepEqual(q.petsEquipped, ['NOCT']);
  assert.equal(q.pet, 'NOCT');
});

test('W16c 裝備清單：過濾未知／未擁有／重複，最多 2 隻', () => {
  const all = { wins: 20, pets: { LUME: true, NOCT: true, REND: true, SCORCH: true } };
  assert.deepEqual(BA.petEquippedList({ ...all, petsEquipped: ['LUME', 'LUME', 'NOCT'] }), ['LUME', 'NOCT']);
  assert.deepEqual(BA.petEquippedList({ ...all, petsEquipped: ['NOPE', 'LUME', 'NOCT', 'REND'] }), ['LUME', 'NOCT']);
  assert.deepEqual(BA.petEquippedList({ ...all, petsEquipped: ['LUME', 'REND'], pets: { LUME: true } }), ['LUME']);
  // 未達 10 勝：只取第一格
  assert.deepEqual(BA.petEquippedList({ wins: 9, pets: all.pets, petsEquipped: ['LUME', 'NOCT'] }), ['LUME']);
  // 沒有 petsEquipped 時沿用舊欄位
  assert.deepEqual(BA.petEquippedList({ wins: 20, pets: all.pets, pet: 'NOCT' }), ['NOCT']);
});

test('W16c 切換裝備：未滿補空位、已滿替換最後一格、再點卸下', () => {
  const p = { wins: 20, pets: { LUME: true, NOCT: true, REND: true, SCORCH: true }, petsEquipped: [] };
  assert.deepEqual(BA.petEquipToggle(p, 'LUME').list, ['LUME']);
  assert.deepEqual(BA.petEquipToggle(p, 'NOCT').list, ['LUME', 'NOCT']);
  assert.equal(p.pet, 'LUME', '鏡像欄位＝第一格');
  assert.deepEqual(BA.petEquipToggle(p, 'REND').list, ['LUME', 'REND'], '已滿替換第 2 格');
  assert.deepEqual(BA.petEquipToggle(p, 'LUME').list, ['REND'], '再點已裝備的＝卸下');
  assert.equal(p.pet, 'REND');
  // 未擁有／未知不改變
  assert.deepEqual(BA.petEquipToggle(p, 'NOPE').list, ['REND']);
  assert.deepEqual(BA.petEquipToggle({ wins: 20, pets: {}, petsEquipped: [] }, 'LUME').list, []);
});

test('舊存檔沒有 pets 時補流明；沒有 pet 時維持不帶', () => {
  const old = { coins: 12, owned: {}, loadout: [] };
  BA.normalizePets(old);
  assert.deepEqual(old.pets, { LUME: true });
  assert.equal(old.pet, null);
});

test('存檔有未知寵物或未擁有寵物時卸下', () => {
  assert.equal(BA.normalizePets({ pet: 'NOPE', pets: { LUME: true } }).pet, null);
  assert.equal(BA.normalizePets({ pet: 'LUME', pets: {} }).pet, null);
  assert.equal(BA.normalizePets({ pet: 'LUME', pets: { LUME: true } }).pet, 'LUME');
});

test('羈絆：Lv2＝3 點、Lv3＝8 點，上限 Lv3', () => {
  assert.equal(BA.petBondLevel(0), 1);
  assert.equal(BA.petBondLevel(2), 1);
  assert.equal(BA.petBondLevel(3), 2);
  assert.equal(BA.petBondLevel(7), 2);
  assert.equal(BA.petBondLevel(8), 3);
  assert.equal(BA.petBondLevel(99), 3);
  assert.equal(BA.petBondNeed(1), 3);
  assert.equal(BA.petBondNeed(2), 8);
  assert.equal(BA.petBondNeed(3), null);
  assert.deepEqual(BA.PET_BOND_STEPS, [3, 8]);
});

test('羈絆：每隻寵物分開累積，升級只回報一次', () => {
  const p = { petBond: {} };
  assert.equal(BA.petBond(p, 'LUME'), 0);
  const a = BA.petBondAdd(p, 'LUME');
  assert.deepEqual(a, { id: 'LUME', before: 0, after: 1, levelBefore: 1, levelAfter: 1, leveled: false });
  BA.petBondAdd(p, 'LUME');
  const third = BA.petBondAdd(p, 'LUME');
  assert.equal(third.after, 3);
  assert.equal(third.leveled, true);
  assert.equal(third.levelAfter, 2);
  assert.equal(BA.petBond(p, 'NOCT'), 0, '另一隻不受影響');
  assert.equal(BA.petBondAdd(p, 'NOPE'), null);
  assert.equal(BA.petBond(null, 'LUME'), 0);
  // 沒有 petBond 的舊存檔：第一次增加時才建立
  const legacy = {};
  BA.petBondAdd(legacy, 'NOCT');
  assert.deepEqual(legacy.petBond, { NOCT: 1 });
});

test('圖示只給已定義的寵物，內容是內嵌 SVG', () => {
  assert.match(BA.petIconSvg('LUME'), /^<svg /);
  assert.match(BA.petIconSvg('NOCT'), /^<svg /);
  assert.equal(BA.petIconSvg('NOPE'), '');
});

test('解鎖：第二場勝利才獲得流明，只寫一次', () => {
  const p0 = { wins: 0, pets: { LUME: false } };
  assert.equal(BA.petUnlockCheck(p0), null);
  assert.equal(p0.pets.LUME, false);

  const p1 = { wins: 1, pets: { LUME: false } };
  assert.equal(BA.petUnlockCheck(p1), null);
  assert.equal(p1.pets.LUME, false);

  const p2 = { wins: 2, pets: { LUME: false } };
  const def = BA.petUnlockCheck(p2);
  assert.equal(def.id, 'LUME');
  assert.equal(p2.pets.LUME, true);
  assert.equal(BA.petUnlockCheck(p2), null); // 已擁有：不重複揭示
});

test('解鎖：第二隻宵要 6 勝，且流明已擁有', () => {
  const p = { wins: 5, pets: { LUME: true, NOCT: false } };
  assert.equal(BA.petUnlockCheck(p), null);
  p.wins = 6;
  const def = BA.petUnlockCheck(p);
  assert.equal(def.id, 'NOCT');
  assert.equal(p.pets.NOCT, true);
  assert.equal(BA.petUnlockCheck(p), null);
  // 兩隻都還沒擁有時，先發流明；下一次檢查才發宵。
  const both = { wins: 6, pets: { LUME: false, NOCT: false } };
  assert.equal(BA.petUnlockCheck(both).id, 'LUME');
  assert.equal(BA.petUnlockCheck(both).id, 'NOCT');
});

test('解鎖：舊存檔缺 pets 時先正規化，不會重複發放', () => {
  const legacy = { wins: 5 };
  BA.normalizePets(legacy);
  assert.equal(legacy.pets.LUME, true);
  assert.equal(BA.petUnlockCheck(legacy), null);
  assert.equal(BA.petUnlockCheck(null), null);
  assert.equal(BA.petUnlockCheck({ wins: 9 }), null); // 沒有 pets 表：不憑空解鎖
});

test('W16c 解鎖：REND 12 勝、SCORCH 16 勝', () => {
  const p = { wins: 11, pets: { LUME: true, NOCT: true, REND: false, SCORCH: false } };
  assert.equal(BA.petUnlockCheck(p), null);
  p.wins = 12;
  assert.equal(BA.petUnlockCheck(p).id, 'REND');
  assert.equal(p.pets.REND, true);
  assert.equal(BA.petUnlockCheck(p), null);
  p.wins = 15;
  assert.equal(BA.petUnlockCheck(p), null);
  p.wins = 16;
  assert.equal(BA.petUnlockCheck(p).id, 'SCORCH');
  assert.equal(p.pets.SCORCH, true);
});

test('W13b petSeen：舊存檔缺欄位＝已看過，不顯示「新」', () => {
  const old = BA.normalizePets({ pets: { LUME: true }, petBond: { LUME: 5 } });
  assert.deepEqual(old.petSeen, {});
  assert.equal(BA.petIsNew(old, 'LUME'), false);
  // 壞值清掉、未定義寵物清掉、超過 3 夾住；既有欄位不動
  const bad = BA.normalizePets({ pets: { LUME: true }, pet: 'LUME', petBond: { LUME: 3 }, petSeen: { LUME: 'x', NOCT: 0, BOGUS: 1 } });
  assert.deepEqual(bad.petSeen, {});
  assert.equal(bad.pet, 'LUME');
  assert.deepEqual(bad.petBond, { LUME: 3 });
  assert.deepEqual(BA.normalizePets({ pets: { LUME: true }, petSeen: { LUME: 9 } }).petSeen, { LUME: 3 });
  assert.deepEqual(BA.normalizePets({ pets: { LUME: true }, petSeen: [1] }).petSeen, {});
});

test('W13b petSeen：升級標「新」，看過後清除，只補播一次', () => {
  const p = BA.normalizePets({ pets: { LUME: true, NOCT: true }, petBond: { LUME: 2 }, petSeen: {} });
  const g = BA.petBondAdd(p, 'LUME');
  assert.equal(g.leveled, true);
  BA.petMarkLeveled(p, 'LUME', g.levelBefore);
  assert.deepEqual(p.petSeen, { LUME: 1 });
  assert.equal(BA.petIsNew(p, 'LUME'), true);
  assert.equal(BA.petIsNew(p, 'NOCT'), false, '沒升級的不受影響');
  // 還沒看就再升一級：保留最舊的未看紀錄
  p.petBond.LUME = 7; const g2 = BA.petBondAdd(p, 'LUME');
  BA.petMarkLeveled(p, 'LUME', g2.levelBefore);
  assert.deepEqual(p.petSeen, { LUME: 1 });
  assert.equal(BA.petMarkSeen(p, 'LUME'), true);
  assert.deepEqual(p.petSeen, { LUME: 3 });
  assert.equal(BA.petIsNew(p, 'LUME'), false);
  assert.equal(BA.petMarkSeen(p, 'LUME'), false, '第二次看不再播');
  // 未擁有不算新
  assert.equal(BA.petIsNew({ pets: {}, petSeen: { NOCT: 1 }, petBond: { NOCT: 3 } }, 'NOCT'), false);
});

// W14a：外觀形態跟著羈絆等級走（不另存欄位）
test('W14a：每隻寵物三個形態名，petForm＝目前等級、未擁有＝1', () => {
  assert.deepEqual([1, 2, 3].map((f) => BA.petFormName('LUME', f)), ['微光', '流明環', '曙光']);
  assert.deepEqual([1, 2, 3].map((f) => BA.petFormName('NOCT', f)), ['新月', '弦月', '蝕月']);
  assert.equal(BA.petFormName('LUME', 9), '曙光', '超出範圍夾到 Lv3');
  assert.equal(BA.petFormName('NOPE', 1), '');
  for (const [bond, form] of [[0, 1], [2, 1], [3, 2], [7, 2], [8, 3], [20, 3]]) {
    const prof = { pets: { LUME: true }, petBond: { LUME: bond } };
    assert.equal(BA.petForm(prof, 'LUME'), form, `bond ${bond}`);
  }
  assert.equal(BA.petForm({ pets: {}, petBond: { NOCT: 9 } }, 'NOCT'), 1, '未擁有一律 Lv1 外觀');
  const prof = { pets: { LUME: true }, petBond: { LUME: 3 } };
  BA.petForm(prof, 'LUME');
  assert.deepEqual(Object.keys(prof).sort(), ['petBond', 'pets'], '不寫任何存檔欄位');
});

// W14d：圖鑑詳情頁資料（§4.4：文字與數值由資料產生）
test('petStageInfo：三階名稱／風味文／規則／數值都來自資料', () => {
  for (const def of BA.petList()) {
    for (const lv of [1, 2, 3]) {
      const s = BA.petStageInfo(def.id, lv);
      assert.equal(s.lv, lv);
      assert.equal(s.name, def.forms[lv]);
      assert.ok(s.lore && [...s.lore].length <= 40, `${def.id} Lv${lv} lore ≤ 40 字`);
      assert.ok(s.rules.startsWith(def.desc));
      if (lv >= 2) assert.ok(s.rules.includes(def.perk[lv]));
      else assert.equal(s.perk, '');
      const v = Object.fromEntries(s.stats.map((r) => [r.key, r.value]));
      if (def.role === 'cleanse') {
        assert.equal(v.refund, def.refund[lv]);
        assert.equal(v.uses, def.uses);
        assert.equal(v.cooldown, `${def.cooldown / 16} 小節`);
        // 規則文字裡的回復量＝資料
        if (lv >= 2) assert.ok(s.rules.includes(String(def.refund[lv])));
      } else if (def.role === 'drain') {
        assert.equal(v.drain, def.drain + def.drainBonus[lv]);
        assert.equal(v.uses, def.uses);
        assert.equal(v.interval, `${def.interval / 16} 小節`);
        assert.ok(s.rules.includes(String(def.drain)) && s.rules.includes(String(def.uses)));
        if (lv >= 2) assert.ok(s.rules.includes('+' + def.drainBonus[lv]));
      } else {
        const base = def.target === 'delay' ? def.delay : def.costBonusBase;
        assert.equal(v.amount, Math.round((base + def.bonus[lv]) * 100) / 100);
        assert.equal(v.uses, def.uses);
        assert.equal(v.interval, `${def.interval / 16} 小節`);
        if (lv >= 2) assert.ok(s.rules.includes(def.perk[lv]));
      }
      if (lv === 1) assert.ok(s.unlock.text.includes(String(def.unlockWins)) && s.unlock.need === def.unlockWins);
      else assert.deepEqual([s.unlock.type, s.unlock.need], ['bond', BA.PET_BOND_STEPS[lv - 2]]);
    }
  }
  assert.equal(BA.petStageInfo('NOPE', 1), null);
  assert.deepEqual(BA.petStatRows('NOPE', 1), []);
});

test('lore：兩隻 × 三階都有，且每段 ≤ 40 字', () => {
  let n = 0;
  for (const def of BA.petList()) for (const lv of [1, 2, 3]) { assert.ok(def.lore[lv]); assert.ok([...def.lore[lv]].length <= 40); n++; }
  assert.equal(n, 12);
});
