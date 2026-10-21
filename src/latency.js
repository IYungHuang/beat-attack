// Beat Attack W6f — 輸出延遲補償與校正的純函式（無 DOM／Web Audio 依賴，可在 Node 測試）。
// 規則：輸入時刻＝ctx.currentTime −（裝置回報的輸出延遲［可關］＋ 手動校正值）。只套在輸入取時（Q-G2）；
// 發牌／排程仍用音訊排程時刻。校正值是裝置屬性，存 localStorage 'ba.latencyMs'，不放存檔 profile（Q-G8）。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  var L = BA.latency = {
    KEY: 'ba.latencyMs', AUTO_KEY: 'ba.latencyAuto',
    MIN: -100, MAX: 400,           // 手動校正值範圍（ms，Q-G7）
    BEATS: 16, SKIP: 4, BPM: 120,  // 校正：16 拍、丟掉前 4 拍、取其餘中位數
  };
  var num = function (v) { var n = Number(v); return Number.isFinite(n) ? n : 0; };
  L.clamp = function (ms) { return Math.max(L.MIN, Math.min(L.MAX, Math.round(num(ms)))); };
  L.load = function (st) { try { var v = st && st.getItem(L.KEY); return v == null ? 0 : L.clamp(v); } catch (e) { return 0; } };
  L.save = function (st, ms) { var v = L.clamp(ms); try { if (st) st.setItem(L.KEY, String(v)); } catch (e) { /* 無法寫入時只在本次生效 */ } return v; };
  L.loadAuto = function (st) { try { return !st || st.getItem(L.AUTO_KEY) !== '0'; } catch (e) { return true; } }; // Q-G5：預設開
  L.saveAuto = function (st, on) { try { if (st) st.setItem(L.AUTO_KEY, on ? '1' : '0'); } catch (e) {} return !!on; };
  // 裝置回報的輸出延遲（秒）：outputLatency → baseLatency → 0
  L.deviceSec = function (ctx) {
    if (!ctx) return 0;
    var o = num(ctx.outputLatency); if (o > 0) return o;
    var b = num(ctx.baseLatency); return b > 0 ? b : 0;
  };
  // 輸入時刻要扣掉的總秒數
  L.outSec = function (ctx, ms, auto) { return (auto === false ? 0 : L.deviceSec(ctx)) + num(ms) / 1000; };
  L.median = function (a) {
    var s = a.filter(function (x) { return Number.isFinite(x); }).sort(function (x, y) { return x - y; });
    if (!s.length) return NaN;
    var m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  // 校正：beats＝每拍排程時刻（秒），presses＝按下時刻（秒，同一 ctx 時鐘），deviceMs＝目前自動補償（ms，自動關閉時 0）。
  // 每次按下對到最近的一拍（±半拍內），丟掉前 SKIP 拍；回傳 { ok, ms（建議手動值）, median（總偏差）, n }。
  L.calibrate = function (beats, presses, deviceMs, skip) {
    skip = skip == null ? L.SKIP : skip;
    var half = beats.length > 1 ? (beats[1] - beats[0]) / 2 : 0.25;
    var used = {}, offs = [];
    presses.forEach(function (p) {
      var bi = -1, best = Infinity;
      for (var i = 0; i < beats.length; i++) { var d = Math.abs(p - beats[i]); if (d < best) { best = d; bi = i; } }
      if (bi < skip || best > half || used[bi]) return;
      used[bi] = true; offs.push((p - beats[bi]) * 1000);
    });
    var need = Math.max(4, Math.floor((beats.length - skip) / 2));
    if (offs.length < need) return { ok: false, reason: 'few', n: offs.length, median: NaN, ms: NaN };
    var med = L.median(offs), ms = Math.round(med - num(deviceMs));
    if (ms < L.MIN || ms > L.MAX) return { ok: false, reason: 'range', n: offs.length, median: med, ms: ms };
    return { ok: true, n: offs.length, median: med, ms: ms };
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
