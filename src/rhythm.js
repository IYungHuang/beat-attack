// Beat Attack W23 節奏模式（設計 docs/design/w23-rhythm-mode.md；製作人 2026-11-03 設為所有模式預設）：
// 規律發牌（每 every 拍一張、開放的軌輪流）、踩拍 ON BEAT、律動倍率、長按牌、FEVER、NOVA 依難度踩拍。
// 參數是開局參數 world.rhythm（不放 CONFIG，cfgHash 不變；記入回放 meta）。規則在引擎 match.js。
// UMD：瀏覽器掛 globalThis.BA；Node 以 module.exports 匯出。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  BA.RHYTHM_CFG = {
    every: 2,         // 每 2 拍一張（製作人：每拍一張太難）
    rot: 3,           // 輪流版本（rhythmChart）：2＝停牌位置不佔輪次＋保底目標避開同一軌；3＝每輪洗牌、段落節奏、4 星以上前奏隨機法則（製作人 2026-11-03）
    winMs: 120,       // ON BEAT 與長按放開的判定窗口 ±ms（原型手感）
    onBeat: 40,       // ON BEAT 基礎律動分
    hold: 60,         // HOLD 成功基礎律動分
    holdBeats: 2,     // 長按：拍擊點後再 2 拍放開
    holdRate: 0.3,    // 長按牌比例（該拍、不該拍都可能）
    multStep: 0.25, multMax: 2, // 律動倍率：連續 n 次 → ×(1 + 0.25×min(n−1, 4))
    feverAt: 8, feverBeats: 16, feverMult: 2, // 連續 8 次進 FEVER 16 拍，律動分 ×2
    feverScore: 1.2,  // FEVER 中拍牌分倍率（製作人 2026-11-03：FEVER 加強；律動分照舊 ×feverMult）【推測】
    feverExtend: 1,   // FEVER 中每次踩拍延長幾拍（製作人 2026-11-03）
    // NOVA 拍中時踩在拍擊點的機率、長按成功率（依難度）【推測，待真人回放校正】
    novaOnBeat: { easy: 0.5, normal: 0.72, hard: 0.7, hell: 0.75 },
    novaHold: { easy: 0.5, normal: 0.72, hard: 0.75, hell: 0.85 },
  };

  // 開局參數：level＝NOVA 難度（沒有＝普通，例如雙人、線上）；every 可覆寫（?rhythm=1 測試用）
  // v3 洗牌種子：由對局種子衍生（遊戲、線上、模擬同一算法）；記在 world.rhythm.order，回放照用
  BA.rhythmOrderSeed = function (dealSeed) { return ((dealSeed >>> 0) ^ 0x5bd1e995) >>> 0; };
  BA.rhythmInit = function (level, every) {
    var C = BA.RHYTHM_CFG, lv = C.novaOnBeat[level] != null ? level : 'normal';
    return { every: every || C.every, rot: C.rot, winMs: C.winMs, onBeat: C.onBeat, hold: C.hold, holdBeats: C.holdBeats, holdRate: C.holdRate,
      multStep: C.multStep, multMax: C.multMax, feverAt: C.feverAt, feverBeats: C.feverBeats, feverMult: C.feverMult, feverScore: C.feverScore, feverExtend: C.feverExtend,
      novaOnBeat: C.novaOnBeat[lv], novaHold: C.novaHold[lv] };
  };

  // 譜面轉換：每段每 every 拍一張，在該段開放的軌道間輪流（一輪 n×every 拍，最多 n×every 小節就循環）。
  // 段落、法則、連線、攻防、特效欄位都照原譜；只換 deal。回傳複本，原譜不動。
  // rot（版本，記在 world.rhythm.rot）：沒有＝v1（W23 初版，舊回放）；3＝v3（見 rhythmChartV3，order＝洗牌種子，記在 world.rhythm.order）；2＝連線段被共鳴停牌吃掉的位置不輪到任何軌（4 軌時第三軌不再老是沒牌），
  // 並在譜面標 rhythmSpread 讓牌堆的保底目標避開上一張目標那一軌（src/deal.js）。製作人 2026-11-03 試玩回報。
  BA.rhythmChart = function (chart, every, rot, order) {
    every = every || BA.RHYTHM_CFG.every;
    var c = JSON.parse(JSON.stringify(chart));
    if (rot >= 3) return rhythmChartV3(c, every, order);
    if (rot >= 2) {
      var H = (BA.CONFIG && BA.CONFIG.linkHoldSteps) || 4;
      c.rhythmSpread = true;
      c.sections.forEach(function (s) {
        var ids = s.tracks.split(''), n = ids.length, k = 0;
        s.deal = {}; ids.forEach(function (id) { s.deal[id] = []; });
        for (var bi = 0; bi < s.bars; bi++) {
          ids.forEach(function (id) { s.deal[id].push([]); });
          for (var g = 0; g < 4; g += every) {
            if (s.link && bi % 2 === 1 && g * 4 < H) continue; // 停牌位置：不發、不推進輪流
            s.deal[ids[k % n]][bi].push(g * 4); k++;
          }
        }
      });
      return c;
    }
    c.sections.forEach(function (s) {
      var ids = s.tracks.split(''), n = ids.length, L = n * every;
      s.deal = {};
      ids.forEach(function (id, k) {
        var bars = [];
        for (var bi = 0; bi < L; bi++) {
          var steps = [];
          for (var b = 0; b < 4; b++) { var g = bi * 4 + b; if (g % every === 0 && (g / every) % n === k) steps.push(b * 4); }
          bars.push(steps);
        }
        s.deal[id] = bars;
      });
    });
    return c;
  };

  // ---- v3（製作人 2026-11-03）：每輪洗牌、段落節奏、4 星以上前奏隨機法則 ----
  // 段落節奏（拍）：平穩段（前奏、主歌、間奏、橋段、尾奏）每 every 拍一張；副歌類（DROP、CHORUS、CLIMAX、FINAL、OVERDRIVE）
  // 切分：一拍、三拍交替（平均仍兩拍一張；sim：一拍一拍兩拍讓普通勝率掉到 33%，製作人選切分）；漸強（BUILD、PRECHORUS）前半平穩、後半前段一拍一拍兩拍、最後四分之一每拍一張。
  // 輪流：每段開始重新洗牌，每輪各軌一張、順序隨機，新的一輪第一張不和上一張同軌。連線段停牌位置照 v2 不佔輪次。
  // 前奏法則：曲子 4 星以上（meta.difficulty ≥ 4）且第一段沒有法則 → 從 BA.LAWS 隨機抽一個（盡量不和下一段相同）；3 星以下維持雙生。
  // 亂數：xorshift(order)，不動對局的其他亂數流。
  var HOT = /DROP|CHORUS|CLIMAX|FINAL|OVERDRIVE/, BUILD = /BUILD|PRECHORUS/;
  // 先打散種子（小整數種子的第一個輸出不會都很小），再 xorshift
  function xs(seed) { var x = seed >>> 0; x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); x ^= x >>> 16; x = (x >>> 0) || 0x9e3779b9; return function () { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }
  function rhythmChartV3(c, every, order) {
    var rnd = xs(order), H = (BA.CONFIG && BA.CONFIG.linkHoldSteps) || 4, half = Math.max(1, every / 2);
    var meta = c.meta || {}, laws = BA.LAWS ? Object.keys(BA.LAWS) : [];
    var s0 = c.sections[0];
    if (s0 && !s0.law && (meta.difficulty | 0) >= 4 && laws.length) {
      var next = c.sections[1] && c.sections[1].law, pool = laws.filter(function (k) { return k !== next; });
      if (!pool.length) pool = laws;
      s0.law = pool[Math.floor(rnd() * pool.length)];
    }
    c.rhythmSpread = true;
    c.sections.forEach(function (s) {
      var ids = s.tracks.split(''), n = ids.length, queue = [], last = null;
      s.deal = {}; ids.forEach(function (id) { s.deal[id] = []; for (var b = 0; b < s.bars; b++) s.deal[id].push([]); });
      function gapAt(beat) {
        var total = s.bars * 4, p = beat / total;
        if (HOT.test(s.key)) return 'hot';
        if (BUILD.test(s.key)) return p < 0.5 ? every : p < 0.75 ? 'build' : half;
        return every;
      }
      var hotK = 0, beat = 0;
      while (beat < s.bars * 4) {
        var bi = Math.floor(beat / 4), x = (beat % 4) * 4;
        var held = s.link && bi % 2 === 1 && x < H;
        if (!held) {
          if (!queue.length) {
            queue = ids.slice();
            for (var i = queue.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = queue[i]; queue[i] = queue[j]; queue[j] = t; }
            if (n > 1 && queue[0] === last) { var k = 1 + Math.floor(rnd() * (n - 1)); t = queue[0]; queue[0] = queue[k]; queue[k] = t; }
          }
          last = queue.shift();
          s.deal[last][bi].push(x);
        }
        var g = gapAt(beat);
        if (g === 'hot') { g = [half, every + half][hotK % 2]; hotK++; } // 副歌類：切分，一拍、三拍（密度同主歌；製作人 2026-11-03 選，一拍一拍兩拍太難）
        else if (g === 'build') { g = [half, half, every][hotK % 3]; hotK++; } // 漸強後段：一拍、一拍、兩拍
        beat += g;
      }
    });
    return c;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
