// Beat Attack W13a — 戰鬥中的搭檔演出（流明解除控制、宵吸能量；W16c 裂爪／灼痕＝attack：圖示飛向 NOVA）
// 規格：docs/construction/w13-guidance.md §3。純視覺：只吃引擎已發出的 petAct 事件，不讀寫規則狀態、不用 Math.random。
// 3D：借用 hexPhysics 的 overlay（同一個 WebGL context、scene、camera），不另開 context；prepare() 在開局時建好所有
//     物件並預編譯 shader，觸發時只改 transform／uniform（不新增幾何、材質、貼圖）。
// 退路：減少動態＝晶片色閃＋靜態名牌；沒有 WebGL／模型＝SVG（BA.petIconSvg）DOM 版。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // ---------- 純函式（Node 測試用） ----------
  // 時間單位 ms。total＝3D／DOM 演出總長（名牌 #petTag 另計 tagMs）。
  var TL = {
    dispel: { total: 1100, chip: 120, appear: [120, 250], fly: [250, 450], beam: [250, 450], hit: 450, shatter: [450, 750], tag: 450, tagMs: 900, ret: [750, 1100] },
    drain: { total: 900, chip: 0, appear: [0, 150], stream: [100, 650], travel: 300, absorb: [650, 850], tag: 650, tagMs: 900, ghostMs: 850, ret: [850, 900] },
    attack: { total: 900, chip: 0, appear: [0, 150], fly: [150, 450], hit: 450, tag: 450, tagMs: 900 }, // 裂爪／灼痕：效果在 NOVA 身上，圖示飛到 NOVA 面板
    reduced: { total: 0, chip: 0, tag: 0, tagMs: 900 },
  };
  BA.PET_FX_TIMELINE = TL;

  // 事件 → 一次性步驟表（依 at 排序）。reduced：只有晶片色閃＋名牌（宵另有能量條立即跳）。
  BA.petFxPlan = function (e, reduced) {
    var kind = e && e.cleared === 'ENERGY' ? 'drain' : e && (e.cleared === 'DELAY' || e.cleared === 'CASTCOST') ? 'attack' : 'dispel';
    var steps;
    if (reduced) {
      steps = [{ at: 0, op: 'flash' }, { at: 0, op: 'tag', ms: TL.reduced.tagMs }];
      if (kind === 'drain') steps.unshift({ at: 0, op: 'energy' });
      return { kind: kind, reduced: true, total: 0, steps: steps };
    }
    var T = TL[kind];
    if (kind === 'attack') {
      steps = [{ at: T.chip, op: 'chip' }, { at: T.appear[0], op: 'totem' }, { at: T.tag, op: 'tag', ms: T.tagMs }, { at: T.total, op: 'end' }];
    } else if (kind === 'dispel') {
      steps = [{ at: T.chip, op: 'chip' }, { at: T.appear[0], op: 'totem' }, { at: T.beam[0], op: 'beam' }, { at: T.hit, op: 'dispel' },
        { at: T.tag, op: 'tag', ms: T.tagMs }];
      if (e && e.refund) steps.push({ at: T.ret[0], op: 'refund' });
      steps.push({ at: T.total, op: 'end' });
    } else {
      steps = [{ at: 0, op: 'energy' }, { at: 0, op: 'ghost', ms: T.ghostMs }, { at: T.chip, op: 'chip' }, { at: T.appear[0], op: 'totem' },
        { at: T.stream[0], op: 'stream' }, { at: T.tag, op: 'tag', ms: T.tagMs }, { at: T.total, op: 'end' }];
    }
    steps.sort(function (a, b) { return a.at - b.at; });
    return { kind: kind, reduced: false, total: T.total, steps: steps };
  };

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function seg(t, a, b) { return clamp01((t - a) / (b - a)); }
  function easeOut(k) { return 1 - (1 - k) * (1 - k) * (1 - k); }
  function easeInOut(k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }

  // 連續值取樣（寫進 out，避免每幀配置）。totem：圖騰顯示 0..1；fly：飛往目標 0..1；back：返回 0..1；
  // beam：光束強度 0..1（只在 250–450ms 有值）；reach：光束伸長 0..1；shatter：碎裂 0..1；absorb：吸收閃光 0..1。
  BA.petFxSample = function (kind, t, out) {
    out = out || {};
    out.totem = out.fly = out.back = out.beam = out.reach = out.shatter = out.stream = out.absorb = 0;
    var T = TL[kind];
    if (!T || t < 0 || t >= T.total) return out;
    if (kind === 'dispel') {
      out.totem = t < T.appear[0] ? 0 : t < T.appear[1] ? easeOut(seg(t, T.appear[0], T.appear[1])) : t < T.ret[0] ? 1 : 1 - seg(t, T.ret[0] + 150, T.ret[1]);
      out.fly = easeInOut(seg(t, T.fly[0], T.fly[1]));
      out.back = easeInOut(seg(t, T.ret[0], T.ret[1]));
      if (t >= T.beam[0] && t < T.beam[1]) {
        out.reach = easeOut(seg(t, T.beam[0], T.beam[0] + 80));
        out.beam = Math.min(1, seg(t, T.beam[0], T.beam[0] + 40)) * (1 - seg(t, T.beam[1] - 60, T.beam[1]));
      }
      if (t >= T.shatter[0] && t < T.shatter[1]) out.shatter = seg(t, T.shatter[0], T.shatter[1]);
    } else {
      out.totem = t < T.appear[1] ? easeOut(seg(t, T.appear[0], T.appear[1])) : t < T.ret[0] ? 1 : 1 - seg(t, T.ret[0], T.ret[1]);
      out.stream = seg(t, T.stream[0], T.stream[1]);
      if (t >= T.absorb[0] && t < T.absorb[1]) out.absorb = seg(t, T.absorb[0], T.absorb[1]);
    }
    return out;
  };

  // 固定種子的 LCG（Numerical Recipes 常數）：每次觸發都是同一個短版本，也不碰 Math.random（金檔位元相同）。
  BA.petFxRng = function (seed) {
    var s = (seed >>> 0) || 1;
    return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  };
  // 二次貝茲（寫進 out）
  BA.petFxBezier = function (p0x, p0y, cx, cy, p1x, p1y, k, out) {
    var u = 1 - k;
    out.x = u * u * p0x + 2 * u * k * cx + k * k * p1x;
    out.y = u * u * p0y + 2 * u * k * cy + k * k * p1y;
    return out;
  };
  // 第 i 顆粒子（共 n 顆）在 t 時的行進 0..1（流出窗 stream[0]..stream[1]，每顆走 travel ms，依序錯開）
  BA.petFxParticleK = function (i, n, t) {
    var T = TL.drain, span = T.stream[1] - T.stream[0] - T.travel;
    var start = T.stream[0] + (n > 1 ? i / (n - 1) : 0) * span;
    return seg(t, start, start + T.travel);
  };

  // ---------- 畫面 ----------
  // getLayer()：回傳 hexPhys.layer()（或 null＝沒有 WebGL）。host：
  //   rect(kind)：'pet'｜'novaEnergy'｜'lanes'｜'viewport'｜'playerEnergy' 的 DOMRect；chip()／tag()／rvEn()：DOM 元素；viewport：#viewport；
  //   theme()、reduced()、isMobile()；liveAt(kind)／dispel(kind, opt)：hexPhys 的控制效果；onDrain()：重畫 NOVA 能量（跳過節流）。
  BA.createPetFx = function (getLayer, host) {
    var doc = root.document;
    var now = function () { return root.performance ? root.performance.now() : Date.now(); };
    var S = {}; // 取樣暫存
    var P = { x: 0, y: 0 };
    var api = { mode: 'none', ready: false, stats: { plays: 0, last: null, frameMaxMs: 0, playMaxMs: 0 }, log: [] };
    var cur = { id: null, theme: null, form: 1, name: '', role: null };
    var g3 = null; // 3D 物件
    var L = null;
    var dom2 = null; // SVG 退路
    var run = { on: false, t0: 0, plan: null, si: 0, kind: null, e: null, home: { x: 0, y: 0 }, aim: { x: 0, y: 0 }, hit: { x: 0, y: 0 }, src: { x0: 0, x1: 0, y: 0 }, ctrl: { x: 0, y: 0 }, size: 1, top: 0 };
    var fxQueued = false;
    // 每幀成本（只算 petFx 自己的 JS，不含 renderer.render）：給 perf 測試看最大值
    var fxObj = { update: function (t) { var a = now(), r = tick(t); var d = now() - a; if (d > api.stats.frameMaxMs) api.stats.frameMaxMs = d; if (!r) fxQueued = false; return r; } };
    var rafId = 0;
    var tagTimer = 0, chipTimer = 0, ghostTimer = 0, jumpTimer = 0;
    var N_PART = 32;

    function reduced() { return !!(host.reduced && host.reduced()); }
    function mobile() { return !!(host.isMobile && host.isMobile()); }
    function hexPal() {
      var th = (host.theme && host.theme()) || 'dystopia';
      return (BA.HEX_PALETTE && (BA.HEX_PALETTE[th] || BA.HEX_PALETTE.dystopia)) || { beam: 0xffffff, beamEdge: 0xffffff, drain: 0xffffff, drain2: 0xffffff, additive: true };
    }

    // ---- DOM：晶片、名牌、殘影、回能量點 ----
    function restart(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
    function chipFlash() {
      var c = run.chipEl || (host.chip && host.chip());
      if (!c || c.hidden) return;
      restart(c, 'act');
      clearTimeout(chipTimer);
      chipTimer = setTimeout(function () { c.classList.remove('act'); }, 700);
    }
    function showTag(ms) {
      var el = host.tag && host.tag();
      if (!el) return;
      el.textContent = cur.name;
      el.classList.toggle('still', reduced());
      el.hidden = false;
      placeTag(el);
      restart(el, 'on');
      clearTimeout(tagTimer);
      tagTimer = setTimeout(hideTag, ms || 900);
    }
    // 名牌位置：預設在晶片正下方（viewport 頂端）；和 #pills／#rival／浮字／牌面相交就依序換候選位置。
    // 觸發時只讀一次 rect（名牌只顯示 900ms，期間不追位置）。
    function hitR(a, b) { return a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5; }
    function placeTag(el) {
      var vr = host.rect('viewport'), pr = host.rect('pet');
      var w = el.offsetWidth || 48, h = el.offsetHeight || 22;
      var avoid = (host.tagAvoid && host.tagAvoid()) || [];
      var pillR = 0, pillB = 0;
      for (var i = 0; i < avoid.length; i++) if (avoid[i].pill) { pillR = Math.max(pillR, avoid[i].right - vr.left); pillB = Math.max(pillB, avoid[i].bottom - vr.top); }
      var cx = pr.left + pr.width / 2 - vr.left - w / 2;
      var cand = [[cx, 8], [pillR + 8, 8], [cx, pillB + 6], [(vr.width - w) / 2, 8], [8, pillB + 6]];
      var pick = cand[0];
      for (var c = 0; c < cand.length; c++) {
        var x = Math.max(4, Math.min(vr.width - w - 4, cand[c][0])), y = cand[c][1];
        var r = { left: vr.left + x, top: vr.top + y, right: vr.left + x + w, bottom: vr.top + y + h }, ok = true;
        for (var k = 0; k < avoid.length && ok; k++) if (hitR(r, avoid[k])) ok = false;
        if (ok) { pick = [x, y]; break; }
        if (c === 0) pick = [x, y];
      }
      el.style.left = Math.round(pick[0]) + 'px'; el.style.top = Math.round(pick[1]) + 'px';
    }
    function hideTag() { if (hold != null) { tagPending = true; return; } tagPending = false; var el = host.tag && host.tag(); if (el) { el.classList.remove('on'); el.hidden = true; } }
    function ghostEl() {
      var en = host.rvEn && host.rvEn();
      if (!en || !en.parentNode) return null;
      var g = en.parentNode.querySelector('.drain');
      if (!g) { g = doc.createElement('i'); g.className = 'drain'; g.hidden = true; g.setAttribute('aria-hidden', 'true'); en.parentNode.appendChild(g); }
      return g;
    }
    // 宵：能量條立即下降（無 transition），舊值的區段留一條殘影
    function energyJump() {
      var en = host.rvEn && host.rvEn();
      var bar = en && en.parentNode;
      if (bar) { bar.classList.add('jump'); clearTimeout(jumpTimer); jumpTimer = setTimeout(function () { bar.classList.remove('jump'); }, 200); }
      if (host.onDrain) host.onDrain();
    }
    function ghost(e, ms) {
      var g = ghostEl();
      if (!g) return;
      var en = host.rvEn();
      var after = parseFloat(en.style.width) || 0, amt = Math.max(0, Math.min(100 - after, e.amount || 0));
      g.style.left = after + '%';
      g.style.width = amt + '%';
      g.hidden = false;
      restart(g, 'go');
      clearTimeout(ghostTimer);
      ghostTimer = setTimeout(function () { g.hidden = true; g.classList.remove('go'); }, ms || 850);
    }
    var refundEl = null;
    function refund() {
      if (reduced()) return;
      var a = host.rect('pet'), b = host.rect('playerEnergy');
      if (!a || !b || !doc.body.animate) return;
      if (!refundEl) { refundEl = doc.createElement('i'); refundEl.className = 'pet-refund'; refundEl.setAttribute('aria-hidden', 'true'); doc.body.appendChild(refundEl); }
      var x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width, y1 = b.top + b.height / 2;
      refundEl.hidden = false;
      refundEl.animate([{ transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(.6)', opacity: 0 }, { offset: 0.2, opacity: 1 },
        { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(1)', opacity: 0 }], { duration: 340, easing: 'ease-in', fill: 'forwards' });
    }

    // ---- 3D ----
    function loadTex(url) {
      var T = L.THREE, tex = new T.Texture();
      var img = new root.Image();
      var p = new Promise(function (res) {
        img.onload = function () { tex.image = img; tex.needsUpdate = true; try { L.renderer.initTexture(tex); } catch (_) {} res(true); };
        img.onerror = function () { res(false); };
      });
      img.src = url;
      return { tex: tex, ready: p };
    }
    function build3d(id, theme, form) {
      // W14a：圖騰用目前羈絆等級的形態（Lv1/Lv2/Lv3）
      var T = L.THREE, totem = BA.petArt && BA.petArt.buildTotem ? BA.petArt.buildTotem(id, { theme: theme, form: form }) : null;
      if (!totem) return null;
      var tx = BA.PET_FX_TEX || {};
      var tSoft = loadTex(tx.soft), tCrack = loadTex(tx.crack), tInk = loadTex(tx.ink);
      var g = { totem: totem, texs: [tSoft.tex, tCrack.tex, tInk.tex], geos: [], mats: [], ready: Promise.all([tSoft.ready, tCrack.ready, tInk.ready]) };
      var wrap = new T.Group();
      wrap.add(totem.group);
      if (totem.glow) wrap.add(totem.glow);
      totem.group.scale.setScalar(totem.fit);
      wrap.visible = false; wrap.renderOrder = 20;
      g.wrap = wrap;
      // 光束：一根開口圓柱（16 段），單位長度，觸發時只改 scale／position／rotation
      var bg = new T.CylinderGeometry(1, 1, 1, 16, 1, true); g.geos.push(bg);
      var bm = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, depthTest: false, side: T.DoubleSide }); g.mats.push(bm);
      g.beam = new T.Mesh(bg, bm); g.beam.visible = false; g.beam.renderOrder = 21;
      var bc = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, depthTest: false, side: T.DoubleSide }); g.mats.push(bc);
      g.core = new T.Mesh(bg, bc); g.core.visible = false; g.core.renderOrder = 22;
      // 平面：碎裂紋（crack 遮罩）、吸收閃光（soft 遮罩）
      var pg = new T.PlaneGeometry(1, 1); g.geos.push(pg);
      var cm = new T.MeshBasicMaterial({ color: 0xffffff, alphaMap: tCrack.tex, transparent: true, opacity: 0, depthWrite: false, depthTest: false }); g.mats.push(cm);
      g.crack = new T.Mesh(pg, cm); g.crack.visible = false; g.crack.renderOrder = 23;
      var fm = new T.MeshBasicMaterial({ color: 0xffffff, alphaMap: tSoft.tex, transparent: true, opacity: 0, depthWrite: false, depthTest: false }); g.mats.push(fm);
      g.flash = new T.Mesh(pg, fm); g.flash.visible = false; g.flash.renderOrder = 23;
      // 粒子池：≤32 個 InstancedMesh（宵的能量流、流明的碎光共用）
      var im = new T.MeshBasicMaterial({ color: 0xffffff, alphaMap: tSoft.tex, transparent: true, opacity: 1, depthWrite: false, depthTest: false }); g.mats.push(im);
      g.inkMat = new T.MeshBasicMaterial({ color: 0xffffff, alphaMap: tInk.tex, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false }); g.mats.push(g.inkMat);
      g.softMat = im;
      g.parts = new T.InstancedMesh(pg, im, N_PART); g.parts.count = 0; g.parts.visible = false; g.parts.renderOrder = 24;
      g.parts.frustumCulled = false;
      g.m4 = new T.Matrix4();
      g.objs = [wrap, g.beam, g.core, g.crack, g.flash, g.parts];
      ['petTotem', 'petBeam', 'petBeamCore', 'petCrack', 'petFlash', 'petParts'].forEach(function (n, i) { g.objs[i].name = n; });
      g.objs.forEach(function (o) { L.scene.add(o); });
      // 粒子的固定隨機（每次相同）
      var rng = BA.petFxRng(0x13e7);
      g.jit = new Float32Array(N_PART * 4);
      for (var i = 0; i < g.jit.length; i++) g.jit[i] = rng();
      return g;
    }
    function applyTheme() {
      if (!g3) return;
      var p = hexPal(), T = L.THREE, add = p.additive ? T.AdditiveBlending : T.NormalBlending;
      g3.beam.material.color.setHex(p.beamEdge); g3.core.material.color.setHex(p.beam);
      g3.crack.material.color.setHex(p.beam); g3.flash.material.color.setHex(cur.role === 'drain' ? p.drain : p.beam);
      [g3.beam.material, g3.core.material, g3.crack.material, g3.flash.material, g3.softMat].forEach(function (m) { if (m.blending !== add) { m.blending = add; m.needsUpdate = true; } });
      g3.softMat.color.setHex(cur.role === 'drain' ? p.drain : p.beam);
      g3.inkMat.color.setHex(p.drain);
      var want = p.additive ? g3.softMat : g3.inkMat; // 白主題：墨點（一般混合）
      if (g3.parts.material !== want) g3.parts.material = want;
      g3.white = !p.additive;
    }
    function uploadTex(objs, extra) {
      var R = L && L.renderer, seen = [];
      if (!R || !R.initTexture) return;
      var add = function (t) { if (t && t.isTexture && t.image && seen.indexOf(t) < 0) seen.push(t); };
      (extra || []).forEach(add);
      objs.forEach(function (o) {
        o.traverse(function (c) {
          var ms = c.material ? (Array.isArray(c.material) ? c.material : [c.material]) : [];
          ms.forEach(function (m) { for (var k in m) if (m[k] && m[k].isTexture) add(m[k]); });
        });
      });
      seen.forEach(function (t) { try { R.initTexture(t); } catch (_) {} });
    }
    function dispose3d() {
      if (!g3) return;
      g3.objs.forEach(function (o) { if (o.parent) o.parent.remove(o); });
      g3.totem.dispose();
      g3.geos.forEach(function (x) { x.dispose(); });
      g3.mats.forEach(function (x) { x.dispose(); });
      g3.texs.forEach(function (x) { x.dispose(); });
      if (g3.parts.dispose) g3.parts.dispose();
      g3 = null;
    }
    var unhook = null;
    // 開局（倒數期間）：建物件＋預編譯。同一隻、同主題就沿用。
    api.prepare = function (id, theme, form) {
      var def = id && BA.petById ? BA.petById(id) : null;
      if (!def) { api.dispose(); return Promise.resolve(false); }
      cur.name = def.name; cur.role = def.role;
      theme = theme || 'dystopia';
      form = Math.max(1, Math.min(3, Math.floor(+form) || 1));
      L = getLayer ? getLayer() : null;
      if (L && cur.id === id && cur.theme === theme && cur.form === form && g3) { applyTheme(); return api._warm || Promise.resolve(true); }
      dispose3d();
      cur.id = id; cur.theme = theme; cur.form = form;
      api.ready = false;
      if (L) g3 = build3d(id, theme, form);
      api.mode = g3 ? '3d' : '2d';
      if (!g3) { build2d(); api.ready = true; api._warm = Promise.resolve(true); return api._warm; }
      if (!unhook && L.onClear) unhook = L.onClear(function () { fxQueued = false; finishNow(); });
      applyTheme();
      var t0 = now();
      api._warm = g3.ready.then(function () {
        if (!g3) return false;
        var objs = g3.objs.slice();
        // 兩種粒子材質都要編：暫時各掛一次
        var alt = g3.parts.material === g3.softMat ? g3.inkMat : g3.softMat, keep = g3.parts.material;
        var twin = new L.THREE.Mesh(g3.parts.geometry, alt); objs.push(twin);
        g3.parts.count = 1;
        return L.prewarm(objs).then(function () {
          if (twin.parent) twin.parent.remove(twin);
          if (g3) uploadTex(objs.concat([]), g3.texs); // compile 不會上傳貼圖：這裡先上傳，觸發時第一幀才不會 texStorage2D
          if (g3) { g3.parts.material = keep; g3.parts.count = 0; g3.objs.forEach(function (o) { o.visible = false; }); }
          api.ready = true; api.stats.prepareMs = Math.round(now() - t0);
          return true;
        });
      });
      return api._warm;
    };

    // ---- SVG 退路（沒有 WebGL／模型）----
    function build2d() {
      if (dom2 || !host.viewport) return;
      dom2 = doc.createElement('div');
      dom2.className = 'pet-fx2d';
      dom2.hidden = true;
      dom2.setAttribute('aria-hidden', 'true');
      dom2.innerHTML = '<i class="pf-beam"></i><i class="pf-ico"></i>';
      host.viewport.appendChild(dom2);
    }
    function play2d(e, kind) {
      build2d();
      if (!dom2 || !doc.body.animate) return;
      var vr = host.rect('viewport'), pr = host.rect('pet'), lr = host.rect('lanes');
      if (!vr || !pr) return;
      var ico = dom2.querySelector('.pf-ico'), beam = dom2.querySelector('.pf-beam');
      if (ico.dataset.id !== cur.id) { ico.innerHTML = BA.petIconSvg ? BA.petIconSvg(cur.id) : ''; ico.dataset.id = cur.id; }
      var sz = mobile() ? 40 : 56;
      var hx = pr.left + pr.width / 2 - vr.left - sz / 2, hy = 28;
      dom2.hidden = false;
      dom2.className = 'pet-fx2d ' + kind;
      if (kind === 'attack') { // 從晶片飛到 NOVA 面板中央、放大一下再淡出（效果作用在 NOVA 身上）
        var rv = host.rect('rival');
        var ax = rv ? rv.left + rv.width / 2 - vr.left - sz / 2 : vr.width - sz - 40, ay = rv ? rv.top + rv.height / 2 - vr.top - sz / 2 : hy;
        beam.style.height = '0px';
        ico.animate([{ transform: 'translate(' + hx + 'px,' + hy + 'px) scale(.4)', opacity: 0, offset: 0 },
          { transform: 'translate(' + hx + 'px,' + hy + 'px) scale(1)', opacity: 1, offset: 150 / 900 },
          { transform: 'translate(' + ax + 'px,' + ay + 'px) scale(1)', opacity: 1, offset: 450 / 900 },
          { transform: 'translate(' + ax + 'px,' + ay + 'px) scale(1.35)', opacity: 1, offset: 600 / 900 },
          { transform: 'translate(' + ax + 'px,' + ay + 'px) scale(.8)', opacity: 0, offset: 1 }], { duration: 900, fill: 'forwards' });
      } else if (kind === 'dispel') {
        var tx = (lr ? lr.left + lr.width / 2 : vr.left + vr.width / 2) - vr.left - sz / 2;
        var top = lr ? lr.top - vr.top : vr.height * 0.45, ty = Math.max(hy, top - sz - 1.2 * 62 + sz);
        ico.animate([{ transform: 'translate(' + hx + 'px,' + hy + 'px) scale(.4)', opacity: 0, offset: 0 },
          { transform: 'translate(' + hx + 'px,' + hy + 'px) scale(1)', opacity: 1, offset: 250 / 1100 },
          { transform: 'translate(' + tx + 'px,' + ty + 'px) scale(1)', opacity: 1, offset: 450 / 1100 },
          { transform: 'translate(' + tx + 'px,' + ty + 'px) scale(1)', opacity: 1, offset: 750 / 1100 },
          { transform: 'translate(' + hx + 'px,' + hy + 'px) scale(.6)', opacity: 0, offset: 1 }], { duration: 1100, fill: 'forwards' });
        beam.style.left = (tx + sz / 2 - 1) + 'px'; beam.style.top = (ty + sz) + 'px'; beam.style.height = Math.max(4, top - ty - sz) + 'px';
        beam.animate([{ opacity: 0, offset: 0 }, { opacity: 0, offset: 250 / 1100 }, { opacity: 1, offset: 300 / 1100 }, { opacity: 0, offset: 450 / 1100 }, { opacity: 0, offset: 1 }], { duration: 1100, fill: 'forwards' });
      } else {
        beam.style.height = '0px';
        ico.animate([{ transform: 'translate(' + hx + 'px,' + hy + 'px) scale(.4)', opacity: 0 }, { transform: 'translate(' + hx + 'px,' + hy + 'px) scale(1)', opacity: 1, offset: 0.17 },
          { transform: 'translate(' + hx + 'px,' + hy + 'px) scale(1.15)', opacity: 1, offset: 0.8 }, { transform: 'translate(' + hx + 'px,' + hy + 'px) scale(.6)', opacity: 0 }], { duration: 900, fill: 'forwards' });
      }
    }

    // ---- 觸發 ----
    function op(s) {
      var e = run.e;
      switch (s.op) {
        case 'chip': case 'flash': chipFlash(); break;
        case 'tag': showTag(s.ms); break;
        case 'energy': energyJump(); break;
        case 'ghost': ghost(e, s.ms); break;
        case 'refund': refund(); break;
        case 'dispel': {
          var at = host.dispel ? host.dispel(e.cleared, { from: run.mode3d ? run.hit : null }) : null;
          api.log.push(['dispel', e.cleared, !!at, Math.round(now() - run.t0)]);
          if (g3 && run.mode3d) { g3.parts.count = 0; }
          break;
        }
        default: break;
      }
    }
    function stop() {
      run.on = false;
      if (g3) g3.objs.forEach(function (o) { o.visible = false; });
      if (dom2) dom2.hidden = true;
      if (rafId) { root.cancelAnimationFrame(rafId); rafId = 0; }
    }
    // 跳到結尾：分頁隱藏、卡頓或被清場時，剩下的一次性步驟立即做完（名牌照樣顯示），不播動畫
    function finishNow() {
      if (!run.on) return;
      var st = run.plan.steps;
      while (run.si < st.length) op(st[run.si++]);
      stop();
    }
    function tick(t) {
      if (!run.on) return false;
      var el = t - run.t0;
      if (hold != null) { el = hold; run.t0 = t - hold; } // 測試／截圖用：凍結在某個時間點
      if (doc.hidden || el > run.plan.total + 500) { finishNow(); return false; }
      var st = run.plan.steps;
      while (run.si < st.length && st[run.si].at <= el) op(st[run.si++]);
      if (run.mode3d && g3) draw3d(el);
      if (el >= run.plan.total) { stop(); return false; }
      return true;
    }
    function rafLoop(t) { rafId = 0; if (tick(t)) rafId = root.requestAnimationFrame(rafLoop); }

    // 觸發時才讀一次 DOM rect → 世界座標（只寫進預先配置的 run.*）
    function aim3d(e, kind) {
      var vp = L.toWorld(host.rect('viewport')), pr = L.toWorld(host.rect('pet'));
      run.size = (mobile() ? 0.8 : 1.15);
      run.top = vp.y + vp.h / 2;
      run.home.x = pr.x; run.home.y = run.top - 28 / L.PX - run.size / 2;
      if (kind === 'dispel') {
        var at = host.liveAt ? host.liveAt(e.cleared) : null;
        if (!at) { var lr = L.toWorld(host.rect('lanes')); at = { x: lr.x, y: lr.y, h: lr.h }; }
        run.hit.x = at.x; run.hit.y = at.y + (at.h || 0) / 2 + 0.05; // 落點＝目標牌面上緣：光束不穿過牌面中心
        run.aim.x = at.x + (at.x > run.home.x ? -0.35 : 0.35); // 稍微側移，光束斜斜打下
        run.aim.y = Math.min(run.hit.y + 1.2 + run.size * 0.45, run.top - run.size / 2 - 0.05);
      } else {
        var en = host.rect('novaEnergy');
        var w = L.toWorld(en);
        var after = Math.max(0, Math.min(100, parseFloat((host.rvEn() || {}).style ? host.rvEn().style.width : 0) || 0));
        var amt = Math.max(0, Math.min(100 - after, e.amount || 0));
        run.src.x0 = w.x - w.w / 2 + w.w * after / 100; run.src.x1 = run.src.x0 + w.w * amt / 100; run.src.y = w.y;
        run.ctrl.x = (run.src.x0 + run.home.x) / 2; run.ctrl.y = run.top - vp.h * 0.15 * 0.5;
        run.aim.x = run.home.x; run.aim.y = run.home.y;
      }
    }
    function draw3d(el) {
      BA.petFxSample(run.kind, el, S);
      var w = g3.wrap, sz = run.size, k;
      var tf = (now() - run.t0) / 1000;
      if (run.kind === 'dispel') {
        // 位置：home → aim（fly）；aim → home（back）
        var fx = run.home.x + (run.aim.x - run.home.x) * S.fly, fy = run.home.y + (run.aim.y - run.home.y) * S.fly;
        fx += (run.home.x - fx) * S.back; fy += (run.home.y - fy) * S.back;
        w.position.set(fx, fy, 0.3);
        k = S.totem;
        w.visible = k > 0.001;
        w.scale.setScalar(sz / 1.2 * (0.5 + 0.5 * k));
        // 光束：圖騰下緣 → 落點。低幀率時 250～450ms 之間可能一幀都沒畫到：至少補畫一幀，因果線不能整段消失
        if (!run.beamShown && el >= TL.dispel.beam[0] && el < TL.dispel.shatter[1] && S.beam <= 0.001) { S.beam = 0.8; S.reach = 1; }
        var bx0 = fx, by0 = fy - sz * 0.42, bx1 = bx0 + (run.hit.x - bx0) * S.reach, by1 = by0 + (run.hit.y - by0) * S.reach;
        var dx = bx1 - bx0, dy = by1 - by0, len = Math.hypot(dx, dy);
        var on = S.beam > 0.001 && len > 0.01;
        g3.beam.visible = g3.core.visible = on;
        if (on) {
          run.beamShown = true;
          var rot = Math.atan2(dy, dx) - Math.PI / 2, r = g3.white ? 0.03 : 0.09;
          g3.beam.position.set((bx0 + bx1) / 2, (by0 + by1) / 2, 0.25); g3.beam.rotation.set(0, 0, rot); g3.beam.scale.set(r, len, r);
          g3.core.position.copy(g3.beam.position); g3.core.rotation.set(0, 0, rot); g3.core.scale.set(r * 0.35, len, r * 0.35);
          g3.beam.material.opacity = (g3.white ? 0.55 : 0.45) * S.beam; g3.core.material.opacity = 0.95 * S.beam;
        }
        // 落點裂紋＋碎光
        var sh = S.shatter;
        g3.crack.visible = sh > 0 && sh < 1;
        if (g3.crack.visible) {
          g3.crack.position.set(run.hit.x, run.hit.y, 0.25); g3.crack.scale.setScalar(0.5 + 0.9 * easeOut(sh)); g3.crack.material.opacity = 1 - sh;
          parts(12, 0, el);
        } else if (g3.parts.visible) { g3.parts.visible = false; g3.parts.count = 0; }
        g3.flash.visible = false;
      } else {
        w.position.set(run.home.x, run.home.y, 0.3);
        k = S.totem;
        w.visible = k > 0.001;
        w.scale.setScalar(sz / 1.2 * (0.55 + 0.45 * k + 0.12 * Math.sin(Math.PI * S.absorb)));
        var n = mobile() ? 12 : 16;
        if (S.stream > 0 && S.stream < 1) {
          parts(n, 1, el);
        } else if (g3.parts.visible) { g3.parts.visible = false; g3.parts.count = 0; }
        g3.flash.visible = S.absorb > 0;
        if (g3.flash.visible) { g3.flash.position.set(run.home.x, run.home.y, 0.35); g3.flash.scale.setScalar(sz * (0.8 + 1.2 * S.absorb)); g3.flash.material.opacity = (g3.white ? 0.5 : 0.85) * (1 - S.absorb); }
        g3.beam.visible = g3.core.visible = g3.crack.visible = false;
      }
      // 圖騰待機擺動（同收藏頁）
      g3.totem.group.rotation.y = 0.45 + Math.sin(tf * 3) * 0.3;
      g3.totem.group.rotation.x = Math.sin(tf * 2.2) * 0.05;
      if (g3.totem.update) g3.totem.update(tf); // Lv2 衛星環（只改 rotation）
      L.wake(60);
    }
    // 粒子位置寫進 P、回傳大小（0＝不顯示）。which 0＝流明碎光（從落點往外散）、1＝宵能量流（貝茲）
    function partAt(which, i, n, el) {
      var j = g3.jit, o = i * 4;
      if (which === 0) {
        var sh = S.shatter, a = j[o] * Math.PI * 2, d = (0.3 + j[o + 1] * 0.9) * easeOut(sh);
        P.x = run.hit.x + Math.cos(a) * d; P.y = run.hit.y + Math.sin(a) * d * 0.6 + 0.2 * sh;
        return (0.06 + j[o + 2] * 0.08) * (1 - sh);
      }
      var kk = BA.petFxParticleK(i, n, el);
      if (kk <= 0 || kk >= 1) return 0;
      var sx = run.src.x0 + (run.src.x1 - run.src.x0) * j[o], sy = run.src.y + (j[o + 1] - 0.5) * 0.12;
      BA.petFxBezier(sx, sy, run.ctrl.x + (j[o + 2] - 0.5) * 1.2, run.ctrl.y + (j[o + 3] - 0.5) * 0.4, run.aim.x, run.aim.y, easeInOut(kk), P);
      return (g3.white ? 0.1 : 0.13) * (0.7 + 0.6 * j[o + 2]) * (1 - 0.5 * kk);
    }
    function parts(n, which, el) {
      var m = g3.m4, used = 0;
      for (var i = 0; i < n && i < N_PART; i++) {
        var s = partAt(which, i, n, el);
        if (!s) { m.makeScale(0.0001, 0.0001, 1); m.setPosition(0, -99, 0); }
        else { m.makeScale(s, s, 1); m.setPosition(P.x, P.y, 0.32); used++; }
        g3.parts.setMatrixAt(i, m);
      }
      g3.parts.count = Math.min(n, N_PART);
      g3.parts.instanceMatrix.needsUpdate = true;
      g3.parts.visible = used > 0;
    }

    api.play = function (e) { // 觸發當下（engine emit 同步）的成本記到 stats.playMaxMs
      var a = now(); play(e); var d = now() - a; if (d > api.stats.playMaxMs) api.stats.playMaxMs = d;
    };
    function play(e) {
      if (!e || e.type !== 'petAct') return;
      if (run.on) finishNow(); // 前一段還沒播完：立刻收尾（同一時間只播一段）
      if (cur.id !== e.id) { var def = BA.petById ? BA.petById(e.id) : null; cur.name = def ? def.name : e.id; cur.role = def ? def.role : null; }
      var red = reduced();
      var plan = BA.petFxPlan(e, red);
      run.plan = plan; run.kind = plan.kind; run.e = e; run.si = 0; run.t0 = now(); run.on = true; run.beamShown = false;
      run.chipEl = host.chip && host.chip(e.id);
      run.mode3d = !red && plan.kind !== 'attack' && api.mode === '3d' && !!g3 && cur.id === e.id && !!(L = getLayer ? getLayer() : L); // attack 沒有 3D 版（裂爪、灼痕沒有模型）
      api.stats.plays++; api.stats.last = { kind: plan.kind, mode: red ? 'reduced' : run.mode3d ? '3d' : '2d', at: run.t0 };
      if (doc.hidden) { finishNow(); return; } // 分頁在背景：不播動畫，直接到結尾狀態
      if (run.mode3d) {
        applyTheme();
        aim3d(e, plan.kind);
        if (!fxQueued) { fxQueued = true; L.addFx(fxObj); }
      } else {
        if (!red) play2d(e, plan.kind);
        rafId = root.requestAnimationFrame(rafLoop);
      }
      tick(run.t0); // 0ms 的步驟（能量條、殘影）同步做掉
    }
    api.running = function () { return run.on; };
    // 測試／截圖專用：把目前這段演出停在 ms（之後的步驟不會觸發），release() 從該點繼續
    var hold = null, tagPending = false;
    function holdTag(on) { var el = host.tag && host.tag(); if (el) el.classList.toggle('held', !!on); } // 名牌的 CSS 淡出也一起停住
    api.hold = function (ms) { hold = ms == null ? null : +ms; holdTag(hold != null); };
    api.release = function () { hold = null; holdTag(false); if (tagPending) hideTag(); };
    api.objects = function () { return g3 ? g3.objs : []; };
    api.totemForm = function () { return g3 && g3.totem ? g3.totem.form : 0; }; // W14a：測試／除錯用
    api.visibleNames = function () { return api.objects().filter(function (o) { return o.visible && o.parent; }).map(function (o) { return o.name; }); };
    api.dispose = function () {
      hold = null; holdTag(false);
      finishNow();
      stop();
      dispose3d();
      cur.id = null; cur.theme = null; cur.form = 1; api.ready = false; api.mode = 'none'; api._warm = null;
      hideTag();
      if (dom2 && dom2.parentNode) dom2.parentNode.removeChild(dom2);
      dom2 = null;
    };
    if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', function () { if (doc.hidden) finishNow(); });
    return api;
  };
})(typeof window !== 'undefined' ? window : globalThis);
