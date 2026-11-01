// Beat Attack — 「霓虹」介面主題的向量卡面與圖標：BA.artNeon（原 v0.4 風格；由 BA.art 依主題轉派）
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  var COLOR_MAP = {
    RED: '#ff3d6e',
    CYAN: '#37e8ff',
    GOLD: '#ffd34d',
    WHITE: '#ffffff',
    DIM: '#8a8db5',
    DARK: '#0d0a1c',
  };

  var RARITY_COLOR = {
    C: '#37e8ff',
    R: '#c084fc',
    L: '#ffd34d',
  };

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
   * 繪製 5 種核心牌面圖騰向量 SVG（★ ◆ ● ▲ ✚）
   */
  function symbolSvg(sym, color, opts) {
    opts = opts || {};
    var size = opts.size || 32;
    var col = resolveColor(color);
    var inner = '';

    switch (sym) {
      case '★':
        inner =
          '<polygon points="24,2 29,15 42,12 34,23 44,32 30,34 32,46 24,37 16,46 18,34 4,32 14,23 6,12 19,15" fill="' + col + '" fill-opacity="0.25" stroke="' + col + '" stroke-width="2" stroke-linejoin="round"/>' +
          '<polygon points="24,8 27,18 36,17 30,24 37,30 28,31 29,40 24,34 19,40 20,31 11,30 18,24 12,17 21,18" fill="' + col + '"/>' +
          '<circle cx="24" cy="24" r="3" fill="#fff"/>';
        break;
      case '◆':
        inner =
          '<polygon points="24,4 42,24 24,44 6,24" fill="' + col + '" fill-opacity="0.22" stroke="' + col + '" stroke-width="2.2" stroke-linejoin="round"/>' +
          '<polygon points="24,10 36,24 24,38 12,24" fill="' + col + '" fill-opacity="0.85"/>' +
          '<line x1="24" y1="4" x2="24" y2="44" stroke="#fff" stroke-width="1.2" opacity="0.75"/>' +
          '<line x1="6" y1="24" x2="42" y2="24" stroke="#fff" stroke-width="1.2" opacity="0.75"/>' +
          '<circle cx="24" cy="24" r="2.5" fill="#fff"/>';
        break;
      case '●':
        inner =
          '<circle cx="24" cy="24" r="19" fill="' + col + '" fill-opacity="0.18" stroke="' + col + '" stroke-width="2.2"/>' +
          '<circle cx="24" cy="24" r="12" fill="' + col + '" fill-opacity="0.8"/>' +
          '<circle cx="24" cy="24" r="5" fill="#fff"/>' +
          '<line x1="24" y1="2" x2="24" y2="7" stroke="' + col + '" stroke-width="2.5" stroke-linecap="round"/>' +
          '<line x1="24" y1="41" x2="24" y2="46" stroke="' + col + '" stroke-width="2.5" stroke-linecap="round"/>' +
          '<line x1="2" y1="24" x2="7" y2="24" stroke="' + col + '" stroke-width="2.5" stroke-linecap="round"/>' +
          '<line x1="41" y1="24" x2="46" y2="24" stroke="' + col + '" stroke-width="2.5" stroke-linecap="round"/>';
        break;
      case '▲':
        inner =
          '<polygon points="24,5 44,41 4,41" fill="' + col + '" fill-opacity="0.22" stroke="' + col + '" stroke-width="2.2" stroke-linejoin="round"/>' +
          '<polygon points="24,14 38,38 10,38" fill="' + col + '" fill-opacity="0.85"/>' +
          '<polygon points="24,22 30,34 18,34" fill="#fff"/>';
        break;
      case '✚':
        inner =
          '<path d="M20,4 L28,4 L28,20 L44,20 L44,28 L28,28 L28,44 L20,44 L20,28 L4,28 L4,20 L20,20 Z" fill="' + col + '" fill-opacity="0.88" stroke="' + col + '" stroke-width="1.8" stroke-linejoin="bevel"/>' +
          '<rect x="21" y="21" width="6" height="6" fill="#fff"/>';
        break;
      default:
        inner = '<text x="24" y="32" font-size="28" font-family="sans-serif" font-weight="bold" fill="' + col + '" text-anchor="middle">' + escapeXml(sym) + '</text>';
    }

    return '<svg viewBox="0 0 48 48" width="' + size + '" height="' + size + '" class="art-sym">' + inner + '</svg>';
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

    return '<svg viewBox="0 0 32 32" width="' + size + '" height="' + size + '" class="art-fx">' + inner + '</svg>';
  }

  /**
   * 鬼牌／JOKER：霓虹版三尖小丑帽＋鈴鐺＋面具臉＋鋸齒領。
   */
  function jokerSvg(opts) {
    opts = opts || {};
    var size = opts.size || 80;
    var I = '#0d0a1c', W = '#ffffff', R = '#ff3d6e', T = '#37e8ff', G = '#ffd34d', V = '#c084fc';
    var sw = 'stroke="' + I + '" stroke-width="2.4" stroke-linejoin="round"';
    var inner =
      '<circle cx="40" cy="41" r="36" fill="' + V + '" opacity="0.12"/>' +
      '<path d="M29 25 L7 12 L19 37 Z" fill="' + R + '" ' + sw + '/>' +
      '<path d="M51 25 L73 12 L61 37 Z" fill="' + T + '" ' + sw + '/>' +
      '<path d="M40 4 L56 28 L24 28 Z" fill="' + G + '" ' + sw + '/>' +
      '<path d="M19 28 Q40 18 61 28 L59 39 Q40 30 21 39 Z" fill="' + W + '" ' + sw + '/>' +
      '<circle cx="40" cy="5" r="3.4" fill="' + G + '" stroke="' + I + '" stroke-width="1.6"/>' +
      '<circle cx="7" cy="12" r="3.2" fill="' + W + '" stroke="' + I + '" stroke-width="1.6"/>' +
      '<circle cx="73" cy="12" r="3.2" fill="' + W + '" stroke="' + I + '" stroke-width="1.6"/>' +
      '<path d="M19 64 L26 76 L33 67 L40 78 L47 67 L54 76 L61 64 Z" fill="' + V + '" ' + sw + '/>' +
      '<ellipse cx="40" cy="49" rx="20" ry="19" fill="' + W + '" ' + sw + '/>' +
      '<path d="M40 31 L44 36 L40 41 L36 36 Z" fill="' + R + '" stroke="' + I + '" stroke-width="1.4"/>' +
      '<path d="M27 43 L35 38 L41 46 L33 51 Z" fill="' + I + '"/>' +
      '<path d="M53 43 L45 38 L39 46 L47 51 Z" fill="' + I + '"/>' +
      '<circle cx="33" cy="44" r="1.5" fill="' + T + '"/>' +
      '<circle cx="47" cy="44" r="1.5" fill="' + T + '"/>' +
      '<path d="M40 45 L34 55 L46 55 Z" fill="' + R + '" stroke="' + I + '" stroke-width="2"/>' +
      '<path d="M28 58 Q40 70 52 58" fill="none" stroke="' + I + '" stroke-width="2.6" stroke-linecap="round"/>' +
      '<path d="M32 61 L34 65 M36 63 L37 68 M43 63 L42 68 M48 61 L46 65" stroke="' + I + '" stroke-width="1.5" stroke-linecap="round"/>' +
      '<circle cx="27" cy="55" r="3.8" fill="' + R + '" opacity="0.5"/>' +
      '<circle cx="53" cy="55" r="3.8" fill="' + R + '" opacity="0.5"/>';
    return '<svg viewBox="0 0 80 80" width="' + size + '" height="' + size + '" class="art-joker" aria-hidden="true">' + inner + '</svg>';
  }

  /**
   * 繪製各能力卡專屬插畫向量圖（Ability Tile Illustration）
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

      case 'HARMONYCALC': // 和聲計算機：Σ 顯示板
        inner =
          '<rect x="12" y="14" width="56" height="52" rx="7" fill="#0d0a1c" stroke="#37e8ff" stroke-width="2.5"/>' +
          '<text x="40" y="56" text-anchor="middle" font-family="monospace" font-size="36" font-weight="700" fill="#ffd34d">Σ</text>' +
          '<line x1="20" y1="20" x2="60" y2="20" stroke="#a855f7" stroke-width="2" stroke-linecap="round"/>' +
          '<line x1="20" y1="60" x2="60" y2="60" stroke="#a855f7" stroke-width="2" stroke-linecap="round"/>';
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

      case 'CLEANSE': // 淨化：放射光環吹散殘留碎片
        inner =
          '<circle cx="40" cy="40" r="22" fill="none" stroke="#37e8ff" stroke-width="1.5" stroke-dasharray="3,4"/>' +
          '<circle cx="40" cy="40" r="13" fill="#0d0a1c" stroke="#37e8ff" stroke-width="3"/>' +
          '<circle cx="40" cy="40" r="5" fill="#fff"/>' +
          '<line x1="40" y1="14" x2="40" y2="6" stroke="#37e8ff" stroke-width="2.5" stroke-linecap="round"/>' +
          '<line x1="66" y1="40" x2="74" y2="40" stroke="#37e8ff" stroke-width="2.5" stroke-linecap="round"/>' +
          '<line x1="40" y1="66" x2="40" y2="74" stroke="#37e8ff" stroke-width="2.5" stroke-linecap="round"/>' +
          '<line x1="14" y1="40" x2="6" y2="40" stroke="#37e8ff" stroke-width="2.5" stroke-linecap="round"/>' +
          '<rect x="60" y="12" width="7" height="7" fill="none" stroke="#c084fc" stroke-width="1.8" transform="rotate(20 63.5 15.5)"/>' +
          '<rect x="12" y="60" width="6" height="6" fill="none" stroke="#c084fc" stroke-width="1.8" transform="rotate(-25 15 63)"/>' +
          '<rect x="63" y="61" width="5" height="5" fill="#ff3d6e" opacity="0.75"/>' +
          '<rect x="13" y="14" width="5" height="5" fill="#ff3d6e" opacity="0.75"/>';
        break;

      case 'DECOY': // 誘餌：虛線假卡＋被打中的裂痕
        inner =
          '<rect x="20" y="12" width="40" height="56" rx="6" fill="#13102b" stroke="#c084fc" stroke-width="2.6" stroke-dasharray="6,3"/>' +
          '<rect x="27" y="19" width="26" height="42" rx="3" fill="none" stroke="#c084fc" stroke-width="1.2" opacity="0.6"/>' +
          '<path d="M30,24 L44,38 L36,50 M44,38 L52,30 M44,38 L48,56" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<circle cx="44" cy="38" r="9" fill="none" stroke="#ff3d6e" stroke-width="1.5" opacity="0.7"/>' +
          '<circle cx="44" cy="38" r="4.5" fill="#ff3d6e"/>';
        break;

      case 'REVERSE': // 反轉：上下兩支相反方向的箭頭
        inner =
          '<line x1="40" y1="8" x2="40" y2="72" stroke="#fff" stroke-width="1.2" stroke-dasharray="3,3" opacity="0.5"/>' +
          '<line x1="12" y1="28" x2="56" y2="28" stroke="#37e8ff" stroke-width="4" stroke-linecap="round"/>' +
          '<polygon points="54,18 70,28 54,38" fill="#37e8ff"/>' +
          '<line x1="68" y1="52" x2="24" y2="52" stroke="#ff3d6e" stroke-width="4" stroke-linecap="round"/>' +
          '<polygon points="26,42 10,52 26,62" fill="#ff3d6e"/>';
        break;

      case 'SKIM': // 竊分：分數籌碼被吸管抽走
        inner =
          '<circle cx="28" cy="52" r="15" fill="#1e1607" stroke="#ffd34d" stroke-width="3"/>' +
          '<circle cx="28" cy="52" r="8" fill="none" stroke="#ffd34d" stroke-width="1.5" stroke-dasharray="3,2"/>' +
          '<line x1="38" y1="42" x2="66" y2="14" stroke="#fff" stroke-width="5" stroke-linecap="round"/>' +
          '<line x1="38" y1="42" x2="66" y2="14" stroke="#0d0a1c" stroke-width="2" stroke-linecap="round"/>' +
          '<line x1="66" y1="14" x2="72" y2="8" stroke="#ff3d6e" stroke-width="3" stroke-linecap="round"/>' +
          '<circle cx="56" cy="34" r="2.6" fill="#ffd34d"/>' +
          '<circle cx="63" cy="27" r="2" fill="#ffd34d" opacity="0.7"/>';
        break;

      case 'EMBER': // 餘燼：將熄的火苗＋減半標記
        inner =
          '<path d="M40,10 Q52,26 46,36 Q58,32 60,24 Q70,42 58,58 Q52,66 40,66 Q22,66 18,50 Q16,38 26,30 Q30,42 34,44 Q30,28 40,10 Z" fill="#2a0d14" stroke="#ff3d6e" stroke-width="2.6" stroke-linejoin="round"/>' +
          '<path d="M40,36 Q46,45 42,52 Q48,50 50,45 Q55,56 46,61 Q40,64 34,59 Q29,52 34,45 Q36,50 38,50 Q36,43 40,36 Z" fill="#f59e0b" opacity="0.9"/>' +
          '<line x1="14" y1="72" x2="66" y2="72" stroke="#ff3d6e" stroke-width="2" stroke-linecap="round" opacity="0.6"/>' +
          '<text x="64" y="24" text-anchor="middle" font-family="monospace" font-size="20" font-weight="700" fill="#37e8ff">½</text>';
        break;

      case 'CHARGE': // 充能：電池＋閃電
        inner =
          '<rect x="12" y="22" width="48" height="36" rx="5" fill="#0d0a1c" stroke="#4dffb0" stroke-width="3"/>' +
          '<rect x="60" y="32" width="7" height="16" rx="2" fill="#4dffb0"/>' +
          '<rect x="17" y="27" width="9" height="26" rx="1.5" fill="#4dffb0" opacity="0.6"/>' +
          '<polygon points="44,24 32,42 41,42 36,58 52,36 43,36" fill="#ffd34d" stroke="#0d0a1c" stroke-width="1.5" stroke-linejoin="round"/>';
        break;

      case 'WARD': // 預警：護盾＋雷達掃描弧
        inner =
          '<path d="M40,10 L64,19 V40 Q64,58 40,70 Q16,58 16,40 V19 Z" fill="#0a1e2b" stroke="#37e8ff" stroke-width="3" stroke-linejoin="round"/>' +
          '<path d="M24,44 A16,16 0 0,1 56,44" fill="none" stroke="#ffd34d" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="3,3"/>' +
          '<path d="M31,44 A9,9 0 0,1 49,44" fill="none" stroke="#ffd34d" stroke-width="2" stroke-linecap="round"/>' +
          '<line x1="40" y1="44" x2="51" y2="33" stroke="#37e8ff" stroke-width="2" stroke-linecap="round"/>' +
          '<circle cx="40" cy="44" r="3.5" fill="#fff"/>';
        break;

      case 'NOISE': // 雜訊：被靜電撕裂、錯位的牌面圖騰
        inner =
          '<rect x="16" y="10" width="48" height="60" rx="6" fill="#13102b" stroke="#c084fc" stroke-width="2.6"/>' +
          '<rect x="22" y="20" width="30" height="5" fill="#37e8ff"/>' +
          '<rect x="28" y="31" width="30" height="5" fill="#ff3d6e"/>' +
          '<rect x="22" y="42" width="24" height="5" fill="#37e8ff" opacity="0.7"/>' +
          '<rect x="30" y="53" width="26" height="5" fill="#ff3d6e" opacity="0.7"/>' +
          '<path d="M36,12 L30,32 L44,40 L34,68" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>';
        break;

      case 'GAMBLE': // 賭注：兩顆傾斜的骰子
        inner =
          '<g transform="rotate(-12 29 37)">' +
          '<rect x="12" y="20" width="34" height="34" rx="6" fill="#0d0a1c" stroke="#37e8ff" stroke-width="2.8"/>' +
          '<circle cx="21" cy="29" r="3" fill="#37e8ff"/><circle cx="29" cy="37" r="3" fill="#37e8ff"/><circle cx="37" cy="45" r="3" fill="#37e8ff"/>' +
          '</g>' +
          '<g transform="rotate(10 51 49)">' +
          '<rect x="36" y="34" width="30" height="30" rx="6" fill="#0d0a1c" stroke="#ffd34d" stroke-width="2.8"/>' +
          '<circle cx="44" cy="42" r="2.8" fill="#ffd34d"/><circle cx="58" cy="42" r="2.8" fill="#ffd34d"/><circle cx="51" cy="49" r="2.8" fill="#ffd34d"/>' +
          '<circle cx="44" cy="56" r="2.8" fill="#ffd34d"/><circle cx="58" cy="56" r="2.8" fill="#ffd34d"/>' +
          '</g>';
        break;

      case 'FINALE': // 終曲：上升的共鳴弧線＋終點爆光
        inner =
          '<path d="M10,64 Q26,54 34,42 Q42,28 50,25" fill="none" stroke="#c084fc" stroke-width="3.5" stroke-linecap="round"/>' +
          '<path d="M10,64 Q26,54 34,42 Q42,28 50,25" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/>' +
          '<circle cx="56" cy="22" r="9" fill="#0d0a1c" stroke="#ffd34d" stroke-width="2.6"/>' +
          '<circle cx="56" cy="22" r="4" fill="#fff"/>' +
          '<line x1="69" y1="22" x2="75" y2="22" stroke="#ffd34d" stroke-width="2" stroke-linecap="round"/>' +
          '<line x1="65" y1="13" x2="69" y2="9" stroke="#ffd34d" stroke-width="2" stroke-linecap="round"/>' +
          '<line x1="56" y1="9" x2="56" y2="4" stroke="#ffd34d" stroke-width="2" stroke-linecap="round"/>' +
          '<line x1="47" y1="13" x2="43" y2="9" stroke="#ffd34d" stroke-width="2" stroke-linecap="round"/>' +
          '<line x1="65" y1="31" x2="69" y2="35" stroke="#ffd34d" stroke-width="2" stroke-linecap="round"/>' +
          '<line x1="56" y1="35" x2="56" y2="40" stroke="#ffd34d" stroke-width="2" stroke-linecap="round"/>' +
          '<line x1="10" y1="72" x2="70" y2="72" stroke="#c084fc" stroke-width="1.5" stroke-linecap="round" opacity="0.5"/>';
        break;

      default:
        inner = '<circle cx="40" cy="40" r="26" fill="#37e8ff"/>';
    }

    return '<svg viewBox="0 0 80 80" width="' + size + '" height="' + size + '" class="art-ability">' + inner + '</svg>';
  }

  /**
   * 繪製高質感 Cyber 科技幾何牌背 SVG
   */
  function cardBackSvg(opts) {
    opts = opts || {};
    var w = opts.width || 120;
    var h = opts.height || 170;
    return (
      '<svg viewBox="0 0 120 170" width="' + w + '" height="' + h + '" class="art-back">' +
      '  <defs>' +
      '    <linearGradient id="cb-grad" x1="0" y1="0" x2="1" y2="1">' +
      '      <stop offset="0%" stop-color="#241b4d"/>' +
      '      <stop offset="100%" stop-color="#0a0818"/>' +
      '    </linearGradient>' +
      '    <pattern id="cb-grid" width="10" height="10" patternUnits="userSpaceOnUse">' +
      '      <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#37e8ff" stroke-width="0.5" stroke-opacity="0.15"/>' +
      '    </pattern>' +
      '  </defs>' +
      '  <rect x="2" y="2" width="116" height="166" rx="10" fill="url(#cb-grad)" stroke="#37e8ff" stroke-width="1.8"/>' +
      '  <rect x="6" y="6" width="108" height="158" rx="8" fill="url(#cb-grid)"/>' +
      '  <rect x="12" y="12" width="96" height="146" rx="6" fill="none" stroke="#818cf8" stroke-width="1" stroke-dasharray="8,4" opacity="0.6"/>' +
      '  <polygon points="60,55 85,85 60,115 35,85" fill="#130e2e" stroke="#ffd34d" stroke-width="2"/>' +
      '  <polygon points="60,65 77,85 60,105 43,85" fill="#ffd34d" fill-opacity="0.25"/>' +
      '  <circle cx="60" cy="85" r="8" fill="#37e8ff"/>' +
      '  <circle cx="60" cy="85" r="3" fill="#fff"/>' +
      '  <path d="M60,25 L68,37 L52,37 Z" fill="#37e8ff" opacity="0.7"/>' +
      '  <path d="M60,145 L68,133 L52,133 Z" fill="#37e8ff" opacity="0.7"/>' +
      '</svg>'
    );
  }

  BA.artNeon = {
    symbolSvg: symbolSvg,
    fxSvg: fxSvg,
    abilitySvg: abilitySvg,
    cardBackSvg: cardBackSvg,
    jokerSvg: jokerSvg,
    COLOR_MAP: COLOR_MAP,
    RARITY_COLOR: RARITY_COLOR,
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
