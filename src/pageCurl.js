// Beat Attack — 夾板翻頁（W37b 地球名冊）：一張紙繞著「看不見的圓柱」捲起來，從右下角斜斜翹起、摺線一路掃到夾子下緣。
// curlPoint 是純函式（Node 可測）：紙面座標 (x 向右, y 從摺線往下) ＋進度 t∈[0,1] → 捲起後的 (x, y, z)；t=1 時整張紙繞摺線翻到上方、背面朝上。
// create() 只在瀏覽器用 three（vendor/three.min.js 全域 THREE）畫：紙切成細格、每格算捲曲位置，打桌燈的光，彎的地方自然有亮暗。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。只是畫面，不碰對局。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 【推測】捲曲參數：起始斜角（摺線和夾子的夾角）、圓柱最大半徑（紙拱起的高度）
  var CURL = { tilt: 0.42, radius: 50 }; // 半徑太小會像硬紙板繞軸翻；太大從正上方看不出紙在動

  function smooth(t) { return t * t * (3 - 2 * t); }
  // 摺線的法向量 n（指向還沒翻的那一側：右下）、位置 c（n·p = c）、圓柱半徑 r
  function curlState(t, W, H) {
    var a = CURL.tilt * Math.pow(1 - t, 1.4);           // 一開始斜、快到夾子時變水平
    var nx = Math.sin(a), ny = Math.cos(a);
    var c0 = nx * W + ny * H + 1;                         // 摺線還在右下角外面：沒捲
    var c = c0 * (1 - (1 - Math.pow(1 - t, 1.7))); // 一開始就掀得快一點（從正上方看，掀起的角要早點看得到）
    c = Math.max(c, nx * W);                              // 摺線不能越過夾子下緣（夾住的那一排不能動）
    var r = CURL.radius * Math.min(1, 3.2 * t * (1 - t) + (t < 0.5 ? 0.15 : 0)) * (1 - Math.pow(t, 6));
    return { nx: nx, ny: ny, c: c, r: Math.max(0.01, r) };
  }
  function curlPoint(x, y, t, W, H, st) {
    st = st || curlState(t, W, H);
    var s = st.nx * x + st.ny * y - st.c;                 // 超過摺線多遠
    if (s <= 0) return [x, y, 0];
    var r = st.r, half = Math.PI * r, along, z;
    if (s < half) { along = r * Math.sin(s / r); z = r * (1 - Math.cos(s / r)); }
    else { along = -(s - half); z = 2 * r; }              // 已經繞過圓柱：平躺、背面朝上
    return [x - st.nx * (s - along), y - st.ny * (s - along), z];
  }
  BA.curlState = curlState;
  BA.curlPoint = curlPoint;

  // 瀏覽器：在 canvas 上畫一張會捲的紙。opts: { W, H（紙寬高 px）, ox, oy（摺線左端在 canvas 上的位置 px）, cw, ch（canvas CSS 大小）, back（背面圖） }
  BA.pageCurl = function (canvas, opts) {
    var T = root.THREE;
    if (!T) return null;
    var renderer;
    try { renderer = new T.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, premultipliedAlpha: true }); } catch (e) { return null; }
    var dpr = Math.min(2, root.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr); renderer.setSize(opts.cw, opts.ch, false); renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = T.SRGBColorSpace;
    var scene = new T.Scene();
    var D = 1100, cam = new T.PerspectiveCamera(2 * Math.atan(opts.ch / 2 / D) * 180 / Math.PI, opts.cw / opts.ch, 10, 5000);
    cam.position.set(0, 0, D); cam.lookAt(0, 0, 0);
    // 燈光校準：平放朝鏡頭的紙＝原圖顏色（Lambert 會除以 π：環境光＋桌燈×cosθ 要等於 π），只有彎起來的地方才變亮變暗；燈用白光，紙不會一翻就變黃
    var lampDir = new T.Vector3(-650, 520, 520), LAMP = 2.3; // 桌燈斜一點、亮一點：紙彎起來的地方亮暗才明顯
    scene.add(new T.AmbientLight(0xffffff, Math.PI - LAMP * lampDir.clone().normalize().z));
    var lamp = new T.DirectionalLight(0xffffff, LAMP); lamp.position.copy(lampDir); scene.add(lamp); // 桌燈在左上
    var W = opts.W, H = opts.H, SX = 36, SY = 46;
    var geo = new T.PlaneGeometry(W, H, SX, SY), pos = geo.attributes.position, base = new Float32Array(pos.count * 2);
    for (var i = 0; i < pos.count; i++) { base[2 * i] = pos.getX(i) + W / 2; base[2 * i + 1] = H / 2 - pos.getY(i); } // 紙面座標：左上為原點、y 往下
    var front = new T.CanvasTexture(opts.front || document.createElement('canvas'));
    front.colorSpace = T.SRGBColorSpace; front.generateMipmaps = false; front.minFilter = T.LinearFilter; // 紙差不多是 1:1 顯示：不用 mipmap，字才和平放時一樣清楚、一樣深
    var backTex = new T.Texture(); backTex.colorSpace = T.SRGBColorSpace; backTex.generateMipmaps = false; backTex.minFilter = T.LinearFilter;
    if (opts.back) { backTex.image = opts.back; backTex.needsUpdate = true; }
    if (opts.backRepeatY) backTex.repeat.set(1, opts.backRepeatY); // 紙背只取圖的下段（和正面一樣去掉夾子上方那截）
    var mFront = new T.MeshLambertMaterial({ map: front, side: T.FrontSide, transparent: true });
    var mBack = new T.MeshLambertMaterial({ map: backTex, side: T.BackSide, transparent: true });
    var mesh = new T.Group(); mesh.add(new T.Mesh(geo, mFront)); mesh.add(new T.Mesh(geo, mBack));
    scene.add(mesh);
    var cx = opts.cw / 2, cy = opts.ch / 2;
    function draw(t) {
      var st = curlState(t, W, H);
      for (var i = 0; i < pos.count; i++) {
        var p = curlPoint(base[2 * i], base[2 * i + 1], t, W, H, st);
        pos.setXYZ(i, opts.ox + p[0] - cx, cy - (opts.oy + p[1]), p[2]);
      }
      pos.needsUpdate = true; geo.computeVertexNormals();
      renderer.render(scene, cam);
    }
    return {
      setFront: function (c) { front.image = c; front.needsUpdate = true; },
      draw: draw,
      clear: function () { renderer.clear(); },
      dispose: function () { geo.dispose(); mFront.dispose(); mBack.dispose(); front.dispose(); backTex.dispose(); renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss(); },
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = { curlState: curlState, curlPoint: curlPoint, CURL: CURL };
})(typeof globalThis !== 'undefined' ? globalThis : this);
