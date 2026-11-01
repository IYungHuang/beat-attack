// Beat Attack W12d — 搭檔 3D 圖騰（three.js）
// 模型：assets/models/pet-lume.js、pet-noct.js（tools/pet-art.py 建模 → tools/build-pet-models.mjs 產生）
// 用途：收藏頁卡片、獲得搭檔揭示視窗。戰鬥 HUD 仍用 SVG（BA.petIconSvg）。
// W14a：三階段外觀 form 1/2/3（＝羈絆等級）。1＝W12d 模型；2＝1＋程式化配件（軌道環／星屑衛星）＋調色；
//       3＝Blender 新輪廓 assets/models/pet-<id>-f3.js（BA.petModels.<ID>_F3）。升級卡變身走 makeView 的 opts.morph。
// 任何一步失敗（沒有 three、沒有模型、WebGL 不可用）都回傳 null，由畫面退回 SVG。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  var VIEWS = [];
  var raf = 0;
  var last = 0;
  var warned = false;
  var warnedF3 = false;

  // 金色＝流明（光）、紫羅蘭＝宵（夜）。core 發光、frame 金屬、shard 碎光。
  var PALETTE = {
    LUME: { core: 0xfff3c4, coreGlow: 0xffcf4d, frame: 0xffc247, frameGlow: 0xffab1f, shard: 0xffe9ae, shardGlow: 0xffd25e, key: 0xfff2d0, rim: 0xffb43a },
    NOCT: { core: 0xe6d8ff, coreGlow: 0x9d6bff, frame: 0x8a63e8, frameGlow: 0x7a3cff, shard: 0xd3c2ff, shardGlow: 0xb388ff, key: 0xcfc0ff, rim: 0x7c4dff },
  };

  // W14a：各形態的調色（只在寵物色系內偏移；主題差異仍只在柔光混合方式）
  var FORM_TINT = {
    LUME: {
      2: { frame: 0xffd47a, frameGlow: 0xffbe3d, coreGlow: 0xffd966, coreBoost: 2.1 },
      3: { core: 0xffffff, coreGlow: 0xffd36b, frame: 0xffe7a8, frameGlow: 0xffc24d, shard: 0xfff6d6, shardGlow: 0xffe08a, coreBoost: 1.9, glowScale: 1.95 },
    },
    NOCT: {
      2: { frame: 0x7f7cff, frameGlow: 0x6a5cff, coreGlow: 0xb08bff, coreBoost: 2.1 },
      3: { core: 0xf4ecff, coreGlow: 0xc59bff, frame: 0xa58cff, frameGlow: 0x8f6bff, shard: 0xe9dcff, shardGlow: 0xc6a4ff, coreBoost: 1.9, glowScale: 1.95 },
    },
  };
  function formPal(id, form) {
    var base = PALETTE[id], tint = FORM_TINT[id] && FORM_TINT[id][form];
    if (!tint) return base;
    var out = {};
    for (var k in base) out[k] = base[k];
    for (var j in tint) out[j] = tint[j];
    return out;
  }
  function now() { return root.performance ? root.performance.now() : Date.now(); }
  // W14d：拖曳旋轉（pointer；touch-action pan-y 讓手機直向捲動照常）。動畫中按下＝跳過。
  function attachDrag(view) {
    var c = view.renderer.domElement, px = 0, pt = 0, down = false, moved = 0;
    c.style.touchAction = 'pan-y';
    c.style.cursor = 'grab';
    c.style.pointerEvents = 'auto';
    c.addEventListener('pointerdown', function (e) {
      if (view.playing) { view.skip(); return; }
      down = true; moved = 0; px = e.clientX; pt = now();
      view.dragging = true; view.vel = 0;
      c.style.cursor = 'grabbing';
      try { c.setPointerCapture(e.pointerId); } catch (er) { /* 舊瀏覽器 */ }
    });
    c.addEventListener('pointermove', function (e) {
      if (!down) return;
      var dx = e.clientX - px, t = now(), dt = Math.max(1, t - pt);
      px = e.clientX; pt = t; moved += Math.abs(dx);
      var d = dx * 0.012;
      view.yaw += d;
      view.vel = d / (dt / 1000);
    });
    function up() {
      if (!down) return;
      down = false; view.dragging = false; c.style.cursor = 'grab';
      if (moved < 4) view.vel = 0;
      view.vel = Math.max(-8, Math.min(8, view.vel));
    }
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('lostpointercapture', up);
  }
  function clampForm(f) { return Math.max(1, Math.min(3, (f || 1) | 0)); }

  function reduced() {
    if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    return !!(root.document && root.document.body && root.document.body.classList.contains('reduced-motion'));
  }

  var supported = null;
  function webglOK() {
    if (supported !== null) return supported;
    try {
      var c = root.document.createElement('canvas');
      var gl = c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) { supported = false; return supported; }
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      supported = true;
    } catch (e) { supported = false; }
    return supported;
  }

  function decode(b64, Ctor, bytesPer) {
    var bin = root.atob(b64);
    var u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Ctor(u8.buffer, 0, u8.length / bytesPer);
  }

  // Blender 是 Z 軸向上、three 是 Y 軸向上。解碼時直接換軸（x, z, -y）：
  // 這是純旋轉（det = +1，三角形繞向不變），group 的 rotation 就全部留給動畫用。
  function geometry(part, model) {
    var q = decode(part.pos, Int16Array, 2);
    var pos = new Float32Array(q.length);
    for (var i = 0; i < q.length; i += 3) {
      pos[i] = model.off[0] + q[i] * model.scale;
      pos[i + 1] = model.off[2] + q[i + 2] * model.scale;
      pos[i + 2] = -(model.off[1] + q[i + 1] * model.scale);
    }
    var g = new root.THREE.BufferGeometry();
    g.setAttribute('position', new root.THREE.BufferAttribute(pos, 3));
    g.setIndex(new root.THREE.BufferAttribute(decode(part.idx, Uint16Array, 2), 1));
    g.computeVertexNormals();
    return g;
  }

  function material(THREE, pal, kind) {
    if (kind === 'core') {
      return new THREE.MeshStandardMaterial({ color: pal.core, emissive: pal.coreGlow, emissiveIntensity: pal.coreBoost || 1.5, metalness: 0.15, roughness: 0.35, flatShading: true });
    }
    if (kind === 'void') { // W14a 蝕月黑核：幾乎不發光，靠外圈日冕襯出輪廓
      return new THREE.MeshStandardMaterial({ color: 0x0b0716, emissive: 0x1a0b33, emissiveIntensity: 0.4, metalness: 0.2, roughness: 0.5, flatShading: true });
    }
    if (kind === 'shard') {
      return new THREE.MeshStandardMaterial({ color: pal.shard, emissive: pal.shardGlow, emissiveIntensity: 1.0, metalness: 0.45, roughness: 0.3, flatShading: true });
    }
    return new THREE.MeshStandardMaterial({ color: pal.frame, emissive: pal.frameGlow, emissiveIntensity: 0.55, metalness: 0.9, roughness: 0.26, flatShading: true });
  }

  function glowTexture(THREE, hex) {
    var c = root.document.createElement('canvas');
    c.width = c.height = 128;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    var r = (hex >> 16) & 255, gg = (hex >> 8) & 255, b = hex & 255;
    grad.addColorStop(0, 'rgba(255,255,255,.85)');
    grad.addColorStop(0.32, 'rgba(' + r + ',' + gg + ',' + b + ',.42)');
    grad.addColorStop(1, 'rgba(' + r + ',' + gg + ',' + b + ',0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    var tex = new THREE.CanvasTexture(c);
    if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // W14a Lv2 配件：一道傾斜軌道環（Mesh＋EdgesGeometry）＋一組 InstancedMesh 衛星，衛星沿環公轉。
  // 全部用既有材質種類（frame／shard），衛星是 InstancedMesh（prepare／makeView 時一併預編譯）。
  // 尺寸是 Blender 單位（group 之後整體乘 fit）；半徑壓在模型高度內，直立判定不變。
  function addFormAccessories(THREE, id, group, pal, geos, mats) {
    var lume = id === 'LUME';
    var spec = lume
      ? { R: 0.70, tube: 0.014, n: 8, gem: 0.05, tilt: [0.92, 0, 0.32], speed: 0.55, inner: null }
      : { R: 0.62, tube: 0.008, n: 14, gem: 0.028, tilt: [1.08, 0, -0.38], speed: 0.32, inner: 0.30 };
    var holder = new THREE.Group();
    holder.name = 'petFormAcc';
    holder.rotation.set(spec.tilt[0], spec.tilt[1], spec.tilt[2]);
    var ringG = new THREE.TorusGeometry(spec.R, spec.tube, 6, 72);
    var ringM = material(THREE, pal, 'frame');
    geos.push(ringG); mats.push(ringM);
    holder.add(new THREE.Mesh(ringG, ringM));
    var ringE = new THREE.EdgesGeometry(ringG, 28);
    var ringL = new THREE.LineBasicMaterial({ color: pal.frameGlow, transparent: true, opacity: 0.5 });
    geos.push(ringE); mats.push(ringL);
    holder.add(new THREE.LineSegments(ringE, ringL));
    var orbit = new THREE.Group();
    var gemG = new THREE.OctahedronGeometry(spec.gem, 0);
    var gemM = material(THREE, pal, 'shard');
    geos.push(gemG); mats.push(gemM);
    var inst = new THREE.InstancedMesh(gemG, gemM, spec.n);
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (var i = 0; i < spec.n; i++) {
      var a = Math.PI * 2 * i / spec.n;
      var k = lume ? 1 : (0.6 + 0.4 * ((i * 7) % 5) / 4); // 宵的星屑大小不一
      v.set(Math.cos(a) * spec.R, Math.sin(a) * spec.R, 0);
      q.setFromAxisAngle(sc.set(0, 0, 1), a);
      m4.compose(v, q, sc.set(k, lume ? 1.8 : k, k));
      inst.setMatrixAt(i, m4);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.name = 'petFormSats';
    orbit.add(inst);
    holder.add(orbit);
    group.add(holder);
    if (spec.inner) {
      // 弦月：核心外一道正面細環，讓月牙看起來更「滿」
      var inG = new THREE.TorusGeometry(spec.inner, 0.022, 6, 48);
      var inM = material(THREE, pal, 'frame');
      geos.push(inG); mats.push(inM);
      var inner = new THREE.Mesh(inG, inM);
      inner.name = 'petFormInner';
      group.add(inner);
    }
    return function (t) { orbit.rotation.z = t * spec.speed; };
  }

  // W13a：圖騰建構抽出來，收藏頁 makeView 與戰鬥 petFx（hexPhys overlay）共用同一份模型／材質。
  // opts.theme：'white' 時柔光改一般混合（白底加法會發髒）；opts.form：W14a 外觀階段 1/2/3（見檔頭）；
  // opts.glow === false 不建柔光。回傳 { group, glow, fit, form, geos, mats, texs, update, dispose }；
  // 柔光 glow 不在 group 裡（不跟著擺動），由呼叫端加到場景。update(t秒) 只轉 Lv2 衛星（不配置物件）。
  function buildTotem(id, opts) {
    var THREE = root.THREE;
    opts = opts || {};
    var form = clampForm(opts.form);
    var model = BA.petModels && (form === 3 ? BA.petModels[id + '_F3'] : BA.petModels[id]);
    if (!model && form === 3) {
      // Lv3 模型沒載到：退回 Lv1 外觀（不影響玩法）
      if (!warnedF3) { warnedF3 = true; console.info('petArt: 缺少 ' + id + '_F3 模型，改用 Lv1 外觀'); }
      form = 1; model = BA.petModels && BA.petModels[id];
    }
    var pal = PALETTE[id] && formPal(id, form);
    if (!THREE || !model || !pal) return null;
    // 模型原始尺寸在 1.3～1.6 之間（Blender 單位），統一縮到畫面高度約 1.2，
    // 否則相機（z=3.3、fov 28 → 可視高約 1.65）會被模型撐滿、邊角被裁掉。
    var span = Math.max.apply(null, (model.size || [1, 1, 1])) || 1;
    var fit = 1.2 / span;
    var group = new THREE.Group();
    group.userData.form = form;
    group.userData.pet = id;
    var geos = [], mats = [], texs = [];
    model.parts.forEach(function (part) {
      var g = geometry(part, model);
      var m = material(THREE, pal, part.mat);
      geos.push(g); mats.push(m);
      var mesh = new THREE.Mesh(g, m);
      mesh.userData.mat = part.mat; // W14c：奧義光翼要從 shard 切出左右翼
      group.add(mesh);
      // 霓虹線框：讓小尺寸也讀得出輪廓（黑核不描線）
      if (part.mat === 'void') return;
      var edges = new THREE.EdgesGeometry(g, 28);
      geos.push(edges);
      var lm = new THREE.LineBasicMaterial({ color: pal.frameGlow, transparent: true, opacity: part.mat === 'frame' ? 0.55 : 0.28 });
      mats.push(lm);
      group.add(new THREE.LineSegments(edges, lm));
    });
    var update = form === 2 ? addFormAccessories(THREE, id, group, pal, geos, mats) : null;
    var glow = null;
    if (opts.glow !== false) {
      // 背後的柔光：小尺寸時補足「發光圖騰」的氛圍
      var glowTex = glowTexture(THREE, pal.coreGlow);
      texs.push(glowTex);
      var white = opts.theme === 'white';
      var glowMat = new THREE.SpriteMaterial({ map: glowTex, color: pal.coreGlow, transparent: true, opacity: white ? 0.35 : 0.55, depthWrite: false, blending: white ? THREE.NormalBlending : THREE.AdditiveBlending });
      mats.push(glowMat);
      glow = new THREE.Sprite(glowMat);
      glow.scale.setScalar((pal.glowScale || 1.7) * fit);
      glow.position.z = -0.5;
    }
    var disposed = false;
    return {
      group: group, glow: glow, fit: fit, form: form, pal: pal, geos: geos, mats: mats, texs: texs,
      update: function (t) { if (update) update(t); },
      dispose: function () {
        if (disposed) return;
        disposed = true;
        if (group.parent) group.parent.remove(group);
        if (glow && glow.parent) glow.parent.remove(glow);
        geos.forEach(function (g) { g.dispose(); });
        mats.forEach(function (m) { m.dispose(); });
        texs.forEach(function (t) { t.dispose(); });
      },
    };
  }

  // W14a 升級卡變身時間軸（ms，從掛載起算）：舊形態登場 → 白光包覆＋縮放脈衝（亮到頂時換形態）→ 新形態轉一圈定格
  var MORPH = { intro: 400, wrap: [400, 700], swap: 550, spin: [700, 1000] };
  // W14d 展示頁：鏈式變身（Lv1→Lv2→Lv3）兩段之間的停頓；第二段起不再播登場放大，直接從白光開始
  var CHAIN_GAP = 250;
  var REPLAY_LEAD = 150; // 重播：按下後 150 ms 開始第一段白光

  function makeView(el, id, opts) {
    var THREE = root.THREE;
    var pal = PALETTE[id];
    if (!THREE || !(BA.petModels && BA.petModels[id]) || !pal) return null;

    var size = Math.max(48, Math.round(opts.size || el.clientWidth || 96));
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch (e) { return null; }
    if (!renderer || !renderer.getContext()) return null;
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    renderer.setSize(size, size, false);
    renderer.setClearColor(0x000000, 0);
    if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    el.textContent = '';
    el.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
    camera.position.set(0, 0, 3.3);
    camera.lookAt(0, 0, 0);

    var ambient = new THREE.AmbientLight(0xffffff, 0.8);
    var key = new THREE.DirectionalLight(pal.key, 1.9);
    key.position.set(1.4, 1.8, 2.2);
    var rim = new THREE.PointLight(pal.rim, 3.0, 9);
    rim.position.set(-1.6, -0.9, 1.5);
    var fill = new THREE.PointLight(0xffffff, 1.2, 9);
    fill.position.set(0.4, 0.2, 2.6);
    scene.add(ambient, key, rim, fill);

    // 每個形態一個 totem（同一個 renderer／場景），切換只改 visible
    var totems = {};
    // W14d：opts.chain＝[1,2,3] 之類的形態序列 → 依序變身（每段一個 morph，其餘排隊）
    var chain = Array.isArray(opts.chain) ? opts.chain.map(clampForm) : null;
    var segs = chain ? chain.slice(1).map(function (f, i) { return { from: chain[i], to: f }; }).filter(function (sg) { return sg.from !== sg.to; }) : [];
    var morph = null, queue = [];
    if (chain) {
      if (segs.length && !reduced()) { morph = segs[0]; queue = segs.slice(1); }
    } else {
      morph = opts.morph && !reduced() ? { from: clampForm(opts.morph.from), to: clampForm(opts.morph.to) } : null;
      if (morph && morph.from === morph.to) morph = null;
    }
    var startForm = clampForm(chain ? (morph ? morph.from : chain[chain.length - 1]) : morph ? morph.from : (opts.morph ? opts.morph.to : opts.form));
    // 預建清單：變身用到的形態＋opts.forms（展示頁縮圖要三個都有）
    var prewarm = [];
    function want(f) { f = clampForm(f); if (prewarm.indexOf(f) < 0) prewarm.push(f); }
    if (morph) { want(morph.from); want(morph.to); }
    queue.forEach(function (sg) { want(sg.to); });
    segs.forEach(function (sg) { want(sg.from); want(sg.to); });
    (opts.forms || []).forEach(want);
    var needFlash = !!morph || segs.length > 0;
    function ensure(f) {
      if (totems[f]) return totems[f];
      var t = buildTotem(id, { theme: opts.theme, form: f });
      if (!t) return null;
      t.group.visible = false;
      if (t.glow) t.glow.visible = false;
      scene.add(t.group);
      if (t.glow) scene.add(t.glow);
      totems[f] = t;
      return t;
    }
    function show(f) {
      var t = ensure(f) || ensure(1);
      Object.keys(totems).forEach(function (k) {
        var o = totems[k], on = o === t;
        o.group.visible = on;
        if (o.glow) o.glow.visible = on;
      });
      view.totem = t; view.group = t.group; view.fit = t.fit; view.form = t.form;
      return t;
    }

    var flash = null;
    if (needFlash) {
      // 白光包覆：一張預先建好的柔光 Sprite（白主題用一般混合＋暖白，避免白底上看不見）
      var white = opts.theme === 'white';
      var ftex = glowTexture(THREE, white ? 0xffe2a0 : 0xffffff);
      var fmat = new THREE.SpriteMaterial({ map: ftex, color: white ? 0xfff1c9 : 0xffffff, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: white ? THREE.NormalBlending : THREE.AdditiveBlending });
      flash = new THREE.Sprite(fmat);
      flash.renderOrder = 10;
      flash.position.z = 0.4;
      flash.userData.tex = ftex;
      scene.add(flash);
      // 新形態不在掛載這一拍建（避免掛載＋建兩份＋編譯擠成一個 long task）：下一個 task 再建＋預編譯，換形前一定完成
    }

    var view = {
      el: el, id: id, size: size, fit: 1, renderer: renderer, scene: scene, camera: camera, group: null, totem: null, form: 1,
      t0: (opts.t0 != null ? opts.t0 : (root.performance ? root.performance.now() : Date.now())),
      intro: !!opts.intro || !!morph, introMs: morph ? MORPH.intro : Math.max(100, opts.introMs || 700), paused: false,
      morph: morph, flash: flash, swapped: false,
      // W14d：鏈式變身狀態。mt0＝目前這段 morph 的時間原點；playing＝鏈還沒播完
      mt0: null, queue: queue, chain: !!chain, playing: !!(chain && morph), segIntro: true,
      onForm: opts.onForm || null, onDone: opts.onDone || null,
      spin: opts.spin || 0, yaw: 0, vel: 0, dragging: false, lastNow: 0,
      // W14a 收藏頁預覽：切換形態（第一次切到才建，之後沿用）
      setForm: function (f) { view.morph = null; view.queue = []; view.playing = false; view.intro = false; show(clampForm(f)); paint(view, now(), true); return view.form; },
      _show: function (f) { if (!view.prepped) prep(); return show(f); },
      prepped: !prewarm.length || (prewarm.length === 1 && !needFlash),
      // W14d：跳過（點舞台／按鍵）：立刻到最終形態，白光關掉，回呼 onForm／onDone
      skip: function () {
        if (!view.playing) return false;
        var last = view.queue.length ? view.queue[view.queue.length - 1].to : view.morph ? view.morph.to : view.form;
        view.queue = []; view.morph = null; view.playing = false; view.intro = false; view.swapped = true;
        show(last);
        if (flash) flash.visible = false;
        if (view.onForm) view.onForm(view.form);
        if (view.onDone) view.onDone(true);
        paint(view, now(), true);
        return true;
      },
      // W14d：重播鏈（forms 例如 [1,2,3]）；減少動態時直接最終形態
      play: function (forms) {
        var list = (forms || []).map(clampForm);
        var ss = list.slice(1).map(function (f, i) { return { from: list[i], to: f }; }).filter(function (sg) { return sg.from !== sg.to; });
        if (!ss.length || !flash || reduced()) {
          view.morph = null; view.queue = []; view.playing = false;
          show(list.length ? list[list.length - 1] : view.form);
          if (view.onForm) view.onForm(view.form);
          if (view.onDone) view.onDone(false);
          paint(view, now(), true);
          return false;
        }
        if (!view.prepped) prep();
        ss.forEach(function (sg) { ensure(sg.to); });
        view.morph = ss[0]; view.queue = ss.slice(1); view.playing = true; view.swapped = false;
        view.intro = false; view.segIntro = false;
        view.mt0 = now() + REPLAY_LEAD - MORPH.wrap[0];
        show(ss[0].from);
        if (view.onForm) view.onForm(view.form);
        return true;
      },
      // W14d：同一個 renderer 出某形態的靜態縮圖（dataURL）；畫完馬上用目前狀態重畫，畫面不會閃到別的形態
      snapshot: function (f) {
        var cur = view.form, t = ensure(clampForm(f));
        if (!t) return null;
        show(t.form);
        var fv = flash && flash.visible;
        if (flash) flash.visible = false;
        t.group.rotation.set(0.04, 0.42, 0); t.group.position.y = 0; t.group.scale.setScalar(t.fit);
        t.update(0);
        renderer.render(scene, camera);
        var url = null;
        try {
          // 縮到 thumb px 再編碼（比整張大畫布 toDataURL 快、字串小）
          var tw = Math.max(48, opts.thumb || 192), cv = root.document.createElement('canvas');
          cv.width = tw; cv.height = tw;
          cv.getContext('2d').drawImage(renderer.domElement, 0, 0, tw, tw);
          url = cv.toDataURL('image/png');
        } catch (e) { url = null; }
        show(cur);
        if (flash) flash.visible = fv;
        paint(view, now(), true);
        return url;
      },
      dispose: function () {
        var i = VIEWS.indexOf(view);
        if (i >= 0) VIEWS.splice(i, 1);
        Object.keys(totems).forEach(function (k) { totems[k].dispose(); });
        if (flash) { flash.material.dispose(); flash.userData.tex.dispose(); }
        renderer.dispose();
        if (renderer.domElement && renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
        if (!VIEWS.length && raf) { root.cancelAnimationFrame(raf); raf = 0; }
      },
    };
    function prep() {
      // 預編譯：所有預建形態＋白光一起編一次（compile 只看 visible 的物件），之後變身只改 visible／transform
      if (view.prepped || !VIEWS.includes(view)) return;
      view.prepped = true;
      prewarm.forEach(ensure);
      var cur = view.form, fv = flash && flash.visible;
      Object.keys(totems).forEach(function (k) { totems[k].group.visible = true; if (totems[k].glow) totems[k].glow.visible = true; });
      if (flash) flash.visible = true;
      try { renderer.compile(scene, camera); } catch (e) { /* 編不了就第一幀再編 */ }
      if (flash) flash.visible = fv;
      show(cur);
      if (opts.onPrep) opts.onPrep(view);
    }
    if (!view.prepped) root.setTimeout(prep, 0); // 掛載這一拍只建起始形態（第一幀照常編）；其他形態＋白光下一個 task 再建＋編
    if (opts.drag) attachDrag(view);
    show(startForm);
    VIEWS.push(view);
    paint(view, root.performance ? root.performance.now() : Date.now(), true);
    loop();
    return view;
  }

  function visible(view) {
    var el = view.el;
    if (!el || !el.isConnected) return false;
    if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return false;
    return el.getClientRects().length > 0;
  }

  function sway(view, t, nowMs) {
    if (view.spin || view.yaw || view.vel) {
      // W14d 展示頁：自動慢轉（view.spin 圈／秒）＋拖曳的 yaw；放手後慣性衰減回自動轉
      var dt = view.lastNow ? Math.min(0.1, Math.max(0, (nowMs - view.lastNow) / 1000)) : 0;
      view.lastNow = nowMs;
      if (!view.dragging) {
        view.yaw += (view.spin * Math.PI * 2 + view.vel) * dt;
        view.vel *= Math.exp(-dt * 3);
        if (Math.abs(view.vel) < 0.01) view.vel = 0;
      }
      view.group.rotation.y = 0.45 + view.yaw;
      view.group.rotation.x = Math.sin(t * 0.42) * 0.05;
      view.group.position.y = Math.sin(t * 0.9) * 0.035;
      return;
    }
    // 只左右擺動 ±0.3 弧度：整圈旋轉會在側面時把環與月牙看成一條線
    view.group.rotation.y = 0.45 + Math.sin(t * 0.55) * 0.3;
    view.group.rotation.x = Math.sin(t * 0.42) * 0.05;
    view.group.position.y = Math.sin(t * 0.9) * 0.035;
  }

  function paint(view, now, force) {
    if (view.paused) return;
    var t = (now - view.t0) / 1000;
    var ms = t * 1000;
    if (reduced()) {
      if (view.morph && !view.swapped) { view.swapped = true; showForm(view, view.morph.to); }
      if (view.playing) { view.skip(); return; }
      view.group.rotation.set(0.04, 0.42 + view.yaw, 0); // 減少動態：不自動轉，拖曳仍可
      view.lastNow = now;
      view.group.position.y = 0;
      view.group.scale.setScalar(view.fit);
      if (view.flash) view.flash.visible = false;
      if (view.totem) view.totem.update(0);
    } else if (view.morph && (view.mt0 == null ? ms : now - view.mt0) < MORPH.spin[1] + 40) {
      var m = view.morph;
      var mms = view.mt0 == null ? ms : now - view.mt0;
      if (!view.prepped && mms >= MORPH.wrap[0] - 150) prep(); // 保險：timer 被延遲時，白光開始前一定建好
      if (!view.swapped && mms >= MORPH.swap) { view.swapped = true; showForm(view, m.to); if (view.onForm) view.onForm(view.form); }
      ms = mms;
      sway(view, t, now);
      var k = view.segIntro ? Math.min(1, ms / MORPH.intro) : 1, e = 1 - Math.pow(1 - k, 3);
      var pulse = 1, fl = 0;
      if (ms >= MORPH.wrap[0] && ms < MORPH.wrap[1]) {
        var p = (ms - MORPH.wrap[0]) / (MORPH.wrap[1] - MORPH.wrap[0]);
        pulse = 1 + 0.12 * Math.sin(Math.PI * p);
        fl = Math.sin(Math.PI * p);
      }
      if (ms >= MORPH.spin[0]) {
        var q = Math.min(1, (ms - MORPH.spin[0]) / (MORPH.spin[1] - MORPH.spin[0]));
        view.group.rotation.y -= Math.PI * 2 * Math.pow(1 - q, 3); // 轉一圈、ease-out 定格回擺動
      }
      view.group.scale.setScalar(view.fit * (0.55 + 0.45 * e) * pulse);
      view.flash.visible = fl > 0.001;
      view.flash.material.opacity = 0.95 * fl;
      view.flash.scale.setScalar(view.fit * (0.7 + 0.8 * fl)); // 留在畫布內（不會切出方邊）
      view.totem.update(t);
    } else {
      if (view.morph && !view.swapped) { view.swapped = true; showForm(view, view.morph.to); if (view.onForm) view.onForm(view.form); }
      if (view.flash && view.flash.visible) view.flash.visible = false;
      if (view.chain && view.morph && view.queue.length) {
        // 下一段：CHAIN_GAP 後直接從白光開始（不再播登場放大）
        view.morph = view.queue.shift(); view.swapped = false; view.segIntro = false; view.intro = false;
        view.mt0 = now + CHAIN_GAP - MORPH.wrap[0];
        return paint(view, now, force);
      }
      if (view.playing) { view.playing = false; view.morph = null; view.intro = false; if (view.onDone) view.onDone(false); }
      sway(view, t, now);
      var k2 = view.intro ? Math.min(1, t * 1000 / view.introMs) : 1; // W13b 升級卡用 introMs: 400
      var e2 = 1 - Math.pow(1 - k2, 3); // ease-out：揭示時由小放大
      view.group.scale.setScalar(view.fit * (0.55 + 0.45 * e2));
      view.totem.update(t);
    }
    view.lastNow = now;
    view.renderer.render(view.scene, view.camera);
  }
  function showForm(view, f) { view._show(f); }

  function loop() {
    if (raf) return;
    last = 0;
    var tick = function (now) {
      raf = root.requestAnimationFrame(tick);
      if (root.document.hidden) return;
      if (!VIEWS.length) { root.cancelAnimationFrame(raf); raf = 0; return; }
      for (var i = VIEWS.length - 1; i >= 0; i--) {
        var v = VIEWS[i];
        if (!v.el.isConnected) { v.dispose(); continue; }
        if (!visible(v)) continue;
        paint(v, now, false);
      }
      last = now;
    };
    raf = root.requestAnimationFrame(tick);
  }

  BA.petArt = {
    // 有 three、有模型、WebGL 可用才回傳 true；畫面據此決定要不要退回 SVG。
    available: function (id) {
      if (!root.THREE || !BA.petModels) return false;
      if (id && !BA.petModels[id]) return false;
      if (!webglOK()) { if (!warned) { warned = true; console.info('petArt: WebGL 不可用，搭檔改用 SVG 圖示'); } return false; }
      return true;
    },
    // 掛載到 el；回傳 handle（有 dispose）或 null。
    mount: function (el, id, opts) {
      if (!el) return null;
      opts = opts || {};
      if (!BA.petArt.available(id)) return null;
      var old = el.__petArt;
      if (old && old.dispose) old.dispose();
      var view = makeView(el, id, opts);
      el.__petArt = view;
      return view;
    },
    unmount: function (el) {
      if (!el) return;
      var v = el.__petArt;
      if (v && v.dispose) v.dispose();
      el.__petArt = null;
    },
    _views: function () { return VIEWS.slice(); },
    // 測試／截圖用：把 view 畫在掛載後 ms 毫秒的狀態（會先暫停 loop 對它的更新）
    _paintAt: function (view, ms) { view.paused = false; paint(view, view.t0 + ms, true); view.paused = true; },
    buildTotem: function (id, opts) { return BA.petArt.available(id) ? buildTotem(id, opts) : null; },
    palette: PALETTE,
    MORPH: MORPH,
    CHAIN_GAP: CHAIN_GAP,
  };
})(typeof window !== 'undefined' ? window : globalThis);
