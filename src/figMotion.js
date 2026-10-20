// Beat Attack — 人形線稿共用動態（霓虹全息廣告 holoAd.js 與極白主題 bgWhite.js 共用）
// - hairOf：頭髮權重（0＝非頭髮，越接近 1 越接近髮尾）
// - growStrands：從後腦／側面髮絲線（kind 5）取髮根，長出受重力下垂、輕微捲曲的飄動髮絲折線
// - spring：臨界阻尼彈簧（轉頭用，無突兀起步／急停）
// - headTurn（GLSL＋JS 逐行對應）：繞頸點的轉頭（yaw）＋微抬頭（pitch）；區域遮罩只含頭頸，
//   y 方向以頸點上下 smoothstep 漸入、水平方向離頭部中軸 16~30cm 漸出 → 肩、手、胸、髖腿位移恆為 0，邊界連續不撕裂。
//   垂到背上的頭髮不跟著轉（物理上也是留在背上），跨過頸線的髮絲平滑彎曲。
(function (root) {
  'use strict';
  const BA = root.BA = root.BA || {};
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const hx = (H) => (Array.isArray(H) || ArrayBuffer.isView(H) ? H : [H.x, H.y, H.z]);

  function hairOf(H, x, y, z) {
    H = hx(H);
    const dx = (x - H[0]) / 0.105, dy = (y - H[1]) / 0.13, dz = (z - H[2]) / 0.115;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < 1.08) return 0;
    if (y > H[1] - 0.13 && d < 2.6) return Math.min(1, 0.2 + (d - 1.08) / 1.4);
    const rh = Math.hypot(x - H[0], (z - H[2]) * 0.8);
    if (y < H[1] && y > H[1] - 0.5 && z < H[2] - 0.06 && rh < 0.17) return Math.min(1, 0.25 + (H[1] - y) / 0.55);
    return 0;
  }

  // 髮根：kind 5 的髮絲線上、頭頂到耳下、後半頭
  function hairRoots(P, len, kind, head) {
    head = hx(head);
    const roots = [];
    let base = 0;
    for (let li = 0; li < len.length; li++) {
      if ((kind[li] & 7) === 5) for (let j = 0; j < len[li]; j += 2) {
        const v = base + j, x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
        if (y < head[1] + 0.06 && y > head[1] - 0.16 && z < head[2] + 0.02 && Math.hypot(x - head[0], z - head[2]) < 0.16 && hairOf(head, x, y, z) > 0.2) roots.push([x, y, z]);
      }
      base += len[li];
    }
    return roots;
  }
  // opt.m：固定點數（預設 8~14 隨機）；opt.lenMul：長度倍率；opt.spread：往外張開量
  function growStrands(P, len, kind, head, n, r, opt) {
    opt = opt || {};
    head = hx(head);
    const roots = hairRoots(P, len, kind, head);
    const out = [];
    if (!roots.length) return out;
    const lm = opt.lenMul || 1, sp = opt.spread != null ? opt.spread : 0.45;
    for (let k = 0; k < n; k++) {
      const r0 = roots[Math.floor(r() * roots.length)];
      let ox = r0[0] - head[0], oz = r0[2] - head[2]; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
      const m = opt.m || (8 + Math.floor(r() * 7)), step = (0.018 + r() * 0.012) * lm * (opt.m ? 11 / opt.m : 1), curl = (r() - 0.5) * 0.5, ph = r() * 6.283;
      let x = r0[0], y = r0[1], z = r0[2], dx = ox * sp, dy = -1, dz = oz * sp - 0.2;
      const pts = [];
      for (let j = 0; j < m; j++) {
        pts.push([x, y, z, (j + 1) / m]);
        const dl = Math.hypot(dx, dy, dz); x += dx / dl * step; y += dy / dl * step; z += dz / dl * step;
        dx = dx * 0.8 + Math.sin(ph + j * 0.9) * curl * 0.4; dz = dz * 0.8 + Math.cos(ph + j * 0.9) * curl * 0.4 - 0.05; dy = dy - 0.15;
      }
      out.push(pts);
    }
    return out;
  }

  // 臨界阻尼彈簧：s = { x, v }；w0 越小越慢；dt 上限 50ms（分頁切回不暴衝）
  function spring(s, target, w0, dt) {
    const h = Math.min(Math.max(dt, 0), 0.05);
    s.v += (w0 * w0 * (target - s.x) - 2 * w0 * s.v) * h;
    s.x += s.v * h;
    return s.x;
  }

  // 頭頸遮罩：H＝頭部中心（頸點＝H.y−0.13）
  const NECK = 0.13, MY0 = -0.08, MY1 = 0.06, MR0 = 0.16, MR1 = 0.3;
  function headMask(x, y, z, H) {
    H = hx(H);
    const pv = H[1] - NECK;
    return ss(pv + MY0, pv + MY1, y) * (1 - ss(MR0, MR1, Math.hypot(x - H[0], z - H[2])));
  }
  // a＝[yaw, pitch]（弧度）；m 省略時依位置計算遮罩。先 pitch（繞 x）再 yaw（繞 y，正值讓 +z 臉朝 +x）
  function headTurn(p, H, a, m) {
    H = hx(H);
    if (m == null) m = headMask(p[0], p[1], p[2], H);
    if (!(m > 0)) return [p[0], p[1], p[2]];
    const px = H[0], py = H[1] - NECK, pz = H[2];
    let dx = p[0] - px, dy = p[1] - py, dz = p[2] - pz;
    const b = a[1] * m, cb = Math.cos(b), sb = Math.sin(b);
    const y1 = dy * cb + dz * sb, z1 = -dy * sb + dz * cb; dy = y1; dz = z1;
    const g = a[0] * m, cg = Math.cos(g), sg = Math.sin(g);
    const x2 = dx * cg + dz * sg, z2 = -dx * sg + dz * cg; dx = x2; dz = z2;
    return [px + dx, py + dy, pz + dz];
  }
  const HEADTURN_GLSL = [
    'float fmHeadMask(vec3 p, vec3 H) {',
    '  float pv = H.y - ' + NECK.toFixed(3) + ';',
    '  return smoothstep(pv + (' + MY0.toFixed(3) + '), pv + ' + MY1.toFixed(3) + ', p.y) * (1.0 - smoothstep(' + MR0.toFixed(3) + ', ' + MR1.toFixed(3) + ', length(p.xz - H.xz)));',
    '}',
    'vec3 fmTurnM(vec3 p, vec3 H, vec2 a, float m) {',
    '  vec3 pv = vec3(H.x, H.y - ' + NECK.toFixed(3) + ', H.z), d = p - pv;',
    '  float b = a.y * m, cb = cos(b), sb = sin(b);',
    '  d.yz = vec2(d.y * cb + d.z * sb, -d.y * sb + d.z * cb);',
    '  float g = a.x * m, cg = cos(g), sg = sin(g);',
    '  d.xz = vec2(d.x * cg + d.z * sg, -d.x * sg + d.z * cg);',
    '  return pv + d;',
    '}',
    'vec3 fmTurn(vec3 p, vec3 H, vec2 a) { return fmTurnM(p, H, a, fmHeadMask(p, H)); }',
    // 方向向量（法線／切線）：同一旋轉、不含平移
    'vec3 fmTurnDir(vec3 n, vec3 p, vec3 H, vec2 a) { vec3 pv = vec3(H.x, H.y - ' + NECK.toFixed(3) + ', H.z); return fmTurnM(pv + n, H, a, fmHeadMask(p, H)) - pv; }',
  ].join('\n');

  BA.figMotion = { hairOf, hairRoots, growStrands, spring, headMask, headTurn, HEADTURN_GLSL, NECK };
})(typeof globalThis !== 'undefined' ? globalThis : this);
