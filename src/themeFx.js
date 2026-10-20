/* Beat Attack 首頁主題切換轉場：把目前的 3D 背景畫面讀回成像素 → 拆成一格格彩色粒子（依取樣像素上色）
 * → 螺旋／curl 擾動散開、往鏡頭飛 → 新主題場景在後方開始播放 → 粒子以新場景首幀顏色重新聚合後淡出。
 * - 新場景首幀於轉場初期（新場景畫出第一幀後）才取樣；取不到時只做散開＋淡出
 * - prefers-reduced-motion：只做原畫面柔和淡出（無粒子）
 * - 無 WebGL／讀回失敗：呼叫端直接即時切換
 * 對外：BA.readbackFrame(renderer, draw) 與 BA.createThemeFx(canvas)
 */
(function (root) {
  'use strict';
  const BA = root.BA = root.BA || {};

  // 立即畫一幀並讀回（同一呼叫內讀取，不需 preserveDrawingBuffer）；縮到寬 ≤ 1920（依 devicePixelRatio，原 960 早期畫面偏塊狀）；全黑／全透明視為失敗
  BA.readbackFrame = function (renderer, draw) {
    try {
      renderer.setRenderTarget(null);
      draw();
      const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      if (!w || !h) return null;
      const full = new Uint8Array(w * h * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, full);
      const sc = Math.max(1, Math.ceil(w / Math.min(1920, 1280 * Math.min(root.devicePixelRatio || 1, 1.5)))), ow = Math.floor(w / sc), oh = Math.floor(h / sc), px = new Uint8Array(ow * oh * 4);
      let sum = 0;
      for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
        const s = ((y * sc) * w + x * sc) * 4, d = (y * ow + x) * 4;
        px[d] = full[s]; px[d + 1] = full[s + 1]; px[d + 2] = full[s + 2]; px[d + 3] = 255; sum += full[s] + full[s + 1] + full[s + 2];
      }
      if (sum === 0) return null;
      return { w: ow, h: oh, px }; // 列由下往上（GL 慣例）
    } catch (e) { return null; }
  };

  const VS = /* glsl */`
    uniform sampler2D uA, uB; uniform float uT, uHasB, uAsp, uCell, uDist;
    attribute vec2 aG; attribute vec4 aR;
    varying vec3 vC; varying float vA;
    void main(){
      float t = uT;
      float st = length(aG - 0.5) * 0.6 + aR.x * 0.4;            // 由中心向外、帶亂數的錯開
      float a1 = smoothstep(0.0, 0.42, t * 1.3 - st * 0.35);
      float a2 = smoothstep(0.0, 0.4, t * 1.25 - 0.62 + (1.0 - st) * 0.1);
      float a = a1 * (1.0 - a2);
      vec3 p0 = vec3((aG.x - 0.5) * 2.0 * uAsp, (aG.y - 0.5) * 2.0, 0.0);
      float ang = a * (1.4 + aR.y * 2.4);                          // 螺旋
      float c = cos(ang), s = sin(ang);
      vec2 q = vec2(c * p0.x - s * p0.y, s * p0.x + c * p0.y) * (1.0 + a * (0.25 + aR.z * 0.9));
      vec3 p = vec3(q, a * (0.3 + aR.w * 1.7));                     // 往鏡頭飛
      p += vec3(sin(p0.y * 3.1 + t * 7.0 + aR.x * 6.3), cos(p0.x * 2.7 + t * 6.0 + aR.y * 6.3), sin(p0.x * 1.9 + p0.y * 2.3 + t * 5.0)) * 0.13 * a;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      vec3 ca = texture2D(uA, aG).rgb, cb = texture2D(uB, aG).rgb;
      float cm = uHasB * smoothstep(0.3, 0.72, t);
      vC = mix(ca, cb, cm);
      gl_PointSize = clamp(uCell * (uDist / max(0.2, -mv.z)) * mix(1.45, 0.75, a), 1.0, 64.0);
      vA = (1.0 - a * 0.3) * (1.0 - smoothstep(0.84, 1.0, t)) * mix(1.0 - a2, 1.0, uHasB);
    }`;
  const FS = /* glsl */`
    varying vec3 vC; varying float vA;
    void main(){ vec2 d = gl_PointCoord - 0.5; float r = max(abs(d.x), abs(d.y)) * 2.0; float a = vA * (1.0 - smoothstep(0.8, 1.0, r));
      if (a < 0.004) discard; gl_FragColor = vec4(vC * a, a); }`;
  const QVS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const QFS = 'uniform sampler2D uA; uniform float uQA; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(uA, vUv).rgb * uQA, uQA); }';

  BA.createThemeFx = function (canvas) {
    const THREE = root.THREE;
    if (!THREE) throw new Error('no three');
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true });
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene(), FOV = 40, DIST = 1 / Math.tan((FOV / 2) * Math.PI / 180);
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 50); camera.position.z = DIST;
    const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
    const U = { uA: { value: blank }, uB: { value: blank }, uT: { value: 0 }, uHasB: { value: 0 }, uAsp: { value: 1 }, uCell: { value: 4 }, uDist: { value: DIST } };
    const blend = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
    const pMat = new THREE.ShaderMaterial(Object.assign({ vertexShader: VS, fragmentShader: FS, uniforms: U }, blend));
    const qU = { uA: U.uA, uQA: { value: 0 } };
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial(Object.assign({ vertexShader: QVS, fragmentShader: QFS, uniforms: qU }, blend)));
    quad.frustumCulled = false; quad.renderOrder = 2; scene.add(quad);
    let pts = null, ptsKey = '', run = null, animId = 0, last = 0, manual = false, runs = 0;
    const texOf = (s) => { const t = new THREE.DataTexture(s.px, s.w, s.h, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

    function ensurePoints(n, asp) {
      const cols = Math.max(8, Math.round(Math.sqrt(n * asp))), rows = Math.max(6, Math.round(n / cols)), key = cols + 'x' + rows;
      if (key !== ptsKey) {
        if (pts) { scene.remove(pts); pts.geometry.dispose(); }
        const N = cols * rows, g = new Float32Array(N * 2), r = new Float32Array(N * 4), pos = new Float32Array(N * 3);
        let seed = 12345; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) { g[k * 2] = (i + 0.5) / cols; g[k * 2 + 1] = (j + 0.5) / rows; r.set([rnd(), rnd(), rnd(), rnd()], k * 4); }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aG', new THREE.BufferAttribute(g, 2)); geo.setAttribute('aR', new THREE.BufferAttribute(r, 4));
        pts = new THREE.Points(geo, pMat); pts.frustumCulled = false; pts.renderOrder = 1; scene.add(pts); ptsKey = key;
      }
      return { cols, rows };
    }
    function finish() {
      if (!run) return;
      const done = run.onDone; run = null;
      canvas.style.display = 'none';
      [U.uA, U.uB].forEach((u) => { if (u.value !== blank) u.value.dispose(); u.value = blank; });
      if (done) try { done(); } catch (e) { /* ignore */ }
    }
    function step(dt) {
      if (!run) return;
      run.t = Math.min(1, run.t + dt / run.dur);
      const t = run.t;
      if (!run.reduced && !run.hasB && run.getB && t > 0.06 && t < 0.6 && run.tries++ < 30) {
        const s = run.getB();
        if (s) { U.uB.value = texOf(s); U.uHasB.value = 1; run.hasB = true; }
      }
      U.uT.value = t;
      qU.uQA.value = run.reduced ? 1 - t * t * (3 - 2 * t) : 1 - Math.min(1, t / 0.16);
      if (pts) pts.visible = !run.reduced;
      renderer.render(scene, camera);
      if (t >= 1) finish();
    }
    function loop(now) {
      animId = 0;
      if (!run) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
      if (!manual) step(dt);
      animId = requestAnimationFrame(loop);
    }
    return {
      // snapA：舊畫面像素；getB：取新場景首幀（回傳 null 代表還沒畫好）；o：{ reduced, count, dur, onDone }
      run: function (snapA, getB, o) {
        o = o || {};
        this.cancel();
        if (!snapA) return false;
        const w = canvas.clientWidth || root.innerWidth, h = canvas.clientHeight || root.innerHeight, dpr = Math.min(root.devicePixelRatio || 1, 1.5);
        renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
        camera.aspect = w / h; camera.updateProjectionMatrix(); U.uAsp.value = w / h;
        U.uA.value = texOf(snapA); U.uHasB.value = 0;
        if (!o.reduced) { const g = ensurePoints(o.count || 30000, w / h); U.uCell.value = (h * dpr) / g.rows; }
        run = { t: 0, dur: o.reduced ? 0.6 : (o.dur || 2.0), reduced: !!o.reduced, getB, hasB: false, tries: 0, onDone: o.onDone };
        runs++;
        canvas.style.display = '';
        step(0);
        last = performance.now();
        if (!animId) animId = requestAnimationFrame(loop);
        return true;
      },
      cancel: function () { finish(); },
      active: function () { return !!run; },
      _manual: function (on) { manual = !!on; },
      _advance: function (dt, n) { for (let i = 0; i < (n || 1); i++) step(dt); },
      _stats: function () { return { active: !!run, t: run ? +run.t.toFixed(3) : 1, hasB: !!(run && run.hasB), n: pts && !(run && run.reduced) ? pts.geometry.attributes.aG.count : 0, reduced: !!(run && run.reduced), runs }; },
      destroy: function () { this.cancel(); renderer.dispose(); },
    };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
