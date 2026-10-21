// Beat Attack — 對局引擎核心（W6b）：Match{ world, sides[] }，只吃輸入與音訊時間、只吐事件。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出同一物件。不碰 document／audio／window。
// 依賴：BA.CONFIG、BA.LAWS、BA.eventRng、BA.judgeReaction、BA.layerLevel（src/config.js、deal.js、judge.js、layers.js）。
//
// W6b 只搬家、不改規則：本檔的函式與 index.html（main @ e1a7a40）的同名函式逐行對應，運算順序與亂數鍵都不變，
// 對局黃金向量（tests/browser/match-golden.mjs）逐位元一致。見 docs/construction/w6b-guidance.md。
// - 時間一律是「絕對音訊時刻」（與 index.html 的 clockNow() 相同），不是 songTime（W6f 才改）。
// - NOVA 仍走 index.html 的舊 rival 路徑，經 hooks 同步回呼（W6c 變成 sides[1]）。
// - 事件同步發出（match.on），順序＝原本 DOM／音效呼叫的順序。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  var TRACK_IDS = ['A', 'S', 'D', 'F'];
  var TRACK_CODE = { A: 1, S: 2, D: 3, F: 4 };

  function newSide(loadout) {
    return {
      kind: 'human', loadout: loadout || [],
      score: 0, combo: 0, maxCombo: 0, energy: 40,
      hits: 0, misses: 0, wrongs: 0, traps: 0, harmonies: 0, perfects: 0, goods: 0, lates: 0,
      runDrops: [], harmonyClaimed: false, foreUntil: 0,
      fogUntil: 0, lock: null, fakeLeft: 0, shield: false, mirror: false,
      tops: { A: null, S: null, D: null, F: null }, prevs: { A: null, S: null, D: null, F: null }, nexts: { A: null, S: null, D: null, F: null },
    };
  }
  function newWorld() {
    var w = {
      sec: null, law: null,
      linkUntil: 0, holdUntil: 0, stopUntil: 0, overUntil: 0, shiftUntil: 0, shiftDir: 1,
      dealPlan: null, laneGapSteps: 0, lastAnyDealStep: 0, lastDealtStep: 0, heldDeal: null,
      linkedVis: false, tutLink: false, ended: false,
      tracks: {},
    };
    TRACK_IDS.forEach(function (id, i) { w.tracks[id] = { id: id, slot: i, active: false, restBar: -1, doubleBar: -1, lastDealStep: -1 }; });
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
      queue: function () { return env.q; }, q: [],
      now: function () { return env.t0; },
    };
    return env;
  };

  // opts: { env, hooks, cfg, loadout, init: { side: {...}, world: {...} } }
  // env:   { songStart(), step(), secOfBar(bar), mode(), kind(), running(), seed(), deck(), queue(), now() }
  // hooks: { rivalOn(), onRivalDeal(id, step, at), onBar(sec, at, bar), rivalTick(now),
  //          castOnRival(id, {st, lockTrack}) → STEAL 偷到的量, stealFromPlayer(n), takeNovaFake() → bool }
  BA.createMatch = function (opts) {
    opts = opts || {};
    var cfg = opts.cfg || BA.CONFIG;
    var env = opts.env;
    var hooks = opts.hooks || {};
    var world = newWorld();
    var side = newSide(opts.loadout);
    if (opts.init && opts.init.world) Object.keys(opts.init.world).forEach(function (k) { world[k] = opts.init.world[k]; });
    if (opts.init && opts.init.side) Object.keys(opts.init.side).forEach(function (k) { side[k] = opts.init.side[k]; });
    var sides = [side];
    var listeners = [];
    var outs = [];
    var tNow = null; // 進入點（input／advance／castOn）設定的時刻；規則碼讀時間一律走 T()
    var T = function () { return tNow != null ? tNow : env.now(); };
    function enter(now) { var prev = tNow; tNow = now != null ? now : T(); outs.push([]); return prev; }
    function leave(prev) { tNow = prev; return outs.pop(); }
    function emit(e) {
      for (var i = 0; i < outs.length; i++) outs[i].push(e);
      for (var j = 0; j < listeners.length; j++) listeners[j](e);
    }
    var rivalOn = function () { return !!(hooks.rivalOn && hooks.rivalOn()); };

    // ---- 時間、連線、亂數 ----
    function curStep(now) { return Math.floor(((now != null ? now : T()) - env.songStart()) / env.step()); }
    function isLinkedAt(st) {
      if (env.mode() === 'tut') return world.tutLink;
      if (st < world.linkUntil) return true;
      var bar = Math.floor(st / 16);
      var sec = env.secOfBar(bar);
      return !!sec.link && (bar - sec.start) % 2 === 1;
    }
    function isLinked() { return isLinkedAt(curStep()); }
    var erng = function (kind, a, b) { return BA.eventRng(env.seed(), kind, a, b); };
    var epick = function (arr, kind, a, b) { return arr[Math.floor(erng(kind, a, b)() * arr.length)]; };

    // ---- 牌 ----
    var isTwin = function (c, p) { return !!p && (c.num === p.num || c.sym === p.sym); };
    var lawMatch = function (c, p) { return !!world.law && BA.LAWS[world.law].test(c, p); };
    var cardIsTarget = function (c, p) { return !!c && !c.trap && (c.fx === 'RES' || c.fx === 'ABL' || isTwin(c, p) || lawMatch(c, p)); };
    var isTarget = function (id) { return cardIsTarget(side.tops[id], side.prevs[id]); };
    var activeIds = function () { return TRACK_IDS.filter(function (id) { return world.tracks[id].active; }); }; // TRACK_DEFS 順序（不是 slot）
    var has = function (id) { return side.loadout.indexOf(id) >= 0; };
    function abilOf(id) {
      if (!id) return null;
      if ((cfg.abilPassive || []).indexOf(id) >= 0) return { passive: true };
      return cfg.abil[id] || null;
    }

    // side：'you'｜'nova'（舊 nextCard）。計畫落點讀預產生的牌；計畫外的追加落點用 extraAt（W6e1 移除）。
    function cardFor(sideKey, trackId, prevView, step) {
      var deck = env.deck();
      var st = Number.isFinite(step) ? step : curStep();
      var base = deck.cardAt(trackId, st) || deck.extraAt(trackId, st);
      var fake = false;
      if (base.fx !== 'ABL') {
        if (sideKey === 'you' && side.fakeLeft > 0) { side.fakeLeft--; fake = true; }
        else if (sideKey === 'nova' && hooks.takeNovaFake && hooks.takeNovaFake()) fake = true;
      }
      return deck.view(base, prevView, sideKey, trackId, st, fake);
    }

    // ---- 判定與計分 ----
    function mult() {
      var m = 1;
      if (curStep() < world.overUntil) m *= cfg.abil.OVERDRIVE.mult;
      if (has('FLOW') && side.combo >= 8) m *= 1.5;
      return m;
    }
    function addEnergy(n) {
      if (has('FLOW') && side.combo >= 8) n *= 1.5;
      side.energy = Math.max(0, Math.min(100, side.energy + Math.round(n)));
    }
    function scoreEv(delta) { emit({ type: 'score', side: 0, score: side.score, combo: side.combo, energy: side.energy, delta: delta }); }
    // drop：能力卡掉落的卡 id（文字「獲得【卡名】」由 index 組，卡名不進引擎）
    function hit(tr, label, base, en, grade, drop) {
      side.combo++; side.hits++;
      side.maxCombo = Math.max(side.maxCombo, side.combo);
      var gm = grade === 'perfect' ? cfg.judge.perfectMult : grade === 'good' ? cfg.judge.goodMult : 1;
      var pts = Math.round((base + Math.min(side.combo, 25) * 10) * mult() * gm);
      side.score += pts;
      addEnergy(en);
      scoreEv(pts);
      var custom = env.mode() === 'tut' || !!drop; // 教學／能力卡掉落：維持原文字
      if (tr) emit({ type: 'feedback', side: 0, id: grade === 'perfect' ? 'perfect' : 'good', track: tr, pts: pts, drop: drop || null,
        text: drop ? undefined : custom ? label + ' +' + pts : (grade === 'perfect' ? 'PERFECT' : 'GOOD') + ' +' + pts });
      else emit({ type: 'feedback', side: 0, id: 'harmony', track: null, pts: pts, drop: drop || null, text: drop ? undefined : label + ' +' + pts });
      emit({ type: 'feedback', side: 0, id: 'comboUp', track: null });
      if (tr) emit({ type: 'hitFx', side: 0, track: tr });
      emit({ type: 'layers', side: 0, level: BA.layerLevel(side.combo, cfg.layers.thresholds) });
      emit({ type: 'hud', side: 0 });
    }
    function mistake(tr, label, penalty, isTrap) {
      if (side.shield) {
        side.shield = false;
        addEnergy(15);
        scoreEv(0);
        emit({ type: 'feedback', side: 0, id: 'castBlocked', track: tr, text: '干擾吸收 +15' });
        emit({ type: 'hud', side: 0 });
        return;
      }
      var hadCombo = side.combo > 0;
      side.combo = 0;
      var before = side.score;
      if (env.mode() !== 'tut') {
        if (isTrap) side.traps++; else side.wrongs++;
        side.score = Math.max(0, side.score - penalty);
      }
      scoreEv(side.score - before);
      emit({ type: 'feedback', side: 0, id: isTrap ? 'trap' : 'wrong', track: tr, text: env.mode() === 'tut' ? label : label + ' −' + penalty });
      if (hadCombo) emit({ type: 'feedback', side: 0, id: 'comboDown', track: null });
      emit({ type: 'layers', side: 0, level: BA.layerLevel(side.combo, cfg.layers.thresholds) });
      emit({ type: 'hud', side: 0 });
    }
    function miss(tr, id) {
      id = id || 'miss';
      side.misses++;
      var hadCombo = side.combo > 0;
      emit({ type: 'feedback', side: 0, id: id, track: tr, text: env.mode() === 'tut' && id === 'miss' ? '漏拍' : undefined });
      side.combo = 0;
      scoreEv(0);
      if (hadCombo) emit({ type: 'feedback', side: 0, id: 'comboDown', track: null });
      emit({ type: 'layers', side: 0, level: BA.layerLevel(side.combo, cfg.layers.thresholds) });
      emit({ type: 'hud', side: 0 });
    }

    function slap(id) {
      if (!world.tracks[id] || !world.tracks[id].active) return;
      var c = side.tops[id];
      if (!c || c.slapped) return;
      if (side.lock && side.lock.id === id && curStep() < side.lock.until) { emit({ type: 'locked', side: 0, track: id }); return; }
      c.slapped = true;
      emit({ type: 'slapped', side: 0, track: id, trap: !!c.trap });
      var res, grade;
      if (c.trap) {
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
            emit({ type: 'drop', side: 0, abl: c.abl });
          } else {
            var label = c.fx === 'RES' ? '◈ 能量' : isTwin(c, side.prevs[id]) ? '雙生' : '法則';
            hit(id, label, 100, c.fx === 'RES' ? 20 : 8, grade);
          }
          res = 'hit';
        }
      } else {
        mistake(id, '拍錯', 100);
        res = 'wrong';
      }
      emit({ type: 'slapResult', side: 0, track: id, res: res, grade: grade });
    }

    function harmony() {
      if (!isLinked()) { mistake(null, '未連線', 50); emit({ type: 'harmonyResult', side: 0, ok: false }); return; }
      if (side.harmonyClaimed) return;
      var act = activeIds();
      var tops = act.map(function (id) { return side.tops[id]; });
      if (tops.some(function (c) { return !c; })) return;
      side.harmonyClaimed = true;
      if (tops.some(function (c) { return c.trap; })) { mistake(null, '連線中有陷阱', 250, true); emit({ type: 'harmonyResult', side: 0, ok: false }); return; }
      var sum = tops.reduce(function (s, c) { return s + c.num; }, 0);
      var same = tops.every(function (c) { return c.color === tops[0].color; });
      if (sum === 10 || same) {
        side.harmonies++;
        emit({ type: 'harmonyBurst', side: 0, tracks: act });
        hit(null, sum === 10 ? '跨軌共鳴 Σ10' : '跨軌共鳴 同色', 500, 18);
        emit({ type: 'harmonyResult', side: 0, ok: true });
      } else {
        mistake(null, '不和諧 Σ' + sum, 150);
        emit({ type: 'harmonyResult', side: 0, ok: false });
      }
    }

    // ---------- 能力 ----------
    function useAbility(i) {
      var id = side.loadout[i];
      var a = abilOf(id);
      if (!a) return;
      if (a.passive) { emit({ type: 'ability', side: 0, id: id, ok: false, reason: 'passive' }); return; }
      if (a.hex && !rivalOn()) { emit({ type: 'ability', side: 0, id: id, ok: false, reason: 'noRival' }); return; }
      if (side.energy < a.cost) { emit({ type: 'ability', side: 0, id: id, ok: false, reason: 'energy', cost: a.cost }); return; }
      side.energy -= a.cost;
      var st = curStep();
      if (id === 'FORESIGHT') {
        side.foreUntil = st + 16;
        activeIds().forEach(function (tid) {
          var deck = env.deck();
          if (!side.nexts[tid] && deck) { var ns = deck.nextSlotAfter(tid, st); if (ns !== null) side.nexts[tid] = cardFor('you', tid, side.tops[tid], ns); }
          emit({ type: 'ghost', side: 0, track: tid });
        });
      } else if (id === 'TIMESTOP') world.stopUntil = st + 16;
      else if (id === 'FORCELINK') world.linkUntil = Math.max(world.linkUntil, st + 32);
      else if (id === 'ABSORB') side.shield = true;
      else if (id === 'MIRROR') side.mirror = true;
      else if (id === 'OVERDRIVE') world.overUntil = st + cfg.abil.OVERDRIVE.steps;
      else if (a.hex) castOut(id);
      emit({ type: 'ability', side: 0, id: id, ok: true, hex: !!a.hex });
      emit({ type: 'hud', side: 0 });
      emit({ type: 'abilityDone', side: 0, id: id });
    }

    // 玩家 → NOVA（舊 castOnRival）。NOVA 的狀態仍在 index.html 的 rival，由 hooks.castOnRival 修改。
    function castOut(id, reflected) {
      var st = curStep();
      var lockTrack = id === 'LOCK' ? epick(activeIds(), 'lock', 1, st) : null;
      var stolen = hooks.castOnRival ? hooks.castOnRival(id, { st: st, lockTrack: lockTrack }) : 0;
      if (id === 'STEAL') addEnergy(stolen || 0);
      emit({ type: 'cast', from: 0, to: 'nova', id: id, reflected: !!reflected, result: 'hit' });
    }
    // NOVA → 玩家（舊 castOnPlayer）
    function castOn(id) {
      if (side.shield) {
        side.shield = false;
        addEnergy(15);
        emit({ type: 'cast', from: 'nova', to: 0, id: id, result: 'absorbed' });
        emit({ type: 'hud', side: 0 });
        return;
      }
      if (side.mirror) {
        side.mirror = false;
        emit({ type: 'cast', from: 'nova', to: 0, id: id, result: 'reflected' });
        castOut(id, true);
        emit({ type: 'hud', side: 0 });
        return;
      }
      var st = curStep();
      var hadCombo = side.combo > 0;
      if (id === 'FOG') side.fogUntil = st + 16;
      else if (id === 'FAKE') side.fakeLeft = 3;
      else if (id === 'LOCK') { side.lock = { id: epick(activeIds(), 'lock', 2, st), until: st + 16 }; }
      else if (id === 'STEAL') { side.energy = Math.max(0, side.energy - 25); side.combo = 0; if (hooks.stealFromPlayer) hooks.stealFromPlayer(25); }
      emit({ type: 'cast', from: 'nova', to: 0, id: id, result: 'hit' });
      if (id === 'STEAL' && hadCombo) emit({ type: 'feedback', side: 0, id: 'comboDown', track: null }); // STEAL 歸零連擊（v0.3）；其餘卡不抽層
      emit({ type: 'layers', side: 0, level: BA.layerLevel(side.combo, cfg.layers.thresholds) });
      emit({ type: 'hud', side: 0 });
    }

    // step＝這張牌的排程步（特效的作用小節以排程為準，不受掉幀影響；鏡像牌堆需要雙方一致）。
    function applyFx(tid, c, step) {
      var st = Number.isFinite(step) ? step : curStep();
      if (env.kind() === 'tut1') emit({ type: 'fxTip', side: 0, fx: c.fx });
      var tr = world.tracks[tid];
      if (c.fx === 'SWAP') {
        var others = activeIds().filter(function (o) { return o !== tid; });
        if (!others.length) return;
        var o = epick(others, 'fx-swap', TRACK_CODE[tid], st);
        var ot = world.tracks[o], s = tr.slot;
        tr.slot = ot.slot; ot.slot = s;
        emit({ type: 'fx', side: 0, track: tid, fx: 'SWAP', step: st, other: o });
      } else if (c.fx === 'LINK') {
        world.linkUntil = Math.max(world.linkUntil, (Math.floor(st / 16) + 2) * 16);
        emit({ type: 'fx', side: 0, track: tid, fx: 'LINK', step: st });
      } else if (c.fx === 'SHIFT') {
        world.shiftUntil = st + 32;
        world.shiftDir = erng('fx-shift', 0, st)() < 0.5 ? -1 : 1;
        emit({ type: 'fx', side: 0, track: tid, fx: 'SHIFT', step: st, dir: world.shiftDir });
      } else if (c.fx === 'DOUBLE') {
        tr.doubleBar = Math.floor(st / 16) + 1;
        emit({ type: 'fx', side: 0, track: tid, fx: 'DOUBLE', step: st, bar: tr.doubleBar });
      } else if (c.fx === 'REST') {
        tr.restBar = Math.floor(st / 16) + 1;
        emit({ type: 'fx', side: 0, track: tid, fx: 'REST', step: st, bar: tr.restBar });
      }
    }

    // at＝這張牌的排程時刻（e.t）：反應時間的起點 t0。
    function deal(tid, step, at) {
      if (at === undefined) at = T();
      if (!world.tracks[tid].active) return;
      if (side.tops[tid] && !side.tops[tid].slapped && isTarget(tid)) miss(tid);
      var st0 = Number.isFinite(step) ? step : curStep();
      var nx = side.nexts[tid];
      // 預知的牌只有步相符才沿用。被丟棄時（倍速／超頻追加落點插在它前面），預取時扣掉的偽訊號次數要退回，
      // 否則那一次偽訊號從未出現就被用掉（W6a 待辦：fakeLeft 多扣一次）。
      if (nx && nx.step !== st0 && nx.overlay === 'FAKE') side.fakeLeft++;
      var c = (nx && nx.step === st0) ? nx : cardFor('you', tid, side.tops[tid], st0);
      side.nexts[tid] = null;
      side.prevs[tid] = side.tops[tid];
      side.tops[tid] = c;
      c.t0 = at;
      emit({ type: 'deal', side: 0, track: tid, step: st0, at: at, card: c });
      if (isLinked()) side.harmonyClaimed = false;
      if (c.fx === 'ABL' || c.fx === 'RES') { if (env.kind() === 'tut1') emit({ type: 'fxTip', side: 0, fx: c.fx }); }
      else if (c.fx) applyFx(tid, c, step);
      if (st0 < side.foreUntil) { var ns = env.deck().nextSlotAfter(tid, st0); if (ns !== null) side.nexts[tid] = cardFor('you', tid, c, ns); } // 預知：讀該軌下一個計畫落點的牌
      emit({ type: 'ghost', side: 0, track: tid });
    }

    // ---- 段落 ----
    function enterSection(sec) {
      world.sec = sec;
      var lawChanged = world.law !== sec.law;
      world.law = sec.law;
      emit({ type: 'law', law: sec.law, side: -1 });
      TRACK_IDS.forEach(function (id) {
        var t = world.tracks[id];
        var on = sec.tracks.includes(id);
        if (on && !t.active) { t.active = true; if (id === 'F') emit({ type: 'trackOn', side: -1, track: id }); }
        if (!on && t.active) t.active = false;
      });
      emit({ type: 'section', side: -1, sec: sec, lawChanged: lawChanged, law: sec.law, layout: sec.layout });
    }
    function onBar(bar, at) {
      if (at === undefined) at = T();
      var sec = env.secOfBar(bar);
      var next = env.secOfBar(bar + 1);
      if (next.start === bar + 1 && next.law && next.law !== world.law) emit({ type: 'lawNext', side: -1, law: next.law });
      emit({ type: 'bar', side: -1, bar: bar, at: at });
      if (hooks.onBar) hooks.onBar(sec, at, bar); // NOVA 施法（舊 rivalMaybeCast，W6c 搬）
      emit({ type: 'layers', side: 0, level: BA.layerLevel(side.combo, cfg.layers.thresholds) });
    }

    // 動態共鳴停牌期間被吃掉的牌，停牌結束時若等下一個計畫落點會超過 maxEmpty，就補發（以原計畫步 h.step 為鍵）。
    function releaseHeldDeal(st) {
      var h = world.heldDeal, plan = world.dealPlan;
      if (!h || !plan || st < world.holdUntil) return;
      world.heldDeal = null;
      var nx = plan.nextAfter(st - 1);
      if (!plan.maxEmptySteps || !isFinite(nx) || nx - world.lastDealtStep <= plan.maxEmptySteps) return;
      var at = env.songStart() + st * env.step();
      var tid = trId(h.tr);
      emit({ type: 'heldRelease', side: -1, track: tid, step: h.step, atStep: st });
      deal(tid, h.step, at); if (hooks.onRivalDeal) hooks.onRivalDeal(tid, h.step, at);
      world.lastDealtStep = st;
      var wt = world.tracks[tid];
      wt.lastDealStep = Math.max(wt.lastDealStep || 0, st);
    }
    // 排程事件（index.html scheduleStep 推入 env.queue()）。共鳴停牌期間不落牌（玩家 deal 與 NOVA rdeal 都跳過）。
    function consume(e) {
      var held = curStep() < world.holdUntil;
      if (e.type === 'deal') {
        if (!held) { deal(trId(e.tr), e.step, e.t); world.lastDealtStep = e.step; world.heldDeal = null; }
        else if (world.dealPlan) world.heldDeal = { tr: e.tr, step: e.step };
      }
      else if (e.type === 'rdeal') { if (!held && hooks.onRivalDeal) hooks.onRivalDeal(e.id, e.step, e.t); }
      else if (e.type === 'section') enterSection(e.sec);
      else if (e.type === 'bar') onBar(e.bar, e.t);
      else if (e.type === 'beat') emit({ type: 'beat', side: -1, down: e.down });
      else if (e.type === 'end') { world.ended = true; emit({ type: 'end', side: -1 }); }
    }
    // 規則推進（共鳴邊緣＋停牌補發＋事件消化＋NOVA）＝舊 advanceRules(now)。
    function advance(now) {
      if (!(env.running() || env.mode() === 'tut')) return;
      // link edge first, so a hold armed at a link-start step also covers that step's deals
      var st = curStep();
      var linked = isLinked();
      if (linked !== world.linkedVis) {
        world.linkedVis = linked;
        side.harmonyClaimed = false;
        if (linked && env.running() && st >= 0) world.holdUntil = st + cfg.linkHoldSteps;
        emit({ type: 'link', side: -1, on: linked, step: st, holdUntil: world.holdUntil });
      }
      if (env.running()) {
        releaseHeldDeal(st);
        var q = env.queue();
        while (q.length && q[0].t <= now) {
          var e = q.shift();
          consume(e);
          if (e.type === 'end') break;
        }
      }
      if (rivalOn() && hooks.rivalTick) hooks.rivalTick(now);
    }

    function wrap(fn) {
      return function () {
        var args = Array.prototype.slice.call(arguments);
        var now = args.shift();
        var p = enter(now);
        try { fn.apply(null, args); } finally { var ev = leave(p); }
        return ev;
      };
    }
    var api = {
      world: world, sides: sides,
      on: function (fn) { listeners.push(fn); return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },
      // input(sideIdx, {type:'slap', track}|{type:'harmony'}|{type:'ability', i}, now) → events[]
      input: function (sideIdx, act, now) {
        var p = enter(now);
        try {
          if (act.type === 'slap') slap(act.track);
          else if (act.type === 'harmony') harmony();
          else if (act.type === 'ability') useAbility(act.i);
        } finally { var ev = leave(p); }
        return ev;
      },
      advance: function (now) { var p = enter(now); try { advance(now); } finally { var ev = leave(p); } return ev; },
      enqueue: function (e) { env.queue().push(e); },
      castOn: function (sideIdx, id, now) { var p = enter(now); try { castOn(id); } finally { var ev = leave(p); } return ev; },
      cardFor: function (sideKey, trackId, prevView, step) { return cardFor(sideKey, trackId, prevView, step); },
      curStep: function (now) { return curStep(now); },
      isLinkedAt: isLinkedAt,
      isLinked: function (now) { return isLinkedAt(curStep(now)); },
      isTarget: isTarget,
      // 教學 place()：直接擺牌（不走牌堆）
      place: function (sideIdx, trackId, prev, top) { side.prevs[trackId] = prev; side.tops[trackId] = top; },
      snapshot: function () {
        return JSON.parse(JSON.stringify({ world: world, sides: sides }, function (k, v) {
          if (k === 'dealPlan' || k === 'base' || k === 'sec') return undefined;
          if (k === 'heldDeal' && v) return { tr: trId(v.tr), step: v.step };
          return v;
        }));
      },
      // W6d 前測試專用入口（瀏覽器測試直接驅動內部規則）。
      debug: {
        set: function (sideIdx, o) { Object.keys(o).forEach(function (k) { if (k in side) side[k] = o[k]; else world[k] = o[k]; }); },
        hit: wrap(function (tr, label, base, en, grade, drop) { hit(tr, label, base, en, grade, drop); }),
        miss: wrap(function (tr, id) { miss(tr, id); }),
        mistake: wrap(function (tr, label, penalty, isTrap) { mistake(tr, label, penalty, isTrap); }),
        deal: wrap(function (tid, step, at) { deal(tid, step, at); }),
        castOut: wrap(function (id, reflected) { castOut(id, reflected); }),
        applyFx: wrap(function (tid, c, step) { applyFx(tid, c, step); }),
        enterSection: wrap(function (sec) { enterSection(sec); }),
        onBar: wrap(function (bar, at) { onBar(bar, at); }),
        releaseHeldDeal: wrap(function (st) { releaseHeldDeal(st); }),
        consume: wrap(function (e) { consume(e); }),
        mult: function () { return mult(); },
        addEnergy: function (n) { addEnergy(n); },
      },
    };
    return api;
  };
  BA.MATCH_TRACK_IDS = TRACK_IDS;

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
