// Beat Attack — 對局引擎核心（W6b）：Match{ world, sides[] }，只吃輸入與音訊時間、只吐事件。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出同一物件。不碰 document／audio／window。
// 依賴：BA.CONFIG、BA.LAWS、BA.eventRng、BA.judgeReaction、BA.layerLevel（src/config.js、deal.js、judge.js、layers.js）；BA.cardEffect 選用（src/progression.js，未載入時用 Lv1 數值）。
//
// W6b 只搬家、不改規則：本檔的函式與 index.html（main @ e1a7a40）的同名函式逐行對應，運算順序與亂數鍵都不變，
// 對局黃金向量（tests/browser/match-golden.mjs）逐位元一致。見 docs/construction/w6b-guidance.md。
// - 時間一律是「絕對音訊時刻」（與 index.html 的 clockNow() 相同），不是 songTime（W6f 才改）。
// - W6c：NOVA 是 sides[1]（kind 'ai'），由 src/engine/novaAi.js 的控制器產生 input(1, …)；規則差異在 side.rules。
// - 事件同步發出（match.on），順序＝原本 DOM／音效呼叫的順序。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  var TRACK_IDS = ['A', 'S', 'D', 'F'];
  var TRACK_CODE = { A: 1, S: 2, D: 3, F: 4 };

  function newSide(loadout) {
    return {
      kind: 'human', rules: RULES.human, loadout: loadout || [], levels: {}, branches: {},
      score: 0, combo: 0, maxCombo: 0, energy: 40,
      hits: 0, misses: 0, wrongs: 0, traps: 0, harmonies: 0, perfects: 0, goods: 0, lates: 0,
      runDrops: [], harmonyClaimed: false, foreUntil: 0, layerMeter: 0, harmHist: [], linkOffT: -Infinity, castQ: null, immuneUntil: 0, // W6e2：疊層計量（與計分連擊分開）；共鳴寬限的頂牌歷史
      linkUntil: 0, stopUntil: 0, stopReward: false, stopUses: 0, overUntil: 0, doubleBar: { A: -1, S: -1, D: -1, F: -1 }, skipped: 0, // W6e1：個人化效果；W10d：TIMESTOP 已用次數
      fogUntil: 0, lock: null, fakeLeft: 0, shield: false, mirror: false,
      slots: { A: 0, S: 1, D: 2, F: 3 }, shiftUntil: 0, shiftDir: 1, reverseUntil: 0, decoy: false, skim: null, // W10a：版面個人化（SWAP／SHIFT／反轉都只動自己的版面，Q-H1）
      tops: { A: null, S: null, D: null, F: null }, prevs: { A: null, S: null, D: null, F: null }, nexts: { A: null, S: null, D: null, F: null },
    };
  }
  // 規則差異集中在 side.rules（W6c）。玩家照舊吃判定倍率／能力加成；NOVA 是固定的整數計分。
  var RULES = {
    human: { judgeMult: true, abilityMods: true, shieldable: true },
    ai: { judgeMult: false, abilityMods: false, shieldable: false, slapBase: 100, harmBase: 500, harmComboK: 10,
      trapPenalty: 200, wrongPenalty: 100, jokerWrongPenalty: 150, energyGain: { hit: 8, res: 20, harm: 18 }, hitsCountHarmony: false },
  };
  BA.SIDE_RULES = RULES;
  // W16c：同型疊加與共鳴（構築頁／圖鑑讀同一組數字，避免畫面與規則漂移）。
  BA.PET_STACK = 0.75;
  BA.PET_RESONANCE = { offense: 4, guard: 6 };

  // ---- W7a：共鳴判定（3 軌 Σ10；4 軌 Σ10/20；同色）＋鬼牌萬用 ----
  var JOKER_MAX = 9; // 鬼牌可代表的點數上限（本批牌值 1–9；未來加 10/J/Q/K 時改這裡）
  function jokerParts(tops) {
    var js = 0, rest = [];
    tops.forEach(function (c) {
      if (c.joker) { if (!c.slapped) js++; }
      else rest.push(c);
    });
    return { js: js, rest: rest };
  }
  // wild=true：鬼牌可補任意點數／顏色；wild=false：鬼牌當 0 點、無顏色（Tier 1 必要性檢查）。
  function harmEvalEx(tops, nTracks, wild) {
    if (!tops || tops.some(function (c) { return !c; })) return null;
    if (tops.some(function (c) { return c.trap; })) return 'trap';
    if (tops.some(function (c) { return c.banned; })) return 'bad'; // W18b：桌上有 FORBIDDEN 失效牌，湊不出共鳴（設計 §3.3 方案 B）
    if (tops.some(function (c) { return c.joker && c.slapped; })) return 'bad'; // 鬼牌被拍掉＝少一張，不能再補共鳴
    var parts = jokerParts(tops), rest = parts.rest, js = parts.js;
    var sum = rest.reduce(function (s, c) { return s + c.num; }, 0);
    var n = nTracks || tops.length;
    var targets = n === 4 ? [20, 10] : [10];
    var sumOk = wild
      ? targets.some(function (t) { return t - sum >= js && t - sum <= JOKER_MAX * js; })
      : targets.some(function (t) { return t === sum; });
    var sameOk = wild
      ? (rest.length === 0 ? js > 0 : rest.every(function (c) { return c.color === rest[0].color; }))
      : tops.every(function (c) { return !c.joker && c.color === tops[0].color; });
    return sumOk ? 'sum' : sameOk ? 'same' : 'bad';
  }
  // W10a2：鬼牌必要性（Tier 1）——含萬用成立、且鬼牌當空白時不成立＝鬼牌是缺口。玩家 slap 與 NOVA／playerAi 共用。
  function jokerNeeded(info) {
    return !!info && (info.kind === 'sum' || info.kind === 'same') && !(info.blank === 'sum' || info.blank === 'same');
  }
  BA.jokerNeeded = jokerNeeded;
  // 每場次數上限（CONFIG.abil[id].maxUses）的計數欄位。欄位名沿用 W10d 的 stopUses（改名會讓狀態快照與雙人 golden 改變）；
  // 之後別張卡加上限時在這裡加一行。引擎、playerAi、畫面都用 BA.abilUses 讀次數。
  var USE_KEYS = { TIMESTOP: 'stopUses' };
  BA.abilUses = function (S, id) { var k = USE_KEYS[id]; return k && S ? (S[k] || 0) : 0; };
  BA.abilSpent = function (S, id) { var a = BA.CONFIG.abil[id]; return !!(a && a.maxUses && USE_KEYS[id]) && BA.abilUses(S, id) >= a.maxUses; };
  // W18a 悍馬燻煙：side.smoke = { ids, until }（只在被燻時設定）。煙不算控制（不進 controlledAt）。novaAi／playerAi／index.html 共用。
  BA.sceneSmokeAt = function (S, id, st) { return !!S.smoke && st < S.smoke.until && S.smoke.ids.indexOf(id) >= 0; };
  BA.sceneSmokeLive = function (S, st) { return !!S.smoke && st < S.smoke.until && S.smoke.ids.length > 0; };
  function harmonyInfoFor(tops, nTracks) {
    if (!tops || tops.some(function (c) { return !c; })) return null;
    var kind = harmEvalEx(tops, nTracks, true);
    if (kind === null) return null;
    if (kind === 'trap') return { kind: 'trap', blank: 'trap', target: null, jokers: 0, sum: 0 };
    var parts = jokerParts(tops), sum = parts.rest.reduce(function (s, c) { return s + c.num; }, 0);
    var n = nTracks || tops.length, targets = n === 4 ? [20, 10] : [10], target = null;
    if (kind === 'sum') targets.forEach(function (t) {
      var d = t - sum;
      if (target === null && d >= parts.js && d <= JOKER_MAX * parts.js) target = t;
    });
    return { kind: kind, blank: harmEvalEx(tops, nTracks, false), target: target, jokers: parts.js, sum: sum };
  }

  // NOVA（sides[1]）：沒有對手時也建立，on＝false（Q-C3）。ai＝控制器參數（難度），由 index 每局帶入。
  function newAiSide(ai) {
    return {
      kind: 'ai', on: false, rules: RULES.ai,
      ai: ai || { skill: 0.78, castChance: 0.35, delayMin: 0.25, delayMax: 0.65, harmChance: undefined },
      score: 0, combo: 0, maxCombo: 0, energy: 40, hits: 0, lates: 0, harmonies: 0,
      linkUntil: 0, linkedVis: false, doubleBar: { A: -1, S: -1, D: -1, F: -1 }, harmHist: [], immuneUntil: 0,
      slots: { A: 0, S: 1, D: 2, F: 3 }, shiftUntil: 0, shiftDir: 1, reverseUntil: 0, skim: null, // W10a：NOVA 沒有畫面，欄位只為對稱（反轉的 NOVA 效果看 reverseUntil）
      tops: {}, prevs: {}, fogUntil: 0, lock: null, fakeLeft: 0, pending: [], cast: null, harmKey: null,
    };
  }
  function newWorld() {
    var w = {
      sec: null, law: null,
      holdUntil: 0,
      dealPlan: null, laneGapSteps: 0, lastAnyDealStep: 0, lastDealtStep: 0, heldDeal: null,
      linkedVis: false, chartLinkedVis: false, tutLink: false, ended: false,
      tracks: {},
    };
    TRACK_IDS.forEach(function (id, i) { w.tracks[id] = { id: id, active: false, restBar: -1, lastDealStep: -1 }; });
    return w;
  }
  var trId = function (x) { return typeof x === 'string' ? x : x && x.id; };

  // 從譜面建一份 env（Node 測試、日後 sim 用）。瀏覽器由 index.html 提供讀全域的 env。
  BA.matchEnvFromChart = function (chart, o) {
    o = o || {};
    var song = chart.sections.map(function (s) { var c = {}; for (var k in s) c[k] = s[k]; return c; });
    var b = 0;
    song.forEach(function (s) { s.start = b; b += s.bars; });
    var env = {
      song: song, totalSteps: b * 16,
      songStart: function () { return env.t0; }, t0: o.songStart || 0,
      step: function () { return 60 / chart.bpm / 4; },
      secOfBar: function (bar) { for (var i = song.length - 1; i >= 0; i--) if (bar >= song[i].start) return song[i]; return song[0]; },
      mode: function () { return o.mode || 'song'; }, kind: function () { return o.kind || 'match'; },
      running: function () { return o.running !== false; },
      seed: function () { return o.seed >>> 0; }, deck: function () { return o.deck || null; },
      now: function () { return env.t0; },
    };
    return env;
  };

  // opts: { env, cfg, loadout, init: { side: {...}, world: {...}, nova: {...}, ai: 難度參數物件 } }
  // env:   { songStart(), step(), secOfBar(bar), mode(), kind(), running(), seed(), deck(), now() }（W6f：事件佇列在引擎內，match.enqueue 是唯一入口）
  BA.createMatch = function (opts) {
    opts = opts || {};
    var cfg = opts.cfg || BA.CONFIG;
    var env = opts.env;
    var world = newWorld();
    var side = newSide(opts.loadout);
    // W10b：PvE 起手能量（若有成長）
    if (opts.init && opts.init.side && opts.init.side.growth && opts.init.side.growth.startEnergy) {
      side.energy = Math.min(100 + (opts.init.side.growth.energyMax || 0), 40 + opts.init.side.growth.startEnergy);
    }
    if (opts.init && opts.init.world) Object.keys(opts.init.world).forEach(function (k) { world[k] = opts.init.world[k]; });
    if (opts.init && opts.init.side) Object.keys(opts.init.side).forEach(function (k) { side[k] = opts.init.side[k]; });
    // W11：寵物只在 init.side.pet 有值時建立；沒裝備時 side 沒有這個欄位（既有狀態快照與 golden 不變）。
    if (side.pet) {
      var pet0 = normalizePet(side.pet);
      if (pet0) side.pet = pet0; else delete side.pet;
    }
    // W16c：兩格寵物用 init.side.pets（陣列）。1 隻時仍走 side.pet，2 隻時只留 side.pets，避免同一份狀態序列化兩次。
    if (side.pets) {
      var ps0 = [];
      for (var pi = 0; pi < side.pets.length && ps0.length < 2; pi++) {
        var pst = normalizePet(side.pets[pi]);
        if (!pst) continue;
        if (ps0.some(function (q) { return q.id === pst.id; })) continue;
        ps0.push(pst);
      }
      if (ps0.length) { side.pets = ps0; delete side.pet; } else delete side.pets;
    }
    // W8：init.p2＝{ loadout, … } 時 sides[1] 是人類（本地雙人，沒有 NOVA）；否則照舊是 NOVA。變數名 nova 沿用＝sides[1]。
    // W9a：init.humans＝[{ loadout, … }, …]（座位 1 起的人類 side，最多 3 個）；init.p2 是 humans＝[p2] 的簡寫。有人類同桌時沒有 NOVA。
    var seats = opts.init && (opts.init.humans || (opts.init.p2 ? [opts.init.p2] : null));
    var P2 = !!(seats && seats.length); // 多人類局（本地雙人以上）；名稱沿用，api.twoPlayer 也是這個旗標
    if (seats && seats.length > 3) throw new Error('createMatch: init.humans 最多 3 個（共 4 個人類 side）');
    // W14c：任一隻寵物 Lv3 → 奧義計量（只在單人局；用到才設，沒有 Lv3 時快照不變）
    if (!P2 && cfg.ult && petsOf(side).some(function (q) { return (q.level || 1) >= 3 && petDefOf(q) && petDefOf(q).ult; })) side.ult = { g: 0, used: false };
    var sides = [side];
    if (P2) {
      seats.forEach(function (o) {
        var h = newSide(o.loadout);
        h.on = true; h.linkedVis = false;
        Object.keys(o).forEach(function (k) { if (k !== 'loadout') h[k] = o[k]; });
        sides.push(h);
      });
    } else {
      var novaSide = newAiSide(opts.init && opts.init.ai);
      if (opts.init && opts.init.nova) Object.keys(opts.init.nova).forEach(function (k) { novaSide[k] = opts.init.nova[k]; });
      sides.push(novaSide);
    }
    var nova = sides[1];
    if (sides.length > 2) world.stolen = {}; // Q-K4：三個以上時，被 STEAL 偷過的座位（兩個 side 時不存，狀態快照不變）
    var P1 = side; // 固定的 sides[0]；side 是「目前作用中的人類 side」（W8，見 withSide）
    var me = 0;    // side 的索引；事件的 side 欄位用它
    // 在 sides[i] 的視角執行人類規則（slap／harmony／ability／deal…）。單人局永遠是 sides[0]，行為不變。
    function withSide(i, fn) {
      var ps = side, pm = me;
      side = sides[i]; me = i;
      try { return fn(); } finally { side = ps; me = pm; }
    }
    var humanIdx = P2 ? sides.map(function (x, i) { return i; }) : [0];
    // cardFor／deck.view 的亂數鍵名：單人局與雙人局不變（'you'、'p2'、'nova'），第 3、4 席是 'p3'、'p4'
    var sideKey = function (i) { return i === 0 ? 'you' : !P2 ? 'nova' : i === 1 ? 'p2' : 'p' + (i + 1); };
    var sideOfKey = function (k) { return k === 'you' ? 0 : k === 'nova' || k === 'p2' ? 1 : /^p[34]$/.test(k) ? +k.charAt(1) - 1 : -1; };
    // 干擾目標（W9a）：兩個 side 時就是對面（1 - from，單人局、雙人局不變）。
    // 三個以上（製作人 2026-10-23 同意，w9a-guidance §2）：打目前分數最高的對手（Q-K2 看總分）；
    //   Q-K1 同分由種子決定的隨機（(種子, 施法者, 步數)，可重播）；
    //   Q-K8 先排除「這張卡現在打不進去」的對手（控制／竊分被擋住、STEAL 已偷過），都打不進去才退回最高分者，由施法檢查拒絕（不扣能量）。
    // id＝要施放的卡（可省略：只看名次）。
    var targetOf = function (from, id) {
      if (sides.length === 2) return 1 - from;
      var at = nextCastStep(curStep());
      var pickTop = function (idxs) {
        var top = -Infinity, tied = [];
        idxs.forEach(function (i) { var sc = sides[i].score; if (sc > top) { top = sc; tied = [i]; } else if (sc === top) tied.push(i); });
        return tied.length === 1 ? tied[0] : epick(tied, 'target', from, curStep());
      };
      var opp = [];
      sides.forEach(function (x, i) { if (i !== from) opp.push(i); });
      var open = id ? opp.filter(function (i) { return !castBlockedAt(i, id, at); }) : opp;
      return pickTop(open.length ? open : opp);
    };
    // 這張卡在 at 步是否打不進去（Q-K4：三個以上時 STEAL 對同一目標每場限 1 次）
    function castBlockedAt(to, id, at) { return blocked(to, id, at) || skimBlocked(to, id, at) || stealUsed(to, id); }
    function stealUsed(to, id) { return id === 'STEAL' && !!world.stolen && !!world.stolen[to]; }
    var listeners = [];
    var started = false;
    var outs = [];
    var tNow = null; // 進入點（input／advance／castOn）設定的時刻；規則碼讀時間一律走 T()
    var T = function () { return tNow != null ? tNow : env.now(); };
    function enter(now) { var prev = tNow; tNow = now != null ? now : T(); outs.push([]); return prev; }
    function leave(prev) { tNow = prev; return outs.pop(); }
    // fast（W6d，sim 用）：不發純畫面事件（規則碼順序不變；只是不建立／不送這些事件）。
    var FAST = !!opts.fast;
    var VISUAL = { feedback: 1, hitFx: 1, layers: 1, hud: 1, ghost: 1, fx: 1, fxTip: 1, lawNext: 1, law: 1, trackOn: 1, harmonyBurst: 1, slapped: 1, locked: 1, drop: 1, abilityDone: 1, timestopEnd: 1, beat: 1, hold: 1 };
    function emit(e) {
      if (FAST && VISUAL[e.type]) return;
      for (var i = 0; i < outs.length; i++) outs[i].push(e);
      for (var j = 0; j < listeners.length; j++) listeners[j](e);
    }
    var rivalOn = function () { return !!nova.on; };
    var Q = [], qFilter = null; // W6f：事件佇列收進引擎
    var ai = null; // NOVA 控制器（novaAi.js），在 api 建好後建立

    // ---- 時間、連線、亂數 ----
    function curStep(now) { return Math.floor(((now != null ? now : T()) - env.songStart()) / env.step()); }
    // 譜面 link 段（奇數小節）：雙方共同的連線，也是唯一會觸發全局停牌的連線（W6e1，Q2）。
    function isChartLinkAt(st) {
      if (env.mode() === 'tut') return world.tutLink;
      var bar = Math.floor(st / 16);
      var sec = env.secOfBar(bar);
      return !!sec.link && (bar - sec.start) % 2 === 1;
    }
    // who：0＝玩家、1＝NOVA。個人連線（FORCELINK、LINK 牌）只看自己的 linkUntil。
    function isLinkedAt(st, who) {
      if (env.mode() === 'tut') return world.tutLink;
      if (st < (who >= 1 ? sides[who] : side).linkUntil) return true;
      return isChartLinkAt(st);
    }
    function isLinked() { return isLinkedAt(curStep()); }
    var erng = function (kind, a, b) { return BA.eventRng(env.seed(), kind, a, b); };
    var epick = function (arr, kind, a, b) { return arr[Math.floor(erng(kind, a, b)() * arr.length)]; };

    // ---- 牌 ----
    var isTwin = function (c, p) { return !!p && !c.joker && !p.joker && !c.banned && !p.banned && (c.num === p.num || c.sym === p.sym); };
    var lawMatch = function (c, p) { return !!world.law && !c.joker && !c.banned && !(world.law === 'PAIR10' && p && (p.joker || p.banned)) && BA.LAWS[world.law].test(c, p); };
    var cardIsTarget = function (c, p) { return !!c && !c.trap && !c.joker && !c.banned && (c.fx === 'RES' || c.fx === 'ABL' || isTwin(c, p) || lawMatch(c, p)); };
    var isTarget = function (id) { return cardIsTarget(side.tops[id], side.prevs[id]); };
    var activeIds = function () { return TRACK_IDS.filter(function (id) { return world.tracks[id].active; }); }; // TRACK_DEFS 順序（不是 slot）
    var has = function (id) { return side.loadout.indexOf(id) >= 0; };
    function abilOf(id) {
      if (!id) return null;
      if ((cfg.abilPassive || []).indexOf(id) >= 0) return { passive: true };
      return cfg.abil[id] || null;
    }

    // side：'you'｜'nova'（舊 nextCard）。落點全部是計畫落點，讀預產生的牌（W6e1 起沒有追加落點）。
    function cardFor(sideKey, trackId, prevView, step) {
      var deck = env.deck();
      var st = Number.isFinite(step) ? step : curStep();
      var base = deck.cardAt(trackId, st);
      if (!base) { // 計畫外的步：排程（consume）不會走到這裡；只有測試／直接呼叫 dealNow 時，借用該軌下一個計畫落點的牌
        var ns = deck.nextSlotAfter(trackId, st);
        if (ns === null) ns = deck.nextSlotAfter(trackId, -1); // 曲尾之後：用該軌第一個落點
        base = ns !== null ? deck.cardAt(trackId, ns) : null;
        if (!base) throw new Error('cardFor: no planned card at or after ' + trackId + ':' + st);
      }
      var fake = false, noise = false;
      var fsIdx = sideOfKey(sideKey), FS = fsIdx >= 0 ? sides[fsIdx] : null;
      if (base.fx !== 'ABL' && !base.joker) {
        if (FS && FS.fakeLeft > 0) { FS.fakeLeft--; fake = true; if (FS.fakeLeft === 0) FS.immuneUntil = Math.max(FS.immuneUntil, st + immuneSteps()); } // FAKE 用完＝控制結束
        if (FS && FS.noise && st < FS.noise.until && FS.noise.id === trackId) noise = true; // W16a：雜訊只遮顯示
      }
      return deck.view(base, prevView, sideKey, trackId, st, fake, noise);
    }

    // ---- 判定與計分 ----
    var isDouble = function (S, tid) { return !!tid && S.doubleBar[tid] >= 0 && S.doubleBar[tid] === Math.floor(curStep() / 16); };
    function mult() {
      var m = 1;
      if (curStep() < side.overUntil) {
        var od = (BA.cardEffect) ? BA.cardEffect('OVERDRIVE', (side.levels && side.levels.OVERDRIVE) || 1, side.branches && side.branches.OVERDRIVE) : null;
        m *= (od && od.mult) || cfg.abil.OVERDRIVE.mult;
      }
      if (has('FLOW') && side.combo >= 8) m *= 1.5;
      return m;
    }
    // W10c5 天賦：只在對 NOVA 時生效（rivalOn）且只有帶 growth 的人類 side（PvE）；值 0／false＝無效果，結果與沒有天賦逐位元相同。
    function talOf(S, key) { var t = rivalOn() && S && S.growth && S.growth.talent; return (t && t[key]) || 0; }
    function secKey() { return env.secOfBar(Math.max(0, curStep()) >> 4).start; } // 「每段一次」的段落鍵
    var COUNTER_CARDS = { ABSORB: 1, MIRROR: 1, DECOY: 1, CLEANSE: 1 };
    // W18c 靜謐・水晶百合：能量條暫時延長（side.energyCapBonus = { amt, until }，用到才設）。所有能量上限都是「原上限 + capBonus(S)」。
    function capBonus(S) { return S && S.energyCapBonus ? S.energyCapBonus.amt : 0; }
    function capOf(S) { return 100 + (rivalOn() && S && S.growth ? (S.growth.energyMax || 0) : 0) + capBonus(S); }
    // W18e 靜謐・靜默：step 落在哪個靜默窗口（由 meta 推算，不靠狀態；同一步的發牌與 sceneAct 先後不影響）。沒有回 null。
    function hushAt(step) {
      var SF = world.sceneFx;
      if (!SF || !SF.hushSteps) return null;
      for (var i = 0; i < SF.bars.length; i++) {
        var from = SF.bars[i] * 16;
        if (SF.kinds[i] === 'hush' && step >= from && step < from + SF.hushSteps) return { bar: SF.bars[i], from: from, to: from + SF.hushSteps };
      }
      return null;
    }
    // 靜默中拍了一下：只扣能量（每次靜默上限 hushMax），不判定、不得分、不動連擊；記下這一方這次拍過（沒有獎勵）。
    function hushSlap(si, S, id, hz) {
      var H = BA.SCENE_CFG.serene;
      if (!S.hushLost || S.hushLost.bar !== hz.bar) S.hushLost = { bar: hz.bar, n: 0 }; // 用到才設
      var due = Math.min(H.hushCost, H.hushMax - S.hushLost.n), lost = Math.min(due, S.energy);
      S.hushLost.n += due; S.energy -= lost;
      emit({ type: 'hushSlap', side: si, track: id, lost: lost, total: S.hushLost.n });
      emit({ type: 'hud', side: si });
    }
    // ---- W20 甩牌（FLICK）：world.flick＝{ rate, novaRate?, novaOk, winMs, coverMs, coverBestMs, novaHit }，開局傳入才有（沒有時全部不動，golden 不變） ----
    // 發牌當下替 sides[si] 的新牌 c 決定要不要帶箭頭（c.flick＝方向碼 0～3）。只用自己的 erng('flick')，不動其他亂數流。
    function flickMark(si, tid, st, c, ref) {
      var F = world.flick, S = sides[si];
      var rate = F && (si === 1 && S.kind === 'ai' && F.novaRate != null ? F.novaRate : F.rate); // NOVA 的牌用 novaRate（製作人 2026-11-02：玩家 50%、NOVA 維持原機率）；舊參數沒有就用 rate
      if (!F || !rate || env.mode() === 'tut' || !cardIsTarget(c, ref) || c.blessed || c.overlay === 'FAKE' || hushAt(st) || inUltPause(st)) return;
      var r = erng('flick', si * 8 + TRACK_CODE[tid], st);
      if (!(r() < rate)) return;
      var dirs = [0, 1, 2, 3].filter(function (d) { return world.tracks[TRACK_IDS[d]].active; }); // 只指向有開的軌（甩過去才有牌可蓋）
      var di = Math.floor(r() * dirs.length), dir = dirs[di];
      if (S.flickPrev && S.flickPrev[tid] === dir && dirs.length > 1) dir = dirs[(di + 1) % dirs.length]; // 同一軌連續兩張甩牌不同方向
      (S.flickPrev = S.flickPrev || {})[tid] = dir;
      c.flick = dir;
    }
    // 牌不再是目標（法則切換）時拿掉箭頭，避免箭頭變成誘拍的陷阱。駭客、蓋章在 hackCard／ban 直接拿掉。
    function flickVoidAll() {
      if (!world.flick) return;
      sides.forEach(function (S, si) {
        if (!S || !S.tops) return;
        TRACK_IDS.forEach(function (id) {
          var c = S.tops[id];
          if (c && c.flick != null && !c.slapped && !cardIsTarget(c, S.prevs[id])) { delete c.flick; emit({ type: 'flickVoid', side: si, track: id }); }
        });
      });
    }
    // 這一軌現在是否被控制卡壓著（甩牌干擾不疊在控制上）
    function trackControlled(D, tid, st) {
      return st < D.fogUntil || (!!D.lock && st < D.lock.until && (D.lock.id === tid || D.lock.id2 === tid)) || (!!D.noise && st < D.noise.until && D.noise.id === tid);
    }
    // 牌背的生命週期（製作人 2026-11-02：「打下一張」；牌在空中旋轉飄著，要作用時才蓋下去）：
    //   甩中 → 牌背飄在那一軌上方（until＝null，不影響現在的牌）→ 那一軌發下一張牌的那一刻蓋下去，
    //   從那一刻起蓋 ms（推薦份 coverBestMs、其他 coverMs）→ 掀開。飄著時那一軌被關掉＝直接飛走。
    // sides[si].flickCover[tid]＝{ ms, until }（until＝null＝還飄著）。
    function flickCovered(S, tid, t) { var c = S.flickCover && S.flickCover[tid]; return !!c && c.until != null && c.until > t; } // 真的蓋著牌
    function flickBusy(S, tid, t) { var c = S.flickCover && S.flickCover[tid]; return !!c && (c.until == null || c.until > t); } // 飄著或蓋著（同一軌不再接第二張）
    // 那一軌發了新牌（at＝發牌時刻）：等待中的牌背開始計時；回傳這張新牌是否被蓋住
    // 製作人 2026-11-02 選 A：牌背飄著等到那一軌發下「該拍的牌」才蓋（target）；不該拍的牌發下時繼續飄（蓋了也沒效果）
    function flickCoverOnDeal(si, tid, at, target) {
      var S = sides[si], c = S.flickCover && S.flickCover[tid];
      if (!c) return false;
      if (c.until == null) {
        if (!target) return false;
        c.until = at + c.ms / 1000; emit({ type: 'flickCoverNext', side: si, track: tid, until: c.until }); return true;
      }
      return c.until > at;
    }
    // 段落換掉後關掉的軌：等待中的牌背直接掀開
    function flickCoverPrune() {
      if (!world.flick) return;
      sides.forEach(function (S, si) {
        if (!S || !S.flickCover) return;
        Object.keys(S.flickCover).forEach(function (tid) { if (S.flickCover[tid].until == null && !world.tracks[tid].active) { delete S.flickCover[tid]; emit({ type: 'flickCoverEnd', side: si, track: tid }); } });
      });
    }
    // from 甩中 to 的第 tid 軌。蓋下去之後：真人＝看不到牌（純畫面，反應時間照算）；NOVA＝被蓋住的牌命中門檻 ×novaHit（novaAi 的 flickSlow）。
    // 不走 cast()：不算控制、不觸發控制免疫、不給奧義計量（設計 §10）。
    function flickHit(from, to, tid, best) {
      var D = sides[to], now = T();
      if (!D || (D.kind === 'ai' && !D.on)) return;
      if (flickBusy(D, tid, now) || trackControlled(D, tid, curStep())) { emit({ type: 'flickBlocked', side: to, from: from, track: tid }); return; }
      var ms = best ? world.flick.coverBestMs : world.flick.coverMs;
      (D.flickCover = D.flickCover || {})[tid] = { ms: ms, until: null };
      emit({ type: 'flickCover', side: to, from: from, track: tid, at: now, ms: ms });
    }
    // 人類的甩牌輸入：dir＝選的那一份扇形＝對手的軌序 0～3（製作人 2026-11-02：自由選要蓋哪一軌；照推薦甩蓋比較久）。
    // 每張拍中的甩牌各自有窗口（side.flickWins，依拍中先後）；一個輸入給最早、還沒過期的那張。選到沒開的軌不算（畫面不會送，回放保險）。
    function flickInput(dir) {
      var Ws = side.flickWins, now = T();
      if (!Ws) return;
      while (Ws.length && now > Ws[0].until) Ws.shift();
      if (!Ws.length) { delete side.flickWins; return; }
      if (!world.tracks[TRACK_IDS[dir]] || !world.tracks[TRACK_IDS[dir]].active) return;
      var W = Ws.shift();
      if (!Ws.length) delete side.flickWins;
      var best = dir === W.dir, to = targetOf(me);
      emit({ type: 'flick', side: me, track: W.tid, dir: dir, ok: true, best: best, to: to });
      flickHit(me, to, TRACK_IDS[dir], best);
    }
    function addEnergy(n) {
      if (has('FLOW') && side.combo >= 8) n *= 1.5;
      // W10b：PvE 成長（只在對 NOVA 時）
      var maxE = 100;
      var regen = 1;
      if (rivalOn() && side.growth) {
        maxE = 100 + (side.growth.energyMax || 0);
        regen = 1 + (side.growth.energyRegenPct || 0);
      }
      maxE += capBonus(side);
      n = Math.round(n * regen);
      side.energy = Math.max(0, Math.min(maxE, side.energy + n));
    }
    function scoreEv(delta) { emit({ type: 'score', side: me, score: side.score, combo: side.combo, energy: side.energy, delta: delta }); }
    // drop：能力卡掉落的卡 id（文字「獲得【卡名】」由 index 組，卡名不進引擎）
    function hit(tr, label, base, en, grade, drop) {
      side.combo++; side.hits++; side.layerMeter += 1 + talOf(side, 'layerGain');
      side.maxCombo = Math.max(side.maxCombo, side.combo);
      var gm = grade === 'perfect' ? cfg.judge.perfectMult : grade === 'good' ? cfg.judge.goodMult : 1;
      // W16a 賭注（GAMBLE）：16 步內 PERFECT ×1.3、GOOD ×0.5（只改牌分，不改共鳴分）
      var gambleOn = tr && side.gambleUntil && curStep() < side.gambleUntil;
      if (gambleOn) { var GB = cfg.abil.GAMBLE; if (grade === 'perfect') gm *= GB.perfect; else if (grade === 'good') gm *= GB.good; }
      var dbl = isDouble(side, tr) ? 2 : 1; // DOUBLE（W6e1）：該軌下一小節拍中 ×2；共鳴（tr＝null）不加倍
      var tm = 1; // W10c5 天賦倍率：心流（最高層）、壓制（NOVA 受控中）、共鳴共振（共鳴）
      if (talOf(side, 'flowMult') && BA.layerLevel(side.layerMeter, cfg.layers.thresholds) >= cfg.layers.thresholds.length) tm += talOf(side, 'flowMult');
      if (talOf(side, 'suppressMult') && nova && controlledAt(nova, curStep())) tm += talOf(side, 'suppressMult');
      if (!tr && talOf(side, 'harmonyScore')) tm += talOf(side, 'harmonyScore');
      // W16a 終曲（FINALE）：32 步內共鳴分 ×1.5（與 OVERDRIVE／天賦相乘）
      var finaleOn = !tr && side.finaleUntil && curStep() < side.finaleUntil;
      if (finaleOn) tm *= (cfg.abil.FINALE.mult || 1.5);
      var fv = tr && world.rhythm && world.rhythm.feverScore && side.rb && feverLive(side.rb, T()) ? world.rhythm.feverScore : 1; // W23d：FEVER 中拍牌分 ×feverScore（共鳴不算；舊回放沒有＝1）
      var pts = Math.round((base + Math.min(side.combo, 25) * 10) * mult() * gm * dbl * tm * fv);
      side.score += pts;
      addEnergy(en + (grade === 'perfect' ? talOf(side, 'perfectEnergy') : 0));
      if (tr && (grade === 'perfect' || grade === 'good')) ultGain(side, cfg.ult[grade]); // W14c：拍中累積奧義計量（共鳴不算）
      // W16a 充能（CHARGE）：16 步內每次 PERFECT 額外 +3 能量，每小節最多 10 次（走 addEnergy，吃 FLOW／成長）
      if (tr && grade === 'perfect' && side.chargeUntil && curStep() < side.chargeUntil) {
        var chBar = Math.floor(curStep() / 16);
        if (side.chargeBar !== chBar) { side.chargeBar = chBar; side.chargeN = 0; }
        if ((side.chargeN || 0) < (cfg.abil.CHARGE.maxHits || 10)) { side.chargeN = (side.chargeN || 0) + 1; addEnergy(cfg.abil.CHARGE.energy || 3); }
      }
      // W16a 終曲：期間每 2 次成功共鳴返還 20 能量（可重複，每次重新計數）
      if (finaleOn) {
        side.finaleHits = (side.finaleHits || 0) + 1;
        if (side.finaleHits >= (cfg.abil.FINALE.hits || 2)) { side.finaleHits = 0; addEnergy(cfg.abil.FINALE.refund || 20); }
      }
      scoreEv(pts);
      skimTake(me, pts);
      var custom = env.mode() === 'tut' || !!drop; // 教學／能力卡掉落：維持原文字
      if (tr) emit({ type: 'feedback', side: me, id: grade === 'perfect' ? 'perfect' : 'good', track: tr, pts: pts, drop: drop || null, dbl: dbl > 1,
        text: drop ? undefined : custom ? label + ' +' + pts : (grade === 'perfect' ? 'PERFECT' : 'GOOD') + ' +' + pts });
      else emit({ type: 'feedback', side: me, id: 'harmony', track: null, pts: pts, drop: drop || null, text: drop ? undefined : label + ' +' + pts });
      emit({ type: 'feedback', side: me, id: 'comboUp', track: null });
      if (tr) emit({ type: 'hitFx', side: me, track: tr });
      emit({ type: 'layers', side: me, level: BA.layerLevel(side.layerMeter, cfg.layers.thresholds) });
      emit({ type: 'hud', side: me });
    }
    function mistake(tr, label, penalty, isTrap) {
      if (side.shield) {
        side.shield = false;
        addEnergy(15);
        scoreEv(0);
        emit({ type: 'feedback', side: me, id: 'castBlocked', track: tr, text: '干擾吸收 +15' });
        emit({ type: 'hud', side: me });
        return;
      }
      var hadCombo = side.combo > 0;
      side.combo = 0;
      rhythmReset(me); // W23：拍錯、陷阱 → 律動歸零
      if (talOf(side, 'layerKeep') && side.talKeepSec !== secKey()) side.talKeepSec = secKey(); // 天賦「韌性」：每段第一次失誤不退層
      else side.layerMeter = BA.layerDrop(side.layerMeter, cfg.layers.thresholds, 1); // 退 1 層（D1）
      if (talOf(side, 'wrongPenaltyPct')) penalty = Math.round(penalty * (1 - talOf(side, 'wrongPenaltyPct'))); // 天賦「冷靜」
      var before = side.score;
      if (env.mode() !== 'tut') {
        if (isTrap) side.traps++; else side.wrongs++;
        side.score = Math.max(0, side.score - penalty);
      }
      scoreEv(side.score - before);
      emit({ type: 'feedback', side: me, id: isTrap ? 'trap' : 'wrong', track: tr, text: env.mode() === 'tut' ? label : label + ' −' + penalty });
      if (hadCombo) emit({ type: 'feedback', side: me, id: 'comboDown', track: null });
      emit({ type: 'layers', side: me, level: BA.layerLevel(side.layerMeter, cfg.layers.thresholds) });
      emit({ type: 'hud', side: me });
    }
    function miss(tr, id) {
      id = id || 'miss';
      side.misses++;
      if (!(id === 'miss' && rhythmHidden(side, tr, side.tops[tr]))) rhythmReset(me); // W23：漏拍、太慢 → 律動歸零；被遮住的牌沒拍到不算（試玩回饋）
      var hadCombo = side.combo > 0;
      emit({ type: 'feedback', side: me, id: id, track: tr, text: env.mode() === 'tut' && id === 'miss' ? '漏拍' : undefined });
      if (talOf(side, 'comboGuard') && hadCombo && side.talGuardSec !== secKey()) { side.talGuardSec = secKey(); hadCombo = false; } // 天賦「連擊護身」
      else side.combo = 0;
      if (talOf(side, 'layerKeep') && side.talKeepSec !== secKey()) side.talKeepSec = secKey();
      else side.layerMeter = BA.layerDrop(side.layerMeter, cfg.layers.thresholds, 1);
      scoreEv(0);
      if (hadCombo) emit({ type: 'feedback', side: me, id: 'comboDown', track: null });
      emit({ type: 'layers', side: me, level: BA.layerLevel(side.layerMeter, cfg.layers.thresholds) });
      emit({ type: 'hud', side: me });
    }

    // NOVA 結算（舊 rivalTick／rivalDeal 的計分部分）：同樣的 連擊→得分→能量 順序，數值全取自 rules（整數，不經判定倍率）。
    function aiScore(kind, card, tid) {
      var S = nova, R = S.rules, before = S.score;
      // W10d 步驟 4（Q-N2）：人類對 NOVA 的 TIMESTOP 凍結期間，NOVA 不加分也不扣分；
      // 連擊、能量、命中數、共鳴數照算（只擋分數）。多人類局（Q-N7）不套用。
      var frozen = !P2 && rivalOn() && sides[0].stopUntil > 0 && curStep() < sides[0].stopUntil;
      if (ultOn('ultBurn')) frozen = true; // W14c 焚天：拍中也不得分（連擊照算）
      var eclipsed = ultOn('ultEclipse'); // W14c 全蝕：期間不回能量
      if (kind === 'joker') kind = 'hit'; // W10a2：NOVA 拍中缺口鬼牌＝+100 基礎（同 slapBase）＋連擊項，與一般命中同規則
      if (kind === 'hit' || kind === 'harm') {
        S.combo++;
        if (kind === 'hit' || R.hitsCountHarmony) S.hits++;
        if (kind === 'harm') S.harmonies++;
        S.maxCombo = Math.max(S.maxCombo, S.combo);
        var fv = kind === 'hit' && world.rhythm && world.rhythm.feverScore && S.rb && feverLive(S.rb, T()) ? world.rhythm.feverScore : 1; // W23d：NOVA 在 FEVER 中拍牌分同樣 ×feverScore
        var NP = S.ai && S.ai.passive; // W29：玩家第四欄帶常駐牌時，NOVA 帶同一張的弱化版（ai.passive，舊回放沒有＝1）
        var npFlow = NP && NP.combo && S.combo >= NP.combo;
        var pm = (npFlow ? NP.score : 1) * (NP && NP.harm && kind === 'harm' ? NP.harm : 1);
        if (!frozen) S.score += fv === 1 && pm === 1 ? ((kind === 'hit' ? R.slapBase : R.harmBase) + Math.min(S.combo, 25) * R.harmComboK) * (kind === 'hit' && isDouble(S, tid) ? 2 : 1)
          : Math.round(((kind === 'hit' ? R.slapBase : R.harmBase) + Math.min(S.combo, 25) * R.harmComboK) * (kind === 'hit' && isDouble(S, tid) ? 2 : 1) * fv * pm);
        var aiGain = kind === 'harm' ? R.energyGain.harm : card.fx === 'RES' ? R.energyGain.res : R.energyGain.hit;
        if (!eclipsed) S.energy = Math.min(100 + capBonus(S), S.energy + (npFlow ? Math.round(aiGain * NP.energy) : aiGain));
        if (!eclipsed && kind === 'hit' && card && card.blessed) S.energy = Math.min(100 + capBonus(S), S.energy + BA.SCENE_CFG.cardEnergy); // W18c：NOVA 拍中被賜福的牌也額外補能量
        var got = S.score - before;
        emit({ type: 'score', side: 1, score: S.score, combo: S.combo, energy: S.energy, delta: got });
        skimTake(1, got);
        return;
      } else if (kind === 'trap' || kind === 'wrong' || kind === 'jokerWrong') {
        S.combo = 0;
        if (!frozen) S.score = Math.max(0, S.score - (kind === 'trap' ? R.trapPenalty : kind === 'jokerWrong' ? R.jokerWrongPenalty : R.wrongPenalty));
      } else if (kind === 'late') { S.combo = 0; S.lates++; }
      else S.combo = 0; // miss：上一張目標牌沒拍
      emit({ type: 'score', side: 1, score: S.score, combo: S.combo, energy: S.energy, delta: S.score - before });
    }
    // W10a 竊分（Q-H9）：victim 身上有竊分時，這次得分（最終分數，含 ×2／OVERDRIVE／FLOW）的 pct 轉給另一方；不給連擊、不給能量。
    function skimOf(from, st) { var k = { until: st + cfg.abil.SKIM.steps }; if (sides.length > 2) k.by = from; return k; }
    function skimTake(victim, pts) {
      var V = sides[victim], k = V.skim;
      if (!k || pts <= 0 || curStep() >= k.until) return;
      var to = k.by !== undefined ? k.by : 1 - victim; // 施放竊分的一方（兩個 side 時就是對面）
      var sk = (BA.cardEffect) ? BA.cardEffect('SKIM', (sides[to].levels && sides[to].levels.SKIM) || 1, sides[to].branches && sides[to].branches.SKIM) : null;
      var n = Math.round(pts * ((sk && sk.pct) || cfg.abil.SKIM.pct));
      if (n <= 0) return;
      var C = sides[to];
      V.score -= n; C.score += n;
      emit({ type: 'skim', from: victim, to: to, n: n });
      emit({ type: 'score', side: victim, score: V.score, combo: V.combo, energy: V.energy, delta: -n });
      emit({ type: 'score', side: to, score: C.score, combo: C.combo, energy: C.energy, delta: n });
      emit({ type: 'hud', side: me });
    }
    // ---- W23 節奏模式（設計 docs/design/w23-rhythm-mode.md）：world.rhythm＝BA.rhythmInit()，開局傳入才有（沒有時全部不動，golden 不變） ----
    // side.rb＝{ streak, feverUntil, feverNeed } 用到才設；side.holds＝{ 軌: { at } } 長按中的牌（at＝該放開的時刻）。
    function rhythmBeat() { return 4 * env.step(); }
    function rbOf(si) { var S = sides[si]; return S.rb || (S.rb = { streak: 0, feverUntil: 0, feverNeed: world.rhythm.feverAt }); }
    function rhythmMult(R) { var W = world.rhythm; return 1 + W.multStep * Math.min(Math.max(R.streak - 1, 0), Math.round((W.multMax - 1) / W.multStep)); }
    function feverLive(R, t) { return R.feverUntil > 0 && t < R.feverUntil; }
    // FEVER 結束（到期或歸零）：要再連 feverAt 次才會再進
    function feverStop(si, R) {
      if (!R.feverUntil) return;
      R.feverUntil = 0; R.feverNeed = R.streak + world.rhythm.feverAt;
      emit({ type: 'rhythm', side: si, kind: 'feverEnd' });
    }
    // 連續次數歸零（拍歪、拍錯、陷阱、太慢、漏拍）；FEVER 立刻結束
    function rhythmReset(si) {
      var S = sides[si];
      if (!world.rhythm || !S || !S.rb) return;
      var R = S.rb;
      R.streak = 0;
      feverStop(si, R);
      R.feverNeed = world.rhythm.feverAt;
    }
    // 律動分：base × 律動倍率 × FEVER；不吃其他倍率。NOVA 被 TIMESTOP／焚天凍結時不加分（與 aiScore 相同）
    function rhythmGain(si, base, t) {
      var S = sides[si], R = rbOf(si), W = world.rhythm;
      var frozen = S.kind === 'ai' && ((!P2 && rivalOn() && sides[0].stopUntil > 0 && curStep() < sides[0].stopUntil) || ultOn('ultBurn'));
      var pts = frozen ? 0 : Math.round(base * rhythmMult(R) * (feverLive(R, t) ? W.feverMult : 1));
      if (pts) {
        S.score += pts;
        emit({ type: 'score', side: si, score: S.score, combo: S.combo, energy: S.energy, delta: pts });
        skimTake(si, pts);
      }
      return pts;
    }
    // 拍中目標牌：拍擊點＝牌落下後一拍（t0＋1 拍），±winMs 內＝ON BEAT
    function rhythmJudge(si, t0, tid, tHit) { // t0＝牌落下時刻（玩家 c.t0；NOVA 的牌沒有 t0，用排程 q.t0）
      var W = world.rhythm, R = rbOf(si), err = tHit - (t0 + rhythmBeat());
      if (R.feverUntil && tHit >= R.feverUntil) feverStop(si, R);
      if (Math.abs(err) <= W.winMs / 1000) {
        R.streak++;
        var pts = rhythmGain(si, W.onBeat, tHit);
        emit({ type: 'rhythm', side: si, kind: 'onbeat', track: tid, pts: pts, mult: rhythmMult(R), streak: R.streak });
        if (W.feverExtend && feverLive(R, tHit)) R.feverUntil += W.feverExtend * rhythmBeat(); // W23d：FEVER 中踩拍延長（舊回放沒有＝不延長）
        if (!feverLive(R, tHit) && R.streak >= R.feverNeed) {
          R.feverUntil = tHit + W.feverBeats * rhythmBeat();
          emit({ type: 'rhythm', side: si, kind: 'fever', until: R.feverUntil });
        }
      } else {
        emit({ type: 'rhythm', side: si, kind: 'off', track: tid, early: err < 0 });
        rhythmReset(si);
      }
    }
    // 這張牌在場上時被遮住過（霧化、這一軌的煙霧、甩牌牌背）：沒拍到不打斷律動連續次數
    function rhythmHidden(S, tid, c) {
      if (!world.rhythm || !c) return false;
      var fc = S.flickCover && S.flickCover[tid];
      return S.fogUntil > c.step || (!!S.smoke && S.smoke.until > c.step && S.smoke.ids.indexOf(tid) >= 0) || (!!fc && fc.until != null && fc.until > c.t0);
    }
    // 發牌時決定長按牌（雙方同一步同一張：鍵只看軌與步）。鬼牌不當長按牌。
    function rhythmMark(tid, st, c) {
      if (!world.rhythm || c.joker) return;
      if (erng('rhythm-hold', TRACK_CODE[tid], st)() < world.rhythm.holdRate) c.hold = true;
      // v3（段落節奏）：同一軌下一張在（拍擊點 1 拍＋按住 holdBeats 拍＋1 拍）內就不當長按牌——按住時那一軌不能來新牌。v2 以前每軌至少 4 拍一張，不受影響。
      if (c.hold && world.rhythm.rot >= 3) { var dk = env.deck && env.deck(), ns = dk && dk.nextSlotAfter ? dk.nextSlotAfter(tid, st) : null; if (ns !== null && ns - st < (2 + world.rhythm.holdBeats) * 4) delete c.hold; }
    }
    // 玩家放開按鍵：長按中的牌在 at ±winMs 內放開＝HOLD
    function rhythmRelease(tid) {
      var H = side.holds, h = H && H[tid];
      if (!h) return;
      delete H[tid];
      var err = T() - h.at;
      if (Math.abs(err) <= world.rhythm.winMs / 1000) {
        var pts = rhythmGain(me, world.rhythm.hold, T());
        emit({ type: 'rhythm', side: me, kind: 'hold', track: tid, pts: pts, mult: rhythmMult(rbOf(me)) });
      } else emit({ type: 'rhythm', side: me, kind: 'holdFail', track: tid, early: err < 0 });
    }
    // 每次推進：過期沒放開的長按收掉；FEVER 到期
    function rhythmTick(si) {
      var S = sides[si], t = T();
      if (S.holds) Object.keys(S.holds).forEach(function (tid) {
        if (t > S.holds[tid].at + world.rhythm.winMs / 1000) { delete S.holds[tid]; emit({ type: 'rhythm', side: si, kind: 'holdFail', track: tid, early: false }); rhythmReset(si); } // 按太久（製作人 2026-11-03）：歸零、FEVER 結束；早放照舊不歸零
      });
      if (S.rb && S.rb.feverUntil && t >= S.rb.feverUntil) feverStop(si, S.rb);
    }

    // NOVA 的輸入（控制器 novaAi.js 產生）：slap＝結算一個到期的拍牌決策；harmony＝快照仍相符才得分；queueCast／cast＝施法。
    function aiInput(act) {
      var S = nova;
      if ((act.type === 'harmony' || act.type === 'slap') && (ultOn('ultSever') || inUltPause(curStep()))) return; // W14c 斷界／奧義停發：NOVA 不能拍牌、不能共鳴（決策取消、沒有效果；共鳴寬限也不算）
      if (act.type === 'harmony') {
        var hzh = hushAt(curStep());
        if (hzh) { // W18e 靜默：NOVA 的共鳴同樣依 hushSlip（失手＝只扣能量，否則取消）；軌道碼用 9 和拍牌分開
          var slipH = S.ai && S.ai.hushSlip != null ? S.ai.hushSlip : 0.2;
          if (erng('nova-hush', 9, curStep())() < slipH) hushSlap(1, S, null, hzh);
          return;
        }
        var p = act.p, ids = activeIds();
        if (p.snap.some(function (c) { return c.banned; })) { emit({ type: 'aiHarmVoid', side: 1, res: 'banned' }); return; } // W18b：快照裡有 FORBIDDEN 失效牌，不再算共鳴（發事件讓畫面／量測看得到作廢）
        if (!ids.every(function (k, j) { return S.tops[k] === p.snap[j]; })) {
          // 寬限（與玩家同一規則）：快照被換掉的時刻 ≥ 按下時刻 − grace 也算
          var h = S.harmHist, okG = false, tNow = T();
          for (var i = h.length - 2; i >= 0 && !okG; i--) {
            if (h[i + 1].t < tNow - graceSec(S)) break;
            okG = h[i].tops.length === p.snap.length && h[i].tops.every(function (c, j) { return c === p.snap[j]; });
          }
          if (!okG) return;
        }
        aiScore('harm');
        emit({ type: 'aiHarmony', side: 1 });
      } else if (act.type === 'slap') {
        var q = act.p;
        if (S.tops[q.id] !== q.card || q.card.slapped) return;
        var hz = hushAt(curStep());
        if (hz) { // W18e 靜默：NOVA 大多忍住（出手取消、沒有效果），依難度 hushSlip 失手＝同玩家只扣能量。舊回放沒有 hushSlip → 0.2【推測】
          var slip = S.ai && S.ai.hushSlip != null ? S.ai.hushSlip : 0.2;
          if (erng('nova-hush', TRACK_CODE[q.id], Number.isFinite(q.card.step) ? q.card.step : curStep())() < slip) hushSlap(1, S, q.id, hz);
          return;
        }
        if (q.card.banned) { emit({ type: 'aiAct', side: 1, res: 'banned', track: q.id }); return; } // W18b：出手前被蓋章＝沒有效果（不計分、不斷連擊、不標 slapped）
        // W10a2：NOVA 拍鬼牌——與玩家相同，在標記 slapped 之前於結算當下重算必要性
        if (q.card.joker) q.act = jokerNeeded(harmonyInfoApi(S)) ? 'joker' : 'jokerWrong';
        q.card.slapped = true;
        // 公平規則：反應（排程時刻 t − 看到牌 t0）超過 Good 窗口＝late，與玩家相同：不得分、連擊歸零。
        if ((q.act === 'hit' || q.act === 'joker') && BA.judgeReaction((q.t - q.t0) * 1000) === 'late') { aiScore('late'); rhythmReset(1); emit({ type: 'aiAct', side: 1, res: 'late', track: q.id }); blowSmoke(1, q.id); return; }
        aiScore(q.act, q.card, q.id);
        if (world.rhythm) { // W23：NOVA 用排程出手時刻判踩拍；長按牌在出手時就依 q.hold（控制器擲好的）結算
          if (q.act === 'hit' || q.act === 'joker') {
            rhythmJudge(1, q.t0, q.id, q.t);
            if (q.card.hold) {
              if (q.hold) { var hp = rhythmGain(1, world.rhythm.hold, q.t); emit({ type: 'rhythm', side: 1, kind: 'hold', track: q.id, pts: hp, mult: rhythmMult(rbOf(1)) }); }
              else emit({ type: 'rhythm', side: 1, kind: 'holdFail', track: q.id, early: true });
            }
          } else rhythmReset(1);
        }
        if (q.act === 'hit' && q.card.flick != null && world.flick) { // W20：NOVA 拍中甩牌後依難度（novaOk）甩，照推薦那一份甩（自己的亂數流）
          var fr = erng('flick-nova', TRACK_CODE[q.id], Number.isFinite(q.card.step) ? q.card.step : curStep());
          if (fr() < world.flick.novaOk && world.tracks[TRACK_IDS[q.card.flick]].active) {
            emit({ type: 'flick', side: 1, track: q.id, dir: q.card.flick, ok: true, best: true, to: 0, delayMs: 120 + Math.floor(fr() * 180) });
            flickHit(1, 0, TRACK_IDS[q.card.flick], true);
          }
        }
        if (q.act === 'hit' || q.act === 'joker') q.card.flash = true;
        emit({ type: 'aiAct', side: 1, res: q.act, track: q.id });
        if (q.act === 'hit' || q.act === 'joker') blowSmoke(1, q.id); // W18a（Q-H2）：拍中吹散；jokerWrong／trap／wrong 不算
      } else if (act.type === 'queueCast') {
        // W16c：灼痕讓 NOVA 下一次施法額外消耗能量（只扣一次；不足就扣到 0）。
        var castExtra = S.castCostBonus || 0;
        if (castExtra) S.castCostBonus = 0;
        S.energy = Math.max(0, S.energy - cfg.abil[act.id].cost - castExtra);
        S.cast = { id: act.id, t: act.t, at: act.at, lane: (act.id === 'LOCK' || act.id === 'NOISE') ? epick(activeIds(), act.id === 'LOCK' ? 'lock' : 'noise', 2, act.at) : null };
        emit({ type: 'castQueued', side: 1, from: 1, to: 0, id: act.id, at: act.at, t: act.t, lane: S.cast.lane });
      } else if (act.type === 'cast') cast(1, 0, act.id, false, act.lane);
    }

    function slap(id) {
      if (!world.tracks[id] || !world.tracks[id].active) return;
      var hz = hushAt(curStep());
      if (hz) { hushSlap(me, side, id, hz); return; } // W18e 靜默：任何一拍都只扣能量
      var c = side.tops[id];
      if (!c || c.slapped) return;
      if (side.lock && (side.lock.id === id || side.lock.id2 === id) && curStep() < side.lock.until) { emit({ type: 'locked', side: me, track: id }); return; }
      if (c.banned) { emit({ type: 'bannedSlap', side: me, track: id }); return; } // W18b：FORBIDDEN 失效牌，拍了沒有任何作用（不 slapped、不計分、不斷連擊）
      // 鬼牌：在標記 slapped 之前算，否則它會把自己排除在萬用之外（Tier 1 必要性）。
      var jokerInfo = null;
      if (c.joker) { var jids = activeIds(); jokerInfo = harmonyInfoFor(jids.map(function (k) { return side.tops[k]; }), jids.length); }
      c.slapped = true;
      emit({ type: 'slapped', side: me, track: id, trap: !!c.trap });
      var res, grade;
      if (c.joker) {
        var jok = jokerNeeded(jokerInfo);
        if (!jok) {
          mistake(id, '拍錯鬼牌', 150);
          res = 'wrong';
        } else {
          var jms = env.mode() === 'tut' ? NaN : (T() - c.t0) * 1000;
          grade = BA.judgeReaction(jms);
          if (grade === 'late') {
            side.lates++;
            miss(id, 'late');
            res = 'late';
          } else {
            if (grade === 'perfect') side.perfects++; else side.goods++;
            hit(id, '鬼牌', 100, 8, grade);
            res = 'hit';
          }
        }
      } else if (c.trap) {
        mistake(id, '陷阱', 200, true);
        res = 'trap';
      } else if (isTarget(id)) {
        // 反應時間（音訊時鐘；暫停用 ctx.suspend，已排除暫停時間）。教學卡無 t0 → NaN → good。
        var ms = env.mode() === 'tut' ? NaN : (T() - c.t0) * 1000;
        grade = BA.judgeReaction(ms);
        if (grade === 'late') {
          side.lates++;
          miss(id, 'late');
          res = 'late';
        } else {
          if (grade === 'perfect') side.perfects++; else side.goods++;
          if (c.fx === 'ABL') {
            side.runDrops.push(c.abl);
            hit(id, null, 100, 8, grade, c.abl);
            emit({ type: 'drop', side: me, abl: c.abl });
          } else {
            var label = c.fx === 'RES' ? '◈ 能量' : isTwin(c, side.prevs[id]) ? '雙生' : '法則';
            hit(id, label, 100, c.fx === 'RES' ? 20 : 8, grade);
            if (c.flick != null && world.flick) { (side.flickWins = side.flickWins || []).push({ tid: id, dir: c.flick, until: T() + world.flick.winMs / 1000 }); emit({ type: 'flickOpen', side: me, track: id, dir: c.flick }); } // W20：開甩牌窗口（每張各自一個）
            if (c.blessed) addEnergy(BA.SCENE_CFG.cardEnergy); // W18c 靜謐賜牌：拍中被賜福的牌額外補能量（走 addEnergy，吃 FLOW／成長）
          }
          res = 'hit';
        }
      } else {
        mistake(id, '拍錯', 100);
        res = 'wrong';
      }
      if (world.rhythm) { // W23：拍中判踩拍、長按牌開始按住；其他結果歸零
        if (res === 'hit') {
          rhythmJudge(me, c.t0, id, T());
          if (c.hold) (side.holds || (side.holds = {}))[id] = { at: c.t0 + (1 + world.rhythm.holdBeats) * rhythmBeat() };
        } else rhythmReset(me);
      }
      emit({ type: 'slapResult', side: me, track: id, res: res, grade: grade });
      if (res === 'hit' || res === 'late') blowSmoke(me, id); // W18a（Q-H2）：perfect／good／late 都算；拍錯、陷阱不算
    }

    // ---- 共鳴寬限（W6e2，Q5／Q-F4）：記錄頂牌組合的歷史，按下時往回看 harmonyGraceMs ----
    // W16a 終曲（FINALE）：期間寬限 400 → 900 ms（S 預設為目前作用中的 side；NOVA 結算時要自己傳 S）
    var graceSec = function (S) {
      S = S || side;
      if (S && S.finaleUntil && curStep() < S.finaleUntil) return (cfg.abil.FINALE.graceMs || 900) / 1000;
      return (cfg.harmonyGraceMs || 0) / 1000;
    };
    function recordTops(S, at, ids) {
      var h = S.harmHist;
      h.push({ t: at, tops: ids.map(function (k) { return S.tops[k]; }) });
      if (h.length > 12) h.splice(0, h.length - 12);
    }
    // 組合判定：'sum'／'same'＝成立；'trap'／'bad'＝不成立；null＝缺牌
    function harmEval(tops) { return harmEvalEx(tops, tops.length, true); }
    // 歷史中「結束時刻 ≥ now − grace」且成立的組合（不含目前這組）
    function graceHit(S, now, ids) {
      var h = S.harmHist, g = graceSec();
      for (var i = h.length - 2; i >= 0; i--) {
        if (h[i + 1].t < now - g) break;
        if (h[i].tops.length !== ids.length) continue;
        var r = harmEval(h[i].tops);
        if (r === 'sum' || r === 'same') return { r: r, tops: h[i].tops };
      }
      return null;
    }
    function harmony() {
      var now = T();
      if (inUltPause(curStep())) return; // W14c：停發中桌上沒有牌，共鳴不判
      var hz = hushAt(curStep());
      if (hz) { hushSlap(me, side, null, hz); return; } // W18e 靜默：共鳴也不得分，同拍牌只扣能量（製作人 2026-11-01）
      if (!isLinked() && !(now - side.linkOffT <= graceSec())) { mistake(null, '未連線', 50); emit({ type: 'harmonyResult', side: me, ok: false }); return; }
      if (side.harmonyClaimed) return;
      var act = activeIds();
      var tops = act.map(function (id) { return side.tops[id]; });
      if (tops.some(function (c) { return !c; })) return;
      side.harmonyClaimed = true;
      var info = harmonyInfoFor(tops, act.length), cur = info ? info.kind : null;
      var gh = cur === 'sum' || cur === 'same' ? null : graceHit(side, now, act);
      if (gh) { tops = gh.tops; info = harmonyInfoFor(tops, act.length); cur = info ? info.kind : null; }
      if (cur === 'trap') { mistake(null, '連線中有陷阱', 250, true); emit({ type: 'harmonyResult', side: me, ok: false }); return; }
      var sum = info ? info.sum : 0, same = cur === 'same';
      if (cur === 'sum' || same) {
        side.harmonies++;
        emit({ type: 'harmonyBurst', side: me, tracks: act });
        var label = cur === 'sum' ? '跨軌共鳴 Σ' + info.target : '跨軌共鳴 同色';
        if (info.jokers) label += '（鬼牌）';
        hit(null, label, has('HARMONYCALC') ? 550 : 500, 18);
        emit({ type: 'harmonyResult', side: me, ok: true, grace: !!gh });
      } else {
        mistake(null, '不和諧 Σ' + sum + (info && info.jokers ? ' + ★' : ''), 150);
        emit({ type: 'harmonyResult', side: me, ok: false });
      }
    }

    // ---------- 能力 ----------
    // 玩家施法的生效步：下一小節開頭；距離不足 1 拍（4 步）就再下一小節（Q-F9）
    function nextCastStep(st) { var a = (Math.floor(st / 16) + 1) * 16; return a - st < 4 ? a + 16 : a; }
    function useAbility(i) {
      var id = side.loadout[i];
      var a = abilOf(id);
      if (!a) return;
      if (a.passive) { emit({ type: 'ability', side: me, id: id, ok: false, reason: 'passive' }); return; }
      // W10a（Q-H9）：反制待命一次只能一張（ABSORB／MIRROR／DECOY），拒絕、不扣能量
      if ((id === 'ABSORB' || id === 'MIRROR' || id === 'DECOY') && (side.shield || side.mirror || side.decoy)) { emit({ type: 'ability', side: me, id: id, ok: false, reason: 'armed' }); return; }
      if (id === 'CLEANSE' && !controlledAt(side, curStep()) && !BA.sceneSmokeLive(side, curStep())) { emit({ type: 'ability', side: me, id: id, ok: false, reason: 'nothing' }); return; }
      if (a.hex && !rivalOn()) { emit({ type: 'ability', side: me, id: id, ok: false, reason: 'noRival' }); return; }
      if (a.hex && rivalOn()) { var tg = targetOf(me, id); if (castBlockedAt(tg, id, nextCastStep(curStep()))) { emit({ type: 'ability', side: me, id: id, ok: false, reason: stealUsed(tg, id) ? 'stealUsed' : 'immune' }); return; } } // 排隊時就能預知：拒絕、不扣能量（Q-F7）
      if (a.hex && side.castQ) { emit({ type: 'ability', side: me, id: id, ok: false, reason: 'queued' }); return; } // 每方同時最多 1 個排隊中的施法
      var cost = a.cost; // W10c5 天賦：施法效率（干擾卡）、反制強化（反制卡）
      if (a.hex && talOf(side, 'hexCostPct')) cost = Math.round(cost * (1 - talOf(side, 'hexCostPct')));
      else if (COUNTER_CARDS[id] && talOf(side, 'counterCostPct')) cost = Math.round(cost * (1 - talOf(side, 'counterCostPct')));
      // W16a 餘燼（EMBER）：16 步內下一張能力卡費用減半（不疊加；最低 minCost）。EMBER 自己不吃。
      var emberOn = id !== 'EMBER' && side.emberUntil && curStep() < side.emberUntil;
      if (emberOn) {
        var em = cfg.abil.EMBER || { pct: 0.5, minCost: 8 };
        cost = Math.max(em.minCost || 8, Math.round(cost * (1 - (em.pct || 0.5))));
      }
      if (BA.abilSpent(side, id)) { emit({ type: 'ability', side: me, id: id, ok: false, reason: 'limit' }); return; } // W10d 步驟 4：每場次數上限（maxUses），拒絕不扣能量
      if (id === 'TIMESTOP' && side.stopUntil > 0 && curStep() < side.stopUntil) { emit({ type: 'ability', side: me, id: id, ok: false, reason: 'active' }); return; } // W10d 覆核：凍結中再放會浪費次數，拒絕、不扣能量、不計次
      if (side.energy < cost) { emit({ type: 'ability', side: me, id: id, ok: false, reason: 'energy', cost: cost }); return; }
      side.energy -= cost;
      if (emberOn) side.emberUntil = 0; // 餘燼：減免用掉就結束（被拒絕時不會走到這裡，點數保留）
      if (a.maxUses && USE_KEYS[id]) side[USE_KEYS[id]] = BA.abilUses(side, id) + 1;
      var st = curStep();
      if (id === 'FORESIGHT') {
        var fs = (BA.cardEffect) ? BA.cardEffect('FORESIGHT', (side.levels && side.levels.FORESIGHT) || 1) : null;
        side.foreUntil = st + ((fs && fs.steps) || 16);
        activeIds().forEach(function (tid) {
          var deck = env.deck();
          if (!side.nexts[tid] && deck) { var ns = deck.nextSlotAfter(tid, st); if (ns !== null) side.nexts[tid] = cardFor(sideKey(me), tid, side.tops[tid], ns); }
          emit({ type: 'ghost', side: me, track: tid });
        });
      } else if (id === 'TIMESTOP') { side.stopUntil = st + 16; side.stopReward = true; }
      else if (id === 'FORCELINK') side.linkUntil = Math.max(side.linkUntil, st + 32);
      else if (id === 'ABSORB') side.shield = true;
      else if (id === 'MIRROR') side.mirror = true;
      else if (id === 'DECOY') side.decoy = true;
      else if (id === 'CLEANSE') { // 清除自己的 FOG／LOCK／FAKE／REVERSE（不清竊分、不退 STEAL），之後 16 步控制免疫
        var cl = [];
        if (st < side.fogUntil) cl.push('FOG');
        if (side.lock && st < side.lock.until) cl.push('LOCK');
        if (side.fakeLeft > 0) cl.push('FAKE');
        if (st < side.reverseUntil) cl.push('REVERSE');
        if (side.noise && st < side.noise.until) cl.push('NOISE');
        side.fogUntil = 0; side.lock = null; side.fakeLeft = 0; side.reverseUntil = 0; side.noise = null;
        if (side.smoke) { if (BA.sceneSmokeLive(side, st)) cl.push('SMOKE'); delete side.smoke; } // W18a（Q-H7）：會清煙；欄位只在存在時刪（golden 不變）
        var clEff = (BA.cardEffect) ? BA.cardEffect('CLEANSE', (side.levels && side.levels.CLEANSE) || 1) : null;
        side.immuneUntil = st + ((clEff && clEff.immune) || immuneSteps());
        emit({ type: 'cleansed', side: me, cleared: cl });
      }
      else if (id === 'OVERDRIVE') side.overUntil = st + cfg.abil.OVERDRIVE.steps;
      // W16a：餘燼（費用減半待命）、充能（PERFECT 額外能量）、預警（控制免疫待命）、賭注（PERFECT／GOOD 分數倍率）、終曲（共鳴強化）
      else if (id === 'EMBER') side.emberUntil = st + (cfg.abil.EMBER.steps || 16);
      else if (id === 'CHARGE') { side.chargeUntil = st + (cfg.abil.CHARGE.steps || 16); side.chargeBar = -1; side.chargeN = 0; }
      else if (id === 'WARD') side.wardUntil = st + (cfg.abil.WARD.steps || 32);
      else if (id === 'GAMBLE') side.gambleUntil = st + (cfg.abil.GAMBLE.steps || 16);
      else if (id === 'FINALE') { side.finaleUntil = st + (cfg.abil.FINALE.steps || 32); side.finaleHits = 0; }
      else if (a.hex) { // W6e2（Q6、Q-F9）：排入下一小節開頭（距離不足 1 拍就再下一小節），生效時才結算
        var atStep = nextCastStep(st);
        var castTo = targetOf(me, id); // 施法時就決定目標（名次在排隊當下），生效時照排隊時的目標結算
        side.castQ = { id: id, at: atStep, lane: (id === 'LOCK' || id === 'NOISE') ? epick(activeIds(), id === 'LOCK' ? 'lock' : 'noise', 1, atStep) : null };
        if (sides.length > 2) side.castQ.to = castTo; // 兩個 side 時目標固定是對面，不另存（狀態快照不變）
        emit({ type: 'castQueued', side: me, from: me, to: castTo, id: id, at: atStep, t: env.songStart() + atStep * env.step(), lane: side.castQ.lane });
      }
      emit({ type: 'ability', side: me, id: id, ok: true, hex: !!a.hex });
      emit({ type: 'hud', side: me });
      emit({ type: 'abilityDone', side: me, id: id });
    }

    // 施法（舊 castOnRival＋castOnPlayer 合併，Q-C7：from／to 是 side 索引）。
    // ---- 控制上限與免疫（W6e2）----
    var immuneSteps = function () { return cfg.controlImmuneSteps || 16; };
    var isControl = function (id) { return (cfg.controlFx || []).indexOf(id) >= 0; };
    // at 步時目標是否受控中或免疫中（FAKE 次數無法預知何時用完 → 有剩就算受控）
    function blockedAt(D, at) {
      return controlledAt(D, at) || at < (D.immuneUntil || 0);
    }
    function controlledAt(D, at) { return at < D.fogUntil || (!!D.lock && at < D.lock.until) || D.fakeLeft > 0 || at < (D.reverseUntil || 0) || (!!D.noise && at < D.noise.until); }
    // 竊分：同一目標同時只能 1 個（重疊＝抵抗、退一半）
    function skimBlocked(to, id, at) { var k = sides[to].skim; return id === 'SKIM' && !!k && at < k.until; }
    function blocked(to, id, at) { return isControl(id) && blockedAt(sides[to], at); }
    // ---- W11：寵物助手（流明，解除型）----
    // 只在對 NOVA 的單人 PvE 生效。資料在 src/pets.js；沒載入時用流明的固定值（Node 測試可只載引擎）。
    // 注意：這個函式在 createMatch 開頭（init 套用時）就會被呼叫，不能依賴後面才賦值的 var。
    function petFallback() { return { id: 'LUME', role: 'cleanse', uses: 1, cooldown: 32, minSteps: 4, refund: [0, 0, 4, 8], ult: { id: 'SANCT', name: '曙光聖域', steps: 64 } }; }
    function petFallbackById(id) {
      if (id === 'LUME') return petFallback();
      if (id === 'NOCT') return { id: 'NOCT', role: 'drain', uses: 6, interval: 32, firstAt: 32, drain: 16, drainBonus: [0, 0, 1, 2], ult: { id: 'ECLIPSE', name: '全蝕', steps: 32 } };
      if (id === 'REND') return { id: 'REND', role: 'attack', target: 'delay', delay: 0.25, interval: 48, firstAt: 48, uses: 4, bonus: [0, 0, 0.05, 0.10], ult: { id: 'SEVER', name: '斷界', steps: 16 } };
      if (id === 'SCORCH') return { id: 'SCORCH', role: 'attack', target: 'castCost', costBonusBase: 12, interval: 64, firstAt: 64, uses: 3, bonus: [0, 0, 2, 4], ult: { id: 'BURN', name: '焚天', steps: 32 } };
      return null;
    }
    function petDefOf(P) {
      var id = typeof P === 'string' ? P : (P && P.id);
      if (!id) return null;
      return (BA.petById && BA.petById(id)) || petFallbackById(id);
    }
    // W16c：寵物清單（1 隻時沿用 side.pet，2 隻時用 side.pets；golden 不帶寵物，不受影響）。
    function petsOf(D) { return D.pets && D.pets.length ? D.pets : (D.pet ? [D.pet] : []); }
    function petGroup(def) { return def && def.role === 'cleanse' ? 'guard' : 'offense'; }
    // 同型（兩隻都守或都攻）→ 效果 ×BA.PET_STACK；一守一攻 → 100%。
    function petMult(D, def) {
      var list = petsOf(D);
      if (list.length < 2) return 1;
      var g = petGroup(def);
      for (var i = 0; i < list.length; i++) {
        var d = petDefOf(list[i]);
        if (!d || petGroup(d) !== g) return 1;
      }
      return BA.PET_STACK;
    }
    function petResonates(D, def) {
      var list = petsOf(D);
      if (list.length < 2) return false;
      var g = petGroup(def);
      for (var i = 0; i < list.length; i++) {
        var d = petDefOf(list[i]);
        if (!d || petGroup(d) !== g) return false;
      }
      return true;
    }
    function normalizePet(P) {
      var def = petDefOf(P);
      if (!def) return null;
      var o = typeof P === 'string' ? {} : P;
      var st = { id: def.id, cdUntil: Math.max(0, (o.cdUntil || 0) | 0), uses: Math.max(0, (o.uses || 0) | 0) };
      // W12c：羈絆等級。Lv1 不寫欄位，讓既有 golden 的狀態快照逐位元不變。
      var lv = Math.max(1, Math.min(3, (o.level || 1) | 0));
      if (lv > 1) st.level = lv;
      // W12：吸能量型多一個 nextAt；W16c：攻擊型也用 nextAt。只在這些 role 上加欄位，流明的狀態快照與既有 golden 不變。
      if (def.role === 'drain' || def.role === 'attack') st.nextAt = Math.max(0, (o.nextAt != null ? o.nextAt : (def.firstAt || def.interval || 32)) | 0);
      return st;
    }
    // W14c 奧義計量：只在對 NOVA 的單人局、還沒放過；值變了才發事件（滿格 full=true）
    function ultGain(D, n) {
      if (!D || !D.ult || D.ult.used || P2 || !rivalOn() || !(n > 0)) return;
      var g = Math.min(cfg.ult.max, D.ult.g + n);
      if (g === D.ult.g) return;
      D.ult.g = g;
      emit({ type: 'ultGauge', side: sides.indexOf(D), g: g, full: g >= cfg.ult.max });
    }
    // W14c 奧義發動：計量滿、第 minBar 小節後、曲子剩 ≥ endGuardBars 小節；該格是 Lv3 且有奧義。一場一次（兩格擇一）。
    // 下一小節開頭起停發 pauseSteps（雙方），停發結束那一步（land）效果落地，持續 def.ult.steps。
    function ultFire(slot) {
      var U = side.ult;
      if (!U || P2 || !rivalOn()) return;
      var deny = function (why) { emit({ type: 'ultDenied', side: me, slot: slot, why: why }); };
      if (U.used) return deny('used');
      var P = petsOf(side)[slot | 0], def = P && petDefOf(P);
      if (!P || (P.level || 1) < 3 || !def || !def.ult) return deny('slot');
      if (U.g < cfg.ult.max) return deny('gauge');
      var st = curStep(), bar = Math.floor(st / 16);
      if (bar < cfg.ult.minBar) return deny('early');
      if (env.totalSteps && env.totalSteps - st < cfg.ult.endGuardBars * 16) return deny('late');
      var from = (bar + 1) * 16, land = from + cfg.ult.pauseSteps;
      U.used = true; U.id = def.ult.id; U.slot = slot | 0; U.from = from; U.land = land; U.until = land + def.ult.steps; U.phase = 'pause';
      world.ultPause = { from: from, to: land };
      if (def.ult.id === 'SANCT') { side.fogUntil = 0; side.lock = null; side.reverseUntil = 0; side.noise = null; side.fakeLeft = 0; } // 曙光聖域：按下當下解除自己身上的控制
      emit({ type: 'ultGo', side: me, slot: U.slot, id: U.id, from: from, land: land });
      emit({ type: 'hud', side: me });
    }
    // 每次推進：停發結束→效果落地；到期→收尾（欄位用完就刪，快照乾淨）
    function ultTick(D) {
      var U = D.ult, st = curStep();
      if (!U || !U.phase) return;
      // 停發一開始：雙方桌上的牌清掉（比照跑車撞牌：留殘影、不算漏拍、不動分數連擊）——演出時牌桌安靜，NOVA 也不能趁機得分
      if (U.phase === 'pause' && !U.swept && st >= U.from) {
        U.swept = true;
        var swept = {};
        for (var si = 0; si < sides.length; si++) {
          var S = sides[si];
          if (!S || (S.kind === 'ai' && !S.on)) continue;
          activeIds().forEach(function (id) { var c = S.tops[id]; if (!c) return; S.prevs[id] = c; S.tops[id] = null; (swept[si] = swept[si] || []).push(id); });
        }
        emit({ type: 'ultSweep', side: -1, swept: swept });
      }
      if (U.phase === 'pause' && st >= U.land) {
        U.phase = 'on';
        delete world.ultPause;
        if (U.id === 'SANCT') D.ultSanct = U.until;
        else if (U.id === 'ECLIPSE') { nova.energy = 0; nova.cast = null; nova.ultEclipse = U.until; } // 已排隊的施法取消、能量不退
        else if (U.id === 'SEVER') nova.ultSever = U.until;
        else if (U.id === 'BURN') nova.ultBurn = U.until;
        emit({ type: 'ultLand', side: me, id: U.id, until: U.until });
        emit({ type: 'hud', side: me });
      } else if (U.phase === 'on' && st >= U.until) {
        U.phase = 'done';
        delete D.ultSanct; delete nova.ultEclipse; delete nova.ultSever; delete nova.ultBurn;
        emit({ type: 'ultEnd', side: me, id: U.id });
      }
    }
    var ultOn = function (key) { var u = nova && nova[key]; return !!u && curStep() < u; };
    function inUltPause(step) { var p = world.ultPause; return !!p && Number.isFinite(step) && step >= p.from && step < p.to; }
    // NOVA 的控制命中玩家後呼叫：依 FOG → LOCK → REVERSE → NOISE → FAKE 解除 1 個。
    // 不改 immuneUntil、不改分數／能量／連擊／疊層，也不新增亂數。
    function petReact(D, id, st, to) {
      // P2 的人類 side 也有 on=true（畫面用），所以不能只靠 rivalOn()；多人類局一律停用。
      if (P2 || !rivalOn() || !isControl(id)) return null;
      var list = petsOf(D);
      for (var i = 0; i < list.length; i++) {
        var P = list[i], def = petDefOf(P);
        if (!def || def.role !== 'cleanse') continue;
        if ((P.uses || 0) >= def.uses) continue;
        if (st < (P.cdUntil || 0)) continue;
        var target = null;
        if (st < D.fogUntil) target = 'FOG';
        else if (D.lock && st < D.lock.until) target = 'LOCK';
        else if (st < (D.reverseUntil || 0)) target = 'REVERSE';
        else if (D.noise && st < D.noise.until) target = 'NOISE';
        else if (D.fakeLeft > 0) target = 'FAKE';
        if (!target) continue;
        // 剩不到 1 拍（4 步）就不浪費次數；FAKE 只看還有沒有假牌（fakeLeft 是張數，不是步數）。
        if (target !== 'FAKE') {
          var left = target === 'FOG' ? D.fogUntil - st : target === 'LOCK' ? D.lock.until - st : target === 'NOISE' ? D.noise.until - st : D.reverseUntil - st;
          if (left <= (def.minSteps || 4)) continue;
        }
        if (target === 'FOG') D.fogUntil = 0;
        else if (target === 'LOCK') D.lock = null;
        else if (target === 'REVERSE') D.reverseUntil = 0;
        else if (target === 'NOISE') D.noise = null;
        else D.fakeLeft = 0;
        P.uses = (P.uses || 0) + 1;
        P.cdUntil = st + (def.cooldown || 32);
        // W12c：Lv2／Lv3 解除時回復玩家能量（不增加解除次數）。W16c：同型 ×0.75＋共鳴返還 6。
        var mult = petMult(D, def);
        var refund = Math.round(((def.refund && def.refund[P.level || 1]) || 0) * mult);
        if (petResonates(D, def)) refund += BA.PET_RESONANCE.guard;
        if (refund > 0) {
          var maxE = 100 + (rivalOn() && D.growth ? (D.growth.energyMax || 0) : 0) + capBonus(D);
          D.energy = Math.max(0, Math.min(maxE, (D.energy || 0) + refund));
        }
        var ev = { type: 'petAct', side: to, id: def.id, cleared: target, uses: P.uses, left: Math.max(0, def.uses - P.uses) };
        if (refund > 0) ev.refund = refund; // Lv1 不帶欄位：既有事件與 golden 不變
        emit(ev);
        return target;
      }
      return null;
    }
    // W12：宵（吸能量型）；W16c：裂爪／灼痕（攻擊型）。各自有 nextAt，次數用完就停。
    // 不改分數／牌堆／控制；NOVA 沒能量時，吸能量與施法加耗不扣次數，等下一個間隔再試。
    function petTick(D) {
      if (P2 || !rivalOn()) return null;
      var list = petsOf(D), st = curStep(), did = null;
      for (var i = 0; i < list.length; i++) {
        var P = list[i], def = petDefOf(P);
        if (!def || (def.role !== 'drain' && def.role !== 'attack')) continue;
        if ((P.uses || 0) >= def.uses) continue;
        if (st < (P.nextAt || 0)) continue;
        var interval = def.interval || 32, mult = petMult(D, def), amount;
        if (def.role === 'drain') {
          amount = Math.round(((def.drain || 6) + ((def.drainBonus && def.drainBonus[P.level || 1]) || 0)) * mult);
          var amt = Math.min(nova.energy || 0, amount);
          if (amt <= 0) { P.nextAt = st + interval; continue; } // 沒能量：不浪費次數
          nova.energy -= amt;
          if (petResonates(D, def)) nova.energy = Math.max(0, nova.energy - BA.PET_RESONANCE.offense);
          P.uses = (P.uses || 0) + 1;
          P.nextAt = st + interval;
          emit({ type: 'petAct', side: me, id: def.id, cleared: 'ENERGY', amount: amt, uses: P.uses, left: Math.max(0, def.uses - P.uses) });
          emit({ type: 'hud', side: me });
          did = amt;
          continue;
        }
        // 攻擊型：只改 NOVA 的既有模型參數，不新增亂數、不動牌堆。
        var delay = def.target === 'delay';
        if (!delay && (nova.energy || 0) <= 0) { P.nextAt = st + interval; continue; } // 沒能量：不浪費次數
        amount = (delay ? def.delay : def.costBonusBase) + ((def.bonus && def.bonus[P.level || 1]) || 0);
        amount = Math.round(amount * mult * 100) / 100;
        if (delay) nova.delayBonus = Math.max(nova.delayBonus || 0, amount);
        else nova.castCostBonus = Math.max(nova.castCostBonus || 0, amount);
        if (petResonates(D, def)) nova.energy = Math.max(0, (nova.energy || 0) - BA.PET_RESONANCE.offense);
        P.uses = (P.uses || 0) + 1;
        P.nextAt = st + interval;
        emit({ type: 'petAct', side: me, id: def.id, cleared: delay ? 'DELAY' : 'CASTCOST', amount: amount, uses: P.uses, left: Math.max(0, def.uses - P.uses) });
        emit({ type: 'hud', side: me });
        did = amount;
      }
      return did;
    }
    function applyControl(D, id, st, lockId, from) {
      // W10b：依施法方卡牌等級調整持續時間（玩家 side 有 levels）
      var caster = from !== undefined ? sides[from] : (D === nova) ? P1 : nova;
      var lv = (caster && caster.levels && caster.levels[id]) || 1;
      var branch = (caster && caster.branches && caster.branches[id]) || null;
      var eff = (BA.cardEffect) ? BA.cardEffect(id, lv, branch) : null;
      var steps = (eff && eff.steps) || 16;
      // W10c5 天賦：延長控制（施法者）、抗性（被控制的人類）；係數 1＝不變
      var k = (1 + talOf(caster, 'hexDurPct')) * (1 - talOf(D, 'controlResistPct'));
      if (k !== 1) steps = Math.max(1, Math.round(steps * k));
      if (id === 'FOG') D.fogUntil = st + steps;
      else if (id === 'FAKE') D.fakeLeft = 3;
      else if (id === 'NOISE') D.noise = { id: lockId, until: st + steps }; // W16a：一軌圖騰顯示錯誤（判定仍看真牌）
      else if (id === 'LOCK') {
        // W10d 步驟 3（Q-N5）：Lv3「lanes」分支鎖 2 軌；id2 取 id 之後的下一條啟用軌（循環），不新增亂數。
        // 其餘等級維持舊形狀 { id, until }，狀態快照與 golden 逐位元不變。
        if (eff && eff.lanes === 2) {
          var lids = activeIds(), li = lids.indexOf(lockId), lock2 = null;
          if (li >= 0 && lids.length > 1) lock2 = lids[(li + 1) % lids.length];
          D.lock = { id: lockId, id2: lock2, until: st + steps };
        } else D.lock = { id: lockId, until: st + steps };
      }
      else if (id === 'REVERSE') D.reverseUntil = st + (k !== 1 ? Math.max(1, Math.round((cfg.abil.REVERSE.steps || steps) * k)) : (cfg.abil.REVERSE.steps || steps));
      if (id === 'FOG' || id === 'LOCK' || id === 'REVERSE' || id === 'NOISE') D.immuneUntil = st + steps + immuneSteps();
    }
    // HUD 事件用 me：被抵抗時退能量的是施法者，而施法一律在施法者的 withSide 內結算（me＝from）；反射回來的不退能量。
    // 畫面上 'hud' 會重畫雙方，side 欄位不影響顯示；不改成 from 是為了單人局事件逐位元不變（NOVA 被抵抗時 me＝0）。
    function resist(from, to, id, reflected) {
      var C = sides[from];
      if (!reflected) C.energy = Math.min(100 + capBonus(C), C.energy + Math.floor(cfg.abil[id].cost / 2)); // 排隊後才被抵抗：退一半能量（Q-F7）
      emit({ type: 'cast', from: from, to: to, id: id, result: 'resisted' });
      emit({ type: 'hud', side: me });
    }
    function cast(from, to, id, reflected, lane) {
      var D = sides[to], st;
      if (D.kind === 'ai') { // → NOVA（NOVA 沒有吸收／反射）；W8 雙人局沒有這條路
        st = curStep();
        var lockId = (id === 'LOCK' || id === 'NOISE') ? (lane || epick(activeIds(), id === 'LOCK' ? 'lock' : 'noise', 1, st)) : null;
        var stolen = 0;
        if (blocked(to, id, st) || skimBlocked(to, id, st)) { resist(from, to, id, reflected); return; }
        if (isControl(id)) applyControl(D, id, st, lockId, from);
        else if (id === 'SKIM') D.skim = skimOf(from, st);
        else if (id === 'STEAL') {
          var CS = sides[from], stEff = (BA.cardEffect) ? BA.cardEffect('STEAL', (CS.levels && CS.levels.STEAL) || 1) : null;
          var amt = (stEff && stEff.amount) || 25;
          if (talOf(CS, 'stealPct')) amt = Math.round(amt * (1 + talOf(CS, 'stealPct'))); // 天賦「掠奪」
          stolen = Math.min(amt, D.energy); D.energy -= stolen; D.combo = 0;
        }
        if (id === 'STEAL') withSide(from, function () { addEnergy(stolen); });
        if (!reflected && talOf(sides[from], 'hexRefund')) withSide(from, function () { addEnergy(talOf(side, 'hexRefund')); }); // 天賦「連鎖」
        emit({ type: 'cast', from: from, to: to, id: id, reflected: !!reflected, result: 'hit' });
        return;
      }
      // W14c 曙光聖域：期間 NOVA 的任何干擾都反彈回 NOVA（反彈回去的 reflected=true 走 NOVA 分支，不會再彈）
      if (sides[from].kind === 'ai' && D.ultSanct && curStep() < D.ultSanct) {
        emit({ type: 'cast', from: from, to: to, id: id, result: 'sanct' });
        cast(to, from, id, true, null);
        emit({ type: 'hud', side: to });
        return;
      }
      // W10c5 天賦「鐵壁」：每段開頭第一次 NOVA 的干擾自動擋下（不給能量、不給免疫）
      if (sides[from].kind === 'ai' && talOf(D, 'ironWall') && D.talWallSec !== secKey()) {
        D.talWallSec = secKey();
        emit({ type: 'cast', from: from, to: to, id: id, result: 'ironWall' });
        emit({ type: 'hud', side: to });
        return;
      }
      // 反制優先序（Q-H9）：MIRROR → DECOY → ABSORB（一次只會有一張待命）
      if (D.mirror) {
        D.mirror = false;
        emit({ type: 'cast', from: from, to: to, id: id, result: 'reflected' });
        cast(to, from, id, true, null);
        emit({ type: 'hud', side: to });
        return;
      }
      if (D.decoy) { // 誘餌：吃掉這次干擾，無效果、不給能量、不給免疫；施法者不退能量
        D.decoy = false;
        emit({ type: 'cast', from: from, to: to, id: id, result: 'decoyed' });
        emit({ type: 'hud', side: to });
        return;
      }
      if (D.shield) {
        D.shield = false;
        withSide(to, function () { addEnergy(15); });
        emit({ type: 'cast', from: from, to: to, id: id, result: 'absorbed' });
        emit({ type: 'hud', side: to });
        return;
      }
      st = curStep();
      var hadCombo = D.combo > 0;
      // W16a：預警（WARD）在控制生效前擋下；不給免疫、不退能量（與 ABSORB 不同）
      if (isControl(id) && D.wardUntil && st < D.wardUntil) { emit({ type: 'cast', from: from, to: to, id: id, result: 'warded' }); emit({ type: 'hud', side: to }); return; }
      if (castBlockedAt(to, id, st)) { resist(from, to, id); return; } // Q-K4：排隊後別人先偷了同一目標，也算被抵抗（退一半能量）
      if (isControl(id)) applyControl(D, id, st, (id === 'LOCK' || id === 'NOISE') ? (lane || epick(activeIds(), id === 'LOCK' ? 'lock' : 'noise', 2, st)) : null, from);
      else if (id === 'SKIM') D.skim = skimOf(from, st);
      else if (id === 'STEAL') { D.energy = Math.max(0, D.energy - 25); D.combo = 0; D.layerMeter = BA.layerDrop(D.layerMeter, cfg.layers.thresholds, 2); sides[from].energy = Math.min(100 + capBonus(sides[from]), sides[from].energy + 25); if (world.stolen) world.stolen[to] = true; }
      emit({ type: 'cast', from: from, to: to, id: id, result: 'hit' });
      if (sides[from].kind === 'ai') ultGain(D, cfg.ult && cfg.ult.hitBy); // W14c：被 NOVA 干擾／竊取命中＝奧義計量一大格（擋下的不算）
      if (isControl(id)) petReact(D, id, st, to); // W11：流明在 cast 之後、hud 之前解除
      if (id === 'STEAL' && hadCombo) emit({ type: 'feedback', side: to, id: 'comboDown', track: null }); // STEAL 歸零連擊並退 2 層（W6e2）；其餘卡不抽層
      emit({ type: 'layers', side: to, level: BA.layerLevel(D.layerMeter, cfg.layers.thresholds) });
      emit({ type: 'hud', side: to });
    }
    function castOut(id, reflected) { cast(0, 1, id, reflected); }
    function castOn(id) { cast(1, 0, id); }

    // step＝這張牌的排程步（特效的作用小節以排程為準，不受掉幀影響；鏡像牌堆需要雙方一致）。
    function applyFx(tid, c, step) {
      var st = Number.isFinite(step) ? step : curStep();
      if (env.kind() === 'tut1') emit({ type: 'fxTip', side: me, fx: c.fx });
      var tr = world.tracks[tid];
      if (c.fx === 'SWAP') {
        var tier = world.swapTier; // 換位等級（製作人 2026-11-03）：沒給＝舊規則（任何一軌、永久）
        if (tier === 0) return;
        if (tier != null && side.swapBack) swapRestore(me, st); // 前一次還沒換回：先換回再換新的（同時只有一組換位）
        var others = activeIds().filter(function (o) { return o !== tid; });
        if (tier === 1) { var adj = others.filter(function (o) { return Math.abs(side.slots[o] - side.slots[tid]) === 1; }); if (adj.length) others = adj; } // 等級 1：只換相鄰軌
        if (!others.length) return;
        var o = epick(others, 'fx-swap', TRACK_CODE[tid], st);
        var s = side.slots[tid]; // W10a：只換收到這張牌的那一方的版面（Q-H1；NOVA 沒有畫面、不收 fx）
        side.slots[tid] = side.slots[o]; side.slots[o] = s;
        if (tier != null) side.swapBack = { a: tid, b: o, bar: Math.ceil((st + 48) / 16) }; // 維持 3 小節，滿 3 小節後的小節第一拍換回
        emit({ type: 'fx', side: me, track: tid, fx: 'SWAP', step: st, other: o });
      } else if (c.fx === 'LINK') {
        side.linkUntil = Math.max(side.linkUntil, (Math.floor(st / 16) + 2) * 16);
        emit({ type: 'fx', side: me, track: tid, fx: 'LINK', step: st });
      } else if (c.fx === 'SHIFT') {
        side.shiftUntil = st + 32;
        side.shiftDir = erng('fx-shift', 0, st)() < 0.5 ? -1 : 1;
        emit({ type: 'fx', side: me, track: tid, fx: 'SHIFT', step: st, dir: side.shiftDir });
      } else if (c.fx === 'DOUBLE') {
        side.doubleBar[tid] = Math.floor(st / 16) + 1;
        emit({ type: 'fx', side: me, track: tid, fx: 'DOUBLE', step: st, bar: side.doubleBar[tid] });
      } else if (c.fx === 'REST') {
        tr.restBar = Math.floor(st / 16) + 1; // 排程時已設（consume），這裡同值
        emit({ type: 'fx', side: me, track: tid, fx: 'REST', step: st, bar: tr.restBar });
      }
    }

    // at＝這張牌的排程時刻（e.t）：反應時間的起點 t0。
    function deal(tid, step, at) {
      if (at === undefined) at = T();
      if (!world.tracks[tid].active) return;
      if (side.tops[tid] && !side.tops[tid].slapped && !side.tops[tid].blessed && isTarget(tid) && !hushAt(Number.isFinite(step) ? step : curStep())) miss(tid); // W18c：被賜福的牌沒拍不算漏拍；W18e：靜默中被蓋掉也不算
      var st0 = Number.isFinite(step) ? step : curStep();
      var nx = side.nexts[tid];
      // 預知的牌只有步相符才沿用。被丟棄時（倍速／超頻追加落點插在它前面），預取時扣掉的偽訊號次數要退回，
      // 否則那一次偽訊號從未出現就被用掉（W6a 待辦：fakeLeft 多扣一次）。
      if (nx && nx.step !== st0 && nx.overlay === 'FAKE') side.fakeLeft++;
      var c = (nx && nx.step === st0) ? nx : cardFor(sideKey(me), tid, side.tops[tid], st0);
      side.nexts[tid] = null;
      side.prevs[tid] = side.tops[tid] || side.prevs[tid]; // W18a（Q-W18-2）：頂牌被跑車清空（null）時保留殘影，下一張仍能雙生；開局兩者皆 null，結果不變
      side.tops[tid] = c;
      c.t0 = at;
      var inf = infectCard(me, tid, st0, c, at); // W18b §9 感染：被駭軌在警察登場前落下的新牌也變成駭客小丑牌（套在 applyFx 之前，fx 已清空）
      if (world.rhythm) rhythmMark(tid, st0, c); // W23：長按牌
      if (world.flick) { flickMark(me, tid, st0, c, side.prevs[tid]); flickCoverOnDeal(me, tid, at, cardIsTarget(c, side.prevs[tid])); } // W20：該拍的新牌發在停著的牌背底下才蓋
      if (inf) emit({ type: 'deal', side: me, track: tid, step: st0, at: at, card: c, infected: true });
      else emit({ type: 'deal', side: me, track: tid, step: st0, at: at, card: c });
      recordTops(side, at, activeIds());
      if (isLinked()) side.harmonyClaimed = false;
      if (c.fx === 'ABL' || c.fx === 'RES') { if (env.kind() === 'tut1') emit({ type: 'fxTip', side: me, fx: c.fx }); }
      else if (c.fx) applyFx(tid, c, step);
      if (st0 < side.foreUntil) { var ns = env.deck().nextSlotAfter(tid, st0); if (ns !== null) side.nexts[tid] = cardFor(sideKey(me), tid, c, ns); } // 預知：讀該軌下一個計畫落點的牌
      emit({ type: 'ghost', side: me, track: tid });
    }

    // ---- 段落 ----
    function enterSection(sec) {
      world.sec = sec;
      var lawChanged = world.law !== sec.law;
      world.law = sec.law;
      if (lawChanged) flickVoidAll(); // W20：法則換掉後不再是目標的牌拿掉箭頭
      emit({ type: 'law', law: sec.law, side: -1 });
      TRACK_IDS.forEach(function (id) {
        var t = world.tracks[id];
        var on = sec.tracks.includes(id);
        if (on && !t.active) { t.active = true; if (id === 'F') emit({ type: 'trackOn', side: -1, track: id }); }
        if (!on && t.active) t.active = false;
      });
      flickCoverPrune(); // W20：關掉的軌，等待中的牌背直接掀開
      emit({ type: 'section', side: -1, sec: sec, lawChanged: lawChanged, law: sec.law, layout: sec.layout });
    }
    // 換位到期（或被新換位取代）：把那兩軌換回來並發 fx（back＝true，畫面重排版面）
    function swapRestore(si, st) {
      var S = sides[si], b = S.swapBack;
      if (!b) return;
      var s = S.slots[b.a]; S.slots[b.a] = S.slots[b.b]; S.slots[b.b] = s;
      delete S.swapBack;
      emit({ type: 'fx', side: si, track: b.a, fx: 'SWAP', step: st, other: b.b, back: true });
    }
    function onBar(bar, at) {
      if (at === undefined) at = T();
      sides.forEach(function (S, si) { if (S && S.swapBack && bar >= S.swapBack.bar) swapRestore(si, bar * 16); });
      var sec = env.secOfBar(bar);
      var next = env.secOfBar(bar + 1);
      if (next.start === bar + 1 && next.law && next.law !== world.law) emit({ type: 'lawNext', side: -1, law: next.law });
      emit({ type: 'bar', side: -1, bar: bar, at: at });
      if (ai) ai.onBar(sec, at, bar); // NOVA 施法（舊 rivalMaybeCast）
      humanIdx.forEach(function (i) { emit({ type: 'layers', side: i, level: BA.layerLevel(sides[i].layerMeter, cfg.layers.thresholds) }); });
    }

    // 動態共鳴停牌期間被吃掉的牌，停牌結束時若等下一個計畫落點會超過 maxEmpty，就補發（以原計畫步 h.step 為鍵）。
    function releaseHeldDeal(st) {
      if (world.ultPause && inUltPause(st)) { world.heldDeal = null; return; } // W14c：停發中不補發
      var h = world.heldDeal, plan = world.dealPlan;
      if (!h || !plan || st < world.holdUntil) return;
      world.heldDeal = null;
      var nx = plan.nextAfter(st - 1);
      if (!plan.maxEmptySteps || !isFinite(nx) || nx - world.lastDealtStep <= plan.maxEmptySteps) return;
      var at = env.songStart() + st * env.step();
      var tid = trId(h.tr);
      emit({ type: 'heldRelease', side: -1, track: tid, step: h.step, atStep: st });
      // W8：停牌時正在時停的一方，這張牌在單人規則下是略過的，補發時也不給它（h.skip；單人局不會有這個欄位）
      humanIdx.forEach(function (i) { if (h.skip && h.skip.indexOf(i) >= 0) return; withSide(i, function () { deal(tid, h.step, at); }); }); if (ai) ai.onDeal(tid, h.step, at);
      world.lastDealtStep = st;
      var wt = world.tracks[tid];
      wt.lastDealStep = Math.max(wt.lastDealStep || 0, st);
    }
    // W18a 霓虹・跑車穿越：小節開頭撞掉兩軌「未被拍且已停留 ≥ 2 拍」的頂牌（每一方各自判斷）。
    // 不呼叫 miss、不動連擊／分數／能量：只把頂牌清成 null（Q-W18-1），殘影保留（Q-W18-2）。時停中的一方不動；沒開的 NOVA 不動。
    // 預告期間把那張牌拍掉（slapped）就安全。NOVA 排好的出手在 tick 時發現 tops 已不是該牌，自動取消。
    function sceneSweep(e) {
      if (e.kind === 'smoke') { sceneSmoke(e); return; }
      if (e.kind === 'hack' || e.kind === 'police' || e.kind === 'card' || e.kind === 'lily' || e.kind === 'hush') { emit({ type: 'sceneGo', side: -1, bar: e.bar, kind: e.kind, tracks: [], swept: {} }); return; } // W18b：只讓畫面開演，規則在 sceneAct
      var st = e.bar * 16, need = BA.SCENE_CFG.stayBeats * 4, swept = {}, hits = [];
      for (var si = 0; si < sides.length; si++) {
        var S = sides[si];
        if (!S || (S.kind === 'ai' && !S.on) || st < S.stopUntil) continue;
        (e.tracks || []).forEach(function (id) {
          var c = S.tops[id];
          if (!c || c.slapped || !(st - c.step >= need)) return; // c.step 缺（測試直接擺牌）時不撞
          S.prevs[id] = c; S.tops[id] = null;
          (swept[si] = swept[si] || []).push(id);
          hits.push({ side: si, track: id });
        });
      }
      // 畫面：車開始掃過（不論有沒有撞到牌），並帶上這一刻的結果（哪一方的哪幾軌被撞），讓動畫在車經過時才讓牌飛走、並明確告訴玩家有沒有觸發
      emit({ type: 'sceneGo', side: -1, bar: e.bar, tracks: e.tracks, swept: swept, kind: 'car' });
      hits.forEach(function (h) { emit({ type: 'sceneSweep', side: h.side, track: h.track, bar: e.bar }); });
    }
    // W18a 悍馬燻煙：小節開頭讓雙方那兩軌起煙 SCENE_CFG.smokeSteps 步。不撞牌、不動分數；不走 applyControl／castQ／resist，不給免疫。
    // 跳過的對象比照跑車（時停中的一方、沒開的 NOVA）。swept 一定是空物件（畫面端會讀 e.swept[0]）；不發 sceneSweep。
    function sceneSmoke(e) {
      var until = e.bar * 16 + BA.SCENE_CFG.smokeSteps, st = e.bar * 16, smoked = {}, tracks = e.tracks || [];
      for (var si = 0; si < sides.length; si++) {
        var S = sides[si];
        if (!S || (S.kind === 'ai' && !S.on) || st < S.stopUntil || !tracks.length) continue;
        S.smoke = { ids: tracks.slice(), until: until };
        smoked[si] = tracks.slice();
      }
      emit({ type: 'sceneGo', side: -1, bar: e.bar, tracks: e.tracks, kind: 'smoke', route: e.route || null, swept: {}, smoked: smoked });
    }
    // W18b 躁動：規則在 sceneAct（小節內 SCENE_CFG.actStep 步）才生效，目標在這一刻依各側「當下」的頂牌才選。
    // 只改各側自己那張牌物件的旗標（joker／hacked／banned），不碰共用牌堆；時停中的一方、沒開的 NOVA 跳過（同霓虹）。
    var liveCard = function (c) { return !!c && !c.slapped && !c.trap && !c.joker && !c.banned; }; // 可被駭／可被誤傷／可被感染的牌
    // 把一張牌改成駭客小丑牌（sceneAct 的駭客與 deal 的感染共用）：原本的 RES／ABL／雙生／法則全部失效；t0＝反應時間起點
    function hackCard(c, t0) { c.joker = true; c.hacked = true; c.num = 0; c.color = 'JOKER'; c.sym = '★'; c.fx = null; c.t0 = t0; if (c.flick != null) delete c.flick; } // W20：小丑牌不帶箭頭
    // W18b §9 感染（RW8）：world.sceneInfect＝{ track, untilStep }（只在駭客命中後存在）。sides[si] 在 step 落到 tid 的新牌 c
    // 若在感染期間（step < untilStep）、可被駭（liveCard）、該側不在時停、不是沒開的 NOVA → 改成駭客小丑牌，回傳 true。
    function infectCard(si, tid, step, c, at) {
      var I = world.sceneInfect, S = sides[si];
      if (!I || I.track !== tid || !(step < I.untilStep) || !liveCard(c) || !S || (S.kind === 'ai' && !S.on) || step < S.stopUntil) return false;
      hackCard(c, at);
      return true;
    }
    function sceneAct(e) {
      if (e.kind === 'police') delete world.sceneInfect; // 警察登場＝感染結束（RW8）；蓋章照常看當下桌上的小丑牌
      var st = e.kind === 'lily' ? e.bar * 16 + world.sceneFx.lilySteps : e.kind === 'hush' ? e.bar * 16 + world.sceneFx.hushSteps : e.bar * 16 + BA.SCENE_CFG.actStep[e.kind], ids = activeIds(), ok = [];
      for (var si = 0; si < sides.length; si++) {
        var S = sides[si];
        if (!S || (S.kind === 'ai' && !S.on) || st < S.stopUntil) continue;
        ok.push(si);
      }
      var novaIdx = -1; // NOVA 是哪一側（不寫死索引）
      for (var ni = 0; ni < sides.length; ni++) if (sides[ni] && sides[ni].kind === 'ai') { novaIdx = ni; break; }
      // W18e 靜謐・靜默結束：整段沒拍過的一方 +hushReward；超出上限的部分變成暫時延長，維持與靜默同樣的步數。
      if (e.kind === 'hush') {
        var hg = {}, hx = {}, held = [], hu = st + world.sceneFx.hushSteps, hr = BA.SCENE_CFG.serene.hushReward;
        ok.forEach(function (si) {
          var S = sides[si];
          if (S.hushLost && S.hushLost.bar === e.bar) return;
          var over = Math.max(0, S.energy + hr - capOf(S));
          S.energy += hr; held.push(si); hg[si] = hr; hx[si] = over;
          if (over > 0) { S.energyCapBonus = { amt: capBonus(S) + over, until: hu }; emit({ type: 'energyCap', side: si, cap: capOf(S), until: hu }); }
        });
        emit({ type: 'sceneHush', side: -1, bar: e.bar, held: held, gain: hg, ext: hx, at: T() });
        return;
      }
      // W18c 靜謐・水晶百合：碎片抵達能量條那一刻，每個可受益的側 +lilyEnergy；超出目前上限的部分變成暫時延長（lilyCapSteps 步）。
      if (e.kind === 'lily') {
        var gain = {}, ext = {}, until = st + BA.SCENE_CFG.lilyCapSteps, g = BA.SCENE_CFG.lilyEnergy;
        ok.forEach(function (si) {
          var S = sides[si], over = Math.max(0, S.energy + g - capOf(S));
          S.energy += g;
          gain[si] = g; ext[si] = over;
          if (over > 0) { S.energyCapBonus = { amt: capBonus(S) + over, until: until }; emit({ type: 'energyCap', side: si, cap: capOf(S), until: until }); }
        });
        emit({ type: 'sceneLily', side: -1, bar: e.bar, sides: ok.slice(), gain: gain, ext: ext, at: T() });
        return;
      }
      // W18c 靜謐・賜牌：預告軌的頂牌在這一刻（依各側當下的牌與法則）轉成目標牌；預告軌不符合就往相鄰最近軌找，找不到該側落空。
      if (e.kind === 'card') {
        var LAW = world.law && BA.LAWS[world.law], pv = BA.sceneBlessLane(world.sceneFx.seed, e.bar, env.secOfBar(e.bar).tracks), pi = Math.max(0, ids.indexOf(pv));
        var order = ids.slice().sort(function (a, b) { return Math.abs(ids.indexOf(a) - pi) - Math.abs(ids.indexOf(b) - pi) || ids.indexOf(a) - ids.indexOf(b); });
        var lanes = {}, fizzled = [];
        ok.forEach(function (si) {
          var S = sides[si], got = null;
          for (var oi = 0; oi < order.length && !got && LAW; oi++) {
            var id = order[oi], c = S.tops[id], pc = S.prevs[id];
            if (!c || c.slapped || c.trap || c.joker || c.banned || cardIsTarget(c, pc)) continue;
            var tr = {}; for (var k in c) tr[k] = c[k]; // 先在複本上試：做得成目標牌才套用到原牌（例如 PAIR10 沒有殘影就做不成）
            LAW.make(tr, pc);
            if (!lawMatch(tr, pc)) continue;
            LAW.make(c, pc); c.blessed = true; c.t0 = T(); // 反應時間從降臨這一刻起算（同駭客）
            got = id;
          }
          if (got) lanes[si] = got; else fizzled.push(si);
        });
        if (ai && ai.onBless && lanes[novaIdx]) ai.onBless(lanes[novaIdx]); // NOVA 看到牌變了：對這張牌重新判定一次
        emit({ type: 'sceneBless', side: -1, bar: e.bar, kind: 'card', lanes: lanes, fizzled: fizzled, at: T() });
        return;
      }
      var live = liveCard;
      if (e.kind === 'hack') {
        var cand = ids.filter(function (id) { return ok.some(function (si) { return live(sides[si].tops[id]); }); });
        if (!cand.length) { emit({ type: 'sceneHack', side: -1, bar: e.bar, track: null, sides: [] }); return; }
        var pick = epick(cand, 'scene-hack', e.bar, 0), hit = [];
        ok.forEach(function (si) {
          var c = sides[si].tops[pick];
          if (!live(c)) return;
          var hadF = c.flick != null; // W20：被駭的牌拿掉箭頭，通知畫面熄掉地板箭頭
          hackCard(c, T()); if (hadF) emit({ type: 'flickVoid', side: si, track: pick }); // 反應時間從駭客這一刻起算（設計 §3.2／§3.4；NOVA onHack 也用駭客當下），否則放久的原牌一拍就判 late
          hit.push(si);
        });
        // 感染（§9.2／§10）：這條軌到 untilStep 為止。meta 有 paired（§10）：配對＝同群警察（下一項）的 actStep；沒配對＝駭客生效步＋soloInfectSteps。
        // 舊 meta 沒有 paired（Task 7）：緊接在後的 police 就是同組警察，找不到（測試強制 kind、沒有 meta）時用 bar＋pairGap
        var SF = world.sceneFx, bi = SF && SF.bars ? SF.bars.indexOf(e.bar) : -1, D = BA.SCENE_CFG.dystopia, until;
        if (bi >= 0 && SF.paired) until = SF.paired[bi] ? SF.bars[bi + 1] * 16 + BA.SCENE_CFG.actStep.police : st + D.soloInfectSteps;
        else until = ((bi >= 0 && SF.kinds && SF.kinds[bi + 1] === 'police') ? SF.bars[bi + 1] : e.bar + D.pairGap) * 16 + BA.SCENE_CFG.actStep.police;
        world.sceneInfect = { track: pick, untilStep: until };
        if (ai && ai.onHack && hit.indexOf(novaIdx) >= 0) ai.onHack(pick); // NOVA 看到牌變了：對這張牌重新判定一次（沿用鬼牌落下的判定）
        emit({ type: 'sceneHack', side: -1, bar: e.bar, track: pick, sides: hit, at: T() });
        return;
      }
      // police：各側各自看——有小丑牌（存在、未拍、未 banned）就全蓋；沒有就走共用的 50% 誤傷
      // banSeed＝印章斑駁的種子（bar×8＋軌序，雙方相同）：存在牌上，畫面重繪時才畫得回同一個印章；只在蓋章時設
      var ban = function (c, id, si) { c.banned = true; c.banSeed = e.bar * 8 + TRACK_IDS.indexOf(id); if (c.flick != null) { delete c.flick; emit({ type: 'flickVoid', side: si, track: id }); } }; // W20：失效牌不帶箭頭
      var hasJoker = {}, hits = {}, noJoker = [];
      ok.forEach(function (si) {
        var T0 = sides[si].tops;
        hasJoker[si] = ids.some(function (id) { var c = T0[id]; return !!c && c.joker && !c.slapped && !c.banned; });
        if (!hasJoker[si]) noJoker.push(si);
      });
      ok.forEach(function (si) {
        if (!hasJoker[si]) return;
        ids.forEach(function (id) { var c = sides[si].tops[id]; if (c && c.joker && !c.slapped && !c.banned) { ban(c, id, si); (hits[si] = hits[si] || []).push(id); } });
      });
      var misfire = noJoker.length > 0 && erng('scene-police', e.bar, 0)() < BA.SCENE_CFG.policeMisfire;
      if (misfire) {
        var mc = ids.filter(function (id) { return noJoker.some(function (si) { return live(sides[si].tops[id]); }); });
        if (mc.length) {
          var mp = epick(mc, 'scene-police', e.bar, 1);
          noJoker.forEach(function (si) { var c = sides[si].tops[mp]; if (live(c)) { ban(c, mp, si); (hits[si] = hits[si] || []).push(mp); } });
        }
      }
      emit({ type: 'sceneBan', side: -1, bar: e.bar, misfire: misfire, hits: hits });
    }
    // 拍中吹散（Q-H2）：從 sides[si] 的煙移除那一軌；空了就刪欄位。沒煙、那軌不在煙裡、已到期 → 什麼都不做。
    function blowSmoke(si, id) {
      var S = sides[si];
      if (!S || !S.smoke || curStep() >= S.smoke.until) return;
      var k = S.smoke.ids.indexOf(id);
      if (k < 0) return;
      S.smoke.ids.splice(k, 1);
      if (!S.smoke.ids.length) delete S.smoke;
      emit({ type: 'smokeBlow', side: si, track: id });
    }
    // 排程事件（index.html scheduleStep／sim 經 match.enqueue 推入引擎自己的佇列 Q）。共鳴停牌期間不落牌（玩家 deal 與 NOVA rdeal 都跳過）。
    function consume(e) {
      var held = curStep() < world.holdUntil;
      // 不在牌堆計畫中的落點（沒有牌）一律略過（W6e1 起沒有追加落點；保險：個人連線與譜面停牌重疊等邊角）
      var dk = env.deck();
      if (dk && (e.type === 'deal' || e.type === 'rdeal') && Number.isFinite(e.step) && !dk.cardAt(trId(e.type === 'deal' ? e.tr : e.id), e.step)) return;
      // W14c 奧義停發：這一小節雙方都不發新牌（不算略過次數、不算漏拍；停牌中留著的牌也丟掉，不在停發後補出）
      if ((e.type === 'deal' || e.type === 'rdeal') && inUltPause(e.step)) {
        if (e.type === 'deal') { world.lastDealtStep = e.step; world.heldDeal = null; emit({ type: 'ultSkip', side: -1, track: trId(e.tr), step: e.step }); }
        return;
      }
      if (e.type === 'deal') {
        var tid0 = trId(e.tr);
        // REST（全局，W6e1）：排程時就生效，不論玩家是否凍結／共鳴停牌（雙方一致）
        var pc = dk && Number.isFinite(e.step) ? dk.cardAt(tid0, e.step) : null;
        if (pc && pc.fx === 'REST') world.tracks[tid0].restBar = Math.floor(e.step / 16) + 1;
        // TIMESTOP（個人，Q1）：凍結期間自己的落點前進、算略過；不發牌、不算漏拍、不耗偽訊號；NOVA 照常
        if (!P2) {
          if (e.step < side.stopUntil) {
            side.skipped++; world.lastDealtStep = e.step; world.heldDeal = null;
            emit({ type: 'skip', side: me, track: tid0, step: e.step });
            return;
          }
          if (!held) { deal(trId(e.tr), e.step, e.t); world.lastDealtStep = e.step; world.heldDeal = null; }
          else if (world.dealPlan) world.heldDeal = { tr: e.tr, step: e.step };
        } else { // W8：鏡像牌堆，同一步發給每個人類 side；各自的 TIMESTOP 只讓自己略過
          var skip = [];
          humanIdx.forEach(function (i) {
            withSide(i, function () {
              if (e.step < side.stopUntil) { side.skipped++; skip.push(i); emit({ type: 'skip', side: me, track: tid0, step: e.step }); }
              else if (!held) deal(tid0, e.step, e.t);
            });
          });
          // 與單人局一致：沒被停牌擋住、或每一方都在時停（這步對誰都是略過）→ 這步算處理完；
          // 否則留給停牌結束時補發，並記下哪幾方在時停（補發時跳過它們）
          if (!held || skip.length === humanIdx.length) { world.lastDealtStep = e.step; world.heldDeal = null; }
          else if (world.dealPlan) world.heldDeal = { tr: e.tr, step: e.step, skip: skip };
        }
      }
      else if (e.type === 'rdeal') { if (!held && ai) ai.onDeal(e.id, e.step, e.t); }
      else if (e.type === 'section') enterSection(e.sec);
      else if (e.type === 'bar') onBar(e.bar, e.t);
      else if (e.type === 'scenePreview') emit({ type: 'scenePreview', side: -1, bar: e.bar, tracks: e.tracks, kind: e.kind || 'car', route: e.route || null }); // W18a：預告（只給畫面）
      else if (e.type === 'sceneSweep') sceneSweep(e);
      else if (e.type === 'sceneAct') sceneAct(e);
      else if (e.type === 'beat') { emit({ type: 'beat', side: -1, down: e.down }); if (ai) ai.onBeat(e.t, Math.round((e.t - env.songStart()) / env.step())); }
      else if (e.type === 'end') {
        // 曲尾：還沒生效的施法取消並退回能量（W6e2）
        humanIdx.forEach(function (i) { var H = sides[i]; if (H.castQ) { H.energy = Math.min(100 + capBonus(H), H.energy + cfg.abil[H.castQ.id].cost); H.castQ = null; } });
        if (!P2 && nova.cast) { nova.energy = Math.min(100 + capBonus(nova), nova.energy + cfg.abil[nova.cast.id].cost); nova.cast = null; }
        world.ended = true; emit({ type: 'end', side: -1 }); }
    }
    // 規則推進（共鳴邊緣＋停牌補發＋事件消化＋NOVA）＝舊 advanceRules(now)。
    function advance(now) {
      if (!(env.running() || env.mode() === 'tut')) return;
      for (var ci = 0; ci < sides.length; ci++) { // W18c：能量條延長到期 → 收回，能量夾回原上限
        var CS = sides[ci];
        if (CS && CS.energyCapBonus && curStep() >= CS.energyCapBonus.until) {
          delete CS.energyCapBonus;
          CS.energy = Math.min(CS.energy, capOf(CS));
          emit({ type: 'energyCap', side: ci, cap: capOf(CS), until: 0 });
        }
      }
      // link edge first, so a hold armed at a link-start step also covers that step's deals
      var st = curStep();
      // 全局停牌只由譜面 link 段的上升緣觸發（W6e1）
      var chartLinked = isChartLinkAt(st);
      if (chartLinked !== world.chartLinkedVis) {
        world.chartLinkedVis = chartLinked;
        if (chartLinked && env.running() && st >= 0) world.holdUntil = st + cfg.linkHoldSteps;
      }
      var linked = isLinked();
      if (linked !== world.linkedVis) { // 玩家的連線邊緣（畫面、共鳴資格）
        world.linkedVis = linked;
        if (linked) recordTops(side, T(), activeIds()); else side.linkOffT = T();
        side.harmonyClaimed = false;
        emit({ type: 'link', side: -1, on: linked, step: st, holdUntil: world.holdUntil });
      }
      if (P2) { // W8：其他人類 side 自己的連線邊緣（個人連線 FORCELINK／LINK 牌只算自己的）
        for (var li = 1; li < sides.length; li++) {
          var LS = sides[li], l2 = isLinkedAt(st, li);
          if (l2 !== LS.linkedVis) {
            LS.linkedVis = l2;
            if (l2) recordTops(LS, T(), activeIds()); else LS.linkOffT = T();
            LS.harmonyClaimed = false;
            emit({ type: 'link', side: li, on: l2, step: st, holdUntil: world.holdUntil });
          }
        }
      }
      if (env.running()) {
        releaseHeldDeal(st);
        var q = Q;
        while (q.length && q[0].t <= now) {
          var e = q.shift();
          consume(e);
          if (e.type === 'end') break;
        }
      }
      humanIdx.forEach(function (i) { withSide(i, humanTick); });
      if (rivalOn() && ai) ai.tick(now);
      if (world.rhythm) sides.forEach(function (S, si) { if (S) rhythmTick(si); }); // W23：長按過期、FEVER 到期
    }
    // 每個人類 side 每次推進：TIMESTOP 結束獎勵、排隊施法到期結算（單人局只有 sides[0]）。
    function humanTick() {
      // W10a2：TIMESTOP 結束獎勵——凍結結束那一步回升 1 層；已在最高層改 +能量（只觸發一次）
      if (side.stopReward && curStep() >= side.stopUntil) {
        side.stopReward = false;
        var TS = cfg.abil.TIMESTOP, thr = cfg.layers.thresholds, lv0 = BA.layerLevel(side.layerMeter, thr), reward;
        if (lv0 < thr.length) { side.layerMeter = BA.layerRaise(side.layerMeter, thr, TS.endLayers || 1); reward = 'layer'; }
        else { side.energy = Math.min(100 + capBonus(side), side.energy + (TS.endEnergy || 0)); reward = 'energy'; }
        emit({ type: 'timestopEnd', side: me, reward: reward, level: BA.layerLevel(side.layerMeter, thr) });
        emit({ type: 'layers', side: me, level: BA.layerLevel(side.layerMeter, thr) });
        emit({ type: 'hud', side: me });
      }
      // 玩家排隊中的施法：到生效步（下一小節開頭）才結算（W6e2）
      if (side.castQ && env.running() && curStep() >= side.castQ.at) { var pq = side.castQ; side.castQ = null; if (rivalOn()) cast(me, pq.to !== undefined ? pq.to : targetOf(me), pq.id, false, pq.lane); }
      // W12：吸能量型寵物（宵）按間隔觸發；只在單人 PvE，沒裝備時 side.pet 不存在。
      if (env.running() && petsOf(side).length) petTick(side);
      if (side.ult && side.ult.phase) ultTick(side); // W14c
    }

    function harmonyInfoApi(S, ids) {
      S = S || side;
      ids = ids || activeIds();
      return harmonyInfoFor(ids.map(function (k) { return S.tops[k]; }), ids.length);
    }
    var api = {
      world: world, sides: sides, twoPlayer: P2, humans: humanIdx.length, // twoPlayer＝多人類局旗標（名稱沿用）；humans＝人類 side 數
      targetOf: function (from, id, now) { var p = enter(now); try { return targetOf(from, id); } finally { leave(p); } }, // 干擾目標（W9a）：(from, id?, now?) → side 索引；now＝決定當下的時刻（同分隨機與擋住判斷依它）
      on: function (fn) { listeners.push(fn); return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },
      // input(sideIdx, {type:'slap', track}|{type:'harmony'}|{type:'ability', i}, now) → events[]
      input: function (sideIdx, act, now) {
        var p = enter(now);
        try {
          if (sides[sideIdx] && sides[sideIdx].kind === 'ai') aiInput(act);
          else withSide(sides[sideIdx] ? sideIdx : 0, function () { // W8：人類 side（單人局＝sides[0]）
            if (act.type === 'slap') slap(act.track);
            else if (act.type === 'harmony') harmony();
            else if (act.type === 'ability') useAbility(act.i);
            else if (act.type === 'ult') ultFire(act.slot); // W14c
            else if (act.type === 'flick') flickInput(act.dir); // W20
            else if (act.type === 'release' && world.rhythm) rhythmRelease(act.track); // W23：長按放開
          });
        } finally { var ev = leave(p); }
        return ev;
      },
      advance: function (now) { started = true; var p = enter(now); try { advance(now); } finally { var ev = leave(p); } return ev; },
      enqueue: function (e) { if (qFilter && !qFilter(e)) return; Q.push(e); },
      queue: function () { return Q; }, // 唯讀檢視（測試／除錯）；改動請走 enqueue
      filter: function (fn) { qFilter = fn || null; }, // 測試專用鉤子（W6f Q-G6）：入佇列前過濾，正式碼不用
      cast: function (from, to, id, now, lane) { var p = enter(now); try { cast(from, to, id, false, lane); } finally { var ev = leave(p); } return ev; }, // lane＝LOCK 鎖的軌（排隊時決定；線上客戶端副本用）
      cardFor: function (sideKey, trackId, prevView, step) { return cardFor(sideKey, trackId, prevView, step); },
      curStep: function (now) { return curStep(now); },
      stepSec: function () { return env.step(); }, // W23：模擬玩家算拍擊點用
      isLinkedAt: isLinkedAt,
      isLinked: function (now) { return isLinkedAt(curStep(now)); },
      isTarget: isTarget,
      cardIsTarget: cardIsTarget, // (card, prev) → 是否目標牌（依目前法則）；sim 統計用
      jokerNeeded: jokerNeeded, // (info) → 鬼牌是否缺口（W10a2）
      harmonyInfo: harmonyInfoApi, // (S?, ids?) → { kind, blank, target, jokers, sum }；UI／AI 共用
      harmonyEval: harmEvalEx, // (tops, nTracks, wild) → 'sum'|'same'|'bad'|'trap'|null（測試用）
      // 教學 place()：直接擺牌（不走牌堆）
      place: function (sideIdx, trackId, prev, top) { var S = sides[sideIdx] || P1; S.prevs[trackId] = prev; S.tops[trackId] = top; },
      snapshot: function () {
        return JSON.parse(JSON.stringify({ world: world, sides: sides }, function (k, v) {
          if (k === 'dealPlan' || k === 'base' || k === 'sec') return undefined;
          if (k === 'heldDeal' && v) return { tr: trId(v.tr), step: v.step };
          return v;
        }));
      },
      // W6d：取代 match.debug 的公開入口（Q-D1）。
      // setup：建立後、第一次 advance 前改初始狀態（之後呼叫丟錯）；其餘情況直接讀寫 sides[i]／world。
      setup: function (sideIdx, o) {
        if (started) throw new Error('match.setup: only before the first advance()');
        var S = sideIdx === -1 ? world : sides[sideIdx];
        Object.keys(o).forEach(function (k) { S[k] = o[k]; });
      },
      // feed：立刻消化一個排程事件（deal／rdeal／section／bar／beat／end），不經佇列。
      feed: function (e, now) { var p = enter(now); try { consume(e); } finally { var ev = leave(p); } return ev; },
      // dealNow：直接落一張牌（side 0＝玩家 deal，side 1＝NOVA 控制器），at＝排程時刻（反應時間起點 t0）。
      dealNow: function (sideIdx, trackId, step, at, now) {
        var p = enter(now);
        try { if (sides[sideIdx] && sides[sideIdx].kind === 'ai') { if (ai) ai.onDeal(trackId, step, at); } else withSide(sides[sideIdx] ? sideIdx : 0, function () { deal(trackId, step, at); }); } finally { var ev = leave(p); }
        return ev;
      },
      // 停牌補發（advance 內部也會呼叫）；gaps 測試逐步驅動用。
      releaseHeld: function (st, now) { var p = enter(now); try { releaseHeldDeal(st); } finally { var ev = leave(p); } return ev; },
      // NOVA 到期決策結算（advance 內部也會呼叫）。
      aiTick: function (now) { var p = enter(now); try { if (ai) ai.tick(T()); } finally { var ev = leave(p); } return ev; },
    };
    // NOVA 控制器：只讀狀態、產生 input(1, …)。沒載入 novaAi.js 時 NOVA 不動（Node 測試可單獨載引擎）。
    if (BA.createNovaController && !P2) ai = BA.createNovaController(api, { // W8：雙人局沒有 NOVA
      erng: erng, cardFor: cardFor, curStep: function () { return curStep(); }, isLinked: function (who) { return isLinkedAt(curStep(), who); }, now: T, blocked: function (to, id, at) { return blocked(to, id, at) || skimBlocked(to, id, at); }, stepSec: function () { return env.step(); }, recordTops: function (S, at) { recordTops(S, at, activeIds()); }, sceneInfect: function (S, id, step, c, at) { return infectCard(sides.indexOf(S), id, step, c, at); }, hushAt: hushAt,
      ultSevered: function (st) { return !!nova.ultSever && st < nova.ultSever; }, // W14c 斷界：被斬斷期間被蓋掉的目標牌不算 NOVA 漏拍
      // W20 甩牌：NOVA 新牌加箭頭；被甩中的軌回傳命中門檻倍率（沒有就 1）。都不取 nova-deal 流的亂數。
      flickMark: function (S, id, st, c, ref) { if (world.flick) flickMark(sides.indexOf(S), id, st, c, ref); },
      flickSlow: function (S, id, target) { return world.flick && flickCoverOnDeal(sides.indexOf(S), id, T(), target) ? world.flick.novaHit : 1; },
      // W23 節奏模式：NOVA 新牌標長按、漏拍歸零；rhythm()＝world.rhythm（沒有＝舊玩法）
      rhythm: function () { return world.rhythm || null; },
      rhythmMark: function (S, id, st, c) { if (world.rhythm) rhythmMark(id, st, c); },
      rhythmReset: function (S) { rhythmReset(sides.indexOf(S)); },
      cardIsTarget: cardIsTarget, activeIds: activeIds, harmonyInfo: harmonyInfoApi, jokerNeeded: jokerNeeded, mode: env.mode, cfg: cfg, emit: emit, trackCode: TRACK_CODE,
    });
    api.isBanned = function (c) { return !!(c && c.banned); }; // W18b：FORBIDDEN 失效牌（AI 共用）
    api.isBlessed = function (c) { return !!(c && c.blessed); }; // W18c：被賜福的牌
    api.hushAt = function (step) { return hushAt(step != null ? step : curStep()); }; // W18e：靜默窗口（畫面用）
    api.ai = ai;
    return api;
  };
  BA.MATCH_TRACK_IDS = TRACK_IDS;

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);

