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

// PvE 成長隨累積勝場分階解鎖（0 勝無加成；8 勝滿階＝Q-I4 上限）
const { growthFor, nextGrowthTier } = BA;
const zero = growthFor({ wins: 0 });
assert(zero.energyMax === 0 && zero.energyRegenPct === 0 && zero.startEnergy === 0 && zero.tier === 0, '0 wins: no growth');
assert(growthFor({ wins: 1 }).tier === 0, '1 win: still tier 0');
const t1 = growthFor({ wins: 2 });
assert(t1.tier === 1 && t1.energyMax === 5 && t1.startEnergy === 3, '2 wins: tier 1');
assert(growthFor({ wins: 5 }).tier === 2, '5 wins: tier 2');
const full = growthFor({ wins: 30 });
assert(full.tier === 3 && full.energyMax === 15 && full.energyRegenPct === 0.08 && full.startEnergy === 10, 'cap at Q-I4 values');
assert(growthFor(null).tier === 0, 'no profile: no growth');
assert(nextGrowthTier({ wins: 3 }).wins === 5, 'next tier at 5 wins');
assert(nextGrowthTier({ wins: 8 }) === null, 'no next tier when maxed');

console.log('growth tier tests passed');
