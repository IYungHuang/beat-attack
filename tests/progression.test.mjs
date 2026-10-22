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

// 重複卡優先留作升級材料：Lv1→2 保留本體＋升 Lv3 的 2 張，超出才分解（Q-I6）
BA.CONFIG = { dupCoins: { C: 30, R: 60, L: 120 } };
const p3 = { owned: { FOG: 4 }, coins: 0, cardLevels: {} };
assert(surplusAfterUpgrade(p3, 'FOG') === 0, 'no surplus when copies feed Lv3');
const r3 = upgradeCard(p3, 'FOG', null, 'C');
assert(r3.ok && r3.decomposed === 0 && p3.owned.FOG === 3, 'keep Lv3 material');
const r4 = upgradeCard(p3, 'FOG', 'range', 'C');
assert(r4.ok && r4.level === 3 && p3.owned.FOG === 1, 'Lv3 with kept copies');

const p4 = { owned: { LOCK: 6 }, coins: 0, cardLevels: {} };
const r5 = upgradeCard(p4, 'LOCK', null, 'R');
assert(r5.decomposed === 2 && r5.gold === 120 && p4.owned.LOCK === 3 && p4.coins === 120, 'surplus uses rarity coins');

console.log('progression tests passed');
