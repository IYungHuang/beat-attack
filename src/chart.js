// Beat Attack v0.4 — 譜面格式：BA.validateChart / BA.chartToJs / BA.charts。
// chart = { id, bpm, sections }；section 欄位同 v0.3 段落物件。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  BA.charts = BA.charts || {};

  // ---- meta／music（歌曲選擇用；兩者皆可缺省）----
  var HEX_RE = /^#[0-9a-fA-F]{6}$/;
  var MOTIFS = ['pulse', 'night', 'bolt'];
  var KITS = ['straight', 'syncopated', 'fourfloor'];
  function isInt(v, min, max) { return Number.isInteger(v) && v >= min && v <= max; }
  function isPitch(v) { return isInt(v, 0, 127); }
  function maxDifficulty() {
    if (!BA.CONFIG && typeof require === 'function') { try { require('./config.js'); } catch (err) { /* 瀏覽器已先載入 config.js */ } }
    return BA.CONFIG ? BA.CONFIG.song.maxDifficulty : 5;
  }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

  function checkMeta(meta, e, p) {
    if (!isObj(meta)) { e.push(p + 'meta 必須是物件'); return; }
    if (typeof meta.title !== 'string' || !meta.title.trim()) e.push(p + 'meta.title 必須是非空字串');
    var max = maxDifficulty();
    if (!isInt(meta.difficulty, 1, max)) e.push(p + 'meta.difficulty 必須是 1–' + max + ' 的整數（目前 ' + meta.difficulty + '）');
    var th = meta.theme;
    if (!isObj(th)) { e.push(p + 'meta.theme 必須是物件'); }
    else {
      if (typeof th.primary !== 'string' || !HEX_RE.test(th.primary)) e.push(p + 'meta.theme.primary 必須是 #rrggbb（目前 ' + th.primary + '）');
      if (typeof th.secondary !== 'string' || !HEX_RE.test(th.secondary)) e.push(p + 'meta.theme.secondary 必須是 #rrggbb（目前 ' + th.secondary + '）');
      if (MOTIFS.indexOf(th.motif) < 0) e.push(p + 'meta.theme.motif 必須是 pulse／night／bolt（目前 ' + th.motif + '）');
    }
    if (meta.cover !== undefined && typeof meta.cover !== 'string') e.push(p + 'meta.cover 必須是字串');
    if (meta.goal !== undefined) {
      if (!isObj(meta.goal)) { e.push(p + 'meta.goal 必須是物件'); }
      else {
        if (!isInt(meta.goal.score, 1, Infinity)) e.push(p + 'meta.goal.score 必須是 >0 的整數');
        if (!isInt(meta.goal.harmonies, 0, Infinity)) e.push(p + 'meta.goal.harmonies 必須是 ≥0 的整數');
      }
    }
    if (meta.preview !== undefined) {
      if (!isObj(meta.preview)) { e.push(p + 'meta.preview 必須是物件'); }
      else {
        if (!isInt(meta.preview.startBar, 0, Infinity)) e.push(p + 'meta.preview.startBar 必須是 ≥0 的整數');
        if (!isInt(meta.preview.bars, 1, Infinity)) e.push(p + 'meta.preview.bars 必須是 ≥1 的整數');
      }
    }
  }

  function checkMusic(music, e, p) {
    if (!isObj(music)) { e.push(p + 'music 必須是物件'); return; }
    if (!Array.isArray(music.chords) || music.chords.length !== 4) e.push(p + 'music.chords 必須正好 4 組');
    else music.chords.forEach(function (c, i) {
      if (!Array.isArray(c) || c.length < 3 || !c.every(isPitch)) e.push(p + 'music.chords[' + i + '] 必須是 ≥3 個 0–127 整數');
    });
    if (!Array.isArray(music.roots) || music.roots.length !== 4 || !music.roots.every(isPitch)) e.push(p + 'music.roots 必須是 4 個 0–127 整數');
    if (!Array.isArray(music.scale) || music.scale.length < 5 || !music.scale.every(isPitch)) e.push(p + 'music.scale 必須是 ≥5 個 0–127 整數');
    if (KITS.indexOf(music.kit) < 0) e.push(p + 'music.kit 必須是 straight／syncopated／fourfloor（目前 ' + music.kit + '）');
    if (music.motif !== undefined) {
      var n = Array.isArray(music.scale) ? music.scale.length : 0;
      if (!Array.isArray(music.motif) || music.motif.length === 0 || !music.motif.every(function (d) { return isInt(d, 0, n - 1); })) e.push(p + 'music.motif 必須是非空整數陣列，每個值在 0–' + (n - 1) + ' 之間（音階度數）');
    }
  }

  BA.validateChart = function (chart) {
    var e = [];
    if (!chart || typeof chart !== 'object') return ['chart 必須是物件'];
    var id = chart.id;
    if (typeof id !== 'string' || !id) e.push('id 必須是非空字串');
    var p = '譜面 ' + id + '：';
    if (typeof chart.bpm !== 'number' || !(chart.bpm >= 60 && chart.bpm <= 200)) e.push(p + 'bpm 必須在 60–200（目前 ' + chart.bpm + '）');
    if (chart.meta !== undefined) checkMeta(chart.meta, e, p);
    if (chart.music !== undefined) checkMusic(chart.music, e, p);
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

  // 總秒數：sum(bars) × 4 拍 × 60 ÷ bpm。
  BA.chartDuration = function (chart) {
    var bars = (chart.sections || []).reduce(function (n, s) { return n + s.bars; }, 0);
    return bars * 4 * 60 / chart.bpm;
  };
  // 每小節平均落牌數：各段 deal 的小節型依小節循環展開後的落牌總數 ÷ 總小節數。
  BA.chartDensity = function (chart) {
    var bars = 0, deals = 0;
    (chart.sections || []).forEach(function (s) {
      bars += s.bars;
      var deal = s.deal || {};
      Object.keys(deal).forEach(function (tr) {
        var pats = deal[tr];
        if (!Array.isArray(pats) || pats.length === 0) return;
        for (var b = 0; b < s.bars; b++) deals += (pats[b % pats.length] || []).length;
      });
    });
    return bars ? deals / bars : 0;
  };
  // m:ss，四捨五入到整秒。
  BA.formatDuration = function (sec) {
    var t = Math.round(sec), m = Math.floor(t / 60), r = t % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  };

  BA.chartToJs = function (chart) {
    return 'BA.charts[' + JSON.stringify(chart.id) + '] = ' + JSON.stringify(chart, null, 2) + ';\n';
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
