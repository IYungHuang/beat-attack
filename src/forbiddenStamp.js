// Beat Attack — FORBIDDEN 印章（W18b 躁動場景）：斑駁的「缺墨遮罩」是純函式（Node 可測）；stampCanvas 只在瀏覽器畫字後套用。
// 樣式：樣本 A「墨重」（assets/art/dystopia-src/forbidden-stamp-sample.png）——墨色不均、缺墨、細斑點、毛糙邊緣、雙框、歪斜。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。亂數用自帶雜湊（不碰 eventRng，不影響對局）。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 整數雜湊 → [0,1)（座標＋種子，確定性）
  function hash(seed, x, y, salt) {
    var h = Math.imul(seed | 0, 0x9E3779B1) ^ Math.imul(x | 0, 0x85EBCA6B) ^ Math.imul(y | 0, 0xC2B2AE35) ^ Math.imul(salt | 0, 0x27D4EB2F);
    h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }
  // 雙線性值雜訊：格距 cell（像素）
  function vnoise(seed, x, y, cell, salt) {
    var gx = x / cell, gy = y / cell, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var a = hash(seed, ix, iy, salt), b = hash(seed, ix + 1, iy, salt), c = hash(seed, ix, iy + 1, salt), d = hash(seed, ix + 1, iy + 1, salt);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }

  // 【推測】斑駁參數：缺墨門檻、細斑點比例、邊緣毛糙機率（用實心矩形量到保留約 0.7～0.8）
  var DISTRESS = { lowCell: 38, midCell: 11, highCell: 3, wLow: 0.5, wMid: 0.3, wHigh: 0.2, gone: 0.3, speck: 0.06, edge: 0.4 };
  BA.STAMP_DISTRESS = DISTRESS;

  // alpha：w×h 的 Uint8Array（字＋雙框的墨）。回傳新的 Uint8Array；alpha 為 0 的像素永遠是 0（不憑空長墨）。
  BA.stampDistress = function (alpha, w, h, seed) {
    var D = DISTRESS, out = new Uint8Array(w * h), s = seed | 0;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var i = y * w + x, a = alpha[i];
        if (!a) continue;
        var n = D.wLow * vnoise(s, x, y, D.lowCell, 1) + D.wMid * vnoise(s, x, y, D.midCell, 2) + D.wHigh * vnoise(s, x, y, D.highCell, 3);
        if (n < D.gone) continue; // 缺墨
        if (hash(s, x, y, 4) < D.speck) continue; // 細斑點
        var edge = x === 0 || y === 0 || x === w - 1 || y === h - 1 || !alpha[i - 1] || !alpha[i + 1] || !alpha[i - w] || !alpha[i + w];
        if (edge && hash(s, x, y, 5) < D.edge) continue; // 邊緣毛糙
        out[i] = Math.round(a * (0.72 + 0.28 * n)); // 墨色不均
      }
    }
    return out;
  };

  // 瀏覽器：畫粗黑字 FORBIDDEN＋雙圓角框 → stampDistress → 上色（rgb(200,34,30)、整體 α 0.92）→ 依種子歪斜 −11°±3°。
  BA.stampCanvas = function (doc, seed, opt) {
    var w = (opt && opt.w) || 240, h = (opt && opt.h) || 96;
    var cv = doc.createElement('canvas'); cv.width = w; cv.height = h;
    var g = cv.getContext('2d');
    g.fillStyle = '#000'; g.strokeStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'middle';
    var rr = function (x, y, ww, hh, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + ww, y, x + ww, y + hh, r); g.arcTo(x + ww, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + ww, y, r); g.closePath(); };
    g.lineWidth = Math.max(3, h * 0.06); rr(h * 0.05, h * 0.07, w - h * 0.1, h * 0.86, h * 0.1); g.stroke();
    g.lineWidth = Math.max(1.5, h * 0.025); rr(h * 0.12, h * 0.14, w - h * 0.24, h * 0.72, h * 0.07); g.stroke();
    var fs = h * 0.42; g.font = '900 ' + fs + 'px Impact, "Arial Black", "Helvetica Neue", sans-serif';
    while (fs > 8 && g.measureText('FORBIDDEN').width > w * 0.78) { fs -= 2; g.font = '900 ' + fs + 'px Impact, "Arial Black", "Helvetica Neue", sans-serif'; }
    g.fillText('FORBIDDEN', w / 2, h / 2 + h * 0.02);
    var img = g.getImageData(0, 0, w, h), a = new Uint8Array(w * h), i;
    for (i = 0; i < a.length; i++) a[i] = img.data[i * 4 + 3];
    var d = BA.stampDistress(a, w, h, seed);
    for (i = 0; i < d.length; i++) { img.data[i * 4] = 200; img.data[i * 4 + 1] = 34; img.data[i * 4 + 2] = 30; img.data[i * 4 + 3] = Math.round(d[i] * 0.92); }
    g.clearRect(0, 0, w, h); g.putImageData(img, 0, 0);
    var out = doc.createElement('canvas'); out.width = w; out.height = h;
    var o = out.getContext('2d'), ang = (-11 + (hash(seed | 0, 7, 7, 9) * 6 - 3)) * Math.PI / 180;
    o.translate(w / 2, h / 2); o.rotate(ang); o.translate(-w / 2, -h / 2); o.drawImage(cv, 0, 0);
    return out;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
