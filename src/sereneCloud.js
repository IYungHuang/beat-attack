// Beat Attack — W18c-2 水晶百合點雲預計算：模型載入後算一次，WebGL 疊層（src/sereneGl.js）直接當 BufferAttribute 用。
// 不讀貼圖（白金配色由 lum 在 shader 內混色），所以不需要 getImageData。純函式，Node 可測。
// 依賴 src/sceneSerene.js 的 BA.sampleLilyParticles。UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  function mulberry(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  // 回傳 { n, pos: Float32Array(3n)（底部 y=0、高度 1、x/z 置中）, delay: Float32Array(n)（生長延遲 0..1）,
  //        lum: Float32Array(n)（1＝白金核心、0＝淡藍邊緣）, seed: Float32Array(n)（每點亂數 0..1）}。
  // delay：莖（離中軸近）由下往上 y×0.55；花瓣由花心往外 0.45＋0.55×r/rMax；再加 ≤0.04 的抖動。數值【推測】。
  BA.buildLilyCloud = function (model, n, seed) {
    var s = BA.sampleLilyParticles(model, n, seed), pos = s.pos, i;
    var yMin = Infinity, yMax = -Infinity;
    for (i = 0; i < n; i++) { var y = pos[i * 3 + 1]; if (y < yMin) yMin = y; if (y > yMax) yMax = y; }
    var hgt = Math.max(1e-6, yMax - yMin), rMax = 1e-6;
    var out = new Float32Array(n * 3), r = new Float32Array(n);
    for (i = 0; i < n; i++) {
      out[i * 3] = pos[i * 3] / hgt; out[i * 3 + 1] = (pos[i * 3 + 1] - yMin) / hgt; out[i * 3 + 2] = pos[i * 3 + 2] / hgt;
      r[i] = Math.sqrt(out[i * 3] * out[i * 3] + out[i * 3 + 2] * out[i * 3 + 2]);
      if (r[i] > rMax) rMax = r[i];
    }
    var rnd = mulberry((seed ^ 0x51ed) >>> 0), delay = new Float32Array(n), lum = new Float32Array(n), sd = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var yy = out[i * 3 + 1], rr = r[i] / rMax, j = rnd();
      sd[i] = j;
      var stem = r[i] < 0.08;
      delay[i] = clamp01((stem ? yy * 0.55 : 0.45 + 0.55 * rr) * 0.96 + j * 0.04);
      lum[i] = clamp01(1 - rr * 0.85 + (yy - 0.5) * 0.2);
    }
    return { n: n, pos: out, delay: delay, lum: lum, seed: sd };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
