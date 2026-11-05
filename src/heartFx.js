// W26c 共鳴放電：電流從聖心打到參與共鳴的牌，再沿牌框邊緣走一圈。純畫面。
// 只走牌與牌之間和牌框邊緣，不蓋數字。亂數用 xorshift，不碰 Math.random。
(function () {
  const BA = (globalThis.BA = globalThis.BA || {});
  const STAGGER = 0.05, BOLT = 0.32, CRAWL = 0.3;
  function create(cv, viewport) {
    const ctx = cv.getContext('2d');
    let zaps = [], raf = 0, seed = 88172645;
    const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
    const jag = (a, b, n, amp) => {
      const pts = [a], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      for (let i = 1; i < n; i++) { const k = i / n, o = (rnd() - 0.5) * amp * Math.sin(k * Math.PI); pts.push({ x: a.x + dx * k + nx * o, y: a.y + dy * k + ny * o }); }
      pts.push(b); return pts;
    };
    const stroke = (pts, color, w, alpha) => {
      ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = w; ctx.shadowColor = color; ctx.shadowBlur = w * 5;
      ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke();
    };
    function loop() {
      const now = performance.now() / 1000, o = viewport.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
      const w = Math.round(o.width * d), h = Math.round(o.height * d);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, o.width, o.height); ctx.lineJoin = 'round';
      zaps = zaps.filter((z) => now - z.at < BOLT + CRAWL);
      zaps.forEach((z) => {
        const t = now - z.at;
        if (t < 0) return;
        if (!z.hit) { z.hit = true; z.onHit(); }
        const a = { x: z.from.x - o.left, y: z.from.y - o.top }, r = z.rect(), L = r.left - o.left, T = r.top - o.top, R = L + r.width, B = T + r.height;
        const b = { x: (L + R) / 2, y: B };
        if (t < BOLT) { const al = 1 - t / BOLT, pts = jag(a, b, 9, 46); stroke(pts, z.c1, 3.2, al); stroke(jag(a, b, 7, 30), z.c2, 1.6, al); stroke(pts, '#fff', 1, al); }
        const k = Math.min(t / CRAWL, 1), al = 1 - Math.max(t - CRAWL * 0.6, 0) / (BOLT + CRAWL * 0.4);
        const ring = [b, { x: R, y: B }, { x: R, y: T }, { x: (L + R) / 2, y: T }], ring2 = [b, { x: L, y: B }, { x: L, y: T }, { x: (L + R) / 2, y: T }];
        [[ring, z.c1], [ring2, z.c2]].forEach(([q, c]) => {
          const n = Math.max(1, Math.ceil(k * (q.length - 1))), pts = [];
          for (let i = 0; i < n; i++) jag(q[i], q[i + 1], 5, 5).forEach((p) => pts.push(p));
          stroke(pts, c, 2.2, Math.max(al, 0));
        });
      });
      ctx.globalAlpha = 1;
      if (zaps.length) raf = requestAnimationFrame(loop); else { raf = 0; ctx.clearRect(0, 0, o.width, o.height); }
    }
    // targets：[{ rect() 每幀取牌的位置, onHit() 打到時 }]，由近到遠依序
    function zap(from, targets) {
      const now = performance.now() / 1000;
      targets.map((x) => { const r = x.rect(); return { ...x, dist: Math.hypot(r.left + r.width / 2 - from.x, r.bottom - from.y) }; })
        .sort((a, b) => a.dist - b.dist)
        .forEach((x, i) => zaps.push({ from, rect: x.rect, onHit: x.onHit, at: now + i * STAGGER, c1: '#37e8ff', c2: '#e05cff', hit: false }));
      if (!raf) raf = requestAnimationFrame(loop);
    }
    return { zap };
  }
  BA.createHeartFx = create;
})();
