// Beat Attack W23 節奏模式（設計 docs/design/w23-rhythm-mode.md；製作人 2026-11-03 設為所有模式預設）：
// 規律發牌（每 every 拍一張、開放的軌輪流）、踩拍 ON BEAT、律動倍率、長按牌、FEVER、NOVA 依難度踩拍。
// 參數是開局參數 world.rhythm（不放 CONFIG，cfgHash 不變；記入回放 meta）。規則在引擎 match.js。
// UMD：瀏覽器掛 globalThis.BA；Node 以 module.exports 匯出。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  BA.RHYTHM_CFG = {
    every: 2,         // 每 2 拍一張（製作人：每拍一張太難）
    rot: 2,           // 輪流版本（rhythmChart）：2＝停牌位置不佔輪次＋保底目標避開同一軌（製作人 2026-11-03）
    winMs: 120,       // ON BEAT 與長按放開的判定窗口 ±ms（原型手感）
    onBeat: 40,       // ON BEAT 基礎律動分
    hold: 60,         // HOLD 成功基礎律動分
    holdBeats: 2,     // 長按：拍擊點後再 2 拍放開
    holdRate: 0.3,    // 長按牌比例（該拍、不該拍都可能）
    multStep: 0.25, multMax: 2, // 律動倍率：連續 n 次 → ×(1 + 0.25×min(n−1, 4))
    feverAt: 8, feverBeats: 16, feverMult: 2, // 連續 8 次進 FEVER 16 拍，律動分 ×2
    // NOVA 拍中時踩在拍擊點的機率、長按成功率（依難度）【推測，待真人回放校正】
    novaOnBeat: { easy: 0.5, normal: 0.6, hard: 0.7, hell: 0.75 },
    novaHold: { easy: 0.5, normal: 0.6, hard: 0.75, hell: 0.85 },
  };

  // 開局參數：level＝NOVA 難度（沒有＝普通，例如雙人、線上）；every 可覆寫（?rhythm=1 測試用）
  BA.rhythmInit = function (level, every) {
    var C = BA.RHYTHM_CFG, lv = C.novaOnBeat[level] != null ? level : 'normal';
    return { every: every || C.every, rot: C.rot, winMs: C.winMs, onBeat: C.onBeat, hold: C.hold, holdBeats: C.holdBeats, holdRate: C.holdRate,
      multStep: C.multStep, multMax: C.multMax, feverAt: C.feverAt, feverBeats: C.feverBeats, feverMult: C.feverMult,
      novaOnBeat: C.novaOnBeat[lv], novaHold: C.novaHold[lv] };
  };

  // 譜面轉換：每段每 every 拍一張，在該段開放的軌道間輪流（一輪 n×every 拍，最多 n×every 小節就循環）。
  // 段落、法則、連線、攻防、特效欄位都照原譜；只換 deal。回傳複本，原譜不動。
  // rot（版本，記在 world.rhythm.rot）：沒有＝v1（W23 初版，舊回放）；2＝連線段被共鳴停牌吃掉的位置不輪到任何軌（4 軌時第三軌不再老是沒牌），
  // 並在譜面標 rhythmSpread 讓牌堆的保底目標避開上一張目標那一軌（src/deal.js）。製作人 2026-11-03 試玩回報。
  BA.rhythmChart = function (chart, every, rot) {
    every = every || BA.RHYTHM_CFG.every;
    var c = JSON.parse(JSON.stringify(chart));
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

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
