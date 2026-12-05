// Beat Attack — 干擾卡（hex）物理演出（Rapier 原型，純視覺）。
// 規則鐵律：只「訂閱」對局引擎事件（match.on），絕不回寫規則狀態、不取用 Math.random（自帶 PRNG），
// 因此 match-golden／music-golden 逐位元不變。Rapier 載入失敗 → ready=false、所有呼叫 no-op。
// 載入：vendor/rapier3d-compat.min.js（WASM 以 base64 內嵌，file:// 可用）於頁面 load 後才動態插入 <script>，不擋首屏。
// 步進：固定 60 Hz 累加器（與規則時鐘無關，最多 4 子步）；活躍剛體上限 MAX_BODIES，超量回收最舊者。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  var MAX_BODIES = 100, DT = 1 / 60, PX = 62; // 1 世界單位 = 62 CSS px（牌約 38×53 px → 實際 1280 寬下與真牌同級）
  var G_FLOOR = 0x0001, G_CARD = 0x0002, G_SHARD = 0x0004;
  var grp = function (member, filter) { return (member << 16) | filter; };

  var PALETTE = {
    // W13a：beam＝流明光束芯色、beamEdge＝光束外緣、drain＝宵能量流色；additive＝是否用加法混合（白主題不用，避免白底發髒）
    dystopia: { a: 0xe8432f, b: 0xf0e6c8, ink: '#1a1410', face: '#f0e6c8', edge: '#e8432f', fog: 0x9a8f7a, chain: 0x3a3430, glow: 0xe8432f, beam: 0xf0e6c8, beamEdge: 0xe8432f, drain: 0xe8432f, drain2: 0xf2b84b, additive: true },
    neon:     { a: 0xff3fd8, b: 0x37e8ff, ink: '#0a0620', face: '#140a30', edge: '#37e8ff', fog: 0x8f7bff, chain: 0x7a8cff, glow: 0x37e8ff, beam: 0x37e8ff, beamEdge: 0xff3fd8, drain: 0xff3fd8, drain2: 0x37e8ff, additive: true },
    white:    { a: 0x3c485a, b: 0x8fb4ff, ink: '#2a3342', face: '#ffffff', edge: '#3c485a', fog: 0xc9d3e2, chain: 0x8a95a8, glow: 0x6f9bff, beam: 0x8fb4ff, beamEdge: 0x6f9bff, drain: 0x8fb4ff, drain2: 0x6f9bff, additive: false },
  };
  BA.HEX_PALETTE = PALETTE; // W13a：petFx 共用同一套主題色（不另立一套）

  BA.createHexPhysics = function (host) {
    host = host || {};
    var THREE = root.THREE;
    var api = { log: [], ready: false, failed: null, enabled: true,
      stats: { initMs: null, loadMs: null, spawned: 0, recycled: 0, active: 0, peak: 0, steps: 0, stepMsTotal: 0, frames: 0, effects: {} } };
    var R = null, world = null, renderer = null, scene = null, cam = null, canvas = host.canvas;
    if (canvas) canvas.style.visibility = 'hidden';
    var eventQueue = null;
    var parts = [], group = 0;        // { body, col, mesh, born, life, fx, fade }
    var fxs = [];          // 進行中的特效（有自己的 update(t)）
    var timers = [];       // [atMs, fn]（視覺計時，與規則無關）
    var pending = [];      // 函式庫就緒前的事件排隊
    var colCallbacks = new Map(); // collider.handle -> callback
    var W = 1280, H = 800, acc = 0, lastT = 0, raf = 0;
    var FOV = 38;          // 微透視相機視角（於 Z=0 嚴格對齊 CSS 像素，同時具備 3D 景深縮放）
    var isMobile = (typeof navigator !== 'undefined' && (navigator.maxTouchPoints > 1 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)));
    var seed = 0x9e3779b9;
    var rnd = function () { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) % 100000) / 100000; };
    var rr = function (a, b) { return a + (b - a) * rnd(); };
    var now = function () { return (root.performance || Date).now(); };
    var pal = function () { return PALETTE[host.theme ? host.theme() : 'dystopia'] || PALETTE.dystopia; };
    var reduced = function () { return !!(host.reduced && host.reduced()); };

    // ---------- 載入 ----------
    api.boot = function (src) {
      var t0 = now();
      initGfx(); // W13a：renderer 與 Rapier 脫鉤——Rapier 失敗時 layer() 仍可用（寵物演出不依賴物理）
      return new Promise(function (res, rej) {
        if (root.RAPIER) return res();
        var s = document.createElement('script');
        s.src = src || 'vendor/rapier3d-compat.min.js';
        s.async = true;
        s.onload = function () { res(); };
        s.onerror = function () { rej(new Error('rapier script failed to load')); };
        document.head.appendChild(s);
      }).then(function () {
        api.stats.loadMs = Math.round(now() - t0);
        if (!root.RAPIER || !THREE || !canvas) throw new Error('RAPIER/THREE/canvas missing');
        return root.RAPIER.init();
      }).then(function () {
        R = root.RAPIER;
        setup();
        api.ready = true;
        api.stats.initMs = Math.round(now() - t0);
        drainPending();
        return api;
      }).catch(function (e) {
        api.failed = String(e && e.message || e);
        console.warn('[hexPhysics] disabled:', api.failed);
        pending = [];
        return api;
      });
    };

    function drainPending() {
      if (!api.ready || !api.enabled || reduced()) { pending = []; return; }
      var nowMs = now();
      while (pending.length) {
        var item = pending.shift();
        if (nowMs - item.t < 2500) {
          if (item.e) dispatchEvent(item.e, item.snap);
          else if (item.play) play(item.play.id, item.play.toNova);
        }
      }
    }

    // renderer／scene／camera：與 Rapier 無關，boot() 一開始就建立（失敗＝layer() 回 null，petFx 退回 2D）
    function initGfx() {
      if (renderer || api.gfxFailed) return !!renderer;
      try {
        if (!THREE || !canvas) throw new Error('THREE/canvas missing');
        renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
        if (!renderer.getContext()) throw new Error('no WebGL context');
        renderer.setPixelRatio(isMobile ? 1.0 : Math.min(root.devicePixelRatio || 1, 1.5));
        scene = new THREE.Scene();
        cam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 100);
        scene.add(new THREE.HemisphereLight(0xffffff, 0x404050, 1.6));
        var dl = new THREE.DirectionalLight(0xffffff, 1.8); dl.position.set(-3, 5, 8); scene.add(dl);
        resize();
        lastT = now();
        if (!raf) raf = requestAnimationFrame(loop);
        return true;
      } catch (e) {
        renderer = null; scene = null; cam = null;
        api.gfxFailed = String(e && e.message || e);
        console.warn('[hexPhysics] overlay disabled:', api.gfxFailed);
        return false;
      }
    }
    function setup() {
      if (!initGfx()) throw new Error('overlay renderer unavailable');
      world = new R.World({ x: 0, y: -14, z: 0 });
      world.timestep = DT;
      eventQueue = new R.EventQueue(true);
      resize();
      // 地板（畫面底）與前後牆（把物體夾在薄板內，微透視下維持桌面空間感）
      var fb = world.createRigidBody(R.RigidBodyDesc.fixed());
      api._floor = world.createCollider(R.ColliderDesc.cuboid(200, 0.5, 5).setTranslation(0, -H / 2 / PX - 0.5 + 0.35, 0).setFriction(0.9).setCollisionGroups(grp(G_FLOOR, 0xffff)), fb);
      world.createCollider(R.ColliderDesc.cuboid(200, 200, 0.1).setTranslation(0, 0, -1.2).setCollisionGroups(grp(G_FLOOR, 0xffff)), fb);
      world.createCollider(R.ColliderDesc.cuboid(200, 200, 0.1).setTranslation(0, 0, 1.2).setCollisionGroups(grp(G_FLOOR, 0xffff)), fb);
      lastT = now();
      if (!raf) raf = requestAnimationFrame(loop);
    }
    function resize() {
      var r = canvas.getBoundingClientRect();
      W = Math.max(1, r.width || 1280); H = Math.max(1, r.height || 800);
      renderer.setSize(W, H, false);
      cam.aspect = W / H;
      var hWorld = H / PX;
      var dist = (hWorld / 2) / Math.tan((FOV / 2) * Math.PI / 180);
      cam.position.set(0, 0, dist);
      cam.lookAt(0, 0, 0);
      cam.near = Math.max(0.2, dist - 15);
      cam.far = dist + 25;
      cam.updateProjectionMatrix();
      if (api._floor) api._floor.setTranslation({ x: 0, y: -H / 2 / PX - 0.5 + 0.35, z: 0 });
    }
    api.resize = function () { if (renderer) resize(); };

    // DOM rect（相對 canvas）→ 世界座標
    function toWorld(rect) {
      var c = canvas.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0, w: 1, h: 1 };
      var cx = rect.left + rect.width / 2 - c.left, cy = rect.top + rect.height / 2 - c.top;
      return { x: (cx - W / 2) / PX, y: -(cy - H / 2) / PX, w: rect.width / PX, h: rect.height / PX };
    }
    var pt = function (kind, arg) { return toWorld(host.anchor ? host.anchor(kind, arg) : null); };

    // ---------- 素材 ----------
    var texCache = {};
    function cardTex(label, glitch) {
      var p = pal(), key = (host.theme ? host.theme() : '') + label + (glitch ? '!' : '');
      if (texCache[key]) return texCache[key];
      var cv = document.createElement('canvas'); cv.width = 124; cv.height = 172;
      var g = cv.getContext('2d');
      g.fillStyle = p.face; g.fillRect(0, 0, 124, 172);
      g.strokeStyle = p.edge; g.lineWidth = 8; g.strokeRect(6, 6, 112, 160);
      g.fillStyle = p.edge; g.fillRect(14, 120, 96, 3);
      // 手工感：斜向網點
      g.globalAlpha = 0.14; g.fillStyle = p.ink;
      for (var y = 14; y < 160; y += 7) for (var x = 14 + (y % 14 ? 3 : 0); x < 112; x += 7) g.fillRect(x, y, 2, 2);
      g.globalAlpha = 1; g.fillStyle = p.ink; g.textAlign = 'center';
      g.font = 'bold 26px sans-serif'; g.fillText(label, 62, 80);
      g.font = 'bold 13px monospace'; g.fillText('HEX', 62, 146);
      if (glitch) { g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,0,80,.45)'; g.fillRect(0, 60, 124, 10); g.fillStyle = 'rgba(0,255,230,.4)'; g.fillRect(0, 98, 124, 6); }
      var t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      texCache[key] = t;
      return t;
    }
    var geoCache = {};
    var geo = function (k, mk) { return geoCache[k] || (geoCache[k] = mk()); };

    // ---------- 剛體生命週期 ----------
    function addPart(desc, colDesc, mesh, life, fx) {
      // 超量回收最舊者，但不回收「正在組裝中的同一個演出」的剛體（否則關節會接到已刪的剛體 → WASM panic）
      while (parts.length >= MAX_BODIES) {
        var old = null;
        for (var k = 0; k < parts.length; k++) if (parts[k].group !== group) { old = parts[k]; break; }
        if (!old) return null;
        recycle(old);
      }
      var body = world.createRigidBody(desc);
      var col = colDesc ? world.createCollider(colDesc, body) : null;
      scene.add(mesh);
      var p = { body: body, col: col, mesh: mesh, born: now(), life: life, fx: fx, group: group };
      parts.push(p);
      api.stats.spawned++;
      api.stats.active = parts.length;
      api.stats.peak = Math.max(api.stats.peak, parts.length);
      if (fx) api.stats.effects[fx] = (api.stats.effects[fx] || 0) + 1;
      return p;
    }
    function recycle(p) {
      var i = parts.indexOf(p);
      if (i < 0) return;
      parts.splice(i, 1);
      if (p.col) colCallbacks.delete(p.col.handle);
      if (p.body) world.removeRigidBody(p.body);
      scene.remove(p.mesh);
      if (p.mesh.material && p.mesh.material.dispose && !p.mesh.userData.sharedMat) p.mesh.material.dispose();
      p.dead = true;
      api.stats.recycled++;
      api.stats.active = parts.length;
    }
    // 關節隨剛體回收自動消失；handle 會被重用，所以只在兩端都還活著時才手動移除。
    function joint(data, a, b) { return { j: world.createImpulseJoint(data, a.body, b.body, true), a: a, b: b }; }
    function unjoint(w) { if (w && !w.a.dead && !w.b.dead && !w.gone) { w.gone = true; world.removeImpulseJoint(w.j, true); } }
    function later(ms, fn) { timers.push([now() + ms, fn]); }
    // W13a：可被流明提早收尾的控制效果（只記玩家側；dispel 只動畫面部件，不讀也不改規則狀態）
    var live = [], curNova = false, dispelledAt = {};
    function regLive(kind, at, ms, fn) {
      if (curNova) return;
      live.push({ kind: kind, at: { x: at.x, y: at.y, h: at.h || 0 }, until: now() + ms, fn: fn, done: false });
    }
    function mat(color, o) {
      return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.55, metalness: 0.15, transparent: true }, o || {}));
    }
    function cardMesh(label, glitch) {
      var g = geo('card', function () { return new THREE.BoxGeometry(0.62, 0.86, 0.03); });
      var p = pal(), side = mat(p.a), face = mat(0xffffff, { map: cardTex(label, glitch) });
      return new THREE.Mesh(g, [side, side, side, side, face, face]);
    }
    var cardCol = function () { return R.ColliderDesc.cuboid(0.31, 0.43, 0.015).setDensity(1).setRestitution(0.25).setFriction(0.7).setCollisionGroups(grp(G_CARD, G_FLOOR | G_CARD)); };

    // ---------- 特效 ----------
    // STEAL：從受害方「勾住」一張牌（先拉扯抖動 0.18 s），再拋物線翻滾飛到施法方，被吸入。
    function fxSteal(from, to, label) {
      var a = from, b = to, p = pal();
      var m = cardMesh(label);
      var card = addPart(R.RigidBodyDesc.kinematicPositionBased().setTranslation(a.x, a.y, 0), cardCol(), m, 2.4, 'STEAL');
      var line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: p.glow, transparent: true }));
      scene.add(line);
      var T = 0.75, t0 = now(), launched = false, g = -14;
      fxs.push({ update: function (t) {
        var e = (t - t0) / 1000, pos = card.dead ? b : card.body.translation();
        line.geometry.setFromPoints([new THREE.Vector3(b.x, b.y, 0.2), new THREE.Vector3(pos.x, pos.y, 0.2)]);
        line.material.opacity = Math.max(0, 1 - e / (T + 0.2));
        if (card.dead) { /* 被上限回收：只剩線淡出 */ } else if (!launched && e < 0.18) { // 拉扯：鉤子扯兩下
          var k = Math.sin(e * 90) * 0.06 * (1 - e / 0.18);
          card.body.setNextKinematicTranslation({ x: a.x + k + (b.x - a.x) * 0.02 * e / 0.18, y: a.y + k * 0.5, z: 0 });
          card.body.setNextKinematicRotation(quat(0, 0, k * 3));
        } else if (!launched && !card.dead) {
          launched = true;
          card.body.setBodyType(R.RigidBodyType.Dynamic, true);
          card.body.setLinvel({ x: (b.x - a.x) / T, y: (b.y - a.y - 0.5 * g * T * T) / T, z: 0 }, true);
          card.body.setAngvel({ x: rr(-14, 14), y: rr(8, 18), z: rr(-10, 10) }, true);
        } else if (launched && e > T && !card.dead) { // 到站：彈簧吸入並縮小
          var q = card.body.translation(), v = card.body.linvel();
          card.body.setLinvel({ x: v.x * 0.8 + (b.x - q.x) * 2, y: v.y * 0.8 + (b.y - q.y) * 2, z: 0 }, true);
          var s = Math.max(0.05, 1 - (e - T) / 0.5); card.mesh.scale.setScalar(s);
          if (s <= 0.05) recycle(card);
        }
        if (e > 2.4) { scene.remove(line); line.geometry.dispose(); return false; }
        return true;
      } });
      // 被偷走的能量屑跟著飛
      var chipCount = isMobile ? 3 : 6;
      for (var i = 0; i < chipCount; i++) (function (i) {
        later(120 + i * 40, function () {
          var chip = addPart(R.RigidBodyDesc.dynamic().setTranslation(a.x + rr(-0.2, 0.2), a.y + rr(-0.2, 0.2), 0).setGravityScale(0.6)
            .setLinvel((b.x - a.x) / 0.9 + rr(-1, 1), (b.y - a.y + 0.5 * 14 * 0.6 * 0.81) / 0.9 + rr(-1, 1), 0).setAngvel({ x: rr(-20, 20), y: rr(-20, 20), z: 0 }),
          R.ColliderDesc.cuboid(0.05, 0.05, 0.05).setCollisionGroups(grp(G_SHARD, G_FLOOR)),
          new THREE.Mesh(geo('chip', function () { return new THREE.OctahedronGeometry(0.07); }), mat(p.b, { emissive: p.glow, emissiveIntensity: 0.8 })), 1.2, 'STEAL');
          chip.fade = true;
        });
      })(i);
    }

    // LOCK：鎖鏈從一側甩出橫跨軌道（環節＝剛體＋球關節，兩端固定），中央掛鎖頭；鎖結束時關節全斷、碎落。
    // 測試用：跟隨中的鎖鏈（兩端錨點中點 vs 該軌目前中心，世界座標）
    var lockFollows = [];
    api.lockAnchors = function () {
      lockFollows = lockFollows.filter(function (r) { return !r.a.dead && !r.b.dead && now() < r.end; });
      return lockFollows.map(function (r) { var a = r.a.body.translation(), b = r.b.body.translation(); return { lane: r.lane, mid: (a.x + b.x) / 2, laneX: pt('lane', r.lane).x }; });
    };
    // laneId：鎖住的是哪一軌（玩家側才有）。換軌（SWAP／SHIFT／REVERSE）會移動軌道，兩端錨點每幀跟著該軌的目前位置走。
    function fxLock(lane, ms, isNova, laneId) {
      var p = pal();
      // 若是 NOVA 目標，寬度固定在 NOVA 面板內（避免超出兩側邊界），節數縮為 7；一般軌道為 11 節
      var halfSpan = isNova ? Math.min(lane.w * 0.44, 1.35) : Math.max(1.4, lane.w * 0.8);
      var N = isNova ? 7 : 11;
      var x0 = lane.x - halfSpan, x1 = lane.x + halfSpan, y = lane.y;
      var span = (x1 - x0), L = span / N;
      var follow = !isNova && !!laneId;
      var anchorDesc = function (x) { return (follow ? R.RigidBodyDesc.kinematicPositionBased() : R.RigidBodyDesc.fixed()).setTranslation(x, y, 0); };
      var anchorA = addPart(anchorDesc(x0), null, new THREE.Mesh(geo('bolt', function () { return new THREE.CylinderGeometry(0.07, 0.07, 0.06, 10).rotateX(Math.PI / 2); }), mat(p.a, { metalness: 0.7, roughness: 0.3 })), ms / 1000 + 3, 'LOCK');
      var anchorB = addPart(anchorDesc(x1), null, new THREE.Mesh(geo('bolt'), anchorA.mesh.material), ms / 1000 + 3, 'LOCK');
      var links = [], joints = [], prev = anchorA, linkMat = mat(p.chain, { metalness: 0.85, roughness: 0.28, emissive: p.glow, emissiveIntensity: 0.12 });
      for (var i = 0; i < N; i++) {
        var lx = x0 + L * (i + 0.5);
        var m = new THREE.Mesh(geo('link' + Math.round(L * 100), function () { return new THREE.TorusGeometry(L * 0.44, 0.085, 8, 16).scale(1, 0.55, 1); }), linkMat);
        m.userData.sharedMat = true;
        if (i % 2) m.rotation.x = Math.PI / 2;
        // 甩出：從左端依序、帶向下初速，形成一道「啪」的波
        var lk = addPart(R.RigidBodyDesc.dynamic().setTranslation(lx, y + 0.6 * Math.sin(i / N * Math.PI), 0).setLinvel(0, -6 * Math.sin(i / N * Math.PI), 0).setLinearDamping(0.6).setAngularDamping(1.2).setCcdEnabled(true),
          R.ColliderDesc.cuboid(L * 0.45, 0.05, 0.05).setDensity(3).setCollisionGroups(grp(G_CARD, G_FLOOR)), m, ms / 1000 + 3, 'LOCK');
        if (i % 2) lk.body.setRotation(quat(Math.PI / 2, 0, 0), true);
        joints.push(joint(R.JointData.spherical({ x: prev === anchorA ? 0 : L / 2, y: 0, z: 0 }, { x: -L / 2, y: 0, z: 0 }), prev, lk));
        links.push(lk); prev = lk;
      }
      joints.push(joint(R.JointData.spherical({ x: L / 2, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }), prev, anchorB));
      // 掛鎖
      var mid = links[N >> 1];
      var lockG = geo('padlock', function () { var g = new THREE.BoxGeometry(0.3, 0.26, 0.1); return g; });
      var pad = addPart(R.RigidBodyDesc.dynamic().setTranslation(mid.body.translation().x, y - 0.25, 0).setAngularDamping(0.8),
        R.ColliderDesc.cuboid(0.15, 0.13, 0.05).setDensity(4).setCollisionGroups(grp(G_CARD, G_FLOOR)), new THREE.Mesh(lockG, mat(p.a, { metalness: 0.6, roughness: 0.35, emissive: p.a, emissiveIntensity: 0.25 })), ms / 1000 + 3, 'LOCK');
      joints.push(joint(R.JointData.spherical({ x: 0, y: -0.04, z: 0 }, { x: 0, y: 0.2, z: 0 }), mid, pad));
      var shackle = new THREE.Mesh(geo('shackle', function () { return new THREE.TorusGeometry(0.09, 0.025, 6, 12, Math.PI); }), pad.mesh.material);
      shackle.position.y = 0.13; pad.mesh.add(shackle);
      if (follow) {
        var tEnd = now() + ms, ox = lane.x;
        lockFollows.push({ lane: laneId, a: anchorA, b: anchorB, end: tEnd });
        fxs.push({ update: function (t) {
          if (t >= tEnd || anchorA.dead || anchorB.dead) return false; // 鎖結束（斷鏈）或被回收：停止跟隨
          var cur = pt('lane', laneId);
          if (Math.abs(cur.x - ox) < 1e-3 && Math.abs(cur.y - y) < 1e-3) return;
          ox = cur.x; y = cur.y;
          anchorA.body.setNextKinematicTranslation({ x: cur.x - halfSpan, y: cur.y, z: 0 });
          anchorB.body.setNextKinematicTranslation({ x: cur.x + halfSpan, y: cur.y, z: 0 });
          links.concat([pad]).forEach(function (l) { if (!l.dead) l.body.wakeUp(); }); // 靜止後會休眠，錨點移動時要叫醒鏈節
        } });
      }
      // 鎖結束：斷鏈、炸開。W13a 抽成 breakLock：流明 dispel 時立即呼叫（quick＝0.28 s 內淡出），原本的 later 變成 no-op。
      var broken = false;
      var breakLock = function (quick) {
        if (broken) return;
        broken = true;
        lockFollows.forEach(function (r) { if (r.a === anchorA) r.end = 0; });
        joints.forEach(unjoint);
        links.concat([pad]).forEach(function (l) {
          if (l.dead) return;
          l.body.setLinearDamping(0.05);
          l.body.applyImpulse({ x: rr(-0.25, 0.25), y: rr(0.15, 0.45), z: 0 }, true);
          l.body.applyTorqueImpulse({ x: rr(-0.02, 0.02), y: rr(-0.02, 0.02), z: rr(-0.02, 0.02) }, true);
          l.life = (now() - l.born) / 1000 + (quick ? 0.28 : 1.6); l.fade = true;
        });
        [anchorA, anchorB].forEach(recycle);
      };
      later(ms, function () { breakLock(false); });
      if (!isNova) regLive('LOCK', lane, ms, function () { breakLock(true); });
    }

    // FOG：在軌道前方爆出一團碎片，懸浮遮擋約 1.3 s，然後被一陣風推離畫面。
    function fxFog(at) {
      var p = pal(), shardMat = mat(p.fog, { opacity: 0.78, roughness: 0.9, side: THREE.DoubleSide });
      var list = [];
      var shardCount = isMobile ? 16 : 34;
      for (var i = 0; i < shardCount; i++) {
        var k = i % 3, g = geo('shard' + k, function () {
          var s = new THREE.BufferGeometry(); var v = [];
          for (var j = 0; j < 3; j++) { var a = j / 3 * Math.PI * 2 + k; v.push(Math.cos(a) * (0.12 + 0.05 * k), Math.sin(a) * (0.1 + 0.03 * j), (j - 1) * 0.02); }
          s.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); s.computeVertexNormals(); return s;
        });
        var m = new THREE.Mesh(g, shardMat); m.userData.sharedMat = true;
        var ang = rr(0, Math.PI * 2), sp = rr(1.5, 5.5);
        var sh = addPart(R.RigidBodyDesc.dynamic().setTranslation(at.x + rr(-0.15, 0.15), at.y + rr(-0.15, 0.15), rr(-0.3, 0.3)).setGravityScale(0.04).setLinearDamping(2.6).setAngularDamping(0.3)
          .setLinvel(Math.cos(ang) * sp * 1.3, Math.sin(ang) * sp * 0.8, 0).setAngvel({ x: rr(-6, 6), y: rr(-6, 6), z: rr(-6, 6) }),
          R.ColliderDesc.cuboid(0.08, 0.08, 0.02).setCollisionGroups(grp(G_SHARD, G_FLOOR)), m, 3.4, 'FOG');
        list.push(sh);
      }
      var blown = false;
      later(1300, function () { // 風：往畫面右上吹走
        if (blown) return;
        blown = true;
        list.forEach(function (s) { if (s.dead) return; s.body.setLinearDamping(0.2); s.body.setGravityScale(0, true); s.body.applyImpulse({ x: rr(0.012, 0.03), y: rr(0.002, 0.012), z: 0 }, true); s.fade = true; });
        later(400, function () { shardMat.opacity = 0.5; });
      });
      // W13a：流明的光吹散——方向從光束落點往外，0.35 s 內淡出
      regLive('FOG', at, 1300, function (opt) {
        if (blown) return;
        blown = true;
        var o = (opt && opt.from) || at;
        list.forEach(function (s) {
          if (s.dead) return;
          var q = s.body.translation(), dx = q.x - o.x, dy = q.y - o.y, d = Math.hypot(dx, dy) || 1;
          s.body.setLinearDamping(0.4); s.body.setGravityScale(0, true);
          s.body.applyImpulse({ x: dx / d * rr(0.02, 0.04), y: dy / d * rr(0.02, 0.04), z: 0 }, true);
          s.fade = true; s.life = (now() - s.born) / 1000 + 0.35;
        });
        shardMat.opacity = 0.6;
      });
      later(3600, function () { shardMat.dispose(); });
    }

    // FAKE：一張由 3×4 塊（手機 2×3）組成的偽卡，釘在一個抖動的釘點上搖晃、閃爍故障，0.9 s 後關節全斷、塌成一地碎塊。
    function fxFake(at, label) {
      var p = pal(), CX = isMobile ? 2 : 3, CY = isMobile ? 3 : 4, tw = 0.62 / CX, th = 0.86 / CY, tiles = [], joints = [];
      var pin = addPart(R.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y + 0.43, 0), null, new THREE.Object3D(), 1.2, 'FAKE');
      var tex = cardTex(label, true);
      for (var j = 0; j < CY; j++) for (var i = 0; i < CX; i++) {
        var t = tex.clone(); t.needsUpdate = true; t.repeat.set(1 / CX, 1 / CY); t.offset.set(i / CX, 1 - (j + 1) / CY);
        var face = mat(0xffffff, { map: t }), side = mat(p.a);
        var m = new THREE.Mesh(geo('tile', function () { return new THREE.BoxGeometry(tw * 0.98, th * 0.98, 0.03); }), [side, side, side, side, face, face]);
        var ox = (i - (CX - 1) / 2) * tw, oy = -(j + 0.5) * th;
        var tl = addPart(R.RigidBodyDesc.dynamic().setTranslation(at.x + ox, at.y + 0.43 + oy, 0).setGravityScale(0).setAngularDamping(2),
          R.ColliderDesc.cuboid(tw / 2 * 0.95, th / 2 * 0.95, 0.015).setDensity(1).setRestitution(0.2).setCollisionGroups(grp(G_CARD, G_FLOOR | G_CARD)), m, 3.2, 'FAKE');
        tl.ox = ox; tl.oy = oy; tiles.push(tl);
        joints.push(joint(R.JointData.fixed({ x: ox, y: oy, z: 0 }, { w: 1, x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { w: 1, x: 0, y: 0, z: 0 }), pin, tl));
      }
      var t0 = now(), broke = false, forced = false;
      regLive('FAKE', at, 900, function () { forced = true; }); // W13a：流明 dispel → 下一幀立即裂開
      fxs.push({ update: function (t) {
        var e = (t - t0) / 1000;
        if (!broke && !forced && !pin.dead) {
          pin.body.setNextKinematicRotation(quat(Math.sin(e * 23) * 0.12 * e, Math.sin(e * 9) * 0.5, Math.sin(e * 31) * 0.18 * (1 + e)));
          pin.body.setNextKinematicTranslation({ x: at.x + (rnd() < 0.2 ? rr(-0.08, 0.08) : 0), y: at.y + 0.43, z: 0 });
          tiles.forEach(function (tl) { // 故障：隨機塊位移＋閃爍（只動網格，不動剛體）
            if (tl.dead) return;
            tl.mesh.userData.gx = rnd() < 0.15 ? rr(-0.06, 0.06) : 0;
            tl.mesh.material[4].emissive.setHex(rnd() < 0.1 ? p.a : 0x000000);
          });
        }
        if (!broke && (e > 0.9 || forced)) {
          broke = true;
          joints.forEach(unjoint);
          tiles.forEach(function (tl) {
            if (tl.dead) return;
            tl.mesh.userData.gx = 0; tl.mesh.material[4].emissive.setHex(0);
            tl.body.setGravityScale(1, true); tl.body.setAngularDamping(0.2);
            tl.body.applyImpulse({ x: tl.ox * 0.02 + rr(-0.004, 0.004), y: rr(0, 0.006), z: rr(-0.003, 0.003) }, true);
            tl.body.applyTorqueImpulse({ x: rr(-1e-4, 1e-4), y: rr(-1e-4, 1e-4), z: rr(-1e-4, 1e-4) }, true);
            tl.fade = true;
            if (forced) tl.life = (t - tl.born) / 1000 + 0.45; // 被流明打碎：較快淡出
          });
          recycle(pin);
          return false;
        }
        return true;
      } });
    }

    // MIRROR：攻擊彈（發光球）從 NOVA 射向你面前的盾面（固定剛體，斜擺），完全彈性反彈回去；盾面亮起漣漪。
    // absorbed：同樣打在盾上，但彈體碎成六片落下。
    function fxShield(from, shieldAt, mode) {
      var p = pal();
      var dx = from.x - shieldAt.x, dy = from.y - shieldAt.y, ang = Math.atan2(dy, dx);
      var sm = new THREE.Mesh(geo('hexplane', function () { return new THREE.CircleGeometry(0.75, 6); }), new THREE.MeshBasicMaterial({ color: p.glow, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      var ring = new THREE.Mesh(geo('hexring', function () { return new THREE.RingGeometry(0.7, 0.78, 6); }), new THREE.MeshBasicMaterial({ color: p.glow, transparent: true, opacity: 0, side: THREE.DoubleSide }));
      sm.add(ring);
      // 盾面法向朝向攻擊來源：平面在 xy 內的厚板，旋轉 z 讓它垂直於來向
      var shield = addPart(R.RigidBodyDesc.fixed().setTranslation(shieldAt.x, shieldAt.y, 0).setRotation(quat(0, Math.PI / 2 * 0.0, ang)),
        R.ColliderDesc.cuboid(0.04, 0.8, 1).setRestitution(1).setFriction(0).setCollisionGroups(grp(G_CARD, G_CARD)).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), sm, 1.9, mode === 'absorbed' ? 'ABSORB' : 'MIRROR');
      sm.rotation.y = Math.PI / 2 - 0.35; // 視覺：六角盾面略側轉，像一片玻璃
      var bm = new THREE.Mesh(geo('orb', function () { return new THREE.IcosahedronGeometry(0.13, 1); }), mat(p.a, { emissive: p.a, emissiveIntensity: 1.2, flatShading: true }));
      var sp = 9, d = Math.hypot(dx, dy) || 1;
      var orb = addPart(R.RigidBodyDesc.dynamic().setTranslation(from.x, from.y, 0).setGravityScale(0).setCcdEnabled(true).setLinvel(-dx / d * sp, -dy / d * sp, 0).setAngvel({ x: 9, y: 13, z: 0 }),
        R.ColliderDesc.ball(0.13).setRestitution(1).setFriction(0).setCollisionGroups(grp(G_CARD, G_CARD)).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), bm, 2.0, mode === 'absorbed' ? 'ABSORB' : 'MIRROR');
      var t0 = now(), hitAt = 0, hit0 = (d - 0.15) / sp;

      function onShieldHit() {
        if (hitAt) return;
        hitAt = Math.max(0.01, (now() - t0) / 1000);
        if (mode === 'absorbed' && !orb.dead) {
          var q = orb.body.translation();
          recycle(orb);
          for (var i = 0; i < 6; i++) addPart(R.RigidBodyDesc.dynamic().setTranslation(q.x, q.y, 0).setLinvel(rr(-2, 2) + dx / d * 2, rr(0, 3), 0).setAngvel({ x: rr(-15, 15), y: rr(-15, 15), z: 0 }),
            R.ColliderDesc.cuboid(0.04, 0.04, 0.04).setCollisionGroups(grp(G_SHARD, G_FLOOR)), new THREE.Mesh(geo('chip'), mat(p.a, { emissive: p.a, emissiveIntensity: 0.7 })), 1.4, 'ABSORB').fade = true;
        }
      }

      // Rapier 原生 EventQueue 碰撞監聽
      if (orb && orb.col) {
        colCallbacks.set(orb.col.handle, function (otherHandle) {
          if (shield && shield.col && otherHandle === shield.col.handle) {
            onShieldHit();
          }
        });
      }

      fxs.push({ update: function (t) {
        var e = (t - t0) / 1000;
        if (shield.dead) return false;
        sm.material.opacity = Math.min(0.35, e * 2) * (hitAt ? Math.max(0, 1 - (e - hitAt) / 0.8) : 1);
        // 容錯備援：若物理步進極端穿透未觸發碰撞，由速度反轉兜底
        if (!hitAt && !orb.dead && e > hit0 * 0.6) {
          var v = orb.body.linvel();
          if (v.x * -dx + v.y * -dy < 0) {
            onShieldHit();
          }
        }
        if (hitAt) { var k = (e - hitAt) / 0.5; ring.material.opacity = Math.max(0, 1 - k); ring.scale.setScalar(1 + k * 0.6); }
        return e < 1.9;
      } });
      return (hit0 + d / sp) * 1000; // 彈回 NOVA 所需時間（給後續 hex 演出延遲用）
    }

    // ---------- W10a 新卡（俏皮、不嚇人；三主題配色走 pal()／FUN） ----------
    var FUN = { // 主題糖果色：neon 螢光、dystopia 鐵鏽奶油、white 粉彩
      neon:     { bubble: 0x9ffcff, rim: 0xff3fd8, pop: [0xff3fd8, 0x37e8ff, 0xfff27a], decoy: [0xff8ae6, 0x7af6ff, 0xfff27a] },
      dystopia: { bubble: 0xfff1d0, rim: 0xe8432f, pop: [0xe8432f, 0xf0e6c8, 0xf2b84b], decoy: [0xf2b84b, 0xe8432f, 0xf0e6c8] },
      white:    { bubble: 0xcfe0ff, rim: 0x8fb4ff, pop: [0x8fb4ff, 0xffc4d6, 0xbfe8c8], decoy: [0xffc4d6, 0xbfe8c8, 0xcfe0ff] },
    };
    var fun = function () { return FUN[host.theme ? host.theme() : 'dystopia'] || FUN.dystopia; };
    // REVERSE「翻煎餅」：一排糖果色小牌從外側開始輪流蹦起、空翻半圈，落在鏡像位置（左↔右）後輕彈、淡出。
    // 正反面不同色，翻面一眼看得出「左右顛倒」。剛體 ≤ 20（行動裝置 10）。
    function fxReverse(at) {
      var f = fun(), n = isMobile ? 10 : 20, halfW = Math.max(0.9, at.w * 0.5), y0 = at.y + at.h * 0.5 - 0.2, list = [], G = 14, T = 0.55;
      for (var i = 0; i < n; i++) {
        var x = at.x - halfW + (i + 0.5) * (2 * halfW / n), tx = 2 * at.x - x, c1 = f.pop[i % 3], c2 = f.pop[(i + 1) % 3];
        var m = new THREE.Mesh(geo('pancake', function () { return new THREE.BoxGeometry(0.26, 0.32, 0.04); }),
          [mat(c1), mat(c1), mat(c1), mat(c1), mat(c1, { emissive: c1, emissiveIntensity: 0.35 }), mat(c2, { emissive: c2, emissiveIntensity: 0.35 })]);
        var sh = addPart(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y0, 0), R.ColliderDesc.cuboid(0.13, 0.16, 0.02).setCollisionGroups(grp(G_SHARD, G_FLOOR)), m, 2.4, 'REVERSE');
        if (!sh) continue;
        // 外側先跳：|x−中心| 越大越早
        sh.x0 = x; sh.tx = tx; sh.delay = (1 - Math.abs(x - at.x) / halfW) * 0.35; sh.up = 2.2 + 0.9 * (Math.abs(x - at.x) / halfW); list.push(sh);
      }
      var t0 = now(), back = 0;
      // W13a：流明 dispel → 每張從目前位置「翻回」原位（0.25 s，只翻一次，不重播整段），落地淡出
      regLive('REVERSE', at, 1200, function () {
        back = now();
        list.forEach(function (sh) { if (sh.dead) return; var q = sh.body.translation(); sh.bx = q.x; sh.by = q.y; sh.landed = false; sh.fade = false; });
      });
      fxs.push({ update: function (t) {
        var e = (t - t0) / 1000, alive = false;
        if (back) {
          var kb = Math.min(1, (t - back) / 250);
          list.forEach(function (sh) {
            if (sh.dead) return;
            alive = true;
            if (sh.landed) return;
            sh.body.setNextKinematicTranslation({ x: sh.bx + (sh.x0 - sh.bx) * kb, y: sh.by + (y0 - sh.by) * kb + 0.35 * Math.sin(Math.PI * kb), z: 0 });
            sh.body.setNextKinematicRotation(quat(0, Math.PI * (1 + kb), 0));
            if (kb >= 1) { sh.landed = true; sh.fade = true; sh.life = (t - sh.born) / 1000 + 0.3; }
          });
          return alive;
        }
        list.forEach(function (sh) {
          if (sh.dead) return;
          var k = (e - sh.delay) / T;
          if (k < 0) { alive = true; sh.body.setNextKinematicTranslation({ x: sh.x0, y: y0 + Math.sin(e * 40 + sh.x0 * 9) * 0.015, z: 0 }); return; } // 蹲一下準備跳
          if (k <= 1) {
            alive = true;
            var hy = sh.up * 4 * k * (1 - k) * 0.5; // 拋物線高度
            sh.body.setNextKinematicTranslation({ x: sh.x0 + (sh.tx - sh.x0) * k, y: y0 + hy, z: 0.2 * Math.sin(Math.PI * k) });
            sh.body.setNextKinematicRotation(quat(0, Math.PI * k, (sh.tx > sh.x0 ? -1 : 1) * 0.6 * Math.sin(Math.PI * k)));
            return;
          }
          if (!sh.landed) { sh.landed = true; sh.fade = true; } // 落地：停在鏡像位置淡出
        });
        return alive || e < 1.2;
      } });
    }
    // SKIM：分數籌碼（硬幣狀）從受害方飛向施法方。同時存活的 SKIM 剛體 ≤ 12。
    function fxSkim(from, to, count, opt) {
      opt = opt || {};
      var d0 = opt.delay || 0, gap = opt.span ? opt.span / count : 50; // W10a 鬼手：抓取後在約 1 小節內陸續拉走
      for (var i = 0; i < count; i++) (function (i) {
        later(d0 + i * gap, function () {
          if (parts.filter(function (q) { return q.fx === 'SKIM'; }).length >= 12) return; // 同時存活上限 12
          var Tf = 0.8, g = 14 * 0.5;
          var c = addPart(R.RigidBodyDesc.dynamic().setTranslation(from.x + rr(-0.25, 0.25), from.y + rr(-0.15, 0.15), 0).setGravityScale(0.5)
            .setLinvel((to.x - from.x) / Tf + rr(-0.6, 0.6), (to.y - from.y + 0.5 * g * Tf * Tf) / Tf + rr(-0.6, 0.6), 0).setAngvel({ x: rr(-25, 25), y: rr(-6, 6), z: 0 }),
            R.ColliderDesc.cylinder(0.02, 0.09).setCollisionGroups(grp(G_SHARD, G_FLOOR)),
            new THREE.Mesh(geo('coin', function () { return new THREE.CylinderGeometry(0.09, 0.09, 0.04, 14).rotateX(Math.PI / 2); }), mat(0xffd75e, { metalness: 0.8, roughness: 0.25, emissive: 0xffb02e, emissiveIntensity: 0.5 })), 1.0, 'SKIM');
          if (c) c.fade = true;
        });
      })(i);
    }
    // DECOY「充氣假人」：糖果色 3×3 軟方塊組成的小假人，被攻擊彈靠近時緊張地左右扭；
    // 一被打中就「啵」地散成彈跳方塊（往上蹦再落下淡出），攻擊彈變成軟球彈開。剛體同時 ≤ 11（釘點＋9 塊＋彈）。
    function fxDecoy(from, at) {
      var f = fun(), C = 3, tw = 1.0 / C, th = 1.36 / C, tiles = [], joints = [];
      var pin = addPart(R.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y, 0), null, new THREE.Object3D(), 1.4, 'DECOY');
      for (var j = 0; j < C; j++) for (var i = 0; i < C; i++) {
        var col = f.decoy[(i + j) % 3], face = i === 1 && j === 0; // 上排中間＝圓臉（無五官，純色）
        var m = new THREE.Mesh(face ? geo('decoyHead', function () { return new THREE.SphereGeometry(tw * 0.5, 16, 12); }) : geo('decoyTile', function () { return new THREE.BoxGeometry(tw * 0.92, th * 0.92, 0.08); }),
          mat(col, { roughness: 0.35, emissive: col, emissiveIntensity: 0.25 }));
        var ox = (i - 1) * tw, oy = (1 - j) * th;
        var tl = addPart(R.RigidBodyDesc.dynamic().setTranslation(at.x + ox, at.y + oy, 0).setGravityScale(0),
          R.ColliderDesc.cuboid(tw / 2 * 0.9, th / 2 * 0.9, 0.04).setRestitution(0.8).setCollisionGroups(grp(G_SHARD, G_FLOOR)), m, 2.6, 'DECOY');
        tl.ox = ox; tl.oy = oy; tiles.push(tl);
        joints.push(joint(R.JointData.fixed({ x: ox, y: oy, z: 0 }, { w: 1, x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { w: 1, x: 0, y: 0, z: 0 }), pin, tl));
      }
      var dx = at.x - from.x, dy = at.y - from.y, d = Math.hypot(dx, dy) || 1, sp = 8, Th = d / sp;
      var orb = addPart(R.RigidBodyDesc.kinematicPositionBased().setTranslation(from.x, from.y, 0), null,
        new THREE.Mesh(geo('softBall', function () { return new THREE.SphereGeometry(0.12, 16, 12); }), mat(f.pop[0], { emissive: f.pop[0], emissiveIntensity: 0.8, roughness: 0.3 })), Th + 0.3, 'DECOY');
      var t0 = now(), broke = false;
      fxs.push({ update: function (t) {
        var e = (t - t0) / 1000, k = Math.min(1, e / Th);
        if (!broke) {
          if (!orb.dead) orb.body.setNextKinematicTranslation({ x: from.x + dx * k, y: from.y + dy * k + Math.sin(k * Math.PI) * 0.5, z: 0 }); // 拋物線軟球
          if (!pin.dead) pin.body.setNextKinematicRotation(quat(0, 0, Math.sin(e * 22) * 0.12 * k)); // 越近扭越兇
        }
        if (!broke && k >= 1) {
          broke = true;
          recycle(orb);
          joints.forEach(unjoint);
          recycle(pin);
          tiles.forEach(function (tl) {
            if (tl.dead) return;
            tl.body.setGravityScale(1.2, true);
            tl.body.applyImpulse({ x: tl.ox * 0.06 + rr(-0.003, 0.003), y: 0.012 + tl.oy * 0.02 + rr(0, 0.006), z: rr(-0.003, 0.003) }, true); // 啵：往上蹦
            tl.body.applyTorqueImpulse({ x: rr(-1e-4, 1e-4), y: rr(-1e-4, 1e-4), z: rr(-2e-4, 2e-4) }, true);
            tl.fade = true;
          });
          // 攻擊彈變軟球彈回去（剛體數不增：釘點與彈已回收）
          var ball = addPart(R.RigidBodyDesc.dynamic().setTranslation(at.x - dx / d * 0.35, at.y - dy / d * 0.35, 0).setGravityScale(1)
            .setLinvel(-dx / d * 3, 3.5, 0), R.ColliderDesc.ball(0.12).setRestitution(0.9).setCollisionGroups(grp(G_SHARD, G_FLOOR)),
            new THREE.Mesh(geo('softBall', function () { return new THREE.SphereGeometry(0.12, 16, 12); }), mat(f.pop[0], { emissive: f.pop[0], emissiveIntensity: 0.6, roughness: 0.3 })), 1.4, 'DECOY');
          if (ball) ball.fade = true;
          return false;
        }
        return true;
      } });
    }
    // CLEANSE「肥皂泡」：一團半透明泡泡從身上冒出、彼此輕碰、往上飄，一顆顆「啵」地破掉（放大淡出），中心一圈柔光。剛體 ≤ 20（行動 10）。
    function fxCleanse(at) {
      var f = fun(), n = isMobile ? 10 : 18, list = [];
      for (var i = 0; i < n; i++) {
        var a = i / n * Math.PI * 2, rad = rr(0.2, 0.8), r = rr(0.12, 0.26);
        var m = new THREE.Mesh(geo('bubble', function () { return new THREE.SphereGeometry(1, 20, 14); }),
          mat(f.bubble, { opacity: 0.55, roughness: 0.05, metalness: 0.1, emissive: f.rim, emissiveIntensity: 0.45, depthWrite: false }));
        m.scale.setScalar(r);
        var d = addPart(R.RigidBodyDesc.dynamic().setTranslation(at.x + Math.cos(a) * rad, at.y + Math.sin(a) * rad * 0.5, rr(-0.15, 0.15)).setGravityScale(-0.12).setLinearDamping(1.2)
          .setLinvel(Math.cos(a) * 0.6, 0.4 + rr(0, 0.5), 0),
          R.ColliderDesc.ball(r).setDensity(0.2).setRestitution(0.6).setCollisionGroups(grp(G_SHARD, G_SHARD)), m, 2.2, 'CLEANSE');
        if (d) { d.r = r; d.popAt = rr(0.45, 1.5); d.ph = rr(0, 6); list.push(d); }
      }
      var ring = new THREE.Mesh(geo('cleanseRing', function () { return new THREE.RingGeometry(0.3, 0.38, 32); }), new THREE.MeshBasicMaterial({ color: f.bubble, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
      ring.position.set(at.x, at.y, 0.3); scene.add(ring);
      var t0 = now();
      fxs.push({ update: function (t) {
        var e = (t - t0) / 1000, alive = false;
        ring.scale.setScalar(1 + e * 5); ring.material.opacity = Math.max(0, 0.8 - e * 1.2);
        list.forEach(function (d) {
          if (d.dead) return;
          alive = true;
          d.mesh.scale.set(d.r * (1 + 0.08 * Math.sin(e * 9 + d.ph)), d.r * (1 - 0.08 * Math.sin(e * 9 + d.ph)), d.r); // 泡泡晃
          d.body.applyImpulse({ x: Math.sin(e * 3 + d.ph) * 2e-4, y: 0, z: 0 }, true);
          if (e > d.popAt) { // 啵：快速放大、淡出後回收
            var q = (e - d.popAt) / 0.12;
            d.mesh.scale.setScalar(d.r * (1 + q * 0.8)); d.mesh.material.opacity = Math.max(0, 0.55 * (1 - q));
            if (q >= 1) recycle(d);
          }
        });
        if (e > 0.8 && ring.parent) { scene.remove(ring); ring.material.dispose(); }
        return alive || ring.parent;
      } });
    }

    function quat(x, y, z) { var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)); return { x: q.x, y: q.y, z: q.z, w: q.w }; }

    // ---------- 引擎事件 → 演出 ----------
    function play(id, toNova, opt) {
      opt = opt || {}; group++; curNova = !!toNova;
      api.log.push([id, toNova ? 'nova' : 'player']);
      var label = host.label ? host.label(id) : id;
      var victim = toNova ? pt('rival') : pt('player'), caster = toNova ? pt('player') : pt('rival');
      if (id === 'STEAL') fxSteal(victim, caster, label);
      else if (id === 'LOCK') {
        var ms = host.lockMs ? host.lockMs() : 4000;
        if (toNova) fxLock(pt('rival'), ms, true);
        else {
          // W10d 步驟 3：Lv3 可能同時鎖兩軌；host 回傳實際被鎖的軌（沒有狀態時退回整排）。
          // W13a：被鎖的軌在收到 cast 當下就快照（opt.lanes），排隊重播時不會因為鎖已被流明解除而退回整排。
          var ls = opt.lanes || (host.lockedLanes ? host.lockedLanes() : []);
          // 流明在 hexPhys 就緒前就解除了這發 LOCK：鎖鏈只在目標軌出現 250ms 就碎（不再掛滿 16 步）
          if (dispelledAt.LOCK && now() - dispelledAt.LOCK < 2500) { ms = 250; dispelledAt.LOCK = 0; }
          (ls.length ? ls : [null]).forEach(function (l) { fxLock(pt('lane', l), ms, false, l); });
        }
      }
      else if (id === 'FOG') fxFog(toNova ? pt('rival') : pt('lanes'));
      else if (id === 'FAKE') fxFake(toNova ? pt('rival') : pt('lanes'), label);
      else if (id === 'REVERSE') fxReverse(toNova ? pt('rival') : pt('lanes'));
      else if (id === 'SKIM') { // 鬼手從受害方分數旁升起抓取（src/skimHand.js），硬幣從分數拉向施法方
        var bar = host.lockMs ? host.lockMs() : 2000;
        fxSkim(pt('score', toNova ? 'nova' : 'you'), pt('score', toNova ? 'you' : 'nova'), 10, { delay: 100, span: bar * 0.55 });
      }
    }
    function dispatchEvent(e, snap) {
      try {
        // W6c 起 from／to 是 side 索引（0＝玩家、1＝NOVA）；舊版 to 為 'nova'，兩者都接受。
        var toNova = e.type === 'cast' && e.to === 1; // cast 事件的 from／to 是 side 索引（W6c 起；W6d 移除 'nova' 字串相容）
        if (toNova) {
          if (e.reflected) { var id = e.id; later(api._reflectMs || 600, function () { play(id, true); }); }
          else play(e.id, true);
        } else if (e.result === 'reflected') group++, api.log.push(['MIRROR', 'player']), api._reflectMs = fxShield(pt('rival'), pt('shield'), 'reflected');
        else if (e.type === 'cleansed') group++, api.log.push(['CLEANSE', e.side === 1 ? 'nova' : 'player']), fxCleanse(e.side === 1 ? pt('rival') : pt('lanes'));
        else if (e.type === 'skim') group++, api.log.push(['SKIM+', e.to === 1 ? 'nova' : 'player']), fxSkim(e.from === 1 ? pt('rival') : pt('player'), e.to === 1 ? pt('rival') : pt('player'), 3);
        else if (e.result === 'decoyed') group++, api.log.push(['DECOY', 'player']), fxDecoy(pt('rival'), pt('shield'));
        else if (e.result === 'absorbed') group++, api.log.push(['ABSORB', 'player']), fxShield(pt('rival'), pt('shield'), 'absorbed');
        else play(e.id, false, snap);
      } catch (err) { console.warn('[hexPhysics] effect failed', err); }
      curNova = false;
    }
    api.onEvent = function (e) {
      if (!api.enabled || reduced() || !e || (e.type !== 'cast' && e.type !== 'cleansed' && e.type !== 'skim')) return; // W10a：淨化、竊分轉移也有演出
      if (e.result === 'resisted') return; // W6e2：被控制上限／免疫抵抗的施法不生剛體（UI 另有「免疫」提示）
      // W13a：玩家被 LOCK 時，當下就記下被鎖的軌（引擎先發 cast、再由流明解除；排隊重播時狀態已不在）
      var snap = (e.type === 'cast' && e.id === 'LOCK' && e.to !== 1 && host.lockedLanes) ? { lanes: host.lockedLanes() } : null;
      if (!api.ready) {
        if (!api.failed && pending.length < 10) pending.push({ e: e, snap: snap, t: now() });
        return;
      }
      dispatchEvent(e, snap);
    };
    api.play = function (id, toNova) {
      if (!api.enabled || reduced()) return;
      if (!api.ready) {
        if (!api.failed && pending.length < 10) pending.push({ play: { id: id, toNova: !!toNova }, t: now() });
        return;
      }
      play(id, toNova);
    };

    // ---------- 迴圈 ----------
    function loop() {
      raf = requestAnimationFrame(loop);
      var t = now(), dt = Math.min(0.1, (t - lastT) / 1000); lastT = t;
      var busy = parts.length || fxs.length || timers.length || woke > t;
      if (!busy) { if (api._drawn) { renderer.clear(); api._drawn = false; canvas.style.visibility = 'hidden'; } acc = 0; return; }
      for (var i = timers.length - 1; i >= 0; i--) if (timers[i][0] <= t) { var fn = timers[i][1]; timers.splice(i, 1); group++; fn(); }
      fxs = fxs.filter(function (f) { return f.update(t) !== false; });
      acc += dt;
      var n = 0;
      while (world && acc >= DT && n < 4) {
        var s0 = now();
        if (eventQueue) {
          world.step(eventQueue);
          eventQueue.drainCollisionEvents(function (h1, h2, started) {
            if (!started) return;
            var cb1 = colCallbacks.get(h1), cb2 = colCallbacks.get(h2);
            if (cb1) cb1(h2);
            if (cb2) cb2(h1);
          });
        } else {
          world.step();
        }
        api.stats.stepMsTotal += now() - s0;
        api.stats.steps++;
        acc -= DT;
        n++;
      }
      if (n === 4) acc = 0;
      var lim = W / PX;
      for (var j = parts.length - 1; j >= 0; j--) {
        var p = parts[j], age = (t - p.born) / 1000;
        var q = p.body.translation(), r = p.body.rotation();
        p.mesh.position.set(q.x + (p.mesh.userData.gx || 0), q.y, q.z);
        p.mesh.quaternion.set(r.x, r.y, r.z, r.w);
        if (p.fade && p.life - age < 0.5) {
          var o = Math.max(0, (p.life - age) / 0.5);
          [].concat(p.mesh.material || []).forEach(function (m) { if (!p.mesh.userData.sharedMat) m.opacity = o; });
          if (p.mesh.userData.sharedMat) p.mesh.scale.setScalar(Math.max(0.01, o));
        }
        if (age > p.life || Math.abs(q.x) > lim || q.y < -H / PX) recycle(p);
      }
      if (canvas.style.visibility !== 'visible') canvas.style.visibility = 'visible';
      renderer.render(scene, cam); api._drawn = true; api.stats.frames++;
    }
    api.clear = function () {
      pending = [];
      colCallbacks.clear();
      parts.slice().forEach(recycle);
      fxs = [];
      timers = [];
      live = []; dispelledAt = {};
      clearHooks.forEach(function (fn) { try { fn(); } catch (_) {} });
    };

    // ---------- W13a：寵物演出用的 overlay 介面（不依賴 Rapier） ----------
    var woke = 0, clearHooks = [];
    // 給 petFx：同一個 renderer／scene／camera；addFx 掛到 fxs（update(t) 回傳 false 結束）；wake 讓 idle 迴圈多渲染 ms 毫秒
    api.layer = function () {
      if (!renderer && !initGfx()) return null;
      if (!api.enabled) return null;
      var r = canvas.getBoundingClientRect(); // 開機時 canvas 可能還沒排版（0×0）：尺寸不同才重設
      if (r.width > 1 && r.height > 1 && (Math.abs(r.width - W) > 0.5 || Math.abs(r.height - H) > 0.5)) resize();
      return {
        THREE: THREE, scene: scene, camera: cam, renderer: renderer, PX: PX, isMobile: isMobile,
        toWorld: toWorld, pt: pt, pal: pal,
        addFx: function (f) { fxs.push(typeof f === 'function' ? { update: f } : f); woke = Math.max(woke, now() + 50); },
        wake: function (ms) { woke = Math.max(woke, now() + (ms || 50)); },
        onClear: function (fn) { clearHooks.push(fn); return function () { var i = clearHooks.indexOf(fn); if (i >= 0) clearHooks.splice(i, 1); }; },
        prewarm: function (objs) { return api.prewarm(objs); },
      };
    };
    // 流明解除：把玩家側同種控制效果提早收尾。回傳效果的世界座標（光束落點）；沒有部件時回 null，並記下時間
    // （hexPhys 還在排隊時，之後重播的 LOCK 只顯示 250ms）。純畫面：不讀也不改規則狀態。
    api.dispel = function (kind, opt) {
      var t = now(), hit = null;
      live = live.filter(function (l) { return !l.done && l.until > t; });
      for (var i = live.length - 1; i >= 0; i--) {
        var l = live[i];
        if (l.kind !== kind) continue;
        l.done = true;
        if (!hit) hit = l.at;
        group++;
        try { l.fn(opt || {}); } catch (err) { console.warn('[hexPhysics] dispel failed', err); }
      }
      if (hit) api.log.push(['DISPEL', kind]); else dispelledAt[kind] = t;
      return hit;
    };
    // 最新一個還在播的同種效果的世界座標（petFx 用來決定光束落點；不收尾）
    api.liveAt = function (kind) {
      var t = now();
      for (var i = live.length - 1; i >= 0; i--) { var l = live[i]; if (l.kind === kind && !l.done && l.until > t) return l.at; }
      return null;
    };
    // 目前可被 dispel 的效果（測試用）
    api.liveFx = function (kind) { var t = now(); return live.filter(function (l) { return !l.done && l.until > t && (!kind || l.kind === kind); }).length; };
    api.countFx = function (kind) { return parts.filter(function (q) { return q.fx === kind; }).length; };
    // 預編譯：每種 fx 會用到的材質組合（標準／貼圖／雙面／Basic）各一個樣本 → compileAsync（沒有就 compile）。
    // objs：額外要一起編的物件（petFx 的圖騰／光束／粒子），編完放回原 parent、恢復 visible。
    // 用 targetScene＝overlay scene，讓 shader 的燈光設定與實際渲染一致（程式快取才會命中）。
    var warmScene = null, warmTex = null;
    api.prewarm = function (objs) {
      if (!renderer && !initGfx()) return Promise.resolve(false);
      var t0 = now();
      if (!warmScene) {
        warmScene = new THREE.Scene();
        var g = new THREE.BoxGeometry(0.1, 0.1, 0.1), p = pal();
        if (!warmTex) { var cv = document.createElement('canvas'); cv.width = cv.height = 4; warmTex = new THREE.CanvasTexture(cv); warmTex.colorSpace = THREE.SRGBColorSpace; }
        [mat(p.a), mat(0xffffff, { map: warmTex }), mat(p.fog, { opacity: 0.78, roughness: 0.9, side: THREE.DoubleSide }), mat(p.chain, { metalness: 0.85, emissive: p.glow, emissiveIntensity: 0.12 }),
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })]
          .forEach(function (m) { warmScene.add(new THREE.Mesh(g, m)); });
      }
      var moved = [];
      (objs || []).forEach(function (o) { if (!o) return; moved.push([o, o.parent, o.visible]); o.visible = true; warmScene.add(o); });
      var restore = function () {
        // compile 只編 shader：貼圖、頂點緩衝與 three 內部的查表貼圖（MeshStandardMaterial 第一次畫才建）要真的畫一次才上傳。
        // 畫進 1×1 的離屏目標，畫面不受影響；觸發當下第一幀就不會再配置 GPU 資源。
        try {
          var rt = new THREE.WebGLRenderTarget(1, 1), prev = renderer.getRenderTarget();
          renderer.setRenderTarget(rt); renderer.render(warmScene, cam); renderer.setRenderTarget(prev); rt.dispose();
        } catch (err) { console.warn('[hexPhysics] prewarm render failed', err); }
        moved.forEach(function (m) { var o = m[0]; warmScene.remove(o); if (m[1]) m[1].add(o); o.visible = m[2]; });
        api.stats.prewarmMs = Math.round(now() - t0);
        return true;
      };
      try {
        if (renderer.compileAsync) return renderer.compileAsync(warmScene, cam, scene).then(restore, function (e) { console.warn('[hexPhysics] prewarm failed', e); return restore(); });
        renderer.compile(warmScene, cam, scene);
      } catch (e) { console.warn('[hexPhysics] prewarm failed', e); }
      return Promise.resolve(restore());
    };
    api.destroy = function () {
      cancelAnimationFrame(raf); raf = 0;
      api.clear();
      if (eventQueue && eventQueue.free) {
        try { eventQueue.free(); } catch (_) {}
        eventQueue = null;
      }
    };
    return api;
  };
})(typeof window !== 'undefined' ? window : globalThis);
