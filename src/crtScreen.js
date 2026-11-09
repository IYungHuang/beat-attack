// Beat Attack — 映像管螢幕（W40b 地球監視帶）：把螢幕字畫成貼在凸面玻璃上的畫面。
// 字先畫在一張平的 2D 畫布上，再用 WebGL 片段著色器做「桶形變形」（中間凸、邊緣往內收）＋邊緣變暗＋掃描線＋玻璃反光，
// 所以看起來像真的映在弧形的映像管上。只是畫面；WebGL 不能用就回 null，呼叫端照舊用 HTML 的字。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  var FRAG = [
    'precision mediump float;',
    'uniform sampler2D tex; uniform float t; varying vec2 vUv;',
    'void main() {',
    '  vec2 c = vUv * 2.0 - 1.0;',
    '  float r2 = dot(c, c);',
    '  vec2 d = c * (1.0 + 0.16 * r2);', // 桶形變形：越靠邊越往外抓（看起來中間凸）
    '  vec2 uv = d * 0.5 + 0.5;',
    '  vec2 e = smoothstep(0.0, 0.035, uv) * smoothstep(0.0, 0.035, 1.0 - uv);', // 超出玻璃的地方淡到黑（弧形四角）
    '  float inside = e.x * e.y;',
    '  vec3 col = texture2D(tex, clamp(uv, 0.0, 1.0)).rgb * inside;',
    '  col *= 0.86 + 0.14 * sin(uv.y * 900.0);', // 掃描線
    '  col *= 1.0 - 0.55 * smoothstep(0.35, 1.45, r2);', // 邊緣變暗
    '  col += vec3(0.010, 0.016, 0.014) * (1.0 - r2 * 0.5);', // 開著的映像管不是全黑：一點點螢光底色
    '  vec2 g = c - vec2(-0.38, -0.42);',
    '  col += vec3(0.17, 0.18, 0.18) * exp(-dot(g * vec2(1.3, 2.2), g * vec2(1.3, 2.2)) * 3.0);', // 玻璃上左上方的窗光反光
    '  col += vec3(0.05) * smoothstep(0.9, 1.25, r2) * (0.6 + 0.4 * c.y);', // 玻璃邊緣的弧光
    '  col *= 0.97 + 0.03 * sin(t * 50.0);', // 很輕的閃爍
    '  gl_FragColor = vec4(col, 1.0);',
    '}',
  ].join('\n');

  // canvas：要顯示的畫布（CSS 大小 w×h）；回傳 { draw(lines), dispose }，lines＝[{ text, big?, gapBefore? }]
  BA.crtScreen = function (canvas, w, h) {
    var T = root.THREE;
    if (!T) return null;
    var renderer;
    try { renderer = new T.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, preserveDrawingBuffer: true }); } catch (e) { return null; }
    var dpr = Math.min(2, root.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    var txt = document.createElement('canvas'); txt.width = w * 2; txt.height = h * 2;
    var tex = new T.CanvasTexture(txt); tex.minFilter = T.LinearFilter; tex.generateMipmaps = false;
    var mat = new T.ShaderMaterial({ uniforms: { tex: { value: tex }, t: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FRAG });
    var scene = new T.Scene(); scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), mat));
    var cam = new T.Camera(), raf = 0, dead = false, t0 = performance.now();
    function frame(now) {
      if (dead) return;
      mat.uniforms.t.value = (now - t0) / 1000; renderer.render(scene, cam);
      raf = root.requestAnimationFrame(frame);
    }
    function draw(lines) {
      var g = txt.getContext('2d'), S = 2;
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#050706'; g.fillRect(0, 0, txt.width, txt.height);
      g.scale(S, S);
      var x = w * 0.13, y = h * 0.16, fs = Math.round(h * 0.068);
      g.textBaseline = 'top'; g.fillStyle = '#eef4ea'; g.shadowColor = 'rgba(200,255,220,.75)'; g.shadowBlur = 5;
      lines.forEach(function (ln) {
        var size = ln.big ? fs * 1.12 : fs;
        if (ln.gapBefore) y += fs * 0.9;
        g.font = '700 ' + size + "px 'Courier New', ui-monospace, monospace";
        g.fillText(ln.text, x, y);
        y += size * 1.45;
      });
      tex.needsUpdate = true;
    }
    frame(t0);
    return {
      draw: draw,
      dispose: function () { dead = true; root.cancelAnimationFrame(raf); tex.dispose(); mat.dispose(); renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss(); },
    };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
