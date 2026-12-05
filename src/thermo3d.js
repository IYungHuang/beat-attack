// Beat Attack — 長按溫度計即時 3D（W23b，設計 docs/design/w23b-thermo-3d.md）。
// 純視覺，不碰規則。呼叫端（index.html）每幀給：目前畫面的 FloorState（BA.sceneFloor）、場上每支溫度計的錨點矩陣與狀態；
// 這裡負責畫出跟著牌角度轉的玻璃溫度計，以及撞飛時的 3D 碎片、按太久的溢出液滴。
//
// 座標：
//   世界＝#camera 空間（px，x 向右、y 向下、z 朝觀者），相機矩陣由 BA.sceneFloor.matrices(st) 給（鏡像世界，材質一律雙面）。
//   錨點：牌上 .rb-bar 的盒子（寬 w、高 h，x 向右、y 向下）；m＝錨點本地 → 世界的 4×4（column-major，DOMMatrix.toFloat32Array()）；
//   alpha＝牌那條 DOM 鏈的不透明度乘積（牌淡出時溫度計一起淡）。
//   模型座標：Blender 檔（assets/art/thermo-src/thermometer.blend）的單位，y 向上，液體球底在 y＝0、頂環頂在 y＝H_ALL。
//   模型 → 錨點：底部對齊盒子底、水平置中、高度縮放成 h（y 翻轉）。
// 時間：一切以呼叫端給的 dt（秒）推進；碎片亂數用 xorshift（不碰 Math.random）。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 與 Blender 加粗版相同的尺寸（tools/thermo-shatter.py）；y 已平移成「液體球底＝0」
  var R_T = 0.40, R_B = 0.58, TH = 0.045, Z0 = 0.25 + R_B, LEN = 6.3;
  var CAP_Y = Z0 + LEN - 0.05, CAP_H = 0.45, CAP_RO = R_T + 0.10, CAP_RI = R_T - 0.03;
  var COL_R = R_T - 0.11, COL_Y0 = Z0, COL_LEN = LEN - 0.3;
  var BULB_Y = R_B, H_ALL = CAP_Y + CAP_H;
  var POOL = 8;
  var GRAV = -38, SLOWMO = 0.6, SHATTER_DUR = 0.75, SPILL_DUR = 0.55;

  // 三主題配色（sRGB）：液體、頂環、玻璃色調
  var THEMES = {
    dystopia: { liq: [1.0, 0.894, 0.463], cap: [0.91, 0.63, 0.44], glass: [1, 0.97, 0.92] },
    neon: { liq: [0.349, 1.0, 0.439], cap: [0.91, 0.925, 0.96], glass: [0.92, 1, 0.96] },
    white: { liq: [1.0, 0.541, 0.153], cap: [0.85, 0.855, 0.87], glass: [0.9, 0.92, 0.95] },
  };

  var VS = [
    'varying vec3 vN; varying vec3 vV;',
    'void main() {',
    '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
    '  vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);',
    '  gl_Position = projectionMatrix * mv;',
    '}'].join('\n');
  // 視空間 y 向下（與畫面一致）：光從左上前方來
  var LIGHT = 'const vec3 L = normalize(vec3(-0.45, -0.65, 0.6));';
  var FS_GLASS = [
    'uniform vec3 uTint; uniform float uOp;', 'varying vec3 vN; varying vec3 vV;', LIGHT,
    'void main() {',
    '  vec3 n = normalize(vN), v = normalize(vV);',
    '  float f = 1.0 - abs(dot(n, v)), fr = pow(f, 2.2);',
    '  float s = pow(abs(dot(n, L)), 48.0), s2 = pow(max(dot(n, normalize(vec3(0.7, -0.2, 0.7))), 0.0), 24.0) * 0.5;',
    '  float a = 0.04 + 0.62 * fr + 0.9 * s + s2;',
    '  gl_FragColor = vec4(uTint * (0.75 + 0.5 * fr) + vec3(s + s2), clamp(a, 0.0, 1.0) * uOp);',
    '}'].join('\n');
  var FS_METAL = [
    'uniform vec3 uCol; uniform float uOp; uniform float uGlow; uniform float uRed;', 'varying vec3 vN; varying vec3 vV;', LIGHT,
    'void main() {',
    '  vec3 n = normalize(vN), v = normalize(vV);',
    '  float f = abs(dot(n, v));',
    '  float env = 0.3 + 0.7 * smoothstep(-0.3, 0.7, -n.y);',   // 朝上的面亮（假環境：天空亮、地面暗）
    '  float s = pow(abs(dot(n, L)), 28.0);',
    '  vec3 c = uCol * (0.22 + 0.95 * env * (0.4 + 0.6 * f)) + vec3(s) * 0.9;',
    '  c = mix(c, vec3(1.0, 0.95, 0.75), uGlow * 0.75) + vec3(1.0, 0.85, 0.5) * uGlow * 0.4;',
    '  c = mix(c, vec3(1.0, 0.25, 0.2), uRed * 0.8);',
    '  gl_FragColor = vec4(c, uOp);',
    '}'].join('\n');
  var FS_LIQ = [
    'uniform vec3 uCol; uniform float uOp; uniform float uRed;', 'varying vec3 vN; varying vec3 vV;', LIGHT,
    'void main() {',
    '  vec3 n = normalize(vN), v = normalize(vV);',
    '  float f = abs(dot(n, v));',
    '  float s = pow(abs(dot(n, L)), 36.0);',
    '  vec3 c = uCol * (0.72 + 0.4 * f) + vec3(pow(1.0 - f, 3.0) * 0.35 + s * 0.7);',
    '  c = mix(c, vec3(1.0, 0.3, 0.25), uRed * 0.7);',
    '  gl_FragColor = vec4(c, uOp);',
    '}'].join('\n');

  function xorshift(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }

  BA.createThermo3d = function (o) {
    var THREE = o.THREE, canvas = o.canvas;
    if (!THREE || !canvas) return null;
    var renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true }); } catch (e) { return null; }
    if (!renderer || !renderer.getContext()) return null;
    renderer.setClearColor(0x000000, 0);
    canvas.style.visibility = 'hidden';
    var dprCap = 2, W = 1, H = 1;
    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera();
    camera.matrixAutoUpdate = false; camera.matrixWorldAutoUpdate = false;
    var theme = THEMES.dystopia, themeName = 'dystopia';

    function mat(fs, uni, glass) {
      var u = {}; Object.keys(uni).forEach(function (k) { u[k] = { value: uni[k] }; });
      return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, transparent: true, depthWrite: !glass, side: THREE.DoubleSide });
    }
    function glassMat() { return mat(FS_GLASS, { uTint: new THREE.Color().fromArray(theme.glass), uOp: 1 }, true); }
    function metalMat() { return mat(FS_METAL, { uCol: new THREE.Color().fromArray(theme.cap), uOp: 1, uGlow: 0, uRed: 0 }); }
    function liqMat() { return mat(FS_LIQ, { uCol: new THREE.Color().fromArray(theme.liq), uOp: 1, uRed: 0 }); }

    // ---- 共用幾何（模型座標） ----
    var gTube = new THREE.CylinderGeometry(R_T, R_T, LEN, 40, 1, true);
    var gTubeIn = new THREE.CylinderGeometry(R_T - TH, R_T - TH, LEN, 40, 1, true);
    var gBulb = new THREE.SphereGeometry(R_B, 40, 20);
    var gBulbLiq = new THREE.SphereGeometry(R_B - 0.09, 28, 14);
    var gCol = new THREE.CylinderGeometry(COL_R, COL_R, 1, 24, 1, false); gCol.translate(0, 0.5, 0); // 底在 0、高 1（依液面縮放）
    var capPts = [[CAP_RI, 0], [CAP_RO - 0.04, 0], [CAP_RO, 0.04], [CAP_RO, CAP_H - 0.04], [CAP_RO - 0.04, CAP_H], [CAP_RI, CAP_H], [CAP_RI, 0]]
      .map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    var gCap = new THREE.LatheGeometry(capPts, 40);
    var gDrop = new THREE.IcosahedronGeometry(1, 2);

    // ---- 溫度計池：每支自己的材質（頂環光、紅光、液體各自控制） ----
    function makeThermo() {
      var g = new THREE.Group(); g.matrixAutoUpdate = false;
      var G = glassMat(), Gi = glassMat(), M = metalMat(), Lq = liqMat();
      Gi.uniforms.uOp.value = 0.5;
      var tube = new THREE.Mesh(gTube, G); tube.position.y = Z0 + LEN / 2; tube.renderOrder = 3;
      var tubeIn = new THREE.Mesh(gTubeIn, Gi); tubeIn.position.y = Z0 + LEN / 2; tubeIn.renderOrder = 2;
      var bulb = new THREE.Mesh(gBulb, G); bulb.position.y = BULB_Y; bulb.renderOrder = 3;
      var bl = new THREE.Mesh(gBulbLiq, Lq); bl.position.y = BULB_Y; bl.renderOrder = 1;
      var col = new THREE.Mesh(gCol, Lq); col.position.y = COL_Y0; col.renderOrder = 1;
      var cap = new THREE.Mesh(gCap, M); cap.position.y = CAP_Y; cap.renderOrder = 1;
      var inner = new THREE.Group(); inner.add(tube, tubeIn, bulb, bl, col, cap); g.add(inner);
      g.visible = false; scene.add(g);
      return { g: g, inner: inner, col: col, mats: [G, Gi, M, Lq], G: G, Gi: Gi, M: M, Lq: Lq };
    }
    var pool = []; for (var i = 0; i < POOL; i++) pool.push(makeThermo());

    var tmpA = new THREE.Matrix4(), tmpL = new THREE.Matrix4(), tmpS = new THREE.Matrix4();
    // 錨點本地 → 世界：m · T(w/2, h) · S(k, −k, k)，k＝h / H_ALL
    function baseMatrix(out, m, w, h) {
      var k = h / H_ALL;
      tmpA.fromArray(m);
      tmpL.makeTranslation(w / 2, h, 0);
      tmpS.makeScale(k, -k, k);
      return out.copy(tmpA).multiply(tmpL).multiply(tmpS);
    }

    // ---- 碎片（撞飛）與液滴（溢出） ----
    var debris = [];   // { obj, base(Matrix4), p, v, r, w, t, dur, mats, group }
    function shard(geo, material, p, v, r, w) {
      var mesh = new THREE.Mesh(geo, material); mesh.matrixAutoUpdate = false; // 位置由 stepDebris 直接寫進 matrix（父層是 scene，matrixWorld＝matrix） mesh.renderOrder = material.depthWrite ? 1 : 3;
      return { mesh: mesh, p: p, v: v, r: r || new THREE.Euler(), w: w || new THREE.Vector3() };
    }
    // 一片圓柱殼（角度 a0..a1、高度 y0..y1）；jag＞0 時上下緣鋸齒。回傳 [幾何（以碎片中心為原點）, 中心]
    function arcShell(a0, a1, y0, y1, rnd, jag, rO, rI) {
      rO = rO || R_T; rI = rI || R_T - TH; var n = 8, P = [];
      var jb = [], jt = []; for (var i = 0; i <= n; i++) { jb.push(i > 0 && i < n ? (rnd() * 2 - 1) * jag : 0); jt.push(i > 0 && i < n ? (rnd() * 2 - 1) * jag : 0); }
      function V(r, i, top) { var a = a0 + (a1 - a0) * i / n; return [r * Math.cos(a), top ? y1 + jt[i] : y0 + jb[i], r * Math.sin(a)]; }
      function quad(A, B, C, D) { P.push(A, B, C, A, C, D); }
      for (var i = 0; i < n; i++) {
        quad(V(rO, i, 0), V(rO, i + 1, 0), V(rO, i + 1, 1), V(rO, i, 1));
        quad(V(rI, i + 1, 0), V(rI, i, 0), V(rI, i, 1), V(rI, i + 1, 1));
        quad(V(rO, i + 1, 0), V(rO, i, 0), V(rI, i, 0), V(rI, i + 1, 0));
        quad(V(rO, i, 1), V(rO, i + 1, 1), V(rI, i + 1, 1), V(rI, i, 1));
      }
      quad(V(rO, 0, 0), V(rO, 0, 1), V(rI, 0, 1), V(rI, 0, 0)); quad(V(rO, n, 1), V(rO, n, 0), V(rI, n, 0), V(rI, n, 1));
      return finishGeo(P);
    }
    // 液體球的玻璃殼碎片（極角 th0..th1、方位角 ph0..ph1；球心在原點）
    function spherePatch(th0, th1, ph0, ph1) {
      var n = 6, P = [];
      function V(r, i, j) { var th = th0 + (th1 - th0) * i / n, ph = ph0 + (ph1 - ph0) * j / n; return [r * Math.sin(th) * Math.cos(ph), r * Math.cos(th), r * Math.sin(th) * Math.sin(ph)]; }
      for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
        P.push(V(R_B, i, j), V(R_B, i + 1, j), V(R_B, i + 1, j + 1), V(R_B, i, j), V(R_B, i + 1, j + 1), V(R_B, i, j + 1));
        P.push(V(R_B - TH, i, j + 1), V(R_B - TH, i + 1, j + 1), V(R_B - TH, i + 1, j), V(R_B - TH, i, j + 1), V(R_B - TH, i + 1, j), V(R_B - TH, i, j));
      }
      return finishGeo(P);
    }
    function finishGeo(P) {
      var c = [0, 0, 0]; P.forEach(function (q) { c[0] += q[0]; c[1] += q[1]; c[2] += q[2]; });
      c = c.map(function (x) { return x / P.length; });
      var arr = new Float32Array(P.length * 3);
      P.forEach(function (q, i) { arr[i * 3] = q[0] - c[0]; arr[i * 3 + 1] = q[1] - c[1]; arr[i * 3 + 2] = q[2] - c[2]; });
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3)); g.computeVertexNormals();
      return [g, new THREE.Vector3(c[0], c[1], c[2])];
    }
    function V3(x, y, z) { return new THREE.Vector3(x, y, z); }

    // 撞飛：kind＝'shatter'（碎成片）｜'snap'（攔腰折斷）；fill＝當下液面（0～1）
    function shatter(m, w, h, kind, fill, seed) {
      var rnd = xorshift(seed || 1), r = function (a, b) { return a + (b - a) * rnd(); };
      var base = baseMatrix(new THREE.Matrix4(), m, w, h);
      var G = glassMat(), M = metalMat(), Lq = liqMat(), mats = [G, M, Lq], parts = [], geos = [];
      function add(geo, material, p, v, rr, ww, own) { var s = shard(geo, material, p, v, rr, ww); if (own) geos.push(geo); parts.push(s); return s; }
      var liqTop = COL_Y0 + COL_LEN * Math.max(0, Math.min(1, fill || 0));
      if (kind === 'snap') {
        var yb = Z0 + LEN * 0.52;
        // 上半截（管＋頂環）一起：繞斷口翻轉往右上飛；下半截（管＋球）往左倒下
        var up = arcShell(0, Math.PI * 2, yb + 0.06, Z0 + LEN, rnd, 0); geos.push(up[0]);
        var lo = arcShell(0, Math.PI * 2, Z0, yb - 0.06, rnd, 0); geos.push(lo[0]);
        var topG = { kids: [], p: V3(0, yb, 0), v: V3(r(3.5, 5.5), r(6, 8), r(2, 4)), r: new THREE.Euler(), w: V3(r(-2, 2), r(-3, 3), -r(7, 10)) };
        var botG = { kids: [], p: V3(0, -0.0, 0), v: V3(-r(1, 1.6), r(0, 0.8), r(-1, 1)), r: new THREE.Euler(), w: V3(0, 0, r(3, 4.5)), g: 0.4 };
        topG.kids.push(add(up[0], G, up[1].clone().sub(topG.p), V3(), null, null));
        topG.kids.push(add(gCap, M, V3(0, CAP_Y - yb, 0), V3(), null, null));
        botG.kids.push(add(lo[0], G, lo[1].clone().sub(botG.p), V3(), null, null));
        botG.kids.push(add(gBulb, G, V3(0, BULB_Y, 0), V3(), null, null));
        botG.kids.push(add(gBulbLiq, Lq, V3(0, BULB_Y, 0), V3(), null, null));
        if (liqTop > COL_Y0 + 0.05) { var cg = new THREE.CylinderGeometry(COL_R, COL_R, Math.min(liqTop, yb) - COL_Y0, 20); geos.push(cg); botG.kids.push(add(cg, Lq, V3(0, (Math.min(liqTop, yb) + COL_Y0) / 2, 0), V3(), null, null)); }
        for (var j = 0; j < 6; j++) {
          var a0 = j * Math.PI / 3, s = arcShell(a0, a0 + Math.PI / 3 * 0.9, yb - 0.1, yb + 0.1, rnd, 0.08); geos.push(s[0]);
          add(s[0], G, s[1], V3(Math.cos(a0) * r(3, 6) + 2, r(2, 6), Math.sin(a0) * r(3, 6) + r(0, 3)), null, V3(r(-10, 10), r(-10, 10), r(-16, 16)));
        }
        for (var d = 0; d < 16; d++) add(gDrop, Lq, V3(r(-0.15, 0.15), yb, r(-0.15, 0.15)), V3(r(1.5, 6), r(3, 9), r(-2, 4)), null, null).sc = r(0.06, 0.14);
        debris.push({ base: base, parts: parts, mats: mats, geos: geos, t: 0, dur: SHATTER_DUR, groups: [topG, botG] });
        partsToScene(parts);
        return;
      }
      // 碎成片：管子平均 7 段（抖動）每段裂 2～3 片往外噴（偏右、往鏡頭飛來）；球殼 4 片；頂環彈飛；液滴
      var NSEG = 7, ys = [Z0];
      for (var i = 1; i < NSEG; i++) ys.push(Z0 + LEN * i / NSEG + r(-0.2, 0.2));
      ys.push(Z0 + LEN);
      var hit = V3(-0.8, 2.2 + R_B, -0.6);
      for (var si = 0; si < NSEG; si++) {
        var k = rnd() < 0.5 ? 2 : 3, off = r(0, Math.PI * 2);
        for (var q = 0; q < k; q++) {
          var aa = off + Math.PI * 2 * q / k, sh = arcShell(aa, aa + Math.PI * 2 / k, ys[si], ys[si + 1], rnd, 0.12); geos.push(sh[0]);
          var dir = sh[1].clone().sub(hit); dir.y *= 0.6; dir.normalize();
          add(sh[0], G, sh[1], dir.multiplyScalar(r(6, 10)).add(V3(3, r(2, 5), r(1, 5))), null, V3(r(-12, 12), r(-12, 12), r(-14, 14)));
        }
      }
      for (var b = 0; b < 4; b++) {
        var pp = spherePatch(0.6, Math.PI, b * Math.PI / 2, (b + 1) * Math.PI / 2); geos.push(pp[0]);
        var c0 = pp[1].clone().add(V3(0, BULB_Y, 0)), dd = pp[1].clone().normalize();
        add(pp[0], G, c0, dd.multiplyScalar(r(3.5, 6)).add(V3(1.5, r(1, 3), r(0, 3))), null, V3(r(-8, 8), r(-8, 8), r(-10, 10)));
      }
      add(gCap, M, V3(0, CAP_Y, 0), V3(r(1.5, 3), r(5, 7), r(1, 3)), null, V3(r(-6, 6), r(-4, 4), (rnd() < 0.5 ? -1 : 1) * 16));
      var blq = add(gBulbLiq, Lq, V3(0, BULB_Y, 0), V3(1, 0.5, 0), null, null); blq.shrink = true;
      for (var dr = 0; dr < 18; dr++) {
        var an = r(0, Math.PI * 2);
        add(gDrop, Lq, V3(Math.cos(an) * 0.3, BULB_Y + Math.sin(an) * 0.3, r(-0.2, 0.2)), V3(Math.cos(an) * r(3, 7) + 1.5, Math.abs(Math.sin(an)) * r(4, 9), r(-1, 5)), null, null).sc = r(0.06, 0.15);
      }
      debris.push({ base: base, parts: parts, mats: mats, geos: geos, t: 0, dur: SHATTER_DUR });
      partsToScene(parts);
    }
    function partsToScene(parts) { parts.forEach(function (s) { scene.add(s.mesh); }); }

    // 按太久：液滴從頂環噴出（跟著當下錨點；之後凍結）
    function spill(m, w, h, seed) {
      var rnd = xorshift(seed || 7), r = function (a, b) { return a + (b - a) * rnd(); };
      var Lq = liqMat(), parts = [];
      for (var i = 0; i < 9; i++) {
        var s = shard(gDrop, Lq, V3(r(-0.2, 0.2), CAP_Y + CAP_H, r(-0.2, 0.2)), V3(r(-3, 3), r(5, 9), r(-1, 3)));
        s.sc = r(0.08, 0.16); parts.push(s);
      }
      debris.push({ base: baseMatrix(new THREE.Matrix4(), m, w, h), parts: parts, mats: [Lq], geos: [], t: 0, dur: SPILL_DUR });
      partsToScene(parts);
    }

    var tmpK = new THREE.Vector3(), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpG = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    function stepDebris(dt) {
      for (var i = debris.length - 1; i >= 0; i--) {
        var D = debris[i]; D.t += dt;
        var tt = D.t * SLOWMO, fade = 1 - Math.max(0, Math.min(1, (D.t - D.dur * 0.55) / (D.dur * 0.45)));
        D.mats.forEach(function (mm) { mm.uniforms.uOp.value = fade; });
        if (D.groups) D.groups.forEach(function (Gp) {
          var g = Gp.g == null ? 1 : Gp.g;
          Gp.pos = Gp.p.clone().addScaledVector(Gp.v, tt); Gp.pos.y += 0.5 * GRAV * g * tt * tt;
          Gp.rot = new THREE.Euler(Gp.w.x * tt, Gp.w.y * tt, Gp.w.z * tt);
        });
        D.parts.forEach(function (s) {
          var grp = D.groups && D.groups.filter(function (Gp) { return Gp.kids.indexOf(s) >= 0; })[0];
          if (grp) {
            tmpG.compose(grp.pos, tmpQ.setFromEuler(grp.rot), one);
            tmpM.makeTranslation(s.p.x, s.p.y, s.p.z);
            s.mesh.matrix.copy(D.base).multiply(tmpG).multiply(tmpM);
            return;
          }
          tmpV.copy(s.p).addScaledVector(s.v, tt); tmpV.y += 0.5 * GRAV * tt * tt;
          var e = new THREE.Euler(s.r.x + s.w.x * tt, s.r.y + s.w.y * tt, s.r.z + s.w.z * tt);
          var k = s.sc || 1; if (s.shrink) k = Math.max(0.001, 1 - tt / 0.25);
          tmpM.compose(tmpV, tmpQ.setFromEuler(e), tmpK.set(k, k, k));
          s.mesh.matrix.copy(D.base).multiply(tmpM);
        });
        if (D.t >= D.dur) {
          D.parts.forEach(function (s) { scene.remove(s.mesh); });
          D.mats.forEach(function (mm) { mm.dispose(); }); D.geos.forEach(function (g) { g.dispose(); });
          debris.splice(i, 1);
        }
      }
    }

    function setCamera(st) {
      var mm = BA.sceneFloor.matrices(st);
      camera.matrixWorldInverse.fromArray(mm.view);
      camera.matrixWorld.copy(camera.matrixWorldInverse).invert();
      camera.matrix.copy(camera.matrixWorld);
      camera.projectionMatrix.fromArray(mm.proj);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }

    var drewLast = false;
    // items：[{ m, w, h, fill, glow, red, shake }]；回傳這一幀有沒有畫東西
    function frame(st, items, dt) {
      stepDebris(Math.max(0, Math.min(0.1, dt || 0)));
      var any = items.length > 0 || debris.length > 0;
      if (!any || !st) {
        pool.forEach(function (p) { p.g.visible = false; });
        if (drewLast) { renderer.clear(); drewLast = false; canvas.style.visibility = 'hidden'; }
        return false;
      }
      setCamera(st);
      for (var i = 0; i < pool.length; i++) {
        var P = pool[i], it = items[i];
        if (!it) { P.g.visible = false; continue; }
        P.g.visible = true;
        baseMatrix(P.g.matrix, it.m, it.w, it.h);
        P.inner.position.x = (it.shake || 0) * 0.4;
        P.inner.rotation.z = (it.shake || 0) * 0.05;
        var f = Math.max(0, Math.min(1, it.fill || 0));
        P.col.visible = f > 0.002; P.col.scale.y = Math.max(0.001, f * COL_LEN);
        var al = it.alpha == null ? 1 : Math.max(0, Math.min(1, it.alpha)); // 跟著牌的不透明度（牌淡出時一起淡）
        P.G.uniforms.uOp.value = al; P.Gi.uniforms.uOp.value = 0.5 * al; P.M.uniforms.uOp.value = al; P.Lq.uniforms.uOp.value = al;
        P.M.uniforms.uGlow.value = it.glow || 0;
        P.M.uniforms.uRed.value = it.red || 0; P.Lq.uniforms.uRed.value = (it.red || 0) * 0.5;
      }
      scene.updateMatrixWorld();
      if (canvas.style.visibility !== 'visible') canvas.style.visibility = 'visible';
      renderer.render(scene, camera);
      drewLast = true;
      return true;
    }

    function setTheme(name) {
      themeName = THEMES[name] ? name : 'dystopia'; theme = THEMES[themeName];
      pool.forEach(function (P) {
        P.G.uniforms.uTint.value.fromArray(theme.glass); P.Gi.uniforms.uTint.value.fromArray(theme.glass);
        P.M.uniforms.uCol.value.fromArray(theme.cap); P.Lq.uniforms.uCol.value.fromArray(theme.liq);
      });
    }
    function resize(w, h, dpr) {
      W = Math.max(1, Math.round(w)); H = Math.max(1, Math.round(h));
      renderer.setPixelRatio(Math.min(dpr || 1, dprCap)); renderer.setSize(W, H, true);
    }
    function clear() {
      debris.forEach(function (D) { D.parts.forEach(function (s) { scene.remove(s.mesh); }); D.mats.forEach(function (mm) { mm.dispose(); }); D.geos.forEach(function (g) { g.dispose(); }); });
      debris.length = 0; pool.forEach(function (p) { p.g.visible = false; });
      renderer.clear(); drewLast = false; canvas.style.visibility = 'hidden';
    }
    // 開局先把 shader 編好（第一次出現時不卡一幀；碎片材質與池子同一份 shader，共用已編好的程式）
    function warm() { pool.forEach(function (p) { p.g.visible = true; }); try { renderer.compile(scene, camera); } catch (e) { /* 舊版 three 沒有 compile 也無妨 */ } pool.forEach(function (p) { p.g.visible = false; }); }
    return { warm: warm, frame: frame, shatter: shatter, spill: spill, setTheme: setTheme, resize: resize, clear: clear, busy: function () { return debris.length > 0; }, theme: function () { return themeName; } };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
