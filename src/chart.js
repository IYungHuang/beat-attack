// Beat Attack v0.4 — 譜面格式：BA.validateChart / BA.chartToJs / BA.charts。
// chart = { id, bpm, sections }；section 欄位同 v0.3 段落物件。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  BA.charts = BA.charts || {};

  BA.validateChart = function (chart) {
    var e = [];
    if (!chart || typeof chart !== 'object') return ['chart 必須是物件'];
    var id = chart.id;
    if (typeof id !== 'string' || !id) e.push('id 必須是非空字串');
    var p = '譜面 ' + id + '：';
    if (typeof chart.bpm !== 'number' || !(chart.bpm >= 60 && chart.bpm <= 200)) e.push(p + 'bpm 必須在 60–200（目前 ' + chart.bpm + '）');
    if (chart.audio !== undefined) { // SPIKE: optional backing track { id, offset(sec, file time of chart step 0) }
      var a = chart.audio;
      if (!a || typeof a !== 'object' || typeof a.id !== 'string' || !a.id || typeof a.offset !== 'number' || !isFinite(a.offset)) e.push(p + 'audio 必須是 { id: 非空字串, offset: 有限數字 }');
    }
    if (!Array.isArray(chart.sections) || chart.sections.length === 0) { e.push(p + 'sections 不可為空'); return e; }
    chart.sections.forEach(function (s, i) {
      var q = p + '段落 ' + i + '（' + (s && s.key) + '）：';
      if (!s || typeof s !== 'object') { e.push(q + '必須是物件'); return; }
      if (!Number.isInteger(s.bars) || s.bars < 1) e.push(q + 'bars 必須是 ≥1 的整數');
      if (typeof s.tracks !== 'string' || !/^[ASDF]+$/.test(s.tracks)) e.push(q + 'tracks 只能含 A S D F');
      var deal = s.deal || {};
      Object.keys(deal).forEach(function (tr) {
        if (!Array.isArray(deal[tr])) { e.push(q + 'deal.' + tr + ' 必須是陣列'); return; }
        deal[tr].forEach(function (bar, bi) {
          if (!Array.isArray(bar)) { e.push(q + 'deal.' + tr + '[' + bi + '] 必須是步數陣列'); return; }
          bar.forEach(function (st) {
            if (!Number.isInteger(st) || st < 0 || st > 15) e.push(q + 'deal.' + tr + '[' + bi + '] 步數 ' + st + ' 必須是 0–15 的整數');
          });
        });
      });
      if (s.link === true) {
        if (!(s.bars >= 2)) e.push(q + 'link:true 需要 bars ≥ 2');
        if (s.drums === 'none') e.push(q + 'link:true 不可搭配 drums:\'none\'');
      }
    });
    return e;
  };

  BA.chartToJs = function (chart) {
    return 'BA.charts[' + JSON.stringify(chart.id) + '] = ' + JSON.stringify(chart, null, 2) + ';\n';
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
