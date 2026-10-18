// Beat Attack v0.4 — 分層音樂引擎的純函式（無 Web Audio 依賴，可在 Node 測試）。
// 五個疊層由下往上：shimmer@連擊4、counter@8、strings@14、choir@22、sparkle@32（BA.CONFIG.layers.thresholds）。
// 疊層與軌道樂器（bass/lead/arp/vox）分開；index.html 每步都排程五層，只由各層 GainNode 決定可聽，
// 與日後替換成真實分軌的介面相同。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  BA.LAYER_DEFS = ['shimmer', 'counter', 'strings', 'choir', 'sparkle'];

  // 連擊 → 開著的層數（0–5）：達到幾個門檻就開幾層。非有限值或負數 → 0。
  BA.layerLevel = function (combo, thresholds) {
    if (typeof combo !== 'number' || !isFinite(combo) || combo <= 0) return 0;
    var n = 0;
    for (var i = 0; i < thresholds.length; i++) if (combo >= thresholds[i]) n++;
    return n;
  };

  // 升層量化：now 之後（含）的下一個拍點；歌曲尚未開始則為 songStart。
  BA.nextBeatTime = function (now, songStart, beat) {
    if (now <= songStart) return songStart;
    var k = Math.ceil((now - songStart) / beat - 1e-9);
    return songStart + k * beat;
  };

  // 降層（失誤）：開著的層由上往下錯開淡出，每層間隔 staggerBeats 拍（BA.CONFIG.layers.staggerBeats）。
  // 回傳 [{ i, delay }]（delay 為秒）。
  BA.layerDownPlan = function (on, beat, staggerBeats) {
    var plan = [];
    for (var i = on.length - 1; i >= 0; i--) {
      if (on[i]) plan.push({ i: i, delay: plan.length * beat * staggerBeats });
    }
    return plan;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
