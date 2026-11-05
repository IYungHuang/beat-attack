// W26c 心電圖：筆頭在右端，只畫走過的心跳。純畫面，只讀狀態。
// 振幅＝音樂層數，失誤斷成平線，FEVER 變粗。雙人各一條。
(function () {
  const BA = (globalThis.BA = globalThis.BA || {});
  const PX = 110; // 每秒幾 px
  const g = (u, c, w, a) => a * Math.exp(-(((u - c) / w) ** 2));
  const wave = (u) => g(u, 0.18, 0.035, 0.12) + g(u, 0.3, 0.01, -0.14) + g(u, 0.335, 0.012, 1) + g(u, 0.37, 0.012, -0.25) + g(u, 0.56, 0.06, 0.22);
  function create(cv) {
    const ctx = cv.getContext('2d');
    let samples = [], flatAt = -9, last = -1;
    const reset = () => { samples = []; flatAt = -9; last = -1; };
    function draw(t, beat, level, fever, color) {
      const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d);
      if (w < 20 || h < 4) return;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      const idx = Math.floor(Math.max(t, 0) * 20);
      for (let i = last + 1; i <= idx; i++) samples[i] = level;
      if (idx > last) last = idx;
      const head = w - 6 * d, base = h * 0.78, per = beat * 2;
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = (fever ? 3.2 : 2) * d; ctx.strokeStyle = color; ctx.lineJoin = 'round'; ctx.shadowColor = color; ctx.shadowBlur = 5 * d;
      ctx.beginPath();
      let first = true;
      for (let x = 0; x <= head; x += 2) {
        const tt = t - (head - x) / d / PX;
        if (tt < 0) continue;
        const v = tt > flatAt && tt < flatAt + 0.35 ? 0.03 : (samples[Math.floor(tt * 20)] ?? level);
        const y = base - h * 0.74 * v * wave((((tt % per) + per) % per) / per);
        if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    return { draw, reset, flat: (t) => { flatAt = t; } };
  }
  BA.ecg = { create };
})();
