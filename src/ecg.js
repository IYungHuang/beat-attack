// W26c 心電圖：筆頭在右端，只畫走過的心跳。純畫面，只讀狀態。
// 最近得分越快越激動：波更高更密。失誤斷成平線，FEVER 變粗。雙人各一條。
(function () {
  const BA = (globalThis.BA = globalThis.BA || {});
  const PX = 110; // 每秒幾 px
  const HEAT_BEATS = 8; // 激動度看最近幾拍的得分
  const g = (u, c, w, a) => a * Math.exp(-(((u - c) / w) ** 2));
  // n＝每 2 拍幾個波。密集時放寬 QRS（螢幕一格約 9ms，太窄會隨捲動閃爍），並去掉放不下的 P、T 波
  function wave(u, n = 1, per = 1) {
    const k = Math.max(1, 0.011 / (per / n) / 0.012), side = Math.max(0, 2 - k);
    return g(u, 0.18, 0.035, 0.12 * side) + g(u, 0.335 - 0.035 * k, 0.01 * k, -0.14) + g(u, 0.335, 0.012 * k, 1) + g(u, 0.335 + 0.035 * k, 0.012 * k, -0.25) + g(u, 0.56, 0.06, 0.22 * side);
  }
  const density = (heat) => (heat < 0.4 ? 1 : heat < 0.75 ? 2 : 4);
  const jitter = (bar, i) => { const s = Math.sin(bar * 12.9898 + i * 78.233) * 43758.5453; return s - Math.floor(s); };
  // ref＝滿激動時每拍要得幾分
  function heat() {
    let gains = [], prev = null;
    return {
      reset() { gains = []; prev = null; },
      update(t, score, beat, ref) {
        if (prev !== null && score !== prev) gains.push({ t, d: score - prev });
        prev = score;
        const from = t - HEAT_BEATS * beat;
        while (gains.length && gains[0].t <= from) gains.shift();
        const sum = gains.reduce((a, x) => a + x.d, 0);
        return Math.min(1, Math.max(0, sum / HEAT_BEATS / ref));
      },
    };
  }
  function create(cv) {
    const ctx = cv.getContext('2d');
    let samples = [], dens = [], flatAt = -9, last = -1, lastBar = -1;
    const reset = () => { samples = []; dens = []; flatAt = -9; last = -1; lastBar = -1; };
    function draw(t, beat, hot, fever, color, lag) {
      lag = lag || 0;
      const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d);
      if (w < 20 || h < 4) return;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      const level = 0.35 + 0.65 * hot, per = beat * 2;
      const idx = Math.floor(Math.max(t, 0) * 20);
      for (let i = last + 1; i <= idx; i++) samples[i] = level;
      if (idx > last) last = idx;
      // 密度每 2 拍定一次：走過的線不會因為後來更激動而改形狀
      const barNow = Math.floor(Math.max(t, 0) / per);
      for (let i = lastBar + 1; i <= barNow; i++) dens[i] = density(hot);
      if (barNow > lastBar) lastBar = barNow;
      const head = w - 6 * d, base = h * 0.78;
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = (fever ? 3.2 : 2) * d; ctx.strokeStyle = color; ctx.lineJoin = 'round'; ctx.shadowColor = color; ctx.shadowBlur = 5 * d;
      ctx.beginPath();
      let first = true;
      for (let x = 0; x <= head; x += d) { // 每 CSS px 取一點，密集的波才不會失真
        const tt = t - (head - x) / d / PX;
        if (tt < 0) continue;
        const v = tt > flatAt && tt < flatAt + 0.35 ? 0.03 : (samples[Math.floor(tt * 20)] ?? level);
        const pos = tt / per, bar = Math.floor(pos), n = dens[bar] ?? 1, sub = (pos - bar) * n, i = Math.floor(sub);
        const a = n > 1 ? 1 - 0.18 * jitter(bar, i) : 1; // 激動時每個波高低不一
        const y = base - h * 0.74 * v * a * wave(sub - i, n, per);
        if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
      }
      ctx.stroke();
      // 視覺節拍器：筆頭的判定線每拍亮一下（隨「聽到」的拍子，已扣掉輸出延遲），走過的線上留下每拍的小刻度
      ctx.save();
      ctx.shadowBlur = 0; ctx.strokeStyle = color; ctx.fillStyle = color;
      ctx.globalAlpha = 0.35; ctx.lineWidth = 1 * d;
      const k0 = Math.max(0, Math.ceil((t - lag - head / d / PX) / beat)), k1 = Math.floor((t - lag) / beat);
      ctx.beginPath();
      for (let k = k0; k <= k1; k++) {
        const x = head - (t - lag - k * beat) * PX * d;
        ctx.moveTo(x, base - 5 * d); ctx.lineTo(x, base + 5 * d);
      }
      ctx.stroke();
      const u = (((t - lag) / beat) % 1 + 1) % 1, p = Math.exp(-u * 6);
      ctx.globalAlpha = 0.3 + 0.7 * p; ctx.lineWidth = (1.5 + 2 * p) * d; ctx.shadowColor = color; ctx.shadowBlur = 4 * d;
      ctx.beginPath(); ctx.moveTo(head, 0); ctx.lineTo(head, h); ctx.stroke();
      ctx.beginPath(); ctx.arc(head, base, (2 + 3 * p) * d, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    return { draw, reset, flat: (t) => { flatAt = t; } };
  }
  BA.ecg = { create, heat, density, wave };
})();
