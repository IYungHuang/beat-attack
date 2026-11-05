// Beat Attack W10c5 — 天賦樹（骨架）。只在對 NOVA 時生效（D5）；本地雙人、線上、每日挑戰、天梯一律不套用。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。
//
// 規則（2026-10-24 製作人同意）：
//   · 三條路線（節奏／干擾／防禦），各 5 個節點，同一條要依序點；一點換一個節點。
//   · 點數：第一次打贏 NOVA 解鎖並給 1 點，之後每 3 勝 1 點，最多 7 點（可點滿一條＋另一條前 2 點）。
//   · 重置：第一次免費，之後花金幣（TALENT_RESET_COST）。
//   · **骨架階段所有效果數值都是 0**：點了也不改變結果；W5 試玩後再填（見 docs/construction/w10c-guidance.md §11）。
// 效果以「鍵：數值」表示，由引擎（src/engine/match.js 的 talOf）讀取；數值 0／false＝無效果，結果與沒有天賦逐位元相同。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  BA.TALENT_MAX_POINTS = 7;
  BA.TALENT_RESET_COST = 200;

  // eff 的鍵（引擎讀取）：
  //   perfectEnergy  PERFECT 額外能量（加法）        layerGain    拍中時疊層計量額外累積（加法）
  //   harmonyScore   共鳴得分倍率加成（乘 1＋x）     comboGuard   每段第一次漏拍不歸零連擊（true／false）
  //   flowMult       最高層時得分倍率加成（乘 1＋x）  hexCostPct   干擾卡費用減少比例
  //   hexDurPct      你施放的控制效果持續時間加成     stealPct     STEAL 偷取量加成
  //   hexRefund      干擾命中後退回能量（加法）       suppressMult NOVA 受控期間你的得分倍率加成
  //   wrongPenaltyPct 拍錯／陷阱扣分減少比例           layerKeep    每段第一次失誤不退層（true／false）
  //   counterCostPct 反制卡（吸收、反射、誘餌、淨化）費用減少比例
  //   controlResistPct NOVA 對你的控制效果持續時間減少比例
  //   ironWall       每段開頭自動擋掉 NOVA 的第一次干擾（true／false）
  BA.TALENTS = [
    { id: 'rhythm', name: '節奏流', blurb: '拍得準、連得長：能量、疊層、共鳴與高層倍率。', cards: ['OVERDRIVE', 'TIMESTOP', 'FORESIGHT', 'FORCELINK'],
      nodes: [
        { id: 'rhythm1', name: '穩定節拍', desc: 'PERFECT 多回一點能量', eff: { perfectEnergy: 0 } },
        { id: 'rhythm2', name: '疊層加速', desc: '疊層計量累積得更快', eff: { layerGain: 0 } },
        { id: 'rhythm3', name: '共鳴共振', desc: '跨軌共鳴得分提高', eff: { harmonyScore: 0 } },
        { id: 'rhythm4', name: '連擊護身', desc: '每段第一次漏拍不讓連擊歸零', eff: { comboGuard: false } },
        { id: 'rhythm5', name: '心流', desc: '在最高層時得分倍率提高', eff: { flowMult: 0 } },
      ] },
    { id: 'hex', name: '干擾流', blurb: '用卡壓制 NOVA：干擾更便宜、更久、更賺。', cards: ['FOG', 'LOCK', 'FAKE', 'STEAL', 'REVERSE', 'SKIM'],
      nodes: [
        { id: 'hex1', name: '施法效率', desc: '干擾卡費用降低', eff: { hexCostPct: 0 } },
        { id: 'hex2', name: '延長控制', desc: '霧化、鎖軌、反轉持續更久', eff: { hexDurPct: 0 } },
        { id: 'hex3', name: '掠奪', desc: '竊取拿得更多', eff: { stealPct: 0 } },
        { id: 'hex4', name: '連鎖', desc: '干擾命中後退回一點能量', eff: { hexRefund: 0 } },
        { id: 'hex5', name: '壓制', desc: 'NOVA 被控制期間你的得分倍率提高', eff: { suppressMult: 0 } },
      ] },
    { id: 'guard', name: '防禦流', blurb: '失誤少扣、被打不痛：最適合還在熟悉規則的玩家。', cards: ['ABSORB', 'MIRROR', 'DECOY', 'CLEANSE'],
      nodes: [
        { id: 'guard1', name: '冷靜', desc: '拍錯、踩陷阱扣分減少', eff: { wrongPenaltyPct: 0 } },
        { id: 'guard2', name: '韌性', desc: '每段第一次失誤不退層', eff: { layerKeep: false } },
        { id: 'guard3', name: '反制強化', desc: '聖杯、鏡身、替身、洗禮者費用降低', eff: { counterCostPct: 0 } },
        { id: 'guard4', name: '抗性', desc: 'NOVA 對你的控制時間縮短', eff: { controlResistPct: 0 } },
        { id: 'guard5', name: '鐵壁', desc: '每段開頭自動擋掉 NOVA 的第一次干擾', eff: { ironWall: false } },
      ] },
  ];
  var BY_ID = {};
  BA.TALENTS.forEach(function (s) { BY_ID[s.id] = s; });

  // 已解鎖的點數（只算對 NOVA 的勝場；profile.wins 由 W10b 累計）
  BA.talentPoints = function (profile) {
    var w = (profile && profile.wins) || 0;
    return w <= 0 ? 0 : Math.min(BA.TALENT_MAX_POINTS, 1 + Math.floor((w - 1) / 3));
  };
  // talents：{ rhythm: 0..5, hex: 0..5, guard: 0..5 }（每條路線點到第幾個）
  BA.talentNorm = function (t) {
    var o = {};
    BA.TALENTS.forEach(function (s) { var n = t && t[s.id]; o[s.id] = (n >= 0 && n <= s.nodes.length && n === Math.floor(n)) ? n : 0; });
    return o;
  };
  BA.talentSpent = function (t) { t = BA.talentNorm(t); var n = 0; Object.keys(t).forEach(function (k) { n += t[k]; }); return n; };
  BA.talentCanLearn = function (profile, school) {
    var s = BY_ID[school]; if (!s) return false;
    var t = BA.talentNorm(profile.talents);
    return t[school] < s.nodes.length && BA.talentSpent(t) < BA.talentPoints(profile);
  };
  // 點下一個節點；成功回傳新的 talents，失敗回傳 null（不改 profile，呼叫端決定要不要存）
  BA.talentLearn = function (profile, school) {
    if (!BA.talentCanLearn(profile, school)) return null;
    var t = BA.talentNorm(profile.talents); t[school]++;
    return t;
  };
  // 重置費用：第一次免費（第一次選的時候還不了解各流派）
  BA.talentResetCost = function (profile) { return profile && profile.talentResets > 0 ? BA.TALENT_RESET_COST : 0; };
  // 主修：點最多的路線（同點數時依表上順序）；沒點過回傳 null
  BA.talentMain = function (t) {
    t = BA.talentNorm(t); var best = null, n = 0;
    BA.TALENTS.forEach(function (s) { if (t[s.id] > n) { n = t[s.id]; best = s.id; } });
    return best;
  };
  // 已點節點的效果合併成一個物件（數值相加、布林取 or）；交給引擎（growth.talent）
  BA.talentEffects = function (t) {
    t = BA.talentNorm(t); var eff = {};
    BA.TALENTS.forEach(function (s) {
      for (var i = 0; i < t[s.id]; i++) {
        var e = s.nodes[i].eff;
        Object.keys(e).forEach(function (k) {
          if (typeof e[k] === 'boolean') eff[k] = !!(eff[k] || e[k]);
          else eff[k] = (eff[k] || 0) + e[k];
        });
      }
    });
    return eff;
  };
  // 依打法推薦流派（解鎖時的介紹畫面用，只推薦不強制）。stats：{ wrongs, traps, hits, casts }
  BA.talentRecommend = function (stats) {
    stats = stats || {};
    var errs = (stats.wrongs || 0) + (stats.traps || 0), hits = Math.max(1, stats.hits || 0);
    if (errs / hits >= 0.25) return 'guard';
    if ((stats.casts || 0) >= 3) return 'hex';
    return 'rhythm';
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
