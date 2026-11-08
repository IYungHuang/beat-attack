/* Beat Attack 首頁主題切換轉場（第 3 輪重寫）：
 * 1. 切換前先把目前的 3D 背景以「全解析度」讀回並立刻鋪滿覆蓋層（同步畫出第一幀）→ 之後才切換主題，新場景不會先閃出來
 * 2. 舊畫面以「雜訊＋由中心向外」的溶解門檻逐像素消失（每個像素仍是原解析度，不再是方格馬賽克），
 *    溶解邊緣微亮；每個消失的位置同時放出一顆細小柔邊圓點粒子（依原畫面該處顏色），沿亂流飄散淡出 → 露出後方已在播放的新主題
 * 3. 粒子大小與數量依 devicePixelRatio 與畫面大小計算（約每 3.2 CSS px 一顆，低畫質 6px），柔邊高斯圓點
 * - prefers-reduced-motion：只做原畫面柔和淡出（無粒子，0.6 秒）
 * - 無 WebGL／讀回失敗：呼叫端直接即時切換
 * - 連續快速切換：cancel() 後以目前畫面重新開始（最後一次生效）
 * 對外：BA.readbackFrame(renderer, draw) 與 BA.createThemeFx(canvas)
 */
(function (root) {
  'use strict';
  const BA = root.BA = root.BA || {};

  // 立即畫一幀並讀回（同一呼叫內讀取，不需 preserveDrawingBuffer）；保留原解析度（寬 > 2560 才整數倍縮小），全黑視為失敗
  BA.readbackFrame = function (renderer, draw) {
    try {
      renderer.setRenderTarget(null);
      draw();
      const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      if (!w || !h) return null;
      const full = new Uint8Array(w * h * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, full);
      return finishReadback(full, w, h);
    } catch (e) { return null; }
  };
  function finishReadback(full, w, h) {
    let sum = 0;
    for (let i = 0; i < full.length; i += 4 * 97) sum += full[i] + full[i + 1] + full[i + 2];
    if (sum === 0) return null;
    const sc = Math.max(1, Math.ceil(w / 2560));
    if (sc === 1) { for (let i = 3; i < full.length; i += 4) full[i] = 255; return { w, h, px: full }; }
    const ow = Math.floor(w / sc), oh = Math.floor(h / sc), px = new Uint8Array(ow * oh * 4);
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
      const s = ((y * sc) * w + x * sc) * 4, d = (y * ow + x) * 4;
      px[d] = full[s]; px[d + 1] = full[s + 1]; px[d + 2] = full[s + 2]; px[d + 3] = 255;
    }
    return { w: ow, h: oh, px }; // 列由下往上（GL 慣例）
  }
  // 同上，但不等顯示卡：WebGL2 先讀進顯示卡上的緩衝區，等柵欄完成後幾幀再取回（同步 readPixels 在 Retina 上要擋 50～80 ms）。
  // 回傳 Promise（失敗為 null）；沒有 WebGL2 就退回同步版
  BA.readbackFrameAsync = function (renderer, draw) {
    let gl, buf, fence;
    try {
      gl = renderer.getContext();
      if (typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) return Promise.resolve(BA.readbackFrame(renderer, draw));
      renderer.setRenderTarget(null);
      draw();
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      if (!w || !h) return Promise.resolve(null);
      // 先在顯示卡上縮成一半再讀（轉場的馬賽克用不到 Retina 全解析度；取回的資料少四倍）
      const sc = Math.max(1, Math.ceil(w / 1600)), ow = Math.floor(w / sc), oh = Math.floor(h / sc), tmp = [];
      const mkFb = (W, H) => { const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, W, H); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb); tmp.push([fb, rb]); return fb; };
      if (sc > 1) {
        const full = mkFb(w, h), half = mkFb(ow, oh);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, full);
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); // 預設畫布可能是多重取樣：先原尺寸解析
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, full); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, half);
        gl.blitFramebuffer(0, 0, w, h, 0, 0, ow, oh, gl.COLOR_BUFFER_BIT, gl.LINEAR);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, half);
      } else gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      buf = gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, ow * oh * 4, gl.STREAM_READ);
      gl.readPixels(0, 0, ow, oh, gl.RGBA, gl.UNSIGNED_BYTE, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindRenderbuffer(gl.RENDERBUFFER, null);
      tmp.forEach(([fb, rb]) => { gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(rb); });
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      return new Promise((res) => {
        const t0 = performance.now();
        const poll = () => {
          try {
            const st = gl.clientWaitSync(fence, 0, 0);
            if (st === gl.WAIT_FAILED || performance.now() - t0 > 3000) { gl.deleteSync(fence); gl.deleteBuffer(buf); res(null); return; }
            if (st === gl.TIMEOUT_EXPIRED) { setTimeout(poll, 4); return; }
            gl.deleteSync(fence);
            const full = new Uint8Array(ow * oh * 4);
            gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf);
            gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, full);
            gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
            gl.deleteBuffer(buf);
            res(finishReadback(full, ow, oh));
          } catch (e) { res(null); }
        };
        setTimeout(poll, 4);
      });
    } catch (e) {
      try { if (gl && buf) { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(buf); } } catch (e2) { /* 略 */ }
      return Promise.resolve(null);
    }
  };

  // 溶解門檻 d(uv) ∈ (0,1)：雜訊（3 層 value noise）＋由中心向外；覆蓋層與粒子共用同一函式 → 粒子剛好在該像素消失時誕生
  const DISSOLVE_GLSL = /* glsl */`
    uniform float uAsp, uSeed;
    float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    float dissolveAt(vec2 uv){
      vec2 q = vec2(uv.x * uAsp, uv.y) * 2.6 + uSeed;
      float n = vn(q) * 0.55 + vn(q * 2.3 + 7.1) * 0.3 + vn(q * 6.1 - 3.7) * 0.15;
      float r = length((uv - 0.5) * vec2(uAsp, 1.0)) / length(vec2(uAsp, 1.0) * 0.5);
      return clamp(0.02 + 0.96 * (n * 0.55 + r * 0.45), 0.0, 1.0);
    }`;
  const LIFE = 0.32; // 粒子壽命（以溶解進度為單位）
  const VS = /* glsl */`
    uniform sampler2D uA; uniform float uP, uSize, uTime;
    attribute vec2 aG; attribute vec4 aR;
    varying vec3 vC; varying float vA;
    ${DISSOLVE_GLSL}
    void main(){
      float d = dissolveAt(aG);
      float age = (uP - d) / ${LIFE.toFixed(2)};
      if (age <= 0.0 || age >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; vC = vec3(0.0); return; }
      vec2 p = vec2(aG.x * uAsp, aG.y);
      vec2 out0 = normalize(aG - 0.5 + 1e-4) * vec2(1.0, 1.0);
      float a = age, ang = aR.x * 6.2832 + uTime * (0.6 + aR.y);
      // 亂流飄散：外推＋上浮＋旋渦擺動，越老越快
      p += (out0 * (0.05 + 0.12 * aR.z) + vec2(0.0, 0.035 + 0.05 * aR.w)) * a * (0.6 + a)
        + vec2(cos(ang), sin(ang)) * 0.018 * a
        + vec2(vn(aG * 9.0 + uTime * 0.7) - 0.5, vn(aG * 9.0 - uTime * 0.6 + 5.0) - 0.5) * 0.09 * a * a;
      gl_Position = vec4((p.x / uAsp) * 2.0 - 1.0, p.y * 2.0 - 1.0, 0.0, 1.0);
      vC = texture2D(uA, aG).rgb * (1.25 - 0.35 * a) + 0.04;
      vA = (1.0 - a) * (1.0 - a) * smoothstep(0.0, 0.08, a);
      gl_PointSize = uSize * (1.15 - 0.5 * a) * (0.75 + 0.5 * aR.w);
    }`;
  const FS = /* glsl */`
    varying vec3 vC; varying float vA;
    void main(){ vec2 d = gl_PointCoord - 0.5; float r2 = dot(d, d); if (r2 > 0.25) discard;
      float a = vA * exp(-r2 * 10.0); if (a < 0.003) discard; gl_FragColor = vec4(vC * a, a); }`;
  const QVS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const QFS = /* glsl */`
    uniform sampler2D uA; uniform float uP, uQA, uReduced; varying vec2 vUv;
    ${DISSOLVE_GLSL}
    void main(){
      vec3 c = texture2D(uA, vUv).rgb;
      float a = uQA;
      if (uReduced < 0.5) {
        float d = dissolveAt(vUv), e = d - uP;          // e > 0：尚未溶解
        a = smoothstep(0.0, 0.012, e);
        float edge = 1.0 - smoothstep(0.0, 0.05, e);    // 溶解邊緣微亮
        c += (c * 0.9 + 0.06) * edge * a;
      }
      gl_FragColor = vec4(c * a, a);
    }`;

  BA.createThemeFx = function (canvas) {
    const THREE = root.THREE;
    if (!THREE) throw new Error('no three');
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true });
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene(), camera = new THREE.Camera();
    const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
    const U = { uA: { value: blank }, uP: { value: 0 }, uAsp: { value: 1 }, uSeed: { value: 0 }, uSize: { value: 3 }, uTime: { value: 0 }, uQA: { value: 1 }, uReduced: { value: 0 } };
    const blend = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
    const pMat = new THREE.ShaderMaterial(Object.assign({ vertexShader: VS, fragmentShader: FS, uniforms: U }, blend));
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial(Object.assign({ vertexShader: QVS, fragmentShader: QFS, uniforms: U }, blend)));
    quad.frustumCulled = false; quad.renderOrder = 0; scene.add(quad);
    let pts = null, ptsKey = '', run = null, animId = 0, last = 0, manual = false, runs = 0;
    const texOf = (s) => { const t = new THREE.DataTexture(s.px, s.w, s.h, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };

    function ensurePoints(cols, rows) {
      const key = cols + 'x' + rows;
      if (key !== ptsKey) {
        if (pts) { scene.remove(pts); pts.geometry.dispose(); }
        const N = cols * rows, g = new Float32Array(N * 2), r = new Float32Array(N * 4), pos = new Float32Array(N * 3);
        let seed = 12345; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        // 每格內抖動取樣 → 沒有規則格線感
        for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) { g[k * 2] = (i + rnd()) / cols; g[k * 2 + 1] = (j + rnd()) / rows; r.set([rnd(), rnd(), rnd(), rnd()], k * 4); }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aG', new THREE.BufferAttribute(g, 2)); geo.setAttribute('aR', new THREE.BufferAttribute(r, 4));
        pts = new THREE.Points(geo, pMat); pts.frustumCulled = false; pts.renderOrder = 1; scene.add(pts); ptsKey = key;
      }
    }
    function finish() {
      if (!run) return;
      const done = run.onDone; run = null;
      canvas.style.display = 'none';
      if (U.uA.value !== blank) U.uA.value.dispose();
      U.uA.value = blank;
      if (done) try { done(); } catch (e) { /* ignore */ }
    }
    const ease = (x) => x * x * (3 - 2 * x);
    function step(dt) {
      if (!run) return;
      run.t = Math.min(1, run.t + dt / run.dur);
      const t = run.t;
      U.uTime.value += dt;
      if (run.reduced) { U.uQA.value = 1 - ease(t); U.uP.value = 0; }
      else {
        // 前 6% 完整停留（舊畫面凍結全覆蓋）→ 溶解；最後一顆粒子在 t=1 時剛好壽終
        const k = Math.max(0, (t - 0.06) / 0.94);
        const kk = Math.min(1, k); U.uP.value = (1 + LIFE) * (kk * kk * (3 - 2 * kk) * 0.6 + kk * 0.4); // 緩入緩出＋線性 → 中段畫面平均推進
        U.uQA.value = 1;
      }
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
      // snapA：舊畫面像素（全解析度）；getB：保留參數相容（不再使用）；o：{ reduced, cell（CSS px／顆）, count（上限）, dur, onDone }
      run: function (snapA, getB, o) {
        o = o || {};
        this.cancel();
        if (!snapA) return false;
        const w = canvas.clientWidth || root.innerWidth, h = canvas.clientHeight || root.innerHeight, dpr = Math.min(root.devicePixelRatio || 1, 2);
        renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
        U.uAsp.value = w / h; U.uSeed.value = (runs * 17.31) % 50;
        U.uA.value = texOf(snapA); U.uP.value = 0; U.uQA.value = 1; U.uReduced.value = o.reduced ? 1 : 0;
        if (!o.reduced) {
          let cell = o.cell || 3.2; const cap = o.count || 120000;
          if ((w / cell) * (h / cell) > cap) cell = Math.sqrt((w * h) / cap);
          ensurePoints(Math.max(8, Math.round(w / cell)), Math.max(6, Math.round(h / cell)));
          U.uSize.value = cell * dpr * 1.25; // 裝置像素：略大於格距 → 柔邊互相銜接
        }
        run = { t: 0, dur: o.reduced ? 0.6 : (o.dur || 2.0), reduced: !!o.reduced, onDone: o.onDone };
        runs++;
        canvas.style.display = '';
        step(0); // 同步畫出全覆蓋的舊畫面（呼叫端之後才切主題）
        last = performance.now();
        if (!animId) animId = requestAnimationFrame(loop);
        return true;
      },
      cancel: function () { finish(); },
      active: function () { return !!run; },
      _manual: function (on) { manual = !!on; },
      _advance: function (dt, n) { for (let i = 0; i < (n || 1); i++) step(dt); },
      _stats: function () {
        return { active: !!run, t: run ? +run.t.toFixed(3) : 1, p: +U.uP.value.toFixed(3), hasB: false, n: pts && !(run && run.reduced) ? pts.geometry.attributes.aG.count : 0,
          size: +U.uSize.value.toFixed(2), texW: U.uA.value.image ? U.uA.value.image.width : 0, reduced: !!(run && run.reduced), runs, shown: canvas.style.display !== 'none' };
      },
      destroy: function () { this.cancel(); renderer.dispose(); },
    };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
