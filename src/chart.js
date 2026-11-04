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
  // 法則鍵：以 src/deal.js 的 BA.LAWS 為準（未載入時用固定清單）。null＝只有「雙生即拍」。
  function KNOWN_LAWS() { return BA.LAWS ? Object.keys(BA.LAWS) : ['SEVEN', 'STAR', 'PAIR10', 'THREE']; }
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
    if (meta.difficultyOverride !== undefined && (typeof meta.difficultyOverride !== 'string' || !meta.difficultyOverride.trim())) e.push(p + 'meta.difficultyOverride 必須是非空字串（覆寫星級的理由，W15 Q-T3）');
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

  // W7 漸進疊層：每條疊層在 0～5 層的 [分貝, 低通截止赫茲]，讓聲音一階一階打開而不是全有全無。數字【推測，待試聽】。
  // 放在這裡而不是 CONFIG：只影響聲音，不該動到規則版本戳 cfgHash。
  BA.STEM_CURVES = {
    // 內建曲線只調音量：製作人試聽後覺得低通的悶聲很怪（2026-11-04）。赫茲寫 20000＝不濾波
    // 製作人再試聽（2026-11-04）：低層人聲太大聲、其他音軌悶。悶來自伴奏被壓低（中高頻都在伴奏與人聲裡），所以伴奏拉高、人聲壓低
    backing: [[-3, 20000], [-1, 20000], [0, 20000], [0, 20000], [0, 20000], [0, 20000]],
    vocal: [[-26, 20000], [-20, 20000], [-14, 20000], [-8, 20000], [-3, 20000], [0, 20000]],
  };
  BA.stemCurve = function (c) {
    if (Array.isArray(c)) return c;
    return typeof c === 'string' && BA.STEM_CURVES[c] ? BA.STEM_CURVES[c] : null;
  };
  function stemCurveOk(c) {
    if (typeof c === 'string') return !!BA.STEM_CURVES[c];
    return Array.isArray(c) && c.length === 6 && c.every(function (r) {
      return Array.isArray(r) && r.length === 2 && (r[0] === null || typeof r[0] === 'number') && typeof r[1] === 'number' && r[1] > 0;
    });
  }

  BA.validateChart = function (chart) {
    var e = [];
    if (!chart || typeof chart !== 'object') return ['chart 必須是物件'];
    var id = chart.id;
    if (typeof id !== 'string' || !id) e.push('id 必須是非空字串');
    var p = '譜面 ' + id + '：';
    if (typeof chart.bpm !== 'number' || !(chart.bpm >= 60 && chart.bpm <= 200)) e.push(p + 'bpm 必須在 60–200（目前 ' + chart.bpm + '）');
    if (chart.stems !== undefined) { // W7 分軌疊層（選填）；一定要留完整混音：file://、手機、分軌載入失敗都退回混音
      var st = chart.stems, urlsOk = function (a) { return Array.isArray(a) && a.every(function (u) { return typeof u === 'string' && !!u; }); };
      if (!st || typeof st !== 'object') e.push(p + 'stems 必須是物件');
      else {
        if (!urlsOk(st.base) || !st.base.length) e.push(p + 'stems.base 必須是至少一個音檔路徑');
        if (!urlsOk(st.layers)) e.push(p + 'stems.layers 必須是音檔路徑陣列');
        else if (st.layers.length > 5) e.push(p + 'stems.layers 最多 5 條（對應五個疊層）');
        if (st.curves !== undefined && (!Array.isArray(st.curves) || !Array.isArray(st.layers) || st.curves.length !== st.layers.length || !st.curves.every(stemCurveOk))) e.push(p + 'stems.curves 要和 layers 一樣長，每條是內建名稱或六列 [分貝, 赫茲]');
      }
      if (!chart.audio && !(chart.meta && chart.meta.audio)) e.push(p + '有 stems 也要有完整混音 audio（退路）');
    }
    if (chart.feel !== undefined && chart.feel !== 1 && chart.feel !== 2) e.push(p + 'feel 必須是 1 或 2（2＝半速曲，畫面每兩拍脈動一次；目前 ' + chart.feel + '）');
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
      if (s.law != null && KNOWN_LAWS().indexOf(s.law) < 0) e.push(q + 'law 必須是 null（雙生即拍）或 ' + KNOWN_LAWS().join('／') + '（目前 ' + s.law + '）');
      if (s.link === true) {
        if (!(s.bars >= 2)) e.push(q + 'link:true 需要 bars ≥ 2');
        if (s.drums === 'none') e.push(q + 'link:true 不可搭配 drums:\'none\'');
      }
    });
    return e;
  };

  // v0.7.1 落牌計畫（同軌最短間隔＋空窗保證），雙方鏡像牌堆共用同一份計畫。
  // opts：gapMs＝同軌兩張牌最短間隔；maxEmptyMs＝原本有落牌的段落內，全部軌道都沒有新牌的最長時間；
  //       holdSteps＝共鳴停牌步數（link 段的奇數小節開頭，靜態可預知），被停牌吃掉的落點不佔用該軌間隔。
  // 演算法：1) 依時間順序貪婪保留「距該軌上一張『保留』的牌 ≥ gap」的落點（停牌中的落點跳過、不計時）；
  //         2) 對超過 maxEmpty 的空窗，從被跳過的落點中挑最靠近空窗中點、且對該軌間隔影響最小的一張補回，重複到沒有空窗或無牌可補。
  // 回傳 { keep: Set("A:123")（全曲步數）, list, nextAfter(step, skip), steps, stepSec, gapSteps, maxEmptySteps }。樂譜本身不改。
  BA.planDeals = function (chart, opts) {
    opts = opts || {};
    var STEP = 60 / chart.bpm / 4;
    var G = opts.gapMs > 0 ? Math.ceil(opts.gapMs / 1000 / STEP - 1e-9) : 0;
    var E = opts.maxEmptyMs > 0 ? Math.floor(opts.maxEmptyMs / 1000 / STEP + 1e-9) : 0;
    var H = opts.holdSteps || 0;
    var secs = [], start = 0, cands = [];
    (chart.sections || []).forEach(function (s) {
      var a = start, b = start + s.bars * 16, deal = s.deal || {}, has = false;
      for (var bi = 0; bi < s.bars; bi++) for (var x = 0; x < 16; x++) for (var k = 0; k < 4; k++) {
        var id = 'ASDF'[k];
        if (s.tracks.indexOf(id) < 0 || !deal[id] || !deal[id].length) continue;
        if ((deal[id][bi % deal[id].length] || []).indexOf(x) < 0) continue;
        has = true;
        var held = H > 0 && !!s.link && bi % 2 === 1 && x < H;
        cands.push({ id: id, step: a + bi * 16 + x, held: held, keep: false });
      }
      secs.push({ a: a, b: b, has: has });
      start = b;
    });
    var last = {};
    cands.forEach(function (c) {
      if (c.held) return;
      if (G && last[c.id] !== undefined && c.step - last[c.id] < G) return;
      c.keep = true; last[c.id] = c.step;
    });
    if (G && E) {
      var byLane = function (id) { return cands.filter(function (c) { return c.keep && c.id === id; }).map(function (c) { return c.step; }); };
      for (var guard = 0; guard < 2000; guard++) {
        var kept = cands.filter(function (c) { return c.keep; }).map(function (c) { return c.step; });
        var worst = null;
        secs.forEach(function (sc) {
          if (!sc.has) return;
          var prev = sc.a;
          var pts = kept.filter(function (t) { return t >= sc.a && t < sc.b; }).concat([sc.b]);
          // 段落開頭：從前一張（若在 E 內）算起
          var before = kept.filter(function (t) { return t < sc.a; });
          if (before.length) prev = Math.max(prev, before[before.length - 1]);
          pts.forEach(function (t) {
            var lo = Math.max(prev, sc.a);
            if (t - lo > E) {
              var opts2 = cands.filter(function (c) { return !c.keep && !c.held && c.step > lo && c.step < t; });
              if (opts2.length && (!worst || t - lo > worst.len)) worst = { lo: lo, hi: t, len: t - lo, opts: opts2 };
            }
            prev = t;
          });
        });
        if (!worst) break;
        var mid = (worst.lo + worst.hi) / 2, best = null, bestScore = -1e9;
        worst.opts.forEach(function (c) {
          var lane = byLane(c.id), d = 1e9;
          lane.forEach(function (t) { d = Math.min(d, Math.abs(t - c.step)); });
          var score = Math.min(d, G) * 4 - Math.abs(c.step - mid);
          if (score > bestScore) { bestScore = score; best = c; }
        });
        best.keep = true;
      }
    }
    var keep = new Set(), list = [];
    cands.forEach(function (c) { if (c.keep) { keep.add(c.id + ':' + c.step); list.push({ id: c.id, step: c.step }); } });
    // 下一張計畫中的牌（排除 skip 中的軌）：執行時判斷「休止」會不會造成超過 maxEmpty 的空窗
    var nextAfter = function (step, skip) {
      for (var i = 0; i < list.length; i++) if (list[i].step > step && !(skip && skip(list[i]))) return list[i].step;
      return Infinity;
    };
    return { keep: keep, list: list, nextAfter: nextAfter, steps: start, stepSec: STEP, gapSteps: G, maxEmptySteps: E };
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
