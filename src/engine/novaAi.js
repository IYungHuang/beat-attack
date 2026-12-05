// Beat Attack — NOVA 控制器（W6c）：sides[1] 的「手」。只讀對局狀態，決策後產生 match.input(1, …)；計分規則在 match.js（side.rules）。
// 本檔從 index.html 舊 rivalDeal／rivalTick／rivalMaybeCast 逐行搬來，亂數鍵（nova-deal／nova-harm／nova-cast）與取用順序不變。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // m：match api；x：引擎內部唯讀工具（erng、cardFor、curStep、isLinked、now、cardIsTarget、activeIds、mode、cfg、emit、trackCode）
  BA.createNovaController = function (m, x) {
    var S = m.sides[1];
    var input = function (act) { m.input(1, act, x.now()); };

    // 舊 rivalDeal：NOVA 這一軌落一張牌（與玩家 deal 同一事件、緊接在後）
    function onDeal(id, step, at) {
      if (at === undefined) at = x.now();
      var A = S.ai;
      var prev = S.tops[id] || null;
      var st0 = Number.isFinite(step) ? step : x.curStep();
      var r = x.erng('nova-deal', x.trackCode[id], st0); // 同一事件的拍牌決策與延遲，依序取同一個流
      var c = x.cardFor('nova', id, prev, st0);
      // W18b §9 感染：在任何判定與 LINK／DOUBLE 之前就改成駭客小丑牌（與玩家 deal() 在 applyFx 前套用一致），下面照鬼牌規則判定一次
      var infected = !!(x.sceneInfect && x.sceneInfect(S, id, st0, c, at));
      if (prev && !prev.slapped && !prev.blessed && x.cardIsTarget(prev, S.prevs[id]) && !(x.hushAt && x.hushAt(st0)) && !(x.ultSevered && x.ultSevered(st0))) S.combo = 0; // W23：NOVA 漏拍不打斷律動連續次數（試玩回饋：否則 NOVA 進不了 FEVER）； 漏拍（rules：只歸零連擊）；W18e：靜默中被蓋掉不算
      var ref = prev || S.prevs[id]; // W18a（Q-W18-2）：頂牌被跑車清空時沿用殘影；開局兩者皆 null，結果不變
      S.prevs[id] = ref;
      S.tops[id] = c;
      x.recordTops(S, at); // 共鳴寬限的頂牌歷史（W6e2）
      // W6e1（Q-E1）：拿到 LINK／DOUBLE 特效牌的人各自生效（鏡像牌堆，雙方同一步拿到同一張）
      if (c.fx === 'LINK') S.linkUntil = Math.max(S.linkUntil || 0, (Math.floor(st0 / 16) + 2) * 16);
      else if (c.fx === 'DOUBLE') S.doubleBar[id] = Math.floor(st0 / 16) + 1;
      var st = x.curStep();
      var fog = st < S.fogUntil;
      var smk = BA.sceneSmokeAt(S, id, st); // W18a 燻煙：這一軌在煙裡＝比照霧化（沿用霧的係數，與霧不連乘）
      var locked = !!S.lock && st < S.lock.until && (S.lock.id === id || S.lock.id2 === id);
      var target = x.cardIsTarget(c, ref);
      if (x.flickMark) x.flickMark(S, id, st0, c, ref); // W20：甩牌箭頭（自己的亂數流）
      if (x.rhythmMark) x.rhythmMark(S, id, st0, c); // W23：長按牌（與玩家同一張）
      var fk = x.flickSlow ? x.flickSlow(S, id, target) : 1; // W20：牌背蓋下來的這張，命中門檻打折（NOVA 沒畫面的等價效果）
      var RV = x.cfg.abil.REVERSE, rev = st < (S.reverseUntil || 0); // W10a 反轉（Q-H9）：命中 ×0.75、誤拍 +0.1、共鳴 ×0.7
      var FG = x.cfg.abil.FOG; // W10d（Q-N6）：霧化＝命中 skill × novaHit、共鳴 × novaHarm；陷阱維持 0.5
      // W16a 雜訊（NOISE）：NOVA 沒有畫面，改用「圖騰讀錯」的等價效果——命中 skill × novaHit、共鳴 × novaHarm（只在玩家對 NOVA 施放時存在）
      var NS = x.cfg.abil.NOISE, noi = !!S.noise && st < S.noise.until;
      var act = null;
      if (!locked) {
        if (target && r() < A.skill * ((fog || smk) ? FG.novaHit : 1) * (rev ? RV.novaHit : 1) * (noi ? NS.novaHit : 1) * fk) act = 'hit';
        else if (c.trap && r() < ((fog || smk) ? 0.5 : (A.passive && A.passive.trap) || 0.18)) act = 'trap'; // W29 見偽者
        else if (!target && !c.trap && !c.joker && r() < 0.04 + (rev ? RV.novaWrong : 0)) act = 'wrong';
      }
      if (fk < 1 && target && !locked && act !== 'hit') x.emit({ type: 'flickFoil', side: 1, track: id }); // W20：牌背蓋住害 NOVA 沒拍到（畫面用；不取亂數）
      // W10a2：拍鬼牌（與 playerAi 同形狀，只差 skill）——只在鬼牌落下時判定一次；鬼牌是缺口→ hitK×skill 拍，否則 wrongK×(1−skill) 誤拍。不看比分。
      var JK = x.cfg.jokerAi, jx = 0;
      if (!locked && !act && c.joker && JK && x.jokerNeeded) {
        var need = x.jokerNeeded(x.harmonyInfo(S));
        if (need) { if (r() < A.skill * ((fog || smk) ? FG.novaHit : 1) * JK.hitK * (rev ? RV.novaHit : 1) * (noi ? NS.novaHit : 1)) act = 'hit'; }
        else if (r() < JK.wrongK * (1 - A.skill)) act = 'wrong';
        if (act) jx = JK.extraDelay;
      }
      // t0＝NOVA 看到這張牌的時刻；結算時以 (t − t0) 套用與玩家相同的 judge.goodMs late 規則。
      // W16c：裂爪讓「下一張出手的牌」延遲；只在真的有出手時消費，沒出手就保留。
      if (act) {
        var delayBonus = S.delayBonus || 0;
        if (delayBonus) S.delayBonus = 0;
        var q = { t: at + A.delayMin + r() * (A.delayMax - A.delayMin) + jx + delayBonus, t0: at, id: id, card: c, act: act };
        var RM = x.rhythm && x.rhythm();
        if (RM && act === 'hit') { // W23：依難度踩在拍擊點（牌落下後一拍）；長按成不成功先擲好。自己的亂數流，不動 nova-deal
          var rr = x.erng('rhythm-nova', x.trackCode[id], st0), beatT = at + 4 * x.stepSec(), win = RM.winMs / 1000;
          if (rr() < RM.novaOnBeat) q.t = beatT;
          // 沒選中踩拍：反應延遲常剛好落在窗口（120 BPM 一拍 0.5 s，延遲 0.35～0.70 s），移到窗口外，踩拍率才真的由難度決定
          else if (Math.abs(q.t - beatT) <= win) q.t = q.t < beatT ? Math.max(at + 0.05, beatT - win - 0.02) : beatT + win + 0.02;
          if (c.hold && rr() < RM.novaHold) q.hold = true;
        }
        S.pending.push(q);
      }
      if (x.isLinked(1)) harmRoll(x.erng('nova-harm', x.trackCode[id], st0), at, fog || BA.sceneSmokeLive(S, st), 'deal');
      if (infected) x.emit({ type: 'aiDeal', side: 1, track: id, step: st0, infected: true });
      else x.emit({ type: 'aiDeal', side: 1, track: id, step: st0 });
    }
    var beatEval = function () { return x.cfg.novaHarmBeat !== false; };
    // 共鳴評估：頂牌湊成（和 10 或同色、無陷阱）時擲一次，成功排一個共鳴輸入（結算時快照仍相符才得分）。
    // W6c 後半（cfg.novaHarmBeat）：連線中每拍也評估；同一組頂牌只擲一次（S.harmKey，Q-C8）。
    function harmRoll(rhFactory, at, fog, src) {
      var ids = x.activeIds();
      var tops = ids.map(function (k) { return S.tops[k]; });
      var info = x.harmonyInfo(S, ids);
      if (!info || (info.kind !== 'sum' && info.kind !== 'same')) return;
      if (beatEval()) {
        var k = S.harmKey;
        if (k && k.length === tops.length && k.every(function (c, j) { return c === tops[j]; })) return;
        S.harmKey = tops;
      }
      var rh = typeof rhFactory === 'function' ? rhFactory : rhFactory();
      var noi = !!S.noise && x.curStep() < S.noise.until; // W16a 雜訊：共鳴同霧化，讀錯圖騰
      var ok = rh() < S.ai.harmChance * (fog ? x.cfg.abil.FOG.novaHarm : 1) * (x.curStep() < (S.reverseUntil || 0) ? x.cfg.abil.REVERSE.novaHarm : 1) * (noi ? x.cfg.abil.NOISE.novaHarm : 1);
      if (ok) S.pending.push({ t: at + 0.4 + rh() * 0.4, act: 'harm', snap: tops });
      x.emit({ type: 'aiHarmRoll', side: 1, src: src, ok: ok }); // 量測用（探針／測試），無畫面
    }
    // 每拍（beat 事件，排在同一步落牌之前）：連線中重新評估目前頂牌
    function onBeat(at, step) {
      if ((step & 15) === 12) castBeat(at, step >> 4);
      if (!S.on || !beatEval() || !x.isLinked(1)) return;
      var st = x.curStep();
      harmRoll(x.erng('nova-harm-beat', 0, step), at, st < S.fogUntil || BA.sceneSmokeLive(S, st), 'beat');
    }
    // 舊 rivalTick：到期的決策轉成輸入；排好的施法到時施放
    function tick(now) {
      for (var i = S.pending.length - 1; i >= 0; i--) {
        var p = S.pending[i];
        if (p.t > now) continue;
        S.pending.splice(i, 1);
        input(p.act === 'harm' ? { type: 'harmony', p: p } : { type: 'slap', p: p });
      }
      if (S.cast && S.cast.t <= now) {
        var id = S.cast.id;
        S.cast = null;
        input({ type: 'cast', id: id });
      }
    }
    // 舊 rivalMaybeCast：干擾段每小節擲一次。W6e2（Q6／Q-F6）：改在第 4 拍（step 12）決策，
    // 下一小節開頭生效（預告剛好 1 拍）；亂數流（nova-cast, bar）不變。
    var curSec = null;
    function onBar(sec) { curSec = sec; }
    function castBeat(at, bar) {
      if (!S.on || x.mode() !== 'song' || !curSec || !curSec.hex || S.cast) return;
      var r = x.erng('nova-cast', bar, 0);
      if (S.energy < 40 || r() > S.ai.castChance) return;
      // W10a（Q-H10）：能量 ≥ 70 時 20% 抽 STEAL／SKIM（各半），否則 FOG／FAKE／LOCK／REVERSE；同一 nova-cast 流。NOVA 不用反制卡。
      var id = S.energy >= 70 && r() < 0.2 ? (r() < 0.5 ? 'STEAL' : 'SKIM') : ['FOG', 'FAKE', 'LOCK', 'REVERSE'][Math.floor(r() * 4)];
      var atStep = (bar + 1) * 16;
      if (x.blocked && x.blocked(0, id, atStep)) return; // 目標在生效時仍受控／免疫：不排（W6e2 步驟 6）
      input({ type: 'queueCast', id: id, t: at + 4 * x.stepSec(), at: atStep });
    }
    // W18b 駭客：NOVA 這一軌的頂牌被改成小丑牌。取消這張牌原本排好的決策，照 onDeal 的鬼牌規則重判一次；
    // 亂數沿用 nova-deal 流但換一個步位（只在躁動場景才會走到，不影響不開場景的取用順序）。
    function onHack(id) {
      var c = S.tops[id];
      if (!c || !c.joker) return;
      for (var i = S.pending.length - 1; i >= 0; i--) {
        var p = S.pending[i];
        if (p.card === c || (p.act === 'harm' && p.snap.indexOf(c) >= 0)) S.pending.splice(i, 1);
      }
      if (S.harmKey) S.harmKey = null; // 頂牌的共鳴資格變了，允許下一拍重新評估
      var st = x.curStep(), JK = x.cfg.jokerAi;
      if (!JK || !x.jokerNeeded || (S.lock && st < S.lock.until && (S.lock.id === id || S.lock.id2 === id))) return;
      var fog = st < S.fogUntil, smk = BA.sceneSmokeAt(S, id, st), rev = st < (S.reverseUntil || 0);
      var FG = x.cfg.abil.FOG, RV = x.cfg.abil.REVERSE, NS = x.cfg.abil.NOISE, noi = !!S.noise && st < S.noise.until;
      var r = x.erng('nova-deal', x.trackCode[id], c.step + 1000003), act = null;
      if (x.jokerNeeded(x.harmonyInfo(S))) { if (r() < S.ai.skill * ((fog || smk) ? FG.novaHit : 1) * JK.hitK * (rev ? RV.novaHit : 1) * (noi ? NS.novaHit : 1)) act = 'hit'; }
      else if (r() < JK.wrongK * (1 - S.ai.skill)) act = 'wrong';
      if (!act) return;
      var now = x.now(), A = S.ai;
      S.pending.push({ t: now + A.delayMin + r() * (A.delayMax - A.delayMin) + JK.extraDelay, t0: now, id: id, card: c, act: act });
    }
    // W18c 靜謐賜牌：NOVA 這一軌的頂牌被賜福（變成目標牌）。取消這張牌原本排好的決策與含它的共鳴，照 onDeal 的目標牌規則重判一次；
    // 亂數沿用 nova-deal 流但換一個步位（只在靜謐場景才會走到，不影響不開場景的取用順序）。
    function onBless(id) {
      var c = S.tops[id];
      if (!c || !c.blessed) return;
      for (var i = S.pending.length - 1; i >= 0; i--) {
        var p = S.pending[i];
        if (p.card === c || (p.act === 'harm' && p.snap.indexOf(c) >= 0)) S.pending.splice(i, 1);
      }
      if (S.harmKey) S.harmKey = null;
      var st = x.curStep();
      if (S.lock && st < S.lock.until && (S.lock.id === id || S.lock.id2 === id)) return;
      var fog = st < S.fogUntil, smk = BA.sceneSmokeAt(S, id, st), rev = st < (S.reverseUntil || 0);
      var FG = x.cfg.abil.FOG, RV = x.cfg.abil.REVERSE, NS = x.cfg.abil.NOISE, noi = !!S.noise && st < S.noise.until;
      var r = x.erng('nova-deal', x.trackCode[id], c.step + 2000003), A = S.ai, now = x.now();
      if (!(r() < A.skill * ((fog || smk) ? FG.novaHit : 1) * (rev ? RV.novaHit : 1) * (noi ? NS.novaHit : 1))) return;
      S.pending.push({ t: now + A.delayMin + r() * (A.delayMax - A.delayMin), t0: now, id: id, card: c, act: 'hit' });
    }
    return { onDeal: onDeal, tick: tick, onBar: onBar, onBeat: onBeat, onHack: onHack, onBless: onBless };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
