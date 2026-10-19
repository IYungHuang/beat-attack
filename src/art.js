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
   * 繪製 12 款能力卡專屬插畫向量圖（Ability Tile Illustration）
   */
  function abilitySvg(id, opts) {
    opts = opts || {};
    var size = opts.size || 64;
    var inner = '';

    switch (id) {
      case 'FORESIGHT': // 預知視界：全像全知之眼
        inner =
          '<defs>' +
          '  <linearGradient id="fore-glow" x1="0" y1="0" x2="1" y2="1">' +
          '    <stop offset="0%" stop-color="#37e8ff" stop-opacity="0.8"/>' +
          '    <stop offset="100%" stop-color="#818cf8" stop-opacity="0.2"/>' +
          '  </linearGradient>' +
          '</defs>' +
          '<path d="M8,40 Q40,12 72,40 Q40,68 8,40 Z" fill="url(#fore-glow)" stroke="#37e8ff" stroke-width="2.5"/>' +
          '<circle cx="40" cy="40" r="14" fill="#0d0a1c" stroke="#37e8ff" stroke-width="2"/>' +
          '<circle cx="40" cy="40" r="8" fill="#37e8ff"/>' +
          '<circle cx="40" cy="40" r="3" fill="#fff"/>' +
          '<line x1="40" y1="18" x2="40" y2="10" stroke="#37e8ff" stroke-width="2" stroke-linecap="round"/>' +
          '<line x1="40" y1="62" x2="40" y2="70" stroke="#37e8ff" stroke-width="2" stroke-linecap="round"/>' +
          '<line x1="16" y1="24" x2="10" y2="18" stroke="#37e8ff" stroke-width="2" stroke-linecap="round"/>' +
          '<line x1="64" y1="24" x2="70" y2="18" stroke="#37e8ff" stroke-width="2" stroke-linecap="round"/>';
        break;

      case 'FORCELINK': // 強制電弧：特斯拉雙極電弧
        inner =
          '<circle cx="20" cy="20" r="7" fill="#38bdf8" stroke="#fff" stroke-width="1.5"/>' +
          '<circle cx="60" cy="60" r="7" fill="#38bdf8" stroke="#fff" stroke-width="1.5"/>' +
          '<path d="M20,20 L32,28 L28,38 L44,42 L40,52 L60,60" fill="none" stroke="#ffd34d" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<path d="M20,20 L36,18 L38,32 L52,36 L48,50 L60,60" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<circle cx="40" cy="40" r="18" fill="none" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="4,4"/>';
        break;

      case 'TIMESTOP': // 時停：量子碎裂凍結鐘錶
        inner =
          '<circle cx="40" cy="40" r="28" fill="#1b1436" stroke="#c084fc" stroke-width="3"/>' +
          '<circle cx="40" cy="40" r="22" fill="none" stroke="#c084fc" stroke-width="1" stroke-dasharray="3,3"/>' +
          '<line x1="40" y1="40" x2="40" y2="22" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/>' +
          '<line x1="40" y1="40" x2="56" y2="40" stroke="#ffd34d" stroke-width="3.2" stroke-linecap="round"/>' +
          '<circle cx="40" cy="40" r="4" fill="#fff"/>' +
          '<line x1="22" y1="18" x2="32" y2="28" stroke="#c084fc" stroke-width="1.5"/>' +
          '<line x1="48" y1="50" x2="62" y2="58" stroke="#c084fc" stroke-width="1.5"/>' +
          '<polygon points="58,18 64,28 54,26" fill="#c084fc" opacity="0.6"/>';
        break;

      case 'ABSORB': // 干擾吸收：六角動態防護力場
        inner =
          '<polygon points="40,10 66,25 66,55 40,70 14,55 14,25" fill="#09281a" stroke="#4dffb0" stroke-width="3" stroke-linejoin="round"/>' +
          '<polygon points="40,20 58,30 58,50 40,60 22,50 22,30" fill="none" stroke="#4dffb0" stroke-width="1.5" stroke-linejoin="round"/>' +
          '<circle cx="40" cy="40" r="8" fill="#4dffb0"/>' +
          '<circle cx="40" cy="40" r="4" fill="#fff"/>' +
          '<line x1="40" y1="10" x2="40" y2="20" stroke="#4dffb0" stroke-width="2"/>' +
          '<line x1="66" y1="25" x2="58" y2="30" stroke="#4dffb0" stroke-width="2"/>' +
          '<line x1="66" y1="55" x2="58" y2="50" stroke="#4dffb0" stroke-width="2"/>' +
          '<line x1="40" y1="70" x2="40" y2="60" stroke="#4dffb0" stroke-width="2"/>' +
          '<line x1="14" y1="55" x2="22" y2="50" stroke="#4dffb0" stroke-width="2"/>' +
          '<line x1="14" y1="25" x2="22" y2="30" stroke="#4dffb0" stroke-width="2"/>';
        break;

      case 'MIRROR': // 反射鏡：光學偏振菱形反射鏡
        inner =
          '<polygon points="40,8 70,40 40,72 10,40" fill="#1e1035" stroke="#c084fc" stroke-width="2.8"/>' +
          '<line x1="40" y1="16" x2="40" y2="64" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>' +
          '<path d="M16,24 L40,40 L16,56" fill="none" stroke="#ffd34d" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<circle cx="40" cy="40" r="5" fill="#fff"/>' +
          '<circle cx="16" cy="24" r="3" fill="#ffd34d"/>' +
          '<circle cx="16" cy="56" r="3" fill="#ffd34d"/>';
        break;

      case 'GLITCHSIGHT': // 故障視覺：全頻透視分析晶片
        inner =
          '<rect x="18" y="18" width="44" height="44" rx="8" fill="#13102b" stroke="#c084fc" stroke-width="2.6"/>' +
          '<line x1="28" y1="18" x2="28" y2="10" stroke="#c084fc" stroke-width="2"/>' +
          '<line x1="40" y1="18" x2="40" y2="10" stroke="#c084fc" stroke-width="2"/>' +
          '<line x1="52" y1="18" x2="52" y2="10" stroke="#c084fc" stroke-width="2"/>' +
          '<line x1="28" y1="62" x2="28" y2="70" stroke="#c084fc" stroke-width="2"/>' +
          '<line x1="40" y1="62" x2="40" y2="70" stroke="#c084fc" stroke-width="2"/>' +
          '<line x1="52" y1="62" x2="52" y2="70" stroke="#c084fc" stroke-width="2"/>' +
          '<circle cx="40" cy="40" r="12" fill="none" stroke="#37e8ff" stroke-width="1.8"/>' +
          '<polygon points="40,30 48,46 32,46" fill="#ff3d6e"/>' +
          '<line x1="24" y1="34" x2="56" y2="34" stroke="#fff" stroke-width="1.2" stroke-dasharray="2,2"/>';
        break;

      case 'FLOW': // 心流：莫比烏斯音波雙環
        inner =
          '<path d="M26,40 C14,24 14,56 26,40 C38,24 50,56 62,40 C74,24 74,56 62,40 C50,24 38,56 26,40 Z" fill="none" stroke="#c084fc" stroke-width="4" stroke-linecap="round"/>' +
          '<path d="M26,40 C14,24 14,56 26,40 C38,24 50,56 62,40 C50,24 38,56 26,40 Z" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>' +
          '<circle cx="26" cy="40" r="3" fill="#ffd34d"/>' +
          '<circle cx="62" cy="40" r="3" fill="#ffd34d"/>';
        break;

      case 'OVERDRIVE': // 超頻：極限引擎增壓儀表
        inner =
          '<path d="M16,56 A28,28 0 1,1 64,56" fill="none" stroke="#334155" stroke-width="6" stroke-linecap="round"/>' +
          '<path d="M16,56 A28,28 0 0,1 56,22" fill="none" stroke="#f59e0b" stroke-width="6" stroke-linecap="round"/>' +
          '<path d="M56,22 A28,28 0 0,1 64,56" fill="none" stroke="#ff3d6e" stroke-width="6" stroke-linecap="round"/>' +
          '<circle cx="40" cy="50" r="6" fill="#fff"/>' +
          '<line x1="40" y1="50" x2="60" y2="24" stroke="#ff3d6e" stroke-width="3.5" stroke-linecap="round"/>' +
          '<polygon points="56,18 64,26 62,16" fill="#ff3d6e"/>';
        break;

      case 'FOG': // 霧化：粒子迷霧干擾雲
        inner =
          '<circle cx="28" cy="36" r="14" fill="#475569" fill-opacity="0.5"/>' +
          '<circle cx="48" cy="34" r="18" fill="#64748b" fill-opacity="0.5"/>' +
          '<circle cx="38" cy="48" r="16" fill="#94a3b8" fill-opacity="0.4"/>' +
          '<line x1="12" y1="30" x2="44" y2="30" stroke="#37e8ff" stroke-width="2.5" stroke-linecap="round"/>' +
          '<line x1="36" y1="42" x2="68" y2="42" stroke="#37e8ff" stroke-width="2.5" stroke-linecap="round"/>' +
          '<line x1="20" y1="54" x2="52" y2="54" stroke="#fff" stroke-width="2" stroke-linecap="round"/>';
        break;

      case 'FAKE': // 偽訊號：錯位色差數位雙面具
        inner =
          '<polygon points="36,14 56,24 50,56 36,66 22,56 16,24" fill="none" stroke="#ff3d6e" stroke-width="2.5" opacity="0.8"/>' +
          '<polygon points="44,18 64,28 58,60 44,70 30,60 24,28" fill="#170c22" stroke="#37e8ff" stroke-width="2.5"/>' +
          '<circle cx="34" cy="40" r="3" fill="#37e8ff"/>' +
          '<circle cx="52" cy="40" r="3" fill="#ff3d6e"/>' +
          '<line x1="38" y1="52" x2="48" y2="52" stroke="#fff" stroke-width="2"/>';
        break;

      case 'LOCK': // 鎖軌：高壓磁力軌道拘束鎖
        inner =
          '<path d="M28,34 L28,24 A12,12 0 0,1 52,24 L52,34" fill="none" stroke="#ef4444" stroke-width="4.5" stroke-linecap="round"/>' +
          '<rect x="20" y="34" width="40" height="32" rx="6" fill="#1e1022" stroke="#ef4444" stroke-width="3"/>' +
          '<circle cx="40" cy="48" r="4" fill="#ffd34d"/>' +
          '<line x1="40" y1="52" x2="40" y2="58" stroke="#ffd34d" stroke-width="3" stroke-linecap="round"/>';
        break;

      case 'STEAL': // 竊取律動：能量吸收逆流利爪
        inner =
          '<path d="M22,14 Q26,36 34,48 Q42,60 52,66" fill="none" stroke="#ffd34d" stroke-width="4.2" stroke-linecap="round"/>' +
          '<path d="M38,12 Q40,32 46,46 Q52,58 64,62" fill="none" stroke="#f59e0b" stroke-width="4.2" stroke-linecap="round"/>' +
          '<path d="M54,16 Q52,34 56,46 Q60,56 72,58" fill="none" stroke="#ff3d6e" stroke-width="4.2" stroke-linecap="round"/>' +
          '<circle cx="28" cy="56" r="10" fill="none" stroke="#37e8ff" stroke-width="2" stroke-dasharray="3,3"/>' +
          '<circle cx="28" cy="56" r="4" fill="#fff"/>';
        break;

      default:
        inner = '<circle cx="40" cy="40" r="26" fill="#37e8ff"/>';
    }

    // 海報化底框：網點圓盤＋底部警示條紋＋編號，統一所有能力卡的視覺語言
    var ht = htDef(P.SMOG);
    var frame =
      '<defs>' + ht.def + HAZARD_DEF + '</defs>' +
      '<circle cx="40" cy="38" r="35" fill="url(#' + ht.id + ')" opacity="0.5"/>' +
      '<rect x="6" y="73" width="68" height="4" fill="url(#hzd)"/>';
    return '<svg viewBox="0 0 80 80" width="' + size + '" height="' + size + '" class="art-ability">' + frame + remap(inner) + '</svg>';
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

  BA.art = {
    symbolSvg: symbolSvg,
    fxSvg: fxSvg,
    abilitySvg: abilitySvg,
    cardBackSvg: cardBackSvg,
    PALETTE: P,
    COLOR_MAP: COLOR_MAP,
    RARITY_COLOR: RARITY_COLOR,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = BA.art;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
