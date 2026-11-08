/* Beat Attack 靜謐主題（white）首頁背景：GPU 粒子人體 × 柔和緞帶 × 樣條鏡頭
 * - 人體模型：assets/models/figure-{a,b}.js（base64 內嵌，file:// 可載入；延遲以 <script> 注入）
 * - 粒子：自製面積加權表面取樣（等同 MeshSurfaceSampler），A/B 兩姿態依高度配對，可散開→重聚變形
 * - 胸部／骨盆區：取樣密度降低＋粒子淡化＋柔霧遮罩（品味優先，不做性感化）
 * - 三個姿態 A/B/C；頭髮粒子次級運動＋髮絲細線；粒子依落定進度由墨色灰藍提亮為白
 * - 組裝／拆解：8 種 GPU 模式（螺旋、雙螺旋、星系、球殼、風沙、掃描線、流場、花瓣），於小節邊界輪替，姿態 A↔B 在散開期間交換
 * - 鏡頭：15 種鏡位庫（含 6 種臉部特寫）依階段分類（轉場廣角／HOLD 近景與臉部／散開穿越）隨機排序（不連續重複），小節邊界切換；轉場＝含速度的 Bezier 位置＋slerp 朝向＋FOV/焦點插值，段落／drop 用快速緩動甩鏡
 * - 節拍：粒子呼吸、鏡頭推近；prefers-reduced-motion 時鏡頭定格、只用溫和模式且放慢
 * - 第 4 輪：與霓虹全息共用 src/figMotion.js — 更長更密的飄動髮絲（480 條、低畫質 40%、手機 180）＋世界風向吹拂，臉部特寫時風動加強；
 *   每個 HOLD 中緩慢轉頭望向鏡頭（臨界阻尼彈簧、頭頸遮罩，肩／手臂／胸／髖腿位移恆為 0），與臉部特寫的推移／環繞協調；減少動態幅度小
 * 對外 API 與 bg3d 相同：setTheme / setQuality / updateParallax / pulse / resize / destroy，另有 setActive、bar（音樂小節）。
 */
(function (root) {
  'use strict';
  const BA = root.BA = root.BA || {};
  const THREE = root.THREE;
  const FM = BA.figMotion; // 與霓虹全息共用：hairOf／growStrands／spring／headTurn（src/figMotion.js）
  const HT_GLSL = FM.HEADTURN_GLSL;

  const MODEL_SRC = { a: 'assets/models/figure-a.js', b: 'assets/models/figure-b.js', c: 'assets/models/figure-c.js',
    'lines-a': 'assets/models/figure-a-lines.js', 'lines-b': 'assets/models/figure-b-lines.js', 'lines-c': 'assets/models/figure-c-lines.js' };
  const loaded = (k) => (k.startsWith('lines-') ? BA.whiteLines && BA.whiteLines[k.slice(6)] : BA.whiteModels && BA.whiteModels[k]);

  function loadModels(cb) {
    const need = Object.keys(MODEL_SRC).filter((k) => !loaded(k));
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

  function decodeModel(m, cavCh) {
    const q = new Int16Array(b64ToBuf(m.pos));
    const pos = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) { const k = i % 3; pos[i] = q[i] * m.scale[k] + m.offset[k]; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(b64ToBuf(m.idx)), 1));
    g.computeVertexNormals();
    g.computeBoundingBox();
    // cavity（建置時於高解析原始網格計算）：fine＝五官尺度、coarse＝身體曲線尺度；正＝凹（陰影），負＝凸（高光）
    const vc = pos.length / 3, cv = new Float32Array(vc * 2);
    if (m.cav) { const c = new Uint8Array(b64ToBuf(m.cav)), ch = cavCh || 2; for (let i = 0; i < vc; i++) { cv[i * 2] = (c[i * ch] - 128) / 64; cv[i * 2 + 1] = ch > 1 ? (c[i * ch + 1] - 128) / 64 : 0; } }
    g.setAttribute('cav', new THREE.BufferAttribute(cv, 2));
    return g;
  }

  // 柔霧區（模型空間橢球）：中心 xyz、半徑 xyz。依 preview 正面／側面視圖量測。
  const ZONES = {
    a: [[-0.04, 0.575, 0.10, 0.20, 0.10, 0.17], [-0.05, 0.12, 0.02, 0.17, 0.12, 0.22]],
    b: [[-0.10, 0.60, 0.10, 0.20, 0.11, 0.18], [-0.13, 0.20, 0.00, 0.17, 0.12, 0.24]],
    c: [[0.0, 0.47, 0.08, 0.18, 0.10, 0.15], [0.0, 0.07, 0.0, 0.16, 0.12, 0.22]],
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

  // 面積加權表面取樣（多個子網格合併、含柔霧區拒絕取樣、權重回呼可依 cavity 加權），回傳 [x,y,z,nx,ny,nz,cavFine,cavCoarse]*n
  function sampleSurface(parts, n, zones, rnd) {
    let acc = 0;
    for (const pt of parts) {
      const g = pt.geo, P = g.attributes.position.array, I = g.index.array, CV = g.attributes.cav.array;
      const tc = I.length / 3, cum = new Float64Array(tc);
      for (let t = 0; t < tc; t++) {
        const ia = I[t * 3], ib = I[t * 3 + 1], ic = I[t * 3 + 2], a = ia * 3, b = ib * 3, c = ic * 3;
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
        const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
        const w = pt.boost ? pt.boost((P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3,
          (CV[ia * 2] + CV[ib * 2] + CV[ic * 2]) / 3, (CV[ia * 2 + 1] + CV[ib * 2 + 1] + CV[ic * 2 + 1]) / 3) : 1;
        acc += Math.sqrt(cx * cx + cy * cy + cz * cz) * 0.5 * w; cum[t] = acc;
      }
      pt.cum = cum; pt.end = acc;
    }
    const out = new Float32Array(n * 8);
    let k = 0, guard = 0;
    while (k < n && guard++ < n * 20) {
      const r = rnd() * acc; let pi = 0; while (pi < parts.length - 1 && parts[pi].end < r) pi++;
      const pt = parts[pi], cum = pt.cum, P = pt.geo.attributes.position.array, N = pt.geo.attributes.normal.array, I = pt.geo.index.array, CV = pt.geo.attributes.cav.array;
      let lo = 0, hi = cum.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < r) lo = mid + 1; else hi = mid; }
      let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v;
      const ia = I[lo * 3], ib = I[lo * 3 + 1], ic = I[lo * 3 + 2], a = ia * 3, b = ib * 3, c = ic * 3;
      const x = P[a] * w + P[b] * u + P[c] * v, y = P[a + 1] * w + P[b + 1] * u + P[c + 1] * v, z = P[a + 2] * w + P[b + 2] * u + P[c + 2] * v;
      if (rnd() < zoneWeight(zones, x, y, z) * 0.72) continue; // 柔霧區密度降至約 28%
      let nx = N[a] * w + N[b] * u + N[c] * v, ny = N[a + 1] * w + N[b + 1] * u + N[c + 1] * v, nz = N[a + 2] * w + N[b + 2] * u + N[c + 2] * v;
      const l = Math.hypot(nx, ny, nz) || 1;
      const cf = CV[ia * 2] * w + CV[ib * 2] * u + CV[ic * 2] * v, cc = CV[ia * 2 + 1] * w + CV[ib * 2 + 1] * u + CV[ic * 2 + 1] * v;
      out.set([x, y, z, nx / l, ny / l, nz / l, cf, cc], k * 8); k++;
    }
    return out;
  }

  function mulberry(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  const GLSL_ZONES = /* glsl */`
    uniform vec3 uZc[6]; uniform vec3 uZr[6];
    float zoneW(vec3 p, int base){
      float w = 0.0;
      for (int i = 0; i < 2; i++) { vec3 d = (p - uZc[base + i]) / uZr[base + i]; w = max(w, 1.0 - smoothstep(0.55, 1.05, length(d))); }
      return w;
    }`;

  // ---- 組裝／拆解模式（GPU）：每顆粒子 target＝表面取樣點，source＝模式函式，progress 帶逐粒子錯開＋緩動，再疊 curl noise ----
  // 0 螺旋渦流 1 雙螺旋 DNA 2 星系盤 3 球殼爆散／內爆 4 風沙吹散 5 掃描線建構 6 流場緞帶 7 花瓣／羽毛飄落
  const MODE_NAMES = ['vortex', 'helix', 'galaxy', 'sphere', 'wind', 'scan', 'flow', 'petals'];
  const MODE_W = [2.6, 1.2, 1.6, 0.6, 2.8, 3.2, 1.0, 1.6]; // 錯開寬度（越大＝掃掠感越強）

  // 組裝進度（粒子與線稿共用：線稿依同一個逐點進度決定何時「熔接」成線）
  const GLSL_KEY = /* glsl */`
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
    float localK(int m, vec3 T, vec4 R, vec4 par, float W, out float transit){
      float key = keyOf(m, T, R, par);
      float l = clamp(uProg * (1.0 + W) - key * W, 0.0, 1.0);
      transit = sin(PI * l) * step(0.001, 1.0 - uProg) * step(0.001, uProg);
      l = l * l * l * (l * (l * 6.0 - 15.0) + 10.0);
      if (m == 5) l = smoothstep(0.35, 1.0, l);
      return 1.0 - l;
    }
  `;

  const PARTICLE_VS = /* glsl */`
    #define PI 3.14159265
    uniform vec3 uPoseW, uInertia, uWind, uInk; uniform float uHairAmp;
    uniform float uDpr, uTime, uProg, uMix, uBeat, uPix, uSize, uFocus, uDof, uCurl, uAlpha, uFogNear, uFogFar, uRim;
    uniform int uModeA, uModeB; uniform vec4 uParA, uParB; uniform float uWA, uWB;
    uniform vec3 uLight, uShadow, uFogCol;
    uniform vec2 uHT;
    uniform vec3 uHeadP, uHeartP, uSeedP; uniform float uHeart, uRip, uRipA, uGrow, uWhite, uFuse;
    attribute vec3 aPosB; attribute vec3 aPosC; attribute vec3 aNorA; attribute vec3 aNorB; attribute vec3 aNorC; attribute vec4 aRnd; attribute vec3 aHair;
    varying vec3 vCol; varying float vA; varying float vPetal; varying float vRot;
    ${GLSL_ZONES}
    ${HT_GLSL}
    vec3 curlF(vec3 p, float t, float a, float b){
      return vec3(
        -b*sin(p.x*a+t)*sin(p.y*b) - a*cos(p.z*a+t)*cos(p.x*b),
        -b*sin(p.y*a+t)*sin(p.z*b) - a*cos(p.x*a+t)*cos(p.y*b),
        -b*sin(p.z*a+t)*sin(p.x*b) - a*cos(p.y*a+t)*cos(p.z*b));
    }
    vec3 rotY(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z); }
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
    ${GLSL_KEY}
    void main(){
      vec3 T = position * uPoseW.x + aPosB * uPoseW.y + aPosC * uPoseW.z;
      vec3 nr = normalize(aNorA * uPoseW.x + aNorB * uPoseW.y + aNorC * uPoseW.z + 1e-4);
      // 轉頭（只動頭頸）：組裝目標本身轉向 → 粒子與線稿／遮擋層一致
      nr = fmTurnDir(nr, T, uHeadP, uHT); T = fmTurn(T, uHeadP, uHT);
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
      // 心跳：lub-dub 沿法線微微膨脹再收回（離心臟越遠越弱）
      float hd = distance(T, uHeartP);
      p += nr * uHeart * 0.0075 * (1.0 - k) * (1.0 - 0.6 * smoothstep(0.0, 1.0, hd)) * (0.6 + 0.4 * aRnd.y);
      // 頭髮次級運動：越靠髮尾越大、低頻多層、帶鏡頭慣性（絲滑不抖）
      float hw = dot(aHair, uPoseW) * (1.0 - k);
      if (hw > 0.001) {
        float tip = hw * hw;
        vec3 wv = uWind * (0.65 + 0.35 * sin(t * 0.31 + aRnd.x * 1.5))
          + vec3(sin(t * 0.55 + T.y * 5.0 + aRnd.x * 2.0), sin(t * 0.4 + T.x * 6.0 + aRnd.z) * 0.35, cos(t * 0.47 + T.y * 4.0 + aRnd.y * 1.5)) * 0.6
          + vec3(sin(t * 1.05 + T.y * 11.0 + aRnd.z * 3.0), 0.0, cos(t * 0.93 + T.x * 9.0)) * 0.22;
        p += (wv * uHairAmp + uInertia) * tip;
      }
      // 由小到大：以種子點為中心縮放（0.05→1，帶回彈）；越小越亮，像發光的種子
      p = uSeedP + (p - uSeedP) * uGrow;
      float glow = 1.0 - smoothstep(0.04, 0.5, uGrow);
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vec4 mv = viewMatrix * wp;
      gl_Position = projectionMatrix * mv;
      float d = -mv.z;
      vec3 n = normalize(mat3(modelMatrix) * nr);
      vec3 v = normalize(cameraPosition - wp.xyz);
      float lam = dot(n, uLight) * 0.5 + 0.5;
      float rim = pow(1.0 - abs(dot(n, v)), 2.6);
      float shade = smoothstep(0.22, 0.92, lam);
      vec3 col = mix(uShadow, vec3(uWhite), shade);
      col += vec3(uRim) * rim * (1.0 - k);
      // 墨色→白：每顆粒子依自身落定進度（1-k）由深灰藍墨色提亮為白
      float settle = 1.0 - k;
      vec3 ink = uInk * (0.8 + 0.45 * aRnd.y);
      col = mix(ink, col, smoothstep(0.0, 1.0, pow(settle, 1.6)));
      col += vec3(0.08) * hw;
      // 心跳光波：從心臟位置沿身體擴散的柔光環
      float ring = uRipA * exp(-pow((hd - uRip) / 0.08, 2.0)) * settle;
      col += vec3(0.5) * ring;
      col += vec3(0.9) * glow;
      col += vec3(0.35) * tr * (uModeA == 5 ? 1.0 : 0.3) + vec3(0.22) * uBeat * aRnd.y * settle;
      float zw = zoneW(T, 0) * uPoseW.x + zoneW(T, 2) * uPoseW.y + zoneW(T, 4) * uPoseW.z;
      float big = step(0.985, aRnd.y);
      float a = uAlpha * (0.4 + 0.6 * aRnd.y) * (1.0 - 0.6 * zw * (1.0 - k)) * (1.0 + k * 0.25);
      a *= (1.0 + glow * 1.2) * (1.0 + ring * 0.9);
      // 熔接：落定後粒子淡入線稿（只留少量閃點）
      a *= 1.0 - 0.93 * smoothstep(0.82, 1.0, settle) * uFuse * step(0.06, aRnd.w);
      float f = smoothstep(uFogNear, uFogFar, d);
      col = mix(col, uFogCol, f * 0.8); a *= 1.0 - f * 0.55;
      float coc = clamp(abs(d - uFocus) * uDof, 0.0, 3.5);
      float sz = uSize * (0.45 + aRnd.y * aRnd.y * 1.3 + big * 1.6) * (1.0 + petal * 1.4) * uPix / max(d, 0.05);
      sz *= mix(1.0, 0.85, settle) * (1.0 + glow * 1.6);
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
    uniform vec3 uHC; uniform vec2 uHT;
    varying vec3 vN; varying vec3 vW; varying vec3 vP;
    ${HT_GLSL}
    void main(){ vP = position; vec3 q = fmTurn(position, uHC, uHT); vN = normalize(mat3(modelMatrix) * fmTurnDir(normal, position, uHC, uHT)); vec4 w = modelMatrix * vec4(q, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const SHELL_FS = /* glsl */`
    uniform float uOpacity; uniform int uZb; uniform vec3 uLight, uShadow;
    varying vec3 vN; varying vec3 vW; varying vec3 vP;
    ${GLSL_ZONES}
    void main(){
      vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
      float fr = pow(1.0 - abs(dot(n, v)), 2.8);
      float lam = dot(n, uLight) * 0.5 + 0.5;
      // 半透明光澤：陰影側偏冷灰、亮側柔白（非純白塊），Fresnel 主導邊緣
      vec3 base = mix(uShadow * 1.05, vec3(0.92, 0.94, 0.97), smoothstep(0.2, 0.9, lam));
      vec3 col = base + vec3(0.22, 0.24, 0.28) * fr * smoothstep(0.25, 0.85, lam);
      float zw = zoneW(vP, uZb);
      float a = (fr * 0.55 + 0.015 + (1.0 - lam) * 0.08) * uOpacity * (1.0 - 0.85 * zw);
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
    uniform vec3 uCool, uWarm, uHi, uTop, uBot, uHalo; uniform float uT, uV2, uHaloR, uAsp; uniform vec2 uHaloP;
    varying vec2 vUv;
    void main(){
      float g = clamp(vUv.x * 0.55 + (1.0 - vUv.y) * 0.45 + sin(uT * 0.05) * 0.05, 0.0, 1.0);
      vec3 c = mix(uCool, uWarm, smoothstep(0.1, 0.95, g));
      float r = length((vUv - vec2(0.55, 0.58)) * vec2(1.2, 1.0));
      c = mix(uHi, c, smoothstep(0.0, 0.75, r));
      c *= 1.0 - smoothstep(0.45, 1.2, r) * 0.16;
      // v2：上亮下深（冷灰藍）縱向漸層＋人物背後柔和放射逆光暈（分離前景）＋極淡暗角
      vec3 g2 = mix(uBot, uTop, smoothstep(-0.05, 1.0, vUv.y + sin(uT * 0.05) * 0.02));
      vec2 hd = (vUv - uHaloP) * vec2(uAsp, 1.0); float hr = length(hd) / uHaloR;
      g2 = mix(g2, uHalo, exp(-hr * hr * 1.3) * 0.5);
      g2 *= 1.0 - 0.07 * smoothstep(0.55, 1.35, length((vUv - 0.5) * vec2(uAsp, 1.0)));
      gl_FragColor = vec4(mix(c, g2, uV2), 1.0);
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

  // 遮擋層：減面網格往內縮後只寫深度，讓背面線稿／粒子不會透出
  const FACE_VS = /* glsl */`
    uniform float uShrink; uniform vec3 uHC; uniform vec2 uHT;
    ${HT_GLSL}
    // 不依賴網格法線（AI 模型的面向不一致）：在視線方向往後推 uShrink，表面上的線稿必定通過、身體背面的線被擋住
    void main(){ vec4 mv = modelViewMatrix * vec4(fmTurn(position, uHC, uHT), 1.0); mv.xyz += normalize(mv.xyz) * uShrink; gl_Position = projectionMatrix * mv; }`;
  const OCC_FS = 'void main(){ gl_FragColor = vec4(0.0); }';
  // ---- 線稿：螢幕空間寬度的細帶（1–2.5px、柔邊），依逐點組裝進度由中段向兩端「熔接」顯現，拆解時由兩端解開 ----
  const LINE_VS = /* glsl */`
    #define PI 3.14159265
    uniform vec3 uInertia, uWind, uHeartP, uSeedP, uLineCol; uniform float uHairAmp, uTime, uProg, uMix, uHeart, uRip, uRipA, uGrow, uFogNear, uFogFar, uLW, uLAlpha, uVis, uFlow;
    uniform int uModeA, uModeB, uZb; uniform vec4 uParA, uParB; uniform float uWA, uWB; uniform vec2 uRes; uniform vec3 uHC; uniform vec2 uHT;
    attribute vec3 aTan; attribute vec3 aNor; attribute vec4 aInfo; attribute float aSide; attribute float aKind;
    varying float vEdge; varying float vA; varying float vW; varying vec3 vCol;
    ${GLSL_ZONES}
    ${GLSL_KEY}
    ${HT_GLSL}
    void main(){
      vec3 T = position;
      vec4 R = vec4(fract(aInfo.z * 1.7), fract(aInfo.z * 7.13), fract(aInfo.z * 3.71), 0.0);
      float tr = 0.0, tb = 0.0;
      float k = localK(uModeA, T, R, uParA, uWA, tr);
      if (uMix > 0.001) k = mix(k, localK(uModeB, T, R, uParB, uWB, tb), uMix);
      float fuse = clamp((0.18 - k) / 0.18, 0.0, 1.0);
      float endD = abs(aInfo.x - 0.5) * 2.0;
      float reveal = smoothstep(endD * 0.7, endD * 0.7 + 0.3, fuse);
      float hd = distance(T, uHeartP);
      // 轉頭：遮罩以靜止位置計算（頭頸以外恆為 0）；法線／切線同步旋轉
      float htm = fmHeadMask(T, uHC);
      vec3 nor = fmTurnDir(aNor, T, uHC, uHT), tng = fmTurnDir(aTan, T, uHC, uHT);
      vec3 p = fmTurnM(T, uHC, uHT, htm) + nor * uHeart * 0.0075 * (1.0 - 0.6 * smoothstep(0.0, 1.0, hd));
      float hw = aInfo.w;
      if (hw > 0.001) {
        float tip = hw * hw, t = uTime;
        vec3 wv = uWind * (0.65 + 0.35 * sin(t * 0.31 + R.x * 1.5))
          + vec3(sin(t * 0.55 + T.y * 5.0 + R.x * 2.0), sin(t * 0.4 + T.x * 6.0 + R.z) * 0.35, cos(t * 0.47 + T.y * 4.0 + R.y * 1.5)) * 0.6
          + vec3(sin(t * 1.05 + T.y * 11.0), 0.0, cos(t * 0.93 + T.x * 9.0)) * 0.22;
        p += (wv * uHairAmp + uInertia) * tip;
      }
      p = uSeedP + (p - uSeedP) * uGrow;
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vec4 c0 = projectionMatrix * viewMatrix * wp;
      vec4 c1 = projectionMatrix * viewMatrix * (modelMatrix * vec4(p + tng * 0.01, 1.0));
      vec2 dir = (c1.xy / c1.w - c0.xy / c0.w) * uRes; float dl = length(dir); dir = dl > 1e-6 ? dir / dl : vec2(1.0, 0.0);
      vec3 n = normalize(mat3(modelMatrix) * nor), v = normalize(cameraPosition - wp.xyz);
      float nv = dot(n, v), sil = pow(1.0 - abs(nv), 2.0), facing = 1.0; // 背面由遮擋層處理（法線方向不可靠，只用 |n·v|）
      float ring = uRipA * exp(-pow((hd - uRip) / 0.09, 2.0));
      float pulse = smoothstep(0.93, 1.0, fract(aInfo.y * 0.8 - uTime * (0.07 + 0.08 * R.y) + R.x)) * uFlow;
      // 筆觸：開放曲線起筆細、中段粗、收尾淡出；沿線帶一點寬度／濃淡起伏（毛筆感）；輪廓線更強
      float kd = mod(aKind, 8.0), closedL = step(7.5, aKind), u = aInfo.x;
      float taper = mix(pow(sin(PI * clamp(u, 0.0, 1.0)), 0.7) * (1.0 - 0.35 * u), 1.0, closedL);
      float brush = 0.5 * sin(aInfo.y * 31.0 + aInfo.z * 40.0) + 0.5 * sin(aInfo.y * 13.7 + aInfo.z * 17.0);
      float kw = kd < 0.5 ? 0.75 : (kd > 4.5 ? 0.7 : (kd > 3.5 ? 0.95 : (kd > 2.5 ? 0.7 : 1.0)));
      float w = uLW * (0.65 + 1.5 * sil) * (1.0 + ring * 1.4 + pulse * 0.5) * kw * mix(0.25, 1.0, taper) * (0.85 + 0.25 * brush);
      float wa = max(w, 1.0) + 1.2; // 外加約 1px 做柔邊
      c0.xy += vec2(-dir.y, dir.x) * aSide * wa / uRes * c0.w;
      gl_Position = c0;
      float zw = zoneW(T, uZb);
      float d = -(viewMatrix * wp).z, f = smoothstep(uFogNear, uFogFar, d);
      float a = uLAlpha * uVis * reveal * mix(0.07, 1.0, facing) * (0.3 + 0.9 * sil) * (1.0 - 0.7 * zw) * (1.0 - f * 0.6) * min(1.0, w);
      a *= 1.0 + ring * 1.3 + pulse * 0.9;
      a *= kd > 3.5 && kd < 4.5 ? 2.0 : (kd > 2.5 && kd < 3.5 ? 0.75 : (kd < 0.5 ? 0.42 : (kd > 4.5 ? 0.8 : 1.0))); // 五官更清楚、稀疏環線淡化、髮絲略淡
      a *= mix(smoothstep(0.0, 0.05, u) * (1.0 - 0.85 * smoothstep(0.7, 1.0, u)), 1.0, closedL) * (0.85 + 0.15 * brush);
      vCol = mix(uLineCol, vec3(1.35), clamp(ring * 0.9 + pulse * 0.8 + (1.0 - reveal) * fuse * 0.6, 0.0, 1.0));
      vEdge = aSide; vA = a; vW = wa;
    }`;
  const LINE_FS = /* glsl */`
    varying float vEdge; varying float vA; varying float vW; varying vec3 vCol;
    void main(){
      float e = abs(vEdge), a = vA * (1.0 - smoothstep(1.0 - 1.6 / vW, 1.0, e));
      if (a < 0.004) discard;
      gl_FragColor = vec4(vCol, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  // 地面：接觸陰影＋淡淡地面色，往外淡入霧
  const FLOOR_VS = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const FLOOR_FS = /* glsl */`
    uniform vec3 uShadow, uTint; uniform float uOpacity; varying vec3 vP;
    void main(){
      float r = length(vP.xy * vec2(1.0, 1.25));
      float sh = exp(-pow(r / 0.3, 2.0)) * 0.34 + exp(-pow(r / 0.85, 2.0)) * 0.12;
      float tint = (1.0 - smoothstep(0.4, 4.8, r)) * 0.22;
      float a = (sh + tint) * uOpacity;
      gl_FragColor = vec4(mix(uTint, uShadow, sh / max(sh + tint, 1e-3)), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  // 遠景散景：極淡、失焦的大光點，提供視差層次
  const BOKEH_VS = /* glsl */`
    uniform float uTime, uPix; attribute vec4 aRnd; varying float vA; varying float vR;
    void main(){
      vec3 p = position + vec3(sin(uTime * 0.05 + aRnd.x * 20.0), sin(uTime * 0.04 + aRnd.y * 20.0) * 0.5, cos(uTime * 0.045 + aRnd.z * 20.0)) * 0.3;
      vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
      float d = max(0.5, -mv.z);
      gl_PointSize = clamp((0.12 + aRnd.w * 0.3) * uPix / d, 2.0, 90.0);
      vA = (0.05 + 0.09 * aRnd.x) * smoothstep(2.0, 5.0, d); vR = aRnd.z;
    }`;
  const BOKEH_FS = /* glsl */`
    uniform float uAlpha; varying float vA; varying float vR;
    void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.7, 1.0, r)) * (0.75 + 0.25 * smoothstep(0.5, 0.95, r));
      gl_FragColor = vec4(mix(vec3(1.06), vec3(0.8, 0.86, 0.95), vR), a * vA * uAlpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  // 髮絲（第 4 輪起與霓虹全息共用 growStrands；第 5 輪：螢幕空間寬線（DPR 感知、髮尾略粗）＋明顯擺動）
  // 每點 2 頂點（aSide ±1）；三姿態各有本點／下一點的靜止形狀，頂點著色器對兩點各算一次擺動 → 螢幕方向
  // 擺動：fmSway（大波沿髮絲傳遞＋順風漂移＋偶發陣風掀起＋細碎飄動）；轉頭時髮尾跟隨落後的彈簧角（uHTL）→ 拖曳感
  const STRAND_VS = /* glsl */`
    uniform float uTime, uSAmp, uGust, uHTL, uSW; uniform vec3 uPoseW, uWind, uSInert, uHeadP; uniform vec2 uHT, uRes;
    attribute vec3 aPB, aPC, aNA, aNB, aNC, aMask; attribute vec3 aT; attribute float aSide;
    varying float vT, vEdge, vW;
    ${HT_GLSL}
    ${FM.SWAY_GLSL}
    vec3 hairAt(vec3 r, float t, float m){
      float tw = pow(t, 1.5), sd = fract(aT.y), len = floor(aT.y) * 0.01;
      vec2 a = vec2(mix(uHT.x, uHTL, min(1.0, tw * 0.9)), uHT.y);
      return fmTurnM(r, uHeadP, a, m) + fmSway(t, sd, len, uTime, uWind, uGust, uSAmp) + uSInert * tw;
    }
    void main(){
      float m = dot(aMask, uPoseW);
      vec3 pa = hairAt(position * uPoseW.x + aPB * uPoseW.y + aPC * uPoseW.z, aT.x, m);
      vec3 pb = hairAt(aNA * uPoseW.x + aNB * uPoseW.y + aNC * uPoseW.z, aT.z, m);
      vec4 ca = projectionMatrix * modelViewMatrix * vec4(pa, 1.0), cb = projectionMatrix * modelViewMatrix * vec4(pb, 1.0);
      vec2 dir = (cb.xy / cb.w - ca.xy / ca.w) * uRes; float dl = length(dir); dir = dl > 1e-5 ? dir / dl : vec2(1.0, 0.0);
      float w = uSW * (0.8 + 1.0 * aT.x) + 1.0; // 髮根細、髮尾略粗；外加約 1px 柔邊
      ca.xy += vec2(-dir.y, dir.x) * aSide * w / uRes * ca.w;
      gl_Position = ca;
      vT = aT.x; vEdge = aSide; vW = w;
    }`;
  const STRAND_FS = /* glsl */`
    uniform float uAlpha; uniform vec3 uInk; varying float vT, vEdge, vW;
    void main(){
      float e = abs(vEdge), soft = 1.0 - smoothstep(1.0 - 1.6 / vW, 1.0, e);
      float a = uAlpha * soft * (0.45 + 0.55 * smoothstep(0.0, 0.2, vT)) * (1.0 - 0.85 * smoothstep(0.82, 1.0, vT));
      if (a < 0.003) discard;
      gl_FragColor = vec4(mix(vec3(1.05), uInk * 1.4, vT * 0.6), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  // ======================================================================
  // 鏡頭庫：每個鏡位 fn(τ, ctx) → { p, t, fov, roll, focus?, dof? }，τ∈[0,1] 為該鏡位進度
  // cat：wide＝轉場用（可看見整個模式形狀）；hold＝只在完全組裝時；face＝臉部特寫（只在 HOLD）；fly＝只在散開中段
  // ======================================================================
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const ease = (x) => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const sine = (x) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));
  const sstep = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  function bez(a, b, c, d, u) { const v = 1 - u; return a.clone().multiplyScalar(v * v * v).addScaledVector(b, 3 * v * v * u).addScaledVector(c, 3 * v * u * u).addScaledVector(d, u * u * u); }
  // 臉部座標系：H＝頭部中心，F＝臉朝向，R＝右，U＝上
  function faceCam(c, f, r, u, tf, tu) {
    const H = c.head, F = c.faceF, R = c.faceR, U = c.faceU;
    const p = H.clone().addScaledVector(F, f).addScaledVector(R, r).addScaledVector(U, u);
    const t = H.clone().addScaledVector(F, tf || 0.06).addScaledVector(U, tu || -0.03);
    return { p, t };
  }
  const FACE_DOF = 0.7;
  const SHOT_LIB = {
    // ---- 臉部（HOLD）：依角度挑選臉部辨識度最好的姿態（C 正臉最清楚，B 側臉輪廓好看）----
    faceFront34: { cat: 'face', poses: [2], sec: 7, fn(u, c) { const s = sine(u), o = faceCam(c, 0.62 - 0.12 * s, 0.34 - 0.06 * s, 0.03); return { ...o, fov: 30, roll: 0, dof: FACE_DOF }; } },
    faceProfile: { cat: 'face', poses: [2, 1], sec: 7, fn(u, c) { const s = sine(u), o = faceCam(c, 0.1 + 0.06 * s, 0.62 - 0.08 * s, 0.01); return { ...o, fov: 29, roll: 0, dof: FACE_DOF }; } },
    faceUnderChin: { cat: 'face', poses: [2], sec: 7, fn(u, c) { const s = sine(u), o = faceCam(c, 0.5 - 0.06 * s, 0.12, -0.34 + 0.06 * s, 0.05, -0.01); return { ...o, fov: 33, roll: 0.03, dof: FACE_DOF }; } },
    faceOverShoulder: { cat: 'face', poses: [2, 1], sec: 7, fn(u, c) { const s = sine(u), o = faceCam(c, -0.22 + 0.06 * s, 0.5 - 0.04 * s, 0.05, 0.04, -0.05); return { ...o, fov: 36, roll: 0, dof: FACE_DOF }; } },
    faceOrbit: { cat: 'face', poses: [2], sec: 8, fn(u, c) { const a = -1.0 + 2.0 * sine(u), o = faceCam(c, Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.02); return { ...o, fov: 30, roll: 0, dof: FACE_DOF }; } },
    faceEyeLevel: { cat: 'face', poses: [2], sec: 7, fn(u, c) { const s = sine(u), o = faceCam(c, 0.85 - 0.3 * s, 0.02, 0.025, 0.06, 0.0); return { ...o, fov: 28, roll: 0, dof: FACE_DOF }; } },
    // ---- HOLD 其他 ----
    heroTilt: { cat: 'hold', sec: 7, fn(u) { const s = sine(u); return { p: V(0.62 - 0.12 * s, -0.95 + 0.1 * s, 0.95 - 0.1 * s), t: V(0, -0.6 + 1.3 * s, 0), fov: 46, roll: 0 }; } },
    rackFocus: { cat: 'hold', sec: 7, fn(u) {
      const p = V(1.05 - 0.08 * u, 0.38, 1.3 - 0.06 * u), t = V(0, 0.32, 0);
      const far = p.distanceTo(t), f = 0.42 + (far - 0.42) * sstep((u - 0.25) / 0.45);
      return { p, t, fov: 34, roll: 0, focus: f, dof: 2.6 };
    } },
    ribbon: { cat: 'hold', sec: 7, fn(u, c) {
      const cv = c.ribbonCurve; if (!cv) return SHOT_LIB.crane.fn(u, c);
      const q = ((c.ribbonU0 + u * 0.18) % 1 + 1) % 1;
      const P = cv.getPointAt(q), A = cv.getPointAt((q + 0.06) % 1);
      const out = V(P.x, 0, P.z).normalize();
      return { p: P.clone().addScaledVector(out, 0.5).add(V(0, 0.1, 0)), t: A.lerp(V(0, P.y, 0), 0.5), fov: 44, roll: 0.04 };
    } },
    macro: { cat: 'hold', sec: 7, fn(u, c) {
      const path = c.skim; const s = Math.min(0.92, 0.05 + sine(u) * 0.8);
      const P = path.getPointAt(s), A = path.getPointAt(Math.min(1, s + 0.08));
      return { p: P.clone().add(V(0.22, 0.05, 0.26)), t: A, fov: 30, roll: 0.05, dof: 2.0 };
    } },
    // ---- 轉場用廣角（整體形狀可見）----
    crane: { cat: 'wide', sec: 9, fn(u) {
      const s = sine(u), a = 0.3 + 0.6 * s, r = 1.75 + 0.75 * s, h = 0.2 + 0.55 * s;
      return { p: V(Math.sin(a) * r, h, Math.cos(a) * r), t: V(0, 0.02 - 0.12 * s, 0), fov: 46, roll: 0 };
    } },
    overhead: { cat: 'wide', sec: 10, fn(u) {
      const s = sine(u), a = 0.6 + s * Math.PI * 0.7, r = 1.0 + s * 1.3, h = 2.9 - s * 1.5;
      return { p: V(Math.cos(a) * r, h, Math.sin(a) * r), t: V(0, 0.05, 0), fov: 46, roll: 0 };
    } },
    dutch: { cat: 'wide', sec: 10, fn(u) {
      const a = -0.4 + u * 1.5, r = 2.6;
      return { p: V(Math.sin(a) * r, 0.3 + 0.2 * Math.sin(u * Math.PI), Math.cos(a) * r), t: V(0, 0.1, 0), fov: 42, roll: 0.2 };
    } },
    wideOrbit: { cat: 'wide', sec: 10, fn(u) {
      const a = 2.2 + u * 1.3, r = 2.6;
      return { p: V(Math.sin(a) * r, 0.35, Math.cos(a) * r), t: V(0, -0.05, 0), fov: 44, roll: 0 };
    } },
    // ---- 由小到大組裝：從發光種子近景開始，隨人物長大拉遠 ----
    seedPull: { cat: 'seed', sec: 9.5, fn(u, c) {
      // 鏡頭距離跟著人物實際大小（grow）拉遠，確保不會鑽進粒子殼內
      const s = sine(Math.min(1, u / 0.75)), g = Math.min(1, Math.max(Math.pow(s, 1.25), c.grow == null ? 1 : c.grow)), a = 0.45 + 0.55 * s, r = 0.6 + 2.0 * g, h = 0.06 + 0.3 * g;
      return { p: V(Math.sin(a) * r, 0.05 + h, Math.cos(a) * r), t: V(0, 0.05 - 0.04 * g, 0.08 * (1 - g)), fov: 40 + 5 * s, roll: 0, dof: 0.6 };
    } },
    // ---- 只在散開中段：穿越粒子雲 ----
    flyThrough: { cat: 'fly', sec: 8, fn(u) {
      const s = sine(u);
      const P = (x) => bez(V(2.2, 0.55, 2.2), V(0.8, 0.4, 0.8), V(-0.4, 0.2, -0.45), V(-2.2, 0.45, -1.9), x);
      const p = P(s), ahead = P(Math.min(1, s + 0.12)).lerp(V(0, -0.15, 0), 0.55);
      return { p, t: ahead, fov: 54, roll: -0.06 * Math.sin(u * Math.PI), dof: 0.8 };
    } },
  };
  const SHOT_NAMES = Object.keys(SHOT_LIB);
  const FACE_SHOTS = SHOT_NAMES.filter((n) => SHOT_LIB[n].cat === 'face');
  const IN_GAME_SHOT = { p: [0, 0.35, 3.6], t: [0, 0.15, 0], fov: 40 };
  const REDUCED_SHOT = { p: [1.35, 0.5, 1.6], t: [0, 0.2, 0], fov: 38 };
  // 各階段的秒數下限（再對齊到小節）
  const PHASE_MIN = { out: 5.0, in: 6.0, disp: 3.2, hold: 4.5, portrait: 14.0, fly: 7.5 };
  const POSE_KEYS = ['a', 'b', 'c'];
  const SEED_P = V(0, 0.05, 0.08);
  const backOut = (x) => { x = Math.max(0, Math.min(1, x)); const c1 = 0.95, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  const FACE_DIR = [V(0, 0.75, 0.66), V(-0.25, 0.35, 0.9), V(0, 0, 1)]; // 各姿態臉朝向（目測）

  function createBgWhite(canvas, opts) {
    opts = opts || {};
    const reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)');
    const isReduced = () => !!(reduce && reduce.matches) || !!opts.reducedMotion;
    const mobile = (root.matchMedia && root.matchMedia('(pointer: coarse)').matches) || (root.innerWidth || 1000) < 700;
    const MAX_N = mobile ? 16000 : 36000; // 粒子只負責飛行與熔接；落定後由線稿呈現。桌機高 3.6 萬、桌機低 1.8 萬、手機高 1.6 萬、手機低 9 千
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
    const SHADOW = C(0x62738d), FOG = C(0xdde2e7), INK = C(0x34435a);
    const LIGHT = new THREE.Vector3(0.85, 0.35, 0.4).normalize();

    const bgMat = new THREE.ShaderMaterial({ vertexShader: BG_VS, fragmentShader: BG_FS, depthWrite: false, depthTest: false,
      uniforms: { uCool: { value: C(0xcbd3dc) }, uWarm: { value: C(0xdcd6cf) }, uHi: { value: C(0xeef0f0) }, uT: { value: 0 },
        uTop: { value: C(0xf2f4f6) }, uBot: { value: C(0x9eabbb) }, uHalo: { value: C(0xfbfcfd) }, uV2: { value: 1 }, uHaloP: { value: new THREE.Vector2(0.5, 0.55) }, uHaloR: { value: 0.5 }, uAsp: { value: 1 } } });
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat); bg.frustumCulled = false; bg.renderOrder = -10; scene.add(bg);

    const figure = new THREE.Group(); scene.add(figure);
    const zoneU = { uZc: { value: [] }, uZr: { value: [] } };
    POSE_KEYS.forEach((k) => ZONES[k].forEach((z) => { zoneU.uZc.value.push(new THREE.Vector3(z[0], z[1], z[2])); zoneU.uZr.value.push(new THREE.Vector3(z[3], z[4], z[5])); }));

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

    let floor = null, bokeh = null, lineMeshes = [], occs = [], seedSprite = null, bgLegacy = false, noOcc = false;
    let pts = null, dust = null, scanMesh = null, strands = null, shells = [], ribbons = [], hazes = [];
    const ctx = { head: V(0, 0.8, 0.05), heads: [], faceF: V(0, 0, 1), faceR: V(1, 0, 0), faceU: V(0, 1, 0), skim: null, skims: [], ribbonCurve: null, ribbonU0: 0, curves: [] };
    const poseW = new THREE.Vector3(1, 0, 0);
    const pU = {
      uTime: { value: 0 }, uPoseW: { value: poseW }, uProg: { value: 0 }, uMix: { value: 0 }, uBeat: { value: 0 },
      uModeA: { value: 2 }, uModeB: { value: 0 }, uParA: { value: new THREE.Vector4(0, 0, 1, 0) }, uParB: { value: new THREE.Vector4(0, 0, 1, 0) },
      uWA: { value: 1 }, uWB: { value: 1 }, uRim: { value: 0.55 }, uInk: { value: INK },
      uHairAmp: { value: 0.045 }, uInertia: { value: V(0, 0, 0) }, uWind: { value: V(0.6, 0.1, -0.5) },
      uPix: { value: 1 }, uDpr: { value: 1 }, uSize: { value: 0.011 }, uFocus: { value: 2 }, uDof: { value: 1.2 }, uCurl: { value: 1 }, uAlpha: { value: 0.85 },
      uFogNear: { value: 2.6 }, uFogFar: { value: 9 }, uLight: { value: LIGHT }, uShadow: { value: SHADOW }, uFogCol: { value: FOG },
      uZc: zoneU.uZc, uZr: zoneU.uZr,
      uHeadP: { value: V(0, 0.75, 0.05) }, uHeartP: { value: V(0.04, 0.5, 0.1) }, uSeedP: { value: SEED_P.clone() },
      uHeart: { value: 0 }, uRip: { value: 0 }, uRipA: { value: 0 }, uGrow: { value: 1 }, uWhite: { value: 1.12 }, uFuse: { value: 1 }, uFaceL: { value: V(0, 0.5, 1).normalize() },
      uHT: { value: new THREE.Vector2(0, 0) }, // 轉頭角（yaw, pitch），彈簧平滑
    };

    // 頭部中心：最高 0.22 範圍內的頂點中，找鄰近點最多者（避開 B 高舉的手），再取 0.12 內平均
    function headOfGeo(g) {
      const P = g.attributes.position.array, top = g.boundingBox.max.y, cand = [];
      for (let i = 0; i < P.length; i += 3) if (P[i + 1] > top - 0.22) cand.push(i);
      const sub = cand.filter((_, j) => j % 7 === 0);
      let best = null, bc = -1;
      for (const i of sub) { let c = 0; for (const j of sub) { const dx = P[i] - P[j], dy = P[i + 1] - P[j + 1], dz = P[i + 2] - P[j + 2]; if (dx * dx + dy * dy + dz * dz < 0.01) c++; } if (c > bc) { bc = c; best = i; } }
      const h = V(0, 0, 0); let n = 0;
      for (const i of cand) { const dx = P[i] - P[best], dy = P[i + 1] - P[best + 1], dz = P[i + 2] - P[best + 2]; if (dx * dx + dy * dy + dz * dz < 0.0144) { h.x += P[i]; h.y += P[i + 1]; h.z += P[i + 2]; n++; } }
      return h.multiplyScalar(1 / Math.max(1, n));
    }
    function skimOf(s) {
      const n = s.length / 8, pts = [];
      for (let y = 0.5; y >= -0.45; y -= 0.1) {
        let best = null;
        for (let i = 0; i < n; i += 3) { const yy = s[i * 8 + 1]; if (Math.abs(yy - y) < 0.03 && (!best || s[i * 8] + s[i * 8 + 2] * 0.5 > best.x + best.z * 0.5)) best = V(s[i * 8], yy, s[i * 8 + 2]); }
        if (best) pts.push(best);
      }
      return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    }
    const hairOf = FM.hairOf; // 頭髮權重（共用，src/figMotion.js）

    function decodeLines(L) {
      const q = new Int16Array(b64ToBuf(L.pos)), nr = new Int8Array(b64ToBuf(L.nor));
      const pos = new Float32Array(q.length), nor = new Float32Array(q.length);
      for (let i = 0; i < q.length; i++) { const k = i % 3; pos[i] = q[i] * L.scale[k] + L.offset[k]; nor[i] = nr[i] / 127; }
      return { pos, nor, len: new Uint16Array(b64ToBuf(L.len)), kind: new Uint8Array(b64ToBuf(L.kind)), head: L.head, n: L.points };
    }
    function sampleLines(L, n, zones, r) {
      const segs = [], cum = []; let acc = 0, base = 0;
      for (let li = 0; li < L.len.length; li++) {
        const m = L.len[li], kind = L.kind[li] & 7, wk = kind >= 3 ? 1.6 : 1;
        for (let j = 0; j < m - 1; j++) {
          const a = (base + j) * 3, b = a + 3, P = L.pos;
          const w = Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]) * wk * (1 - 0.6 * zoneWeight(zones, P[a], P[a + 1], P[a + 2]));
          acc += w; segs.push(a); cum.push(acc);
        }
        base += m;
      }
      const out = new Float32Array(n * 8);
      for (let k = 0; k < n; k++) {
        const x = r() * acc; let lo = 0, hi = cum.length - 1;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < x) lo = mid + 1; else hi = mid; }
        const a = segs[lo], b = a + 3, t = r(), P = L.pos, N = L.nor;
        out.set([P[a] + (P[b] - P[a]) * t, P[a + 1] + (P[b + 1] - P[a + 1]) * t, P[a + 2] + (P[b + 2] - P[a + 2]) * t, N[a], N[a + 1], N[a + 2], 0, 0], k * 8);
      }
      return out;
    }
    // 每條折線 → 2×點數頂點的細帶（三角帶索引）；aInfo＝(弧長比例、弧長公尺、亂數、頭髮權重)
    function lineGeometry(L, H, r) {
      const tot = L.n, pos = new Float32Array(tot * 6), tan = new Float32Array(tot * 6), nor = new Float32Array(tot * 6), info = new Float32Array(tot * 8), side = new Float32Array(tot * 2), kind = new Float32Array(tot * 2), idx = [];
      let base = 0;
      for (let li = 0; li < L.len.length; li++) {
        const m = L.len[li], P = L.pos, seed = r(), kd = L.kind[li] & 7; let len = 0; const cl = [0];
        for (let j = 1; j < m; j++) { const a = (base + j - 1) * 3, b = (base + j) * 3; len += Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]); cl.push(len); }
        for (let j = 0; j < m; j++) {
          const i = base + j, a = (base + Math.max(0, j - 1)) * 3, b = (base + Math.min(m - 1, j + 1)) * 3;
          let tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
          const hair = hairOf(H, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
          for (let sd = 0; sd < 2; sd++) {
            const v = i * 2 + sd;
            pos.set([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], v * 3); tan.set([tx, ty, tz], v * 3); nor.set([L.nor[i * 3], L.nor[i * 3 + 1], L.nor[i * 3 + 2]], v * 3);
            info.set([cl[j] / Math.max(1e-6, len), cl[j], seed, hair], v * 4); side[v] = sd ? 1 : -1; kind[v] = L.kind[li];
          }
          if (j < m - 1) { const v = i * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
        }
        base += m;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aTan', new THREE.BufferAttribute(tan, 3)); g.setAttribute('aNor', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4)); g.setAttribute('aSide', new THREE.BufferAttribute(side, 1)); g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
      g.setIndex(new THREE.BufferAttribute(tot * 2 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
      return g;
    }
    // 線稿共用 uniform（與粒子共用組裝狀態）
    const LU = { uTime: pU.uTime, uProg: pU.uProg, uMix: pU.uMix, uModeA: pU.uModeA, uModeB: pU.uModeB, uParA: pU.uParA, uParB: pU.uParB, uWA: pU.uWA, uWB: pU.uWB,
      uInertia: pU.uInertia, uWind: pU.uWind, uHairAmp: pU.uHairAmp, uHeart: pU.uHeart, uHeartP: pU.uHeartP, uRip: pU.uRip, uRipA: pU.uRipA, uGrow: pU.uGrow, uSeedP: pU.uSeedP,
      uFogNear: pU.uFogNear, uFogFar: pU.uFogFar, uZc: pU.uZc, uZr: pU.uZr, uHT: pU.uHT, uRes: { value: new THREE.Vector2(1, 1) }, uLW: { value: 1.4 }, uLAlpha: { value: 0.8 }, uFlow: { value: 1 }, uLineCol: { value: C(0x46566f) } };
    function build() {
      const models = POSE_KEYS.map((k) => BA.whiteModels[k]);
      const geos = models.map((m) => decodeModel(m, 2));
      const LS = POSE_KEYS.map((k) => decodeLines(BA.whiteLines[k]));
      LS.forEach((L) => ctx.heads.push(V(L.head[0], L.head[1], L.head[2])));
      const sr = mulberry(20261019);
      // 粒子目標＝線稿上的點（依弧長均勻取；臉部線權重較高；柔霧區減量）
      const samples = LS.map((L, i) => sampleLines(L, MAX_N, ZONES[POSE_KEYS[i]], sr));
      ctx.skims = samples.map(skimOf);
      const order = (s) => { const o = Array.from({ length: MAX_N }, (_, i) => i); o.sort((i, j) => s[i * 8 + 1] - s[j * 8 + 1]); return o; };
      const ords = samples.map(order);
      const POS = [0, 1, 2].map(() => new Float32Array(MAX_N * 3)), NOR = [0, 1, 2].map(() => new Float32Array(MAX_N * 3));
      const R = new Float32Array(MAX_N * 4), HAIR = new Float32Array(MAX_N * 3);
      const perm = Array.from({ length: MAX_N }, (_, i) => i);
      for (let i = MAX_N - 1; i > 0; i--) { const j = Math.floor(sr() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
      for (let r = 0; r < MAX_N; r++) {
        const i = perm[r];
        for (let q = 0; q < 3; q++) {
          const s = samples[q], a = ords[q][r] * 8;
          POS[q].set([s[a], s[a + 1], s[a + 2]], i * 3); NOR[q].set([s[a + 3], s[a + 4], s[a + 5]], i * 3);
          HAIR[i * 3 + q] = hairOf(ctx.heads[q], s[a], s[a + 1], s[a + 2]);
        }
        R.set([sr(), sr(), sr(), sr()], i * 4);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(POS[0], 3));
      g.setAttribute('aPosB', new THREE.BufferAttribute(POS[1], 3)); g.setAttribute('aPosC', new THREE.BufferAttribute(POS[2], 3));
      g.setAttribute('aNorA', new THREE.BufferAttribute(NOR[0], 3)); g.setAttribute('aNorB', new THREE.BufferAttribute(NOR[1], 3)); g.setAttribute('aNorC', new THREE.BufferAttribute(NOR[2], 3));
      g.setAttribute('aRnd', new THREE.BufferAttribute(R, 4)); g.setAttribute('aHair', new THREE.BufferAttribute(HAIR, 3));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
      const pMat = new THREE.ShaderMaterial({ vertexShader: PARTICLE_VS, fragmentShader: PARTICLE_FS, uniforms: pU, transparent: true, depthWrite: false });
      pts = new THREE.Points(g, pMat); pts.renderOrder = 2; pts.frustumCulled = false; figure.add(pts);

      geos.forEach((geo, i) => {
        const m = new THREE.ShaderMaterial({ vertexShader: SHELL_VS, fragmentShader: SHELL_FS, transparent: true, depthWrite: false,
          uniforms: { uHC: { value: ctx.heads[i] }, uHT: pU.uHT, uOpacity: { value: 0 }, uZb: { value: i * 2 }, uLight: { value: LIGHT }, uShadow: { value: SHADOW }, uZc: zoneU.uZc, uZr: zoneU.uZr } });
        const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 1; figure.add(mesh); shells.push(mesh);
      });
      const hz = hazeTexture();
      for (let i = 0; i < 2; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: hz, color: 0xe9ecef, transparent: true, depthWrite: false, depthTest: true, opacity: 0.55 }));
        sp.renderOrder = 3; figure.add(sp); hazes.push(sp);
      }
      const DN = mobile ? 700 : 2200, dp = new Float32Array(DN * 3), dr = new Float32Array(DN * 4);
      for (let i = 0; i < DN; i++) { const a = sr() * 6.283, r = 0.35 + Math.pow(sr(), 0.6) * 2.6; dp.set([Math.cos(a) * r, -1 + sr() * 2.6, Math.sin(a) * r], i * 3); dr.set([sr(), sr(), sr(), sr()], i * 4); }
      const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('aRnd', new THREE.BufferAttribute(dr, 4));
      dust = new THREE.Points(dg, new THREE.ShaderMaterial({ vertexShader: DUST_VS, fragmentShader: DUST_FS, transparent: true, depthWrite: false,
        uniforms: { uTime: pU.uTime, uPix: pU.uPix, uDpr: pU.uDpr, uFocus: pU.uFocus, uDof: pU.uDof, uAlpha: { value: 0.5 }, uShadow: { value: SHADOW } } }));
      dust.frustumCulled = false; dust.renderOrder = 2; figure.add(dust);
      scanMesh = new THREE.Mesh(new THREE.CircleGeometry(0.85, 64), new THREE.ShaderMaterial({ vertexShader: SCAN_VS, fragmentShader: SCAN_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uOpacity: { value: 0 } } }));
      scanMesh.rotation.x = -Math.PI / 2; scanMesh.renderOrder = 3; figure.add(scanMesh);

      // 線稿（每姿態一組）＋遮擋層（減面網格內縮、只寫深度）
      LS.forEach((L, q) => {
        const lm = new THREE.Mesh(lineGeometry(L, ctx.heads[q], sr), new THREE.ShaderMaterial({ vertexShader: LINE_VS, fragmentShader: LINE_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: Object.assign({}, LU, { uHC: { value: ctx.heads[q] }, uVis: { value: 0 }, uZb: { value: q * 2 } }) }));
        lm.renderOrder = 3; lm.frustumCulled = false; lm.visible = false; figure.add(lm); lineMeshes.push(lm);
        const occ = new THREE.Mesh(geos[q], new THREE.ShaderMaterial({ vertexShader: FACE_VS, fragmentShader: OCC_FS, colorWrite: false, uniforms: { uShrink: { value: 0.014 }, uHC: { value: ctx.heads[q] }, uHT: pU.uHT } }));
        occ.renderOrder = 0; occ.visible = false; figure.add(occ); occs.push(occ);
      });
      // 地面接觸陰影
      let fy = 0; geos.forEach((gg) => { fy = Math.min(fy, gg.boundingBox.min.y); });
      floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.ShaderMaterial({ vertexShader: FLOOR_VS, fragmentShader: FLOOR_FS, transparent: true, depthWrite: false,
        uniforms: { uShadow: { value: C(0x55657c) }, uTint: { value: C(0xb7c1cd) }, uOpacity: { value: 1 } } }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = fy - 0.005; floor.renderOrder = -5; figure.add(floor);
      // 遠景散景
      const BN = mobile ? 70 : 160, bp = new Float32Array(BN * 3), br = new Float32Array(BN * 4);
      for (let i = 0; i < BN; i++) { const a = sr() * 6.283, r = 5 + sr() * 7; bp.set([Math.cos(a) * r, -1.5 + sr() * 5, Math.sin(a) * r], i * 3); br.set([sr(), sr(), sr(), sr()], i * 4); }
      const bgeo = new THREE.BufferGeometry(); bgeo.setAttribute('position', new THREE.BufferAttribute(bp, 3)); bgeo.setAttribute('aRnd', new THREE.BufferAttribute(br, 4));
      bokeh = new THREE.Points(bgeo, new THREE.ShaderMaterial({ vertexShader: BOKEH_VS, fragmentShader: BOKEH_FS, transparent: true, depthWrite: false,
        uniforms: { uTime: pU.uTime, uPix: pU.uPix, uAlpha: { value: 1 } } }));
      bokeh.frustumCulled = false; bokeh.renderOrder = -4; scene.add(bokeh);
      seedSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: hz, color: 0xffffff, transparent: true, depthWrite: false, opacity: 0 }));
      seedSprite.position.copy(SEED_P); seedSprite.renderOrder = 5; figure.add(seedSprite);
      buildStrands(LS, sr);
      buildRibbons(sr);
      applyQuality();
      ready = true;
      { const run = () => prewarmInGame(); if (root.requestIdleCallback) requestIdleCallback(run, { timeout: 2000 }); else setTimeout(run, 300); }
    }

    // 飄動髮絲（共用 growStrands）：每姿態從髮絲線取髮根；桌機 160 條（原 480 條之 1/3，其中 1/4 為長髮絲 ×2.6 長度）、低畫質 40%、手機 60
    const STRAND_N = mobile ? 60 : 160, STRAND_M = 14, STRAND_LONG = 0.25;
    const SU = { uTime: pU.uTime, uPoseW: pU.uPoseW, uWind: pU.uWind, uSInert: { value: V(0, 0, 0) }, uHeadP: pU.uHeadP, uHT: pU.uHT, uHTL: { value: 0 }, uGust: { value: 0 },
      uSAmp: { value: 1.5 }, uSW: { value: 1.2 }, uRes: { value: new THREE.Vector2(1, 1) }, uAlpha: { value: 0 }, uInk: { value: INK } };
    function buildStrands(LS, r) {
      const SN = STRAND_N, SM = STRAND_M, NL = Math.round(SN * STRAND_LONG), NV = SN * SM * 2;
      const P3 = [0, 1, 2].map(() => new Float32Array(NV * 3)), N3 = [0, 1, 2].map(() => new Float32Array(NV * 3));
      const mask = new Float32Array(NV * 3), at = new Float32Array(NV * 3), side = new Float32Array(NV);
      const lens = new Float32Array(SN);
      LS.forEach((L, q) => {
        const st = FM.growStrands(L.pos, L.len, L.kind, L.head, SN - NL, mulberry(4242 + q), { m: SM, lenMul: 1.6, spread: 0.55 })
          .concat(FM.growStrands(L.pos, L.len, L.kind, L.head, NL, mulberry(5353 + q), { m: SM, lenMul: 2.6, spread: 0.7 }));
        st.forEach((pts, k) => {
          const m0 = FM.headMask(pts[0][0], pts[0][1], pts[0][2], L.head);
          let ln = 0; for (let j = 1; j < SM; j++) ln += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1], pts[j][2] - pts[j - 1][2]);
          lens[k] = Math.max(lens[k], ln);
          pts.forEach((pt, j) => {
            const nx = j < SM - 1 ? pts[j + 1] : [2 * pt[0] - pts[j - 1][0], 2 * pt[1] - pts[j - 1][1], 2 * pt[2] - pts[j - 1][2]];
            for (let sd = 0; sd < 2; sd++) { const v = (k * SM + j) * 2 + sd; P3[q].set([pt[0], pt[1], pt[2]], v * 3); N3[q].set([nx[0], nx[1], nx[2]], v * 3); mask[v * 3 + q] = m0; }
          });
        });
      });
      // 舊版髮絲每條消耗主亂數 5 次：照樣推進，讓緞帶等後續佈局與先前完全相同
      for (let i = 0; i < (mobile ? 90 : 220) * 5; i++) r();
      const sr2 = mulberry(9090), idx = [];
      for (let k = 0; k < SN; k++) {
        const seed = sr2() * 0.999;
        for (let j = 0; j < SM; j++) {
          const t = j / (SM - 1), tn = Math.min(1, (j + 1) / (SM - 1)) + (j === SM - 1 ? 1 / (SM - 1) : 0);
          for (let sd = 0; sd < 2; sd++) { const v = (k * SM + j) * 2 + sd; at.set([t, seed + Math.round(lens[k] * 100), tn], v * 3); side[v] = sd ? 1 : -1; }
          if (j < SM - 1) { const v = (k * SM + j) * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P3[0], 3)); g.setAttribute('aPB', new THREE.BufferAttribute(P3[1], 3)); g.setAttribute('aPC', new THREE.BufferAttribute(P3[2], 3));
      g.setAttribute('aNA', new THREE.BufferAttribute(N3[0], 3)); g.setAttribute('aNB', new THREE.BufferAttribute(N3[1], 3)); g.setAttribute('aNC', new THREE.BufferAttribute(N3[2], 3));
      g.setAttribute('aMask', new THREE.BufferAttribute(mask, 3)); g.setAttribute('aT', new THREE.BufferAttribute(at, 3)); g.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
      g.setIndex(idx);
      // 長髮絲在索引後段 → 低畫質 drawRange 只取前 40%，不畫長髮絲（見 applyQuality）
      strands = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: STRAND_VS, fragmentShader: STRAND_FS, uniforms: SU, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      strands.frustumCulled = false; strands.renderOrder = 2; figure.add(strands);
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
        const spd = (0.03 + r() * 0.03) * (r() < 0.5 ? 1 : -1), off = r(), len = 0.18 + r() * 0.22;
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

    function alphaFor() { if (inGame()) return 0.36; const n = pts ? pts.geometry.drawRange.count : 0; return n > 60000 ? 0.6 : 0.85; }
    let warmMenu = null;
    let forceIg = false, warmBusy = false, warmDone = false; // W19：預熱時暫時當成對局中
    function inGame() { return forceIg || !!(document.body && document.body.classList.contains('in-game')); }
    // W19：對局中第一次畫時才編譯繪圖程式（實測開局第一幀 288 ms、之後 3 秒連續掉幀）。選單閒置時用對局狀態 compileAsync 一次。
    function prewarmInGame() {
      if (warmBusy || warmDone || !ready || inGame()) return Promise.resolve(false);
      // compileAsync 在呼叫當下就同步收集物件、送出編譯，之後只是等完成——所以呼叫完立刻恢復選單狀態（不讓「對局中」狀態外漏到其他邏輯）
      warmBusy = true; forceIg = true; applyQuality();
      let p;
      try { p = renderer.compileAsync ? renderer.compileAsync(scene, camera) : (renderer.compile(scene, camera), Promise.resolve()); } catch (e) { p = Promise.reject(e); }
      forceIg = false; applyQuality();
      return p.then(() => { warmBusy = false; warmDone = true; return true; }, () => { warmBusy = false; return false; });
    }
    function applyQuality() {
      const low = quality === 'low', ig = inGame();
      const dpr = Math.min(root.devicePixelRatio || 1, ig ? (low ? 0.75 : 1) : (low ? 1 : (mobile ? 1.5 : 2))); // W19：對局中 1 倍（背景調暗、被牌桌蓋住；Retina／120Hz 省顯示卡）
      renderer.setPixelRatio(dpr); renderer.setSize(width, height, false);
      if (composer) composer.setSize(width, height);
      pU.uPix.value = dpr * height / 2; pU.uDpr.value = dpr;
      if (!pts) return;
      let n = low ? (mobile ? 9000 : 18000) : MAX_N;
      if (ig) n = Math.min(Math.round(n * 0.35), mobile ? 4000 : 10000); // 遊戲中維持輕量
      LU.uRes.value.set(width * dpr, height * dpr); LU.uLW.value = (low ? 1.2 : 1.5) * Math.max(1, dpr * 0.85);
      bokeh.geometry.setDrawRange(0, ig ? 0 : (low ? 60 : bokeh.geometry.attributes.position.count));
      pts.geometry.setDrawRange(0, n);
      dust.geometry.setDrawRange(0, ig ? 0 : (low ? 500 : dust.geometry.attributes.position.count));
      const sc = strands.geometry.index.count, per = (STRAND_M - 1) * 6; strands.geometry.setDrawRange(0, ig ? 0 : (low ? Math.round(sc * 0.4 / per) * per : sc));
      SU.uRes.value.set(width * dpr, height * dpr); SU.uSW.value = (low ? 0.9 : 1.15) * Math.max(1, dpr * 0.85);
      pU.uSize.value = low ? (mobile ? 0.016 : 0.0135) : (mobile ? 0.0135 : 0.0105);
      pU.uAlpha.value = alphaFor();
      ribbons.forEach((r, i) => { r.visible = ig ? i % 3 === 0 : (low ? i % 2 === 0 : true); });
    }

    // ======================================================================
    // 小節時脈：有音樂時由 bar() 推進；沒有時以內部 96 BPM 推進。各階段時長＝秒數下限再對齊小節
    // ======================================================================
    let barSec = 2.5, lastBarAt = -99, extBarAt = -99, barCount = 0, lastWhip = -99;
    function onBar(drop) { barCount++; lastBarAt = clock; seqBar(); camBar(drop); }
    const barsFor = (sec) => Math.max(1, Math.ceil(sec / barSec - 0.15));

    // ---- 組裝序列：hold → out（拆解）→ disp（散開，交叉淡到下一模式／換姿態）→ in（組裝）→ hold ----
    const seq = { seed: false, grow: 1, phase: 'in', bars: 3, start: 0, dur: 7.5, targetSec: 7.5, startBar: 0, mode: 2, next: 2, pose: 0, poseFrom: 0, poseTo: 0, bag: [], portrait: false, fly: false, cycles: 0, carryProg: 0, holdCatch: 1, inFrom: 0, x0: 0, barNudge: 0 };
    function phaseSec(ph) {
      const slow = (inGame() ? 1.6 : 1) * (isReduced() ? 1.6 : 1);
      if (ph === 'hold') return (seq.portrait ? PHASE_MIN.portrait : PHASE_MIN.hold) * (inGame() ? 2 : 1);
      if (ph === 'disp') return seq.fly ? PHASE_MIN.fly : PHASE_MIN.disp * slow;
      if (ph === 'in') return PHASE_MIN.in * (seq.mode === 5 ? 1.2 : 1) * slow;
      return PHASE_MIN.out * slow;
    }
    function pickMode() {
      const allowed = isReduced() ? [5, 6] : [0, 1, 2, 3, 4, 5, 6, 7];
      if (!seq.bag.length) { seq.bag = allowed.slice(); for (let i = seq.bag.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [seq.bag[i], seq.bag[j]] = [seq.bag[j], seq.bag[i]]; } }
      let m = seq.bag.shift(); if (m === seq.mode && seq.bag.length) { seq.bag.push(m); m = seq.bag.shift(); }
      return allowed.includes(m) ? m : allowed[0];
    }
    function modePar() { return new THREE.Vector4(rnd() < 0.5 ? 1 : 0, rnd() < 0.5 ? 1 : 0, rnd() < 0.5 ? 1 : -1, 0); }
    function setPhase(ph, handoff) {
      // handoff：從上一階段接續進度（避免 barSec 變動造成 prog／mix 跳變）
      const prevPh = seq.phase, prevX = handoff && handoff.x != null ? handoff.x : 0;
      const prevProg = handoff && handoff.prog != null ? handoff.prog : null;
      const prevMix = handoff && handoff.mix != null ? handoff.mix : null;
      seq.phase = ph;
      if (ph === 'disp') {
        seq.next = pickMode();
        pU.uModeB.value = seq.next; pU.uParB.value.copy(modePar());
        if (seq.next === 4) pU.uParB.value.z = -pU.uParA.value.z;
        pU.uWB.value = MODE_W[seq.next];
        seq.cycles++;
        // 每隔一輪安排「肖像 HOLD」：換到臉部最清楚的姿態（C 為主、B 次之），HOLD 拉長給多角度臉部特寫
        seq.portrait = !isReduced() && !inGame() && seq.cycles % 2 === 1;
        seq.poseFrom = seq.pose;
        if (seq.portrait) seq.poseTo = rnd() < 0.7 ? 2 : 1;
        else { const o = [0, 1, 2].filter((x) => x !== seq.pose); seq.poseTo = o[Math.floor(rnd() * o.length)]; }
        // 穿越鏡頭只在散開模式夠「有體積」時（球殼／星系／雙螺旋／螺旋）
        seq.fly = !isReduced() && !inGame() && [0, 1, 2, 3].includes(pU.uModeA.value) && rnd() < 0.5;
        // 由小到大：散開後段收縮成發光種子，再於組裝期由小長大（約 28%，與穿越鏡頭互斥）
        seq.seed = !isReduced() && !inGame() && !seq.fly && rnd() < 0.28;
        // out→disp：保留殘餘 prog，讓粒子／殼／線稿漸淡而非瞬間歸零
        if (prevPh === 'out' && prevProg != null) seq.carryProg = Math.max(0, prevProg);
        else seq.carryProg = 0;
        if (prevMix != null) pU.uMix.value = Math.max(0, Math.min(1, prevMix));
      }
      if (ph === 'in' && seq.next !== seq.mode) {
        seq.mode = seq.next; pU.uModeA.value = seq.mode; pU.uParA.value.copy(pU.uParB.value); pU.uWA.value = MODE_W[seq.mode];
        // mix 已在 disp 末接近 1；重置為 0（同一幀 mode 已切到 B，視覺連續）
        pU.uMix.value = 0;
      }
      if (ph === 'in') {
        seq.pose = seq.poseTo;
        // disp→in：若被提早打斷，從當前 mix 對應的組裝進度開始，避免突然從 0 起跳
        if (prevPh === 'disp' && prevMix != null && prevMix < 0.92) seq.inFrom = Math.max(0, Math.min(0.35, 1 - prevMix));
        else seq.inFrom = 0;
      }
      if (ph === 'out') seq.portrait = false;
      if (ph === 'hold') {
        seq.seed = false;
        // in→hold：若組裝未完成，從當前 prog 繼續補完（再 hold），而非跳到 1
        if (prevPh === 'in' && prevProg != null && prevProg < 0.97) {
          seq.holdCatch = prevProg; // hold 前半補完組裝
        } else seq.holdCatch = 1;
      }
      // 時間軸：以 wall-clock 秒數為準（phaseSec），bar 只輕推（不硬切）。dur 隨 barSec 變動時用「剩餘比例」重算 start，進度連續。
      const target = Math.max(0.8, phaseSec(ph));
      seq.targetSec = target;
      seq.bars = barsFor(target);
      let x0 = 0;
      if (ph === 'in' && seq.inFrom) x0 = Math.asin(Math.max(-1, Math.min(1, 2 * seq.inFrom - 1))) / Math.PI + 0.5; // sine 反函數
      if (ph === 'hold' && seq.holdCatch < 0.97) x0 = 0; // hold 從頭走 catch-up
      if (ph === 'disp' && seq.carryProg > 0.02) x0 = 0;
      seq.x0 = x0;
      seq.start = clock - x0 * target;
      seq.dur = target; // wall-clock；barSec 變動時由 seqRetarget 平滑調整
      seq.startBar = barCount;
      seq.barNudge = 0; seq.squeezed = false;
      camPhase();
    }
    // barSec／外部同步改變時，依剩餘比例重錨 start，避免 x 瞬間跳
    function seqRetarget() {
      const target = Math.max(0.8, phaseSec(seq.phase));
      const elapsed = clock - seq.start;
      const x = Math.max(0, Math.min(1, elapsed / Math.max(0.1, seq.dur)));
      seq.targetSec = target;
      seq.dur = target;
      seq.start = clock - x * target;
      seq.bars = barsFor(target);
    }
    function seqBar() {
      // 小節只「輕推」：到了預定小節數且已過 70%，把剩餘時間壓到 ≤0.9 秒（速度連續改變、x 不跳），不硬切
      const x = Math.max(0, Math.min(1, (clock - seq.start) / Math.max(0.1, seq.dur)));
      const rem = (1 - x) * seq.dur;
      if (barCount - seq.startBar >= seq.bars && x > 0.7 && rem > 0.9) { seq.dur = 0.9 / (1 - x); seq.start = clock - x * seq.dur; seq.squeezed = true; }
    }
    function seqUpdate() {
      // barSec 變動（歌曲 BPM／外部同步）→ 重錨，進度連續
      if (!seq.squeezed && Math.abs(seq.dur - seq.targetSec) > 0.05) seqRetarget();
      const x = Math.max(0, Math.min(1, (clock - seq.start) / Math.max(0.1, seq.dur)));
      let prog = 1;
      const oneHot = (i, v) => v.set(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0);
      if (seq.phase === 'out') prog = 1 - sine(x);
      else if (seq.phase === 'disp') {
        // 殘餘組裝量漸淡（out 被提早打斷時）＋模式交叉淡
        const fade = sstep(Math.min(1, x / 0.45));
        prog = (seq.carryProg || 0) * (1 - fade);
        const e = sstep(x); pU.uMix.value = e;
        const a = oneHot(seq.poseFrom, V()), b = oneHot(seq.poseTo, V()); poseW.copy(a.lerp(b, e));
      } else if (seq.phase === 'in') prog = sine(x);
      else if (seq.phase === 'hold') {
        // 組裝未完：前 35% 時間補到 1，其後維持
        if (seq.holdCatch != null && seq.holdCatch < 0.97) {
          const e = sstep(Math.min(1, x / 0.35));
          prog = seq.holdCatch + (1 - seq.holdCatch) * e;
        } else prog = 1;
      }
      if (seq.phase !== 'disp') oneHot(seq.pose, poseW);
      let grow = 1;
      // 種子：只在粒子已大部分收斂後才縮／放；縮小幅度較溫和，避免白點爆閃
      if (seq.seed && seq.phase === 'disp') grow = 1 - 0.88 * sstep((x - 0.5) / 0.5);
      else if (seq.seed && seq.phase === 'in') grow = 0.12 + 0.88 * backOut(Math.pow(Math.max(0, (x - 0.15) / 0.85), 1.35) * 1.08);
      seq.grow = grow; pU.uGrow.value = grow; ctx.grow = grow;
      pU.uProg.value = prog;
      // wall-clock 到期才切階段（bar 只輕推）；保證 x→1 才換
      if (x >= 0.999) setPhase({ hold: 'out', out: 'disp', disp: 'in', in: 'hold' }[seq.phase], { x: 1, prog, mix: pU.uMix.value });
      return prog;
    }

    // ---- 鏡頭序列：依階段嚴格挑選類別；隨機、不連續重複；秒數下限＋小節對齊；柔和 2–3 秒轉場 ----
    const cam = { cur: null, prev: null, blendStart: 0, blendDur: 0, history: [], faceLeft: 0 };
    function allowedCats() {
      if (seq.phase === 'hold') return seq.portrait ? ['face'] : ['hold', 'face'];
      if (seq.phase === 'disp' && seq.fly) return ['fly'];
      if (seq.phase === 'in' && seq.seed) return ['seed'];
      return ['wide'];
    }
    function shotOk(name) {
      const d = SHOT_LIB[name];
      if (!allowedCats().includes(d.cat)) return false;
      if (d.cat === 'face' && !d.poses.includes(seq.pose)) return false;
      return true;
    }
    function newShot(name) {
      const s = { name, start: clock, startBar: barCount, bars: barsFor(SHOT_LIB[name].sec) };
      if (name === 'ribbon') { s.curve = ctx.curves[Math.floor(rnd() * ctx.curves.length)]; s.u0 = rnd(); }
      return s;
    }
    function pickShot() {
      const avoid = cam.history.slice(-2);
      let pool = SHOT_NAMES.filter((n) => shotOk(n) && !avoid.includes(n));
      if (!pool.length) pool = SHOT_NAMES.filter(shotOk);
      if (!pool.length) pool = ['crane'];
      return pool[Math.floor(rnd() * pool.length)];
    }
    function startShot(name, fast) {
      cam.prev = cam.cur; cam.cur = newShot(name); cam.history.push(name); if (cam.history.length > 8) cam.history.shift();
      if (!cam.prev) cam.snap = true;
      cam.blendStart = clock; cam.blendDur = cam.prev ? (fast ? 1.4 : 2.6) : 0; cam.fast = !!fast;
      if (fast) lastWhip = clock;
    }
    function camPhase() { // 階段改變：目前鏡位若不屬於新階段允許的類別就換
      if (!cam.cur || cam.locked || isReduced() || inGame()) return;
      if (!shotOk(cam.cur.name)) startShot(pickShot(), false);
    }
    function camBar(drop) {
      if (isReduced() || inGame() || !cam.cur || cam.locked) return;
      if (barCount - cam.cur.startBar >= cam.cur.bars) {
        const whip = drop && clock - lastWhip > 30 && seq.phase !== 'hold';
        startShot(pickShot(), whip);
      }
    }
    function evalShot(s, at) {
      const def = SHOT_LIB[s.name], dur = s.bars * barSec, u = (at - s.start) / dur;
      ctx.ribbonCurve = s.curve; ctx.ribbonU0 = s.u0 || 0;
      const o = def.fn(Math.max(0, Math.min(1.2, u)), ctx);
      o.p.y += figure.position.y; o.t.y += figure.position.y;
      return o;
    }
    const _m = new THREE.Matrix4(), _qr = new THREE.Quaternion(), _up = V(0, 1, 0), _z = V(0, 0, 1);
    function orient(p, t, roll, out) { _m.lookAt(p, t, _up); out.setFromRotationMatrix(_m); _qr.setFromAxisAngle(_z, roll || 0); return out.multiply(_qr); }
    function camPose() {
      const c = evalShot(cam.cur, clock);
      let p = c.p, q = orient(c.p, c.t, c.roll, new THREE.Quaternion()), fov = c.fov, focus = c.focus || c.p.distanceTo(c.t), dof = c.dof != null ? c.dof : 1.2, look = c.t;
      const bx = cam.blendDur > 0 ? (clock - cam.blendStart) / cam.blendDur : 1;
      if (cam.prev && bx < 1) {
        const e = cam.fast ? ease(bx) : sine(sine(bx));
        const h = 0.05, a0 = evalShot(cam.prev, clock), a1 = evalShot(cam.prev, clock + h), b1 = evalShot(cam.cur, clock + h);
        const va = a1.p.clone().sub(a0.p).multiplyScalar(cam.blendDur / h / 3), vb = b1.p.clone().sub(c.p).multiplyScalar(cam.blendDur / h / 3);
        p = bez(a0.p, a0.p.clone().add(va), c.p.clone().sub(vb), c.p, e);
        q = orient(a0.p, a0.t, a0.roll, new THREE.Quaternion()).slerp(q, e);
        fov = a0.fov + (fov - a0.fov) * e;
        const fa = a0.focus || a0.p.distanceTo(a0.t), da = a0.dof != null ? a0.dof : 1.2; focus = fa + (focus - fa) * e; dof = da + (dof - da) * e;
        look = a0.t.clone().lerp(c.t, e);
      }
      return { p, q, fov, focus, dof, look };
    }

    const prevCam = V(0, 0, 0), camVel = V(0, 0, 0); let faceK = 0, shellLvl = 0;
    // ---- 轉頭：每個 HOLD 期間緩慢轉向鏡頭（臨界阻尼彈簧）；HOLD 結束前 2.5 秒開始轉回，拆解時頭部已回正 ----
    // 臉部特寫：彈簧更慢、跟隨特寫鏡頭的推移／環繞（臉部座標系不跟著轉，避免鏡頭追臉、臉追鏡頭的回授）
    // 姿態 B 手扶在頭側 → 角度上限較小；鏡頭在身後（夾角 > 1.7）不硬轉；減少動態幅度 0.35、更慢
    let gustT = 4, gustLen = 4, gustAge = 99, gustFix = null; const gustRnd = mulberry(777); // 陣風用獨立亂數（不影響鏡位／模式序列）
    const HTL = { x: 0, v: 0 }; // 髮尾跟隨的落後轉頭角（較慢的彈簧）
    const HT_MAX = [0.55, 0.32, 0.6], HT = { yaw: { x: 0, v: 0 }, pitch: { x: 0, v: 0 }, override: null, target: [0, 0] };
    function headTurnStep(dt, rm, ig) {
      let ty = 0, tp = 0;
      const q = seq.pose, tIn = clock - seq.start;
      // 剩餘時間：以剩餘小節數估（音樂 BPM 會改變小節長度，單看 seq.dur 不準）
      const tLeft = Math.min(seq.start + seq.dur - clock, (seq.bars - (barCount - seq.startBar)) * barSec - (clock - lastBarAt));
      if (seq.phase === 'hold' && !ig && tIn > 0.6 && tLeft > 2.5 && poseW.getComponent(q) > 0.99) {
        const cd = camera.position.clone().sub(figure.position).sub(ctx.heads[q] || ctx.head);
        let rel = Math.atan2(cd.x, cd.z) - Math.atan2(FACE_DIR[q].x, FACE_DIR[q].z); rel = Math.atan2(Math.sin(rel), Math.cos(rel));
        if (Math.abs(rel) < 1.7) {
          const mx = HT_MAX[q] * (rm ? 0.35 : 1);
          ty = Math.max(-mx, Math.min(mx, rel * 0.85));
          tp = Math.max(-0.1, Math.min(0.1, Math.atan2(cd.y, Math.hypot(cd.x, cd.z)) * 0.4)) * (rm ? 0.35 : 1);
        }
      }
      if (HT.override) { ty = HT.override[0]; tp = HT.override[1]; }
      HT.target[0] = ty; HT.target[1] = tp;
      // 回正（目標 0）時略快，確保拆解開始前頭已回正
      const back = Math.abs(ty) < 1e-6 && Math.abs(tp) < 1e-6;
      const w0 = back ? (rm ? 1.1 : 1.5) : (rm ? 0.75 : 1.1) * (faceK > 0.5 ? 0.85 : 1);
      FM.spring(HT.yaw, ty, w0, dt); FM.spring(HT.pitch, tp, w0, dt);
      pU.uHT.value.set(HT.yaw.x, HT.pitch.x);
      FM.spring(HTL, HT.yaw.x, rm ? 0.6 : 0.55, dt); SU.uHTL.value = HTL.x;
    }
    function step(dt) {
      clock += dt;
      const rm = isReduced(), ig = inGame();
      beat = Math.max(0, beat - dt * 2.6); kick += (beat - kick) * Math.min(1, dt * 9);
      const ext = clock - extBarAt < barSec * 2 + 0.5;
      if (!ext && clock - lastBarAt >= barSec) { if (clock - extBarAt > 8) barSec = 2.5; onBar(false); }
      const prog = seqUpdate();
      // 頭部／臉部座標系依姿態權重混合
      const H = V(0, 0, 0), F = V(0, 0, 0);
      for (let i = 0; i < 3; i++) { const w = poseW.getComponent(i); if (ctx.heads[i]) H.addScaledVector(ctx.heads[i], w); F.addScaledVector(FACE_DIR[i], w); }
      ctx.head.copy(H); F.y = Math.min(F.y, 0.25); ctx.faceF.copy(F.normalize()); ctx.faceR.crossVectors(ctx.faceF, _up).normalize().negate(); ctx.faceU.crossVectors(ctx.faceR, ctx.faceF).normalize().negate();
      if (ctx.faceU.y < 0) ctx.faceU.negate();
      ctx.skim = ctx.skims[seq.pose] || ctx.skims[0];
      if (!cam.cur) startShot(opts.firstShot || 'crane');
      let P, Q, fov, focus, dof;
      if (ig || rm) {
        const base = ig ? IN_GAME_SHOT : REDUCED_SHOT, ang = rm ? 0 : clock * 0.04;
        const r = Math.hypot(base.p[0], base.p[2]), a0 = Math.atan2(base.p[0], base.p[2]) + ang;
        P = V(Math.sin(a0) * r, base.p[1], Math.cos(a0) * r); const T = V(base.t[0], base.t[1], base.t[2]);
        Q = orient(P, T, 0, new THREE.Quaternion()); fov = base.fov; focus = P.distanceTo(T); dof = 0;
      } else {
        const cp = camPose(); P = cp.p; Q = cp.q; fov = cp.fov; focus = cp.focus; dof = cp.dof;
        const fwd = cp.look.clone().sub(P); const dist = fwd.length(); fwd.normalize();
        P.addScaledVector(fwd, kick * Math.min(dist, 2.5) * (seq.phase === 'hold' ? 0.02 : 0.045));
      }
      parX += (parTX - parX) * Math.min(1, dt * 3); parY += (parTY - parY) * Math.min(1, dt * 3);
      P.x += parX * 0.05; P.y += parY * 0.03;
      const k = cam.snap ? 1 : 1 - Math.exp(-dt * 5);
      camera.position.lerp(P, k); camera.quaternion.slerp(Q, k);
      camera.fov += (fov - camera.fov) * k; camera.updateProjectionMatrix(); cam.snap = false;
      // 頭髮慣性：鏡頭速度（平滑）反向帶動髮尾
      if (dt > 0) { const v = camera.position.clone().sub(prevCam).multiplyScalar(1 / dt); if (v.length() < 20) camVel.lerp(v, Math.min(1, dt * 2)); }
      prevCam.copy(camera.position);
      pU.uInertia.value.copy(camVel).multiplyScalar(-0.012).clampLength(0, 0.03);
      const wa = clock * 0.07; pU.uWind.value.set(Math.cos(wa) * 0.7, 0.12 + 0.08 * Math.sin(clock * 0.21), Math.sin(wa) * 0.5 - 0.3);

      pU.uTime.value = clock; pU.uBeat.value = rm ? kick * 0.3 : kick * (seq.phase === 'hold' ? 0.6 : 1); pU.uCurl.value = rm ? 0.35 : 1;
      pU.uFocus.value += (focus - pU.uFocus.value) * k; pU.uDof.value = ig || quality === 'low' ? 0 : dof;
      pU.uAlpha.value = alphaFor();
      bgMat.uniforms.uT.value = clock;
      figure.position.y = rm ? 0 : Math.sin(clock * 0.35) * 0.012;
      const asm = sstep(prog);
      // 粒子「已到位」比例：localK 掃掠完成後才明顯；取當前模式 W，晚於多數粒子到達
      const Wnow = pU.uWA.value || 1;
      const settle = Math.max(0, Math.min(1, (prog * (1 + Wnow) - 0.85 * Wnow) / Math.max(0.15, 1 - 0.15 * Wnow)));
      const settleS = sstep(settle); // 0＝粒子還在飛，1＝幾乎到位
      faceK += ((cam.cur && SHOT_LIB[cam.cur.name].cat === 'face' ? 1 : 0) - faceK) * Math.min(1, dt * 1.5);
      // 殼：跟 settle 走（晚淡入），最高透明度降低；拆解時先於粒子淡出（asm^2）
      const shellGate = seq.phase === 'out' || seq.phase === 'disp' ? Math.pow(sstep((prog - 0.35) / 0.65), 2) : settleS * settleS; // 拆解：殼最先淡出
      // 時間平滑：淡入至少約 1.5 秒（避免 settle 窗口窄時仍顯得「突然」），拆解時淡出較快
      shellLvl += (shellGate - shellLvl) * Math.min(1, dt * (shellGate > shellLvl ? 1.4 : 3.2));
      shells.forEach((s, i) => { const o = shellLvl * poseW.getComponent(i) * (ig ? 0.28 : 0.72); s.material.uniforms.uOpacity.value = o; s.visible = o > 0.008; });
      ribbons.forEach((r) => { r.material.uniforms.uAlpha.value = (ig ? 0.35 : 0.85) * (0.35 + 0.65 * Math.max(asm, settleS)); });
      // 頭髮：臉部特寫時風動更明顯（線稿頭髮與飄動髮絲）；擺動幅度加大 50%；減少動態時幅度很小
      pU.uHairAmp.value = (rm ? 0.02 : 0.065 * (1 + 0.6 * faceK) * (1 + 0.6 * SU.uGust.value)) * 1.5;
      SU.uSAmp.value = (rm ? 0.3 : 1 + 0.45 * faceK) * 1.5;
      // 鏡頭慣性：髮尾反向拖曳（上限 9cm）
      SU.uSInert.value.copy(camVel).multiplyScalar(rm ? -0.01 : -0.035).clampLength(0, rm ? 0.03 : 0.09);
      // 偶發強陣風：每 6–12 秒一次，1.2 秒升起、約 2.5 秒消退；減少動態不吹
      gustT -= dt;
      if (gustT <= 0) { gustT = 6 + gustRnd() * 6; gustLen = 3.5 + gustRnd() * 1.5; gustAge = 0; }
      gustAge += dt;
      const gx = gustAge / gustLen, ge = gx < 1 ? sstep(gx / 0.32) * (1 - sstep((gx - 0.32) / 0.68)) : 0;
      SU.uGust.value = gustFix != null ? gustFix : rm ? 0 : ge * (0.85 + 0.15 * Math.sin(clock * 1.7));
      SU.uAlpha.value = rm ? 0.25 : Math.pow(Math.max(asm, settleS * 0.85), 3) * (0.45 + 0.12 * faceK);
      headTurnStep(dt, rm, ig);
      hazes.forEach((h, i) => {
        h.position.set(0, 0, 0);
        POSE_KEYS.forEach((key, q) => { const z = ZONES[key][i], w = poseW.getComponent(q); h.position.x += z[0] * w; h.position.y += z[1] * w; h.position.z += z[2] * w; });
        const sc = (i === 0 ? 0.5 : 0.46); h.scale.set(sc, sc * 0.8, 1);
        // 柔霧跟 settle，峰值更低，避免組裝中段先出現白團
        h.material.opacity = (ig ? 0.18 : 0.32) * (seq.phase === 'out' || seq.phase === 'disp' ? asm : settleS) * (1 - faceK);
      });
      const scanOn = seq.mode === 5 && (seq.phase === 'in' || seq.phase === 'out');
      scanMesh.material.uniforms.uOpacity.value = scanOn && prog > 0.02 && prog < 0.98 ? (ig ? 0.15 : 0.32) : 0;
      scanMesh.position.y = -0.95 + 1.9 * Math.max(0, Math.min(1, (prog * (1 + MODE_W[5]) - 0.65) / MODE_W[5]));
      if (bloom) bloom.strength = 0.3 + kick * 0.15;
      // 線稿／遮擋：漸變淡入淡出（不再用 prog>0.3 布林跳變）；遮擋強度跟 settle，拆解時先於粒子消失
      const lineVis = seq.phase === 'disp' ? sstep(prog * 2.2) : sstep((prog - 0.12) / 0.55);
      const occAmt = noOcc ? 0 : (seq.phase === 'out' || seq.phase === 'disp' ? sstep((prog - 0.25) / 0.5) : sstep((settle - 0.35) / 0.5));
      lineMeshes.forEach((m, q) => {
        const w = poseW.getComponent(q) * lineVis;
        m.material.uniforms.uVis.value = w; m.visible = w > 0.01;
      });
      // 遮擋層：用 scale 微縮＋visible 閾值較低，搭配 depth-only；以 occAmt 驅動縮小程度模擬漸隱（colorWrite=false 無法調 alpha）
      occs.forEach((o, q) => {
        const on = occAmt > 0.08 && poseW.getComponent(q) > 0.45;
        o.visible = on;
        const sh = 0.014 + (1 - occAmt) * 0.25; // 未到位時往後推遠 → 遮擋漸進
        if (o.material.uniforms.uShrink) o.material.uniforms.uShrink.value = sh;
      });
      LU.uFlow.value = seq.phase === 'hold' ? (rm ? 0.4 : 1) : 0.3; LU.uLAlpha.value = (ig ? 0.4 : 0.8) * Math.max(0.15, lineVis);
      // 心跳（只在 HOLD）：lub-dub 與小節同步；首頁內部 96 BPM（72–96 範圍）
      let bs = barSec / 4; while (bs < 0.62) bs *= 2; bs = Math.min(bs, 0.84);
      const tb = (((clock - lastBarAt) % bs) + bs) % bs;
      const gp = (t0, dec) => (tb < t0 ? 0 : (1 - Math.exp(-(tb - t0) * 55)) * Math.exp(-(tb - t0) * dec));
      const hf = seq.phase === 'hold' && !ig ? sstep((clock - seq.start) / 1.2) * (1 - sstep((clock - seq.start - seq.dur + 0.9) / 0.9)) : 0;
      pU.uHeart.value = (gp(0, 11) + 0.6 * gp(0.2, 13)) * hf * (rm ? 0.3 : 1);
      pU.uRip.value = tb * 0.85; pU.uRipA.value = Math.exp(-tb * 2.4) * hf * (rm ? 0.4 : 1);
      const hz0 = V(0, 0, 0); POSE_KEYS.forEach((key, q) => { const z = ZONES[key][0]; hz0.addScaledVector(V(z[0] + 0.04, z[1] + 0.03, z[2] + 0.03), poseW.getComponent(q)); });
      pU.uHeartP.value.copy(hz0); pU.uHeadP.value.copy(ctx.head);
      { const cd2 = camera.position.clone().sub(ctx.head).normalize(), rr = V().crossVectors(cd2, _up).normalize();
        pU.uFaceL.value.copy(cd2).addScaledVector(_up, 0.7).addScaledVector(rr, 0.45).normalize(); }
      pU.uWhite.value = 1.15;
      if (bloom && cam.cur && SHOT_LIB[cam.cur.name].cat === 'face') bloom.strength *= 0.6;
      // 種子光點：僅在收斂／綻放交界短暫、更小更淡；與粒子 crossfade（grow 中段才亮）
      { const g = seq.grow; const band = (1 - sstep((g - 0.12) / 0.28)) * sstep((g - 0.05) / 0.12); // grow∈[~0.05,0.4] 才亮
        seedSprite.material.opacity = band * 0.38 * (seq.seed ? 1 : 0); const ss = 0.035 + 0.14 * g; seedSprite.scale.set(ss, ss, 1); seedSprite.visible = seedSprite.material.opacity > 0.01; }
      // 背景：逆光暈追隨人物在畫面上的位置
      const hp = V(0, 0.05, 0).add(figure.position).project(camera), cd = camera.position.length();
      bgMat.uniforms.uV2.value = bgLegacy ? 0 : 1; bgMat.uniforms.uAsp.value = width / height;
      if (hp.z < 1) bgMat.uniforms.uHaloP.value.set(hp.x * 0.5 + 0.5, hp.y * 0.5 + 0.5);
      bgMat.uniforms.uHaloR.value = Math.max(0.18, Math.min(1.1, 0.95 / Math.max(0.3, cd)));
      floor.visible = !bgLegacy; floor.material.uniforms.uOpacity.value = ig ? 0.5 : 1;
      bokeh.visible = !bgLegacy && !ig;
    }

    const dbgHide = { shell: false, haze: false, seed: false };
    function render() { if (dbgHide.shell) shells.forEach((m) => { m.visible = false; }); if (dbgHide.haze) hazes.forEach((h) => { h.material.opacity = 0; }); if (dbgHide.seed) seedSprite.visible = false; if (composer && quality !== 'low' && !inGame()) composer.render(); else renderer.render(scene, camera); }
    let lastIg = null;
    function tick(dt) { const ig = inGame(); if (ig !== lastIg) { lastIg = ig; applyQuality(); } step(dt); render(); }
    function frame(now) {
      animId = requestAnimationFrame(frame);
      if (manual || !active || document.hidden || !ready) { lastTime = now; return; }
      const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000)); lastTime = now;
      tick(dt);
    }

    loadModels(() => { try { build(); setPhase('in'); } catch (e) { console.error('[bgWhite] build failed', e); } });
    applyQuality();
    animId = requestAnimationFrame(frame);

    return {
      setTheme: function () {},
      setActive: function (on) { const was = active; active = !!on; canvas.style.display = active ? '' : 'none'; lastTime = performance.now(); if (!was && active && ready && !document.hidden) { try { render(); } catch (e) { /* 下一幀會畫 */ } } }, // 恢復時立刻畫一幀，不露出舊畫面
      setQuality: function (q) { quality = q === 'low' ? 'low' : 'high'; applyQuality(); },
      updateParallax: function (sway, tilt) {
        parTX = Math.max(-1, Math.min(1, (sway || 0) / 26)) * 2;
        parTY = Math.max(-1, Math.min(1, ((typeof tilt === 'number' ? tilt : 15) - 15) / 20));
      },
      pulse: function (v) { const p = typeof v === 'number' ? Math.max(0, Math.min(1, v)) : 1; if (p > beat + 0.05) beat = p; },
      bar: function (info) {
        if (!ready) return;
        info = info || {};
        const prev = barSec;
        if (info.bpm > 30) barSec = Math.max(1.2, Math.min(5, 240 / info.bpm));
        else if (clock - extBarAt > 0.8 && clock - extBarAt < 6) barSec = clock - extBarAt;
        if (Math.abs(barSec - prev) > 0.05 && !seq.squeezed) seqRetarget();
        extBarAt = clock; onBar(!!info.drop);
      },
      resize: function (w, h) {
        width = w || canvas.clientWidth || root.innerWidth; height = h || canvas.clientHeight || root.innerHeight;
        camera.aspect = width / height; camera.updateProjectionMatrix(); applyQuality();
      },
      isReady: function () { return ready; },
      prewarm: function () { return prewarmInGame(); },
      _warm: function () { return { busy: warmBusy, done: warmDone, programs: renderer.info.programs ? renderer.info.programs.length : -1 }; }, // 測試用
      snapshot: function () { return ready && BA.readbackFrame ? BA.readbackFrame(renderer, render) : null; },
      snapshotAsync: function () { return ready && BA.readbackFrameAsync ? BA.readbackFrameAsync(renderer, render) : Promise.resolve(null); },
      // 開場遠景的奇點等待時呼叫：等模型組好、編譯選單畫面的程式並畫一幀，第一次切到靜謐才不會在畫面上卡
      warm: function () {
        if (warmMenu) return warmMenu;
        warmMenu = new Promise((res) => {
          const t0 = performance.now();
          const check = () => {
            if (!ready) { if (performance.now() - t0 > 10000) res(false); else setTimeout(check, 60); return; }
            let p;
            try { p = renderer.compileAsync ? renderer.compileAsync(scene, camera) : (renderer.compile(scene, camera), Promise.resolve()); } catch (e) { p = Promise.resolve(); }
            p.catch(() => {}).then(() => { setTimeout(() => { try { render(); } catch (e) { /* 略 */ } res(true); }, 0); });
          };
          check();
        });
        return warmMenu;
      },
      _stats: function () { return { ready, n: pts ? pts.geometry.drawRange.count : 0, max: MAX_N, mobile, mode: MODE_NAMES[seq.mode], phase: seq.phase, pose: POSE_KEYS[seq.pose], portrait: seq.portrait, seed: seq.seed, grow: +seq.grow.toFixed(3), heart: +pU.uHeart.value.toFixed(3), lines: lineMeshes.filter((m) => m.visible).length, linePts: lineMeshes.reduce((t, m) => t + m.geometry.attributes.position.count / 2, 0), rip: +pU.uRip.value.toFixed(3), headYaw: +HT.yaw.x.toFixed(4), headPitch: +HT.pitch.x.toFixed(4), headTarget: HT.target.map((v) => +v.toFixed(4)), strands: strands ? strands.geometry.drawRange.count === Infinity ? STRAND_N : Math.round(Math.min(strands.geometry.drawRange.count, strands.geometry.index.count) / ((STRAND_M - 1) * 6)) : 0, gust: +SU.uGust.value.toFixed(3), headLag: +(HT.yaw.x - HTL.x).toFixed(4), hairAmp: +pU.uHairAmp.value.toFixed(4), strandAmp: +SU.uSAmp.value.toFixed(3), shot: cam.cur && cam.cur.name, cat: cam.cur && SHOT_LIB[cam.cur.name].cat, prog: +pU.uProg.value.toFixed(3), bar: barCount, barSec, clock: +clock.toFixed(2), phaseDur: seq.dur, settle: +((() => { const W = pU.uWA.value || 1, pr = pU.uProg.value; return Math.max(0, Math.min(1, (pr * (1 + W) - 0.85 * W) / Math.max(0.15, 1 - 0.15 * W))); })()).toFixed(3) }; },
      _vis: function () { return { shell: shells.map((m) => +(m.visible ? m.material.uniforms.uOpacity.value : 0).toFixed(4)), haze: hazes.map((h) => +h.material.opacity.toFixed(4)), occ: occs.map((o) => o.visible), lines: lineMeshes.map((m) => m.visible ? +m.material.uniforms.uVis.value.toFixed(3) : 0), seed: +(seedSprite.visible ? seedSprite.material.opacity : 0).toFixed(4), seedScale: +seedSprite.scale.x.toFixed(3), mix: +pU.uMix.value.toFixed(3), wa: pU.uWA.value, mode: seq.mode }; }, // 測試用：可見度讀值
      _hide: function (o) { Object.assign(dbgHide, o || {}); }, // 測試用：隔離 shell／haze／seed
      _manual: function (on) { manual = !!on; },
      _advance: function (dt, n) { for (let i = 0; i < (n || 1); i++) tick(dt); },
      _simulate: function (dt, n) { for (let i = 0; i < (n || 1); i++) step(dt); }, // 不渲染（測試用）
      _force: function (o) {
        if (o.mode != null) { seq.mode = o.mode; seq.next = o.mode; pU.uModeA.value = o.mode; pU.uWA.value = MODE_W[o.mode]; pU.uMix.value = 0; if (o.par) pU.uParA.value.fromArray(o.par); }
        if (o.pose != null) { seq.pose = o.pose; seq.poseTo = o.pose; seq.poseFrom = o.pose; }
        if (o.portrait != null) seq.portrait = !!o.portrait;
        if (o.phase) {
          seq.phase = o.phase; seq.carryProg = 0; seq.holdCatch = 1; seq.inFrom = 0; seq.x0 = 0; seq.barNudge = 0;
          const target = Math.max(0.8, phaseSec(o.phase));
          seq.bars = o.bars || barsFor(target); seq.targetSec = target; seq.dur = o.bars ? seq.bars * barSec : target;
          seq.start = clock - (o.at || 0) * seq.dur; seq.startBar = barCount;
        }
        if (o.shot) { cam.prev = null; cam.cur = newShot(o.shot); cam.history.push(o.shot); cam.cur.start = clock - (o.shotAt || 0) * cam.cur.bars * barSec; cam.blendDur = 0; cam.snap = true; cam.locked = !!o.lock; }
        if (o.unlock) cam.locked = false;
        if (o.seed != null) seq.seed = !!o.seed;
        if (o.noOcc != null) noOcc = !!o.noOcc;
        if (o.bgLegacy != null) bgLegacy = !!o.bgLegacy;
        if (o.fuse != null) pU.uFuse.value = o.fuse;
        if (o.headTurn !== undefined) HT.override = o.headTurn; // [yaw, pitch] 或 null（測試／截圖用）
        if (o.gust !== undefined) gustFix = o.gust; // null＝恢復自動 // 測試／截圖：固定陣風
        if (o.headSnap) { HTL.x = o.headSnap[0]; HTL.v = 0; HT.yaw.x = o.headSnap[0]; HT.pitch.x = o.headSnap[1]; HT.yaw.v = HT.pitch.v = 0; pU.uHT.value.set(o.headSnap[0], o.headSnap[1]); }
      },
      _headTurnJS: function (p, q) { return FM.headTurn(p, ctx.heads[q == null ? seq.pose : q], [HT.yaw.x, HT.pitch.x]); },
      _modes: MODE_NAMES, _shots: SHOT_NAMES, _faceShots: FACE_SHOTS,
      destroy: function () { if (animId) cancelAnimationFrame(animId); if (composer) composer.dispose(); renderer.dispose(); },
    };
  }

  BA.createBgWhite = createBgWhite;
})(typeof globalThis !== 'undefined' ? globalThis : this);
