// W10b：卡牌升級／進化、出戰格數解鎖、PvE 小幅數值成長
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  BA.PROGRESSION = {
    // 出戰格數解鎖（Q-I3）
    slotUnlock: { wins: 8, uniqueCards: 8 },
    // PvE 小幅成長上限（Q-I4）
    growth: { energyMax: 15, energyRegenPct: 0.08, startEnergy: 10 },
    // 升級材料（同卡為主，Q-I1）
    upgradeCost: {
      to2: { cards: 1, gold: 0 },
      to3: { cards: 2, gold: 0 },
    },
    // 進化分支選項（Lv3 時可選；不可逆轉，Q-I2）
    branches: {
      FOG: ['duration', 'range'],
      LOCK: ['lanes', 'duration'],
    },
  };

  BA.loadoutSlots = function (profile) {
    if (!profile) return 3;
    var wins = profile.wins || 0;
    var unique = Object.keys(profile.owned || {}).filter(function (id) { return profile.owned[id] > 0; }).length;
    var u = BA.PROGRESSION.slotUnlock;
    return (wins >= u.wins || unique >= u.uniqueCards) ? 4 : 3;
  };

  BA.cardLevel = function (profile, id) {
    if (!profile || !profile.cardLevels) return 1;
    return profile.cardLevels[id] || 1;
  };

  BA.cardBranch = function (profile, id) {
    if (!profile || !profile.cardBranches) return null;
    return profile.cardBranches[id] || null;
  };

  BA.canUpgrade = function (profile, id) {
    if (!profile || !profile.owned) return false;
    var lv = BA.cardLevel(profile, id);
    if (lv >= 3) return false;
    var cost = lv === 1 ? BA.PROGRESSION.upgradeCost.to2 : BA.PROGRESSION.upgradeCost.to3;
    var owned = profile.owned[id] || 0;
    return owned >= (1 + cost.cards);
  };

  BA.surplusAfterUpgrade = function (profile, id) {
    if (!profile || !profile.owned) return 0;
    var lv = BA.cardLevel(profile, id);
    if (lv >= 3) return Math.max(0, (profile.owned[id] || 0) - 1);
    var cost = lv === 1 ? BA.PROGRESSION.upgradeCost.to2 : BA.PROGRESSION.upgradeCost.to3;
    return Math.max(0, (profile.owned[id] || 0) - 1 - cost.cards);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
