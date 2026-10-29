// Beat Attack — 向量卡面與圖標生成：BA.art
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 風格規範（docs/design/art-direction.md）：賽博龐克 × 圖形復古未來主義 × 圖形寫實 × 反烏托邦
  // 限色印刷風：柏油黑、泛黃紙、訊號紅、CRT 青、鈉燈金、煙霾灰。平塗＋網點＋條紋，不用發光漸層。
  var P = {
    INK: '#111210',
    PAPER: '#e6dcc3',
    RED: '#ff4a24',
    TEAL: '#33d1c0',
    GOLD: '#f2b824',
    SMOG: '#7c7f78',
    RUST: '#d9792b',
  };

  var COLOR_MAP = {
    RED: P.RED,
    CYAN: P.TEAL,
    GOLD: P.GOLD,
    WHITE: P.PAPER,
    DIM: P.SMOG,
    DARK: P.INK,
  };

  var RARITY_COLOR = {
    C: P.SMOG,
    R: P.TEAL,
    L: P.GOLD,
  };

  // 舊霓虹色 → 新限色；讓既有向量圖自動套用統一色票
  var REMAP = {
    '#37e8ff': P.TEAL, '#00f0ff': P.TEAL, '#38bdf8': P.TEAL, '#4dffb0': P.TEAL,
    '#ff3d6e': P.RED, '#ef4444': P.RED,
    '#ffd34d': P.GOLD, '#f59e0b': P.RUST,
    '#c084fc': P.PAPER, '#818cf8': P.SMOG, '#ffffff': P.PAPER, '#fff': P.PAPER,
    '#94a3b8': P.SMOG, '#64748b': '#62655f', '#475569': '#4b4e49', '#334155': '#33352f',
    '#0d0a1c': P.INK, '#13102b': P.INK, '#1b1436': P.INK, '#1e1035': P.INK, '#170c22': P.INK,
    '#1e1022': P.INK, '#09281a': P.INK, '#130e2e': P.INK, '#241b4d': P.INK, '#0a0818': P.INK,
  };
  function remap(svg) {
    return svg.replace(/#[0-9a-fA-F]{3,6}\b/g, function (h) {
      return REMAP[h.toLowerCase()] || h;
    });
  }

  // 網點與警示條紋圖樣（以顏色命名 id，避免多個 inline SVG 衝突）
  function htDef(col) {
    var id = 'ht' + col.replace('#', '');
    return {
      id: id,
      def: '<pattern id="' + id + '" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">' +
        '<circle cx="2" cy="2" r="1.1" fill="' + col + '"/></pattern>',
    };
  }
  var HAZARD_DEF =
    '<pattern id="hzd" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
    '<rect width="4" height="8" fill="#f2b824"/><rect x="4" width="4" height="8" fill="#111210"/></pattern>';

  function escapeXml(str) {
    return String(str).replace(/[&<>"']/g, function (m) {
      switch (m) {
        case '&': return '&amp;';
        case '<': return '&lt;';
        case '>': return '&gt;';
        case '"': return '&quot;';
        case "'": return '&#39;';
      }
    });
  }

  function resolveColor(c) {
    if (!c) return COLOR_MAP.CYAN;
    return COLOR_MAP[c] || c;
  }

  /**
   * 5 種核心牌面圖騰（★ ◆ ● ▲ ✚）：平塗幾何＋復古太陽條紋＋網點底紋，形狀本身即可辨識（色弱友善）
   */
  function symbolSvg(sym, color, opts) {
    opts = opts || {};
    var size = opts.size || 32;
    var col = resolveColor(color);
    var ink = P.INK;
    var ht = htDef(col);
    var inner = '';
    var bg = '<circle cx="24" cy="24" r="23" fill="url(#' + ht.id + ')" opacity="0.55"/>';

    switch (sym) {
      case '★':
        inner =
          '<polygon points="24,3 30,18 46,18 33,28 38,44 24,34 10,44 15,28 2,18 18,18" fill="' + col + '" stroke="' + ink + '" stroke-width="2" stroke-linejoin="miter"/>' +
          '<polygon points="24,14 27,22 35,22 29,27 31,35 24,30 17,35 19,27 13,22 21,22" fill="' + ink + '"/>';
        break;
      case '◆':
        inner =
          '<polygon points="24,3 45,24 24,45 3,24" fill="' + col + '" stroke="' + ink + '" stroke-width="2"/>' +
          '<rect x="8" y="21" width="32" height="2.2" fill="' + ink + '"/>' +
          '<rect x="8" y="26" width="32" height="3.2" fill="' + ink + '"/>' +
          '<rect x="8" y="32" width="32" height="4.4" fill="' + ink + '"/>' +
          '<polygon points="24,3 45,24 24,45 3,24" fill="none" stroke="' + ink + '" stroke-width="2"/>';
        break;
      case '●':
        inner =
          '<circle cx="24" cy="24" r="20" fill="' + col + '" stroke="' + ink + '" stroke-width="2"/>' +
          '<rect x="4" y="24" width="40" height="2.4" fill="' + ink + '"/>' +
          '<rect x="4" y="29" width="40" height="3.4" fill="' + ink + '"/>' +
          '<rect x="4" y="35" width="40" height="4.6" fill="' + ink + '"/>' +
          '<circle cx="24" cy="24" r="20" fill="none" stroke="' + ink + '" stroke-width="2"/>' +
          '<circle cx="24" cy="15" r="4" fill="' + ink + '"/>';
        break;
      case '▲':
        inner =
          '<polygon points="24,3 46,43 2,43" fill="' + col + '" stroke="' + ink + '" stroke-width="2" stroke-linejoin="miter"/>' +
          '<polygon points="24,15 37,38 11,38" fill="none" stroke="' + ink + '" stroke-width="2.4"/>' +
          '<rect x="22.4" y="21" width="3.2" height="8" fill="' + ink + '"/>' +
          '<rect x="22.4" y="31" width="3.2" height="3.2" fill="' + ink + '"/>';
        break;
      case '✚':
        inner =
          '<path d="M18,3 H30 V18 H45 V30 H30 V45 H18 V30 H3 V18 H18 Z" fill="' + col + '" stroke="' + ink + '" stroke-width="2" stroke-linejoin="miter"/>' +
          '<rect x="19" y="19" width="10" height="10" fill="' + ink + '"/>' +
          '<rect x="22" y="22" width="4" height="4" fill="' + col + '"/>';
        break;
      default:
        inner = '<text x="24" y="32" font-size="28" font-family="sans-serif" font-weight="bold" fill="' + col + '" text-anchor="middle">' + escapeXml(sym) + '</text>';
    }

    return '<svg viewBox="0 0 48 48" width="' + size + '" height="' + size + '" class="art-sym"><defs>' + ht.def + '</defs>' + bg + inner + '</svg>';
  }

  /**
   * 繪製 8 款特殊牌專屬徽章 SVG
   */
  function fxSvg(fxType, opts) {
    opts = opts || {};
    var size = opts.size || 24;
    var col = '#00f0ff';
    var inner = '';

    switch (fxType) {
      case 'RES': // 能量
        col = '#4dffb0';
        inner =
          '<polygon points="16,2 30,16 16,30 2,16" fill="' + col + '" fill-opacity="0.3" stroke="' + col + '" stroke-width="2"/>' +
          '<circle cx="16" cy="16" r="5" fill="' + col + '"/>' +
          '<circle cx="16" cy="16" r="2" fill="#fff"/>';
        break;
      case 'ABL': // 能力卡掉落
        col = '#ffd34d';
        inner =
          '<polygon points="16,3 20,11 29,12 22,18 25,27 16,22 7,27 10,18 3,12 12,11" fill="' + col + '" stroke="#fff" stroke-width="1.2"/>' +
          '<circle cx="16" cy="16" r="3" fill="#fff"/>';
        break;
      case 'SWAP': // 換位
        col = '#c084fc';
        inner =
          '<path d="M4,10 L28,10 M22,4 L28,10 L22,16" stroke="' + col + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
          '<path d="M28,22 L4,22 M10,16 L4,22 L10,28" stroke="' + col + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
        break;
      case 'LINK': // 連線
        col = '#ffd34d';
        inner =
          '<path d="M3,12 Q9,4 16,12 T29,12" stroke="' + col + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
          '<path d="M3,20 Q9,12 16,20 T29,20" stroke="' + col + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
          '<circle cx="16" cy="16" r="3" fill="#fff"/>';
        break;
      case 'SHIFT': // 視角
        col = '#38bdf8';
        inner =
          '<path d="M6,16 A10,10 0 1,1 16,26" stroke="' + col + '" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
          '<polygon points="4,10 10,16 2,16" fill="' + col + '"/>' +
          '<circle cx="16" cy="16" r="3" fill="' + col + '"/>';
        break;
      case 'DOUBLE': // 倍速
        col = '#f59e0b';
        inner =
          '<polygon points="5,6 15,16 5,26" fill="' + col + '"/>' +
          '<polygon points="15,6 25,16 15,26" fill="' + col + '"/>';
        break;
      case 'REST': // 休止
        col = '#94a3b8';
        inner =
          '<rect x="8" y="5" width="5" height="22" rx="2" fill="' + col + '"/>' +
          '<rect x="19" y="5" width="5" height="22" rx="2" fill="' + col + '"/>';
        break;
      case 'TRAP': // 陷阱
        col = '#ff3d6e';
        inner =
          '<polygon points="16,3 30,28 2,28" fill="' + col + '" fill-opacity="0.25" stroke="' + col + '" stroke-width="2.4" stroke-linejoin="round"/>' +
          '<line x1="16" y1="10" x2="16" y2="20" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>' +
          '<circle cx="16" cy="24" r="1.6" fill="#fff"/>';
        break;
      default:
        inner = '<circle cx="16" cy="16" r="12" fill="' + col + '"/>';
    }

    return '<svg viewBox="0 0 32 32" width="' + size + '" height="' + size + '" class="art-fx">' + remap(inner) + '</svg>';
  }

  /**
   * 鬼牌／JOKER：三尖小丑帽＋鈴鐺＋面具臉＋鋸齒領。
   * 這是真正的 joker 插畫，不再用 ★ 當主圖；★ 只保留在卡角當萬用記號。
   */
  function jokerSvg(opts) {
    opts = opts || {};
    var size = opts.size || 80;
    var I = P.INK, W = P.PAPER, R = P.RED, T = P.TEAL, G = P.GOLD, S = P.SMOG;
    var sw = 'stroke="' + I + '" stroke-width="2.4" stroke-linejoin="round"';
    var inner =
      '<circle cx="40" cy="41" r="36" fill="' + S + '" opacity="0.14"/>' +
      // 後方兩尖帽＋中央尖帽
      '<path d="M29 25 L7 12 L19 37 Z" fill="' + R + '" ' + sw + '/>' +
      '<path d="M51 25 L73 12 L61 37 Z" fill="' + T + '" ' + sw + '/>' +
      '<path d="M40 4 L56 28 L24 28 Z" fill="' + G + '" ' + sw + '/>' +
      // 帽緣
      '<path d="M19 28 Q40 18 61 28 L59 39 Q40 30 21 39 Z" fill="' + W + '" ' + sw + '/>' +
      // 鈴鐺
      '<circle cx="40" cy="5" r="3.4" fill="' + G + '" stroke="' + I + '" stroke-width="1.6"/>' +
      '<circle cx="7" cy="12" r="3.2" fill="' + G + '" stroke="' + I + '" stroke-width="1.6"/>' +
      '<circle cx="73" cy="12" r="3.2" fill="' + G + '" stroke="' + I + '" stroke-width="1.6"/>' +
      // 鋸齒領（先畫，臉會蓋住中央）
      '<path d="M19 64 L26 76 L33 67 L40 78 L47 67 L54 76 L61 64 Z" fill="' + T + '" ' + sw + '/>' +
      // 臉
      '<ellipse cx="40" cy="49" rx="20" ry="19" fill="' + W + '" ' + sw + '/>' +
      // 額頭菱形
      '<path d="M40 31 L44 36 L40 41 L36 36 Z" fill="' + R + '" stroke="' + I + '" stroke-width="1.4"/>' +
      // 眼罩＋眼睛
      '<path d="M27 43 L35 38 L41 46 L33 51 Z" fill="' + I + '"/>' +
      '<path d="M53 43 L45 38 L39 46 L47 51 Z" fill="' + I + '"/>' +
      '<circle cx="33" cy="44" r="1.5" fill="' + W + '"/>' +
      '<circle cx="47" cy="44" r="1.5" fill="' + W + '"/>' +
      // 紅鼻子
      '<path d="M40 45 L34 55 L46 55 Z" fill="' + R + '" stroke="' + I + '" stroke-width="2"/>' +
      // 咧嘴＋牙齒
      '<path d="M28 58 Q40 70 52 58" fill="none" stroke="' + I + '" stroke-width="2.6" stroke-linecap="round"/>' +
      '<path d="M32 61 L34 65 M36 63 L37 68 M43 63 L42 68 M48 61 L46 65" stroke="' + I + '" stroke-width="1.5" stroke-linecap="round"/>' +
      // 腮紅
      '<circle cx="27" cy="55" r="3.8" fill="' + R + '" opacity="0.5"/>' +
      '<circle cx="53" cy="55" r="3.8" fill="' + R + '" opacity="0.5"/>';
    return '<svg viewBox="0 0 80 80" width="' + size + '" height="' + size + '" class="art-joker" aria-hidden="true">' + inner + '</svg>';
  }

  // ---- 能力卡插畫共用繪圖工具：粗黑描邊＋偏移實心陰影（絲網印刷感） ----
  var OFF = 2.6;
  function shadowed(tag, attrs, fill, strokeW) {
    var sw = strokeW == null ? 2.4 : strokeW;
    return '<' + tag + ' ' + attrs + ' transform="translate(' + OFF + ',' + OFF + ')" fill="#000" stroke="#000" stroke-width="' + sw + '" stroke-linejoin="miter"/>' +
      '<' + tag + ' ' + attrs + ' fill="' + fill + '" stroke="' + P.INK + '" stroke-width="' + sw + '" stroke-linejoin="miter"/>';
  }
  function poly(pts, fill) { return shadowed('polygon', 'points="' + pts + '"', fill); }
  function circ(cx, cy, r, fill) { return shadowed('circle', 'cx="' + cx + '" cy="' + cy + '" r="' + r + '"', fill); }
  function rect(x, y, w, h, fill) { return shadowed('rect', 'x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"', fill); }
  function path(d, fill) { return shadowed('path', 'd="' + d + '"', fill); }
  function line(x1, y1, x2, y2, col, w) {
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + col + '" stroke-width="' + (w || 3) + '"/>';
  }

  /**
   * 12 款能力卡插畫：統一為「海報圖示」語言（平塗、粗黑邊、偏移陰影、限色）
   */
  function abilitySvg(id, opts) {
    opts = opts || {};
    var size = opts.size || 64;
    var inner = '';
    var I = P.INK, W = P.PAPER, R = P.RED, T = P.TEAL, G = P.GOLD, S = P.SMOG;

    switch (id) {
      case 'FORESIGHT': // 預知視界：監控之眼
        inner =
          path('M6,38 Q40,8 74,38 Q40,68 6,38 Z', W) +
          circ(40, 38, 15, T) +
          circ(40, 38, 7, I) +
          '<circle cx="36" cy="34" r="2.4" fill="' + W + '"/>' +
          line(40, 6, 40, 14, G, 3) + line(18, 12, 23, 18, G, 3) + line(62, 12, 57, 18, G, 3) +
          line(40, 62, 40, 70, R, 3);
        break;

      case 'FORCELINK': // 強制電弧：兩座電塔之間的閃電
        inner =
          rect(8, 44, 14, 26, S) + rect(58, 10, 14, 26, S) +
          line(10, 52, 20, 52, I, 2) + line(10, 60, 20, 60, I, 2) +
          line(60, 18, 70, 18, I, 2) + line(60, 26, 70, 26, I, 2) +
          poly('46,10 26,44 38,44 32,70 56,34 43,34', G) +
          circ(15, 44, 4, R) + circ(65, 36, 4, R);
        break;

      case 'TIMESTOP': // 時停：停格的時鐘＋紅色暫停章
        inner =
          circ(38, 40, 26, W) +
          line(38, 40, 38, 22, I, 4) + line(38, 40, 52, 40, I, 4) +
          '<circle cx="38" cy="40" r="3.4" fill="' + I + '"/>' +
          line(38, 17, 38, 21, I, 2) + line(38, 59, 38, 63, I, 2) + line(15, 40, 19, 40, I, 2) + line(57, 40, 61, 40, I, 2) +
          rect(54, 46, 7, 22, R) + rect(65, 46, 7, 22, R);
        break;

      case 'ABSORB': // 干擾吸收：六角護盾＋內縮箭頭
        inner =
          poly('40,6 68,22 68,54 40,72 12,54 12,22', T) +
          poly('40,20 56,29 56,49 40,59 24,49 24,29', I) +
          poly('40,30 47,34 47,44 40,48 33,44 33,34', G) +
          poly('40,2 46,10 34,10', R) + poly('72,38 64,32 64,44', R) + poly('8,38 16,32 16,44', R);
        break;

      case 'MIRROR': // 反射鏡：對半菱鏡＋反彈箭頭
        inner =
          poly('40,6 70,38 40,70 10,38', W) +
          poly('40,6 70,38 40,70', T) +
          line(40, 6, 40, 70, I, 2.4) +
          '<polyline points="8,68 30,44 16,28" fill="none" stroke="' + G + '" stroke-width="5" stroke-linejoin="miter"/>' +
          poly('10,18 24,22 12,34', G);
        break;

      case 'GLITCHSIGHT': // 故障視覺：錯位掃描的螢幕
        inner =
          rect(10, 14, 60, 44, I) +
          '<rect x="14" y="18" width="52" height="36" fill="' + T + '"/>' +
          '<rect x="14" y="26" width="30" height="6" fill="' + R + '" transform="translate(6,0)"/>' +
          '<rect x="14" y="40" width="34" height="5" fill="' + W + '" transform="translate(-3,0)"/>' +
          '<circle cx="36" cy="36" r="8" fill="none" stroke="' + I + '" stroke-width="3"/>' +
          '<circle cx="36" cy="36" r="2.6" fill="' + I + '"/>' +
          rect(30, 62, 20, 6, S) + rect(22, 68, 36, 4, S);
        break;

      case 'FLOW': // 心流：均衡器音柱
        inner =
          rect(8, 36, 9, 30, T) + rect(21, 20, 9, 46, G) + rect(34, 8, 9, 58, R) +
          rect(47, 26, 9, 40, G) + rect(60, 42, 9, 24, T) +
          line(6, 70, 74, 70, W, 3);
        break;

      case 'HARMONYCALC': // 和聲計算機：Σ 顯示板
        inner =
          rect(10, 12, 60, 56, S) +
          '<text x="40" y="56" text-anchor="middle" font-family="monospace" font-size="40" font-weight="700" fill="' + W + '">Σ</text>' +
          line(18, 18, 62, 18, G, 3) + line(18, 62, 62, 62, G, 3);
        break;

      case 'OVERDRIVE': // 超頻：轉速錶（紅區）
        inner =
          path('M8,60 A32,32 0 0,1 72,60 Z', W) +
          path('M56,32 A32,32 0 0,1 72,60 L58,60 A18,18 0 0,0 52,46 Z', R) +
          line(40, 60, 58, 34, I, 4.5) +
          circ(40, 60, 6, G) +
          line(14, 56, 20, 54, I, 2.5) + line(24, 38, 29, 42, I, 2.5) + line(40, 30, 40, 36, I, 2.5);
        break;

      case 'FOG': // 霧化：疊層煙霧
        inner =
          path('M10,48 Q10,34 24,34 Q28,20 44,24 Q60,20 62,36 Q74,38 72,50 Q72,58 64,58 L18,58 Q10,58 10,48 Z', S) +
          path('M16,60 Q16,50 26,50 Q30,40 42,44 Q54,42 56,52 Q66,54 64,62 L24,66 Q16,66 16,60 Z', W) +
          line(12, 72, 68, 72, T, 3) + line(22, 8, 58, 8, T, 3) + line(30, 14, 50, 14, T, 3);
        break;

      case 'FAKE': // 偽訊號：套色錯位的面具
        inner =
          poly('30,10 56,18 52,52 34,68 16,52 12,18', R) +
          poly('40,12 66,20 62,54 44,70 26,54 22,20', W) +
          poly('32,34 42,36 38,42 28,40', I) + poly('50,36 60,34 58,40 48,42', I) +
          line(38, 56, 52, 54, I, 3);
        break;

      case 'LOCK': // 鎖軌：掛鎖＋警示條
        inner =
          '<path d="M26,36 V24 A14,14 0 0,1 54,24 V36" fill="none" stroke="#000" stroke-width="9" transform="translate(' + OFF + ',' + OFF + ')"/>' +
          '<path d="M26,36 V24 A14,14 0 0,1 54,24 V36" fill="none" stroke="' + I + '" stroke-width="9"/>' +
          '<path d="M26,36 V24 A14,14 0 0,1 54,24 V36" fill="none" stroke="' + S + '" stroke-width="4.4"/>' +
          rect(16, 34, 48, 34, G) +
          '<circle cx="40" cy="48" r="5" fill="' + I + '"/>' +
          '<rect x="38" y="50" width="4" height="12" fill="' + I + '"/>' +
          rect(10, 70, 60, 4, R);
        break;

      case 'STEAL': // 竊取律動：利爪抓取能量菱晶
        inner =
          poly('40,6 58,26 40,46 22,26', G) +
          '<polygon points="40,14 50,26 40,38 30,26" fill="' + W + '"/>' +
          path('M14,40 Q18,60 30,64 L30,72 L22,72 Q8,66 6,42 Z', W) +
          path('M30,44 Q32,58 40,62 L40,72 L34,72 Q22,66 22,48 Z', W) +
          path('M48,44 Q48,58 40,62 L46,72 L54,72 Q64,64 62,46 Z', W) +
          path('M62,40 Q72,52 68,66 L62,72 L58,60 Z', R);
        break;

      case 'CLEANSE': // 淨化：放射光環吹散碎片
        inner =
          circ(40, 40, 14, W) +
          poly('40,4 44,22 36,22', T) + poly('76,40 58,44 58,36', T) + poly('40,76 36,58 44,58', T) + poly('4,40 22,36 22,44', T) +
          rect(60, 10, 8, 8, S) + rect(10, 62, 7, 7, S) + rect(64, 60, 6, 6, R);
        break;

      case 'DECOY': // 誘餌：空心假卡＋被打中的裂痕
        inner =
          rect(18, 10, 44, 60, S) +
          '<rect x="24" y="16" width="32" height="48" fill="' + I + '"/>' +
          line(30, 24, 46, 40, W, 3) + line(46, 40, 38, 52, W, 3) + line(46, 40, 54, 30, W, 2.5) +
          circ(46, 40, 4, R);
        break;

      case 'REVERSE': // 反轉：上下兩支相反箭頭
        inner =
          rect(10, 18, 44, 10, T) + poly('54,10 72,23 54,36', T) +
          rect(26, 50, 44, 10, G) + poly('26,42 8,55 26,68', G);
        break;

      case 'SKIM': // 竊分：分數籌碼被吸管抽走
        inner =
          circ(26, 50, 16, G) + '<circle cx="26" cy="50" r="9" fill="' + I + '"/>' +
          path('M36,40 Q52,20 68,12 L72,18 Q56,28 42,46 Z', W) +
          poly('62,8 74,6 72,18', R) + circ(56, 22, 3, G) + circ(48, 30, 2.5, G);
        break;

      case 'EMBER': // 餘燼：將熄的炭火＋減半標記
        inner =
          path('M40,8 Q52,26 46,36 Q58,32 60,24 Q70,42 58,58 Q52,66 40,66 Q22,66 18,50 Q16,38 26,30 Q30,42 34,44 Q30,28 40,8 Z', R) +
          path('M40,34 Q46,44 42,52 Q48,50 50,44 Q56,56 46,62 Q40,66 34,60 Q28,52 34,44 Q36,50 38,50 Q36,42 40,34 Z', G) +
          line(12, 70, 68, 70, S, 3) + rect(56, 10, 14, 8, T);
        break;

      case 'CHARGE': // 充能：電池＋閃電
        inner =
          rect(14, 22, 44, 44, I) + rect(18, 26, 36, 36, T) +
          rect(58, 34, 8, 20, S) +
          poly('38,28 26,48 36,48 30,64 46,42 36,42', G) +
          line(18, 18, 54, 18, W, 3);
        break;

      case 'WARD': // 預警：護盾＋雷達弧
        inner =
          path('M40,8 L66,18 V40 Q66,60 40,72 Q14,60 14,40 V18 Z', T) +
          path('M40,18 L58,25 V40 Q58,54 40,62 Q22,54 22,40 V25 Z', I) +
          circ(40, 38, 9, W) + circ(40, 38, 4, R) +
          '<path d="M22,30 A22,22 0 0,1 58,30" fill="none" stroke="' + G + '" stroke-width="2.4" stroke-dasharray="4,3"/>';
        break;

      case 'NOISE': // 雜訊：被靜電撕裂的牌面圖騰
        inner =
          rect(14, 10, 52, 60, S) +
          '<rect x="20" y="16" width="40" height="48" fill="' + I + '"/>' +
          '<rect x="20" y="22" width="40" height="5" fill="' + T + '"/>' +
          '<rect x="20" y="32" width="26" height="5" fill="' + R + '"/>' +
          '<rect x="28" y="42" width="32" height="5" fill="' + G + '"/>' +
          '<rect x="20" y="52" width="18" height="5" fill="' + W + '"/>' +
          '<path d="M32,16 L26,38 L38,44 L30,64" fill="none" stroke="' + W + '" stroke-width="2.2"/>';
        break;

      case 'GAMBLE': // 賭注：兩顆骰子
        inner =
          rect(12, 24, 36, 36, W) + rect(36, 34, 32, 32, G) +
          circ(24, 36, 3.4, I) + circ(36, 48, 3.4, I) + circ(24, 48, 3.4, I) +
          circ(46, 44, 3, I) + circ(58, 56, 3, I) + circ(46, 56, 3, I) +
          line(10, 68, 70, 68, T, 3);
        break;

      case 'FINALE': // 終曲：上升的共鳴弧線＋爆點
        inner =
          '<path d="M10,62 Q26,52 34,40 Q42,26 54,22 Q64,18 72,12" fill="none" stroke="' + G + '" stroke-width="5"/>' +
          circ(54, 22, 10, T) + circ(54, 22, 4, W) +
          poly('54,2 58,14 46,14', R) + poly('70,26 72,38 60,34', R) + poly('38,8 46,16 36,20', R) +
          line(10, 70, 70, 70, W, 3);
        break;

      default:
        inner = circ(40, 40, 26, T);
    }

    // 海報化底框：網點圓盤＋底部警示條紋，統一所有能力卡的視覺語言
    var ht = htDef(P.SMOG);
    var frame =
      '<defs>' + ht.def + HAZARD_DEF + '</defs>' +
      '<circle cx="40" cy="38" r="35" fill="url(#' + ht.id + ')" opacity="0.5"/>';
    return '<svg viewBox="0 0 80 80" width="' + size + '" height="' + size + '" class="art-ability">' + frame + inner + '</svg>';
  }

  /**
   * 反烏托邦卡背：監控之眼＋警示條紋＋條碼與編號（柏油黑底、泛黃紙印刷）
   */
  function cardBackSvg(opts) {
    opts = opts || {};
    var w = opts.width || 120;
    var h = opts.height || 170;
    var ht = htDef(P.SMOG);
    var bars = '';
    var xs = [0, 2, 3, 6, 8, 9, 12, 14, 15, 18, 20, 23, 24, 27, 29];
    for (var i = 0; i < xs.length; i++) {
      bars += '<rect x="' + (30 + xs[i]) + '" y="146" width="' + (i % 3 === 0 ? 2 : 1) + '" height="10" fill="' + P.PAPER + '"/>';
    }
    return (
      '<svg viewBox="0 0 120 170" width="' + w + '" height="' + h + '" class="art-back">' +
      '<defs>' + ht.def + HAZARD_DEF + '</defs>' +
      '<rect x="2" y="2" width="116" height="166" rx="3" fill="' + P.INK + '" stroke="' + P.PAPER + '" stroke-width="1.5"/>' +
      '<rect x="6" y="6" width="108" height="8" fill="url(#hzd)"/>' +
      '<rect x="6" y="156" width="108" height="8" fill="url(#hzd)"/>' +
      '<circle cx="60" cy="82" r="44" fill="url(#' + ht.id + ')" opacity="0.7"/>' +
      '<polygon points="60,36 100,108 20,108" fill="' + P.INK + '" stroke="' + P.RED + '" stroke-width="3" stroke-linejoin="miter"/>' +
      '<path d="M34,86 Q60,62 86,86 Q60,110 34,86 Z" fill="' + P.PAPER + '" stroke="' + P.INK + '" stroke-width="2"/>' +
      '<circle cx="60" cy="86" r="11" fill="' + P.RED + '" stroke="' + P.INK + '" stroke-width="2"/>' +
      '<circle cx="60" cy="86" r="4" fill="' + P.INK + '"/>' +
      bars +
      '<text x="12" y="30" font-family="monospace" font-size="6" fill="' + P.PAPER + '" letter-spacing="1">BA/SECT-04</text>' +
      '<text x="108" y="30" font-family="monospace" font-size="6" fill="' + P.GOLD + '" text-anchor="end">WATCHED</text>' +
      '</svg>'
    );
  }

  // 主題轉派：BA.artTheme === 'neon' 且已載入 art-neon.js 時，使用原霓虹風格；預設為躁動風格。
  function pick(name, local) {
    return function () {
      var n = BA.artTheme === 'neon' && BA.artNeon && BA.artNeon[name];
      return (n || local).apply(null, arguments);
    };
  }

  BA.art = {
    symbolSvg: pick('symbolSvg', symbolSvg),
    fxSvg: pick('fxSvg', fxSvg),
    abilitySvg: pick('abilitySvg', abilitySvg),
    cardBackSvg: pick('cardBackSvg', cardBackSvg),
    jokerSvg: pick('jokerSvg', jokerSvg),
    PALETTE: P,
    COLOR_MAP: COLOR_MAP,
    RARITY_COLOR: RARITY_COLOR,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = BA.art;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
