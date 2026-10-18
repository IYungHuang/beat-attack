// Beat Attack v0.4 — 搶拍判定：反應時間（牌出現 → 拍下，毫秒）分級。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出同一物件。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // perfect: ms <= perfectMs；good: <= goodMs；late: 其餘（視為漏拍）。非有限數視為 good（教學等無 t0 情境）。
  BA.judgeReaction = function (ms, cfg) {
    cfg = cfg || (BA.CONFIG && BA.CONFIG.judge);
    if (typeof ms !== 'number' || !isFinite(ms)) return 'good';
    if (ms <= cfg.perfectMs) return 'perfect';
    if (ms <= cfg.goodMs) return 'good';
    return 'late';
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
