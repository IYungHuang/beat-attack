// Beat Attack — 靜謐賜福的 WebGL 疊層（W18c-2 起；W18c-3 只剩水晶百合點雲）。建立失敗時呼叫端退回 2D（src/sceneSerene.js createSereneFx）。
// 為什麼不放進 bgWhite：bgWhite 在牌桌下面，而且對局中 bloom 是關的（bgWhite.js render()）。這層疊在牌上面（z-index 4），
// 發光用高斯柔邊點＋additive 在 shader 內做，不加後處理 pass。W18c-3 起只剩水晶百合點雲（賜牌改用 CSS，光環／光陣／暗場／殘影都砍掉），注入時點雲轉金色。
// 座標：畫面 CSS px，原點 #viewport 左上、y 向下（同 getBoundingClientRect）；three 世界 = (x, −y)，正交相機一像素一單位。
// 時間：一律用「曲子拍數」（curStep / 4，音訊時鐘），暫停時不動。cue 記下開始拍 beat0；frame(beat) 每幀只更新 uniform。
// 分鏡數值全部【推測】：長出（每點依 aDelay 在 0～4 拍聚合）、展示（慢轉）、第 8 拍起轉金並沿弧線飛進能量條（依 aSeed 錯開），都寫在 LILY_VS。
// 設計：docs/design/w18c-serene-blessing-design.md 附錄；計畫：docs/construction/w18c2-serene-fx-plan.md。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  var GOLD = [1.0, 0.86, 0.56], BLUE = [0.66, 0.82, 1.0], VEIL = [0.04, 0.055, 0.11];

  var GLSL_SMOOTH = 'float sm(float x){x=clamp(x,0.0,1.0);return x*x*(3.0-2.0*x);}\n';

  BA.createSereneGl = function (o) {
    o = o || {};
    var THREE = o.THREE, canvas = o.canvas;
    try { if (o.reduced && o.reduced()) return null; } catch (e) { return null; }
    if (o.forceFail || !THREE || typeof THREE.WebGLRenderer !== 'function' || !canvas || typeof canvas.getContext !== 'function') return null;
    var renderer;
    try {
      var gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
      if (!gl) return null;
      renderer = new THREE.WebGLRenderer({ canvas: canvas, context: gl, alpha: true, antialias: false });
    } catch (e) { return null; }
    try { return build(); } catch (e) {
      try { console.warn('[sereneGl] 建立失敗，退回 2D：', e && e.message || e); } catch (e2) { /* 略 */ }
      try { renderer.dispose(); } catch (e3) { /* 略 */ }
      return null;
    }

    function build() {
      var dprCap = 1.0, warmed = false, dpr = 1, W = 1, H = 1, level = 0, lost = false;
      var maxPts = o.maxPts || 12000;
      renderer.setClearColor(0x000000, 0);
      var scene = new THREE.Scene();
      var camera = new THREE.OrthographicCamera(0, 1, 0, -1, -2000, 2000);
      var disposables = [];
      function keep(x) { disposables.push(x); return x; }
      canvas.addEventListener('webglcontextlost', function (ev) { ev.preventDefault(); lost = true; });
      function mat(u, vs, fs, blend) {
        return keep(new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, transparent: true, depthTest: false, depthWrite: false, blending: blend || THREE.AdditiveBlending }));
      }
      function quad() { return keep(new THREE.PlaneGeometry(1, 1)); }
      function mesh(g, m, order) { var x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = order; x.visible = false; scene.add(x); return x; }
      function v2(a, b) { return new THREE.Vector2(a || 0, b || 0); }

      var pxU = { value: 1 };
      var lilyU = { uBeat: { value: 0 }, uLag: { value: 0 }, uC: { value: v2() }, uH: { value: 300 }, uBar: { value: v2() }, uRot: { value: 0 }, uPx: pxU, uAm: { value: 1 }, uPulse: { value: 0 } };
      var LILY_VS = GLSL_SMOOTH +
        'attribute float aDelay, aLum, aSeed; uniform float uBeat, uLag, uH, uRot, uPx, uPulse; uniform vec2 uC, uBar; varying float vA; varying vec3 vC;\n' +
        'void main(){ float b = uBeat - uLag;\n' +
        '  float c = cos(uRot), s = sin(uRot); vec3 q = position; float x = q.x * c + q.z * s, z = -q.x * s + q.z * c; float persp = 1.0 / (1.0 - z * 0.45);\n' +
        '  vec2 tgt = uC + vec2(x * persp, -q.y) * uH;\n' +
        '  float k = sm((b / 4.0 - aDelay * 0.8) / 0.2);\n' +
        '  float ang = aSeed * 43.98, rad = (0.25 + fract(aSeed * 13.7)) * uH * 0.55; vec2 st = tgt + vec2(cos(ang), sin(ang) * 0.6) * rad + vec2(0.0, uH * 0.25);\n' +
        '  vec2 p = mix(st, tgt, k);\n' +
        '  float u = sm((b - 8.0 - aSeed * 0.5) / 1.5); vec2 ctl = (tgt + uBar) * 0.5 - vec2(0.0, 0.18 * length(uBar - tgt)); ctl.y = max(ctl.y, 40.0);\n' +
        '  p = mix(p, (1.0 - u) * (1.0 - u) * tgt + 2.0 * (1.0 - u) * u * ctl + u * u * uBar, step(8.0, b));\n' +
        '  float front = smoothstep(0.55, 0.75, k) * (1.0 - smoothstep(0.85, 1.0, k));\n' +
        '  vA = k * (1.0 - smoothstep(0.85, 1.0, u)) * (b < 0.0 ? 0.0 : 1.0); vC = mix(mix(vec3(' + BLUE.join(',') + '), vec3(' + GOLD.join(',') + '), aLum), vec3(1.0, 0.83, 0.42), sm((b - 8.0) * 4.0)) * (1.0 + front * 1.6 + uPulse * 0.5 * aLum);\n' +
        '  gl_PointSize = (2.2 + 2.2 * aLum + front * 3.0) * persp * uPx * max(0.8, uH / 380.0) * (1.0 - 0.4 * u);\n' +
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x, -p.y, 0.0, 1.0); }';
      var LILY_FS = 'uniform float uAm; varying float vA; varying vec3 vC; void main(){ vec2 q = gl_PointCoord - 0.5; float d = dot(q, q); float a = (exp(-d * 14.0) * 0.55 + exp(-d * 70.0) * 0.6) * vA * uAm; gl_FragColor = vec4(vC * a, a); }';
      var lg = keep(new THREE.BufferGeometry()), lily = null;
      function setCloud(cl) {
        if (!cl || lily) return;
        var n = Math.min(cl.n, maxPts);
        lg.setAttribute('position', new THREE.BufferAttribute(cl.pos.subarray(0, n * 3), 3));
        lg.setAttribute('aDelay', new THREE.BufferAttribute(cl.delay.subarray(0, n), 1));
        lg.setAttribute('aLum', new THREE.BufferAttribute(cl.lum.subarray(0, n), 1));
        lg.setAttribute('aSeed', new THREE.BufferAttribute(cl.seed.subarray(0, n), 1));
        lily = new THREE.Points(lg, mat(lilyU, LILY_VS, LILY_FS));
        lily.frustumCulled = false; lily.renderOrder = 7; lily.visible = false; scene.add(lily);
        applyLevel();
      }

      // ---- 狀態 ----
      var lilyCue = null; // { center, height, bar, beat0 }
      var visible = false;

      function applyLevel() {
        var r = Math.min(dprCap, level > 0 ? 1 : (root.devicePixelRatio || 1));
        if (r !== dpr) { dpr = r; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); }
        pxU.value = dpr;
        if (lily) lg.setDrawRange(0, level > 0 ? Math.floor(lg.attributes.position.count / 2) : Infinity);
      }
      function resize(w, h) {
        W = Math.max(1, w | 0); H = Math.max(1, h | 0);
        canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
        dpr = Math.min(dprCap, root.devicePixelRatio || 1); if (level > 0) dpr = 1;
        renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
        camera.left = 0; camera.right = W; camera.top = 0; camera.bottom = -H; camera.updateProjectionMatrix();
        pxU.value = dpr;
      }
      function cue(c) {
        if (!c || lost) return;
        if (c.phase === 'lily') lilyCue = { center: c.center, height: c.height, bar: c.bar, beat0: c.beat0 };
        else if (c.phase === 'retargetLily' && lilyCue) { if (c.center) lilyCue.center = c.center; if (c.height) lilyCue.height = c.height; if (c.bar) lilyCue.bar = c.bar; }
        else if (c.phase === 'off') { lilyCue = null; }
      }
      function hideAll() { if (lily) lily.visible = false; }
      var calls = 0;
      function frame(beat) {
        if (lost) return;
        hideAll();
        if (lilyCue && lily) {
          var lb = beat - lilyCue.beat0;
          if (lb > 10.5) lilyCue = null;
          else {
            lilyU.uBeat.value = lb;
            lilyU.uC.value.set(lilyCue.center.x, lilyCue.center.y); lilyU.uH.value = lilyCue.height; lilyU.uBar.value.set(lilyCue.bar.x, lilyCue.bar.y);
            lilyU.uRot.value = -0.26 + 0.52 * BA.sereneBeamLevel((lb - 2) / 6);
            lilyU.uPulse.value = lb >= 3 && lb < 8 ? Math.exp(-(lb % 1) * 4) : 0;
            lily.visible = true;
          }
        }
        var any = lily && lily.visible;
        if (!any) { if (visible) { renderer.clear(); canvas.style.visibility = 'hidden'; visible = false; } calls = 0; return; }
        if (!visible) { canvas.style.visibility = 'visible'; visible = true; }
        renderer.render(scene, camera);
        calls = renderer.info.render.calls;
      }
      function clear() { lilyCue = null; hideAll(); if (visible) { renderer.clear(); canvas.style.visibility = 'hidden'; visible = false; } }
      canvas.style.visibility = 'hidden';
      return {
        resize: resize, cue: cue, frame: frame, clear: clear, setCloud: setCloud,
        warm: function () { // 預先編譯百合的繪圖程式並上傳點雲（畫一次到隱藏的 canvas），開演第一拍不會卡
          if (!lily || warmed || lost) return;
          try { lily.visible = true; renderer.compile(scene, camera); renderer.render(scene, camera); } catch (e) { /* 略 */ }
          lily.visible = false; renderer.clear(); warmed = true;
        },
        hide: function () { if (visible) { renderer.clear(); canvas.style.visibility = 'hidden'; visible = false; } },
        degrade: function (lv) { if (lv > level) { level = lv; applyLevel(); } },
        busy: function () { return !!lilyCue; },
        dispose: function () { disposables.forEach(function (d) { try { d.dispose(); } catch (e) { /* 略 */ } }); try { renderer.dispose(); } catch (e) { /* 略 */ } },
        _stats: function () { return { visible: visible, drawCalls: calls, pts: lily ? Math.min(lg.attributes.position.count, lg.drawRange.count) : 0, level: level, lost: lost, lily: !!lilyCue, warmed: warmed, beat: lilyU.uBeat.value }; },
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
