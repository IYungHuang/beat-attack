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

  // ---- 路徑：預告期間在目標軌後方（z 小 250～700）左右來回、兩次大幅轉向，最後對準目標軌衝過去 ----
  // Hermite，切線用前後點差分，轉彎處自然帶出甩尾。點：[tau, x, z]（tau 必須嚴格遞增）。
  // 第 4 點（第二次轉向）原本在 T + 0.58·|T|；預告短（T 接近 −1.0）時會晚於 −0.45 的對準點，所以夾到 ≤ −0.5。
  // P：{ tauStart, x1, z1, x2, z2, zr, len, ext: { xl, xr, xrf } }
  var DRIFT2_MAX = -0.5;
  function drift2At(T) { return Math.min(T + 0.58 * -T, DRIFT2_MAX); }
  function waypoints(P) {
    var T = P.tauStart, Lr = -T, L = P.len, E = P.ext, span = E.xr - E.xl, zr = P.zr;
    return [
      [T, E.xl - 0.7 * L, zr - 420],
      [T + 0.20 * Lr, E.xl + 0.38 * span, zr - 560],
      [T + 0.40 * Lr, E.xl + 0.74 * span, zr - 300],
      [drift2At(T), E.xl + 0.24 * span, zr - 700],
      [-0.45, P.x1 - 0.8 * L, P.z1 + 90],
      [0, P.x1, P.z1 + 90],
      [0.30, P.x2, P.z2 + 90],
      [0.95, Math.max(E.xrf, P.x2) + 0.9 * L, P.z2 + 150],
      [TAU_END + 0.4, Math.max(E.xrf, P.x2) + 2.2 * L, P.z2 + 260],
    ];
  }
  BA.sceneCarPath = waypoints; // 給測試：檢查點的時間順序

  // o: { canvas（2D：文字、閃光、WebGL 失敗時的 2D 車）, reduced(), stepNow()（目前的步，浮點）, stepSec(),
  //      lanes(side, ids) → [{ id, x, z, gap, sx, sy }]（x, z：該軌在 #camera 空間的地板點；gap：牌堆底緣到地板；sx, sy：牌堆底緣中心的畫面座標；只含看得到的軌；每幀會呼叫，呼叫端要快取、不要每次讀 DOM）,
  //      floor(side) → FloorState（BA.sceneFloor；side 1 為 null）, project(st, x, y, z)（預設 BA.sceneFloor.project）,
  //      car3d（BA.createSceneCar3d 的 api，可為 null → 2D；模型動態載入，晚到時用 setCar3d(api, ratio) 接上）, carRatio（模型 車高／車長）,
  //      launchCard(side, id)（讓那張牌飛走）, shake(), sfx(kind) }
  // 路徑在地板座標（#camera 空間的 x, z，地板 y = 210）上；3D 版由 car3d 畫，2D 版把同一條路徑投影到畫面再畫俯視輪廓車。
  BA.createSceneFx = function (o) {
    var cv = o.canvas, g = cv.getContext('2d');
    var W = 0, H = 0, dpr = 1;
    var S = null;                       // 目前這一次：{ impact, tracks, tauStart, go, hits, cues, lastTau, len, ext }
    var smoke = [], skids = [[], []], sparks = [], rings = [], labels = [];
    var flash = 0, font = 'sans-serif';
    var car3d = o.car3d || null, live3d = false;   // live3d：3D 還有車或特效要畫
    var carRatio = o.carRatio || 0.2403;            // 模型 車高／車長（3D 車載入後由 setCar3d 更新）
    var lastKey = null, lastCar = null;             // lastKey：上次 3D render 的輸入（暫停且沒變就不重畫）；lastCar：給測試
    var FY = 210;
    var project = o.project || (BA.sceneFloor && BA.sceneFloor.project);
    try { font = getComputedStyle(document.body).getPropertyValue('--f-display') || font; } catch (e) { /* 沒有就用預設 */ }

    function resize(w, h, d) { W = w; H = h; dpr = d || 1; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); if (S) S.ext = null; }

    // 畫面左右邊緣在深度 z 的地板 x（投影對 x 幾乎線性，取兩點內插）
    function edgeX(st, z, sxp) {
      var a = project(st, 0, FY, z), b = project(st, 1000, FY, z);
      return (sxp - a.x) / ((b.x - a.x) || 1) * 1000;
    }
    // 路徑用的畫面範圍（start 時算一次，視窗改變時重算；不跟著每幀的鏡頭搖擺變）
    function extents(st, zr, zf) {
      if (!st) return { xl: -900, xr: 900, xrf: 900 };
      return { xl: edgeX(st, zr - 500, 0), xr: edgeX(st, zr - 500, st.vw), xrf: edgeX(st, zf, st.vw) };
    }

    function posAt(wp, tau) {
      var n = wp.length;
      if (tau <= wp[0][0]) return [wp[0][1], wp[0][2]];
      if (tau >= wp[n - 1][0]) return [wp[n - 1][1], wp[n - 1][2]];
      var i = 0; while (i < n - 2 && tau > wp[i + 1][0]) i++;
      var a = wp[i], b = wp[i + 1];
      var dt = b[0] - a[0], u = (tau - a[0]) / dt;
      var m = function (k) { // 切線（單位：px／秒）
        var prev = k === 0 ? wp[0] : wp[k - 1], next = k === n - 1 ? wp[n - 1] : wp[k + 1];
        var d = next[0] - prev[0] || 1;
        return [(next[1] - prev[1]) / d, (next[2] - prev[2]) / d];
      };
      var ma = m(i), mb = m(i + 1), u2 = u * u, u3 = u2 * u;
      var h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
      return [h00 * a[1] + h10 * dt * ma[0] + h01 * b[1] + h11 * dt * mb[0], h00 * a[2] + h10 * dt * ma[1] + h01 * b[2] + h11 * dt * mb[1]];
    }

    // ---- 這一幀的車（地板座標）：位置、行進方向 th、車頭方向 ang（行進方向再加甩尾偏角 slip）、車長、車燈 ----
    function carAt(wp, tau, len) {
      var e = 0.04, p = posAt(wp, tau), a = posAt(wp, tau - e), b = posAt(wp, tau + e);
      var th = Math.atan2(b[1] - a[1], b[0] - a[0]);
      var a2 = posAt(wp, tau - 2 * e), b2 = posAt(wp, tau + 2 * e);
      var th0 = Math.atan2(a[1] - a2[1], a[0] - a2[0]), th1 = Math.atan2(b2[1] - b[1], b2[0] - b[0]);
      var dth = th1 - th0; while (dth > Math.PI) dth -= 2 * Math.PI; while (dth < -Math.PI) dth += 2 * Math.PI;
      var slip = clamp((dth / (2 * e)) * 0.30, -0.95, 0.95);
      var lights = tau > -0.9 ? Math.min(1, (tau + 0.9) * 2) : 0.35;
      return { x: p[0], z: p[1], th: th, ang: th + slip, slip: slip, len: len, lights: lights };
    }

    // 2D 版：地板上的車 → 畫面（位置、畫面上的車頭角、縮放）
    function car2d(st, c) {
      var p = project(st, c.x, FY, c.z), q = project(st, c.x + Math.cos(c.th) * 20, FY, c.z + Math.sin(c.th) * 20);
      var th = Math.atan2(q.y - p.y, q.x - p.x);
      var sc = clamp(W / 1280, 0.6, 1.4) * (0.78 + 0.5 * clamp(p.y / (H || 1), 0, 1));
      return { x: p.x, y: p.y, ang: th + c.slip, sc: sc };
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

    // ---- 撞擊：火花、衝擊波（3D 或 2D）、文字、閃光、震動、聲音 ----
    // lane：{ side, id, x, z, sx, sy }；car：這一幀的車（地板座標）
    function impact(side, lane, swept, car) {
      var sc = clamp(W / 1280, 0.6, 1.4), in3d = !!car3d && side === 0;
      if (in3d) { car3d.impact(lane.x, lane.z + 40, car ? car.th : 0, !!swept); live3d = true; }
      if (swept) {
        if (!in3d) {
          for (var i = 0; i < 26; i++) { var a = Math.random() * Math.PI * 2, v = (120 + Math.random() * 360) * sc; sparks.push({ x: lane.sx, y: lane.sy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120 * sc, age: 0, life: 0.45 + Math.random() * 0.4, c: i % 3 ? '#8ff3ff' : (i % 2 ? '#ffffff' : '#ffd75e') }); }
          rings.push({ x: lane.sx, y: lane.sy, age: 0, life: 0.5, r: 190 * sc * (side === 1 ? 0.5 : 1) });
        }
        if (side === 0) labels.push({ x: lane.sx, y: lane.sy - 150 * sc, text: '撞飛！', c: '#ffd75e', size: 46 * sc, age: 0 });
        flash = side === 0 ? 0.5 : 0.25;
        o.launchCard(side, lane.id);
        o.sfx('carCrash');
        o.shake();
      } else if (side === 0) {
        if (!in3d) rings.push({ x: lane.sx, y: lane.sy, age: 0, life: 0.4, r: 90 * sc });
        labels.push({ x: lane.sx, y: lane.sy - 140 * sc, text: '躲過', c: '#37e8ff', size: 30 * sc, age: 0 });
      }
    }

    function plan(tracks, leadSteps) {
      var sec = o.stepSec();
      return { tracks: tracks, tauStart: -Math.max(1.0, leadSteps * sec), go: null, hits: null, lastTau: null,
        cues: [{ at: -Math.max(1.0, leadSteps * sec) + 0.05, kind: 'carRev', done: false }, { at: 0, kind: null, done: false }] };
    }

    // 車長：車高要蓋過目標牌堆底緣到地板的最大距離（BA.carLength）
    function lenFor(l0) {
      var gaps = l0.map(function (l) { return l.gap; });
      return BA.carLength ? BA.carLength(gaps.length ? gaps : [144], carRatio) : 600;
    }

    // 預告開始：車出場。leadSteps＝到撞擊還有幾步。車長在這裡先算一次；對準目標前（tau < −0.45）軌道位置變了（軌數改變、REVERSE、視窗改變）會在 draw 重算
    function start(impactStep, tracks, leadSteps) {
      if (o.reduced()) return;
      S = plan(tracks, leadSteps); S.impact = impactStep;
      S.cues.push({ at: S.tauStart + 0.40 * -S.tauStart, kind: 'carDrift', done: false }, { at: drift2At(S.tauStart), kind: 'carDrift', done: false }, { at: -0.5, kind: 'carRev', done: false });
      S.len = lenFor(o.lanes(0, tracks)); S.geo = null;
      S.ext = null;
      skids = [[], []];
      if (car3d) car3d.clear();
    }

    // 撞擊時刻：swept＝{side: [軌 id…]}（引擎給的結果）
    function go(impactStep, tracks, swept) {
      var fallback = !S || o.reduced();
      if (fallback) { // 沒有預告（讀檔、回放中途）或減少動態：不演車，只讓被撞的牌直接消失
        if (S) reset();
        [0, 1].forEach(function (sd) { (swept[sd] || []).forEach(function (id) { o.launchCard(sd, id); }); });
        return;
      }
      S.go = swept;
    }

    function update(dt) {
      var i;
      for (i = smoke.length - 1; i >= 0; i--) { var s = smoke[i]; s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt; if (s.age >= s.life) smoke.splice(i, 1); }
      for (i = sparks.length - 1; i >= 0; i--) { var p = sparks[i]; p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; if (p.age >= p.life) sparks.splice(i, 1); }
      for (i = rings.length - 1; i >= 0; i--) { rings[i].age += dt; if (rings[i].age >= rings[i].life) rings.splice(i, 1); }
      for (i = labels.length - 1; i >= 0; i--) { labels[i].age += dt; if (labels[i].age >= LABEL_LIFE) labels.splice(i, 1); }
      for (var k = 0; k < 2; k++) for (i = skids[k].length - 1; i >= 0; i--) { skids[k][i].age += dt; if (skids[k][i].age > 1.6) skids[k].splice(i, 1); }
      flash = Math.max(0, flash - dt * 2.6);
    }

    // 演出中途切到減少動態：不再畫車；已經撞擊但還沒輪到的牌直接消失
    function abortReduced() {
      if (S && S.go) {
        var done = {};
        (S.hits || []).forEach(function (e) { if (e.done) done[e.h.side + ':' + e.h.id] = 1; });
        var go = S.go;
        [0, 1].forEach(function (sd) { (go[sd] || []).forEach(function (id) { if (!done[sd + ':' + id]) o.launchCard(sd, id); }); });
      }
      reset();
    }

    // 3D render 的輸入摘要：暫停（dt = 0）時鏡頭、視窗、車都沒變就不重畫
    function renderKey(st, car) {
      var k = [st.vw, st.vh, st.persp, st.ox, st.oy, st.sx, st.sy, st.scale, st.zoom, st.tilt, st.yaw];
      if (car) k.push(car.x, car.z, car.ang, car.slip, car.len, car.lights);
      return k.join(',');
    }

    function draw() {
      if (!W) return;
      if ((S || live3d) && o.reduced()) { abortReduced(); return; }
      var idle2d = !smoke.length && !sparks.length && !rings.length && !labels.length && flash <= 0 && !skids[0].length && !skids[1].length;
      if (!S && idle2d && !live3d) { if (cv._dirty) { g.clearRect(0, 0, W, H); cv._dirty = false; } return; }
      cv._dirty = true;
      var tau = S ? (o.stepNow() - S.impact) * o.stepSec() : 0;
      var dt = 0;
      if (S) { dt = S.lastTau === null ? 0 : clamp(tau - S.lastTau, 0, 0.1); S.lastTau = tau; } else dt = 1 / 60;
      update(dt);
      g.clearRect(0, 0, W, H);
      var st = o.floor ? o.floor(0) : null;
      var car = null, c2 = null;
      if (S && st) {
        var l0 = o.lanes(0, S.tracks).sort(function (a, b) { return a.x - b.x; });
        var l1 = S.go && tau >= -0.05 ? o.lanes(1, S.tracks) : []; // NOVA 側只在撞擊判定時才讀（讀 DOM）
        var x1 = l0.length ? l0[0].x : 0, z1 = l0.length ? l0[0].z : 0;
        if (tau < -0.45) { // 對準目標前：目標軌位置變了就重算車長與路徑範圍
          var geo = l0.map(function (l) { return l.id + ':' + l.x.toFixed(1) + ',' + l.z.toFixed(1) + ',' + l.gap.toFixed(1); }).join(';');
          if (geo !== S.geo) { if (S.geo !== null) { S.len = lenFor(l0); S.ext = null; } S.geo = geo; }
        }
        var x2 = l0.length > 1 ? l0[1].x : x1 + 0.6 * S.len, z2 = l0.length > 1 ? l0[1].z : z1;
        if (!S.ext) S.ext = extents(st, z1, z1 + 90);
        var wp = waypoints({ tauStart: S.tauStart, x1: x1, z1: z1, x2: x2, z2: z2, zr: z1, len: S.len, ext: S.ext });
        car = carAt(wp, tau, S.len); lastCar = car;
        var carSx = project(st, car.x, FY, car.z).x;
        // 聲音提示
        S.cues.forEach(function (c) { if (!c.done && c.kind && tau >= c.at) { c.done = true; o.sfx(c.kind); } });
        // 2D 版的甩尾：煙與胎痕（3D 版由 car3d 依 slip 自己噴）
        if (!car3d) {
          c2 = car2d(st, car);
          if (Math.abs(car.slip) > 0.2 && tau < TAU_END && tau > S.tauStart && dt > 0) {
            rearWheels(c2).forEach(function (w, k) {
              if (Math.random() < 0.7) smoke.push({ x: w.x, y: w.y, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40 - 12, age: 0, life: 0.5 + Math.random() * 0.4, r: (10 + Math.random() * 10) * c2.sc });
              skids[k].push({ x: w.x, y: w.y, age: 0, br: skids[k].length === 0 || tau - (skids[k][skids[k].length - 1].t || 0) > 0.12 });
              skids[k][skids[k].length - 1].t = tau;
            });
          }
        }
        // 撞擊：車經過每條目標軌的瞬間。玩家側看車中心的地板 x，NOVA 側（另一個透視）看車在畫面上的 x
        if (S.go && tau >= -0.05) {
          if (!S.hits) {
            S.hits = l0.map(function (l) { return { h: { side: 0, id: l.id }, done: false }; })
              .concat(l1.map(function (l) { return { h: { side: 1, id: l.id }, done: false }; }));
          }
          var cur = { 0: l0, 1: l1 };
          S.hits.forEach(function (e) {
            if (e.done) return;
            var l = null; cur[e.h.side].forEach(function (x) { if (x.id === e.h.id) l = x; });
            var past = tau > TAU_END; // 保險：演出結束前一定要結算（例如該軌在畫面外）
            if (!l && !past) return;
            if (!past && !(e.h.side === 0 ? car.x >= l.x - 4 : carSx >= l.sx)) return;
            e.done = true;
            var lane = l ? { side: e.h.side, id: e.h.id, x: l.x, z: l.z, sx: l.sx, sy: l.sy } : { side: e.h.side, id: e.h.id, x: car.x, z: car.z, sx: carSx, sy: H * 0.6 };
            impact(e.h.side, lane, (S.go[e.h.side] || []).indexOf(e.h.id) >= 0, car);
          });
        }
        if (tau > TAU_END && (!S.hits || S.hits.every(function (e) { return e.done; }))) { S = null; car = null; c2 = null; lastCar = null; }
      }
      // ---- 3D：車、車燈、煙、胎痕、火花、衝擊波 ----
      if (car3d && st && (car || live3d)) {
        var key = dt > 0 ? null : renderKey(st, car);
        if (key === null || key !== lastKey) {
          live3d = car3d.render(st, car ? { x: car.x, z: car.z, ang: car.ang, slip: car.slip, len: car.len, lights: car.lights } : null, { tau: tau, dt: dt }) || !!S;
        }
        lastKey = key;
      }
      // ---- 2D 繪製：胎痕 → 煙 → 衝擊波 → 車 → 火花 → 文字 → 閃光 ----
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
      if (c2) drawCar(c2, car.lights);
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

    function reset() { S = null; smoke = []; skids = [[], []]; sparks = []; rings = []; labels = []; flash = 0; if (W) { g.clearRect(0, 0, W, H); } cv._dirty = false; if (car3d) car3d.clear(); live3d = false; lastKey = null; lastCar = null; }
    // 3D 車晚到（模型是動態載入）：接上之後的幀改由 3D 畫；ratio＝模型 車高／車長
    function setCar3d(api, ratio) {
      if (car3d && car3d !== api) car3d.clear();
      car3d = api || null; live3d = false; lastKey = null;
      if (ratio) carRatio = ratio;
      if (S) S.geo = ''; // 下一幀（對準前）重算車長
    }
    return { resize: resize, start: start, go: go, draw: draw, reset: reset, setCar3d: setCar3d, running: function () { return !!S; },
      lastCar: function () { return lastCar; } };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
