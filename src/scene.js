// Beat Attack — 場景效果（W18a）：霓虹・跑車穿越。這個模組只負責「哪幾個小節有跑車」與「撞哪兩軌」，純函式、不碰音訊與 DOM。
// 規則（撞掉頂牌、停留判斷）在 src/engine/match.js 的 sceneSweep；事件排程在 src/engine/schedule.js。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。需要 deal.js（eventRng）先載入。
// 設計與裁決：docs/construction/w18a-scene-fx-guidance.md（Q-W18-1～8，全部照建議）。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  BA.SCENE_CFG = {
    margin: 2,        // 前後各 2 小節不放（Q-W18-4：不影響開場建立與收尾）
    minGap: 6,        // 事件之間至少相隔 6 小節（Q-W18-4）
    minCount: 3,      // 每局 3～4 次（Q-W18-4）
    maxCount: 4,
    stayBeats: 2,     // 只撞「已停留 ≥ 2 拍」的頂牌（guidance §2.3）
    kindWeights: { car: 0.5, smoke: 0.5 }, // 【推測】載具種類比例（悍馬煙霧，見 docs/design/w18a-hummer-smoke-design.md）
    smokeSteps: 16,   // 【推測】煙霧留在軌道上的步數
    routes: ['B'],    // 悍馬路線（設計 §8 試玩裁決：只留路線 B；路線 A 程式保留，網址 sceneRoute=A 仍可強制；之後要輪替改回 ['A', 'B']）
    actStep: { hack: 6, police: 8 }, // 【推測】躁動（W18b）：規則生效點＝小節內第幾步（駭客點下去、印章落下）；目標在那一刻才選
    policeMisfire: 0.5, // 【推測】躁動警察：桌上沒有小丑牌時誤傷一張普通牌的機率
    dystopia: { pairs: 3, pairGap: 2, jokerRate: 0.1625 }, // 躁動（W18b 設計 §9）：駭客 X 小節 → 警察 X+2 小節一組，每場最多 3 組；躁動牌堆小丑牌機率（霓虹／無場景仍是 CONFIG.deal.jokerRate）
    previewStep: 0,   // 預告在前一小節開頭（整個小節 ≈ 16 步）：讓車輛有時間出場、甩尾（試玩回饋：1 拍太短、看不懂）。原提案是 12（第 4 拍）
  };

  // 候選小節：扣掉前後各 margin 小節、link 段整段（Q-W18-8：不抵銷玩家對共鳴窗口的準備）。
  BA.sceneCandidates = function (chart) {
    var cfg = BA.SCENE_CFG, out = [], bar = 0, total = 0;
    (chart.sections || []).forEach(function (s) { total += s.bars; });
    (chart.sections || []).forEach(function (s) {
      for (var i = 0; i < s.bars; i++, bar++) {
        if (s.link === true) continue;
        if (bar < cfg.margin || bar >= total - cfg.margin) continue;
        out.push(bar);
      }
    });
    return out;
  };

  // 整局的事件小節（Q-W18-5：開局由種子一次算好）。回傳遞增的小節陣列；候選不夠時回傳較少的次數（可能為空）。
  // 作法：把候選範圍等分成 N 段，每段內用 eventRng 抽一個候選；抽到的與前一個相隔不足 minGap 時，往後找第一個夠遠的候選。
  // scene＝'dystopia' 時改走成組排法（sceneBarsPaired）；省略或 'neon' 時與以前逐位元相同。
  BA.sceneBars = function (chart, seed, scene) {
    if (scene === 'dystopia') return BA.sceneBarsPaired(chart, seed);
    var cfg = BA.SCENE_CFG, cand = BA.sceneCandidates(chart);
    if (!cand.length) return [];
    var n = cfg.minCount + (BA.eventRng(seed, 'scene-count', 0, 0)() < 0.5 ? 0 : 1);
    // 候選不夠放 n 次（含最小間隔）時降低次數
    while (n > 0 && (cand[cand.length - 1] - cand[0]) < (n - 1) * cfg.minGap) n--;
    if (n <= 0) return [];
    var out = [], seg = cand.length / n;
    for (var k = 0; k < n; k++) {
      var lo = Math.floor(k * seg), hi = Math.max(lo + 1, Math.floor((k + 1) * seg));
      var pick = lo + Math.floor(BA.eventRng(seed, 'scene-bar', k, 0)() * (hi - lo));
      var last = out.length ? out[out.length - 1] : -Infinity;
      while (pick < cand.length && cand[pick] - last < cfg.minGap) pick++;
      if (pick >= cand.length) break;
      out.push(cand[pick]);
    }
    return out;
  };

  // 躁動（設計 §9.2）：回傳 [X1, X1+g, X2, X2+g, …]（g＝pairGap），每組駭客 X、警察 X+g 都必須是候選小節；
  // 上一組警察到下一組駭客至少 minGap。先試 pairs 組，排不滿就減一組重排（最少 1 組；沒有任何可成組的候選＝空陣列）。
  // 排法同 sceneBars：把「可當駭客的候選」等分成 n 段，每段用 eventRng(seed, 'scene-pair', k, n) 抽一個，太近就往後找。
  BA.sceneBarsPaired = function (chart, seed) {
    var cfg = BA.SCENE_CFG, D = cfg.dystopia, g = D.pairGap, cand = BA.sceneCandidates(chart);
    var starts = cand.filter(function (x) { return cand.indexOf(x + g) >= 0; });
    for (var n = D.pairs; n >= 1; n--) {
      if (!starts.length || (starts[starts.length - 1] - starts[0]) < (n - 1) * (g + cfg.minGap)) continue;
      var out = [], seg = starts.length / n, lastPolice = -Infinity;
      for (var k = 0; k < n; k++) {
        var lo = Math.floor(k * seg), hi = Math.max(lo + 1, Math.floor((k + 1) * seg));
        var pick = lo + Math.floor(BA.eventRng(seed, 'scene-pair', k, n)() * (hi - lo));
        while (pick < starts.length && starts[pick] - lastPolice < cfg.minGap) pick++;
        if (pick >= starts.length) break;
        out.push(starts[pick], starts[pick] + g);
        lastPolice = starts[pick] + g;
      }
      if (out.length === n * 2) return out;
    }
    return [];
  };

  // 躁動牌堆的小丑牌機率（設計 §9.1）：meta 是躁動時回傳 SCENE_CFG.dystopia.jokerRate，其他（霓虹、沒有 meta）回 undefined＝牌堆用 CONFIG 預設。
  BA.sceneJokerRate = function (meta) {
    return meta && meta.scene === 'dystopia' ? BA.SCENE_CFG.dystopia.jokerRate : undefined;
  };

  // 這個小節撞哪兩軌：在「作用中的軌道」裡取相鄰兩軌（軌道順序 A S D F），由種子決定從哪一對開始。只有 1 條作用中軌時撞那一條。
  BA.sceneLanes = function (seed, bar, activeIds) {
    var ids = typeof activeIds === 'string' ? activeIds.split('') : (activeIds || []).slice();   // 段落的 tracks 可能是字串（如 "AS"）
    if (ids.length <= 2) return ids;
    var start = Math.floor(BA.eventRng(seed, 'scene-lane', bar, 0)() * (ids.length - 1));
    return [ids[start], ids[start + 1]];
  };

  // 各場景的事件種類表（W18b）。neon 的 weights 與 SCENE_CFG.kindWeights 是同一個物件。
  BA.SCENES = {
    neon: { kinds: ['car', 'smoke'], weights: BA.SCENE_CFG.kindWeights, preview: true },
    dystopia: { kinds: ['hack', 'police'], weights: { hack: 0.5, police: 0.5 }, preview: false }, // 躁動不預告；§9 起成組交錯，weights 不再使用（保留給舊碼路徑）
  };
  BA.SCENE_KINDS = BA.SCENES.neon.kinds;

  // 每個事件小節的種類（與 sceneBars 一一對應）；由種子決定，依該場景 kinds 順序累加 weights。scene 省略＝'neon'。
  // 躁動（設計 §9）成組：固定 hack、police 交錯，不抽亂數（weights 不再使用）。
  BA.sceneKinds = function (chart, seed, scene) {
    if (scene === 'dystopia') return BA.sceneBars(chart, seed, scene).map(function (b, i) { return i % 2 ? 'police' : 'hack'; });
    var sc = BA.SCENES[scene || 'neon'], kinds = sc.kinds, w = sc.weights;
    return BA.sceneBars(chart, seed).map(function (bar) {
      var u = BA.eventRng(seed, 'scene-kind', bar, 0)(), acc = 0, pick = kinds[kinds.length - 1];
      for (var i = 0; i < kinds.length; i++) { acc += w[kinds[i]]; if (acc > u) { pick = kinds[i]; break; } }
      return pick;
    });
  };

  // 悍馬走哪條路線：從 SCENE_CFG.routes 等機率抽（亂數鍵不變；routes = ['A', 'B'] 時與舊的 u < 0.5 ? 'A' : 'B' 相同）。
  BA.sceneRoute = function (seed, bar) {
    var r = BA.SCENE_CFG.routes, u = BA.eventRng(seed, 'scene-route', bar, 0)();
    return r[Math.min(r.length - 1, Math.floor(u * r.length))];
  };

  // 開局 meta：force 可省略，{ kind?, route? }（測試與截圖用）；scene＝'neon'（預設）或 'dystopia'（躁動，routes 全為 null）。
  BA.sceneFxMeta = function (chart, seed, force, scene) {
    var sc = scene || 'neon', bars = BA.sceneBars(chart, seed, sc), f = force || {};
    var kinds = f.kind ? bars.map(function () { return f.kind; }) : BA.sceneKinds(chart, seed, sc);
    var routes = kinds.map(function (k, i) { return k === 'smoke' ? (f.route || BA.sceneRoute(seed, bars[i])) : null; });
    return { scene: sc, bars: bars, kinds: kinds, routes: routes, seed: seed };
  };

  // 某小節的載具種類與路線。舊 meta（沒有 kinds／routes）一律當跑車。
  BA.sceneEventAt = function (SF, bar) {
    var i = SF.bars.indexOf(bar);
    return { kind: (SF.kinds && SF.kinds[i]) || 'car', route: (SF.routes && SF.routes[i]) || null };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
