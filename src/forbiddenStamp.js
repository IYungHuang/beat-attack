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

  // 【推測】斑駁參數：缺墨門檻、細斑點比例、邊緣毛糙機率（實心矩形保留約 0.85～0.9）。
  // 修正 1（製作人：要像樣本 A 的重墨）：低頻權重 0.5→0.35、中頻 0.3→0.45（缺墨變成中小塊，不再整個字母不見）、
  // 細斑點 0.06→0.05、邊緣毛糙 0.4→0.2（細筆畫不再被啃成斷線）。
  var DISTRESS = { lowCell: 38, midCell: 11, highCell: 3, wLow: 0.35, wMid: 0.45, wHigh: 0.2, gone: 0.3, speck: 0.05, edge: 0.2 };
  BA.STAMP_DISTRESS = DISTRESS;
  var PAD = { w: 1.07, h: 1.6 }; // 240×96 轉 14° 的外框約 257×151
  BA.STAMP_PAD = PAD;

  // alpha：w×h 的 Uint8Array（字＋雙框的墨）。回傳新的 Uint8Array；alpha 為 0 的像素永遠是 0（不憑空長墨）。
  // 留下的墨保持原本的 alpha（只有字形反鋸齒的邊緣是半透明）：斑駁＝缺墨的洞，不是把墨調淡。
  // （修正 1：原本 alpha × (0.72＋0.28n) × 0.92，平均只剩約 53%，半透明的紅疊在橘色數字／暗底上變成黃褐、橄欖色。）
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
        out[i] = a;
      }
    }
    return out;
  };

  // 瀏覽器：畫粗黑字 FORBIDDEN＋雙圓角框 → stampDistress → 上色（rgb(200,34,30) 為主、亮度依像素 ±10% 的墨色不均，α 不打折）→ 依種子歪斜 −11°±3°。
  BA.stampCanvas = function (doc, seed, opt) {
    var w = (opt && opt.w) || 240, h = (opt && opt.h) || 96;
    var cv = doc.createElement('canvas'); cv.width = w; cv.height = h;
    var g = cv.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.strokeStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'middle';
    var rr = function (x, y, ww, hh, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + ww, y, x + ww, y + hh, r); g.arcTo(x + ww, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + ww, y, r); g.closePath(); };
    // 【推測】框線加粗（外 0.06→0.08、內 0.025→0.04 × h）：樣本 A 的雙框是粗墨
    g.lineWidth = Math.max(3, h * 0.08); rr(h * 0.05, h * 0.07, w - h * 0.1, h * 0.86, h * 0.1); g.stroke();
    g.lineWidth = Math.max(2, h * 0.04); rr(h * 0.14, h * 0.16, w - h * 0.28, h * 0.68, h * 0.07); g.stroke();
    var fs = h * 0.42; g.font = '900 ' + fs + 'px Impact, "Arial Black", "Helvetica Neue", sans-serif';
    while (fs > 8 && g.measureText('FORBIDDEN').width > w * 0.78) { fs -= 2; g.font = '900 ' + fs + 'px Impact, "Arial Black", "Helvetica Neue", sans-serif'; }
    g.fillText('FORBIDDEN', w / 2, h / 2 + h * 0.02);
    var img = g.getImageData(0, 0, w, h), a = new Uint8Array(w * h), i;
    for (i = 0; i < a.length; i++) a[i] = img.data[i * 4 + 3];
    var d = BA.stampDistress(a, w, h, seed);
    for (i = 0; i < d.length; i++) {
      var k = 0.9 + 0.1 * hash(seed | 0, i % w, (i / w) | 0, 6); // 【推測】墨色不均只動亮度（0.9～1.0），不動透明度
      img.data[i * 4] = Math.round(200 * k); img.data[i * 4 + 1] = Math.round(34 * k); img.data[i * 4 + 2] = Math.round(30 * k); img.data[i * 4 + 3] = d[i];
    }
    g.clearRect(0, 0, w, h); g.putImageData(img, 0, 0);
    // 輸出畫布放大到容得下 ±14° 的歪斜（STAMP_PAD），框角不會被切掉；CSS 寬度同比例放大（index.html .card .stamp）
    var ow = Math.round(w * PAD.w), oh = Math.round(h * PAD.h);
    var out = doc.createElement('canvas'); out.width = ow; out.height = oh;
    var o = out.getContext('2d'), ang = (-11 + (hash(seed | 0, 7, 7, 9) * 6 - 3)) * Math.PI / 180;
    o.translate(ow / 2, oh / 2); o.rotate(ang); o.translate(-w / 2, -h / 2); o.drawImage(cv, 0, 0);
    return out;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
