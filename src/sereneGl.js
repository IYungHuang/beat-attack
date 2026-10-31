// Beat Attack — W18c-2 靜謐賜福的 WebGL 發光疊層（取代 2D 的 src/sceneSerene.js createSereneFx；建立失敗時呼叫端退回 2D）。
// 為什麼不放進 bgWhite：bgWhite 在牌桌下面，而且對局中 bloom 是關的（bgWhite.js render()）。這層疊在牌上面（z-index 4），
// 發光用「高斯柔邊點／光柱 shader＋additive」在 shader 內做，不加後處理 pass；白底上 additive 看不到，所以演出時先畫一層暗場（veil）。
// 座標：畫面 CSS px，原點 #viewport 左上、y 向下（同 getBoundingClientRect）；three 世界 = (x, −y)，正交相機一像素一單位。
// 時間：一律用「曲子拍數」（curStep / 4，音訊時鐘），暫停時不動。cue 記下開始拍 beat0；frame(beat) 每幀只更新 uniform。
// 分鏡數值全部【推測】；分鏡函式在 src/sceneSerene.js（BA.blessBeam、BA.lilyPointK、BA.lilyShard，Node 可測），GLSL 與其一致。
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
      var mobile = typeof navigator !== 'undefined' && (navigator.maxTouchPoints > 1 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent));
      var dprCap = mobile ? 1.0 : 1.5, dpr = 1, W = 1, H = 1, level = 0, lost = false;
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

      // ---- 暗場＋白閃（一般混合，最底層）----
      var veilU = { uRes: { value: v2(1, 1) }, uVeil: { value: 0 }, uFlash: { value: 0 }, uC: { value: new THREE.Vector3(VEIL[0], VEIL[1], VEIL[2]) } };
      var veil = mesh(quad(), mat(veilU,
        'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
        'uniform float uVeil, uFlash; uniform vec3 uC; varying vec2 vUv;\n' +
        'void main(){ float d = length(vUv - vec2(0.5, 0.45)) * 1.4; float a = min(0.85, uVeil * (0.85 + 0.75 * d));\n' +
        '  vec3 c = mix(uC, vec3(1.0, 0.97, 0.9), uFlash); a = max(a, uFlash * 0.85); gl_FragColor = vec4(c * a, a); }',
        THREE.CustomBlending), 0);
      veil.material.blendSrc = THREE.OneFactor; veil.material.blendDst = THREE.OneMinusSrcAlphaFactor;

      // ---- 百合點雲（主體＋拖尾殘影，共用幾何）----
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
        '  vA = k * (1.0 - smoothstep(0.85, 1.0, u)) * (b < 0.0 ? 0.0 : 1.0); vC = mix(vec3(' + BLUE.join(',') + '), vec3(' + GOLD.join(',') + '), aLum) * (1.0 + front * 1.6 + uPulse * 0.5 * aLum);\n' +
        '  gl_PointSize = (2.2 + 2.2 * aLum + front * 3.0) * persp * uPx * max(0.8, uH / 380.0) * (1.0 - 0.4 * u);\n' +
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x, -p.y, 0.0, 1.0); }';
      var LILY_FS = 'uniform float uAm; varying float vA; varying vec3 vC; void main(){ vec2 q = gl_PointCoord - 0.5; float d = dot(q, q); float a = (exp(-d * 14.0) * 0.55 + exp(-d * 70.0) * 0.6) * vA * uAm; gl_FragColor = vec4(vC * a, a); }';
      var lg = keep(new THREE.BufferGeometry()), lily = null, trail = null;
      function setCloud(cl) {
        if (!cl || lily) return;
        var n = Math.min(cl.n, maxPts);
        lg.setAttribute('position', new THREE.BufferAttribute(cl.pos.subarray(0, n * 3), 3));
        lg.setAttribute('aDelay', new THREE.BufferAttribute(cl.delay.subarray(0, n), 1));
        lg.setAttribute('aLum', new THREE.BufferAttribute(cl.lum.subarray(0, n), 1));
        lg.setAttribute('aSeed', new THREE.BufferAttribute(cl.seed.subarray(0, n), 1));
        lily = new THREE.Points(lg, mat(lilyU, LILY_VS, LILY_FS));
        lily.frustumCulled = false; lily.renderOrder = 7; lily.visible = false; scene.add(lily);
        var tU = Object.assign({}, lilyU, { uLag: { value: 0.12 }, uAm: { value: 0.45 } });
        trail = new THREE.Points(lg, mat(tU, LILY_VS, LILY_FS));
        trail.frustumCulled = false; trail.renderOrder = 6; trail.visible = false; scene.add(trail);
        applyLevel();
      }

      // ---- 百合光環＋地面光陣（同一張四邊形）----
      var haloU = { uC: lilyU.uC, uH: lilyU.uH, uRing: { value: 0 }, uGlyph: { value: 0 }, uT: { value: 0 }, uPulse: lilyU.uPulse };
      var halo = mesh(quad(), mat(haloU,
        'uniform vec2 uC; uniform float uH; varying vec2 vP;\n' +
        'void main(){ vP = vec2(position.x * 2.0, position.y * 2.0 + 0.55); vec2 p = uC + vec2(vP.x, -vP.y) * uH; gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x, -p.y, 0.0, 1.0); }',
        'uniform float uRing, uGlyph, uT, uPulse; varying vec2 vP;\n' +
        'void main(){ vec2 fc = vP - vec2(0.0, 0.58); float r = length(fc); float ang = atan(fc.y, fc.x);\n' +
        '  float R = 0.5 + 0.03 * uPulse; float ring = 0.55 * exp(-pow((r - R) * 110.0, 2.0)) + 0.25 * exp(-pow((r - R) * 22.0, 2.0)) + 0.18 * exp(-pow((r - R * 1.16) * 140.0, 2.0));\n' +
        '  float rays = pow(max(0.0, cos(ang * 12.0 + uT * 0.4)), 60.0) * exp(-r * 3.0) * smoothstep(0.05, 0.3, r) * 0.18;\n' +
        '  float glow = exp(-r * r * 7.0) * 0.18;\n' +
        '  float a = (ring + rays + glow) * uRing * (0.8 + 0.4 * uPulse);\n' +
        '  vec2 g = vP * vec2(1.0, 4.0); float gr = length(g); float gr2 = gr / max(0.05, uGlyph);\n' +
        '  float glyph = (exp(-pow((gr2 - 0.5) * 18.0, 2.0)) + 0.6 * exp(-pow((gr2 - 0.32) * 26.0, 2.0)) + exp(-gr * gr * 30.0) * 0.6) * min(1.0, uGlyph * 1.5);\n' +
        '  a += glyph * 0.7; gl_FragColor = vec4(vec3(1.0, 0.9, 0.68) * a, min(a, 1.0)); }'), 5);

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
        veilU.uRes.value.set(W, H); pxU.value = dpr;
      }
      function cue(c) {
        if (!c || lost) return;
        if (c.phase === 'lily') lilyCue = { center: c.center, height: c.height, bar: c.bar, beat0: c.beat0 };
        else if (c.phase === 'retargetLily' && lilyCue) { if (c.center) lilyCue.center = c.center; if (c.height) lilyCue.height = c.height; if (c.bar) lilyCue.bar = c.bar; }
        else if (c.phase === 'off') { lilyCue = null; }
      }
      function hideAll() { veil.visible = halo.visible = false; if (lily) { lily.visible = trail.visible = false; } }
      var calls = 0;
      function frame(beat) {
        if (lost) return;
        hideAll();
        var veilA = 0, flash = 0;
        haloU.uT.value = beat * 0.5;
        if (lilyCue && lily) {
          var lb = beat - lilyCue.beat0;
          if (lb > 10.5) lilyCue = null;
          else {
            lilyU.uBeat.value = lb; trail.material.uniforms.uBeat.value = lb;
            lilyU.uC.value.set(lilyCue.center.x, lilyCue.center.y); lilyU.uH.value = lilyCue.height; lilyU.uBar.value.set(lilyCue.bar.x, lilyCue.bar.y);
            trail.material.uniforms.uC.value.copy(lilyU.uC.value); trail.material.uniforms.uBar.value.copy(lilyU.uBar.value); trail.material.uniforms.uH.value = lilyCue.height;
            var rot = -0.26 + 0.52 * BA.sereneBeamLevel((lb - 2) / 6); lilyU.uRot.value = rot; trail.material.uniforms.uRot.value = rot;
            var pulse = lb >= 3 && lb < 8 ? Math.exp(-(lb % 1) * 4) : 0; lilyU.uPulse.value = pulse;
            veilA = Math.max(veilA, 0.4 * BA.sereneBeamLevel(lb * 2) * (1 - BA.sereneBeamLevel((lb - 9) * 1.5)));
            flash = lb >= 8 && lb < 8.35 ? 1 - (lb - 8) / 0.35 : 0;
            haloU.uRing.value = BA.sereneBeamLevel((lb - 3) / 1.5) * (1 - BA.sereneBeamLevel((lb - 8) * 2));
            haloU.uGlyph.value = lb < 0 ? 0 : Math.min(1, lb) * (1 - BA.sereneBeamLevel((lb - 4) / 2));
            halo.position.set(0, 0, 0); halo.visible = haloU.uRing.value > 0.002 || haloU.uGlyph.value > 0.002;
            lily.visible = true; trail.visible = lb >= 8 && level === 0;
          }
        }
        veilU.uVeil.value = veilA; veilU.uFlash.value = flash; veil.visible = veilA > 0.002 || flash > 0.002;
        var any = veil.visible || halo.visible || (lily && lily.visible);
        if (!any) { if (visible) { renderer.clear(); canvas.style.visibility = 'hidden'; visible = false; } calls = 0; return; }
        if (!visible) { canvas.style.visibility = 'visible'; visible = true; }
        renderer.render(scene, camera);
        calls = renderer.info.render.calls;
      }
      function clear() { lilyCue = null; hideAll(); if (visible) { renderer.clear(); canvas.style.visibility = 'hidden'; visible = false; } }
      canvas.style.visibility = 'hidden';
      return {
        resize: resize, cue: cue, frame: frame, clear: clear, setCloud: setCloud,
        hide: function () { if (visible) { renderer.clear(); canvas.style.visibility = 'hidden'; visible = false; } },
        degrade: function (lv) { if (lv > level) { level = lv; applyLevel(); } },
        busy: function () { return !!lilyCue; },
        dispose: function () { disposables.forEach(function (d) { try { d.dispose(); } catch (e) { /* 略 */ } }); try { renderer.dispose(); } catch (e) { /* 略 */ } },
        _stats: function () { return { visible: visible, drawCalls: calls, pts: lily ? Math.min(lg.attributes.position.count, lg.drawRange.count) : 0, level: level, lost: lost, lily: !!lilyCue }; },
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
