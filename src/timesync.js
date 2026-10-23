// Beat Attack W9b — NTP 式時鐘偏移估計（純函式）。伺服器測試與瀏覽器客戶端共用。
// 一次 ping：客戶端在 c0 送出、伺服器時鐘 s 回覆、客戶端在 c1 收到。
//   offset ≈ s − (c0 + c1) / 2   （伺服器時鐘 − 客戶端時鐘）
// 誤差 = (上行延遲 − 下行延遲) / 2，絕對值不超過 rtt / 2。取往返最短的樣本，因為它的誤差上界最小。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  function sample(c0, c1, s) { return { rtt: c1 - c0, offset: s - (c0 + c1) / 2 }; }
  // samples: sample() 的結果陣列。回傳 { offset, rtt, bound, n }；bound＝這個估計的最大可能誤差（rtt/2）。
  function estimate(samples) {
    if (!samples.length) return null;
    var best = samples[0];
    for (var i = 0; i < samples.length; i++) if (samples[i].rtt < best.rtt) best = samples[i];
    return { offset: best.offset, rtt: best.rtt, bound: best.rtt / 2, n: samples.length };
  }
  // 比賽中的漂移紀錄：新樣本與開局估計的差（只記錄，不調整——調整會讓歌曲時間跳動）。
  function driftOf(base, s) { return s.offset - base.offset; }

  BA.timesync = { sample: sample, estimate: estimate, driftOf: driftOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
