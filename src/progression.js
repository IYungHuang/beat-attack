// W10b：卡牌升級／進化、出戰格數解鎖、PvE 小幅數值成長
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  BA.PROGRESSION = {
    slotUnlock: { wins: 8, uniqueCards: 8 },
    // PvE 成長隨累積勝場分階解鎖；最後一階＝Q-I4 上限（能量上限 +15、回復 +8%、起手 +10）
    growthTiers: [
      { wins: 2, energyMax: 5, energyRegenPct: 0.03, startEnergy: 3 },
      { wins: 5, energyMax: 10, energyRegenPct: 0.05, startEnergy: 7 },
      { wins: 8, energyMax: 15, energyRegenPct: 0.08, startEnergy: 10 },
    ],
    upgradeCost: {
      to2: { cards: 1, gold: 0 },
      to3: { cards: 2, gold: 0 },
    },
    branches: {
      FOG: ['duration', 'range'],
      LOCK: ['lanes', 'duration'],
    },
  };

  // W29 玩家把常駐牌放進第四欄時，NOVA 帶同一張的弱化版。數值不放 CONFIG（不動 cfgHash）：開局整包寫進 ai.passive，回放照用。【推測】待真人回放校正
  var NOVA_PASSIVE = {
    FLOW: { id: 'FLOW', combo: 8, score: 1.25, energy: 1.25 },
    HARMONYCALC: { id: 'HARMONYCALC', harm: 1.05 },
    GLITCHSIGHT: { id: 'GLITCHSIGHT', trap: 0.09 },
  };
  BA.novaPassive = function (id) { return NOVA_PASSIVE[id] || null; };

  BA.loadoutSlots = function (profile) {
    if (!profile) return 3;
    var wins = profile.wins || 0;
    var unique = Object.keys(profile.owned || {}).filter(function (id) { return profile.owned[id] > 0; }).length;
    var u = BA.PROGRESSION.slotUnlock;
    return (wins >= u.wins || unique >= u.uniqueCards) ? 4 : 3;
  };

  // 目前解鎖的 PvE 成長（tier 0＝無加成）
  BA.growthFor = function (profile) {
    var wins = (profile && profile.wins) || 0;
    var g = { tier: 0, energyMax: 0, energyRegenPct: 0, startEnergy: 0 };
    BA.PROGRESSION.growthTiers.forEach(function (t, i) {
      if (wins >= t.wins) g = { tier: i + 1, energyMax: t.energyMax, energyRegenPct: t.energyRegenPct, startEnergy: t.startEnergy };
    });
    return g;
  };

  // 下一階（含所需勝場）；已滿階回 null
  BA.nextGrowthTier = function (profile) {
    var wins = (profile && profile.wins) || 0;
    var tiers = BA.PROGRESSION.growthTiers;
    for (var i = 0; i < tiers.length; i++) if (wins < tiers[i].wins) return { tier: i + 1, wins: tiers[i].wins, energyMax: tiers[i].energyMax, energyRegenPct: tiers[i].energyRegenPct, startEnergy: tiers[i].startEnergy };
    return null;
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
    return owned >= (1 + cost.cards) && (profile.coins || 0) >= (cost.gold || 0);
  };

  // 到達 level 後該保留幾張：本體 1 張＋之後各級升級所需同卡（Q-I6：重複卡優先用於升級）
  BA.keepAtLevel = function (level) {
    var c = BA.PROGRESSION.upgradeCost;
    if (level <= 1) return 1 + c.to2.cards + c.to3.cards;
    if (level === 2) return 1 + c.to3.cards;
    return 1;
  };

  BA.surplusAfterUpgrade = function (profile, id) {
    if (!profile || !profile.owned) return 0;
    var lv = BA.cardLevel(profile, id);
    var owned = profile.owned[id] || 0;
    if (lv >= 3) return Math.max(0, owned - 1);
    var cost = lv === 1 ? BA.PROGRESSION.upgradeCost.to2 : BA.PROGRESSION.upgradeCost.to3;
    return Math.max(0, owned - cost.cards - BA.keepAtLevel(lv + 1));
  };

  // 執行升級（消耗同卡；多餘卡自動分解成金幣）。rar＝稀有度（C/R/L），決定分解金幣
  BA.upgradeCard = function (profile, id, branch, rar) {
    if (!BA.canUpgrade(profile, id)) return { ok: false, reason: 'cannot' };
    var lv = BA.cardLevel(profile, id);
    var cost = lv === 1 ? BA.PROGRESSION.upgradeCost.to2 : BA.PROGRESSION.upgradeCost.to3;
    var owned = profile.owned[id] || 0;
    // 消耗升級所需
    var remain = owned - cost.cards;
    // 多餘卡自動分解（保留本體＋下一級材料）
    var surplus = Math.max(0, remain - BA.keepAtLevel(lv + 1));
    var goldFromDup = 0;
    if (surplus > 0 && BA.CONFIG && BA.CONFIG.dupCoins) {
      var unit = BA.CONFIG.dupCoins[rar || 'C'] || 30;
      goldFromDup = surplus * unit;
      profile.coins = (profile.coins || 0) + goldFromDup;
    }
    profile.owned[id] = remain - surplus; // 只留本體
    if (cost.gold) profile.coins = Math.max(0, (profile.coins || 0) - cost.gold);
    profile.cardLevels = profile.cardLevels || {};
    profile.cardLevels[id] = lv + 1;
    if (lv + 1 === 3 && branch) {
      profile.cardBranches = profile.cardBranches || {};
      profile.cardBranches[id] = branch;
    }
    return { ok: true, level: profile.cardLevels[id], branch: profile.cardBranches && profile.cardBranches[id], decomposed: surplus, gold: goldFromDup };
  };

  // 可選的進化分支列表
  BA.availableBranches = function (id) {
    return (BA.PROGRESSION.branches && BA.PROGRESSION.branches[id]) || [];
  };

  
  // 升級效果表（16 步 = 1 小節）
  BA.UPGRADE_EFFECTS = {
    FOG: {
      1: { steps: 16 },
      2: { steps: 20 },
      3: { duration: { steps: 24 }, range: { steps: 16, extraLane: true } },
    },
    LOCK: {
      1: { steps: 16 },
      2: { steps: 20 },
      3: { lanes: { steps: 16, lanes: 2 }, duration: { steps: 24 } },
    },
    FORESIGHT: {
      1: { steps: 16 },   // 4 拍
      2: { steps: 20 },
      3: { steps: 24 },
    },
    OVERDRIVE: {
      1: { steps: 16, mult: 1.5 },
      2: { steps: 20, mult: 1.5 },
      3: { power: { steps: 16, mult: 1.75 }, duration: { steps: 24, mult: 1.5 } },
    },
    STEAL: {
      1: { amount: 25 },
      2: { amount: 32 },
      3: { amount: 40 },
    },
    REVERSE: {
      1: { steps: 16 },
      2: { steps: 20 },
      3: { steps: 24 },
    },
    SKIM: {
      1: { steps: 16, pct: 0.3 },
      2: { steps: 20, pct: 0.3 },
      3: { rate: { steps: 16, pct: 0.4 }, duration: { steps: 24, pct: 0.3 } },
    },
    CLEANSE: {
      1: { immune: 16 },
      2: { immune: 20 },
      3: { immune: 24 },
    },
  };

  BA.cardEffect = function (id, level, branch) {
    var t = BA.UPGRADE_EFFECTS[id];
    if (!t) return null;
    var e = t[level] || t[1];
    if (level === 3 && branch && e[branch]) return e[branch];
    return e.steps ? e : (e.duration || e);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
