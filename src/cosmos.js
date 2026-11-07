// W30 開場遠鏡頭：太陽、環、地球、月球的即時 3D 場景。選一個就飛過去，穿過馬賽克，切到該陣營的場景。純畫面。
// 全部由著色器繪製，不用貼圖。座標單位沒有物理意義，比例是為了構圖。
(function () {
  const BA = (globalThis.BA = globalThis.BA || {});
  const BODIES = [
    { id: 'earth', theme: 'dystopia', name: '地球' },
    { id: 'ring', theme: 'neon', name: '戴森環' },
    { id: 'moon', theme: 'white', name: '月球' },
  ];
  const MAX_CELL = 80, ZOOM_S = 2.1, REVEAL_S = 0.75, FADE_FROM = 0.72, INTRO_S = 9, REOPEN_S = 1.4, BURST_MS = 2600;
  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  const smoother = (p) => p * p * p * (p * (p * 6 - 15) + 10);
  // 飛行：起步慢、後段急衝
  const flyEase = (p) => { const c = clamp01(p); return smoother(c ** 1.35); };
  const cellIn = (p) => (p <= 0.62 ? 1 : 1 + (MAX_CELL - 1) * ((p - 0.62) / 0.38) ** 2);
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
    let cur = null, next = null, on = false, level = 0, target = 0, swell = 0, last = 0, blocked = false;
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
      tick(now) {
        if (!on || !cur) return;
        const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now; // rAF 的時間戳可能早於 start 當下
        level += Math.sign(target - level) * Math.min(Math.abs(target - level), dt / 1.5);
        const g = loopGains(cur.currentTime || 0);
        if (g.next > 0 && !next) { next = make(); next.currentTime = LOOP.start; tryPlay(next); }
        if (g.swap) { cur.pause(); cur.src = ''; cur = next; next = null; }
        const v = muted() ? 0 : level * (BASE + (TOP - BASE) * swell);
        if (cur) cur.volume = clamp01(v * (g.swap ? 1 : g.cur));
        if (next) next.volume = clamp01(v * g.next);
        if (target === 0 && level <= 0) stopAll();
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

    // 深空：很暗的星雲帶
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(5200, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP; ${NOISE}
        void main(){ float band = exp(-pow(dot(vP, normalize(vec3(.35,.8,.2))) * 3.2, 2.0));
          float n = fbm(vP * 4.0), d = smoothstep(.42,.85,fbm(vP * 9.0 + 4.0));
          vec3 c = mix(vec3(.004,.007,.016), vec3(.03,.024,.034), n) * (0.2 + 1.2 * band) * (1.0 - .55 * d);
          gl_FragColor = vec4(c, 1.0); }`,
    })));

    // 星星
    const starN = low ? 3500 : 9000, sPos = new Float32Array(starN * 3), sSize = new Float32Array(starN), sCol = new Float32Array(starN * 3);
    for (let i = 0; i < starN; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      sPos[i * 3] = r * Math.cos(a) * 4800; sPos[i * 3 + 1] = u * 4800; sPos[i * 3 + 2] = r * Math.sin(a) * 4800;
      sSize[i] = 0.7 + Math.random() ** 9 * 4.5;
      const w = Math.random(); sCol[i * 3] = 0.8 + 0.2 * w; sCol[i * 3 + 1] = 0.82 + 0.1 * w; sCol[i * 3 + 2] = 1.0 - 0.25 * w;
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
      fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vC * smoothstep(.5,.0,d), 1.0); }',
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

    // 環：一節一節蓋起來，還沒合攏
    const SEG = low ? 1800 : 4200, GAP_FROM = 5.3, GAP_TO = 6.2, seg = [];
    for (let i = 0; i < SEG; i++) {
      const a = (i / SEG) * Math.PI * 2 + (Math.random() - .5) * .0006;
      let inGap = a > GAP_FROM && a < GAP_TO;
      if (inGap) { const edge = Math.min(a - GAP_FROM, GAP_TO - a); if (Math.random() > Math.exp(-edge * 14) * .85) continue; inGap = true; }
      seg.push([a, inGap ? 1 : 0]);
    }
    const dummy = new THREE.Object3D(), box = new THREE.BoxGeometry(1, 1, 1);
    const count = seg.length, aSeed = new Float32Array(count * 2);
    const armLen = (2 * Math.PI * RING_R) / SEG * 0.92;
    const ringMat = new THREE.ShaderMaterial({
      uniforms: { uT: time, uSun: { value: SUN }, uHot: hot.ring },
      vertexShader: `attribute vec2 aSeed; varying vec3 vN; varying vec3 vW; varying vec3 vL; varying vec2 vS;
        void main(){ vL = position; vS = aSeed; vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vW; varying vec3 vL; varying vec2 vS; uniform float uT, uHot; uniform vec3 uSun; ${NOISE}
        void main(){ vec3 L = normalize(uSun - vW), n = normalize(vN);
          float lit = max(dot(n, L), 0.0), panel = step(.12, fract(vL.z * 3.0 + .5)) * step(.1, fract(vL.y * 2.0 + .5));
          vec3 c = vec3(.05,.058,.075) * (.2 + 2.2 * lit) * (.6 + .4 * panel);
          float win = step(.72, fract(vL.z * 6.0 + vS.x * 9.0)) * step(.5, fract(vL.y * 5.0 + .5));
          c += vec3(.16,.72,.9) * win * ((vS.x > .34 ? .55 : .06) + uHot * 1.1);
          c += vec3(3.0,2.2,1.5) * pow(lit, 10.0) * .12;
          if (vS.y > .5) c += vec3(2.6,1.05,.25) * pow(.5 + .5 * sin(uT * (.35 + vS.x * .8) + vS.x * 90.0), 18.0);
          gl_FragColor = vec4(safe(c), 1.0); }`,
    });
    const ring = new THREE.InstancedMesh(box, ringMat, count);
    seg.forEach(([a, g], i) => {
      dummy.position.set(Math.cos(a) * RING_R, 0, Math.sin(a) * RING_R);
      dummy.rotation.set(0, -a, 0);
      const stack = 1 + Math.floor(Math.random() * 3);
      dummy.scale.set(7 + Math.random() * 5, 1.6 + 1.5 * stack, armLen);
      dummy.updateMatrix(); ring.setMatrixAt(i, dummy.matrix);
      aSeed[i * 2] = Math.random(); aSeed[i * 2 + 1] = g;
    });
    box.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 2));
    ring.frustumCulled = false;
    const ringG = new THREE.Group(); ringG.add(ring); ringG.position.copy(SUN); scene.add(ringG);
    // 離鏡頭近的這段環當作瞄準點（環自己在轉，瞄準點固定在空間裡）
    const ringP = SUN.clone().addScaledVector(AX, RING_R * 0.82).addScaledVector(FAR, -RING_R * 0.57);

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

    // 月球：大穹頂的冷光
    const moon = new THREE.Mesh(new THREE.SphereGeometry(MOON_R, 64, 48), new THREE.ShaderMaterial({
      uniforms: { uSun: { value: SUN }, uHot: hot.moon }, vertexShader: SPHERE_V,
      fragmentShader: `varying vec3 vObj; varying vec3 vN; varying vec3 vW; uniform vec3 uSun; uniform float uHot; ${NOISE}
        void main(){ vec3 p = normalize(vObj), n = normalize(vN), L = normalize(uSun - vW);
          float m = fbm(p * 3.0), cr = ridged(p * 13.0);
          vec3 c = mix(vec3(.2,.2,.21), vec3(.56,.56,.58), smoothstep(.34,.66,m)) * (.55 + .7 * cr);
          float ndl = dot(n, L);
          vec3 lit = c * vec3(1.2,1.12,1.04) * smoothstep(-.02,.45,ndl) + c * vec3(.02,.025,.035);
          vec2 d = p.xy - vec2(-.42,.18); float dome = exp(-dot(d,d) * 900.0);
          lit += vec3(1.8,2.3,3.2) * dome * step(0.0, p.z);
          gl_FragColor = vec4(safe(lit * (1.0 + uHot * .9)), 1.0); }`,
    }));
    moon.position.copy(MOON); scene.add(moon);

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
    scene.add(new THREE.Points(dustG, new THREE.PointsMaterial({ size: .1, color: 0xa08a70, transparent: true, opacity: .32, depthWrite: false, blending: THREE.AdditiveBlending })));

    // 環在空間中的圈（畫面判定點擊用）
    const ringCircle = [];
    for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2; ringCircle.push(new THREE.Vector3(Math.cos(a) * RING_R, 0, Math.sin(a) * RING_R).applyQuaternion(ringBase).add(SUN)); }
    const targets = {
      earth: { point: EARTH, radius: EARTH_R, cam: new THREE.Vector3(), look: new THREE.Vector3() },
      ring: { point: ringP, radius: 0, cam: ringP.clone().addScaledVector(N, 8).add(new THREE.Vector3(0, 0, 15)).add(new THREE.Vector3().copy(ringP).multiplyScalar(-1).normalize().multiplyScalar(6)), look: ringP.clone().lerp(SUN, .05) },
      moon: { point: MOON, radius: MOON_R, cam: new THREE.Vector3(), look: new THREE.Vector3() },
    };
    const tv = new THREE.Vector3(), earthOff = new THREE.Vector3(-.62, .34, .7).normalize(), lookOff = new THREE.Vector3(-.42, .2, .4);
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
      ringSpin.setFromAxisAngle(ringAxis, ((2 * Math.PI) / (365.25 * Math.pow(RING_AU, 1.5)) - (2 * Math.PI) / 365.25) * d);
      ringG.quaternion.copy(ringBase).multiply(ringSpin);
      targets.earth.cam.copy(EARTH).addScaledVector(earthOff, EARTH_R * 1.2);
      targets.earth.look.copy(EARTH).addScaledVector(lookOff, EARTH_R);
      tv.copy(MOON).multiplyScalar(-1).normalize();
      targets.moon.cam.copy(MOON).addScaledVector(tv, MOON_R * 1.3).add(new THREE.Vector3(-2.6, -.6, 0));
      targets.moon.look.copy(MOON);
    }
    return { scene, time, hot, sun, corona, streak, earth, atm, moon, targets, update, EARTH0, MOON, EARTH, ringCircle };
  }

  // opts：host、THREE、reduced()、low()、cut(theme)＝切場景並回傳新場景畫面 { w, h, px }（可為 null）、pauseBg(on)
  function create(opts) {
    const THREE = opts.THREE;
    if (!THREE || !THREE.EffectComposer || !THREE.ShaderPass) return null;
    const el = document.createElement('div');
    el.id = 'cosmos'; el.hidden = true; el.dataset.phase = 'closed';
    el.innerHTML = '<canvas></canvas><div class="cosmos-fade"></div>' + BODIES.map((b) => `<button type="button" class="cosmos-body" data-body="${b.id}" aria-label="${b.name}"></button>`).join('');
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
    const MOSAIC_F = `uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uCell; varying vec2 vUv;
      void main(){ if (uCell <= 1.0) { gl_FragColor = texture2D(tDiffuse, vUv); return; }
        vec2 g = uRes / uCell; vec2 q = (floor(vUv * g) + .5) / g;
        gl_FragColor = texture2D(tDiffuse, q); }`;
    const VUV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    const mosaic = new THREE.ShaderPass({ uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uCell: { value: 1 } }, vertexShader: VUV, fragmentShader: MOSAIC_F });
    composer.addPass(burst);
    composer.addPass(mosaic);
    // 揭開新場景：同一個馬賽克，來源換成新場景的畫面
    const quadMat = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uCell: { value: 1 } }, vertexShader: VUV, fragmentShader: MOSAIC_F, depthTest: false, depthWrite: false });
    const quadScene = new THREE.Scene(), quadCam = new THREE.Camera();
    quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quadMat));

    const music = createMusic(opts.musicUrl, opts.muted, (st) => { el.dataset.music = st; });
    const START = { pos: new THREE.Vector3(0, 0, 0), look: new THREE.Vector3(-6, 8, -200) };
    const INTRO_FROM = { pos: W.EARTH0.clone().add(new THREE.Vector3(-13, 8, 25)), look: W.EARTH0.clone().add(new THREE.Vector3(-36, 19, -30)) }; // 貼著大氣，太陽從地球邊緣露出
    const startDays = daysSinceJ2000(Date.now()) + 200 * 365.25; // 故事在兩個世紀後，行星位置照那天算
    const sway = new THREE.Vector3(), spinQ = new THREE.Quaternion(), spinAxis = new THREE.Vector3(0, 1, 0), earthTilt = W.earth.quaternion.clone();
    const camFrom = new THREE.Vector3(), lookFrom = new THREE.Vector3(), curLook = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
    let burstAt = 0, warmed = false, raf = 0, sel = 0, phase = 'closed', phaseAt = 0, picked = null, shot = null, closable = false, onClose = null, introS = INTRO_S, w0 = 0, h0 = 0, pr = 1, t0 = performance.now();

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
    function highlight(i) { sel = (i + BODIES.length) % BODIES.length; buttons.forEach((b, k) => b.classList.toggle('is-sel', k === sel)); }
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
      BODIES.forEach((b, i) => { const u = W.hot[b.id]; u.value += ((i === sel && phase === 'idle' ? 1 : 0) - u.value) * .12; });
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
        if (!warmed) { warmed = true; camera.position.copy(INTRO_FROM.pos); camera.lookAt(INTRO_FROM.look); camera.updateMatrixWorld(); burst.enabled = true; burst.uniforms.uP.value = .3; renderWorld(1, t); burst.enabled = false; }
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
          if (snap) { if (shot) shot.dispose(); shot = new THREE.DataTexture(new Uint8Array(snap.px), snap.w, snap.h, THREE.RGBAFormat); shot.minFilter = shot.magFilter = THREE.LinearFilter; shot.needsUpdate = true; quadMat.uniforms.tDiffuse.value = shot; }
          phase = 'reveal'; phaseAt = now; el.dataset.phase = 'reveal';
        }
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
    function pick(i) {
      if (phase !== 'idle') return;
      highlight(i); picked = BODIES[sel];
      if (opts.reduced()) { music.cut(); try { opts.cut(picked.theme); } catch (e) { /* 只是少了場景 */ } close(); return; }
      camFrom.copy(camera.position); lookFrom.copy(curLook);
      el.classList.add('is-moving'); fadeEl.style.opacity = '0';
      phase = 'zoom'; phaseAt = performance.now(); el.dataset.phase = 'zoom';
    }
    function close() {
      const cb = onClose;
      phase = 'closed'; el.dataset.phase = 'closed'; el.hidden = true; el.style.opacity = ''; el.classList.remove('is-moving', 'is-gate', 'is-burst'); burstAt = 0; burst.enabled = false; onClose = null;
      if (shot) { shot.dispose(); shot = null; quadMat.uniforms.tDiffuse.value = null; }
      window.removeEventListener('keydown', onKey, true);
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (opts.pauseBg) opts.pauseBg(false);
      if (music.playing() || music.blocked()) music.cut();
      if (opts.onClosed) opts.onClosed();
      if (cb) cb();
    }
    function begin() {
      el.classList.remove('is-gate');
      phase = 'idle'; phaseAt = performance.now(); el.dataset.phase = 'idle';
    }
    // 奇點：等第一次操作才爆開。音樂也在這一下開始，瀏覽器才放行
    function unlock() {
      if (phase !== 'gate') return;
      swallowClick = true; setTimeout(() => { swallowClick = false; }, 400);
      music.start();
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
      if (e.key === 'ArrowLeft') { e.preventDefault(); highlight(sel - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); highlight(sel + 1); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(sel); }
      else if (e.key === 'Escape' && closable) { e.preventDefault(); close(); }
    }
    // 環不用圓形按鈕：沿著整圈判定。地球與月球的按鈕在上層，所以優先
    let swallowClick = false, ringHover = false;
    el.addEventListener('pointermove', (e) => {
      if (phase !== 'idle') return;
      ringHover = e.target === cv && onRing(e);
      cv.style.cursor = ringHover ? 'pointer' : '';
      if (ringHover) highlight(RING_I);
    });
    el.addEventListener('click', (e) => {
      if (swallowClick) { swallowClick = false; return; } // 奇點那一下只是解鎖
      if (e.target === cv && phase === 'idle' && onRing(e)) pick(RING_I);
    });
    buttons.forEach((b, i) => {
      b.addEventListener('pointerenter', () => { if (phase === 'idle') highlight(i); });
      b.addEventListener('click', () => pick(i));
    });
    function open(theme, canClose, cb) {
      if (phase !== 'closed') return;
      closable = !!canClose; onClose = cb || null;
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
      // 測試用：環上第 k 段（0～1，只算畫面內）的畫面座標
      ringSample: (k) => { const p = ringPath().filter(([x, y]) => x > 8 && x < w0 - 8 && y > 8 && y < h0 - 8); return p.length ? { x: p[Math.floor(k * (p.length - 1))][0], y: p[Math.floor(k * (p.length - 1))][1] } : null; },
    };
  }
  BA.cosmos = { BODIES, distToPath, PLANETS, helio, moonEcliptic, relLon, scaleAU, daysSinceJ2000, MAX_CELL, LOOP, loopGains, flyEase, cellIn, cellOut, fovFor, create };
})();
