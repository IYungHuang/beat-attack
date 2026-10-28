// W15（Q-T3／Q-T4，D14）：曲目星級計算與分佈提示。只看密度 dN＝普通級稀疏後的落牌數 ÷ 曲長（秒）。
// UMD：Node（tools/chart-stars.mjs、tests/stars.test.mjs）與瀏覽器共用；需要先載入 src/config.js 與 src/chart.js（BA.planDeals）。
// meta.difficulty 仍由人手寫；兩者不同時測試會失敗，除非譜面寫了 meta.difficultyOverride（非空字串＝覆寫理由）。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 鐘形分佈目標（★1..★5 佔比）；只當提示，不當測試（Q-T4）。
  BA.starTarget = [0.10, 0.20, 0.35, 0.25, 0.10];

  BA.chartDensity = function (chart, cfg) {
    cfg = cfg || BA.CONFIG;
    var nm = cfg.nova.normal;
    var bars = chart.sections.reduce(function (a, s) { return a + s.bars; }, 0);
    var sec = bars * 4 * 60 / chart.bpm;
    var slots = BA.planDeals(chart, { gapMs: nm.laneGapMs, maxEmptyMs: nm.maxEmptyMs, holdSteps: cfg.linkHoldSteps }).list.length;
    return { bars: bars, sec: sec, slots: slots, dN: slots / sec };
  };

  // 密度帶：bands＝★2..★5 的下限（CONFIG.starBands）。
  BA.starFromDensity = function (dN, cfg) {
    var b = (cfg || BA.CONFIG).starBands, star = 1;
    for (var i = 0; i < b.length; i++) if (dN >= b[i]) star = i + 2;
    return star;
  };

  // 與最近帶界的距離（越小越接近升降一級）。
  BA.starMargin = function (dN, cfg) {
    var b = (cfg || BA.CONFIG).starBands, m = Infinity;
    for (var i = 0; i < b.length; i++) m = Math.min(m, Math.abs(dN - b[i]));
    return m;
  };

  BA.chartStars = function (chart, cfg) {
    var d = BA.chartDensity(chart, cfg), meta = chart.meta || {};
    var star = BA.starFromDensity(d.dN, cfg);
    var override = typeof meta.difficultyOverride === 'string' && meta.difficultyOverride.trim() ? meta.difficultyOverride : null;
    return { id: chart.id, dN: d.dN, sec: d.sec, slots: d.slots, star: star, margin: BA.starMargin(d.dN, cfg),
      hand: meta.difficulty, override: override, ok: meta.difficulty === star || !!override };
  };

  // 各星級首數 → 下一首建議星級：加入後最接近 BA.starTarget 的那一級（同分取離 ★3 近、再取低星）。
  BA.nextStarHint = function (counts, target) {
    target = target || BA.starTarget;
    var n = counts.reduce(function (a, b) { return a + b; }, 0) + 1, best = null;
    for (var s = 0; s < target.length; s++) {
      var deficit = target[s] * n - counts[s];
      var cand = { star: s + 1, deficit: deficit };
      if (!best || deficit > best.deficit + 1e-9 ||
        (Math.abs(deficit - best.deficit) <= 1e-9 && Math.abs(s + 1 - 3) < Math.abs(best.star - 3))) best = cand;
    }
    return best;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
