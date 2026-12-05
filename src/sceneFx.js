// Beat Attack — 場景效果的畫面（W18a）：霓虹・跑車穿越的動畫。純視覺，不碰規則；規則在 src/engine/match.js 的 sceneSweep。
// 只在瀏覽器用（需要 canvas）。一切動畫以「相對撞擊時刻的秒數 tau」計算：預告（整個小節）期間車輛出場、跑來跑去、甩尾，
// 在小節開頭（tau = 0）衝進目標軌，之後的撞飛、火花、車尾甩出畫面都以真實秒數播放，不受曲速影響。
// 音訊暫停時 tau 不前進，動畫也跟著凍結。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  var TAU_END = 3.45;      // 撞擊後多久演出結束（秒）：車在遠處甩尾後駛離，結束前淡出（製作人回饋 2026-10-30）
  var LABEL_LIFE = 1.2;   // 「撞飛！」文字停留（秒）
  var SPAWN_D = 1800;     // 預告出生點：最遠作用中軌道後方多遠（px，在霧裡）；預告短於 1.8 秒時按比例縮短（每秒 1000 px，最少 1000），免得車速太誇張
  var FADE_IN = 0.4, FADE_OUT = 0.3;   // 車身淡入（預告開頭）、淡出（演出結尾）秒數；車燈不跟著淡入
  var SLOW_END = 1.3;     // 撞後慢速段結束：0.30～SLOW_END 車在牌堆旁／後方，速度只減不增（製作人：撞擊之後慢下來）；之後車已在牌堆後方，才加速去甩尾點
  var DONUT0 = 2.35, DONUT1 = 3.05, DONUT_TURNS = 1.25;   // 挑釁甩尾：時間與圈數
  var NOVA_T0 = 0.5;      // NOVA 側（pve）撞飛的時間補觸發：車往遠處去，畫面 x 不一定經過 NOVA 牌堆

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

  // ---- 路徑（地板座標 x, z；點：[tau, x, z]，tau 必須嚴格遞增）----
  // 預告：從最遠軌後方 SPAWN_D 的霧裡出生，一路朝鏡頭開近，途中兩次甩尾轉彎（沿用兩個 carDrift 時間點），
  //       tau = −0.45 到衝撞起點（第一條目標軌左側 0.8 車長、z1 + 90），之後撞擊段（0、0.30）不變。
  // 撞後：慢速段 0.30～SLOW_END 車速只減不增（由衝撞速度降到 ≤ 50%），在被撞的牌堆旁右彎、轉向牌桌後方慢慢退（SLOW_END 時已在所有牌堆後方）；
  //       之後加速開到甩尾點（P.pickDonut 依畫面選「補牌後也看得到」的位置，4 軌版面是牌頂上方的遠處），
  //       DONUT0～DONUT1 繞小圓原地甩尾 DONUT_TURNS 圈，出圈後往更遠處駛離（結尾淡出）。
  // Hermite，切線用前後點差分，轉彎處自然帶出甩尾。
  // P：{ tauStart, x1, z1, x2, z2, zr, len, ext, zf（最遠作用中軌道 z，可省略）, piles（作用中軌道 [{x, z}]，可省略）,
  //      pickDonut(from, R) → { x, z }（甩尾圓心，可省略：預設在慢速段終點正後方、最遠軌後 1650） }
  var DRIFT2_MAX = -0.5;
  function drift2At(T) { return Math.min(T + 0.58 * -T, DRIFT2_MAX); }
  function waypoints(P) {
    var T = P.tauStart, Lr = -T, L = P.len;
    var zf = Math.min(P.zf != null ? P.zf : Infinity, P.z1, P.z2), xm = (P.x1 + P.x2) / 2;
    // 預告：深度依時間比例前進（一路開近、速度大致均勻），左右兩次甩尾
    var a4 = [-0.45, P.x1 - 0.8 * L, P.z1 + 90];
    var zs = zf - clamp(1000 * Lr, 1000, SPAWN_D);
    var zAt = function (t) { return zs + (a4[2] - zs) * (t - T) / (-0.45 - T); };
    var c1 = T + 0.40 * Lr, c2 = drift2At(T);
    // 預告很短時兩次轉向點擠在一起：橫移幅度往對準點的 x 收，避免一瞬間橫移太遠
    var k = clamp((-0.45 - c2) / 0.4, 0, 1), k1 = clamp((c2 - c1) / 0.35, 0, 1);
    var wp = [
      [T, xm, zs],
      [T + 0.20 * Lr, xm - 0.15 * L, zAt(T + 0.20 * Lr)],
      [c1, a4[1] + k1 * (xm + 0.2 * L - a4[1]), zAt(c1)],         // 第一次甩尾：往右
      [c2, a4[1] + k * (P.x1 - 0.6 * L - a4[1]), zAt(c2)],         // 第二次甩尾：往左
      a4,
      [0, P.x1, P.z1 + 90],
      [0.30, P.x2, P.z2 + 90],
    ];
    // 撞後（製作人：「撞擊之後車速應該慢下來」）：車速只減不增——
    //   0.30～0.50 維持衝撞速度 v0，0.50～0.90 線性降到 0.5·v0，之後以 vc（≤ 0.5·v0）慢慢開到遠處。
    //   路線：撞完第二軌後在被撞的牌堆旁甩尾右彎（x 往右最多 0.08 車長，不越過與下一個牌堆的中線），
    //   車頭轉向 −z 直直開到最遠軌後方，在 DONUT0 抵達甩尾圓的右側點。
    var nr = Infinity;
    (P.piles || []).forEach(function (p) { if (p.x > P.x2 + 1 && p.x < nr) nr = p.x; });
    var gx = Math.min(P.x2 + 0.08 * L, nr < Infinity ? (P.x2 + nr) / 2 : Infinity);
    var Z0 = P.z2 + 90, R = 0.08 * L, zE = zf - 605 - R;            // 甩尾圓半徑；整圈 z ≤ 最遠軌 − 600
    var B = [[P.x2, Z0], [gx, Z0], [gx, Z0 - 0.12 * L], [gx, Z0 - 0.25 * L]];
    var pts = [], NB = 24, j;
    for (j = 0; j <= NB; j++) {
      var u = j / NB, v = 1 - u, b0 = v * v * v, b1 = 3 * v * v * u, b2 = 3 * v * u * u, b3 = u * u * u;
      pts.push([b0 * B[0][0] + b1 * B[1][0] + b2 * B[2][0] + b3 * B[3][0], b0 * B[0][1] + b1 * B[1][1] + b2 * B[2][1] + b3 * B[3][1]]);
    }
    pts.push([gx, Math.min(zE, zf - 2000)]);                       // 慢速段沿這條線往後退（夠長，取到 SLOW_END 為止）
    var cum = [0];
    for (j = 1; j < pts.length; j++) cum.push(cum[j - 1] + Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]));
    var pathAt = function (d) {
      d = clamp(d, 0, cum[cum.length - 1]);
      var q = 1; while (q < cum.length - 1 && cum[q] < d) q++;
      var f = (d - cum[q - 1]) / ((cum[q] - cum[q - 1]) || 1);
      return [pts[q - 1][0] + f * (pts[q][0] - pts[q - 1][0]), pts[q - 1][1] + f * (pts[q][1] - pts[q - 1][1])];
    };
    var v0 = 0.85 * Math.abs(P.x2 - P.x1) / 0.30, v1 = 0.5 * v0;   // v0：略低於第一→第二軌的平均速度（Hermite 在 0.30 前後會略為超出）
    var s09 = 0.2 * v0 + 0.4 * (v0 + v1) / 2;
    var sAt = function (t) {                                         // 慢速段（0.30～SLOW_END）：只減不增
      if (t <= 0.5) return (t - 0.3) * v0;
      if (t <= 0.9) { var w = t - 0.5; return 0.2 * v0 + w * v0 - w * w * (v0 - v1) / 0.8; }
      return s09 + (t - 0.9) * v1;
    };
    var tt;
    for (tt = 0.325; tt <= SLOW_END + 1e-6; tt = Math.round((tt + 0.025) * 1000) / 1000) { var pp = pathAt(sAt(tt)); wp.push([tt, pp[0], pp[1]]); }
    // 加速段（SLOW_END～DONUT0）：車已在牌堆後方，加速開到甩尾點（側邊或牌頂上方，補牌後仍看得到；由 P.pickDonut 依畫面選）
    var P1 = pathAt(sAt(SLOW_END));
    var dn = (P.pickDonut && P.pickDonut(P1, R)) || { x: P1[0], z: zf - 1650 };
    var zd = Math.min(dn.z, zf - 605 - R), xd = dn.x, E = [xd + R, zd];   // 從甩尾圓的右側點進圈（車頭朝 −z）
    var k = Math.max(Math.abs(E[1] - P1[1]) / 3, 0.3 * Math.abs(E[0] - P1[0]));
    var C = [P1, [P1[0], P1[1] - k], [E[0], E[1] + k], E], lp = [], lc = [0];
    for (j = 0; j <= 32; j++) {
      var u2 = j / 32, w2 = 1 - u2, c0 = w2 * w2 * w2, c1 = 3 * w2 * w2 * u2, c2 = 3 * w2 * u2 * u2, c3 = u2 * u2 * u2;
      lp.push([c0 * C[0][0] + c1 * C[1][0] + c2 * C[2][0] + c3 * C[3][0], c0 * C[0][1] + c1 * C[1][1] + c2 * C[2][1] + c3 * C[3][1]]);
      if (j) lc.push(lc[j - 1] + Math.hypot(lp[j][0] - lp[j - 1][0], lp[j][1] - lp[j - 1][1]));
    }
    var LD = lc[lc.length - 1], TL = DONUT0 - SLOW_END, vLoop = 2 * Math.PI * R * DONUT_TURNS / (DONUT1 - DONUT0);
    var legAt = function (d) {
      d = clamp(d, 0, LD);
      var q = 1; while (q < lc.length - 1 && lc[q] < d) q++;
      var f = (d - lc[q - 1]) / ((lc[q] - lc[q - 1]) || 1);
      return [lp[q - 1][0] + f * (lp[q][0] - lp[q - 1][0]), lp[q - 1][1] + f * (lp[q][1] - lp[q - 1][1])];
    };
    for (tt = Math.round((SLOW_END + 0.025) * 1000) / 1000; tt < DONUT0 - 1e-6; tt = Math.round((tt + 0.025) * 1000) / 1000) {
      var uu = (tt - SLOW_END) / TL, a2 = uu * uu, a3 = a2 * uu;     // 距離用 Hermite：起點速度 v1、終點速度 vLoop
      var dd = (a3 - 2 * a2 + uu) * v1 * TL + (-2 * a3 + 3 * a2) * LD + (a3 - a2) * vLoop * TL;
      var q2 = legAt(dd); wp.push([tt, q2[0], q2[1]]);
    }
    // 甩尾：從圓的右側點（車頭朝 −z）進圈，順時針（φ 遞減）繞 DONUT_TURNS 圈；每 1/8 圈一點
    var n = Math.round(DONUT_TURNS * 8);
    for (var i = 0; i <= n; i++) {
      var ph = -i * 2 * Math.PI / 8;
      wp.push([DONUT0 + i * (DONUT1 - DONUT0) / n, xd + R * Math.cos(ph), zd + R * Math.sin(ph)]);
    }
    // 駛離：出圈時（圓的後方點）車頭朝 −x，接著轉往更遠處加速，結尾淡出
    wp.push(
      [DONUT1 + 0.2, xd - 0.3 * L, zd - R - 60],
      [TAU_END, xd - 0.6 * L, zd - R - 450],
      [TAU_END + 0.4, xd - 0.8 * L, zd - R - 1100]
    );
    return wp;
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

  // ---- 這一幀的車（地板座標）：位置、行進方向 th、車頭方向 ang（行進方向再加甩尾偏角 slip）、車長、車燈、車身不透明度 alpha、煙量倍率 smoke ----
  // 預告開頭在霧裡：只看得到車燈，車身 FADE_IN 秒淡入；演出結尾車身與車燈一起淡出。
  function carAt(wp, tau, len) {
    var e = 0.04, p = posAt(wp, tau), a = posAt(wp, tau - e), b = posAt(wp, tau + e);
    var th = Math.atan2(b[1] - a[1], b[0] - a[0]);
    var a2 = posAt(wp, tau - 2 * e), b2 = posAt(wp, tau + 2 * e);
    var th0 = Math.atan2(a[1] - a2[1], a[0] - a2[0]), th1 = Math.atan2(b2[1] - b[1], b2[0] - b[0]);
    var dth = th1 - th0; while (dth > Math.PI) dth -= 2 * Math.PI; while (dth < -Math.PI) dth += 2 * Math.PI;
    var slip = clamp((dth / (2 * e)) * 0.30, -0.95, 0.95);
    var out = clamp((TAU_END - tau) / FADE_OUT, 0, 1);
    var alpha = clamp((tau - wp[0][0]) / FADE_IN, 0, 1) * out;
    var smoke = tau >= DONUT0 - 0.05 && tau <= DONUT1 + 0.15 ? 2.2 : 1;
    return { x: p[0], z: p[1], th: th, ang: th + slip, slip: slip, len: len, lights: out, alpha: alpha, smoke: smoke, burn: 0 };
  }
  // 跑車的聲音提示：與 createSceneFx 的 plan()＋start() 推進的 cue 相同（順序也相同）
  function carCues(T) {
    return [{ at: T + 0.05, kind: 'carRev' }, { at: 0, kind: null },
      { at: T + 0.40 * -T, kind: 'carDrift' }, { at: drift2At(T), kind: 'carDrift' }, { at: -0.5, kind: 'carRev' }, { at: DONUT0, kind: 'carDrift' }];
  }
  BA.sceneCarPath = waypoints; // 給測試：檢查點的時間順序
  BA.sceneCarAt = carAt;        // 給測試：某一刻的車（純函式）
  BA.sceneTauEnd = TAU_END;
  BA.sceneDonut = [DONUT0, DONUT1];
  BA.sceneSlowEnd = SLOW_END;

  // ---- 悍馬（W18a 燻煙）：重、慢、帶威脅感；不撞牌，靠燒胎煙擋住牌面 ----
  // 共用：xm = 兩軌中點、dir = xm ≤ 0 ? +1 : −1（往畫面中央那一側）、zF = 兩軌較近（較大）的 z、zf = 最遠作用中軌道 z。
  // 路線 A（橫向煙牆）：預告從 −dir 側遠處慢慢開進來，tau −0.6 到 (xm − dir·(|x2 − x1|/2 + 1.2L), zF + 130)，
  //   −0.6～0.6 等速貼著牌堆前方橫向開過（tau 0 在 xm），−0.4～0.6 一路燒胎；之後減速、彎向遠處駛離。
  // 路線 B（定點燒胎）：預告從中線遠處低速開來，繞到最外側牌堆外面再轉進牌堆前方，最後 0.4 秒甩尾 90°，
  //   tau −0.45 停在 (xm + dir·0.25·|x2 − x1|, zF + 0.6L)、車頭朝 +z（車尾朝牌堆）；0～1.2 原地燒胎；1.2～2.5 J 型迴轉往 dir 側開出畫面。
  // 預告很短時出生點沿路線往前挪（巡航速度有上限），最高速 ≤ 1600 px/s【推測，跑車是 3200】。
  // 路徑點：[tau, x, z, ang]，ang 是車頭方向（已展開、可線性內插）；停住時速度為 0，車頭不能靠差分推算。
  var HUM_END = 2.8, HUM_DT = 0.025;
  var HUM_VA = 700, HUM_VB = 900;   // 預告巡航速度上限（A、B；px/s）【推測】
  var HUM_TR = 0.6;                 // A：預告最後加速到開過速度的時間（秒）
  var HUM_DRIFT = 0.4;              // B：甩尾 90° 的時間（秒）；預告太短時按比例縮短
  var HUM_ACC_H = 0.06;             // 【推測】姿態用加速度的差分半寬（秒）：太小會抓到路徑點的折角抖動，太大會把急煞抹平
  var HUM_LAGA = 0.05;              // 【推測】進場（路線 B）車頭方向追上切線的時間常數（秒）：轉彎時車頭慢半拍，約 10° 以內
  var HUM_LAG = 0.22;               // 【推測】起步後車頭方向追上行進方向的時間常數（秒）：車頭慢半拍轉過去，不像釘在軌道上
  var HUM_BURN = { A: [-0.4, 0.6, 0.15, 0.15], B: [0, 1.2, 0.15, 0.3] };   // [開始, 結束, 前漸入, 後漸出]（秒）

  function polyline(pts) { // 弧長參數；超過終點沿最後一段直線延伸
    var cum = [0], n = pts.length, j;
    for (j = 1; j < n; j++) cum.push(cum[j - 1] + Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]));
    var len = cum[n - 1];
    return { len: len, at: function (d) {
      if (d >= len) {
        var a = pts[n - 2], b = pts[n - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, e = d - len;
        return [b[0] + (b[0] - a[0]) / l * e, b[1] + (b[1] - a[1]) / l * e];
      }
      if (d <= 0) return [pts[0][0], pts[0][1]];
      var lo = 0, hi = n - 1;
      while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (cum[mid] <= d) lo = mid; else hi = mid; }
      var f = (d - cum[lo]) / ((cum[hi] - cum[lo]) || 1);
      return [pts[lo][0] + f * (pts[hi][0] - pts[lo][0]), pts[lo][1] + f * (pts[hi][1] - pts[lo][1])];
    } };
  }
  function bez(out, B, n) {
    for (var j = 1; j <= n; j++) {
      var u = j / n, v = 1 - u, b0 = v * v * v, b1 = 3 * v * v * u, b2 = 3 * v * u * u, b3 = u * u * u;
      out.push([b0 * B[0][0] + b1 * B[1][0] + b2 * B[2][0] + b3 * B[3][0], b0 * B[0][1] + b1 * B[1][1] + b2 * B[2][1] + b3 * B[3][1]]);
    }
  }
  function arc(out, cx, cz, r, a0, a1, n) { for (var j = 1; j <= n; j++) { var a = a0 + (a1 - a0) * j / n; out.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); } }
  function wrapPi(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }
  function heading(line, d) { var a = line.at(d - 4), b = line.at(d + 4); return Math.atan2(b[1] - a[1], b[0] - a[0]); }
  function pushWp(wp, t, x, z, ang) { var prev = wp.length ? wp[wp.length - 1][3] : ang; wp.push([t, x, z, prev + wrapPi(ang - prev)]); }
  // t0（含）到 t1（不含）每 HUM_DT 秒取一點：s(t) = 沿路線的距離；ang(t, d) 可省略（= 路線切線方向）
  function drive(wp, line, t0, t1, s, ang) {
    for (var k = 0; ; k++) {
      var t = k ? t0 + k * HUM_DT : t0;
      if (t >= t1 - 1e-6) return;
      var d = s(t), p = line.at(d);
      pushWp(wp, t, p[0], p[1], ang ? ang(t, d) : heading(line, d));
    }
  }
  var HUM_HL = 0.5, HUM_HW = 0.345;   // 悍馬車身半長、半寬（車長 = 1；模型 size [1, 0.511, 0.690]）
  // 車身矩形（地板上，外擴 m px）是否碰到任何牌堆（z = p.z、x ∈ p.x ± 66 的線段）
  function pileHits(x, z, ang, L, piles, m) {
    var ca = Math.cos(ang), sa = Math.sin(ang), n = 0;
    for (var i = 0; i < piles.length; i++) {
      for (var k = 0; k <= 12; k++) {
        var px = piles[i].x - 66 + 132 * k / 12 - x, pz = piles[i].z - z;
        var lx = px * ca + pz * sa, lz = -px * sa + pz * ca;
        if (Math.abs(lx) <= HUM_HL * L + m && Math.abs(lz) <= HUM_HW * L + m) n++;
      }
    }
    return n;
  }
  function hitsPiles(x, z, ang, L, piles, m) { return pileHits(x, z, ang, L, piles, m) > 0; }
  // 預設的畫面狀態：1280×800、SPREAD 版面的鏡頭（tilt 9、zoom 0）。P.floor（Task 6 傳 sceneFloorState()）可覆蓋
  var HUM_FLOOR = { vw: 1280, vh: 800, persp: 1100, ox: 640, oy: 288, sx: 640, sy: 432, scale: 1, zoom: 0, tilt: 9, yaw: 0 };
  var HUM_ONSCREEN = 0.7;   // RH7：路線 B 停車時車身投影至少這個比例要在畫面內
  // 車身矩形（地板 y = 210）投影後，落在畫面內的面積比例（Sutherland–Hodgman 把四邊形裁到畫面矩形）。沒有 BA.sceneFloor 時回 1（不夾）
  function onScreenFrac(st, x, z, ang, L) {
    if (!BA.sceneFloor) return 1;
    var ca = Math.cos(ang), sa = Math.sin(ang), poly = [], i;
    for (i = 0; i < 4; i++) {
      var lx = (i === 0 || i === 3 ? -1 : 1) * HUM_HL * L, lz = (i < 2 ? -1 : 1) * HUM_HW * L;
      var p = BA.sceneFloor.project(st, x + lx * ca - lz * sa, BA.sceneFloor.FLOOR_Y, z + lx * sa + lz * ca);
      if (!(p.w > 0)) return 0;
      poly.push([p.x, p.y]);
    }
    var area = function (q) { var s = 0; for (var j = 0; j < q.length; j++) { var a = q[j], b = q[(j + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };
    var full = area(poly), edges = [[0, 1, 0], [0, -1, st.vw], [1, 1, 0], [1, -1, st.vh]];
    if (full < 1e-6) return 0;
    edges.forEach(function (e) {
      var out = [], ax = e[0], sg = e[1], lim = e[2];
      for (var j = 0; j < poly.length; j++) {
        var a = poly[j], b = poly[(j + 1) % poly.length], da = sg * (a[ax] - lim), db = sg * (b[ax] - lim);
        if (da >= 0) out.push(a);
        if ((da >= 0) !== (db >= 0)) { var t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      }
      poly = out;
    });
    return poly.length < 3 ? 0 : area(poly) / full;
  }
  // 路線 B 停在哪一側（±1）：兩軌外緣到該側最近的非目標牌堆距離比較遠的那一側；一樣遠（或沒有牌堆資料）用 fallback
  function hummerSideB(P, xm, hw, fallback) {
    var gap = { '1': Infinity, '-1': Infinity };
    (P.piles || []).forEach(function (p) {
      if (Math.abs(p.x - P.x1) < 1 || Math.abs(p.x - P.x2) < 1) return;
      var s = p.x > xm ? 1 : -1, d = Math.abs(p.x - xm) - hw;
      if (d < gap[s]) gap[s] = d;
    });
    return gap['1'] === gap['-1'] ? fallback : (gap['1'] > gap['-1'] ? 1 : -1);
  }
  function hummerDrift(T) { return Math.min(HUM_DRIFT, 0.66 * (-0.45 - T)); }

  function hummerPath(P, route) {
    var T = P.tauStart, L = P.len, wp = [];
    var zf = Math.min(P.zf != null ? P.zf : Infinity, P.z1, P.z2), xm = (P.x1 + P.x2) / 2;
    var dir = xm <= 0 ? 1 : -1, zF = Math.max(P.z1, P.z2), w = Math.abs(P.x2 - P.x1), hw = w / 2;
    var pts, line;
    if (route !== 'B') {
      var zA = zF + 0.5 * L, dx = hw + 1.2 * L, xa0 = xm - dir * dx, xa1 = xm + dir * dx, ve = 2 * dx / 1.2;
      // 預告：從 −dir 側遠處（zf − 1200）往鏡頭開近，轉成橫向對準開過線；巡航 vc，最後 HUM_TR 秒加速到 ve
      var zs = zf - 1200, sx = xa0 - dir * 350;
      pts = [[sx, zs]];
      bez(pts, [[sx, zs], [sx, zA - 0.45 * (zA - zs)], [xa0 - dir * 420, zA], [xa0, zA]], 40);
      line = polyline(pts);
      var ta = -0.6 - T, tr = Math.min(HUM_TR, ta);
      var vc = clamp((line.len - ve * tr / 2) / (ta - tr / 2), 0, HUM_VA);
      var s0 = line.len - (vc * (ta - tr / 2) + ve * tr / 2), tc = -0.6 - tr;
      drive(wp, line, T, -0.6, function (t) {
        if (t <= tc) return s0 + vc * (t - T);
        var u = t - tc; return s0 + vc * (tc - T) + vc * u + (ve - vc) * u * u / (2 * tr);
      });
      // 開過（−0.6～0.6 等速 ve）→ 減速到 450，沿同一條線往 dir 側慢慢駛離（一直留在牌堆前方，不撞牌）
      line = polyline([[xa0, zA], [xa1, zA]]);
      var v2 = 450, td2 = 1.0, d6 = 2 * dx;
      drive(wp, line, -0.6, HUM_END + 0.4 + 1e-3, function (t) {
        if (t <= 0.6) return ve * (t + 0.6);
        var u = Math.min(t - 0.6, td2), rest = Math.max(0, t - 0.6 - td2);
        return d6 + ve * u - (ve - v2) * u * u / (2 * td2) + v2 * rest;
      });
    } else {
      // 停在兩軌旁邊：選「最近的非目標牌堆比較遠」的那一側（邊上的兩軌 = 外側），牌堆外緣再 0.6L、zF + 0.35L，
      // 車尾對準兩軌中心（車頭朝外）。車身若還壓到任何牌堆，就把停車點往鏡頭方向推，直到全部讓開。
      dir = hummerSideB(P, xm, hw, dir);
      var zm = (P.z1 + P.z2) / 2, piles = P.piles || [];
      // RH7：停車點要同時滿足 ① 投影後車身 ≥ 70 % 在畫面內 ② 車身不壓任何牌堆；優先順序依裁決：
      //   外側偏移從 0.25L 起（≥ 0.25L），不夠在畫面內就把 x 一格（10 px）一格往場中夾；每個 x 再從 zF + 0.35L 附近往前後找
      //   （實測 1280×800：zF + 0.35L 的車身下緣本身就超出畫面底邊，光夾 x 到不了 70 %，所以 z 也要能往牌堆方向收，最少 zF + 0.1L）。
      //   第一個「在畫面內 ≥ 70 % 且讓開所有牌堆」的位置勝出。
      //   退路（wp.stopFallback = true）：整個範圍都找不到讓開的位置時，寧可留在畫面內，取 ≥ 70 % 的候選裡壓到牌堆最少的（同樣少取先找到的）。
      //   連 ≥ 70 % 的候選都沒有時（畫面太小等極端情況）取畫面內比例最大的。
      var st = P.floor || HUM_FLOOR, zm = (P.z1 + P.z2) / 2, piles = P.piles || [];
      var others = piles.filter(function (p) { return Math.abs(p.x - P.x1) >= 1 && Math.abs(p.x - P.x2) >= 1; });
      var xB, zS, R = 0.5 * L, thB, zMin = zF + 0.1 * L, z0 = zF + 0.35 * L;
      var angB = function (x, z) { return Math.atan2(z - zm, x - xm); };
      var zList = [];
      for (var kz = 0; kz <= 100; kz++) { var zo1 = z0 + 10 * kz, zo2 = z0 - 10 * kz; zList.push(zo1); if (kz && zo2 >= zMin) zList.push(zo2); }
      var best = null, bestFrac = null, fallback = true;
      for (var kx = 0; kx < 100 && fallback; kx++) {
        var xc = xm + dir * (hw + 66 + 0.25 * L) - dir * 10 * kx;
        if (dir * (xc - xm) <= 0) break;
        for (var iz = 0; iz < zList.length; iz++) {
          var zc = zList[iz], ac = angB(xc, zc), fr = onScreenFrac(st, xc, zc, ac, L);
          if (!bestFrac || fr > bestFrac.f) bestFrac = { x: xc, z: zc, f: fr };
          if (fr < HUM_ONSCREEN) continue;
          // 退路排序：先看非目標牌堆被壓幾個點（目標牌堆本來就是要燒胎的地方，壓到比較不礙事），再看總數
          var nh = pileHits(xc, zc, ac, L, piles, 8), nt = pileHits(xc, zc, ac, L, others, 8);
          if (nh) nh += 1000 * nt;
          if (!best || nh < best.n) best = { x: xc, z: zc, n: nh };
          if (nh === 0) { fallback = false; break; }
        }
        if (!fallback) break;
      }
      if (!best) best = bestFrac;
      xB = best.x; zS = best.z; thB = angB(xB, zS);
      // 側邊通道：在所有牌堆外側（車寬 0.69L）繞進牌堆前方；轉進前方後還要留一段直線給甩尾滑行
      var outer = Math.max(hw + 1.2 * L, dir * (xB - xm) + R + 0.5 * L);
      (P.piles || []).forEach(function (p) { outer = Math.max(outer, dir * (p.x - xm) + 66 + 0.42 * L); });
      var xs = xm + dir * outer, zs2 = zf - 1400, zb = zf - 0.6 * L - 100;
      pts = [[xm, zs2]];
      bez(pts, [[xm, zs2], [xm, zs2 + 0.5 * (zb - zs2)], [xs, zs2 + 0.4 * (zb - zs2)], [xs, zb]], 40);
      // 轉進牌堆前方時先走在 zS + zo，甩尾時才滑到 zS（車身轉到斜角時車角伸得最遠，不能碰到牌堆）
      var zo = 0.1 * L;
      pts.push([xs, zS + zo - R]);
      arc(pts, xs - dir * R, zS + zo - R, R, dir > 0 ? 0 : Math.PI, Math.PI / 2, 16);
      pts.push([xB, zS + zo]);
      line = polyline(pts);
      var tb = -0.45 - T, td = hummerDrift(T);
      var vb = Math.min(HUM_VB, line.len / (tb - 2 * td / 3)), Dsl = vb * td / 3;
      var sb0 = line.len - (vb * (tb - td) + Dsl), tcb = -0.45 - td;
      var sB = function (t) {
        if (t <= tcb) return sb0 + vb * (t - T);
        var u = (t - tcb) / td; return sb0 + vb * (tcb - T) + Dsl * (1 - Math.pow(1 - u, 3));
      };
      var thTan = dir > 0 ? Math.PI : 0;   // 甩尾前：沿最後一段直線往 −dir 開（切線方向）
      // 進場車頭方向：一階延遲追路線切線（轉彎時車尾外甩、車頭慢半拍，不像釘在軌道上）；最後一段直線上衰減到幾乎對齊，
      // 甩尾從「當下實際的車頭方向」th0 開始轉到 thB（走較短的方向）
      var klA = 1 - Math.exp(-HUM_DT / HUM_LAGA), hla = heading(line, sB(T)), th0 = thTan;
      var headA = [];
      for (var k3 = 0; ; k3++) {
        var t3 = k3 ? T + k3 * HUM_DT : T;
        if (t3 > tcb + 1e-9) break;
        if (k3) hla += wrapPi(heading(line, sB(t3)) - hla) * klA;
        headA.push(hla); th0 = hla;
      }
      var thE = th0 + wrapPi(thB - th0);
      var line0 = line;
      for (var k2 = 0; ; k2++) {
        var t2 = k2 ? T + k2 * HUM_DT : T;
        if (t2 >= -0.45 - 1e-6) break;
        var d2 = sB(t2), p2 = line0.at(d2), a2 = headA[k2] != null ? headA[k2] : heading(line0, d2), zk = 0;
        if (t2 > tcb) {
          var u2 = clamp((t2 - tcb) / td, 0, 1), ks = u2 * u2 * (3 - 2 * u2);
          a2 = th0 + (thE - th0) * ks;
          zk = u2 * u2 * u2 * (10 - 15 * u2 + 6 * u2 * u2);   // smootherstep：停住前速度趨近 0
        }
        pushWp(wp, t2, p2[0], p2[1] - zo * zk, a2);
      }
      // 停住、燒胎（−0.45～1.2）
      drive(wp, polyline([[xB, zS], [xB, zS + 1]]), -0.45, 1.2, function () { return 0; }, function () { return thE; });
      // 起步駛離：車頭本來就朝外，加速往 dir 側開出畫面（車頭方向漸漸轉回正 dir）
      pts = [[xB, zS]];
      bez(pts, [[xB, zS], [xB + Math.cos(thB) * 0.8 * L, zS + Math.sin(thB) * 0.8 * L], [xB + dir * 1.4 * L, zS + Math.sin(thB) * 0.9 * L], [xB + dir * 2.2 * L, zS + Math.sin(thB) * 0.9 * L]], 24);
      pts.push([xB + dir * (2.2 * L + 3000), zS + Math.sin(thB) * 0.9 * L]);
      line = polyline(pts);
      var vj = 1500, acc = 0.5;   // 【推測】暴衝起步：0.5 秒內加到 1500 px/s（≈ 3000 px/s²），不再 0.8 秒慢慢加速
      var hl = thE, kl = 1 - Math.exp(-HUM_DT / HUM_LAG), first = true;   // 車頭方向：從停住的 thE 出發，一階延遲追路線切線
      drive(wp, line, 1.2, HUM_END + 0.4 + 1e-3, function (t) {
        var u = Math.min(t - 1.2, acc); return vj * u * u / (2 * acc) + vj * Math.max(0, t - 1.2 - acc);
      }, function (t, d) {
        if (first) first = false; else hl += wrapPi(heading(line, d) - hl) * kl;
        return hl;
      });
    }
    wp.route = route === 'B' ? 'B' : 'A';
    if (route === 'B' && fallback) wp.stopFallback = true;
    return wp;
  }
  function angAt(wp, tau) {
    var n = wp.length;
    if (tau <= wp[0][0]) return wp[0][3];
    if (tau >= wp[n - 1][0]) return wp[n - 1][3];
    var lo = 0, hi = n - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (wp[mid][0] <= tau) lo = mid; else hi = mid; }
    return wp[lo][3] + (wp[hi][3] - wp[lo][3]) * (tau - wp[lo][0]) / (wp[hi][0] - wp[lo][0]);
  }
  function burnAt(route, tau) {
    var b = HUM_BURN[route] || HUM_BURN.A;
    if (tau >= b[0] - 1e-6 && tau <= b[1] + 1e-6) return 1;
    if (tau < b[0]) return clamp(1 - (b[0] - tau) / b[2], 0, 1);
    return clamp(1 - (tau - b[1]) / b[3], 0, 1);
  }
  // 這一幀的悍馬：欄位同 carAt，多了 burn（0～1，燒胎煙量）。速度很低（停住）時 slip = 0、行進方向 = 車頭方向。
  // 姿態用的輸入（Task 8，給 BA.hummerPose）：al = 縱向加速度（車長／秒²，往車頭為正）、at = 橫向加速度（車長／秒²，往模型 +Z = (−sin ang, cos ang) 為正）、
  // hold = 停住燒胎那段（1 / 0）、ph = 燒胎開始後經過的秒數（抖動相位；只看 tau，同 tau 同結果）。加速度由路徑點的位置差分而來（Hermite 內插兩次差分，不用時鐘、不用亂數）。
  function hummerAt(wp, tau, len) {
    var e = 0.02, p = posAt(wp, tau), a = posAt(wp, tau - e), b = posAt(wp, tau + e);
    var v = Math.hypot(b[0] - a[0], b[1] - a[1]) / (2 * e), ang = angAt(wp, tau);
    var moving = v > 30, th = moving ? Math.atan2(b[1] - a[1], b[0] - a[0]) : ang;
    var slip = moving ? clamp(wrapPi(ang - th), -0.95, 0.95) : 0;
    var out = clamp((HUM_END - tau) / FADE_OUT, 0, 1);
    var alpha = clamp((tau - wp[0][0]) / FADE_IN, 0, 1) * out;
    var h = HUM_ACC_H, v0 = velAt(wp, tau - h), v1 = velAt(wp, tau + h), ax = (v1[0] - v0[0]) / (2 * h), az = (v1[1] - v0[1]) / (2 * h);
    var ca = Math.cos(ang), sa = Math.sin(ang), Lk = len > 0 ? len : 1;
    var bw = HUM_BURN[wp.route] || HUM_BURN.A, hold = wp.route === 'B' ? (tau >= -0.45 - 1e-6 && tau <= bw[1] + 1e-6 ? 1 : 0) : (tau >= bw[0] - 1e-6 && tau <= bw[1] + 1e-6 ? 1 : 0);
    return { x: p[0], z: p[1], th: ang - slip, ang: ang, slip: slip, len: len, lights: out, alpha: alpha, smoke: 1, burn: burnAt(wp.route, tau),
      al: (ax * ca + az * sa) / Lk, at: (-ax * sa + az * ca) / Lk, hold: hold, ph: Math.max(0, tau - bw[0]) };
  }
  function velAt(wp, tau) { var e = 0.04, a = posAt(wp, tau - e), b = posAt(wp, tau + e); return [(b[0] - a[0]) / (2 * e), (b[1] - a[1]) / (2 * e)]; }
  // 震撼瞬間（Task 9，路線 B）：−0.45 急停（hummerSlam）、燒胎窗結束暴衝起步（hummerLaunch）；jolt = 畫面輕震＋目標牌堆晃（o.jolt，不出聲）。
  // hummerV8：急停起到起步的 V8 低吼（until = 起步 tau、burn0 = 燒胎開始 tau，催油包絡 BA.hummerRevEnv(tau − burn0) 由呼叫端排在音訊時間上）。
  // 路線 A 不停車也沒有起步，不加。
  function hummerCues(T, route) {
    var bw = HUM_BURN.B;
    var c = route === 'B'
      ? [{ at: T + 0.05, kind: 'carRev' }, { at: -0.45 - hummerDrift(T), kind: 'carDrift' }, { at: 0, kind: 'carRev' }, { at: 0.05, kind: 'carDrift' }, { at: 1.2, kind: 'carRev' },
        { at: -0.45, kind: 'hummerSlam', jolt: true }, { at: -0.45, kind: 'hummerV8', until: bw[1], burn0: bw[0] }, { at: bw[1], kind: 'hummerLaunch', jolt: true }]
      : [{ at: T + 0.05, kind: 'carRev' }, { at: -0.7, kind: 'carRev' }, { at: -0.4, kind: 'carDrift' }, { at: 0, kind: null }];
    return c.sort(function (x, y) { return x.at - y.at; });
  }
  // 悍馬 cue 到點：jolt → o.jolt(kind, 目標軌)（沒給就略過）；其餘 → o.sfx(kind[, { tau, until, burn0 }])。sound = true（減少動態）只出聲。
  function hummerCue(o, c, tau, tracks, sound) {
    if (c.jolt) { if (!sound && o.jolt) o.jolt(c.kind, tracks); return; }
    if (c.until != null) o.sfx(c.kind, { tau: tau, until: c.until, burn0: c.burn0 });
    else o.sfx(c.kind);
  }
  // 悍馬車長（不從跑車的 C5 放大車長推算）：1.6 × 兩條目標軌的 x 間距，夾在 [300, 520]。lanes：[{ x }]（目標軌，取最左、最右）。
  // FOUR 版面（x ∓135）≈ 432。少於兩軌時用 432。
  function hummerLen(lanes) {
    var xs = (lanes || []).map(function (l) { return l.x; });
    if (xs.length < 2) return 432;
    return clamp(1.6 * (Math.max.apply(null, xs) - Math.min.apply(null, xs)) / (xs.length - 1), 300, 520);
  }
  BA.sceneHummerPath = hummerPath;
  BA.sceneHummerAt = hummerAt;

  // 載具演出：路線、時間軸、cue 由各載具負責；createSceneFx 共用預告、重設、繪製（Task 6 接上）。
  // cues(tauStart, route) → [{ at, kind }]；path(P, route) → wp；at(wp, tau, len) → car（含 burn）
  BA.sceneVehicles = {
    car: { kind: 'car', model: 'PREDATOR', tauEnd: TAU_END, lenK: 1, impacts: true, cues: carCues, path: waypoints, at: carAt },
    smoke: { kind: 'smoke', model: 'WARDEN', tauEnd: HUM_END, lenK: null, impacts: false, cues: hummerCues, path: hummerPath, at: hummerAt, len: hummerLen },
  };

  // 煙雲不透明度：起煙後 0.3 秒內長滿、最後 4 步（1 拍）散去。步數換秒用 stepSec（各曲 BPM 不同）。
  BA.smokeCloudAlpha = function (stepNow, until, stepSec) {
    var n = (BA.SCENE_CFG && BA.SCENE_CFG.smokeSteps) || 16, inAt = until - n;
    var grow = Math.round((stepNow - inAt) * stepSec / 0.3 * 1e9) / 1e9;   // 取整到 1e-9：0.3 秒整點剛好是 1
    return clamp(grow, 0, 1) * clamp((until - stepNow) / 4, 0, 1);
  };

  // o: { canvas（2D：文字、閃光、WebGL 失敗時的 2D 車）, reduced(), stepNow()（目前的步，浮點）, stepSec(),
  //      piles(side) → [{ id, x, y, z, ry, cards }]（該側所有作用中軌道：牌堆中心在 #camera 空間的位置、rotateY 弧度、目前有沒有牌；可省略。玩家側的有牌牌堆在 3D 裡當遮擋板；最遠的 z 決定路線深度）,
  //      lanes(side, ids) → [{ id, x, z, gap, sx, sy }]（x, z：該軌在 #camera 空間的地板點；gap：牌堆底緣到地板；sx, sy：牌堆底緣中心的畫面座標；只含看得到的軌；每幀會呼叫，呼叫端要快取、不要每次讀 DOM）,
  //      floor(side) → FloorState（BA.sceneFloor；side 1 為 null）, project(st, x, y, z)（預設 BA.sceneFloor.project）,
  //      car3d（BA.createSceneCar3d 的 api，可為 null → 2D；模型動態載入，晚到時用 setCar3d(api, ratio) 接上）, carRatio（模型 車高／車長）,
  //      launchCard(side, id)（讓那張牌飛走）, shake(), sfx(kind[, arg]),
  //      jolt(kind, tracks)（悍馬震撼瞬間 hummerSlam／hummerLaunch：畫面輕震＋目標牌堆晃；可省略。減少動態不會呼叫）,
  //      smoke(side) → [{ id, x, z, gap, sx, sy, alpha }]（悍馬：該側還在煙裡的軌，每幀讀；可省略） }
  // 路徑在地板座標（#camera 空間的 x, z，地板 y = 210）上；3D 版由 car3d 畫，2D 版把同一條路徑投影到畫面再畫俯視輪廓車。
  BA.createSceneFx = function (o) {
    var cv = o.canvas, g = cv.getContext('2d');
    cv.style.visibility = 'hidden';
    var W = 0, H = 0, dpr = 1;
    var Q = null;                       // 減少動態的悍馬：只出聲的 cue 清單 { impact, tracks, cues }（不演車，S 為 null）
    var S = null;                       // 目前這一次：{ impact, tracks, tauStart, go, hits, cues, lastTau, len, ext, wp（tau ≥ 0.30 起凍結的路線） }
    var smoke = [], skids = [[], []], sparks = [], rings = [], labels = [];
    var flash = 0, font = 'sans-serif';
    var car3d = o.car3d || null, live3d = false;   // live3d：3D 還有車或特效要畫
    var carRatio = o.carRatio || 0.2403;            // 模型 車高／車長（3D 車載入後由 setCar3d 更新）
    var lastKey = null, lastCar = null, occKey = ''; // lastKey：上次 3D render 的輸入（暫停且沒變就不重畫）；lastCar：給測試；occKey：遮擋板的軌道
    var clouds2d = 0, hum2d = false, sm3dLast = false, lastClk = null; // 悍馬：上一幀畫了幾團 2D 煙、上一場悍馬是不是 2D、3D 煙可用（跑車演出中沿用）、上一幀的步（沒有演出時煙雲的 dt）
    var PILE_W = 132, PILE_H = 184;                 // .pile 的大小（index.html CSS）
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

    // 2D 版：地板上的車 → 畫面（位置、畫面上的車頭角、縮放）
    function car2d(st, c) {
      var p = project(st, c.x, FY, c.z), q = project(st, c.x + Math.cos(c.th) * 20, FY, c.z + Math.sin(c.th) * 20);
      var th = Math.atan2(q.y - p.y, q.x - p.x);
      var sc = clamp(W / 1280, 0.6, 1.4) * (0.78 + 0.5 * clamp(p.y / (H || 1), 0, 1));
      return { x: p.x, y: p.y, ang: th + c.slip, sc: sc };
    }

    // ---- 車（俯視）：霓虹輪廓、擋風玻璃、四顆輪子、前燈與車燈錐 ----
    // shape === 'smoke'：悍馬（大一號、方正輪廓）
    function drawCar(c, lights, alpha, shape) {
      var hum = shape === 'smoke', L = (hum ? 126 : 112) * c.sc, Wd = (hum ? 64 : 54) * c.sc;
      alpha = alpha == null ? 1 : alpha;
      g.save(); g.translate(c.x, c.y); g.rotate(c.ang);
      if (lights) { // 車燈錐（加亮）
        g.save(); g.globalCompositeOperation = 'lighter';
        var gr = g.createLinearGradient(L * 0.5, 0, L * 3.2, 0); gr.addColorStop(0, 'rgba(120,240,255,' + (0.42 * lights) + ')'); gr.addColorStop(1, 'rgba(120,240,255,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(L * 0.48, -Wd * 0.34); g.lineTo(L * 3.2, -Wd * 1.7); g.lineTo(L * 3.2, Wd * 1.7); g.lineTo(L * 0.48, Wd * 0.34); g.closePath(); g.fill(); g.restore();
      }
      g.globalAlpha = alpha;                                                           // 車身（淡入／淡出）；車燈錐與前燈不跟著淡
      g.shadowColor = '#37e8ff'; g.shadowBlur = 16 * c.sc; g.lineJoin = 'round'; g.lineWidth = 2.6 * c.sc;
      g.fillStyle = 'rgba(6,16,32,.92)'; g.strokeStyle = '#37e8ff';
      var rr = function (x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
      g.fillStyle = 'rgba(2,8,18,.95)'; g.strokeStyle = 'rgba(55,232,255,.75)';  // 輪子
      [[0.30, -0.62], [0.30, 0.62], [-0.30, -0.62], [-0.30, 0.62]].forEach(function (w) { rr(w[0] * L - L * 0.11, w[1] * Wd - Wd * 0.13, L * 0.22, Wd * 0.26, 4 * c.sc); g.fill(); g.stroke(); });
      g.fillStyle = 'rgba(6,16,32,.94)'; g.strokeStyle = '#37e8ff';                // 車身
      if (hum) { rr(-L * 0.5, -Wd * 0.5, L, Wd, 6 * c.sc); g.fill(); g.stroke(); }
      else { g.beginPath(); g.moveTo(-L * 0.5, -Wd * 0.38); g.lineTo(L * 0.18, -Wd * 0.5); g.quadraticCurveTo(L * 0.5, -Wd * 0.46, L * 0.52, 0); g.quadraticCurveTo(L * 0.5, Wd * 0.46, L * 0.18, Wd * 0.5); g.lineTo(-L * 0.5, Wd * 0.38); g.closePath(); g.fill(); g.stroke(); }
      g.shadowBlur = 0; g.strokeStyle = 'rgba(55,232,255,.85)'; g.lineWidth = 2 * c.sc;   // 擋風玻璃、車頂
      g.beginPath(); g.moveTo(L * 0.08, -Wd * 0.3); g.lineTo(L * 0.26, -Wd * 0.22); g.lineTo(L * 0.26, Wd * 0.22); g.lineTo(L * 0.08, Wd * 0.3); g.closePath(); g.stroke();
      g.beginPath(); g.moveTo(-L * 0.3, -Wd * 0.28); g.lineTo(L * 0.04, -Wd * 0.28); g.lineTo(L * 0.04, Wd * 0.28); g.lineTo(-L * 0.3, Wd * 0.28); g.closePath(); g.stroke();
      g.globalAlpha = lights == null ? 1 : Math.max(alpha, lights);
      g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 10 * c.sc;          // 前燈
      g.fillRect(L * 0.44, -Wd * 0.4, L * 0.08, Wd * 0.18); g.fillRect(L * 0.44, Wd * 0.22, L * 0.08, Wd * 0.18);
      g.globalAlpha = alpha;
      g.fillStyle = '#ff3d6e'; g.shadowColor = '#ff3d6e';                              // 尾燈
      g.fillRect(-L * 0.52, -Wd * 0.36, L * 0.05, Wd * 0.16); g.fillRect(-L * 0.52, Wd * 0.2, L * 0.05, Wd * 0.16);
      g.restore();
    }

    function rearWheels(c, shape) { // 後輪位置（畫布座標），給煙與胎痕用
      var hum = shape === 'smoke', L = (hum ? 126 : 112) * c.sc, Wd = (hum ? 64 : 54) * c.sc, ca = Math.cos(c.ang), sa = Math.sin(c.ang);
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
    // kind：'car'（跑車）／'smoke'（悍馬，BA.sceneVehicles）；route：悍馬路線 'A'／'B'
    function start(impactStep, tracks, leadSteps, kind, route) {
      Q = null;
      if (o.reduced()) { // 減少動態：不演車；悍馬震撼瞬間的聲音（hummerV8，含重擊）照樣按時間點播（不震不晃）。看不見的車不出 carRev／carDrift（同跑車）
        if (kind === 'smoke') {
          var V = BA.sceneVehicles.smoke, T = -Math.max(1.0, leadSteps * o.stepSec());
          Q = { impact: impactStep, tracks: tracks, cues: V.cues(T, route === 'B' ? 'B' : 'A').filter(function (c) { return c.kind === 'hummerV8'; }).map(function (c) { return Object.assign({}, c, { done: false }); }) };
        }
        return;
      }
      if (kind === 'smoke') { startSmoke(impactStep, tracks, leadSteps, route); return; }
      S = plan(tracks, leadSteps); S.impact = impactStep; S.kind = 'car';
      S.cues.push({ at: S.tauStart + 0.40 * -S.tauStart, kind: 'carDrift', done: false }, { at: drift2At(S.tauStart), kind: 'carDrift', done: false }, { at: -0.5, kind: 'carRev', done: false },
      { at: DONUT0, kind: 'carDrift', done: false }); // 挑釁甩尾開始
      S.len = lenFor(o.lanes(0, tracks)); S.geo = null;
      S.ext = null;
      skids = [[], []];
      if (car3d) { car3d.clear(); if (car3d.setVehicle) car3d.setVehicle('car'); }
    }

    // 悍馬：路線、cue、結束時間來自 BA.sceneVehicles.smoke；車長 = smoke.len(目標軌)（不套跑車的 C5 放大）。
    // 3D 沒有悍馬模型（載入失敗）時 S.v3d = false → 這一場用 2D 悍馬。
    function startSmoke(impactStep, tracks, leadSteps, route) {
      var V = BA.sceneVehicles.smoke, T = -Math.max(1.0, leadSteps * o.stepSec());
      route = route === 'B' ? 'B' : 'A';
      S = { kind: 'smoke', V: V, route: route, impact: impactStep, tracks: tracks, tauStart: T, go: null, hits: null, lastTau: null, geo: null, wp: null,
        cues: V.cues(T, route).map(function (c) { return Object.assign({}, c, { done: false }); }) };
      S.len = V.len(o.lanes(0, tracks));
      skids = [[], []];
      if (car3d) car3d.clear();
      S.v3d = !!car3d && !!car3d.setVehicle && car3d.setVehicle('smoke');
      hum2d = !S.v3d; sm3dLast = S.v3d;
    }

    // 撞擊時刻：swept＝{side: [軌 id…]}（引擎給的結果）；info＝{ kind, smoked }（悍馬不撞牌）
    function go(impactStep, tracks, swept, info) {
      if (info && info.kind === 'smoke') { // 悍馬：絕不讓牌飛走；煙雲由 o.smoke 每幀讀狀態
        if (S && o.reduced()) reset();
        else if (S && S.kind === 'smoke') S.go = swept || {};
        return;
      }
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

    // 甩尾點：在畫面上選一個「補牌後也看得到」的位置（撞後凍結路線時算一次）。所有作用中牌堆都當成有牌（被撞的軌之後會補牌）。
    // 候選：最遠軌後 600～2100、左右超出最外側牌堆 2 車長的格點；車（含甩尾半徑）在 8 個方向的畫面外框，
    // 被牌堆矩形蓋住 ≤ 8%、在畫面內 ≥ 92% 的位置裡挑外框最大（最近、最大）的；離慢速段終點不超過 1800 px。都不行就挑遮擋最少的。
    function pickDonut(st, piles, L, zf, from, R) {
      if (!st || !piles.length) return null;
      var rects = piles.map(function (p) {
        var c = Math.cos(p.ry || 0), sn = Math.sin(p.ry || 0), b = { l: Infinity, t: Infinity, r: -Infinity, bt: -Infinity };
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (k) {
          var q = project(st, p.x + c * k[0] * PILE_W / 2, p.y + k[1] * PILE_H / 2, p.z - sn * k[0] * PILE_W / 2);
          b.l = Math.min(b.l, q.x); b.r = Math.max(b.r, q.x); b.t = Math.min(b.t, q.y); b.bt = Math.max(b.bt, q.y);
        });
        return b;
      });
      var hl = L / 2 + R, hw = 0.225 * L + R, hh = 0.24 * L;
      var xs = piles.map(function (p) { return p.x; }), x0 = Math.min.apply(null, xs) - 2 * L, x1 = Math.max.apply(null, xs) + 2 * L;
      var best = null, fall = null;
      for (var z = zf - 605 - R; z >= zf - 2100; z -= 100) {
        for (var x = x0; x <= x1; x += 0.1 * L) {
          if (Math.hypot(x - from[0], z - from[1]) > 1800) continue;
          var worst = 0, inMin = 1, amax = 0;
          for (var a = 0; a < 8; a++) {
            var ca = Math.cos(a * Math.PI / 8), sa = Math.sin(a * Math.PI / 8), b = { l: Infinity, t: Infinity, r: -Infinity, bt: -Infinity };
            for (var cx = -1; cx <= 1; cx += 2) for (var cz = -1; cz <= 1; cz += 2) for (var cy = 0; cy <= 1; cy++) {
              var q = project(st, x + ca * cx * hl - sa * cz * hw, FY - cy * hh, z + sa * cx * hl + ca * cz * hw);
              b.l = Math.min(b.l, q.x); b.r = Math.max(b.r, q.x); b.t = Math.min(b.t, q.y); b.bt = Math.max(b.bt, q.y);
            }
            var A = (b.r - b.l) * (b.bt - b.t) || 1, ov = 0;
            rects.forEach(function (r) { var w = Math.min(b.r, r.r) - Math.max(b.l, r.l), h = Math.min(b.bt, r.bt) - Math.max(b.t, r.t); if (w > 0 && h > 0) ov += w * h; });
            var iv = Math.max(0, Math.min(b.r, st.vw) - Math.max(b.l, 0)) * Math.max(0, Math.min(b.bt, st.vh) - Math.max(b.t, 0)) / A;
            worst = Math.max(worst, ov / A); inMin = Math.min(inMin, iv); amax = Math.max(amax, A);
          }
          var c2 = { x: x, z: z, area: amax, bad: worst + (1 - inMin) };
          if (worst <= 0.08 && inMin >= 0.92 && (!best || amax > best.area)) best = c2;
          if (!fall || c2.bad < fall.bad) fall = c2;
        }
      }
      return best || fall;
    }

    // 3D render 的輸入摘要：暫停（dt = 0）時鏡頭、視窗、車都沒變就不重畫
    function renderKey(st, car) {
      var k = [st.vw, st.vh, st.persp, st.ox, st.oy, st.sx, st.sy, st.scale, st.zoom, st.tilt, st.yaw];
      if (car) k.push(car.x, car.z, car.ang, car.slip, car.len, car.lights, car.alpha);
      k.push(occKey);
      return k.join(',');
    }

    // 3D 煙能不能用（玩家側）：悍馬演出中看這一場；沒有演出時問 car3d 有沒有悍馬模型（setVehicle 很便宜）；跑車演出中沿用上次結果（不能換掉跑車模型）
    function smoke3d() {
      if (!car3d || !car3d.setVehicle) return false;
      if (S && S.kind === 'smoke') return S.v3d;
      if (S) return sm3dLast;
      sm3dLast = car3d.setVehicle('smoke');
      return sm3dLast;
    }

    // 悍馬這一幀：路線（目標軌、牌堆、視窗大小變了才重算；tau ≥ −0.45 起凍結）、cue、2D 燒胎煙。回傳這一幀的車（地板座標）
    function drawSmokeShow(st, tau, dt, piles) {
      var V = S.V;
      if (!S.v3d && car3d && car3d.setVehicle) { S.v3d = car3d.setVehicle('smoke'); if (S.v3d) { hum2d = false; sm3dLast = true; } } // 悍馬模型晚到：之後的幀改 3D
      if (!S.wp || tau < -0.45) {
        var l0 = o.lanes(0, S.tracks).sort(function (a, b) { return a.x - b.x; });
        var gk = l0.map(function (l) { return l.id + ':' + Math.round(l.x) + ',' + Math.round(l.z); }).join(';') + '|' +
          piles.map(function (p) { return p.id + ':' + Math.round(p.x) + ',' + Math.round(p.z); }).join(';') + '|' + Math.round(st.vw) + 'x' + Math.round(st.vh);
        // 路線 B 選停車點一次約 5 ms（實測 BA_GPU=1）：版面過場中 key 每幀都變，最多每 0.1 秒（tau）重算一次；過場結束後的最後一次照樣會算到
        if (gk !== S.geo && (!S.wp || tau < S.wpT || tau - S.wpT >= 0.1)) {
          S.geo = gk; S.wpT = tau;
          if (l0.length) S.len = V.len(l0);
          var x1 = l0.length ? l0[0].x : 0, z1 = l0.length ? l0[0].z : 0;
          var x2 = l0.length > 1 ? l0[1].x : x1 + 0.6 * S.len, z2 = l0.length > 1 ? l0[1].z : z1;
          var zf = piles.length ? Math.min.apply(null, piles.map(function (p) { return p.z; })) : null;
          var fl = {}; for (var k in st) fl[k] = st[k];   // 路線 B 選停車點用的畫面（快照；不跟著每幀的鏡頭搖擺）
          S.wp = V.path({ tauStart: S.tauStart, x1: x1, z1: z1, x2: x2, z2: z2, zr: z1, len: S.len, zf: zf, piles: piles.length ? piles : l0, floor: fl }, S.route);
        }
      }
      var car = V.at(S.wp, tau, S.len); lastCar = car;
      S.cues.forEach(function (c) { if (!c.done && c.kind && tau >= c.at) { c.done = true; hummerCue(o, c, tau, S.tracks, false); } });
      if (!S.v3d && car.burn > 0.05 && dt > 0 && tau < V.tauEnd) { // 2D 燒胎煙：後輪噴出大團煙
        var cc = car2d(st, car);
        rearWheels(cc, 'smoke').forEach(function (w) {
          if (Math.random() < 0.8 * car.burn) smoke.push({ x: w.x, y: w.y, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 40 - 20, age: 0, life: 0.9 + Math.random() * 0.6, r: (18 + Math.random() * 14) * cc.sc });
        });
      }
      return car;
    }

    // 吹散（side 那一方的 id 軌）：一律「呼」；3D（玩家側且有 3D 煙）由 car3d 炸散煙雲；否則 2D 衝擊波＋12 顆往外的煙；減少動態只有音效
    function blow(side, id) {
      o.sfx('whoosh');
      if (o.reduced()) return;
      if (side === 0 && smoke3d()) { car3d.blow(id); live3d = true; return; }
      var l = (o.lanes(side, [id]) || [])[0];
      if (!l || l.sx == null) return;
      var sc = clamp(W / 1280, 0.6, 1.4), x = l.sx, y = l.sy - 92;
      rings.push({ x: x, y: y, age: 0, life: 0.45, r: 150 * sc * (side === 1 ? 0.6 : 1) });
      for (var i = 0; i < 12; i++) {
        var a = i / 12 * Math.PI * 2, v = (260 + Math.random() * 160) * sc;
        smoke.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 0.45 + Math.random() * 0.2, r: (22 + Math.random() * 10) * sc });
      }
    }

    function draw() {
      if (Q) { // 減少動態的悍馬聲音：在任何提早 return 之前處理
        var qt = (o.stepNow() - Q.impact) * o.stepSec();
        Q.cues.forEach(function (c) { if (!c.done && qt >= c.at) { c.done = true; hummerCue(o, c, qt, Q.tracks, true); } });
        if (qt > HUM_END || Q.cues.every(function (c) { return c.done; })) Q = null;
      }
      if (!W) return;
      var red = o.reduced();
      if ((S || live3d) && red) { abortReduced(); return; }
      // 悍馬的煙雲：每幀讀狀態（演出結束、甚至 S === null 之後也要畫到煙散）；減少動態不畫（只有 CSS 靜態煙層）
      var cl0 = !red && o.smoke ? o.smoke(0) || [] : [], cl1 = !red && o.smoke ? o.smoke(1) || [] : [];
      var idle2d = !smoke.length && !sparks.length && !rings.length && !labels.length && flash <= 0 && !skids[0].length && !skids[1].length;
      if (!S && idle2d && !live3d && !cl0.length && !cl1.length) { clouds2d = 0; lastClk = null; if (cv._dirty) { g.clearRect(0, 0, W, H); cv._dirty = false; cv.style.visibility = 'hidden'; } return; }
      cv._dirty = true;
      if (cv.style.visibility !== 'visible') cv.style.visibility = 'visible';
      var clk = o.stepNow();
      var tau = S ? (clk - S.impact) * o.stepSec() : 0;
      var dt = 0;
      if (S) { dt = S.lastTau === null ? 0 : clamp(tau - S.lastTau, 0, 0.1); S.lastTau = tau; }
      else if (cl0.length || cl1.length) dt = lastClk === null ? 0 : clamp((clk - lastClk) * o.stepSec(), 0, 0.1); // 煙雲跟著音訊時鐘（暫停就凍結）
      else dt = 1 / 60;
      lastClk = clk;
      update(dt);
      g.clearRect(0, 0, W, H);
      var st = o.floor ? o.floor(0) : null;
      var car = null, c2 = null;
      // 玩家側所有作用中軌道（快取過的軌道資料）：有牌的當 3D 遮擋板，最遠的 z 給路線
      var piles = o.piles && st ? o.piles(0) : [];
      var occ = piles.filter(function (p) { return p.cards; }).map(function (p) { return { id: p.id, x: p.x, y: p.y, z: p.z, ry: p.ry, w: PILE_W, h: PILE_H }; });
      occKey = occ.map(function (p) { return p.id; }).join(',');
      if (car3d && car3d.setOccluders) car3d.setOccluders(occ);
      if (S && st && S.kind === 'smoke') {
        car = drawSmokeShow(st, tau, dt, piles);
        if (car && !S.v3d) c2 = car2d(st, car);
        if (S && tau > S.V.tauEnd) { S = null; car = null; c2 = null; lastCar = null; }
      } else if (S && st) {
        var l0 = o.lanes(0, S.tracks).sort(function (a, b) { return a.x - b.x; });
        var l1 = S.go && tau >= -0.05 ? o.lanes(1, S.tracks) : []; // NOVA 側只在撞擊判定時才讀（讀 DOM）
        var x1 = l0.length ? l0[0].x : 0, z1 = l0.length ? l0[0].z : 0;
        if (tau < -0.45) { // 對準目標前：目標軌位置變了就重算車長與路徑範圍
          var geo = l0.map(function (l) { return l.id + ':' + l.x.toFixed(1) + ',' + l.z.toFixed(1) + ',' + l.gap.toFixed(1); }).join(';');
          if (geo !== S.geo) { if (S.geo !== null) { S.len = lenFor(l0); S.ext = null; } S.geo = geo; }
        }
        var x2 = l0.length > 1 ? l0[1].x : x1 + 0.6 * S.len, z2 = l0.length > 1 ? l0[1].z : z1;
        if (!S.ext) S.ext = extents(st, z1, z1 + 90);
        // 撞後（tau ≥ 0.30）路線凍結：之後軌道開關或 REVERSE 改變版面，車不會跟著跳（撞擊判定仍讀即時軌道）
        var wp = S.wp;
        if (!wp) {
          var zf = piles.length ? Math.min.apply(null, piles.map(function (p) { return p.z; })) : null;
          var freeze = tau >= 0.30;
          wp = waypoints({ tauStart: S.tauStart, x1: x1, z1: z1, x2: x2, z2: z2, zr: z1, len: S.len, ext: S.ext, zf: zf,
            piles: piles.length ? piles : l0,
            pickDonut: freeze ? function (from, R) { return pickDonut(st, piles, S.len, zf, from, R); } : null });
          if (freeze) S.wp = wp;
        }
        car = carAt(wp, tau, S.len); lastCar = car;
        var carSx = project(st, car.x, FY, car.z).x;
        // 聲音提示
        S.cues.forEach(function (c) { if (!c.done && c.kind && tau >= c.at) { c.done = true; o.sfx(c.kind); } });
        // 2D 版的甩尾：煙與胎痕（3D 版由 car3d 依 slip 自己噴）
        if (!car3d) {
          c2 = car2d(st, car);
          if (Math.abs(car.slip) > 0.2 && tau < TAU_END && tau > S.tauStart && dt > 0) {
            rearWheels(c2).forEach(function (w, k) {
              if (Math.random() < 0.7 * Math.min(car.smoke, 1.4)) smoke.push({ x: w.x, y: w.y, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40 - 12, age: 0, life: 0.5 + Math.random() * 0.4, r: (10 + Math.random() * 10) * c2.sc });
              skids[k].push({ x: w.x, y: w.y, age: 0, br: skids[k].length === 0 || tau - (skids[k][skids[k].length - 1].t || 0) > 0.12 });
              skids[k][skids[k].length - 1].t = tau;
            });
          }
        }
        // 撞擊：車經過每條目標軌的瞬間。玩家側看車中心的地板 x，NOVA 側（另一個透視）看車在畫面上的 x
        if (S.go && tau >= -0.05) {
          if (!S.hits) {
            S.hits = l0.map(function (l) { return { h: { side: 0, id: l.id }, done: false }; })
              .concat(l1.slice().sort(function (a, b) { return a.sx - b.sx; }).map(function (l, k) { return { h: { side: 1, id: l.id }, k: k, done: false }; }));
          }
          var cur = { 0: l0, 1: l1 };
          S.hits.forEach(function (e) {
            if (e.done) return;
            var l = null; cur[e.h.side].forEach(function (x) { if (x.id === e.h.id) l = x; });
            var past = tau > TAU_END; // 保險：演出結束前一定要結算（例如該軌在畫面外）
            if (!l && !past) return;
            // NOVA 側：車的畫面 x 經過該牌堆，或到了時間補觸發（車往遠處去，畫面 x 不一定經過）
            if (!past && !(e.h.side === 0 ? car.x >= l.x - 4 : carSx >= l.sx || tau >= NOVA_T0 + 0.05 * e.k)) return;
            e.done = true;
            var lane = l ? { side: e.h.side, id: e.h.id, x: l.x, z: l.z, sx: l.sx, sy: l.sy } : { side: e.h.side, id: e.h.id, x: car.x, z: car.z, sx: carSx, sy: H * 0.6 };
            impact(e.h.side, lane, (S.go[e.h.side] || []).indexOf(e.h.id) >= 0, car);
          });
        }
        if (tau > TAU_END && (!S.hits || S.hits.every(function (e) { return e.done; }))) { S = null; car = null; c2 = null; lastCar = null; }
      }
      // ---- 3D：車、車燈、煙、胎痕、火花、衝擊波 ----
      // 悍馬是 2D（沒有悍馬模型）時不把車交給 3D（不然會畫成跑車）；煙雲：玩家側 3D 能用就給 3D，否則 2D
      var car3 = car && S && S.kind === 'smoke' && !S.v3d ? null : car;
      var sm3 = cl0.length > 0 && smoke3d();
      var cl3 = sm3 ? cl0.map(function (c) { return { id: c.id, x: c.x, z: c.z, alpha: c.alpha, gap: c.gap }; }) : [];
      if (car3d && st && (car3 || live3d || cl3.length)) {
        var key = dt > 0 ? null : renderKey(st, car3) + '|' + cl3.map(function (c) { return c.id + c.alpha.toFixed(3); }).join(',');
        if (key === null || key !== lastKey) {
          live3d = car3d.render(st, car3 ? { x: car3.x, z: car3.z, ang: car3.ang, slip: car3.slip, len: car3.len, lights: car3.lights, alpha: car3.alpha, smoke: car3.smoke, burn: car3.burn, al: car3.al, at: car3.at, ph: car3.ph } : null, { tau: tau, dt: dt, clouds: cl3 }) || !!S;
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
      // 2D 煙雲（玩家側沒有 3D 煙、或 NOVA 側）：牌堆中心的徑向漸層
      var c2l = (sm3 ? [] : cl0).concat(cl1), scC = clamp(W / 1280, 0.6, 1.4);
      clouds2d = c2l.length;
      c2l.forEach(function (c) {
        if (c.sx == null) return;
        var x = c.sx, y = c.sy - 92, r = 110 * scC, gr = g.createRadialGradient(x, y, 0, x, y, r), a = clamp(c.alpha, 0, 1) * 0.5;
        gr.addColorStop(0, 'rgba(196,210,230,' + a + ')'); gr.addColorStop(0.6, 'rgba(160,176,205,' + (a * 0.7) + ')'); gr.addColorStop(1, 'rgba(140,156,190,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      });
      smoke.forEach(function (s) { var a = 0.38 * (1 - s.age / s.life); g.fillStyle = 'rgba(200,235,255,' + a + ')'; g.beginPath(); g.arc(s.x, s.y, s.r * (1 + s.age * 1.4), 0, Math.PI * 2); g.fill(); });
      rings.forEach(function (r) { var u = r.age / r.life; g.strokeStyle = 'rgba(255,255,255,' + (0.8 * (1 - u)) + ')'; g.lineWidth = 5 * (1 - u) + 1; g.beginPath(); g.arc(r.x, r.y, r.r * u, 0, Math.PI * 2); g.stroke(); });
      if (c2) drawCar(c2, car.lights, car.alpha, S && S.kind === 'smoke' ? 'smoke' : null);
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

    function reset() { S = null; Q = null; smoke = []; skids = [[], []]; sparks = []; rings = []; labels = []; flash = 0; if (W) { g.clearRect(0, 0, W, H); } cv._dirty = false; cv.style.visibility = 'hidden'; if (car3d) car3d.clear(); live3d = false; lastKey = null; lastCar = null; clouds2d = 0; lastClk = null; }
    // 3D 車晚到（模型是動態載入）：接上之後的幀改由 3D 畫；ratio＝模型 車高／車長
    function setCar3d(api, ratio) {
      if (car3d && car3d !== api) car3d.clear();
      car3d = api || null; live3d = false; lastKey = null;
      if (ratio) carRatio = ratio;
      if (S) S.geo = ''; // 下一幀（對準前）重算車長
      if (S && S.kind === 'smoke') { S.v3d = !!car3d && !!car3d.setVehicle && car3d.setVehicle('smoke'); hum2d = !S.v3d; sm3dLast = S.v3d; }
    }
    return { resize: resize, start: start, go: go, blow: blow, draw: draw, reset: reset, setCar3d: setCar3d, running: function () { return !!S; },
      debug: function () { return { kind: S ? S.kind : null, hummer2d: S && S.kind === 'smoke' ? !S.v3d : hum2d, clouds2d: clouds2d }; },
      lastCar: function () { return lastCar; },
      timeline: function () { return { tauStart: S ? S.tauStart : null, tauEnd: TAU_END, donut: [DONUT0, DONUT1] }; } };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
