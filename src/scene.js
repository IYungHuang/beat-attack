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
  BA.sceneBars = function (chart, seed, tail) {
    var cfg = BA.SCENE_CFG, cand = BA.sceneCandidates(chart, tail);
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
    dystopia: { kinds: ['hack', 'police'], weights: { hack: 0.5, police: 0.5 }, preview: false }, // 【推測】比例；躁動不預告
    serene: { kinds: ['card', 'lily'], weights: { card: 0.5, lily: 0.5 }, preview: true }, // W18c 靜謐賜福：賜牌／水晶百合；【推測】比例
  };
  BA.SCENE_KINDS = BA.SCENES.neon.kinds;

  // 每個事件小節的種類（與 sceneBars 一一對應）；由種子決定，依該場景 kinds 順序累加 weights。scene 省略＝'neon'。
  BA.sceneKinds = function (chart, seed, scene) {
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

  // 靜謐：水晶百合從事件小節開頭到「碎片抵達能量條」的步數（以拍計，一拍 4 步；bpm 參數保留給呼叫端，目前不影響結果）。
  BA.sceneLilySteps = function (bpm) { // eslint-disable-line no-unused-vars
    var c = BA.SCENE_CFG;
    return (c.lilyGrowBeats + c.lilyShowBeats + c.lilyPourBeats) * 4;
  };

  // 靜謐賜牌的預告軌：在作用中軌道均勻挑一條（新亂數鍵 'scene-bless'；預告與降臨用同一個結果）。
  BA.sceneBlessLane = function (seed, bar, activeIds) {
    var ids = typeof activeIds === 'string' ? activeIds.split('') : (activeIds || []).slice();
    return ids[Math.min(ids.length - 1, Math.floor(BA.eventRng(seed, 'scene-bless', bar, 0)() * ids.length))];
  };

  // 開局 meta：force 可省略，{ kind?, route? }（測試與截圖用）；scene＝'neon'（預設）或 'dystopia'（躁動，routes 全為 null）。
  BA.sceneFxMeta = function (chart, seed, force, scene) {
    var sc = scene || 'neon', f = force || {};
    var lilySteps = sc === 'serene' ? BA.sceneLilySteps(chart.bpm) : 0;
    var bars = BA.sceneBars(chart, seed, sc === 'serene' ? Math.ceil(lilySteps / 16) : 0);
    var kinds = f.kind ? bars.map(function () { return f.kind; }) : BA.sceneKinds(chart, seed, sc);
    var routes = kinds.map(function (k, i) { return k === 'smoke' ? (f.route || BA.sceneRoute(seed, bars[i])) : null; });
    var meta = { scene: sc, bars: bars, kinds: kinds, routes: routes, seed: seed };
    if (sc === 'serene') meta.lilySteps = lilySteps; // 只有靜謐才有這個鍵（霓虹／躁動的輸出不變）
    return meta;
  };

  // 某小節的載具種類與路線。舊 meta（沒有 kinds／routes）一律當跑車。
  BA.sceneEventAt = function (SF, bar) {
    var i = SF.bars.indexOf(bar);
    return { kind: (SF.kinds && SF.kinds[i]) || 'car', route: (SF.routes && SF.routes[i]) || null };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
