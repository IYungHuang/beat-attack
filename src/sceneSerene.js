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

  // ---- 水晶百合（Task 7）----
  function b64(str) {
    if (typeof atob === 'function') { var bin = atob(str), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
    var b = Buffer.from(str, 'base64'); return new Uint8Array(b.buffer, b.byteOffset, b.length);
  }
  function mulberry(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // 在模型表面依面積加權取 n 個點（同種子同結果）。model＝BA.propModels.LILY（tools/build-car-model.mjs 的格式）。
  // 回傳 { pos: Float32Array(n*3)（模型座標：Y 向上、底部 y = 0）, uv: Float32Array(n*2)（取點處的貼圖座標，給畫面端查顏色）}。
  BA.sampleLilyParticles = function (model, n, seed) {
    var pb = b64(model.pos), ub = b64(model.uv), ib = b64(model.idx);
    var pv = new DataView(pb.buffer, pb.byteOffset, pb.length), uvv = new DataView(ub.buffer, ub.byteOffset, ub.length), iv = new DataView(ib.buffer, ib.byteOffset, ib.length);
    var vn = pb.length / 6, sc = 0.5 * Math.max(model.size[0], model.size[1], model.size[2]) / 32767, tn = ib.length / 6, i;
    var P = new Float32Array(vn * 3), U = new Float32Array(vn * 2), I = new Uint32Array(tn * 3);
    for (i = 0; i < vn * 3; i++) P[i] = pv.getInt16(i * 2, true) * sc;
    if (model.centerY) for (i = 0; i < vn; i++) P[i * 3 + 1] += model.size[1] / 2; // --center-y：Y 置中儲存（int16 量化只涵蓋 ±0.5 × 三軸最大），還原成底部 y = 0
    for (i = 0; i < vn * 2; i++) U[i] = uvv.getUint16(i * 2, true) / 65535;
    for (i = 0; i < tn * 3; i++) I[i] = iv.getUint16(i * 2, true);
    var cum = new Float64Array(tn), tot = 0;
    for (i = 0; i < tn; i++) {
      var a = I[i * 3] * 3, b = I[i * 3 + 1] * 3, c = I[i * 3 + 2] * 3;
      var ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
      var cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
      tot += 0.5 * Math.sqrt(cx * cx + cy * cy + cz * cz); cum[i] = tot;
    }
    var r = mulberry(seed), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    for (var k = 0; k < n; k++) {
      var x = r() * tot, lo = 0, hi = tn - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (cum[mid] < x) lo = mid + 1; else hi = mid; }
      var v0 = I[lo * 3], v1 = I[lo * 3 + 1], v2 = I[lo * 3 + 2], s1 = Math.sqrt(r()), u = 1 - s1, v = s1 * (1 - r()), w = 1 - u - v;
      for (var d = 0; d < 3; d++) pos[k * 3 + d] = u * P[v0 * 3 + d] + v * P[v1 * 3 + d] + w * P[v2 * 3 + d];
      for (var e = 0; e < 2; e++) uv[k * 2 + e] = u * U[v0 * 2 + e] + v * U[v1 * 2 + e] + w * U[v2 * 2 + e];
    }
    return { pos: pos, uv: uv };
  };

  // 長出：2 秒內 0→1（smoothstep），夾值。
  BA.lilyGrowK = function (tSec) { var k = Math.max(0, Math.min(1, tSec / 2)); return k * k * (3 - 2 * k); };

  // 碎片沿弧線飛向目標（二次貝茲，控制點在連線中點上方）；from／to 為同長度的座標陣列（螢幕 y 向下，所以「上方」是 y 較小）。
  BA.lilyShardPos = function (from, to, k) {
    var dist = 0, i; for (i = 0; i < from.length; i++) dist += (to[i] - from[i]) * (to[i] - from[i]); dist = Math.sqrt(dist);
    var out = [], u = 1 - k;
    for (i = 0; i < from.length; i++) {
      var ctl = (from[i] + to[i]) / 2 - (i === 1 ? 0.3 * dist : 0);
      out.push(u * u * from[i] + 2 * u * k * ctl + k * k * to[i]);
    }
    return out;
  };

  // 時間軸（秒，從事件小節開頭起算）：長出 [0,2]、展示 [2,4]、碎裂注入 [4, landT]（landT＝碎片抵達能量條、規則生效的那一刻，≥ 5）。
  BA.lilyPhase = function (t, landT) {
    if (t > landT) return { phase: 'done', k: 1 };
    if (t < 2) return { phase: 'grow', k: Math.max(0, t / 2) };
    if (t < 4) return { phase: 'show', k: (t - 2) / 2 };
    return { phase: 'shatter', k: Math.min(1, (t - 4) / Math.max(0.5, landT - 4)) };
  };

  // W18c-2 賜牌預告分鏡（b＝預告開始起的拍數 0..4）：0–1 拍暗場 0→0.35、人形轉頭；1–2 拍光柱細線（寬 0→0.15）；
  // 2–3 拍光柱變寬到 1、光塵浮現；3–4 拍軌道外框亮起。各值單調不減。數值【推測】。
  function sm01(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  BA.blessBeam = function (b) {
    return {
      veil: 0.35 * sm01(b),
      width: b < 1 ? 0 : b < 2 ? 0.15 * sm01(b - 1) : 0.15 + 0.85 * sm01(b - 2),
      dust: sm01(b - 2),
      rim: sm01(b - 3),
    };
  };

  // W18c-2 百合點雲（src/sereneGl.js 的 GLSL 與此一致）：beat＝百合開始起的拍數。
  // 長出：每點依 delay（0..1，莖先、花瓣由內往外）在 0～4 拍間聚合到位，各自 0.8 拍內完成。
  BA.lilyPointK = function (beat, delay) { return sm01((beat / 4 - delay * 0.8) / 0.2); };
  // 注入：第 8 拍起飛，依種子錯開 ≤ 0.5 拍，各飛 1.5 拍；第 10 拍全部抵達能量條。
  BA.lilyShard = function (beat, seed) { return sm01((beat - 8 - seed * 0.5) / 1.5); };

  // W18c-2 以拍計的時間軸（beat＝自百合開始起的拍數）：長出 [0,4)、展示 [4,8)、注入 [8,10)、之後 done。
  BA.lilyBeatPhase = function (beat) {
    var c = BA.SCENE_CFG || { lilyGrowBeats: 4, lilyShowBeats: 4, lilyPourBeats: 2 };
    var g = c.lilyGrowBeats, s = g + c.lilyShowBeats, e = s + c.lilyPourBeats;
    if (beat >= e) return { phase: 'done', k: 1 };
    if (beat < g) return { phase: 'grow', k: Math.max(0, beat / g) };
    if (beat < s) return { phase: 'show', k: (beat - g) / c.lilyShowBeats };
    return { phase: 'pour', k: (beat - s) / c.lilyPourBeats };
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
      else if (c.phase === 'off') { beam = null; burst = null; lilyKey = ''; ctx.clearRect(0, 0, W, H); }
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
      if (lilyKey && now - lilyAt <= 250) { drawLily(lilyKey); more = true; } else lilyKey = '';
      ctx.globalCompositeOperation = 'source-over';
      if (more) raf = root.requestAnimationFrame(draw);
    }
    // 水晶百合：cue＝{ t（秒，從事件小節開頭）, landT, cx, cy（百合底部中心）, h（百合高度 px）, bx, by（能量條目標點）, model, texCanvas? }。
    // 粒子在第一次呼叫時取樣（固定種子，形狀每次相同）；顏色由 texCanvas 依 uv 查，沒有貼圖就用暖白。
    var lilyPts = null, lilyCol = null, lilyAt = 0, lilyKey = '';
    function lily(c) {
      if (!c || !alive || !c.model) return;
      if (!lilyPts) {
        lilyPts = BA.sampleLilyParticles(c.model, opts.reduced ? 2000 : 5200, 7);
        lilyCol = new Uint8Array(lilyPts.uv.length / 2 * 3);
        var d = null;
        if (c.texCanvas) { var tc = c.texCanvas.getContext('2d'); d = tc.getImageData(0, 0, c.texCanvas.width, c.texCanvas.height); }
        for (var i = 0; i < lilyPts.uv.length / 2; i++) {
          var r = 255, g = 244, b = 214;
          if (d) { var px = Math.min(d.width - 1, Math.floor(lilyPts.uv[i * 2] * d.width)), py = Math.min(d.height - 1, Math.floor(lilyPts.uv[i * 2 + 1] * d.height)), o = (py * d.width + px) * 4; r = d.data[o]; g = d.data[o + 1]; b = d.data[o + 2]; }
          lilyCol[i * 3] = Math.min(255, r * 0.55 + 110); lilyCol[i * 3 + 1] = Math.min(255, g * 0.55 + 122); lilyCol[i * 3 + 2] = Math.min(255, b * 0.55 + 138); // 偏水晶的淡藍白
        }
      }
      lilyAt = (root.performance && root.performance.now()) || 0;
      lilyKey = c; // 最近一次的 cue，draw 每幀照著畫；呼叫端停止更新 250 ms 就消失
      if (!raf) raf = root.requestAnimationFrame(draw);
    }
    function drawLily(c) {
      var ph = BA.lilyPhase(c.t, c.landT), n = lilyPts.uv.length / 2, S = c.h, ang = opts.reduced ? 0.4 : c.t * 0.7, ca = Math.cos(ang), sa = Math.sin(ang);
      var fade = opts.reduced ? (ph.phase === 'grow' ? ph.k : ph.phase === 'show' ? 1 : Math.max(0, 1 - ph.k)) : 1;
      if (ph.phase !== 'done') { // 背後一圈柔光（水晶的光暈）：長出時漸亮，碎裂時漸暗
        var ha = (ph.phase === 'grow' ? BA.lilyGrowK(c.t) : ph.phase === 'shatter' ? 1 - ph.k : 1) * 0.22 * fade, hy = c.cy - S * 0.5, hr = S * 0.62;
        var hg = ctx.createRadialGradient(c.cx, hy, 0, c.cx, hy, hr); hg.addColorStop(0, 'rgba(210,235,255,' + ha.toFixed(3) + ')'); hg.addColorStop(1, 'rgba(210,235,255,0)');
        ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(c.cx, hy, hr, 0, 6.2832); ctx.fill();
      }
      for (var i = 0; i < n; i++) {
        var X = lilyPts.pos[i * 3], Y = lilyPts.pos[i * 3 + 1], Z = lilyPts.pos[i * 3 + 2];
        var rx = X * ca + Z * sa, rz = -X * sa + Z * ca; // 繞 Y 轉
        var fx = c.cx + rx * S, fy = c.cy - Y * S;       // 螢幕座標（正交）
        var h01 = Y, jit = ((i * 2654435761) >>> 0) / 4294967296, x = fx, y = fy, a = 1;
        if (!opts.reduced && ph.phase === 'grow') { // 由下往上堆疊：每顆有自己的起點與延遲（越高越晚）
          var g = BA.lilyGrowK(c.t), local = Math.max(0, Math.min(1, (g * 1.35 - h01 * 0.9) / 0.45));
          var sx = c.cx + (jit - 0.5) * S * 1.4, sy = c.cy + S * 0.15 + jit * S * 0.2;
          var m = 1 - Math.pow(1 - local, 3);
          x = sx + (fx - sx) * m; y = sy + (fy - sy) * m; a = local;
        } else if (!opts.reduced && ph.phase === 'shatter') { // 碎裂：每顆在不同時間起飛，沿弧線飛向能量條
          var st0 = jit * 0.55, kk = Math.max(0, Math.min(1, (ph.k - st0) / (1 - st0)));
          var pp = BA.lilyShardPos([fx, fy], [c.bx, c.by], kk * kk * (3 - 2 * kk)); x = pp[0]; y = pp[1]; a = 1 - Math.pow(kk, 4);
        } else if (!opts.reduced && ph.phase === 'show') a = 0.82 + 0.18 * Math.sin(c.t * 5 + i);
        a *= fade;
        if (a <= 0.01) continue;
        var sz = 1.2 + (rz * 0.5 + 0.5) * 1.6;
        ctx.fillStyle = 'rgba(' + lilyCol[i * 3] + ',' + lilyCol[i * 3 + 1] + ',' + lilyCol[i * 3 + 2] + ',' + (a * 0.9).toFixed(3) + ')';
        ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
      }
    }
    function destroy() { alive = false; if (raf) root.cancelAnimationFrame(raf); ctx.clearRect(0, 0, W, H); }
    resize();
    return { cue: cue, lily: lily, resize: resize, destroy: destroy, _alive: function () { return !!(beam || burst); } };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
