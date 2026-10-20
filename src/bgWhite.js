/* Beat Attack 極白主題（white）首頁背景：GPU 粒子人體 × 柔和緞帶 × 樣條鏡頭
 * - 人體模型：assets/models/figure-{a,b}.js（base64 內嵌，file:// 可載入；延遲以 <script> 注入）
 * - 粒子：自製面積加權表面取樣（等同 MeshSurfaceSampler），A/B 兩姿態依高度配對，可散開→重聚變形
 * - 胸部／骨盆區：取樣密度降低＋粒子淡化＋柔霧遮罩（品味優先，不做性感化）
 * - 鏡頭：封閉 CatmullRom 樣條（位置／注視點／FOV），速度剖面在定格鏡位平滑減速，四元數 slerp 平滑朝向
 * - 節拍：粒子呼吸、鏡頭推近；prefers-reduced-motion 時鏡頭定格、無推近、漂移減弱
 * 對外 API 與 bg3d 相同：setTheme / setQuality / updateParallax / pulse / resize / destroy，另有 setActive。
 */
(function (root) {
  'use strict';
  const BA = root.BA = root.BA || {};
  const THREE = root.THREE;

  const MODEL_SRC = { a: 'assets/models/figure-a.js', b: 'assets/models/figure-b.js' };

  function loadModels(cb) {
    const need = Object.keys(MODEL_SRC).filter((k) => !(BA.whiteModels && BA.whiteModels[k]));
    if (!need.length) { cb(); return; }
    let left = need.length;
    need.forEach((k) => {
      const s = document.createElement('script');
      s.src = MODEL_SRC[k];
      s.onload = () => { if (--left === 0) cb(); };
      s.onerror = () => { console.error('[bgWhite] model load failed', MODEL_SRC[k]); };
      document.head.appendChild(s);
    });
  }

  function b64ToBuf(b64) {
    const bin = atob(b64); const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }

  function decodeModel(m) {
    const q = new Int16Array(b64ToBuf(m.pos));
    const pos = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) { const k = i % 3; pos[i] = q[i] * m.scale[k] + m.offset[k]; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(b64ToBuf(m.idx)), 1));
    g.computeVertexNormals();
    g.computeBoundingBox();
    return g;
  }

  // 柔霧區（模型空間橢球）：中心 xyz、半徑 xyz。依 preview 正面／側面視圖量測。
  const ZONES = {
    a: [[-0.04, 0.575, 0.10, 0.20, 0.10, 0.17], [-0.05, 0.12, 0.02, 0.17, 0.12, 0.22]],
    b: [[-0.10, 0.60, 0.10, 0.20, 0.11, 0.18], [-0.13, 0.20, 0.00, 0.17, 0.12, 0.24]],
  };
  function zoneWeight(zs, x, y, z) {
    let w = 0;
    for (const zn of zs) {
      const dx = (x - zn[0]) / zn[3], dy = (y - zn[1]) / zn[4], dz = (z - zn[2]) / zn[5];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      w = Math.max(w, 1 - smooth(0.6, 1.0, d));
    }
    return w;
  }
  function smooth(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  // 面積加權表面取樣（含柔霧區拒絕取樣），回傳 [x,y,z,nx,ny,nz]*n
  function sampleSurface(geo, n, zones, rnd, boost) {
    const P = geo.attributes.position.array, N = geo.attributes.normal.array, I = geo.index.array;
    const tc = I.length / 3, cum = new Float64Array(tc);
    let acc = 0;
    for (let t = 0; t < tc; t++) {
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      acc += Math.sqrt(cx * cx + cy * cy + cz * cz) * 0.5 * (boost ? boost((P[a + 1] + P[b + 1] + P[c + 1]) / 3) : 1); cum[t] = acc;
    }
    const out = new Float32Array(n * 6);
    let k = 0, guard = 0;
    while (k < n && guard++ < n * 20) {
      const r = rnd() * acc; let lo = 0, hi = tc - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < r) lo = mid + 1; else hi = mid; }
      let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v;
      const a = I[lo * 3] * 3, b = I[lo * 3 + 1] * 3, c = I[lo * 3 + 2] * 3;
      const x = P[a] * w + P[b] * u + P[c] * v, y = P[a + 1] * w + P[b + 1] * u + P[c + 1] * v, z = P[a + 2] * w + P[b + 2] * u + P[c + 2] * v;
      if (rnd() < zoneWeight(zones, x, y, z) * 0.72) continue; // 柔霧區密度降至約 28%
      let nx = N[a] * w + N[b] * u + N[c] * v, ny = N[a + 1] * w + N[b + 1] * u + N[c + 1] * v, nz = N[a + 2] * w + N[b + 2] * u + N[c + 2] * v;
      const l = Math.hypot(nx, ny, nz) || 1;
      out.set([x, y, z, nx / l, ny / l, nz / l], k * 6); k++;
    }
    return out;
  }

  function mulberry(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  const GLSL_ZONES = /* glsl */`
    uniform vec3 uZc[4]; uniform vec3 uZr[4];
    float zoneW(vec3 p, int base){
      float w = 0.0;
      for (int i = 0; i < 2; i++) { vec3 d = (p - uZc[base + i]) / uZr[base + i]; w = max(w, 1.0 - smoothstep(0.55, 1.05, length(d))); }
      return w;
    }`;

  const PARTICLE_VS = /* glsl */`
    uniform float uDpr, uTime, uMorph, uDisp, uBeat, uFace, uPix, uSize, uFocus, uDof, uCurl, uAlpha, uFogNear, uFogFar;
    uniform vec3 uLight, uShadow, uFogCol;
    attribute vec3 aPosB; attribute vec3 aNorA; attribute vec3 aNorB; attribute vec4 aRnd;
    varying vec3 vCol; varying float vA;
    ${GLSL_ZONES}
    vec3 curlF(vec3 p, float t, float a, float b){
      return vec3(
        -b*sin(p.x*a+t)*sin(p.y*b) - a*cos(p.z*a+t)*cos(p.x*b),
        -b*sin(p.y*a+t)*sin(p.z*b) - a*cos(p.x*a+t)*cos(p.y*b),
        -b*sin(p.z*a+t)*sin(p.x*b) - a*cos(p.y*a+t)*cos(p.z*b));
    }
    void main(){
      float s = clamp(uMorph * 1.7 - aRnd.x * 0.7, 0.0, 1.0); s = s*s*(3.0-2.0*s);
      float trans = sin(3.14159265 * s);
      vec3 p = mix(position, aPosB, s);
      vec3 nr = normalize(mix(aNorA, aNorB, s) + 1e-4);
      float head = aRnd.w * (1.0 - s);
      float disp = uDisp * (1.0 - head * uFace * 0.92) + trans * 0.85;
      p += nr * (uBeat * 0.014 * (0.4 + aRnd.y) + sin(uTime * 1.4 + aRnd.z * 6.2832) * 0.0025);
      float t = uTime * 0.32 + aRnd.z * 0.4;
      vec3 c = curlF(p * 2.1, t, 1.0, 1.3) * 0.6 + curlF(p * 4.7 + 3.1, t * 1.6, 1.0, 1.0) * 0.3;
      p += c * uCurl * (0.006 + disp * 0.16 * (0.5 + aRnd.y));
      p += nr * disp * 0.07 * aRnd.y;
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vec4 mv = viewMatrix * wp;
      gl_Position = projectionMatrix * mv;
      float d = -mv.z;
      vec3 n = normalize(mat3(modelMatrix) * nr);
      vec3 v = normalize(cameraPosition - wp.xyz);
      float lam = dot(n, uLight) * 0.5 + 0.5;
      float rim = pow(1.0 - abs(dot(n, v)), 3.0);
      vec3 col = mix(mix(uShadow, vec3(1.0), 0.3), vec3(1.28), smoothstep(0.3, 0.9, lam));
      col += vec3(0.4) * rim + vec3(0.25) * uBeat * aRnd.y;
      col = mix(col, vec3(1.08), clamp(disp, 0.0, 1.0) * 0.5);
      float zw = mix(zoneW(position, 0), zoneW(aPosB, 2), s);
      float a = uAlpha * (0.55 + 0.45 * aRnd.y) * (1.0 - 0.6 * zw) * (1.0 - clamp(disp, 0.0, 1.0) * 0.45);
      float f = smoothstep(uFogNear, uFogFar, d);
      col = mix(col, uFogCol, f * 0.85); a *= 1.0 - f * 0.55;
      float coc = clamp(abs(d - uFocus) * uDof, 0.0, 3.0);
      float sz = uSize * (0.55 + aRnd.y * 0.9) * uPix / max(d, 0.05);
      gl_PointSize = clamp(sz + coc * uDpr * 5.0, 1.0, 40.0);
      vA = a / (1.0 + coc * coc * 1.2);
      vCol = col;
    }`;
  const PARTICLE_FS = /* glsl */`
    varying vec3 vCol; varying float vA;
    void main(){
      float r = length(gl_PointCoord - 0.5) * 2.0;
      float a = 1.0 - smoothstep(0.0, 1.0, r); a *= a;
      if (a * vA < 0.003) discard;
      gl_FragColor = vec4(vCol, a * vA);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  const SHELL_VS = /* glsl */`
    varying vec3 vN; varying vec3 vW; varying vec3 vP;
    void main(){ vP = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const SHELL_FS = /* glsl */`
    uniform float uOpacity; uniform int uZb; uniform vec3 uLight, uShadow;
    varying vec3 vN; varying vec3 vW; varying vec3 vP;
    ${GLSL_ZONES}
    void main(){
      vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
      float fr = pow(1.0 - abs(dot(n, v)), 2.4);
      float lam = dot(n, uLight) * 0.5 + 0.5;
      vec3 col = mix(uShadow, vec3(1.02), smoothstep(0.15, 0.95, lam)) + vec3(0.12) * fr;
      float zw = zoneW(vP, uZb);
      float a = (fr * 0.34 + 0.03 + (1.0 - lam) * 0.22) * uOpacity * (1.0 - 0.8 * zw);
      gl_FragColor = vec4(col, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  const RIBBON_VS = /* glsl */`
    uniform float uTime, uWidth, uAlpha;
    attribute float aSide; attribute float aU; attribute vec3 aTan; attribute vec3 aPar;
    varying float vSide; varying float vTrail; varying float vF;
    void main(){
      float h = fract(uTime * aPar.x + aPar.y);
      float d = fract(h - aU);
      float trail = (1.0 - smoothstep(0.0, aPar.z, d)) * smoothstep(0.0, 0.004, d);
      vec3 p = position + vec3(sin(uTime * 0.5 + aU * 18.0 + aPar.y * 6.0), cos(uTime * 0.4 + aU * 14.0), sin(uTime * 0.45 + aU * 11.0)) * 0.018;
      vec4 w = modelMatrix * vec4(p, 1.0);
      vec3 t = normalize(mat3(modelMatrix) * aTan);
      vec3 side = normalize(cross(t, normalize(cameraPosition - w.xyz)));
      w.xyz += side * aSide * uWidth * (0.25 + 0.75 * trail);
      vec4 mv = viewMatrix * w;
      gl_Position = projectionMatrix * mv;
      vSide = aSide; vTrail = trail; vF = -mv.z;
    }`;
  const RIBBON_FS = /* glsl */`
    uniform float uAlpha; uniform vec3 uShadow;
    varying float vSide; varying float vTrail; varying float vF;
    void main(){
      float e = 1.0 - vSide * vSide; e = e * e;
      vec3 col = mix(uShadow, vec3(1.22), vTrail);
      float a = (0.07 + 0.8 * vTrail) * e * uAlpha * (1.0 - smoothstep(4.0, 9.0, vF) * 0.6);
      gl_FragColor = vec4(col, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  const BG_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }';
  const BG_FS = /* glsl */`
    uniform vec3 uCool, uWarm, uHi; uniform float uT;
    varying vec2 vUv;
    void main(){
      float g = clamp(vUv.x * 0.55 + (1.0 - vUv.y) * 0.45 + sin(uT * 0.05) * 0.05, 0.0, 1.0);
      vec3 c = mix(uCool, uWarm, smoothstep(0.1, 0.95, g));
      float r = length((vUv - vec2(0.55, 0.58)) * vec2(1.2, 1.0));
      c = mix(uHi, c, smoothstep(0.0, 0.75, r));
      c *= 1.0 - smoothstep(0.55, 1.15, r) * 0.07;
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  function hazeTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  // 鏡位：位置、注視點、FOV、是否定格（dwell），以及該鏡位的人形狀態 [morph, disperse, face]
  const SHOTS = [
    { p: [0.55, 0.95, 0.6], t: [0.0, 0.78, 0.06], fov: 30, dwell: 1, st: [0, 0.38, 1] },   // 臉部特寫（臉凝聚、身體散成曲線）
    { p: [1.25, 0.55, 1.42], t: [0.0, 0.3, 0.0], fov: 35, dwell: 1, st: [0, 0.05, 0] },    // 四分之三身
    { p: [2.4, 0.2, -1.0], t: [0.0, 0.1, 0.0], fov: 40, dwell: 0, st: [1, 0.12, 0] },   // 全身環繞
    { p: [0.2, 0.6, -2.7], t: [0.0, 0.12, 0.0], fov: 40, dwell: 0, st: [1, 0.04, 0] },
    { p: [-2.45, -0.2, -0.6], t: [0.0, 0.1, 0.0], fov: 40, dwell: 0, st: [1, 0.06, 0] },
    { p: [-0.75, 0.62, 1.32], t: [0.0, 0.42, 0.0], fov: 33, dwell: 1, st: [0, 0.05, 0] },   // 四分之三身（左）
  ];
  const LOOP_SEC = 46;
  const IN_GAME_SHOT = { p: [0, 0.35, 3.6], t: [0, 0.15, 0], fov: 40 };

  function createBgWhite(canvas, opts) {
    opts = opts || {};
    const reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)');
    const isReduced = () => !!(reduce && reduce.matches) || !!opts.reducedMotion;
    const mobile = (root.matchMedia && root.matchMedia('(pointer: coarse)').matches) || (root.innerWidth || 1000) < 700;
    const MAX_N = mobile ? 16000 : 42000;
    let quality = opts.quality === 'low' ? 'low' : 'high';
    let width = canvas.clientWidth || root.innerWidth, height = canvas.clientHeight || root.innerHeight;
    let active = true, animId = 0, lastTime = performance.now(), clock = opts.startTime || 0;
    let beat = 0, kick = 0, parX = 0, parY = 0, parTX = 0, parTY = 0, ready = false;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.NeutralToneMapping || THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.02, 40);
    camera.position.set(1, 0.5, 1.2);

    const C = (h) => new THREE.Color(h);
    const SHADOW = C(0x7f8ea5), FOG = C(0xeceff1);
    const LIGHT = new THREE.Vector3(0.85, 0.35, 0.4).normalize(); // 柔和側光（右上）

    const bgMat = new THREE.ShaderMaterial({ vertexShader: BG_VS, fragmentShader: BG_FS, depthWrite: false, depthTest: false,
      uniforms: { uCool: { value: C(0xdfe4ea) }, uWarm: { value: C(0xefebe6) }, uHi: { value: C(0xf8f8f6) }, uT: { value: 0 } } });
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat); bg.frustumCulled = false; bg.renderOrder = -10; scene.add(bg);

    const figure = new THREE.Group(); scene.add(figure);
    const zoneU = { uZc: { value: [] }, uZr: { value: [] } };
    ['a', 'b'].forEach((k) => ZONES[k].forEach((z) => { zoneU.uZc.value.push(new THREE.Vector3(z[0], z[1], z[2])); zoneU.uZr.value.push(new THREE.Vector3(z[3], z[4], z[5])); }));

    let composer = null, bloom = null;
    if (THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass && THREE.OutputPass) {
      try {
        composer = new THREE.EffectComposer(renderer);
        composer.addPass(new THREE.RenderPass(scene, camera));
        bloom = new THREE.UnrealBloomPass(new THREE.Vector2(width, height), 0.3, 0.55, 1.0);
        composer.addPass(bloom);
        composer.addPass(new THREE.OutputPass());
      } catch (e) { composer = null; }
    }

    let pts = null, pMat = null, shells = [], ribbons = [], hazes = [];
    const pU = {
      uTime: { value: 0 }, uMorph: { value: 0 }, uDisp: { value: 0 }, uBeat: { value: 0 }, uFace: { value: 0 },
      uPix: { value: 1 }, uDpr: { value: 1 }, uSize: { value: 0.012 }, uFocus: { value: 2 }, uDof: { value: 1.6 }, uCurl: { value: 1 }, uAlpha: { value: 0.9 },
      uFogNear: { value: 2.2 }, uFogFar: { value: 7.5 }, uLight: { value: LIGHT }, uShadow: { value: SHADOW }, uFogCol: { value: FOG },
      uZc: zoneU.uZc, uZr: zoneU.uZr,
    };

    function build() {
      const gA = decodeModel(BA.whiteModels.a), gB = decodeModel(BA.whiteModels.b);
      const rnd = mulberry(20261019);
      const sa = sampleSurface(gA, MAX_N, ZONES.a, rnd, (y) => 1 + 2.2 * smooth(0.64, 0.74, y)), sb = sampleSurface(gB, MAX_N, ZONES.b, rnd);
      // 依高度配對（頭對頭、腳對腳），變形時粒子走最短的局部路徑
      const order = (s) => { const o = Array.from({ length: MAX_N }, (_, i) => i); o.sort((i, j) => s[i * 6 + 1] - s[j * 6 + 1]); return o; };
      const oa = order(sa), ob = order(sb);
      const PA = new Float32Array(MAX_N * 3), PB = new Float32Array(MAX_N * 3), NA = new Float32Array(MAX_N * 3), NB = new Float32Array(MAX_N * 3), R = new Float32Array(MAX_N * 4);
      // 洗牌，使 drawRange 子集（低畫質／對局）在全身均勻分布
      const perm = Array.from({ length: MAX_N }, (_, i) => i);
      for (let i = MAX_N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
      for (let r = 0; r < MAX_N; r++) {
        const i = perm[r], a = oa[r] * 6, b = ob[r] * 6;
        PA.set([sa[a], sa[a + 1], sa[a + 2]], i * 3); NA.set([sa[a + 3], sa[a + 4], sa[a + 5]], i * 3);
        PB.set([sb[b], sb[b + 1], sb[b + 2]], i * 3); NB.set([sb[b + 3], sb[b + 4], sb[b + 5]], i * 3);
        const yA = sa[a + 1];
        R.set([0.35 * (1 - r / MAX_N) + 0.65 * rnd(), rnd(), rnd(), smooth(0.6, 0.74, yA)], i * 4);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(PA, 3));
      g.setAttribute('aPosB', new THREE.BufferAttribute(PB, 3));
      g.setAttribute('aNorA', new THREE.BufferAttribute(NA, 3));
      g.setAttribute('aNorB', new THREE.BufferAttribute(NB, 3));
      g.setAttribute('aRnd', new THREE.BufferAttribute(R, 4));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
      pMat = new THREE.ShaderMaterial({ vertexShader: PARTICLE_VS, fragmentShader: PARTICLE_FS, uniforms: pU, transparent: true, depthWrite: false });
      pts = new THREE.Points(g, pMat); pts.renderOrder = 2; figure.add(pts);

      [gA, gB].forEach((geo, i) => {
        const m = new THREE.ShaderMaterial({ vertexShader: SHELL_VS, fragmentShader: SHELL_FS, transparent: true, depthWrite: false,
          uniforms: { uOpacity: { value: 1 }, uZb: { value: i * 2 }, uLight: { value: LIGHT }, uShadow: { value: SHADOW }, uZc: zoneU.uZc, uZr: zoneU.uZr } });
        const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 1; figure.add(mesh); shells.push(mesh);
      });

      const hz = hazeTexture();
      for (let i = 0; i < 2; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: hz, color: 0xf3f4f5, transparent: true, depthWrite: false, depthTest: false, opacity: 0.55, toneMapped: true }));
        sp.renderOrder = 3; figure.add(sp); hazes.push(sp);
      }

      buildRibbons(rnd);
      applyQuality();
      ready = true;
    }

    function buildRibbons(rnd) {
      const RN = 9, M = 320;
      for (let k = 0; k < RN; k++) {
        const yc = -0.7 + (k / (RN - 1)) * 1.45, rad = 0.42 + rnd() * 0.32, tilt = (rnd() - 0.5) * 0.9, ph = rnd() * 6.283;
        const ctrl = [];
        for (let j = 0; j < 8; j++) {
          const a = j / 8 * Math.PI * 2 + ph, rr = rad * (0.85 + 0.25 * Math.sin(a * 2 + k));
          ctrl.push(new THREE.Vector3(Math.cos(a) * rr, yc + Math.sin(a) * tilt * rr + Math.sin(a * 3 + k) * 0.06, Math.sin(a) * rr * 0.8));
        }
        const curve = new THREE.CatmullRomCurve3(ctrl, true, 'centripetal', 0.5);
        const pos = new Float32Array(M * 2 * 3), side = new Float32Array(M * 2), uu = new Float32Array(M * 2), tan = new Float32Array(M * 2 * 3), par = new Float32Array(M * 2 * 3);
        const spd = (0.035 + rnd() * 0.04) * (rnd() < 0.5 ? 1 : -1), off = rnd(), len = 0.18 + rnd() * 0.22;
        for (let i = 0; i < M; i++) {
          const u = i / (M - 1), p = curve.getPointAt(u), t = curve.getTangentAt(u);
          for (let s = 0; s < 2; s++) {
            const v = i * 2 + s; pos.set([p.x, p.y, p.z], v * 3); tan.set([t.x, t.y, t.z], v * 3);
            side[v] = s ? 1 : -1; uu[v] = spd > 0 ? u : 1 - u; par.set([Math.abs(spd), off, len], v * 3);
          }
        }
        const idx = [];
        for (let i = 0; i < M - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
        g.setAttribute('aU', new THREE.BufferAttribute(uu, 1)); g.setAttribute('aTan', new THREE.BufferAttribute(tan, 3)); g.setAttribute('aPar', new THREE.BufferAttribute(par, 3));
        g.setIndex(idx);
        const m = new THREE.ShaderMaterial({ vertexShader: RIBBON_VS, fragmentShader: RIBBON_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
          uniforms: { uTime: pU.uTime, uWidth: { value: 0.006 + rnd() * 0.01 }, uAlpha: { value: 1 }, uShadow: { value: SHADOW } } });
        const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; mesh.frustumCulled = false; figure.add(mesh); ribbons.push(mesh);
      }
    }

    function inGame() { return !!(document.body && document.body.classList.contains('in-game')); }
    function applyQuality() {
      const low = quality === 'low', ig = inGame();
      const dpr = Math.min(root.devicePixelRatio || 1, low ? 1 : (mobile ? 1.5 : 2));
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      if (composer) composer.setSize(width, height);
      pU.uPix.value = dpr * height / 2; pU.uDpr.value = dpr;
      if (!pts) return;
      let n = low ? (mobile ? 8000 : 14000) : MAX_N;
      if (ig) n = Math.round(n * 0.35);
      pts.geometry.setDrawRange(0, n);
      pU.uSize.value = (low ? 0.015 : 0.0105) * (mobile ? 1.15 : 1);
      ribbons.forEach((r, i) => { r.visible = ig ? i % 3 === 0 : (low ? i % 2 === 0 : true); });
    }

    // ---- 鏡頭樣條與速度剖面 ----
    const vec = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    const posCurve = new THREE.CatmullRomCurve3(SHOTS.map((s) => vec(s.p)), true, 'centripetal');
    const tgtCurve = new THREE.CatmullRomCurve3(SHOTS.map((s) => vec(s.t)), true, 'centripetal');
    const fovCurve = new THREE.CatmullRomCurve3(SHOTS.map((s) => new THREE.Vector3(s.fov, 0, 0)), true, 'catmullrom', 0.5);
    const TABLE = 2048, timeOfU = new Float32Array(TABLE + 1);
    (function () {
      const ns = SHOTS.length; let acc = 0;
      for (let i = 0; i <= TABLE; i++) {
        const u = i / TABLE; let dip = 0;
        SHOTS.forEach((s, k) => { if (!s.dwell) return; let d = Math.abs(u - k / ns); d = Math.min(d, 1 - d); dip += Math.exp(-Math.pow(d / 0.045, 2)); });
        timeOfU[i] = acc; acc += 1 / (1 - 0.9 * Math.min(1, dip)) / TABLE;
      }
      for (let i = 0; i <= TABLE; i++) timeOfU[i] /= acc;
    })();
    function uAtTime(x) { // x∈[0,1) 時間比例 → 樣條參數
      let lo = 0, hi = TABLE; while (lo < hi) { const m = (lo + hi) >> 1; if (timeOfU[m] < x) lo = m + 1; else hi = m; }
      const i = Math.max(1, lo), t0 = timeOfU[i - 1], t1 = timeOfU[i];
      return ((i - 1) + (t1 > t0 ? (x - t0) / (t1 - t0) : 0)) / TABLE;
    }
    function stateAt(u) {
      const ns = SHOTS.length, f = u * ns, i = Math.floor(f) % ns, j = (i + 1) % ns; let t = f - Math.floor(f); t = t * t * (3 - 2 * t);
      return SHOTS[i].st.map((v, k) => v + (SHOTS[j].st[k] - v) * t);
    }

    const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _f = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
    const camTarget = new THREE.Vector3(0, 0.3, 0); let camFov = 36, first = true;
    let morphS = 0, dispS = 0.1, faceS = 0, freeze = null;

    function step(dt) {
      clock += dt;
      const rm = isReduced(), ig = inGame();
      beat = Math.max(0, beat - dt * 2.6); kick += (beat - kick) * Math.min(1, dt * 9);
      let st, fov;
      if (freeze) { _p.fromArray(freeze.p); _t.fromArray(freeze.t); fov = freeze.fov; st = freeze.st || [0, 0.1, 1]; }
      else if (ig || rm) {
        const base = ig ? IN_GAME_SHOT : SHOTS[1];
        const ang = rm ? 0 : clock * 0.05;
        const p = vec(base.p), t = vec(base.t);
        const r = Math.hypot(p.x, p.z), a0 = Math.atan2(p.x, p.z) + ang;
        _p.set(Math.sin(a0) * r, p.y, Math.cos(a0) * r); _t.copy(t); fov = base.fov;
        st = ig ? [0.5 + 0.5 * Math.sin(clock * 0.07), 0.12, 0] : [0, 0.05, 0];
      } else {
        const u = uAtTime(((clock / LOOP_SEC) % 1 + 1) % 1);
        posCurve.getPoint(u, _p); tgtCurve.getPoint(u, _t); fov = fovCurve.getPoint(u, _f).x;
        st = stateAt(u);
        // 節拍推近：沿視線前推，強拍再加一點環繞
        _f.subVectors(_t, _p); const dist = _f.length(); _f.normalize();
        _p.addScaledVector(_f, kick * dist * 0.07);
        const ang = kick * 0.035; const rx = _p.x - _t.x, rz = _p.z - _t.z;
        _p.x = _t.x + rx * Math.cos(ang) - rz * Math.sin(ang); _p.z = _t.z + rx * Math.sin(ang) + rz * Math.cos(ang);
      }
      parX += (parTX - parX) * Math.min(1, dt * 3); parY += (parTY - parY) * Math.min(1, dt * 3);
      _p.x += parX * 0.06; _p.y += parY * 0.03;
      const k = first ? 1 : 1 - Math.exp(-dt * 2.2);
      camera.position.lerp(_p, first ? 1 : 1 - Math.exp(-dt * 3.5));
      camTarget.lerp(_t, k);
      _m.lookAt(camera.position, camTarget, _up); _q.setFromRotationMatrix(_m);
      camera.quaternion.slerp(_q, first ? 1 : 1 - Math.exp(-dt * 4));
      camFov += (fov - camFov) * k; camera.fov = camFov; camera.updateProjectionMatrix();
      first = false;
      const sk = 1 - Math.exp(-dt * 2.5);
      morphS += (st[0] - morphS) * sk; dispS += (st[1] - dispS) * sk; faceS += (st[2] - faceS) * sk;

      pU.uTime.value = clock; pU.uMorph.value = morphS; pU.uDisp.value = dispS + (ig ? 0.08 : 0); pU.uFace.value = faceS;
      pU.uBeat.value = rm ? kick * 0.3 : kick; pU.uCurl.value = rm ? 0.35 : 1;
      pU.uFocus.value = camera.position.distanceTo(camTarget); pU.uDof.value = ig || quality === 'low' ? 0 : 1.4;
      pU.uAlpha.value = ig ? 0.38 : 0.8;
      bgMat.uniforms.uT.value = clock;
      figure.position.y = rm ? 0 : Math.sin(clock * 0.4) * 0.015;
      shells[0].material.uniforms.uOpacity.value = (1 - morphS) * (ig ? 0.4 : 1) * (1 - 0.7 * Math.sin(Math.PI * morphS));
      shells[1].material.uniforms.uOpacity.value = morphS * (ig ? 0.4 : 1) * (1 - 0.7 * Math.sin(Math.PI * morphS));
      shells.forEach((s) => { s.visible = s.material.uniforms.uOpacity.value > 0.01; });
      ribbons.forEach((r) => { r.material.uniforms.uAlpha.value = ig ? 0.35 : 0.85; });
      hazes.forEach((h, i) => {
        const za = ZONES.a[i], zb = ZONES.b[i];
        h.position.set(za[0] + (zb[0] - za[0]) * morphS, za[1] + (zb[1] - za[1]) * morphS, za[2] + (zb[2] - za[2]) * morphS);
        const sc = (i === 0 ? 0.5 : 0.46);
        h.scale.set(sc, sc * 0.8, 1); h.material.opacity = ig ? 0.25 : 0.5;
      });
      if (bloom) bloom.strength = 0.3 + kick * 0.2;
    }

    function render() {
      if (composer && quality !== 'low' && !inGame()) composer.render(); else renderer.render(scene, camera);
    }
    let lastIg = null;
    function frame(now) {
      animId = requestAnimationFrame(frame);
      if (!active || document.hidden || !ready) { lastTime = now; return; }
      const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000)); lastTime = now;
      const ig = inGame(); if (ig !== lastIg) { lastIg = ig; applyQuality(); }
      step(dt); render();
    }

    loadModels(() => { try { build(); } catch (e) { console.error('[bgWhite] build failed', e); } });
    applyQuality();
    animId = requestAnimationFrame(frame);

    return {
      setTheme: function () {},
      setActive: function (on) { active = !!on; canvas.style.display = active ? '' : 'none'; lastTime = performance.now(); },
      setQuality: function (q) { quality = q === 'low' ? 'low' : 'high'; applyQuality(); },
      updateParallax: function (sway, tilt) {
        parTX = Math.max(-1, Math.min(1, (sway || 0) / 26)) * 2;
        parTY = Math.max(-1, Math.min(1, ((typeof tilt === 'number' ? tilt : 15) - 15) / 20));
      },
      pulse: function (v) { const p = typeof v === 'number' ? Math.max(0, Math.min(1, v)) : 1; if (p > beat + 0.05) beat = p; },
      resize: function (w, h) {
        width = w || canvas.clientWidth || root.innerWidth; height = h || canvas.clientHeight || root.innerHeight;
        camera.aspect = width / height; camera.updateProjectionMatrix(); applyQuality();
      },
      // 測試／截圖用：直接跳到循環內某時間點並同步狀態
      _seek: function (sec) { clock = sec; first = true; morphS = dispS = faceS = 0; const u = uAtTime(((sec / LOOP_SEC) % 1 + 1) % 1); const s = stateAt(u); morphS = s[0]; dispS = s[1]; faceS = s[2]; },
      _shotTime: function (k) { return timeOfU[Math.round(k / SHOTS.length * TABLE)] * LOOP_SEC; },
      _freeze: function (f) { freeze = f || null; first = true; },
      _stats: function () { return { ready, n: pts ? pts.geometry.drawRange.count : 0, max: MAX_N, loop: LOOP_SEC, mobile }; },
      isReady: function () { return ready; },
      destroy: function () { if (animId) cancelAnimationFrame(animId); if (composer) composer.dispose(); renderer.dispose(); },
    };
  }

  BA.createBgWhite = createBgWhite;
})(typeof globalThis !== 'undefined' ? globalThis : this);
