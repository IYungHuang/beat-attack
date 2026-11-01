// Beat Attack — 落點排程規則（W6d，Q-D5）：從 index.html scheduleStep 抽出的「規則部分」，遊戲與 sim 共用。
// 不碰音訊：index 的 scheduleStep 照舊發 pad／riser／drums／playLayers，樂器發聲經 o.sound(id) 回呼（條件與原碼相同）。
// 事件推入順序＝原碼：bar → section → beat → 各軌（A S D F）deal → rdeal（W18b 躁動的 sceneAct 排在最後）。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  var IDS = ['A', 'S', 'D', 'F'];

  // o: { world, secOfBar(bar), step, t, novaOn, push(e), track(id) → 事件裡的 tr（index 傳軌道物件，sim 傳 {id}）, sound(id)? }
  BA.scheduleRules = function (o) {
    var W = o.world, step = o.step, t = o.t;
    var ME = o.me || { stopUntil: 0, overUntil: 0, doubleBar: {} }; // W6e1：玩家（sides[0]）的個人效果
    var bar = step >> 4, s = step & 15;
    var sec = o.secOfBar(bar), bi = bar - sec.start;
    if (s === 0) {
      o.push({ t: t, type: 'bar', bar: bar });
      if (bi === 0) o.push({ t: t, type: 'section', sec: sec });
      // W18a：場景效果（只有開了 world.sceneFx 才有；排在 bar／section 之後、這一步的落牌之前，所以撞的是落牌前就在場上的牌）
      var SF = W.sceneFx;
      if (SF && SF.bars.indexOf(bar) >= 0) {
        var ke = BA.sceneEventAt(SF, bar);
        // W18b 躁動：sceneSweep 只讓畫面開演（沒有軌），規則在 actStep 的 sceneAct 才生效
        o.push({ t: t, type: 'sceneSweep', bar: bar, tracks: SF.scene === 'dystopia' || SF.scene === 'serene' ? [] : BA.sceneLanes(SF.seed, bar, sec.tracks), kind: ke.kind, route: ke.route });
      }
    }
    if (W.sceneFx && BA.SCENES[W.sceneFx.scene || 'neon'].preview && s === BA.SCENE_CFG.previewStep && W.sceneFx.bars.indexOf(bar + 1) >= 0) { // 預告：前一小節第 4 拍
      var kp = BA.sceneEventAt(W.sceneFx, bar + 1);
      // 靜謐（W18c）：賜牌預告一條軌（BA.sceneBlessLane），百合沒有軌（光落在畫面中央）
      var pt = W.sceneFx.scene === 'serene' ? (kp.kind === 'card' ? [BA.sceneBlessLane(W.sceneFx.seed, bar + 1, o.secOfBar(bar + 1).tracks)] : []) : BA.sceneLanes(W.sceneFx.seed, bar + 1, o.secOfBar(bar + 1).tracks);
      o.push({ t: t, type: 'scenePreview', bar: bar + 1, tracks: pt, kind: kp.kind, route: kp.route });
    }
    if (s % 4 === 0) o.push({ t: t, type: 'beat', down: s === 0 });
    var plan = W.dealPlan;
    for (var i = 0; i < IDS.length; i++) {
      var id = IDS[i], tr = W.tracks[id];
      if (sec.tracks.indexOf(id) < 0) continue;
      var pats = sec.deal[id];
      if (!pats) continue;
      var base = pats[bi % pats.length];
      var set = new Set(base);
      // 休止：該軌下一小節不落牌；但有落牌計畫時，若這樣會讓全場超過 maxEmpty 沒有新牌，該張照發（雙方相同）
      if (tr.restBar === bar && !(plan && plan.maxEmptySteps && base.indexOf(s) >= 0 && plan.keep.has(id + ':' + step)
        && plan.nextAfter(step, function (c) { return W.tracks[c.id].restBar === (c.step >> 4); }) - W.lastAnyDealStep > plan.maxEmptySteps)) set.clear();
      // W6e1：倍速／超頻不再追加落點（DOUBLE 改計分型、OVERDRIVE 只加倍率）。
      if (!set.has(s)) continue;
      if (o.sound) o.sound(id);
      // 同軌最短間隔：落點計畫（dealPlan.keep）已處理。
      if (plan && !plan.keep.has(id + ':' + step)) continue;
      tr.lastDealStep = step; W.lastAnyDealStep = step;
      o.push({ t: t, type: 'deal', tr: o.track ? o.track(id) : { id: id }, step: step });
      if (o.novaOn) o.push({ t: t, type: 'rdeal', id: id, step: step });
    }
    // W18b：事件小節內第 actStep 步推 sceneAct。排在這一步的 deal／rdeal 之後（製作人裁決 RW1）：
    // 作用在發完牌之後桌上的牌，警察蓋的章不會被同一步的新牌蓋掉。
    if (W.sceneFx && W.sceneFx.scene === 'dystopia') {
      var ka = BA.sceneEventAt(W.sceneFx, bar);
      if (W.sceneFx.bars.indexOf(bar) >= 0 && s === BA.SCENE_CFG.actStep[ka.kind]) o.push({ t: t, type: 'sceneAct', bar: bar, kind: ka.kind });
    }
    // W18c 靜謐：賜牌在 actStep.card 步生效；百合在事件小節開頭之後 lilySteps 步生效（可能跨過數個小節），一樣排在這一步的 deal／rdeal 之後
    if (W.sceneFx && W.sceneFx.scene === 'serene') {
      var SS = W.sceneFx, kc = BA.sceneEventAt(SS, bar);
      if (SS.bars.indexOf(bar) >= 0 && kc.kind === 'card' && s === BA.SCENE_CFG.actStep.card) o.push({ t: t, type: 'sceneAct', bar: bar, kind: 'card' });
      var eb = step - SS.lilySteps;
      if (eb >= 0 && (eb & 15) === 0 && SS.bars.indexOf(eb >> 4) >= 0 && BA.sceneEventAt(SS, eb >> 4).kind === 'lily') o.push({ t: t, type: 'sceneAct', bar: eb >> 4, kind: 'lily' });
      // W18e 靜默：事件小節開頭之後 hushSteps 步＝靜默結束（忍住的獎勵），排在這一步的 deal／rdeal 之後
      var hb = SS.hushSteps ? step - SS.hushSteps : -1;
      if (hb >= 0 && (hb & 15) === 0 && SS.bars.indexOf(hb >> 4) >= 0 && BA.sceneEventAt(SS, hb >> 4).kind === 'hush') o.push({ t: t, type: 'sceneAct', bar: hb >> 4, kind: 'hush' });
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
