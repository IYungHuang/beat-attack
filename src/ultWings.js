// Beat Attack W14c — 曙光聖域的光翼：流明 Lv3 模型（BA.petArt.buildTotem）切出左右光翼，展開成扇形罩住牌桌。
// 也用在全蝕的發動演出：host.pet＝'NOCT'、host.wings＝false＝只把宵 Lv3 在字的後方升起（不切翼、不退到牌桌後方）。
// 純視覺：只由 index.html 依 ultGo／ultLand／ultEnd 呼叫，不讀寫規則狀態、不用 Math.random。
// 自己一張 WebGL 畫布（低解析度、只在顯示時繪製）；開局時 prepare() 先建好物件並預編譯 shader，觸發時只改 transform／opacity。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  var FAN = 5; // 每邊光翼層數（第 0 層＝模型原本的翼，其餘是往外展開的光羽）

  // 光翼展開的姿態（純函式，Node 測試用）：k＝展開程度 0～1；回傳每層的 [轉角（弧度，往外為正）, 縮放, 不透明度]
  BA.ultWingPose = function (k) {
    var out = [];
    for (var j = 0; j < FAN; j++) {
      var a = k * (0.18 + j * 0.34);              // 越外層轉得越開，最外層約 90°
      var sc = 1 + k * (1.8 - j * 0.18);          // 展開時放大，外層略小
      var op = j === 0 ? 1 : k * (0.9 - j * 0.14); // 光羽隨展開淡入
      out.push([a, sc, Math.max(0, op)]);
    }
    return out;
  };

  BA.createUltWings = function (host) {
    var THREE = root.THREE, doc = root.document;
    var api = { ready: false, visible: false };
    var renderer, scene, camera, totem, pivots = [], wingMats = [], raf = 0, cv = null;
    var st = { k: 0, kTo: 0, op: 0, opTo: 0, rise: 0, riseTo: 0, t0: 0, last: 0 };

    // 從 shard 網格切出左右翼（三角形中心 |x| ≥ 0.45 且高度 ≥ 0.2）；回傳 { rest, L, R } 三個非索引幾何
    function split(geo) {
      var pos = geo.getAttribute('position').array, idx = geo.getIndex().array, buf = { rest: [], L: [], R: [] };
      for (var t = 0; t < idx.length; t += 3) {
        var cx = 0, cy = 0, tri = [];
        for (var k = 0; k < 3; k++) { var i = idx[t + k] * 3; tri.push(pos[i], pos[i + 1], pos[i + 2]); cx += pos[i]; cy += pos[i + 1]; }
        cx /= 3; cy /= 3;
        var to = cy >= 0.2 && cx <= -0.45 ? buf.L : cy >= 0.2 && cx >= 0.45 ? buf.R : buf.rest;
        for (var q = 0; q < 9; q++) to.push(tri[q]);
      }
      var mk = function (a) { var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.computeVertexNormals(); return g; };
      return { rest: mk(buf.rest), L: mk(buf.L), R: mk(buf.R) };
    }

    api.prepare = function (theme) {
      if (api.ready || !THREE || !BA.petArt || !BA.petArt.buildTotem || !host.parent) return false;
      var pet = host.pet || 'LUME', wings = host.wings !== false;
      totem = BA.petArt.buildTotem(pet, { form: 3, theme: theme, glow: false }); // 不要背後柔光：全畫面放大時貼圖方框邊緣會露出來
      if (!totem || totem.form !== 3) { if (totem) totem.dispose(); totem = null; return false; }
      try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' }); } catch (e) { renderer = null; }
      if (!renderer || !renderer.getContext()) { totem.dispose(); totem = null; return false; }
      renderer.setPixelRatio(1); // 柔光圖騰：1 倍解析度就夠（120Hz 實測：有無光翼 p99 都是 16.7 ms，光翼不是瓶頸）
      renderer.setClearColor(0x000000, 0);
      if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
      cv = renderer.domElement; cv.id = host.id || 'ultWings'; cv.classList.add('ult-totem'); cv.setAttribute('aria-hidden', 'true');
      host.parent().insertBefore(cv, host.anchor());
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
      camera.position.set(0, 0, 3.3); camera.lookAt(0, 0, 0);
      var pal = totem.pal;
      var key = new THREE.DirectionalLight(pal.key, 1.9); key.position.set(1.4, 1.8, 2.2);
      var rim = new THREE.PointLight(pal.rim, 3.0, 9); rim.position.set(-1.6, -0.9, 1.5);
      scene.add(new THREE.AmbientLight(0xffffff, 0.8), key, rim);
      // 切出光翼：shard 網格換成「剩下的部分」，左右翼各掛在翼根的轉軸上，再複製成往外展開的光羽
      var shard = wings ? totem.group.children.filter(function (o) { return o.isMesh && o.userData.mat === 'shard'; })[0] : null;
      if (shard) {
        var sp = split(shard.geometry);
        shard.geometry = sp.rest; totem.geos.push(sp.rest, sp.L, sp.R);
        [[sp.L, -1], [sp.R, 1]].forEach(function (pair) {
          var side = pair[1], pivot = new THREE.Group();
          pivot.position.set(side * 0.42, 0.28, 0); // 翼根
          for (var j = 0; j < FAN; j++) {
            var m = j === 0 ? shard.material : new THREE.MeshBasicMaterial({ color: pal.frameGlow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
            if (j > 0) { wingMats.push(m); totem.mats.push(m); }
            var arm = new THREE.Group(), mesh = new THREE.Mesh(pair[0], m);
            mesh.position.set(-side * 0.42, -0.28, 0); // 讓轉軸落在翼根
            arm.add(mesh); arm.userData.side = side; arm.userData.j = j;
            pivot.add(arm);
          }
          totem.group.add(pivot); pivots.push(pivot);
        });
      }
      totem.group.scale.setScalar(totem.fit * 1.25);
      scene.add(totem.group);
      resize();
      renderer.compile(scene, camera); renderer.render(scene, camera); // 預編譯：第一次顯示不卡
      cv.style.opacity = '0';
      api.ready = true;
      return true;
    };
    function resize() {
      if (!renderer) return;
      var r = host.rect(); var w = Math.max(2, Math.round(r.width)), h = Math.max(2, Math.round(r.height));
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    api.resize = resize;
    function pose() {
      var P = BA.ultWingPose(st.k);
      pivots.forEach(function (pv) {
        pv.children.forEach(function (arm) {
          var p = P[arm.userData.j], side = arm.userData.side;
          arm.rotation.z = -side * p[0]; // 左翼往左下、右翼往右下一層層轉開（扇形）
          arm.scale.setScalar(p[1]);
          if (arm.userData.j > 0) arm.children[0].material.opacity = p[2] * 0.75;
        });
      });
      totem.group.position.y = -0.55 + st.rise * 0.55;
      // 對齊自己的牌桌中心（PvE 對戰檢視時牌桌在左 70%，不在畫面正中）：像素偏移換成 z=0 平面上的世界座標
      var cx = host.centerX ? host.centerX() : 0, viewH = 2 * camera.position.z * Math.tan(camera.fov * Math.PI / 360);
      totem.group.position.x = cx * viewH * camera.aspect;
      totem.group.rotation.y = Math.sin(st.last * 0.0004) * 0.12;
      cv.style.opacity = st.op.toFixed(3);
    }
    function loop(now) {
      raf = 0;
      if (!api.ready) return;
      var dt = st.last ? Math.min(50, now - st.last) : 16; st.last = now;
      var ease = function (a, b, rate) { return a + (b - a) * Math.min(1, dt * rate); };
      st.k = ease(st.k, st.kTo, 0.0045); st.op = ease(st.op, st.opTo, 0.006); st.rise = ease(st.rise, st.riseTo, 0.005);
      if (st.kTo > 0.9 && st.opTo > 0) st.k = st.kTo - 0.04 + Math.sin(now * 0.002) * 0.04; // 全展開後慢慢呼吸
      totem.update(now / 1000);
      pose();
      renderer.render(scene, camera);
      if (st.opTo > 0 || st.op > 0.01) raf = root.requestAnimationFrame(loop);
      else { st.op = 0; cv.style.opacity = '0'; api.visible = false; }
    }
    function kick() { if (!raf) { st.last = 0; raf = root.requestAnimationFrame(loop); } }
    // mode：'rise'＝演出中升起並開始展開（在演出層裡、字的後方）；'open'＝落地後退到牌桌後方、全展開；'off'＝收翼淡出
    api.show = function (mode) {
      if (!api.ready) return;
      if (mode === 'rise') { var r = host.rect(); host.stage().insertBefore(cv, host.stage().querySelector('.us-name')); cv.className = 'ult-totem in-stage'; cv.style.left = r.left + 'px'; cv.style.top = r.top + 'px'; cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px'; st.riseTo = 1; st.kTo = 0.6; st.opTo = 1; }
      else if (mode === 'open') { host.parent().insertBefore(cv, host.anchor()); cv.className = 'ult-totem behind'; st.riseTo = 1; st.kTo = 1; st.opTo = 0.6; }
      else { st.kTo = 0; st.opTo = 0; st.riseTo = 0; }
      api.visible = mode !== 'off';
      kick();
    };
    api.reset = function () { st.k = st.kTo = st.op = st.opTo = st.rise = st.riseTo = 0; if (cv) cv.style.opacity = '0'; api.visible = false; if (raf) { root.cancelAnimationFrame(raf); raf = 0; } };
    api.dispose = function () {
      api.reset();
      if (totem) totem.dispose(); totem = null;
      if (renderer) { renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss(); }
      if (cv && cv.parentNode) cv.parentNode.removeChild(cv);
      renderer = scene = camera = cv = null; pivots = []; wingMats = []; api.ready = false;
    };
    api._state = function () { return { k: st.k, op: st.op, rise: st.rise, visible: api.visible, ready: api.ready, wings: pivots.length }; };
    return api;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
