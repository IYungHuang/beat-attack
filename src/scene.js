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
    // 躁動（W18b 設計 §10，取代 §9.1 的固定成組）：事件「群」＝駭客（＋pairChance 機率在 pairGap 小節後跟警察）或單獨警察；
    // 群種類比例 groupWeights【推測】；目標次數 E＝clamp(floor(候選小節數／perBars), minEvents, maxEvents)【推測】；
    // 沒配對的駭客感染 soloInfectSteps 步後自動結束；jokerRate＝躁動牌堆小丑牌機率（霓虹／無場景仍是 CONFIG.deal.jokerRate）
    dystopia: { groupWeights: { hack: 0.6, police: 0.4 }, pairChance: 0.7, pairGap: 2, perBars: 6, minEvents: 4, maxEvents: 8, soloInfectSteps: 16, jokerRate: 0.1625 },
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
  // scene＝'dystopia' 時改走躁動排法（sceneDystopiaPlan）；省略或 'neon' 時與以前逐位元相同。
  BA.sceneBars = function (chart, seed, scene) {
    if (scene === 'dystopia') return BA.sceneDystopiaPlan(chart, seed).bars;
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

  // 躁動（設計 §10）：整局的事件排法，回傳 { bars, kinds, paired }（sceneBars／sceneKinds／sceneFxMeta 都由這裡來，不會對不上）。
  // 群序列：第 k 群 eventRng(seed, 'scene-group', k, 0) 決定駭客／單獨警察（groupWeights），駭客再用 (k, 1) 決定是否想配警察（pairChance）。
  // 排位置（同 sceneBars 的分段挑法）：候選等分成 n 段，第 k 段用 (k, 2) 抽一個起點；離上一群最後一個事件不足 minGap 就往後找。
  // 配對警察在 X＋pairGap，必須也是候選，否則當作沒配（配對失敗）；帶警察會超過 E 也不帶。總數到 E 就停。
  // n 從「全部配對成功時剛好到 E 的群數」起試；配對失敗讓總數不到 E 時多排一群重試（依序排群直到 E 或排不下），都到不了 E 就取總數最多的一次。
  // paired[i]：hack 項 true＝下一項是它的警察、false＝沒配；police 項為 null（JSON 往返不變）。
  BA.sceneDystopiaPlan = function (chart, seed) {
    var cfg = BA.SCENE_CFG, D = cfg.dystopia, g = D.pairGap, cand = BA.sceneCandidates(chart);
    var best = { bars: [], kinds: [], paired: [] };
    if (!cand.length) return best;
    var E = Math.max(D.minEvents, Math.min(D.maxEvents, Math.floor(cand.length / D.perBars)));
    var groups = [];
    var group = function (k) {
      while (groups.length <= k) {
        var j = groups.length, hack = BA.eventRng(seed, 'scene-group', j, 0)() < D.groupWeights.hack;
        groups.push({ hack: hack, pair: hack && BA.eventRng(seed, 'scene-group', j, 1)() < D.pairChance });
      }
      return groups[k];
    };
    var n0 = 0;
    for (var t = 0; t < E; n0++) t += (group(n0).pair && t + 2 <= E) ? 2 : 1;
    for (var n = n0; n <= E; n++) {
      var out = { bars: [], kinds: [], paired: [] }, seg = cand.length / n, last = -Infinity;
      for (var k = 0; k < n && out.bars.length < E; k++) {
        var lo = Math.floor(k * seg), hi = Math.max(lo + 1, Math.floor((k + 1) * seg));
        var pick = lo + Math.floor(BA.eventRng(seed, 'scene-group', k, 2)() * (hi - lo));
        while (pick < cand.length && cand[pick] - last < cfg.minGap) pick++;
        if (pick >= cand.length) break;
        var X = cand[pick], G = group(k);
        if (!G.hack) { out.bars.push(X); out.kinds.push('police'); out.paired.push(null); last = X; continue; }
        var p = G.pair && out.bars.length + 2 <= E && cand.indexOf(X + g) >= 0;
        out.bars.push(X); out.kinds.push('hack'); out.paired.push(p);
        if (p) { out.bars.push(X + g); out.kinds.push('police'); out.paired.push(null); }
        last = p ? X + g : X;
      }
      if (out.bars.length > best.bars.length) best = out;
      if (best.bars.length >= E) break;
    }
    return best;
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
    dystopia: { kinds: ['hack', 'police'], weights: BA.SCENE_CFG.dystopia.groupWeights, preview: false }, // 躁動不預告；種類由 sceneDystopiaPlan 依群決定（weights＝群種類比例）
  };
  BA.SCENE_KINDS = BA.SCENES.neon.kinds;

  // 每個事件小節的種類（與 sceneBars 一一對應）；由種子決定，依該場景 kinds 順序累加 weights。scene 省略＝'neon'。
  // 躁動（設計 §10）：由 sceneDystopiaPlan 依群決定（不走 scene-kind 鍵）。
  BA.sceneKinds = function (chart, seed, scene) {
    if (scene === 'dystopia') return BA.sceneDystopiaPlan(chart, seed).kinds;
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

  // 開局 meta：force 可省略，{ kind?, route? }（測試與截圖用）；scene＝'neon'（預設）或 'dystopia'（躁動，routes 全為 null，多一個 paired）。
  // 躁動 paired（設計 §10）：hack 項 true／false＝有沒有配警察，其他項 null；force.kind 時依強制後的 kinds 推定（下一項是 police 才算配對）。
  BA.sceneFxMeta = function (chart, seed, force, scene) {
    var sc = scene || 'neon', f = force || {}, plan = sc === 'dystopia' ? BA.sceneDystopiaPlan(chart, seed) : null;
    var bars = plan ? plan.bars : BA.sceneBars(chart, seed, sc);
    var kinds = f.kind ? bars.map(function () { return f.kind; }) : (plan ? plan.kinds : BA.sceneKinds(chart, seed, sc));
    var routes = kinds.map(function (k, i) { return k === 'smoke' ? (f.route || BA.sceneRoute(seed, bars[i])) : null; });
    var m = { scene: sc, bars: bars, kinds: kinds, routes: routes, seed: seed };
    if (plan) m.paired = f.kind ? kinds.map(function (k, i) { return k === 'hack' ? kinds[i + 1] === 'police' : null; }) : plan.paired;
    return m;
  };

  // 某小節的載具種類與路線。舊 meta（沒有 kinds／routes）一律當跑車。
  BA.sceneEventAt = function (SF, bar) {
    var i = SF.bars.indexOf(bar);
    return { kind: (SF.kinds && SF.kinds[i]) || 'car', route: (SF.routes && SF.routes[i]) || null };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
