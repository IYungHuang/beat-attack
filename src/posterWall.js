// W31 地球海報牆：有重量的 3D 紙。平常幾乎靜止，每陣風隨機掀起不同位置，偶爾被駭一下；有摺痕，影子跟著紙動。純畫面。
// DOM 按鈕仍在原位負責點擊、鍵盤與版面（含牌組展開的動畫），這裡每幀照它們的位置畫紙。
(function () {
  const BA = (globalThis.BA = globalThis.BA || {});
  const NOISE = `
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p) { float a = .5, v = 0.0; for (int i = 0; i < 4; i++) { v += a * vn(p); p = p * 2.07 + 7.3; a *= .5; } return v; }`;
  // 紙面形變（單位：像素）。v＝1 是上緣。
  // 紙不是布：每個動作都只沿一條直線摺或彎（可展曲面），不會起皺。平常幾乎靜止，每陣風隨機挑一個動作與強度。
  const SHAPE = `
    uniform float uT, uPhase, uHover, uAmp, uRoll; uniform vec2 uSize;
    float pulse(float x) { return smoothstep(0.0, .045, x) * exp(-x * 8.5) * (1.0 + .22 * sin(x * 42.0) * exp(-x * 6.0)); } // 掀起快，回落慢，帶一點彈性
    float rnd(float n) { return fract(sin(n * 12.9898 + uPhase * 78.233) * 43758.5453); }
    // 動作 k 的摺起量（0～1），fold＝1 是硬摺線、0 是整片彎
    float gesture(float k, vec2 q, out float fold) {
      float u = q.x, v = q.y;
      fold = 1.0;
      if (k < 1.0) return max(u - v - .38, 0.0) / .62;              // 右下角翹起
      if (k < 2.0) return max(.62 - u - v, 0.0) / .62;              // 左下角翹起
      if (k < 3.0) return max(.34 - v, 0.0) / .34;                  // 沿舊折線，下半截掀開
      if (k < 4.0) return max(u + v - 1.55, 0.0) / .45;             // 膠帶鬆了：右上角彈起
      if (k < 5.0) return max(v - u - .55, 0.0) / .45;              // 膠帶鬆了：左上角彈起
      fold = 0.0;
      if (k < 6.0) return max(.75 - v, 0.0) / .75;                  // 下緣整片揚起
      if (k < 7.0) return max(u - .5, 0.0) / .5 * pow(1.0 - v * .6, .7); // 右側掀起
      return max(.5 - u, 0.0) / .5 * pow(1.0 - v * .6, .7);         // 左側掀起
    }
    vec3 sheet(vec2 q) {
      if (uRoll > 0.001) {
        float roll = clamp(uRoll, 0.0, 1.0);
        float flatX = (q.x - .5) * uSize.x;
        float flatY = (q.y - .5) * uSize.y;
        float rBase = max(13.0, min(uSize.x, uSize.y) * .085);
        float theta = (q.x - .5) * roll * 11.2;
        float rSpiral = rBase + (q.x - .5) * 4.2 * roll;
        vec3 cyl = vec3(sin(theta) * rSpiral, flatY * mix(1.0, .46, roll), (1.0 - cos(theta)) * rSpiral);
        return mix(vec3(flatX, flatY, 0.0), cyl, smoothstep(0.0, 1.0, roll));
      }
      float t = uT + uPhase * 3.1, period = 5.5 + 3.5 * fract(uPhase * .37);
      float n = floor(t / period), cycle = fract(t / period);
      float k = floor(rnd(n) * 8.0), strength = .4 + .6 * rnd(n + 31.0);
      float fold, d = gesture(k, q, fold);
      float e = fold > .5 ? d : d * d;
      float g = pulse(cycle) * strength;
      // 紙角在最高點細顫
      float z = uAmp * 3.4 * g * e * (1.0 + .05 * g * sin(uT * 58.0 + uPhase));
      // 滑鼠移上去：下緣揚起
      float hf, hd = gesture(5.0, q, hf);
      z += uAmp * 1.5 * uHover * hd * hd;
      // 平常只有極輕的呼吸
      z += uAmp * .05 * sin(uT * .31 + uPhase) * hd * hd;
      return vec3((q.x - .5) * uSize.x, (q.y - .5) * uSize.y + z * .05 * (q.y < .5 ? 1.0 : -1.0) * e, z); // 紙彎起來會變短
    }`;
  const PAPER_V = `${SHAPE}
    varying vec2 vUv; varying vec3 vN; varying float vZ; varying vec2 vWorldXY;
    void main() {
      vUv = uv; vec3 p = sheet(uv); float e = .012;
      vec3 du = sheet(uv + vec2(e, 0.0)) - sheet(uv - vec2(e, 0.0)), dv = sheet(uv + vec2(0.0, e)) - sheet(uv - vec2(0.0, e));
      vN = normalize(cross(du, dv)); vZ = p.z;
      vec4 wp = modelMatrix * vec4(p.xy, 0.0, 1.0);
      vWorldXY = wp.xy;
      // 翹起的部分離鏡頭近，略微放大
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p.xy * (1.0 + p.z * .0011), 0.0, 1.0);
    }`;
  const PAPER_F = `${NOISE}
    uniform sampler2D tMap; uniform float uGray, uSeed, uT, uPhase, uAmp, uClip, uAlpha; uniform vec2 uMouth, uAxis;
    varying vec2 vUv; varying vec3 vN; varying float vZ; varying vec2 vWorldXY;
    void main() {
      if (uAlpha < .01) discard;
      if (uClip > .5 && dot(vWorldXY - uMouth, uAxis) < 0.0) discard;
      // 偶爾被駭：幾條水平切片錯位、分色，閃一下就回復（每張海報約 45～80 秒一次）
      vec2 tuv = vUv; float hack = 0.0, band = 0.0;
      if (uAmp > 0.0) {
        float gp = 45.0 + 35.0 * fract(uPhase * .71), gc = fract((uT + uPhase * 7.0) / gp) * gp;
        if (gc < .22) {
          float tick = floor(uT * 22.0), row = floor(vUv.y * (6.0 + 10.0 * hash(vec2(tick, uSeed))));
          band = step(.8, hash(vec2(row, tick + uSeed)));
          tuv.x += band * (hash(vec2(row + 3.0, tick)) - .5) * .05;
          hack = 1.0;
        }
      }
      vec4 t = texture2D(tMap, tuv);
      if (hack > .5 && band > .5) { t.r = texture2D(tMap, tuv + vec2(.012, 0.0)).r; t.b = texture2D(tMap, tuv - vec2(.012, 0.0)).b; t.rgb = mix(t.rgb, vec3(.2, .82, .75), .1 + .2 * step(.82, fract(vUv.y * 70.0))); }
      if (t.a < .02) discard;
      // 摺痕與紙纖維：只改法線，光線掃過才看得到
      vec2 q = vUv * vec2(1.0, 1.35) + uSeed;
      float e = .004, h = abs(fbm(q * 3.0) - .5), hx = abs(fbm((q + vec2(e, 0.0)) * 3.0) - .5), hy = abs(fbm((q + vec2(0.0, e)) * 3.0) - .5);
      vec3 n = normalize(vN + vec3((hx - h) / e, (hy - h) / e, 0.0) * .035 + (vec3(hash(vUv * 900.0), hash(vUv * 700.0 + 3.0), 0.0) - .5) * .05);
      if (!gl_FrontFacing) n = -n;
      vec3 L = normalize(vec3(-.42 + .1 * sin(uT * .07 + uSeed), .5 + .06 * sin(uT * .05), .76)); // 光線緩慢移動
      float ndl = max(dot(n, L), 0.0), sheen = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 18.0);
      vec3 base = gl_FrontFacing ? t.rgb : vec3(.78, .72, .6) * .8; // 紙背
      if (uGray > .5) base = vec3(dot(base, vec3(.3, .59, .11))) * .55;
      vec3 c = base * (.34 + .94 * ndl) + vec3(1.0, .93, .78) * sheen * .14;
      c *= 1.0 - .2 * smoothstep(.28, .0, h); // 紙面的髒污
      // 海報折疊過的硬折線：一側亮、一側暗，中間磨白
      vec2 f = abs(fract(vUv * vec2(2.0, 3.0)) - .5) * 2.0, fw = 1.0 - smoothstep(.0, .012, 1.0 - f);
      float wear = max(fw.x, fw.y);
      c *= 1.0 + .12 * (fract(vUv.x * 2.0) > .5 ? 1.0 : -1.0) * (1.0 - smoothstep(.0, .03, 1.0 - f.x)) ;
      c = mix(c, vec3(.82, .77, .66), wear * .22);
      gl_FragColor = vec4(c, t.a * uAlpha);
    }`;
  const SHADOW_V = `${SHAPE}
    varying vec2 vUv; varying vec2 vWorldXY;
    void main() {
      vUv = uv; vec3 p = sheet(uv);
      vec4 wp = modelMatrix * vec4(p.xy, 0.0, 1.0);
      vWorldXY = wp.xy;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p.xy + vec2(4.0 + p.z * .3, -7.0 - p.z * .4), 0.0, 1.0); // 紙離牆越遠，影子偏越多
    }`;
  const SHADOW_F = 'uniform sampler2D tMap; uniform float uClip, uAlpha, uRoll; uniform vec2 uMouth, uAxis; varying vec2 vUv; varying vec2 vWorldXY; void main() { if (uAlpha < .01) discard; if (uClip > .5 && dot(vWorldXY - uMouth, uAxis) < 0.0) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, texture2D(tMap, vUv).a * .58 * uAlpha * mix(1.0, .45, uRoll)); }';

  // 從 CSS 的 transform 取得旋轉與縮放
  function poseOf(transform) {
    if (!transform || transform === 'none') return { angle: 0, scale: 1 };
    const m = transform.match(/matrix\(([^)]+)\)/);
    if (!m) return { angle: 0, scale: 1 };
    const [a, b] = m[1].split(',').map(Number);
    return { angle: Math.atan2(b, a), scale: Math.hypot(a, b) };
  }
  // 撕邊的輪廓：每邊幾個隨機內縮的點
  function tornPath(c, w, h, seed) {
    let s = seed * 9301 + 49297;
    const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }, m = Math.min(w, h) * .022, pts = [], N = 14;
    for (let i = 0; i < N; i++) pts.push([(i / N) * w, r() * m]);
    for (let i = 0; i < N; i++) pts.push([w - r() * m, (i / N) * h]);
    for (let i = 0; i < N; i++) pts.push([w - (i / N) * w, h - r() * m * 1.6]);
    for (let i = 0; i < N; i++) pts.push([r() * m, h - (i / N) * h]);
    c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
  }
  // 舊印刷：字塊邊緣不齊、每個字略歪、套色對不準、油墨磨損露出底下的紙
  function printWord(c, word, fs, W, H, o) {
    let seed = (o.seed * 7919 + 13) % 233280;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const font = `900 ${fs}px "Noto Sans TC", "PingFang TC", "Heiti TC", sans-serif`, pad = fs * .3, chars = [...word];
    c.font = font;
    const gap = fs * .05, tw = chars.reduce((n, ch) => n + c.measureText(ch).width + gap, -gap);
    const bw = tw + pad * 2, bh = fs * 1.34, m = Math.ceil(fs * .3);
    const cv = document.createElement('canvas'), x = cv.getContext('2d');
    cv.width = Math.ceil(bw + m * 2); cv.height = Math.ceil(bh + m * 2);
    // 字塊：四邊都有點抖
    const blob = () => {
      x.beginPath();
      const seg = 12, jit = fs * .028;
      for (let i = 0; i <= seg; i++) { const px = m + (bw * i) / seg, py = m + (rnd() - .5) * jit; i ? x.lineTo(px, py) : x.moveTo(px, py); }
      for (let i = 1; i <= 4; i++) x.lineTo(m + bw + (rnd() - .5) * jit, m + (bh * i) / 4);
      for (let i = seg - 1; i >= 0; i--) x.lineTo(m + (bw * i) / seg, m + bh + (rnd() - .5) * jit);
      for (let i = 3; i >= 1; i--) x.lineTo(m + (rnd() - .5) * jit, m + (bh * i) / 4);
      x.closePath();
    };
    x.fillStyle = o.block; blob(); x.fill();
    // 字：挖掉字塊露出底下的紙色，一個字一個字印，略歪、略高低
    x.font = font; x.textBaseline = 'middle';
    let cx = m + pad;
    const glyphs = chars.map((ch) => { const g = { ch, x: cx, w: x.measureText(ch).width, r: (rnd() - .5) * .05, dy: (rnd() - .5) * fs * .04 }; cx += g.w + gap; return g; });
    const stamp = (ox, oy) => glyphs.forEach((g) => {
      x.save(); x.translate(g.x + g.w / 2 + ox, m + bh * .54 + g.dy + oy); x.rotate(g.r); x.textAlign = 'center'; x.fillText(g.ch, 0, 0); x.restore();
    });
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; stamp(0, 0);
    // 字不完整：紅墨溢進筆畫造成斷筆，滾筒掃過的細線把筆畫切開
    x.globalCompositeOperation = 'source-over'; x.fillStyle = o.block;
    glyphs.forEach((g) => {
      for (let i = 0; i < 2; i++) {
        const gx = g.x + rnd() * g.w, gy = m + bh * (.2 + rnd() * .68), r = fs * (.025 + rnd() * .05);
        x.beginPath(); x.ellipse(gx, gy, r * (1 + rnd() * 1.4), r * (.5 + rnd() * .6), rnd() * 3.1, 0, 6.3); x.fill();
      }
    });
    for (let i = 0, n = 3 + Math.round(bw / fs); i < n; i++) x.fillRect(m + rnd() * bw * .85, m + rnd() * bh, bw * (.08 + rnd() * .25), .6 + rnd() * fs * .012);
    x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#ddd0b4'; blob(); x.fill();
    // 油墨磨損：大片斑駁、細點、滾筒的橫向缺墨
    x.globalCompositeOperation = 'destination-out';
    const area = cv.width * cv.height;
    for (let i = 0, n = area / (fs * .9); i < n; i++) { x.fillStyle = `rgba(0,0,0,${.25 + rnd() * .75})`; const r = rnd() ** 3 * fs * .035 + .4; x.beginPath(); x.arc(rnd() * cv.width, rnd() * cv.height, r, 0, 6.3); x.fill(); }
    for (let i = 0, n = 4 + bw / fs * 3; i < n; i++) { x.fillStyle = `rgba(0,0,0,${.12 + rnd() * .22})`; x.beginPath(); x.ellipse(rnd() * cv.width, rnd() * cv.height, fs * (.1 + rnd() * .5), fs * (.03 + rnd() * .14), rnd() * .4, 0, 6.3); x.fill(); }
    for (let i = 0; i < 5; i++) { x.fillStyle = `rgba(0,0,0,${.08 + rnd() * .18})`; x.fillRect(rnd() * cv.width * .6, rnd() * cv.height, cv.width * (.2 + rnd() * .5), .6 + rnd() * fs * .022); }
    // 被撕掉一角、被摺痕切過、刮痕：連字一起破
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000';
    const rx = rnd() > .5, ry = rnd() > .5, cw = bw * (.08 + rnd() * .07), ch = bh * (.2 + rnd() * .15), ex = rx ? m + bw : m, ey = ry ? m + bh : m, sx = rx ? -1 : 1, sy = ry ? -1 : 1;
    x.beginPath(); x.moveTo(ex - sx * 3, ey - sy * 3); x.lineTo(ex + sx * cw, ey - sy * 3);
    for (let i = 1; i <= 7; i++) { const k = i / 8; x.lineTo(ex + sx * cw * (1 - k) + (rnd() - .5) * fs * .1, ey + sy * ch * k + (rnd() - .5) * fs * .1); }
    x.lineTo(ex - sx * 3, ey + sy * ch); x.closePath(); x.fill();
    const fx = m + bw * (.36 + rnd() * .3); // 摺痕直穿字塊
    for (let yy = m - 2; yy < m + bh + 2; yy += 2) x.fillRect(fx + Math.sin(yy * .3) * 1.2 + (rnd() - .5) * 1.5, yy, .8 + rnd() * fs * .022, 2);
    for (let i = 0; i < 1; i++) { x.lineWidth = .7 + rnd() * fs * .01; x.strokeStyle = '#000'; x.beginPath(); const y0 = m + rnd() * bh; x.moveTo(m + rnd() * bw * .3, y0); x.lineTo(m + bw * (.6 + rnd() * .4), y0 + (rnd() - .5) * bh * .9); x.stroke(); }
    // 貼回海報：黑版與紅版沒對準；貼上去會透一點底圖
    c.save(); c.translate(W * .08, H * .9 - fs * .8); c.rotate(-.035);
    const off = document.createElement('canvas'), y = off.getContext('2d');
    off.width = cv.width; off.height = cv.height; y.drawImage(cv, 0, 0); y.globalCompositeOperation = 'source-in'; y.fillStyle = '#0b0806'; y.fillRect(0, 0, off.width, off.height);
    c.globalAlpha = .82; c.drawImage(off, -m + fs * .07, -m + fs * .07);
    c.globalAlpha = .95; c.drawImage(cv, -m, -m);
    c.restore();
  }
  // 把海報畫成貼圖：撕邊的圖、膠帶、印在紙上的字
  function paint(img, word, o) {
    const W = o.w, H = o.h, cv = document.createElement('canvas'), c = cv.getContext('2d');
    cv.width = W; cv.height = H;
    if (o.own) {
      // 圖本身就有真實的撕邊與透明：整張鋪滿，不再另外撕、也不壓暗
      c.drawImage(img, 0, 0, W, H);
    } else {
      c.save(); tornPath(c, W, H, o.seed); c.clip();
      c.fillStyle = '#cfc2a8'; c.fillRect(0, 0, W, H);
      const k = Math.max(W / img.width, H / img.height), dw = img.width * k, dh = img.height * k;
      c.drawImage(img, (W - dw) / 2, (H - dh) * (o.focus ?? .22), dw, dh); // 橫幅的小海報用 focus 決定裁哪一段
      if (!o.clean) {
        const g = c.createLinearGradient(0, H * .45, 0, H);
        g.addColorStop(0, 'rgba(20,8,5,0)'); g.addColorStop(1, 'rgba(20,8,5,.68)');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
      }
      c.restore();
    }
    // 印字：像粗糙的凸版印刷，不是乾淨的向量字
    const fs = o.word * (W / o.cssW);
    printWord(c, word, fs, W, H, o);
    // 膠帶
    c.save(); c.translate(W / 2, fs * .05 + H * .012); c.rotate(o.tape);
    c.fillStyle = 'rgba(214,200,165,.72)'; c.fillRect(-W * .13, -H * .018, W * .26, H * .05);
    c.restore();
    return cv;
  }

  // posters：[{ el, src, text(), word(px), tape, block, own（圖自帶撕邊）, clean（不壓暗）, focus（裁切的垂直位置）}]
  function create(opts) {
    const THREE = opts.THREE;
    let renderer;
    const cv = document.createElement('canvas');
    cv.className = 'poster-wall'; cv.setAttribute('aria-hidden', 'true'); cv.style.display = 'none'; // set(true) 才顯示
    try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { return null; }
    renderer.setClearColor(0x000000, 0);
    opts.host.prepend(cv);
    const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(0, 1, 1, 0, -10, 10);
    const low = !!opts.low(), geo = low ? new THREE.PlaneGeometry(1, 1, 14, 18) : new THREE.PlaneGeometry(1, 1, 30, 40);
    const time = { value: 0 }, items = [], loader = new Image();
    void loader;
    opts.posters.forEach((P, i) => {
      const common = {
        uT: time,
        uPhase: { value: i * 2.17 + .4 },
        uHover: { value: 0 },
        uAmp: { value: 14 },
        uSize: { value: new THREE.Vector2(1, 1) },
        uRoll: { value: 0 },
        uClip: { value: 0 },
        uMouth: { value: new THREE.Vector2(0, 0) },
        uAxis: { value: new THREE.Vector2(.83, .56) },
        uAlpha: { value: 1 },
        tMap: { value: null },
      };
      const shadow = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: common, vertexShader: SHADOW_V, fragmentShader: SHADOW_F, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
      const paper = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { ...common, uGray: { value: 0 }, uSeed: { value: i * 3.7 + .3 } }, vertexShader: PAPER_V, fragmentShader: PAPER_F, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
      shadow.visible = paper.visible = false;
      scene.add(shadow); scene.add(paper);
      const item = { P, shadow, paper, common, hover: 0, order: i };
      items.push(item);
      const img = new Image();
      img.onload = () => {
        const rect = P.el.getBoundingClientRect(), wordText = P.text();
        const texW = Math.min(1024, Math.round(Math.max(P.el.offsetWidth, 160) * 2.4)), texH = Math.round(texW * (P.el.offsetHeight / P.el.offsetWidth));
        const canvas = paint(img, wordText, { w: texW, h: texH, seed: i + 1, word: P.word, cssW: P.el.offsetWidth || rect.width, tape: P.tape, block: P.block, own: P.own, clean: P.clean, focus: P.focus });
        const tex = new THREE.CanvasTexture(canvas);
        tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4;
        common.tMap.value = tex;
        shadow.visible = paper.visible = true;
      };
      img.src = P.src;
    });
    let raf = 0, on = false, w0 = 0, h0 = 0, warmP = null, unrollState = null;
    const t0 = performance.now();
    const smoothstep = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    function fit() {
      const vw = cv.clientWidth, vh = cv.clientHeight;
      if (vw === w0 && vh === h0) return;
      w0 = vw; h0 = vh;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, low ? 1 : 2)); renderer.setSize(vw, vh, false);
      camera.right = vw; camera.top = vh; camera.bottom = 0; camera.left = 0; camera.updateProjectionMatrix();
    }
    function frame(now) {
      raf = 0;
      if (!on) return;
      raf = requestAnimationFrame(frame);
      fit();
      const reduced = opts.reduced();
      time.value = reduced ? 0 : (now - t0) / 1000;
      const box = cv.getBoundingClientRect();
      const elapsed = unrollState ? (now - unrollState.start) : 0;
      let anyUnrolling = false;
      items.forEach((it) => {
        const el = it.P.el, cs = getComputedStyle(el), r = el.getBoundingClientRect(), pose = poseOf(cs.transform);
        const pw = el.offsetWidth * pose.scale, ph = el.offsetHeight * pose.scale;
        const tx = r.left + r.width / 2 - box.left, ty = box.height - (r.top + r.height / 2 - box.top);
        let px = tx, py = ty, rot = -pose.angle, roll = 0, clip = 0, alpha = 1;
        let settled = !!it.common.tMap.value; // 這張海報已畫在定位：圖載好、也不在從卷軸飛出來的途中（貼在上面的 DOM 標籤看這個）
        if (unrollState) {
          const delay = it.order * 95, dur = 780;
          const raw = (elapsed - delay) / dur;
          if (raw < 1) { anyUnrolling = true; settled = false; }
          if (raw <= 0) {
            alpha = 0; roll = 1; clip = 1;
          } else if (raw < 1) {
            const p = raw;
            const rad = (unrollState.axisDeg * Math.PI) / 180;
            const ax = Math.cos(rad), ay = Math.sin(rad);
            const mx = unrollState.mouthX - box.left, my = box.height - (unrollState.mouthY - box.top);
            it.common.uMouth.value.set(mx, my);
            it.common.uAxis.value.set(ax, ay);
            const tubeRotZ = rad - Math.PI / 2;
            const exitX = mx + ax * 58, exitY = my + ay * 58;
            alpha = Math.min(1, p / 0.08);
            if (p < 0.34) {
              const s = smoothstep(0, 0.34, p);
              px = mx - ax * 115 + (exitX - (mx - ax * 115)) * s;
              py = my - ay * 115 + (exitY - (my - ay * 115)) * s;
              rot = tubeRotZ;
              roll = 1;
              clip = 1;
            } else if (p < 0.88) {
              const f = smoothstep(0.34, 0.88, p);
              const ctrlX = (exitX + tx) * 0.5 + ay * 45;
              const ctrlY = Math.max(exitY, ty) + 65;
              const inv = 1 - f;
              px = inv * inv * exitX + 2 * inv * f * ctrlX + f * f * tx;
              py = inv * inv * exitY + 2 * inv * f * ctrlY + f * f * ty;
              rot = tubeRotZ + (-pose.angle - tubeRotZ) * f;
              roll = 1 - smoothstep(0.34, 0.86, p);
              clip = p < 0.38 ? 1 : 0;
            } else {
              const s = (p - 0.88) / 0.12;
              px = tx;
              py = ty + Math.sin(s * Math.PI) * 3;
              rot = -pose.angle;
              roll = 0;
              clip = 0;
            }
          }
        }
        if (it.settled !== settled) { it.settled = settled; el.classList.toggle('wall-settled', settled); }
        it.common.uRoll.value = roll;
        it.common.uClip.value = clip;
        it.common.uAlpha.value = alpha;
        [it.paper, it.shadow].forEach((m) => { m.position.set(px, py, 0); m.rotation.z = rot; });
        it.common.uSize.value.set(pw, ph);
        it.common.uAmp.value = reduced ? 0 : Math.min(pw, ph) * .075;
        const hot = el.matches(':hover') || el.matches(':focus-visible') ? 1 : 0;
        it.hover += (hot - it.hover) * .12;
        it.common.uHover.value = it.hover;
        it.paper.material.uniforms.uGray.value = el.disabled ? 1 : 0;
        const z = (parseInt(cs.zIndex, 10) || 0) * 10 + it.order;
        it.shadow.renderOrder = z * 2; it.paper.renderOrder = z * 2 + 1;
      });
      if (unrollState && !anyUnrolling && elapsed > items.length * 95 + 860) unrollState = null;
      renderer.render(scene, camera);
    }
    return {
      set(active) {
        if (active === on) return;
        on = active;
        opts.host.classList.toggle('wall-gl', active);
        cv.style.display = active ? '' : 'none';
        if (active) { w0 = h0 = 0; if (!raf) raf = requestAnimationFrame(frame); } else { unrollState = null; if (raf) { cancelAnimationFrame(raf); raf = 0; } }
      },
      unrollFrom(cfg) {
        if (!cfg || opts.reduced()) { unrollState = null; return; }
        unrollState = { start: performance.now(), mouthX: cfg.mouthX, mouthY: cfg.mouthY, axisDeg: cfg.axisDeg ?? 34 };
      },
      running: () => on,
      // 先備好但不顯示（開場遠景切到地球前）：等海報圖載入、編譯程式、上傳貼圖；第一次顯示才不會卡
      warm() {
        if (warmP) return warmP;
        warmP = new Promise((res) => {
          const t0 = performance.now();
          const check = () => {
            if (items.some((it) => !it.common.tMap.value) && performance.now() - t0 < 6000) { setTimeout(check, 60); return; }
            items.forEach((it) => { if (it.common.tMap.value) renderer.initTexture(it.common.tMap.value); });
            let p;
            try { p = renderer.compileAsync ? renderer.compileAsync(scene, camera) : (renderer.compile(scene, camera), Promise.resolve()); } catch (e) { p = Promise.resolve(); }
            p.catch(() => {}).then(() => res(true));
          };
          check();
        });
        return warmP;
      },
    };
  }
  BA.posterWall = { create, poseOf };
})();
