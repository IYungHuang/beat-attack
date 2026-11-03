// Beat Attack v0.6 — 公平發牌（BA.buildDeck / BA.createDealer）：法則保底 + 雙方鏡像牌堆。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出同一物件（tests/deal.test.mjs、tools/sim-nova.mjs 共用）。
//
// 設計（docs/design/balance-v0.4.md §11）：
//   - 每局一個種子（seed）。牌堆（deck）由種子獨立決定；NOVA 行為／鎖軌選軌／換位等其他隨機一律用 BA.eventRng(seed, kind, a, b)
//     由「事件」衍生（與呼叫順序、畫面幀時機無關）。發牌路徑不使用 Math.random，同一種子 → 同一副牌。
//   - W6a：BA.buildDeck 開局依「落牌計畫」（BA.planDeals 的 list）一次產生整副牌，以「軌道 × 步」為鍵；ctx 只看譜面靜態資料
//     （連線小節、該段軌道、specials、掉落小節），與玩家行為完全無關。玩家與 NOVA 讀到同一張「基礎牌」（數字、顏色、圖騰、陷阱、特效、能力卡）。
//   - 干擾（偽訊號）只是單邊的「覆蓋層」：view() 複製基礎牌再偽裝，絕不修改共用牌堆，也不影響後續牌。
//   - 法則保底：連續 pityDeals 張（跨軌合計）沒有真正的法則目標 → 下一張強制成為目標；
//     法則切換後 openDeals 張內必出第一張目標；距上一張目標 floorSteps 步（1.5 小節）也強制；
//     第一張真目標出現前不出「長得像法則」的陷阱。
//   - 陷阱上限：任兩張陷阱之間至少隔 trapGap − 1 張（＝每 trapGap 張最多 1 張）；同一軌不連續兩張陷阱。
//     （W6a：偽訊號覆蓋不再影響牌堆的陷阱計數。）
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  var COLORS = ['RED', 'CYAN', 'GOLD'];
  var SYMS = ['★', '◆', '●', '▲', '✚'];
  var LAWS = {
    SEVEN:  { text: '見【7】即拍', test: function (c) { return c.num === 7; }, make: function (c) { c.num = 7; } },
    STAR:   { text: '見【★】即拍', test: function (c) { return c.sym === '★'; }, make: function (c) { c.sym = '★'; } },
    PAIR10: { text: '與殘影相加 = 10 即拍', test: function (c, p) { return !!p && c.num + p.num === 10; }, make: function (c, p) { if (p) c.num = 10 - p.num; } },
    THREE:  { text: '見【3】即拍', test: function (c) { return c.num === 3; }, make: function (c) { c.num = 3; } },
  };
  var DEFAULTS = {
    twinRate: 0.16, ruleRate: 0.06, trapRate: 0.08, lookalikeShare: 0.20,
    pityDeals: 7, openDeals: 4, floorSteps: 24, trapGap: 5,
    linkBias: 0.34, resRate: 0.06, fxRate: 0.055, fx2Rate: 0.035,
    jokerRate: 0.0625,
    noiseShare: 0.5, // W16a：NOISE 一軌內被換圖騰的牌比例（顯示層，不影響判定）
  };

  // mulberry32：32-bit 種子的小型 PRNG（回傳 [0,1)）。
  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // 32-bit 整數混合（splitmix 風格），用來由主種子衍生各亂數流與覆蓋層的種子。
  function mix(x) {
    x = (x ^ (x >>> 16)) >>> 0; x = Math.imul(x, 0x7feb352d) >>> 0;
    x = (x ^ (x >>> 15)) >>> 0; x = Math.imul(x, 0x846ca68b) >>> 0;
    return (x ^ (x >>> 16)) >>> 0;
  }
  function strCode(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; }
  function isTwin(c, p) { return !!p && !c.joker && !p.joker && (c.num === p.num || c.sym === p.sym); }
  // 種子正規化：接受數字或數字字串（?seed=123）；其他回傳 null。
  function parseSeed(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = Number(v);
    if (!isFinite(n) || n < 0 || Math.floor(n) !== n) return null;
    return n >>> 0;
  }

  function createDealer(opts) {
    opts = opts || {};
    var cfg = {};
    var src = opts.cfg || (BA.CONFIG && BA.CONFIG.deal) || {};
    Object.keys(DEFAULTS).forEach(function (k) { cfg[k] = src[k] !== undefined ? src[k] : DEFAULTS[k]; });
    var seed = parseSeed(opts.seed);
    if (seed === null) seed = 1;
    var deck = mulberry32(mix(seed ^ 0x2545F491));
    var ri = function (a, b) { return a + Math.floor(deck() * (b - a + 1)); };
    var pick = function (arr) { return arr[Math.floor(deck() * arr.length)]; };

    var piles = {};          // trackId -> [base cards]
    var law = null;          // 目前法則 key（null＝雙生即拍）
    var win = { dry: 0, hits: 0, lastStep: 0, id: 0 };
    var laneHits = {}, deferN = 0, laneKey = ''; // 節奏模式 v2：各軌累計目標數、保底已延次數（opts.spread）
    var sinceTrap = 1e9;     // 距上一張陷阱的張數
    var log = [];            // 產生順序紀錄（測試／模擬統計用）

    function pile(id) { return piles[id] || (piles[id] = []); }
    function last(id) { var p = pile(id); return p.length ? p[p.length - 1] : null; }
    function ruleHit(c, p) {
      if (c.trap || c.joker) return false;
      if (law === 'PAIR10' && p && p.joker) return false;
      return law ? LAWS[law].test(c, p) : isTwin(c, p);
    }

    function setRule(key, step) {
      key = key || null;
      if (key === law && win.id) return;
      law = key;
      win = { dry: 0, hits: 0, lastStep: step || 0, id: win.id + 1 };
    }

    function maybeSpecial(c, specials) {
      var r = deck();
      if (r < cfg.resRate) c.fx = 'RES';
      else if (specials && r < cfg.resRate + cfg.fxRate) c.fx = pick(opts.noSwap ? ['LINK', 'LINK', 'SHIFT'] : ['SWAP', 'LINK', 'SHIFT']); // 換位等級 0：抽到換位改成連線（同一次抽籤，其他牌不變）
      else if (specials && r < cfg.resRate + cfg.fxRate + cfg.fx2Rate) c.fx = pick(['DOUBLE', 'REST']);
    }
    function biasHarmony(c, trackId, activeIds) {
      var others = (activeIds || []).filter(function (id) { return id !== trackId; }).map(last);
      if (others.length < 1 || others.some(function (o) { return !o; })) return false;
      if (others.some(function (o) { return o.joker; })) return false; // 鬼牌不參與數字／同色偏誤
      var sum = others.reduce(function (s, o) { return s + o.num; }, 0);
      var targets = (activeIds || []).length === 4 ? [10, 20] : [10];
      var need = null;
      targets.forEach(function (t) { var d = t - sum; if (need === null && d >= 1 && d <= 9) need = d; });
      var sameCol = others.every(function (o) { return o.color === others[0].color; });
      if (need !== null && (deck() < 0.6 || !sameCol)) { c.num = need; return true; }
      if (sameCol) { c.color = others[0].color; return true; }
      return false;
    }
    function canForce(p) {
      if (p && p.joker) return !!(law && law !== 'PAIR10'); // 鬼牌殘影不能做雙生／PAIR10 的基準
      return law ? (law !== 'PAIR10' || !!p) : !!p;
    }
    function forceTarget(c, p) {
      if (law) LAWS[law].make(c, p);
      else if (deck() < 0.5) c.num = p.num; else c.sym = p.sym;
    }

    // 產生該軌下一張。ctx：{ step, linked, activeIds, specials, drop, dropChance }
    function generate(trackId, ctx) {
      var p = last(trackId);
      var L = law ? LAWS[law] : null;
      if (p && p.joker && law === 'PAIR10') L = null; // 鬼牌殘影沒有點數，PAIR10 這張不生成目標
      var c = { num: ri(1, 9), color: pick(COLORS), sym: pick(SYMS), trap: false, fx: null, joker: false };
      var why = null;
      var step = ctx.step || 0;
      var isDrop = ctx.drop || (ctx.dropChance && deck() < ctx.dropChance);
      // 法則保底優先於鬼牌：鬼牌不能吃掉必出的法則目標（open／pity／floor）。
      var force = null;
      if (canForce(p)) {
        if (law && win.hits === 0 && win.dry >= cfg.openDeals - 1) force = 'open';
        else if (win.dry >= cfg.pityDeals) force = 'pity';
        else if (step - win.lastStep >= cfg.floorSteps) force = 'floor';
        // 節奏模式 v2（opts.spread，製作人 2026-11-03）：規律輪流時保底會固定落在同一軌（1.5 小節＝3 張後＝同一軌），目標全擠在一軌。
        // 保底只給「目前目標最少」的開放軌：輪到目標較多的軌就延到下一張，最多延（開放軌數 − 1）次。不取亂數，其他抽取順序不變。
        if (opts.spread) { var ak = (ctx.activeIds || []).join(''); if (ak !== laneKey) { laneKey = ak; laneHits = {}; deferN = 0; } } // 開放的軌一變就重新計（新開的軌不會一直被補）
        if (force && opts.spread) {
          var act = (ctx.activeIds || []).filter(function (id) { return id !== trackId; });
          var mine = laneHits[trackId] || 0, least = Math.min.apply(null, act.map(function (id) { return laneHits[id] || 0; }).concat([mine]));
          if (mine > least && deferN < act.length) { force = null; deferN++; } else deferN = 0;
        }
      }
      if (isDrop) {
        c.fx = 'ABL';
        c.abl = opts.ablPicker ? opts.ablPicker(deck) : null;
        why = 'drop';
      } else if (force) {
        forceTarget(c, p); maybeSpecial(c, ctx.specials); why = force;
      } else if (law !== 'PAIR10' && deck() < cfg.jokerRate) {
        // PAIR10 的目標依賴殘影點數；鬼牌殘影（0）會讓目標無法成立，因此該段不生成鬼牌。
        c.joker = true; c.num = 0; c.color = 'JOKER'; c.sym = '★'; why = 'joker';
      } else if (ctx.linked && deck() < cfg.linkBias && biasHarmony(c, trackId, ctx.activeIds)) {
        maybeSpecial(c, ctx.specials); why = 'link';
      } else {
        var r = deck();
        var t1 = cfg.twinRate, t2 = t1 + (L ? cfg.ruleRate : 0), t3 = t2 + cfg.trapRate;
        var trapOk = sinceTrap >= cfg.trapGap - 1 && !(p && p.trap);
        // 鬼牌沒有可複製的點數（num=0 是內部哨兵）。雙生／陷阱偽裝都只能拿一般牌當底；
        // 否則前一張是鬼牌時會產生一張「0 點」的正常牌或陷阱牌。
        var baseP = p && !p.joker ? p : null;
        if (baseP && r < t1) { if (deck() < 0.5) c.num = baseP.num; else c.sym = baseP.sym; why = 'twin'; }
        else if (L && r < t2) { L.make(c, p); why = 'rule'; }
        else if (p && r < t3 && trapOk) {
          c.trap = true; why = 'trap';
          if (baseP && L && win.hits > 0 && deck() < cfg.lookalikeShare) { L.make(c, baseP); c.look = 'rule'; }
          else if (baseP) {
            // 雙生偽裝（同數字或同圖騰）。第一張真目標出現前，偽裝不得碰巧也符合法則。
            var bySym = deck() < 0.5;
            for (var j = 0; j < 40; j++) {
              if (bySym) c.sym = baseP.sym; else c.num = baseP.num;
              if (!(L && win.hits === 0 && L.test(c, baseP))) break;
              bySym = !bySym; c.num = ri(1, 9); c.sym = pick(SYMS);
            }
            c.look = 'twin';
          } else {
            c.look = 'random'; // 鬼牌殘影不提供數字／圖騰可偽裝
            // 仍要遵守「第一張真目標出現前，陷阱不得碰巧符合法則」。
            for (var k = 0; k < 40 && L && win.hits === 0 && L.test(c, p); k++) { c.num = ri(1, 9); c.sym = pick(SYMS); }
          }
        } else {
          for (var i = 0; i < 40 && (isTwin(c, p) || (L && L.test(c, p))); i++) { c.num = ri(1, 9); c.sym = pick(SYMS); }
          why = 'plain';
        }
        if (!c.trap) maybeSpecial(c, ctx.specials);
      }
      var hit = ruleHit(c, p);
      if (hit) { win.dry = 0; win.hits++; win.lastStep = step; if (opts.spread) { laneHits[trackId] = (laneHits[trackId] || 0) + 1; deferN = 0; } } else win.dry++;
      if (c.trap) sinceTrap = 0; else sinceTrap++;
      c.why = why;
      pile(trackId).push(c);
      log.push({ trackId: trackId, k: pile(trackId).length - 1, step: step, law: law, win: win.id, card: c, ruleHit: hit });
      return c;
    }

    // 取得某軌第 k 張基礎牌（必要時依序產生）。基礎牌由雙方共用，請勿修改；要改外觀請用 view()。
    function card(trackId, k, ctx) {
      var p = pile(trackId);
      while (p.length <= k) generate(trackId, ctx || {});
      return p[k];
    }

    return {
      seed: seed, cfg: cfg,
      setRule: setRule, card: card,
      get law() { return law; },
      get hits() { return win.hits; },
      count: function (trackId) { return pile(trackId).length; },
      log: log,
    };
  }

  // 事件衍生亂數：以 (seed, kind, a, b) 為種子的獨立 mulberry32 流。NOVA 行為、鎖軌選軌、換位／視角偏轉都走這裡，
  // 結果只取決於「哪個事件」，不取決於其他呼叫的順序或畫面幀時機。同一事件需要多個亂數時，從同一個流依序取。
  function eventRng(seed, kind, a, b) {
    return mulberry32(mix(((seed >>> 0) ^ mix(strCode(kind) ^ mix(((a || 0) >>> 0) ^ mix((b || 0) >>> 0)))) >>> 0));
  }

  // W6a：開局一次產生整副牌。
  // opts：{ seed, chart, slots, cfg, dropChance, ablPicker, jokerRate }
  //   slots＝[{id, step}]，依 (step, A→S→D→F) 排序（BA.planDeals(...).list；與 scheduleStep 的發牌順序相同）。
  //   dropChance＝每張牌掉能力卡的機率（對戰 CONFIG.dropChance，其他 0）；chart 小節的 dropAt 仍會保證掉一張。
  //   jokerRate（W18b §9）＝覆寫鬼牌機率（躁動場景 BA.sceneJokerRate(meta)）；省略／undefined＝cfg.jokerRate，牌堆與以前逐張相同。
  // 回傳 { seed, cfg, cardAt, nextSlotAfter, view, log, size }。
  function buildDeck(opts) {
    opts = opts || {};
    var dcfg = opts.cfg;
    if (opts.jokerRate != null) { // 只在有覆寫時合併一份新 cfg；其他欄位照原來的來源
      var src0 = opts.cfg || (BA.CONFIG && BA.CONFIG.deal) || {};
      dcfg = {}; Object.keys(src0).forEach(function (k) { dcfg[k] = src0[k]; });
      dcfg.jokerRate = opts.jokerRate;
    }
    var chart = opts.chart || { sections: [] };
    var d = createDealer({ seed: opts.seed, cfg: dcfg, ablPicker: opts.ablPicker, noSwap: !!opts.noSwap, spread: !!chart.rhythmSpread });
    var seed = d.seed, cfg = d.cfg;
    var slots = opts.slots || [];
    var secs = [], b = 0;
    (chart.sections || []).forEach(function (s) { secs.push({ sec: s, start: b, end: b + s.bars }); b += s.bars; });
    function secOfBar(bar) {
      for (var i = secs.length - 1; i >= 0; i--) if (bar >= secs[i].start) return secs[i];
      return secs[0] || null;
    }
    function idsOf(sec) { return Array.isArray(sec.tracks) ? sec.tracks.slice() : String(sec.tracks || '').split(''); }

    var cards = {};            // 'A:123' -> 基礎牌
    var meta = new Map();      // 基礎牌 -> { law, hits }（產生當下的法則與窗口命中數，view() 的偽訊號覆蓋用）
    var steps = {};            // 軌 -> 計畫落點步（升冪）
    var dropBars = secs.filter(function (s) { return s.sec.dropAt !== undefined; }).map(function (s) { return s.start + s.sec.dropAt; });
    var dropIdx = 0, dropPending = false, si = 0;
    d.setRule(null, 0);

    slots.forEach(function (sl) {
      var bar = sl.step >> 4;
      // 段落事件在同一步的 deal 之前（scheduleStep）：依序進入起點 <= 此步的段落
      while (si < secs.length && secs[si].start * 16 <= sl.step) { d.setRule(secs[si].sec.law, secs[si].start * 16); si++; }
      // onBar 在該小節 s===0 設 dropPending；第一張產生出 ABL 的落點清掉
      while (dropIdx < dropBars.length && dropBars[dropIdx] <= bar) { dropPending = true; dropIdx++; }
      var sc = secOfBar(bar), sec = sc.sec;
      var ctx = { step: sl.step, linked: !!sec.link && (bar - sc.start) % 2 === 1, activeIds: idsOf(sec),
        specials: !!sec.specials, drop: dropPending, dropChance: opts.dropChance || 0 };
      var c = d.card(sl.id, d.count(sl.id), ctx);
      if (ctx.drop && c.fx === 'ABL') dropPending = false;
      cards[sl.id + ':' + sl.step] = c;
      meta.set(c, { law: d.law, hits: d.hits });
      (steps[sl.id] || (steps[sl.id] = [])).push(sl.step);
    });

    function cardAt(track, step) { return cards[track + ':' + step] || null; }

    // 該軌下一個計畫落點的步（給預知用）；沒有則回傳 null。
    function nextSlotAfter(track, step) {
      var a = steps[track] || [];
      for (var i = 0; i < a.length; i++) if (a[i] > step) return a[i];
      return null;
    }


    // 單邊視圖：複製基礎牌；fake 時套上偽訊號覆蓋（陷阱偽裝），以 (seed, side, track, step) 衍生的獨立亂數決定外觀。
    // 能力卡不會被覆蓋（避免偽訊號吃掉玩家的掉落）。
    // noise（W16a）：雜訊只改「顯示用」的圖騰（maskSym），不改 sym／num／trap，判定與法則比對仍看真牌。
    function view(base, prevView, side, track, step, fake, noise) {
      var v = { num: base.num, color: base.color, sym: base.sym, trap: base.trap, fx: base.fx, joker: !!base.joker, slapped: false, base: base, side: side, step: step };
      if (base.abl) v.abl = base.abl;
      if (noise && !fake && base.fx !== 'ABL' && !base.joker) {
        var nh = mulberry32(mix(seed ^ mix(strCode(side) ^ mix(strCode(track) ^ mix(step + 7)))));
        if (nh() < (cfg.noiseShare || 0)) {
          var others = SYMS.filter(function (s) { return s !== base.sym; });
          v.maskSym = others[Math.floor(nh() * others.length)];
          v.overlay = 'NOISE';
        }
      }
      if (fake && base.fx !== 'ABL' && !base.joker) { // 鬼牌不套偽訊號，避免被誤認成陷阱
        var h = mulberry32(mix(seed ^ mix(strCode(side) ^ mix(strCode(track) ^ mix(step + 1)))));
        var m = meta.get(base) || { law: null, hits: 0 };
        var L = m.law ? LAWS[m.law] : null;
        // 鬼牌殘影同樣不能當偽裝底：它的 num=0 不是可顯示／可比對的牌值。
        var pv = prevView && !prevView.joker ? prevView : null;
        v.trap = true; v.fx = null; v.overlay = 'FAKE';
        if (pv && L && m.hits > 0 && h() < cfg.lookalikeShare) L.make(v, pv);
        else if (pv && h() < 0.5) v.num = pv.num;
        else if (pv) v.sym = pv.sym;
      }
      return v;
    }

    return { seed: seed, cfg: cfg, cardAt: cardAt, nextSlotAfter: nextSlotAfter, view: view, log: d.log, size: slots.length };
  }

  BA.COLORS = COLORS;
  BA.SYMS = SYMS;
  BA.LAWS = LAWS;
  BA.DEAL_DEFAULTS = DEFAULTS;
  BA.mulberry32 = mulberry32;
  BA.parseSeed = parseSeed;
  BA.createDealer = createDealer;
  BA.buildDeck = buildDeck;
  BA.eventRng = eventRng;
  BA.mix = mix;
  BA.strCode = strCode;

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
