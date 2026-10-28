// Beat Attack W12d — 搭檔 3D 圖騰（three.js）
// 模型：assets/models/pet-lume.js、pet-noct.js（tools/pet-art.py 建模 → tools/build-pet-models.mjs 產生）
// 用途：收藏頁卡片、獲得搭檔揭示視窗。戰鬥 HUD 仍用 SVG（BA.petIconSvg）。
// 任何一步失敗（沒有 three、沒有模型、WebGL 不可用）都回傳 null，由畫面退回 SVG。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  var VIEWS = [];
  var raf = 0;
  var last = 0;
  var warned = false;

  // 金色＝流明（光）、紫羅蘭＝宵（夜）。core 發光、frame 金屬、shard 碎光。
  var PALETTE = {
    LUME: { core: 0xfff3c4, coreGlow: 0xffcf4d, frame: 0xffc247, frameGlow: 0xffab1f, shard: 0xffe9ae, shardGlow: 0xffd25e, key: 0xfff2d0, rim: 0xffb43a },
    NOCT: { core: 0xe6d8ff, coreGlow: 0x9d6bff, frame: 0x8a63e8, frameGlow: 0x7a3cff, shard: 0xd3c2ff, shardGlow: 0xb388ff, key: 0xcfc0ff, rim: 0x7c4dff },
  };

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
      return new THREE.MeshStandardMaterial({ color: pal.core, emissive: pal.coreGlow, emissiveIntensity: 1.5, metalness: 0.15, roughness: 0.35, flatShading: true });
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

  // W13a：圖騰建構抽出來，收藏頁 makeView 與戰鬥 petFx（hexPhys overlay）共用同一份模型／材質。
  // opts.theme：'white' 時柔光改一般混合（白底加法會發髒）；opts.form：W14 外觀階段的保留參數（目前只記在 userData）；
  // opts.glow === false 不建柔光。回傳 { group, glow, fit, geos, mats, texs, dispose }；柔光 glow 不在 group 裡（不跟著擺動），由呼叫端加到場景。
  function buildTotem(id, opts) {
    var THREE = root.THREE;
    var model = BA.petModels && BA.petModels[id];
    var pal = PALETTE[id];
    if (!THREE || !model || !pal) return null;
    opts = opts || {};
    // 模型原始尺寸在 1.3～1.6 之間（Blender 單位），統一縮到畫面高度約 1.2，
    // 否則相機（z=3.3、fov 28 → 可視高約 1.65）會被模型撐滿、邊角被裁掉。
    var span = Math.max.apply(null, (model.size || [1, 1, 1])) || 1;
    var fit = 1.2 / span;
    var group = new THREE.Group();
    group.userData.form = opts.form || 1;
    var geos = [], mats = [], texs = [];
    model.parts.forEach(function (part) {
      var g = geometry(part, model);
      var m = material(THREE, pal, part.mat);
      geos.push(g); mats.push(m);
      group.add(new THREE.Mesh(g, m));
      // 霓虹線框：讓小尺寸也讀得出輪廓
      var edges = new THREE.EdgesGeometry(g, 28);
      geos.push(edges);
      var lm = new THREE.LineBasicMaterial({ color: pal.frameGlow, transparent: true, opacity: part.mat === 'frame' ? 0.55 : 0.28 });
      mats.push(lm);
      group.add(new THREE.LineSegments(edges, lm));
    });
    var glow = null;
    if (opts.glow !== false) {
      // 背後的柔光：小尺寸時補足「發光圖騰」的氛圍
      var glowTex = glowTexture(THREE, pal.coreGlow);
      texs.push(glowTex);
      var white = opts.theme === 'white';
      var glowMat = new THREE.SpriteMaterial({ map: glowTex, color: pal.coreGlow, transparent: true, opacity: white ? 0.35 : 0.55, depthWrite: false, blending: white ? THREE.NormalBlending : THREE.AdditiveBlending });
      mats.push(glowMat);
      glow = new THREE.Sprite(glowMat);
      glow.scale.setScalar(1.7 * fit);
      glow.position.z = -0.5;
    }
    return {
      group: group, glow: glow, fit: fit, pal: pal, geos: geos, mats: mats, texs: texs,
      dispose: function () {
        if (group.parent) group.parent.remove(group);
        if (glow && glow.parent) glow.parent.remove(glow);
        geos.forEach(function (g) { g.dispose(); });
        mats.forEach(function (m) { m.dispose(); });
        texs.forEach(function (t) { t.dispose(); });
      },
    };
  }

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

    var totem = buildTotem(id, { theme: opts.theme, form: opts.form });
    var group = totem.group, fit = totem.fit, geos = totem.geos, mats = totem.mats, texs = totem.texs;
    scene.add(group);
    if (totem.glow) scene.add(totem.glow);

    var ambient = new THREE.AmbientLight(0xffffff, 0.8);
    var key = new THREE.DirectionalLight(pal.key, 1.9);
    key.position.set(1.4, 1.8, 2.2);
    var rim = new THREE.PointLight(pal.rim, 3.0, 9);
    rim.position.set(-1.6, -0.9, 1.5);
    var fill = new THREE.PointLight(0xffffff, 1.2, 9);
    fill.position.set(0.4, 0.2, 2.6);
    scene.add(ambient, key, rim, fill);

    var view = {
      el: el, id: id, size: size, fit: fit, renderer: renderer, scene: scene, camera: camera, group: group,
      geos: geos, mats: mats, texs: texs, t0: (opts.t0 != null ? opts.t0 : (root.performance ? root.performance.now() : Date.now())),
      intro: !!opts.intro, introMs: Math.max(100, opts.introMs || 700), paused: false, form: opts.form || null,
      dispose: function () {
        var i = VIEWS.indexOf(view);
        if (i >= 0) VIEWS.splice(i, 1);
        geos.forEach(function (g) { g.dispose(); });
        mats.forEach(function (m) { m.dispose(); });
        texs.forEach(function (t) { t.dispose(); });
        renderer.dispose();
        if (renderer.domElement && renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
        if (!VIEWS.length && raf) { root.cancelAnimationFrame(raf); raf = 0; }
      },
    };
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

  function paint(view, now, force) {
    if (view.paused) return;
    var t = (now - view.t0) / 1000;
    if (reduced()) {
      view.group.rotation.set(0.04, 0.42, 0);
      view.group.position.y = 0;
      view.group.scale.setScalar(view.fit);
    } else {
      // 只左右擺動 ±0.3 弧度：整圈旋轉會在側面時把環與月牙看成一條線
      view.group.rotation.y = 0.45 + Math.sin(t * 0.55) * 0.3;
      view.group.rotation.x = Math.sin(t * 0.42) * 0.05;
      view.group.position.y = Math.sin(t * 0.9) * 0.035;
      var k = view.intro ? Math.min(1, t * 1000 / view.introMs) : 1; // W13b 升級卡用 introMs: 400
      var e = 1 - Math.pow(1 - k, 3); // ease-out：揭示時由小放大
      view.group.scale.setScalar(view.fit * (0.55 + 0.45 * e));
    }
    view.renderer.render(view.scene, view.camera);
  }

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
    buildTotem: function (id, opts) { return BA.petArt.available(id) ? buildTotem(id, opts) : null; },
    palette: PALETTE,
  };
})(typeof window !== 'undefined' ? window : globalThis);
