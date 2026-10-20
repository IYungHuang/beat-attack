// Beat Attack — 霓虹主題：巨型全息廣告（虛構品牌 NOVA／新星合成）
// 站在街道深處、兩排大樓之間約 10+ 層樓高的半透明人形投影；沿用極白主題的三組線稿（assets/models/figure-*-lines.js，
// 由 tools/build-white-models.mjs 產生），以加法混色的線段＋粒子呈現，洋紅／青色、掃描線、偶發閃爍與水平錯位故障。
// - 姿態輪播：HOLD → 粒子拆解（OUT）→ 換下一姿態並組裝（IN），沿用極白主題的組裝／拆解概念做廣告轉場。
// - 程序化待機動作（模型無骨架）：依高度與距中軸的橫向距離把線稿點分成頭頸／手臂／胸腔／髖腿，
//   在頂點著色器內做重心轉移、呼吸、手臂緩慢外展、頭部側傾／點頭／轉頭；區域權重全為 smoothstep，邊界平滑不撕裂。
// - 第 3 輪（home-polish-r3）：
//   · 修正「髖部／大腿看起來很寬」：原手臂區遮罩下緣延伸到髖下 30cm、橫向門檻只有中軸外 9cm，
//     髖部外緣與大腿被當成手臂繞肩點外展（槓桿 0.5~0.6 → 每側外移 4~5cm，髖寬最多 +12%），
//     加上背面線條與正面線條加法疊加（髖腿是前後表面＋兩腿重疊最多處）在 bloom 門檻上方糊成一團。
//     現在手臂遮罩只在腰線以上、橫向 12~20cm，並依局部法線把背向鏡頭的線條壓暗（深度感、疊加量約減半）。
//   · 整體慢速自轉（約 48 秒一圈，減少動態 120 秒）；轉頭目標依目前身體朝向計算。
//   · 後腦長出飄動髮絲（沿用極白主題 hairOf 頭髮權重找髮根），頭髮線條與髮絲隨頭部轉動，並受世界座標風向吹動。
// - 線條以螢幕空間寬線四邊形繪製（DPR 感知、高斯截面＋亮芯），不依賴泛光也有柔和輝光；粒子取樣 1/3、轉場中段壓亮。
// - 受城市 FogExp2 衰減（加法混色：依霧濃度壓暗，並略染霧色），地面／濕路面有對應色光暈與倒影拉絲。
// - 只在 neon 主題、主選單（非 in-game）、非行動裝置啟用；低畫質只畫一半線條、不畫粒子、亮芯較弱；減少動態：待機幅度 0.3、無故障錯位。
// - 線稿於建立後閒置時預取（延遲 <script>，file:// 可用）；出現時 1.8 秒淡入並從組裝開始；離開 neon 或進入對局即隱藏且不更新。
// 注意：人形為本專案自有 AI 生成模型，不模仿任何電影角色外貌，畫面上不出現任何既有作品的名稱。
(function (root) {
  'use strict';
  const BA = root.BA = root.BA || {};

  const POSES = ['a', 'b', 'c'];
  const SRC = { a: 'assets/models/figure-a-lines.js', b: 'assets/models/figure-b-lines.js', c: 'assets/models/figure-c-lines.js' };
  // 位置：街道深處中央峽谷偏右（繪景層 z=-520／-380 的低矮缺口之後）；x≈116 讓右側巨構（內緣 x≥137）幾乎不遮擋，
  // 仍在左側選單之外；與主看板（x=72,z=-688）部分重疊但在其前方，加法混色疊加不遮字
  const PLACE = { x: 116, z: -615, ground: -60, height: 270, yaw: -0.45 };
  const T_HOLD = 13, T_OUT = 2.4, T_IN = 3.0;
  const SPIN_PERIOD = 48, SPIN_PERIOD_REDUCED = 120; // 自轉一圈秒數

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

  // 身體分區（無骨架）：以頸部帶的中位 x/z 為身體中軸，肩高＝頭心下 0.25、髖高 0
  function bodyFrame(P, head) {
    const xs = [], zs = [];
    for (let i = 0; i < P.length; i += 3) { const y = P[i + 1]; if (y > head[1] - 0.2 && y < head[1] - 0.12) { xs.push(P[i]); zs.push(P[i + 2]); } }
    const med = (a, d) => { if (!a.length) return d; a.sort((p, q) => p - q); return a[a.length >> 1]; };
    return [med(xs, head[0]), med(zs, head[2]), head[1] - 0.25, 0.0];
  }

  // 程序化待機動作（頂點著色器版；JS 版 deformJS 與之逐行對應，供測試驗證）：
  // 區域權重皆為 smoothstep 連續函數 → 邊界平滑混合，不會撕裂。
  const DEFORM_GLSL = [
    'uniform float uMT, uMot, uYaw;',
    'uniform vec3 uHead;',
    'uniform vec4 uBody;',
    'uniform vec3 uWind;', // xy＝模型空間 xz 風向（已扣掉自轉），z＝強度
    'vec2 rot2(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }',
    'vec3 deform(vec3 p, float hair) {',
    '  float t = uMT;',
    // 頭髮：越靠髮尾越柔軟，受風吹（世界座標固定風向）＋細碎飄動；整束跟著頭部轉
    '  if (hair > 0.0) {',
    '    float fl = hair * hair * uMot;',
    '    float gust = 0.65 + 0.35 * sin(t * 0.7 + p.y * 3.0) * sin(t * 0.31 + 1.7);',
    '    vec2 wd = uWind.xy * uWind.z * gust;',
    '    vec2 perp = vec2(-uWind.y, uWind.x);',
    '    float fl1 = sin(t * 2.3 + p.y * 14.0 + p.x * 9.0), fl2 = sin(t * 1.7 + p.z * 11.0 + 2.0);',
    '    p.xz += (wd + perp * fl1 * 0.35 * uWind.z) * 0.06 * fl;',
    '    p.y += (0.012 * fl2 + 0.01 * length(wd)) * fl;',
    '  }',
    '  float hw = max(smoothstep(uHead.y - 0.21, uHead.y - 0.07, p.y), step(0.001, hair));',
    '  float ax = abs(p.x - uBody.x), side = p.x >= uBody.x ? 1.0 : -1.0;',
    // 手臂區：只取腰線（髖上 12~30cm）以上、離中軸 12~20cm 外 → 髖部與大腿不再被當成手臂外展
    '  float aw = smoothstep(0.12, 0.2, ax) * smoothstep(uBody.w + 0.12, uBody.w + 0.3, p.y) * (1.0 - hw);',
    '  float cw = exp(-pow((p.y - (uBody.z - 0.12)) / 0.14, 2.0)) * (1.0 - aw);',
    '  float up = smoothstep(-0.88, uBody.w, p.y);',
    '  float upper = smoothstep(uBody.w, uHead.y, p.y);',
    // 呼吸：胸腔前後左右微擴張、肩線上提（約 5.5 秒一次）
    '  float br = 0.5 + 0.5 * sin(t * 1.15); br = br * br * (3.0 - 2.0 * br);',
    '  p.xz += (p.xz - uBody.xy) * 0.035 * br * cw * uMot;',
    '  p.y += 0.009 * br * smoothstep(uBody.w + 0.1, uBody.z, p.y) * uMot;',
    // 手臂：繞肩點在正面平面緩慢外展／收回，左右相位錯開
    '  float ang = side * (0.045 + 0.04 * sin(t * 0.23 + side * 1.3)) * uMot * aw;',
    '  vec2 piv = vec2(uBody.x + side * 0.11, uBody.z);',
    '  p.xy = piv + rot2(p.xy - piv, ang);',
    // 頭：轉頭（uYaw）＋慢速側傾／點頭，繞頸點旋轉，依 hw 混合
    '  vec3 nk = vec3(uHead.x, uHead.y - 0.13, uHead.z);',
    '  vec3 d = p - nk;',
    '  float yaw = (uYaw + 0.07 * sin(t * 0.15) * uMot) * hw;',
    '  float tilt = (0.05 * sin(t * 0.19) + 0.022 * sin(t * 0.41 + 1.0)) * uMot * hw;',
    '  float nod = 0.03 * sin(t * 0.29 + 2.0) * uMot * hw;',
    '  d.xz = rot2(d.xz, -yaw); d.xy = rot2(d.xy, tilt); d.zy = rot2(d.zy, nod);',
    '  p = nk + d;',
    // 重心轉移：腳底不動、髖部左右擺、上身反向微收；整體極小前後傾
    '  float sw = sin(t * 0.21) * uMot;',
    '  p.x += sw * 0.028 * up - sw * 0.014 * upper;',
    '  p.z += 0.012 * sin(t * 0.17 + 0.7) * uMot * up;',
    '  return p;',
    '}',
  ].join('\n');
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function rot2(x, y, a) { const c = Math.cos(a), s = Math.sin(a); return [c * x - s * y, s * x + c * y]; }
  function deformJS(p, u, hair) {
    let [x, y, z] = p; const t = u.mt, M = u.mot, H = u.head, B = u.body;
    hair = hair || 0;
    if (hair > 0) {
      const W = u.wind || [1, 0, 0], fl = hair * hair * M;
      const gust = 0.65 + 0.35 * Math.sin(t * 0.7 + y * 3) * Math.sin(t * 0.31 + 1.7);
      const wx = W[0] * W[2] * gust, wz = W[1] * W[2] * gust, px = -W[1], pz = W[0];
      const fl1 = Math.sin(t * 2.3 + y * 14 + x * 9), fl2 = Math.sin(t * 1.7 + z * 11 + 2);
      x += (wx + px * fl1 * 0.35 * W[2]) * 0.06 * fl; z += (wz + pz * fl1 * 0.35 * W[2]) * 0.06 * fl;
      y += (0.012 * fl2 + 0.01 * Math.hypot(wx, wz)) * fl;
    }
    const hw = Math.max(ss(H[1] - 0.21, H[1] - 0.07, y), hair > 0.001 ? 1 : 0);
    const ax = Math.abs(x - B[0]), side = x >= B[0] ? 1 : -1;
    const aw = ss(0.12, 0.2, ax) * ss(B[3] + 0.12, B[3] + 0.3, y) * (1 - hw);
    const cw = Math.exp(-Math.pow((y - (B[2] - 0.12)) / 0.14, 2)) * (1 - aw);
    const up = ss(-0.88, B[3], y), upper = ss(B[3], H[1], y);
    let br = 0.5 + 0.5 * Math.sin(t * 1.15); br = br * br * (3 - 2 * br);
    x += (x - B[0]) * 0.035 * br * cw * M; z += (z - B[1]) * 0.035 * br * cw * M;
    y += 0.009 * br * ss(B[3] + 0.1, B[2], y) * M;
    const ang = side * (0.045 + 0.04 * Math.sin(t * 0.23 + side * 1.3)) * M * aw;
    const px = B[0] + side * 0.11, py = B[2];
    [x, y] = rot2(x - px, y - py, ang); x += px; y += py;
    const nk = [H[0], H[1] - 0.13, H[2]];
    let dx = x - nk[0], dy = y - nk[1], dz = z - nk[2];
    const yaw = (u.yaw + 0.07 * Math.sin(t * 0.15) * M) * hw;
    const tilt = (0.05 * Math.sin(t * 0.19) + 0.022 * Math.sin(t * 0.41 + 1)) * M * hw;
    const nod = 0.03 * Math.sin(t * 0.29 + 2) * M * hw;
    [dx, dz] = rot2(dx, dz, -yaw); [dx, dy] = rot2(dx, dy, tilt); [dz, dy] = rot2(dz, dy, nod);
    x = nk[0] + dx; y = nk[1] + dy; z = nk[2] + dz;
    const sw = Math.sin(t * 0.21) * M;
    x += sw * 0.028 * up - sw * 0.014 * upper;
    z += 0.012 * Math.sin(t * 0.17 + 0.7) * M * up;
    return [x, y, z];
  }
  function regionOf(p, head, body) {
    const hw = ss(head[1] - 0.21, head[1] - 0.07, p[1]);
    const aw = ss(0.12, 0.2, Math.abs(p[0] - body[0])) * ss(body[3] + 0.12, body[3] + 0.3, p[1]) * (1 - hw);
    if (hw > 0.5) return 'head';
    if (aw > 0.5) return 'arms';
    return p[1] > body[3] ? 'torso' : 'legs';
  }

  // 頭髮權重（沿用極白主題 bgWhite.js 的 hairOf）：0＝非頭髮，越接近 1 越接近髮尾
  function hairOf(H, x, y, z) {
    const dx = (x - H[0]) / 0.105, dy = (y - H[1]) / 0.13, dz = (z - H[2]) / 0.115;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < 1.08) return 0;
    if (y > H[1] - 0.13 && d < 2.6) return Math.min(1, 0.2 + (d - 1.08) / 1.4);
    const rh = Math.hypot(x - H[0], (z - H[2]) * 0.8);
    if (y < H[1] && y > H[1] - 0.5 && z < H[2] - 0.06 && rh < 0.17) return Math.min(1, 0.25 + (H[1] - y) / 0.55);
    return 0;
  }
  // 飄動髮絲：從後腦／側面的髮絲線（kind 5）取髮根，往下＋略往外長出 8~14 點的折線（模型單位）
  function growStrands(P, len, kind, head, n, r) {
    const roots = [];
    let base = 0;
    for (let li = 0; li < len.length; li++) {
      if ((kind[li] & 7) === 5) for (let j = 0; j < len[li]; j += 2) {
        const v = base + j, x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
        if (y < head[1] + 0.06 && y > head[1] - 0.16 && z < head[2] + 0.02 && Math.hypot(x - head[0], z - head[2]) < 0.16 && hairOf(head, x, y, z) > 0.2) roots.push([x, y, z]);
      }
      base += len[li];
    }
    const out = [];
    if (!roots.length) return out;
    for (let k = 0; k < n; k++) {
      const r0 = roots[Math.floor(r() * roots.length)];
      let ox = r0[0] - head[0], oz = r0[2] - head[2]; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
      const m = 8 + Math.floor(r() * 7), step = 0.018 + r() * 0.012, curl = (r() - 0.5) * 0.5, ph = r() * 6.283;
      let x = r0[0], y = r0[1], z = r0[2], dx = ox * 0.45, dy = -1, dz = oz * 0.45 - 0.2;
      const pts = [];
      for (let j = 0; j < m; j++) {
        pts.push([x, y, z, (j + 1) / m]);
        const dl = Math.hypot(dx, dy, dz); x += dx / dl * step; y += dy / dl * step; z += dz / dl * step;
        // 往下垂（重力）＋輕微捲曲
        dx = dx * 0.8 + Math.sin(ph + j * 0.9) * curl * 0.4; dz = dz * 0.8 + Math.cos(ph + j * 0.9) * curl * 0.4 - 0.05; dy = dy - 0.15;
      }
      out.push(pts);
    }
    return out;
  }
  // 局部法線：每點取半徑 7cm 內鄰點重心，由重心指向該點（肢體／軀幹皆指向外側）→ 供背向鏡頭線條壓暗
  function localNormals(P, nPts, nAlloc) {
    const C = 0.07, map = new Map(), key = (a, b, c) => a + ',' + b + ',' + c;
    for (let i = 0; i < nPts; i++) {
      const k = key(Math.floor(P[i * 3] / C), Math.floor(P[i * 3 + 1] / C), Math.floor(P[i * 3 + 2] / C));
      let l = map.get(k); if (!l) map.set(k, l = []); l.push(i);
    }
    const N = new Float32Array((nAlloc || nPts) * 3);
    for (let i = 0; i < nPts; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], cx = Math.floor(x / C), cy = Math.floor(y / C), cz = Math.floor(z / C);
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const l = map.get(key(cx + a, cy + b, cz + c)); if (!l) continue;
        for (let t = 0; t < l.length; t += 2) { const j = l[t], ddx = P[j * 3] - x, ddy = P[j * 3 + 1] - y, ddz = P[j * 3 + 2] - z; if (ddx * ddx + ddy * ddy + ddz * ddz < C * C) { sx += ddx; sy += ddy; sz += ddz; n++; } }
      }
      if (n < 3) continue;
      // 只取水平分量為主（人體大致直立；垂直分量易受線種分佈影響）
      let nx = -sx / n, ny = -sy / n * 0.3, nz = -sz / n; const l = Math.hypot(nx, ny, nz);
      if (l < 0.004) continue;
      N[i * 3] = nx / l; N[i * 3 + 1] = ny / l; N[i * 3 + 2] = nz / l;
    }
    return N;
  }

  // 線稿 → 螢幕空間寬線四邊形（每段 4 頂點、2 三角形）＋粒子點（取樣 1/ptsEvery）。keepEvery>1：每 N 條折線取 1 條（低畫質）
  // nStrands：額外長出的飄動髮絲數
  function buildGeo(THREE, L, keepEvery, seed, ptsEvery, nStrands) {
    const q = new Int16Array(b64(L.pos)), len0 = new Uint16Array(b64(L.len)), kind0 = new Uint8Array(b64(L.kind));
    const P0 = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) { const k = i % 3; P0[i] = q[i] * L.scale[k] + L.offset[k]; }
    const r = mulberry(seed);
    const strands = growStrands(P0, len0, kind0, L.head, nStrands || 0, mulberry(seed + 7));
    const nOrig = q.length / 3, nTot = nOrig + strands.reduce((t, s) => t + s.length, 0);
    const P = new Float32Array(nTot * 3); P.set(P0);
    const len = new Uint16Array(len0.length + strands.length); len.set(len0);
    const kind = new Uint8Array(len.length); kind.set(kind0);
    const HAIR = new Float32Array(nTot); // 0＝非頭髮；>0＝頭髮柔軟度（髮尾 1）
    for (let i = 0; i < nOrig; i++) { const h = hairOf(L.head, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); HAIR[i] = h > 0 ? Math.max(0.05, h * 0.6) : 0; }
    let v0 = nOrig;
    strands.forEach((st, si) => {
      len[len0.length + si] = st.length; kind[len0.length + si] = 6;
      st.forEach((pt) => { P[v0 * 3] = pt[0]; P[v0 * 3 + 1] = pt[1]; P[v0 * 3 + 2] = pt[2]; HAIR[v0] = 0.25 + 0.75 * pt[3]; v0++; });
    });
    const NRM = localNormals(P, nOrig, nTot);
    // 髮絲法線：由頭心指向外
    for (let i = nOrig; i < nTot; i++) { let nx = P[i * 3] - L.head[0], nz = P[i * 3 + 2] - L.head[2]; const l = Math.hypot(nx, nz) || 1; NRM.set([nx / l, 0, nz / l], i * 3); }
    const R = new Float32Array(nTot * 4); // 每個原始點的散開方向＋錯開種子
    let base = 0;
    for (let li = 0; li < len.length; li++) {
      const ls = r();
      for (let j = 0; j < len[li]; j++) {
        const v = base + j;
        R[v * 4] = P[v * 3] + (r() - 0.5) * 0.6; R[v * 4 + 1] = 0.25 + r() * 0.9; R[v * 4 + 2] = P[v * 3 + 2] + (r() - 0.5) * 0.6; R[v * 4 + 3] = ls * 0.7 + r() * 0.3;
      }
      base += len[li];
    }
    const segA = [];
    let pointIdx = [];
    base = 0;
    for (let li = 0; li < len.length; li++) {
      const m = len[li];
      if (li % keepEvery === 0) {
        const closed = (kind[li] & 8) !== 0, segs = m - 1 + (closed ? 1 : 0);
        for (let j = 0; j < segs; j++) segA.push(base + j, base + ((j + 1) % m));
        if ((kind[li] & 7) !== 6) for (let j = 0; j < m; j += ptsEvery) pointIdx.push(base + j);
      }
      base += m;
    }
    const nSeg = segA.length / 2, nV = nSeg * 4;
    const pa = new Float32Array(nV * 3), pb = new Float32Array(nV * 3), ra = new Float32Array(nV * 4), rb = new Float32Array(nV * 4), cor = new Float32Array(nV * 2);
    const na = new Float32Array(nV * 4), nb = new Float32Array(nV * 4);
    const idx = nV > 65535 ? new Uint32Array(nSeg * 6) : new Uint16Array(nSeg * 6);
    for (let s = 0; s < nSeg; s++) {
      const a = segA[s * 2], b = segA[s * 2 + 1];
      for (let c = 0; c < 4; c++) {
        const o = s * 4 + c;
        for (let k = 0; k < 3; k++) { pa[o * 3 + k] = P[a * 3 + k]; pb[o * 3 + k] = P[b * 3 + k]; na[o * 4 + k] = NRM[a * 3 + k]; nb[o * 4 + k] = NRM[b * 3 + k]; }
        na[o * 4 + 3] = HAIR[a]; nb[o * 4 + 3] = HAIR[b];
        for (let k = 0; k < 4; k++) { ra[o * 4 + k] = R[a * 4 + k]; rb[o * 4 + k] = R[b * 4 + k]; }
        cor[o * 2] = c >> 1; cor[o * 2 + 1] = (c & 1) ? 1 : -1;
      }
      const v = s * 4;
      idx.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], s * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pa, 3));
    g.setAttribute('aB', new THREE.BufferAttribute(pb, 3));
    g.setAttribute('aRnd', new THREE.BufferAttribute(ra, 4));
    g.setAttribute('aRndB', new THREE.BufferAttribute(rb, 4));
    g.setAttribute('aN', new THREE.BufferAttribute(na, 4));
    g.setAttribute('aNB', new THREE.BufferAttribute(nb, 4));
    g.setAttribute('aCorner', new THREE.BufferAttribute(cor, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1.2);
    const np = pointIdx.length, pp = new Float32Array(np * 3), pr = new Float32Array(np * 4), pn = new Float32Array(np * 4);
    pointIdx.forEach((v, i) => { for (let k = 0; k < 3; k++) { pp[i * 3 + k] = P[v * 3 + k]; pn[i * 4 + k] = NRM[v * 3 + k]; } pn[i * 4 + 3] = HAIR[v]; for (let k = 0; k < 4; k++) pr[i * 4 + k] = R[v * 4 + k]; });
    const gp = new THREE.BufferGeometry();
    gp.setAttribute('position', new THREE.BufferAttribute(pp, 3));
    gp.setAttribute('aRnd', new THREE.BufferAttribute(pr, 4));
    gp.setAttribute('aN', new THREE.BufferAttribute(pn, 4));
    gp.boundingSphere = g.boundingSphere.clone();
    const body = bodyFrame(P0, L.head);
    return { lines: g, pts: gp, nSeg, nPts: np, body, P: P0, strands: strands.length, strandP: strands, NRM: NRM.subarray(0, nOrig * 3) };
  }

  // 局部法線（模型空間，n=0 表示未知）→ 觀察空間，與視線夾角決定亮度：正面 1、背面 uBack
  const FACE_GLSL = [
    'uniform float uBack;',
    'float facing(vec3 n, vec3 mv) {',
    '  if (dot(n, n) < 0.01) return mix(uBack, 1.0, 0.6);',
    '  vec3 nv = normalize(normalMatrix * n);',
    '  float f = dot(nv, normalize(-mv));',
    '  return mix(uBack, 1.0, smoothstep(-0.45, 0.25, f));',
    '}',
  ].join('\n');
  // 共用：待機變形 → 拆解／組裝 → 故障錯位
  const COMMON_VS = [
    DEFORM_GLSL,
    'uniform float uDis, uTime, uGlitch, uGlitchY;',
    'vec3 animate(vec3 p0, vec4 rnd, float hair, out float lt) {',
    '  vec3 p = deform(p0, hair);',
    '  float stg = 1.0 - (p0.y + 0.9) / 1.8;',
    '  lt = clamp(uDis * 1.8 - stg * 0.45 - rnd.w * 0.35, 0.0, 1.0);',
    '  float e = lt * lt * (3.0 - 2.0 * lt);',
    '  p += vec3(rnd.x * 0.9, rnd.y * 0.8, rnd.z * 0.9) * e + vec3(sin(uTime * 0.9 + rnd.w * 40.0), 0.0, cos(uTime * 0.8 + rnd.w * 30.0)) * 0.04 * e;',
    '  float band = 1.0 - smoothstep(0.0, 0.035, abs(p.y - uGlitchY));',
    '  p.x += uGlitch * band * 0.07;',
    '  return p;',
    '}',
  ].join('\n');
  // 寬線：兩端點各自變形後投影到螢幕，沿螢幕法線外擴 uWidth（裝置像素，已乘 DPR）
  const VS_LINE = [
    COMMON_VS,
    'attribute vec3 aB; attribute vec4 aRndB, aRnd, aN, aNB; attribute vec2 aCorner;',
    'uniform vec2 uRes; uniform float uWidth;',
    'varying float vFade, vY, vDepth, vSeed, vSide, vLen, vFace, vHair;',
    FACE_GLSL,
    'void main() {',
    '  float la, lb;',
    '  vec3 a = animate(position, aRnd, aN.w, la), b = animate(aB, aRndB, aNB.w, lb);',
    '  vec4 mvA = modelViewMatrix * vec4(a, 1.0), mvB = modelViewMatrix * vec4(b, 1.0);',
    '  vec4 cA = projectionMatrix * mvA, cB = projectionMatrix * mvB;',
    '  vec2 sA = cA.xy / cA.w * uRes, sB = cB.xy / cB.w * uRes;',
    '  vec2 dir = sB - sA; float dl = length(dir); dir = dl > 1e-4 ? dir / dl : vec2(1.0, 0.0);',
    '  vec2 nrm = vec2(-dir.y, dir.x);',
    '  bool isB = aCorner.x > 0.5;',
    '  vec4 c = isB ? cB : cA;',
    // 兩端各延伸半個寬度，讓相鄰線段接縫處不留缺口
    '  vec2 off = (nrm * aCorner.y + dir * (isB ? 0.5 : -0.5)) * uWidth;',
    '  c.xy += off / uRes * c.w;',
    '  gl_Position = c;',
    '  float lt = isB ? lb : la;',
    '  vFade = 1.0 - lt; vY = isB ? b.y : a.y; vSeed = isB ? aRndB.w : aRnd.w; vSide = aCorner.y;',
    '  vDepth = -(isB ? mvB.z : mvA.z);',
    '  vec4 nn = isB ? aNB : aN;',
    '  vFace = facing(nn.xyz, isB ? mvB.xyz : mvA.xyz); vHair = nn.w;',
    // 極短（側視重疊）線段降亮，避免密集處疊成白塊
    '  vLen = smoothstep(0.3, 2.5, dl);',
    '}',
  ].join('\n');
  const VS_PTS = [
    COMMON_VS,
    'attribute vec4 aRnd, aN;',
    'uniform float uPointSize;',
    'varying float vFade, vY, vDepth, vSeed, vSide, vLen, vFace, vHair;',
    FACE_GLSL,
    'void main() {',
    '  float lt; vec3 p = animate(position, aRnd, aN.w, lt);',
    '  vFade = 1.0 - lt; vY = p.y; vSeed = aRnd.w; vSide = 0.0; vLen = 1.0; vHair = aN.w;',
    '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
    '  vFace = facing(aN.xyz, mv.xyz);',
    '  vDepth = -mv.z;',
    '  gl_Position = projectionMatrix * mv;',
    '  gl_PointSize = uPointSize * (0.6 + aRnd.w) * clamp(600.0 / vDepth, 0.5, 2.0);',
    '}',
  ].join('\n');
  const FS = [
    'uniform float uTime, uInt, uFlick, uFogD, uIsPts, uCore;',
    'uniform vec3 uColA, uColB, uFogC;',
    'varying float vFade, vY, vDepth, vSeed, vSide, vLen, vFace, vHair;',
    'void main() {',
    '  float prof;',
    '  if (uIsPts > 0.5) { vec2 q = gl_PointCoord - 0.5; float r2 = dot(q, q); if (r2 > 0.25) discard; prof = exp(-r2 * 14.0); }',
    // 線截面：高斯光暈＋細亮芯 → 沒有泛光（低畫質）也有柔和輝光
    '  else { float s = abs(vSide); prof = (exp(-s * s * 3.2) * 0.75 + exp(-s * s * 18.0) * uCore) * (0.35 + 0.65 * vLen); }',
    '  float g = clamp(vY * 0.55 + 0.5 + 0.18 * sin(uTime * 0.4 + vY * 3.0), 0.0, 1.0);',
    '  vec3 col = mix(uColA, uColB, g);',
    '  col = mix(col, vec3(1.0), 0.05 * prof * prof);',
    '  float scan = 0.7 + 0.3 * sin(vY * 260.0 - uTime * 5.0);',
    '  float sweep = exp(-pow((fract(vY * 0.35 - uTime * 0.12) - 0.5) * 18.0, 2.0)) * 0.6;',
    // 粒子：轉場中段最亮處也壓低，避免一團白
    '  float alpha = uIsPts > 0.5 ? (1.0 - vFade) * vFade * 0.9 + 0.03 : vFade * vFade;',
    '  float f = exp(-pow(uFogD * vDepth, 2.0));',
    // 背向鏡頭的線條壓暗（前後表面不再等亮疊加 → 髖腿不糊成實心一團、保有體積感）；髮絲略淡
    '  vec3 c = col * (scan + sweep) * uInt * uFlick * alpha * prof * vFace * (vHair > 0.0 ? 0.85 : 1.0);',
    '  c = c * f + uFogC * (1.0 - f) * 0.06 * uInt * alpha * prof;',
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
    const renderer = opts.renderer || null;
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
      uMT: { value: 0 }, uMot: { value: 1 }, uBody: { value: new THREE.Vector4(0, 0, 0.48, 0) },
      uHead: { value: new THREE.Vector3(0, 0.73, 0) }, uPointSize: { value: 1.3 },
      uInt: { value: 1.2 }, uFlick: { value: 1 }, uFogD: { value: 0.0019 }, uCore: { value: 0.9 },
      uRes: { value: new THREE.Vector2(640, 400) }, uWidth: { value: 3 },
      uBack: { value: 0.32 }, uWind: { value: new THREE.Vector3(1, 0, 0.6) },
      uColA: { value: new THREE.Color(0xff2fb4) }, uColB: { value: new THREE.Color(0x35e8ff) }, uFogC: { value: new THREE.Color(0x33355c) },
    };
    const mk = (isPts) => new THREE.ShaderMaterial({ vertexShader: isPts ? VS_PTS : VS_LINE, fragmentShader: FS,
      uniforms: Object.assign({}, U, { uIsPts: { value: isPts ? 1 : 0 } }),
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
    const lineMat = mk(false), ptsMat = mk(true);
    let lines = null, pts = null;

    // 地面色光暈＋濕路面倒影（加法；霧以手動係數處理）
    const poolTex = new THREE.CanvasTexture(glowCanvas('pool'));
    const streakTex = new THREE.CanvasTexture(glowCanvas('streak'));
    const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: 0xb03cff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(240, 280), poolMat);
    pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.6, 30);
    group.add(pool);
    const streakMat = new THREE.MeshBasicMaterial({ map: streakTex, color: 0xff3fc0, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(100, 400), streakMat);
    streak.rotation.x = -Math.PI / 2; streak.position.set(0, 0.8, 220); // 往鏡頭方向拉長
    group.add(streak);
    const brandTex = new THREE.CanvasTexture(brandCanvas());
    const brandMat = new THREE.MeshBasicMaterial({ map: brandTex, color: 0x3fe8ff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const brand = new THREE.Mesh(new THREE.PlaneGeometry(24, 96), brandMat);
    brand.position.set(-66, 236, -30); brand.rotation.y = -0.2;
    group.add(brand);

    let geos = {}; // pose → { lines, pts, body, ... }（依畫質分）
    let ready = false, wantLoad = false, lowBuilt = null, disposed = false;
    const seq = { pose: 0, phase: 'in', t: 0, headT: -1, headDir: 0, nextHead: 4 };
    let glitchT = 0, nextGlitch = 3, flick = 1, appear = 0, hiddenFor = 99, motT = 0;
    const spin = { a: 0, hold: false }; // 自轉角（弧度，累加）；hold：截圖用暫停
    const WIND_W = 0.4; // 世界座標風向（xz 平面角度：往 +x 略偏向鏡頭吹）
    const head = { yaw: 0, v: 0 };

    function build(low) {
      Object.values(geos).forEach((g) => { g.lines.dispose(); g.pts.dispose(); });
      geos = {};
      POSES.forEach((k, i) => { geos[k] = buildGeo(THREE, BA.whiteLines[k], low ? 2 : 1, 101 + i, low ? 6 : 3, low ? 70 : 150); });
      lowBuilt = low;
      if (!lines) {
        lines = new THREE.Mesh(geos[POSES[seq.pose]].lines, lineMat);
        pts = new THREE.Points(geos[POSES[seq.pose]].pts, ptsMat);
        lines.frustumCulled = pts.frustumCulled = false;
        fig.add(lines); fig.add(pts);
      }
      setPose(seq.pose);
    }
    function setPose(i) {
      seq.pose = i;
      const k = POSES[i], L = BA.whiteLines[k], G = geos[k];
      lines.geometry = G.lines; pts.geometry = G.pts;
      U.uHead.value.set(L.head[0], L.head[1], L.head[2]);
      U.uBody.value.set(G.body[0], G.body[1], G.body[2], G.body[3]);
    }
    function load(cb) {
      if (wantLoad) { if (cb) loadLines(cb); return; }
      wantLoad = true;
      loadLines((ok) => { if (cb) cb(ok); });
    }
    function ensure(low) {
      if (ready) { if (lowBuilt !== low) build(low); return; }
      if (ensure.pending) return;
      ensure.pending = true;
      load((ok) => { ensure.pending = false; if (!ok || disposed) { wantLoad = false; return; } build(low); ready = true; });
    }
    // 預取：建立後於瀏覽器閒置時就載入 ~400KB 線稿（不建 GPU 資源），切到 neon 時即可立即組裝
    const idle = root.requestIdleCallback ? (f) => root.requestIdleCallback(f, { timeout: 2500 }) : (f) => setTimeout(f, 200);
    const preT = opts.preload === false ? null : setTimeout(() => idle(() => { if (!disposed) load(null); }), opts.preloadDelay != null ? opts.preloadDelay : 800);

    const camDir = new THREE.Vector3();
    const res = new THREE.Vector2();
    function update(dt, tSec, st) {
      // st: { active, low, reduced, pulse, fog, camera }
      const on = !!st.active && !disposed;
      if (!on) { hiddenFor += dt; if (group.visible) group.visible = false; return; }
      ensure(!!st.low);
      if (!ready) { if (group.visible) group.visible = false; return; }
      if (!group.visible) {
        group.visible = true;
        // 首次出現或離開超過 2 秒：淡入並從粒子組裝開始
        if (hiddenFor > 2) { appear = 0; seq.phase = 'in'; seq.t = 0; }
      }
      hiddenFor = 0;
      appear = Math.min(1, appear + dt / 1.8);
      const reduced = !!st.reduced, low = !!st.low;
      if (st.fog) { U.uFogD.value = st.fog.density; U.uFogC.value.copy(st.fog.color); }
      // 寬線像素寬度（裝置像素，依 DPR 放大）
      const pr = renderer ? renderer.getPixelRatio() : (root.devicePixelRatio || 1);
      if (renderer) { renderer.getDrawingBufferSize(res); U.uRes.value.set(res.x / 2, res.y / 2); }
      U.uWidth.value = (low ? 2.4 : 2.2) * pr;
      U.uCore.value = low ? 0.5 : 0.8;
      // 姿態序列
      seq.t += dt;
      if (seq.phase === 'hold' && seq.t > T_HOLD) { seq.phase = 'out'; seq.t = 0; }
      else if (seq.phase === 'out' && seq.t > T_OUT) { setPose((seq.pose + 1) % POSES.length); seq.phase = 'in'; seq.t = 0; }
      else if (seq.phase === 'in' && seq.t > T_IN) { seq.phase = 'hold'; seq.t = 0; seq.nextHead = 3 + Math.random() * 3; }
      const sm = (x) => x * x * (3 - 2 * x);
      const dis = seq.phase === 'hold' ? 0 : seq.phase === 'out' ? sm(Math.min(1, seq.t / T_OUT)) : 1 - sm(Math.min(1, seq.t / T_IN));
      U.uDis.value = reduced ? dis * 0.45 : dis;
      pts.visible = !low && U.uDis.value > 0.01;
      // 待機動作：減少動態時幅度 0.3、時間放慢
      U.uMot.value = reduced ? 0.3 : 1;
      motT += dt * (reduced ? 0.6 : 1);
      U.uMT.value = motT;
      // 慢速自轉（轉台）：約 48 秒一圈；減少動態 120 秒一圈
      if (!spin.hold) spin.a += dt * Math.PI * 2 / (reduced ? SPIN_PERIOD_REDUCED : SPIN_PERIOD);
      if (spin.a > Math.PI * 2) spin.a -= Math.PI * 2;
      const figYaw = PLACE.yaw + spin.a;
      fig.rotation.y = figYaw;
      // 風：世界座標固定 → 換算到模型空間（扣掉自轉），強度緩慢起伏
      const wl = WIND_W + figYaw;
      U.uWind.value.set(Math.cos(wl), Math.sin(wl), (reduced ? 0.3 : 1) * (0.55 + 0.25 * Math.sin(tSec * 0.13)));
      // 轉頭：HOLD 中偶爾望向鏡頭；臨界阻尼彈簧（無突兀起步／急停）
      let yawTarget = 0;
      if (seq.phase === 'hold' && seq.t > seq.nextHead && seq.t < seq.nextHead + 5) {
        if (st.camera) { camDir.set(st.camera.position.x - PLACE.x, 0, st.camera.position.z - PLACE.z); }
        const az = st.camera ? Math.atan2(camDir.x, camDir.z) : 0;
        // 依「目前」身體朝向（含自轉）計算；鏡頭在身後（夾角 > 1.3）就不硬轉頭
        let rel = az - figYaw; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
        yawTarget = Math.abs(rel) < 1.3 ? Math.max(-0.75, Math.min(0.75, rel)) * (reduced ? 0.5 : 1) : 0;
      }
      const w0 = reduced ? 1.2 : 1.8, h = Math.min(dt, 0.05);
      head.v += (w0 * w0 * (yawTarget - head.yaw) - 2 * w0 * head.v) * h;
      head.yaw += head.v * h;
      U.uYaw.value = head.yaw;
      // 整體極微浮動
      fig.position.y = PLACE.height / 2 + 4 + Math.sin(tSec * 0.5) * (reduced ? 0.8 : 2.0);
      // 閃爍／故障
      glitchT -= dt;
      if (!reduced && !low && tSec > nextGlitch) { glitchT = 0.12 + Math.random() * 0.18; nextGlitch = tSec + 3 + Math.random() * 6; U.uGlitchY.value = -0.7 + Math.random() * 1.5; }
      const gOn = glitchT > 0;
      U.uGlitch.value = gOn ? (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random()) : 0;
      const target = gOn ? (Math.random() < 0.4 ? 0.45 : 1.1) : (0.93 + (reduced ? 0.02 : 0.06) * Math.sin(tSec * 23.0) * Math.sin(tSec * 3.1));
      flick += (target - flick) * (reduced ? 0.1 : 0.5);
      U.uFlick.value = flick;
      U.uTime.value = reduced ? tSec * 0.5 : tSec;
      const ap = sm(appear);
      U.uInt.value = (low ? 0.55 : 0.48) * (1 + (st.pulse || 0) * 0.12) * ap;
      // 平面材質關閉內建霧（加法混色下霧色會變成加亮）→ 依相機距離手動套 FogExp2 衰減
      const fd = st.camera ? st.camera.position.distanceTo(group.position) : 700;
      const ff = Math.exp(-Math.pow(U.uFogD.value * fd, 2)) * 3.0;
      const vis = (1 - dis * 0.7) * flick * Math.min(1, ff) * ap;
      poolMat.opacity = Math.min(1, 0.85 * vis); streakMat.opacity = Math.min(1, 0.6 * vis);
      const hue = 0.5 + 0.5 * Math.sin(tSec * 0.4);
      poolMat.color.setRGB(0.75 - 0.45 * hue, 0.25 + 0.45 * hue, 1.0);
      brandMat.opacity = Math.min(1, ff) * ap * (0.55 + 0.1 * Math.sin(tSec * 2)) * flick * (seq.phase === 'out' ? 0.4 : 1);
    }

    function dispose() {
      disposed = true; ready = false;
      if (preT) clearTimeout(preT);
      Object.values(geos).forEach((g) => { g.lines.dispose(); g.pts.dispose(); }); geos = {};
      [lineMat, ptsMat, poolMat, streakMat, brandMat].forEach((m) => m.dispose());
      [poolTex, streakTex, brandTex].forEach((t) => t.dispose());
      pool.geometry.dispose(); streak.geometry.dispose(); brand.geometry.dispose();
      scene.remove(group);
    }
    function stats() {
      const G = ready && geos[POSES[seq.pose]];
      return { ready, loaded: POSES.every((k) => BA.whiteLines && BA.whiteLines[k]), visible: group.visible, pose: POSES[seq.pose], phase: seq.phase, t: +seq.t.toFixed(2),
        dis: +U.uDis.value.toFixed(3), yaw: +head.yaw.toFixed(3), mot: U.uMot.value, mt: +motT.toFixed(2), appear: +appear.toFixed(2),
        segs: G ? G.nSeg : 0, nPts: G ? G.nPts : 0, strands: G ? G.strands : 0, spin: +spin.a.toFixed(3), spinHold: spin.hold, width: +U.uWidth.value.toFixed(2), low: lowBuilt, pts: !!(pts && pts.visible), glitch: U.uGlitch.value !== 0 };
    }
    // 測試用：以 JS 版變形計算目前姿態各區域的位移（模型單位）；opt.t 指定時間、opt.mot 指定幅度
    function probe(opt) {
      opt = opt || {};
      if (!ready) return null;
      const k = POSES[seq.pose], G = geos[k], L = BA.whiteLines[k];
      const u = { mt: opt.t != null ? opt.t : motT, mot: opt.mot != null ? opt.mot : U.uMot.value, yaw: opt.yaw != null ? opt.yaw : head.yaw, head: L.head, body: G.body };
      const P = G.P, acc = {}, cnt = {}; let maxJump = 0;
      let prev = null, prevD = null;
      for (let i = 0; i < P.length; i += 3 * 7) {
        const p = [P[i], P[i + 1], P[i + 2]], q = deformJS(p, u);
        const dd = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
        const r = regionOf(p, L.head, G.body);
        acc[r] = (acc[r] || 0) + dd; cnt[r] = (cnt[r] || 0) + 1;
        if (opt.feet && p[1] < -0.84) maxJump = Math.max(maxJump, dd);
        prev = p; prevD = q;
      }
      // 平滑度：沿 y 細掃中軸附近與手臂區的位移梯度（相鄰 0.005 單位的位移差上限 → 無撕裂）
      let grad = 0;
      for (const x of [G.body[0], G.body[0] + 0.12, G.body[0] + 0.2, G.body[0] - 0.15]) {
        let last = null;
        for (let y = -0.88; y <= 0.88; y += 0.005) {
          const p = [x, y, G.body[1]], q = deformJS(p, u), d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
          if (last) grad = Math.max(grad, Math.hypot(d[0] - last[0], d[1] - last[1], d[2] - last[2]));
          last = d;
        }
      }
      const mean = {}; Object.keys(acc).forEach((r) => { mean[r] = +(acc[r] / cnt[r]).toFixed(5); });
      return { mean, count: cnt, feet: +maxJump.toFixed(5), grad: +grad.toFixed(5) };
    }
    // 測試／截圖用：直接跳到某階段
    function force(o) {
      if (!ready) return;
      if (o.pose != null) setPose(POSES.indexOf(o.pose));
      if (o.phase) seq.phase = o.phase;
      if (o.t != null) seq.t = o.t;
      if (o.nextHead != null) seq.nextHead = o.nextHead;
      if (o.appear != null) appear = o.appear;
      if (o.glitchOff) nextGlitch = 1e9;
      if (o.spin != null) spin.a = o.spin;
      if (o.spinHold != null) spin.hold = !!o.spinHold;
      if (o.mt != null) motT = o.mt;
    }
    return { group, update, dispose, stats, force, probe, isReady: () => ready, place: PLACE };
  }

  BA.createHoloAd = createHoloAd;
  BA.holoDeform = deformJS;
  BA.holoInternals = { hairOf, growStrands, regionOf, bodyFrame, SPIN_PERIOD, SPIN_PERIOD_REDUCED };
})(typeof globalThis !== 'undefined' ? globalThis : this);
