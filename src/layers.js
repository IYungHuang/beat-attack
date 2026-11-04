// Beat Attack v0.4 — 分層音樂引擎的純函式（無 Web Audio 依賴，可在 Node 測試）。
// 五個疊層由下往上：shimmer@連擊2、counter@4、strings@6、choir@9、sparkle@13（BA.CONFIG.layers.thresholds）。
// 疊層與軌道樂器（bass/lead/arp/vox）分開；index.html 每步都排程五層，只由各層 GainNode 決定可聽，
// 與真實分軌的介面相同：W7 有分軌的曲目（chart.stems）不排合成層，改由分軌的 GainNode 決定可聽。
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

  // W6e2（D1、Q-F1）：失誤退 n 層。計量直接設成「目前層數 − n」那一層的門檻值（0 層＝0）。
  BA.layerDrop = function (meter, thresholds, n) {
    var lv = BA.layerLevel(meter, thresholds), target = Math.max(0, lv - (n || 1));
    return target === 0 ? 0 : thresholds[target - 1];
  };

  // W10a2：升 n 層（TIMESTOP 結束獎勵）。計量設成「目前層數 + n」那一層的門檻值；上限＝最高層。
  BA.layerRaise = function (meter, thresholds, n) {
    var lv = BA.layerLevel(meter, thresholds), target = Math.min(thresholds.length, lv + (n || 1));
    return target === 0 ? 0 : Math.max(meter, thresholds[target - 1]);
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

  // ---- W7 分軌疊層：只影響播放 ----
  BA.stemUrls = function (stems) { return stems.base.concat(stems.layers); };

  // 這個環境要不要播分軌：file:// 無法 fetch；手機與低記憶體裝置解碼多軌吃不消，退回完整混音。
  // deviceMemory 只有部分瀏覽器提供，沒有時不擋桌機。
  BA.stemsCapable = function (env) {
    if (env.protocol === 'file:' || env.mobile) return false;
    return !(typeof env.deviceMemory === 'number' && env.deviceMemory < 4);
  };

  // 各軌要同長：差太多代表沒對齊，播出來會錯位。容許值 0.1 秒是壓縮編碼的尾端差異【推測】。
  BA.stemLengthsOk = function (durations) {
    if (!durations.length) return false;
    return Math.max.apply(null, durations) - Math.min.apply(null, durations) <= 0.1;
  };

  // 漸進疊層：某條曲線在第 level 層（0～5）的增益與濾波截止頻率。音量 null＝靜音
  BA.stemLevelParams = function (curve, level) {
    var row = curve[Math.max(0, Math.min(curve.length - 1, level))];
    return { gain: row[0] == null ? 0 : Math.round(Math.pow(10, row[0] / 20) * 1e4) / 1e4, cutoff: row[1] };
  };

  // 解碼後佔的記憶體（MB）：每個聲道每個樣本 4 bytes
  BA.stemMemoryMB = function (buffers) {
    return buffers.reduce(function (t, b) { return t + b.length * b.numberOfChannels * 4; }, 0) / (1024 * 1024);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
