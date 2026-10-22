import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BA = require('../src/progression.js');

const { loadoutSlots, cardLevel, cardBranch, canUpgrade, surplusAfterUpgrade } = BA;

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'assertion failed');
}

// 出戰格數
assert(loadoutSlots({ wins: 0, owned: {} }) === 3, '0 wins → 3 slots');
assert(loadoutSlots({ wins: 7, owned: {} }) === 3, '7 wins → 3 slots');
assert(loadoutSlots({ wins: 8, owned: {} }) === 4, '8 wins → 4 slots');
assert(loadoutSlots({ wins: 0, owned: { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1, g: 1, h: 1 } }) === 4, '8 unique → 4 slots');
assert(loadoutSlots({ wins: 0, owned: { a: 1, b: 1 } }) === 3, '2 unique → 3 slots');

// 等級
assert(cardLevel({}, 'FOG') === 1, 'default level 1');
assert(cardLevel({ cardLevels: { FOG: 2 } }, 'FOG') === 2, 'level 2');
assert(cardBranch({}, 'FOG') === null, 'no branch');
assert(cardBranch({ cardBranches: { FOG: 'duration' } }, 'FOG') === 'duration', 'branch set');

// 可升級
const p1 = { owned: { FOG: 1 } };
assert(!canUpgrade(p1, 'FOG'), 'only 1 copy cannot upgrade');
const p2 = { owned: { FOG: 2 } };
assert(canUpgrade(p2, 'FOG'), '2 copies can upgrade to 2');
const p3 = { owned: { FOG: 4 }, cardLevels: { FOG: 2 } };
assert(canUpgrade(p3, 'FOG'), 'enough for to3');
const p4 = { owned: { FOG: 3 }, cardLevels: { FOG: 3 } };
assert(!canUpgrade(p4, 'FOG'), 'already max');

// 多餘卡
assert(surplusAfterUpgrade({ owned: { FOG: 5 }, cardLevels: { FOG: 1 } }, 'FOG') === 3, '5-1-1=3 surplus');
assert(surplusAfterUpgrade({ owned: { FOG: 2 }, cardLevels: { FOG: 1 } }, 'FOG') === 0, 'exactly enough');

console.log('progression tests passed');
