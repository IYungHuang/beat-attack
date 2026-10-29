// Beat Attack — 場景效果的畫面（W18a）：霓虹・跑車穿越的動畫。純視覺，不碰規則；規則在 src/engine/match.js 的 sceneSweep。
// 只在瀏覽器用（需要 canvas）。一切動畫以「相對撞擊時刻的秒數 tau」計算：預告（整個小節）期間車輛出場、跑來跑去、甩尾，
// 在小節開頭（tau = 0）衝進目標軌，之後的撞飛、火花、車尾甩出畫面都以真實秒數播放，不受曲速影響。
// 音訊暫停時 tau 不前進，動畫也跟著凍結。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  var TAU_END = 1.9;      // 撞擊後多久車完全離開（秒）
  var LABEL_LIFE = 1.2;   // 「撞飛！」文字停留（秒）

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

  // o: { canvas, reduced(), stepNow()（目前的步，浮點）, stepSec(), lanes(side, ids) → [{id, x, y}]（畫布座標，只含看得到的軌）,
  //      launchCard(side, id)（讓那張牌飛走）, shake(), sfx(kind) }
  BA.createSceneFx = function (o) {
    var cv = o.canvas, g = cv.getContext('2d');
    var W = 0, H = 0, dpr = 1;
    var S = null;                       // 目前這一次：{ impact, tracks, tauStart, go, hits, cues, lastTau }
    var smoke = [], skids = [[], []], sparks = [], rings = [], labels = [];
    var flash = 0, font = 'sans-serif';
    try { font = getComputedStyle(document.body).getPropertyValue('--f-display') || font; } catch (e) { /* 沒有就用預設 */ }

    function resize(w, h, d) { W = w; H = h; dpr = d || 1; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); }

    // ---- 路徑：預告期間跑來跑去，最後對準目標軌衝過去（Hermite，切線用前後點差分，轉彎處自然帶出甩尾） ----
    function waypoints(P) {
      var T = P.tauStart, Lr = -T, X1 = P.x1, Y = P.y;
      return [
        [T, -0.12 * W, 0.80 * H],
        [T + 0.20 * Lr, 0.30 * W, 0.70 * H],
        [T + 0.40 * Lr, 0.64 * W, 0.84 * H],
        [T + 0.58 * Lr, 0.20 * W, 0.68 * H],
        [-0.45, Math.max(0.06 * W, X1 - 0.24 * W), Y],
        [0, X1, Y],
        [0.30, P.x2, Y],
        [0.95, 1.12 * W, Y - 0.02 * H],
        [TAU_END + 0.4, 1.3 * W, 0.9 * H],
      ];
    }
    function posAt(wp, tau) {
      var n = wp.length;
      if (tau <= wp[0][0]) return [wp[0][1], wp[0][2]];
      if (tau >= wp[n - 1][0]) return [wp[n - 1][1], wp[n - 1][2]];
      var i = 0; while (i < n - 2 && tau > wp[i + 1][0]) i++;
      var a = wp[i], b = wp[i + 1], p0 = wp[Math.max(0, i - 1)], p3 = wp[Math.min(n - 1, i + 2)];
      var dt = b[0] - a[0], u = (tau - a[0]) / dt;
      var m = function (k) { // 切線（單位：像素／秒）
        var prev = k === 0 ? wp[0] : wp[k - 1], next = k === n - 1 ? wp[n - 1] : wp[k + 1];
        var d = next[0] - prev[0] || 1;
        return [(next[1] - prev[1]) / d, (next[2] - prev[2]) / d];
      };
      void p0; void p3;
      var ma = m(i), mb = m(i + 1), u2 = u * u, u3 = u2 * u;
      var h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
      return [h00 * a[1] + h10 * dt * ma[0] + h01 * b[1] + h11 * dt * mb[0], h00 * a[2] + h10 * dt * ma[1] + h01 * b[2] + h11 * dt * mb[1]];
    }

    // ---- 這一幀的車：位置、行進方向、車身角度（行進方向再加上「甩尾」的偏角）、縮放 ----
    function carAt(wp, tau) {
      var e = 0.04, p = posAt(wp, tau), a = posAt(wp, tau - e), b = posAt(wp, tau + e);
      var th = Math.atan2(b[1] - a[1], b[0] - a[0]);
      var a2 = posAt(wp, tau - 2 * e), b2 = posAt(wp, tau + 2 * e);
      var th0 = Math.atan2(a[1] - a2[1], a[0] - a2[0]), th1 = Math.atan2(b2[1] - b[1], b2[0] - b[0]);
      var dth = th1 - th0; while (dth > Math.PI) dth -= 2 * Math.PI; while (dth < -Math.PI) dth += 2 * Math.PI;
      var slip = clamp((dth / (2 * e)) * 0.30, -0.95, 0.95);
      var sc = clamp(W / 1280, 0.6, 1.4) * (0.78 + 0.5 * clamp(p[1] / H, 0, 1));
      return { x: p[0], y: p[1], th: th, ang: th + slip, slip: slip, sc: sc };
    }

    // ---- 車（俯視）：霓虹輪廓、擋風玻璃、四顆輪子、前燈與車燈錐 ----
    function drawCar(c, lights) {
      var L = 112 * c.sc, Wd = 54 * c.sc;
      g.save(); g.translate(c.x, c.y); g.rotate(c.ang);
      if (lights) { // 車燈錐（加亮）
        g.save(); g.globalCompositeOperation = 'lighter';
        var gr = g.createLinearGradient(L * 0.5, 0, L * 3.2, 0); gr.addColorStop(0, 'rgba(120,240,255,' + (0.42 * lights) + ')'); gr.addColorStop(1, 'rgba(120,240,255,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(L * 0.48, -Wd * 0.34); g.lineTo(L * 3.2, -Wd * 1.7); g.lineTo(L * 3.2, Wd * 1.7); g.lineTo(L * 0.48, Wd * 0.34); g.closePath(); g.fill(); g.restore();
      }
      g.shadowColor = '#37e8ff'; g.shadowBlur = 16 * c.sc; g.lineJoin = 'round'; g.lineWidth = 2.6 * c.sc;
      g.fillStyle = 'rgba(6,16,32,.92)'; g.strokeStyle = '#37e8ff';
      var rr = function (x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
      g.fillStyle = 'rgba(2,8,18,.95)'; g.strokeStyle = 'rgba(55,232,255,.75)';  // 輪子
      [[0.30, -0.62], [0.30, 0.62], [-0.30, -0.62], [-0.30, 0.62]].forEach(function (w) { rr(w[0] * L - L * 0.11, w[1] * Wd - Wd * 0.13, L * 0.22, Wd * 0.26, 4 * c.sc); g.fill(); g.stroke(); });
      g.fillStyle = 'rgba(6,16,32,.94)'; g.strokeStyle = '#37e8ff';                // 車身
      g.beginPath(); g.moveTo(-L * 0.5, -Wd * 0.38); g.lineTo(L * 0.18, -Wd * 0.5); g.quadraticCurveTo(L * 0.5, -Wd * 0.46, L * 0.52, 0); g.quadraticCurveTo(L * 0.5, Wd * 0.46, L * 0.18, Wd * 0.5); g.lineTo(-L * 0.5, Wd * 0.38); g.closePath(); g.fill(); g.stroke();
      g.shadowBlur = 0; g.strokeStyle = 'rgba(55,232,255,.85)'; g.lineWidth = 2 * c.sc;   // 擋風玻璃、車頂
      g.beginPath(); g.moveTo(L * 0.08, -Wd * 0.3); g.lineTo(L * 0.26, -Wd * 0.22); g.lineTo(L * 0.26, Wd * 0.22); g.lineTo(L * 0.08, Wd * 0.3); g.closePath(); g.stroke();
      g.beginPath(); g.moveTo(-L * 0.3, -Wd * 0.28); g.lineTo(L * 0.04, -Wd * 0.28); g.lineTo(L * 0.04, Wd * 0.28); g.lineTo(-L * 0.3, Wd * 0.28); g.closePath(); g.stroke();
      g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 10 * c.sc;          // 前燈
      g.fillRect(L * 0.44, -Wd * 0.4, L * 0.08, Wd * 0.18); g.fillRect(L * 0.44, Wd * 0.22, L * 0.08, Wd * 0.18);
      g.fillStyle = '#ff3d6e'; g.shadowColor = '#ff3d6e';                              // 尾燈
      g.fillRect(-L * 0.52, -Wd * 0.36, L * 0.05, Wd * 0.16); g.fillRect(-L * 0.52, Wd * 0.2, L * 0.05, Wd * 0.16);
      g.restore();
    }

    function rearWheels(c) { // 後輪位置（畫布座標），給煙與胎痕用
      var L = 112 * c.sc, Wd = 54 * c.sc, ca = Math.cos(c.ang), sa = Math.sin(c.ang);
      return [-0.3, 0.3].map(function (side) { var lx = -0.32 * L, ly = side * Wd * 0.62; return { x: c.x + lx * ca - ly * sa, y: c.y + lx * sa + ly * ca }; });
    }

    // ---- 撞擊：火花、衝擊波、文字、閃光、震動、聲音 ----
    function impact(side, lane, swept) {
      var sc = clamp(W / 1280, 0.6, 1.4);
      if (swept) {
        for (var i = 0; i < 26; i++) { var a = Math.random() * Math.PI * 2, v = (120 + Math.random() * 360) * sc; sparks.push({ x: lane.x, y: lane.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120 * sc, age: 0, life: 0.45 + Math.random() * 0.4, c: i % 3 ? '#8ff3ff' : (i % 2 ? '#ffffff' : '#ffd75e') }); }
        rings.push({ x: lane.x, y: lane.y, age: 0, life: 0.5, r: 190 * sc });
        if (side === 0) labels.push({ x: lane.x, y: lane.y - 70 * sc, text: '撞飛！', c: '#ffd75e', size: 46 * sc, age: 0 });
        flash = side === 0 ? 0.5 : 0.25;
        o.launchCard(side, lane.id);
        o.sfx('carCrash');
        o.shake();
      } else if (side === 0) {
        rings.push({ x: lane.x, y: lane.y, age: 0, life: 0.4, r: 90 * sc });
        labels.push({ x: lane.x, y: lane.y - 60 * sc, text: '躲過', c: '#37e8ff', size: 30 * sc, age: 0 });
      }
    }

    function plan(tracks, leadSteps) {
      var sec = o.stepSec();
      return { tracks: tracks, tauStart: -Math.max(1.0, leadSteps * sec), go: null, hits: null, lastTau: null,
        cues: [{ at: -Math.max(1.0, leadSteps * sec) + 0.05, kind: 'carRev', done: false }, { at: 0, kind: null, done: false }] };
    }

    // 預告開始：車出場。leadSteps＝到撞擊還有幾步
    function start(impactStep, tracks, leadSteps) {
      if (o.reduced()) return;
      S = plan(tracks, leadSteps); S.impact = impactStep;
      S.cues.push({ at: S.tauStart + 0.40 * -S.tauStart, kind: 'carDrift', done: false }, { at: S.tauStart + 0.58 * -S.tauStart, kind: 'carDrift', done: false }, { at: -0.5, kind: 'carRev', done: false });
      skids = [[], []];
    }

    // 撞擊時刻：swept＝{side: [軌 id…]}（引擎給的結果）
    function go(impactStep, tracks, swept) {
      var fallback = !S || o.reduced();
      if (fallback) { // 沒有預告（讀檔、回放中途）或減少動態：不演車，只讓被撞的牌直接消失
        [0, 1].forEach(function (sd) { (swept[sd] || []).forEach(function (id) { o.launchCard(sd, id); }); });
        return;
      }
      S.go = swept;
    }

    function laneHits() { // 目標軌（自己的牌桌＋分割畫面時 NOVA 的牌桌），依畫面 x 由左到右
      var all = [];
      [0, 1].forEach(function (sd) { o.lanes(sd, S.tracks).forEach(function (l) { all.push({ side: sd, id: l.id, x: l.x, y: l.y }); }); });
      return all.sort(function (a, b) { return a.x - b.x; });
    }

    function update(tau, dt) {
      var i;
      for (i = smoke.length - 1; i >= 0; i--) { var s = smoke[i]; s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt; if (s.age >= s.life) smoke.splice(i, 1); }
      for (i = sparks.length - 1; i >= 0; i--) { var p = sparks[i]; p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; if (p.age >= p.life) sparks.splice(i, 1); }
      for (i = rings.length - 1; i >= 0; i--) { rings[i].age += dt; if (rings[i].age >= rings[i].life) rings.splice(i, 1); }
      for (i = labels.length - 1; i >= 0; i--) { labels[i].age += dt; if (labels[i].age >= LABEL_LIFE) labels.splice(i, 1); }
      for (var k = 0; k < 2; k++) for (i = skids[k].length - 1; i >= 0; i--) { skids[k][i].age += dt; if (skids[k][i].age > 1.6) skids[k].splice(i, 1); }
      flash = Math.max(0, flash - dt * 2.6);
    }

    function draw() {
      if (!W) return;
      var idle = !S && !smoke.length && !sparks.length && !rings.length && !labels.length && flash <= 0 && !skids[0].length && !skids[1].length;
      if (idle) { if (cv._dirty) { g.clearRect(0, 0, W, H); cv._dirty = false; } return; }
      cv._dirty = true;
      var tau = S ? (o.stepNow() - S.impact) * o.stepSec() : 0;
      var dt = 0;
      if (S) { dt = S.lastTau === null ? 0 : clamp(tau - S.lastTau, 0, 0.1); S.lastTau = tau; } else dt = 1 / 60;
      update(tau, dt);
      g.clearRect(0, 0, W, H);
      var car = null;
      if (S) {
        var hits = laneHits(), l0 = hits.filter(function (h) { return h.side === 0; });
        var x1 = l0.length ? l0[0].x : 0.35 * W, x2 = l0.length > 1 ? l0[1].x : x1 + 0.18 * W, y = (l0.length ? l0[0].y : 0.55 * H) + 0.07 * H;
        var wp = waypoints({ tauStart: S.tauStart, x1: x1, x2: x2, y: y });
        car = carAt(wp, tau);
        // 聲音提示
        S.cues.forEach(function (c) { if (!c.done && c.kind && tau >= c.at) { c.done = true; o.sfx(c.kind); } });
        // 甩尾：煙與胎痕
        if (Math.abs(car.slip) > 0.2 && tau < TAU_END && tau > S.tauStart) {
          var rw = rearWheels(car);
          rw.forEach(function (w, k) {
            if (Math.random() < 0.7) smoke.push({ x: w.x, y: w.y, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40 - 12, age: 0, life: 0.5 + Math.random() * 0.4, r: (10 + Math.random() * 10) * car.sc });
            skids[k].push({ x: w.x, y: w.y, age: 0, br: skids[k].length === 0 || tau - (skids[k][skids[k].length - 1].t || 0) > 0.12 });
            skids[k][skids[k].length - 1].t = tau;
          });
        }
        // 撞擊：車經過每條目標軌的瞬間
        if (S.go && tau >= -0.05) {
          if (!S.hits) { S.hits = hits.map(function (h) { return { h: h, tau: null, done: false }; }); }
          S.hits.forEach(function (e) {
            if (e.done) return;
            if (e.tau === null) { // 第一個 tau ≥ -0.05 且車中心 x 到達該軌
              if (car.x >= e.h.x - 4) e.tau = tau; else return;
            }
            e.done = true;
            var swept = (S.go[e.h.side] || []).indexOf(e.h.id) >= 0;
            impact(e.h.side, e.h, swept);
          });
        }
        if (tau > TAU_END && (!S.hits || S.hits.every(function (e) { return e.done; }))) { S = null; }
      }
      // ---- 繪製：胎痕 → 煙 → 衝擊波 → 車 → 火花 → 文字 → 閃光 ----
      g.save();
      skids.forEach(function (arr) {
        g.lineCap = 'round'; g.lineWidth = 3.2;
        for (var i = 1; i < arr.length; i++) {
          if (arr[i].br) continue;
          var dx = arr[i].x - arr[i - 1].x, dy = arr[i].y - arr[i - 1].y;
          if (dx * dx + dy * dy > 6400) continue; // 兩點相隔太遠（低幀率或換方向）就不連，避免拉出長線
          g.strokeStyle = 'rgba(180,240,255,' + (0.5 * (1 - arr[i].age / 1.6)) + ')';
          g.beginPath(); g.moveTo(arr[i - 1].x, arr[i - 1].y); g.lineTo(arr[i].x, arr[i].y); g.stroke();
        }
      });
      smoke.forEach(function (s) { var a = 0.38 * (1 - s.age / s.life); g.fillStyle = 'rgba(200,235,255,' + a + ')'; g.beginPath(); g.arc(s.x, s.y, s.r * (1 + s.age * 1.4), 0, Math.PI * 2); g.fill(); });
      rings.forEach(function (r) { var u = r.age / r.life; g.strokeStyle = 'rgba(255,255,255,' + (0.8 * (1 - u)) + ')'; g.lineWidth = 5 * (1 - u) + 1; g.beginPath(); g.arc(r.x, r.y, r.r * u, 0, Math.PI * 2); g.stroke(); });
      if (car && S) { var lt = S.tauStart; void lt; drawCar(car, tau > -0.9 ? Math.min(1, (tau + 0.9) * 2) : 0.35); }
      g.globalCompositeOperation = 'lighter';
      sparks.forEach(function (p) { g.fillStyle = p.c; g.globalAlpha = 1 - p.age / p.life; g.fillRect(p.x - 2, p.y - 2, 4, 4); });
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      labels.forEach(function (l) {
        var u = l.age / LABEL_LIFE, pop = u < 0.12 ? 0.6 + (u / 0.12) * 0.55 : 1.15 - Math.min(0.15, (u - 0.12) * 0.4);
        g.save(); g.translate(l.x, l.y - u * 36); g.scale(pop, pop); g.globalAlpha = u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1;
        g.font = '900 ' + l.size + 'px ' + font; g.textAlign = 'center'; g.lineWidth = 7; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(l.text, 0, 0);
        g.fillStyle = l.c; g.shadowColor = l.c; g.shadowBlur = 18; g.fillText(l.text, 0, 0); g.restore();
      });
      if (flash > 0) { g.fillStyle = 'rgba(255,255,255,' + Math.min(0.5, flash) + ')'; g.fillRect(0, 0, W, H); }
      g.restore();
    }

    function reset() { S = null; smoke = []; skids = [[], []]; sparks = []; rings = []; labels = []; flash = 0; if (W) { g.clearRect(0, 0, W, H); } cv._dirty = false; }
    return { resize: resize, start: start, go: go, draw: draw, reset: reset, running: function () { return !!S; } };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
