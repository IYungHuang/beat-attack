// Beat Attack — 程式生成的 SVG 封面：BA.coverSvg(meta, opts)。
// 只用 theme.primary／theme.secondary（加黑白與透明度），不含腳本或外部資源；標題會做 XML 跳脫。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  var HEX_RE = /^#[0-9a-fA-F]{6}$/;
  var DEFAULTS = { primary: '#7c4dff', secondary: '#00e5ff' };
  var MOTIFS = ['pulse', 'night', 'bolt'];

  function n(v) { return (Math.round(v * 10) / 10).toString(); }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // 由顏色推出短 id，讓同頁多張封面的漸層／遮罩 id 不衝突（同色則內容相同，共用無妨）。
  function hashId(str) {
    var h = 5381;
    for (var i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }

  function pickColour(v, fallback) { return typeof v === 'string' && HEX_RE.test(v) ? v : fallback; }

  function pulse(w, h, c) {
    var cx = w / 2, cy = h / 2, out = [];
    [0.18, 0.3, 0.42].forEach(function (f, i) {
      out.push('<circle cx="' + n(cx) + '" cy="' + n(cy) + '" r="' + n(h * f) + '" fill="none" stroke="' +
        c.secondary + '" stroke-width="' + n(h * 0.02) + '" opacity="' + [0.95, 0.6, 0.3][i] + '"/>');
    });
    var pts = [], steps = 48;
    for (var i = 0; i <= steps; i++) {
      var x = w * i / steps;
      var amp = h * 0.16 * Math.exp(-Math.pow((i - steps * 0.5) / 5, 2));
      var y = cy + Math.sin(i * 0.9) * h * 0.04 - amp;
      pts.push(n(x) + ',' + n(y));
    }
    out.push('<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + c.primary +
      '" stroke-width="' + n(h * 0.02) + '" stroke-linejoin="round" stroke-linecap="round"/>');
    return out.join('');
  }

  function night(w, h, c, id) {
    var out = [], r = h * 0.2, mx = w * 0.72, my = h * 0.3;
    out.push('<mask id="m-' + id + '"><rect width="' + n(w) + '" height="' + n(h) + '" fill="#ffffff"/>' +
      '<circle cx="' + n(mx + h * 0.09) + '" cy="' + n(my - h * 0.05) + '" r="' + n(r * 0.92) + '" fill="#000000"/></mask>');
    out.push('<circle cx="' + n(mx) + '" cy="' + n(my) + '" r="' + n(r) + '" fill="' + c.secondary +
      '" mask="url(#m-' + id + ')"/>');
    // 城市天際線：固定的建築寬高，底部對齊。
    var base = h * 0.8, bx = 0, spec = [[0.07, 0.3], [0.05, 0.45], [0.09, 0.25], [0.06, 0.52], [0.08, 0.36],
      [0.05, 0.6], [0.1, 0.32], [0.06, 0.48], [0.07, 0.28], [0.05, 0.4]], k = 0;
    while (bx < w) {
      var s = spec[k % spec.length], bw = w * s[0], bh = h * s[1];
      out.push('<rect x="' + n(bx) + '" y="' + n(base - bh) + '" width="' + n(bw + 0.5) + '" height="' + n(bh + h) +
        '" fill="' + c.primary + '" opacity="0.85"/>');
      bx += bw; k++;
    }
    return out.join('');
  }

  function bolt(w, h, c) {
    var cx = w / 2, cy = h / 2, s = h * 0.72, out = [];
    for (var i = 0; i < 12; i++) {
      var a = i * Math.PI / 6;
      out.push('<line x1="' + n(cx + Math.cos(a) * h * 0.36) + '" y1="' + n(cy + Math.sin(a) * h * 0.36) +
        '" x2="' + n(cx + Math.cos(a) * h * 0.62) + '" y2="' + n(cy + Math.sin(a) * h * 0.62) +
        '" stroke="' + c.primary + '" stroke-width="' + n(h * 0.02) + '" opacity="0.7"/>');
    }
    // 閃電外形，以 0–1 的相對座標定義後等比縮放到中央。
    var rel = [[0.58, 0], [0.18, 0.56], [0.46, 0.56], [0.36, 1], [0.84, 0.4], [0.55, 0.4], [0.7, 0]];
    var pts = rel.map(function (p) { return n(cx + (p[0] - 0.5) * s) + ',' + n(cy - s / 2 + p[1] * s); });
    out.push('<polygon points="' + pts.join(' ') + '" fill="' + c.secondary + '" stroke="#ffffff" stroke-opacity="0.6" stroke-width="' +
      n(h * 0.01) + '" stroke-linejoin="round"/>');
    return out.join('');
  }

  // meta: { title, difficulty?, theme: { primary, secondary, motif } }；缺欄位時用預設色與 pulse。
  BA.coverSvg = function (meta, opts) {
    opts = opts || {};
    var m = (meta && typeof meta === 'object') ? meta : {};
    var th = (m.theme && typeof m.theme === 'object') ? m.theme : {};
    var size = function (v, d) { return (typeof v === 'number' && isFinite(v) && v > 0) ? Math.round(v) : d; };
    var w = size(opts.width, 320), h = size(opts.height, 200);
    var c = { primary: pickColour(th.primary, DEFAULTS.primary), secondary: pickColour(th.secondary, DEFAULTS.secondary) };
    var motif = MOTIFS.indexOf(th.motif) >= 0 ? th.motif : 'pulse';
    var id = hashId(c.primary + c.secondary);
    var title = typeof m.title === 'string' ? m.title : '';

    var defs = '<defs>' +
      '<linearGradient id="bg-' + id + '" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="' + c.primary + '"/><stop offset="1" stop-color="#000000"/></linearGradient>' +
      '<radialGradient id="glow-' + id + '" cx="0.5" cy="0.5" r="0.5">' +
      '<stop offset="0" stop-color="' + c.secondary + '" stop-opacity="0.45"/>' +
      '<stop offset="1" stop-color="' + c.secondary + '" stop-opacity="0"/></radialGradient></defs>';

    var art = motif === 'night' ? night(w, h, c, id) : motif === 'bolt' ? bolt(w, h, c) : pulse(w, h, c);
    var band = '<rect x="0" y="' + n(h * 0.8) + '" width="' + n(w) + '" height="' + n(h * 0.2) +
      '" fill="#000000" opacity="0.55"/>' +
      '<text x="' + n(w * 0.05) + '" y="' + n(h * 0.93) + '" font-family="Helvetica, Arial, sans-serif" font-weight="bold" font-size="' +
      n(h * 0.1) + '" fill="#ffffff">' + esc(title) + '</text>';

    // 不寫 xmlns（字串中不得出現 http://）；供頁面內嵌 SVG 使用，不適用於 <img src="data:…"> 直接載入。
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' +
      defs +
      '<rect width="' + w + '" height="' + h + '" fill="url(#bg-' + id + ')"/>' +
      '<rect width="' + w + '" height="' + h + '" fill="url(#glow-' + id + ')"/>' +
      art + band +
      '</svg>';
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
