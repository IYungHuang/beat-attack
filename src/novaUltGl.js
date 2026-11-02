// Beat Attack W14c — PvE 對戰檢視：斷界（撕裂）與焚天（燃燒）演在 NOVA 牌桌上的即時特效（#half2 > canvas#novaUltGl）。
// 純視覺：只由 index.html 依 ultLand／ultEnd 呼叫，不讀寫規則狀態。原生 WebGL（一張全畫布四邊形＋片段著色器），不依賴 three。
// 開局時 prepare() 先編譯著色器；只在特效進行中繪製。沒有 WebGL 時 ready=false，畫面端退回 CSS 版。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 三道爪痕（畫布座標 0～1，y 向上）：中心、方向角（正＝往右上）、長度；delay＝撕開的先後（秒）
  var SLASH = [ // 三道平行、同方向（左下 → 右上，製作人 2026-11-02）；依序由上而下撕開
    { c: [0.50, 0.70], a: 0.48, len: 1.25, delay: 0.00 },
    { c: [0.50, 0.50], a: 0.48, len: 1.30, delay: 0.09 },
    { c: [0.50, 0.30], a: 0.48, len: 1.25, delay: 0.18 },
  ];
  BA.NOVA_ULT_SLASH = SLASH;

  var END_S = 1.0; // 全蝕吸入收尾的秒數
  var IDLE_OP = '0.001'; // 平常幾乎看不見但仍合成：透明度 0 時瀏覽器可能跳過這層，第一次顯示才建圖層，落地那一幀會卡
  var VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
  var FS = [
    'precision highp float;',
    'uniform vec2 uRes; uniform float uTime; uniform float uMode; uniform float uK; uniform float uAge;',
    'uniform vec4 uS0; uniform vec4 uS1; uniform vec4 uS2;', // 爪痕：xy 中心、z 方向角、w 長度
    'uniform vec3 uDelay;',
    'uniform vec2 uSrc;',
    'uniform float uEnd;', // 全蝕結束：0→1，漩渦吸入、縮小到無 // 全蝕：NOVA 能量條在畫布上的位置（uv，y 向上），能量光粒從這裡被吸進黑洞
    'float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }',
    'float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }',
    // 火焰色階：暗紅 → 橘 → 黃 → 白
    'vec3 fireCol(float t){ return mix(mix(vec3(0.35, 0.02, 0.0), vec3(1.0, 0.32, 0.02), smoothstep(0.0, 0.45, t)), mix(vec3(1.0, 0.75, 0.2), vec3(1.0, 0.98, 0.85), smoothstep(0.8, 1.0, t)), smoothstep(0.45, 0.85, t)); }',
    // ---------- 焚天：從底部翻滾往上的火，帶火星 ----------
    'vec4 burn(vec2 uv){',
    '  float asp = uRes.x / uRes.y; vec2 q = vec2(uv.x * asp, uv.y);',
    '  float t = uTime;',
    '  float n1 = fbm(q * vec2(3.2, 2.2) - vec2(0.0, t * 1.7));',
    '  float n2 = fbm(q * vec2(6.5, 4.5) - vec2(t * 0.35, t * 2.9));',
    '  float tongue = fbm(vec2(q.x * 5.0, t * 0.9)) ;', // 沿 x 的火舌高低
    '  float h = (0.46 + 0.48 * tongue) * uK + 0.04;', // 火勢高度（火舌有高有低）
    '  float f = clamp((h - uv.y) / h + (n1 - 0.5) * 1.15 + (n2 - 0.5) * 0.55, 0.0, 1.3);',
    '  f *= smoothstep(0.0, 0.15, uv.y + 0.05) * (0.85 + 0.15 * sin(t * 13.0 + uv.x * 9.0));',
    '  float core = min(1.0, pow(clamp(f, 0.0, 1.0), 1.9) * 1.18);', // 白熱集中在火舌根部，但整體夠亮
    '  vec3 col = fireCol(core);',
    '  float a = smoothstep(0.06, 0.45, f);',
    // 火星：往上飄、左右晃
    '  vec2 sp = vec2(uv.x * asp * 26.0 + sin(uv.y * 9.0 + t * 2.0) * 1.5, uv.y * 30.0 - t * 9.0);',
    '  vec2 cell = floor(sp); float rnd = hash(cell); vec2 fr = fract(sp) - 0.5;',
    '  float ember = step(0.92, rnd) * smoothstep(0.22, 0.0, length(fr)) * smoothstep(0.95, 0.2, uv.y) * uK;',
    '  col += vec3(1.0, 0.6, 0.15) * ember * 2.0; a = max(a, ember);',
    // 頂端熱浪的暗紅光暈
    '  float haze = smoothstep(h + 0.35, h - 0.1, uv.y) * 0.25 * uK;',
    '  col = mix(vec3(0.6, 0.08, 0.0), col, step(0.02, a)); a = max(a, haze);',
    '  return vec4(col * a, a);',
    '}',
    // ---------- 斷界：三道鋸齒撕裂（裂口深淵＋燒紅邊緣＋外圍紅光） ----------
    'vec4 tear(vec2 uv, vec4 S, float delay, float seed){',
    '  float asp = uRes.x / uRes.y; vec2 p = vec2(uv.x * asp, uv.y); vec2 c = vec2(S.x * asp, S.y);',
    '  vec2 d = vec2(cos(S.z), sin(S.z)), nrm = vec2(-d.y, d.x);',
    '  float al = dot(p - c, d), sd = dot(p - c, nrm), L = S.w * 0.5;',
    '  float age = uAge - delay; if (age <= 0.0) return vec4(0.0);',
    '  float draw = clamp(age / 0.13, 0.0, 1.0);', // 從起點撕到終點
    '  float open = clamp(age / 0.18, 0.0, 1.0); open = 1.0 - pow(1.0 - open, 3.0); open *= 1.0 + 0.25 * exp(-age * 7.0) * sin(age * 30.0);',
    '  float head = -L + 2.0 * L * draw;',
    '  if (al > head + 0.02 || abs(al) > L) return vec4(0.0);',
    '  float taper = sqrt(max(0.0, 1.0 - pow(al / L, 2.0)));',
    '  float wv = 0.55 + 0.9 * noise(vec2(al * 7.0, seed + 3.0));', // 裂口寬窄沿長度變化（撕開的布，不是均勻的線）
    '  float w = 0.026 * taper * open * uK * wv;',
    '  float jag = (noise(vec2(al * 9.0, seed)) - 0.5) * 0.03 + (noise(vec2(al * 55.0, seed + 9.0)) - 0.5) * 0.007;', // 大幅不規則起伏＋少量細鋸齒
    '  float s = abs(sd + jag * open);',
    '  float inside = smoothstep(w, w - 0.004, s);',
    '  float rim = smoothstep(w + 0.009, w, s) * (1.0 - inside) * (0.55 + 0.45 * noise(vec2(al * 30.0, seed + 2.0 + sign(sd + jag) * 4.0)));', // 兩側邊緣亮度忽明忽暗（燒焦的撕邊）
    '  float glow = exp(-max(0.0, s - w) * 38.0) * 0.8 * uK;',
    '  float pulse = 0.8 + 0.2 * sin(uTime * 9.0 + al * 20.0);',
    '  vec3 voidCol = mix(vec3(0.02, 0.0, 0.0), vec3(0.55, 0.02, 0.03), smoothstep(w, 0.0, s) * 0.7 * pulse);', // 深淵裡透出暗紅
    '  vec3 rimCol = mix(vec3(1.0, 0.3, 0.1), vec3(1.0, 0.95, 0.85), rim);',
    '  vec3 col = voidCol * inside + rimCol * rim * 1.6 + vec3(0.9, 0.05, 0.1) * glow * (1.0 - inside);',
    '  float a = max(inside * 0.96, max(rim, glow * 0.7));',
    // 撕開那一刻的白光（沿著撕裂頭）
    '  float flash = exp(-age * 9.0) * exp(-abs(al - head) * 18.0) * exp(-s * 40.0);',
    '  col += vec3(1.0) * flash * 2.0; a = max(a, flash);',
    '  return vec4(col * a, a);',
    '}',
    // ---------- 全蝕：黑色天體滑入遮住光源、日冕翻騰、暗影吞噬、能量被吸入 ----------
    'void over(inout vec4 o, vec3 c, float a){ a = clamp(a, 0.0, 1.0); o = vec4(c * a, a) + o * (1.0 - a); }',
    'vec4 eclipse(vec2 uv){',
    '  float asp = uRes.x / uRes.y; vec2 C = vec2(0.5, 0.56);',
    '  vec2 p0 = vec2((uv.x - C.x) * asp, uv.y - C.y), p = p0; float r0 = length(p0);',
    // 結束：越靠近中心轉得越快的漩渦＋往中心收縮（取樣座標放大＝畫面縮小），外圈逐步被吃掉
    '  float E = uEnd * uEnd;',
    '  float tw = E * 4.2 / (r0 + 0.12) + E * 2.5;', // 中心扭轉不要過頭：太大會變成同心圓紋，保留一縷縷的旋臂
    '  p = mat2(cos(tw), -sin(tw), sin(tw), cos(tw)) * p * (1.0 + E * 7.0);',
    '  float keep = smoothstep(mix(1.6, 0.0, uEnd), mix(1.2, 0.0, uEnd) * 0.55, r0);',
    '  float r = length(p), ang = atan(p.y, p.x);',
    '  float R = 0.12, t = uTime, age = uAge;',
    '  float slide = clamp(age / 0.6, 0.0, 1.0); slide = 1.0 - pow(1.0 - slide, 3.0);',
    '  vec2 mc = vec2((slide - 1.0) * R * 3.2, (slide - 1.0) * R * 0.6);', // 從左下滑入
    '  float moon = smoothstep(R * 1.015, R * 0.985, length(p - mc));',
    '  vec4 o = vec4(0.0);',
    // 暗影：從中心往外吞，緩慢旋轉的渦
    '  float sw = fbm(vec2(ang * 2.0 - t * 0.35 + r * 4.0, r * 5.0 - t * 0.25));',
    '  float reach = smoothstep(0.0, 0.9, age) * 1.4;',
    '  float shade = smoothstep(reach, reach - 0.5, r) * (0.66 + 0.26 * sw) * uK;',
    '  over(o, vec3(0.03, 0.0, 0.07), shade);',
    // 日冕：遮得越多越亮，極座標噪聲做出往外竄的光焰
    '  float cn = fbm(vec2(ang * 3.2 + t * 0.18, r * 7.0 - t * 0.7)), cn2 = fbm(vec2(ang * 7.0 - t * 0.3, r * 14.0 - t * 1.3));',
    '  float corona = exp(-max(0.0, r - R) * (7.0 - 3.0 * cn)) * (0.45 + 0.9 * cn + 0.35 * cn2) * step(R * 0.98, r);',
    '  float ca = corona * slide * uK;',
    '  over(o, mix(vec3(0.42, 0.16, 1.0), vec3(0.96, 0.88, 1.0), clamp(corona * 0.9, 0.0, 1.0)), ca);',
    // 光源（還沒被遮住的部分）
    '  float sun = smoothstep(R, R * 0.9, r) * (1.0 - moon);',
    '  over(o, vec3(1.0, 0.94, 1.0), sun * uK);',
    // 黑色天體
    '  over(o, vec3(0.01, 0.0, 0.025), moon * uK);',
    // 鑽石環：完全遮住那一刻，邊緣一個亮點
    '  float dr = exp(-abs(age - 0.6) * 10.0) * exp(-length(p - vec2(R * 0.72, R * 0.69)) * 55.0) * 2.2;',
    '  over(o, vec3(1.0), dr);',
    // 能量光粒：從 NOVA 能量條沿弧線被吸進黑洞（開頭一波最多，之後零星）
    '  vec2 S = vec2((uSrc.x - C.x) * asp, uSrc.y - C.y); float burst = exp(-age * 0.9);',
    '  for (int i = 0; i < 22; i++) {',
    '    float fi = float(i), h = hash(vec2(fi, 3.7)), ph = fract(age * (0.55 + 0.4 * h) + h);',
    '    float e = ph * ph; vec2 q = mix(S, vec2(0.0), e); vec2 n = normalize(vec2(-(S.y), S.x) + 1e-4);',
    '    q += n * sin(ph * 3.14159) * (h - 0.5) * 0.22;',
    '    float on = step(fi / 22.0, burst + 0.25);',
    '    float dd = length(p - q), g = (exp(-dd * 90.0) * 1.4 + exp(-dd * 28.0) * 0.35) * (1.0 - smoothstep(0.75, 1.0, ph)) * on * uK;', // 光點＋外圈光暈
    '    over(o, vec3(0.88, 0.74, 1.0), g * 1.8);',
    '  }',
    // 漩渦煙霧：只在結束時出現，沿著扭轉後的極座標流向中心
    '  if (uEnd > 0.0) {',
    '    float sm = fbm(vec2(ang * 2.5 + r0 * 6.0 * (1.0 + E * 4.0) - t * 0.6, r0 * 5.0 - t * (0.5 + uEnd * 3.0)));',
    '    float swirlA = smoothstep(0.35, 0.8, sm) * sin(3.14159 * min(1.0, uEnd * 1.3)) * smoothstep(0.9, 0.05, r0) * 0.75;',
    '    over(o, mix(vec3(0.2, 0.18, 0.28), vec3(0.62, 0.5, 0.9), sm), swirlA * keep);',
    '    float pin = exp(-r0 * 60.0) * smoothstep(0.82, 1.0, uEnd) * (1.0 - smoothstep(0.97, 1.0, uEnd)) * 3.0;', // 最後一刻中心一點光
    '    over(o, vec3(0.9, 0.82, 1.0), pin);',
    '  }',
    '  return o * keep;',
    '}',
    'void main(){',
    '  vec2 uv = gl_FragCoord.xy / uRes;',
    '  vec4 o = vec4(0.0);',
    '  if (uMode < 1.5) {',
    '    vec4 a = tear(uv, uS0, uDelay.x, 1.0), b = tear(uv, uS1, uDelay.y, 5.0), c = tear(uv, uS2, uDelay.z, 11.0);',
    '    o = a; o = o + b * (1.0 - o.a); o = o + c * (1.0 - o.a);',
    '    float vig = smoothstep(0.2, 0.9, length(uv - 0.5)) * 0.35 * uK;', // 整個牌桌泛暗紅
    '    o = o + vec4(0.25, 0.0, 0.02, 1.0) * vig * (1.0 - o.a);',
    '  } else if (uMode < 2.5) o = burn(uv);',
    '  else o = eclipse(uv);',
    '  gl_FragColor = o;',
    '}',
  ].join('\n');

  BA.createNovaUltGl = function (host) {
    var api = { ready: false, active: false };
    var cv, gl, prog, loc = {}, raf = 0, st = { mode: 0, k: 0, kTo: 0, t0: 0, land: 0, last: 0, end: 0 };
    function compile(type, src) { var sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; }
    api.prepare = function () {
      if (api.ready) return true;
      var parent = host.parent && host.parent(); if (!parent) return false;
      cv = root.document.createElement('canvas'); cv.id = 'novaUltGl'; cv.setAttribute('aria-hidden', 'true');
      try { gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false }); } catch (e) { gl = null; }
      if (!gl) { cv = null; return false; }
      try {
        prog = gl.createProgram();
        gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
        gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      } catch (e) { if (root.console) console.warn('novaUltGl', e); gl = null; cv = null; return false; }
      gl.useProgram(prog);
      var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      var pl = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(pl); gl.vertexAttribPointer(pl, 2, gl.FLOAT, false, 0, 0);
      ['uRes', 'uTime', 'uMode', 'uK', 'uAge', 'uS0', 'uS1', 'uS2', 'uDelay', 'uSrc', 'uEnd'].forEach(function (n) { loc[n] = gl.getUniformLocation(prog, n); });
      gl.uniform4f(loc.uS0, SLASH[0].c[0], SLASH[0].c[1], SLASH[0].a, SLASH[0].len);
      gl.uniform4f(loc.uS1, SLASH[1].c[0], SLASH[1].c[1], SLASH[1].a, SLASH[1].len);
      gl.uniform4f(loc.uS2, SLASH[2].c[0], SLASH[2].c[1], SLASH[2].a, SLASH[2].len);
      gl.uniform3f(loc.uDelay, SLASH[0].delay, SLASH[1].delay, SLASH[2].delay);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      parent.appendChild(cv); cv.style.opacity = IDLE_OP;
      resize();
      [1, 2, 3].forEach(function (m) { gl.uniform1f(loc.uMode, m); st.k = 0.01; st.land = -0.3; draw(0.4); }); st.k = 0; st.land = 0; // 預熱：三種特效各畫一次（顯示卡第一次走某段分支時才準備，落地那一幀會卡）
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      api.ready = true;
      return true;
    };
    function resize() {
      if (!gl) return;
      var r = host.rect(), dpr = Math.min(1.5, root.devicePixelRatio || 1);
      var w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, w, h); gl.uniform2f(loc.uRes, w, h);
    }
    api.resize = resize;
    function draw(t) {
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(loc.uTime, t); gl.uniform1f(loc.uAge, (t - st.land)); gl.uniform1f(loc.uK, st.k); gl.uniform1f(loc.uEnd, st.end);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    function loop(now) {
      raf = 0;
      if (!api.ready) return;
      var t = now / 1000, dt = st.last ? Math.min(0.05, t - st.last) : 0.016; st.last = t;
      if (st.ending) { // 全蝕：不是淡出，而是 END_S 秒內漩渦吸入、縮小到無
        st.end = Math.min(1, st.end + dt / END_S);
        if (st.end >= 1) { st.ending = false; st.kTo = 0; st.k = 0; }
      } else st.k += (st.kTo - st.k) * Math.min(1, dt * (st.kTo > st.k ? 9 : 3));
      if (st.mode === 2 && st.kTo > 0) st.k = Math.max(st.k, Math.min(1.25, 1.25 - (t - st.land) * 0.8)); // 點燃那一下火勢衝高再回到 1
      cv.style.opacity = '1';
      draw(t - st.t0);
      if (st.kTo > 0 || st.k > 0.02) raf = root.requestAnimationFrame(loop);
      else { st.k = 0; cv.style.opacity = IDLE_OP; api.active = false; }
    }
    // id：'SEVER'（撕裂）｜'BURN'（燃燒）｜'ECLIPSE'（全蝕；src＝NOVA 能量條在畫布上的 uv）
    api.start = function (id, src) {
      if (!api.ready) return false;
      resize();
      var now = (root.performance ? root.performance.now() : Date.now()) / 1000;
      if (src) gl.uniform2f(loc.uSrc, src[0], src[1]);
      st.ending = false; st.end = 0;
      st.mode = id === 'SEVER' ? 1 : id === 'BURN' ? 2 : 3; st.t0 = now; st.land = 0; st.k = id === 'SEVER' ? 1 : 0; st.kTo = 1; st.last = 0;
      gl.uniform1f(loc.uMode, st.mode);
      api.active = true; api.id = id; cv.style.opacity = '1';
      if (!raf) raf = root.requestAnimationFrame(loop);
      return true;
    };
    api.stop = function () {
      if (st.mode === 3 && api.active && st.k > 0.05) { st.ending = true; st.end = 0; } // 全蝕的收尾＝吸入
      else st.kTo = 0;
      if (api.active && !raf) raf = root.requestAnimationFrame(loop);
    };
    api.reset = function () { st.k = st.kTo = 0; st.end = 0; st.ending = false; if (raf) { root.cancelAnimationFrame(raf); raf = 0; } if (cv) cv.style.opacity = IDLE_OP; api.active = false; };
    api._state = function () { return { ready: api.ready, active: api.active, id: api.id, k: st.k, mode: st.mode, end: st.end, ending: !!st.ending }; };
    return api;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
