/* Beat Attack 極白主題（white）首頁背景：GPU 粒子人體 × 柔和緞帶 × 樣條鏡頭
 * - 人體模型：assets/models/figure-{a,b}.js（base64 內嵌，file:// 可載入；延遲以 <script> 注入）
 * - 粒子：自製面積加權表面取樣（等同 MeshSurfaceSampler），A/B 兩姿態依高度配對，可散開→重聚變形
 * - 胸部／骨盆區：取樣密度降低＋粒子淡化＋柔霧遮罩（品味優先，不做性感化）
 * - 組裝／拆解：8 種 GPU 模式（螺旋、雙螺旋、星系、球殼、風沙、掃描線、流場、花瓣），於小節邊界輪替，姿態 A↔B 在散開期間交換
 * - 鏡頭：9 種鏡位庫隨機排序（不連續重複），小節邊界切換；轉場＝含速度的 Bezier 位置＋slerp 朝向＋FOV/焦點插值，段落／drop 用快速緩動甩鏡
 * - 節拍：粒子呼吸、鏡頭推近；prefers-reduced-motion 時鏡頭定格、只用溫和模式且放慢
 * 對外 API 與 bg3d 相同：setTheme / setQuality / updateParallax / pulse / resize / destroy，另有 setActive、bar（音樂小節）。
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

  // ---- 組裝／拆解模式（GPU）：每顆粒子 target＝表面取樣點，source＝模式函式，progress 帶逐粒子錯開＋緩動，再疊 curl noise ----
  // 0 螺旋渦流 1 雙螺旋 DNA 2 星系盤 3 球殼爆散／內爆 4 風沙吹散 5 掃描線建構 6 流場緞帶 7 花瓣／羽毛飄落
  const MODE_NAMES = ['vortex', 'helix', 'galaxy', 'sphere', 'wind', 'scan', 'flow', 'petals'];
  const MODE_W = [2.6, 1.2, 1.6, 0.6, 2.8, 3.2, 1.0, 1.6]; // 錯開寬度（越大＝掃掠感越強）

  const PARTICLE_VS = /* glsl */`
    #define PI 3.14159265
    uniform float uDpr, uTime, uPose, uProg, uMix, uBeat, uPix, uSize, uFocus, uDof, uCurl, uAlpha, uFogNear, uFogFar, uRim;
    uniform int uModeA, uModeB; uniform vec4 uParA, uParB; uniform float uWA, uWB;
    uniform vec3 uLight, uShadow, uFogCol;
    attribute vec3 aPosB; attribute vec3 aNorA; attribute vec3 aNorB; attribute vec4 aRnd;
    varying vec3 vCol; varying float vA; varying float vPetal; varying float vRot;
    ${GLSL_ZONES}
    vec3 curlF(vec3 p, float t, float a, float b){
      return vec3(
        -b*sin(p.x*a+t)*sin(p.y*b) - a*cos(p.z*a+t)*cos(p.x*b),
        -b*sin(p.y*a+t)*sin(p.z*b) - a*cos(p.x*a+t)*cos(p.y*b),
        -b*sin(p.z*a+t)*sin(p.x*b) - a*cos(p.y*a+t)*cos(p.z*b));
    }
    vec3 rotY(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z); }
    float keyOf(int m, vec3 T, vec4 R, vec4 par){
      float h = clamp((T.y + 0.95) / 1.9, 0.0, 1.0);
      if (m == 0) return par.x > 0.5 ? 1.0 - h : h;
      if (m == 1) return h * 0.6 + R.x * 0.4;
      if (m == 2) return h * 0.75 + R.x * 0.25;
      if (m == 3) return R.x;
      if (m == 4) { float n = sin(T.y * 7.0 + T.z * 5.0) * 0.07 + sin(T.y * 19.0 + R.x * 3.0) * 0.03; return clamp((T.x * par.z + 0.55) / 1.1 + n, 0.0, 1.0); }
      if (m == 5) return h;
      if (m == 6) return R.x * 0.7 + h * 0.3;
      return (1.0 - h) * 0.5 + R.x * 0.5;
    }
    vec3 modePath(int m, vec3 T, vec4 R, float k, float t, vec4 par){
      if (k <= 0.0) return T;
      if (m == 0) { // 螺旋：沿身體縱軸的螺旋收攏／向外解開
        float r0 = length(T.xz) + 0.02, a0 = atan(T.z, T.x);
        float a = a0 + k * (5.0 + R.y * 5.0) * (par.y > 0.5 ? -1.0 : 1.0) + k * t * 0.4;
        float r = r0 + k * (0.45 + R.z * 1.1);
        float y = T.y + k * (par.x > 0.5 ? 1.0 : -1.0) * (0.25 + R.x * 0.7);
        return vec3(cos(a) * r, y, sin(a) * r);
      }
      if (m == 1) { // 雙螺旋 DNA
        float strand = step(0.5, fract(R.x * 7.31));
        float hy = mix(-1.15, 1.2, fract(R.z * 3.7 + R.x));
        float ang = hy * 5.2 + strand * PI + t * 0.6;
        float rad = 0.52 + 0.035 * sin(R.y * 40.0);
        vec3 H = vec3(cos(ang) * rad, hy, sin(ang) * rad) + (vec3(R.y, R.z, R.x) - 0.5) * 0.06;
        return rotY(mix(T, H, k), k * (1.0 - k) * 3.0);
      }
      if (m == 2) { // 星系盤：腳下的旋轉盤面升起並包覆成形
        float rr = 0.12 + sqrt(R.y) * 1.35;
        float arm = floor(R.z * 3.0) * 2.0944;
        float ang = arm + log(rr) * 2.4 + (R.x - 0.5) * 0.7 - t * 0.5 / (rr + 0.25);
        vec3 D = vec3(cos(ang) * rr, -0.98 + (R.x - 0.5) * 0.04 * (1.0 + rr), sin(ang) * rr);
        return rotY(mix(T, D, k), k * 2.6);
      }
      if (m == 3) { // 球殼：爆散成殼／由殼內爆
        float ph = R.y * 6.2832, ct = R.z * 2.0 - 1.0, st = sqrt(1.0 - ct * ct);
        vec3 S = vec3(st * cos(ph), ct, st * sin(ph)) * (1.25 + 0.04 * sin(t * 1.3 + R.x * 20.0));
        S = rotY(S, t * 0.15) + vec3(0.0, 0.05, 0.0);
        return mix(T, S, k) + normalize(T + 1e-3) * sin(PI * k) * 0.35 * R.x;
      }
      if (m == 4) { // 風沙：從一側被吹散成條紋
        float s = par.z;
        return T + vec3(s * ((0.3 + R.y * 2.8) * k * k + 0.35 * k),
          sin(T.x * 4.0 + t + R.x * 6.0) * 0.14 * k + k * 0.16 * (R.z - 0.3),
          cos(T.y * 5.0 + t * 0.8) * 0.22 * k);
      }
      if (m == 5) { // 掃描線：粒子懸浮於鬆散雲，平面掃過時吸附
        vec3 S = vec3(T.x * 1.7, T.y + 0.08, T.z * 1.7) + (R.xyz - 0.5) * 0.55 + vec3(sin(t + R.x * 9.0), 0.0, cos(t * 0.8 + R.y * 9.0)) * 0.05;
        return mix(T, S, k);
      }
      if (m == 6) { // 流場：沿 curl noise 緞帶流動後落定
        vec3 p = T;
        for (int i = 0; i < 4; i++) p += curlF(p * 1.25 + vec3(0.0, t * 0.12, 0.0), t * 0.2, 1.0, 1.1) * 0.19 * k;
        return p + vec3(0.0, 0.15 * k, 0.0);
      }
      // 7 花瓣／羽毛：向下飄落，再升回
      float fall = k * (0.8 + R.y * 1.3);
      vec3 p = T + vec3(sin(t * 1.1 + R.x * 30.0) * 0.28 * k + k * 0.4 * (R.z - 0.5), -fall, cos(t * 0.9 + R.y * 30.0) * 0.28 * k);
      p.y = max(p.y, -1.12 + R.z * 0.06);
      return p;
    }
    float localK(int m, vec3 T, vec4 R, vec4 par, float W, out float transit){
      float key = keyOf(m, T, R, par);
      float l = clamp(uProg * (1.0 + W) - key * W, 0.0, 1.0);
      transit = sin(PI * l) * step(0.001, 1.0 - uProg) * step(0.001, uProg);
      l = l * l * l * (l * (l * 6.0 - 15.0) + 10.0);
      if (m == 5) l = smoothstep(0.35, 1.0, l);
      return 1.0 - l;
    }
    void main(){
      vec3 T = mix(position, aPosB, uPose);
      vec3 nr = normalize(mix(aNorA, aNorB, uPose) + 1e-4);
      float t = uTime;
      float trA = 0.0, trB = 0.0;
      float kA = localK(uModeA, T, aRnd, uParA, uWA, trA);
      vec3 p = modePath(uModeA, T, aRnd, kA, t, uParA);
      float k = kA, tr = trA; float petal = uModeA == 7 ? kA : 0.0;
      if (uMix > 0.001) {
        float kB = localK(uModeB, T, aRnd, uParB, uWB, trB);
        vec3 pb = modePath(uModeB, T, aRnd, kB, t, uParB);
        p = mix(p, pb, uMix); k = mix(kA, kB, uMix); tr = mix(trA, trB, uMix);
        petal = mix(petal, uModeB == 7 ? kB : 0.0, uMix);
      }
      // 呼吸與 curl 擾動
      p += nr * (uBeat * 0.012 * (0.4 + aRnd.y) + sin(t * 1.4 + aRnd.z * 6.2832) * 0.0022) * (1.0 - k);
      vec3 c = curlF(p * 2.1, t * 0.32 + aRnd.z * 0.4, 1.0, 1.3) * 0.6 + curlF(p * 4.7 + 3.1, t * 0.5, 1.0, 1.0) * 0.3;
      p += c * uCurl * (0.004 + k * 0.05 + tr * 0.02);
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vec4 mv = viewMatrix * wp;
      gl_Position = projectionMatrix * mv;
      float d = -mv.z;
      vec3 n = normalize(mat3(modelMatrix) * nr);
      vec3 v = normalize(cameraPosition - wp.xyz);
      float lam = dot(n, uLight) * 0.5 + 0.5;
      float rim = pow(1.0 - abs(dot(n, v)), 2.6);
      float shade = smoothstep(0.22, 0.92, lam);
      vec3 col = mix(uShadow, vec3(1.22), shade);
      col += vec3(uRim) * rim * (1.0 - k);
      col = mix(col, aRnd.y > 0.72 ? vec3(1.25) : uShadow * (0.82 + 0.35 * aRnd.y), k * 0.9);
      col += vec3(0.75) * tr * (uModeA == 5 || uModeA == 0 ? 1.0 : 0.45) + vec3(0.22) * uBeat * aRnd.y;
      float zw = zoneW(T, 0) * (1.0 - uPose) + zoneW(T, 2) * uPose;
      float big = step(0.985, aRnd.y);
      float a = uAlpha * (0.4 + 0.6 * aRnd.y) * (1.0 - 0.6 * zw * (1.0 - k)) * (1.0 + k * 0.15);
      float f = smoothstep(uFogNear, uFogFar, d);
      col = mix(col, uFogCol, f * 0.8); a *= 1.0 - f * 0.55;
      float coc = clamp(abs(d - uFocus) * uDof, 0.0, 3.5);
      float sz = uSize * (0.45 + aRnd.y * aRnd.y * 1.3 + big * 1.6) * (1.0 + petal * 1.4) * uPix / max(d, 0.05);
      gl_PointSize = clamp(sz + coc * uDpr * 5.0, 1.0, 48.0);
      vA = a / (1.0 + coc * coc * 1.2) * (1.0 - big * 0.4);
      vCol = col; vPetal = petal; vRot = aRnd.z * 6.2832 + t * (0.5 + aRnd.x);
    }`;
  const PARTICLE_FS = /* glsl */`
    varying vec3 vCol; varying float vA; varying float vPetal; varying float vRot;
    void main(){
      vec2 q = gl_PointCoord - 0.5;
      float r = length(q) * 2.0;
      float a = 1.0 - smoothstep(0.0, 1.0, r); a *= a;
      if (vPetal > 0.05) { // 花瓣：旋轉的柔和橢圓
        float c = cos(vRot), s = sin(vRot);
        vec2 e = vec2(c * q.x - s * q.y, s * q.x + c * q.y) * vec2(2.0, 4.6);
        float pa = 1.0 - smoothstep(0.55, 1.0, length(e));
        a = mix(a, pa * 0.9, smoothstep(0.05, 0.5, vPetal));
      }
      if (a * vA < 0.003) discard;
      gl_FragColor = vec4(vCol, a * vA);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  // 漂浮微塵（前景景深、穿越用）
  const DUST_VS = /* glsl */`
    uniform float uTime, uPix, uDpr, uFocus, uDof, uAlpha;
    attribute vec4 aRnd; varying float vA;
    void main(){
      vec3 p = position + vec3(sin(uTime * 0.13 + aRnd.x * 30.0), sin(uTime * 0.1 + aRnd.y * 30.0) * 0.6, cos(uTime * 0.12 + aRnd.z * 30.0)) * 0.12;
      vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
      float d = -mv.z, coc = clamp(abs(d - uFocus) * uDof, 0.0, 4.0);
      gl_PointSize = clamp(0.012 * (0.5 + aRnd.w) * uPix / max(d, 0.05) + coc * uDpr * 6.0, 1.0, 64.0);
      vA = uAlpha * (0.3 + 0.7 * aRnd.w) / (1.0 + coc * coc * 0.8) * smoothstep(0.08, 0.3, d);
    }`;
  const DUST_FS = /* glsl */`
    uniform vec3 uShadow; varying float vA;
    void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = 1.0 - smoothstep(0.2, 1.0, r);
      gl_FragColor = vec4(mix(uShadow, vec3(1.1), 0.55), a * vA);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  // 掃描線光帶（水平柔光環）
  const SCAN_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const SCAN_FS = /* glsl */`
    uniform float uOpacity; varying vec2 vUv;
    void main(){ float r = length(vUv - 0.5) * 2.0; float a = (1.0 - smoothstep(0.0, 1.0, r)) * 0.35 + exp(-pow((r - 0.62) / 0.05, 2.0)) * 0.5;
      gl_FragColor = vec4(vec3(1.08), a * uOpacity);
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
      vec3 col = mix(uShadow, vec3(1.04), smoothstep(0.15, 0.95, lam)) + vec3(0.3) * fr * smoothstep(0.3, 0.8, lam);
      float zw = zoneW(vP, uZb);
      float a = (fr * 0.38 + 0.02 + (1.0 - lam) * 0.14) * uOpacity * (1.0 - 0.8 * zw);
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
      c *= 1.0 - smoothstep(0.45, 1.2, r) * 0.16;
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

  // ======================================================================
  // 鏡頭庫：每個鏡位 fn(τ, ctx) → { p, t, fov, roll, focus?, dof? }，τ∈[0,1] 為該鏡位進度
  // ======================================================================
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const ease = (x) => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const sstep = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  function bez(a, b, c, d, u) { const v = 1 - u; return a.clone().multiplyScalar(v * v * v).addScaledVector(b, 3 * v * v * u).addScaledVector(c, 3 * v * u * u).addScaledVector(d, u * u * u); }

  const SHOT_LIB = {
    // 緩慢推近臉部（以側後光勾勒側臉輪廓：A 頭後仰，正臉辨識度差）
    faceDolly: { bars: 2, prefer: 'hold', fn(u, c) {
      const H = c.head, s = ease(u);
      return { p: V(H.x + 1.0 - 0.3 * s, H.y - 0.1 + 0.04 * s, H.z + 0.62 - 0.2 * s), t: V(H.x, H.y - 0.12 + 0.04 * s, H.z + 0.04), fov: 36 - 6 * s, roll: 0, dof: 1.8 };
    } },
    // 低角度英雄仰拍：從腳沿身體往上搖
    heroTilt: { bars: 2, prefer: 'hold', fn(u) {
      const s = ease(u);
      return { p: V(0.62 - 0.12 * s, -0.95 + 0.1 * s, 0.95 - 0.1 * s), t: V(0, -0.6 + 1.3 * s, 0), fov: 46, roll: 0 };
    } },
    // 俯瞰螺旋下降
    overhead: { bars: 4, fn(u) {
      const s = ease(u), a = 0.6 + s * Math.PI * 0.9, r = 0.45 + s * 1.35, h = 2.5 - s * 1.75;
      return { p: V(Math.cos(a) * r, h, Math.sin(a) * r), t: V(0, 0.15 - 0.1 * s, 0), fov: 42, roll: 0 };
    } },
    // 荷蘭角環繞
    dutch: { bars: 4, fn(u) {
      const a = -0.4 + u * 1.9, r = 2.55;
      return { p: V(Math.sin(a) * r, 0.25 + 0.2 * Math.sin(u * Math.PI), Math.cos(a) * r), t: V(0, 0.15, 0), fov: 40, roll: 0.24 };
    } },
    // 拉焦：前景微塵 → 人形
    rackFocus: { bars: 2, fn(u, c) {
      const p = V(1.05 - 0.08 * u, 0.38, 1.3 - 0.06 * u), t = V(0, 0.32, 0);
      const far = p.distanceTo(t), f = 0.42 + (far - 0.42) * sstep((u - 0.25) / 0.45);
      return { p, t, fov: 34, roll: 0, focus: f, dof: 3.2 };
    } },
    // 穿越粒子雲（拆解期間優先）
    flyThrough: { bars: 2, prefer: 'disp', fn(u) {
      const s = ease(u);
      const P = (x) => bez(V(1.9, 0.55, 1.9), V(0.6, 0.4, 0.6), V(-0.3, 0.2, -0.35), V(-1.9, 0.45, -1.6), x);
      const p = P(s), ahead = P(Math.min(1, s + 0.12)).lerp(V(0, 0.2, 0), 0.5);
      return { p, t: ahead, fov: 52, roll: -0.08 * Math.sin(u * Math.PI), dof: 1.2 };
    } },
    // 搖臂／弧形拉遠到全身
    crane: { bars: 2, fn(u) {
      const s = ease(u), a = 0.3 + 0.6 * s;
      const r = 0.7 + 2.1 * s, h = 0.38 + 0.95 * s;
      return { p: V(Math.sin(a) * r, h, Math.cos(a) * r), t: V(0, 0.36 - 0.28 * s, 0), fov: 30 + 12 * s, roll: 0 };
    } },
    // 沿緞帶追蹤
    ribbon: { bars: 2, fn(u, c) {
      const cv = c.ribbonCurve; if (!cv) return SHOT_LIB.crane.fn(u, c);
      const q = ((c.ribbonU0 + u * 0.24) % 1 + 1) % 1;
      const P = cv.getPointAt(q), A = cv.getPointAt((q + 0.06) % 1);
      const out = V(P.x, 0, P.z).normalize();
      return { p: P.clone().addScaledVector(out, 0.42).add(V(0, 0.1, 0)), t: A.lerp(V(0, P.y, 0), 0.45), fov: 44, roll: 0.05 };
    } },
    // 微距掠過身體曲線
    macro: { bars: 2, prefer: 'hold', fn(u, c) {
      const path = c.skim; const s = Math.min(0.92, 0.05 + u * 0.8);
      const P = path.getPointAt(s), A = path.getPointAt(Math.min(1, s + 0.08));
      return { p: P.clone().add(V(0.2, 0.05, 0.24)), t: A, fov: 30, roll: 0.06, dof: 3.0 };
    } },
  };
  const SHOT_NAMES = Object.keys(SHOT_LIB);
  const IN_GAME_SHOT = { p: [0, 0.35, 3.6], t: [0, 0.15, 0], fov: 40 };
  const REDUCED_SHOT = { p: [1.25, 0.55, 1.42], t: [0, 0.3, 0], fov: 35 };

  function createBgWhite(canvas, opts) {
    opts = opts || {};
    const reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)');
    const isReduced = () => !!(reduce && reduce.matches) || !!opts.reducedMotion;
    const mobile = (root.matchMedia && root.matchMedia('(pointer: coarse)').matches) || (root.innerWidth || 1000) < 700;
    const MAX_N = mobile ? 16000 : 42000;
    let quality = opts.quality === 'low' ? 'low' : 'high';
    let width = canvas.clientWidth || root.innerWidth, height = canvas.clientHeight || root.innerHeight;
    let active = true, animId = 0, lastTime = performance.now(), clock = 0, manual = false;
    let beat = 0, kick = 0, parX = 0, parY = 0, parTX = 0, parTY = 0, ready = false;
    const rnd = mulberry(opts.seed || 20261020);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.capture });
    renderer.toneMapping = THREE.NeutralToneMapping || THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.02, 40);

    const C = (h) => new THREE.Color(h);
    const SHADOW = C(0x62738d), FOG = C(0xdde2e7);
    const LIGHT = new THREE.Vector3(0.85, 0.35, 0.4).normalize();

    const bgMat = new THREE.ShaderMaterial({ vertexShader: BG_VS, fragmentShader: BG_FS, depthWrite: false, depthTest: false,
      uniforms: { uCool: { value: C(0xcbd3dc) }, uWarm: { value: C(0xdcd6cf) }, uHi: { value: C(0xeef0f0) }, uT: { value: 0 } } });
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

    let pts = null, dust = null, scanMesh = null, shells = [], ribbons = [], hazes = [];
    const ctx = { head: V(0, 0.8, 0.05), headA: null, headB: null, skim: null, skimA: null, skimB: null, ribbonCurve: null, ribbonU0: 0, curves: [] };
    const pU = {
      uTime: { value: 0 }, uPose: { value: 0 }, uProg: { value: 0 }, uMix: { value: 0 }, uBeat: { value: 0 },
      uModeA: { value: 2 }, uModeB: { value: 0 }, uParA: { value: new THREE.Vector4(0, 0, 1, 0) }, uParB: { value: new THREE.Vector4(0, 0, 1, 0) },
      uWA: { value: 1 }, uWB: { value: 1 }, uRim: { value: 0.55 },
      uPix: { value: 1 }, uDpr: { value: 1 }, uSize: { value: 0.011 }, uFocus: { value: 2 }, uDof: { value: 1.4 }, uCurl: { value: 1 }, uAlpha: { value: 0.85 },
      uFogNear: { value: 2.4 }, uFogFar: { value: 8 }, uLight: { value: LIGHT }, uShadow: { value: SHADOW }, uFogCol: { value: FOG },
      uZc: zoneU.uZc, uZr: zoneU.uZr,
    };

    function headOf(s) { // 取最高 6% 粒子的中心當頭部
      const n = s.length / 6; let maxY = -9; for (let i = 0; i < n; i++) maxY = Math.max(maxY, s[i * 6 + 1]);
      const h = V(0, 0, 0); let c = 0;
      for (let i = 0; i < n; i++) if (s[i * 6 + 1] > maxY - 0.13) { h.x += s[i * 6]; h.y += s[i * 6 + 1]; h.z += s[i * 6 + 2]; c++; }
      return h.multiplyScalar(1 / Math.max(1, c));
    }
    function skimOf(s) { // 沿身體 +x 側輪廓（肩→膝）的掠過路徑
      const n = s.length / 6, pts = [];
      for (let y = 0.5; y >= -0.45; y -= 0.1) {
        let best = null;
        for (let i = 0; i < n; i++) { const yy = s[i * 6 + 1]; if (Math.abs(yy - y) < 0.03 && (!best || s[i * 6] + s[i * 6 + 2] * 0.5 > best.x + best.z * 0.5)) best = V(s[i * 6], yy, s[i * 6 + 2]); }
        if (best) pts.push(best);
      }
      return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    }

    function build() {
      const gA = decodeModel(BA.whiteModels.a), gB = decodeModel(BA.whiteModels.b);
      const sr = mulberry(20261019);
      const sa = sampleSurface(gA, MAX_N, ZONES.a, sr, (y) => 1 + 2.2 * smooth(0.64, 0.74, y)), sb = sampleSurface(gB, MAX_N, ZONES.b, sr);
      ctx.headA = headOf(sa); ctx.headB = headOf(sb); ctx.skimA = skimOf(sa); ctx.skimB = skimOf(sb);
      const order = (s) => { const o = Array.from({ length: MAX_N }, (_, i) => i); o.sort((i, j) => s[i * 6 + 1] - s[j * 6 + 1]); return o; };
      const oa = order(sa), ob = order(sb);
      const PA = new Float32Array(MAX_N * 3), PB = new Float32Array(MAX_N * 3), NA = new Float32Array(MAX_N * 3), NB = new Float32Array(MAX_N * 3), R = new Float32Array(MAX_N * 4);
      const perm = Array.from({ length: MAX_N }, (_, i) => i);
      for (let i = MAX_N - 1; i > 0; i--) { const j = Math.floor(sr() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
      for (let r = 0; r < MAX_N; r++) {
        const i = perm[r], a = oa[r] * 6, b = ob[r] * 6;
        PA.set([sa[a], sa[a + 1], sa[a + 2]], i * 3); NA.set([sa[a + 3], sa[a + 4], sa[a + 5]], i * 3);
        PB.set([sb[b], sb[b + 1], sb[b + 2]], i * 3); NB.set([sb[b + 3], sb[b + 4], sb[b + 5]], i * 3);
        R.set([sr(), sr(), sr(), smooth(0.6, 0.74, sa[a + 1])], i * 4);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(PA, 3));
      g.setAttribute('aPosB', new THREE.BufferAttribute(PB, 3));
      g.setAttribute('aNorA', new THREE.BufferAttribute(NA, 3));
      g.setAttribute('aNorB', new THREE.BufferAttribute(NB, 3));
      g.setAttribute('aRnd', new THREE.BufferAttribute(R, 4));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
      const pMat = new THREE.ShaderMaterial({ vertexShader: PARTICLE_VS, fragmentShader: PARTICLE_FS, uniforms: pU, transparent: true, depthWrite: false });
      pts = new THREE.Points(g, pMat); pts.renderOrder = 2; pts.frustumCulled = false; figure.add(pts);

      [gA, gB].forEach((geo, i) => {
        const m = new THREE.ShaderMaterial({ vertexShader: SHELL_VS, fragmentShader: SHELL_FS, transparent: true, depthWrite: false,
          uniforms: { uOpacity: { value: 1 }, uZb: { value: i * 2 }, uLight: { value: LIGHT }, uShadow: { value: SHADOW }, uZc: zoneU.uZc, uZr: zoneU.uZr } });
        const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 1; figure.add(mesh); shells.push(mesh);
      });
      const hz = hazeTexture();
      for (let i = 0; i < 2; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: hz, color: 0xe9ecef, transparent: true, depthWrite: false, depthTest: false, opacity: 0.55 }));
        sp.renderOrder = 3; figure.add(sp); hazes.push(sp);
      }
      // 微塵
      const DN = mobile ? 700 : 2200, dp = new Float32Array(DN * 3), dr = new Float32Array(DN * 4);
      for (let i = 0; i < DN; i++) { const a = sr() * 6.283, r = 0.35 + Math.pow(sr(), 0.6) * 2.6; dp.set([Math.cos(a) * r, -1 + sr() * 2.6, Math.sin(a) * r], i * 3); dr.set([sr(), sr(), sr(), sr()], i * 4); }
      const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('aRnd', new THREE.BufferAttribute(dr, 4));
      dust = new THREE.Points(dg, new THREE.ShaderMaterial({ vertexShader: DUST_VS, fragmentShader: DUST_FS, transparent: true, depthWrite: false,
        uniforms: { uTime: pU.uTime, uPix: pU.uPix, uDpr: pU.uDpr, uFocus: pU.uFocus, uDof: pU.uDof, uAlpha: { value: 0.5 }, uShadow: { value: SHADOW } } }));
      dust.frustumCulled = false; dust.renderOrder = 2; figure.add(dust);
      // 掃描光帶
      scanMesh = new THREE.Mesh(new THREE.CircleGeometry(0.85, 64), new THREE.ShaderMaterial({ vertexShader: SCAN_VS, fragmentShader: SCAN_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uOpacity: { value: 0 } } }));
      scanMesh.rotation.x = -Math.PI / 2; scanMesh.renderOrder = 3; figure.add(scanMesh);

      buildRibbons(sr);
      applyQuality();
      ready = true;
    }

    function buildRibbons(r) {
      const RN = 9, M = 320;
      for (let k = 0; k < RN; k++) {
        const yc = -0.7 + (k / (RN - 1)) * 1.45, rad = 0.42 + r() * 0.32, tilt = (r() - 0.5) * 0.9, ph = r() * 6.283;
        const ctrl = [];
        for (let j = 0; j < 8; j++) {
          const a = j / 8 * Math.PI * 2 + ph, rr = rad * (0.85 + 0.25 * Math.sin(a * 2 + k));
          ctrl.push(new THREE.Vector3(Math.cos(a) * rr, yc + Math.sin(a) * tilt * rr + Math.sin(a * 3 + k) * 0.06, Math.sin(a) * rr * 0.8));
        }
        const curve = new THREE.CatmullRomCurve3(ctrl, true, 'centripetal', 0.5); ctx.curves.push(curve);
        const pos = new Float32Array(M * 2 * 3), side = new Float32Array(M * 2), uu = new Float32Array(M * 2), tan = new Float32Array(M * 2 * 3), par = new Float32Array(M * 2 * 3);
        const spd = (0.035 + r() * 0.04) * (r() < 0.5 ? 1 : -1), off = r(), len = 0.18 + r() * 0.22;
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
          uniforms: { uTime: pU.uTime, uWidth: { value: 0.006 + r() * 0.01 }, uAlpha: { value: 1 }, uShadow: { value: SHADOW } } });
        const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; mesh.frustumCulled = false; figure.add(mesh); ribbons.push(mesh);
      }
    }

    function inGame() { return !!(document.body && document.body.classList.contains('in-game')); }
    function applyQuality() {
      const low = quality === 'low', ig = inGame();
      const dpr = Math.min(root.devicePixelRatio || 1, low ? 1 : (mobile ? 1.5 : 2));
      renderer.setPixelRatio(dpr); renderer.setSize(width, height, false);
      if (composer) composer.setSize(width, height);
      pU.uPix.value = dpr * height / 2; pU.uDpr.value = dpr;
      if (!pts) return;
      let n = low ? (mobile ? 8000 : 14000) : MAX_N;
      if (ig) n = Math.round(n * 0.35);
      pts.geometry.setDrawRange(0, n);
      dust.geometry.setDrawRange(0, ig ? 0 : (low ? 500 : dust.geometry.attributes.position.count));
      pU.uSize.value = (low ? 0.015 : 0.0115) * (mobile ? 1.15 : 1);
      ribbons.forEach((r, i) => { r.visible = ig ? i % 3 === 0 : (low ? i % 2 === 0 : true); });
    }

    // ======================================================================
    // 節拍／小節時脈：有音樂時由 bar() 推進；沒有時以內部 96 BPM 推進
    // ======================================================================
    let barSec = 2.5, lastBarAt = -99, extBarAt = -99, barCount = 0, pendingDrop = false;
    function onBar(drop) {
      barCount++; lastBarAt = clock;
      seqBar(); camBar(drop || (barCount % 8 === 0));
    }

    // ---- 組裝序列：hold → out（拆解）→ disp（散開，交叉淡到下一模式／換姿態）→ in（組裝）→ hold ----
    const seq = { phase: 'in', bars: 3, start: 0, dur: 7.5, mode: 2, next: 0, pose: 0, poseFrom: 0, poseTo: 0, bag: [], lastMode: -1 };
    function modeDur(ph, m) { if (ph === 'in') return m === 5 ? 4 : 3; if (ph === 'out') return 2; if (ph === 'disp') return 1; return 3; }
    function pickMode() {
      const allowed = isReduced() ? [5, 6] : [0, 1, 2, 3, 4, 5, 6, 7];
      if (!seq.bag.length) { seq.bag = allowed.slice(); for (let i = seq.bag.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [seq.bag[i], seq.bag[j]] = [seq.bag[j], seq.bag[i]]; } }
      let m = seq.bag.shift(); if (m === seq.mode && seq.bag.length) { seq.bag.push(m); m = seq.bag.shift(); }
      return allowed.includes(m) ? m : allowed[0];
    }
    function modePar(m) { return new THREE.Vector4(rnd() < 0.5 ? 1 : 0, rnd() < 0.5 ? 1 : 0, rnd() < 0.5 ? 1 : -1, 0); }
    function setPhase(ph) {
      seq.phase = ph; seq.bars = modeDur(ph, seq.mode) * (inGame() ? 2 : 1) * (isReduced() ? 2 : 1); seq.start = clock; seq.dur = seq.bars * barSec;
      if (ph === 'disp') {
        seq.next = pickMode();
        pU.uModeB.value = seq.next; pU.uParB.value.copy(modePar(seq.next));
        if (seq.next === 4) pU.uParB.value.z = -pU.uParA.value.z; // 風沙：從另一側重組
        pU.uWB.value = MODE_W[seq.next];
        seq.poseFrom = seq.pose; seq.poseTo = rnd() < 0.5 ? 1 - seq.pose : seq.pose;
      }
      if (ph === 'in' && seq.next !== seq.mode) {
        seq.mode = seq.next; pU.uModeA.value = seq.mode; pU.uParA.value.copy(pU.uParB.value); pU.uWA.value = MODE_W[seq.mode]; pU.uMix.value = 0;
        seq.pose = seq.poseTo;
      }
    }
    function seqBar() { if ((barCount - seq.startBar) >= seq.bars) advancePhase(); }
    function advancePhase() {
      const order = { hold: 'out', out: 'disp', disp: 'in', in: 'hold' };
      setPhase(order[seq.phase]); seq.startBar = barCount;
    }
    seq.startBar = 0;
    function seqUpdate() {
      const x = Math.max(0, Math.min(1, (clock - seq.start) / Math.max(0.1, seq.dur)));
      let prog = 1, mix = 0;
      if (seq.phase === 'out') prog = 1 - x;
      else if (seq.phase === 'disp') { prog = 0; mix = sstep(x); pU.uPose.value = seq.poseFrom + (seq.poseTo - seq.poseFrom) * sstep(x); }
      else if (seq.phase === 'in') prog = x;
      pU.uProg.value = prog; if (seq.phase === 'disp') pU.uMix.value = mix;
      if (seq.phase !== 'disp') pU.uPose.value = seq.pose;
      return prog;
    }

    // ---- 鏡頭序列：隨機、不連續重複、於小節邊界切換；轉場＝Bezier 位置（含兩端速度）＋ slerp 朝向＋ FOV/焦點插值 ----
    const cam = { cur: null, prev: null, blendStart: 0, blendDur: 0, history: [] };
    function newShot(name) {
      const s = { name, start: clock, bars: SHOT_LIB[name].bars, startBar: barCount };
      if (name === 'ribbon') { s.curve = ctx.curves[Math.floor(rnd() * ctx.curves.length)]; s.u0 = rnd(); }
      return s;
    }
    function pickShot() {
      const ph = seq.phase, avoid = cam.history.slice(-2);
      let pool = SHOT_NAMES.filter((n) => !avoid.includes(n));
      const w = pool.map((n) => { const p = SHOT_LIB[n].prefer; if (!p) return 1; if (p === 'disp') return (ph === 'out' || ph === 'disp') ? 4 : 0.2; return (ph === 'hold' || ph === 'in') ? 2 : 0.4; });
      let r = rnd() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i]; } return pool[0];
    }
    function startShot(name, fast) {
      cam.prev = cam.cur; cam.cur = newShot(name); cam.history.push(name); if (cam.history.length > 8) cam.history.shift();
      if (!cam.prev) cam.snap = true;
      cam.blendStart = clock; cam.blendDur = cam.prev ? (fast ? Math.min(0.9, barSec * 0.4) : Math.max(1.6, barSec * 0.9)) : 0; cam.fast = !!fast;
    }
    function camBar(drop) {
      if (isReduced() || inGame() || !cam.cur || cam.locked) return;
      if (barCount - cam.cur.startBar >= cam.cur.bars) startShot(pickShot(), drop);
    }
    function evalShot(s, at) {
      const def = SHOT_LIB[s.name], dur = s.bars * barSec, u = (at - s.start) / dur;
      ctx.ribbonCurve = s.curve; ctx.ribbonU0 = s.u0 || 0;
      const o = def.fn(Math.max(0, Math.min(1.15, u)), ctx);
      o.p.y += figure.position.y; o.t.y += figure.position.y;
      return o;
    }
    const _m = new THREE.Matrix4(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qr = new THREE.Quaternion(), _up = V(0, 1, 0), _z = V(0, 0, 1);
    function orient(p, t, roll, out) { _m.lookAt(p, t, _up); out.setFromRotationMatrix(_m); _qr.setFromAxisAngle(_z, roll || 0); return out.multiply(_qr); }
    function camPose() {
      const c = evalShot(cam.cur, clock);
      let p = c.p, q = orient(c.p, c.t, c.roll, _qa.clone()), fov = c.fov, focus = c.focus || c.p.distanceTo(c.t), dof = c.dof || 1.4, look = c.t;
      const bx = cam.blendDur > 0 ? (clock - cam.blendStart) / cam.blendDur : 1;
      if (cam.prev && bx < 1) {
        const e = cam.fast ? (bx < 0.5 ? 16 * Math.pow(bx, 5) : 1 - Math.pow(-2 * bx + 2, 5) / 2) : ease(bx);
        const h = 0.05, a0 = evalShot(cam.prev, clock), a1 = evalShot(cam.prev, clock + h), b0 = c, b1 = evalShot(cam.cur, clock + h);
        const va = a1.p.clone().sub(a0.p).multiplyScalar(cam.blendDur / h / 3), vb = b1.p.clone().sub(b0.p).multiplyScalar(cam.blendDur / h / 3);
        p = bez(a0.p, a0.p.clone().add(va), b0.p.clone().sub(vb), b0.p, e);
        const qa = orient(a0.p, a0.t, a0.roll, new THREE.Quaternion());
        q = qa.slerp(q, e);
        fov = a0.fov + (fov - a0.fov) * e;
        const fa = a0.focus || a0.p.distanceTo(a0.t); focus = fa + (focus - fa) * e; dof = (a0.dof || 1.4) + (dof - (a0.dof || 1.4)) * e;
        look = a0.t.clone().lerp(c.t, e);
      }
      return { p, q, fov, focus, dof, look };
    }

    function step(dt) {
      clock += dt;
      const rm = isReduced(), ig = inGame();
      beat = Math.max(0, beat - dt * 2.6); kick += (beat - kick) * Math.min(1, dt * 9);
      // 外部小節超過兩小節沒來 → 內部時脈接手
      const ext = clock - extBarAt < barSec * 2 + 0.5;
      if (!ext && clock - lastBarAt >= barSec) { if (Math.abs(barSec - 2.5) > 0.01 && clock - extBarAt > 8) barSec = 2.5; onBar(false); }
      const prog = seqUpdate();
      const H = ctx.headA ? ctx.headA.clone().lerp(ctx.headB, pU.uPose.value) : ctx.head; ctx.head.copy(H);
      ctx.skim = pU.uPose.value < 0.5 ? ctx.skimA : ctx.skimB;
      if (!cam.cur) startShot(opts.firstShot || 'crane');
      let P, Q, fov, focus, dof;
      if (ig || rm) {
        const base = ig ? IN_GAME_SHOT : REDUCED_SHOT, ang = rm ? 0 : clock * 0.05;
        const r = Math.hypot(base.p[0], base.p[2]), a0 = Math.atan2(base.p[0], base.p[2]) + ang;
        P = V(Math.sin(a0) * r, base.p[1], Math.cos(a0) * r); const T = V(base.t[0], base.t[1], base.t[2]);
        Q = orient(P, T, 0, new THREE.Quaternion()); fov = base.fov; focus = P.distanceTo(T); dof = 0;
      } else {
        const cp = camPose(); P = cp.p; Q = cp.q; fov = cp.fov; focus = cp.focus; dof = cp.dof;
        const fwd = cp.look.clone().sub(P); const dist = fwd.length(); fwd.normalize();
        P.addScaledVector(fwd, kick * Math.min(dist, 2.5) * 0.06);
      }
      parX += (parTX - parX) * Math.min(1, dt * 3); parY += (parTY - parY) * Math.min(1, dt * 3);
      P.x += parX * 0.05; P.y += parY * 0.03;
      const k = cam.snap ? 1 : 1 - Math.exp(-dt * 6);
      camera.position.lerp(P, k); camera.quaternion.slerp(Q, k);
      camera.fov += (fov - camera.fov) * k; camera.updateProjectionMatrix(); cam.snap = false;

      pU.uTime.value = clock; pU.uBeat.value = rm ? kick * 0.3 : kick; pU.uCurl.value = rm ? 0.35 : 1;
      pU.uFocus.value += (focus - pU.uFocus.value) * k; pU.uDof.value = ig || quality === 'low' ? 0 : dof;
      pU.uAlpha.value = ig ? 0.36 : 0.85;
      bgMat.uniforms.uT.value = clock;
      figure.position.y = rm ? 0 : Math.sin(clock * 0.4) * 0.015;
      const asm = sstep(prog), pose = pU.uPose.value;
      shells[0].material.uniforms.uOpacity.value = asm * asm * asm * (1 - pose) * (ig ? 0.4 : 1);
      shells[1].material.uniforms.uOpacity.value = asm * asm * asm * pose * (ig ? 0.4 : 1);
      shells.forEach((s) => { s.visible = s.material.uniforms.uOpacity.value > 0.01; });
      ribbons.forEach((r) => { r.material.uniforms.uAlpha.value = (ig ? 0.35 : 0.85) * (0.5 + 0.5 * asm); });
      hazes.forEach((h, i) => {
        const za = ZONES.a[i], zb = ZONES.b[i];
        h.position.set(za[0] + (zb[0] - za[0]) * pose, za[1] + (zb[1] - za[1]) * pose, za[2] + (zb[2] - za[2]) * pose);
        const sc = (i === 0 ? 0.5 : 0.46); h.scale.set(sc, sc * 0.8, 1); h.material.opacity = (ig ? 0.25 : 0.5) * asm;
      });
      const scanOn = (seq.mode === 5 && seq.phase === 'in') || (seq.mode === 5 && seq.phase === 'out');
      scanMesh.material.uniforms.uOpacity.value = scanOn && prog > 0.02 && prog < 0.98 ? (ig ? 0.15 : 0.32) : 0;
      scanMesh.position.y = -0.95 + 1.9 * Math.max(0, Math.min(1, (prog * (1 + MODE_W[5]) - 0.65) / MODE_W[5]));
      if (bloom) bloom.strength = 0.3 + kick * 0.2;
    }

    function render() { if (composer && quality !== 'low' && !inGame()) composer.render(); else renderer.render(scene, camera); }
    let lastIg = null;
    function tick(dt) {
      const ig = inGame(); if (ig !== lastIg) { lastIg = ig; applyQuality(); }
      step(dt); render();
    }
    function frame(now) {
      animId = requestAnimationFrame(frame);
      if (manual || !active || document.hidden || !ready) { lastTime = now; return; }
      const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000)); lastTime = now;
      tick(dt);
    }

    loadModels(() => { try { build(); setPhase('in'); seq.startBar = barCount; } catch (e) { console.error('[bgWhite] build failed', e); } });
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
      // 音樂小節邊界（有音訊時由排程器呼叫）：{ bpm, drop }
      bar: function (info) {
        if (!ready) return;
        info = info || {};
        if (info.bpm > 30) barSec = Math.max(1.2, Math.min(5, 240 / info.bpm));
        else if (clock - extBarAt > 0.8 && clock - extBarAt < 6) barSec = clock - extBarAt;
        extBarAt = clock; onBar(!!info.drop);
      },
      resize: function (w, h) {
        width = w || canvas.clientWidth || root.innerWidth; height = h || canvas.clientHeight || root.innerHeight;
        camera.aspect = width / height; camera.updateProjectionMatrix(); applyQuality();
      },
      isReady: function () { return ready; },
      _stats: function () { return { ready, n: pts ? pts.geometry.drawRange.count : 0, max: MAX_N, mobile, mode: MODE_NAMES[seq.mode], phase: seq.phase, shot: cam.cur && cam.cur.name, bar: barCount, barSec }; },
      // 測試／擷取：手動固定步進（deterministic）
      _manual: function (on) { manual = !!on; },
      _advance: function (dt, n) { for (let i = 0; i < (n || 1); i++) tick(dt); },
      _force: function (o) {
        if (o.mode != null) { seq.mode = o.mode; seq.next = o.mode; pU.uModeA.value = o.mode; pU.uWA.value = MODE_W[o.mode]; pU.uMix.value = 0; if (o.par) pU.uParA.value.fromArray(o.par); }
        if (o.pose != null) { seq.pose = o.pose; seq.poseTo = o.pose; pU.uPose.value = o.pose; }
        if (o.phase) { seq.phase = o.phase; seq.bars = o.bars || modeDur(o.phase, seq.mode); seq.dur = seq.bars * barSec; seq.start = clock - (o.at || 0) * seq.dur; seq.startBar = barCount; }
        if (o.shot) { cam.prev = null; cam.cur = newShot(o.shot); cam.history.push(o.shot); cam.cur.start = clock - (o.shotAt || 0) * cam.cur.bars * barSec; cam.blendDur = 0; cam.snap = true; cam.locked = !!o.lock; }
        if (o.unlock) cam.locked = false;
      },
      _modes: MODE_NAMES, _shots: SHOT_NAMES,
      destroy: function () { if (animId) cancelAnimationFrame(animId); if (composer) composer.dispose(); renderer.dispose(); },
    };
  }

  BA.createBgWhite = createBgWhite;
})(typeof globalThis !== 'undefined' ? globalThis : this);
