// Beat Attack v0.6 — 公平發牌（BA.createDealer）：法則保底 + 雙方鏡像牌堆。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出同一物件（tests/deal.test.mjs、tools/sim-nova.mjs 共用）。
//
// 設計（docs/design/balance-v0.4.md §11）：
//   - 每局一個種子（seed）。由種子分出三條獨立亂數流：deck（牌堆）、behave（NOVA 行為／鎖軌選軌）、cosmetic（換位、視角等表演）。
//     發牌路徑不使用 Math.random，同一種子 → 同一副牌。
//   - 牌堆以「軌道 × 第 k 張」為索引惰性產生並快取：玩家與 NOVA 讀到同一張「基礎牌」（數字、顏色、圖騰、陷阱、特效、能力卡）。
//   - 干擾（偽訊號）只是單邊的「覆蓋層」：view() 複製基礎牌再偽裝，絕不修改共用牌堆。
//   - 法則保底：連續 pityDeals 張（跨軌合計）沒有真正的法則目標 → 下一張強制成為目標；
//     法則切換後 openDeals 張內必出第一張目標；距上一張目標 floorSteps 步（1.5 小節）也強制；
//     第一張真目標出現前不出「長得像法則」的陷阱。
//   - 陷阱上限：任兩張陷阱之間至少隔 trapGap − 1 張（＝每 trapGap 張最多 1 張）；同一軌不連續兩張陷阱。
//     偽訊號覆蓋不受上限限制，但會計入（覆蓋生效的那一張視同陷阱，並暫停牌堆自然陷阱）。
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
  function isTwin(c, p) { return !!p && (c.num === p.num || c.sym === p.sym); }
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
    var rng = { deck: deck, behave: mulberry32(mix(seed ^ 0xB5297A4D)), cosmetic: mulberry32(mix(seed ^ 0x68E31DA4)) };
    var ri = function (a, b) { return a + Math.floor(deck() * (b - a + 1)); };
    var pick = function (arr) { return arr[Math.floor(deck() * arr.length)]; };

    var piles = {};          // trackId -> [base cards]
    var law = null;          // 目前法則 key（null＝雙生即拍）
    var win = { dry: 0, hits: 0, lastStep: 0, id: 0 };
    var sinceTrap = 1e9;     // 距上一張陷阱（含偽訊號覆蓋）的張數
    var log = [];            // 產生順序紀錄（測試／模擬統計用）

    function pile(id) { return piles[id] || (piles[id] = []); }
    function last(id) { var p = pile(id); return p.length ? p[p.length - 1] : null; }
    function ruleHit(c, p) {
      if (c.trap) return false;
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
      else if (specials && r < cfg.resRate + cfg.fxRate) c.fx = pick(['SWAP', 'LINK', 'SHIFT']);
      else if (specials && r < cfg.resRate + cfg.fxRate + cfg.fx2Rate) c.fx = pick(['DOUBLE', 'REST']);
    }
    function biasHarmony(c, trackId, activeIds) {
      var others = (activeIds || []).filter(function (id) { return id !== trackId; }).map(last);
      if (others.length < 1 || others.some(function (o) { return !o; })) return false;
      var need = 10 - others.reduce(function (s, o) { return s + o.num; }, 0);
      var sameCol = others.every(function (o) { return o.color === others[0].color; });
      if (need >= 1 && need <= 9 && (deck() < 0.6 || !sameCol)) { c.num = need; return true; }
      if (sameCol) { c.color = others[0].color; return true; }
      return false;
    }
    function canForce(p) { return law ? (law !== 'PAIR10' || !!p) : !!p; }
    function forceTarget(c, p) {
      if (law) LAWS[law].make(c, p);
      else if (deck() < 0.5) c.num = p.num; else c.sym = p.sym;
    }

    // 產生第 k 張（k 必須是下一張）。ctx：{ step, linked, activeIds, specials, drop, dropChance, fakeActive }
    function generate(trackId, ctx) {
      var p = last(trackId);
      var L = law ? LAWS[law] : null;
      var c = { num: ri(1, 9), color: pick(COLORS), sym: pick(SYMS), trap: false, fx: null };
      var why = null;
      var step = ctx.step || 0;
      if (ctx.drop || (ctx.dropChance && deck() < ctx.dropChance)) {
        c.fx = 'ABL';
        c.abl = opts.ablPicker ? opts.ablPicker(deck) : null;
        why = 'drop';
      } else {
        var force = null;
        if (canForce(p)) {
          if (law && win.hits === 0 && win.dry >= cfg.openDeals - 1) force = 'open';
          else if (win.dry >= cfg.pityDeals) force = 'pity';
          else if (step - win.lastStep >= cfg.floorSteps) force = 'floor';
        }
        if (force) { forceTarget(c, p); maybeSpecial(c, ctx.specials); why = force; }
        else if (ctx.linked && deck() < cfg.linkBias && biasHarmony(c, trackId, ctx.activeIds)) { maybeSpecial(c, ctx.specials); why = 'link'; }
        else {
          var r = deck();
          var t1 = cfg.twinRate, t2 = t1 + (L ? cfg.ruleRate : 0), t3 = t2 + cfg.trapRate;
          var trapOk = !ctx.fakeActive && sinceTrap >= cfg.trapGap - 1 && !(p && p.trap);
          if (p && r < t1) { if (deck() < 0.5) c.num = p.num; else c.sym = p.sym; why = 'twin'; }
          else if (L && r < t2) { L.make(c, p); why = 'rule'; }
          else if (p && r < t3 && trapOk) {
            c.trap = true; why = 'trap';
            if (L && win.hits > 0 && deck() < cfg.lookalikeShare) { L.make(c, p); c.look = 'rule'; }
            else {
              // 雙生偽裝（同數字或同圖騰）。第一張真目標出現前，偽裝不得碰巧也符合法則。
              var bySym = deck() < 0.5;
              for (var j = 0; j < 40; j++) {
                if (bySym) c.sym = p.sym; else c.num = p.num;
                if (!(L && win.hits === 0 && L.test(c, p))) break;
                bySym = !bySym; c.num = ri(1, 9); c.sym = pick(SYMS);
              }
              c.look = 'twin';
            }
          } else {
            for (var i = 0; i < 40 && (isTwin(c, p) || (L && L.test(c, p))); i++) { c.num = ri(1, 9); c.sym = pick(SYMS); }
            why = 'plain';
          }
          if (!c.trap) maybeSpecial(c, ctx.specials);
        }
      }
      var hit = ruleHit(c, p);
      if (hit) { win.dry = 0; win.hits++; win.lastStep = step; } else win.dry++;
      if (c.trap || ctx.fakeActive) sinceTrap = 0; else sinceTrap++;
      c.why = why;
      pile(trackId).push(c);
      log.push({ trackId: trackId, k: pile(trackId).length - 1, step: step, law: law, win: win.id, card: c, ruleHit: hit, fake: !!ctx.fakeActive });
      return c;
    }

    // 取得某軌第 k 張基礎牌（必要時依序產生）。基礎牌由雙方共用，請勿修改；要改外觀請用 view()。
    function card(trackId, k, ctx) {
      var p = pile(trackId);
      while (p.length <= k) generate(trackId, ctx || {});
      return p[k];
    }

    // 單邊視圖：複製基礎牌；fake 時套上偽訊號覆蓋（陷阱偽裝），以 (seed, side, track, k) 衍生的獨立亂數決定外觀。
    // 能力卡不會被覆蓋（避免偽訊號吃掉玩家的掉落）。
    function view(base, prevView, side, trackId, k, fake) {
      var v = { num: base.num, color: base.color, sym: base.sym, trap: base.trap, fx: base.fx, slapped: false, base: base, side: side, k: k };
      if (base.abl) v.abl = base.abl;
      if (fake && base.fx !== 'ABL') {
        var h = mulberry32(mix(seed ^ mix(strCode(side) ^ mix(strCode(trackId) ^ mix(k + 1)))));
        var L = law ? LAWS[law] : null;
        v.trap = true; v.fx = null; v.overlay = 'FAKE';
        if (L && win.hits > 0 && h() < cfg.lookalikeShare) L.make(v, prevView);
        else if (prevView && h() < 0.5) v.num = prevView.num;
        else if (prevView) v.sym = prevView.sym;
      }
      return v;
    }

    return {
      seed: seed, cfg: cfg, rng: rng,
      setRule: setRule, card: card, view: view,
      get law() { return law; },
      count: function (trackId) { return pile(trackId).length; },
      log: log,
    };
  }

  BA.COLORS = COLORS;
  BA.SYMS = SYMS;
  BA.LAWS = LAWS;
  BA.DEAL_DEFAULTS = DEFAULTS;
  BA.mulberry32 = mulberry32;
  BA.parseSeed = parseSeed;
  BA.createDealer = createDealer;

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
