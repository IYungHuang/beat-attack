// Beat Attack W9b — 線上對局的共用設定：伺服器與客戶端用同一個函式建牌堆與落牌計畫，才會得到同一副牌。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出同一物件。需要 chart.js、deal.js 先載入。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 線上局標準化（w9b-guidance §2.5b）：不掉能力卡（dropChance 0）、落牌計畫不加同軌間隔（那是 NOVA 難度參數）。
  // 牌堆只由「種子＋譜面」決定。
  BA.onlineDeal = function (chart, seed) {
    var plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
    var deck = BA.buildDeck({ seed: seed >>> 0, chart: chart, slots: plan.list, dropChance: 0, ablPicker: function () { return 'FOG'; } });
    return { plan: plan, deck: deck };
  };


  // ---- 線上對局模擬（伺服器與客戶端副本共用）----
  // 純邏輯、沒有計時器與網路——呼叫端給時間（歌曲秒），所以測試與回放可以逐位元重現。
  // 確定性：引擎只在固定格點（GRID 秒）與輸入時間戳上被推進，所以結果只取決於「種子、譜面、輸入（時間戳＋座位＋到達順序）」，
  // 與 runTo 的呼叫頻率、輸入何時到達無關。輸入依 (時間戳, 座位, 到達序) 排序後餵入。
  // 已經推進過的時間不能補塞輸入：t <= 已處理格點 的輸入視為太晚，丟棄並計數（w9b-guidance §2.2）。
  BA.ONLINE_GRID = 0.01;
  var ACT_TYPES = { slap: 1, harmony: 1, ability: 1, release: 1 }; // W23：release＝長按放開
  // W23 節奏模式（製作人 2026-11-03：所有模式預設）：線上一律開，伺服器與客戶端同一份規則（沒有 NOVA，難度用普通）。
  BA.onlineRhythm = function (seed) { var r = BA.rhythmInit ? BA.rhythmInit(null) : null; if (r && r.rot >= 3 && seed != null) r.order = BA.rhythmOrderSeed(seed); return r; };
  BA.onlineChart = function (chartId, seed) { var c = BA.charts[chartId], r = BA.onlineRhythm(seed); return c && r ? BA.rhythmChart(c, r.every, r.rot, r.order) : c; };

  // 驗證輸入動作的形狀；回傳乾淨的動作物件或 null。
  BA.cleanAct = function (a) {
    if (!a || typeof a !== 'object' || !ACT_TYPES[a.type]) return null;
    if (a.type === 'slap' || a.type === 'release') return BA.MATCH_TRACK_IDS.indexOf(a.track) >= 0 ? { type: a.type, track: a.track } : null;
    if (a.type === 'ability') return (a.i === 0 || a.i === 1 || a.i === 2) ? { type: 'ability', i: a.i } : null;
    return { type: 'harmony' };
  };

  // o: { chartId, seed, loadouts[2..4], hooks?: { afterInput(seat, act, events), afterGrid(g, gt) } }
  BA.createOnlineSim = function (o) {
    var GRID = BA.ONLINE_GRID;
    var chart = BA.onlineChart(o.chartId, o.seed), rhythm = BA.onlineRhythm(o.seed);
    if (!chart) throw new Error('createOnlineSim: unknown chart ' + o.chartId);
    var loadouts = o.loadouts, hooks = o.hooks || {}, seed = o.seed;
    if (!Array.isArray(loadouts) || loadouts.length < 2 || loadouts.length > 4) throw new Error('createOnlineSim: 需要 2～4 個座位');
    var od = BA.onlineDeal(chart, seed);
    var env = BA.matchEnvFromChart(chart, { songStart: 0, seed: seed });
    env.deck = function () { return od.deck; };
    var m = BA.createMatch({ env: env, loadout: loadouts[0], init: { world: rhythm ? { dealPlan: od.plan, rhythm: rhythm } : { dealPlan: od.plan }, humans: loadouts.slice(1).map(function (l) { return { loadout: l }; }) } });
    var S = env.step(), total = env.totalSteps;
    var gridIdx = -1, nextStep = 0, seq = 0;
    var pending = [];        // { t, seat, a, seq }
    var stats = { late: [], applied: 0, rejected: 0 };
    var events = [];

    function processTo(g, t) { // 把所有 ≤ t 的譜面步排進佇列，再推進引擎到 g
      while (nextStep <= total && nextStep * S <= t) {
        if (nextStep < total) BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step: nextStep, t: nextStep * S, novaOn: false, push: function (e) { m.enqueue(e); } });
        if (nextStep === total) m.enqueue({ t: total * S + 0.8, type: 'end' });
        nextStep++;
      }
      return m.advance(g);
    }
    var rbs = []; // W23d：每席律動統計（runTo 累計）
    var sim = {
      match: m, sides: m.sides, stats: stats, events: events, plan: od.plan, deck: od.deck, chart: chart, stepSec: S, totalSteps: total,
      get time() { return gridIdx * GRID; },
      get gridIdx() { return gridIdx; },
      get ended() { return !!m.world.ended; },
      // 收一筆輸入。回傳 'ok'｜'late'｜'bad'。
      feed: function (seat, t, a) {
        var act = BA.cleanAct(a);
        if (!act || !(seat >= 0 && seat < m.sides.length && seat === Math.floor(seat)) || typeof t !== 'number' || !isFinite(t)) { stats.rejected++; return 'bad'; }
        if (t <= gridIdx * GRID + 1e-9) { stats.late.push({ seat: seat, t: t, act: act, simTime: gridIdx * GRID }); return 'late'; }
        pending.push({ t: t, seat: seat, a: act, seq: seq++ });
        return 'ok';
      },
      // 推進到歌曲時間 T（秒）；回傳這段產生的事件。
      runTo: function (T) {
        var out = [];
        var target = Math.floor(T / GRID + 1e-9);
        if (target <= gridIdx) return out;
        pending.sort(function (x, y) { return x.t - y.t || x.seat - y.seat || x.seq - y.seq; });
        for (var g = gridIdx + 1; g <= target && !m.world.ended; g++) {
          var gt = g * GRID;
          while (pending.length && pending[0].t <= gt + 1e-9) {
            var p = pending.shift();
            out.push.apply(out, processTo(g - 1 >= 0 ? (g - 1) * GRID : 0, p.t));
            var iev = m.input(p.seat, p.a, p.t);
            out.push.apply(out, iev);
            stats.applied++;
            if (hooks.afterInput) hooks.afterInput(p.seat, p.a, iev);
          }
          out.push.apply(out, processTo(gt, gt));
          gridIdx = g;
          if (hooks.afterGrid) hooks.afterGrid(g, gt);
        }
        events.push.apply(events, out);
        if (m.world.rhythm) out.forEach(function (e) { // W23d：律動統計（線上結算用；伺服器跑全部座位，算出來才準）
          if (e.type !== 'rhythm') return;
          var R = rbs[e.side] || (rbs[e.side] = { on: 0, off: 0, fever: 0 });
          if (e.kind === 'onbeat') R.on++; else if (e.kind === 'off') R.off++; else if (e.kind === 'fever') R.fever++;
        });
        return out;
      },
      // 名次（Q-K5）：總分 → 最大連擊 → 共鳴次數，全部相同並列。回傳 [{ seat, rank, score, maxCombo, harmonies }]（座位順序）。
      ranking: function () {
        var keys = ['score', 'maxCombo', 'harmonies'];
        var rows = m.sides.map(function (s, seat) { var r = { seat: seat, score: s.score, maxCombo: s.maxCombo, harmonies: s.harmonies }; if (m.world.rhythm) r.rb = rbs[seat] || { on: 0, off: 0, fever: 0 }; return r; }); // rb：W23d 律動統計（只在節奏模式）
        var cmp = function (a, b) { for (var i = 0; i < keys.length; i++) if (a[keys[i]] !== b[keys[i]]) return b[keys[i]] - a[keys[i]]; return 0; };
        var sorted = rows.slice().sort(cmp);
        rows.forEach(function (r) { r.rank = 1 + sorted.filter(function (q) { return cmp(q, r) < 0; }).length; });
        return rows;
      },
    };
    return sim;
  };

  // ---- 客戶端副本（w9b-guidance §2.7）----
  // 同一台 N 席引擎，自己的座位號＝伺服器分配的座位；只餵自己的輸入（本機預測）。
  //  · 自己的干擾卡（排隊中的施法）不在本機結算——castQ 掛著、到生效步才清掉，效果由伺服器裁決；
  //  · 別人對我的干擾：伺服器的 castQueued{from, to=我} 到達後，在生效步（格點）以引擎 cast 套用到我；
  //  · 伺服器的 seat 補丁帶 T（模擬時間）：與副本在 T 當時的狀態比對，不一致就計數並把差額加回本機（保留預測、逐步收斂）。
  // 量測資料在 replica.stats，用來回答「客戶端預測與伺服器結算多常不一致」（w9b-guidance §4）。
  BA.REPLICA_FIELDS = ['score', 'combo', 'maxCombo', 'energy', 'layerMeter', 'hits', 'misses', 'wrongs', 'harmonies'];
  BA.createReplica = function (o) {
    var GRID = BA.ONLINE_GRID, F = BA.REPLICA_FIELDS, my = o.seat;
    var hist = [];           // hist[g] = 我的座位在格點 g 的欄位值
    var held = null;         // 我自己排隊中的施法：{ id, at }
    var casts = [];          // 別人對我的施法，等生效步：{ from, to, id, at, lane, t }
    var localRes = {};       // 'from:to:id' → 本機結算結果的佇列（等伺服器的 cast 事件來比對）
    var patches = [];        // 等副本跑到 T 才比對的補丁
    var stats = { patches: 0, patchMismatch: 0, fieldMismatch: {}, castCompared: 0, castMismatch: 0, castLate: 0, lateInputs: 0, corrections: 0, unexplained: 0 };
    F.forEach(function (k) { stats.fieldMismatch[k] = 0; });
    var others = [];         // 其他座位最近一次補丁（迷你面板用）
    var sim;
    var me = function () { return sim.sides[my]; };

    function applyCast(c, gt) {
      var ev = sim.match.cast(c.from, c.to, c.id, gt, c.lane);
      ev.forEach(function (e) { if (e.type === 'cast' && e.to === my && !e.reflected) (localRes[e.from + ':' + e.to + ':' + e.id] = localRes[e.from + ':' + e.to + ':' + e.id] || []).push(e.result); });
    }
    // 伺服器結算「我施放的牌」才會產生的能量變化（被抵抗退一半、STEAL 命中 +25），副本沒有對方的狀態，無法預測；
    // 補丁的能量差額剛好等於這些已知結果時算「可解釋」，其餘才算「無法解釋」的不一致。
    var own = [];            // 伺服器回報的我方施法結果：{ id, result }
    function expectedEnergy(c) {
      if (c.result === 'resisted') return Math.floor(BA.CONFIG.abil[c.id].cost / 2);
      if (c.result === 'hit' && c.id === 'STEAL') return 25;
      return 0;
    }
    function explainEnergy(from, to) { // 本機值 from、伺服器值 to；能量上限 100
      var sum = 0;
      for (var j = 0; j < own.length; j++) { sum += expectedEnergy(own[j]); if (to !== from && Math.min(100, from + sum) === to) { own.splice(0, j + 1); return true; } }
      return false;
    }
    function comparePatch(p) {
      stats.patches++;
      var h = hist[Math.round(p.T / GRID)], S = me(), bad = false, hard = false;
      F.forEach(function (k) {
        if (h[k] === p[k]) return;
        bad = true; stats.fieldMismatch[k]++;
        var d = p[k] - h[k];
        if (!(k === 'energy' && explainEnergy(h[k], p[k]))) {
          hard = true;
          if ((stats.patchLog = stats.patchLog || []).length < 20) stats.patchLog.push({ T: p.T, field: k, local: h[k], server: p[k] }); // 除錯用：前 20 筆無法解釋的不一致
        }
        // 把差額加回本機（保留預測，向伺服器收斂）；歷史也同步，否則同一個差會被重複計數。能量上限 100
        var cap = k === 'energy' ? 100 : Infinity;
        S[k] = Math.min(cap, S[k] + d);
        for (var g = Math.round(p.T / GRID); g < hist.length; g++) hist[g][k] = Math.min(cap, hist[g][k] + d);
      });
      if (bad) { stats.patchMismatch++; stats.corrections++; }
      if (hard) stats.unexplained++;
    }

    sim = BA.createOnlineSim({
      chartId: o.chartId, seed: o.seed, loadouts: o.loadouts,
      hooks: {
        afterInput: function (seat, act) {
          if (seat !== my) return;
          var S = me();
          if (S.castQ && !held) { held = { id: S.castQ.id, at: S.castQ.at }; S.castQ.at = Infinity; }
        },
        afterGrid: function (g, gt) {
          var S = me(), eps = 1e-9;
          if (held && gt + eps >= held.at * sim.stepSec) { S.castQ = null; held = null; }
          // 到期的施法依 (生效步, 施法者座位) 結算——伺服器每次推進依座位順序處理各席的排隊施法
          var due = casts.filter(function (c) { return gt + eps >= c.at * sim.stepSec; });
          if (due.length) {
            casts = casts.filter(function (c) { return due.indexOf(c) < 0; });
            due.sort(function (a, b) { return a.at - b.at || a.from - b.from; });
            due.forEach(function (c) { if (gt - c.at * sim.stepSec > GRID * 2) stats.castLate++; applyCast(c, gt); });
          }
          var rec = {}; F.forEach(function (k) { rec[k] = S[k]; });
          hist[g] = rec;
          while (patches.length && Math.round(patches[0].T / GRID) <= g) comparePatch(patches.shift());
        },
      },
    });
    return {
      sim: sim, stats: stats, others: others, seat: my,
      // 玩家按鍵：回傳要送給伺服器的 { t, a }（t 一定晚於已處理的格點）
      press: function (songT, act) {
        var a = BA.cleanAct(act);
        if (!a) return null;
        var t = Math.max(songT, sim.time + GRID * 2);
        sim.feed(my, t, a);
        return { t: t, a: a };
      },
      runTo: function (T) { return sim.runTo(T); },
      // 伺服器訊息：castQueued／cast／seat／late
      onServer: function (m) {
        if (m.type === 'ev') m = m.e;
        if (m.type === 'castQueued' && m.to === my && m.from !== my) casts.push({ from: m.from, to: m.to, id: m.id, at: m.at, lane: m.lane });
        else if (m.type === 'cast' && m.from === my && !m.reflected) own.push({ id: m.id, result: m.result });
        else if (m.type === 'cast' && m.to === my && !m.reflected && m.from !== my) {
          var q = localRes[m.from + ':' + m.to + ':' + m.id];
          if (q && q.length) { stats.castCompared++; var lr = q.shift(); if (lr !== m.result) { stats.castMismatch++; (stats.castLog = stats.castLog || []).push({ from: m.from, id: m.id, server: m.result, local: lr }); } }
        } else if (m.type === 'seat') {
          if (m.i === my) { if (typeof m.T === 'number') patches.push(m); } else others[m.i] = m;
        } else if (m.type === 'late') stats.lateInputs++;
      },
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
