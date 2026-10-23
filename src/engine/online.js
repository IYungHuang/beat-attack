// Beat Attack W9b — 線上對局的共用設定：伺服器與客戶端用同一個函式建牌堆與落牌計畫，才會得到同一副牌。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出同一物件。需要 chart.js、deal.js 先載入。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 線上局標準化（w9b-guidance §2.5b）：不掉能力卡（dropChance 0）、落牌計畫不加同軌間隔（那是 NOVA 難度參數）。
  // 牌堆只由「種子＋譜面」決定。
  BA.onlineDeal = function (chart, seed) {
    var plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
    var deck = BA.buildDeck({ seed: seed >>> 0, chart: chart, slots: plan.list, dropChance: 0, ablPicker: function () { return 'FOG'; } });
    return { plan: plan, deck: deck };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
