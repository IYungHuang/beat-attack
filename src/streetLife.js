// Beat Attack — W25b 霓虹街景的車流與行人：疊在預算街景上的即時小車（車燈＋濕地長倒影）與剪影行人（約三分之一撐發光傘）。
// 只是選單畫面：不進對局、回放，亂數用 Math.random。模擬是純函式（Node 測試 tests/street-life.test.mjs）；畫面兩批合併繪製（暗色剪影、發光），負擔很小。
// 座標同 bg3d：鏡頭 (0, 15, 120) 看 -Z，街景地面 y 0；車道 |x|<sidewalkIn、人行道 sidewalkIn～sidewalkOut、牆約在 |x| 26。數字【推測，待試玩】。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  BA.STREET_LIFE = {
    zFar: -420, zNear: 70,   // 遠端在中央看板（z -430）之前，近端離鏡頭 50 m
    peopleFar: -240, peopleNear: 66,
    lanes: [-7.2, -3.6, 3.6, 7.2], sidewalkIn: 21, sidewalkOut: 25.5, // 人走在店招正下方（店招 |x| 23.5～25.5、底部離地 4.5 m），才不會看起來踩在招牌或招牌倒影上
    carSpeed: [11, 19], walkSpeed: [1.3, 2.3], stride: 1.5,
    umbrella: 1 / 3, pausePerSec: 0.012, pauseSec: [3, 8],
    fadeFar: 60, fadeNear: 24,
    cars: 8, people: 60,
  };
  var C = BA.STREET_LIFE;

  BA.streetLifeFade = function (z) {
    return Math.max(0, Math.min(1, (z - C.zFar) / C.fadeFar)) * Math.max(0, Math.min(1, (C.zNear - z) / C.fadeNear));
  };

  BA.streetLifeInit = function (rng, counts) {
    var cars = [], people = [], n = counts.cars, len = C.zNear - C.zFar, i;
    var perLane = {}; for (i = 0; i < n; i++) { var li = i % C.lanes.length; perLane[li] = (perLane[li] || 0) + 1; }
    var laneSpeed = C.lanes.map(function () { return C.carSpeed[0] + rng() * (C.carSpeed[1] - C.carSpeed[0]); }); // 同車道同速，不會追撞
    var seen = {};
    for (i = 0; i < n; i++) {
      var l = i % C.lanes.length, x = C.lanes[l], k = seen[l] = (seen[l] || 0) + 1;
      var slot = len / perLane[l];
      cars.push({ x: x, dir: x < 0 ? 1 : -1, speed: laneSpeed[l], z: C.zFar + slot * (k - 1 + 0.15 + rng() * 0.6) });
    }
    for (i = 0; i < counts.people; i++) {
      var side = rng() < 0.5 ? -1 : 1;
      people.push({
        x: side * (C.sidewalkIn + rng() * (C.sidewalkOut - C.sidewalkIn)),
        z: C.peopleFar + rng() * (C.peopleNear - C.peopleFar),
        dir: rng() < 0.5 ? 1 : -1,
        speed: C.walkSpeed[0] + rng() * (C.walkSpeed[1] - C.walkSpeed[0]),
        phase: rng(), pause: 0, umb: rng() < C.umbrella, hue: Math.floor(rng() * 3), scale: 0.92 + rng() * 0.2,
      });
    }
    return { cars: cars, people: people };
  };

  BA.streetLifeStep = function (s, dt, rng) {
    var len = C.zNear - C.zFar, i;
    for (i = 0; i < s.cars.length; i++) {
      var c = s.cars[i];
      c.z += c.dir * c.speed * dt;
      if (c.z > C.zNear) c.z -= len; else if (c.z < C.zFar) c.z += len;
    }
    var plen = C.peopleNear - C.peopleFar;
    for (i = 0; i < s.people.length; i++) {
      var p = s.people[i];
      if (p.pause > 0) { p.pause = Math.max(0, p.pause - dt); continue; }
      if (rng() < C.pausePerSec * dt) { p.pause = C.pauseSec[0] + rng() * (C.pauseSec[1] - C.pauseSec[0]); continue; }
      p.z += p.dir * p.speed * dt;
      p.phase = (p.phase + p.speed * dt / C.stride) % 1;
      if (p.z > C.peopleNear) p.z -= plen; else if (p.z < C.peopleFar) p.z += plen;
    }
  };

  // ---- 畫面 ----
  var FRAMES = 8, FW = 64, FH = 128;
  // 行人圖集：第 0 列沒傘、第 1 列有傘（皆白色剪影，shader 上色）、第 2 列傘的發光部分（傘緣、傘骨、燈管傘柄）
  function drawAtlas() {
    var cv = document.createElement('canvas'); cv.width = FW * FRAMES; cv.height = FH * 4;
    var c = cv.getContext('2d');
    function body(cx, top, t) {
      var bob = Math.abs(Math.sin(t)) * 2, sway = Math.sin(t) * 1.6, y = top + bob;
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(cx + sway * 0.4, y + 28, 8, 0, Math.PI * 2); c.fill(); // 頭
      c.beginPath(); c.moveTo(cx - 12 + sway, y + 38); c.lineTo(cx + 12 + sway, y + 38); c.lineTo(cx + 15, y + 84); c.lineTo(cx - 15, y + 84); c.closePath(); c.fill(); // 長大衣
      c.fillRect(cx - 17 + sway + Math.sin(t) * 1.5, y + 40, 5, 34); c.fillRect(cx + 12 + sway - Math.sin(t) * 1.5, y + 40, 5, 34); // 手臂
      var la = Math.max(0, Math.sin(t)) * 9, ra = Math.max(0, -Math.sin(t)) * 9; // 正面看走路：輪流抬腳
      c.fillRect(cx - 10, y + 82, 8, 44 - la - bob); c.fillRect(cx + 2, y + 82, 8, 44 - ra - bob);
    }
    function dome(cx, y) { c.beginPath(); c.moveTo(cx - 28, y + 20); c.quadraticCurveTo(cx, y - 18, cx + 28, y + 20); }
    for (var f = 0; f < FRAMES; f++) {
      var t = f / FRAMES * Math.PI * 2, cx = f * FW + FW / 2;
      body(cx, 0, t);
      c.save(); c.translate(0, FH); body(cx, 0, t);
      c.fillStyle = '#fff'; dome(cx, 6); c.lineTo(cx + 28, 26); c.lineTo(cx - 28, 26); c.closePath(); c.fill();
      c.restore();
      c.save(); c.translate(0, FH * 2); c.strokeStyle = '#fff'; c.lineCap = 'round';
      c.globalAlpha = 0.28; c.fillStyle = '#fff'; dome(cx, 6); c.lineTo(cx + 28, 26); c.lineTo(cx - 28, 26); c.closePath(); c.fill(); c.globalAlpha = 1; // 傘面淡淡透光
      c.lineWidth = 3.5; dome(cx, 6); c.stroke();
      c.lineWidth = 2.5; c.beginPath(); c.moveTo(cx, 8); c.lineTo(cx, 62); c.stroke();
      c.lineWidth = 1.2; [-14, 14].forEach(function (dx) { c.beginPath(); c.moveTo(cx, 8); c.quadraticCurveTo(cx + dx * 0.8, 10, cx + dx * 1.5, 24); c.stroke(); });
      c.restore();
    }
    return cv;
  }

  var CAP = 260;
  // kind：0 圖集（行人剪影／傘光）；1 圓形光暈；2 往下拉長的倒影；3 車身（上窄下寬的暗塊）
  var VERT = [
    'attribute vec3 iPos; attribute vec2 iSize; attribute vec4 iColor; attribute vec4 iUv; attribute float iKind;',
    'varying vec2 vQ; varying vec4 vColor; varying vec4 vUvR; varying float vKind; varying float vMist;',
    'void main() {',
    '  vec4 mv = viewMatrix * vec4(iPos, 1.0);',
    '  mv.xy += vec2(position.x * iSize.x, position.y * iSize.y);', // 面向鏡頭（鏡頭幾乎水平，直立即可）；position.y 0～1，腳底在 iPos
    '  float d = max(0.0, -mv.z - 40.0) / 520.0;',
    '  vMist = min(1.0, d * d) * 0.85;', // 和街景算圖的霧一致（起點 40 m、深 520 m、平方、0.85）
    '  vQ = vec2(position.x + 0.5, position.y); vColor = iColor; vUvR = iUv; vKind = iKind;',
    '  gl_Position = projectionMatrix * mv;',
    '}',
  ].join('\n');
  var FRAG_HEAD = [
    'uniform sampler2D uMap;',
    'varying vec2 vQ; varying vec4 vColor; varying vec4 vUvR; varying float vKind; varying float vMist;',
  ].join('\n');
  var FRAG_DARK = FRAG_HEAD + '\n' + [
    'const vec3 FOG = vec3(0.055, 0.05, 0.09);',
    'void main() {',
    '  float a; vec3 rim = vec3(0.0);',
    '  if (vKind < 0.5) {',
    '    vec2 uv = vUvR.xy + vQ * vUvR.zw;',
    '    a = texture2D(uMap, uv).a;',
    '    if (a < 0.02) discard;',
    // 邊光：左右上方沒有身體的邊緣染一點招牌色
    '    float e = 1.0 - min(texture2D(uMap, uv + vec2(0.0022, 0.0)).a, min(texture2D(uMap, uv - vec2(0.0022, 0.0)).a, texture2D(uMap, uv + vec2(0.0, 0.0012)).a));', // 邊光要細，粗了會像線條小人圖示
    '    rim = vColor.rgb * e;',
    '  } else {',
    // 車身：上窄下寬
    '    float w = mix(0.5, 0.3, smoothstep(0.45, 1.0, vQ.y));',
    '    a = smoothstep(w, w - 0.03, abs(vQ.x - 0.5)) * smoothstep(1.0, 0.94, vQ.y);',
    '    if (a < 0.02) discard;',
    '  }',
    '  vec3 col = mix(vec3(0.004, 0.0035, 0.006) + vColor.rgb * 0.1 * step(vKind, 0.5) + rim, FOG, vMist);', // 身體也帶一點招牌色，暗牆上才看得到
    '  gl_FragColor = vec4(col, a * vColor.a);',
    '}',
  ].join('\n');
  var FRAG_GLOW = FRAG_HEAD + '\n' + [
    'void main() {',
    '  float a;',
    '  if (vKind < 0.5) { a = texture2D(uMap, vUvR.xy + vQ * vUvR.zw).a; }',
    '  else if (vKind < 1.5) { vec2 p = vec2(vQ.x - 0.5, vQ.y - 0.5) * 2.0; float r = dot(p, p); a = exp(-r * 5.0) + exp(-r * 40.0) * 1.4; }',
    '  else { float dx = (vQ.x - 0.5) * 2.0; a = exp(-dx * dx * 5.0) * (1.0 - vQ.y) * (1.0 - vQ.y); }',
    '  if (a < 0.003) discard;',
    '  gl_FragColor = vec4(vColor.rgb * a * vColor.a * (1.0 - vMist), 1.0);',
    '}',
  ].join('\n');

  function makeBatch(THREE, frag, additive, map) {
    var g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    var a = { iPos: new Float32Array(CAP * 3), iSize: new Float32Array(CAP * 2), iColor: new Float32Array(CAP * 4), iUv: new Float32Array(CAP * 4), iKind: new Float32Array(CAP) };
    var attr = {};
    [['iPos', 3], ['iSize', 2], ['iColor', 4], ['iUv', 4], ['iKind', 1]].forEach(function (d) {
      var b = new THREE.InstancedBufferAttribute(a[d[0]], d[1]); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(d[0], b); attr[d[0]] = b;
    });
    g.instanceCount = 0;
    var m = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map } }, vertexShader: VERT, fragmentShader: frag,
      transparent: true, depthWrite: false, depthTest: false, fog: false, side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    var mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false;
    var n = 0;
    return {
      mesh: mesh,
      reset: function () { n = 0; },
      add: function (x, y, z, w, h, r, g2, b, alpha, kind, u, v, du, dv) {
        if (n >= CAP) return;
        a.iPos[n * 3] = x; a.iPos[n * 3 + 1] = y; a.iPos[n * 3 + 2] = z;
        a.iSize[n * 2] = w; a.iSize[n * 2 + 1] = h;
        a.iColor[n * 4] = r; a.iColor[n * 4 + 1] = g2; a.iColor[n * 4 + 2] = b; a.iColor[n * 4 + 3] = alpha;
        a.iUv[n * 4] = u || 0; a.iUv[n * 4 + 1] = v || 0; a.iUv[n * 4 + 2] = du || 0; a.iUv[n * 4 + 3] = dv || 0;
        a.iKind[n] = kind; n++;
      },
      commit: function () { g.instanceCount = n; Object.keys(attr).forEach(function (k) { attr[k].needsUpdate = true; }); },
      count: function () { return n; },
    };
  }

  var HUES = [[0.25, 0.9, 1.0], [1.0, 0.2, 0.6], [1.0, 0.62, 0.22]];

  BA.createStreetLife = function (THREE, scene, opts) {
    opts = opts || {};
    var state = BA.streetLifeInit(Math.random, { cars: opts.cars != null ? opts.cars : C.cars, people: opts.people != null ? opts.people : C.people });
    var tex = new THREE.CanvasTexture(drawAtlas());
    var dark = makeBatch(THREE, FRAG_DARK, false, tex), glow = makeBatch(THREE, FRAG_GLOW, true, tex);
    dark.mesh.renderOrder = 4; glow.mesh.renderOrder = 5;
    var group = new THREE.Group(); group.name = 'streetLife'; group.visible = false;
    group.add(dark.mesh); group.add(glow.mesh); scene.add(group);
    var du = 1 / FRAMES, dv = 0.25, order = [];

    function drawPerson(p, low) {
      var f = BA.streetLifeFadePeople(p.z); if (f <= 0) return;
      var fr = p.pause > 0 ? 0 : Math.floor(p.phase * FRAMES) % FRAMES, u = fr * du, h = 2.2 * p.scale, w = h / 2, hue = HUES[p.hue];
      var rowV = p.umb ? 0.5 : 0.75; // 圖集第 0 列在最上面（CanvasTexture 上下翻轉）
      // 招牌色邊光：隨位置變化，看起來像走過不同店招
      var k = Math.sin(p.z * 0.09 + p.x) * 0.5 + 0.5, rc = HUES[Math.floor(k * 2.99)];
      if (!low) dark.add(p.x, 0, p.z, w, -h * 0.75, 0, 0, 0, 0.3 * f, 0, u, rowV, du, dv); // 濕地上的倒影（淡）
      dark.add(p.x, 0, p.z, w, h, rc[0] * 0.6, rc[1] * 0.6, rc[2] * 0.6, f, 0, u, rowV, du, dv);
      if (p.umb) {
        glow.add(p.x, 0, p.z, w, h, hue[0], hue[1], hue[2], 2.1 * f, 0, u, 0.25, du, dv);
        glow.add(p.x, h * 0.72, p.z, 3.2, 3.2, hue[0], hue[1], hue[2], 0.16 * f, 1);
        if (!low) glow.add(p.x, 0, p.z, 1.3, -h * 2.4, hue[0], hue[1], hue[2], 0.3 * f, 2);
      }
    }
    function drawCar(c, low) {
      var f = BA.streetLifeFade(c.z); if (f <= 0) return;
      var head = c.dir === 1, d = Math.max(30, 120 - c.z), grow = 1 + d / 260; // 遠處光點不要小到看不見
      var col = head ? [1.0, 0.92, 0.72] : [1.0, 0.07, 0.04], gs = (head ? 1.7 : 1.05) * grow, gi = head ? 1.7 : 1.5;
      dark.add(c.x, 0, c.z, 2.2, 1.5, 0, 0, 0, f, 3);
      for (var s = -1; s <= 1; s += 2) {
        var lx = c.x + s * 0.72;
        glow.add(lx, 0.72 - gs / 2, c.z, gs, gs, col[0], col[1], col[2], gi * f, 1);
        if (!low) glow.add(lx, 0, c.z, 1.25 * grow, -(head ? 13 : 9), col[0], col[1], col[2], (head ? 0.5 : 0.55) * f, 2); // 濕地長倒影
      }
    }
    function update(dt, st) {
      st = st || {};
      if (!group.visible) return;
      BA.streetLifeStep(state, st.reduced ? dt * 0.5 : dt, Math.random);
      dark.reset(); glow.reset();
      // 由遠畫到近，近的剪影蓋住遠的
      order.length = 0;
      var i, np = st.low ? Math.ceil(state.people.length / 2) : state.people.length;
      for (i = 0; i < np; i++) order.push(state.people[i]);
      for (i = 0; i < state.cars.length; i++) order.push(state.cars[i]);
      order.sort(function (a, b) { return a.z - b.z; });
      for (i = 0; i < order.length; i++) { var o = order[i]; if (o.phase === undefined) drawCar(o, st.low); else drawPerson(o, st.low); }
      dark.commit(); glow.commit();
    }
    function setVisible(v) { if (group.visible !== v) group.visible = v; }
    function stats() {
      return { visible: group.visible, cars: state.cars.length, people: state.people.length, umbrellas: state.people.filter(function (p) { return p.umb; }).length,
        dark: dark.count(), glow: glow.count(), carZ: state.cars.map(function (c) { return c.z; }), peopleZ: state.people.map(function (p) { return p.z; }) };
    }
    function dispose() {
      scene.remove(group); tex.dispose();
      [dark, glow].forEach(function (b) { b.mesh.geometry.dispose(); b.mesh.material.dispose(); });
    }
    return { group: group, update: update, setVisible: setVisible, stats: stats, dispose: dispose, state: state };
  };
  BA.streetLifeFadePeople = function (z) {
    return Math.max(0, Math.min(1, (z - C.peopleFar) / 40)) * Math.max(0, Math.min(1, (C.peopleNear - z) / 16));
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
