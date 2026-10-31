// Beat Attack — 靜謐場景（W18c）賜福演出：預告光束、粒子匯聚／散開。
// 純函式（Node 可測）＋ 2D 圖層 BA.createSereneFx(canvas)。規則在引擎 sceneAct；這裡只吃 index.html 傳來的 cue，不碰對局狀態。
// 人形轉頭在 src/bgWhite.js 的 bless(cue)（靜謐主題）；其他主題只有光束與粒子（人形線稿圖層待製作人試玩後再決定，見 docs/construction/w18c-serene-guidance.md）。
// 設計：docs/design/w18c-serene-blessing-design.md §5。UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 預告進度 0..1：step 從 fromStep 到 toStep 線性、夾在 0..1（to <= from 時為 0，不除以 0）。
  BA.sereneStepK = function (step, fromStep, toStep) {
    if (!(toStep > fromStep)) return 0;
    return Math.max(0, Math.min(1, (step - fromStep) / (toStep - fromStep)));
  };

  // 光束亮度 0..1：smoothstep，單調遞增，端點 0／1（預告「越來越亮」）。
  BA.sereneBeamLevel = function (k) {
    k = Math.max(0, Math.min(1, k));
    return k * k * (3 - 2 * k);
  };

  // 匯聚／散開粒子的初值：n 顆，每顆 [x, y, speed, phase]，x,y 為相對目標的偏移（半徑 ≤ radius），確定性（mulberry32）。
  BA.sereneBurst = function (seed, n, radius) {
    var a = seed >>> 0, out = new Float32Array(n * 4);
    var r = function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (var i = 0; i < n; i++) {
      var ang = r() * Math.PI * 2, rad = Math.sqrt(r()) * radius;
      out[i * 4] = Math.cos(ang) * rad; out[i * 4 + 1] = Math.sin(ang) * rad;
      out[i * 4 + 2] = 0.6 + r() * 0.8; out[i * 4 + 3] = r();
    }
    return out;
  };

  // 2D 圖層。cue＝{ phase: 'beam' | 'converge' | 'release' | 'off', k: 0..1, x, y }（x,y 為此 canvas 的 CSS 像素座標）。
  //   beam：光束從上方中央落向 (x,y)，亮度 sereneBeamLevel(k)；converge：粒子在 ~0.6 秒內匯聚到 (x,y)，接著 release 散開 ~0.9 秒（時間在圖層內走，與音訊無關）。
  //   減少動態的呼叫端不要建立圖層。
  BA.createSereneFx = function (canvas, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d'), W = 0, H = 0, dpr = 1;
    var beam = null;            // { k, x, y, t }
    var burst = null;           // { x, y, t0, seed, pts }
    var raf = 0, alive = true;
    function resize(w, h) {
      dpr = Math.min(2, (root.devicePixelRatio || 1));
      W = w || canvas.clientWidth || 800; H = h || canvas.clientHeight || 600;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    }
    function cue(c) {
      if (!c || !alive) return;
      var now = (root.performance && root.performance.now()) || 0;
      if (c.phase === 'beam') beam = { k: c.k, x: c.x, y: c.y, t: now };
      else if (c.phase === 'converge') { beam = null; burst = { x: c.x, y: c.y, t0: now, pts: BA.sereneBurst(c.seed || 1, 56, 150) }; }
      else if (c.phase === 'off') { beam = null; burst = null; }
      if (!raf) raf = root.requestAnimationFrame(draw);
    }
    function draw() {
      raf = 0;
      if (!alive) return;
      var now = (root.performance && root.performance.now()) || 0;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      var more = false;
      if (beam) {
        if (now - beam.t > 250) beam = null; // 呼叫端每幀更新；停止更新就淡出
        else {
          var L = BA.sereneBeamLevel(beam.k), ox = W * 0.5, oy = H * 0.12;
          var g = ctx.createLinearGradient(ox, oy, beam.x, beam.y);
          g.addColorStop(0, 'rgba(255,240,200,' + (0.05 + 0.25 * L) + ')'); g.addColorStop(1, 'rgba(255,226,140,' + (0.1 + 0.6 * L) + ')');
          ctx.strokeStyle = g; ctx.lineWidth = 3 + 26 * L; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(beam.x, beam.y); ctx.stroke();
          var rg = ctx.createRadialGradient(beam.x, beam.y, 0, beam.x, beam.y, 30 + 70 * L);
          rg.addColorStop(0, 'rgba(255,236,170,' + (0.2 + 0.6 * L) + ')'); rg.addColorStop(1, 'rgba(255,236,170,0)');
          ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(beam.x, beam.y, 30 + 70 * L, 0, 6.2832); ctx.fill();
          more = true;
        }
      }
      if (burst) {
        var e = (now - burst.t0) / 1000, p = burst.pts, n = p.length / 4;
        if (e > 1.6) burst = null;
        else {
          var conv = Math.min(1, e / 0.6), rel = Math.max(0, (e - 0.6) / 1.0);
          for (var i = 0; i < n; i++) {
            var ox2 = p[i * 4], oy2 = p[i * 4 + 1], sp = p[i * 4 + 2];
            var px, py, a;
            if (e < 0.6) { var m = 1 - Math.pow(1 - conv, 2); px = burst.x + ox2 * (1 - m); py = burst.y + oy2 * (1 - m); a = 0.25 + 0.6 * m; }
            else { var d = rel * sp; px = burst.x + ox2 * 0.6 * d; py = burst.y + oy2 * 0.6 * d - 30 * rel; a = Math.max(0, 0.85 * (1 - rel)); }
            ctx.fillStyle = 'rgba(255,230,160,' + a.toFixed(3) + ')';
            ctx.beginPath(); ctx.arc(px, py, 1.5 + 1.5 * p[i * 4 + 3], 0, 6.2832); ctx.fill();
          }
          more = true;
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      if (more) raf = root.requestAnimationFrame(draw);
    }
    function destroy() { alive = false; if (raf) root.cancelAnimationFrame(raf); ctx.clearRect(0, 0, W, H); }
    resize();
    return { cue: cue, resize: resize, destroy: destroy, _alive: function () { return !!(beam || burst); } };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
