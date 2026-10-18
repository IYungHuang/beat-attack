// Beat Attack — 每首歌的音樂參數：BA.DEFAULT_MUSIC / BA.musicOf / BA.KITS。
// DEFAULT_MUSIC 即 v0.4 現行值（Am F C G）；譜面的 chart.music 缺省或缺欄位時以此補齊。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  function copy(a) { return a.map(function (x) { return Array.isArray(x) ? x.slice() : x; }); }

  BA.DEFAULT_MUSIC = {
    chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]],
    roots: [33, 29, 36, 31],
    scale: [69, 72, 74, 76, 79, 81, 84],
    kit: 'straight'
  };
  BA.KITS = ['straight', 'syncopated', 'fourfloor'];

  // 回傳全新物件（改它不影響預設／譜面）；motif 缺省為 null。
  BA.musicOf = function (chart) {
    var m = (chart && chart.music) || {}, d = BA.DEFAULT_MUSIC;
    return {
      chords: copy(m.chords || d.chords),
      roots: (m.roots || d.roots).slice(),
      scale: (m.scale || d.scale).slice(),
      kit: m.kit || d.kit,
      motif: Array.isArray(m.motif) && m.motif.length ? m.motif.slice() : null
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
