// Beat Attack — 落點排程規則（W6d，Q-D5）：從 index.html scheduleStep 抽出的「規則部分」，遊戲與 sim 共用。
// 不碰音訊：index 的 scheduleStep 照舊發 pad／riser／drums／playLayers，樂器發聲經 o.sound(id) 回呼（條件與原碼相同）。
// 事件推入順序＝原碼：bar → section → beat → 各軌（A S D F）deal → rdeal。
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
    }
    if (s % 4 === 0) o.push({ t: t, type: 'beat', down: s === 0 });
    var plan = W.dealPlan;
    for (var i = 0; i < IDS.length; i++) {
      var id = IDS[i], tr = W.tracks[id];
      if (sec.tracks.indexOf(id) < 0) continue;
      var pats = sec.deal[id];
      if (!pats) continue;
      var base = pats[bi % pats.length];
      if (step < ME.stopUntil) continue;
      var set = new Set(base);
      // 休止：該軌下一小節不落牌；但有落牌計畫時，若這樣會讓全場超過 maxEmpty 沒有新牌，該張照發（雙方相同）
      if (tr.restBar === bar && !(plan && plan.maxEmptySteps && base.indexOf(s) >= 0 && plan.keep.has(id + ':' + step)
        && plan.nextAfter(step, function (c) { return W.tracks[c.id].restBar === (c.step >> 4); }) - W.lastAnyDealStep > plan.maxEmptySteps)) set.clear();
      var arr = Array.from(set);
      if (ME.doubleBar[id] === bar) arr.forEach(function (x) { if (x + 2 < 16) set.add(x + 2); });
      if (step < ME.overUntil) arr.forEach(function (x) { if (x + 4 < 16) set.add(x + 4); });
      if (!set.has(s)) continue;
      if (o.sound) o.sound(id);
      // 同軌最短間隔：計畫內落點看 dealPlan.keep；倍速／超頻追加的落點在此檢查間隔（倍速小節減半）。
      if (plan) {
        if (base.indexOf(s) >= 0) { if (!plan.keep.has(id + ':' + step)) continue; }
        else {
          var gap = ME.doubleBar[id] === bar ? Math.ceil(W.laneGapSteps / 2) : W.laneGapSteps;
          if (gap && tr.lastDealStep >= 0 && step - tr.lastDealStep < gap) continue;
        }
      }
      tr.lastDealStep = step; W.lastAnyDealStep = step;
      o.push({ t: t, type: 'deal', tr: o.track ? o.track(id) : { id: id }, step: step });
      if (o.novaOn) o.push({ t: t, type: 'rdeal', id: id, step: step });
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
