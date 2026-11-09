// Beat Attack — 信物 3D 舞台（信念網：搭檔的外觀＝信物，docs/design/belief-network.md 第 11 節）。
// 讀 assets/art/tokens/<陣營>/<信物>-lv<1~3>.glb（製作人生成），在詳情頁舞台上轉；介面和 BA.petArt 的 view 一樣
// （setForm／play／skip／snapshot），所以詳情頁換成信物時其餘程式不用改。檔案還沒到就 load 失敗 → 呼叫端照舊用 petArt 的圖騰。
// 只用 three（vendor/three.min.js）＋GLTFLoader（vendor/three-gltf.min.js），不碰對局。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  var cache = {}; // url → Promise<THREE.Object3D 原型>（複製出來用）

  function load(url) {
    var T = root.THREE;
    if (!T || !T.GLTFLoader) return Promise.reject(new Error('no GLTFLoader'));
    if (!cache[url]) {
      cache[url] = new Promise(function (ok, bad) { new T.GLTFLoader().load(url, function (g) { ok(g.scene); }, undefined, bad); });
      cache[url].catch(function () { delete cache[url]; }); // 之後檔案放進來再試
    }
    return cache[url];
  }

  // 置中、縮到舞台的固定大小（每一層各自量，三層大小一致）
  function fit(T, obj) {
    var box = new T.Box3().setFromObject(obj), size = box.getSize(new T.Vector3()), mid = box.getCenter(new T.Vector3());
    var s = 2 / Math.max(size.x, size.y, size.z, 1e-6);
    var g = new T.Group(); obj.position.sub(mid); g.add(obj); g.scale.setScalar(s);
    return g;
  }

  // urlOf(lv) → 那一層的檔名（沒有就回 null）。opts：{ size, form, drag, spin, onReady, onFail, onForm, onDone }
  function mount(el, urlOf, opts) {
    var T = root.THREE;
    opts = opts || {};
    var size = opts.size || 420, dpr = Math.min(2, root.devicePixelRatio || 1);
    var renderer;
    try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { if (opts.onFail) opts.onFail(e); return null; }
    renderer.setPixelRatio(dpr); renderer.setSize(size, size, false); renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
    var cv = renderer.domElement; cv.className = 'bt-canvas'; cv.style.width = '100%'; cv.style.height = '100%';
    var scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 0.1, 50);
    cam.position.set(0, 2.4, 4.6); cam.lookAt(0, 0, 0); // 從斜上方約 28° 看：平放的東西（懷錶）看得到錶面、立著的也看得到頂
    // 光：環境反射（金屬、黃銅沒有東西可反射會整片發暗）＋左上桌燈＋正面補光＋背後輪廓光
    if (T.RoomEnvironment) { var pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.75; pm.dispose(); }
    scene.add(new T.HemisphereLight(0xfff1d8, 0x2a2016, 0.9));
    var key = new T.DirectionalLight(0xffe2b8, 3.2); key.position.set(-3, 4, 3); scene.add(key); // 桌燈在左上
    var fill = new T.DirectionalLight(0xfff4e6, 1.0); fill.position.set(1.5, 1.5, 5); scene.add(fill);
    var rim = new T.DirectionalLight(0xa8c4ff, 1.2); rim.position.set(3, 1.5, -3); scene.add(rim);
    var pivot = new T.Group(); scene.add(pivot);
    var models = {}, form = opts.form || 1, yaw = 0.5, spin = opts.spin == null ? 0.25 : opts.spin, dragging = null, raf = 0, dead = false, timer = 0, playing = false;

    function show(lv) {
      while (pivot.children.length) pivot.remove(pivot.children[0]);
      if (models[lv]) pivot.add(models[lv]);
    }
    function frame(t) {
      if (dead) return;
      if (!dragging) yaw += spin * 0.016;
      pivot.rotation.y = yaw;
      renderer.render(scene, cam);
      raf = root.requestAnimationFrame(frame);
    }
    function get(lv) {
      if (models[lv]) return Promise.resolve(models[lv]);
      if (!urlOf(lv)) return Promise.reject(new Error('no token for lv' + lv)); // 這一層還沒登記
      return load(urlOf(lv)).then(function (proto) { models[lv] = fit(T, proto.clone(true)); return models[lv]; });
    }
    var view = {
      isToken: true, playing: false, prepped: false,
      setForm: function (lv) { form = lv; get(lv).then(function () { if (!dead && form === lv) show(lv); }).catch(function () {}); },
      // 進化鏈：依序換一層（每層停 0.9 秒），最後停在最後一層
      play: function (chain) {
        if (!chain || !chain.length) return false;
        playing = view.playing = true;
        var i = 0;
        var next = function () {
          if (dead || !playing) return;
          var lv = chain[i];
          view.setForm(lv); if (opts.onForm) opts.onForm(lv);
          if (++i < chain.length) timer = root.setTimeout(next, 900);
          else timer = root.setTimeout(function () { playing = view.playing = false; if (opts.onDone) opts.onDone(); }, 700);
        };
        next();
        return true;
      },
      skip: function () { if (!playing) return false; root.clearTimeout(timer); playing = view.playing = false; if (opts.onDone) opts.onDone(); return true; },
      // 縮圖：已載好的那一層畫一張（沒載好回 null，呼叫端保留原本的圖示）
      snapshot: function (lv) {
        if (!models[lv]) return null;
        var keep = pivot.children[0]; show(lv); pivot.rotation.y = 0.5; renderer.render(scene, cam);
        var url = cv.toDataURL('image/png');
        while (pivot.children.length) pivot.remove(pivot.children[0]); if (keep) pivot.add(keep);
        return url;
      },
      dispose: function () {
        dead = true; root.cancelAnimationFrame(raf); root.clearTimeout(timer);
        cv.removeEventListener('pointerdown', down); root.removeEventListener('pointermove', move); root.removeEventListener('pointerup', up);
        renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss(); cv.remove();
      },
    };
    function down(e) { if (opts.drag) { dragging = { x: e.clientX, yaw: yaw }; cv.setPointerCapture && cv.setPointerCapture(e.pointerId); } }
    function move(e) { if (dragging) yaw = dragging.yaw + (e.clientX - dragging.x) * 0.012; }
    function up() { dragging = null; }
    cv.addEventListener('pointerdown', down); root.addEventListener('pointermove', move); root.addEventListener('pointerup', up);

    // 先載目前這一層：成功才把畫布放上舞台（失敗＝檔案還沒到，交回呼叫端用舊圖騰）；其餘兩層背景預載，好了才出縮圖
    get(form).then(function () {
      if (dead) return;
      el.appendChild(cv); show(form); frame(0);
      if (opts.onReady) opts.onReady(view);
      Promise.all([1, 2, 3].map(function (lv) { return get(lv).catch(function () { return null; }); })).then(function () {
        if (dead) return; view.prepped = true; if (opts.onPrep) opts.onPrep();
      });
    }).catch(function (err) { if (!dead) { view.dispose(); if (opts.onFail) opts.onFail(err); } });
    return view;
  }

  BA.beliefToken = { mount: mount, load: load };
})(typeof globalThis !== 'undefined' ? globalThis : this);
