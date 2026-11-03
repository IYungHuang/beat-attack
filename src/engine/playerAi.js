// Beat Attack — 參數化的「玩家 AI」（W6d，Q-D2）：sides[0] 的手，sim 用（之後示範／自動試玩可共用）。
// 決策模型搬自舊 tools/sim-nova.mjs（v0.7 分散注意力模型，balance-v0.4 §12）；結算全部交給引擎（input(0, …)）。
// 亂數：呼叫端傳入 R()（與牌堆／NOVA 的 eventRng 分開）。UMD。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  var IDS = ['A', 'S', 'D', 'F'];

  // pp：{ p, rtMu, rtSd, logn, lat, harmExtra, attLane, attW, attK, ruleCost, ruleDur, scan, wrongMult, cards:'none'|'greedy'|'smart' }
  BA.createPlayerAi = function (m, pp, R) {
    var S = m.sides[0], W = m.world, N = m.sides[1], cfg = BA.CONFIG;
    var acts = []; // { t, fn }
    var stats = { targets: 0, harmOpps: 0 };
    var lastDeal = {}, lastLane = null, ruleT, lawPrev;
    var RT_MIN = 0.15, FOG_MULT = 0.75, REV_MULT = 0.85, REV_RT = 0.12; // W10a：反轉中（版面左右顛倒、按鍵仍跟字母）＝命中 ×0.85、反應 +0.12 s（模擬假設）
    var gauss = function () { var u = 0; while (u === 0) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); };
    function truncNormal(mu, sd, lo, hi) {
      for (var i = 0; i < 20; i++) { var x = mu + sd * gauss(); if (x >= lo && x <= hi) return x; }
      return lo + R() * (hi - lo);
    }
    function rtDraw(extra) {
      extra = extra || 0;
      if (!pp.logn) return truncNormal(pp.rtMu + extra, pp.rtSd, RT_MIN, 3);
      return Math.max(RT_MIN, Math.min(4, pp.rtMu * Math.exp(pp.rtSd * gauss()) + extra));
    }
    var wm = pp.wrongMult == null ? 1 : pp.wrongMult;
    var trapRate = function () { return Math.min(1, (0.05 + 0.5 * (1 - pp.p)) * wm); };
    var wrongRate = function () { return Math.min(1, 0.1 * (1 - pp.p) * wm); };
    var harmRate = function () { return 0.75 * pp.p; };
    var active = function () { return IDS.filter(function (id) { return W.tracks[id].active; }); };
    var at = function (t, fn, tag) { var a = { t: t, fn: fn }; if (tag) a.tag = tag; acts.push(a); }; // tag：{ card } 或 { snap }（W18b 駭客時用來作廢）
    var isBanned = function (c) { return !!(c && c.banned); }; // W18b：FORBIDDEN 失效牌（不依賴 match API，測試用的假 match 也能跑）
    var input = function (act, t) {
      // W18b：永不拍 FORBIDDEN 失效牌，桌上有失效牌時也不按共鳴（引擎會把共鳴判成 bad）
      if ((act.type === 'slap' && isBanned(S.tops[act.track])) || (act.type === 'harmony' && active().some(function (k) { return isBanned(S.tops[k]); }))) {
        stats.bannedSkips = (stats.bannedSkips || 0) + 1; // 用到才設
        return;
      }
      // W18e 靜默：模擬玩家大多忍住，pp.hushSlip（預設 0.2【推測】，沒有真人資料）的機率忍不住。只在靜默中取亂數，沒有靜默的局亂數流不變
      if ((act.type === 'slap' || act.type === 'harmony') && m.hushAt && m.curStep && m.hushAt(m.curStep(t)) && R() >= (pp.hushSlip != null ? pp.hushSlip : 0.2)) { // 共鳴同樣（W18e 追加）
        stats.hushHolds = (stats.hushHolds || 0) + 1; // 用到才設
        return;
      }
      lastInT = t;
      m.input(0, act, t);
    };
    // W20 甩牌（pp.flick＝{ ok, best, rt }，模擬假設【推測】）：拍中甩牌後 rt 秒時以 ok 的機率甩，甩時以 best 的機率照推薦那一份。
    // 被 NOVA 的牌背蓋住：牌背停在那一軌，下一張發到底下要等掀開才看得到（新牌的反應從掀開起算）。沒開甩牌的局都不會走到。
    var coverUntil = {}, lastInT = 0;

    function attExtra(id, now) {
      var x = (pp.attLane || 0) * Math.max(0, active().length - 1);
      if (pp.ruleCost && ruleT !== undefined && now - ruleT < pp.ruleDur) x += pp.ruleCost;
      if (pp.scan && lastLane && lastLane !== id) x += pp.scan;
      return x;
    }
    function attMiss(id, now) {
      if (!pp.attK) return 1;
      var n = 0; for (var i = 0; i < IDS.length; i++) { var k = IDS[i]; if (k !== id && lastDeal[k] !== undefined && now - lastDeal[k] < pp.attW) n++; }
      return Math.pow(1 - pp.attK, n);
    }
    var lat = pp.lat || 0;
    // 看到新牌（引擎 deal 事件）：決定拍不拍、何時拍
    function sees(id, c, now) {
      var st = m.curStep(now), fog = st < S.fogUntil, smk = BA.sceneSmokeAt(S, id, st), rev = st < (S.reverseUntil || 0);
      var target = m.isTarget(id);
      // 預知（模擬假設）：牌已在軌道上方預告過 → 不需掃描／換軌注意力、不因同時落牌分心、反應快 foreRt 秒（不新增亂數抽取）
      var fore = st < (S.foreUntil || 0);
      var AX = fore && pp.foreAtt ? (pp.ruleCost && ruleT !== undefined && now - ruleT < pp.ruleDur ? pp.ruleCost : 0) : attExtra(id, now);
      var AM = fore && pp.foreAtt ? 1 : attMiss(id, now);
      var FR = fore ? (pp.foreRt || 0) : 0;
      lastDeal[id] = now;
      var lockedNow = S.lock && (S.lock.id === id || S.lock.id2 === id) && st < S.lock.until;
      if (c.joker) { // W10a2：與 NOVA 同形狀（cfg.jokerAi）：鬼牌落下時判定一次；缺口→ hitK×p 拍，否則 wrongK×(1−p) 誤拍
        var JK = cfg.jokerAi;
        if (!JK || lockedNow) return;
        var need = BA.jokerNeeded(m.harmonyInfo(S));
        if (need) { if (R() >= pp.p * JK.hitK * AM * ((fog || smk) ? FOG_MULT : 1) * (rev ? REV_MULT : 1)) return; }
        else if (R() >= JK.wrongK * (1 - pp.p) * wm) return;
        var rtj = rtDraw() + lat + AX + JK.extraDelay + (rev ? REV_RT : 0);
        at(now + rtj, function (t) { if (S.tops[id] === c && !c.slapped) { if (need) lastLane = id; input({ type: 'slap', track: id }, t); } }, { card: c });
        return;
      }
      if (target) {
        stats.targets++;
        if (lockedNow) return;
        if (R() >= pp.p * AM * ((fog || smk) ? FOG_MULT : 1) * (rev ? REV_MULT : 1)) return;
        var rt = Math.max(RT_MIN, rtDraw() - FR) + lat + AX + (rev ? REV_RT : 0);
        if (coverUntil[id] > now) rt += coverUntil[id] - now; // W20：被牌背蓋住，掀開後才開始看（不新增亂數抽取）
        var RM = pp.rhythm && W.rhythm, hitT = now + rt, relT = null;
        if (RM) { // W23（pp.rhythm＝{ onBeat, hold }，模擬假設【推測】，待真人回放校正）：以 onBeat 的機率在拍擊點拍；沒選中時避開窗口。長按牌以 hold 的機率準時放開
          var B = 4 * m.stepSec(), beatT = c.t0 + B, win = RM.winMs / 1000;
          if (R() < pp.rhythm.onBeat) hitT = Math.max(beatT, now + RT_MIN); // 踩拍（快歌一拍短於最短反應時就踩不到）
          else if (Math.abs(hitT - beatT) <= win) hitT = hitT < beatT ? Math.max(now + RT_MIN, beatT - win - 0.02) : beatT + win + 0.02;
          if (c.hold) { // 拍擊點後再 holdBeats 拍放開；失敗時一半早放（提早一拍）、一半按太久（不放）【推測】——同一次抽取，亂數順序不變
            var hu = R(), hp = pp.rhythm.hold;
            if (hu < hp) relT = beatT + RM.holdBeats * B;
            else if (hu < hp + (1 - hp) / 2) relT = beatT + (RM.holdBeats - 1) * B;
          }
        }
        at(hitT, function (t) { if (S.tops[id] === c && !c.slapped) { lastLane = id; input({ type: 'slap', track: id }, t); } }, { card: c });
        if (relT !== null) at(relT, function (t) { m.input(0, { type: 'release', track: id }, t); });
      } else {
        var pr = c.trap ? trapRate() * ((fog || smk) ? 1.5 : 1) : wrongRate();
        if (R() >= pr) return;
        var rt2 = rtDraw() + lat + AX;
        at(now + rt2, function (t) { if (S.tops[id] === c && !c.slapped) input({ type: 'slap', track: id }, t); }, { card: c });
      }
    }
    function harmCheck(now) {
      if (S.harmonyClaimed || !m.isLinked(now)) return;
      var ids = active(), tops = ids.map(function (k) { return S.tops[k]; });
      var info = m.harmonyInfo();
      if (!info || (info.kind !== 'sum' && info.kind !== 'same')) return;
      stats.harmOpps++;
      if (R() >= harmRate()) return;
      var fore = m.curStep(now) < (S.foreUntil || 0); // 預知：看得到下一張，較能判斷牌面會不會變（共鳴額外延遲減 foreHarm 秒）
      var rt = rtDraw(Math.max(0, (pp.harmExtra || 0) - (fore ? pp.foreHarm || 0 : 0))) + lat + (fore && pp.foreAtt ? 0 : (pp.attLane || 0) * Math.max(0, ids.length - 1));
      at(now + rt, function (t) {
        var g = (cfg.harmonyGraceMs || 0) / 1000;
        if (S.harmonyClaimed || !(m.isLinked(t) || m.isLinked(t - g))) return;
        // W6e2 寬限：頂牌已換，但換掉的時刻在 grace 內 → 仍按（由引擎判定）
        var changed = ids.filter(function (k, j) { return S.tops[k] !== tops[j]; });
        if (changed.length && !changed.every(function (k) { return lastDeal[k] !== undefined && t - lastDeal[k] <= g; })) return;
        input({ type: 'harmony' }, t);
      }, { snap: tops });
    }
    // 用卡策略（Q-D7：預設 none）
    var abil = function (i) { var id = S.loadout[i]; return id && cfg.abil[id] ? { id: id, a: cfg.abil[id] } : null; };
    // smart＋hexRotate：干擾卡輪流施放——輪到最久沒放成功的那張，能量不夠就存著（不改放較便宜的干擾卡）；
    // 引擎有扣能量才算放成功（被免疫／排隊拒絕不算）。不新增亂數抽取。
    var hexLast = {};
    function useCards(now, why) {
      if (!pp.cards || pp.cards === 'none') return;
      var rot = pp.cards === 'smart' && pp.hexRotate;
      if (rot && N.on && W.sec && W.sec.hex) {
        var pick = -1, pt = Infinity;
        for (var h = 0; h < S.loadout.length; h++) {
          var y = abil(h); if (!y || !y.a.hex) continue;
          var lt = hexLast[y.id] === undefined ? -Infinity : hexLast[y.id];
          if (lt < pt) { pick = h; pt = lt; }
        }
        if (pick >= 0) { // 費用交給引擎判斷（天賦「施法效率」會降干擾卡費用）
          var e0 = S.energy; input({ type: 'ability', i: pick }, now);
          if (S.energy < e0) { hexLast[S.loadout[pick]] = now; return; }
        }
      }
      for (var i = 0; i < S.loadout.length; i++) {
        var x = abil(i); if (!x || S.energy < x.a.cost || (rot && x.a.hex)) continue;
        var id = x.id, ok;
        if (pp.cards === 'greedy') ok = !x.a.hex || N.on;
        else { // smart
          var st = m.curStep(now);
          if (x.a.hex) ok = N.on && W.sec && !!W.sec.hex;
          else if (id === 'ABSORB' || id === 'MIRROR' || id === 'DECOY') ok = why === 'castQueued' && !S.shield && !S.mirror && !S.decoy;
          else if (id === 'CLEANSE') ok = st < S.fogUntil || (!!S.lock && st < S.lock.until) || S.fakeLeft > 0 || st < S.reverseUntil || (!!S.noise && st < S.noise.until) || BA.sceneSmokeLive(S, st);
          else if (id === 'FORCELINK') ok = !m.isLinked(now);
          else if (id === 'OVERDRIVE') ok = (pp.odAny || S.combo >= 8) && st >= S.overUntil; // odAny：不等連擊 8（卡面沒有這個條件）
          else if (id === 'FORESIGHT') ok = st >= S.foreUntil;
          else if (id === 'TIMESTOP') ok = st >= S.stopUntil && !BA.abilSpent(S, id) && (S.fogUntil > st || (S.lock && S.lock.until > st));
          // W16a：新卡的 smart 條件（不看比分；只看自己的狀態與連線）
          // 餘燼：只有在「現在買不起別張、付完 15 後買得起半價那張」時才值得放
          else if (id === 'EMBER') {
            var minC = BA.CONFIG.abil.EMBER.minCost;
            ok = !(S.emberUntil && st < S.emberUntil) && S.loadout.some(function (k, j) {
              var y = j === i ? null : abil(j);
              return !!y && S.energy < y.a.cost && S.energy - x.a.cost >= Math.max(minC, y.a.cost / 2);
            });
          }
          else if (id === 'CHARGE') ok = !(S.chargeUntil && st < S.chargeUntil) && S.combo >= 4;
          else if (id === 'WARD') ok = why === 'castQueued' && !(S.wardUntil && st < S.wardUntil);
          else if (id === 'GAMBLE') ok = !(S.gambleUntil && st < S.gambleUntil) && (pp.p || 0) >= 0.8 && S.combo >= 8 && S.energy >= 40;
          else if (id === 'FINALE') ok = m.isLinked(now) && !(S.finaleUntil && st < S.finaleUntil);
          else ok = false;
        }
        if (ok) { input({ type: 'ability', i: i }, now); return; }
      }
    }
    m.on(function (e) {
      if (e.type === 'deal' && e.side === 0) { sees(e.track, e.card, e.at); harmCheck(e.at); }
      else if (e.type === 'sceneHack' && e.track && e.sides.indexOf(0) >= 0) { // W18b：自己這側的牌被駭成小丑牌，重新判一次（只走鬼牌那段，不動 lastDeal）
        // 同 NOVA onHack：先作廢這張牌原本排好的出手（牌物件沒換，舊 closure 的 tops 檢查擋不住）與含這張牌的共鳴
        var hc = S.tops[e.track];
        for (var ai = acts.length - 1; ai >= 0; ai--) { var tg = acts[ai].tag; if (tg && (tg.card === hc || (tg.snap && tg.snap.indexOf(hc) >= 0))) acts.splice(ai, 1); }
        var ld = lastDeal[e.track]; sees(e.track, hc, e.at); lastDeal[e.track] = ld;
      }
      else if (e.type === 'sceneBless' && e.lanes && e.lanes[0]) { // W18c：自己這側的牌被賜福成目標牌，重新判一次（同 sceneHack：作廢舊決策再走一般落牌判定）
        var bc = S.tops[e.lanes[0]];
        for (var bi2 = acts.length - 1; bi2 >= 0; bi2--) { var tb = acts[bi2].tag; if (tb && (tb.card === bc || (tb.snap && tb.snap.indexOf(bc) >= 0))) acts.splice(bi2, 1); }
        var ld2 = lastDeal[e.lanes[0]]; sees(e.lanes[0], bc, e.at); lastDeal[e.lanes[0]] = ld2;
      }
      else if (e.type === 'link' && e.on) harmCheck((pp.songStart || 0) + e.step * pp.stepSec); // 連線上升緣
      else if (e.type === 'section') { if (lawPrev !== e.law) { ruleT = sectionT; lawPrev = e.law; } }
      else if (e.type === 'bar') { sectionT = e.at; pendingBar = e.at; }
      else if (e.type === 'castQueued' && e.side === 1) pendingCast = true;
      else if (e.type === 'ultGauge' && e.side === 0 && e.full) pendingUlt = true;
      else if (e.type === 'flickOpen' && e.side === 0 && pp.flick) { // 以 ok 的機率甩；甩時以 best 的機率照推薦，否則選對手有開的另一軌
        var fd = e.dir, ft = lastInT + (pp.flick.rt || 0.15);
        if (R() < pp.flick.ok) {
          if (!(R() < (pp.flick.best != null ? pp.flick.best : 1))) { var FL = IDS.map(function (k, j) { return j; }).filter(function (j) { return W.tracks[IDS[j]].active && j !== fd; }); if (FL.length) fd = FL[Math.floor(R() * FL.length)]; }
          at(ft, function (t) { input({ type: 'flick', dir: fd }, t); });
        }
      }
      else if (e.type === 'flickCoverNext' && e.side === 0) coverUntil[e.track] = e.until; // 下一張發在牌背底下：掀開後才看得到（已排好的拍牌＝蓋上前看過，照記憶拍）
      else if (e.type === 'flickCoverEnd' && e.side === 0) delete coverUntil[e.track];
    });
    var sectionT = 0, pendingBar = null, pendingCast = false, pendingUlt = false;
    // W14c 奧義（pp.ult）：'first'＝一可以放就放；'smart'＝NOVA 能量 ≥ 60 或自己被控制時才放（被控制優先放曙光聖域）。
    // 引擎會擋第 8 小節前與曲尾；被擋（ultDenied）就等下一小節再試。
    function ultSlots() { var L = S.pets && S.pets.length ? S.pets : (S.pet ? [S.pet] : []), o = []; L.forEach(function (P, i) { var d = BA.petById && BA.petById(P.id); if ((P.level || 1) >= 3 && d && d.ult) o.push({ slot: i, id: d.ult.id }); }); return o; }
    function ultTry(tt) {
      if (!pp.ult || !S.ult || S.ult.used || S.ult.g < cfg.ult.max) return;
      var st = Math.floor((tt - (pp.songStart || 0)) / pp.stepSec), ctl = st < S.fogUntil || (S.lock && st < S.lock.until) || st < (S.reverseUntil || 0) || (S.noise && st < S.noise.until) || S.fakeLeft > 0;
      if (pp.ult === 'smart' && !(ctl || (N && N.energy >= 60))) return;
      var L = ultSlots(); if (!L.length) return;
      var sanct = L.filter(function (q) { return q.id === 'SANCT'; })[0], atk = L.filter(function (q) { return q.id !== 'SANCT'; })[0];
      var pick = (ctl ? sanct : atk) || L[0]; // 被控制＝放防禦；否則放攻擊
      input({ type: 'ult', slot: pick.slot }, tt);
    }
    return {
      stats: stats,
      // 下一個動作時刻（沒有＝Infinity）
      next: function () { var t = Infinity; for (var i = 0; i < acts.length; i++) if (acts[i].t < t) t = acts[i].t; return t; },
      // 執行 ≤ t 的動作（依時間、加入順序）；並處理小節／施法預告觸發的用卡
      run: function (t) {
        if (pendingBar !== null) { var b = pendingBar; pendingBar = null; useCards(Math.max(b, 0), 'bar'); ultTry(Math.max(b, 0)); }
        if (pendingUlt) { pendingUlt = false; ultTry(t); }
        if (pendingCast) { pendingCast = false; at(t + rtDraw() + lat, function (tt) { useCards(tt, 'castQueued'); }); }
        for (;;) {
          var bi = -1;
          for (var i = 0; i < acts.length; i++) if (acts[i].t <= t && (bi < 0 || acts[i].t < acts[bi].t)) bi = i;
          if (bi < 0) return;
          var a = acts.splice(bi, 1)[0];
          a.fn(a.t);
        }
      },
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
