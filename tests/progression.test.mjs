import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BA = require('../src/progression.js');

const { loadoutSlots, cardLevel, cardBranch, canUpgrade, surplusAfterUpgrade, upgradeCard, availableBranches } = BA;

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'assertion failed');
}

assert(loadoutSlots({ wins: 8, owned: {} }) === 4, '8 wins');
assert(cardLevel({ cardLevels: { FOG: 2 } }, 'FOG') === 2, 'level');

const p = { owned: { FOG: 3 }, coins: 100, cardLevels: {} };
assert(canUpgrade(p, 'FOG'), 'can upgrade');
const r = upgradeCard(p, 'FOG');
assert(r.ok && r.level === 2, 'upgraded to 2');
assert(p.owned.FOG === 2, 'consumed 1');

const p2 = { owned: { FOG: 4 }, coins: 0, cardLevels: { FOG: 2 } };
assert(canUpgrade(p2, 'FOG'), 'can to 3');
const r2 = upgradeCard(p2, 'FOG', 'duration');
assert(r2.ok && r2.level === 3 && r2.branch === 'duration', 'branch set');
assert(availableBranches('FOG').includes('duration'), 'branches');

console.log('progression tests passed');
