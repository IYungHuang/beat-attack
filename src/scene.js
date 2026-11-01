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
    actStep: { hack: 6, police: 8, card: 6 }, // 【推測】躁動（W18b）：規則生效點＝小節內第幾步（駭客點下去、印章落下）；目標在那一刻才選
    policeMisfire: 0.5, // 【推測】躁動警察：桌上沒有小丑牌時誤傷一張普通牌的機率
    // 靜謐（W18c）賜福：賜牌（card）在事件小節內 actStep.card 步轉牌；水晶百合（lily）依曲速算生效步（sceneLilySteps）。數值全部【推測】。
    cardEnergy: 15,   // 拍中被賜福的牌額外補的能量
    lilyEnergy: 20,   // 百合補的能量；超出上限的部分變成暫時延長
    lilyCapSteps: 64, // 能量條延長維持的步數（4 小節）
    lilyGrowBeats: 4, lilyShowBeats: 4, lilyPourBeats: 2, // 百合長出／展示／碎裂注入的拍數（W18c-2 改以拍計，演出對齊拍點；也決定生效步）
    // 躁動（W18b 設計 §10，取代 §9.1 的固定成組）：事件「群」＝駭客（＋pairChance 機率在 pairGap 小節後跟警察）或單獨警察；
    // 群種類比例 groupWeights【推測】；目標次數 E＝clamp(floor(候選小節數／perBars), minEvents, maxEvents)【推測】；
    // 沒配對的駭客感染 soloInfectSteps 步後自動結束；jokerRate＝躁動牌堆小丑牌機率（霓虹／無場景仍是 CONFIG.deal.jokerRate）
    dystopia: { groupWeights: { hack: 0.6, police: 0.4 }, pairChance: 1, pairGap: 2, perBars: 4, minEvents: 6, maxEvents: 10, soloInfectSteps: 16, jokerRate: 0.1625 },
    // 靜謐（W18e）靜默：預告一小節後 2～3 小節內拍牌只扣能量；整段忍住的人結束時 +hushReward（滿則延長，維持同樣長度）。數值全部【推測】。
    // 靜謐每首事件 minCount～maxCount 次；靜默固定 1 次，曲長 ≥ longSec 秒 2 次；長度 bpm ≥ fastBpm → 3 小節，否則 2 小節。
    serene: { minCount: 4, maxCount: 5, longSec: 150, fastBpm: 160, hushCost: 10, hushMax: 30, hushReward: 20 },
    previewStep: 0,   // 預告在前一小節開頭（整個小節 ≈ 16 步）：讓車輛有時間出場、甩尾（試玩回饋：1 拍太短、看不懂）。原提案是 12（第 4 拍）
  };

  // 候選小節：扣掉前後各 margin 小節、link 段整段（Q-W18-8：不抵銷玩家對共鳴窗口的準備）。
  // tail：尾端多排除幾個小節（靜謐的百合從開始到生效跨過數個小節，要在曲子結束前生效）；預設 0＝與以前相同。
  BA.sceneCandidates = function (chart, tail) {
    var cfg = BA.SCENE_CFG, out = [], bar = 0, total = 0;
    (chart.sections || []).forEach(function (s) { total += s.bars; });
    (chart.sections || []).forEach(function (s) {
      for (var i = 0; i < s.bars; i++, bar++) {
        if (s.link === true) continue;
        if (bar < cfg.margin || bar >= total - cfg.margin - (tail || 0)) continue;
        out.push(bar);
      }
    });
    return out;
  };

  // 整局的事件小節（Q-W18-5：開局由種子一次算好）。回傳遞增的小節陣列；候選不夠時回傳較少的次數（可能為空）。
  // 作法：把候選範圍等分成 N 段，每段內用 eventRng 抽一個候選；抽到的與前一個相隔不足 minGap 時，往後找第一個夠遠的候選。
  // scene＝'dystopia' 時改走躁動排法（sceneDystopiaPlan）；省略或 'neon' 時與以前逐位元相同。
  // tail：尾端多排除幾個小節（靜謐的百合從開始到生效跨過數個小節）；預設 0。
  BA.sceneBars = function (chart, seed, scene, tail) {
    if (scene === 'dystopia') return BA.sceneDystopiaPlan(chart, seed).bars;
    var cfg = BA.SCENE_CFG, cand = BA.sceneCandidates(chart, tail);
    if (!cand.length) return [];
    var cnt = scene === 'serene' ? cfg.serene : cfg; // W18e：靜謐每首 4～5 次（計次亂數鍵不變）
    var n = cnt.minCount + (BA.eventRng(seed, 'scene-count', 0, 0)() < 0.5 ? 0 : 1);
    // 候選不夠放 n 次（含最小間隔）時降低次數
    while (n > 0 && (cand[cand.length - 1] - cand[0]) < (n - 1) * cfg.minGap) n--;
    if (n <= 0) return [];
    var seg = cand.length / n, best = [];
    // W18e：靜謐要排滿 n 次，抽不滿時換一組亂數再試（第 0 輪與以前相同；霓虹只跑第 0 輪，輸出不變）
    for (var a = 0; a < (scene === 'serene' ? 8 : 1) && best.length < n; a++) {
      var out = [];
      for (var k = 0; k < n; k++) {
        var lo = Math.floor(k * seg), hi = Math.max(lo + 1, Math.floor((k + 1) * seg));
        var pick = lo + Math.floor(BA.eventRng(seed, 'scene-bar', k + a * 16, 0)() * (hi - lo));
        var last = out.length ? out[out.length - 1] : -Infinity;
        while (pick < cand.length && cand[pick] - last < cfg.minGap) pick++;
        if (pick >= cand.length) break;
        out.push(cand[pick]);
      }
      if (out.length > best.length) best = out;
    }
    return best;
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
    serene: { kinds: ['card', 'lily', 'hush'], weights: { card: 0.5, lily: 0.5 }, preview: true }, // W18c 靜謐賜福：賜牌／水晶百合；【推測】比例。W18e 靜默（hush）不靠抽籤，由 sceneHushPick 決定位置
  };
  BA.SCENE_KINDS = BA.SCENES.neon.kinds;

  // W18d 主題→場景登錄表（場景事件正式開放：一般對戰 NOVA、每日挑戰依玩家主題帶入）。
  // 目前一主題一場景；之後要讓一個主題掛多個場景，值改成陣列並在 sceneForTheme 決定怎麼挑（它是唯一的讀取點）。
  BA.THEME_SCENES = { neon: 'neon', dystopia: 'dystopia', white: 'serene' };
  BA.sceneForTheme = function (theme) {
    var v = Object.prototype.hasOwnProperty.call(BA.THEME_SCENES, theme) ? BA.THEME_SCENES[theme] : null;
    return Array.isArray(v) ? (v[0] || null) : v;
  };

  // 每個事件小節的種類（與 sceneBars 一一對應）；由種子決定，依該場景 kinds 順序累加 weights。scene 省略＝'neon'。
  // 躁動（設計 §10）：由 sceneDystopiaPlan 依群決定（不走 scene-kind 鍵）。
  BA.sceneKinds = function (chart, seed, scene) {
    if (scene === 'dystopia') return BA.sceneDystopiaPlan(chart, seed).kinds;
    return BA.sceneBars(chart, seed).map(function (bar) { return BA.sceneKindAt(seed, bar, scene); });
  };
  // 單一事件小節的種類（依該場景 kinds 順序累加 weights；亂數鍵 'scene-kind'）。sceneFxMeta 直接對實際小節呼叫（靜謐排除尾端後小節與 sceneBars(chart, seed) 不同）。
  BA.sceneKindAt = function (seed, bar, scene) {
    var sc = BA.SCENES[scene || 'neon'], kinds = sc.kinds, w = sc.weights;
    var u = BA.eventRng(seed, 'scene-kind', bar, 0)(), acc = 0, pick = kinds[kinds.length - 1];
    for (var i = 0; i < kinds.length; i++) { acc += w[kinds[i]]; if (acc > u) { pick = kinds[i]; break; } }
    return pick;
  };

  // 悍馬走哪條路線：從 SCENE_CFG.routes 等機率抽（亂數鍵不變；routes = ['A', 'B'] 時與舊的 u < 0.5 ? 'A' : 'B' 相同）。
  BA.sceneRoute = function (seed, bar) {
    var r = BA.SCENE_CFG.routes, u = BA.eventRng(seed, 'scene-route', bar, 0)();
    return r[Math.min(r.length - 1, Math.floor(u * r.length))];
  };

  // 靜謐：水晶百合從事件小節開頭到「碎片抵達能量條」的步數（以拍計，一拍 4 步；bpm 參數保留給呼叫端，目前不影響結果）。
  BA.sceneLilySteps = function (bpm) { // eslint-disable-line no-unused-vars
    var c = BA.SCENE_CFG;
    return (c.lilyGrowBeats + c.lilyShowBeats + c.lilyPourBeats) * 4;
  };

  // 靜謐・靜默的長度（步）：bpm ≥ fastBpm → 3 小節，否則 2 小節（目標約 4 秒，對齊整小節）。
  BA.sceneHushSteps = function (bpm) {
    return (bpm >= BA.SCENE_CFG.serene.fastBpm ? 3 : 2) * 16;
  };
  // 靜謐・靜默放在哪幾次事件（索引）：第一次不放、兩個不相鄰；新亂數鍵 'scene-hush'。n＝事件數，count＝要放幾次。
  // ok(i)（選填）：第 i 次能不能放靜默（例如會跨進共鳴段就不行）
  BA.sceneHushPick = function (seed, n, count, ok) {
    var all = []; // 所有合法組合：索引 1..n−1 取 count 個、兩兩不相鄰（n ≤ 5，組合很少）
    (function walk(from, cur) {
      if (cur.length === count) { all.push(cur.slice()); return; }
      for (var i = from; i < n; i++) if ((!cur.length || i - cur[cur.length - 1] > 1) && (!ok || ok(i))) { cur.push(i); walk(i + 1, cur); cur.pop(); }
    })(1, []);
    if (!all.length) return count > 1 ? BA.sceneHushPick(seed, n, count - 1, ok) : [];
    return all[Math.min(all.length - 1, Math.floor(BA.eventRng(seed, 'scene-hush', 0, 0)() * all.length))];
  };

  // 靜謐賜牌的預告軌：在作用中軌道均勻挑一條（新亂數鍵 'scene-bless'；預告與降臨用同一個結果）。
  BA.sceneBlessLane = function (seed, bar, activeIds) {
    var ids = typeof activeIds === 'string' ? activeIds.split('') : (activeIds || []).slice();
    return ids[Math.min(ids.length - 1, Math.floor(BA.eventRng(seed, 'scene-bless', bar, 0)() * ids.length))];
  };

  // 開局 meta：force 可省略，{ kind?, route? }（測試與截圖用）；scene＝'neon'（預設）、'dystopia'（躁動，routes 全為 null，多一個 paired）或 'serene'（靜謐，多一個 lilySteps）。
  // 躁動 paired（設計 §10）：hack 項 true／false＝有沒有配警察，其他項 null；force.kind 時依強制後的 kinds 推定（下一項是 police 才算配對）。
  BA.sceneFxMeta = function (chart, seed, force, scene) {
    var sc = scene || 'neon', f = force || {}, plan = sc === 'dystopia' ? BA.sceneDystopiaPlan(chart, seed) : null;
    var lilySteps = sc === 'serene' ? BA.sceneLilySteps(chart.bpm) : 0, hushSteps = sc === 'serene' ? BA.sceneHushSteps(chart.bpm) : 0;
    var bars = plan ? plan.bars : BA.sceneBars(chart, seed, sc, sc === 'serene' ? Math.ceil(Math.max(lilySteps, hushSteps) / 16) : 0);
    var kinds = f.kind ? bars.map(function () { return f.kind; }) : (plan ? plan.kinds : bars.map(function (bar) { return BA.sceneKindAt(seed, bar, sc); }));
    if (sc === 'serene' && !f.kind) { // W18e：靜默固定次數（長歌 2 次）；第一次不放、不相鄰；前一個是百合就改成賜牌（剛延長就被扣很怪）
      var total = 0; (chart.sections || []).forEach(function (s) { total += s.bars; });
      var H = BA.SCENE_CFG.serene, hc = total * 240 / chart.bpm >= H.longSec ? 2 : 1;
      var link = {}, lb = 0; (chart.sections || []).forEach(function (s) { for (var q = 0; q < s.bars; q++, lb++) if (s.link === true) link[lb] = true; });
      var hb = hushSteps / 16, noLink = function (i) { for (var q = bars[i]; q < bars[i] + hb; q++) if (link[q]) return false; return true; }; // 靜默不跨進共鳴段（Q-W18-8）
      var hp = BA.sceneHushPick(seed, bars.length, hc, noLink), fixed = {};
      hp.forEach(function (i) { kinds[i] = 'hush'; fixed[i] = fixed[i - 1] = true; });
      hp.forEach(function (i) {
        if (kinds[i - 1] !== 'lily') return;
        kinds[i - 1] = 'card';
        // 把一個不在靜默前面的賜牌換成百合，維持賜牌：百合約各半（找不到就算了）
        for (var j = 0; j < kinds.length; j++) if (!fixed[j] && kinds[j] === 'card') { kinds[j] = 'lily'; fixed[j] = true; break; }
      });
    }
    var routes = kinds.map(function (k, i) { return k === 'smoke' ? (f.route || BA.sceneRoute(seed, bars[i])) : null; });
    var m = { scene: sc, bars: bars, kinds: kinds, routes: routes, seed: seed };
    if (plan) m.paired = f.kind ? kinds.map(function (k, i) { return k === 'hack' ? kinds[i + 1] === 'police' : null; }) : plan.paired;
    if (sc === 'serene') m.lilySteps = lilySteps; // 只有靜謐才有這個鍵（霓虹／躁動的輸出不變）
    if (kinds.indexOf('hush') >= 0) m.hushSteps = hushSteps; // W18e：有靜默才有（舊回放沒有＝沒有靜默）
    return m;
  };

  // 某小節的載具種類與路線。舊 meta（沒有 kinds／routes）一律當跑車。
  BA.sceneEventAt = function (SF, bar) {
    var i = SF.bars.indexOf(bar);
    return { kind: (SF.kinds && SF.kinds[i]) || 'car', route: (SF.routes && SF.routes[i]) || null };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
