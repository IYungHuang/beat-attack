// Beat Attack — 地板投影（W18a 3D 車）：用數學重現 CSS 3D 牌桌的透視，讓 three.js 畫的車剛好貼在 CSS 地板上。
// 純數學，不碰 DOM；目前畫面的參數由 index.html 的 sceneFloorState(side) 讀出（FloorState）。
//
// CSS 的組成（index.html）：
//   #viewport  perspective: 1100px; perspective-origin 依模式（單人 50% 36%、pve-split 35% 36%）
//   #scaler    absolute，0×0，left/top 決定原點；transform: scale(s)（含節拍脈動）
//   #camera    0×0；transform: translateZ(zoom) rotateX(-tilt) rotateY(yaw)
//   .floor     translateY(210px) rotateX(90deg) → 地板是 #camera 空間的 y = 210 平面
// 座標：#camera 空間，px，x 向右、y 向下、z 朝觀者（CSS 慣例）。
// 變換順序（右邊先套用）：點 → rotateY(yaw) → rotateX(-tilt) → translateZ(zoom) → scale(s) → 平移到 (sx, sy, 0) → 透視。
// 注意：CSS 的 scale(s) 是 2D 的 scale3d(s, s, 1)，z 不縮放（瀏覽器探針實測確認）。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  var FLOOR_Y = 210;
  var Z_FAR = -4000;      // 深度範圍：#camera 縮放後的 z ∈ [Z_FAR, persp − 1]
  var DEG = Math.PI / 180;

  // 剛體變換＋縮放：#camera 空間 → #viewport 空間（尚未透視），回傳 [X, Y, Z]
  function toViewport(st, x, y, z) {
    var a = st.yaw * DEG, ca = Math.cos(a), sa = Math.sin(a);
    // CSS rotateY(a)：x' = cos·x + sin·z，z' = −sin·x + cos·z
    var x1 = ca * x + sa * z, y1 = y, z1 = -sa * x + ca * z;
    var b = -st.tilt * DEG, cb = Math.cos(b), sb = Math.sin(b);
    // CSS rotateX(b)：y' = cos·y − sin·z，z' = sin·y + cos·z
    var y2 = cb * y1 - sb * z1, z2 = sb * y1 + cb * z1;
    var z3 = z2 + st.zoom;
    return [st.sx + st.scale * x1, st.sy + st.scale * y2, z3];
  }

  // #camera 空間的點 → viewport 像素。w 是透視除數（1 − Z/persp），> 0 表示在鏡頭前。
  function project(st, x, y, z) {
    var P = toViewport(st, x, y, z), w = (st.persp - P[2]) / st.persp;
    return { x: st.ox + (P[0] - st.ox) / w, y: st.oy + (P[1] - st.oy) / w, w: w };
  }

  // 4×4 矩陣（column-major，m[col*4 + row]）
  function mul(A, B) {
    var C = new Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      var s = 0; for (var k = 0; k < 4; k++) s += A[k * 4 + r] * B[c * 4 + k];
      C[c * 4 + r] = s;
    }
    return C;
  }
  function trans(x, y, z) { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]; }
  function scl(x, y, z) { return [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]; }
  function rotX(deg) { var c = Math.cos(deg * DEG), s = Math.sin(deg * DEG); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; }
  function rotY(deg) { var c = Math.cos(deg * DEG), s = Math.sin(deg * DEG); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; }

  // three 用：world = #camera 空間（px，y 向下）。camera.matrixWorldInverse = view、camera.projectionMatrix = proj。
  // view：把點移到「相機在原點、看向 −z」的空間（原點 = 透視原點往觀者方向 persp 處；y 仍向下）。
  // proj：把 view 空間映到 NDC（three 慣例：y 朝上、near → −1、far → +1）；NDC 換回 viewport px 與 project() 相同。
  // 注意：y 向下的世界讓畫面成鏡像，三角形繞向相反（使用端要處理 side／模型翻轉）。
  function matrices(st) {
    var d = st.persp, vw = st.vw, vh = st.vh;
    var view = mul(trans(st.sx - st.ox, st.sy - st.oy, -d),
      mul(scl(st.scale, st.scale, 1), mul(trans(0, 0, st.zoom), mul(rotX(-st.tilt), rotY(st.yaw)))));
    var n = 1, f = d - Z_FAR;
    var kx = 2 * st.ox / vw - 1, ky = 1 - 2 * st.oy / vh;
    var proj = [
      2 * d / vw, 0, 0, 0,
      0, -2 * d / vh, 0, 0,
      -kx, -ky, -(f + n) / (f - n), -1,
      0, 0, -2 * f * n / (f - n), 0
    ];
    return { view: view, proj: proj };
  }

  BA.sceneFloor = { FLOOR_Y: FLOOR_Y, project: project, matrices: matrices };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
