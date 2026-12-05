// Beat Attack — W18b 躁動場景的 3D 道具：駭客的電腦螢幕（左下角）＋假滑鼠游標、警察的警帽（從左上掉到螢幕的位置，落地彈跳、搖晃）。
// 純視覺，不碰規則：哪一軌被駭、哪幾張被蓋章都由引擎事件決定（index.html 的 sceneGo／sceneHack／sceneBan 呼叫這裡）。
//
// 座標：畫面像素（CSS px），原點在 #viewport 左上，x 向右、y 向下（同 getBoundingClientRect）。
//   three 世界 = (x, H − y, z)：z = 0 的平面剛好一像素一單位（透視相機放在 z = D、對準畫面中心），道具在這個平面附近。
// 時間：一切以呼叫端給的 now（音訊時鐘，秒）推算，不用 wall clock；暫停（AudioContext 暫停）時 now 不動 → 畫面不動。
//   動畫用「收到事件那一刻的 now」當起點（不是小節開頭的步數），測試直接送事件時也看得到。
// 純函式（BA.capDrop、BA.cursorPath）Node 可測；BA.createSceneProps3d 需要 three 與 WebGL，失敗回 null（不拋錯）。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 數值全部【推測】，試玩後再調
  var CFG = BA.PROPS_CFG = {
    restitution: 0.35,   // 警帽落地恢復係數（彈起速度／落地速度）
    wobZeta: 0.25,       // 搖晃阻尼比
    wobHz: 2.2,          // 搖晃頻率（Hz）
    wobAmp: 0.22,        // 落地那一刻的側傾（弧度，≈ 12.6°）
    settle: 1.2,         // 落地後幾秒內完全停穩（最後 0.25 秒把殘餘搖晃收到 0）
    fallTilt: -0.55,     // 開始掉落時的側傾（弧度）
    squash: 0.14,        // 落地壓扁（第一次落地的最大量；之後依彈起速度遞減）
    squashSec: 0.09,     // 壓扁回彈時間（秒）
    landSteps: 5.5,      // 警帽在開演後第幾步落地（警察 actStep = 8；夾在 landMin～landMax 秒）
    landMin: 0.4, landMax: 0.62,
    click: 0.12,         // 游標按下的時間（秒）
    flick: 0.016,        // 駭客生效時游標從懸停點跳到目標牌的時間（秒，≤ 1 幀；裁決 RW4）。目標在生效那一刻才選（設計 §5 Q8），點擊落在生效那一幀
    monIn: 0.3, monOut: 0.35, monHold: 0.75,   // 螢幕淡入、淡出、點完後停留（秒）
    capHold: 1.4, capOut: 0.35,                // 警帽蓋章後停留、淡出（秒）
    maxWait: 3.5,        // 開演後等不到生效事件（例如曲子結束）就自己收掉（秒）
    linesPerSec: 6,      // 螢幕上的程式碼每秒捲動行數
  };

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }

  // ---- 警帽落下（純函式）：t 秒（從開始掉落起算）→ { x, y, rotZ, rotX, landed, settled, squash, bounces } ----
  // opts：x0, y0（起點，畫面 px，y 向下）、x1, yFloor（落點：帽子底緣碰到的高度）、tLand（第一次落地的秒數，預設 0.5）。
  // 掉落：自靜止等加速度下墜（g 由 tLand 與落差反推），水平方向減速飄到 x1。落地：每次彈起速度 × 恢復係數，彈到高度 < 0.5 px 為止。
  // 搖晃：落地瞬間的側傾當初值，臨界以下阻尼振盪（ζ、Hz）；settle 秒內收到 0（停穩）。rotX（前後點頭）較小、相位錯開。
  BA.capDrop = function (t, opts) {
    var o = opts || {};
    var x0 = +o.x0 || 0, y0 = +o.y0 || 0, x1 = o.x1 == null ? x0 : +o.x1, yF = o.yFloor == null ? y0 + 400 : +o.yFloor;
    var tl = Math.max(0.05, +o.tLand || 0.5), e = o.restitution == null ? CFG.restitution : +o.restitution;
    var h = Math.max(1, yF - y0), g = 2 * h / (tl * tl), v0 = g * tl;
    var A = o.wobAmp == null ? CFG.wobAmp : +o.wobAmp, fz = o.fallTilt == null ? CFG.fallTilt : +o.fallTilt;
    t = Math.max(0, +t || 0);
    if (t < tl) {
      var u = t / tl, k = (1 - u) * (1 - u);
      return { x: x0 + (x1 - x0) * (1 - k), y: y0 + h * u * u, rotZ: A + (fz - A) * k, rotX: 0.35 * fz * k, landed: false, settled: false, squash: 0, bounces: 0 };
    }
    var tau = t - tl;
    // 彈跳：第 i 次落地速度 v0·e^i，彈起後滯空 2·v0·e^(i+1)/g；tb＝最近一次落地的時刻
    var y = yF, i = 0, tb = 0, v = v0 * e;
    while (v * v / (2 * g) >= 0.5) {
      var fl = 2 * v / g;
      if (tau < tb + fl) { var q = tau - tb; y = yF - (v * q - 0.5 * g * q * q); break; }
      tb += fl; v *= e; i++;
    }
    // 壓扁：最近一次落地後的短脈衝（≈ squashSec 秒），量與該次落地速度成正比
    var dq = (tau - tb) / CFG.squashSec, s = dq < Math.PI / 2 ? CFG.squash * Math.pow(e, i) * Math.cos(dq) * Math.exp(-dq) : 0;
    var w = 2 * Math.PI * (o.wobHz == null ? CFG.wobHz : +o.wobHz), z = o.wobZeta == null ? CFG.wobZeta : +o.wobZeta;
    var wd = w * Math.sqrt(1 - z * z), env = Math.exp(-z * w * tau);
    var st = o.settle == null ? CFG.settle : +o.settle, fade = 1 - smooth((tau - (st - 0.25)) / 0.25);
    return { x: x1, y: y, rotZ: (A * env * Math.cos(wd * tau) * fade) || 0, rotX: (-0.4 * A * env * Math.sin(wd * 1.13 * tau) * fade) || 0,
      landed: true, settled: tau >= st, squash: Math.max(0, s), bounces: i + 1 };
  };

  // ---- 游標路徑（純函式）：t 秒 → { x, y, down } ----
  // from → to，ease-in-out（smoothstep），路上往側邊微彎（像手移滑鼠）；t ≥ clickAt 停在 to；down 只在 [clickAt, clickAt + 0.12) 為真。
  BA.cursorPath = function (t, from, to, clickAt) {
    t = +t || 0; clickAt = Math.max(0, +clickAt || 0);
    var u = clickAt > 0 ? clamp(t / clickAt, 0, 1) : 1, k = smooth(u);
    var dx = to.x - from.x, dy = to.y - from.y, bow = Math.sin(Math.PI * u) * 0.08;
    return { x: from.x + dx * k - dy * bow, y: from.y + dy * k + dx * bow, down: t >= clickAt && t < clickAt + CFG.click };
  };

  // 螢幕上跑的程式碼：專案內真的 shader（src/sceneCar3d.js 的車燈光束、火花），排成一行一行
  // 註：這是手抄的顯示用快照（純外觀），sceneCar3d.js 之後改了也不會跟著變，對不上不影響任何行為
  var CODE = [
    '// sceneCar3d.js — headlight beam',
    'varying float d; varying float vh;',
    'varying vec3 vN; varying vec3 vV;',
    'uniform float len; uniform float fy;',
    'void main(){',
    '  d = position.x/len;',
    '  vh = (modelMatrix*vec4(position,1.)).y - fy;',
    '  vec4 mv = modelViewMatrix*vec4(position,1.);',
    '  vN = normalize(normalMatrix*normal);',
    '  vV = normalize(-mv.xyz);',
    '  gl_Position = projectionMatrix*mv;',
    '}',
    'uniform vec3 c; uniform float op;',
    'uniform float soft;',
    'void main(){',
    '  float e = abs(dot(normalize(vN), normalize(vV)));',
    '  float a = pow(1.-clamp(d,0.,1.),2.2)',
    '    *smoothstep(0.,.04,d)*op*pow(e,1.5)',
    '    *smoothstep(0.,soft,vh);',
    '  gl_FragColor = vec4(c*a, a*.35);',
    '}',
    '// sparks',
    'attribute float a; varying float va;',
    'uniform float size; uniform float halfH;',
    'void main(){ va=a;',
    '  vec4 mv = modelViewMatrix*vec4(position,1.);',
    '  gl_Position=projectionMatrix*mv;',
    '  gl_PointSize = max(1.5, size*abs(',
    '    projectionMatrix[1][1])*halfH/gl_Position.w',
    '    *(.5+.5*a));',
    '}',
    'void main(){',
    '  vec2 q = gl_PointCoord*2.-1.;',
    '  float r = dot(q,q); if (r>1.) discard;',
    '  float k = (1.-r); k*=k;',
    '  vec3 c = mix(vec3(1.,.45,.12),',
    '    vec3(1.,.95,.75), k*va);',
    '  gl_FragColor = vec4(c*k*va*1.6, k*va*.3);',
    '}',
  ];
  BA.PROPS_CODE = CODE;

  function b64(s) {
    if (typeof atob === 'function') { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
    var B = Buffer.from(s, 'base64'); return new Uint8Array(B.buffer, B.byteOffset, B.length);
  }
  // 同 src/sceneCar3d.js 的格式（tools/build-car-model.mjs）
  function decodeModel(M) {
    var pb = b64(M.pos), nb = b64(M.nrm), ub = b64(M.uv), ib = b64(M.idx);
    var pv = new DataView(pb.buffer, pb.byteOffset, pb.length), uv = new DataView(ub.buffer, ub.byteOffset, ub.length), iv = new DataView(ib.buffer, ib.byteOffset, ib.length);
    var n = pb.length / 6, s = 0.5 * Math.max(M.size[0], M.size[1], M.size[2]) / 32767, i;
    var pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), tex = new Float32Array(n * 2), idx = new Uint16Array(ib.length / 2);
    for (i = 0; i < n * 3; i++) pos[i] = pv.getInt16(i * 2, true) * s;
    var ns = new Int8Array(nb.buffer, nb.byteOffset, nb.length);
    for (i = 0; i < n * 3; i++) nrm[i] = ns[i] / 127;
    for (i = 0; i < n * 2; i++) tex[i] = uv.getUint16(i * 2, true) / 65535;
    for (i = 0; i < idx.length; i++) idx[i] = iv.getUint16(i * 2, true);
    return { pos: pos, nrm: nrm, uv: tex, idx: idx };
  }

  // 躁動主題的環境貼圖（equirect，程式繪製）：暗紅黑的天、地平線一道暖橘光帶，加幾塊冷白燈，讓帽簷、螢幕外框有高光
  function dystopiaEquirect(doc) {
    var c = doc.createElement('canvas'); c.width = 256; c.height = 128;
    var g = c.getContext('2d');
    var gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#1a0d0c'); gr.addColorStop(0.45, '#3a1610'); gr.addColorStop(0.52, '#c4582a'); gr.addColorStop(0.6, '#2a1210'); gr.addColorStop(1, '#070506');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
    g.fillStyle = 'rgba(240,230,200,.9)'; [[30, 30, 34, 10], [120, 22, 18, 8], [190, 34, 40, 9]].forEach(function (r) { g.fillRect(r[0], r[1], r[2], r[3]); });
    g.fillStyle = 'rgba(232,67,47,.8)'; g.fillRect(80, 50, 30, 6); g.fillRect(220, 48, 24, 5);
    return c;
  }

  BA.createSceneProps3d = function (o) {
    o = o || {};
    try { if (o.reduced && o.reduced()) return null; } catch (e) { return null; }
    var THREE = o.THREE, canvas = o.canvas, CAP = o.cap, MON = o.monitor;
    if (!THREE || typeof THREE.WebGLRenderer !== 'function' || !canvas || typeof canvas.getContext !== 'function') return null;
    if (!CAP || !CAP.pos || !MON || !MON.pos) return null;
    var doc = canvas.ownerDocument || root.document;
    var renderer, gl;
    try {
      gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
      if (!gl) return null;
      renderer = new THREE.WebGLRenderer({ canvas: canvas, context: gl, alpha: true, antialias: true });
    } catch (e) {
      try { console.warn('[sceneProps3d] WebGL 失敗，不畫 3D 道具：', e && e.message || e); } catch (e2) { /* 無 console */ }
      return null;
    }
    try { return build(); } catch (e) {
      try { console.warn('[sceneProps3d] 建立失敗，不畫 3D 道具：', e && e.message || e); } catch (e2) { /* 無 console */ }
      try { renderer.dispose(); } catch (e3) { /* 略 */ }
      return null;
    }

    function build() {
      canvas.style.visibility = 'hidden';
      var isMobile = (typeof navigator !== 'undefined' && (navigator.maxTouchPoints > 1 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)));
      var dprCap = isMobile ? 1.0 : 1.5;
      var stepSec = typeof o.stepSec === 'function' ? o.stepSec : function () { return 0.125; };
      var sfx = typeof o.sfx === 'function' ? o.sfx : function () {};
      var nowFn = typeof o.now === 'function' ? o.now : function () { return (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000; }; // 音訊時鐘（秒）
      renderer.setClearColor(0x000000, 0);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.3;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      var disposables = [];
      function keep(x) { disposables.push(x); return x; }
      var W = 1, H = 1, D = 1;

      var scene = new THREE.Scene();
      var FOV = 30;
      var camera = new THREE.PerspectiveCamera(FOV, 1, 1, 10000);
      var envTex = keep(new THREE.CanvasTexture(dystopiaEquirect(doc)));
      envTex.mapping = THREE.EquirectangularReflectionMapping; envTex.colorSpace = THREE.SRGBColorSpace;
      var pmrem = new THREE.PMREMGenerator(renderer);
      var envRT = pmrem.fromEquirectangular(envTex); pmrem.dispose();
      scene.environment = envRT.texture;
      scene.environmentIntensity = 1.0;
      // 燈：天光＋左上暖白主光＋右後方紅色邊光（躁動主題色）＋左後上方冷白邊光——黑帽子、深灰螢幕在暗背景上要看得出輪廓
      scene.add(new THREE.HemisphereLight(0xc8d2ee, 0x2a1414, 1.3));
      var key = new THREE.DirectionalLight(0xffe6c8, 2.6); key.position.set(-0.5, 1, 0.9); scene.add(key); scene.add(key.target);
      var rim = new THREE.DirectionalLight(0xe8432f, 2.2); rim.position.set(1, 0.3, -0.7); scene.add(rim); scene.add(rim.target);
      var rim2 = new THREE.DirectionalLight(0xdfe8ff, 2.0); rim2.position.set(-0.6, 0.9, -0.8); scene.add(rim2); scene.add(rim2.target);

      // 模型：decode → geometry；貼圖先 decode（img.decode）再上傳，免得第一次出場才解碼掉幀
      var texReady = [];
      function makeMesh(M, mat) {
        var Dx = decodeModel(M);
        var g = keep(new THREE.BufferGeometry());
        g.setAttribute('position', new THREE.BufferAttribute(Dx.pos, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(Dx.nrm, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(Dx.uv, 2));
        g.setIndex(new THREE.BufferAttribute(Dx.idx, 1));
        g.computeBoundingSphere();
        var im = new Image(), t = keep(new THREE.Texture(im));
        t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
        im.src = M.tex;
        texReady.push((im.decode ? im.decode() : new Promise(function (res) { im.onload = res; })).then(function () { t.needsUpdate = true; return t; }));
        mat.map = t;
        return new THREE.Mesh(g, mat);
      }

      // ---- 電腦螢幕 ----
      var monMat = keep(new THREE.MeshStandardMaterial({ metalness: 0.35, roughness: 0.45, envMapIntensity: 0.9, transparent: true }));
      var monRoot = new THREE.Group(), monUnit = new THREE.Group();
      monRoot.add(monUnit); scene.add(monRoot);
      var monMesh = makeMesh(MON, monMat); monUnit.add(monMesh);
      var P = MON.panel || { x0: -0.47, x1: 0.47, y0: 0.23, y1: 0.78, z: 0.06 };
      var inset = 0.014, pw = (P.x1 - P.x0) - 2 * inset, ph = (P.y1 - P.y0) - 2 * inset;
      var SCR_W = 512, SCR_H = Math.round(512 * ph / pw);
      var scrCv = doc.createElement('canvas'); scrCv.width = SCR_W; scrCv.height = SCR_H;
      var scrG = scrCv.getContext('2d');
      var scrTex = keep(new THREE.CanvasTexture(scrCv)); scrTex.colorSpace = THREE.SRGBColorSpace; scrTex.anisotropy = 4;
      var scrMat = keep(new THREE.MeshBasicMaterial({ map: scrTex, toneMapped: false, transparent: true }));
      var scrMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(pw, ph)), scrMat);
      scrMesh.position.set((P.x0 + P.x1) / 2, (P.y0 + P.y1) / 2, P.z + 0.004);
      monUnit.add(scrMesh);
      // 螢幕的光：照在桌上的一圈冷綠光暈（加法混色的貼片，跟著螢幕淡入淡出）
      function radial(stops) {
        var c = doc.createElement('canvas'); c.width = c.height = 128;
        var g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); });
        g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
        var t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; return t;
      }
      var glowMat = keep(new THREE.MeshBasicMaterial({ map: radial([[0, 'rgba(120,255,170,.55)'], [0.5, 'rgba(60,200,120,.18)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      var glow = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), glowMat);
      glow.position.set((P.x0 + P.x1) / 2, (P.y0 + P.y1) / 2, P.z - 0.02); glow.scale.set(1.9, 1.5, 1); glow.renderOrder = -1;
      monUnit.add(glow);

      // ---- 警帽 ----
      var capMat = keep(new THREE.MeshStandardMaterial({ metalness: 0.15, roughness: 0.5, envMapIntensity: 1.0, transparent: true }));
      var capRoot = new THREE.Group(), capTilt = new THREE.Group(), capUnit = new THREE.Group();
      capRoot.add(capTilt); capTilt.add(capUnit); scene.add(capRoot);
      var capMesh = makeMesh(CAP, capMat); capUnit.add(capMesh);
      // 地上的影子（落點正下方；帽子越高越淡越大）
      var shadowMat = keep(new THREE.MeshBasicMaterial({ map: radial([[0, 'rgba(0,0,0,.75)'], [0.55, 'rgba(0,0,0,.35)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false, toneMapped: false }));
      var shadow = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), shadowMat);
      shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = -2; scene.add(shadow);

      // ---- 游標（另一個正交場景，畫在最上層）----
      var ui = new THREE.Scene(), uiCam = new THREE.OrthographicCamera(0, 1, 1, 0, -10, 10);
      var curCv = doc.createElement('canvas'); curCv.width = 64; curCv.height = 64;
      (function () { // 經典箭頭游標：白色、黑邊、右下一點陰影
        var g = curCv.getContext('2d'), pts = [[4, 2], [4, 46], [15, 36], [23, 54], [31, 50], [23, 33], [38, 33]];
        var path = function (dx, dy) { g.beginPath(); pts.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](p[0] + dx, p[1] + dy); }); g.closePath(); };
        g.lineJoin = 'round';
        path(3, 3); g.fillStyle = 'rgba(0,0,0,.45)'; g.fill();
        path(0, 0); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#000'; g.stroke();
      })();
      var curTex = keep(new THREE.CanvasTexture(curCv)); curTex.colorSpace = THREE.SRGBColorSpace;
      var curMat = keep(new THREE.MeshBasicMaterial({ map: curTex, transparent: true, depthTest: false, toneMapped: false }));
      var curGeo = keep(new THREE.PlaneGeometry(1, 1)); curGeo.translate(0.5, -0.5, 0); // 熱點（箭頭尖）在左上角
      var cursor = new THREE.Mesh(curGeo, curMat); ui.add(cursor);
      var ringMat = keep(new THREE.MeshBasicMaterial({ color: 0x8cffb4, transparent: true, depthTest: false, toneMapped: false, blending: THREE.AdditiveBlending }));
      var ring = new THREE.Mesh(keep(new THREE.RingGeometry(0.8, 1, 48)), ringMat); ui.add(ring);
      cursor.visible = false; ring.visible = false;

      // ---- 狀態 ----
      var hackS = null, copS = null, lastCur = null, lastNow = NaN, lastKey = '', drewEmpty = true, frames = 0;
      var api = { stats: { cap: false, monitor: false, cursor: null, capLanded: false, screen: null, drawn: 0, ready: false, thud: 0 } };

      // 螢幕大小與位置：左下角，寬 ≈ 畫面高的 38%（夾 150～270 px）【推測】；底座稍微沉到畫面下緣外（不擋左邊那軌的牌）。
      // x：螢幕中心；floor：底座（y 向下）；capFloor：警帽落地的高度（螢幕位置、看得到的下緣上方）
      function monLayout() {
        var mw = clamp(0.38 * H, 150, 270), mh = mw * MON.size[1];
        return { w: mw, h: mh, x: 12 + mw * 0.5, floor: H + 0.08 * mh, capFloor: H - 18 - 0.12 * mw };
      }
      function capSize() { return monLayout().w * 0.72; }

      function resize(w, h, dpr) {
        W = Math.max(1, w | 0); H = Math.max(1, h | 0);
        renderer.setPixelRatio(Math.min(dpr || 1, dprCap));
        renderer.setSize(W, H, true);
        D = (H / 2) / Math.tan(FOV * Math.PI / 360);
        camera.aspect = W / H; camera.near = D * 0.2; camera.far = D * 3;
        camera.position.set(W / 2, H / 2, D); camera.lookAt(W / 2, H / 2, 0);
        camera.updateProjectionMatrix();
        uiCam.left = 0; uiCam.right = W; uiCam.top = H; uiCam.bottom = 0; uiCam.updateProjectionMatrix();
        lastKey = '';
      }

      // 螢幕畫面：程式碼一行行捲動（每秒 linesPerSec 行），最後一行後面游標閃爍；生效後顯示 > inject OK／ACCESS DENIED。
      // 只在「捲到第幾行／閃爍狀態／結果」改變時重畫並上傳。
      var scrKey = '';
      function drawScreen(tSec, result) {
        var lh = 25, rows = Math.floor((SCR_H - 36) / lh), n = Math.floor(tSec * CFG.linesPerSec), blink = Math.floor(tSec * 3) % 2;
        var k = n + '|' + blink + '|' + (result || '');
        if (k === scrKey) return;
        scrKey = k;
        var g = scrG;
        g.fillStyle = '#04100a'; g.fillRect(0, 0, SCR_W, SCR_H);
        g.fillStyle = 'rgba(80,255,150,.06)'; for (var y = 0; y < SCR_H; y += 4) g.fillRect(0, y, SCR_W, 2); // 掃描線
        g.font = '20px Menlo, Consolas, "Courier New", monospace'; g.textBaseline = 'top';
        g.fillStyle = '#7dffa8'; g.fillText('root@nova:~# ./inject deck', 12, 8);
        var shown = Math.min(n, rows), start = Math.max(0, n - rows);
        for (var i = 0; i < shown; i++) {
          var line = CODE[(start + i) % CODE.length];
          g.fillStyle = /^\s*\/\//.test(line) ? '#3f9a62' : '#b8ffd0';
          g.fillText(line, 12, 36 + i * lh);
        }
        var cy = 36 + shown * lh;
        if (result) {
          var ok = result === 'ok';
          g.fillStyle = ok ? 'rgba(20,80,40,.92)' : 'rgba(110,10,10,.92)';
          g.fillRect(0, SCR_H / 2 - 40, SCR_W, 80);
          g.font = 'bold 44px Menlo, Consolas, "Courier New", monospace'; g.fillStyle = ok ? '#9dffbe' : '#ff5a4a';
          g.fillText(ok ? '> inject OK' : 'ACCESS DENIED', 18, SCR_H / 2 - 22);
        } else if (blink && cy < SCR_H - lh) { g.fillStyle = '#b8ffd0'; g.fillRect(12, cy + 2, 12, 20); }
        scrTex.needsUpdate = true;
      }

      // 螢幕面板中心在畫面上的位置（游標起點）
      var tmpV = new THREE.Vector3();
      function screenCenter() {
        monRoot.updateMatrixWorld(true);
        tmpV.copy(scrMesh.position); monUnit.localToWorld(tmpV); tmpV.project(camera);
        return { x: (tmpV.x + 1) / 2 * W, y: (1 - tmpV.y) / 2 * H };
      }
      function setOpacity(mat, a) { mat.opacity = a; mat.visible = a > 0.002; }

      // 動畫起點：事件本來的音訊時間 at（小節開頭／生效步，由呼叫端換算）；沒給就用收到的時間。
      // 夾在 [now − back, now]：晚到的事件最多往回補 back 秒（補畫時仍看得到掉落／移動，或乾脆落地），未來的時間（測試直接送事件）當作現在。
      function evTime(at, now, back) { return Number.isFinite(at) ? clamp(at, now - back, now) : now; }
      // info：{ at（小節開頭的音訊時間）, hover（懸停點，或回傳懸停點的函式：第一次畫游標時才算，不在事件處理中讀版面） }
      function show(kind, bar, info) {
        var now = +nowFn();
        try { if (o.reduced && o.reduced()) return false; } catch (e) { return false; }
        info = info || {};
        if (kind === 'hack') {
          var act = (BA.SCENE_CFG ? BA.SCENE_CFG.actStep.hack : 6) * stepSec();
          hackS = { t0: evTime(info.at, now, act), hover: info.hover || null, tHit: null, to: null, from: null, result: null, act: act };
          return true;
        }
        if (kind === 'police') {
          var tl = clamp(CFG.landSteps * stepSec(), CFG.landMin, CFG.landMax);
          copS = { t0: evTime(info.at, now, 0.5 * tl), tl: tl, tBan: null, thud: false }; // 最多補半段掉落：補畫時還看得到帽子在掉
          return true;
        }
        return false;
      }
      function hoverPt() {
        var h = hackS.hover;
        if (typeof h === 'function') { try { h = h(); } catch (e) { h = null; } hackS.hover = h || 0; }
        if (h) return h;
        var c0 = screenCenter(); return { x: c0.x + 220, y: c0.y - 140 };
      }
      // 駭客生效：游標從目前位置甩到 pt（目標牌中心，畫面 px），點下；沒有目標（track null）→ 點空，螢幕 ACCESS DENIED
      // at：生效步的音訊時間（呼叫端換算）。結果只看 track（有被駭的牌＝ok）；pt 拿不到（牌不在畫面上）時點在懸停點附近
      // holdUntil（W18b §9.2 感染）：有目標時給感染結束的音訊時間 → 螢幕不在點完後收掉，保持顯示、程式碼持續跑，
      // 直到 release()（警察蓋章）或 holdUntil（保險：警察沒來，例如曲子結束）。沒給＝舊行為（點完停留 monHold 後淡出）。
      function hack(track, at, pt, holdUntil) {
        if (!hackS) return false;
        var now = +nowFn(), tH = evTime(at, now, CFG.flick);
        hackS.from = cursorAt(tH) || screenCenter();
        hackS.tHit = tH;
        hackS.to = pt || (function () { var h = hoverPt(); return { x: h.x + 24, y: h.y + 18 }; })();
        hackS.result = track ? 'ok' : 'denied';
        hackS.hold = track && Number.isFinite(holdUntil) ? Math.max(holdUntil, tH + CFG.flick + CFG.monHold) : null;
        hackS.rel = null;
        return true;
      }
      // 感染期間的新駭客牌：游標從目前位置一幀內甩過去點一下（同 RW4），螢幕再顯示一次 > inject OK。
      // pt：目標牌中心，或回傳它的函式（第一次畫游標時才算：事件當下新牌還沒畫出來，也不在事件處理中讀版面）。
      // 只在螢幕還開著的感染期間有效（hold 中、沒有 release）；減少動態時不跑。
      function click(pt, at) {
        if (!hackS || hackS.hold == null || hackS.rel != null || hackS.tHit == null) return false;
        try { if (o.reduced && o.reduced()) return false; } catch (e) { return false; }
        var now = +nowFn(), tH = evTime(at, now, CFG.flick);
        hackS.from = lastCur ? { x: lastCur.x, y: lastCur.y } : screenCenter(); // 上一幀畫的位置（不重算目標、不讀版面）
        hackS.tHit = tH; hackS.to = pt || null;
        hackS.clicks = (hackS.clicks || 0) + 1;
        return true;
      }
      // 感染結束（警察蓋章）：螢幕照 monOut 淡出
      function release(at) {
        if (!hackS || hackS.hold == null || hackS.rel != null) return false;
        void at; hackS.rel = +nowFn();
        return true;
      }
      function targetPt() { // 目標點：函式第一次用到時才算（之後沿用）；拿不到位置就點在懸停點附近
        var t = hackS.to;
        if (typeof t === 'function') { try { t = t(); } catch (e) { t = null; } hackS.to = t || 0; }
        if (t) return t;
        var h = hoverPt(); hackS.to = { x: h.x + 24, y: h.y + 18 }; return hackS.to;
      }
      // 警察蓋章：帽子還沒落地就直接落地（印章不等；Task 4 的蓋章照常）。回傳 true＝落地悶響由這裡播（呼叫端不要再播 copThud）
      function ban(hits, at) {
        if (!copS) return false;
        var now = +nowFn();
        void at; // 蓋章當下（印章不等帽子）：一律用收到的時間
        if (now - copS.t0 < copS.tl) copS.t0 = now - copS.tl - 1e-6; // 1e-6：浮點減法不會剛好差一點沒落地
        if (!copS.thud) { copS.thud = true; api.stats.thud++; sfx('copThud'); }
        copS.tBan = now;
        return true;
      }

      // 游標在 now 的位置：生效前從螢幕中心移到懸停點（在 act 前 0.1 秒到）、到了以後小幅飄動；生效後甩到目標
      function cursorAt(now) {
        if (!hackS) return null;
        var t = now - hackS.t0, c0 = screenCenter();
        if (t < CFG.monIn) return null;
        if (hackS.tHit == null) {
          var hv = hoverPt();
          var dur = Math.max(0.25, hackS.act - CFG.monIn - 0.1);
          var p = BA.cursorPath(t - CFG.monIn, c0, hv, dur);
          var dt = Math.max(0, t - CFG.monIn - dur);
          return { x: p.x + 14 * Math.sin(dt * 5.3) * smooth(dt * 3), y: p.y + 8 * Math.sin(dt * 7.1 + 1) * smooth(dt * 3), down: false };
        }
        return BA.cursorPath(now - hackS.tHit, hackS.from, targetPt(), CFG.flick);
      }

      function frame(now) {
        now = +now;
        if (!hackS && !copS) {
          api.stats.cap = api.stats.monitor = false; api.stats.cursor = null; api.stats.screen = null; api.stats.infect = null;
          if (!drewEmpty) { renderer.clear(); drewEmpty = true; }
          return false;
        }
        var L = monLayout(), live = false;
        // 螢幕
        var ma = 0;
        if (hackS) {
          var t = now - hackS.t0, end = hackS.tHit == null ? hackS.t0 + CFG.maxWait
            : hackS.hold == null ? hackS.tHit + CFG.flick + CFG.monHold
            : hackS.rel != null ? Math.max(hackS.rel, hackS.tHit + CFG.flick + CFG.click) : hackS.hold; // 感染：到 release（蓋章）或 hold 為止；最後一下點完才淡出
          ma = smooth(t / CFG.monIn) * (1 - smooth((now - end) / CFG.monOut));
          if (now > end + CFG.monOut) { hackS = null; ma = 0; }
          else live = true;
        }
        monRoot.visible = ma > 0.002;
        if (monRoot.visible) {
          var s = L.w, rise = (1 - smooth((now - (hackS ? hackS.t0 : now)) / CFG.monIn)) * 40;
          monRoot.position.set(L.x, H - L.floor - rise, 0);
          monRoot.rotation.set(0.04, 0.24, 0);
          monUnit.scale.setScalar(s);
          setOpacity(monMat, ma); setOpacity(scrMat, ma); glowMat.opacity = 0.9 * ma;
          var res = hackS && hackS.result && now >= hackS.tHit + CFG.flick ? hackS.result : null;
          if (res && hackS.hold != null && now > hackS.tHit + CFG.flick + CFG.monHold) res = null; // 感染期間：每點一下顯示 monHold 秒，之後回到捲動的程式碼
          drawScreen(now - (hackS ? hackS.t0 : now), res);
          api.stats.screen = res || 'code';
        } else api.stats.screen = null;
        // 游標
        var cp = hackS ? cursorAt(now) : null;
        cursor.visible = !!cp && ma > 0.05;
        ring.visible = false;
        if (cursor.visible) {
          var cs = 30 * (cp.down ? 0.86 : 1);
          cursor.position.set(cp.x, H - cp.y, 1); cursor.scale.set(cs, cs, 1); setOpacity(curMat, ma);
          if (hackS.tHit != null) {
            var rt = now - (hackS.tHit + CFG.flick);
            if (rt >= 0 && rt < 0.45) {
              var rr = 6 + 46 * smooth(rt / 0.45);
              ring.visible = true; ring.position.set(cp.x, H - cp.y, 0.5); ring.scale.set(rr, rr, 1);
              ringMat.color.setHex(hackS.result === 'ok' ? 0x8cffb4 : 0xff5a4a); ringMat.opacity = 1 - rt / 0.45;
            }
          }
        }
        api.stats.cursor = cursor.visible ? { x: cp.x, y: cp.y, down: cp.down } : null;
        lastCur = cp;
        api.stats.infect = hackS && hackS.hold != null ? { clicks: hackS.clicks || 0, released: hackS.rel != null } : null;
        // 警帽
        var ca = 0;
        if (copS) {
          var tc = now - copS.t0, cw = capSize();
          var q = BA.capDrop(tc, { x0: L.x + 0.04 * W, y0: -cw * 0.9, x1: L.x, yFloor: L.capFloor, tLand: copS.tl });
          if (q.landed && !copS.thud) { copS.thud = true; api.stats.thud++; sfx('copThud'); }
          var cend = Math.max(copS.t0 + copS.tl + CFG.settle * 0.5, copS.tBan != null ? copS.tBan + CFG.capHold : copS.t0 + copS.tl + CFG.maxWait);
          ca = 1 - smooth((now - cend) / CFG.capOut);
          if (now > cend + CFG.capOut) { copS = null; ca = 0; }
          else live = true;
          if (copS) {
            // 側傾／點頭時以著地的那一側為支點：整頂帽子抬高 半寬·|sin|（同 BA.carPose 的 lift），不陷進地面
            var lift = cw * (0.46 * Math.abs(Math.sin(q.rotZ)) + 0.5 * Math.abs(Math.sin(q.rotX)));
            capRoot.position.set(q.x, H - q.y + lift, 0);
            capTilt.rotation.set(0.16 + q.rotX, 0.42, q.rotZ);   // 微微俯視帽頂、正面偏向牌桌，帽帶的 POLICE 看得到
            capUnit.scale.set(cw * (1 + q.squash * 0.6), cw * (1 - q.squash), cw * (1 + q.squash * 0.6));
            capUnit.position.set(0, 0, 0);
            setOpacity(capMat, ca);
            var hgt = Math.max(0, L.capFloor - q.y), sk = 1 / (1 + hgt / 220);
            shadow.position.set(q.x, H - L.capFloor + 1, -cw * 0.1);
            shadow.scale.set(cw * 1.25 * (1.4 - 0.4 * sk), cw * 0.8 * (1.4 - 0.4 * sk), 1);
            shadowMat.opacity = ca * sk * 0.9;
            api.stats.capLanded = q.landed; api.stats.capY = q.y;
          }
        }
        capRoot.visible = ca > 0.002; shadow.visible = capRoot.visible;
        api.stats.cap = capRoot.visible; api.stats.monitor = monRoot.visible;
        if (!live) { if (!drewEmpty) { renderer.clear(); drewEmpty = true; canvas.style.visibility = 'hidden'; } return false; }
        // 暫停（now 沒變）時不重畫
        var k = now + '|' + W + 'x' + H;
        if (k === lastKey) return true;
        lastKey = k; lastNow = now;
        if (canvas.style.visibility !== 'visible') canvas.style.visibility = 'visible';
        renderer.autoClear = true; renderer.render(scene, camera);
        renderer.autoClear = false; renderer.render(ui, uiCam); renderer.autoClear = true;
        drewEmpty = false; frames++; api.stats.drawn = frames;
        return true;
      }

      function clear() {
        hackS = null; copS = null; lastCur = null; lastKey = ''; scrKey = '';
        monRoot.visible = capRoot.visible = shadow.visible = cursor.visible = ring.visible = false;
        api.stats.cap = api.stats.monitor = false; api.stats.cursor = null; api.stats.screen = null; api.stats.infect = null; api.stats.capLanded = false;
        renderer.clear(); drewEmpty = true; canvas.style.visibility = 'hidden';
      }

      function dispose() {
        try {
          disposables.forEach(function (d) { try { d.dispose(); } catch (e) { /* 略 */ } });
          envRT.dispose(); renderer.dispose();
        } catch (e) { /* 略 */ }
      }

      // 預熱（RW2）：貼圖解碼完後一次編譯所有材質、上傳所有貼圖，第一次出場不卡
      var ready = Promise.all(texReady).then(function () {
        try {
          drawScreen(0, null);
          monRoot.visible = capRoot.visible = shadow.visible = cursor.visible = ring.visible = true;
          setOpacity(monMat, 1); setOpacity(scrMat, 1); setOpacity(capMat, 1); setOpacity(curMat, 1);
          renderer.compile(scene, camera); renderer.compile(ui, uiCam);
          [monMat.map, capMat.map, scrTex, curTex, glowMat.map, shadowMat.map].forEach(function (t) { if (t && renderer.initTexture) renderer.initTexture(t); });
          // compile 只建程式；頂點緩衝上傳、程式連結要等第一次畫。實測第一次出場仍有一幀 ≈ 35 ms，所以這裡在畫面外真的畫一次再清掉
          monRoot.position.set(-1e4, 0, 0); capRoot.position.set(-1e4, 0, 0); shadow.position.set(-1e4, 0, 0); cursor.position.set(-1e4, 0, 0); ring.position.set(-1e4, 0, 0);
          monRoot.scale.setScalar(1); capRoot.scale.setScalar(1);
          [monRoot, capRoot, shadow].forEach(function (x) { x.traverse(function (m) { m.frustumCulled = false; }); });
          cursor.frustumCulled = ring.frustumCulled = false;
          renderer.render(scene, camera); renderer.autoClear = false; renderer.render(ui, uiCam); renderer.autoClear = true;
          [monRoot, capRoot, shadow].forEach(function (x) { x.traverse(function (m) { m.frustumCulled = true; }); });
          cursor.frustumCulled = ring.frustumCulled = true;
          renderer.clear();
          monRoot.visible = capRoot.visible = shadow.visible = cursor.visible = ring.visible = false;
          scrKey = '';
          api.stats.ready = true;
        } catch (e) { try { console.warn('[sceneProps3d] 預熱失敗：', e && e.message || e); } catch (e2) { /* 略 */ } }
      }, function () { try { console.warn('[sceneProps3d] 道具貼圖解碼失敗'); } catch (e2) { /* 略 */ } });

      api.show = show; api.hack = hack; api.click = click; api.release = release; api.ban = ban; api.frame = frame; api.clear = clear; api.resize = resize; api.dispose = dispose;
      api.ready = ready; api.active = function () { return !!(hackS || copS); };
      api.copActive = function () { return !!copS; };
      api._debug = { screenCenter: screenCenter, monLayout: monLayout, scrCanvas: scrCv };
      resize(canvas.clientWidth || 300, canvas.clientHeight || 150, 1);
      return api;
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
