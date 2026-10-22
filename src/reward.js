// W10a2：目標獎勵「自動選推薦」的推薦規則（純函式，可在 Node 測試；index.html 與測試共用）。
// 規則（docs/construction/w10a2-guidance.md §2.2，Q2 定案：本批不算編組協同）：
//   1. 未擁有優先（重複卡只會分解成金幣）
//   2. 稀有度高者優先（L 傳說 > R 稀有 > C 普通；與 index.html 的 ABIL[].rar 相同）
//   3. 能補目前編組空格（loadout < maxLoadout）且不超過干擾卡上限（maxHex）者優先
//   4. 仍平手：取 ids 的順序第一張（確定性）
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  var RAR_RANK = { L: 3, R: 2, C: 1 };
  BA.RAR_RANK = RAR_RANK;
  // ctx：{ owned: {id: n}, loadout: [id], rar: (id) → 'C'|'R'|'L', isHex: (id) → bool, maxHex = 2, maxLoadout = 3 }
  BA.recommendPick = function (ids, ctx) {
    if (!ids || !ids.length) return null;
    var owned = ctx.owned || {}, loadout = ctx.loadout || [];
    var maxHex = ctx.maxHex == null ? 2 : ctx.maxHex, maxLoadout = ctx.maxLoadout == null ? 3 : ctx.maxLoadout;
    var isHex = ctx.isHex || function () { return false; };
    var hexN = loadout.filter(isHex).length;
    var score = function (id) {
      var fresh = (owned[id] || 0) > 0 ? 0 : 1;
      var rr = RAR_RANK[ctx.rar(id)] || 0;
      var fills = fresh && loadout.length < maxLoadout && loadout.indexOf(id) < 0 && (!isHex(id) || hexN < maxHex) ? 1 : 0;
      return fresh * 100 + rr * 10 + fills;
    };
    var best = ids[0], bs = score(ids[0]);
    for (var i = 1; i < ids.length; i++) { var s = score(ids[i]); if (s > bs) { best = ids[i]; bs = s; } }
    return best;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
