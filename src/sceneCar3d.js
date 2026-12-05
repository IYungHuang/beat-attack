// Beat Attack — 3D 跑車與特效（W18a）：用 three 在 CSS 地板上畫一台會甩尾的跑車，加上車燈光束、尾燈光帶、胎煙、胎痕、火花、衝擊波。
// 純視覺，不碰規則；路徑、時間點、撞哪幾軌都由呼叫端（index.html，經 sceneFx）決定，這裡只負責「給一個車的狀態就畫一幀」。
//
// 座標：
//   地板座標 = #camera 空間（px，x 向右、y 向下、z 朝觀者），地板是 y = 210（BA.sceneFloor.FLOOR_Y）。
//   three 世界 W = (x, −y, z)：Y 向上的右手座標，地板在 W.y = −210。y 的翻轉放在相機（view · diag(1,−1,1)），
//   這樣模型（Y 向上）、重力、環境貼圖、三角形繞向都照 three 的一般慣例，不用翻模型。
//   車：car = { x, z, ang, slip, len, lights, alpha, smoke }（alpha：車身不透明度，預設 1；smoke：甩尾煙量倍率，預設 1）。(x, z) 是車中心在地板上的位置；ang 是車頭方向（弧度），
//   車頭指向地板上的 (cos ang, sin ang)（x, z），所以 ang = π/2 是車頭朝鏡頭。
//   slip > 0 表示車頭往 ang 增加的方向轉（甩尾時車頭領先行進方向）；車身往彎外側傾 clamp(slip × 0.18, ±0.1) 弧度。
// 時間：一切以呼叫端給的 dt（由 tau 差分而來，先夾到 [0, 0.1]）推進；dt = 0（暫停）時什麼都不動、不噴新粒子。
// 亂數：特效自帶 xorshift（同 src/hexPhysics.js），不用 Math.random；clear() 會重設種子，截圖可重現。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  var FLOOR_Y = 210;
  var MIN_LEN = 360, MAX_LEN = 900, LEN_MARGIN = 12;
  var SMOKE_MAX = 180, SPARK_MAX = 160, TRAIL_N = 40, SKID_MAX = 128, RING_MAX = 6, FLASH_MAX = 4;
  var SKID_LIFE = 1.6, TRAIL_LIFE = 0.7;
  var TRAIL_DT = TRAIL_LIFE / (TRAIL_N - 1), SKID_DT = SKID_LIFE / (SKID_MAX - 8);   // 取樣間隔（秒）
  var U = 1 / 4.6;        // 試看頁面的車長約 4.6 單位：特效參數以「試看單位 × U × 車長」換算成 px
  // 悍馬燻煙（W18a）：牌堆前方的大煙雲（每軌 CLOUD_PER_LANE 顆、總數上限 CLOUD_MAX）、吹散、燒胎煙
  var CLOUD_PER_LANE = 10, CLOUD_MAX = 40, CLOUD_FADE = 0.5, CLOUD_OP = 0.55;
  var BLOW_V = 900, BLOW_LIFE = 0.45;
  var PILE_W = 132, PILE_H = 184;                  // .pile 的大小（index.html CSS）
  var BURN_RATE = 34 * 2.2;                        // 燒胎煙（burn = 1）每輪每秒：甩尾煙（slip ≈ 0.6、smoke 1 時 34／秒）的 2.2 倍
  var BURN_PULSE_MEAN = 0.4 + 0.48 / Math.PI;      // 燒胎煙脈動（Task 9）：速率 × env²／此值；env² 在整數個催油週期的平均（0.36～1 → 約 0.65～1.81 倍）【推測：用平方讓催油那一下明顯變濃】

  // 模型座標（車長 1、車頭 +X、Y 向上、車寬沿 Z）上的幾個點（由模型頂點分佈量得）
  var REAR_WHEEL_X = -0.30, FRONT_WHEEL_X = 0.26, WHEEL_Z = 0.19;
  var HEAD = { x: 0.455, y: 0.075, z: 0.135 };
  var TAIL = { x: -0.49, y: 0.162, z: 0.155 };

  // 車燈、尾燈、後輪的位置（模型座標）。size 省略 → 跑車（上面量得的值）；其他模型依 size 換算，不再量頂點：
  // 車頭 x = +0.5、高 0.55H、左右 ±0.35W，車尾對稱；後輪 x −0.32、左右 ±0.36W；側傾用的輪胎外緣 0.44W；wr = 車寬相對跑車的倍率（陰影、底光）。
  BA.carLights = function (size) {
    if (!size) return { head: { x: HEAD.x, y: HEAD.y, z: HEAD.z }, tail: { x: TAIL.x, y: TAIL.y, z: TAIL.z }, rear: { x: REAR_WHEEL_X, z: WHEEL_Z }, halfW: null, wr: 1 };
    var H = size[1], W = size[2];
    return { head: { x: 0.5, y: 0.55 * H, z: 0.35 * W }, tail: { x: -0.5, y: 0.55 * H, z: 0.35 * W }, rear: { x: -0.32, z: 0.36 * W }, halfW: 0.44 * W, wr: W / 0.468 };
  };

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

  // 車長（px）：車高要蓋過最大的「牌堆底緣到地板」距離，再加一點餘量；夾在 [360, 900]。
  // gaps：各目標牌堆底緣到地板的距離（210 − (trackY + 92)）；heightRatio：模型的 車高 / 車長。
  BA.carLength = function (gaps, heightRatio) {
    var g = Math.max.apply(null, gaps);
    return clamp((g + LEN_MARGIN) / heightRatio, MIN_LEN, MAX_LEN);
  };

  // 車身姿態（純函式）：側傾 lean = clamp(slip × 0.18, ±0.1) 弧度，車身繞車長軸轉 rotateX(−lean)。
  // 旋轉軸在地板高度時，彎外側的輪胎會陷進地板（約 0.02L），所以整個車身再抬高 lift，讓最低的輪胎剛好貼地
  // （等於以外側輪胎的著地線為軸側傾）。地面貼片（陰影、光暈）不跟著側傾，見 createSceneCar3d 的 ground。
  var WHEEL_HALF_W = 0.222;   // 輪胎最外緣（車寬方向，模型頂點量得）
  BA.carPose = function (car, halfW) {   // halfW：輪胎外緣（車長 = 1），省略 = 跑車
    var lean = clamp((car.slip || 0) * 0.18, -0.1, 0.1);
    return { lean: lean, lift: (halfW || WHEEL_HALF_W) * car.len * Math.abs(Math.sin(lean)) };
  };

  // ---- 悍馬姿態（W18a Task 8，設計 §8「懸吊重量感」「活的燒胎」）：純函式，Node 可測 ----
  // 數值全部【推測】，試玩後再調。加速度單位：車長／秒²（路線換畫面大小時姿態一樣）。
  var HP_PITCH_K = 0.012;      // 縱向：每 1 車長／秒² 的目標俯仰（弧度）；加速 → 車頭上揚（車尾下沉）、減速 → 車頭下沉
  var HP_PITCH_MAX = 0.085;    // 目標俯仰上限（≈ 4.9°）
  var HP_PITCH_HZ = 1.5;       // 俯仰彈簧自然頻率（Hz，低頻 = 重）
  var HP_PITCH_ZETA = 0.2;     // 俯仰阻尼比（欠阻尼：急停後前後晃 2～3 下才穩）
  var HP_ROLL_K = 0.016;       // 橫向：每 1 車長／秒² 的目標側傾（弧度），往彎外側
  var HP_ROLL_MAX = 0.17;      // 目標側傾上限（≈ 9.7°；跑車 carPose 只有 ±0.1）
  var HP_ROLL_HZ = 1.2;        // 側傾彈簧自然頻率（Hz）
  var HP_ROLL_ZETA = 0.28;     // 側傾阻尼比
  var HP_BURN_SQUAT = 0.03;    // 燒胎：車尾下蹲（加在目標俯仰上，≈ 1.7°）
  var HP_REV_HZ = 2.2;         // 燒胎：一陣陣催油的節奏（Hz；細抖幅度跟著它起伏）
  var HP_SHIVER = 0.006;       // 燒胎：車身高頻細抖（俯仰、側傾各自的幅度，弧度）
  var HP_SHIVER_LIFT = 0.004;  // 燒胎：車身上下細抖（車長倍數，只往上，不陷地）
  var HP_YAW_SWING = 0.105;    // 燒胎：車尾左右甩的幅度（≈ 6°；以前輪為軸）
  var HP_YAW_HZ = 1.4;         // 燒胎：甩尾來回頻率（Hz）
  var HP_YAW_HF = 0.0175;      // 燒胎：甩尾上的高頻抖（≈ 1°；合計 ≤ 7°，在 ±8° 內）
  var HP_SUB = 1 / 120;        // 彈簧積分子步（秒）：dt 先夾到 0.1，最多 12 步
  var HP_WHEEL_X = 0.32, HP_WHEEL_Z = 0.44 * 0.690;   // 悍馬輪胎著地點（車長 = 1；同 BA.carLights(size) 的後輪 x 與側傾用的輪胎外緣）
  BA.HUMMER_WHEEL_X = HP_WHEEL_X;                     // 甩尾以前輪為軸（sceneCar3d 的 placeCar 用）
  // 催油包絡（Task 9）：0.6（怠速）～1（催油峰值），HP_REV_HZ 一陣。車身細抖（× burn）、V8 音效（index.html 的 hummerV8）、
  // 後輪燒胎煙的濃淡都用這一條，聲音與抖動、煙同拍。ph = 燒胎開始後的秒數（hummerAt 的 ph；只看 tau）。
  BA.hummerRevEnv = function (ph) { return 0.6 + 0.4 * Math.max(0, Math.sin(2 * Math.PI * HP_REV_HZ * ph)); };
  // 給 setValueCurveAtTime：tau0～tau1（含兩端）均勻取 n 點（至少 2）的 hummerRevEnv(max(0, tau − burn0))；燒胎開始前是怠速 0.6。
  BA.hummerRevCurve = function (tau0, tau1, burn0, n) {
    n = Math.max(2, Math.floor(n) || 2);
    var out = new Float32Array(n);
    for (var i = 0; i < n; i++) out[i] = BA.hummerRevEnv(Math.max(0, tau0 + (tau1 - tau0) * i / (n - 1) - burn0));
    return out;
  };
  function spring(x, v, target, hz, zeta, h) {   // 半隱式 Euler：v 先更新再更新 x
    var w = 2 * Math.PI * hz;
    v += (w * w * (target - x) - 2 * zeta * w * v) * h;
    return [x + v * h, v];
  }
  // state：{ p, pv, r, rv }（俯仰、側傾與它們的角速度；null = 靜止）。input：{ al, at, burn, phase, len }。
  // dt 夾到 [0, 0.1]；dt = 0 時 state 不變（凍結時鐘姿態不變）。燒胎的抖動與甩尾只看 phase（呼叫端給 tau），不用時鐘也不用亂數。
  // 回傳 { pitch（車頭上揚為正，rotateZ）, roll（同 carPose 的 lean：rotateX(−roll)，往模型 −Z 側傾為正）, lift（px）, yawJitter（弧度）, state }。
  BA.hummerPose = function (state, input, dt) {
    var s = state || { p: 0, pv: 0, r: 0, rv: 0 }, p = s.p, pv = s.pv, r = s.r, rv = s.rv;
    var burn = clamp(+input.burn || 0, 0, 1), ph = +input.phase || 0, L = input.len || 1;
    var pT = clamp(HP_PITCH_K * (+input.al || 0), -HP_PITCH_MAX, HP_PITCH_MAX) + HP_BURN_SQUAT * burn;
    var rT = clamp(HP_ROLL_K * (+input.at || 0), -HP_ROLL_MAX, HP_ROLL_MAX);
    dt = clamp(+dt || 0, 0, 0.1);
    var n = Math.ceil(dt / HP_SUB - 1e-9), h = n ? dt / n : 0, q;
    for (var i = 0; i < n; i++) {
      q = spring(p, pv, pT, HP_PITCH_HZ, HP_PITCH_ZETA, h); p = q[0]; pv = q[1];
      q = spring(r, rv, rT, HP_ROLL_HZ, HP_ROLL_ZETA, h); r = q[0]; rv = q[1];
    }
    var pitch = p, roll = r, yaw = 0, up = 0;
    if (burn > 0) {
      var TAU = 2 * Math.PI, env = burn * BA.hummerRevEnv(ph);
      pitch += HP_SHIVER * env * (0.6 * Math.sin(TAU * 29.3 * ph) + 0.4 * Math.sin(TAU * 41.7 * ph + 1.3));
      roll += HP_SHIVER * env * (0.6 * Math.sin(TAU * 33.1 * ph + 0.4) + 0.4 * Math.sin(TAU * 47.9 * ph + 2.1));
      up = HP_SHIVER_LIFT * L * env * (0.5 + 0.5 * Math.sin(TAU * 23.7 * ph + 0.9));
      yaw = burn * HP_YAW_SWING * Math.sin(TAU * HP_YAW_HZ * ph) + HP_YAW_HF * env * Math.sin(TAU * 19.3 * ph + 0.7);
    }
    // 以著地的輪胎為軸：四個輪胎著地點 (±X, 0, ±Z)·L 經 rotateZ(pitch) 再 rotateX(−roll)，最低的那一點抬回地面
    var lo = Infinity, sp = Math.sin(pitch), cr = Math.cos(-roll), sr = Math.sin(-roll);
    for (var a = -1; a <= 1; a += 2) for (var b = -1; b <= 1; b += 2) lo = Math.min(lo, a * HP_WHEEL_X * L * sp * cr - b * HP_WHEEL_Z * L * sr);
    return { pitch: pitch, roll: roll, lift: Math.max(0, -lo) + up, yawJitter: yaw, state: { p: p, pv: pv, r: r, rv: rv } };
  };

  // ---------------------------------------------------------------------------------------------
  // 特效模擬（不碰 three，Node 可測）。座標用地板座標 (x, z)，高度 h = 離地 px（向上為正）。
  BA.carFxSim = function (seed0) {
    var seed = (seed0 >>> 0) || 1;
    var rnd = function () { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) % 100000) / 100000; };
    var rr = function (a, b) { return a + (b - a) * rnd(); };
    var S = {
      smoke: [], sparks: [], rings: [], flashes: [], trail: [[], []], skids: [[], []],
      lastLen: 600, acc: 0, t: 0, trailAcc: 0, skidAcc: 0,
      cloud: [], lanes: {}, sup: {}, bacc: 0,   // 煙雲：sprite、每軌狀態 { id, x, z, alpha, fade }、剛吹散還不能重生的軌
    };

    // 車身座標 (lx, lz)（px）→ 地板 (x, z)
    function toFloor(car, lx, lz) {
      var c = Math.cos(car.ang), s = Math.sin(car.ang);
      return [car.x + lx * c - lz * s, car.z + lx * s + lz * c];
    }
    function cap(arr, n) { while (arr.length > n) arr.shift(); }

    function puff(x, h, z, vx, vh, vz, L, life, thick) {
      var k = thick || 1;
      S.smoke.push({ x: x, h: h, z: z, vx: vx, vh: vh, vz: vz, age: 0, life: life, size: 0.4 * U * L * rr(0.8, 1.2) * k,
        grow: 1.5 * U * L * rr(0.7, 1.1) * k, tint: rnd(), rot: rr(0, 6.283) });
      if (thick) S.smoke[S.smoke.length - 1].thick = thick;   // 燒胎煙：更大、更濃（用到才設）
      cap(S.smoke, SMOKE_MAX);
    }

    // geom：模型的後輪與尾燈位置（BA.carLights；省略 = 跑車）
    function step(car, dt, geom) {
      dt = clamp(+dt || 0, 0, 0.1);
      if (dt === 0) return;
      S.t += dt;
      var i, k, p;
      for (i = S.smoke.length - 1; i >= 0; i--) {
        p = S.smoke[i]; p.age += dt;
        if (p.age >= p.life) { S.smoke.splice(i, 1); continue; }
        p.x += p.vx * dt; p.h += p.vh * dt; p.z += p.vz * dt; p.size += p.grow * dt;
        p.vx *= Math.max(0, 1 - 1.2 * dt); p.vz *= Math.max(0, 1 - 1.2 * dt);
      }
      for (i = S.sparks.length - 1; i >= 0; i--) {
        p = S.sparks[i]; p.age += dt;
        if (p.age >= p.life) { S.sparks.splice(i, 1); continue; }
        p.px = p.x; p.ph = p.h; p.pz = p.z;
        p.vh -= p.g * dt;
        p.x += p.vx * dt; p.h += p.vh * dt; p.z += p.vz * dt;
        if (p.h < 0) { p.h = -p.h * 0.3; p.vh = -p.vh * 0.32; p.vx *= 0.6; p.vz *= 0.6; } // 落地彈一下
      }
      for (i = S.rings.length - 1; i >= 0; i--) { S.rings[i].age += dt; if (S.rings[i].age >= S.rings[i].life) S.rings.splice(i, 1); }
      for (i = S.flashes.length - 1; i >= 0; i--) { S.flashes[i].age += dt; if (S.flashes[i].age >= S.flashes[i].life) S.flashes.splice(i, 1); }
      for (k = 0; k < 2; k++) {
        var sk = S.skids[k];
        for (i = 0; i < sk.length; i++) sk[i].age += dt;
        while (sk.length && sk[0].age > SKID_LIFE) sk.shift();
        var tr = S.trail[k];
        for (i = 0; i < tr.length; i++) tr[i].age += dt;
        while (tr.length && tr[tr.length - 1].age > TRAIL_LIFE) tr.pop();
      }
      if (!car) return;

      var L = car.len; S.lastLen = L;
      var aslip = Math.abs(car.slip || 0);
      var TL = geom ? geom.tail : TAIL, RX = geom ? geom.rear.x : REAR_WHEEL_X, WZ = geom ? geom.rear.z : WHEEL_Z;
      // 尾燈光帶（左右各一條）：trail[0] 永遠是目前的尾燈位置；每隔 TRAIL_DT 秒把它「留下」成一個取樣點。
      // 以時間取樣，光帶長度與幀率無關（120Hz 螢幕不會把新點擠掉）。
      S.trailAcc += dt;
      var commit = S.trail[0].length === 0 || S.trailAcc >= TRAIL_DT;
      if (commit) S.trailAcc = Math.max(0, Math.min(S.trailAcc - TRAIL_DT, TRAIL_DT));
      for (k = 0; k < 2; k++) {
        var tz = (k ? 1 : -1) * TL.z * L, f = toFloor(car, TL.x * L, tz), trk = S.trail[k];
        if (commit || !trk.length) trk.unshift({ x: f[0], h: TL.y * L, z: f[1], age: 0 });
        else { trk[0].x = f[0]; trk[0].h = TL.y * L; trk[0].z = f[1]; trk[0].age = 0; }
        while (trk.length > TRAIL_N) trk.pop();
      }
      // 甩尾：後輪冒煙、留胎痕（煙量隨甩尾角度）
      if (aslip > 0.2) {
        var out = (car.slip > 0 ? -1 : 1);       // 彎外側（車身座標的 z 方向）
        var rate = 34 * clamp(0.35 + (aslip - 0.2) * 1.6, 0, 1.4) * clamp(car.smoke || 1, 0, 3);  // 每輪每秒（smoke：挑釁甩尾加大煙量）
        S.acc += rate * dt;
        while (S.acc >= 1) {
          S.acc -= 1;
          for (k = 0; k < 2; k++) {
            var w = toFloor(car, RX * L + rr(-0.03, 0.03) * L, (k ? 1 : -1) * WZ * L);
            var o = toFloor({ x: 0, z: 0, ang: car.ang }, rr(-0.6, -0.1) * U * L, out * rr(0.2, 0.9) * U * L);
            puff(w[0], 0.04 * L, w[1], o[0] + rr(-0.5, 0.5) * U * L, rr(0.15, 0.45) * U * L, o[1] + rr(-0.5, 0.5) * U * L, L, rr(1.2, 1.7));
          }
        }
        // 胎痕：每隔 SKID_DT 秒取一點（與幀率無關），1.6 秒淡出
        S.skidAcc += dt;
        if (S.skidAcc >= SKID_DT || !S.skids[0].length) {
          S.skidAcc = Math.max(0, Math.min(S.skidAcc - SKID_DT, SKID_DT));
          for (k = 0; k < 2; k++) {
            var wz = (k ? 1 : -1) * WZ * L, g = toFloor(car, RX * L, wz), sk2 = S.skids[k];
            var last = sk2[sk2.length - 1];
            sk2.push({ x: g[0], z: g[1], age: 0, br: !last || last.age > 0.12, a: clamp((aslip - 0.2) * 2.5, 0.25, 1) });
            cap(sk2, SKID_MAX);
          }
        }
      } else { S.acc = 0; S.skidAcc = SKID_DT; }
      // 燒胎（悍馬）：後輪噴大團濃煙，往車尾方向噴出、再往 −z（牌堆方向）飄；burn = 0 時不取亂數（跑車的序列不變）
      var burn = clamp(+car.burn || 0, 0, 1);
      if (burn > 0) {
        // 有 ph（悍馬）時跟著催油一陣陣：催油那一下煙更濃、平均速率不變；沒有 ph 時不脈動
        var rv = typeof car.ph === 'number' ? BA.hummerRevEnv(car.ph) : 0;
        S.bacc += BURN_RATE * burn * (rv ? rv * rv / BURN_PULSE_MEAN : 1) * dt;
        while (S.bacc >= 1) {
          S.bacc -= 1;
          for (k = 0; k < 2; k++) {
            var bw = toFloor(car, RX * L + rr(-0.04, 0.04) * L, (k ? 1 : -1) * WZ * L);
            var bk = toFloor({ x: 0, z: 0, ang: car.ang }, -rr(1.6, 3.2) * U * L, rr(-0.3, 0.3) * U * L);   // 往車尾噴
            puff(bw[0], 0.04 * L, bw[1], bk[0], rr(0.1, 0.35) * U * L, bk[1] - rr(0.4, 0.9) * U * L, L, rr(1.8, 2.6), 1.6);
          }
        }
      } else S.bacc = 0;
    }

    // 煙雲（每幀依清單維持）：list = [{ id, x, z, alpha, gap? }]（軌道地板點、0～1；gap：牌堆底緣離地 px，可省略 = 0，
    // 有給時煙雲的高度 0～PILE_H 從牌堆底緣算起，剛好蓋住牌面）。新的軌一次長出 CLOUD_PER_LANE 顆（總數到上限就不長）；
    // 位置跟著軌道走（REVERSE 等換位置時一起移動）；清單裡沒有的軌 CLOUD_FADE 秒內淡掉。dt = 0（暫停）什麼都不動、不取亂數。
    function clouds(list, dt) {
      dt = clamp(+dt || 0, 0, 0.1);
      if (dt === 0) return;
      list = list || [];
      var seen = {}, i, j, id, c;
      for (i = 0; i < list.length; i++) {
        var q = list[i]; seen[q.id] = 1;
        if (S.sup[q.id]) continue;
        var ln = S.lanes[q.id];
        if (!ln) {
          if (S.cloud.length + CLOUD_PER_LANE > CLOUD_MAX) continue;
          ln = S.lanes[q.id] = { id: q.id, x: q.x, z: q.z, alpha: 0, fade: 1 };
          for (j = 0; j < CLOUD_PER_LANE; j++) {
            var ox = rr(-0.4, 0.4) * PILE_W, oz = rr(40, 90);
            S.cloud.push({ id: q.id, ox: ox, oz: oz, x: q.x + ox, h: rr(0, PILE_H), z: q.z + oz, size: PILE_W * rr(0.9, 1.4),
              rot: rr(0, 6.283), spin: rr(-0.25, 0.25), tint: rnd(), ph: rr(0, 6.283), age: 0, blown: false, g: 0 });
          }
        }
        ln.x = q.x; ln.z = q.z; ln.alpha = clamp(+q.alpha || 0, 0, 1); ln.fade = 1; ln.gap = +q.gap || 0;
      }
      for (id in S.sup) if (!seen[id]) delete S.sup[id];
      for (id in S.lanes) if (!seen[id]) { S.lanes[id].fade -= dt / CLOUD_FADE; if (S.lanes[id].fade <= 1e-9) delete S.lanes[id]; }
      for (i = S.cloud.length - 1; i >= 0; i--) {
        c = S.cloud[i]; c.age += dt; c.rot += c.spin * dt;
        if (c.blown) {
          if (c.age >= c.life) { S.cloud.splice(i, 1); continue; }
          c.x += c.vx * dt; c.h += c.vh * dt; c.z += c.vz * dt; c.size += 1.2 * PILE_W * dt;
          continue;
        }
        var lc = S.lanes[c.id];
        if (!lc) { S.cloud.splice(i, 1); continue; }
        c.x = lc.x + c.ox + 5 * Math.sin(c.ph + 0.8 * c.age); c.z = lc.z + c.oz; c.g = lc.gap || 0;   // 慢慢飄動
      }
    }
    // 吹散：那一軌的煙雲往外（徑向）以 BLOW_V 飛散、BLOW_LIFE 秒後移除；吹散後那一軌要先離開清單一次才會重新長煙
    function blow(id) {
      var ln = S.lanes[id];
      if (!ln) return;
      var a0 = ln.alpha * ln.fade;
      S.cloud.forEach(function (c) {
        if (c.id !== id || c.blown) return;
        var dx = c.ox, dz = c.oz, dh = 0.35 * (c.h - PILE_H / 2), n = Math.hypot(dx, dh, dz) || 1;
        c.blown = true; c.age = 0; c.life = BLOW_LIFE; c.a0 = a0;
        c.vx = dx / n * BLOW_V; c.vh = dh / n * BLOW_V; c.vz = dz / n * BLOW_V;
      });
      delete S.lanes[id]; S.sup[id] = 1;
    }
    function lanes() {
      var out = [];
      for (var id in S.lanes) {
        var n = 0, ln = S.lanes[id];
        S.cloud.forEach(function (c) { if (c.id === id && !c.blown) n++; });
        out.push({ id: id, x: ln.x, z: ln.z, n: n });
      }
      return out;
    }

    // 撞擊：dir = 車行進方向（弧度，同 ang）。hit：火花 26 顆＋大衝擊波＋地面閃光＋一團煙；否則只有小衝擊波。
    function impact(x, z, dir, hit) {
      var L = S.lastLen, c = Math.cos(dir || 0), s = Math.sin(dir || 0), i;
      S.rings.push({ x: x, z: z, age: 0, life: hit ? 0.45 : 0.32, r0: 0.18 * L, r1: hit ? 0.8 * L : 0.4 * L, hit: !!hit });
      cap(S.rings, RING_MAX);
      if (!hit) return;
      S.flashes.push({ x: x, z: z, age: 0, life: 0.35, r: 0.9 * L });
      cap(S.flashes, FLASH_MAX);
      for (i = 0; i < 26; i++) {
        var sp = rr(0.6, 1.2);
        S.sparks.push({ x: x, h: rr(0.02, 0.12) * L, z: z, px: x, ph: 0, pz: z,
          vx: (rr(-5, 5) + c * 8 * sp) * U * L, vh: rr(2, 9) * U * L, vz: (rr(-5, 5) + s * 8 * sp) * U * L,
          g: 18 * U * L, age: 0, life: rr(0.45, 0.85), hot: rnd() });
        cap(S.sparks, SPARK_MAX);
      }
      for (i = 0; i < 6; i++) puff(x + rr(-0.1, 0.1) * L, 0.05 * L, z + rr(-0.1, 0.1) * L, rr(-1, 1) * U * L, rr(0.5, 1.5) * U * L, rr(-1, 1) * U * L, L, rr(0.8, 1.3));
    }

    function counts() {
      return { smoke: S.smoke.length, sparks: S.sparks.length, rings: S.rings.length, flashes: S.flashes.length,
        trail: Math.max(S.trail[0].length, S.trail[1].length), skids: S.skids[0].length + S.skids[1].length, clouds: S.cloud.length };
    }
    function alive() { var c = counts(); return !!(c.smoke || c.sparks || c.rings || c.flashes || c.trail || c.skids || c.clouds); }
    function clear() {
      S.smoke.length = 0; S.sparks.length = 0; S.rings.length = 0; S.flashes.length = 0;
      S.trail[0].length = 0; S.trail[1].length = 0; S.skids[0].length = 0; S.skids[1].length = 0;
      S.acc = 0; S.t = 0; S.trailAcc = 0; S.skidAcc = 0; seed = (seed0 >>> 0) || 1;
      S.cloud.length = 0; S.bacc = 0;
      for (var id in S.lanes) delete S.lanes[id];
      for (id in S.sup) delete S.sup[id];
    }
    function snapshot() { return { smoke: S.smoke, sparks: S.sparks, rings: S.rings, flashes: S.flashes, trail: S.trail, skids: S.skids, cloud: S.cloud, lanes: S.lanes, seed: seed }; }

    return { step: step, impact: impact, counts: counts, alive: alive, clear: clear, snapshot: snapshot, clouds: clouds, blow: blow, lanes: lanes,
      smoke: S.smoke, sparks: S.sparks, rings: S.rings, flashes: S.flashes, trail: S.trail, skids: S.skids, cloud: S.cloud, cloudLanes: S.lanes };
  };

  // ---------------------------------------------------------------------------------------------
  // 模型解碼：base64 → typed arrays（見 assets/models/car-predator.js 檔頭）
  function b64(s) {
    if (typeof atob === 'function') { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
    var B = Buffer.from(s, 'base64'); return new Uint8Array(B.buffer, B.byteOffset, B.length);
  }
  function decodeModel(M) {
    var pb = b64(M.pos), nb = b64(M.nrm), ub = b64(M.uv), ib = b64(M.idx);
    var pv = new DataView(pb.buffer, pb.byteOffset, pb.length), uv = new DataView(ub.buffer, ub.byteOffset, ub.length), iv = new DataView(ib.buffer, ib.byteOffset, ib.length);
    var n = pb.length / 6, s = 0.5 * Math.max(M.size[0], M.size[1], M.size[2]) / 32767, i;
    var pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), tex = new Float32Array(n * 2), idx = new Uint16Array(ib.length / 2);
    for (i = 0; i < n * 3; i++) pos[i] = pv.getInt16(i * 2, true) * s;
    var ns = new Int8Array(nb.buffer, nb.byteOffset, nb.length);
    for (i = 0; i < n * 3; i++) nrm[i] = ns[i] / 127;
    for (i = 0; i < n * 2; i++) tex[i] = uv.getUint16(i * 2, true) / 65535;
    for (i = 0; i < idx.length; i++) idx[i] = iv.getUint16(i * 2, true);
    return { pos: pos, nrm: nrm, uv: tex, idx: idx };
  }

  // 霓虹城市的環境貼圖（equirect，程式繪製）：上方暗藍、地平線一圈青／洋紅色帶，加幾塊亮招牌讓車殼有清楚的高光。
  function neonEquirect(rnd) {
    var c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    var g = c.getContext('2d'), W = 1024, H = 512, i;
    var sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#04060d'); sky.addColorStop(0.36, '#0b1430'); sky.addColorStop(0.49, '#1b1440');
    sky.addColorStop(0.52, '#0a0612'); sky.addColorStop(1, '#020203');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // 地平線色帶：青、洋紅交替
    var cols = ['rgba(40,230,255,', 'rgba(255,50,170,'];
    for (i = 0; i < 8; i++) {
      var x0 = i * W / 8, gr = g.createLinearGradient(0, H * 0.40, 0, H * 0.53);
      gr.addColorStop(0, cols[i % 2] + '0)'); gr.addColorStop(0.75, cols[i % 2] + '0.55)'); gr.addColorStop(1, cols[i % 2] + '0)');
      g.fillStyle = gr; g.fillRect(x0, H * 0.40, W / 8 + 1, H * 0.13);
    }
    // 招牌：小塊高亮矩形
    var signs = ['#5ff4ff', '#ff4fc0', '#ffffff', '#8a6bff', '#ff3a6a', '#40ffd0'];
    for (i = 0; i < 26; i++) {
      var w = 10 + rnd() * 50, h = 4 + rnd() * 16, x = rnd() * W, y = H * (0.18 + rnd() * 0.28);
      g.globalAlpha = 0.7 + rnd() * 0.3; g.fillStyle = signs[i % signs.length]; g.fillRect(x, y, w, h);
    }
    // 頭頂兩條長燈管（車頂的長條高光）
    g.globalAlpha = 0.9; g.fillStyle = '#9ff6ff'; g.fillRect(0, H * 0.10, W * 0.42, 5);
    g.fillStyle = '#ff7ad0'; g.fillRect(W * 0.5, H * 0.13, W * 0.4, 5);
    g.globalAlpha = 1;
    return c;
  }

  function radialTex(THREE, stops, size) {
    var c = document.createElement('canvas'); c.width = c.height = size || 128;
    var g = c.getContext('2d'), r = c.width / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
    for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
    g.fillStyle = gr; g.fillRect(0, 0, c.width, c.width);
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  // ---------------------------------------------------------------------------------------------
  // o: { canvas, THREE, model（BA.carModels.PREDATOR）, reduced() }。失敗回 null，不拋錯。
  BA.createSceneCar3d = function (o) {
    o = o || {};
    try { if (o.reduced && o.reduced()) return null; } catch (e) { return null; }
    var THREE = o.THREE, M = o.model, canvas = o.canvas;
    if (!THREE || typeof THREE.WebGLRenderer !== 'function' || !M || !M.pos || !canvas || typeof canvas.getContext !== 'function') return null;
    var floor = BA.sceneFloor;
    if (!floor || !floor.matrices) return null;
    var isMobile = (typeof navigator !== 'undefined' && (navigator.maxTouchPoints > 1 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)));
    var renderer, gl;
    try {
      gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
      if (!gl) return null;
      renderer = new THREE.WebGLRenderer({ canvas: canvas, context: gl, alpha: true, antialias: true });
      canvas.style.visibility = 'hidden';
    } catch (e) {
      try { console.warn('[sceneCar3d] WebGL 失敗，退回 2D：', e && e.message || e); } catch (e2) { /* 無 console */ }
      return null;
    }
    try { return build(); } catch (e) {
      try { console.warn('[sceneCar3d] 建立失敗，退回 2D：', e && e.message || e); } catch (e2) { /* 無 console */ }
      try { renderer.dispose(); } catch (e3) { /* 略 */ }
      return null;
    }

    function build() {
      var V3 = THREE.Vector3;
      renderer.setClearColor(0x000000, 0);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      var dprCap = isMobile ? 1.0 : 1.5;

      var envSeed = 0x2f6e2b1;
      var envRnd = function () { envSeed ^= envSeed << 13; envSeed ^= envSeed >>> 17; envSeed ^= envSeed << 5; return ((envSeed >>> 0) % 100000) / 100000; };
      var sim = BA.carFxSim(0x9e3779b9);
      var scene = new THREE.Scene();
      var disposables = [];
      function keep(x) { disposables.push(x); return x; }

      // 相機：矩陣每幀由 BA.sceneFloor.matrices(st) 寫入（W 的 y 翻轉放在 view 右側）
      var camera = new THREE.PerspectiveCamera();
      camera.matrixAutoUpdate = false; camera.matrixWorldAutoUpdate = false;
      var FY = new THREE.Matrix4().makeScale(1, -1, 1);

      // 環境反射
      var envTex = keep(new THREE.CanvasTexture(neonEquirect(envRnd)));
      envTex.mapping = THREE.EquirectangularReflectionMapping; envTex.colorSpace = THREE.SRGBColorSpace;
      var pmrem = new THREE.PMREMGenerator(renderer);
      var envRT = pmrem.fromEquirectangular(envTex); pmrem.dispose();
      scene.environment = envRT.texture;
      scene.environmentIntensity = 1.0;

      // 燈：冷色天光＋從鏡頭上方打下的主光＋兩盞霓虹邊光（跟著車走）
      scene.add(new THREE.HemisphereLight(0x5a7cb0, 0x0a0614, 0.55));
      var key = new THREE.DirectionalLight(0xbfe0ff, 1.1); key.position.set(-0.4, 1, 0.8); scene.add(key); scene.add(key.target);
      var neonA = new THREE.PointLight(0xff2fa0, 0, 0, 1.6), neonB = new THREE.PointLight(0x20d8ff, 0, 0, 1.6);
      scene.add(neonA, neonB);

      // 透明的地板深度面：讓光束、火花、煙被 CSS 地板「擋住」（不畫顏色，只寫深度）
      var depthFloor = new THREE.Mesh(keep(new THREE.PlaneGeometry(20000, 20000)), keep(new THREE.MeshBasicMaterial({ colorWrite: false })));
      depthFloor.rotation.x = -Math.PI / 2; depthFloor.position.y = -FLOOR_Y; depthFloor.renderOrder = -1;
      scene.add(depthFloor);

      // 牌堆遮擋板：玩家側每個有牌的牌堆一塊（同 .pile：132×184，以軌道中心套 rotateY），只寫深度、不寫顏色，
      // 先於車與特效畫（renderOrder −1），車開到牌堆後方時就被牌擋住。由 setOccluders 每幀更新。
      var occMat = keep(new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }));
      var occGeo = keep(new THREE.PlaneGeometry(1, 1));
      var occluders = [];   // [{ mesh, id }]
      function setOccluders(list) {
        list = list || [];
        while (occluders.length < list.length) { var om = new THREE.Mesh(occGeo, occMat); om.renderOrder = -1; om.visible = false; scene.add(om); occluders.push({ mesh: om, id: null }); }
        for (var i = 0; i < occluders.length; i++) {
          var oc = occluders[i], q = list[i];
          if (!q) { oc.mesh.visible = false; oc.id = null; continue; }
          oc.id = q.id; oc.mesh.visible = true;
          oc.mesh.position.set(q.x, -q.y, q.z);          // 世界 W = (x, −y, z)
          oc.mesh.rotation.set(0, q.ry || 0, 0);          // CSS rotateY(ry) 與 three 的 rotation.y 同號（y 翻轉不影響繞 y 軸）
          oc.mesh.scale.set(q.w, q.h, 1);
        }
      }

      // ---- 車（載具模型登錄：createSceneCar3d 的 model 是 'car'；addModel 可再加，例如 'smoke' = 悍馬）----
      // 每個模型各自的 geometry 與貼圖；材質、燈、特效共用。setVehicle 切換。
      var models = {}, cur = 'car';
      function makeModel(Mx, lights) {
        var Dx = decodeModel(Mx);
        var g = keep(new THREE.BufferGeometry());
        g.setAttribute('position', new THREE.BufferAttribute(Dx.pos, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(Dx.nrm, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(Dx.uv, 2));
        g.setIndex(new THREE.BufferAttribute(Dx.idx, 1));
        g.computeBoundingSphere();
        var im = new Image(), t = keep(new THREE.Texture(im)), m = { D: Dx, geo: g, tex: t, ready: false, G: lights };
        t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
        im.onload = function () { t.needsUpdate = true; m.ready = true; };
        im.src = Mx.tex;
        return m;
      }
      models.car = makeModel(M, BA.carLights(null));
      var D = models.car.D, geo = models.car.geo, carTex = models.car.tex, G = models.car.G;
      var carMat = keep(new THREE.MeshStandardMaterial({ map: carTex, metalness: 0.75, roughness: 0.3, envMapIntensity: 1.35 }));

      var carRoot = new THREE.Group();     // 地板上的位置與航向
      var lean = new THREE.Group();        // 側傾
      var unit = new THREE.Group();        // 等比縮放：模型單位（車長 1）
      var ground = new THREE.Group();      // 地面貼片：只跟位置、航向與縮放，不側傾、不抬高（永遠貼在地板上）
      carRoot.add(lean); lean.add(unit); carRoot.add(ground); scene.add(carRoot);
      var carMesh = new THREE.Mesh(geo, carMat); unit.add(carMesh);
      carRoot.visible = false;

      // 車燈光束：加算混色的錐，沿長度衰減，邊緣（掠射角）淡出
      var beamLen = 11 * U, beamRad = 1.6 * U;
      function beam() {
        var g = new THREE.ConeGeometry(beamRad, beamLen, 32, 1, true);
        g.translate(0, -beamLen / 2, 0); g.rotateZ(Math.PI / 2);        // 錐尖在原點，往 +X 張開
        keep(g);
        var m = keep(new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
          uniforms: { c: { value: new THREE.Color(0xbfefff) }, op: { value: 0 }, len: { value: beamLen }, fy: { value: -FLOOR_Y }, soft: { value: 20 } },
          vertexShader: 'varying float d; varying float vh; varying vec3 vN; varying vec3 vV; uniform float len; uniform float fy;' +
            'void main(){ d = position.x/len; vh = (modelMatrix*vec4(position,1.)).y - fy; vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
          fragmentShader: 'varying float d; varying float vh; varying vec3 vN; varying vec3 vV; uniform vec3 c; uniform float op; uniform float soft;' +
            'void main(){ float e = abs(dot(normalize(vN), normalize(vV))); float a = pow(1.-clamp(d,0.,1.),2.2)*smoothstep(0.,.04,d)*op*pow(e,1.5)*smoothstep(0.,soft,vh);' +
            ' gl_FragColor = vec4(c*a, a*.35); }',
        }));
        m.premultipliedAlpha = true;
        var mesh = new THREE.Mesh(g, m); mesh.renderOrder = 3;
        return mesh;
      }
      var beams = [beam(), beam()];
      beams.forEach(function (b, i) { b.position.set(HEAD.x, HEAD.y, (i ? 1 : -1) * HEAD.z); b.rotation.z = -0.03; b.rotation.y = (i ? -1 : 1) * 0.04; b.scale.set(1, 0.45, 1); unit.add(b); });

      // 地面光暈：車頭前的光池、車底的青色霓虹
      var glowTex = keep(radialTex(THREE, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]));
      function floorDecal(color, opacity) {
        var m = keep(new THREE.MeshBasicMaterial({ map: glowTex, color: color, transparent: true, opacity: opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
        var mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), m); mesh.rotation.x = -Math.PI / 2;
        return mesh;
      }
      // 接觸陰影：車底一片暗影，讓車「壓」在地板上
      var shadow = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({ map: glowTex, color: 0x000000, transparent: true, opacity: 0.85, depthWrite: false })));
      shadow.rotation.x = -Math.PI / 2; shadow.position.set(-0.02, 0.001, 0); shadow.scale.set(1.22, 0.62, 1); shadow.renderOrder = 1; ground.add(shadow);
      var pool = floorDecal(0x9feaff, 0); pool.renderOrder = 2; pool.position.set(0.95, 0.002, 0); pool.scale.set(1.5, 0.75, 1); ground.add(pool);
      var under = floorDecal(0x22e0ff, 0.6); under.position.set(0, 0.002, 0); under.scale.set(1.45, 0.95, 1); under.renderOrder = 2; ground.add(under);
      var tailPool = floorDecal(0xff1a30, 0.4); tailPool.renderOrder = 2; tailPool.position.set(-0.6, 0.002, 0); tailPool.scale.set(0.55, 0.6, 1); ground.add(tailPool);

      // 燈頭光點（假 bloom）
      var flareTex = keep(radialTex(THREE, [[0, 'rgba(255,255,255,1)'], [0.12, 'rgba(255,255,255,.9)'], [0.3, 'rgba(255,255,255,.25)'], [1, 'rgba(255,255,255,0)']]));
      function flare(color) {
        var s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: flareTex, color: color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
        s.renderOrder = 4; return s;
      }
      var headFlares = [flare(0xdff8ff), flare(0xdff8ff)], tailFlares = [flare(0xff2030), flare(0xff2030)];
      headFlares.forEach(function (s, i) { s.position.set(HEAD.x + 0.03, HEAD.y, (i ? 1 : -1) * HEAD.z); unit.add(s); });
      tailFlares.forEach(function (s, i) { s.position.set(TAIL.x - 0.03, TAIL.y, (i ? 1 : -1) * TAIL.z); unit.add(s); });
      // 尾燈燈條：車尾一條橫向的紅色細光帶（朝 −X）
      var tailBar = new THREE.Mesh(keep(new THREE.PlaneGeometry(TAIL.z * 2.25, 0.011)), keep(new THREE.MeshBasicMaterial({ color: 0xff2238, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
      tailBar.rotation.y = -Math.PI / 2; tailBar.position.set(TAIL.x - 0.018, TAIL.y, 0); tailBar.renderOrder = 4; unit.add(tailBar);

      // ---- 尾燈光帶：兩條直立細帶（每點 3 個頂點：上緣、中心、下緣），中心亮、邊緣淡 ----
      var trailGeo = keep(new THREE.BufferGeometry());
      var tPos = new Float32Array(2 * TRAIL_N * 3 * 3), tA = new Float32Array(2 * TRAIL_N * 3), tE = new Float32Array(2 * TRAIL_N * 3);
      var tIdx = [];
      for (var side = 0; side < 2; side++) for (var ti = 0; ti < TRAIL_N; ti++) {
        var base = (side * TRAIL_N + ti) * 3;
        tE[base] = 0; tE[base + 1] = 1; tE[base + 2] = 0;
        if (ti < TRAIL_N - 1) { var a0 = base, b0 = base + 3; tIdx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0, a0 + 1, a0 + 2, b0 + 1, a0 + 2, b0 + 2, b0 + 1); }
      }
      trailGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
      trailGeo.setAttribute('a', new THREE.BufferAttribute(tA, 1));
      trailGeo.setAttribute('e', new THREE.BufferAttribute(tE, 1));
      trailGeo.setIndex(tIdx);
      var trailMat = keep(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: 'attribute float a; attribute float e; varying float va; varying float ve; void main(){ va=a; ve=e; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying float va; varying float ve; void main(){ float k = va*pow(ve,1.6); vec3 c = mix(vec3(1.,.06,.1), vec3(1.,.55,.5), pow(ve,6.)*va); gl_FragColor = vec4(c*k*1.5, k*.35); }',
      }));
      trailMat.premultipliedAlpha = true;
      var trail = new THREE.Mesh(trailGeo, trailMat); trail.frustumCulled = false; trail.renderOrder = 3; scene.add(trail);

      // ---- 胎痕：每個後輪一條地面細帶 ----
      var skidMeshes = [0, 1].map(function () {
        var g = keep(new THREE.BufferGeometry());
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SKID_MAX * 2 * 3), 3));
        g.setAttribute('a', new THREE.BufferAttribute(new Float32Array(SKID_MAX * 2), 1));
        g.setIndex(new THREE.BufferAttribute(new Uint16Array((SKID_MAX - 1) * 6), 1));
        var m = keep(new THREE.ShaderMaterial({
          transparent: true, depthWrite: false,
          vertexShader: 'attribute float a; varying float va; void main(){ va=a; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader: 'varying float va; void main(){ gl_FragColor = vec4(.015,.015,.025, va); }',
        }));
        var mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1; scene.add(mesh);
        return mesh;
      });

      // ---- 煙：Sprite 池 ----
      var smokeTex = keep(radialTex(THREE, [[0, 'rgba(255,255,255,.85)'], [0.45, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']], 64));
      var smokeCols = [new THREE.Color(0x8aa6c0), new THREE.Color(0xb08ac8), new THREE.Color(0x7cc6d6)];
      var smokeSprites = [];
      for (var si = 0; si < SMOKE_MAX; si++) {
        var sm = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: smokeTex, color: 0x8aa6c0, transparent: true, depthWrite: false, opacity: 0, side: THREE.DoubleSide })));
        sm.visible = false; sm.renderOrder = 2; scene.add(sm); smokeSprites.push(sm);
      }
      // 煙雲（悍馬燻煙）：同一張煙貼圖與顏色，大顆、停在牌堆前方
      var cloudSprites = [];
      for (var ci = 0; ci < CLOUD_MAX; ci++) {
        var cs = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: smokeTex, color: 0x8aa6c0, transparent: true, depthWrite: false, opacity: 0, side: THREE.DoubleSide })));
        cs.visible = false; cs.renderOrder = 2; scene.add(cs); cloudSprites.push(cs);
      }

      // ---- 火花：光點（Points）＋拖尾（LineSegments），共用一個池 ----
      var SPK = 6, spPos = new Float32Array(SPARK_MAX * SPK * 3), spA = new Float32Array(SPARK_MAX * SPK);
      var sparkGeo = keep(new THREE.BufferGeometry());
      sparkGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
      sparkGeo.setAttribute('a', new THREE.BufferAttribute(spA, 1));
      var sparkMat = keep(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { size: { value: 10 }, halfH: { value: 400 } },
        vertexShader: 'attribute float a; varying float va; uniform float size; uniform float halfH; void main(){ va=a; vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;' +
          ' gl_PointSize = max(1.5, size*abs(projectionMatrix[1][1])*halfH/gl_Position.w*(.5+.5*a)); }',
        fragmentShader: 'varying float va; void main(){ vec2 q = gl_PointCoord*2.-1.; float r = dot(q,q); if (r>1.) discard; float k = (1.-r); k*=k;' +
          ' vec3 c = mix(vec3(1.,.45,.12), vec3(1.,.95,.75), k*va); gl_FragColor = vec4(c*k*va*1.6, k*va*.3); }',
      }));
      sparkMat.premultipliedAlpha = true;
      var sparkPts = new THREE.Points(sparkGeo, sparkMat); sparkPts.frustumCulled = false; sparkPts.renderOrder = 5; scene.add(sparkPts);
      var stPos = new Float32Array(SPARK_MAX * 6), stA = new Float32Array(SPARK_MAX * 2);
      var streakGeo = keep(new THREE.BufferGeometry());
      streakGeo.setAttribute('position', new THREE.BufferAttribute(stPos, 3));
      streakGeo.setAttribute('a', new THREE.BufferAttribute(stA, 1));
      var streakMat = keep(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: 'attribute float a; varying float va; void main(){ va=a; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying float va; void main(){ gl_FragColor = vec4(vec3(1.,.7,.3)*va*1.4, va*.3); }',
      }));
      streakMat.premultipliedAlpha = true;
      var streaks = new THREE.LineSegments(streakGeo, streakMat); streaks.frustumCulled = false; streaks.renderOrder = 5; scene.add(streaks);

      // ---- 衝擊波圓環、地面閃光 ----
      var ringGeo = keep(new THREE.RingGeometry(0.92, 1, 96));
      var rings = [];
      for (var ri = 0; ri < RING_MAX; ri++) {
        var rm = new THREE.Mesh(ringGeo, keep(new THREE.MeshBasicMaterial({ color: 0x66ffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
        rm.rotation.x = -Math.PI / 2; rm.visible = false; rm.renderOrder = 2; scene.add(rm); rings.push(rm);
      }
      var flashes = [];
      for (var fi = 0; fi < FLASH_MAX; fi++) { var fm = floorDecal(0xffe6c0, 0); fm.visible = false; fm.renderOrder = 2; scene.add(fm); flashes.push(fm); }

      var W = 1, H = 1, dprNow = 1, frames = 0, lastCar = null;
      var tmpV = new V3();
      function curLen() { return lastCar ? lastCar.len : 600; }

      function resize(w, h, dpr) {
        W = Math.max(1, w | 0); H = Math.max(1, h | 0);
        dprNow = Math.min(dpr || 1, dprCap);
        renderer.setPixelRatio(dprNow);
        renderer.setSize(W, H, true);
      }

      function setCamera(st) {
        var m = floor.matrices(st);
        camera.matrixWorldInverse.fromArray(m.view).multiply(FY);
        camera.matrixWorld.copy(camera.matrixWorldInverse).invert();
        camera.matrix.copy(camera.matrixWorld);
        camera.projectionMatrix.fromArray(m.proj);
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }

      var carAlpha = 1, trailK = 1;   // trailK：尾燈光帶整體亮度（跟著車燈；結尾淡出時光帶一起消失，不會留一條沒有車的紅線）
      var hpState = null;   // 悍馬姿態的彈簧狀態（BA.hummerPose；clear() 歸零）
      function placeCar(car, dt) {
        var L = car.len;
        // 車身不透明度（預告開頭在霧裡淡入、結尾淡出）：< 1 時改成透明材質（切換要 needsUpdate）
        var al = clamp(car.alpha == null ? 1 : car.alpha, 0, 1), tr = al < 0.999;
        if (tr !== carMat.transparent) { carMat.transparent = tr; carMat.needsUpdate = true; }
        carMat.opacity = al; carAlpha = al;
        if (cur === 'car') {
          carRoot.position.set(car.x, -FLOOR_Y, car.z);
          carRoot.rotation.set(0, -car.ang, 0);
          var pose = BA.carPose(car, G.halfW);
          lean.rotation.set(-pose.lean, 0, 0); lean.position.set(0, pose.lift, 0);
        } else {
          // 悍馬（設計 §8）：彈簧—阻尼姿態（俯仰 rotateZ、側傾 rotateX）；燒胎時車尾以前輪為軸左右甩（yawJitter）
          var hp = BA.hummerPose(hpState, { al: car.al, at: car.at, burn: car.burn, phase: car.ph, len: L }, dt);
          hpState = hp.state;
          api.stats.pose = { pitch: hp.pitch, roll: hp.roll, lift: hp.lift, yaw: hp.yawJitter };   // 除錯／測試用：目前悍馬姿態
          var ya = car.ang + hp.yawJitter, wx = BA.HUMMER_WHEEL_X * L;
          carRoot.position.set(car.x + wx * (Math.cos(car.ang) - Math.cos(ya)), -FLOOR_Y, car.z + wx * (Math.sin(car.ang) - Math.sin(ya)));
          carRoot.rotation.set(0, -ya, 0);
          lean.rotation.set(-hp.roll, 0, hp.pitch); lean.position.set(0, hp.lift, 0);
        }
        unit.scale.setScalar(L); ground.scale.setScalar(L);
        var li = clamp(car.lights == null ? 1 : car.lights, 0, 1);
        // 面向鏡頭（車頭朝 +z）時車頭燈更顯眼；背對時尾燈更顯眼
        var face = Math.sin(car.ang), fHead = 0.3 + 0.7 * Math.max(0, face), fTail = 0.45 + 0.55 * Math.max(0, -face);
        beams.forEach(function (b) { b.material.uniforms.op.value = 0.6 * li; b.material.uniforms.soft.value = 0.05 * L; b.visible = li > 0.01; });
        pool.material.opacity = 0.55 * li;
        shadow.material.opacity = 0.85 * al; under.material.opacity = 0.6 * al; tailPool.material.opacity = 0.4 * Math.max(al, li);
        headFlares.forEach(function (s) { s.material.opacity = (0.35 + 0.65 * li) * fHead * Math.max(al, li); s.scale.setScalar(0.11 + 0.07 * li * fHead); });
        tailFlares.forEach(function (s) { s.material.opacity = 0.95 * fTail * Math.max(al, li); s.scale.setScalar(0.1 + 0.05 * fTail); });
        tailBar.material.opacity = 0.95 * Math.max(al, li);
        // 霓虹邊光：洋紅在左後上方、青色在右前上方（地板座標的固定方位，跟著車走）
        neonA.position.set(car.x - 0.9 * L, -FLOOR_Y + 0.7 * L, car.z - 0.6 * L); neonA.intensity = 1.0 * L * L; neonA.distance = 3 * L;
        neonB.position.set(car.x + 0.9 * L, -FLOOR_Y + 0.6 * L, car.z + 0.5 * L); neonB.intensity = 0.9 * L * L; neonB.distance = 3 * L;
        key.target.position.set(car.x, -FLOOR_Y, car.z); key.position.set(car.x - 0.4 * L, -FLOOR_Y + 1.2 * L, car.z + 0.9 * L);
        carRoot.visible = true;
      }

      function syncFx() {
        var i, k, p;
        // 尾燈光帶
        for (k = 0; k < 2; k++) {
          var tr = sim.trail[k], hw = 0.02 * curLen();
          for (i = 0; i < TRAIL_N; i++) {
            var q = tr[Math.min(i, tr.length - 1)], base = (k * TRAIL_N + i) * 3;
            var a = 0;
            if (q && i < tr.length) a = Math.pow(1 - i / TRAIL_N, 1.5) * (1 - q.age / TRAIL_LIFE) * trailK;
            if (!q) q = { x: 0, h: 0, z: 0 };
            var y = -FLOOR_Y + q.h;
            tPos.set([q.x, y + hw, q.z, q.x, y, q.z, q.x, y - hw, q.z], base * 3);
            tA[base] = tA[base + 1] = tA[base + 2] = Math.max(0, a);
          }
        }
        trailGeo.attributes.position.needsUpdate = true; trailGeo.attributes.a.needsUpdate = true;
        trail.visible = sim.trail[0].length > 1;

        // 胎痕
        for (k = 0; k < 2; k++) {
          var sk = sim.skids[k], g = skidMeshes[k].geometry, P = g.attributes.position.array, A = g.attributes.a.array, I = g.index.array, ni = 0;
          var hwS = 0.022 * curLen();
          for (i = 0; i < sk.length; i++) {
            var cur = sk[i], nxt = sk[Math.min(i + 1, sk.length - 1)], prv = sk[Math.max(i - 1, 0)];
            var dx = nxt.x - prv.x, dz = nxt.z - prv.z, dl = Math.hypot(dx, dz) || 1, nx = -dz / dl * hwS, nz = dx / dl * hwS;
            var al = Math.max(0, 1 - cur.age / SKID_LIFE) * 0.55 * cur.a;
            P.set([cur.x + nx, -FLOOR_Y + 0.6, cur.z + nz, cur.x - nx, -FLOOR_Y + 0.6, cur.z - nz], i * 6);
            A[i * 2] = A[i * 2 + 1] = al;
            if (i > 0 && !cur.br) { var a1 = (i - 1) * 2, b1 = i * 2; I[ni++] = a1; I[ni++] = a1 + 1; I[ni++] = b1; I[ni++] = a1 + 1; I[ni++] = b1 + 1; I[ni++] = b1; }
          }
          g.attributes.position.needsUpdate = true; g.attributes.a.needsUpdate = true; g.index.needsUpdate = true;
          g.setDrawRange(0, ni); skidMeshes[k].visible = ni > 0;
        }

        // 煙
        for (i = 0; i < SMOKE_MAX; i++) {
          var s = smokeSprites[i]; p = sim.smoke[i];
          if (!p) { s.visible = false; continue; }
          var u = p.age / p.life;
          s.visible = true; s.position.set(p.x, -FLOOR_Y + p.h, p.z); s.scale.setScalar(p.size);
          s.material.opacity = (p.thick ? 0.42 : 0.3) * (1 - u) * (1 - u * 0.5) * Math.min(1, p.age * 6);
          s.material.color.copy(smokeCols[Math.floor(p.tint * 3) % 3]);
          s.material.rotation = p.rot;
        }

        // 煙雲：不透明度 = 軌道 alpha × CLOUD_OP × 淡出；吹散的照壽命淡掉
        for (i = 0; i < CLOUD_MAX; i++) {
          var cs2 = cloudSprites[i], cl = sim.cloud[i];
          if (!cl) { cs2.visible = false; continue; }
          var ln2 = sim.cloudLanes[cl.id];
          var op = cl.blown ? cl.a0 * CLOUD_OP * Math.max(0, 1 - cl.age / cl.life) : (ln2 ? ln2.alpha * ln2.fade * CLOUD_OP : 0);
          cs2.visible = op > 0.002; cs2.position.set(cl.x, -FLOOR_Y + cl.g + cl.h, cl.z); cs2.scale.setScalar(cl.size);
          cs2.material.opacity = op; cs2.material.rotation = cl.rot;
          cs2.material.color.copy(smokeCols[Math.floor(cl.tint * 3) % 3]);
        }

        // 火花
        var ns = sim.sparks.length;
        for (i = 0; i < SPARK_MAX; i++) {
          p = sim.sparks[i];
          if (!p) { for (k = 0; k < SPK; k++) spA[i * SPK + k] = 0; stA[i * 2] = stA[i * 2 + 1] = 0; continue; }
          var life = 1 - p.age / p.life;
          for (k = 0; k < SPK; k++) {
            var back = k * 0.005, j = (i * SPK + k);
            spPos[j * 3] = p.x - p.vx * back; spPos[j * 3 + 1] = -FLOOR_Y + Math.max(0, p.h - p.vh * back); spPos[j * 3 + 2] = p.z - p.vz * back;
            spA[j] = life * (1 - k / SPK);
          }
          var tl = 0.06;   // 拖尾長度（秒）
          stPos.set([p.x, -FLOOR_Y + p.h, p.z, p.x - p.vx * tl, -FLOOR_Y + Math.max(0, p.h - p.vh * tl), p.z - p.vz * tl], i * 6);
          stA[i * 2] = life; stA[i * 2 + 1] = 0;
        }
        sparkGeo.attributes.position.needsUpdate = true; sparkGeo.attributes.a.needsUpdate = true;
        streakGeo.attributes.position.needsUpdate = true; streakGeo.attributes.a.needsUpdate = true;
        sparkPts.visible = streaks.visible = ns > 0;
        sparkMat.uniforms.size.value = 0.03 * curLen();
        sparkMat.uniforms.halfH.value = H * dprNow / 2;

        // 衝擊波
        for (i = 0; i < RING_MAX; i++) {
          var rm2 = rings[i], r = sim.rings[i];
          if (!r) { rm2.visible = false; continue; }
          var t = r.age / r.life, e = 1 - Math.pow(1 - t, 3);
          rm2.visible = true; rm2.position.set(r.x, -FLOOR_Y + 0.8, r.z); rm2.scale.setScalar(r.r0 + (r.r1 - r.r0) * e);
          rm2.material.opacity = (r.hit ? 0.8 : 0.5) * (1 - t) * (1 - t);
        }
        for (i = 0; i < FLASH_MAX; i++) {
          var fm2 = flashes[i], f = sim.flashes[i];
          if (!f) { fm2.visible = false; continue; }
          var tf = f.age / f.life;
          fm2.visible = true; fm2.position.set(f.x, -FLOOR_Y + 1, f.z); fm2.scale.set(f.r * (1 + tf), f.r * (1 + tf), 1);
          fm2.material.opacity = 1.0 * (1 - tf) * (1 - tf);
        }
      }

      function render(st, car, fx) {
        var dt = clamp(fx && +fx.dt || 0, 0, 0.1);
        if (car) { lastCar = car; placeCar(car, dt); trailK = clamp(Math.max(car.alpha == null ? 1 : car.alpha, car.lights == null ? 1 : car.lights), 0, 1); } else { carRoot.visible = false; }
        sim.step(car || null, dt, cur === 'car' ? undefined : G);
        sim.clouds(fx && fx.clouds || [], dt);
        syncFx();
        setCamera(st);
        if (canvas.style.visibility !== 'visible') canvas.style.visibility = 'visible';
        renderer.render(scene, camera);
        frames++; api.stats.drawn = frames;
        var c = sim.counts(); api.stats.particles = c.smoke + c.sparks; api.stats.clouds = c.clouds;
        return !!car || sim.alive();
      }

      function impact(x, z, dir, hit) { sim.impact(x, z, dir, hit); }

      // 車燈、尾燈、陰影跟著模型（BA.carLights）
      function applyLights(g) {
        beams.forEach(function (b, i) { b.position.set(g.head.x, g.head.y, (i ? 1 : -1) * g.head.z); });
        headFlares.forEach(function (s, i) { s.position.set(g.head.x + 0.03, g.head.y, (i ? 1 : -1) * g.head.z); });
        tailFlares.forEach(function (s, i) { s.position.set(g.tail.x - 0.03, g.tail.y, (i ? 1 : -1) * g.tail.z); });
        tailBar.position.set(g.tail.x - 0.018, g.tail.y, 0); tailBar.scale.set(g.tail.z / TAIL.z, 1, 1);
        shadow.scale.set(1.22, 0.62 * g.wr, 1); under.scale.set(1.45, 0.95 * g.wr, 1);
      }
      // 另外登錄一個載具模型（同一個 renderer、同一份材質設定，另建 geometry 與貼圖）
      function addModel(kind, Mx) {
        if (!kind || !Mx || !Mx.pos) return false;
        var nm;
        try { nm = makeModel(Mx, Mx === M ? BA.carLights(null) : BA.carLights(Mx.size)); } catch (e) { return false; }
        var old = models[kind];
        if (old) {   // 重複登錄：釋放舊的 geometry 與貼圖（不留到 dispose）
          [old.geo, old.tex].forEach(function (d) { var j = disposables.indexOf(d); if (j >= 0) disposables.splice(j, 1); try { d.dispose(); } catch (e) { /* 略 */ } });
        }
        models[kind] = nm;
        if (kind === cur) { cur = null; setVehicle(kind); }   // 換掉目前用的模型：立刻套用
        return true;
      }
      // 切換載具：沒有登錄該模型時回 false（呼叫端退回 2D）
      function setVehicle(kind) {
        var m = models[kind];
        if (!m) return false;
        if (kind === cur) return true;
        cur = kind; D = m.D; G = m.G;
        carMesh.geometry = m.geo;
        if (carMat.map !== m.tex) { carMat.map = m.tex; carMat.needsUpdate = true; }
        applyLights(G);
        return true;
      }

      // 車身投影的畫面外框：把模型所有頂點經目前的變換投到畫面（含側傾），給 C5 測試用。
      function carBox(st) {
        if (!carRoot.visible) return null;
        carRoot.updateMatrixWorld(true);
        var m = carMesh.matrixWorld, P = D.pos, top = Infinity, bottom = -Infinity, left = Infinity, right = -Infinity;
        for (var i = 0; i < P.length; i += 3) {
          tmpV.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(m);
          var q = floor.project(st, tmpV.x, -tmpV.y, tmpV.z);
          if (q.y < top) top = q.y; if (q.y > bottom) bottom = q.y; if (q.x < left) left = q.x; if (q.x > right) right = q.x;
        }
        return { top: top, bottom: bottom, left: left, right: right };
      }

      function clear() {
        sim.clear(); lastCar = null; hpState = null; carRoot.visible = false; api.stats.particles = 0; api.stats.clouds = 0; trailK = 1;
        syncFx();
        renderer.clear();
        canvas.style.visibility = 'hidden';
      }

      function dispose() {
        try {
          scene.remove.apply(scene, scene.children.slice());
          disposables.forEach(function (d) { try { d.dispose(); } catch (e) { /* 略 */ } });
          envRT.dispose();
          renderer.dispose();
        } catch (e) { /* 略 */ }
      }

      // 遮擋板投影的畫面外框（給測試比對 .pile 的 getBoundingClientRect）
      function occluderBoxes(st) {
        var out = [];
        occluders.forEach(function (oc) {
          if (!oc.mesh.visible) return;
          oc.mesh.updateMatrixWorld(true);
          var b = { top: Infinity, bottom: -Infinity, left: Infinity, right: -Infinity };
          [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].forEach(function (c) {
            tmpV.set(c[0], c[1], 0).applyMatrix4(oc.mesh.matrixWorld);
            var q = floor.project(st, tmpV.x, -tmpV.y, tmpV.z);
            b.top = Math.min(b.top, q.y); b.bottom = Math.max(b.bottom, q.y); b.left = Math.min(b.left, q.x); b.right = Math.max(b.right, q.x);
          });
          out.push({ id: oc.id, box: b });
        });
        return out;
      }

      var api = { resize: resize, render: render, impact: impact, carBox: carBox, clear: clear, dispose: dispose, setOccluders: setOccluders,
        addModel: addModel, setVehicle: setVehicle, vehicle: function () { return cur; }, blow: function (id) { sim.blow(id); },
        stats: { particles: 0, drawn: 0, clouds: 0 }, texReady: function () { return models[cur].ready; }, sim: sim,
        _debug: { clouds: function () { return sim.lanes(); }, occluders: occluderBoxes, alpha: function () { return carAlpha; }, ground: ground, lean: lean, decals: [shadow, pool, under, tailPool], wheelsMinY: function () { carRoot.updateMatrixWorld(true); var m = carMesh.matrixWorld, P = D.pos, lo = Infinity; for (var i = 0; i < P.length; i += 3) { tmpV.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(m); if (tmpV.y < lo) lo = tmpV.y; } return lo + FLOOR_Y; } } };
      return api;
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
