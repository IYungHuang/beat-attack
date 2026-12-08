// W30 開場遠鏡頭：太陽、環、地球、月球的即時 3D 場景。選一個就飛過去，穿過馬賽克，切到該陣營的場景。純畫面。
// 全部由著色器繪製，不用貼圖。座標單位沒有物理意義，比例是為了構圖。
(function () {
  const BA = (globalThis.BA = globalThis.BA || {});
  const BODIES = [
    { id: 'earth', theme: 'dystopia', name: '地球' },
    { id: 'ring', theme: 'neon', name: '戴森環' },
    { id: 'moon', theme: 'white', name: '月球' },
  ];
  const CHARGE_MAX = 4000, BEAT_MS = 1500, BEAT_PEAK = .09, HOLD_BEAT = .75, HOLD_MAX = 3;
  // 奇點心跳的包絡（同 index.html 的 cosmos-beat：9% 主拍、30% 次拍）
  const beatEnv = (x) => Math.max(Math.exp(-(((x - .09) / .05) ** 2)), .65 * Math.exp(-(((x - .3) / .06) ** 2)));
  const MAX_CELL = 80, ZOOM_S = 2.8, REVEAL_S = 0.75, FADE_FROM = 0.72, INTRO_S = 9, REOPEN_S = 1.4, BURST_MS = 2600;
  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  const smoother = (p) => p * p * p * (p * (p * 6 - 15) + 10);
  // 飛行：起步慢、後段急衝
  const flyEase = (p) => { const c = clamp01(p / .86); return smoother(c ** 1.35); };
  const cellIn = (p) => (p <= 0.76 ? 1 : 1 + (MAX_CELL - 1) * ((p - 0.76) / 0.24) ** 2);
  const cellOut = (p) => 1 + (MAX_CELL - 1) * (1 - p) ** 2;
  // 點到折線的距離（環在畫面上是一條長曲線，不適合用圓形判定）
  function distToPath(x, y, path) {
    let best = Infinity;
    for (let i = 0; i < path.length; i++) {
      const a = path[i], b = path[Math.min(i + 1, path.length - 1)], dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy;
      const t = len ? clamp01(((x - a[0]) * dx + (y - a[1]) * dy) / len) : 0;
      best = Math.min(best, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy));
    }
    return best;
  }
  // 直向螢幕加大垂直視角，左右的天體才不會被切掉
  const fovFor = (aspect) => (aspect >= 1.45 ? 40 : 2 * Math.atan(Math.tan((40 * Math.PI) / 360) * (1.45 / aspect)) * 180 / Math.PI);

  // 真實軌道：JPL 行星近似六要素（1800～2050 的擬合，再往後是外推）。el＝a(AU), e, I, L, 近日點經度, 升交點經度（度）；rate＝每世紀變化
  const PLANETS = [
    { id: 'mercury', el: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], rate: [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081] },
    { id: 'venus', el: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], rate: [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418] },
    { id: 'earth', el: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], rate: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0] },
    { id: 'mars', el: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], rate: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343] },
    { id: 'jupiter', el: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], rate: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106] },
    { id: 'saturn', el: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], rate: [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794] },
    { id: 'uranus', el: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503], rate: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589] },
    { id: 'neptune', el: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], rate: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664] },
  ];
  const RAD = Math.PI / 180;
  const byId = Object.fromEntries(PLANETS.map((p) => [p.id, p]));
  const daysSinceJ2000 = (ms) => (ms - Date.UTC(2000, 0, 1, 12)) / 86400000;
  // 太陽為原點的黃道座標（AU）；d＝J2000 起算的天數
  function helio(id, d) {
    const P = byId[id], T = d / 36525, v = P.el.map((x, i) => x + P.rate[i] * T);
    const [a, e, I, L, w, O] = v, peri = (w - O) * RAD;
    let M = (L - w) * RAD; M = Math.atan2(Math.sin(M), Math.cos(M));
    let E = M + e * Math.sin(M);
    for (let i = 0; i < 6; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); // 克卜勒方程
    const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const cw = Math.cos(peri), sw = Math.sin(peri), cO = Math.cos(O * RAD), sO = Math.sin(O * RAD), cI = Math.cos(I * RAD), sI = Math.sin(I * RAD);
    return {
      x: (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
      y: (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
      z: sw * sI * xp + cw * sI * yp,
    };
  }
  // 月球平均軌道（黃道經緯度，弧度）：足夠算出真實的月相與方位
  function moonEcliptic(d) {
    const L = (218.3165 + 13.17639648 * d) * RAD, O = (125.0445 - 0.0529538 * d) * RAD, i = 5.145 * RAD, u = L - O;
    return { lon: O + Math.atan2(Math.sin(u) * Math.cos(i), Math.cos(u)), lat: Math.asin(Math.sin(u) * Math.sin(i)) };
  }
  // 地心經度相對「太陽→地球」方向：0＝地球外側（滿月），180°＝朝太陽（新月）
  const relLon = (lon, earthLon) => lon - earthLon;
  // 距離壓縮：順序與角度都是真的，只有距離按次方縮。地球＝1
  const SCALE_POW = 0.6;
  const scaleAU = (r) => Math.pow(r, SCALE_POW);
  const DAYS_PER_SEC = 0.5; // 1 天 = 2 秒【製作人同意的試作值】

  // 開場音樂：兩個音軌交叉淡化循環。音檔頭的淡入只在第一次聽到，結尾的急收不進循環
  const LOOP = { start: 8, end: 160, fade: 7 };
  function loopGains(pos) {
    if (pos >= LOOP.end) return { cur: 0, next: 1, swap: true };
    const k = (pos - (LOOP.end - LOOP.fade)) / LOOP.fade;
    if (k <= 0) return { cur: 1, next: 0, swap: false };
    return { cur: Math.cos((k * Math.PI) / 2), next: Math.sin((k * Math.PI) / 2), swap: false };
  }
  // url；muted()。volume 由 tick 每幀算，swell（0～1）是飛行時往上推
  function createMusic(url, muted, onState) {
    const make = () => { const a = new Audio(url); a.preload = 'auto'; a.volume = 0; return a; };
    let cur = null, next = null, on = false, level = 0, target = 0, swell = 0, last = 0, blocked = false, held = false;
    const BASE = 0.62, TOP = 1;
    // 回傳 Promise：播放成功 true；被瀏覽器擋住或失敗 false（被擋時 blocked）
    const tryPlay = (a) => {
      const p = a.play();
      if (!p || !p.then) { onState('playing'); return Promise.resolve(true); }
      return p.then(() => { blocked = false; onState('playing'); return true; }, (e) => { if (e && e.name === 'NotAllowedError') { blocked = true; onState('blocked'); } return false; });
    };
    document.addEventListener('visibilitychange', () => {
      if (!on || !cur) return;
      if (document.hidden) { cur.pause(); if (next) next.pause(); } else { tryPlay(cur); if (next) tryPlay(next); }
    });
    function stopAll() { [cur, next].forEach((a) => { if (a) { a.pause(); a.src = ''; } }); cur = next = null; on = false; onState('off'); }
    return {
      start() { if (on) return Promise.resolve(!blocked); blocked = false; cur = make(); on = true; level = 0; target = 1; swell = 0; last = performance.now(); return tryPlay(cur); },
      resume() { if (on && cur) tryPlay(cur); }, // 要在使用者操作的當下呼叫
      setSwell(v) { swell = v; },
      hold(v) { held = !!v; }, // 奇點蓄力時：已在使用者操作當下開始播放（瀏覽器才放行），但先靜音，爆開才淡入
      tick(now) {
        if (!on || !cur) return;
        const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now; // rAF 的時間戳可能早於 start 當下
        if (held) level = 0; else level += Math.sign(target - level) * Math.min(Math.abs(target - level), dt / 1.5);
        const g = loopGains(cur.currentTime || 0);
        if (g.next > 0 && !next) { next = make(); next.currentTime = LOOP.start; tryPlay(next); }
        if (g.swap) { cur.pause(); cur.src = ''; cur = next; next = null; }
        const v = muted() ? 0 : level * (BASE + (TOP - BASE) * swell);
        if (cur) cur.volume = clamp01(v * (g.swap ? 1 : g.cur));
        if (next) next.volume = clamp01(v * g.next);
        if (target === 0 && level <= 0 && !held) stopAll();
      },
      cut() { stopAll(); },
      fadeOut() { target = 0; },
      playing: () => on && !!cur && !cur.paused,
      blocked: () => blocked,
    };
  }

  const NOISE = `
    vec3 safe(vec3 c) { return (c.x >= 0.0 && c.y >= 0.0 && c.z >= 0.0 && c.x < 1e4 && c.y < 1e4 && c.z < 1e4) ? c : vec3(0.0); }
    float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float vnoise(vec3 x) {
      vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
                 mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
    }
    float fbm(vec3 p) { float a = 0.5, v = 0.0; for (int i = 0; i < 6; i++) { v += a * vnoise(p); p = p * 2.03 + vec3(17.1, 3.7, 9.2); a *= 0.5; } return v; }
    float ridged(vec3 p) { float a = 0.5, v = 0.0; for (int i = 0; i < 5; i++) { v += a * (1.0 - abs(2.0 * vnoise(p) - 1.0)); p = p * 2.1 + vec3(5.2, 1.3, 7.7); a *= 0.5; } return v; }
  `;
  const SPHERE_V = `
    varying vec3 vObj; varying vec3 vN; varying vec3 vW;
    void main() { vObj = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
  `;

  // 太陽（半徑 sr）被球擋住多少：回傳 1＝全亮、0＝全遮，半影寬度照太陽的張角算，不是隨便柔化
  const SHADOW_F = `float sphereVis(vec3 P, vec3 sun, float sr, vec3 c, float r) {
      vec3 toS = sun - P; float ds = length(toS); vec3 d = toS / ds; vec3 oc = c - P; float t = dot(oc, d);
      if (t <= 0.0) return 1.0;
      float dd = length(oc - d * t), pen = sr * t / ds; return smoothstep(r - pen, r + pen, dd); }`;
  const SOLAR_V = `attribute vec3 aPivot; uniform float uYaw; varying vec3 vN; varying vec3 vW;
    void main(){ float c = cos(uYaw), s = sin(uYaw); mat3 Y = mat3(c,0.,-s, 0.,1.,0., s,0.,c);
      vec4 w = modelMatrix * vec4(Y * position + aPivot, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * Y * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
  const SOLAR_F = `varying vec3 vN; varying vec3 vW; uniform vec3 uSun, uEarth, uMoonC; uniform float uMoonR, uSunR, uEarthR, uEarthLit;
    void main(){ vec3 n = normalize(vN), L = normalize(uSun - vW), V = normalize(cameraPosition - vW), H = normalize(L + V), E = normalize(uEarth - vW);
      float vis = sphereVis(vW, uSun, uSunR, uMoonC, uMoonR - .02) * sphereVis(vW, uSun, uSunR, uEarth, uEarthR), front = step(0.0, n.z * 0.0 + dot(n, L));
      vec3 c = vec3(.011,.026,.066) * (2.3 * max(dot(n, L), 0.0) * vis + .05 * uEarthLit * max(dot(n, E), 0.0));
      c += vec3(1.0,.95,.85) * pow(max(dot(n, H), 0.0), 90.0) * vis * .5 * front;
      gl_FragColor = vec4(safe(c), 1.0); }`;
  // 結構模型（assets/models/cosmos-structures.js）→ 幾何
  const b64bytes = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
  function structGeo(THREE, m) {
    const q = new Uint16Array(b64bytes(m.pos).buffer), pos = new Float32Array(m.verts * 3);
    for (let i = 0; i < m.verts; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = m.lo[k] + (q[i * 3 + k] / 65535) * m.scale;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b64bytes(m.nrm).buffer), 3, true));
    g.setAttribute('aAO', new THREE.BufferAttribute(b64bytes(m.ao), 1, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(b64bytes(m.mat), 1));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(b64bytes(m.idx).buffer), 1));
    return g;
  }
  const STRUCT_V = `attribute float aAO, aMat; varying vec3 vN; varying vec3 vW; varying vec3 vL; varying float vAO; varying float vMat;
    void main(){ vL = position; vAO = aAO; vMat = aMat; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
  // 材質編號同 tools/build-cosmos-models.py：0 外殼 1 窗帶 2 城市 3 太陽能板 4 信標 5 深色
  const BASE_F = `varying vec3 vN; varying vec3 vW; varying vec3 vL; varying float vAO; varying float vMat; uniform vec3 uSun, uEarth, uDome, uMoonC; uniform vec4 uBaseSph[6]; uniform float uT, uHot, uMoonR, uEarthR, uSunR, uEarthLit;
    void main(){ vec3 n = normalize(vN), L = normalize(uSun - vW), V = normalize(cameraPosition - vW), E = normalize(uEarth - vW);
      float m = floor(vMat + .5), ao = vAO * vAO, ndl = max(dot(n, L), 0.0);
      vec3 alb = m < .5 ? vec3(.62,.63,.66) : m > 4.5 ? vec3(.05,.05,.06) : m > 2.5 && m < 3.5 ? vec3(.02,.05,.12) : vec3(.34,.36,.4);
      if (m < .5) alb *= .78 + .3 * step(.5, fract(vL.x * 7.0 + 3.0 * floor(vL.z * 7.0)));
      // 太陽被月球自己或地球擋住就沒有直射光；真空沒有散射，背光面幾乎全黑
      float sunVis = sphereVis(vW, uSun, uSunR, uMoonC, uMoonR - .02) * sphereVis(vW, uSun, uSunR, uEarth, uEarthR);
      for (int i = 0; i < 6; i++) { vec3 oc = vW - uBaseSph[i].xyz; if (dot(oc, oc) > uBaseSph[i].w * uBaseSph[i].w * 1.02) sunVis *= mix(.42, 1.0, sphereVis(vW, uSun, uSunR, uBaseSph[i].xyz, uBaseSph[i].w)); }
      vec3 c = alb * vec3(2.3,2.15,2.0) * ndl * sunVis * (.35 + .65 * ao) + alb * vec3(.07,.1,.16) * uEarthLit * max(dot(n, E), 0.0) * ao;
      vec3 toD = uDome - vW; float d2 = dot(toD, toD);
      c += alb * vec3(.3,.52,.92) * (.45 + .55 * max(dot(n, normalize(toD + .001)), 0.0)) / (1.0 + d2 * 1.3) * ao;
            if (m > .5 && m < 1.5) c += vec3(.62,.78,1.0) * .72 * (.62 + .38 * step(.3, fract(vL.x * 30.0 + vL.z * 30.0)));
      if (m > 1.5 && m < 2.5) {
        vec3 w = floor(vL * vec3(150.0,240.0,150.0)); float lit = step(.56, hash(w)), up = smoothstep(.72,.95,n.y);
        vec3 tone = mix(vec3(.72,.92,1.25), vec3(1.25,1.0,.72), step(.84, hash(w + 3.0)));
        c += tone * lit * (1.0 - up) * .72 * (.25 + .75 * hash(w + 7.0)) + vec3(.035,.06,.1) * up;
      }
      if (m > 3.5 && m < 4.5) c += vec3(.55,.74,1.0) * (.62 + .3 * sin(uT * 1.6 + vL.x * 9.0 + vL.z * 7.0));
      gl_FragColor = vec4(safe(c * (1.0 + uHot * .4)), 1.0); }`;
  const GLASS_F = `${NOISE} varying vec3 vN; varying vec3 vW; uniform vec3 uSun, uMoonC; uniform float uHot, uMoonR, uSunR, uEarthR; uniform vec3 uEarth; ${SHADOW_F}
    void main(){ vec3 n = normalize(vN), L = normalize(uSun - vW), V = normalize(cameraPosition - vW), H = normalize(L + V);
      float f = pow(clamp(1.0 - dot(n, V), 0.0, 1.0), 3.0);
      vec3 c = vec3(.1,.17,.28) * .2 + vec3(.32,.58,1.0) * f * .7 + vec3(3.0,2.8,2.5) * pow(max(dot(n, H), 0.0), 220.0) * step(0.0, dot(n, L)) * sphereVis(vW, uSun, uSunR, uMoonC, uMoonR - .02) * sphereVis(vW, uSun, uSunR, uEarth, uEarthR);
      gl_FragColor = vec4(safe(c * (1.0 + uHot * .5)), 1.0); }`;
  // 月面烘焙：r＝高度、g＝反照率。多尺度隕石坑（坑壁、坑緣、少數帶輻射紋）、月海
  const MOON_BAKE_F = `
    float h31(vec3 p) { p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
    vec3 h33(vec3 p) { p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
    float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float f6(vec3 p) { float a = .5, v = 0.; for (int i = 0; i < 7; i++) { v += a * n3(p); p = p.yzx * 2.04 + 11.3; a *= .5; } return v; }
    // 回傳 高度差、反照率差
    vec2 craters(vec3 d, float scale, float keep, float seed) {
      vec3 q = d * scale, i = floor(q); vec2 o = vec2(0.);
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
        vec3 c = i + vec3(x,y,z) + seed; if (h31(c + 9.1) > keep) continue;
        vec3 h = h33(c), ctr = c - seed + h; float r = .24 + .5 * h.x * h.x, x2 = length(q - ctr) / r;
        if (x2 > 2.2) continue;
        float bowl = x2 < 1.0 ? (x2 * x2 - 1.0) * .9 : 0.;
        float rx = (x2 - 1.0) / .2, rim = exp(-rx * rx) * .3, blanket = x2 > 1.0 ? exp(-(x2 - 1.0) * 2.4) * .08 : 0.;
        o.x += (bowl + rim + blanket) * r;
        o.y += (x2 < 1.0 ? -.03 : .05 * exp(-(x2 - 1.0) * 2.0)) * (.4 + h.y);
      }
      return o;
    }
    void main() {
      vec3 d = normalize(vP);
      vec3 w = d + .2 * (vec3(f6(d * 2.0 + 3.0), f6(d * 2.0 + 13.0), f6(d * 2.0 + 23.0)) - .5);
      float mare = smoothstep(.5,.42,f6(w * 1.75 + vec3(2.7,.6,4.1)));
      float rough = f6(d * 15.0), fine = f6(d * 64.0);
      vec2 cr = craters(d, 4.0, .34, 1.3) * .95 + craters(d, 9.0, .55, 4.9) * .6 + craters(d, 21.0, .72, 8.1) * .34 * (1.0 - .55 * mare) + craters(d, 52.0, .78, 2.2) * .17 * (1.0 - .35 * mare) + craters(d, 125.0, .78, 6.7) * .08;
      float h = .5 + cr.x * .12 + (rough - .5) * .1 * (1.0 - .72 * mare) + (fine - .5) * .03 + mare * -.025;
      float alb = mix(.56 + .22 * (rough - .5), .24 + .1 * (rough - .5), mare) + cr.y * 1.2 + (fine - .5) * .09;
      // 年輕隕石坑的輻射紋
      for (int i = 0; i < 5; i++) { vec3 c = normalize(h33(vec3(float(i) * 3.1, 7.7, 2.9)) - .5); float a = acos(clamp(dot(d, c), -1., 1.));
        vec3 u = normalize(cross(c, vec3(.3,.9,.2))), v = cross(c, u); float ang = atan(dot(d, v), dot(d, u));
        alb += .3 * exp(-a * 5.5) * pow(n3(vec3(cos(ang) * 11.0, sin(ang) * 11.0, float(i))), 3.0) * smoothstep(.03,.1,a) * 2.0; }
      gl_FragColor = vec4(clamp(h, 0., 1.), clamp(alb, .03, 1.), 0., 1.);
    }
  `;
  // 天空盒：只烘一次，可以用重的著色器。亮度壓在光暈門檻（.92）之下，不然會糊成一片
  const SKY_GALAXY_N = [-.58, .5, -.05], SKY_PLANE = .78; // 全景只看前方約 ±24°：正前方另烘一張高解析度，其他方向用天空盒
  const SKY_F = `
    const mat3 ROT = mat3(.80,.60,.0, -.48,.64,.60, .36,-.48,.80);
    float h31(vec3 p) { p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
    vec3 h33(vec3 p) { p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
    float gn(vec3 x) { // 梯度雜訊：沒有方塊感
      vec3 i = floor(x), f = fract(x), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
      #define G(o) dot(h33(i + o) * 2.0 - 1.0, f - o)
      return .5 + .7 * mix(mix(mix(G(vec3(0,0,0)), G(vec3(1,0,0)), u.x), mix(G(vec3(0,1,0)), G(vec3(1,1,0)), u.x), u.y),
                           mix(mix(G(vec3(0,0,1)), G(vec3(1,0,1)), u.x), mix(G(vec3(0,1,1)), G(vec3(1,1,1)), u.x), u.y), u.z);
    }
    float fbm8(vec3 p) { float a = .5, v = 0.; for (int i = 0; i < 8; i++) { v += a * gn(p); p = ROT * p * 2.02 + 7.3; a *= .5; } return v; }
    float rid8(vec3 p) { float a = .5, v = 0.; for (int i = 0; i < 7; i++) { v += a * (1.0 - abs(2.0 * gn(p) - 1.0)); p = ROT * p * 2.07 + 3.1; a *= .5; } return v; }
    // 細星：每格一顆，密度由 k 決定
    float starLayer(vec3 d, float scale, float k) {
      vec3 q = d * scale, i = floor(q); float s = 0.;
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
        vec3 c = i + vec3(x,y,z), h = h33(c); if (h31(c + 5.5) > k) continue;
        float r = length(q - c - h);
        s += exp(-r * r * 90.0) * (.3 + h.x * h.x * 1.4);
      }
      return s;
    }
    // 遠方螺旋星系：dir 中心方向、size 張角、tilt 傾斜、ang 轉角
    vec3 spiral(vec3 d, vec3 dir, float size, float tilt, float ang, vec3 tint) {
      dir = normalize(dir); float cd = dot(d, dir); if (cd < .9) return vec3(0.);
      vec3 u = normalize(cross(dir, vec3(.13,.97,.21))), v = cross(dir, u);
      vec2 p = vec2(dot(d,u), dot(d,v)) / size; float c = cos(ang), s = sin(ang); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y); p.y /= tilt;
      float r = length(p), a = atan(p.y, p.x);
      float arm = pow(.5 + .5 * cos(2.0 * a - 5.2 * log(r + .035) + 2.4 * fbm8(vec3(p * 5.0, 1.0)) - 1.2), 2.2);
      float clump = smoothstep(.34,.72,fbm8(vec3(p * 13.0, 4.0)));
      float disk = exp(-r * 4.2) * (.1 + arm * (.55 + 1.1 * clump));
      float core = exp(-r * r * 170.0) * 2.0 + exp(-r * 13.0) * .5;
      float hii = smoothstep(.68,.78,gn(vec3(p * 42.0, 2.0))) * arm * exp(-r * 3.4);
      return vec3(1.0,.82,.6) * core + tint * disk + vec3(1.0,.34,.5) * hii * .7;
    }
    // gnomonic 座標（正前方 -z）→ 方向
    vec3 fw(float x, float y) { return normalize(vec3(x, y, -1.0)); }
    void main() {
      vec3 d = normalize(vP), N = normalize(vec3(${SKY_GALAXY_N.join(',')}));
      vec3 w = vec3(fbm8(d * 3.1 + 1.7), fbm8(d * 3.1 + 8.1), fbm8(d * 3.1 + 15.3)) - .5;
      vec3 dw = normalize(d + w * .11);
      float lat = dot(dw, N), rawLat = dot(d, N);
      // 銀河面與黃道面夾 60°（真實值）；銀核在畫面下緣，銀河斜穿太陽與地球之間
      vec3 GC = fw(-.15,-.27); GC = normalize(GC - N * dot(GC, N));
      float toC = dot(normalize(d - N * rawLat), GC), bulge = pow(.5 + .5 * toC, 46.0);
      float width = .052 + .05 * bulge;
      float bl = lat / width, band = exp(-bl * bl);
      float wl = rawLat / (width * 3.6), wideGlow = exp(-wl * wl);
      float cloud = fbm8(dw * 16.0 + 4.0), cloudFine = fbm8(dw * 150.0);
      float haze = band * (.5 + .9 * smoothstep(.34,.7,cloud)) * (.7 + .6 * cloudFine) * (.55 + .85 * bulge);
      // 暗塵帶：沿銀河面的細長暗紋，把銀河撕開
      vec3 sq = dw + N * lat * 1.6;
      float lane = smoothstep(.56,.8,rid8(sq * 12.0 + 3.0)) * exp(-bl * bl * 3.3);
      float lane2 = smoothstep(.52,.7,fbm8(sq * 40.0 + 9.0)) * band;
      float absorb = (1.0 - .94 * lane) * (1.0 - .66 * lane2);
      vec3 mw = mix(vec3(.5,.62,.9), vec3(.98,.84,.7), clamp(bulge * 1.3 + .3 * (cloud - .5), 0.0, 1.0));
      vec3 c = vec3(.0026,.0036,.0078) + mw * wideGlow * .0085;
      c += mw * haze * .062 * absorb;
      // 發射星雲：絲狀、有空洞，顏色照真實氣體（氫的玫瑰紅、氧的青、反射星雲的藍）
      #define PATCH(dir, r0) pow(smoothstep(r0, 0.0, length(d - dir) + r0 * 1.5 * (fbm8(d * 11.0 + dir * 9.0) - .5)), 1.6)
      vec3 fq = dw * 34.0 + w * 3.0; float fil = rid8(fq), fog = fbm8(fq * .5);
      float wisp = pow(max(fil, 0.), 3.4) * 1.9 + fog * fog * .55, voids = smoothstep(.64,.42,fbm8(fq * .8 + 21.0));
      c += vec3(.86,.16,.26) * PATCH(fw(.31,.20), .2) * wisp * voids * .15;
      c += vec3(.10,.46,.54) * PATCH(fw(.34,.23), .09) * wisp * .1;
      c += vec3(.72,.18,.36) * PATCH(fw(-.12,-.24), .15) * wisp * voids * .13;
      c += vec3(.16,.32,.68) * PATCH(fw(-.02,.13), .14) * wisp * .08;
      c *= mix(1.0, absorb, .55);
      // 遠方星系：都在銀河面之外（銀河面方向被自己的塵埃擋住，看不到河外星系）
      c += spiral(d, fw(.36,.045), .027, .52, .7, vec3(.50,.66,1.0)) * .3;
      c += spiral(d, fw(-.31,-.1), .014, .32, 2.1, vec3(.62,.72,1.0)) * .3;
      c += spiral(d, fw(.075,.245), .011, .78, 4.0, vec3(.86,.74,.84)) * .26;
      c += spiral(d, fw(.42,-.16), .008, .26, 5.4, vec3(.7,.8,1.0)) * .24;
      // 銀河裡數不清的細星，疏密跟著星雲團
      float dens = .014 + .5 * band * (.3 + cloud) + .11 * wideGlow;
      float st = starLayer(d, 330.0, dens) + .8 * starLayer(d.yzx, 640.0, min(dens * 1.2, 1.0)) * absorb;
      vec3 stc = mix(vec3(.70,.82,1.0), vec3(1.0,.82,.62), h31(floor(d * 300.0)));
      c += stc * st * .2 * mix(.4, 1.0, absorb);
      // 存 8 位元、開根號編碼：暗部才夠精度
      gl_FragColor = vec4(sqrt(min(max(c, vec3(0.)), vec3(.8))), 1.0);
    }
  `;
  function buildScene(THREE, low) {
    const scene = new THREE.Scene();
    // 黃道面：鏡頭在面上方約 35° 往下看。鏡頭跟地球一起繞太陽（共轉座標），所以太陽與地球留在構圖裡，其他天體照真實關係移動
    const ELEV = 35 * RAD, AU = 285; // AU＝壓縮後日地距離
    const N = new THREE.Vector3(0, Math.cos(ELEV), Math.sin(ELEV));
    const FAR = new THREE.Vector3(0, Math.sin(ELEV), -Math.cos(ELEV));
    const EARTH0 = new THREE.Vector3(30, -20, -168), PHI = 50 * RAD;
    const SUN = EARTH0.clone().add(new THREE.Vector3(-1, 0, 0).multiplyScalar(Math.cos(PHI) * AU)).addScaledVector(FAR, Math.sin(PHI) * AU), SUN_R = 30;
    const AX = EARTH0.clone().sub(SUN).normalize(), AY = new THREE.Vector3().crossVectors(N, AX).normalize();
    const EARTH = EARTH0.clone(), EARTH_R = 24;
    const MOON = EARTH0.clone(), MOON_R = 6.5, MOON_ORBIT = 50; // 月球軌道也壓縮過：真實距離約地球半徑 60 倍
    const RING_R = 172, RING_AU = 0.6; // 環是虛構的：照 0.6 AU 的軌道速度轉
    const ringBase = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), N.clone().addScaledVector(AY, 0.03).normalize());
    const ringAxis = new THREE.Vector3(0, 1, 0), ringSpin = new THREE.Quaternion();
    const ringNormal = N.clone();
    // 太陽座標（AU）→ 場景
    function toScene(h, earthLon, out) {
      const r = Math.hypot(h.x, h.y, h.z), a = Math.atan2(h.y, h.x) - earthLon, k = (scaleAU(r) * AU) / r;
      return out.copy(SUN).addScaledVector(AX, Math.cos(a) * Math.hypot(h.x, h.y) * k).addScaledVector(AY, Math.sin(a) * Math.hypot(h.x, h.y) * k).addScaledVector(N, h.z * k);
    }
    const time = { value: 0 }, days = { value: 0 }, earthLonU = { value: 0 }, hot = { earth: { value: 0 }, ring: { value: 0 }, moon: { value: 0 } };

    // 深空：銀河、暗塵帶、發射星雲與遠方星系。開場算一次存成天空盒，之後每幀只取圖
    const skyCube = { value: null }, skyPlane = { value: null };
    const SKY_V = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(5200, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { tSky: skyCube, tPlane: skyPlane },
      vertexShader: SKY_V,
      fragmentShader: `${NOISE} varying vec3 vP; uniform samplerCube tSky; uniform sampler2D tPlane;
        void main(){ vec3 d = normalize(vP), c = textureCube(tSky, d).rgb;
          if (d.z < -.1) { vec2 q = d.xy / -d.z / ${SKY_PLANE.toFixed(3)}; float e = max(abs(q.x), abs(q.y)); if (e < 1.0) c = mix(texture2D(tPlane, q * .5 + .5).rgb, c, smoothstep(.86,1.0,e)); }
          gl_FragColor = vec4(safe(c * c), 1.0); }`,
    })));
    function bakeSky(renderer) {
      if (skyCube.value) return;
      const moonBake = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthWrite: false, depthTest: false, vertexShader: SKY_V, fragmentShader: `varying vec3 vP; ${MOON_BAKE_F}` });
      const moonBox = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 100), moonBake), moonScene = new THREE.Scene(); moonScene.add(moonBox);
      const rtMoon = new THREE.WebGLCubeRenderTarget(low ? 512 : 1024, { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
      new THREE.CubeCamera(1, 200, rtMoon).update(renderer, moonScene);
      moonBake.dispose(); moonBox.geometry.dispose(); moonCube.value = rtMoon.texture;
      const opt = { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
      const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthWrite: false, depthTest: false, vertexShader: SKY_V, fragmentShader: `varying vec3 vP; ${SKY_F}` });
      const box = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 100), mat), bake = new THREE.Scene(); bake.add(box);
      const rtCube = new THREE.WebGLCubeRenderTarget(low ? 512 : 1024, opt);
      new THREE.CubeCamera(1, 200, rtCube).update(renderer, bake);
      // 正前方：平面上每點的方向直接餵給著色器
      const planeG = new THREE.BufferGeometry();
      planeG.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-SKY_PLANE, -SKY_PLANE, -1, SKY_PLANE, -SKY_PLANE, -1, SKY_PLANE, SKY_PLANE, -1, -SKY_PLANE, SKY_PLANE, -1]), 3));
      planeG.setIndex([0, 1, 2, 0, 2, 3]);
      const planeM = new THREE.Mesh(planeG, mat); planeM.frustumCulled = false;
      const flat = new THREE.Scene(); flat.add(planeM);
      const cam = new THREE.OrthographicCamera(-SKY_PLANE, SKY_PLANE, SKY_PLANE, -SKY_PLANE, 0, 2);
      const rtPlane = new THREE.WebGLRenderTarget(low ? 2048 : 4096, low ? 2048 : 4096, opt), prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rtPlane); renderer.render(flat, cam); renderer.setRenderTarget(prev);
      mat.dispose(); box.geometry.dispose(); planeG.dispose();
      skyCube.value = rtCube.texture; skyPlane.value = rtPlane.texture;
    }

    // 星星
    const starN = low ? 3500 : 9000, sPos = new Float32Array(starN * 3), sSize = new Float32Array(starN), sCol = new Float32Array(starN * 3), sDir = new THREE.Vector3(), GALAXY_N = new THREE.Vector3(...SKY_GALAXY_N).normalize();
    for (let i = 0; i < starN; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      sDir.set(r * Math.cos(a), u, r * Math.sin(a));
      // 四成的星往銀河面靠
      if (i % 5 < 2) sDir.addScaledVector(GALAXY_N, -sDir.dot(GALAXY_N) * (.72 + Math.random() * .28)).normalize();
      sPos[i * 3] = sDir.x * 4800; sPos[i * 3 + 1] = sDir.y * 4800; sPos[i * 3 + 2] = sDir.z * 4800;
      sSize[i] = 1.0 + Math.random() ** 9 * 5.0;
      // 恆星溫度：多數偏白，少數橘紅或藍白
      const w = Math.random();
      if (w < .22) { sCol[i * 3] = 1.0; sCol[i * 3 + 1] = .74; sCol[i * 3 + 2] = .52; } else if (w < .42) { sCol[i * 3] = .72; sCol[i * 3 + 1] = .82; sCol[i * 3 + 2] = 1.0; } else { sCol[i * 3] = 1.0; sCol[i * 3 + 1] = .96; sCol[i * 3 + 2] = .9; }
    }
    const starG = new THREE.BufferGeometry();
    starG.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    starG.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
    starG.setAttribute('aCol', new THREE.BufferAttribute(sCol, 3));
    scene.add(new THREE.Points(starG, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uT: time },
      vertexShader: `attribute float aSize; attribute vec3 aCol; varying vec3 vC; uniform float uT;
        void main(){ vC = aCol * (0.55 + 0.45 * sin(uT * (0.4 + aSize) + position.x)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_PointSize = aSize * 1.4; }`,
      fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); float g = smoothstep(.5,.0,d); gl_FragColor = vec4(vC * g * g, 1.0); }',
    })));

    // 太陽
    const sun = new THREE.Mesh(new THREE.SphereGeometry(SUN_R, 64, 48), new THREE.ShaderMaterial({
      uniforms: { uT: time },
      vertexShader: SPHERE_V,
      fragmentShader: `varying vec3 vObj; varying vec3 vN; varying vec3 vW; uniform float uT; ${NOISE}
        void main(){ vec3 p = normalize(vObj);
          // 太陽表面：米粒組織、大尺度對流、磁場亮紋與黑子。亮度壓在色調映射與光暈洗不白的範圍
          vec3 q = p + .16 * vec3(fbm(p * 2.6 + uT * .02), fbm(p * 2.6 + 5.0), fbm(p * 2.6 - uT * .02));
          float gran = fbm(q * 19.0 + uT * .05), cell = fbm(q * 5.0 - uT * .02), fil = pow(ridged(q * 3.6 + uT * .025), 4.0);
          float spot = smoothstep(.72,.84,fbm(q * 2.8 + 9.0));
          float mu = max(dot(normalize(vN), normalize(cameraPosition - vW)), 0.0);
          float limb = .42 + .58 * pow(mu, .5);
          float h = gran * .4 + cell * .6;
          vec3 c = mix(vec3(1.05,.42,.07), vec3(1.55,.98,.42), smoothstep(.34,.66,h));
          c = mix(c, vec3(2.0,1.6,1.0), smoothstep(.56,.78,h) * .7);
          c += vec3(1.4,.8,.3) * fil * .7;
          c *= 1.0 - .5 * spot;
          c += vec3(1.5,.7,.2) * pow(1.0 - mu, 5.0) * .9; // 邊緣的色球層
          gl_FragColor = vec4(safe(c * limb), 1.0); }`,
    }));
    sun.position.copy(SUN); scene.add(sun);
    // 日冕：朝向鏡頭的放射光
    const billboard = (size, frag, uniforms) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms,
        vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: frag,
      }));
      m.position.copy(SUN); scene.add(m); return m;
    };
    const corona = billboard(SUN_R * 9, `varying vec2 vU; uniform float uT; ${NOISE}
      void main(){ float r = length(vU), a = atan(vU.y, vU.x);
        float rays = fbm(vec3(cos(a) * 3.2, sin(a) * 3.2, uT * .05)), fine = fbm(vec3(cos(a) * 14.0, sin(a) * 14.0, uT * .08));
        float glow = pow(max(1.0 - r, 0.0), 4.2) * (.5 + 3.4 * rays * rays + 1.4 * fine * fine) + .014 * pow(max(1.0 - r, 0.0), 1.6);
        gl_FragColor = vec4(safe(vec3(1.0,.42,.12) * glow * .6), 1.0); }`, { uT: time });
    const streak = billboard(SUN_R * 22, `varying vec2 vU;
      void main(){ float h = exp(-abs(vU.y) * 150.0) * pow(max(1.0 - abs(vU.x), 0.0), 2.4);
        gl_FragColor = vec4(vec3(1.0,.72,.45) * h * .32, 1.0); }`, {});

    // 環：一節一節蓋起來，還沒合攏。模組由 Blender 程序建模（tools/build-cosmos-models.py），頂點帶烘好的環境遮蔽
    const GAP_FROM = 5.3, GAP_TO = 6.2, ringD = BA.cosmosModels && BA.cosmosModels.ring;
    const MODS = Math.round((2 * Math.PI * RING_R) / (ringD ? ringD.length : 3)), modLen = (2 * Math.PI * RING_R) / MODS;
    const ringMat = new THREE.ShaderMaterial({
      uniforms: { uT: time, uSun: { value: SUN }, uHot: hot.ring },
      vertexShader: `attribute float aAO, aMat; attribute vec2 aSeed; varying vec3 vN; varying vec3 vW; varying vec3 vL; varying vec2 vS; varying float vAO; varying float vMat;
        void main(){ vL = position; vS = aSeed; vAO = aAO; vMat = aMat; vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vW; varying vec3 vL; varying vec2 vS; varying float vAO; varying float vMat; uniform float uT, uHot; uniform vec3 uSun; ${NOISE}
        void main(){ vec3 L = normalize(uSun - vW), n = normalize(vN), V = normalize(cameraPosition - vW), H = normalize(L + V);
          float m = floor(vMat + .5), ao = vAO * vAO, ndl = max(dot(n, L), 0.0);
          vec3 alb = m < .5 ? vec3(.19,.195,.21) : m > 4.5 ? vec3(.03,.03,.035) : m > 2.5 && m < 3.5 ? vec3(.012,.026,.062) : vec3(.14,.15,.17);
          // 外殼一塊一塊的板：新舊深淺不同
          if (m < .5) { vec3 pg = floor(vL * vec3(3.4,8.0,7.3) + .001); alb *= .84 + .3 * hash(pg + vS.x * 40.0); alb *= .8 + .2 * step(.05, fract(vL.z * 7.3)) * step(.05, fract(vL.y * 8.0)); }
          // 真空：只有太陽直射與一點點星光，背光面很黑，靠窗與輪廓讀出形狀
          vec3 c = alb * (vec3(2.7,2.45,2.2) * ndl * (.45 + .55 * ao) + vec3(.012,.016,.024) * ao);
          // 受光面反彈到旁邊的二次光：朝太陽那側才有，暗部不再是全黑的剪影
          c += alb * vec3(.5,.45,.4) * (.3 + .2 * dot(n, L)) * ao;
          if (m > 2.5 && m < 3.5) { // 電池板：一格一格，每格角度略不同，反光才會碎
            vec2 cg = vec2(vL.z * 9.0, vL.y * 7.0), id = floor(cg); float gr = step(.07, fract(cg.x)) * step(.07, fract(cg.y)), jit = hash(vec3(id, vS.x * 13.0));
            c = c * (.72 + .56 * jit) * (.3 + .7 * gr) + vec3(.34,.42,.54) * (1.0 - gr) * ndl * .22;
            c += vec3(1.0,.93,.8) * pow(max(dot(normalize(n + vec3(jit - .5) * .16), H), 0.0), 60.0) * .3 * ao * gr; }
          if (m > .5 && m < 1.5) {
            vec3 g = floor(vL * vec3(1.0,12.0,16.0)); float on = step(.3, hash(g + vS.x * 91.0));
            float bars = step(.18, fract(vL.y * 12.0)) * step(.14, fract(vL.z * 16.0));
            c = vec3(.012,.016,.02) + vec3(.16,.72,.9) * on * bars * (.34 + .52 * hash(g + 3.0) + uHot * .9);
          }
          if (m > 3.5 && m < 4.5) { float tick = pow(.5 + .5 * sin(uT * (.35 + vS.x * .8) + vS.x * 90.0), 18.0); c += vS.y > .5 ? vec3(2.6,1.05,.25) * tick : vec3(.9,.25,.15) * (.3 + .7 * tick); }
          gl_FragColor = vec4(safe(c), 1.0); }`,
    });
    const dummy = new THREE.Object3D(), ringMeshes = [];
    if (ringD) {
      // 每種模組一個 InstancedMesh；缺口處只有桁架骨架，骨架靠近缺口邊緣隨機缺幾節
      const rows = { hab: [], city: [], dock: [], frame: [] };
      for (let i = 0; i < MODS; i++) {
        const a = ((i + .5) / MODS) * Math.PI * 2, inGap = a > GAP_FROM && a < GAP_TO;
        if (inGap) { const edge = Math.min(a - GAP_FROM, GAP_TO - a); if (Math.random() > Math.exp(-edge * 7) * 1.1) continue; }
        const r = Math.random();
        rows[inGap ? 'frame' : r < .5 ? 'hab' : r < .9 ? 'city' : 'dock'].push([a, inGap ? 1 : 0]);
      }
      Object.entries(rows).forEach(([k, list]) => {
        if (!list.length) return;
        const g = structGeo(THREE, ringD[k]), seedA = new Float32Array(list.length * 2);
        const mesh = new THREE.InstancedMesh(g, ringMat, list.length);
        list.forEach(([a, gap], i) => {
          dummy.position.set(Math.cos(a) * RING_R, 0, Math.sin(a) * RING_R); dummy.rotation.set(0, -a, 0); dummy.scale.set(1, 1, modLen / ringD.length); dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix); seedA[i * 2] = Math.random(); seedA[i * 2 + 1] = gap;
        });
        g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seedA, 2));
        mesh.frustumCulled = false; ringMeshes.push(mesh);
      });
    }
    const ringG = new THREE.Group(); ringMeshes.forEach((m) => ringG.add(m)); ringG.position.copy(SUN); scene.add(ringG);
    // 環的瞄準點：畫面右側那段（環自己在轉，瞄準點固定在空間裡）。從環內飛近，太陽在鏡頭背後，看到受光的集光面
    const ringUp = new THREE.Vector3(0, 1, 0).applyQuaternion(ringBase), ringOut = new THREE.Vector3(1, 0, 0).addScaledVector(AX, .3);
    ringOut.addScaledVector(ringUp, -ringOut.dot(ringUp)).normalize();
    const ringTan = new THREE.Vector3().crossVectors(ringUp, ringOut), ringP = SUN.clone().addScaledVector(ringOut, RING_R);

    // 地球：背光，暗面有城市燈，大氣偏橘，環的陰影掃過
    const earthUni = { uT: time, uSun: { value: SUN }, uCenter: { value: EARTH }, uRingN: { value: ringNormal }, uHot: hot.earth };
    const earth = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R, 96, 64), new THREE.ShaderMaterial({
      uniforms: earthUni, vertexShader: SPHERE_V,
      fragmentShader: `varying vec3 vObj; varying vec3 vN; varying vec3 vW; uniform float uT; uniform vec3 uSun, uCenter, uRingN; ${NOISE}
        void main(){ vec3 p = normalize(vObj), n = normalize(vN), L = normalize(uSun - vW), V = normalize(cameraPosition - vW);
          float h = fbm(p * 2.4 + 3.1) + .28 * ridged(p * 7.0) - .16;
          float land = smoothstep(.47,.5,h), ice = smoothstep(.72,.9,abs(p.y) + .1 * fbm(p * 8.0));
          vec3 sea = mix(vec3(.006,.026,.05), vec3(.012,.05,.085), fbm(p * 12.0));
          vec3 ground = mix(vec3(.11,.085,.05), vec3(.21,.15,.09), fbm(p * 14.0)) * (.65 + .55 * ridged(p * 18.0));
          vec3 c = mix(sea, ground, land); c = mix(c, vec3(.5,.52,.56), ice);
          float cl = smoothstep(.5,.72,fbm(p * 3.6 + vec3(uT * .006,0.,0.)) + .22 * fbm(p * 14.0));
          float ndl = dot(n, L), day = smoothstep(-.1,.32,ndl);
          // 環的陰影：一條暗帶斜掃過日照面
          float band = dot(normalize(vW - uCenter), uRingN), shadow = .18 + .82 * smoothstep(.015,.1,abs(band - .2));
          vec3 sunCol = mix(vec3(2.6,.95,.34), vec3(3.2,2.3,1.5), smoothstep(.0,.45,ndl));
          vec3 lit = c * sunCol * day * shadow;
          lit += vec3(.9,.72,.6) * cl * day * shadow * 1.05;
          float spec = pow(max(dot(reflect(-L, n), V), 0.0), 60.0) * (1.0 - land) * (1.0 - cl);
          lit += vec3(5.0,2.6,1.1) * spec * day;
          // 城市燈
          float night = 1.0 - smoothstep(-.14,.08,ndl);
          float city = land * (1.0 - ice) * smoothstep(.56,.68,fbm(p * 7.0 + 2.0)) * pow(vnoise(p * 210.0) * .55 + vnoise(p * 520.0) * .45, 5.0) * 4.5;
          lit += vec3(1.0,.55,.22) * city * night * (1.0 - cl * .8);
          lit += c * vec3(.03,.045,.075) * night + vec3(.007,.009,.014) * cl * night;
          float rim = pow(clamp(1.0 - dot(n, V), 0.0, 1.0), 3.4);
          lit += mix(vec3(1.25,.36,.09), vec3(.42,.55,.85), smoothstep(.0,.5,ndl)) * rim * smoothstep(-.34,.1,ndl) * .8;
          gl_FragColor = vec4(safe(lit), 1.0); }`,
    }));
    earth.position.copy(EARTH); earth.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), N.clone().addScaledVector(AX, 0.42).normalize()); scene.add(earth);
    const atm = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R * 1.09, 64, 48), new THREE.ShaderMaterial({
      transparent: true, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: earthUni, vertexShader: SPHERE_V,
      fragmentShader: `varying vec3 vN; varying vec3 vW; uniform vec3 uSun; uniform float uHot; ${NOISE}
        void main(){ vec3 n = normalize(vN), V = normalize(cameraPosition - vW), L = normalize(uSun - vW);
          float f = pow(max(dot(-n, V), 0.0), 3.1), s = smoothstep(-.45,.35,dot(-n, L));
          gl_FragColor = vec4(safe(mix(vec3(1.1,.3,.07), vec3(.95,.5,.25), s) * f * s * (1.35 + uHot * 1.3)), 1.0); }`,
    }));
    atm.position.copy(EARTH); scene.add(atm);

    // 月球：地形（隕石坑、月海、輻射紋）開場烘進天空盒，這裡只取圖算光影。穹頂基地在北極附近：
    // 月球沿軌道走一圈，鏡頭（在黃道面上方 35°）都看得到北極，真實的月球基地選址也是這裡
    const moonCube = { value: null };
    const BASE_N = new THREE.Vector3(0, Math.cos(14 * RAD), Math.sin(14 * RAD)); // 月球座標：+Y 北極、+Z 永遠朝地球
    // 影子用真實張角算，不用壓縮後的大小：地球從月球看約 1.9°、太陽 0.53°。
    // 照場景比例的話，地球（半徑 24、月距 50）每次滿月都會把月球整個遮掉，真實的月食一年才兩次左右
    const eclipse = { earthR: { value: MOON_ORBIT * 6371 / 384400 }, sunR: { value: AU * .00465 } };
    const earthLit = { value: 1 }, baseSph = [], moonC = { value: MOON };
    for (let i = 0; i < 6; i++) baseSph.push(new THREE.Vector4(0, -1e4, 0, .001));
    const moonUni = { uSun: { value: SUN }, uEarth: { value: EARTH }, uHot: hot.moon, uBaseN: { value: BASE_N }, tMoon: moonCube, uT: time, uEarthR: eclipse.earthR, uSunR: eclipse.sunR, uEarthLit: earthLit, uBaseSph: { value: baseSph } };
    const moon = new THREE.Mesh(new THREE.SphereGeometry(MOON_R, 96, 64), new THREE.ShaderMaterial({
      uniforms: moonUni, vertexShader: `varying mat3 vR; ${SPHERE_V.replace('void main() {', 'void main() { vR = mat3(modelMatrix);')}`,
      fragmentShader: `varying mat3 vR; varying vec3 vObj; varying vec3 vN; varying vec3 vW; uniform vec3 uSun, uEarth, uBaseN; uniform vec4 uBaseSph[6]; uniform float uHot, uEarthR, uSunR, uEarthLit; uniform samplerCube tMoon; ${NOISE} ${SHADOW_F}
        void main(){ vec3 p = normalize(vObj), n0 = normalize(vN), L = normalize(uSun - vW), E = normalize(uEarth - vW), V = normalize(cameraPosition - vW);
          vec2 t0 = textureCube(tMoon, p).rg;
          // 高度差算法線：太陽斜照時隕石坑才立得起來
          vec3 tx = normalize(cross(p, vec3(.13,.97,.19))), ty = cross(p, tx); float e = .0032;
          float hx = textureCube(tMoon, normalize(p + tx * e)).r, hy = textureCube(tMoon, normalize(p + ty * e)).r;
          vec3 local = normalize(p - (tx * (hx - t0.r) + ty * (hy - t0.r)) / e * .085);
          vec3 n = normalize(vR * local);
          vec3 c = vec3(.92,.9,.87) * t0.g;
          float ndl = dot(n, L), geo = smoothstep(-.03,.08,dot(n0, L));
          // 地球遮住太陽（月食）：鏡頭壓縮過距離，比例照場景算
          float sunVis = sphereVis(vW, uSun, uSunR, uEarth, uEarthR);
          vec3 lit = c * vec3(1.62,1.52,1.42) * max(ndl, 0.0) * geo * sunVis;
          // 月食時穿過地球大氣的紅光
          lit += c * vec3(.5,.13,.04) * max(ndl, 0.0) * geo * (1.0 - sunVis) * .16;
          // 地球反照：照的是地球亮面朝月球的比例，背對地球的半球完全沒有
          lit += c * vec3(.05,.075,.12) * uEarthLit * max(dot(n, E), 0.0);
          // 基地周圍的光，打在地面上
          float bd = acos(clamp(dot(p, uBaseN), -1.0, 1.0));
          lit += c * vec3(.32,.56,.95) * exp(-bd * bd * 95.0) * .5;
          if (bd < .75) for (int i = 0; i < 6; i++) { // 穹頂落在地上的影子：真空裡影子全黑，玻璃殼透光，所以只遮一部分
            float v = sphereVis(vW, uSun, uSunR, uBaseSph[i].xyz, uBaseSph[i].w); lit *= mix(.42, 1.0, v); }
          gl_FragColor = vec4(safe(lit * (1.0 + uHot * .6)), 1.0); }`,
    }));
    moon.position.copy(MOON); moon.up.copy(N); scene.add(moon);
    // 基地模型（BA.cosmosModels）：頂點帶烘好的環境遮蔽。沒載到就只有月球本身
    const baseNow = { value: new THREE.Vector3() }, solarYaw = { value: 0 }, domeLocal = []; let baseGroup = null;
    const models = BA.cosmosModels;
    if (models && models.base) {
      const g = new THREE.Group(), domeUni = { uSun: { value: SUN }, uEarth: { value: EARTH }, uDome: baseNow, uT: time, uHot: hot.moon, uMoonC: moonC, uMoonR: { value: MOON_R }, uEarthR: eclipse.earthR, uSunR: eclipse.sunR, uEarthLit: earthLit, uBaseSph: { value: baseSph } };
      g.add(new THREE.Mesh(structGeo(THREE, models.base.opaque), new THREE.ShaderMaterial({ uniforms: domeUni, vertexShader: STRUCT_V, fragmentShader: `${NOISE} ${SHADOW_F} ${BASE_F}` })));
      g.add(new THREE.Mesh(structGeo(THREE, models.base.glass), new THREE.ShaderMaterial({ uniforms: domeUni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: STRUCT_V, fragmentShader: GLASS_F })));
      g.position.copy(BASE_N).multiplyScalar(MOON_R); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), BASE_N);
      // 直立太陽能板：所有板朝向相同（太陽視為平行光），立柱不動，板面繞立柱轉
      const sol = models.base.solar, nSol = sol.length / 3, panel = new THREE.BoxGeometry(models.base.solarSize[0], models.base.solarSize[1], .006);
      panel.translate(0, models.base.solarSize[1] / 2 + .05, 0);
      const pivot = new Float32Array(sol); panel.setAttribute('aPivot', new THREE.InstancedBufferAttribute(pivot, 3));
      const solMesh = new THREE.InstancedMesh(panel, new THREE.ShaderMaterial({ uniforms: Object.assign({ uYaw: solarYaw }, domeUni), vertexShader: SOLAR_V, fragmentShader: `${NOISE} ${SHADOW_F} ${SOLAR_F}` }), nSol);
      solMesh.frustumCulled = false; g.add(solMesh);
      models.base.domes.forEach((d, i) => { domeLocal.push(new THREE.Vector4(d[0], d[1], d[2], d[3])); baseSph[i].w = d[3]; });
      baseGroup = g;
      moon.add(g);
    }

    // 其他行星：真實軌道、暗而遠。立體感來自真實的明暗交界、邊緣變暗與大氣邊光。不可選
    const faint = (id, r, a, b, bands, rim) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), new THREE.ShaderMaterial({
        uniforms: { uSun: { value: SUN }, uA: { value: new THREE.Color(...a) }, uB: { value: new THREE.Color(...b) }, uBands: { value: bands }, uRim: { value: new THREE.Color(...rim) } },
        vertexShader: SPHERE_V,
        fragmentShader: `varying vec3 vObj; varying vec3 vN; varying vec3 vW; uniform float uBands; uniform vec3 uSun, uA, uB, uRim; ${NOISE}
          void main(){ vec3 p = normalize(vObj), n = normalize(vN), L = normalize(uSun - vW), V = normalize(cameraPosition - vW);
            float t = uBands > 0.0 ? .5 + .5 * sin(p.y * uBands + 2.6 * fbm(p * 4.0)) : fbm(p * 6.0) * .7 + ridged(p * 13.0) * .3;
            float ndl = dot(n, L), facing = max(dot(n, V), 0.0);
            float limb = .28 + .72 * pow(facing, .55);
            vec3 c = mix(uA, uB, t) * smoothstep(-.06,.62,ndl) * limb;
            c += uRim * pow(clamp(1.0 - facing, 0.0, 1.0), 3.5) * smoothstep(-.1,.4,ndl) * .55;
            gl_FragColor = vec4(safe(c * .62), 1.0); }`,
      }));
      m.userData.orbit = id; scene.add(m); return m;
    };
    const planets = [
      faint('mercury', 3.2, [.3,.27,.24], [.52,.48,.43], 0, [0,0,0]),
      faint('venus', 5.4, [.78,.65,.45], [.92,.82,.62], 7, [.8,.6,.3]),
      faint('mars', 4.2, [.42,.16,.07], [.7,.34,.17], 0, [.5,.25,.15]),
      faint('jupiter', 30, [.34,.23,.14], [.72,.58,.42], 19, [.4,.32,.22]),
      faint('saturn', 25, [.44,.37,.25], [.72,.64,.46], 14, [.4,.34,.22]),
      faint('uranus', 17, [.32,.5,.54], [.46,.66,.68], 3, [.3,.5,.55]),
      faint('neptune', 17, [.12,.22,.5], [.2,.36,.68], 5, [.2,.32,.7]),
    ];
    const saturn = planets[4];
    const sRing = new THREE.Mesh(new THREE.RingGeometry(34, 58, 128, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uSun: { value: SUN } },
      vertexShader: 'varying vec2 vP; varying vec3 vW; void main(){ vP = position.xy; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 vP; varying vec3 vW;
        void main(){ float r = length(vP), g = .55 + .45 * sin(r * 2.7) * sin(r * .85);
          g *= smoothstep(45.0,46.0,r) * .85 + .15 + smoothstep(46.0,45.0,r) * .85;
          gl_FragColor = vec4(vec3(.62,.54,.4) * g * .55, .6 * g); }`,
    }));
    sRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), N.clone().addScaledVector(AY, 0.45).normalize()); scene.add(sRing);

    // 碎星帶：環外的一圈碎石，隨角度與時間時隱時現
    const beltN = low ? 2500 : 7000, bA = new Float32Array(beltN), bTh = new Float32Array(beltN), bZ = new Float32Array(beltN);
    for (let i = 0; i < beltN; i++) {
      let au;
      do { au = 2.1 + Math.random() * 1.2; } while ([2.5, 2.82, 2.95].some((g) => Math.abs(au - g) < 0.022)); // 柯克伍德空隙
      bA[i] = au; bTh[i] = Math.random() * Math.PI * 2; bZ[i] = (Math.random() - .5) * .16 * au;
    }
    const beltG = new THREE.BufferGeometry();
    beltG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(beltN * 3), 3));
    beltG.setAttribute('aAU', new THREE.BufferAttribute(bA, 1));
    beltG.setAttribute('aTh', new THREE.BufferAttribute(bTh, 1));
    beltG.setAttribute('aZ', new THREE.BufferAttribute(bZ, 1));
    const belt = new THREE.Points(beltG, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uDays: days, uLon: earthLonU, uSun: { value: SUN }, uX: { value: AX }, uY: { value: AY }, uN: { value: N }, uAU: { value: AU }, uPow: { value: SCALE_POW } },
      vertexShader: `attribute float aAU, aTh, aZ; varying float vV; uniform float uDays, uLon, uAU, uPow; uniform vec3 uSun, uX, uY, uN;
        void main(){ float n = 6.283185 / (365.25 * pow(aAU, 1.5)), a = aTh + uDays * n - uLon, k = pow(aAU, uPow) * uAU / aAU; // 克卜勒第三定律
          vec3 w = uSun + uX * cos(a) * aAU * k + uY * sin(a) * aAU * k + uN * aZ * k;
          float grain = fract(aTh * 91.7); vV = .08 + .3 * grain * grain;
          vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.0, 520.0 / -mv.z * (.4 + grain * .6)); }`,
      fragmentShader: 'varying float vV; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(.74,.62,.48) * vV * smoothstep(.5,.1,d), 1.0); }',
    }));
    belt.frustumCulled = false; scene.add(belt);

    // 鏡頭前的塵埃，移動時才有視差
    const dustN = low ? 180 : 500, dPos = new Float32Array(dustN * 3);
    for (let i = 0; i < dustN; i++) { dPos[i * 3] = (Math.random() - .5) * 150; dPos[i * 3 + 1] = (Math.random() - .5) * 100; dPos[i * 3 + 2] = -Math.random() * 130 + 10; }
    const dustG = new THREE.BufferGeometry(); dustG.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
    scene.add(new THREE.Points(dustG, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(90.0 / -mv.z, 1.0, 5.0); }',
      fragmentShader: 'void main(){ float g = smoothstep(.5,.0,length(gl_PointCoord - .5)); gl_FragColor = vec4(vec3(.63,.54,.44) * .3 * g * g, 1.0); }',
    })));

    // 環在空間中的圈（畫面判定點擊用）
    const ringCircle = [];
    for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2; ringCircle.push(new THREE.Vector3(Math.cos(a) * RING_R, 0, Math.sin(a) * RING_R).applyQuaternion(ringBase).add(SUN)); }
    const targets = {
      earth: { point: EARTH, radius: EARTH_R, cam: new THREE.Vector3(), look: new THREE.Vector3() },
      ring: { point: ringP, radius: 0, cam: ringP.clone().addScaledVector(ringOut, -14).addScaledVector(ringUp, 6.5).addScaledVector(ringTan, -9), look: ringP.clone().addScaledVector(ringUp, 1.5).addScaledVector(ringTan, 2) },
      moon: { point: MOON, radius: MOON_R, cam: new THREE.Vector3(), look: new THREE.Vector3() },
    };
    const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), earthOff = new THREE.Vector3(-.62, .34, .7).normalize(), lookOff = new THREE.Vector3(-.42, .2, .4);
    // d＝J2000 起算的天數
    function update(d) {
      days.value = d;
      const he = helio('earth', d), earthLon = Math.atan2(he.y, he.x);
      earthLonU.value = earthLon;
      toScene(he, earthLon, EARTH);
      earth.position.copy(EARTH); atm.position.copy(EARTH);
      planets.forEach((m) => toScene(helio(m.userData.orbit, d), earthLon, m.position));
      sRing.position.copy(saturn.position);
      const ml = moonEcliptic(d), a = relLon(ml.lon, earthLon), cl = Math.cos(ml.lat);
      MOON.copy(EARTH).addScaledVector(AX, Math.cos(a) * cl * MOON_ORBIT).addScaledVector(AY, Math.sin(a) * cl * MOON_ORBIT).addScaledVector(N, Math.sin(ml.lat) * MOON_ORBIT);
      moon.position.copy(MOON); moon.lookAt(EARTH); // 潮汐鎖定：同一面朝地球
      tmpV.copy(SUN).sub(EARTH).normalize(); tmpV2.copy(MOON).sub(EARTH).normalize(); earthLit.value = .5 + .5 * tmpV.dot(tmpV2); // 從月球看地球的相位
      if (baseGroup) {
        moon.updateMatrixWorld(true);
        // 太陽在基地座標裡的方向 → 板面朝向
        tmpV.copy(SUN).sub(MOON); baseGroup.worldToLocal(tmpV.add(baseGroup.getWorldPosition(tmpV2))); solarYaw.value = Math.atan2(tmpV.x, tmpV.z);
        domeLocal.forEach((d, i) => { tmpV.set(d.x, d.y, d.z); baseGroup.localToWorld(tmpV); baseSph[i].set(tmpV.x, tmpV.y, tmpV.z, d.w); });
      }
      ringSpin.setFromAxisAngle(ringAxis, ((2 * Math.PI) / (365.25 * Math.pow(RING_AU, 1.5)) - (2 * Math.PI) / 365.25) * d);
      ringG.quaternion.copy(ringBase).multiply(ringSpin);
      targets.earth.cam.copy(EARTH).addScaledVector(earthOff, EARTH_R * 1.2);
      targets.earth.look.copy(EARTH).addScaledVector(lookOff, EARTH_R);
      // 飛向基地：從朝著來路的方向斜斜往下看
      tv.copy(BASE_N).applyQuaternion(moon.quaternion);
      baseNow.value.copy(MOON).addScaledVector(tv, MOON_R);
      tv2.copy(baseNow.value).multiplyScalar(-1); tv2.addScaledVector(tv, -tv2.dot(tv)).normalize();
      targets.moon.cam.copy(baseNow.value).addScaledVector(tv, 2.5).addScaledVector(tv2, 3.5);
      targets.moon.look.copy(baseNow.value).addScaledVector(tv, .35);
    }
    return { scene, bakeSky, time, hot, sun, corona, streak, earth, atm, moon, targets, update, EARTH0, MOON, EARTH, ringCircle };
  }

  // opts：host、THREE、reduced()、low()、cut(theme)＝切場景並回傳新場景畫面 { w, h, px }（可為 null）、pauseBg(on)
  function create(opts) {
    const THREE = opts.THREE;
    if (!THREE || !THREE.EffectComposer || !THREE.ShaderPass) return null;
    const el = document.createElement('div');
    el.id = 'cosmos'; el.hidden = true; el.dataset.phase = 'closed';
    const BRAND_SVG = '<svg class="brand-mark" viewBox="0 0 40 40" fill="none" aria-hidden="true"><circle class="brand-corona" cx="20" cy="20" r="15.5" stroke-width="1.25"/><circle class="brand-umbra" cx="22" cy="19" r="11"/><path class="brand-pulse" d="M2 20H11.5L14.5 11.5L17.8 27.5L20.8 15L23.4 22.5L26 20H38" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle class="brand-dot" cx="8.5" cy="9" r="1.35"/><circle class="brand-dot" cx="32.5" cy="11.5" r="1.2"/><circle class="brand-dot" cx="29" cy="33" r="1.1"/></svg>';
    el.innerHTML = '<canvas></canvas><div class="cosmos-fade"></div>'
      + `<div class="cosmos-brand-gate" aria-hidden="true">${BRAND_SVG}<div class="cbg-en">UMBRA PULSE</div><div class="cbg-zh">蝕 脈</div><div class="cbg-cue">點擊奇點・啟動脈動</div></div>`
      + `<div class="cosmos-brand-top" aria-hidden="true">${BRAND_SVG}<span>UMBRA PULSE · 蝕脈</span></div>`
      + BODIES.map((b) => `<button type="button" class="cosmos-body" data-body="${b.id}" aria-label="${b.name}"></button>`).join('');
    opts.host.appendChild(el);
    const cv = el.querySelector('canvas'), fadeEl = el.querySelector('.cosmos-fade'), buttons = [...el.querySelectorAll('.cosmos-body')];
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); } catch (e) { el.remove(); return null; }
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
    const low = !!opts.low();
    const W = buildScene(THREE, low);
    const camera = new THREE.PerspectiveCamera(40, 1.6, 0.4, 12000);
    const composer = new THREE.EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: low ? 0 : 4 }));
    composer.addPass(new THREE.RenderPass(W.scene, camera));
    const bloom = new THREE.UnrealBloomPass(new THREE.Vector2(1, 1), low ? 0.28 : 0.42, 0.55, 0.92);
    composer.addPass(bloom);
    composer.addPass(new THREE.OutputPass());
    // 奇點爆發：沒有圓形邊界。先吸入一瞬的黑，再由不規則的放射光絲漲滿、過曝，退去時露出宇宙
    const burst = new THREE.ShaderPass({
      uniforms: { tDiffuse: { value: null }, uP: { value: 0 }, uAspect: { value: 1.6 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uP, uAspect; varying vec2 vUv; ${NOISE}
        void main(){ vec3 base = texture2D(tDiffuse, vUv).rgb;
          vec2 q = (vUv - .5) * vec2(uAspect, 1.0); float r = length(q) + 1e-4; vec2 d = q / r;
          vec3 dir = vec3(d, uP * .55);
          float rays = fbm(dir * 2.5), fine = fbm(dir * 11.0 + 3.0), hair = vnoise(dir * 35.0);
          float k = mix(120.0, .75, smoothstep(.055,.34,uP));
          float spread = .32 + 1.9 * rays * rays + .75 * fine * fine + .2 * hair;
          float core = exp(-r * k), streak = exp(-r * k / spread);
          float env = smoothstep(.05,.1,uP) * pow(1.0 - smoothstep(.26,1.0,uP), 1.7);
          float energy = (core * 2.6 + streak * 1.2) * env;
          vec3 glow = mix(vec3(.95,.34,.1), vec3(1.0,.96,.86), clamp(energy * .55, 0.0, 1.0)) * energy;
          float white = smoothstep(.17,.3,uP) * (1.0 - smoothstep(.3,.6,uP));
          float vis = smoothstep(.27,.62,uP);
          gl_FragColor = vec4(safe(base * vis + glow + vec3(1.0,.97,.9) * white), 1.0); }`,
    });
    burst.enabled = false;
    const MOSAIC_F = `uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uCell, uGain; varying vec2 vUv;
      void main(){ if (uCell <= 1.0) { gl_FragColor = texture2D(tDiffuse, vUv);
          // 暗部漸層抖色，8 位元輸出才不會有色階
          gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))) - .5) / 255.0; return; }
        vec2 g = uRes / uCell; vec2 q = (floor(vUv * g) + .5) / g;
        gl_FragColor = vec4(texture2D(tDiffuse, q).rgb * uGain, 1.0); }`;
    const VUV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    const mosaic = new THREE.ShaderPass({ uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uCell: { value: 1 }, uGain: { value: 1 } }, vertexShader: VUV, fragmentShader: MOSAIC_F });
    composer.addPass(burst);
    composer.addPass(mosaic);
    // 揭開新場景：同一個馬賽克，來源換成新場景的畫面
    const quadMat = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uCell: { value: 1 }, uGain: { value: 1 } }, vertexShader: VUV, fragmentShader: MOSAIC_F, depthTest: false, depthWrite: false });
    const quadScene = new THREE.Scene(), quadCam = new THREE.Camera();
    quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quadMat));

    const music = createMusic(opts.musicUrl, opts.muted, (st) => { el.dataset.music = st; });
    const START = { pos: new THREE.Vector3(0, 0, 0), look: new THREE.Vector3(-6, 8, -200) };
    const INTRO_FROM = { pos: W.EARTH0.clone().add(new THREE.Vector3(-13, 8, 25)), look: W.EARTH0.clone().add(new THREE.Vector3(-36, 19, -30)) }; // 貼著大氣，太陽從地球邊緣露出
    const startDays = daysSinceJ2000(Date.now()) + 200 * 365.25; // 故事在兩個世紀後，行星位置照那天算
    const sway = new THREE.Vector3(), spinQ = new THREE.Quaternion(), spinAxis = new THREE.Vector3(0, 1, 0), earthTilt = W.earth.quaternion.clone();
    const camFrom = new THREE.Vector3(), lookFrom = new THREE.Vector3(), curLook = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
    let prepDone = true, chargeAt = 0, beatAnim = null, beatPrev = 0, holdDone = false, holdSnap = null;
    let burstAt = 0, warmed = false, raf = 0, sel = 0, phase = 'closed', phaseAt = 0, picked = null, shot = null, closable = false, onClose = null, onPickBody = null, storyMode = false, curUnlocked = ['earth'], storyHudEl = null, storyMsgTimer = 0, introS = INTRO_S, w0 = 0, h0 = 0, pr = 1, t0 = performance.now();

    function syncStoryHud() {
      if (storyHudEl) { storyHudEl.remove(); storyHudEl = null; }
      if (storyMsgTimer) { clearTimeout(storyMsgTimer); storyMsgTimer = 0; }
      if (!storyMode) return;
      const hud = document.createElement('div');
      hud.className = 'cosmos-story-hud';
      hud.innerHTML = '<button type="button" id="cosmosStoryBack" class="cosmos-story-back">← 返回桌面 <kbd>ESC</kbd></button><span class="cosmos-story-msg" id="cosmosStoryMsg" role="status" hidden></span>';
      el.appendChild(hud);
      storyHudEl = hud;
      hud.querySelector('#cosmosStoryBack').addEventListener('click', (e) => {
        e.stopPropagation();
        if (closable) close();
      });
    }
    function showStoryLockMsg(body) {
      if (!storyHudEl) return;
      const msg = storyHudEl.querySelector('#cosmosStoryMsg');
      if (!msg) return;
      msg.textContent = `${body ? body.name : '該陣營'}尚未解鎖（完成地球篇第一幕後開啟）`;
      msg.hidden = false;
      if (storyMsgTimer) clearTimeout(storyMsgTimer);
      storyMsgTimer = setTimeout(() => { if (msg) msg.hidden = true; storyMsgTimer = 0; }, 2200);
    }

    const isUnlocked = (id) => !storyMode || curUnlocked.includes(id);
    function syncUnlockAttrs() {
      el.dataset.mode = storyMode ? 'story' : 'free';
      el.classList.toggle('is-story', storyMode);
      el.dataset.storyUnlocked = curUnlocked.join(',');
      buttons.forEach((b, i) => {
        const unl = curUnlocked.includes(BODIES[i].id);
        b.dataset.storyUnlocked = unl ? '1' : '0';
        const locked = storyMode && !unl;
        b.classList.toggle('is-locked', locked);
        if (locked) b.setAttribute('aria-disabled', 'true');
        else b.removeAttribute('aria-disabled');
      });
    }

    function fit() {
      const vw = el.clientWidth, vh = el.clientHeight;
      if (vw === w0 && vh === h0) return;
      w0 = vw; h0 = vh; pr = Math.min(devicePixelRatio || 1, low ? 1 : 1.5);
      renderer.setPixelRatio(pr); renderer.setSize(vw, vh, false); composer.setPixelRatio(pr); composer.setSize(vw, vh);
      camera.aspect = vw / vh; camera.fov = fovFor(camera.aspect); camera.updateProjectionMatrix();
    }
    // 環的畫面路徑：只留鏡頭前、畫面附近的點；跨過鏡頭後方時斷開
    function ringPath() {
      const out = [];
      W.ringCircle.forEach((v) => { tmp.copy(v).project(camera); if (tmp.z < 1) out.push([(tmp.x * .5 + .5) * w0, (.5 - tmp.y * .5) * h0]); });
      return out;
    }
    const RING_HIT = 34, RING_I = BODIES.findIndex((b) => b.id === 'ring');
    const onRing = (e) => distToPath(e.clientX - el.getBoundingClientRect().left, e.clientY - el.getBoundingClientRect().top, ringPath()) <= RING_HIT;
    function highlight(i) {
      let idx = (i + BODIES.length) % BODIES.length;
      if (storyMode && !isUnlocked(BODIES[idx].id)) {
        const fallback = BODIES.findIndex((b) => isUnlocked(b.id));
        if (fallback >= 0) idx = fallback;
      }
      sel = idx;
      buttons.forEach((b, k) => b.classList.toggle('is-sel', k === sel));
    }
    function placeButtons() {
      buttons.forEach((btn, i) => {
        const T = W.targets[BODIES[i].id];
        tmp.copy(T.point).project(camera);
        const x = (tmp.x * .5 + .5) * w0, y = (.5 - tmp.y * .5) * h0;
        let r = 92;
        if (T.radius) { tmp2.set(T.point.x, T.point.y + T.radius, T.point.z).project(camera); r = Math.max(30, Math.abs(tmp2.y - tmp.y) * .5 * h0); }
        btn.style.width = btn.style.height = `${r * 2}px`;
        btn.style.transform = `translate(${x - r}px, ${y - r}px)`;
      });
    }
    function renderWorld(cell, t) {
      W.time.value = t;
      W.update(startDays + t * DAYS_PER_SEC);
      BODIES.forEach((b, i) => {
        const u = W.hot[b.id];
        const tgt = storyMode
          ? (isUnlocked(b.id) ? (i === sel && phase === 'idle' ? 1 : 0.35) : 0)
          : (i === sel && phase === 'idle' ? 1 : 0);
        u.value += (tgt - u.value) * .12;
      });
      W.corona.quaternion.copy(camera.quaternion); W.streak.quaternion.copy(camera.quaternion);
      spinQ.setFromAxisAngle(spinAxis, t * .025); W.earth.quaternion.copy(earthTilt).multiply(spinQ); // 自轉放慢：約 4 分鐘一圈
      if (burstAt) {
        const bp = (performance.now() - burstAt) / BURST_MS;
        if (bp >= 1) { burstAt = 0; burst.enabled = false; el.classList.remove('is-burst'); }
        else { burst.enabled = true; burst.uniforms.uP.value = bp; burst.uniforms.uAspect.value = w0 / h0; }
      }
      mosaic.uniforms.uRes.value.set(w0 * pr, h0 * pr); mosaic.uniforms.uCell.value = cell * pr;
      composer.render();
    }
    function frame(now) {
      raf = 0;
      if (phase === 'closed') return;
      raf = requestAnimationFrame(frame);
      fit();
      const t = (now - t0) / 1000, reduced = opts.reduced();
      music.tick(now);
      if (phase === 'gate') {
        // 黑幕後先把場景與爆發畫一次：著色器編譯完，按下那一刻才不會卡
        if (!warmed) { warmed = true; try { renderer.compile(quadScene, quadCam); } catch (e) { /* 只是第一次揭開時多編譯一次 */ } camera.position.copy(INTRO_FROM.pos); camera.lookAt(INTRO_FROM.look); camera.updateMatrixWorld(); burst.enabled = true; burst.uniforms.uP.value = .3; renderWorld(1, t); burst.enabled = false; }
        if (chargeAt) {
          // 蓄力：心跳越來越快（CSS 動畫在合成執行緒上跑，背景在準備時也不會卡）；備好後在下一拍的最高點爆開
          const dt = now - chargeAt;
          if (beatAnim) { const r = 1 + 2.2 * clamp01(dt / 2200); if (Math.abs(beatAnim.playbackRate - r) > .05) beatAnim.updatePlaybackRate(r); }
          const ph = beatPhase(), peak = (beatPrev < BEAT_PEAK && ph >= BEAT_PEAK) || (ph < beatPrev && (beatPrev < BEAT_PEAK || ph >= BEAT_PEAK));
          beatPrev = ph;
          if ((prepDone || dt > CHARGE_MAX) && (peak || !beatAnim || reduced)) burstNow();
        }
        return;
      }
      if (phase === 'idle') {
        const p = reduced ? 1 : clamp01((now - phaseAt) / 1000 / introS), e = introS === INTRO_S ? smoother(p) : 1 - (1 - p) ** 3.2;
        // 鏡頭輕微跟著月球偏移，畫面有緩慢視差，月球也留在畫面裡；太陽和環不會跑掉
        sway.copy(W.MOON).sub(W.EARTH).multiplyScalar(reduced ? 0 : .2);
        camera.position.copy(introS === INTRO_S ? INTRO_FROM.pos : camFrom).lerp(tmp.set(START.pos.x + sway.x, START.pos.y + sway.y * .6, START.pos.z + sway.z * .3), e);
        curLook.copy(introS === INTRO_S ? INTRO_FROM.look : lookFrom).lerp(tmp2.copy(START.look).addScaledVector(sway, .55).add(tmp.set(0, Math.min(0, sway.y) * 2.2, 0)), e);
        camera.fov = fovFor(camera.aspect); camera.updateProjectionMatrix(); camera.up.set(0, 1, 0); camera.lookAt(curLook);
        camera.updateMatrixWorld();
        placeButtons();
        renderWorld(1, t);
      } else if (phase === 'zoom') {
        const p = clamp01((now - phaseAt) / 1000 / ZOOM_S), e = flyEase(p), T = W.targets[picked.id];
        camera.position.copy(camFrom).lerp(T.cam, e);
        tmp.copy(lookFrom).lerp(T.look, smoother(clamp01(p * 1.5)));
        camera.up.set(Math.sin(e * .24), Math.cos(e * .24), 0);
        camera.fov = fovFor(camera.aspect) + 24 * clamp01((p - .55) / .45) ** 2; camera.updateProjectionMatrix();
        camera.lookAt(tmp); camera.updateMatrixWorld();
        music.setSwell(p * p);
        renderWorld(cellIn(p), t);
        if (p >= 1) {
          music.cut(); // 馬賽克最粗的瞬間切斷，接該陣營的場景
          let snap = null;
          try { snap = opts.cut(picked.theme); } catch (e2) { snap = null; }
          if (snap && typeof snap.then === 'function') {
            // 新場景的畫面要幾幀後才讀回來：先停在最粗的馬賽克
            holdDone = false; holdSnap = null;
            snap.then((v) => { holdSnap = v; holdDone = true; }, () => { holdDone = true; });
            phase = 'hold'; phaseAt = now; el.dataset.phase = 'hold';
          } else toReveal(snap, now);
        }
      } else if (phase === 'hold') {
        // 新場景還沒備好就停在最粗的馬賽克，跟著心跳一明一暗（短暫的等待看不出來；等久了才開始跳）
        const ht = (now - phaseAt) / 1000 - .12;
        mosaic.uniforms.uGain.value = ht > 0 && !reduced ? 1 + .3 * beatEnv((ht % HOLD_BEAT) / HOLD_BEAT) : 1;
        renderWorld(cellIn(1), t);
        if (holdDone || ht > HOLD_MAX) { mosaic.uniforms.uGain.value = 1; toReveal(holdSnap, now); }
      } else if (phase === 'reveal') {
        const p = clamp01((now - phaseAt) / 1000 / REVEAL_S);
        if (shot) {
          quadMat.uniforms.uRes.value.set(w0 * pr, h0 * pr); quadMat.uniforms.uCell.value = cellOut(p) * pr;
          renderer.setRenderTarget(null); renderer.render(quadScene, quadCam);
          el.style.opacity = String(p < FADE_FROM ? 1 : 1 - (p - FADE_FROM) / (1 - FADE_FROM));
        } else { el.style.opacity = String(1 - p); }
        if (p >= 1) close();
      }
    }
    function beatPhase() { return beatAnim ? ((beatAnim.currentTime || 0) % BEAT_MS) / BEAT_MS : 0; }
    function toReveal(snap, now) {
      if (snap) { if (shot) shot.dispose(); shot = new THREE.DataTexture(new Uint8Array(snap.px), snap.w, snap.h, THREE.RGBAFormat); shot.minFilter = shot.magFilter = THREE.LinearFilter; shot.needsUpdate = true; quadMat.uniforms.tDiffuse.value = shot; }
      phase = 'reveal'; phaseAt = now; el.dataset.phase = 'reveal';
    }
    function pick(i) {
      if (phase !== 'idle') return;
      const idx = (i + BODIES.length) % BODIES.length;
      if (storyMode && !isUnlocked(BODIES[idx].id)) {
        const btn = buttons[idx];
        if (btn) { btn.classList.add('is-locked-hit'); setTimeout(() => btn.classList.remove('is-locked-hit'), 420); }
        showStoryLockMsg(BODIES[idx]);
        return;
      }
      highlight(idx); picked = BODIES[sel];
      if (opts.reduced()) { music.cut(); try { opts.cut(picked.theme); } catch (e) { /* 只是少了場景 */ } close(); return; }
      camFrom.copy(camera.position); lookFrom.copy(curLook);
      el.classList.add('is-moving'); fadeEl.style.opacity = '0';
      phase = 'zoom'; phaseAt = performance.now(); el.dataset.phase = 'zoom';
    }
    function close() {
      const cb = onClose, pickCb = onPickBody, bodyPicked = picked;
      phase = 'closed'; el.dataset.phase = 'closed'; el.hidden = true; el.style.opacity = ''; el.classList.remove('is-moving', 'is-gate', 'is-burst', 'is-charge', 'is-story', 'is-free-view'); burstAt = 0; chargeAt = 0; beatAnim = null; music.hold(false); burst.enabled = false; onClose = null; onPickBody = null; picked = null; storyMode = false;
      syncStoryHud();
      if (shot) { shot.dispose(); shot = null; quadMat.uniforms.tDiffuse.value = null; }
      window.removeEventListener('keydown', onKey, true);
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (opts.pauseBg) opts.pauseBg(false);
      if (music.playing() || music.blocked()) music.cut();
      if (opts.onClosed) opts.onClosed();
      if (pickCb && bodyPicked) pickCb(bodyPicked);
      if (cb) cb();
    }
    function begin() {
      el.classList.remove('is-gate');
      phase = 'idle'; phaseAt = performance.now(); el.dataset.phase = 'idle';
    }
    // 奇點：等第一次操作才爆開。音樂也在這一下開始，瀏覽器才放行
    function unlock() {
      if (phase !== 'gate' || chargeAt) return;
      swallowClick = true; setTimeout(() => { swallowClick = false; }, 400);
      music.start();
      if (prepDone) { burstNow(); return; }
      // 背景還在準備：心跳加快蓄力，音樂先靜音（不和加快的心跳打架）
      chargeAt = performance.now(); music.hold(true); el.classList.add('is-charge');
      beatAnim = document.getAnimations ? document.getAnimations().find((a) => a.animationName === 'cosmos-beat') || null : null;
      beatPrev = beatPhase();
    }
    function burstNow() {
      chargeAt = 0; beatAnim = null; music.hold(false); el.classList.remove('is-charge');
      fadeEl.style.opacity = '0';
      if (!opts.reduced()) { el.classList.add('is-burst'); burstAt = performance.now(); }
      begin();
    }
    el.addEventListener('pointerdown', unlock);
    function onKey(e) {
      e.stopImmediatePropagation();
      if (phase === 'gate') {
        e.preventDefault();
        if (!['Escape', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) unlock();
        return;
      }
      if (phase !== 'idle') { e.preventDefault(); return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const step = e.key === 'ArrowLeft' ? -1 : 1;
        for (let k = 1; k <= BODIES.length; k++) {
          const ni = (sel + step * k + BODIES.length) % BODIES.length;
          if (isUnlocked(BODIES[ni].id)) { highlight(ni); break; }
        }
      }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(sel); }
      else if (e.key === 'Escape' && closable) { e.preventDefault(); close(); }
    }
    // 環不用圓形按鈕：沿著整圈判定。地球與月球的按鈕在上層，所以優先
    let swallowClick = false, ringHover = false;
    el.addEventListener('pointermove', (e) => {
      if (phase !== 'idle') return;
      ringHover = e.target === cv && isUnlocked('ring') && onRing(e);
      cv.style.cursor = ringHover ? 'pointer' : '';
      if (ringHover) highlight(RING_I);
    });
    el.addEventListener('click', (e) => {
      if (swallowClick) { swallowClick = false; return; } // 奇點那一下只是解鎖
      if (e.target === cv && phase === 'idle' && isUnlocked('ring') && onRing(e)) pick(RING_I);
    });
    buttons.forEach((b, i) => {
      b.addEventListener('pointerenter', () => { if (phase === 'idle' && isUnlocked(BODIES[i].id)) highlight(i); });
      b.addEventListener('click', () => pick(i));
    });
    function open(theme, canClose, cb, openOpts) {
      if (phase !== 'closed') return;
      openOpts = openOpts || {};
      storyMode = !!openOpts.story;
      const rawUnlocked = openOpts.unlocked || (opts.storyUnlocked ? opts.storyUnlocked() : ['earth']);
      curUnlocked = Array.isArray(rawUnlocked) && rawUnlocked.length ? rawUnlocked.slice() : ['earth'];
      onPickBody = typeof openOpts.onPickBody === 'function' ? openOpts.onPickBody : null;
      picked = null;
      syncUnlockAttrs();
      syncStoryHud();
      W.bakeSky(renderer);
      // 三個主題的背景先備好（奇點等待時做）；按下時還沒好就蓄力等
      prepDone = true;
      if (opts.prepare) { prepDone = false; Promise.resolve().then(() => opts.prepare()).then(() => { prepDone = true; }, () => { prepDone = true; }); }
      closable = !!canClose; onClose = cb || null;
      el.classList.toggle('is-free-view', !!canClose && !storyMode);
      el.hidden = false; highlight(Math.max(0, BODIES.findIndex((b) => b.theme === theme)));
      // 開場從地球旁退到遠景；從首頁回來則從選中的天體退回
      introS = canClose ? REOPEN_S : INTRO_S;
      if (canClose) { const T = W.targets[BODIES[sel].id]; camFrom.copy(T.point).lerp(START.pos, .55); lookFrom.copy(T.point); }
      fadeEl.style.opacity = '1';
      w0 = h0 = 0;
      if (opts.pauseBg) opts.pauseBg(true);
      if (canClose) { fadeEl.style.opacity = '0'; music.start(); begin(); } // 從首頁回來：已經操作過，不用再等
      else { fadeEl.style.opacity = '1'; phase = 'gate'; phaseAt = performance.now(); el.dataset.phase = 'gate'; el.classList.add('is-gate'); }
      window.addEventListener('keydown', onKey, true);
      raf = requestAnimationFrame(frame);
    }
    return {
      open, pick, close, isOpen: () => phase !== 'closed', music,
      getStoryState: () => ({ mode: storyMode ? 'story' : 'free', unlocked: curUnlocked.slice() }),
      // 測試用：環上第 k 段（0～1，只算畫面內）的畫面座標
      ringSample: (k) => { const p = ringPath().filter(([x, y]) => x > 8 && x < w0 - 8 && y > 8 && y < h0 - 8); return p.length ? { x: p[Math.floor(k * (p.length - 1))][0], y: p[Math.floor(k * (p.length - 1))][1] } : null; },
    };
  }
  BA.cosmos = { BODIES, distToPath, PLANETS, helio, moonEcliptic, relLon, scaleAU, daysSinceJ2000, MAX_CELL, LOOP, loopGains, flyEase, cellIn, cellOut, fovFor, create };
})();
