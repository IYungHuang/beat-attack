// Beat Attack — 霓虹主題：巨型全息廣告（虛構品牌 NOVA／新星合成）
// 站在街道深處、兩排大樓之間約 10+ 層樓高的半透明人形投影；沿用極白主題的三組線稿（assets/models/figure-*-lines.js，
// 由 tools/build-white-models.mjs 產生），以加法混色的線段＋粒子呈現，洋紅／青色、掃描線、偶發閃爍與水平錯位故障。
// - 姿態輪播：HOLD → 粒子拆解（OUT）→ 換下一姿態並組裝（IN），沿用極白主題的組裝／拆解概念做廣告轉場。
// - HOLD 期間偶爾轉頭望向鏡頭（頂點著色器內只旋轉頸部以上）。
// - 受城市 FogExp2 衰減（加法混色：依霧濃度壓暗，並略染霧色），地面／濕路面有對應色光暈與倒影拉絲。
// - 只在 neon 主題、主選單（非 in-game）、非行動裝置啟用；低畫質只畫一半線條且不畫粒子；減少動態：關閉故障錯位、閃爍減弱。
// - 線稿為延遲 <script> 注入（file:// 可用）；離開 neon 或進入對局即隱藏且不更新，dispose() 釋放 GPU 資源。
// 注意：人形為本專案自有 AI 生成模型，不模仿任何電影角色外貌，畫面上不出現任何既有作品的名稱。
(function (root) {
  'use strict';
  const BA = root.BA = root.BA || {};

  const POSES = ['a', 'b', 'c'];
  const SRC = { a: 'assets/models/figure-a-lines.js', b: 'assets/models/figure-b-lines.js', c: 'assets/models/figure-c-lines.js' };
  // 位置：街道深處（兩側繪景層 z=-520 與 -700 之間）、略偏左，避開右側主看板（x=72,z=-688）與中央 UI
  const PLACE = { x: 175, z: -660, ground: -60, height: 290, yaw: -0.8 };
  const T_HOLD = 13, T_OUT = 2.4, T_IN = 3.0;

  function b64(b) { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }
  function mulberry(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  let loading = null;
  function loadLines(cb) {
    const have = (k) => BA.whiteLines && BA.whiteLines[k];
    const need = POSES.filter((k) => !have(k));
    if (!need.length) { cb(true); return; }
    if (loading) { loading.push(cb); return; }
    loading = [cb];
    let left = need.length, failed = false;
    need.forEach((k) => {
      const s = document.createElement('script');
      s.src = SRC[k];
      s.onload = () => { if (--left === 0) { const q = loading; loading = null; q.forEach((f) => f(!failed)); } };
      s.onerror = () => { failed = true; console.warn('[holoAd] line set load failed', SRC[k]); if (--left === 0) { const q = loading; loading = null; q.forEach((f) => f(false)); } };
      document.head.appendChild(s);
    });
  }

  // 線稿 → LineSegments 頂點（每段 2 點）；keepEvery>1 時每 N 條折線取 1 條（低畫質）
  function buildGeo(THREE, L, keepEvery, seed) {
    const q = new Int16Array(b64(L.pos)), len = new Uint16Array(b64(L.len)), kind = new Uint8Array(b64(L.kind));
    const P = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) { const k = i % 3; P[i] = q[i] * L.scale[k] + L.offset[k]; }
    const r = mulberry(seed);
    let nSeg = 0, base = 0;
    for (let li = 0; li < len.length; li++) { if (li % keepEvery === 0) nSeg += len[li] - 1 + ((kind[li] & 8) ? 1 : 0); }
    const pos = new Float32Array(nSeg * 6), rnd = new Float32Array(nSeg * 8);
    let o = 0;
    base = 0;
    for (let li = 0; li < len.length; li++) {
      const m = len[li];
      if (li % keepEvery === 0) {
        const closed = (kind[li] & 8) !== 0, segs = m - 1 + (closed ? 1 : 0);
        const ls = r();
        for (let j = 0; j < segs; j++) {
          const a = base + j, b = base + ((j + 1) % m);
          for (const v of [a, b]) {
            pos[o * 3] = P[v * 3]; pos[o * 3 + 1] = P[v * 3 + 1]; pos[o * 3 + 2] = P[v * 3 + 2];
            // 散開方向：大致由身體軸向外＋向上，加亂數
            const dx = P[v * 3] + (r() - 0.5) * 0.6, dz = P[v * 3 + 2] + (r() - 0.5) * 0.6, dy = 0.25 + r() * 0.9;
            rnd[o * 4] = dx; rnd[o * 4 + 1] = dy; rnd[o * 4 + 2] = dz; rnd[o * 4 + 3] = ls * 0.7 + r() * 0.3;
            o++;
          }
        }
      }
      base += m;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1.2);
    return g;
  }

  const VS = [
    'attribute vec4 aRnd;',
    'uniform float uDis, uTime, uYaw, uGlitch, uGlitchY, uPointSize;',
    'uniform vec3 uHead;',
    'varying float vFade, vY, vDepth, vSeed;',
    'void main() {',
    '  vec3 p = position;',
    // 轉頭：頸部以上依高度平滑加權繞頭部中心 y 軸旋轉
    '  float hw = smoothstep(uHead.y - 0.17, uHead.y - 0.07, p.y);',
    '  float a = uYaw * hw; float c = cos(a), s = sin(a);',
    '  vec2 d = p.xz - uHead.xz; p.xz = uHead.xz + vec2(c * d.x + s * d.y, -s * d.x + c * d.y);',
    // 拆解／組裝：由上而下錯開，粒子沿各自方向飄散並上升
    '  float stg = 1.0 - (p.y + 0.9) / 1.8;',
    '  float lt = clamp(uDis * 1.8 - stg * 0.45 - aRnd.w * 0.35, 0.0, 1.0);',
    '  float e = lt * lt;',
    '  p += vec3(aRnd.x * 0.9, aRnd.y * 0.8, aRnd.z * 0.9) * e + vec3(sin(uTime * 1.3 + aRnd.w * 40.0), 0.0, cos(uTime * 1.1 + aRnd.w * 30.0)) * 0.05 * e;',
    // 故障：水平帶錯位
    '  float band = 1.0 - smoothstep(0.0, 0.035, abs(p.y - uGlitchY));',
    '  p.x += uGlitch * band * 0.07;',
    '  vFade = 1.0 - lt; vY = p.y; vSeed = aRnd.w;',
    '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
    '  vDepth = -mv.z;',
    '  gl_Position = projectionMatrix * mv;',
    '  gl_PointSize = uPointSize * (0.6 + aRnd.w) * clamp(600.0 / vDepth, 0.5, 2.0);',
    '}',
  ].join('\n');
  const FS = [
    'uniform float uTime, uInt, uFlick, uFogD, uIsPts;',
    'uniform vec3 uColA, uColB, uFogC;',
    'varying float vFade, vY, vDepth, vSeed;',
    'void main() {',
    '  if (uIsPts > 0.5) { vec2 q = gl_PointCoord - 0.5; if (dot(q, q) > 0.25) discard; }',
    '  float g = clamp(vY * 0.55 + 0.5 + 0.18 * sin(uTime * 0.4 + vY * 3.0), 0.0, 1.0);',
    '  vec3 col = mix(uColA, uColB, g);',
    '  float scan = 0.62 + 0.38 * sin(vY * 260.0 - uTime * 5.0);',
    '  float sweep = exp(-pow((fract(vY * 0.35 - uTime * 0.12) - 0.5) * 18.0, 2.0)) * 0.8;',
    '  float alpha = uIsPts > 0.5 ? ((1.0 - vFade) * 0.45 + 0.05) * (1.0 - smoothstep(0.7, 1.0, 1.0 - vFade) * 0.6) : vFade;',
    '  float f = exp(-pow(uFogD * vDepth, 2.0));',
    '  vec3 c = col * (scan + sweep) * uInt * uFlick * alpha;',
    '  c = c * f + uFogC * (1.0 - f) * 0.06 * uInt * alpha;',
    '  gl_FragColor = vec4(c, 1.0);',
    '  #include <tonemapping_fragment>',
    '  #include <colorspace_fragment>',
    '}',
  ].join('\n');

  function glowCanvas(kind) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const x = c.getContext('2d');
    if (kind === 'pool') {
      const gr = x.createRadialGradient(64, 128, 0, 64, 128, 64);
      gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 128, 256);
    } else { // 濕路面倒影拉絲：縱向條紋 × 縱向衰減
      for (let i = 0; i < 40; i++) {
        const px = 20 + Math.random() * 88, w = 1 + Math.random() * 4, a = 0.15 + Math.random() * 0.4;
        const gr = x.createLinearGradient(0, 0, 0, 256);
        gr.addColorStop(0, 'rgba(255,255,255,' + a + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = gr; x.fillRect(px, 0, w, 256 * (0.4 + Math.random() * 0.6));
      }
      const m = x.createLinearGradient(0, 0, 128, 0);
      m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(0.35, 'rgba(0,0,0,0)'); m.addColorStop(0.65, 'rgba(0,0,0,0)'); m.addColorStop(1, 'rgba(0,0,0,1)');
      x.globalCompositeOperation = 'destination-out'; x.fillStyle = m; x.fillRect(0, 0, 128, 256);
    }
    return c;
  }
  // 虛構品牌直式招牌：NOVA 新星合成
  function brandCanvas() {
    const c = document.createElement('canvas'); c.width = 128; c.height = 512;
    const x = c.getContext('2d');
    x.strokeStyle = '#ffffff'; x.lineWidth = 3; x.strokeRect(10, 10, 108, 492);
    x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'bold 54px "Arial Black", Impact, sans-serif';
    'NOVA'.split('').forEach((ch, i) => x.fillText(ch, 64, 70 + i * 66));
    x.font = 'bold 40px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    '新星合成'.split('').forEach((ch, i) => x.fillText(ch, 64, 340 + i * 42));
    x.font = '14px monospace'; x.fillText('ALWAYS · YOURS', 64, 486);
    return c;
  }

  function createHoloAd(THREE, scene, opts) {
    opts = opts || {};
    const group = new THREE.Group();
    group.name = 'holoAd';
    group.visible = false;
    group.position.set(PLACE.x, PLACE.ground, PLACE.z);
    scene.add(group);
    const fig = new THREE.Group();
    const S = PLACE.height / 1.76;
    fig.scale.setScalar(S);
    fig.position.y = PLACE.height / 2 + 4; // 模型 y 置中 → 腳底貼地（略浮）
    fig.rotation.y = PLACE.yaw;
    group.add(fig);

    const U = {
      uDis: { value: 1 }, uTime: { value: 0 }, uYaw: { value: 0 }, uGlitch: { value: 0 }, uGlitchY: { value: 9 },
      uHead: { value: new THREE.Vector3(0, 0.73, 0) }, uPointSize: { value: 1.6 },
      uInt: { value: 1.6 }, uFlick: { value: 1 }, uFogD: { value: 0.0019 }, uIsPts: { value: 0 },
      uColA: { value: new THREE.Color(0xff2fb4) }, uColB: { value: new THREE.Color(0x35e8ff) }, uFogC: { value: new THREE.Color(0x33355c) },
    };
    const mk = (pts) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: Object.assign({}, U, { uIsPts: { value: pts ? 1 : 0 } }),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const lineMat = mk(false), ptsMat = mk(true);
    let lines = null, pts = null;

    // 地面色光暈＋濕路面倒影（加法、受霧以 fog:true 的 MeshBasicMaterial 處理）
    const poolTex = new THREE.CanvasTexture(glowCanvas('pool'));
    const streakTex = new THREE.CanvasTexture(glowCanvas('streak'));
    const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: 0xb03cff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(260, 300), poolMat);
    pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.6, 30);
    group.add(pool);
    const streakMat = new THREE.MeshBasicMaterial({ map: streakTex, color: 0xff3fc0, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(110, 420), streakMat);
    streak.rotation.x = -Math.PI / 2; streak.position.set(0, 0.8, 230); // 往鏡頭方向拉長
    group.add(streak);
    const brandTex = new THREE.CanvasTexture(brandCanvas());
    const brandMat = new THREE.MeshBasicMaterial({ map: brandTex, color: 0x3fe8ff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const brand = new THREE.Mesh(new THREE.PlaneGeometry(26, 104), brandMat);
    brand.position.set(88, 170, -10); brand.rotation.y = -0.35;
    group.add(brand);

    let geos = {}; // pose → geometry（依畫質分）
    let ready = false, wantLoad = false, lowBuilt = null, disposed = false;
    const seq = { pose: 0, phase: 'in', t: 0, headT: -1, headDir: 0, nextHead: 4 };
    let glitchT = 0, nextGlitch = 3, flick = 1;
    const head = { yaw: 0 };

    function build(low) {
      Object.values(geos).forEach((g) => g.dispose());
      geos = {};
      POSES.forEach((k, i) => { geos[k] = buildGeo(THREE, BA.whiteLines[k], low ? 2 : 1, 101 + i); });
      lowBuilt = low;
      if (!lines) {
        lines = new THREE.LineSegments(geos[POSES[seq.pose]], lineMat);
        pts = new THREE.Points(geos[POSES[seq.pose]], ptsMat);
        lines.frustumCulled = pts.frustumCulled = false;
        fig.add(lines); fig.add(pts);
      }
      setPose(seq.pose);
    }
    function setPose(i) {
      seq.pose = i;
      const k = POSES[i], L = BA.whiteLines[k];
      lines.geometry = geos[k]; pts.geometry = geos[k];
      U.uHead.value.set(L.head[0], L.head[1], L.head[2]);
    }
    function ensure(low) {
      if (ready) { if (lowBuilt !== low) build(low); return; }
      if (wantLoad) return;
      wantLoad = true;
      loadLines((ok) => { if (!ok || disposed) return; build(low); ready = true; });
    }

    const camDir = new THREE.Vector3();
    function update(dt, tSec, st) {
      // st: { active, low, reduced, pulse, fog, camera }
      const on = !!st.active && !disposed;
      if (group.visible !== (on && ready)) group.visible = on && ready;
      if (!on) return;
      ensure(!!st.low);
      if (!ready) return;
      const reduced = !!st.reduced;
      if (st.fog) { U.uFogD.value = st.fog.density; U.uFogC.value.copy(st.fog.color); }
      // 姿態序列
      seq.t += dt;
      if (seq.phase === 'hold' && seq.t > T_HOLD) { seq.phase = 'out'; seq.t = 0; }
      else if (seq.phase === 'out' && seq.t > T_OUT) { setPose((seq.pose + 1) % POSES.length); seq.phase = 'in'; seq.t = 0; }
      else if (seq.phase === 'in' && seq.t > T_IN) { seq.phase = 'hold'; seq.t = 0; seq.nextHead = 3 + Math.random() * 3; }
      const sm = (x) => x * x * (3 - 2 * x);
      const dis = seq.phase === 'hold' ? 0 : seq.phase === 'out' ? sm(Math.min(1, seq.t / T_OUT)) : 1 - sm(Math.min(1, seq.t / T_IN));
      U.uDis.value = reduced ? dis * 0.45 : dis;
      pts.visible = !st.low && U.uDis.value > 0.01;
      // 轉頭：HOLD 中偶爾望向鏡頭（抵銷身體 yaw 與方位角），停留後轉回
      let yawTarget = 0;
      if (seq.phase === 'hold' && seq.t > seq.nextHead && seq.t < seq.nextHead + 4.5) {
        if (st.camera) { camDir.set(st.camera.position.x - PLACE.x, 0, st.camera.position.z - PLACE.z); }
        const az = st.camera ? Math.atan2(camDir.x, camDir.z) : 0;
        yawTarget = Math.max(-0.9, Math.min(0.9, az - PLACE.yaw));
      }
      head.yaw += (yawTarget - head.yaw) * (1 - Math.exp(-dt * 1.6));
      U.uYaw.value = head.yaw;
      // 呼吸般微浮動
      fig.position.y = PLACE.height / 2 + 4 + Math.sin(tSec * 0.5) * 2.5;
      // 閃爍／故障
      glitchT -= dt;
      if (!reduced && !st.low && tSec > nextGlitch) { glitchT = 0.12 + Math.random() * 0.18; nextGlitch = tSec + 2.5 + Math.random() * 5; U.uGlitchY.value = -0.7 + Math.random() * 1.5; }
      const gOn = glitchT > 0;
      U.uGlitch.value = gOn ? (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random()) : 0;
      const target = gOn ? (Math.random() < 0.4 ? 0.35 : 1.15) : (0.92 + (reduced ? 0.02 : 0.08) * Math.sin(tSec * 23.0) * Math.sin(tSec * 3.1));
      flick += (target - flick) * (reduced ? 0.1 : 0.6);
      U.uFlick.value = flick;
      U.uTime.value = reduced ? tSec * 0.5 : tSec;
      U.uInt.value = (st.low ? 2.8 : 2.4) * (1 + (st.pulse || 0) * 0.15);
      // 平面材質關閉內建霧（加法混色下霧色會變成加亮）→ 依相機距離手動套 FogExp2 衰減
      const fd = st.camera ? st.camera.position.distanceTo(group.position) : 700;
      const ff = Math.exp(-Math.pow(U.uFogD.value * fd, 2)) * 3.0;
      const vis = (1 - dis * 0.7) * flick * Math.min(1, ff);
      poolMat.opacity = Math.min(1, 0.9 * vis); streakMat.opacity = Math.min(1, 0.7 * vis);
      const hue = 0.5 + 0.5 * Math.sin(tSec * 0.4);
      poolMat.color.setRGB(0.75 - 0.45 * hue, 0.25 + 0.45 * hue, 1.0);
      brandMat.opacity = Math.min(1, ff) * (0.55 + 0.1 * Math.sin(tSec * 2)) * flick * (seq.phase === 'out' ? 0.4 : 1);
    }

    function dispose() {
      disposed = true; ready = false;
      Object.values(geos).forEach((g) => g.dispose()); geos = {};
      [lineMat, ptsMat, poolMat, streakMat, brandMat].forEach((m) => m.dispose());
      [poolTex, streakTex, brandTex].forEach((t) => t.dispose());
      pool.geometry.dispose(); streak.geometry.dispose(); brand.geometry.dispose();
      scene.remove(group);
    }
    function stats() {
      return { ready, visible: group.visible, pose: POSES[seq.pose], phase: seq.phase, t: +seq.t.toFixed(2), dis: +U.uDis.value.toFixed(3), yaw: +head.yaw.toFixed(3),
        segs: lines ? lines.geometry.attributes.position.count / 2 : 0, low: lowBuilt, pts: !!(pts && pts.visible), glitch: U.uGlitch.value !== 0 };
    }
    // 測試／截圖用：直接跳到某階段
    function force(o) {
      if (!ready) return;
      if (o.pose != null) setPose(POSES.indexOf(o.pose));
      if (o.phase) seq.phase = o.phase;
      if (o.t != null) seq.t = o.t;
      if (o.nextHead != null) seq.nextHead = o.nextHead;
    }
    return { group, update, dispose, stats, force, isReady: () => ready, place: PLACE };
  }

  BA.createHoloAd = createHoloAd;
})(typeof globalThis !== 'undefined' ? globalThis : this);
