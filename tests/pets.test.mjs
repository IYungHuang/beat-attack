// W11：寵物資料與存檔正規化（src/pets.js）。規則在 tests/pet.test.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const BA = require('../src/pets.js');

test('第一隻寵物是流明（解除型），數值符合 w11-guidance', () => {
  const list = BA.petList();
  assert.equal(list.length, 1);
  const p = list[0];
  assert.equal(p.id, 'LUME');
  assert.equal(p.name, '流明');
  assert.equal(p.role, 'cleanse');
  assert.deepEqual(p.clears, ['FOG', 'LOCK', 'REVERSE', 'FAKE']); // 優先序
  assert.equal(p.uses, 1); // 模擬校正：2 次 → +7.3 pp（normal），1 次 → +2.4 pp
  assert.equal(p.cooldown, 32);
  assert.equal(p.minSteps, 4);
  assert.equal(p.pveOnly, true);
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

test('圖示只給已定義的寵物，內容是內嵌 SVG', () => {
  assert.match(BA.petIconSvg('LUME'), /^<svg /);
  assert.equal(BA.petIconSvg('NOPE'), '');
});
